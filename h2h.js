// h2h.js - full head-to-head history for a pair of teams, from every finished match we store.
// One compact index is built from the store once a day. Each match page then asks it for the
// last few meetings, so a pair that met last season still shows its record.
import { loadFinishedPairRows } from "./store.js";

const DAY = 24 * 3600 * 1000;
let idx = { at: 0, map: null };

// Club names are matched loosely: case, punctuation, and "FC" / "CF" are ignored.
const norm = (s) => String(s || "").toLowerCase().replace(/\b(fc|cf)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const keyOf = (a, b) => [norm(a), norm(b)].sort().join("|");
const num = (x) => (x === null || x === undefined || x === "" ? null : Number(x));

async function index() {
  if (idx.map && Date.now() - idx.at < DAY) return idx.map;
  const rows = await loadFinishedPairRows();
  const map = new Map();
  for (const r of rows) {
    const hs = num(r.sh ?? r.rh), as = num(r.sa ?? r.ra);
    if (!Number.isFinite(hs) || !Number.isFinite(as) || !r.hn || !r.an || !r.kickoff) continue;
    const ts = Date.parse(r.kickoff);
    if (!Number.isFinite(ts)) continue;
    const k = keyOf(r.hn, r.an);
    const list = map.get(k) || [];
    // The same match can be stored twice under different ids and spellings (e.g. "Newcastle United FC" and
    // "Newcastle United"). Keep one copy: same pair of clubs within an hour.
    if (list.some((x) => Math.abs(x.ts - ts) < 36e5)) { map.set(k, list); continue; }
    list.push({ id: r.id, ts, home: { name: r.hn }, away: { name: r.an }, league: { name: r.ln || "" }, score: { home: hs, away: as }, res: { h: hs, a: as, state: "ft" } });
    map.set(k, list);
  }
  for (const list of map.values()) list.sort((a, b) => b.ts - a.ts);
  idx = { at: Date.now(), map };
  return map;
}

// The last `n` meetings between two clubs before `beforeTs`, newest first. Either home/away order counts.
export async function meetingsFor(homeName, awayName, beforeTs, n = 5) {
  const map = await index();
  const list = map.get(keyOf(homeName, awayName)) || [];
  return list.filter((x) => x.ts < beforeTs).slice(0, n);
}

// Every stored finished match, oldest first, with duplicates removed. Used by the trend articles.
export async function allFinished() {
  const map = await index();
  const out = [];
  for (const list of map.values()) out.push(...list);
  return out.sort((a, b) => a.ts - b.ts);
}
