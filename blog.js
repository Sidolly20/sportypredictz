// blog.js - GoalDossier News: articles you write yourself in /admin and publish at /news.
// Three jobs live here:
//   1. Storage of posts (Supabase table blog_posts, see supabase-setup.sql; a temporary file if Supabase is not set up).
//   2. The raw news screen: headlines and links from free RSS feeds. Only the headline, a short snippet and the link are kept,
//      never the full article, so what you publish is always your own writing.
//   3. The public pages /news and /news/<slug>.
// Nothing is published unless you press Publish, and Publish refuses thin or unfinished articles.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { esc, slugify, num, fmtOdd, leagueRank, matchPath, kickLabel, marketsOf, topPick } from "./logic.js";

const SB = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "";
const FILE = process.env.BLOG_FILE || path.join(os.tmpdir(), "goaldossier-blog.json");
const TABLE = `${SB}/rest/v1/blog_posts`;
export const AUTHOR = process.env.BLOG_AUTHOR || "A. S. Jaye";
const RELATED_READS = [
  ["Value betting in football", "/the-know-how/value-betting-in-football"],
  ["How to read a football form table", "/the-know-how/football-form-tables"],
  ["Today's predictions", "/football-predictions-today"],
];
export function relatedReadsHtml(ctx, p) {
  const others = ((ctx && ctx.articles) || []).filter((x) => x.slug !== (p && p.slug)).slice(0, 3);
  const next = others.length
    ? `<p><strong>Read next</strong></p><ul>${others.map((x) => `<li><a href="/news/${esc(x.slug)}">${esc(x.title)}</a></li>`).join("")}</ul>`
    : "";
  const guides = `<p><strong>Guides</strong></p><ul>${RELATED_READS.map(([label, href]) => `<li><a href="${href}">${label}</a></li>`).join("")}</ul>`;
  return `<aside class="related-reads">${next}${guides}</aside>`;
}
export const AUTHOR_ROLE = process.env.BLOG_AUTHOR_ROLE || "Founder and editor";
export const MIN_WORDS = 250;
export const blogStatus = { storage: SB && SB_KEY ? "supabase" : "file", loaded: false, lastError: null };

// ---------- storage ----------
let posts = new Map(); // slug -> post
const now = () => new Date().toISOString();

async function sb(url, opt = {}) {
  const r = await fetch(url, {
    ...opt,
    headers: { apikey: SB_KEY, ...(SB_KEY.startsWith("sb_") ? {} : { authorization: `Bearer ${SB_KEY}` }), "content-type": "application/json", ...(opt.headers || {}) },
    signal: AbortSignal.timeout(10000)
  });
  if (!r.ok) throw new Error(`supabase answered ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const fromRow = (r) => ({
  slug: r.slug, title: r.title || "", summary: r.summary || "", body: r.body || "", sources: r.sources || "", notes: r.notes || "",
  status: r.status === "published" ? "published" : "draft", author: r.author || AUTHOR,
  matchPath: r.match_path || "", matchLabel: r.match_label || "", pending: r.pending || null,
  createdAt: r.created_at || now(), updatedAt: r.updated_at || now(), publishedAt: r.published_at || null
});
const toRow = (p) => ({
  slug: p.slug, title: p.title, summary: p.summary, body: p.body, sources: p.sources, notes: p.notes || "", status: p.status, author: p.author,
  match_path: p.matchPath || null, match_label: p.matchLabel || null, pending: p.pending || null,
  created_at: p.createdAt, updated_at: p.updatedAt, published_at: p.publishedAt || null
});

function writeFile() {
  try { fs.writeFileSync(FILE, JSON.stringify([...posts.values()])); } catch (e) { blogStatus.lastError = `file: ${e.message}`; }
}
function readFile() {
  try { if (fs.existsSync(FILE)) for (const p of JSON.parse(fs.readFileSync(FILE, "utf8"))) posts.set(p.slug, p); } catch { /* start fresh */ }
}

// If the database cannot be read (a timeout, maintenance), the blog starts from the temporary file and tries the database
// again by itself: after 1, 2, 4, 8 minutes, then every 10 minutes. It stops as soon as one read works.
// Only the read is retried. No odds API is touched.
blogStatus.dbOk = !(SB && SB_KEY);
blogStatus.retries = 0;
const unsaved = new Set(); // slugs saved while the database was down; they are sent again once it is back
let retryTimer = null;
function scheduleRetry() {
  if (retryTimer) return;
  const wait = Math.min(60000 * 2 ** blogStatus.retries, 10 * 60000);
  blogStatus.retries++;
  retryTimer = setTimeout(() => { retryTimer = null; loadPosts().catch(() => {}); }, wait);
  if (retryTimer.unref) retryTimer.unref();
}

export async function loadPosts() {
  if (SB && SB_KEY) {
    try {
      const rows = await sb(`${TABLE}?select=*&order=created_at.desc&limit=2000`);
      const keep = [...unsaved].map((s) => posts.get(s)).filter(Boolean);
      posts = new Map((rows || []).map((r) => [r.slug, fromRow(r)]));
      for (const p of keep) { posts.set(p.slug, p); await persist(p); }
      blogStatus.loaded = true; blogStatus.dbOk = true; blogStatus.retries = 0; blogStatus.lastError = null;
      return;
    } catch (e) {
      blogStatus.lastError = `Could not read the blog_posts table (${e.message}). The site will try again by itself. If this keeps happening for a long time, check Supabase.`;
      // Keep any posts already in memory; only fill from the temporary file when nothing is loaded yet.
      if (!posts.size) readFile();
      blogStatus.loaded = true; blogStatus.dbOk = false;
      scheduleRetry();
      return;
    }
  }
  readFile(); blogStatus.loaded = true;
}

async function persist(p) {
  if (SB && SB_KEY) {
    try {
      await sb(`${TABLE}?on_conflict=slug`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([toRow(p)]) });
      unsaved.delete(p.slug); blogStatus.lastError = null; return;
    } catch (e) { unsaved.add(p.slug); blogStatus.lastError = `The last save to Supabase failed (${e.message}). The post is kept on this server for now.`; }
  }
  writeFile();
}
async function unpersist(slug) {
  if (SB && SB_KEY) {
    try { await sb(`${TABLE}?slug=eq.${encodeURIComponent(slug)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }); blogStatus.lastError = null; return; }
    catch (e) { blogStatus.lastError = `The last delete in Supabase failed (${e.message}).`; }
  }
  writeFile();
}

export const allPosts = () => [...posts.values()].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
export const publishedPosts = () => [...posts.values()].filter((p) => p.status === "published").sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
export const getPost = (slug) => posts.get(slug) || null;

export const wordCount = (md) => String(md || "").replace(/[#*>\[\]()_`|-]/g, " ").split(/\s+/).filter(Boolean).length;
const clean = (s, n) => String(s ?? "").replace(/\r/g, "").trim().slice(0, n);

function firstParagraph(md) {
  for (const raw of String(md || "").split(/\n\s*\n/)) {
    const t = raw.trim();
    if (t && !/^(#|-|\d+\.|>|\|)/.test(t)) return t.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").replace(/\s+/g, " ");
  }
  return "";
}
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");

// Problems that stop an article being published. Empty list = fine to publish.
export function publishProblems(p) {
  const out = [];
  if (p.title.length < 12) out.push("The title is too short. Make it say what the article is about (at least 12 characters).");
  const w = wordCount(p.body);
  if (w < MIN_WORDS) out.push(`The article has ${w} words. Publish needs at least ${MIN_WORDS}. Thin articles are the main reason AdSense says no.`);
  if (/\bTODO:/i.test(p.body)) out.push("The article still has a line starting with TODO:. Write that part in your own words, or delete the line.");
  if (/bet now|sign up bonus|claim (your )?bonus|promo code/i.test(p.body)) out.push("The article has betting-promotion wording (bet now, bonus, promo code). Remove it while AdSense is reviewing the site.");
  return out;
}

// Creates or updates a post. act: "draft" or "publish". Returns { post, problems }.
export async function savePost(f, act) {
  const existing = f.slug ? posts.get(String(f.slug)) : null;
  const title = clean(f.title, 120).replace(/\s+/g, " ");
  if (!title) throw new Error("Write a title first.");
  const body = clean(f.body, 60000);
  const sources = clean(f.sources, 1500);
  const notes = f.notes === undefined ? (existing ? existing.notes || "" : "") : clean(f.notes, 12000);
  let summary = clean(f.summary, 200).replace(/\s+/g, " ");
  if (!summary) summary = cut(firstParagraph(body), 155);
  let slug = existing ? existing.slug : slugify(title).slice(0, 70);
  if (!existing) { let n = 2; const base = slug; while (posts.has(slug)) slug = `${base.slice(0, 66)}-${n++}`; }
  const post = {
    slug, title, summary, body, sources, notes, author: existing ? existing.author : AUTHOR,
    matchPath: existing ? existing.matchPath : "", matchLabel: existing ? existing.matchLabel : "",
    status: existing ? existing.status : "draft", createdAt: existing ? existing.createdAt : now(), updatedAt: now(), publishedAt: existing ? existing.publishedAt : null
  };
  if (f.matchPath && /^\/match\/\d+\//.test(f.matchPath)) { post.matchPath = f.matchPath.slice(0, 200); post.matchLabel = clean(f.matchLabel, 120); }
  if (f.matchPath === "") { post.matchPath = ""; post.matchLabel = ""; }
  let problems = [];
  if (existing && existing.status === "published") {
    // A live article: edits wait in a pending version until Publish is pressed with no problems.
    if (act === "publish") problems = publishProblems(post);
    if (act !== "publish" || problems.length) {
      existing.pending = { title: post.title, summary: post.summary, body: post.body, sources: post.sources, notes: post.notes, matchPath: post.matchPath, matchLabel: post.matchLabel, updatedAt: now() };
      posts.set(existing.slug, existing);
      await persist(existing);
      return { post: existing, problems, pending: true };
    }
    post.pending = null; post.status = "published"; post.publishedAt = existing.publishedAt || now();
  } else if (act === "publish") {
    problems = publishProblems(post);
    if (!problems.length) { post.status = "published"; if (!post.publishedAt) post.publishedAt = now(); }
  }
  posts.set(slug, post);
  await persist(post);
  return { post, problems };
}

export async function unpublishPost(slug) {
  const p = posts.get(slug); if (!p) return false;
  p.status = "draft"; p.updatedAt = now(); await persist(p); return true;
}
export async function deletePost(slug) {
  if (!posts.has(slug)) return false;
  posts.delete(slug); await unpersist(slug); return true;
}

// ---------- Markdown (your own writing: headings, paragraphs, lists, quotes, links) ----------
function inline(text) {
  let s = esc(text);
  s = s.replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, (_, t, href) => `<a href="${href}">${t}</a>`);
  s = s.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, (_, t, href) => `<a href="${href}" rel="nofollow noopener noreferrer" target="_blank">${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return s;
}
export function renderMarkdown(md) {
  const out = []; let para = [], list = null, table = null;
  const flushTable = () => {
    if (!table) return;
    const [head, , ...rows] = table, cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    out.push(`<div style="overflow-x:auto"><table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
    table = null;
  };
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.t}>${list.items.map((li) => `<li>${inline(li)}</li>`).join("")}</${list.t}>`); list = null; } };
  for (const raw of String(md || "").replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); flushTable(); continue; }
    if (line.startsWith("|")) { flushPara(); flushList(); (table ||= []).push(line); continue; }
    flushTable();
    let m;
    if (line.startsWith("### ")) { flushPara(); flushList(); out.push(`<h3>${inline(line.slice(4))}</h3>`); continue; }
    if (line.startsWith("## ")) { flushPara(); flushList(); out.push(`<h2>${inline(line.slice(3))}</h2>`); continue; }
    if (line.startsWith("# ")) { flushPara(); flushList(); out.push(`<h2>${inline(line.slice(2))}</h2>`); continue; }
    if (line.startsWith("> ")) { flushPara(); flushList(); out.push(`<blockquote><p>${inline(line.slice(2))}</p></blockquote>`); continue; }
    if ((m = /^[-*] (.*)$/.exec(line))) { flushPara(); if (!list || list.t !== "ul") { flushList(); list = { t: "ul", items: [] }; } list.items.push(m[1]); continue; }
    if ((m = /^\d+[.)] (.*)$/.exec(line))) { flushPara(); if (!list || list.t !== "ol") { flushList(); list = { t: "ol", items: [] }; } list.items.push(m[1]); continue; }
    flushList(); para.push(line);
  }
  flushPara(); flushList(); flushTable();
  return out.join("\n");
}

// "Name - https://link" lines, one per line.
export function parseSources(text) {
  return String(text || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /^(.*?)[\s:–-]*\s(https:\/\/\S+)$/.exec(l) || /^()(https:\/\/\S+)$/.exec(l);
    return m ? { name: (m[1] || "").trim() || new URL(m[2]).hostname.replace(/^www\./, ""), url: m[2] } : { name: l, url: "" };
  });
}

// ---------- raw news feeds (free RSS; headline + short snippet + link only) ----------
const DEFAULT_FEEDS = [
  ["BBC Sport", "https://feeds.bbci.co.uk/sport/football/rss.xml"],
  ["ESPN FC", "https://www.espn.com/espn/rss/soccer/news"],
  ["Sky Sports", "https://www.skysports.com/rss/12040"],
  ["The Guardian", "https://www.theguardian.com/football/rss"]
];
// Add or replace feeds with NEWS_FEEDS on your host, written as Name|https://address;Name|https://address
export const feedList = () => {
  const env = String(process.env.NEWS_FEEDS || "").split(";").map((x) => x.trim()).filter(Boolean)
    .map((x) => { const i = x.indexOf("|"); return i > 0 ? [x.slice(0, i).trim(), x.slice(i + 1).trim()] : null; })
    .filter((x) => x && /^https:\/\//.test(x[1]));
  return env.length ? env : DEFAULT_FEEDS;
};

const decode = (s) => String(s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const tagText = (xml, tag) => { const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(xml); return m ? decode(m[1]).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : ""; };

export function parseFeed(xml, source) {
  const items = [];
  const blocks = String(xml || "").match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || [];
  for (const b of blocks.slice(0, 30)) {
    const title = tagText(b, "title");
    let link = tagText(b, "link");
    if (!link) { const m = /<link[^>]*href=["']([^"']+)["']/i.exec(b); link = m ? decode(m[1]) : ""; }
    if (!title || !/^https:\/\//.test(link)) continue;
    const snippet = cut(tagText(b, "description") || tagText(b, "summary") || "", 220);
    const when = Date.parse(tagText(b, "pubDate") || tagText(b, "published") || tagText(b, "updated") || "");
    items.push({ source, title: cut(title, 200), link, snippet, ts: Number.isFinite(when) ? when : 0 });
  }
  return items;
}

let feedCache = { at: 0, items: [], errors: [] };
export async function getFeeds(force = false) {
  if (!force && Date.now() - feedCache.at < 15 * 60 * 1000 && feedCache.items.length) return feedCache;
  const errors = [];
  const results = await Promise.all(feedList().map(async ([name, url]) => {
    try {
      const r = await fetch(url, { headers: { "user-agent": "GoalDossierNewsReader/1.0", accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`answered ${r.status}`);
      const xml = (await r.text()).slice(0, 1500000);
      const got = parseFeed(xml, name);
      if (!got.length) throw new Error("no headlines found");
      return got;
    } catch (e) { errors.push({ source: name, msg: e.message }); return []; }
  }));
  const items = results.flat().sort((a, b) => b.ts - a.ts);
  // Keep the last good list if every feed failed this time.
  feedCache = items.length ? { at: Date.now(), items, errors } : { at: Date.now(), items: feedCache.items, errors };
  return feedCache;
}

// ---------- fact sheets built from your own match data ----------
const pct = (v) => (num(v) === null ? "–" : `${Math.round(num(v))}%`);
export function factSheet(m) {
  const p = m.prediction || {}, o = m.odds || {};
  const lines = [`${m.home.name} vs ${m.away.name}`, `${m.league.name} · ${kickLabel(m.ts)}`];
  if (o.home_win) lines.push(`Bookmaker prices (home / draw / away): ${fmtOdd(o.home_win)} / ${fmtOdd(o.draw)} / ${fmtOdd(o.away_win)}`);
  if (num(p.home_win_pct) !== null) lines.push(`Our numbers (home / draw / away): ${pct(p.home_win_pct)} / ${pct(p.draw_pct)} / ${pct(p.away_win_pct)}`);
  try {
    const mk = marketsOf(m);
    const g = mk.goals.find((x) => x.k === "O2.5"), b = mk.btts.find((x) => x.k === "GG");
    if (g && num(g.pct) !== null) lines.push(`Over 2.5 goals: ${pct(g.pct)}${num(g.odd) ? ` (price ${fmtOdd(g.odd)})` : ""}`);
    if (b && num(b.pct) !== null) lines.push(`Both teams to score: ${pct(b.pct)}${num(b.odd) ? ` (price ${fmtOdd(b.odd)})` : ""}`);
  } catch { /* the sheet is still useful without these */ }
  try { const t = topPick(m); if (t) lines.push(`Our strongest read: ${t.label} (${pct(t.pct)}${t.odd ? `, price ${fmtOdd(t.odd)}` : ""})`); } catch { /* no pick */ }
  return lines;
}

// The matches most worth writing about: big leagues first, then the soonest kick-off.
export function bigMatches(upcoming, limit = 14) {
  const horizon = Date.now() + 3 * 864e5;
  return (upcoming || [])
    .filter((m) => m && m.home && m.away && m.league && m.ts && m.ts <= horizon && m.prediction)
    .sort((a, b) => leagueRank(a.league.name) - leagueRank(b.league.name) || a.ts - b.ts)
    .slice(0, limit);
}

// A starting outline for a match article. The TODO lines stop Publish until you have written them yourself.
export function matchOutline(m) {
  return [
    "## Introduction",
    "TODO (about 60 words): open with both teams, the competition and the kickoff, then your view in one or two sentences.",
    "",
    "## Where things stand",
    "TODO (about 60 words): what the bookmaker prices and our numbers say, and what the price means once the margin is taken out. Link [value betting in football](/the-know-how/value-betting-in-football) here.",
    "",
    "## Your call on the favourite",
    "TODO (about 100 words): your answer to the title's question, and what would make your answer wrong.",
    "",
    "## What to watch",
    "TODO (about 120 words): team news you found, named players, dates, and why they matter for this match.",
    "",
    "## How the numbers see it",
    "TODO (about 100 words): our numbers against the price, and the goals markets if they help your view.",
    "",
    "## Our read",
    "TODO (about 60 words): your conclusion, how confident you are, and the risk you accept. Predictions are estimates, not promises."
  ].join("\n");
}

// ---------- public pages ----------
const crumbHtml = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([t, h], i) => i === items.length - 1 ? `<span>${esc(t)}</span>` : `<a href="${h}">${esc(t)}</a>`).join(" / ")}</nav>`;
const dateLong = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: process.env.SITE_TZ || "Africa/Lagos" });
const dateShort = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: process.env.SITE_TZ || "Africa/Lagos" });
const readMins = (md) => Math.max(1, Math.round(wordCount(md) / 200));
const PER_PAGE = 12;

const tagOf = (p) => {
  if (p.matchPath) return { label: "MATCH PREVIEW", cls: "tag-match" };
  if (/\breview\b/i.test(p.title || "")) return { label: "REVIEW", cls: "tag-review" };
  if (/\b(guide|explained|explainer|how to|what is|what are|why)\b/i.test(p.title || "")) return { label: "EXPLAINER", cls: "tag-explainer" };
  return { label: "ANALYSIS", cls: "tag-news" };
};

export function newsIndexPage(ctx, pageNo = 1) {
  const all = publishedPosts();
  const byId = new Map((ctx.matches || []).map((m) => [String(m.id), m]));
  const DAY = 86400000;
  // A match preview is "over" once its match has finished; when the match is not on the board any more, once the article is 2+ days old.
  const isPreview = (p) => !!p.matchPath || (/\bvs\.?\s/i.test(p.title || "") && /\b(prediction|preview|odds|tip)/i.test(p.title || ""));
  const isOver = (p) => {
    const mid = p.matchPath && (/^\/match\/(\d+)\//.exec(p.matchPath) || [])[1];
    const m = mid && byId.get(mid);
    if (m) { const st = m.res && m.res.state; return !!st && st !== "pre" && st !== "live"; }
    if (p.matchPath && byId.size) return true; // linked match that has left the board = played
    return Date.now() - new Date(p.publishedAt).getTime() > 2 * DAY;
  };
  const previews = all.filter((p) => isPreview(p) && !isOver(p));
  const archive = all.filter((p) => isPreview(p) && isOver(p));
  const articles = all.filter((p) => !isPreview(p));
  const lead = articles[0];
  const latest = articles.filter((p) => p !== lead).slice(0, 8);
  const pages = Math.max(1, Math.ceil(archive.length / PER_PAGE));
  const page = Math.min(Math.max(1, Number(pageNo) || 1), pages);
  const archPage = archive.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const leagueOf = (p) => { const m = /\(([^)]+)\)\s*$/.exec(p.matchLabel || ""); return m ? m[1] : ""; };
  const meta = (p) => `<time datetime="${esc(String(p.publishedAt).slice(0, 10))}">${esc(dateShort(p.publishedAt))}</time> · ${readMins(p.body)} min read`;
  const chip = (p) => { const t = tagOf(p).label.toLowerCase(); return `<span class="nchip">${esc(leagueOf(p) || t.charAt(0).toUpperCase() + t.slice(1))}</span>`; };
  const sec = (title, sub, inner, id) => inner ? `<section class="nsec" id="${id}"><h2>${title}</h2>${sub ? `<p class="nsub">${sub}</p>` : ""}${inner}</section>` : "";
  const leadHtml = lead ? `<a class="nf" href="/news/${lead.slug}"><img class="nf-img" src="/news/${lead.slug}/banner.png?w=800&v=3" width="800" height="420" loading="eager" fetchpriority="high" alt=""><span class="nf-body">${chip(lead)}<h2 class="nf-title">${esc(lead.title)}</h2><span class="nf-sum">${esc(lead.summary)}</span><small>${meta(lead)}</small></span></a>` : "";
  const row = (p) => `<li><a href="/news/${p.slug}"><img class="nl-thumb" src="/news/${p.slug}/banner.png?w=300&v=3" width="120" height="66" loading="lazy" alt=""><span class="nl-text">${chip(p)}<h3>${esc(p.title)}</h3><small>${meta(p)}</small></span></a></li>`;
  const list = (arr) => arr.length ? `<ul class="nl">${arr.map(row).join("")}</ul>` : "";
  const archRow = (p) => `<li><a href="/news/${p.slug}"><h3>${esc(p.title)}</h3><small>${esc(leagueOf(p) || "Match preview")} · ${esc(dateShort(p.publishedAt))}</small></a></li>`;
  const archHtml = archPage.length ? `<ul class="na">${archPage.map(archRow).join("")}</ul>` : "";
  const pager = pages > 1 ? `<p class="pager">${page > 1 ? `<a href="/news${page > 2 ? `?page=${page - 1}` : ""}">&larr; Newer</a> ` : ""}Page ${page} of ${pages}${page < pages ? ` <a href="/news?page=${page + 1}">Older &rarr;</a>` : ""}</p>` : "";
  const first = page === 1;
  const inner = !all.length ? `<p>No articles yet. Check back soon.</p>`
    : (first ? `${leadHtml}${sec("Upcoming previews", "Matches still to be played. Odds and picks are on each match page.", list(previews.filter((p) => p !== lead)), "previews")}${sec("Latest articles", "", list(latest), "articles")}` : "")
      + sec("Archive", "Previews of matches that have been played.", archHtml + pager, "archive");
  const body = `${crumbHtml([["Home", "/"], ["News", "/news"]])}<article class="prose page news-page"><h1>GoalDossier News</h1><p>Match previews, team talk and football explainers. For the numbers behind every game, see <a href="/football-predictions-today">today's predictions</a> and <a href="/the-know-how">The Know-How</a>.</p>${all.length > 3 && first ? `<nav class="njump" aria-label="News sections"><a href="#previews">Previews</a><a href="#articles">Articles</a><a href="#archive">Archive</a></nav>` : ""}<div class="nwrap">${inner}</div></article>`;
  const newsLd = [{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Home", "/"], ["News", "/news"]].map(([n, p], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: ctx.origin + p })) },
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "GoalDossier News", url: `${ctx.origin}/news`, description: "Match previews, team talk and football explainers from GoalDossier.", isPartOf: { "@type": "WebSite", name: "GoalDossier", url: ctx.origin } }];
  return { title: page > 1 ? `Football News and Match Previews, page ${page} | GoalDossier` : "Football News and Match Previews | GoalDossier", desc: "Match previews, team talk and football explainers from GoalDossier, written with the numbers behind each game.", path: "/news", body, noindex: page > 1, ld: newsLd };
}

export function newsPostPage(ctx, slug) {
  const p = posts.get(slug);
  if (!p || p.status !== "published") return null;
  const url = `${ctx.origin}/news/${p.slug}`;
  const src = parseSources(p.sources);
  const srcHtml = src.length ? `<h2>Sources</h2><ul>${src.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" rel="nofollow noopener noreferrer" target="_blank">${esc(s.name)}</a>` : esc(s.name)}</li>`).join("")}</ul>` : "";
  const matchHtml = p.matchPath ? `<p><strong>Related:</strong> <a href="${esc(p.matchPath)}">${esc(p.matchLabel || "Match prediction and odds")}</a></p>` : "";
  const moreHtml = ""; // the "Read next" box already lists the other articles
  const body = `${crumbHtml([["Home", "/"], ["News", "/news"], [p.title, `/news/${p.slug}`]])}<article class="prose page news-post"><img class="news-banner" src="/news/${p.slug}/banner.png?v=3" width="1200" height="630" alt="${esc(p.title)} - GoalDossier News"><h1>${esc(p.title)}</h1>
<p class="byline"><span class="tag ${tagOf(p).cls}">${tagOf(p).label}</span><small>${esc(dateLong(p.publishedAt))} · ${readMins(p.body)} min read</small></p>
${renderMarkdown(p.body)}${matchHtml}${srcHtml}${relatedReadsHtml(ctx, p)}
<p><small>Predictions are estimates, not promises. GoalDossier is for adults aged 18 and over. Please read our <a href="/responsible-gambling">responsible gambling</a> page.</small></p>${moreHtml}</article>`;
  const ld = [{ "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.summary, datePublished: p.publishedAt, dateModified: p.updatedAt, mainEntityOfPage: url, image: [`${ctx.origin}/news/${p.slug}/banner.png?v=3`],
    author: { "@type": "Organization", name: "GoalDossier" }, publisher: { "@type": "Organization", name: "GoalDossier", logo: { "@type": "ImageObject", url: `${ctx.origin}/assets/icon-512.png` } } }];
  return { title: `${p.title} | GoalDossier News`, desc: p.summary, path: `/news/${p.slug}`, body, noindex: false, ld, image: `${ctx.origin}/news/${p.slug}/banner.png?v=3`, imageAlt: `${p.title} - GoalDossier News`, ogType: "article" };
}

// ---------- helpers for the admin screens ----------
export const adminSheets = (upcoming) => bigMatches(upcoming, 14).map((m) => ({ id: m.id, title: `${m.home.name} vs ${m.away.name}`, sub: `${m.league.name} · ${kickLabel(m.ts)}`, text: factSheet(m).join("\n") }));
// The matches you can link: those still to play. To also list matches played in the last N days, set PICKER_PLAYED_DAYS=N on Render (default 0 = off).
export const adminMatchOptions = (matches) => {
  const days = Math.max(0, Math.min(7, Number(process.env.PICKER_PLAYED_DAYS) || 0)), from = Date.now() - days * 864e5, seen = new Set();
  return [...(matches || [])]
    .filter((m) => m && m.home && m.away && m.league && m.ts && m.ts >= from)
    .filter((m) => { const st = m.res && m.res.state; return days > 0 || !st || st === "pre"; })
    .sort((a, b) => (a.ts || 0) - (b.ts || 0))
    .filter((m) => { const k = String(m.id); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((m) => { const st = m.res && m.res.state; const played = m.ts < Date.now() && st && st !== "pre" && st !== "live"; return { path: matchPath(m), label: `${m.home.name} vs ${m.away.name} (${m.league.name})${played ? " - played" : ""}` }; });

};
