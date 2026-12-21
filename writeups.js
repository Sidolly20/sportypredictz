// Page writing built only from the data each page holds. A sentence appears only when its facts exist.
const pick = (seed, list) => { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return list[h % list.length]; };
const pl = (n, w) => `${n} ${w}${n === 1 ? "" : w.endsWith("ch") ? "es" : "s"}`;
// Strict club matching: "Chelsea FC" is Chelsea, but Manchester City is never Manchester United.
const words = (n) => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((t) => t && !["fc", "afc", "cf", "sc", "ac"].includes(t));
export const sameClub = (a, b) => { const x = words(a), y = words(b); return x.length > 0 && y.length > 0 && (x.every((t) => y.includes(t)) || y.every((t) => x.includes(t))); };
const rowsOf = (s) => ((s && s.groups && s.groups[0] && s.groups[0].rows) || []).filter((r) => r.p && r.pts != null);
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);

// One club's finished games, newest first, seen from its side.
function record(list, name, same) {
  const g = list.map((x) => { const home = same(x.home.name, name); return { home, f: home ? x.score.home : x.score.away, a: home ? x.score.away : x.score.home }; });
  const run = (test) => { const i = g.findIndex((x) => !test(x)); return i < 0 ? g.length : i; };
  return { g, n: g.length, w: g.filter((x) => x.f > x.a).length, d: g.filter((x) => x.f === x.a).length, l: g.filter((x) => x.f < x.a).length,
    gf: sum(g, (x) => x.f), ga: sum(g, (x) => x.a), clean: g.filter((x) => !x.a).length, blank: g.filter((x) => !x.f).length,
    over: g.filter((x) => x.f + x.a > 2).length, both: g.filter((x) => x.f && x.a).length,
    wins: run((x) => x.f > x.a), losses: run((x) => x.f < x.a), unbeaten: run((x) => x.f >= x.a), winless: run((x) => x.f <= x.a) };
}

function formLine(name, r, seed) {
  if (r.n < 3) return "";
  const count = `${pl(r.w, "win")}, ${pl(r.d, "draw")} and ${r.l} ${r.l === 1 ? "defeat" : "defeats"}`;
  if (r.wins >= 3) return pick(seed, [`${name} arrive on a run of ${r.wins} straight wins.`, `Momentum is with ${name}, who have won their last ${r.wins}.`]);
  if (r.losses >= 3) return pick(seed, [`${name} have lost ${r.losses} in a row and badly need a response.`, `It has been a rough spell for ${name}: ${r.losses} straight defeats.`]);
  if (r.unbeaten >= 4) return `${name} are unbeaten in ${r.unbeaten}, so they have been hard to put away.`;
  if (r.winless >= 4) return `${name} have gone ${r.winless} games without a win.`;
  return pick(seed, [`${name} have been mixed, with ${count} from the last ${r.n}.`, `The last ${r.n} games brought ${name} ${count}.`]);
}

export function matchStory(m, past, standings, tp, { same, ordinal, fmtOdd }) {
  const h = m.home.name, a = m.away.name, id = m.id, out = [];
  let facts = 0;
  const rows = rowsOf(standings);
  const hi = rows.findIndex((r) => same(r.team, h)), ai = rows.findIndex((r) => same(r.team, a));
  const hr = record(past?.homeForm || [], h, same), ar = record(past?.awayForm || [], a, same);
  const done = m.res?.state === "ft" && m.res.h != null;

  if (done) {
    const { h: x, a: y } = m.res;
    out.push(`${h} ${x}-${y} ${a} is how it finished. ${x === y ? "Neither side could force a winner" : `${x > y ? h : a} took the points${Math.abs(x - y) >= 3 ? " in emphatic fashion" : Math.abs(x - y) === 1 ? " by a single goal" : ""}`}. The notes below show what the numbers around this fixture looked like.`);
  }
  if (hi >= 0 && ai >= 0) {
    facts++;
    const H = rows[hi], A = rows[ai], gap = Math.abs(H.pts - A.pts), top = hi < ai ? h : a, low = hi < ai ? a : h;
    const place = `${h} sit ${ordinal(hi + 1)} with ${H.pts} points and ${a} are ${ordinal(ai + 1)} with ${A.pts}.`;
    const angle = Math.max(hi, ai) < 6 ? "Both are near the top, so dropped points here would hurt."
      : rows.length > 10 && Math.min(hi, ai) >= rows.length - 6 ? "Both are in the lower reaches, which gives this the feel of a match neither can afford to lose."
      : gap >= 12 ? `That is a ${gap}-point gap, and on the table alone ${low} have plenty to prove against ${top}.`
      : gap <= 3 ? "There is very little between them, and the order could change on this result."
      : `${top} have a ${gap}-point cushion, useful but not decisive.`;
    out.push(`${place} ${angle}`);
  }
  if (hr.n >= 3 || ar.n >= 3) {
    facts++;
    const goals = hr.n >= 3 && ar.n >= 3
      ? (hr.over + ar.over >= (hr.n + ar.n) * 0.7 ? " Their recent games have mostly gone past 2.5 goals."
        : hr.over + ar.over <= (hr.n + ar.n) * 0.3 ? " Goals have been scarce in their recent matches." 
        : hr.clean >= 3 ? ` ${h} have also kept ${hr.clean} clean sheets in that stretch.`
        : ar.blank >= 2 ? ` One concern for ${a}: they failed to score in ${ar.blank} of those games.` : "") : "";
    out.push(`${formLine(h, hr, id)} ${formLine(a, ar, id + 1)}${goals}`.trim());
  }
  const meet = past?.meetings || [];
  if (meet.length) {
    facts++;
    const x = meet[0], level = x.score.home === x.score.away, won = x.score.home > x.score.away ? x.home.name : x.away.name;
    out.push(level ? `The last meeting we hold ended level, ${x.score.home}-${x.score.away}, so there is an argument still to settle.`
      : `The last meeting we hold finished ${x.home.name} ${x.score.home}-${x.score.away} ${x.away.name}. ${done ? "" : `${won} had the better of it, though one result only tells so much.`}`.trim());
  }
  const xg = m.prediction?.expected_goals, x1 = Number(xg?.home), x2 = Number(xg?.away);
  if (!done && x1 > 0 && x2 > 0) {
    const total = x1 + x2, edge = x1 - x2;
    const shape = total >= 3 ? "points towards an open game" : total <= 2.2 ? "points towards a tight, low-scoring game" : "suggests an ordinary scoring match";
    const split = Math.abs(edge) < 0.25 ? "with neither attack expected to do much more than the other" : `with ${edge > 0 ? h : a} expected to create the more dangerous chances`;
    const use = total >= 3 ? "If the result feels too close to call, the goals markets may be the clearer angle." : total <= 2.2 ? "One goal could settle it, so backing a big winning margin looks risky." : "Neither a goal rush nor a stalemate stands out.";
    out.push(`The model expects about ${total.toFixed(1)} goals, which ${shape}, ${split}. ${use}`);
  }
  if (tp && !done) {
    const tail = tp.pct >= 70 ? "That is a strong lean, but it still fails often enough to matter."
      : tp.pct >= 55 ? "It is a fair lean rather than a sure thing."
      : "The margin is thin, so this is one to treat with caution.";
    const price = tp.odd ? ` at ${fmtOdd(tp.odd)}` : "";
    out.push(pick(id, [`Our pick is ${tp.label}${price}, which the model puts at ${Math.round(tp.pct)}%. ${tail}`, `The model lands on ${tp.label}${price}, with a ${Math.round(tp.pct)}% chance. ${tail}`]));
  }
  return { paras: out, facts };
}

export function leagueStoryLines(name, matches, recent, standings, topPickOf) {
  const rows = rowsOf(standings), out = [];
  if (rows.length >= 4 && rows[0].p >= 3) {
    const gap = rows[0].pts - rows[1].pts;
    out.push(gap >= 7 ? `${rows[0].team} have opened a ${gap}-point lead in ${name}, leaving the rest to chase.`
      : gap === 0 ? `${rows[0].team} and ${rows[1].team} are level on ${rows[0].pts} points at the top of ${name}.`
      : `Only ${pl(gap, "point")} ${gap === 1 ? "separates" : "separate"} ${rows[0].team} from ${rows[1].team} at the top of ${name}.`);
    const g = rows.filter((r) => r.gf != null && r.ga != null);
    if (g.length === rows.length) {
      const att = [...g].sort((x, y) => y.gf - x.gf)[0], def = [...g].sort((x, y) => x.ga - y.ga)[0];
      out.push(att === def ? `${att.team} have both the most goals (${att.gf}) and the fewest conceded (${def.ga}).`
        : `${att.team} have the most goals with ${att.gf}, while ${def.team} have been the hardest to score against, conceding ${def.ga}.`);
    }
  }
  const r = recent.filter((x) => x.score?.home != null && x.score?.away != null);
  if (r.length >= 6) {
    const avg = sum(r, (x) => x.score.home + x.score.away) / r.length;
    const home = r.filter((x) => x.score.home > x.score.away).length, draw = r.filter((x) => x.score.home === x.score.away).length;
    out.push(`Looking only at the last ${r.length} results, games averaged ${avg.toFixed(1)} goals. Home sides won ${home}, away sides ${r.length - home - draw} and ${draw} were drawn.${avg >= 3 ? " It has been an open spell." : avg <= 2.1 ? " Matches have been tight and low on goals." : ""}`);
  }
  const p = matches.map((m) => ({ m, t: topPickOf(m) })).filter((x) => x.t).sort((x, y) => x.t.pct - y.t.pct);
  if (p.length >= 2) out.push(`Looking ahead, ${p[0].m.home.name} v ${p[0].m.away.name} is the hardest to call on our numbers, while ${p[p.length - 1].m.home.name} v ${p[p.length - 1].m.away.name} has the clearest lean.`);
  return out;
}

export function teamStoryLines(name, past, next, row, same) {
  const r = record(past.slice(0, 10), name, same), out = [];
  if (r.n >= 3) {
    out.push(formLine(name, r, name));
    const home = r.g.filter((x) => x.home), away = r.g.filter((x) => !x.home);
    if (home.length >= 2 && away.length >= 2) {
      const hw = home.filter((x) => x.f > x.a).length, aw = away.filter((x) => x.f > x.a).length;
      const d = hw / home.length - aw / away.length;
      out.push(`At home they won ${hw} of ${home.length}; away it was ${aw} of ${away.length}. ${d >= 0.3 ? "Their own ground has clearly suited them better." : d <= -0.3 ? "Unusually, they have looked stronger on the road." : "Venue has not made a big difference in this sample."}`);
    }
    out.push(`${r.both} of those ${r.n} games saw both sides score and ${r.over} went over 2.5 goals. ${r.clean ? `There ${r.clean === 1 ? "was" : "were"} ${pl(r.clean, "clean sheet")}` : "They did not keep a clean sheet"}${r.blank ? `, and ${pl(r.blank, "match")} without scoring.` : ", and they scored every time."}`);
  }
  if (row && next) out.push(`Next up is ${same(next.home.name, name) ? `a home game against ${next.away.name}` : `a trip to ${next.home.name}`}, a chance to add to their ${row.pts} points.`);
  return out;
}
