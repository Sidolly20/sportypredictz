// stories.js - decides what is worth writing, gathers the facts from the site's own data, and publishes.
// Every article goes through writer.js checks and blog.js publish rules. A story that fails is not saved.
import { savePost, allPosts, loadPosts, blogStatus } from "./blog.js";
import { writeArticle, writerOn } from "./writer.js";
import { allFinished, meetingsFor } from "./h2h.js";
import { picksBetween } from "./pickLog.js";
import { loadMatchesBetween, loadFinished, loadSnapshotNear } from "./store.js";
import { getBoard, getLeagueResults, getStandings } from "./data.js";
import { leagueRank, topPick, judge } from "./logic.js";

const HOUR = 36e5, DAY = 864e5, LAGOS = HOUR; // Lagos is UTC+1 all year
const PUBLISH = process.env.AUTO_PUBLISH !== "0";
const WEEK_CAP = Number(process.env.AUTO_MAX_PER_WEEK || 10);
const TOP = new Set([1, 3, 4, 5, 6]); // Premier League, La Liga, Serie A, Bundesliga, Ligue 1
export const autoStatus = { key: false, lastRun: null, written: [], rejected: [], error: null };

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(fc|afc|cf)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const fmt = (ts, o) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", ...o }).format(new Date(ts));
const dayText = (ts) => fmt(ts, { weekday: "long", day: "numeric", month: "long" });
const keyDay = (ts) => new Date(ts + LAGOS).toISOString().slice(0, 10);
const startOfDay = (ts) => Date.parse(`${keyDay(ts)}T00:00:00+01:00`);
const lagos = (ts) => { const d = new Date(ts + LAGOS); return { dow: d.getUTCDay(), hour: d.getUTCHours(), date: d.getUTCDate() }; };

const scoreOf = (m) => {
  if (m.res && m.res.h != null && m.res.a != null) return [Number(m.res.h), Number(m.res.a)];
  if (m.score && m.score.home != null && m.score.away != null) return [Number(m.score.home), Number(m.score.away)];
  return null;
};
const isDone = (m) => !!scoreOf(m) && (m.done || m.res?.state === "ft" || /^(finished|ft|aet|pen)/i.test(String(m.status || "")));

// Stored history plus the last week's finished matches (the history index is only rebuilt once a day).
async function history() {
  const [old, recent] = await Promise.all([allFinished(), loadFinished(7)]);
  const out = [...old];
  for (const m of recent) {
    const s = scoreOf(m), ts = m.ts || Date.parse(m.kickoff);
    if (!s || !ts) continue;
    if (out.some((x) => Math.abs(x.ts - ts) < HOUR && norm(x.home.name) === norm(m.home.name))) continue;
    out.push({ id: m.id, ts, home: { name: m.home.name }, away: { name: m.away.name }, league: { name: m.league?.name || "" }, score: { home: s[0], away: s[1] } });
  }
  return out.sort((a, b) => a.ts - b.ts);
}
const clubRun = (list, club) => list.filter((x) => norm(x.home.name) === norm(club) || norm(x.away.name) === norm(club)).map((x) => {
  const home = norm(x.home.name) === norm(club), gf = home ? x.score.home : x.score.away, ga = home ? x.score.away : x.score.home;
  return { ts: x.ts, opp: home ? x.away.name : x.home.name, gf, ga, home, r: gf > ga ? "W" : gf === ga ? "D" : "L" };
});
// The pick log can lag behind the final score, so settle any open pick from the stored result here.
async function settledPicks(from, to) {
  const [picks, list] = await Promise.all([picksBetween(from, to), history()]);
  return picks.map((p) => {
    if (p.result) return p;
    const g = list.find((x) => Math.abs(x.ts - p.ts) < 30 * HOUR && norm(x.home.name) === norm(p.home));
    const result = g ? judge(p.k, g.score.home, g.score.away, true) : null;
    return result ? { ...p, h: g.score.home, a: g.score.away, result } : p;
  });
}
const pickLine = (p) => `Before kick-off our pick for ${p.home} v ${p.away} was "${p.label}" at ${p.pct}% model chance${p.odd ? `, price ${p.odd}` : ""}`;

// ---------- story builders: each returns a list of { key, kind, brief, facts, min, art } ----------

// Weekly league review: Friday to Monday, written Monday 07:00 or later, once every known match is final.
async function reviews(now, force) {
  const { dow, hour } = lagos(now);
  if (!force && !([1, 2, 3].includes(dow) && hour >= 7 && hour < 13)) return [];
  const today = startOfDay(now), sinceFri = (dow + 2) % 7;
  const from = today - sinceFri * DAY, to = from + 4 * DAY;
  const board = await getBoard().catch(() => ({ matches: [] }));
  const stored = await loadMatchesBetween(keyDay(from), keyDay(to - DAY));
  const finished = (await history()).filter((x) => x.ts >= from && x.ts < to);
  const picks = await settledPicks(from, to);
  const leagues = new Map();
  for (const m of [...stored, ...board.matches]) {
    const rank = leagueRank(m.league?.name);
    if (TOP.has(rank) && m.league?.id != null && !leagues.has(rank)) leagues.set(rank, m.league);
  }
  const out = [];
  for (const league of leagues.values()) {
    const rank = leagueRank(league.name);
    const mine = (m) => leagueRank(m.league?.name) === rank;
    const fromFeed = (await getLeagueResults(league, from, to).catch(() => [])).filter((m) => String(m.league?.id) === String(league.id)).map((m) => ({ ...m, done: true }));
    const games = new Map();
    for (const m of [...stored, ...board.matches, ...finished.map((x) => ({ ...x, done: true })), ...fromFeed]) {
      const ts = m.ts || Date.parse(m.kickoff);
      if (!mine(m) || !(ts >= from && ts < to)) continue;
      const k = norm(m.home.name);
      if (!games.has(k) || isDone({ ...m, ts })) games.set(k, { ...m, ts });
    }
    const list = [...games.values()].sort((a, b) => a.ts - b.ts);
    const off = (m) => /postpon|cancel|abandon|suspend/i.test(String(m.status || ""));
    // Wait while any match has no final score, unless it is postponed or a day and a half has passed.
    if (!force && list.some((m) => !isDone(m) && !off(m) && now - m.ts < 36 * HOUR)) continue;
    const done = list.filter(isDone);
    if (done.length < 6) continue;

    const table = await getStandings(league).catch(() => null);
    const rows = table?.groups?.length === 1 ? table.groups[0].rows || [] : [];
    const row = new Map(rows.map((r) => [norm(r.team), r]));
    const old = rows.length ? await loadSnapshotNear(league.id, Math.floor((now - from) / DAY) + 1).catch(() => null) : null;
    const was = new Map((old?.rows || []).map((r) => [norm(r.team), r.pos]));
    const facts = [`League: ${league.name}. Matches played from ${dayText(from)} to ${dayText(to - DAY)}.`];
    const scores = [];
    for (const m of done) {
      const [h, a] = scoreOf(m);
      let p = picks.find((x) => norm(x.home) === norm(m.home.name) && Math.abs(x.ts - m.ts) < 30 * HOUR);
      if (p && !p.result) { p.result = judge(p.k, h, a, true); if (p.result) Object.assign(p, { h, a }); }
      let line = `${m.home.name} ${h}-${a} ${m.away.name} (${dayText(m.ts)}).`;
      if (p) {
        line += ` ${pickLine(p)}; the pick ${p.result === "won" ? "won" : p.result === "lost" ? "lost" : "has no recorded outcome, so say nothing about how it did"}.`;
      }
      facts.push(line);
      scores.push({ home: m.home.name, away: m.away.name, h, a });
    }
    for (const m of done) for (const t of [m.home.name, m.away.name]) {
      const r = row.get(norm(t));
      if (r && (r.pos <= 3 || (was.has(norm(t)) && Math.abs(was.get(norm(t)) - r.pos) >= 2))) facts.push(`Table now: ${t} are in position ${r.pos} with ${r.pts} points${was.has(norm(t)) && was.get(norm(t)) !== r.pos ? `; before this round they were in position ${was.get(norm(t))}` : was.has(norm(t)) ? " (same place as before the round, no need to say so)" : ""}.`);
    }
    for (const m of list.filter((x) => !isDone(x))) facts.push(`Not played or no result: ${m.home.name} v ${m.away.name}.`);
    const settled = picks.filter((p) => mine({ league: { name: p.league } }) && (p.result === "won" || p.result === "lost"));
    if (settled.length) facts.push(`Our picks in this league this round: ${settled.filter((p) => p.result === "won").length} won out of ${settled.length} settled.`);
    const moved = rows.filter((r) => was.has(norm(r.team)) && was.get(norm(r.team)) !== r.pos).map((r) => ({ team: r.team, d: was.get(norm(r.team)) - r.pos })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 4);
    out.push({
      key: `review:${rank}:${keyDay(from)}`, kind: "review", min: 400, facts,
      brief: `The weekend story of the ${league.name}. Open on whatever truly mattered most (a fall at the top, a surprise winner, or our pick being badly wrong), build the piece around two or three threads that connect matches (do not take the matches one by one), group the minor results in a sentence or two, and cover how the table moved, which team did better than we expected, and what to watch next.`,
      art: { league: league.name, scores: scores.slice(0, 10), moved }
    });
  }
  return out;
}

// Where we got it wrong: a confident pick from yesterday that lost.
async function misses(now, force) {
  const { dow, hour } = lagos(now);
  if (!force && !(dow !== 1 && hour >= 8 && hour < 13)) return []; // Monday belongs to the reviews
  const to = startOfDay(now), from = to - DAY * (force ? 7 : 1);
  const picks = await settledPicks(from, to);
  const p = picks.filter((x) => x.result === "lost" && x.pct >= 65 && x.h != null).sort((a, b) => b.pct - a.pct)[0];
  if (!p) return [];
  const list = await history();
  const facts = [`${pickLine(p)} (${p.league}, ${dayText(p.ts)}).`, `The match finished ${p.home} ${p.h}-${p.a} ${p.away}, so the pick lost.`];
  for (const t of [p.home, p.away]) for (const g of clubRun(list, t).filter((x) => x.ts < p.ts - HOUR).slice(-5)) facts.push(`Earlier result: ${t} ${g.gf}-${g.ga} v ${g.opp}, ${g.home ? "at home" : "away"} (${dayText(g.ts)}).`);
  const settled = picks.filter((x) => x.result === "won" || x.result === "lost");
  facts.push(`Across the same period ${settled.filter((x) => x.result === "won").length} of our ${settled.length} settled picks won.`);
  return [{ key: `miss:${p.id}`, kind: "shock", min: 250, facts, brief: "An honest look at a confident pick of ours that lost: what the numbers said beforehand, what happened, and what a reader should take from it. No excuses.", art: { home: p.home, away: p.away, h: p.h, a: p.a, pct: p.pct, label: p.label } }];
}

// Friday: three matches worth watching, from picks already on the board.
async function preview(now, force) {
  const { dow, hour } = lagos(now);
  if (!force && !(dow === 5 && hour >= 7 && hour < 13)) return [];
  const board = await getBoard();
  const list = await history();
  const cands = board.matches.filter((m) => m.ts > now && m.ts < now + 3 * DAY && TOP.has(leagueRank(m.league.name))).map((m) => ({ m, p: topPick(m) })).filter((x) => x.p);
  if (cands.length < 3) return [];
  const chosen = [];
  const add = (x) => { if (x && !chosen.includes(x)) chosen.push(x); };
  add([...cands].sort((a, b) => b.p.pct - a.p.pct)[0]);
  add([...cands].sort((a, b) => a.p.pct - b.p.pct)[0]);
  const met = [];
  for (const c of cands) met.push({ c, n: (await meetingsFor(c.m.home.name, c.m.away.name, c.m.ts)).length });
  add(met.sort((a, b) => b.n - a.n || leagueRank(a.c.m.league.name) - leagueRank(b.c.m.league.name)).find((x) => !chosen.includes(x.c))?.c);
  const facts = [];
  for (const { m, p } of chosen) {
    facts.push(`${m.home.name} v ${m.away.name}, ${m.league.name}, ${dayText(m.ts)}. Our current pick is "${p.label}" at ${Math.round(p.pct)}% model chance, price ${Number(p.odd).toFixed(2)}.`);
    for (const x of await meetingsFor(m.home.name, m.away.name, m.ts)) facts.push(`Earlier meeting: ${x.home.name} ${x.score.home}-${x.score.away} ${x.away.name} (${fmt(x.ts, { month: "long", year: "numeric" })}).`);
    for (const t of [m.home.name, m.away.name]) for (const g of clubRun(list, t).slice(-4)) facts.push(`Recent result: ${t} ${g.gf}-${g.ga} v ${g.opp}, ${g.home ? "at home" : "away"}.`);
  }
  return [{ key: `preview:${keyDay(now)}`, kind: "preview", min: 300, facts, brief: "Three matches worth a reader's time this weekend, and why each one is interesting: one we lean to most, one we find hardest to call, and one with a story behind it.", art: { games: chosen.map(({ m, p }) => ({ home: m.home.name, away: m.away.name, pct: Math.round(p.pct) })) } }];
}

// Streaks: only when a run of 5 or more faces its next test soon, or has just ended.
async function streaks(now, force) {
  if (!force && lagos(now).hour < 10) return [];
  const list = await history();
  const board = await getBoard().catch(() => ({ matches: [] }));
  const clubs = new Set(list.filter((x) => now - x.ts < 14 * DAY).flatMap((x) => [x.home.name, x.away.name]));
  const out = [];
  for (const club of clubs) {
    const run = clubRun(list, club);
    const count = (arr, ok) => { let n = 0; for (let i = arr.length - 1; i >= 0 && ok(arr[i]); i--) n++; return n; };
    const last = run[run.length - 1];
    if (!last) continue;
    const before = run.slice(0, -1), ended = count(before, (g) => g.r !== "L");
    const unbeaten = count(run, (g) => g.r !== "L"), losing = count(run, (g) => g.r === "L"), winning = count(run, (g) => g.r === "W");
    const next = board.matches.find((m) => m.ts > now && m.ts < now + 4 * DAY && (norm(m.home.name) === norm(club) || norm(m.away.name) === norm(club)));
    let type, n, games;
    if (last.r === "L" && ended >= 5 && now - last.ts < 2 * DAY) { type = "ended"; n = ended; games = run.slice(-(ended + 1)); }
    else if (next && unbeaten >= 5) { type = "unbeaten"; n = unbeaten; games = run.slice(-unbeaten); }
    else if (next && losing >= 4) { type = "losing"; n = losing; games = run.slice(-losing); }
    else if (next && winning >= 4) { type = "winning"; n = winning; games = run.slice(-winning); }
    else continue;
    const runText = { unbeaten: "without defeat", losing: "losing every time", winning: "winning every time" }[type];
    const facts = [type === "ended" ? `${club}'s run of ${n} matches without defeat has just ended.` : `${club} have gone ${n} matches ${runText} in our stored results.`];
    for (const g of games.slice(-10)) facts.push(`${club} ${g.gf}-${g.ga} v ${g.opp}, ${g.home ? "at home" : "away"} (${dayText(g.ts)}).`);
    if (next && type !== "ended") { const p = topPick(next); facts.push(`Next: ${next.home.name} v ${next.away.name} on ${dayText(next.ts)}.${p ? ` Our pick is "${p.label}" at ${Math.round(p.pct)}% model chance.` : ""}`); }
    facts.push("Our records are only the matches this site has stored, not a full league history.");
    out.push({ key: `streak:${type}:${norm(club)}:${keyDay(games[0].ts)}`, kind: "streak", min: 250, facts, n, brief: type === "ended" ? "A long unbeaten run has just ended. Tell how it was built and what broke it, using only the scores." : "A run that is about to be tested. What it is made of, how convincing it looks, and what could end it.", art: { team: club, n, form: games.slice(-8).map((g) => g.r), type } });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, 1);
}

// Monthly report card on our own picks.
async function report(now, force) {
  const { date, hour } = lagos(now);
  if (!force && !(date <= 3 && hour >= 9)) return [];
  const d = new Date(now + LAGOS), start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1) - LAGOS, end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - LAGOS;
  const picks = (await settledPicks(start, end)).filter((p) => p.result === "won" || p.result === "lost");
  if (picks.length < 20) return [];
  const won = picks.filter((p) => p.result === "won").length, rate = Math.round((won / picks.length) * 100), month = fmt(start, { month: "long", year: "numeric" });
  const facts = [`Month: ${month}. ${won} of ${picks.length} settled picks won, which is ${rate}%.`];
  const by = new Map();
  for (const p of picks) { const g = by.get(p.label) || [0, 0]; g[1]++; if (p.result === "won") g[0]++; by.set(p.label, g); }
  for (const [label, [w, t]] of by) if (t >= 3) facts.push(`Pick type "${label}": ${w} won out of ${t}.`);
  for (const p of picks.filter((x) => x.result === "lost").sort((a, b) => b.pct - a.pct).slice(0, 3)) facts.push(`${pickLine(p)}; it finished ${p.h}-${p.a}.`);
  if (picks.length === 1000) return []; // the read was cut off, so the totals would be wrong
  return [{ key: `report:${keyDay(start).slice(0, 7)}`, kind: "report", min: 300, facts, brief: "Our monthly report card: what worked, what did not, and what a reader should trust less. Be frank.", art: { month, won, total: picks.length, rate } }];
}

// Big clubs for head-to-head articles. Set BIG_CLUBS in the environment to change the list.
const BIG = (process.env.BIG_CLUBS || "Arsenal,Chelsea,Liverpool,Manchester City,Manchester United,Tottenham,Real Madrid,Barcelona,Atletico Madrid,Bayern Munich,Borussia Dortmund,Juventus,AC Milan,Inter Milan,Paris Saint-Germain,Napoli")
  .split(",").map((x) => norm(x.trim())).filter(Boolean);

// Rivalry preview: an upcoming match between two big clubs that have met at least three times in our records.
async function rivalries(now, force) {
  if (!force && lagos(now).hour < 10) return [];
  const board = await getBoard().catch(() => ({ matches: [] }));
  const out = [];
  for (const m of board.matches) {
    if (!(m.ts > now && m.ts < now + 4 * DAY)) continue;
    const a = norm(m.home.name), b = norm(m.away.name);
    if (!BIG.includes(a) || !BIG.includes(b) || a === b) continue;
    const meets = await meetingsFor(m.home.name, m.away.name, m.ts, 8);
    if (meets.length < 3) continue;
    const homeWins = meets.filter((x) => norm(x.home.name) === a ? x.score.home > x.score.away : x.score.away > x.score.home).length;
    const awayWins = meets.filter((x) => norm(x.home.name) === b ? x.score.home > x.score.away : x.score.away > x.score.home).length;
    const facts = [`${m.home.name} v ${m.away.name} in the ${m.league.name} on ${dayText(m.ts)}.`,
      `In our last ${meets.length} stored meetings, ${m.home.name} have won ${homeWins}, ${m.away.name} ${awayWins}, and ${meets.length - homeWins - awayWins} ended level.`];
    for (const x of meets.slice(-6)) facts.push(`Earlier meeting: ${x.home.name} ${x.score.home}-${x.score.away} ${x.away.name} (${fmt(x.ts, { month: "long", year: "numeric" })}).`);
    const p = topPick(m);
    if (p) facts.push(`Our pick is "${p.label}" at ${Math.round(p.pct)}% model chance.`);
    facts.push("Our records are only the matches this site has stored, not a full league history.");
    out.push({ key: `rivalry:${[a, b].sort().join("|")}:${keyDay(m.ts)}`, kind: "rivalry", min: 300, facts,
      brief: "A meeting between two big clubs. Say what their recent meetings show, using only the scores, and what this match could decide. Do not predict a winner beyond the model's own view." });
  }
  return out.sort((x, y) => y.facts.length - x.facts.length).slice(0, 1);
}

const BUILDERS = { review: reviews, miss: misses, preview, report, streak: streaks, rivalry: rivalries };
const meta = (p) => { const m = String(p.notes || "").match(/^gd-auto:(\{.*\})/); try { return m ? JSON.parse(m[1]) : null; } catch { return null; } };
const tries = new Map();
let running = false;

async function write(c, previous) {
  const names = [...new Set((await history()).flatMap((x) => [x.home.name, x.away.name]))];
  return writeArticle({ brief: c.brief, facts: c.facts, min: c.min, previous, otherNames: names });
}
const autoPosts = () => allPosts().filter((p) => meta(p)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

// One test article of a kind, returned as text and never saved.
export async function testStory(kind) {
  if (!writerOn()) return { error: "GEMINI_API_KEY is not set." };
  const build = BUILDERS[kind];
  if (!build) return { error: `Choose one of: ${Object.keys(BUILDERS).join(", ")}` };
  const [c] = await build(Date.now(), true);
  if (!c) return { error: "Not enough data for this kind of article yet." };
  return { ...(await write(c, autoPosts().slice(0, 30))), facts: c.facts };
}

export async function runStories() {
  autoStatus.key = writerOn();
  if (running || !writerOn()) return;
  running = true;
  try {
    if (!blogStatus.loaded) await loadPosts();
    if (blogStatus.dbOk === false) throw new Error("Blog storage is unavailable, so nothing was written (avoids duplicates).");
    autoStatus.error = null;
    const now = Date.now();
    for (const [name, build] of Object.entries(BUILDERS)) {
      let list = [];
      try { list = await build(now, false); } catch (e) { autoStatus.error = `${name}: ${e.message}`; continue; }
      for (const c of list) {
        const mine = autoPosts();
        if (mine.some((p) => meta(p).key === c.key)) continue;
        const week = mine.filter((p) => now - Date.parse(p.createdAt) < 7 * DAY);
        if (week.length >= WEEK_CAP) break;
        if (c.kind === "streak" && week.some((p) => meta(p).kind === "streak" && now - Date.parse(p.createdAt) < 2 * DAY)) continue;
        if ((tries.get(c.key) || 0) >= 3) continue;
        tries.set(c.key, (tries.get(c.key) || 0) + 1);
        try {
          const { article, problems } = await write(c, mine.slice(0, 30));
          if (!article) { autoStatus.rejected = [{ key: c.key, problems, at: new Date().toISOString() }, ...autoStatus.rejected].slice(0, 10); continue; }
          const { post } = await savePost({ title: article.title, body: article.body, summary: "", sources: "GoalDossier match records and pre-match picks. Written automatically from this data.", notes: `gd-auto:${JSON.stringify({ key: c.key, kind: c.kind, art: c.art })}` }, PUBLISH ? "publish" : "draft");
          autoStatus.written = [{ slug: post.slug, status: post.status, at: new Date().toISOString() }, ...autoStatus.written].slice(0, 10);
        } catch (e) { autoStatus.error = `${c.key}: ${e.message}`; }
      }
    }
    autoStatus.lastRun = new Date().toISOString();
  } catch (e) { autoStatus.error = e.message; }
  finally { running = false; }
}

export function startStories() {
  autoStatus.key = writerOn();
  setTimeout(runStories, 4 * 60 * 1000).unref?.();
  setInterval(runStories, 2 * 60 * 60 * 1000).unref?.();
}
