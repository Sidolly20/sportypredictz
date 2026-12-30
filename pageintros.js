// Introductions for match and club pages, written from each page's own numbers.
import { sameClub } from "./writeups.js";

const ord = (n) => `${n}${["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th"}`;
const rowsOf = (s) => ((s && s.groups && s.groups[0] && s.groups[0].rows) || []).filter((r) => r.p && r.pts !== null);
const pick = (seed, list) => list[[...String(seed)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length];

// Results for one club, newest first, as W / D / L
function formOf(list, name, same = sameClub) {
  return [...(list || [])].filter((x) => x.score && x.score.home != null && x.score.away != null)
    .sort((a, b) => b.ts - a.ts).map((x) => {
      const home = same(x.home.name, name);
      if (!home && !same(x.away.name, name)) return null;
      const d = home ? x.score.home - x.score.away : x.score.away - x.score.home;
      return d > 0 ? "W" : d < 0 ? "L" : "D";
    }).filter(Boolean).slice(0, 5);
}

function mood(name, f) {
  if (f.length < 3) return "";
  const w = f.filter((r) => r === "W").length, l = f.filter((r) => r === "L").length;
  const run = f.findIndex((r) => r !== f[0]), len = run < 0 ? f.length : run;
  if (len >= 3 && f[0] === "W") return `${name} arrive on a run of ${len} straight wins`;
  if (len >= 3 && f[0] === "L") return `${name} have lost their last ${len} and badly need a response`;
  if (!l) return `${name} are unbeaten in their last ${f.length}`;
  if (!w) return `${name} have not won any of their last ${f.length}`;
  return `${name} have won ${w} and lost ${l} of their last ${f.length}`;
}

// What a club is playing for, judged by its table place
function zone(r, rows) {
  const n = rows.length, pos = r.pos;
  if (n < 10 || r.p < 6) return "early";
  if (pos <= 2) return "title";
  if (pos <= 6) return "chase";
  if (pos > n - 3) return "drop";
  if (pos > n - 6) return "edge";
  return "mid";
}
const AIM = {
  title: "are right in the fight at the top",
  chase: "are pushing to break into the leading places",
  drop: "are scrapping to get away from the foot of the table",
  edge: "are looking nervously at the places below them",
  mid: "have the chance to climb out of mid-table",
  early: "are still shaping their season"
};

export function matchIntro(m, standings, past) {
  const h = m.home.name, a = m.away.name, lg = m.league.name, rows = rowsOf(standings);
  const hr = rows.find((r) => sameClub(r.team, h)), ar = rows.find((r) => sameClub(r.team, a));
  const out = [];
  if (hr && ar) {
    const zh = zone(hr, rows), za = zone(ar, rows);
    if (zh === "drop" && za === "drop") out.push(`This is a survival fight. ${h} (${ord(hr.pos)}) and ${a} (${ord(ar.pos)}) are both near the bottom of the ${lg}, and neither can afford to hand the other three points.`);
    else if (zh === "title" && za === "title") out.push(`A meeting at the very top of the ${lg}: ${h} are ${ord(hr.pos)}, ${a} are ${ord(ar.pos)}, and ${Math.abs(hr.pts - ar.pts)} points separate them.`);
    else if (zh === za) out.push(`${h} (${ord(hr.pos)}, ${hr.pts} points) and ${a} (${ord(ar.pos)}, ${ar.pts} points) meet in the ${lg}, and both ${AIM[zh]}.`);
    else out.push(`${h}, ${ord(hr.pos)} on ${hr.pts} points, ${AIM[zh]}. ${a}, ${ord(ar.pos)} on ${ar.pts}, ${AIM[za]}.`);
  } else {
    out.push(pick(h + a, [`${h} welcome ${a} in the ${lg}.`, `${a} travel to face ${h} in the ${lg}.`, `It is ${h} against ${a} in the ${lg}.`]));
  }
  const moods = [mood(h, formOf(past && past.homeForm, h)), mood(a, formOf(past && past.awayForm, a))].filter(Boolean);
  if (moods.length) out.push(`${moods.join(", while ")}.`);
  out.push(pick(a + h, ["Here is how we see it going.", "Below is our call and the numbers behind it.", "We have weighed it up, and our pick is below."]));
  return out.join(" ");
}

export function teamIntro(name, { standings, past, next, leagueName, same = sameClub } = {}) {
  const rows = rowsOf(standings), r = rows.find((x) => same(x.team, name));
  const out = [];
  if (r) out.push(`${name} ${AIM[zone(r, rows)]}: ${ord(r.pos)} in the ${leagueName} with ${r.pts} points from ${r.p} games.`);
  const md = mood(r ? "They" : name, formOf(past, name, same)).replace("They arrive", "They come in");
  if (md) out.push(`${md}.`);
  if (next) {
    const home = same(next.home.name, name), opp = home ? next.away.name : next.home.name;
    out.push(home ? `Next they host ${opp}, and we have that match covered below.` : `Next comes a trip to ${opp}, and we have that match covered below.`);
  } else out.push(`We will add our pick here as soon as their next match is listed.`);
  return out.join(" ");
}
