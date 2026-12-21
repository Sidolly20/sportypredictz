// store.js - keeps a copy of matches and results in YOUR Supabase, so pages keep working when odds-api is
// asleep, slow or down. Uses the same SUPABASE_URL and SUPABASE_SERVICE_KEY as pickLog.js.
// Without them this file does nothing and the site behaves exactly as before.

import { dayKey } from "./logic.js";

const BASE = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "";
export const STORE_ON = !!(BASE && KEY);
const TABLE = `${BASE}/rest/v1/match_store`;
const KEEP_DAYS = Number(process.env.STORE_KEEP_DAYS || 14);
// Finished matches are the site's archive, so they are kept for good. Set STORE_KEEP_FINAL_DAYS=N to prune them after N days (0 = never).
const KEEP_FINAL_DAYS = Number(process.env.STORE_KEEP_FINAL_DAYS || 0);
const isFinished = (m) => !!m && !!m.res && (m.res.state === "ft" || m.res.state === "post") && (m.score ? m.score.home != null : m.res.h != null);

export const storeStatus = { on: STORE_ON, saved: 0, loaded: 0, lastSaved: null, lastError: null };

// Once a match's full-time score is saved, a later pre-match copy must never overwrite it.
const finalSaved = new Set();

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

const rowOf = (m, final) => ({
  id: Number(m.id),
  day: dayKey(m.ts),
  kickoff: new Date(m.ts).toISOString(),
  final,
  data: m,
  updated_at: new Date().toISOString()
});

async function upsert(list, final) {
  const rows = list.filter((m) => m && m.id != null && m.ts).map((m) => rowOf(m, final));
  for (let i = 0; i < rows.length; i += 100) {
    await sb(`${TABLE}?on_conflict=id`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 100))
    });
  }
  storeStatus.saved += rows.length;
  storeStatus.lastSaved = new Date().toISOString();
  storeStatus.lastError = null;
}

// A finished match from the results feed has no prediction or odds. Carry them over from the copy we saved before kick-off,
// so the played match page keeps "our pick vs the result".
async function withEarlierPicks(list) {
  const need = list.filter((m) => !m.prediction || !m.odds).map((m) => Number(m.id)).filter(Number.isFinite);
  if (!need.length) return list;
  const prev = new Map();
  try {
    for (let i = 0; i < need.length; i += 100) {
      const rows = await sb(`${TABLE}?id=in.(${need.slice(i, i + 100).join(",")})&select=id,data`);
      for (const r of rows || []) if (r && r.data) prev.set(Number(r.id), r.data);
    }
  } catch (e) { storeStatus.lastError = e.message; }
  return list.map((m) => { const o = prev.get(Number(m.id)); return o ? { ...m, prediction: m.prediction ?? o.prediction ?? null, odds: m.odds ?? o.odds ?? null } : m; });
}

// Upcoming and live matches (the board, and single matches fetched from odds-api).
export async function saveMatches(list) {
  if (!STORE_ON) return;
  const todo = (list || []).filter((m) => m && !finalSaved.has(Number(m.id)));
  try {
    const done = todo.filter(isFinished), rest = todo.filter((m) => !isFinished(m));
    if (rest.length) await upsert(rest, false);
    if (done.length) { await upsert(await withEarlierPicks(done), true); done.forEach((m) => finalSaved.add(Number(m.id))); }
  } catch (e) { storeStatus.lastError = e.message; console.error("Store save:", e.message); }
}

// Finished matches with their full-time score (odds-api /v1/results).
export async function saveResults(list) {
  if (!STORE_ON) return;
  const done = (list || []).filter((m) => m && m.id != null && !finalSaved.has(Number(m.id)));
  if (!done.length) return;
  try {
    await upsert(await withEarlierPicks(done), true);
    done.forEach((m) => finalSaved.add(Number(m.id)));
  } catch (e) { storeStatus.lastError = e.message; console.error("Store save results:", e.message); }
}

const rowsToMatches = (rows) => (rows || []).map((r) => r.data).filter(Boolean);

// Matches whose kick-off day is between two dates (inclusive). Used to warm the board on a cold start.
// Past windows are reused for an hour (saves database traffic). Concurrent requests share one load.
const windows = new Map();
export async function loadMatchesBetween(fromKey, toKey) {
  if (toKey > new Date().toISOString().slice(0, 10)) return loadWindow(fromKey, toKey);
  const key = `${fromKey}|${toKey}`, hit = windows.get(key);
  if (hit && Date.now() - hit.at < 36e5) return [...(await hit.p)];
  if (windows.size > 8) windows.clear();
  const entry = { at: Date.now() };
  entry.p = loadWindow(fromKey, toKey).then((list) => { if (list.length) return list; entry.at = 0; return hit ? hit.p : list; });
  windows.set(key, entry);
  return [...(await entry.p)];
}
async function loadWindow(fromKey, toKey) {
  if (!STORE_ON) return [];
  try {
    const rows = await sb(`${TABLE}?and=(day.gte.${fromKey},day.lte.${toKey})&select=data&order=kickoff.desc&limit=1000`);
    const list = rowsToMatches(rows.reverse());
    storeStatus.loaded += list.length;
    return list;
  } catch (e) { storeStatus.lastError = e.message; return []; }
}

// One match by id, used when odds-api no longer knows it.
export async function loadMatch(id) {
  if (!STORE_ON) return null;
  try {
    const rows = await sb(`${TABLE}?id=eq.${Number(id)}&select=data&limit=1`);
    return rowsToMatches(rows)[0] || null;
  } catch (e) { storeStatus.lastError = e.message; return null; }
}

// Finished matches from the last few days. Cached for a minute, and the old copy is kept if Supabase is slow.
let finCache = { at: 0, v: [] };
export async function loadFinished(days = 3) {
  if (!STORE_ON) return [];
  if (Date.now() - finCache.at < 60 * 1000) return finCache.v;
  try {
    const from = dayKey(Date.now() - days * 864e5);
    const rows = await sb(`${TABLE}?final=eq.true&day=gte.${from}&select=data&order=kickoff.desc&limit=200`);
    finCache = { at: Date.now(), v: rowsToMatches(rows) };
    return finCache.v;
  } catch (e) { storeStatus.lastError = e.message; return finCache.v; }
}

// Removes rows older than STORE_KEEP_DAYS so the table stays small.
export async function pruneStore() {
  if (!STORE_ON) return;
  try {
    const cut = dayKey(Date.now() - KEEP_DAYS * 864e5);
    await sb(`${TABLE}?day=lt.${cut}&final=eq.false`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
    if (KEEP_FINAL_DAYS > 0) await sb(`${TABLE}?day=lt.${dayKey(Date.now() - KEEP_FINAL_DAYS * 864e5)}&final=eq.true`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
    await sb(`${BASE}/rest/v1/standings_snapshot?snap_day=lt.${dayKey(Date.now() - 60 * 864e5)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  } catch (e) { storeStatus.lastError = e.message; }
}

export function startStoreJanitor() {
  if (!STORE_ON) return;
  setTimeout(pruneStore, 60 * 1000).unref?.();
  setInterval(pruneStore, 6 * 3600 * 1000).unref?.();
}

// ---------- daily standings snapshots (for climbers and sinkers) ----------
const snapSaved = new Set(); // league|day already saved in this process
export async function saveSnapshot(leagueId, groups) {
  if (!STORE_ON || leagueId == null || !groups || !groups.length) return;
  const day = dayKey(Date.now());
  const key = `${leagueId}|${day}`;
  if (snapSaved.has(key)) return;
  snapSaved.add(key);
  const rows = (groups[0].rows || []).map((r) => ({ team: r.team, pos: r.pos, p: r.p, pts: r.pts, gd: Number.isFinite(r.gd) ? r.gd : null }));
  if (rows.length < 4) return;
  try {
    await sb(`${BASE}/rest/v1/standings_snapshot?on_conflict=league_id,snap_day`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify([{ league_id: Number(leagueId), snap_day: day, rows }])
    });
  } catch (e) { storeStatus.lastError = e.message; }
}

// The most recent snapshot on or before (today minus daysAgo). Returns null if none exists yet.
export async function loadSnapshotNear(leagueId, daysAgo = 7) {
  if (!STORE_ON || leagueId == null) return null;
  try {
    const target = dayKey(Date.now() - daysAgo * 864e5);
    const rows = await sb(`${BASE}/rest/v1/standings_snapshot?league_id=eq.${Number(leagueId)}&snap_day=lte.${target}&select=snap_day,rows&order=snap_day.desc&limit=1`);
    return rows && rows[0] ? { day: rows[0].snap_day, rows: rows[0].rows } : null;
  } catch (e) { storeStatus.lastError = e.message; return null; }
}

// ---------- Weekend snapshot: saved once per week, never refreshed until the weekend is over ----------
// Table (run once in Supabase): create table if not exists weekend_snapshot (week_key text primary key, payload jsonb not null, saved_at timestamptz not null default now());
export async function saveWeekend(weekKey, matches) {
  if (!STORE_ON || !matches || !matches.length) return false;
  try {
    await sb(`${BASE}/rest/v1/weekend_snapshot?on_conflict=week_key`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify([{ week_key: weekKey, payload: matches }])
    });
    return true;
  } catch (e) { storeStatus.lastError = e.message; return false; }
}
export async function loadWeekend(weekKey) {
  if (!STORE_ON) return null;
  try {
    const rows = await sb(`${BASE}/rest/v1/weekend_snapshot?week_key=eq.${encodeURIComponent(weekKey)}&select=payload&limit=1`);
    return rows && rows[0] && Array.isArray(rows[0].payload) ? rows[0].payload : null;
  } catch (e) { storeStatus.lastError = e.message; return null; }
}

// ---------- results archive ----------
// Days (newest first) that have finished matches, with how many: [{ day: "2026-12-13", count: 24 }].
export async function loadFinishedDays(days = 90) {
  if (!STORE_ON) return [];
  try {
    const rows = await sb(`${TABLE}?final=eq.true&day=gte.${dayKey(Date.now() - days * 864e5)}&select=day&order=day.desc&limit=6000`);
    const n = new Map();
    for (const r of rows || []) n.set(r.day, (n.get(r.day) || 0) + 1);
    return [...n].map(([day, count]) => ({ day, count }));
  } catch (e) { storeStatus.lastError = e.message; return []; }
}

// Every finished match whose kick-off day is `day`.
export async function loadFinishedOnDay(day) {
  if (!STORE_ON) return [];
  try {
    const rows = await sb(`${TABLE}?final=eq.true&day=eq.${encodeURIComponent(day)}&select=data&order=kickoff.asc&limit=500`);
    return rowsToMatches(rows);
  } catch (e) { storeStatus.lastError = e.message; return []; }
}
