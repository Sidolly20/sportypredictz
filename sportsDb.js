// sportsDb.js - club facts from TheSportsDB (free public key 123 by default; set THESPORTSDB_KEY to use your own).
// Each club is looked up once a month and saved in Supabase (table team_info). Visitors never trigger a lookup:
// pages read the saved copy from memory, which is loaded from Supabase at start-up.
// Without SUPABASE_URL and a key, this file does nothing and the site behaves as before.

const BASE = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "";
const SB_ON = !!(BASE && KEY);
const TABLE = `${BASE}/rest/v1/team_info`;
const TSDB_KEY = (process.env.THESPORTSDB_KEY || "123").trim();
const TSDB = `https://www.thesportsdb.com/api/v1/json/${encodeURIComponent(TSDB_KEY)}`;
const GAP_MS = 2200;                 // the free plan allows about 30 requests a minute
const REFRESH_DAYS = 30;             // each club is looked up again after 30 days

const cache = new Map();             // slug -> saved info (or { none: true } when TheSportsDB has no match)
export const teamInfoStatus = { on: SB_ON, loaded: 0, refreshed: 0, lastRefresh: null, lastError: null };

const sbHeaders = () => ({ apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { authorization: `Bearer ${KEY}` }), "content-type": "application/json" });

export async function loadTeamInfo() {
  if (!SB_ON) return;
  try {
    const r = await fetch(`${TABLE}?select=slug,data`, { headers: sbHeaders(), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`supabase answered ${r.status}`);
    const rows = await r.json();
    for (const row of rows) cache.set(row.slug, row.data);
    teamInfoStatus.loaded = rows.length;
  } catch (e) { teamInfoStatus.lastError = `load: ${e.message}`; }
}

// Returns the saved facts for a club, or null. Only real facts are returned, never the "none" marker.
export function getTeamInfo(slug) {
  const d = cache.get(slug);
  return d && !d.none ? d : null;
}

// A club only counts as having information when TheSportsDB gives both a stadium and a description.
export function hasTeamInfo(info) {
  return !!(info && info.stadium && info.description);
}

// Cuts text at the last full sentence before max characters, so a description never ends mid-word.
function cutAtSentence(text, max = 1000) {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const end = head.lastIndexOf(". ");
  if (end > 200) return head.slice(0, end + 1);
  return head.slice(0, head.lastIndexOf(" ")) + ".";
}

// Turns one TheSportsDB team record into the facts we keep. Exported so it can be checked without a network call.
export function pickTeamFacts(t) {
  const clean = (s) => (s == null ? null : String(s).trim() || null);
  const desc = clean(t.strDescriptionEN);
  return {
    id: clean(t.idTeam),
    badge: clean(t.strTeamBadge),
    stadium: clean(t.strStadium),
    capacity: t.intStadiumCapacity ? Number(t.intStadiumCapacity) || null : null,
    founded: clean(t.intFormedYear),
    country: clean(t.strCountry),
    description: desc ? cutAtSentence(desc) : null,
    source: "TheSportsDB",
    updated: new Date().toISOString()
  };
}

async function lookup(name) {
  const r = await fetch(`${TSDB}/searchteams.php?t=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(8000) });
  if (r.status === 429) throw new Error("rate limit");
  if (!r.ok) throw new Error(`TheSportsDB answered ${r.status}`);
  const j = await r.json();
  const list = Array.isArray(j.teams) ? j.teams : [];
  const t = list.find((x) => x.strSport === "Soccer") || list[0];
  return t ? pickTeamFacts(t) : null;
}

async function save(slug, data) {
  const r = await fetch(TABLE, {
    method: "POST",
    headers: { ...sbHeaders(), Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify([{ slug, data, fetched_at: new Date().toISOString() }]),
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error(`supabase answered ${r.status}`);
}

let running = false;
// Looks up every club that is missing or older than REFRESH_DAYS. Runs in the background, never in a page request.
export async function refreshTeamInfo(teams) {
  if (!SB_ON || running) return;
  running = true;
  try {
    for (const t of teams) {
      const have = cache.get(t.slug);
      if (have && Date.now() - Date.parse(have.updated) < REFRESH_DAYS * 864e5) continue;
      try {
        const info = await lookup(t.name);
        const data = info || { none: true, updated: new Date().toISOString() };
        await save(t.slug, data);
        cache.set(t.slug, data);
        if (info) teamInfoStatus.refreshed++;
      } catch (e) {
        teamInfoStatus.lastError = `${t.slug}: ${e.message}`;
        if (e.message === "rate limit") break;   // stop for today, try again on the next run
      }
      await new Promise((r) => setTimeout(r, GAP_MS));
    }
    teamInfoStatus.lastRefresh = new Date().toISOString();
  } finally { running = false; }
}
