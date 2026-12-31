// football-data.co.uk corner connector. No API key. Season 2026/27 is folder "2627".
const SEASON = "2627";
const LEAGUES = [["PL", "E0"], ["ELC", "E1"], ["PD", "SP1"], ["SA", "I1"], ["BL1", "D1"], ["FL1", "F1"]];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export const normTeam = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.'’]/g, "").replace(/\s+/g, " ").trim();
const ALIAS_RAW = {
  "Man United": "Manchester United", "Man City": "Manchester City", "Nott'm Forest": "Nottingham Forest",
  "Wolves": "Wolverhampton", "Ath Madrid": "Atletico Madrid", "Ath Bilbao": "Athletic Bilbao",
  "Ein Frankfurt": "Eintracht Frankfurt", "Paris SG": "Paris Saint Germain"
};
const ALIASES = new Map(Object.entries(ALIAS_RAW).map(([k, v]) => [normTeam(k), normTeam(v)]));
export const canonTeam = (s) => { const n = normTeam(s); return ALIASES.get(n) || n; };

export function parseCsv(text) {
  const lines = String(text).replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (!lines.length) return [];
  const head = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((l) => { const c = l.split(","); const o = {}; head.forEach((h, i) => { o[h] = c[i] ?? ""; }); return o; });
}

// Rolling last-10 averages per team, split into home games and away games. Files are in date order.
export function buildStats(rows) {
  const teams = new Map();
  const get = (t) => { if (!teams.has(t)) teams.set(t, { home: [], away: [] }); return teams.get(t); };
  for (const r of rows) {
    if (r.HC === "" || r.AC === "" || r.HC == null || r.AC == null) continue;
    const hc = Number(r.HC), ac = Number(r.AC);
    if (!Number.isFinite(hc) || !Number.isFinite(ac)) continue;
    get(canonTeam(r.HomeTeam)).home.push({ for: hc, against: ac });
    get(canonTeam(r.AwayTeam)).away.push({ for: ac, against: hc });
  }
  const avg = (list, k) => { const g = list.slice(-10); return g.length ? Math.round((g.reduce((s, x) => s + x[k], 0) / g.length) * 100) / 100 : null; };
  const out = [];
  for (const [team, g] of teams) {
    out.push({
      team,
      home_corners_for: avg(g.home, "for"), home_corners_against: avg(g.home, "against"), home_n: Math.min(10, g.home.length),
      away_corners_for: avg(g.away, "for"), away_corners_against: avg(g.away, "against"), away_n: Math.min(10, g.away.length)
    });
  }
  return out;
}

let cornerStats = new Map();
export const cornerStatsSize = () => cornerStats.size;
export function setCornerStats(list) { cornerStats = new Map(list.map((s) => [s.team, s])); }

export async function fetchLeague(code) {
  const res = await fetch(`https://www.football-data.co.uk/mmz4281/${SEASON}/${code}.csv`, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`football-data ${code} answered ${res.status}`);
  return res.text();
}

export async function syncCorners(save) {
  const all = [], errors = [];
  for (const [label, code] of LEAGUES) {
    try {
      const rows = parseCsv(await fetchLeague(code));
      for (const s of buildStats(rows)) all.push({ ...s, league: label });
    } catch (e) { errors.push(`${label}: ${e.message}`); }
  }
  if (all.length) { setCornerStats(all); if (save) await save(all).catch((e) => errors.push(`save: ${e.message}`)); }
  return { teams: all.length, errors };
}

export function startCornerSync({ save, load, log = console.log } = {}) {
  const run = () => syncCorners(save).then((r) => log(`[corners] ${r.teams} teams${r.errors.length ? `, errors: ${r.errors.join("; ")}` : ""}`)).catch((e) => log(`[corners] failed: ${e.message}`));
  if (load) load().then((rows) => { if (rows.length && !cornerStatsSize()) setCornerStats(rows); log(`[corners] loaded ${rows.length} teams from database`); }).catch((e) => log(`[corners] load failed: ${e.message}`)).finally(run);
  else run();
  setInterval(run, 24 * 3600 * 1000).unref?.();
}

// Corners model: each side's corners = average of its own "for" and the opponent's "against" (home or away split).
// Total corners ~ Poisson(home + away expectancy). P(total >= 9) = Over 8.5, P(total >= 10) = Over 9.5.
export function cornerProbs(homeName, awayName) {
  const h = cornerStats.get(canonTeam(homeName)), a = cornerStats.get(canonTeam(awayName));
  if (!h || !a || h.home_corners_for == null || a.away_corners_for == null) return null;
  const lh = (h.home_corners_for + a.away_corners_against) / 2;
  const la = (a.away_corners_for + h.home_corners_against) / 2;
  const lam = lh + la;
  let cdf = 0, p = Math.exp(-lam);
  const below = [];
  for (let k = 0; k <= 12; k++) { if (k > 0) p *= lam / k; cdf += p; below.push(cdf); }
  const over85 = 1 - below[8], over95 = 1 - below[9];
  return { lambda: Math.round(lam * 100) / 100, over85: Math.round(over85 * 1000) / 10, over95: Math.round(over95 * 1000) / 10 };
}
