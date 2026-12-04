// accas.js - one accumulator per bet size per day.
// - Built automatically (and never gives up: see buildAccaSure in logic.js).
// - Kept steady: once any leg has kicked off, the legs are frozen so scores and results show on the card.
// - Can be set by hand from /admin. A hand-made slip always wins over the automatic one.
// Saved in Supabase table acca_slips when SUPABASE_URL and SUPABASE_SERVICE_KEY are set. Without them it lives in memory
// only, so a restart of the site forgets it (the automatic slip is simply rebuilt).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildAccaSure, marketsOf, pickState, todayKey, dayKey, addDays } from "./logic.js";

const BASE = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "";
const ON = !!(BASE && KEY);
const TABLE = `${BASE}/rest/v1/acca_slips`;
export const accaStatus = { on: ON, ready: !ON, loaded: 0, saved: 0, lastError: null, degraded: false };

// Backup copy on the server's own disk. It covers restarts when the database is off or not answering. (Render wipes the disk on a new
// deploy, so the database stays the real home of the history; this only stops a quiet restart from emptying the last 3 days.)
const CACHE_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), ".acca-cache.json");
let cacheAt = 0, cacheTimer = null;
function writeCache() {
  cacheTimer = null; cacheAt = Date.now();
  try {
    const t = todayKey(), keep = new Set([-3, -2, -1, 0, 1, 2].map((n) => addDays(t, n)));
    fs.writeFileSync(CACHE_FILE, JSON.stringify([...state.values()].filter((r) => keep.has(r.day))));
  } catch { /* read-only disk: nothing to do */ }
}
function saveCache() {
  if (cacheTimer) return;
  cacheTimer = setTimeout(writeCache, Math.max(1000, 20e3 - (Date.now() - cacheAt)));
  if (cacheTimer.unref) cacheTimer.unref();
}
function readCache() {
  try {
    for (const r of JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"))) {
      const key = `${r.day}|${r.slug}`;
      if (r && r.day && r.slug && Array.isArray(r.legs) && !state.has(key)) state.set(key, { day: r.day, slug: r.slug, mode: r.mode, frozen: !!r.frozen, tier: r.tier || 0, legs: r.legs });
    }
  } catch { /* first run */ }
}

const state = new Map(); // "day|slug" -> { day, slug, mode, frozen, tier, legs }
if (!ON) readCache();   // no database: at least survive a quiet restart
let latest = new Map();  // board matches by id (with live score and result attached)
let scoreFn = (m) => m;

async function sb(url, opt = {}) {
  const r = await fetch(url, {
    ...opt,
    headers: { apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { authorization: `Bearer ${KEY}` }), "content-type": "application/json", ...(opt.headers || {}) },
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error(`supabase answered ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// Until the saved slips have been read from the database once, the site must not write anything: an automatic slip saved
// too early would replace a hand-made one that is still waiting in the database.
let ready = !ON;
let loading = false, loadFails = 0;
const touched = new Map(); // key -> time of the last change made here, so a database re-read cannot undo a fresh change
export const accaReady = () => ready;
const fresh = (key) => Date.now() - (touched.get(key) || 0) < 60e3;

export async function loadAccas() {
  if (!ON || loading) return;
  loading = true;
  try {
    const t = todayKey();
    const rows = await sb(`${TABLE}?day=in.(${addDays(t, -3)},${addDays(t, -2)},${addDays(t, -1)},${t},${addDays(t, 1)},${addDays(t, 2)})&select=*`);
    let n = 0;
    for (const r of rows || []) {
      const key = `${r.day}|${r.slug}`, local = state.get(key);
      if (fresh(key)) continue;
      // A hand-made slip in the database always wins over what this server holds.
      if (!local || (r.mode === "manual" && (local.mode !== "manual" || sig(local.legs) !== sig(r.legs || [])))) {
        state.set(key, { day: r.day, slug: r.slug, mode: r.mode, frozen: !!r.frozen, tier: r.tier || 0, legs: r.legs || [] });
      }
      n++;
    }
    ready = true;
    accaStatus.ready = true;
    accaStatus.degraded = false;
    loadFails = 0;
    accaStatus.loaded = n;
    accaStatus.lastError = null;
    // Anything built before the database answered is saved now (an automatic slip can never replace a hand-made one).
    for (const r of state.values()) if (r.mode === "auto") persist(r);
  } catch (e) {
    accaStatus.lastError = `load: ${e.message}`;
    // The database is not answering (most often the acca_slips table has not been created). After 3 tries keep slips in memory and
    // on disk so the 3-day history still builds, and keep trying the database quietly in the background.
    if (++loadFails >= 3 && !ready) { readCache(); ready = true; accaStatus.ready = true; accaStatus.degraded = true; }
  }
  loading = false;
  if (!ready || accaStatus.degraded) setTimeout(loadAccas, accaStatus.degraded ? 5 * 60e3 : 10e3).unref?.();   // keep trying until the database answers
}
// Re-read every few minutes so this server never drifts from the saved hand-made slips.
if (ON) setInterval(loadAccas, 3 * 60e3).unref?.();

const withRetry = async (fn, tries = 4) => {
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) { accaStatus.lastError = `save: ${e.message}`; if (i === tries - 1) throw e; await new Promise((r) => setTimeout(r, [2e3, 5e3, 15e3][i] || 15e3)); }
  }
};
function persist(rec) {
  if (ready) saveCache();
  if (!ON || !ready || accaStatus.degraded) return;   // database off or down: the disk copy above is kept, the database is filled when it is back
  const row = { day: rec.day, slug: rec.slug, mode: rec.mode, frozen: rec.frozen, tier: rec.tier || 0, legs: rec.legs, updated_at: new Date().toISOString() };
  const q = `day=eq.${encodeURIComponent(rec.day)}&slug=eq.${encodeURIComponent(rec.slug)}`;
  touched.set(`${rec.day}|${rec.slug}`, Date.now());
  withRetry(async () => {
    if (rec.mode === "manual") {
      await sb(`${TABLE}?on_conflict=day,slug`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([row]) });
    } else {
      // An automatic slip can create a missing row or update an automatic one, but it can never replace a hand-made one.
      await sb(`${TABLE}?on_conflict=day,slug`, { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify([row]) });
      await sb(`${TABLE}?${q}&mode=eq.auto`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ frozen: row.frozen, tier: row.tier, legs: row.legs, updated_at: row.updated_at }) });
    }
  }).then(() => { accaStatus.saved++; accaStatus.lastError = null; }).catch(() => { /* lastError already set */ });
}
function unpersist(day, slug) {
  if (!ON) return;
  touched.set(`${day}|${slug}`, Date.now());
  withRetry(() => sb(`${TABLE}?day=eq.${encodeURIComponent(day)}&slug=eq.${encodeURIComponent(slug)}`, { method: "DELETE" })).catch(() => {});
}

// Called on every page request with the current board (live scores and results already attached).
export function setAccaContext({ matches, scoresFor }) {
  latest = new Map((matches || []).map((m) => [Number(m.id), m]));
  if (typeof scoresFor === "function") scoreFn = scoresFor;
}

const slimMatch = (m) => ({ id: m.id, ts: m.ts, kickoff: m.kickoff || null, home: m.home, away: m.away, league: m.league });
const slimLeg = (l) => ({ id: l.m.id, k: l.k, label: l.label, pct: l.pct, odd: l.odd, calc: !!l.calc, type: l.type || "pick", snap: slimMatch(l.m) });

// A stored leg back into a leg with the live match attached. Prices refresh while the match has not started.
function hydrate(leg, rec) {
  let m = latest.get(Number(leg.id)) || scoreFn(leg.snap);
  // Remember the final score the first time it is seen, so a finished slip keeps its result after the feed forgets the match.
  if (m.res && m.res.state === "ft" && m.res.h !== null && m.res.h !== undefined && m.res.a !== null && m.res.a !== undefined) {
    if (!leg.fin || leg.fin.h !== m.res.h || leg.fin.a !== m.res.a) { leg.fin = { h: m.res.h, a: m.res.a }; if (rec) rec.finChanged = true; }
  } else if (leg.fin && (!m.res || m.res.state !== "ft")) {
    m = { ...m, res: { ...(m.res || {}), state: "ft", h: leg.fin.h, a: leg.fin.a, label: "FT" } };
  }
  let { pct, odd, label, calc } = leg;
  if (!m.res || m.res.state === "pre") {
    const d = Object.values(marketsOf(m)).flat().find((x) => x.k === leg.k);
    if (d && Number(d.odd) > 1) { odd = d.odd; if (Number.isFinite(Number(d.pct))) pct = d.pct; label = d.pick || label; calc = !!d.calc; }
  }
  return { m, k: leg.k, label, pct, odd, calc, type: leg.type };
}

function pack(rec) {
  const legs = rec.legs.map((l) => hydrate(l, rec)).sort((a, b) => a.m.ts - b.m.ts);
  if (!legs.length) return null;
  // Only records that are really stored get saved (a preview of a later day is not).
  if (rec.finChanged) { rec.finChanged = false; if (state.get(keyOf(rec.slug, rec.day)) === rec) persist(rec); }
  const total = legs.reduce((p, l) => p * Number(l.odd), 1);
  const states = legs.map((l) => pickState(l.m, l.k));
  const settled = legs.every((l) => l.m.res && l.m.res.state === "ft");
  const result = states.includes("lost") ? "lost" : settled && states.every((s) => s === "won") ? "won" : null;
  const days = new Set(legs.map((l) => dayKey(l.m.ts)));
  return { legs, total, day: days.size === 1 ? [...days][0] : null, tier: rec.tier || 0, manual: rec.mode === "manual", result };
}

const keyOf = (slug, day = todayKey()) => `${day}|${slug}`;
const sig = (legs) => legs.map((l) => `${l.id}:${l.k}`).join(",");

// The slip to show for one bet size. `upcoming` = matches that have not kicked off.
export function resolveAcca(cat, upcoming, day = todayKey()) {
  if (day !== todayKey()) return previewAcca(cat, upcoming, day);
  const key = keyOf(cat.slug);
  let rec = state.get(key);
  if (rec && (rec.mode === "manual" || rec.frozen)) return pack(rec);
  // A leg counts as started if the board says so, or if its kick-off time has passed and the board no longer lists it.
  const started = (l) => { const m = latest.get(Number(l.id)); return m ? !!(m.res && m.res.state !== "pre") : !!(l.snap && l.snap.ts && l.snap.ts <= Date.now()); };
  if (rec && rec.legs.some(started)) {
    rec.frozen = true;
    persist(rec);
    return pack(rec);
  }
  const built = buildAccaSure(upcoming, cat.acca.target, cat.acca.legs);
  if (built) {
    const legs = built.legs.map(slimLeg);
    if (!ready) return pack({ day: todayKey(), slug: cat.slug, mode: "auto", frozen: false, tier: built.tier, legs });   // shown, but not kept yet
    if (!rec || sig(rec.legs) !== sig(legs)) {
      rec = { day: todayKey(), slug: cat.slug, mode: "auto", frozen: false, tier: built.tier, legs };
      state.set(key, rec);
      persist(rec);
    } else rec.tier = built.tier;
    return pack(rec);
  }
  return rec ? pack(rec) : null;
}

export const recordFor = (slug, day = todayKey()) => state.get(keyOf(slug, day)) || null;

// The last few days' slips for one bet size, newest first, for the track record under the slip on its page.
// A day with no stored slip comes back with acca = null.
export function historyAcca(cat, n = 3) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const day = addDays(todayKey(), -i), rec = state.get(keyOf(cat.slug, day));
    out.push({ day, acca: rec ? pack(rec) : null });
  }
  return out;
}

// Called by the 3-minute background job. Past days' slips are only looked at when a visitor opens a page, and the feed forgets a
// finished game after a while, so without this a late game would never get its final score recorded.
export function settleHistory(n = 3) {
  const t = todayKey();
  for (const r of [...state.values()]) {
    if (r.day >= t || r.day < addDays(t, -n)) continue;
    pack(r);   // records the final score of every finished leg and saves it (pack does that itself)
    if (!r.frozen && r.mode === "auto") { r.frozen = true; persist(r); }
  }
}

// A later day (tomorrow, the day after): the hand-made slip if there is one, otherwise what the automatic builder would make
// from that day's games. Nothing is saved until a game is added by hand. On the day itself resolveAcca takes over.
function previewAcca(cat, upcoming, day) {
  const rec = state.get(keyOf(cat.slug, day));
  if (rec) return pack(rec);
  const built = buildAccaSure(upcoming.filter((m) => dayKey(m.ts) === day), cat.acca.target, cat.acca.legs);
  return built ? pack({ day, slug: cat.slug, mode: "auto", frozen: false, tier: built.tier, legs: built.legs.map(slimLeg) }) : null;
}

// ---------- hand-made slips (admin) ----------
function seedLegs(cat, upcoming, day = todayKey()) {
  const rec = state.get(keyOf(cat.slug, day));
  if (rec) return rec.legs.slice();
  const a = resolveAcca(cat, upcoming, day);
  return a ? a.legs.map(slimLeg) : [];
}
function saveManual(cat, legs, day = todayKey()) {
  const key = keyOf(cat.slug, day);
  if (!legs.length) { state.delete(key); unpersist(day, cat.slug); return; }
  const rec = { day, slug: cat.slug, mode: "manual", frozen: true, tier: 0, legs };
  state.set(key, rec);
  persist(rec);
}
export function addLeg(cat, upcoming, match, k, day = todayKey()) {
  if (!ready) return false;
  const d = Object.values(marketsOf(match)).flat().find((x) => x.k === k && Number(x.odd) > 1);
  if (!d) return false;
  const legs = seedLegs(cat, upcoming, day).filter((l) => Number(l.id) !== Number(match.id));
  if (legs.length >= 20) return false;
  legs.push({ id: match.id, k: d.k, label: d.pick, pct: Number.isFinite(Number(d.pct)) ? Number(d.pct) : 0, odd: Number(d.odd), calc: !!d.calc, type: "pick", snap: slimMatch(match) });
  saveManual(cat, legs, day);
  return true;
}
export function removeLeg(cat, upcoming, matchId, day = todayKey()) {
  if (!ready) return false;
  const legs = seedLegs(cat, upcoming, day);
  const next = legs.filter((l) => Number(l.id) !== Number(matchId));
  if (next.length === legs.length) return false;
  saveManual(cat, next, day);
  return true;
}
// Back to the automatic slip.
export function resetAuto(cat, day = todayKey()) {
  if (!ready) return false;
  state.delete(keyOf(cat.slug, day));
  unpersist(day, cat.slug);
  return true;
}
