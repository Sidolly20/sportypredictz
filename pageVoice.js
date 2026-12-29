// pageVoice.js - builds each match page's intro and analysis from that match's own data.
// Same match -> same wording (deterministic). Different matches -> different wording.
// Only uses facts the match actually has. Missing facts are skipped, never invented.

import { criticalRead } from "./critical.js";
import { topPick } from "./logic.js";

const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const pick = (arr, seed) => arr[seed % arr.length];
const pct = (x) => `${Math.round(x)}%`;
const num = (x, d = 1) => Number(x).toFixed(d);
// Club names match loosely: case, punctuation and "FC"/"CF" are ignored, so "Arsenal FC" is "Arsenal".
const norm = (s) => String(s || "").toLowerCase().replace(/\b(fc|cf)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const sameName = (a, b) => norm(a) !== "" && norm(a) === norm(b);
const ok = (x) => x !== null && x !== undefined && Number.isFinite(Number(x));

function dateLabel(ts) {
  try {
    return new Date(ts).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" });
  } catch { return ""; }
}

// Turns a match object from views.js into the flat input the functions below use.
// res(match) must return { h, a } (score) or null. This is views.js's resOf().
export function voiceInput(m, past = {}, res = () => null) {
  const pr = m.prediction || {};
  const o = m.odds || {};
  // Model figures are percentages (58.2). A non-integer value below 1 is a fraction.
  // Whole numbers 0 and 1 are percentages (1%), never fractions.
  const toPct = (x) => {
    if (!ok(x)) return null;
    const v = Number(x);
    return v > 0 && v < 1 && !Number.isInteger(v) ? v * 100 : v;
  };
  // Meetings carry a score object (x.score) on match pages, and a res object elsewhere. Accept either.
  const scoreOf = (x) => {
    const r = res(x) || {};
    if (ok(r.h) && ok(r.a)) return r;
    if (x && x.score && ok(x.score.home) && ok(x.score.away)) return { h: x.score.home, a: x.score.away };
    return {};
  };
  const rows = (past?.meetings || []).map((x) => {
    const r = scoreOf(x);
    if (!ok(r.h) || !ok(r.a)) return null;
    const homeIsH = sameName(x.home?.name, m.home?.name);
    return { g: homeIsH ? r.h : r.a, c: homeIsH ? r.a : r.h, t: Number(r.h) + Number(r.a) };
  }).filter(Boolean);
  const h2h = rows.length >= 3 ? {
    n: rows.length,
    homeWins: rows.filter((r) => r.g > r.c).length,
    draws: rows.filter((r) => r.g === r.c).length,
    awayWins: rows.filter((r) => r.g < r.c).length,
    avgGoals: rows.reduce((s, r) => s + r.t, 0) / rows.length,
  } : null;
  const formOf = (list, name) => {
    const out = [];
    for (const x of (list || [])) {
      const r = scoreOf(x);
      if (!ok(r.h) || !ok(r.a)) continue;
      const isHome = sameName(x.home?.name, name);
      const mine = isHome ? Number(r.h) : Number(r.a), theirs = isHome ? Number(r.a) : Number(r.h);
      out.unshift(mine > theirs ? "W" : mine === theirs ? "D" : "L");
    }
    return out.slice(-5).join("");
  };
  const hf = formOf(past?.homeForm, m.home?.name), af = formOf(past?.awayForm, m.away?.name);
  const goalsOf = (list, name) => {
    const rows = [];
    for (const x of (list || [])) {
      const r = scoreOf(x);
      if (!ok(r.h) || !ok(r.a)) continue;
      const isHome = sameName(x.home?.name, name);
      rows.unshift({ gf: isHome ? Number(r.h) : Number(r.a), ga: isHome ? Number(r.a) : Number(r.h) });
    }
    const last = rows.slice(-5);
    if (last.length < 3) return null;
    return { scored: last.reduce((t, x) => t + x.gf, 0) / last.length, conceded: last.reduce((t, x) => t + x.ga, 0) / last.length };
  };
  const gh = goalsOf(past?.homeForm, m.home?.name), ga = goalsOf(past?.awayForm, m.away?.name);
  return {
    form: hf.length >= 3 && af.length >= 3 ? { home: hf, away: af } : null,
    pick: (() => { try { return topPick(m) || null; } catch { return null; } })(),
    draw: ok(o.draw) ? Number(o.draw) : null,
    expectedGoals: pr.expected_goals && ok(pr.expected_goals.home) && ok(pr.expected_goals.away) ? Number(pr.expected_goals.home) + Number(pr.expected_goals.away) : null,
    goals: gh && ga ? { homeScored: gh.scored, homeConceded: gh.conceded, awayScored: ga.scored, awayConceded: ga.conceded } : null,
    id: m.id,
    home: m.home?.name || "",
    away: m.away?.name || "",
    league: m.league?.name || "",
    date: dateLabel(m.ts),
    modelHome: toPct(pr.home_win_pct),
    modelDraw: toPct(pr.draw_pct),
    modelAway: toPct(pr.away_win_pct),
    odds: ok(o.home_win) || ok(o.away_win) ? { home: ok(o.home_win) ? Number(o.home_win) : null, away: ok(o.away_win) ? Number(o.away_win) : null } : null,
    h2h,
  };
}

export function matchIntro(f) {
  const seed = hash(f.id + f.home + f.away);
  const opener = pick([
    `${f.home} host ${f.away} in the ${f.league} on ${f.date}.`,
    `${f.home} meet ${f.away} in ${f.league} on ${f.date}.`,
    `On ${f.date}, ${f.home} face ${f.away} in the ${f.league}.`,
    `${f.league} on ${f.date} brings ${f.home} against ${f.away}.`,
    `${f.home} and ${f.away} line up in the ${f.league} on ${f.date}.`,
    `The ${f.league} fixture between ${f.home} and ${f.away} is on ${f.date}.`,
  ], seed);
  if (!ok(f.modelHome) || !ok(f.modelAway)) return opener;
  const gap = Math.abs(f.modelHome - f.modelAway);
  const fav = f.modelHome >= f.modelAway ? f.home : f.away;
  const other = fav === f.home ? f.away : f.home;
  const favPct = Math.max(f.modelHome, f.modelAway);
  const seedL = hash(f.id + "lean");
  // "Strongly" only when the favourite is clearly above half and the gap is wide.
  const strong = gap >= 18 && favPct >= 58;
  // When the draw is our most likely result, say so instead of calling a side the lead.
  const drawTop = ok(f.modelDraw) && f.modelDraw > favPct;
  const lean = drawTop
    ? pick([
        `The draw is our most likely result, at ${pct(f.modelDraw)}, ahead of either side.`,
        `On our numbers the draw comes out on top at ${pct(f.modelDraw)}, with neither side clearly ahead.`,
        `${f.home} and ${f.away} are both below the draw on our numbers, which sits at ${pct(f.modelDraw)}.`,
      ], seedL)
    : gap < 6
    ? pick([
        `Little separates them: ${pct(f.modelHome)} for ${f.home} and ${pct(f.modelAway)} for ${f.away}.`,
        `Only ${num(gap, 0)} points separate the two sides in we, close to a coin toss.`,
        `${f.home} get ${pct(f.modelHome)} and ${f.away} ${pct(f.modelAway)}, so we have no strong view.`,
        `Neither side pulls clear: ${f.home} at ${pct(f.modelHome)}, ${f.away} at ${pct(f.modelAway)}.`,
        `The numbers are level enough that ${f.home} and ${f.away} could both reasonably win.`,
      ], seedL)
    : !strong
      ? pick([
          `We favour ${fav}, at ${pct(favPct)} to win.`,
          `${fav} are our pick at ${pct(favPct)}, though not by much.`,
          `On the numbers, ${fav} have the edge, with a ${pct(favPct)} chance of winning.`,
          `${fav} hold a modest lead on our numbers, at ${pct(favPct)}.`,
          `If we is right, ${fav} come out on top, though ${pct(favPct)} is far from certain.`,
        ], seedL)
      : pick([
          `We strongly favour ${fav}, at ${pct(favPct)}, with ${other} the less likely side.`,
          `${fav} look the clear side on the numbers, at ${pct(favPct)}, and ${other} have the harder task.`,
          `It is ${fav} on our numbers, at ${pct(favPct)}, and ${other} would need the match to break their way.`,
          `${other} face an uphill task on our numbers, with ${fav} at ${pct(favPct)}.`,
        ], seedL);
  return `${opener} ${lean}`;
}

// Points from the last five, using only real results. Needs three results for each side.
function formLine(f) {
  if (!f.form) return null;
  const pts = (s) => [...s].reduce((t, c) => t + (c === "W" ? 3 : c === "D" ? 1 : 0), 0);
  const hp = pts(f.form.home), ap = pts(f.form.away);
  const seed = hash(f.id + "form");
  if (hp === ap) {
    return pick([
      `Both sides have taken ${hp} points from their last ${f.form.home.length} matches.`,
      `${f.home} and ${f.away} are level on form, with ${hp} points each from recent games.`,
      `Recent form is even: ${hp} points apiece over the last ${f.form.home.length}.`,
      `Neither side has the better run, since both have ${hp} points from their last ${f.form.home.length}.`,
    ], seed);
  }
  const [lead, lp, trail, tp] = hp > ap ? [f.home, hp, f.away, ap] : [f.away, ap, f.home, hp];
  const n = f.form[hp > ap ? "home" : "away"].length;
  return pick([
    `${lead} have taken ${lp} points from their last ${n}, against ${tp} for ${trail}.`,
    `Form points favour ${lead}, ${lp} to ${tp} over their recent games.`,
    `${lead} come in with the better run, ${lp} points to ${tp} for ${trail}.`,
    `Over the last ${n}, ${lead} have collected ${lp} points and ${trail} only ${tp}.`,
    `On recent results ${lead} are ahead, ${lp} points against ${tp}.`,
    `${trail} have the weaker run, ${tp} points from ${n} games compared with ${lp} for ${lead}.`,
  ], seed);
}

// The head-to-head sentence, only when there are at least three past meetings.
function h2hLine(f) {
  if (!f.h2h) return null;
  const h = f.h2h;
  const seed = hash(f.id + "h2h");
  const lead = pick([
    `In their last ${h.n} meetings,`,
    `Across the last ${h.n} meetings between them,`,
    `Looking back at ${h.n} earlier meetings,`,
    `From ${h.n} previous encounters,`,
    `In the ${h.n} most recent meetings,`,
  ], seed);
  const body = `${f.home} have won ${h.homeWins}, ${f.away} ${h.awayWins}, with ${h.draws} ${h.draws === 1 ? "draw" : "draws"} and ${num(h.avgGoals)} goals a game.`;
  return `${lead} ${body}`;
}

// The draw sentence, only when we have a draw figure.
function drawLine(f) {
  if (!ok(f.modelDraw)) return null;
  const d = Math.round(f.modelDraw);
  const g = f.home, a = f.away, L = f.league;
  const seed = hash(f.id + "draw");
  if (d >= 28) {
    return pick([
      `We give the draw ${d}%, which is high enough to matter between ${g} and ${a}.`,
      `A draw is a real outcome in this ${L} fixture, at ${d}% on our numbers.`,
      `The stalemate chance is ${d}%, which is high on any reading of the numbers.`,
      `${g} against ${a} carries a ${d}% draw on the numbers, so a shared result is not far-fetched.`,
      `At ${d}%, the draw is a serious option for ${g} and ${a}, not a footnote.`,
    ], seed);
  }
  return pick([
    `The draw gets ${d}%, so ${g} or ${a} should decide this one.`,
    `A draw sits at ${d}%, which leaves the ${L} result open to one side.`,
    d < 20
      ? `At ${d}%, the draw is unlikely on our numbers for ${g} against ${a}.`
      : `At ${d}%, the draw is a live option for ${g} against ${a}, though not the main line.`,
    `Only ${d}% of our chance sits on a draw, so this is a result, not a stalemate.`,
    `${g} and ${a} are not expected to share this one, with the draw at ${d}%.`,
  ], seed);
}

// Odds against we, for the side we favours. Only when both pieces exist.
function marketLine(f) {
  if (!f.odds || !ok(f.modelHome) || !ok(f.modelAway)) return null;
  const favIsHome = f.modelHome >= f.modelAway;
  const price = favIsHome ? f.odds.home : f.odds.away;
  if (!ok(price)) return null;
  const p = (favIsHome ? f.modelHome : f.modelAway) / 100;
  const edge = Math.round((p * price - 1) * 100);
  const side = favIsHome ? f.home : f.away;
  const seed = hash(f.id + "market");
  if (edge > 0) {
    return pick([
      `At ${num(price, 2)}, the price on ${side} is about ${edge}% above our chance.`,
      `${side} at ${num(price, 2)} pays more than our chance justifies by about ${edge}%.`,
      `The ${num(price, 2)} on ${side} leaves a gap of roughly ${edge}% in our favour.`,
      `Priced at ${num(price, 2)}, ${side} offer about ${edge}% more than our view.`,
    ], seed);
  }
  return pick([
    `At ${num(price, 2)}, the price on ${side} does not clear our chance.`,
    `${side} at ${num(price, 2)} is priced tighter than we would like.`,
    `The ${num(price, 2)} on ${side} gives no edge over our view.`,
    `Priced at ${num(price, 2)}, ${side} leave the bookmaker with the better of the deal.`,
  ], seed);
}

// What could make the read wrong. Each line uses a real fact from this match.
function riskLine(f) {
  const lines = [];
  if (f.odds && ok(f.modelHome) && ok(f.modelAway)) {
    const favIsHome = f.modelHome >= f.modelAway;
    const price = favIsHome ? f.odds.home : f.odds.away;
    const side = favIsHome ? f.home : f.away;
    if (ok(price) && price < 1.6) lines.push(`At ${num(price, 2)} on ${side}, one slipped goal costs most of the price.`);
  }
  if (f.h2h && f.h2h.avgGoals >= 3) lines.push(`Their meetings average ${num(f.h2h.avgGoals)} goals, so a cagey first half would break any over read.`);
  if (f.h2h && f.h2h.draws >= 2) lines.push(`${f.h2h.draws} of the last ${f.h2h.n} meetings ended level, so a stalemate is the realistic way this goes wrong.`);
  if (ok(f.modelDraw) && f.modelDraw >= 28) lines.push(`With the draw at ${Math.round(f.modelDraw)}%, a late equaliser would undo the read.`);
  if (!lines.length) {
    lines.push(pick([
      `An early goal for ${f.away} would change the picture quickly.`,
      `Late team news on either side, ${f.home} or ${f.away}, is the main risk here.`,
      `A red card in the ${f.league} match would break this read.`,
      `If the first twenty minutes go against the favourite, the read needs another look.`,
      `Check the ${f.home} and ${f.away} lineups an hour before kick-off, because a rotation would change the picture.`,
      `Weather or a pitch problem would shift the tempo, and this read depends on tempo.`,
      `${f.away} scoring first would test the read more than anything else in this match.`,
      `A late change to either side's starting eleven would be the first thing to recheck.`,
    ], hash(f.id + f.away + "risk")));
  }
  return lines[hash(f.id + "pick") % lines.length];
}

export function matchAnalysis(f) {
  // When the draw price is known, the critical read carries the market comparison, so the older line is left out.
  const base = [formLine(f), h2hLine(f), drawLine(f), f.draw ? null : marketLine(f), riskLine(f)].filter(Boolean);
  // Critical read from numbers on this page only (see critical.js). Sentences are added only when the figures exist.
  let crit = [];
  if (f.goals) {
    // Margin-free market chances need all three prices. Without the draw, the market check is left out.
    let mkt = null;
    if (f.odds && f.odds.home && f.odds.away && f.draw) {
      const ih = 1 / f.odds.home, id = 1 / f.draw, ia = 1 / f.odds.away, t = ih + id + ia;
      mkt = { home: (ih / t) * 100, away: (ia / t) * 100 };
    }
    try {
      crit = criticalRead({
        home: f.home, away: f.away,
        homePct: f.modelHome, drawPct: f.modelDraw, awayPct: f.modelAway,
        marketHome: mkt ? { pct: mkt.home } : undefined,
        marketAway: mkt ? { pct: mkt.away } : undefined,
        pick: f.pick ? { label: f.pick.label, price: f.pick.odd, pct: f.pick.pct } : null,
        expectedGoals: f.expectedGoals,
        goalsScoredHome: f.goals.homeScored, goalsConcededHome: f.goals.homeConceded,
        goalsScoredAway: f.goals.awayScored, goalsConcededAway: f.goals.awayConceded,
      });
    } catch (e) { crit = []; }
  }
  return [...base, ...crit].filter(Boolean).join(" ");
}

// Used by views.js: intro, the existing story (or fallback), then analysis.
export function voiceParas(m, past, story, fallback, res) {
  const body = story?.paras?.length ? story.paras : fallback(m);
  let vi;
  try { vi = voiceInput(m, past, res); } catch { return body; }
  return [matchIntro(vi), ...body, matchAnalysis(vi)].filter(Boolean);
}
