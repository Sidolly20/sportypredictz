// telegram.js - posts to the GoalDossier Telegram channel.
//   Morning (default 07:30 Lagos time): today's banker picks and the 2 odds accumulator.
//   Night: the result of every pick that was posted, wins AND losses.
//
// Environment variables (put them on Northflank, never in the code or in chat):
//   TELEGRAM_BOT_TOKEN       the token from @BotFather (required, nothing is posted without it)
//   TELEGRAM_CHAT_ID         the channel, default @goaldossierr (the bot must be an admin there)
//   TELEGRAM_BANKER_COUNT    how many banker picks to post, default 3
//   TELEGRAM_MORNING_TIME    HH:MM in site time, default 07:30
//   TELEGRAM_RESULTS_AFTER   HH:MM in site time, default 20:00 (results wait until every posted match has finished)
//   TELEGRAM_DEADLINE        HH:MM in site time, default 23:45 (results are posted by then even if a match has no result)
//   TELEGRAM_STATE_FILE      optional file used to remember what was posted when Supabase is not set up
//
// What was posted is remembered in Supabase (table tg_state, see supabase-setup.sql) when Supabase is set up,
// otherwise in a file. It is remembered so a restart never posts the same message twice and the night
// results are worked out from the exact picks that were sent in the morning.

import fs from "fs";
import os from "os";
import path from "path";
import { SITE_TZ, dayKey, todayKey, clock, longDate, esc, fmtOdd, judge } from "./logic.js";

const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
const CHAT = (process.env.TELEGRAM_CHAT_ID || "@goaldossierr").trim();
const BANKERS = Math.max(1, Math.min(8, Number(process.env.TELEGRAM_BANKER_COUNT) || 3));
const hm = (s, d) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || "").trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : d; };
const MORNING = hm(process.env.TELEGRAM_MORNING_TIME, 7 * 60 + 30);
const MORNING_END = 11 * 60; // after 11:00 a missed morning post is skipped for the day
const RESULTS_AFTER = hm(process.env.TELEGRAM_RESULTS_AFTER, 20 * 60);
const DEADLINE = hm(process.env.TELEGRAM_DEADLINE, 23 * 60 + 45);
const SITE = (process.env.SITE_URL || "https://goaldossier.com").replace(/\/+$/, "");

const SB = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "";
const STATE_FILE = process.env.TELEGRAM_STATE_FILE || path.join(os.tmpdir(), "goaldossier-telegram.json");

export const tgEnabled = !!TOKEN;
export const tgStatus = { enabled: tgEnabled, chat: CHAT, lastError: null, lastPost: null, storage: SB && SB_KEY ? "supabase" : "file" };

const clockFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const minutesNow = (now = Date.now()) => { const [h, m] = clockFmt.format(new Date(now)).split(":").map(Number); return h * 60 + m; };

// ---------- remembering what was posted ----------
let state = { morningDay: null, banker: [], acca: null, resultsDay: null };
let loaded = false;

async function sbFetch(url, opt = {}) {
  const r = await fetch(url, {
    ...opt,
    headers: { apikey: SB_KEY, ...(SB_KEY.startsWith("sb_") ? {} : { authorization: `Bearer ${SB_KEY}` }), "content-type": "application/json", ...(opt.headers || {}) },
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error(`supabase answered ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function loadState() {
  if (loaded) return;
  try {
    if (SB && SB_KEY) {
      const rows = await sbFetch(`${SB}/rest/v1/tg_state?key=eq.main&select=value`);
      if (rows && rows[0] && rows[0].value) state = { ...state, ...rows[0].value };
      loaded = true; return;
    }
  } catch (e) { tgStatus.lastError = `state load: ${e.message}`; }
  try { if (fs.existsSync(STATE_FILE)) state = { ...state, ...JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) }; } catch { /* start fresh */ }
  loaded = true;
}
async function saveState() {
  try {
    if (SB && SB_KEY) {
      await sbFetch(`${SB}/rest/v1/tg_state?on_conflict=key`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ key: "main", value: state, updated_at: new Date().toISOString() }]) });
      return;
    }
  } catch (e) { tgStatus.lastError = `state save: ${e.message}`; }
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(state)); } catch (e) { tgStatus.lastError = `state file: ${e.message}`; }
}

// ---------- sending ----------
export async function sendText(text) {
  if (!TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT, text, parse_mode: "HTML", disable_web_page_preview: true }),
    signal: AbortSignal.timeout(10000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(`Telegram refused the message (${r.status}${j.description ? `: ${j.description}` : ""})`);
  tgStatus.lastPost = new Date().toISOString();
  tgStatus.lastError = null;
  return j;
}

const FOOT = "18+ · Information only, not betting advice. Predictions are estimates, never guarantees. Bet only what you can afford to lose.";

// ---------- pick snapshots ----------
const snapBanker = (it) => ({ id: it.m.id, k: it.k, label: it.label, home: it.m.home.name, away: it.m.away.name, league: it.m.league && it.m.league.name, ts: it.m.ts, pct: Math.round(it.pct), odd: it.odd ?? null });
const snapLeg = (l) => ({ id: l.m.id, k: l.k, label: l.label, home: l.m.home.name, away: l.m.away.name, league: l.m.league && l.m.league.name, ts: l.m.ts, pct: Math.round(l.pct), odd: Number(l.odd) });

export function morningText(picks, now = Date.now()) {
  const out = [`<b>🌅 GoalDossier picks · ${esc(longDate(now))}</b>`];
  if (picks.banker.length) {
    out.push("", "<b>Banker picks</b>");
    picks.banker.forEach((p, i) => out.push(`${i + 1}. <b>${esc(p.home)} v ${esc(p.away)}</b> (${esc(clock(p.ts))})`, `    ${esc(p.label)} · ${p.pct}% model${p.odd ? ` · odds ${esc(fmtOdd(p.odd))}` : ""}`));
  }
  if (picks.acca) {
    out.push("", `<b>2 odds accumulator · total ${picks.acca.total.toFixed(2)}</b>`);
    picks.acca.legs.forEach((l) => out.push(`• ${esc(l.home)} v ${esc(l.away)} (${esc(clock(l.ts))}): ${esc(l.label)} @ ${l.odd.toFixed(2)}`));
  }
  out.push("", `Full details: ${SITE}/predictions/banker-picks`, "", `<i>${esc(FOOT)}</i>`);
  return out.join("\n");
}

// ---------- results ----------
function verdict(p, byId) {
  const m = byId.get(p.id);
  if (!m || !m.res || m.res.state !== "ft") return { state: "open", score: null };
  const s = judge(p.k, m.res.h, m.res.a, true);
  return { state: s === "won" || s === "lost" ? s : "open", score: `${m.res.h}-${m.res.a}` };
}
export function resultsText(st, matches, now = Date.now()) {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const out = [`<b>🌙 GoalDossier results · ${esc(longDate(now))}</b>`];
  const icon = { won: "✅", lost: "❌", open: "⏳" };
  if (st.banker.length) {
    const v = st.banker.map((p) => ({ p, ...verdict(p, byId) }));
    const won = v.filter((x) => x.state === "won").length, done = v.filter((x) => x.state !== "open").length;
    out.push("", `<b>Banker picks: ${won} of ${done} won</b>${done < v.length ? ` (${v.length - done} without a final result)` : ""}`);
    v.forEach((x) => out.push(`${icon[x.state]} ${esc(x.p.home)} v ${esc(x.p.away)}${x.score ? ` (${x.score})` : ""}: ${esc(x.p.label)}`));
  }
  if (st.acca) {
    const v = st.acca.legs.map((l) => ({ l, ...verdict(l, byId) }));
    const lost = v.some((x) => x.state === "lost"), open = v.some((x) => x.state === "open");
    const head = lost ? "❌ Lost" : open ? "⏳ Not settled" : "✅ Won";
    out.push("", `<b>2 odds accumulator @ ${st.acca.total.toFixed(2)}: ${head}</b>`);
    v.forEach((x) => out.push(`${icon[x.state]} ${esc(x.l.home)} v ${esc(x.l.away)}${x.score ? ` (${x.score})` : ""}: ${esc(x.l.label)}`));
  }
  out.push("", `Our full record, including every loss: ${SITE}/track-record`, "", `<i>${esc(FOOT)}</i>`);
  return out.join("\n");
}
const allSettled = (st, matches) => {
  const byId = new Map(matches.map((m) => [m.id, m]));
  return [...st.banker, ...(st.acca ? st.acca.legs : [])].every((p) => verdict(p, byId).state !== "open");
};

// ---------- the two posts ----------
// build(matches, upcoming) is supplied by the server: it returns { banker: [rankPicks items], acca: resolveAcca result | null }.
export async function postMorning(matches, upcoming, build, { force = false } = {}) {
  await loadState();
  const today = todayKey();
  if (!force && state.morningDay === today) return { skipped: "already posted today" };
  const b = build(matches, upcoming);
  const picks = { banker: b.banker.slice(0, BANKERS).map(snapBanker), acca: b.acca ? { total: Number(b.acca.total), legs: b.acca.legs.map(snapLeg) } : null };
  if (!picks.banker.length && !picks.acca) return { skipped: "no picks to post yet" };
  await sendText(morningText(picks));
  state = { morningDay: today, banker: picks.banker, acca: picks.acca, resultsDay: null };
  await saveState();
  return { posted: true, banker: picks.banker.length, acca: !!picks.acca };
}
export async function postResults(matches, { force = false } = {}) {
  await loadState();
  if (!state.morningDay || (!state.banker.length && !state.acca)) return { skipped: "nothing was posted to report on" };
  if (!force && state.resultsDay === state.morningDay) return { skipped: "results already posted" };
  await sendText(resultsText(state, matches));
  state.resultsDay = state.morningDay;
  await saveState();
  return { posted: true };
}
export async function sendTest() {
  await sendText(`✅ GoalDossier bot is connected to this channel.\n\n<i>${esc(FOOT)}</i>`);
}

// ---------- X (Twitter): ready-made short posts ----------
// The X API for automatic posting is paid, so the site only builds the text and a link that opens X's own
// compose window with it filled in. A person (or a bot you subscribe to) presses Post. Limit is 280; the link counts as 23.
const X_BUDGET = 240;
const fit = (head, lines, tail) => {
  let out = head;
  for (let i = 0; i < lines.length; i++) {
    const rest = lines.length - i - 1;
    if ((out + "\n" + lines[i] + (rest ? "\n+" + rest + " more" : "") + "\n" + tail).length > X_BUDGET) { out += `\n+${lines.length - i} more`; break; }
    out += "\n" + lines[i];
  }
  return out + "\n" + tail;
};
export function xMorningText(st) {
  const lines = [
    ...st.banker.map((p) => `${p.home} v ${p.away}: ${p.label} (${p.pct}%)`),
    ...(st.acca ? [`2 odds acca @ ${st.acca.total.toFixed(2)}: ${st.acca.legs.length} legs`] : [])
  ];
  return fit("GoalDossier picks today", lines, "18+. Info only, no guarantees.");
}
export function xResultsText(st, matches) {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const icon = { won: "✅", lost: "❌", open: "⏳" };
  const lines = st.banker.map((p) => { const v = verdict(p, byId); return `${icon[v.state]} ${p.home} v ${p.away}${v.score ? ` ${v.score}` : ""}`; });
  if (st.acca) {
    const v = st.acca.legs.map((l) => verdict(l, byId).state);
    lines.push(`${v.includes("lost") ? "❌" : v.includes("open") ? "⏳" : "✅"} 2 odds acca @ ${st.acca.total.toFixed(2)}`);
  }
  return fit("GoalDossier results", lines, "Wins and losses, all shown.");
}
export const xIntent = (text, url) => `https://x.com/intent/post?text=${encodeURIComponent(text)}${url ? `&url=${encodeURIComponent(url)}` : ""}`;

export async function tgSnapshot() { await loadState(); return { ...state }; }

// Called every few minutes by the server. Posts the morning message once, and the results once.
let busy = false;
export async function tgTick(matches, upcoming, build, now = Date.now()) {
  if (!TOKEN || busy) return;
  busy = true;
  try {
    await loadState();
    const mins = minutesNow(now), today = todayKey();
    if (state.morningDay !== today && mins >= MORNING && mins < MORNING_END) await postMorning(matches, upcoming, build);
    const posted = state.morningDay && state.resultsDay !== state.morningDay && (state.banker.length || state.acca);
    if (posted) {
      const pastDay = state.morningDay < today;
      const ready = allSettled(state, matches) && mins >= RESULTS_AFTER;
      if (pastDay || ready || mins >= DEADLINE) await postResults(matches);
    }
  } catch (e) { tgStatus.lastError = e.message; console.error("Telegram:", e.message); }
  finally { busy = false; }
}
