// fixtures.js - upcoming and finished matches from OUR Supabase `fixtures` table (filled by odds-api/jobs/fetchFixtures.js
// from football-data.org every few hours). Team pages use it so they never depend on the live board's daily allowance.
// Matches from this table get ids that start at FIXTURE_ID_OFFSET, so they can never clash with board ids.
// Their league id is null, which makes the page link to the leagues index instead of a league page that may not exist.
// Without SUPABASE_URL and a key, this file does nothing.

export const FIXTURE_ID_OFFSET = 1000000000;

const BASE = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "";
const TABLE = `${BASE}/rest/v1/fixtures`;
const CACHE_MS = 5 * 60 * 1000;

import { sameTeam } from "./logic.js";

const cache = new Map(); // range key -> { at, list }

const headers = () => ({ apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { authorization: `Bearer ${KEY}` }) });

// Turns one fixtures row into the match shape the pages use.
export function toMatch(r) {
  const ts = Date.parse(r.utc_date);
  const finished = r.status === "FINISHED" && r.home_score != null && r.away_score != null;
  return {
    id: FIXTURE_ID_OFFSET + Number(r.id),
    ts: Number.isFinite(ts) ? ts : 0,
    kickoff: r.utc_date || null,
    status: r.status || null,
    league: { id: null, name: r.competition || "Football", logo: r.competition_emblem || null, code: r.competition_code || null },
    home: { id: r.home_team_id ?? null, name: r.home_team || "Home", logo: r.home_crest || null },
    away: { id: r.away_team_id ?? null, name: r.away_team || "Away", logo: r.away_crest || null },
    score: finished ? { home: Number(r.home_score), away: Number(r.away_score) } : null,
    res: finished ? { state: "post", h: Number(r.home_score), a: Number(r.away_score), label: "FT" } : { state: "pre" },
    odds: null,
    prediction: null,
    fromFixtures: true
  };
}

// All fixture matches with kick-off between from and to (ISO strings). Cached for five minutes.
export async function fixtureMatches(from, to) {
  if (!BASE || !KEY) return [];
  const key = `${from}|${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.list;
  const url = `${TABLE}?select=*&utc_date=gte.${encodeURIComponent(from)}&utc_date=lt.${encodeURIComponent(to)}&order=utc_date.asc&limit=3000`;
  const r = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`fixtures answered ${r.status}`);
  const list = (await r.json()).map(toMatch);
  cache.set(key, { at: Date.now(), list });
  return list;
}

// Which football-data competition a league name belongs to (same names the odds-api standings fallback uses).
const CODE_BY_NAME = [
  [/^(english |england )?premier league$/i, "PL"],
  [/^(la ?liga|laliga|primera division)$/i, "PD"],
  [/^serie a$/i, "SA"],
  [/^bundesliga$/i, "BL1"],
  [/^(uefa )?champions league$/i, "CL"]
];
export function codeForLeague(name) {
  const hit = CODE_BY_NAME.find(([re]) => re.test(String(name || "").trim()));
  return hit ? hit[1] : null;
}

// Gives a match the final score from our fixtures table when the live feed has the match as finished but without a score.
// Matches are paired by kick-off within six hours and the same two clubs.
export function attachFixtureScores(list, fixtures) {
  const done = (fixtures || []).filter((f) => f.score);
  return list.map((m) => {
    if (m.res && m.res.state === "post" && Number.isFinite(Number(m.res.h)) && Number.isFinite(Number(m.res.a))) return m;
    if (!m.ts || !m.home || !m.away) return m;
    const f = done.find((x) => Math.abs(x.ts - m.ts) < 6 * 36e5 && sameTeam(x.home.name, m.home.name) && sameTeam(x.away.name, m.away.name));
    return f ? { ...m, score: f.score, res: f.res } : m;
  });
}

// One fixture match by its site id (FIXTURE_ID_OFFSET + football-data id), or null.
export async function getFixtureMatch(id) {
  if (!BASE || !KEY || !(id >= FIXTURE_ID_OFFSET)) return null;
  const r = await fetch(`${TABLE}?select=*&id=eq.${id - FIXTURE_ID_OFFSET}&limit=1`, { headers: headers(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`fixtures answered ${r.status}`);
  const rows = await r.json();
  return rows[0] ? toMatch(rows[0]) : null;
}

// One club's finished games straight from our fixtures table, newest first. A window scan can miss a club
// (row cap, slow answer), so this asks for the club by name instead. The caller checks the names again.
const GENERIC = new Set(["united", "city", "town", "athletic", "atletico", "sporting", "real", "club", "football", "rovers", "wanderers", "albion", "hotspur", "county", "palace"]);
const nameWord = (name) => {
  const w = String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter((t) => t.length >= 4 && !GENERIC.has(t));
  return w.sort((a, b) => b.length - a.length)[0] || "";
};
const clubCache = new Map(); // "word|beforeDay" -> { at, list }
export async function clubResults(name, beforeIso, limit = 30) {
  const word = nameWord(name);
  if (!BASE || !KEY || !word) return [];
  const key = `${word}|${String(beforeIso).slice(0, 10)}`;
  const hit = clubCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.list;
  const url = `${TABLE}?select=*&status=eq.FINISHED&utc_date=lt.${encodeURIComponent(beforeIso)}&or=(home_team.ilike.*${word}*,away_team.ilike.*${word}*)&order=utc_date.desc&limit=${limit}`;
  const r = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`fixtures answered ${r.status}`);
  const list = (await r.json()).map(toMatch).filter((x) => x.score);
  if (clubCache.size > 200) clubCache.clear();
  clubCache.set(key, { at: Date.now(), list });
  return list;
}
