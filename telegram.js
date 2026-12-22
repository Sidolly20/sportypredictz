import { SITE_URL } from "./siteUrl.js";
// telegram.js - posts to the GoalDossier Telegram channel.
//   Morning (default 07:30 Lagos time): today's banker picks and the 2 odds accumulator.
//   Night: the result of every pick that was posted, wins AND losses.
//
// Environment variables (put them on Northflank, never in the code or in chat):
//   TELEGRAM_BOT_TOKEN       the token from @BotFather (required, nothing is posted without it)
//   TELEGRAM_CHAT_ID         the channel, default @zurepicks (the shared channel for all sites) (the bot must be an admin there)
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
import { renderCard } from "./cardpic.js";
import { judgeFinal } from "./slip-engine.js";
import { SITE_TZ, dayKey, todayKey, clock, longDate, esc, fmtOdd, judge, singleShotChoice, potdRank } from "./logic.js";
import { broadcast, stripHtml } from "./social.mjs";

const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
const CHAT = (process.env.TELEGRAM_CHAT_ID || "@zurepicks").trim();
const BANKERS = Math.max(1, Math.min(8, Number(process.env.TELEGRAM_BANKER_COUNT) || 3));
const hm = (s, d) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || "").trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : d; };
const MORNING = hm(process.env.TELEGRAM_MORNING_TIME, 7 * 60 + 30);
const MORNING_END = 11 * 60; // after 11:00 a missed morning post is skipped for the day
const RESULTS_AFTER = hm(process.env.TELEGRAM_RESULTS_AFTER, 20 * 60);
const DEADLINE = hm(process.env.TELEGRAM_DEADLINE, 23 * 60 + 45);
const WAIT_UNTIL = hm(process.env.TELEGRAM_RESULTS_WAIT_UNTIL, 11 * 60); // how long (next morning) to wait for a missing score before posting without it
const SITE = SITE_URL;
const API = (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, "");

const SB = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "";
const STATE_FILE = process.env.TELEGRAM_STATE_FILE || path.join(os.tmpdir(), "goaldossier-telegram.json");

export const tgEnabled = !!TOKEN;
export const tgStatus = { enabled: tgEnabled, chat: CHAT, lastError: null, lastPost: null, storage: SB && SB_KEY ? "supabase" : "file" };

const clockFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const minutesNow = (now = Date.now()) => { const [h, m] = clockFmt.format(new Date(now)).split(":").map(Number); return h * 60 + m; };

// ---------- remembering what was posted ----------
let state = { morningDay: null, banker: [], acca: null, resultsDay: null, cardNo: 0, bankerNo: 0, accaNo: 0, cards: [], ownerChat: null };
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
// What goes to X and Facebook: the same words, without the "Share on X" helper line, and always with the site link.
const socialText = (c) => { const t = stripHtml(String(c || "").split("\n").filter((l) => !/Share on X/.test(l)).join("\n")); return t && !t.includes(SITE) ? `${t}\n${SITE}` : t; };
export async function sendText(text, { social = true } = {}) {
  if (!TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const r = await fetch(`${API}/bot${TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT, text, parse_mode: "HTML", disable_web_page_preview: true }),
    signal: AbortSignal.timeout(10000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(`Telegram refused the message (${r.status}${j.description ? `: ${j.description}` : ""})`);
  tgStatus.lastPost = new Date().toISOString();
  tgStatus.lastError = null;
  if (social) await broadcast({ text: socialText(text) });
  return j;
}

// Sends a picture (the case card) with a short caption. If the picture cannot be made or sent, the same words go out as a plain message,
// so a day is never missed because of a picture problem.
export async function sendPhoto(png, caption, fallbackText) {
  if (!TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  try {
    const fd = new FormData();
    fd.append("chat_id", CHAT); fd.append("caption", caption); fd.append("parse_mode", "HTML");
    fd.append("photo", new Blob([png], { type: "image/png" }), "goaldossier-card.png");
    const r = await fetch(`${API}/bot${TOKEN}/sendPhoto`, { method: "POST", body: fd, signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(`Telegram refused the picture (${r.status}${j.description ? `: ${j.description}` : ""})`);
    tgStatus.lastPost = new Date().toISOString(); tgStatus.lastError = null;
    await broadcast({ png, text: socialText(caption) });
    return j;
  } catch (e) {
    tgStatus.lastError = `picture failed, sent text instead: ${e.message}`;
    return sendText(fallbackText || caption);
  }
}

// ---------- a private message to the owner: "Tap to post this on X" ----------
// The owner presses Start on the bot once, then "Connect my Telegram" in the admin. After that every channel post is followed by a
// private message with a ready-to-post X link. Nothing here is ever sent to the channel.
const OWNER_ENV = (process.env.TELEGRAM_OWNER_CHAT_ID || "").trim();
export const ownerChatId = () => OWNER_ENV || state.ownerChat || null;
export async function connectOwner() {
  if (!TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  await loadState();
  const r = await fetch(`${API}/bot${TOKEN}/getUpdates?limit=100`, { signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(`Telegram refused (${r.status}${j.description ? `: ${j.description}` : ""})`);
  const msg = [...(j.result || [])].reverse().map((u) => u.message).find((m) => m && m.chat && m.chat.type === "private");
  if (!msg) return { ok: false };
  state.ownerChat = String(msg.chat.id);
  await saveState();
  await fetch(`${API}/bot${TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: state.ownerChat, text: "✅ Connected. After every post to the channel you will get a link here to share it on X." }), signal: AbortSignal.timeout(10000) }).catch(() => {});
  return { ok: true, name: [msg.chat.first_name, msg.chat.last_name].filter(Boolean).join(" ") };
}
// Share drafts: a card built in the admin but not posted yet gets a share id, so its X link and picture work too.
const drafts = new Map();
export function rememberDraft(draft) {
  const id = `c${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  drafts.set(id, { ...draft, id });
  if (drafts.size > 30) drafts.delete(drafts.keys().next().value);
  return id;
}
// A private message to the owner with a real "Share on X" button. A press opens X with the text filled in; the owner
// attaches the card picture that comes with it. Failures are recorded so the admin page can show them.
async function dmOwner(xLink, label = "🐦 Share on X", text = "") {
  const id = ownerChatId();
  if (!TOKEN || !id || !xLink) return;
  try {
    const body = { chat_id: id, text: text ? `📝 ${esc(text)}` : "📝 Share this on X", parse_mode: "HTML", disable_web_page_preview: true, reply_markup: { inline_keyboard: [[{ text: label, url: xLink }]] } };
    const r = await fetch(`${API}/bot${TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.description || `status ${r.status}`);
  } catch (e) { tgStatus.lastError = `X share message not sent: ${e.message}`; }
}
// The same, with the card picture attached above the button.
async function dmOwnerCard(png, { text, url, label = "🐦 Share on X" }) {
  const id = ownerChatId();
  if (!TOKEN || !id || !url) return;
  try {
    const fd = new FormData();
    fd.append("chat_id", id); fd.append("parse_mode", "HTML");
    fd.append("caption", `📝 <b>Post this on X</b>, then attach the picture above.\n${esc(text)}`.slice(0, 1000));
    fd.append("reply_markup", JSON.stringify({ inline_keyboard: [[{ text: label, url: xIntent(text, url) }]] }));
    fd.append("photo", new Blob([png], { type: "image/png" }), "goaldossier-card.png");
    const r = await fetch(`${API}/bot${TOKEN}/sendPhoto`, { method: "POST", body: fd, signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.description || `status ${r.status}`);
  } catch (e) { tgStatus.lastError = `X share picture not sent: ${e.message}`; await dmOwner(xIntent(text, url), label, text); }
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

// ---------- the cards (pictures) ----------
const shortDate = (now = Date.now()) => new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, day: "numeric", month: "short" }).format(new Date(now));
const legOf = (p, extra = {}) => ({ h: p.home, a: p.away, lg: p.league || "", t: p.ts, pick: p.label, odd: p.odd, note: Number.isFinite(+p.pct) ? `${p.pct}%` : "", ...extra });
export function bankerCard(st, { marks = null, now = Date.now() } = {}) {
  const legs = st.banker.map((p) => legOf(p, marks ? { mark: marks(p).state, late: !!marks(p).overdue, pick: marks(p).score ? `${p.label} · ${marks(p).score}` : p.label } : {}));
  const avg = Math.round(st.banker.reduce((t, p) => t + (Number(p.pct) || 0), 0) / Math.max(1, st.banker.length));
  const won = marks ? st.banker.filter((p) => marks(p).state === "won").length : 0, done = marks ? st.banker.filter((p) => marks(p).state !== "open").length : 0;
  if (st.banker.length === 1) {
    const p = st.banker[0], v = marks ? marks(p) : null;
    const seal = v && v.state === "won" ? { text: "WON", color: "#1f7a4d" } : v && v.state === "lost" ? { text: "LOST", color: "#b3261e" } : null;
    return renderCard({ no: st.bankerNo, date: shortDate(now), sub: v ? (seal ? `Result · the pick ${v.state}` : v.overdue ? "Result · final score not found yet" : "Result · waiting for the final whistle") : "Pick of the day", legs, kpi: [["ODDS", Number(p.odd) > 1 ? Number(p.odd).toFixed(2) : "–"], ["CHANCE", `${Number(p.pct) || 0}%`]], ...(seal ? { seal } : {}) });
  }
  return renderCard({ no: st.bankerNo, date: shortDate(now), sub: marks ? `Banker picks · ${won} of ${done} won` : "Banker picks of the day", legs, kpi: [["BANKERS", st.banker.length], ["AVG CHANCE", `${avg}%`]] });
}
export function accaCard(st, { marks = null, now = Date.now() } = {}) {
  const a = st.acca, chance = a.legs.reduce((t, l) => t * ((Number(l.pct) || 0) / 100), 1) * 100;
  const legs = a.legs.map((l) => legOf(l, marks ? { mark: marks(l).state, late: !!marks(l).overdue, pick: marks(l).score ? `${l.label} · ${marks(l).score}` : l.label } : {}));
  let sub = "2 odds accumulator";
  if (marks) { const v = a.legs.map((l) => marks(l).state); sub += v.includes("lost") ? " · Lost" : v.includes("open") ? " · Not settled" : " · Won"; }
  return renderCard({ no: st.accaNo, date: shortDate(now), sub, legs, total: a.total, chance: Number(chance.toFixed(1)) });
}
const captionMorning = (now = Date.now()) => `<b>🌅 GoalDossier pick of the day · ${esc(longDate(now))}</b>\nFull details: ${SITE}\n\n<i>${esc(FOOT)}</i>`;
const captionResults = (now = Date.now()) => `<b>🌙 GoalDossier results · ${esc(longDate(now))}</b>\nOur full record, including every loss: ${SITE}/track-record\n\n<i>${esc(FOOT)}</i>`;

// ---------- AI cards: slips built in the admin and posted by hand ----------
// A card = { id, no, day, target, risk, total, chance, legs:[{id,k,h,a,lg,t,pick,odd,pct}] }. It is remembered so the night
// result can be posted on the same card, each game ticked or crossed, with a WON or LOST seal.
// A game normally ends about 2 hours after kick-off. After 6 hours with no score (the lookups run from 3 hours on) we stop saying "waiting" and say the score was not found.
const GRACE_MS = (Number(process.env.TELEGRAM_SCORE_GRACE_HOURS) || 30) * 3600e3; // was 6 h: too short for small leagues, it produced "?" result cards
// A leg keeps its kick-off as an ISO text (from the AI builder) or as a number (from the morning picks). Both must read as a time,
// otherwise a game never looks "overdue" and the result card waits forever.
const tsOf = (v) => { if (typeof v === "number") return v; const n = Date.parse(v); return Number.isFinite(n) ? n : 0; };
const legTs = (l) => tsOf(l.t ?? l.ts);
const overdue = (l, now) => legTs(l) > 0 && legTs(l) + GRACE_MS <= now;
// The final score comes from the live match list, or from the copy saved on the pick the first time the game was seen finished
// (so a game that has dropped off the lists is still marked correctly).
const finalOf = (l, m) => (m && m.res && m.res.state === "ft" && m.res.h != null && m.res.a != null ? [m.res.h, m.res.a] : Array.isArray(l.fin) && l.fin.length === 2 ? l.fin : null);
const legMark = (l, byId, now = Date.now()) => {
  const fin = finalOf(l, byId.get(l.id));
  if (!fin) return { state: "open", score: null, overdue: overdue(l, now) };
  const r = judgeFinal(l.k, fin[0], fin[1]);
  return { state: r === "won" || r === "lost" ? r : "open", score: `${fin[0]}-${fin[1]}`, overdue: false };
};
export function aiCardPng(card, { matches = null, now = Date.now(), result = false } = {}) {
  const byId = matches ? new Map(matches.map((m) => [m.id, m])) : null;
  const marks = byId ? card.legs.map((l) => legMark(l, byId, now)) : (result && card.marks) || null;
  const legs = card.legs.map((l, i) => ({ h: l.h, a: l.a, lg: l.lg, t: l.t, odd: l.odd, pick: marks && marks[i].score ? `${l.pick} · ${marks[i].score}` : l.pick, ...(marks ? { mark: marks[i].state, late: !!marks[i].overdue } : {}) }));
  let seal = null, sub = card.sub || `Target ${card.target} odds`;
  if (marks) {
    const st = marks.map((x) => x.state);
    if (st.includes("lost")) { seal = { text: "LOST", color: "#b3261e" }; sub = "Result · the slip lost"; }
    else if (st.every((x) => x === "won")) { seal = { text: "WON", color: "#1f7a4d" }; sub = "Result · the slip won"; }
    else { const nLate = marks.filter((x) => x.overdue).length; sub = nLate ? `Result · score not found for ${nLate} game${nLate === 1 ? "" : "s"}` : "Result · waiting for the last games"; }
  }
  const dayTs = /^\d{4}-\d{2}-\d{2}$/.test(String(card.day || "")) ? Date.parse(`${card.day}T12:00:00Z`) : now;
  return renderCard({ no: card.no, date: shortDate(dayTs), sub, legs, total: card.total, chance: card.chance, ...(seal ? { seal } : {}) });
}
const xLine = (card, extra = "") => `GoalDossier slip: ${card.legs.length} game${card.legs.length === 1 ? "" : "s"}, ${Number(card.total).toFixed(2)} odds${extra}\n18+. Info only, no guarantees.`;
// X cannot attach a picture to a share link, but it shows a big picture under the tweet when the shared page has "card" tags.
// So every share link points to /card/<id>, a tiny page whose picture is the very card that was posted (see server.js).
export const potdId = (day) => `p${String(day).replace(/-/g, "")}`;
export const cardShareUrl = (id, result = false) => `${SITE}/card/${id}${result ? "-r" : ""}`;
export const aiCardX = (card, extra = "", result = false) => xIntent(xLine(card, extra), cardShareUrl(card.id, result));
const aiCaption = (card, kind, outcome) => {
  const link = aiCardX(card, outcome ? ` · ${outcome}` : "", kind === "result");
  const head = kind === "result" ? `<b>🌙 GoalDossier result${outcome ? ` · ${esc(outcome)}` : ""}</b>` : card.tag === "single" ? `<b>🎯 GoalDossier single shot · ${Number(card.total).toFixed(2)} odds</b>` : `<b>🎯 GoalDossier slip · ${card.legs.length} games · ${Number(card.total).toFixed(2)} odds</b>`;
  return `${head}\n<a href="${esc(link)}">Share on X</a> · <a href="${esc(SITE)}/build-slip">Build your own</a>\n\n<i>${esc(FOOT)}</i>`;
};
export async function postAiCard(card) {
  await loadState();
  const id = card.id || `c${Date.now().toString(36)}`;
  const no = (Number(state.cardNo) || 0) + 1;
  const saved = { ...card, id, no, day: todayKey(), postedAt: new Date().toISOString(), resultsPosted: false };
  await sendPhoto(aiCardPng(saved), aiCaption(saved, "slip"), `${xLine(saved)}\n${SITE}/build-slip`);
  state.cardNo = no;
  state.cards = [...(state.cards || []), saved].filter((c) => c.day >= addDaysKey(todayKey(), -30)).slice(-200);
  await saveState();
  await dmOwnerCard(aiCardPng(saved), { text: xLine(saved), url: cardShareUrl(saved.id) });
  return saved;
}
const addDaysKey = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const cardSettled = (c, byId) => c.legs.every((l) => legMark(l, byId).state !== "open");
// Ready to post: every game has its final score, or has been over for 4 hours with no score found. Never earlier,
// so a result card is not posted with games still to be played.
const cardReady = (c, byId, now) => c.legs.every((l) => { const k = legMark(l, byId, now); return k.state !== "open" || !!k.score || k.overdue; });
export async function postCardResults(matches, { force = false, now = Date.now() } = {}) {
  await loadState();
  const byId = new Map(matches.map((m) => [m.id, m]));
  const todo = (state.cards || []).filter((c) => !c.resultsPosted && (force || (cardReady(c, byId, now) && (minutesNow(now) >= RESULTS_AFTER || c.day < todayKey()))));
  let n = 0;
  for (const c of todo) {
    const png = aiCardPng(c, { matches, result: true, now });
    c.marks = c.legs.map((l) => legMark(l, byId, now));
    const st = c.marks.map((x) => x.state), outcome = st.includes("lost") ? "LOST" : st.every((x) => x === "won") ? "WON" : "";
    await sendPhoto(png, aiCaption(c, "result", outcome), `${xLine(c, outcome ? ` · ${outcome}` : "")}\n${SITE}/track-record`);
    c.resultsPosted = true; n++;
    await saveState();
    await dmOwnerCard(png, { text: xLine(c, outcome ? ` · ${outcome}` : ""), url: cardShareUrl(c.id, true), label: "🐦 Share the result on X" });
  }
  return { posted: n };
}
export async function aiCardsToday() { await loadState(); return (state.cards || []).filter((c) => c.day === todayKey()); }

// ---------- results ----------
function verdict(p, byId, now = Date.now()) {
  const fin = finalOf(p, byId.get(p.id));
  if (!fin) return { state: "open", score: null, overdue: overdue(p, now) };
  const s = judge(p.k, fin[0], fin[1], true);
  return { state: s === "won" || s === "lost" ? s : "open", score: `${fin[0]}-${fin[1]}`, overdue: false };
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
// every game is either settled or has been over for 4 hours (nothing is still to be played)
const allDue = (st, matches, now) => {
  const byId = new Map(matches.map((m) => [m.id, m]));
  return [...st.banker, ...(st.acca ? st.acca.legs : [])].every((p) => { const v = verdict(p, byId, now); return v.state !== "open" || !!v.score || v.overdue; });
};
// The games the bot is still waiting on (posted picks and slips without a final score yet). The server only asks odds-api
// for the score of these, so the extra lookups stay few.
// The games still waiting for a final score, as match-like stubs (id, kick-off, teams). They are kept here, not on the board,
// because the board only lists today's games: a game from yesterday or earlier is no longer on it, and its score was never looked up.
export async function tgWatchStubs() {
  await loadState();
  const out = new Map();
  const stub = (p) => ({ id: Number(p.id), ts: tsOf(p.t ?? p.ts), home: { name: p.h ?? p.home }, away: { name: p.a ?? p.away } });
  for (const c of state.cards || []) if (!c.resultsPosted) for (const l of c.legs || []) if (!l.fin && !out.has(Number(l.id))) out.set(Number(l.id), stub(l));
  if (state.morningDay && state.resultsDay !== state.morningDay) for (const p of [...(state.banker || []), ...(state.acca ? state.acca.legs || [] : [])]) if (!p.fin && !out.has(Number(p.id))) out.set(Number(p.id), stub(p));
  return [...out.values()];
}
export async function tgWatchIds() {
  return new Set((await tgWatchStubs()).map((s) => s.id));
}
// Keeps a copy of each posted pick's final score the first time the game is seen finished.
async function rememberScores(matches) {
  await loadState();
  const byId = new Map(matches.map((m) => [m.id, m]));
  let changed = false;
  const keep = (l) => { if (l.fin) return; const m = byId.get(l.id); if (m && m.res && m.res.state === "ft" && m.res.h != null && m.res.a != null) { l.fin = [m.res.h, m.res.a]; changed = true; } };
  for (const c of state.cards || []) if (!c.resultsPosted) (c.legs || []).forEach(keep);
  if (state.morningDay && state.resultsDay !== state.morningDay) { (state.banker || []).forEach(keep); if (state.acca) (state.acca.legs || []).forEach(keep); }
  if (changed) await saveState();
}

// ---------- the two posts ----------
// build(matches, upcoming) is supplied by the server: it returns { banker: [rankPicks items], acca: resolveAcca result | null }.
export async function postMorning(matches, upcoming, build, { force = false } = {}) {
  await loadState();
  const today = todayKey();
  if (!force && state.morningDay === today) return { skipped: "already posted today" };
  const b = build(matches, upcoming);
  const picks = { banker: b.banker.slice(0, BANKERS).map(snapBanker), acca: b.acca ? { total: Number(b.acca.total), legs: b.acca.legs.map(snapLeg) } : null };
  if (!picks.banker.length && !picks.acca) return { skipped: "no picks to post yet" };
  const next = { ...state, morningDay: today, banker: picks.banker, acca: picks.acca, resultsDay: null };
  state = next;
  state.potdHist = Object.fromEntries(Object.entries(state.potdHist || {}).filter(([d]) => d >= addDaysKey(today, -30)));
  const txt = morningText(picks);
  let first = true;
  for (const kind of ["banker", "acca"]) {
    if (kind === "banker" ? !picks.banker.length : !picks.acca) continue;
    let png = null;
    try { state.cardNo = (Number(state.cardNo) || 0) + 1; state[kind === "banker" ? "bankerNo" : "accaNo"] = state.cardNo; png = kind === "banker" ? bankerCard(state) : accaCard(state); } catch (e) { tgStatus.lastError = `card: ${e.message}`; }
    if (png) await sendPhoto(png, first ? captionMorning() : `<b>2 odds accumulator</b>\n\n<i>${esc(FOOT)}</i>`, first ? txt : undefined);
    else if (first) await sendText(txt);
    first = false;
  }
  if (picks.banker.length) { state.potdHist[today] = { banker: picks.banker, bankerNo: state.bankerNo, final: null }; await dmOwner(xIntent(xMorningText(state), cardShareUrl(potdId(today))), "🐦 Share today's picks on X", xMorningText(state)); }
  await saveState();
  return { posted: true, banker: picks.banker.length, acca: !!picks.acca };
}
export async function postResults(matches, { force = false } = {}) {
  await loadState();
  if (!state.morningDay || (!state.banker.length && !state.acca)) return { skipped: "nothing was posted to report on" };
  if (!force && state.resultsDay === state.morningDay) return { skipped: "results already posted" };
  const byId = new Map(matches.map((m) => [m.id, m])), marks = (p) => verdict(p, byId);
  let sent = false;
  try {
    const cards = [];
    if (state.banker.length) cards.push(bankerCard(state, { marks }));
    if (state.acca) cards.push(accaCard(state, { marks }));
    for (let i = 0; i < cards.length; i++) { await sendPhoto(cards[i], i === 0 ? captionResults() : "", i === 0 ? resultsText(state, matches) : captionResults()); sent = true; }
  } catch (e) { tgStatus.lastError = `result card: ${e.message}`; if (!sent) await sendText(resultsText(state, matches)); }
  state.resultsDay = state.morningDay;
  if (state.banker.length && state.potdHist && state.potdHist[state.morningDay]) { const v = marks(state.banker[0]); state.potdHist[state.morningDay].final = { state: v.state, score: v.score }; }
  await saveState();
  await dmOwner(xIntent(xResultsText(state, matches), state.banker.length ? cardShareUrl(potdId(state.morningDay), true) : SITE + "/track-record"), "🐦 Share the results on X", xResultsText(state, matches));
  return { posted: true };
}
export async function sendTest() {
  await sendText(`✅ GoalDossier bot is connected to this channel.\n\n<i>${esc(FOOT)}</i>`, { social: false });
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

// ---------- daily "what to write today" message (private, to the owner only) ----------
const IDEAS_AT = hm(process.env.TELEGRAM_IDEAS_TIME, 8 * 60);
export async function ideasDue(now = Date.now()) {
  if (!TOKEN || !ownerChatId()) return false;
  await loadState();
  const mins = minutesNow(now);
  return state.ideasDay !== todayKey() && mins >= IDEAS_AT && mins < IDEAS_AT + 180;
}
export async function dmIdeas(text) {
  const id = ownerChatId();
  if (!TOKEN) return { sent: false, why: "The Telegram bot token is not set." };
  if (!id) return { sent: false, why: "Your private Telegram is not connected yet. Use Connect my Telegram on the Telegram and X page." };
  try {
    const r = await fetch(`${API}/bot${TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: id, text: String(text).slice(0, 3800), parse_mode: "HTML", disable_web_page_preview: true }), signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.description || `status ${r.status}`);
    await loadState(); state.ideasDay = todayKey(); await saveState();
    return { sent: true };
  } catch (e) { tgStatus.lastError = `ideas message not sent: ${e.message}`; return { sent: false, why: e.message }; }
}

// Called every few minutes by the server. Posts the morning message once, and the results once.
let busy = false;
// ---------- GoalDossier's share of the channel ----------
// Responsibilities are split so the two sites never post the same thing: GoalDossier posts the pick of the day (above), the single shot,
// the poll and the short match notes. ZurePick posts the 2- and 3-odds slips, the slip results and the weekly record.
const SINGLE_AT = hm(process.env.TELEGRAM_SINGLE_TIME, 9 * 60);
const POLL_AT = hm(process.env.TELEGRAM_POLL_TIME, 12 * 60);
const NOTES_AT = hm(process.env.TELEGRAM_NOTES_TIME, 13 * 60);
const inSlot = (mins, at) => mins >= at && mins < at + 3 * 60; // a missed slot is skipped after 3 hours
const gameName = (m) => ({ h: m.home && m.home.name, a: m.away && m.away.name });

// One pick priced about 1.90. It goes out as a card, so tonight's result is posted on the same card automatically (postCardResults).
export async function postSingleShot(upcoming, { force = false } = {}) {
  await loadState();
  const today = todayKey();
  if (!force && state.singleDay === today) return { skipped: "already posted today" };
  const avoid = new Set((state.banker || []).map((p) => String(p.id)));
  const pool = (upcoming || []).filter((m) => dayKey(m.ts) === today && !avoid.has(String(m.id)) && m.ts > Date.now() + 30 * 60e3);
  const c = singleShotChoice(pool);
  if (!c) return { skipped: "no pick near 1.90 yet" };
  state.singleDay = today; await saveState(); // claimed before sending, so a second tick can never post it again
  const { h, a } = gameName(c.m);
  const card = { target: 1.9, total: Number(c.odd), chance: Number(c.pct) || 0, tag: "single", sub: "Single shot", legs: [{ id: c.m.id, k: c.k, h, a, lg: c.m.league && c.m.league.name, t: c.m.ts, pick: c.label, odd: Number(c.odd), pct: Number(c.pct) || 0 }] };
  try { await postAiCard(card); return { posted: true }; } catch (e) { state.singleDay = null; await saveState(); throw e; }
}
// Short notes on the day's strongest games, written from the model's numbers.
export async function postNotes(upcoming, { force = false } = {}) {
  await loadState();
  const today = todayKey();
  if (!force && state.notesDay === today) return { skipped: "already posted today" };
  const rows = potdRank((upcoming || []).filter((m) => dayKey(m.ts) === today && m.ts > Date.now())).filter((r) => Number(r.x.odd) >= 1.15).slice(0, 4); // skip near-certain picks priced 1.03 and the like
  if (!rows.length) return { skipped: "no games to write about" };
  state.notesDay = today; await saveState();
  const lines = rows.map(({ m, x }) => { const { h, a } = gameName(m); return `⚽ <b>${esc(h)} v ${esc(a)}</b> · ${esc(clock(m.ts))}\n    Model leans: ${esc(x.label)} (${Number(x.pct) || 0}%)${Number(x.odd) > 1 ? ` · odds ${esc(fmtOdd(x.odd))}` : ""}`; });
  const text = `<b>📝 GoalDossier match notes · ${esc(longDate(Date.now()))}</b>\n\n${lines.join("\n\n")}\n\nFull previews: ${SITE}\n\n<i>${esc(FOOT)}</i>`;
  try { await sendText(text); return { posted: true }; } catch (e) { state.notesDay = null; await saveState(); throw e; }
}
// A tap-to-vote poll on the biggest game still to come (the cheapest way to make a channel busy).
export async function postPoll(upcoming, { force = false } = {}) {
  await loadState();
  const today = todayKey();
  if (!force && state.pollDay === today) return { skipped: "already posted today" };
  const row = potdRank((upcoming || []).filter((m) => dayKey(m.ts) === today && m.ts > Date.now() + 60 * 60e3))[0];
  if (!row) return { skipped: "no game for a poll" };
  state.pollDay = today; await saveState();
  const { h, a } = gameName(row.m);
  try {
    const r = await fetch(`${API}/bot${TOKEN}/sendPoll`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: CHAT, question: `${h} v ${a}: who wins? (${clock(row.m.ts)})`.slice(0, 300), options: [h, "Draw", a].map((x) => String(x).slice(0, 100)), is_anonymous: true }), signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(`Telegram refused the poll (${r.status}${j.description ? `: ${j.description}` : ""})`);
    return { posted: true };
  } catch (e) { state.pollDay = null; await saveState(); throw e; }
}
const guarded = async (name, fn) => { try { await fn(); } catch (e) { tgStatus.lastError = `${name}: ${e.message}`; console.error(`Telegram ${name}:`, e.message); } };

export async function tgTick(matches, upcoming, build, now = Date.now()) {
  if (!TOKEN || busy) return;
  busy = true;
  try {
    await loadState();
    const mins = minutesNow(now), today = todayKey();
    if (state.morningDay !== today && mins >= MORNING && mins < MORNING_END) await postMorning(matches, upcoming, build);
    if (state.singleDay !== today && inSlot(mins, SINGLE_AT)) await guarded("single shot", () => postSingleShot(upcoming));
    if (state.pollDay !== today && inSlot(mins, POLL_AT)) await guarded("poll", () => postPoll(upcoming));
    if (state.notesDay !== today && inSlot(mins, NOTES_AT)) await guarded("notes", () => postNotes(upcoming));
    await rememberScores(matches);
    if ((state.cards || []).some((c) => !c.resultsPosted)) await postCardResults(matches, { now });
    const posted = state.morningDay && state.resultsDay !== state.morningDay && (state.banker.length || state.acca);
    if (posted) {
      // Post once every game has its score. If a score is still missing at midnight, keep waiting (it used to post at 00:00 with an
      // hourglass); at TELEGRAM_RESULTS_WAIT_UNTIL the next morning (default 11:00) post anyway, with whatever is known.
      const pastDay = state.morningDay < today;
      const settled = allSettled(state, matches);
      const giveUp = pastDay && (mins >= WAIT_UNTIL || state.morningDay < dayKey(now - 864e5));
      if ((settled && (pastDay || mins >= RESULTS_AFTER)) || giveUp) await postResults(matches);
    }
  } catch (e) { tgStatus.lastError = e.message; console.error("Telegram:", e.message); }
  finally { busy = false; }
}

// The picture and the words for a share page: /card/<id> (the slip as posted) or /card/<id>-r (the result). Returns null for an unknown id.
export async function publicCard(id, matches = []) {
  const m = /^(c[a-z0-9]+|p\d{8})(-r)?$/.exec(String(id));
  if (!m) return null;
  await loadState();
  const result = !!m[2];
  if (m[1][0] === "c") {
    const c = (state.cards || []).find((x) => x.id === m[1]) || drafts.get(m[1]);
    if (!c) return null;
    const png = aiCardPng(c, { matches: result && !c.marks ? matches : null, result });
    const head = `${c.legs.length} game${c.legs.length === 1 ? "" : "s"} · ${Number(c.total).toFixed(2)} odds`;
    return { png, title: result ? `GoalDossier result · ${head}` : `GoalDossier slip · ${head}`, desc: result ? "Every game marked. Wins and losses, all shown." : `Chance ${c.chance}%. Estimates, not guarantees. 18+.` };
  }
  const day = `${m[1].slice(1, 5)}-${m[1].slice(5, 7)}-${m[1].slice(7, 9)}`, h = (state.potdHist || {})[day];
  if (!h) return null;
  const st = { banker: h.banker, bankerNo: h.bankerNo };
  const byId = result && !h.final ? new Map(matches.map((x) => [x.id, x])) : null;
  const marks = result ? (h.final ? () => h.final : (p) => verdict(p, byId)) : null;
  const png = bankerCard(st, { marks, now: Date.parse(`${day}T12:00:00Z`) });
  return { png, title: result ? "GoalDossier pick of the day · result" : "GoalDossier pick of the day", desc: result ? "The result, marked on the card." : "Estimates, not guarantees. 18+." };
}
