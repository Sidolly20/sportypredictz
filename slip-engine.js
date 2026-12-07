// slip-engine.js - builds guided AI slips from the model read and bookmaker prices.
// Pure functions: no network, no language model. Runs in the browser and in Node (for tests).
//
// Each match gives legs across the markets the feed carries (match result, double chance,
// goals and both teams to score). A leg only counts if the model gives it at least the
// threshold chance (80%, falling back to 75%). One leg per match. Leagues and markets are spread.

export const TARGETS = { 2: { lo: 1.9, hi: 2.3 }, 3: { lo: 2.8, hi: 3.6 }, 5: { lo: 4.6, hi: 6.2 } };
// How many matches each combo style uses: [fewest, most], and the preferred number.
export const LEGS = {
  more:  { 2: [2, 5], 3: [3, 7], 5: [5, 10], pref: { 2: 4, 3: 6, 5: 8 } },
  fewer: { 2: [1, 2], 3: [2, 3], 5: [3, 5], pref: { 2: 1, 3: 2, 5: 3 } }
};
// Minimum model chance per game. More combo keeps games strong (80%, then 75%).
// Fewer combo takes bigger risks per game, so it accepts lower chances and still picks the strongest first.
// A match that has kicked off, or starts within 15 minutes, is not offered.
export const LEAD_MS = 15 * 60 * 1000;
export const upcoming = (matches, now = Date.now()) =>
  matches.filter((m) => { const t = Date.parse(m.t); return Number.isFinite(t) && t - now > LEAD_MS; });

export const THRESHOLDS_BY_MODE = { more: [80, 75], fewer: [65, 60, 55] };
export const thresholdsFor = (mode) => THRESHOLDS_BY_MODE[mode];
export const MODE_TEXT = {
  more: { title: "More combo", sub: "More games, safer each" },
  fewer: { title: "Fewer combo", sub: "Fewer games, higher odds each" }
};

const num = (x) => (x === null || x === undefined || x === "" || Number.isNaN(+x) ? null : +x);
const good = (x) => x !== null && Number.isFinite(x);
const fairShare = (prices) => {
  const inv = prices.map((p) => 1 / p);
  const s = inv.reduce((a, b) => a + b, 0);
  return inv.map((v) => (100 * v) / s);
};
const GROUP = { "1": "1x2", X: "1x2", "2": "1x2", "1X": "dc", "12": "dc", X2: "dc", "O1.5": "goals", "O2.5": "goals", "U2.5": "goals", "O3.5": "goals", "U3.5": "goals", GG: "btts", NG: "btts" };

// Every leg a match offers, with model chance (pct), bookmaker price (odd) and the market's own chance (fair).
export function legsOf(m) {
  const o = m.o || {}, p = m.p || {};
  const h = m.h, a = m.a;
  const out = [];
  const add = (k, label, pick, odd, pct, fair) => {
    odd = num(odd); pct = num(pct);
    if (!good(odd) || odd < 1.2 || odd > 6 || !good(pct) || pct <= 0) return;
    out.push({ id: m.id, k, label, pick, odd: +odd.toFixed(2), pct: Math.round(pct), fair: good(fair) ? Math.round(fair) : null, mk: GROUP[k] });
  };

  const h1 = num(o.home_win), hx = num(o.draw), h2 = num(o.away_win);
  let f1 = null, fx = null, f2 = null;
  if (good(h1) && good(hx) && good(h2) && h1 > 1 && hx > 1 && h2 > 1) [f1, fx, f2] = fairShare([h1, hx, h2]);
  add("1", "1", `${h} to win`, h1, p.home_win_pct, f1);
  add("X", "X", "Draw", hx, p.draw_pct, fx);
  add("2", "2", `${a} to win`, h2, p.away_win_pct, f2);

  const dc = (x, y) => (good(x) && good(y) && x > 1 && y > 1 ? +(1 / (1 / x + 1 / y)).toFixed(2) : null);
  const pct = (x, y) => (good(num(x)) && good(num(y)) ? num(x) + num(y) : null);
  add("1X", "1X", `${h} or draw`, dc(h1, hx), pct(p.home_win_pct, p.draw_pct), f1 !== null ? f1 + fx : null);
  add("12", "12", `${h} or ${a}`, dc(h1, h2), pct(p.home_win_pct, p.away_win_pct), f1 !== null ? f1 + f2 : null);
  add("X2", "X2", `Draw or ${a}`, dc(hx, h2), pct(p.away_win_pct, p.draw_pct), f2 !== null ? f2 + fx : null);

  const o15 = num(o.over_15_goals), o25 = num(o.over_25_goals), u25 = num(o.under_25_goals);
  const o35 = num(o.over_35_goals), u35 = num(o.under_35_goals);
  const p25 = num(p.over_25_pct), p35 = num(p.over_35_pct);
  add("O1.5", "O1.5", "Over 1.5 goals", o15, p.over_15_pct, null);
  const f25 = good(o25) && good(u25) && o25 > 1 && u25 > 1 ? fairShare([o25, u25]) : null;
  add("O2.5", "O2.5", "Over 2.5 goals", o25, p25, f25 ? f25[0] : null);
  add("U2.5", "U2.5", "Under 2.5 goals", u25, good(p25) ? 100 - p25 : null, f25 ? f25[1] : null);
  // Over 3.5 only when the feed's prices and chances agree (the same check the site uses).
  const o35ok = good(o35) && o35 >= 1.8 && (!good(o25) || o35 >= o25 + 0.25) && (!good(p35) || !good(p25) || p35 < p25);
  if (o35ok) {
    const f35 = good(u35) && u35 > 1 ? fairShare([o35, u35]) : null;
    add("O3.5", "O3.5", "Over 3.5 goals", o35, p35, f35 ? f35[0] : null);
    add("U3.5", "U3.5", "Under 3.5 goals", u35, good(p35) ? 100 - p35 : null, f35 ? f35[1] : null);
  }

  const by = num(o.btts_yes), bn = num(o.btts_no);
  const fb = good(by) && good(bn) && by > 1 && bn > 1 ? fairShare([by, bn]) : null;
  add("GG", "GG", "Both teams to score", by, p.btts_yes_pct, fb ? fb[0] : null);
  add("NG", "NG", "Both teams not to score", bn, good(num(p.btts_yes_pct)) ? 100 - p.btts_yes_pct : null, fb ? fb[1] : null);
  return out;
}

// Matches on the chosen day(s), each with its legs that clear the threshold, best first.
export function poolFor(matches, { day, today, tomorrow, thr, markets = null, leagues = null }) {
  const want = (d) => (day === "both" ? d === today || d === tomorrow : d === (day === "tomorrow" ? tomorrow : today));
  return matches
    .filter((m) => want(m.d) && (!leagues || !leagues.length || leagues.includes(m.lg)))
    .map((m) => {
      const legs = legsOf(m).filter((l) => l.pct >= thr && (!markets || !markets.length || markets.includes(l.mk))).sort((x, y) => y.pct - x.pct || y.odd - x.odd).slice(0, 3);
      return { id: m.id, lg: m.lg || "", m, legs, top: legs.length ? legs[0].pct : 0 };
    })
    .filter((x) => x.legs.length)
    .sort((x, y) => y.top - x.top);
}

// Beam search over matches. Keeps the most likely combined chance while the total odds
// stay inside the target band and the leg count stays inside the style's range.
export function solve(pool, { mode, target, keep = [], exclude = new Set(), noise = 0, rng = Math.random, beam = 700, band: opts_band = null, range: opts_range = null, pref: opts_pref = null, spread = false }) {
  const T = opts_band || TARGETS[target], R = opts_range || LEGS[mode][target], pref = opts_pref ?? LEGS[mode].pref[target];
  const lnLo = Math.log(T.lo), lnHi = Math.log(T.hi), lnMid = (lnLo + lnHi) / 2;
  const maxN = R[1], minN = R[0];
  // Normal slips may put up to 60% of their games in one market. A spread slip (the AI card) caps it at 40% and also caps
  // any one selection (e.g. "Home win" or "Over 1.5") at 25%, so the card mixes results, double chance, goals and both teams to score.
  const maxPerMarket = spread ? Math.max(1, Math.floor(maxN * 0.4)) : Math.max(2, Math.ceil(maxN * 0.6));
  const maxPerOpt = spread ? Math.max(1, Math.floor(maxN * 0.25)) : Infinity;
  const mixOf = (s) => Object.keys(s.mk).length;
  const cands = pool.filter((x) => !exclude.has(x.id)).slice(0, 60);

  const lpOf = (l) => Math.log(l.pct / 100);
  const loOf = (l) => Math.log(l.odd);
  const stateFrom = (legs) => {
    const s = { legs: [], ids: new Set(), lo: 0, lp: 0, lg: {}, mk: {}, kk: {} };
    for (const l of legs) {
      const c = pool.find((x) => x.id === l.id);
      s.legs.push(l); s.ids.add(l.id);
      s.lo += loOf(l); s.lp += lpOf(l);
      const lg = c ? c.lg : (l.lg || ""); s.lg[lg] = (s.lg[lg] || 0) + 1;
      s.mk[l.mk] = (s.mk[l.mk] || 0) + 1;
      s.kk[l.k] = (s.kk[l.k] || 0) + 1;
    }
    return s;
  };
  const extend = (s, c, leg) => {
    const ns = { legs: [...s.legs, leg], ids: new Set(s.ids), lo: s.lo + loOf(leg), lp: s.lp + lpOf(leg), lg: { ...s.lg }, mk: { ...s.mk }, kk: { ...s.kk } };
    ns.ids.add(c.id); ns.lg[c.lg] = (ns.lg[c.lg] || 0) + 1; ns.mk[leg.mk] = (ns.mk[leg.mk] || 0) + 1; ns.kk[leg.k] = (ns.kk[leg.k] || 0) + 1;
    return ns;
  };
  const minLp = (s) => Math.min(...s.legs.map(lpOf));
  // In spread mode every extra market a slip covers is worth a little, so a slip of mixed markets beats one of near-identical picks.
  const mixBonus = (s) => (spread ? 0.12 * mixOf(s) : 0);
  const beamScore = (s) => s.lp - 1.2 * Math.abs(s.lo - lnMid) - 0.3 * Math.abs(s.legs.length - pref) + mixBonus(s) + noise * rng();
  const finalScore = (s) => s.lp + 0.25 * minLp(s) - 0.3 * Math.abs(s.legs.length - pref) - 0.4 * Math.abs(s.lo - lnMid) + mixBonus(s) + noise * rng();
  const inBand = (s) => s.lo >= lnLo && s.lo <= lnHi && s.legs.length >= minN && s.legs.length <= maxN;

  const start = stateFrom(keep);
  if (start.legs.length > maxN) return null;
  let frontier = [start];
  let best = null, bestScore = -Infinity;
  const seen = new Set();
  const consider = (s) => {
    if (!inBand(s)) return;
    const sc = finalScore(s);
    if (sc > bestScore) { best = s; bestScore = sc; }
  };
  consider(start);

  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      if (s.legs.length >= maxN) continue;
      for (const c of cands) {
        if (s.ids.has(c.id) || (s.lg[c.lg] || 0) >= 2) continue;
        for (const leg of c.legs) {
          if (s.lo + loOf(leg) > lnHi) continue;
          if ((s.mk[leg.mk] || 0) >= maxPerMarket) continue;
          if ((s.kk[leg.k] || 0) >= maxPerOpt) continue;
          const ns = extend(s, c, leg);
          const key = [...ns.ids].sort().join("|") + "#" + ns.legs.map((l) => l.k).join(",");
          if (seen.has(key)) continue;
          seen.add(key);
          next.push(ns);
        }
      }
    }
    next.sort((a, b) => beamScore(b) - beamScore(a));
    frontier = next.slice(0, beam);
    frontier.forEach(consider);
  }

  if (!best) return null;
  const byId = new Map(pool.map((x) => [x.id, x]));
  const legs = best.legs.map((l) => {
    const c = byId.get(l.id);
    const m = c ? c.m : l.m;
    return { ...l, lg: c ? c.lg : l.lg, match: m ? { id: m.id, h: m.h, a: m.a, lg: m.lg, t: m.t, d: m.d } : l.match };
  });
  const total = Math.exp(best.lo);
  return { legs, total: +total.toFixed(2), chance: +(Math.exp(best.lp) * 100).toFixed(1), mode, target, day: null };
}

// Full build: tries the strict threshold first, then the 75% fallback.
export function buildSlip(matches, opts) {
  const levels = thresholdsFor(opts.mode);
  for (const thr of levels) {
    const pool = poolFor(matches, { ...opts, thr });
    const r = solve(pool, { ...opts });
    if (r) return { ...r, thr, fallback: thr !== levels[0], day: opts.day };
  }
  return null;
}

// Swap one game: keep every other leg, find a different match that still lands the odds.
export function swapLeg(matches, slip, legId, opts) {
  const keep = slip.legs.filter((l) => l.id !== legId).map(stripMatch);
  const levels = thresholdsFor(opts.mode);
  for (const thr of [slip.thr, ...levels.filter((t) => t < slip.thr)]) {
    const pool = poolFor(matches, { ...opts, thr });
    const r = solve(pool, { ...opts, keep, exclude: new Set([legId]) });
    if (r) return { ...r, thr, fallback: thr !== levels[0], day: opts.day };
  }
  return null;
}

// Shuffle: rebuild with some randomness, preferring a slip that differs from the current one.
export function shuffleSlip(matches, slip, opts, rng = Math.random) {
  const current = new Set(slip.legs.map((l) => `${l.id}:${l.k}`));
  let fallbackHit = null;
  for (let i = 0; i < 6; i++) {
    const r = buildSlip(matches, { ...opts, noise: 0.5 + i * 0.1, rng });
    if (!r) continue;
    fallbackHit = fallbackHit || r;
    if (!r.legs.every((l) => current.has(`${l.id}:${l.k}`))) return r;
  }
  return fallbackHit;
}

const stripMatch = (l) => ({ id: l.id, k: l.k, label: l.label, pick: l.pick, odd: l.odd, pct: l.pct, fair: l.fair, mk: l.mk, lg: l.lg });

// Honest wording for the result: the combined chance is roughly 1 divided by the total odds.
export function oneIn(total) { return total ? Math.round(total) : null; }
export function priceNote(leg) {
  if (!good(leg.fair)) return "The price is listed without a market comparison.";
  const gap = leg.pct - leg.fair;
  if (gap >= 4) return "The model rates this higher than the bookmaker's price suggests.";
  if (gap <= -4) return "The bookmaker's price is more generous than the model's chance.";
  return "The model and the bookmaker's price agree closely.";
}

// =====================================================================================
// Case Room additions (GoalDossier). Everything below is new and does not change the
// functions above. Pure functions again: no network, no language model.
// =====================================================================================

export const MARKET_NAMES = { "1x2": "Result", dc: "Double chance", goals: "Goals", btts: "Both teams to score" };
export const ALL_MARKETS = ["1x2", "dc", "goals", "btts"];

// Any target from 1.5 to 50. The risk dial (0 careful .. 100 bold) sets how low a game's chance may go
// and how big each game's price may be, which in turn decides how many games the slip needs.
export const clampTarget = (t) => Math.min(50, Math.max(1.5, Number.isFinite(+t) ? +t : 3));
export function shapeFor(target, risk = 50) {
  target = clampTarget(target);
  const r = Math.min(100, Math.max(0, +risk || 0));
  const thresholds = r < 34 ? [80, 75, 70, 66] : r < 67 ? [74, 70, 66, 62] : [68, 64, 60, 56];
  const avg = 1.3 + (r / 100) * 0.7;               // average price per game: 1.30 (careful) .. 2.00 (bold)
  const pref = Math.max(1, Math.min(12, Math.round(Math.log(target) / Math.log(avg))));
  const range = [Math.max(1, pref - 2), Math.min(14, pref + 2)];
  const band = { lo: Math.max(1.3, target * 0.93), hi: target * 1.1 };
  return { thresholds, pref, range, band, target, risk: r };
}
export const riskName = (r) => (r < 34 ? "Careful" : r < 67 ? "Balanced" : "Bold");

export function buildCase(matches, o) {
  const sh = shapeFor(o.target, o.risk);
  const base = { day: o.day || "both", today: o.today, tomorrow: o.tomorrow, markets: o.markets, leagues: o.leagues };
  const keep = (o.keep || []).map((l) => ({ ...stripMatch(l), match: l.match }));
  // Spread (mixed markets and selections) is used only when asked for, by the admin AI card. The public Case Room keeps its own rules.
  // With spread: first pass spread, second pass (only if that finds nothing) the plain solver.
  for (const spread of (o.spread ? [true, false] : [false])) {
    for (let i = 0; i < sh.thresholds.length; i++) {
      const thr = sh.thresholds[i];
      const pool = poolFor(matches, { ...base, thr });
      // Locked picks must stay selectable even if a filter or threshold would drop them.
      const r = solve(pool, { mode: "more", target: sh.target, keep, exclude: o.exclude || new Set(), noise: o.noise || 0, rng: o.rng || Math.random, beam: 320, band: sh.band, range: sh.range, pref: sh.pref, spread });
      if (r) return { ...r, mode: "case", target: sh.target, risk: sh.risk, thr, fallback: i > 0 || !spread, spread, day: base.day };
    }
  }
  return null;
}

// Totals for any list of legs.
export function totalsOf(legs) {
  let lo = 0, lp = 0, weakest = null;
  for (const l of legs) { lo += Math.log(l.odd); lp += Math.log(Math.max(0.0001, l.pct / 100)); if (!weakest || l.pct < weakest.pct) weakest = l; }
  const total = legs.length ? Math.exp(lo) : 0, chance = legs.length ? Math.exp(lp) * 100 : 0;
  return { total: +total.toFixed(2), chance: +chance.toFixed(1), weakest, n: legs.length };
}

// Stamp: judged on the slip's own numbers. Never a promise.
export function verdictOf(legs) {
  const t = totalsOf(legs);
  if (!legs.length) return { key: "none", word: "OPEN", text: "Add a game to start the case." };
  if (t.weakest.pct >= 72 && t.chance >= 25) return { key: "strong", word: "STRONG", text: "Every game clears 72% and the slip is short enough to matter. Still no guarantee." };
  if (t.weakest.pct >= 60 && t.chance >= 12) return { key: "fair", word: "FAIR", text: "A reasonable case with one or two softer games. Check the weakest link." };
  return { key: "risky", word: "RISKY", text: t.chance < 8 ? "A long shot. Most slips like this lose." : "At least one game is shaky. Look at the weakest link." };
}

// Weakest link and the softer replacement: a pick from the same or another match whose chance is higher,
// with a price as close to the weak pick's as possible. The new total is always reported.
export function softerSwap(matches, slip, opts) {
  const legs = slip.legs, t = totalsOf(legs);
  const weak = t.weakest;
  if (!weak || legs.length < 1) return null;
  const used = new Set(legs.filter((l) => l !== weak).map((l) => l.id));
  const thr = Math.max(50, weak.pct + 3);
  const pool = poolFor(matches, { ...opts, thr, markets: opts.markets || null, leagues: opts.leagues || null });
  const others = totalsOf(legs.filter((l) => l !== weak));
  let best = null, bestScore = -Infinity;
  for (const c of pool) {
    if (used.has(c.id)) continue;
    for (const l of legsOf(c.m)) {
      if (l.pct < weak.pct + 3 || l.pct < 55) continue;
      if (c.id === weak.id && l.k === weak.k) continue;
      const newTotal = (others.n ? others.total : 1) * l.odd;
      const gain = l.pct - weak.pct;
      const drift = Math.abs(Math.log(newTotal / (t.total || 1)));
      const score = gain - 14 * drift;
      if (score > bestScore) { bestScore = score; best = { ...l, lg: c.lg, match: { id: c.m.id, h: c.m.h, a: c.m.a, lg: c.m.lg, t: c.m.t, d: c.m.d } }; }
    }
  }
  if (!best) return null;
  const nextLegs = legs.map((l) => (l === weak ? best : l));
  const nt = totalsOf(nextLegs);
  return { from: weak, to: best, newTotal: nt.total, newChance: nt.chance, oldTotal: t.total, oldChance: t.chance };
}

// Seeded random numbers: the same slip always draws the same 100 tickets, so a refresh does not change the story.
export function seededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export const seedOf = (legs) => {
  let h = 2166136261;
  for (const ch of legs.map((l) => `${l.id}:${l.k}`).join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
};

// 100 tries: each ticket flips every game at its model chance. Legs are treated as independent.
// Returns the tickets, how many landed, and where the losing tickets died first.
export function simulate(legs, tries = 100, rng = seededRng(seedOf(legs))) {
  const tickets = [], diedAt = new Array(legs.length).fill(0);
  let won = 0;
  for (let i = 0; i < tries; i++) {
    const outcome = legs.map((l) => rng() * 100 < l.pct);
    const dead = outcome.indexOf(false);
    if (dead === -1) won++; else diedAt[dead]++;
    tickets.push({ win: dead === -1, outcome, dead });
  }
  const worst = diedAt.reduce((bi, v, i, a) => (v > a[bi] ? i : bi), 0);
  return { tickets, won, tries, diedAt, worstLeg: diedAt.some((v) => v) ? worst : -1, exact: totalsOf(legs).chance };
}

// ---------------- paste a slip ----------------
const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const STOP = new Set(["fc", "cf", "sc", "ac", "as", "afc", "club", "united", "city", "the", "de", "la", "real"]);
const teamKeys = (name) => { const f = fold(name); const toks = f.split(" ").filter((t) => t.length > 2 && !STOP.has(t)); return { full: f, toks }; };

function detectMarket(line, home, away) {
  const s = ` ${fold(line)} `;
  const hf = fold(home), af = fold(away);
  const noNames = s.replace(hf, " ").replace(af, " ");
  const num = (re) => re.test(noNames);
  if (/\bunder\b|\bu\s?(1 5|2 5|3 5)\b/.test(noNames) || /\bu(2|3)\.?5\b/.test(noNames)) {
    if (/3 5/.test(noNames)) return "U3.5"; return "U2.5";
  }
  if (/\bover\b|\bo\s?(1 5|2 5|3 5)\b/.test(noNames) || /\bo(1|2|3)\.?5\b/.test(noNames)) {
    if (/3 5/.test(noNames)) return "O3.5"; if (/1 5/.test(noNames)) return "O1.5"; if (/2 5/.test(noNames)) return "O2.5";
  }
  if (num(/\b(btts no|both teams not|gg no|no goal|ng)\b/)) return "NG";
  if (num(/\b(btts|both teams to score|both score|gg|goal goal)\b/)) return "GG";
  if (num(/\b(1x|home or draw)\b/)) return "1X";
  if (num(/\b(x2|draw or away)\b/)) return "X2";
  if (num(/\b12\b/)) return "12";
  if (num(/\bdraw\b|\bx\b/)) return "X";
  const hHit = s.includes(hf) || teamKeys(home).toks.some((t) => s.includes(` ${t} `));
  const aHit = s.includes(af) || teamKeys(away).toks.some((t) => s.includes(` ${t} `));
  const pos = (nm, ks) => { const i = s.indexOf(fold(nm)); if (i >= 0) return i; const t = ks.toks.map((x) => s.indexOf(` ${x} `)).filter((x) => x >= 0); return t.length ? Math.min(...t) : -1; };
  if (/\bwin\b|\bto win\b|\bwins\b/.test(noNames) || (hHit !== aHit && /\b(1|2)\b/.test(noNames))) {
    if (hHit && !aHit) return "1"; if (aHit && !hHit) return "2";
    if (hHit && aHit) return pos(home, teamKeys(home)) <= pos(away, teamKeys(away)) ? "1" : "2";
  }
  if (/\b1\b/.test(noNames)) return "1";
  if (/\b2\b/.test(noNames)) return "2";
  return null;
}

// Reads lines such as "Arsenal v Chelsea - Over 2.5 @1.80" and matches them to games still to be played.
// Returns the picks it found (with our own price and chance), lines it could not match, and lines missing a market.
export function parseSlipText(text, matches) {
  const found = [], missing = [], lost = [];
  const usedIds = new Set();
  const lines = String(text || "").split(/\r?\n|;/).map((x) => x.trim()).filter((x) => x.length > 3).slice(0, 20);
  for (const line of lines) {
    const f = ` ${fold(line)} `;
    let hit = null, score = 0;
    for (const m of matches) {
      const H = teamKeys(m.h), A = teamKeys(m.a);
      const sc = (K) => (f.includes(` ${K.full} `) ? 3 : K.toks.some((t) => f.includes(` ${t} `)) ? 1 : 0);
      const hs = sc(H), as = sc(A), tot = hs + as + (hs && as ? 2 : 0);
      if (tot > score) { score = tot; hit = m; }
    }
    if (!hit || score < 1) { lost.push(line); continue; }
    if (usedIds.has(hit.id)) { lost.push(`${line} (this game is already on the slip; one pick per game)`); continue; }
    const k = detectMarket(line.replace(/@?\s*\d+\.\d{2}\s*$/, ""), hit.h, hit.a);
    if (!k) { missing.push({ line, match: hit }); usedIds.add(hit.id); continue; }
    const leg = legsOf(hit).find((l) => l.k === k);
    if (!leg) { lost.push(`${line} (no ${k} price for this game)`); continue; }
    usedIds.add(hit.id);
    found.push({ ...leg, lg: hit.lg, match: { id: hit.id, h: hit.h, a: hit.a, lg: hit.lg, t: hit.t, d: hit.d } });
  }
  return { found, missing, lost };
}

// Fill a hand-picked case up to a target by keeping the picks and solving for the rest.
export function fillCase(matches, o) { return buildCase(matches, o); }

// How a saved pick is judged from the final score. Mirrors the site's own judge() for full time.
export function judgeFinal(k, h, a) {
  if (![h, a].every((x) => Number.isFinite(+x))) return null;
  h = +h; a = +a; const t = h + a, d = h === a;
  const map = { "1": h > a, X: d, "2": a > h, "1X": h >= a, X2: a >= h, "12": !d, "O1.5": t > 1.5, "O2.5": t > 2.5, "O3.5": t > 3.5, "U2.5": t < 2.5, "U3.5": t < 3.5, GG: h > 0 && a > 0, NG: !(h > 0 && a > 0) };
  return k in map ? (map[k] ? "won" : "lost") : null;
}

// Swap one game for another with a similar price. `seen` holds "id:k" keys already offered, so Swap cycles.
// Other games on the slip are untouched. A pick from the same match is allowed (a different market).
export function swapOne(matches, legs, leg, opts, seen = new Set()) {
  const keepIds = new Set(legs.filter((l) => l !== leg).map((l) => l.id));
  const thr = Math.max(50, Math.min(leg.pct - 6, opts.thr || 70));
  const pool = poolFor(matches, { ...opts, thr });
  let best = null, bestScore = -Infinity;
  for (const c of pool) {
    if (keepIds.has(c.id)) continue;
    for (const l of legsOf(c.m)) {
      const key = `${l.id}:${l.k}`;
      if (l.pct < thr || seen.has(key) || key === `${leg.id}:${leg.k}`) continue;
      if (opts.markets && opts.markets.length && !opts.markets.includes(l.mk)) continue;
      const drift = Math.abs(Math.log(l.odd / leg.odd));
      if (drift > 0.35) continue;
      const score = l.pct - 22 * drift;
      if (score > bestScore) { bestScore = score; best = { ...l, lg: c.lg, match: { id: c.m.id, h: c.m.h, a: c.m.a, lg: c.m.lg, t: c.m.t, d: c.m.d } }; }
    }
  }
  return best;
}
