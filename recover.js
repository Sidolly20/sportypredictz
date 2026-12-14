// recover.js - finds the working copy of a match when its page address has gone dead.
// Match pages have two kinds of id (live board ids and permanent fixture ids). When a board id stops working,
// the same game still exists as a fixture, so we match it by the team names in the address.

const STOP = new Set(["the", "del", "real", "club", "afc", "clube", "calcio", "and"]);
const words = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));
const overlap = (slugSide, teamName) => { const a = new Set(words(slugSide)); return words(teamName).filter((w) => a.has(w)).length; };

// slug looks like "crystal-palace-vs-manchester-united"; list is fixtures (match shape). Returns the best fixture or null.
export function pickRecovered(slug, list, now = Date.now()) {
  const parts = String(slug || "").split("-vs-");
  if (parts.length !== 2) return null;
  let best = null, bestScore = 0, bestGap = Infinity;
  for (const f of list || []) {
    if (!f || !f.home || !f.away || !f.ts) continue;
    const h = overlap(parts[0], f.home.name), a = overlap(parts[1], f.away.name);
    if (h < 1 || a < 1) continue;
    const score = h + a, gap = Math.abs(f.ts - now);
    if (score > bestScore || (score === bestScore && gap < bestGap)) { best = f; bestScore = score; bestGap = gap; }
  }
  return best;
}
