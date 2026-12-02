// case-engine.js - the Case Room's brain. Pure functions: no network, no paid AI.
// Runs in the browser and in Node (for tests). Uses the same legs and chances as slip-engine.js.
import { legsOf, upcoming } from "/slip-engine.js";

export const MARKETS = { "1x2": "Win / draw", dc: "Double chance", goals: "Goals", btts: "Both teams to score" };
export const ODDS_MIN = 1.5, ODDS_MAX = 50;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const fmt = (x) => (Number.isFinite(x) ? x.toFixed(2) : "–");

// ---------- small seeded random, so the same case always shows the same 100 tries ----------
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const seedOf = (legs) => { let h = 2166136261; for (const l of legs) for (const ch of `${l.id}${l.k}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// ---------- the pool: every leg of every upcoming match ----------
export function poolOf(matches, { day = "both", today, tomorrow, markets, leagues, now = Date.now() } = {}) {
  const want = (d) => (day === "both" ? d === today || d === tomorrow : d === (day === "tomorrow" ? tomorrow : today));
  const mk = markets && markets.length ? new Set(markets) : null;
  const lg = leagues && leagues.length ? new Set(leagues) : null;
  return upcoming(matches, now).filter((m) => want(m.d) && (!lg || lg.has(m.lg))).map((m) => {
    const legs = legsOf(m).filter((l) => !mk || mk.has(l.mk)).map((l) => ({ ...l, match: { id: m.id, h: m.h, a: m.a, lg: m.lg, t: m.t, d: m.d }, lg: m.lg }));
    return { id: m.id, lg: m.lg || "", m, legs };
  }).filter((x) => x.legs.length);
}

// risk 0 = careful ... 100 = bold
export const riskInfo = (risk) => {
  const r = clamp(+risk || 0, 0, 100) / 100;
  return { thr: Math.round(80 - 25 * r), avgOdd: 1.3 + 0.9 * r, label: r < 0.25 ? "Careful" : r < 0.6 ? "Balanced" : "Bold" };
};

const total = (legs) => legs.reduce((p, l) => p * l.odd, 1);
const chanceOf = (legs) => legs.reduce((p, l) => p * l.pct / 100, 1) * 100;

// ---------- build a case around a target ----------
// keep: legs the visitor already chose. Returns null when the list cannot reach the target safely.
export function buildCase(pool, { target = 3, risk = 40, keep = [], exclude = new Set(), noise = 0, rand = Math.random } = {}) {
  target = clamp(+target || 3, ODDS_MIN, ODDS_MAX);
  const { thr, avgOdd } = riskInfo(risk);
  const lnT = Math.log(target), lo = lnT - Math.log(1.12), hi = lnT + Math.log(1.12);
  const pref = clamp(Math.round(lnT / Math.log(avgOdd)), 1, 14), used = new Set(keep.map((l) => l.id));
  // Big targets need more games, and may need lower-chance picks. We try the careful bar first, then step down.
  const levels = [...new Set([thr, Math.max(60, thr - 8), 55, ...(target > 12 ? [50] : [])])].sort((a, b) => b - a);
  for (const lv of levels) {
    const maxN = clamp(Math.max(pref + 3, Math.ceil(lnT / Math.log(lv >= 70 ? 1.3 : 1.25)) ), 1, 16), minN = Math.max(1, pref - 2, keep.length);
    const cands = pool.filter((x) => !exclude.has(x.id) && !used.has(x.id))
      .map((x) => ({ ...x, legs: x.legs.filter((l) => l.pct >= lv).sort((p, q) => q.pct - p.pct).slice(0, 3) }))
      .filter((x) => x.legs.length).sort((p, q) => q.legs[0].pct - p.legs[0].pct).slice(0, 40);
    const start = { legs: [...keep], lo: Math.log(total(keep) || 1), lp: Math.log(chanceOf(keep) / 100 || 1), lg: {} };
    for (const l of keep) start.lg[l.lg] = (start.lg[l.lg] || 0) + 1;
    let frontier = [start], best = null, bestSc = -Infinity;
    const score = (s) => s.lp - 0.35 * Math.abs(s.legs.length - pref) - 0.6 * Math.abs(s.lo - lnT) + noise * rand();
    const inBand = (s) => s.lo >= lo && s.lo <= hi && s.legs.length >= minN && s.legs.length <= maxN;
    if (inBand(start)) { best = start; bestSc = score(start); }
    const seen = new Set();
    while (frontier.length) {
      const next = [];
      for (const s of frontier) {
        if (s.legs.length >= maxN) continue;
        const ids = new Set(s.legs.map((l) => l.id));
        for (const c of cands) {
          if (ids.has(c.id) || (s.lg[c.lg] || 0) >= 2) continue;
          for (const leg of c.legs) {
            const nlo = s.lo + Math.log(leg.odd);
            if (nlo > hi) continue;
            const key = [...ids, c.id].sort().join("|") + "#" + [...s.legs, leg].map((l) => l.k).join(",");
            if (seen.has(key)) continue; seen.add(key);
            next.push({ legs: [...s.legs, leg], lo: nlo, lp: s.lp + Math.log(leg.pct / 100), lg: { ...s.lg, [c.lg]: (s.lg[c.lg] || 0) + 1 } });
          }
        }
      }
      next.sort((a, b) => score(b) - score(a));
      frontier = next.slice(0, 220);
      for (const s of frontier) if (inBand(s)) { const sc = score(s); if (sc > bestSc) { best = s; bestSc = sc; } }
    }
    if (best) return makeCase(best.legs, { target, risk, thr: lv });
  }
  return null;
}

export function makeCase(legs, meta = {}) {
  const sorted = [...legs].sort((a, b) => Date.parse(a.match.t) - Date.parse(b.match.t));
  return { ...meta, legs: sorted, total: +total(sorted).toFixed(2), chance: +chanceOf(sorted).toFixed(1) };
}

// ---------- reading the case ----------
export const weakestIndex = (legs) => legs.reduce((w, l, i) => (l.pct < legs[w].pct ? i : w), 0);

export function legFlags(l) {
  const f = [];
  if (l.fair != null && l.pct - l.fair >= 10) f.push({ k: "market", t: `Market is less sure: ${l.fair}% against our ${l.pct}%` });
  if (l.pct < 62) f.push({ k: "close", t: "Close call: under 62% chance" });
  if (l.odd >= 2.6) f.push({ k: "long", t: "Long price: these land less often" });
  return f;
}
export function caseFlags(c) {
  const f = [];
  const ts = c.legs.map((l) => Date.parse(l.match.t)).filter(Number.isFinite);
  if (ts.length > 1) { const span = (Math.max(...ts) - Math.min(...ts)) / 36e5; if (span > 10) f.push({ k: "clash", t: `Kick-offs are spread over ${Math.round(span)} hours, so it is a long wait to settle` }); }
  const by = {}; c.legs.forEach((l) => { by[l.lg] = (by[l.lg] || 0) + 1; });
  const big = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  if (big && big[1] >= 3) f.push({ k: "league", t: `${big[1]} games come from ${big[0] || "one league"}` });
  if (c.legs.length >= 8) f.push({ k: "long", t: `${c.legs.length} games: one slip-up sinks it` });
  return f;
}

export function strength(c) {
  const weak = c.legs[weakestIndex(c.legs)].pct;
  const traps = c.legs.reduce((n, l) => n + legFlags(l).length, 0) + caseFlags(c).length;
  const s = Math.round(0.55 * Math.min(100, c.chance * 1.6) + 0.45 * weak - 3 * traps);
  return clamp(s, 1, 99);
}
export function verdict(c) {
  const weak = c.legs[weakestIndex(c.legs)].pct;
  if (c.chance >= 45 && weak >= 70) return { v: "STRONG", cls: "strong" };
  if (c.chance >= 25 && weak >= 58) return { v: "FAIR", cls: "fair" };
  return { v: "RISKY", cls: "risky" };
}
export const oneIn = (c) => Math.max(1, Math.round(100 / Math.max(c.chance, 0.1)));

// one plain sentence for a pick
export function why(l) {
  const mk = l.fair != null ? ` The bookmaker's price points to ${l.fair}%.` : "";
  const gap = l.fair != null ? (l.pct - l.fair >= 5 ? " Our model is more confident than the market." : l.fair - l.pct >= 5 ? " The market is more confident than our model." : " Model and market agree.") : "";
  return `Our model gives this ${l.pct}% to land.${mk}${gap}`;
}
// the other numbers for the same match (the "exhibit")
export function exhibit(match, leg) {
  const rows = legsOf(match).filter((x) => x.k !== leg.k).sort((a, b) => b.pct - a.pct).slice(0, 4);
  return rows.map((x) => ({ pick: x.pick, pct: x.pct, odd: x.odd }));
}

// ---------- weakest link and a softer replacement ----------
export function softer(c, idx, pool, { exclude = new Set() } = {}) {
  const old = c.legs[idx], rest = c.legs.filter((_, i) => i !== idx), restTotal = total(rest), restIds = new Set(rest.map((l) => l.id));
  const target = c.target || c.total;
  let best = null;
  for (const x of pool) {
    if (restIds.has(x.id) || exclude.has(x.id + old.k)) continue;
    for (const l of x.legs) {
      if (l.pct <= old.pct || (l.id === old.id && l.k === old.k)) continue;
      const t = restTotal * l.odd;
      if (t < target / 1.25 || t > target * 1.25) continue;
      const d = Math.abs(Math.log(t / c.total));
      const sc = (l.pct - old.pct) - 8 * d;
      if (!best || sc > best.sc) best = { sc, leg: l };
    }
  }
  if (!best) return null;
  const legs = c.legs.map((l, i) => (i === idx ? best.leg : l));
  return { leg: best.leg, next: makeCase(legs, { ...c }) };
}
// one tap: calmer or bolder copy (same target, different risk)
export function twin(pool, c, dir) {
  const risk = clamp((c.risk ?? 40) + (dir === "safer" ? -35 : 35), 0, 100);
  const sig = (x) => x.legs.map((l) => l.id + l.k).sort().join();
  let r = buildCase(pool, { target: c.target || c.total, risk });
  if (r && sig(r) === sig(c)) {
    // same answer: drop the shakiest game (safer) or the shortest-priced one (bolder) and rebuild
    const i = dir === "safer" ? weakestIndex(c.legs) : c.legs.reduce((m, l, j) => (l.odd < c.legs[m].odd ? j : m), 0);
    r = buildCase(pool, { target: c.target || c.total, risk, exclude: new Set([c.legs[i].id]) });
  }
  return r && sig(r) !== sig(c) ? r : null;
}

// ---------- 100 tries ----------
export function simulate(c, n = 100) {
  const r = rng(seedOf(c.legs)), tickets = [], breaks = new Array(c.legs.length).fill(0);
  for (let i = 0; i < n; i++) {
    let first = -1;
    c.legs.forEach((l, j) => { if (r() * 100 >= l.pct && first < 0) first = j; });
    if (first >= 0) breaks[first]++;
    tickets.push(first < 0);
  }
  const wins = tickets.filter(Boolean).length;
  let top = 0; breaks.forEach((b, i) => { if (b > breaks[top]) top = i; });
  return { tickets, wins, breaks, topBreaker: breaks[top] > 0 ? top : -1 };
}
// stake guard: simple return numbers
export const returnOf = (odds, stake) => +(odds * stake).toFixed(2);

// ---------- paste a slip ----------
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ");
const STOP = new Set(["fc", "afc", "sc", "cf", "ac", "as", "us", "ss", "rc", "club", "the", "de", "del", "da", "cd", "ud", "fk", "sk", "bk"]);
const GENERIC = new Set(["united", "city", "town", "real", "sporting", "athletic", "atletico", "sport", "inter", "dynamo", "olympique", "borussia", "rovers", "wanderers"]);
const toks = (s) => { const t = norm(s).split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)); const core = t.filter((w) => !GENERIC.has(w)); return core.length ? core : t; };
const hit = (line, name) => { const t = toks(name); return t.length > 0 && t.some((w) => new RegExp(`\\b${w}\\b`).test(line)); };
export function parsePaste(text, matches, now = Date.now()) {
  const found = [], missed = [];
  const list = upcoming(matches, now);
  for (const raw of String(text || "").split(/\n|;/).map((s) => s.trim()).filter(Boolean)) {
    const line = norm(raw);
    if (line.length < 5) continue;
    const m = list.find((x) => hit(line, x.h) && hit(line, x.a));
    const KEY = /\b(win|1x|x2|12|draw|over|under|btts|gg|ng|both|home|away|o ?[123] ?5|u ?[23] ?5)\b/;
    const lone = m || (KEY.test(line) ? list.find((x) => hit(line, x.h) !== hit(line, x.a)) : null);
    if (!lone) { missed.push(raw); continue; }
    const legs = legsOf(lone);
    const by = (k) => legs.find((l) => l.k === k);
    let leg = null;
    const L = line;
    if (/over\s*3 ?5|o\s*3 ?5/.test(L)) leg = by("O3.5"); else if (/under\s*3 ?5|u\s*3 ?5/.test(L)) leg = by("U3.5");
    else if (/over\s*2 ?5|o\s*2 ?5/.test(L)) leg = by("O2.5"); else if (/under\s*2 ?5|u\s*2 ?5/.test(L)) leg = by("U2.5");
    else if (/over\s*1 ?5|o\s*1 ?5/.test(L)) leg = by("O1.5");
    else if (/\b(btts|gg|both teams)\b/.test(L) && !/\bnot|no\b/.test(L)) leg = by("GG");
    else if (/\b(ng|no goal|not to score|btts no)\b/.test(L)) leg = by("NG");
    else if (/\b1x\b/.test(L)) leg = by("1X"); else if (/\bx2\b/.test(L)) leg = by("X2"); else if (/\b12\b/.test(L)) leg = by("12");
    else if (/\bdraw\b/.test(L) && !hit(L, lone.h) && !hit(L, lone.a)) leg = by("X");
    else if (/\bdraw\b/.test(L) && /\bor\b|\bno bet\b/.test(L)) leg = hit(L, lone.h) ? by("1X") : by("X2");
    else if (/\bdraw\b/.test(L)) leg = null; // "Team draw" is unclear, so we leave it out instead of guessing
    else if (hit(L, lone.h) && !hit(L, lone.a)) leg = by("1"); else if (hit(L, lone.a) && !hit(L, lone.h)) leg = by("2");
    else if (/\bhome\b/.test(L)) leg = by("1"); else if (/\baway\b/.test(L)) leg = by("2");
    if (!leg) { missed.push(raw); continue; }
    found.push({ ...leg, lg: lone.lg, match: { id: lone.id, h: lone.h, a: lone.a, lg: lone.lg, t: lone.t, d: lone.d }, src: raw });
  }
  const seen = new Set();
  return { legs: found.filter((l) => !seen.has(l.id) && seen.add(l.id)), missed };
}

// ---------- archive: marking and record ----------
import { judgeLeg } from "/case-judge.js";
export function markCase(saved, scores) {
  // scores: { id: [state, h, a, label] }
  const res = saved.legs.map((l) => {
    const s = scores[l.id];
    if (!s || s[0] !== "ft") return { st: "pending", score: s && s[1] != null ? `${s[1]}-${s[2]}` : "" };
    const j = judgeLeg(l.k, s[1], s[2]);
    return { st: j || "check", score: `${s[1]}-${s[2]}` };
  });
  const lost = res.some((r) => r.st === "lost"), pending = res.some((r) => r.st === "pending" || r.st === "check");
  return { res, status: lost ? "lost" : pending ? "pending" : "won" };
}
export function recordBands(cases) {
  const bands = [["Under 3", 0, 3], ["3 to 6", 3, 6], ["6 to 15", 6, 15], ["15 and up", 15, 1e9]];
  return bands.map(([name, a, b]) => {
    const xs = cases.filter((c) => c.status && c.status !== "pending" && c.total >= a && c.total < b);
    return { name, n: xs.length, won: xs.filter((c) => c.status === "won").length };
  });
}
