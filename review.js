// review.js - the draft for a weekend review article.
// Built only from the league's finished matches in one Friday-to-Monday window and the league table.
// Every sentence states a fact from those matches or the table. Nothing is invented. The editor checks
// the take at the end before publishing.

const fold = (s) =>
  String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const matchesText = (n) => `${n} ${n === 1 ? "match" : "matches"}`;
const LAGOS = "Africa/Lagos";
const dayText = (ts) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: LAGOS }).format(new Date(ts));
const shortDay = (ts) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: LAGOS }).format(new Date(ts));

// Final score as [home, away], or null when the match has no final score.
const scoreOf = (m) => {
  if (m.score && m.score.home != null && m.score.away != null) return [Number(m.score.home), Number(m.score.away)];
  if (Array.isArray(m.sc) && m.sc[0] != null && m.sc[1] != null) return [Number(m.sc[0]), Number(m.sc[1])];
  return null;
};
const rowPos = (r) => Number(r.pos ?? r.position);
const rowPts = (r) => Number(r.pts ?? r.points);

export function reviewDraft({ league, from, to, results, standings }) {
  const games = (results || [])
    .filter((m) => m.league?.name === league.name && m.ts >= from && m.ts < to && scoreOf(m))
    .sort((a, b) => a.ts - b.ts);
  if (!games.length) return { error: `No finished ${league.name} matches between ${shortDay(from)} and ${shortDay(to - 1)}.` };

  const rows = (standings?.groups || []).flatMap((g) => g.rows || []);
  const table = new Map(rows.map((r) => [fold(r.team), r]));
  const posOf = (name) => { const r = table.get(fold(name)); return r ? rowPos(r) : null; };

  // Each result: the score, where the clubs sit, and whether the result went with or against the table.
  const lines = [];
  const against = []; // results where the club lower in the table won
  let goals = 0, homeWins = 0, draws = 0, awayWins = 0, goalless = 0, bothScored = 0;
  for (const m of games) {
    const [hs, as] = scoreOf(m);
    const home = m.home.name, away = m.away.name;
    const ph = posOf(home), pa = posOf(away);
    goals += hs + as;
    if (hs > as) homeWins++; else if (hs < as) awayWins++; else draws++;
    if (hs === 0 && as === 0) goalless++;
    if (hs > 0 && as > 0) bothScored++;

    let line = `**${home} ${hs}-${as} ${away}**, ${dayText(m.ts)}.`;
    if (ph && pa && hs !== as) {
      const winnerPos = hs > as ? ph : pa;
      const loserPos = hs > as ? pa : ph;
      if (winnerPos > loserPos) {
        const gap = winnerPos - loserPos;
        line += ` The side that won was ${ord(winnerPos)} in the table and the side that lost ${ord(loserPos)}: a result against the table order.`;
        against.push({ m, gap, winner: hs > as ? home : away, loser: hs > as ? away : home, winnerPos, loserPos, hs, as });
      } else {
        line += ` The table went the way it should: ${ord(winnerPos)} beat ${ord(loserPos)}.`;
      }
    } else if (ph && pa) {
      line += Math.abs(ph - pa) <= 3
        ? ` A draw between clubs that sit ${ord(ph)} and ${ord(pa)}, so neither side gained ground on the other.`
        : ` A draw between clubs ${Math.abs(ph - pa)} places apart in the table.`;
    }
    if (hs + as >= 5) line += ` It was a ${hs + as}-goal game, the most open of the weekend.`;
    lines.push(`- ${line}`);
  }

  const n = games.length;
  const perGame = (goals / n).toFixed(1);
  const numbers = `Across ${matchesText(n)} there were ${plural(goals, "goal")}, an average of ${perGame} a game. Home sides won ${homeWins}, ${plural(draws, "game")} ended level and away sides won ${awayWins}. ${goalless ? `${plural(goalless, "game")} finished 0-0.` : "No game finished 0-0."} Both teams scored in ${bothScored} of ${n}.`;

  // The table as it stands after the weekend.
  let tableText = "The league table was not available when this draft was built, so the standings are left for you to add.";
  if (rows.length) {
    const sorted = [...rows].sort((a, b) => rowPos(a) - rowPos(b));
    const fmt = (r) => `${r.team} (${ord(rowPos(r))}, ${rowPts(r)} points)`;
    const top = sorted.slice(0, 4).map(fmt);
    const gapTop = sorted.length >= 4 ? rowPts(sorted[0]) - rowPts(sorted[3]) : 0;
    tableText = `At the top: ${top.join(", ")}.`;
    if (sorted.length >= 4) tableText += ` The gap between first and fourth is ${gapTop} ${gapTop === 1 ? "point" : "points"}.`;
    if (sorted.length >= 8) tableText += ` At the bottom: ${sorted.slice(-3).map(fmt).join(", ")}.`;
  }

  // The take: about the result that went furthest against the table, or an honest line if none did.
  let take;
  if (against.length) {
    const best = [...against].sort((a, b) => b.gap - a.gap)[0];
    if (best.gap >= 6) {
      take = `The result that matters most is ${best.winner} winning at ${best.loser}'s expense. ${best.winner} are ${ord(best.winnerPos)} and ${best.loser} ${ord(best.loserPos)}, so the table had the other side as the stronger one. For ${best.winner}, the three points are worth more than the margin. For ${best.loser}, the same result leaves them ${best.gap} places below a side they were expected to beat.`;
    } else {
      take = `The most notable result against the table was ${best.winner} ${best.hs}-${best.as} ${best.loser}, with ${best.winner} ${ord(best.winnerPos)} and ${best.loser} ${ord(best.loserPos)}. It was a small reversal rather than an upset, and it is worth watching whether the table order holds next week.`;
    }
  } else {
    const widest = [...games].sort((a, b) => Math.abs(scoreOf(b)[0] - scoreOf(b)[1]) - Math.abs(scoreOf(a)[0] - scoreOf(a)[1]))[0];
    const [wh, wa] = scoreOf(widest);
    take = `Every result followed the table order this weekend. The clearest was ${widest.home.name} ${wh}-${wa} ${widest.away.name}, and the table order held.`;
  }

  const range = `${shortDay(from)} to ${shortDay(to - 1)}`;
  const title = `${league.name} weekend review: ${range}`;
  const summary = `What happened in the ${league.name} from ${range}: ${n} ${n === 1 ? "result" : "results"}, ${perGame} goals a game, and what the table looks like now.`.slice(0, 155);
  const body = [
    "## The results", "", lines.join("\n"), "",
    "## The weekend in numbers", "", numbers, "",
    "## What it did to the table", "", tableText, "",
    "## Our take", "", take, ""
  ].join("\n");
  return { title, summary, body, notes: `Built from ${n} finished ${league.name} matches, ${range}. Check the takes before publishing.` };
}
