// ideas.js - "Today's ideas": the admin works out what is worth writing about and gathers the evidence for each idea.
// Everything is built from your own site (matches, model numbers, tracked picks and results), the free news feeds
// (headline and link only), and your existing articles. It suggests questions to answer; it never writes the article for you.

import { num, fmtOdd, edgeOf, bestSide, kickLabel, matchPath, leagueRank, todayKey } from "./logic.js";
import { bigMatches, factSheet, allPosts, wordCount, publishedPosts } from "./blog.js";

const r0 = (v) => Math.round(num(v));
const hash36 = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36); };

// ---------- matching team names to headlines ----------
const ALIAS = [["man city", "manchester city"], ["man utd", "manchester united"], ["man united", "manchester united"], ["spurs", "tottenham"], ["wolves", "wolverhampton"],
  ["newcastle united", "newcastle"], ["newcastle utd", "newcastle"], ["nottm forest", "nottingham forest"], ["psg", "paris saint germain"], ["inter milan", "inter"],
  ["bayern munich", "bayern"], ["atletico madrid", "atletico"], ["west ham united", "west ham"], ["leeds united", "leeds"], ["athletic bilbao", "athletic club"]];
const canon = (s) => {
  let c = ` ${String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(fc|cf|afc|sc|ac|the)\b/g, " ").replace(/\s+/g, " ").trim()} `;
  for (const [k, v] of ALIAS) c = c.split(` ${k} `).join(` ${v} `);
  return c;
};
const mentions = (headlineCanon, team) => { const t = canon(team).trim(); return t.length >= 4 && headlineCanon.includes(` ${t} `); };

// ---------- the angles (questions an article could answer) for a match ----------
function anglesFor(m, guides) {
  const p = m.prediction || {}, h = m.home.name, a = m.away.name;
  const hp = num(p.home_win_pct), dp = num(p.draw_pct), ap = num(p.away_win_pct), o25 = num(p.over_25_pct);
  const b = bestSide(m), out = [];
  const guide = (slug) => guides.find((g) => g.slug === slug) || null;
  const add = (hook, q, slug) => out.push({ hook, q, guide: slug ? guide(slug) : null });
  if (b && b.k !== "X" && b.pct >= 62) { const who = b.k === "1" ? h : a; add(`can anyone stop ${who}?`, `${who} are the clear favourites on our numbers (${r0(b.pct)}%). What could go wrong for them, and has an opponent like this caused them problems before?`, "implied-probability-made-simple"); }
  if (b && b.odd) { const e = edgeOf(b.pct, b.odd); if (e !== null && Math.abs(e) >= 0.06) add(e > 0 ? "where our numbers beat the market" : "is the favourite priced too short?", `Our model and the bookmaker prices disagree on ${b.label} (we say ${r0(b.pct)}%, the price is ${fmtOdd(b.odd)}). Why might that be, and who is right?`, "value-betting-in-football"); }
  if (dp !== null && dp >= 30) add("why a draw is in play", `Our model gives the draw ${r0(dp)}%. What about these two sides makes a stalemate likely?`, "double-chance-vs-draw-no-bet");
  if (hp !== null && ap !== null && Math.abs(hp - ap) < 8) add("too close to call", `${h} ${r0(hp)}% against ${a} ${r0(ap)}%. What decides a game this even?`, "football-form-tables");
  if (o25 !== null && o25 >= 62) add("goals expected", `Our model gives Over 2.5 goals ${r0(o25)}%. Which attackers and which defensive weaknesses explain it?`, "over-under-2-5-goals");
  else if (o25 !== null && o25 <= 38) add("a tight, low-scoring game?", `Over 2.5 goals is only ${r0(o25)}% on our numbers. Why might this be cagey?`, "over-under-2-5-goals");
  if (!out.length) add("what to expect", `What are the two or three things that will decide ${h} vs ${a}?`, "football-form-tables");
  return out.slice(0, 3);
}

// ---------- building the ideas ----------
export function buildIdeas({ upcoming = [], record = null, feedItems = [], guides = [], now = Date.now() }) {
  const posts = allPosts();
  const usedMatch = new Set(posts.map((p) => p.matchPath).filter(Boolean));
  const usedLinks = new Set(posts.flatMap((p) => String(p.sources || "").match(/https:\/\/\S+/g) || []));
  const recent = feedItems.filter((i) => !i.ts || now - i.ts < 3 * 864e5);
  const withCanon = recent.map((i) => ({ ...i, c: canon(i.title + " " + i.snippet) }));
  const ideas = [];

  // 1) round-up of our own tracked picks from the last 3 days
  try {
    const rows = ((record && record.list) || []).filter((x) => x.m && x.m.ts && now - x.m.ts < 3 * 864e5 && (x.state === "won" || x.state === "lost")).sort((a, b) => b.m.ts - a.m.ts);
    if (rows.length >= 3) {
      const won = rows.filter((x) => x.state === "won").length;
      const lines = rows.slice(0, 20).map((x) => `${x.m.home.name} ${x.h ?? "?"}-${x.a ?? "?"} ${x.m.away.name}: we said ${x.pick.label} (${r0(x.pick.pct)}%) - ${x.state === "won" ? "WON" : "LOST"}`);
      const lost = rows.filter((x) => x.state === "lost");
      ideas.push({
        id: `r${todayKey()}`, kind: "roundup", priority: 90, title: `Picks review: ${won} of ${rows.length} landed, and what we got wrong`,
        why: `${rows.length} of our tracked picks finished in the last 3 days. Owning the misses is what makes readers trust the wins.`,
        evidence: [{ h: "Scorecard from your own tracked picks", lines: lines.map((t) => ({ t })) }, ...(lost.length ? [{ h: "Questions about the misses", lines: lost.slice(0, 5).map((x) => ({ t: `${x.m.home.name} vs ${x.m.away.name}: what did the numbers miss? (injury, red card, tactics, luck)` })) }] : [])],
        sources: "", matchPath: "", matchLabel: "",
        outline: ["## The scorecard", `- ${won} of ${rows.length} picks landed over the last three days.`, ...lines.map((l) => `- ${l}`), "", "## What went right", "TODO: pick the best call and explain, in your own words, why the numbers saw it.", "", "## What went wrong", "TODO: take the clearest miss and say honestly what happened and what we missed.", "", "## What we are watching next", "TODO: one or two matches or trends to follow over the next few days."].join("\n")
      });
    }
  } catch { /* no record yet */ }

  // 2) match previews: big games that have no article yet
  for (const m of bigMatches(upcoming, 8)) {
    const mp = matchPath(m);
    if (usedMatch.has(mp)) continue;
    const ang = anglesFor(m, guides);
    const rel = withCanon.filter((i) => mentions(i.c, m.home.name) || mentions(i.c, m.away.name)).slice(0, 3);
    const lines = factSheet(m);
    const lk = leagueRank(m.league.name);
    ideas.push({
      id: `m${m.id}`, kind: "preview", priority: 80 - Math.min(lk, 40) - Math.max(0, Math.round((m.ts - now) / 36e5 / 12)),
      title: `${m.home.name} vs ${m.away.name}: ${ang[0].hook}`,
      why: `${m.league.name}, ${kickLabel(m.ts)}. No article on this match yet. ${rel.length ? `${rel.length} headline${rel.length > 1 ? "s" : ""} mention these teams.` : "No matching headlines right now."}`,
      evidence: [
        { h: "Facts from your site", lines: lines.map((t) => ({ t })) },
        { h: "Questions an article could answer", lines: ang.map((x) => ({ t: x.q })) },
        ...(ang.some((x) => x.guide) ? [{ h: "Your own guides to link to", lines: [...new Map(ang.filter((x) => x.guide).map((x) => [x.guide.slug, x.guide])).values()].map((g) => ({ t: `${g.title}  →  /the-know-how/${g.slug}` })) }] : []),
        ...(rel.length ? [{ h: "In the news (read, close, then write in your own words)", lines: rel.map((i) => ({ t: `${i.source}: ${i.title}`, url: i.link })) }] : [])
      ],
      sources: rel.map((i) => `${i.source}: ${i.title} - ${i.link}`).join("\n"), matchPath: mp, matchLabel: `${m.home.name} vs ${m.away.name} prediction`,
      outline: ["## Introduction", "TODO (about 60 words): open with both teams, the competition and the kickoff, then your view in one or two sentences.", "", "## Where things stand", "TODO (about 60 words): what the bookmaker prices and our model say, and what the price means once the margin is taken out. Link [value betting in football](/the-know-how/value-betting-in-football) here.", "", "## Your call on the favourite", "TODO (about 100 words): your answer to the title's question, and what would make your answer wrong.", "", "## What to watch", "TODO (about 120 words): team news you found, named players, dates, and why they matter for this match.", "", "## How the numbers see it", "TODO (about 100 words): our model against the price, and the goals markets if they help your view.", "", "## Our read", "TODO (about 60 words): your conclusion, how confident you are, and the risk you accept. Predictions are estimates, not promises."].join("\n")
    });
  }

  // 3) news worth reacting to: stories about teams that play in the next few days
  const horizon = now + 5 * 864e5, soon = (upcoming || []).filter((m) => m && m.ts && m.ts <= horizon && m.home && m.away).sort((a, b) => a.ts - b.ts);
  const seen = new Set();
  const news = [];
  for (const i of withCanon) {
    if (seen.has(i.link) || usedLinks.has(i.link)) continue;
    const m = soon.find((x) => mentions(i.c, x.home.name) || mentions(i.c, x.away.name));
    if (!m) continue;
    seen.add(i.link); news.push({ i, m });
  }
  news.sort((a, b) => leagueRank(a.m.league.name) - leagueRank(b.m.league.name) || (b.i.ts || 0) - (a.i.ts || 0));
  for (const { i, m } of news.slice(0, 6)) {
    const team = mentions(i.c, m.home.name) ? m.home.name : m.away.name;
    ideas.push({
      id: `n${hash36(i.link)}`, kind: "news", priority: 50, title: `${team}: what this news means for ${m.home.name} vs ${m.away.name}`,
      why: `A story about ${team}, who play ${kickLabel(m.ts)} in ${m.league.name}.`,
      evidence: [{ h: "The story (read it, close it, write your own take)", lines: [{ t: `${i.source}: ${i.title}`, url: i.link }, ...(i.snippet ? [{ t: i.snippet }] : [])] }, { h: "Facts from your site for the next game", lines: factSheet(m).map((t) => ({ t })) }],
      sources: `${i.source}: ${i.title} - ${i.link}`, matchPath: matchPath(m), matchLabel: `${m.home.name} vs ${m.away.name} prediction`,
      outline: ["## What has happened", "TODO: say in one or two sentences, in your own words, what the story is.", "", "## Why it matters for the next game", "TODO: explain what this changes for the match, using the numbers above.", "", "## Our read", "TODO: your own conclusion. Predictions are estimates, not promises."].join("\n")
    });
  }

  // 4) improve what is already there
  for (const p of publishedPosts()) {
    const fixes = [];
    if (wordCount(p.body) < 400) fixes.push(`only ${wordCount(p.body)} words. Aim for 400 or more with one more section`);
    if (!/\]\(\//.test(p.body) && !p.matchPath) fixes.push("no link to your own pages. Link a Know-How guide or the match page");
    if (!String(p.sources || "").trim()) fixes.push("no Sources line");
    if (fixes.length) ideas.push({ id: `i${hash36(p.slug)}`, kind: "improve", priority: 30, title: `Improve: ${p.title}`, why: `Published, but ${fixes.join("; ")}.`, evidence: [], slug: p.slug, sources: "", matchPath: "", matchLabel: "", outline: "" });
  }
  for (const p of allPosts().filter((x) => x.status !== "published" && now - Date.parse(x.updatedAt) > 3 * 864e5)) {
    ideas.push({ id: `i${hash36(p.slug + "d")}`, kind: "improve", priority: 25, title: `Finish or delete this draft: ${p.title}`, why: `Not touched for ${Math.round((now - Date.parse(p.updatedAt)) / 864e5)} days.`, evidence: [], slug: p.slug, sources: "", matchPath: "", matchLabel: "", outline: "" });
  }

  ideas.sort((a, b) => b.priority - a.priority);
  return ideas;
}

// Plain text for the private research notes box in the editor.
export const notesText = (idea) => (idea.evidence || []).map((s) => `${s.h.toUpperCase()}\n${s.lines.map((l) => `- ${l.t}${l.url ? ` (${l.url})` : ""}`).join("\n")}`).join("\n\n");

// The Telegram message: a short list of what to write about today.
export function ideasDigest(ideas, origin) {
  const pick = (k, n) => ideas.filter((i) => i.kind === k).slice(0, n);
  const lines = ["<b>GoalDossier: what to write today</b>"];
  const rd = pick("roundup", 1), pv = pick("preview", 3), nw = pick("news", 3);
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (rd.length) lines.push("", `📊 ${esc(rd[0].title)}`);
  if (pv.length) lines.push("", "<b>Match previews</b>", ...pv.map((i) => `• ${esc(i.title)}`));
  if (nw.length) lines.push("", "<b>News to react to</b>", ...nw.map((i) => `• ${esc(i.title)}`));
  if (lines.length === 1) lines.push("", "No new ideas right now. Check the admin for drafts to finish.");
  lines.push("", `Open the admin: ${origin}/admin/blog/ideas`);
  return lines.join("\n");
}
