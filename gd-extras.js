// gd-extras.js - the lower half of the homepage. Every number comes from the board, saved picks or stored results.
// A section with nothing real to show is left out.
import { esc, fmtOdd, clock, dayKey, todayKey, addDays, keyToTs, matchPath, leaguePath, topPick, rankPicks, marketsOf, fairOf, byLeague } from "./logic.js";
import { HOME, TEAMS } from "./content.js";
import { countryOf } from "./league-country.js";

const norm = (n) => String(n || "").toLowerCase().replace(/\b(fc|cf)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const state = (m) => (m.res && m.res.state) || "pre";
const teams = (m) => `${esc(m.home.name)} v ${esc(m.away.name)}`;
const icon = (l) => (l.logo ? `<img class="gx-lgi" src="${esc(l.logo)}" alt="" loading="lazy" width="24" height="24" data-fb="">` : `<span class="gx-lgi">⚽</span>`);
const head = (t) => `<h2>${t}</h2>`;
const more = (href, t) => `<a class="gx-more" href="${href}">${t} ›</a>`;
const rows = (list) => list.map((r, i) => `<a class="gx-rk" href="${r.href}"><i>${i + 1}</i><div><b>${r.a}</b><span>${r.b}</span></div><em>${r.c}</em></a>`).join("");

// ---------- data from the store (worked out in server.js, only for the homepage) ----------
const BOOKS = [["Home wins", ["1"]], ["Away wins", ["2"]], ["Draws", ["X"]], ["Double chance", ["1X", "X2", "12"]], ["Over 1.5", ["O1.5"]], ["Over 2.5", ["O2.5"]], ["Under 2.5", ["U2.5"]], ["Under 3.5", ["U3.5"]], ["Both score", ["GG"]]];
export function scorecard(picks) {
  const done = picks.filter((p) => p.result === "won" || p.result === "lost");
  return BOOKS.map(([name, keys]) => { const l = done.filter((p) => keys.includes(p.k)); return { name, won: l.filter((p) => p.result === "won").length, total: l.length }; })
    .filter((x) => x.total >= 5).sort((a, b) => b.total - a.total).slice(0, 4);
}

// last results of each club, newest first: "W" / "D" / "L"
function forms(all) {
  const map = new Map();
  for (let i = all.length - 1; i >= 0; i--) {
    const x = all[i], h = Number(x.score.home), a = Number(x.score.away);
    for (const [name, f, ag] of [[x.home.name, h, a], [x.away.name, a, h]]) {
      const k = norm(name), l = map.get(k) || [];
      if (l.length < 10) { l.push(f > ag ? "W" : f < ag ? "L" : "D"); map.set(k, l); }
    }
  }
  return map;
}

export function fromResults(all, matches) {
  const form = forms(all);
  const five = (name) => (form.get(norm(name)) || []).slice(0, 5);
  const names = [...new Set(matches.filter((m) => dayKey(m.ts) >= todayKey()).flatMap((m) => [m.home.name, m.away.name]))];
  const run = (l, ok) => { let n = 0; while (n < l.length && ok(l[n])) n++; return n; };
  const list = names.map((name) => ({ name, l: form.get(norm(name)) || [] })).filter((x) => x.l.length >= 4);
  const best = (ok, word, skip) => list.filter((x) => !skip.has(x.name)).map((x) => ({ name: x.name, n: run(x.l, ok), form: x.l.slice(0, 5), word })).filter((x) => x.n >= 3).sort((a, b) => b.n - a.n)[0];
  const runs = [], used = new Set();
  for (const [ok, word] of [[(r) => r === "W", "wins in a row"], [(r) => r !== "L", "unbeaten"], [(r) => r !== "W", "without a win"]]) {
    const b = best(ok, word, used);
    if (b) { runs.push(b); used.add(b.name); }
  }
  // goals a game by league, last 90 days
  const tally = new Map();
  for (const x of all) {
    if (!x.league.name || x.ts < Date.now() - 90 * 864e5) continue;
    const t = tally.get(x.league.name) || { g: 0, n: 0 };
    t.g += Number(x.score.home) + Number(x.score.away); t.n++;
    tally.set(x.league.name, t);
  }
  const goals = [...tally].filter(([, t]) => t.n >= 10).map(([name, t]) => ({ name, avg: t.g / t.n })).sort((a, b) => b.avg - a.avg).slice(0, 5);
  return { five, runs, goals };
}

// ---------- the sections ----------
const dots = (l) => `<p class="gx-dots">${l.map((r) => `<i class="gd-dot gd-${r}">${r}</i>`).join("")}</p>`;

function leagues(groups, all) {
  const today = todayKey();
  const seen = new Set(), list = [];
  for (const g of groups) { list.push({ l: g.league, n: g.matches.filter((m) => dayKey(m.ts) === today).length }); seen.add(g.league.name); }
  for (const l of all || []) if (!seen.has(l.name)) list.push({ l, n: 0 });
  if (!list.length) return "";
  return `${head("Pick your league")}<div class="gx-grid">${list.slice(0, 6).map(({ l, n }) => `<a href="${leaguePath(l)}">${icon(l)}<b>${esc(l.name)}</b><span>${n ? `${n} today` : esc(countryOf(l.name) || "Fixtures")}</span></a>`).join("")}</div>${more("/leagues", "All leagues and tables")}`;
}

function markets(upcoming) {
  const today = upcoming.filter((m) => dayKey(m.ts) === todayKey() && (!m.res || m.res.state === "pre"));
  const sets = [["over-2-5-goals", "Over 2.5"], ["both-teams-to-score", "Both score"], ["double-chance", "Double chance"]]
    .map(([slug, name]) => ({ slug, name, l: rankPicks(slug, today).filter((p) => slug !== "double-chance" || p.odd == null || Number(p.odd) >= 1.18).slice(0, 3) })).filter((x) => x.l.length);
  if (!sets.length) return "";
  return `${head("Today by market")}<div class="gx-tabs">${sets.map((s, i) => `<button type="button" data-gx="mk" data-i="${i}" class="${i ? "" : "v-on"}">${s.name}</button>`).join("")}</div>${sets.map((s, i) => `<div data-pane="mk"${i ? " hidden" : ""}>${rows(s.l.map((it) => ({ href: matchPath(it.m), a: teams(it.m), b: `${clock(it.m.ts)} · ${esc(it.m.league.name)}`, c: `${Math.round(it.pct)}%` })))}${more(`/predictions/${s.slug}`, "Every pick in this market")}</div>`).join("")}`;
}

function table(t) {
  const g = t && t.standings && t.standings.groups[0];
  if (!g || g.rows.length < 5) return "";
  return `<div class="gx-pc">${head("Table watch")}<table class="gx-table"><tr><th>#</th><th class="l">${esc(t.league.name)}</th><th>P</th><th>GD</th><th>Pts</th></tr>${g.rows.slice(0, 5).map((r, i) => `<tr><td>${r.pos ?? i + 1}</td><td class="l">${esc(r.team)}</td><td>${r.p ?? "–"}</td><td>${r.gd ?? "–"}</td><td><b>${r.pts ?? "–"}</b></td></tr>`).join("")}</table>${more(leaguePath(t.league), "Full table")}</div>`;
}

function tomorrow(matches) {
  const k = addDays(todayKey(), 1);
  const l = matches.filter((m) => dayKey(m.ts) === k && topPick(m)).sort((a, b) => topPick(b).pct - topPick(a).pct).slice(0, 3);
  if (!l.length) return "";
  return `${head("Early look: tomorrow")}${rows(l.map((m) => { const t = topPick(m); return { href: matchPath(m), a: teams(m), b: `${clock(m.ts)} · ${esc(t.label)}`, c: Number(t.odd) > 1 ? fmtOdd(t.odd) : "" }; }))}${more("/football-predictions-tomorrow", "All of tomorrow")}`;
}

function clubs() {
  const want = ["Arsenal", "Chelsea", "Liverpool", "Manchester City", "Manchester United", "Real Madrid", "Barcelona", "Bayern Munich", "Inter Milan"];
  let l = want.map((n) => TEAMS.find((t) => t.name === n)).filter(Boolean);
  if (l.length < 6) l = TEAMS.slice(0, 9);
  return `${head("Your club")}<div class="gx-chips">${l.map((t) => `<a href="/team/${t.slug}">${esc(t.name)}</a>`).join("")}<a href="/teams">All clubs ›</a></div>`;
}

const LEARN = [["/decimal-odds-explained", "What decimal odds mean", "Turn a price into a chance"], ["/accumulator-odds-explained", "How accumulators work", "Why each extra game costs you"], ["/bookmaker-margin-explained", "The bookmaker margin", "What the price hides"]];
const learn = () => `${head("Learn in 2 minutes")}${LEARN.map(([h, t, s], i) => `<a class="gx-learn" href="${h}"><i>${i + 1}</i><div><b>${t}</b><span>${s}</span></div></a>`).join("")}`;

function soon(upcoming) {
  const now = Date.now();
  const l = upcoming.filter((m) => m.ts > now && m.ts - now < 3 * 3600e3 && topPick(m)).sort((a, b) => a.ts - b.ts).slice(0, 3);
  if (!l.length) return "";
  return `${head("Kicking off soon")}${rows(l.map((m) => { const t = topPick(m); return { href: matchPath(m), a: teams(m), b: `<span data-cd="${m.ts}">${clock(m.ts)}</span> · ${esc(t.label)}`, c: Number(t.odd) > 1 ? fmtOdd(t.odd) : "" }; }))}`;
}

// The short-priced favourite that our numbers rate furthest below what its price says.
function twice(upcoming) {
  let top = null;
  for (const m of upcoming) for (const d of marketsOf(m)["1x2"]) {
    if (d.k === "X" || !(Number(d.odd) > 1 && Number(d.odd) <= 1.8) || !(Number(d.pct) > 0)) continue;
    const price = fairOf(m, d.k), gap = price - Number(d.pct);
    if (price && gap >= 5 && (!top || gap > top.gap)) top = { m, d, price, gap };
  }
  if (!top) return "";
  const bar = (t, v, c) => `<div class="gx-bar ${c}"><span>${t}</span><u><i style="width:${Math.round(v)}%"></i></u><em>${Math.round(v)}%</em></div>`;
  return `${head("Think twice")}<a class="gx-trap" href="${matchPath(top.m)}"><small>Short price, but we are not convinced</small><b>${esc(top.d.pick)} · ${fmtOdd(top.d.odd)}</b><small class="gx-dim">${teams(top.m)}</small>${bar("Price says", top.price, "")}${bar("We say", Number(top.d.pct), "gx-mine")}</a>`;
}

const reality = () => `${head("Slip reality check")}<div class="gx-box"><b>How many games on your slip?</b><input id="gxN" type="range" min="1" max="10" value="5" aria-label="Number of games"><div class="gx-nums"><div><b id="gxG">5</b>games</div><div><b id="gxO">7.59</b>total odds</div><div><b id="gxC" class="gx-live">13%</b>all win</div></div><span class="gx-dim">If each game is priced 1.50 and wins 2 times in 3. More games pay more and land less.</span></div>`;

function score(card) {
  if (!card || !card.length) return "";
  return `${head("Our scorecard by market")}<div class="gx-box">${card.map((x) => `<div class="gx-bar gx-mine"><span>${x.name}</span><u><i style="width:${Math.round((100 * x.won) / x.total)}%"></i></u><em>${x.won}/${x.total}</em></div>`).join("")}<span class="gx-dim">Settled picks from the last 30 days, wins and losses.</span></div>`;
}

function big(upcoming, pod, res) {
  const l = upcoming.filter((m) => !pod || m.id !== pod.id).sort((a, b) => byLeague(a.league, b.league) || a.ts - b.ts);
  const m = l.find((x) => dayKey(x.ts) === todayKey() && res.five(x.home.name).length >= 3 && res.five(x.away.name).length >= 3);
  if (!m) return "";
  return `${head("Big match today")}<a class="gx-big" href="${matchPath(m)}"><small>${esc(m.league.name)} · ${clock(m.ts)}</small><div class="gx-vv"><div><b>${esc(m.home.name)}</b>${dots(res.five(m.home.name))}</div><em>v</em><div><b>${esc(m.away.name)}</b>${dots(res.five(m.away.name))}</div></div><span>See the match ›</span></a><p class="gx-dim gx-c">Latest result first.</p>`;
}

function fullTime(matches) {
  const l = matches.filter((m) => state(m) === "ft" && m.res.h !== null && m.res.a !== null).sort((a, b) => b.ts - a.ts).slice(0, 6);
  if (!l.length) return "";
  return `${head("Full time")}<div class="gx-ft">${l.map((m) => `<a href="${matchPath(m)}"><span>${esc(m.home.name)}</span><b>${Number(m.res.h)} - ${Number(m.res.a)}</b><span>${esc(m.away.name)}</span></a>`).join("")}</div>${more("/results", "All results")}`;
}

const runs = (res) => (res.runs.length ? `${head("Teams on a run")}${res.runs.map((r) => `<div class="gx-run"><b>${esc(r.name)}</b>${dots(r.form)}<span>${r.n} ${r.word}</span></div>`).join("")}` : "");

function goals(res) {
  if (res.goals.length < 3) return "";
  const max = res.goals[0].avg || 1;
  return `${head("Where the goals are")}<div class="gx-box">${res.goals.map((x) => `<div class="gx-bar gx-mine"><span>${esc(x.name)}</span><u><i style="width:${Math.round((100 * x.avg) / max)}%"></i></u><em>${x.avg.toFixed(1)}</em></div>`).join("")}<span class="gx-dim">Goals a game, from results of the last 90 days.</span></div>`;
}

function week(matches) {
  const today = todayKey();
  const days = Array.from({ length: 7 }, (_, i) => { const k = addDays(today, i); return { k, i, n: matches.filter((m) => dayKey(m.ts) === k).length }; }).filter((d) => d.n);
  if (days.length < 3) return "";
  const max = Math.max(...days.map((d) => d.n));
  return `${head("The week ahead")}<div class="gx-week">${days.map((d) => {
    const w = new Date(d.k + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
    const inner = `<small>${w}</small><b>${d.n}</b>${d.n === 1 ? "game" : "games"}`, cls = d.n === max ? ' class="gx-hot"' : "";
    return d.i <= 2 ? `<a href="${d.i === 0 ? "/football-predictions-today" : d.i === 1 ? "/football-predictions-tomorrow" : `/football-predictions/${d.k}`}"${cls}>${inner}</a>` : `<div${cls}>${inner}</div>`;
  }).join("")}</div>`;
}

function picture(matches, rec, storyHtml) {
  const today = todayKey();
  const t = matches.filter((m) => dayKey(m.ts) === today);
  if (!t.length) return "";
  const live = t.filter((m) => state(m) === "live").length;
  const call = rankPicks("banker-picks", matches.filter((m) => state(m) === "pre"))[0];
  const third = rec && rec.total ? `<div><b class="gx-win">${rec.won}/${rec.total}</b>picks won</div>` : `<div><b>${new Set(t.map((m) => m.league.name)).size}</b>leagues</div>`;
  return `${head("Today's football picture")}<div class="gx-box"><div class="gx-nums"><div><b>${t.length}</b>matches</div><div><b class="gx-live">${live}</b>live now</div>${third}</div>${call ? `<div>Firmest call: <b>${esc(call.label)}</b> in ${teams(call.m)} (${Math.round(call.pct)}%).</div>` : ""}<details class="gx-d"><summary>Read the full picture</summary>${storyHtml}</details></div>`;
}

function reading(guide, typeLinks) {
  const card = `<p>The box between the teams shows the score, or v before kick-off.</p><p>Our pick sits under the teams with its price. Tap the price to add it to your slip.</p><p>Stats shows each side's last results and the main prices. The star saves a match.</p>`;
  return `${head("Reading room")}<div class="gx-tabs"><button type="button" data-gx="rr" data-i="0" class="v-on">How we pick</button><button type="button" data-gx="rr" data-i="1">Reading a card</button></div><div class="gx-box gx-read" data-pane="rr">${guide}<p>Bet types: ${typeLinks}.</p></div><div class="gx-box gx-read" data-pane="rr" hidden>${card}</div>`;
}

const questions = () => `${head("Questions people ask")}${HOME.faq.map(([q, a]) => `<details class="gx-q"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}`;

export function extrasHtml({ ctx, matches, groups, upcoming, pod, rec, guide, typeLinks, storyHtml }) {
  const x = ctx.extra || {};
  const res = x.res || { five: () => [], runs: [], goals: [] };
  const ai = `<a class="gx-ai" href="/build-slip"><svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><path d="M24 3l18 10.5v21L24 45 6 34.5v-21z" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M24 13c1.5 7 4 9.5 11 11-7 1.5-9.5 4-11 11-1.5-7-4-9.5-11-11 7-1.5 9.5-4 11-11z" fill="currentColor"/></svg><div><b>AI slip builder</b><span>Set your odds or paste your games.</span></div><em>Open ›</em></a>`;
  const part = (s) => (s ? `<div class="gx-part">${s}</div>` : "");
  return `<section class="v-sec gx">${[ai, leagues(groups, ctx.leagues), markets(upcoming), table(x.table), tomorrow(matches), clubs(), learn(), soon(upcoming), twice(upcoming), reality(), score(x.card), big(upcoming, pod, res), fullTime(matches), runs(res), goals(res), week(matches), picture(matches, rec, storyHtml), reading(guide, typeLinks), questions()].map(part).join("")}</section>`;
}
