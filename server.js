// server.js - GoalDossier
// A real multi-page website: every page is built on the server, so phones and Google see full content at once.
// It talks to your odds-api using a key kept in an environment variable. Browsers never see the key.

import express from "express";
import compression from "compression";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

import { API_BASE, EMBEDDED_API, DEMO, status, upstreamBackoff, boardInfo, getBoard, getLive, getResults, getLeagueResults, getMatch, getStandings, standingsShape, startBoardLoop, UpstreamError, rememberFinished, getRecord, getWeekend, weekendKeys, dayKeyOf } from "./data.js";
import { dayKey, keyToTs, todayKey, addDays, matchPath, leaguePath, parseLeagueSlug, byLeague, slugify, annotate, scoreMap, rankPicks, marketsOf, topPick, potdRank, potdChoice, esc, dedupeFixtures } from "./logic.js";
import { CATEGORIES, CAT_BY_SLUG, PAGES, TEAMS, TEAM_BY_SLUG } from "./content.js";
import { groupLeagues, canonLeagueKey, countryOf } from "./league-country.js";
import * as V from "./views.js";
import { startCornerSync, cornerProbs, cornerStatsSize } from "./corners.js";
import { saveCornerStats, loadCornerStats } from "./store.js";
import { picksBetween, logPicks, settleFinished, status as logStatus, LOG_ON } from "./pickLog.js";
import { storeStatus, egressStats, startStoreJanitor, loadSnapshotNear, loadMatchesBetween, loadFinishedDays, loadFinishedOnDay } from "./store.js";
import { accaStatus, loadAccas, setAccaContext, resolveAcca, recordFor, addLeg, removeLeg, resetAuto } from "./accas.js";
import { publicCard, ideasDue, dmIdeas, ownerChatId } from "./telegram.js";
import { tgEnabled, tgStatus, tgTick, postMorning, postResults, sendTest, connectOwner, tgSnapshot, xMorningText, xResultsText, xIntent, aiCardPng, postAiCard, postCardResults, aiCardsToday, aiCardX, tgWatchStubs, rememberDraft } from "./telegram.js";
import { buildCase, totalsOf, riskName } from "./slip-engine.js";
import { shell, loginPage, offPage, dashboardPage, slipPage, telegramPage, aiCardPage, potdPage, noticePage, blogListPage, blogEditPage, blogFeedsPage, blogIdeasPage, reviewPage, ADMIN_JS } from "./adminUi.js";
import { reviewDraft } from "./review.js";
import { loadPosts, allPosts, publishedPosts, getPost, savePost, unpublishPost, deletePost, wordCount, renderMarkdown, getFeeds, matchOutline, adminSheets, adminMatchOptions, newsIndexPage, newsPostPage, blogStatus } from "./blog.js";
import { bannerPng, bannerTag, renderBanner, matchArt, labelArt, leagueArt , autoArt } from "./banner.js";
import { buildIdeas, notesText, ideasDigest } from "./ideas.js";
import { loadSettings, settingsStatus, getNotice, getNoticeRaw, getPotd, allPotd, setNotice, setPotd, clearPotd } from "./siteSettings.js";
import { SITE_URL } from "./siteUrl.js";
import { loadTeamInfo, refreshTeamInfo, getTeamInfo, hasTeamInfo, teamInfoStatus } from "./sportsDb.js";
import { pickRecovered } from "./recover.js";
import { meetingsFor, allFinished } from "./h2h.js";
import { scorecard, fromResults } from "./gd-extras.js";
import { fixtureMatches, getFixtureMatch, FIXTURE_ID_OFFSET, codeForLeague, attachFixtureScores, clubResults } from "./fixtures.js";
import { sameClub } from "./writeups.js";
import { knowHowIndexPage, knowHowGuidePage, loadGuides } from "./knowHow.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// Search-engine ownership checks. Set these in Render > Environment (all optional):
//   GOOGLE_SITE_VERIFICATION = the code from Google's "HTML tag" method (the long text after content=), or the whole <meta> tag
//   GOOGLE_VERIFY_FILE       = the file name from Google's "HTML file" method, e.g. google1a2b3c4d5e6f.html
//   BING_SITE_VERIFICATION   = the code from Bing Webmaster Tools' meta tag method
const metaCode = (v) => { const t = String(v || "").trim(); const m = t.match(/content\s*=\s*["']([^"']+)["']/i); return (m ? m[1] : t).replace(/["'<>]/g, ""); };
const VERIFY = [];
if (process.env.GOOGLE_SITE_VERIFICATION) VERIFY.push(`<meta name="google-site-verification" content="${metaCode(process.env.GOOGLE_SITE_VERIFICATION)}">`);
if (process.env.BING_SITE_VERIFICATION) VERIFY.push(`<meta name="msvalidate.01" content="${metaCode(process.env.BING_SITE_VERIFICATION)}">`);
const VERIFY_FILE = (process.env.GOOGLE_VERIFY_FILE || "").trim().replace(/^\/+/, "");

app.set("trust proxy", true);
app.disable("x-powered-by");
app.use(compression());
// Security headers. The Content-Security-Policy only allows what this site actually loads:
// its own scripts and styles, Google Fonts, and images from anywhere over https (team and league crests).
// Set CSP_MODE=report in Render to test a change without blocking anything (violations are only logged by the browser).
// Google AdSense (optional). Set ADSENSE_CLIENT in Render, e.g. ca-pub-1234567890123456. Off when empty, so nothing changes until you do.
const ADSENSE = (() => { let v = String(process.env.ADSENSE_CLIENT || "").trim().replace(/^["']+|["']+$/g, "").trim().toLowerCase(); if (/^pub-\d{10,20}$/.test(v)) v = "ca-" + v; return /^ca-pub-\d{10,20}$/.test(v) ? v : ""; })();
if (process.env.ADSENSE_CLIENT && !ADSENSE) console.warn("ADSENSE_CLIENT is set but is not a valid ca-pub-XXXXXXXXXXXXXXXX ID, so AdSense stays off.");
const AD_SCRIPT = ADSENSE ? " https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.google.com https://*.adtrafficquality.google https://partner.googleadservices.com https://*.googleadservices.com" : "";
const AD_FRAME = ADSENSE ? " https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.adtrafficquality.google" : "";
const AD_CONNECT = ADSENSE ? " https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.adtrafficquality.google https://*.googleadservices.com https://*.g.doubleclick.net" : "";
const CSP = [
  "default-src 'self'",
  (process.env.GOATCOUNTER_CODE ? "script-src 'self' https://gc.zgo.at" : "script-src 'self'") + AD_SCRIPT,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: https:",
  (process.env.GOATCOUNTER_CODE ? `connect-src 'self' https://${process.env.GOATCOUNTER_CODE}.goatcounter.com` : "connect-src 'self'") + AD_CONNECT,
  ADSENSE ? "frame-src 'self'" + AD_FRAME : "frame-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'"
].join("; ");
const CSP_HEADER = process.env.CSP_MODE === "report" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    "Strict-Transport-Security": "max-age=31536000",
    [CSP_HEADER]: CSP
  });
  next();
});

// odds-api, running inside this same service under /odds-api (one Render service = one set of hours).
const oddsApi = EMBEDDED_API ? createRequire(import.meta.url)("./odds-api/server.js") : null;
if (oddsApi) app.use("/odds-api", oddsApi.app);

// Version tag for the css/js files so phones always pick up new versions.
const ASSET_V = crypto.createHash("md5")
  .update(fs.readFileSync(path.join(__dirname, "styles.css")))
  .update(fs.readFileSync(path.join(__dirname, "v9.css")))
  .update(fs.readFileSync(path.join(__dirname, "gd-client.js")))
  .update(fs.readFileSync(path.join(__dirname, "gd-extras.js")))
  .update(fs.readFileSync(path.join(__dirname, "app.js")))
  .update(fs.readFileSync(path.join(__dirname, "festive.js")))
  .update(fs.readFileSync(path.join(__dirname, "case.css")))
  .update(fs.readFileSync(path.join(__dirname, "slip.js")))
  .update(fs.readFileSync(path.join(__dirname, "slip-engine.js")))
  .update(fs.readFileSync(path.join(__dirname, "league-country.js")))
  .digest("hex").slice(0, 8);

// Leagues we have seen. Kept in memory, in a small file, and rebuilt from the stored matches in Supabase
// (when it is connected), so popular leagues stay listed after a restart or on days with no fixtures.
const seenLeagues = new Map();
// One entry per real competition: the feed can list the same league under several ids, so these helpers merge them.
function leagueGroups() { return groupLeagues([...seenLeagues.values()]); }
function shownLeagues() { return [...leagueGroups().values()].map((g) => g[0]); }
function groupOf(id) {
  const l = seenLeagues.get(id);
  if (!l) return [];
  return leagueGroups().get(canonLeagueKey(l)) || [l];
}
const LEAGUE_FILE = path.join(__dirname, ".league-cache.json");
try { for (const l of JSON.parse(fs.readFileSync(LEAGUE_FILE, "utf8"))) if (l && l.id != null) seenLeagues.set(l.id, l); } catch { /* first run */ }
let leagueFileAt = 0;
function saveLeagueFile() {
  if (Date.now() - leagueFileAt < 60000) return;
  leagueFileAt = Date.now();
  fs.writeFile(LEAGUE_FILE, JSON.stringify([...seenLeagues.values()]), () => {});
}
async function warmLeagues() {
  try {
    const list = await loadMatchesBetween(dayKey(Date.now() - 14 * 864e5), dayKey(Date.now() + 7 * 864e5));
    for (const m of list) if (m.league && m.league.id != null && !seenLeagues.has(m.league.id)) seenLeagues.set(m.league.id, { id: m.league.id, name: m.league.name, logo: m.league.logo || null });
    saveLeagueFile();
  } catch { /* the site works without it */ }
}
warmLeagues();
setInterval(warmLeagues, 60 * 60 * 1000).unref();

loadSettings().catch((e) => console.error("Settings load:", e.message));
loadPosts().catch((e) => console.error("Blog load:", e.message));
const withTimeout = (p, ms, fallback) => Promise.race([p, new Promise((r) => setTimeout(() => r(fallback), ms))]);
// A match whose page address has gone dead (old board id): find the same game in the fixtures table by its team names.
async function recoverMatch(slug) {
  try {
    const from = dayKey(Date.now() - 14 * 864e5) + "T00:00:00Z", to = dayKey(Date.now() + 14 * 864e5) + "T00:00:00Z";
    const fx = await withTimeout(fixtureMatches(from, to).catch(() => []), 6000, []);
    return pickRecovered(slug, fx);
  } catch { return null; }
}
const matchById = (id) => (id >= FIXTURE_ID_OFFSET ? getFixtureMatch(id) : getMatch(id));

function makeCtx(req, board, live) {
  for (const m of board.matches) if (m.league.id != null) seenLeagues.set(m.league.id, m.league);
  saveLeagueFile();
  const leagues = shownLeagues().sort(byLeague);
  const t = V.tickerHtml(live.matches || [], board.matches.filter((m) => !m.res || m.res.state === "pre"));
  return {
    origin: SITE_URL || `${req.protocol}://${req.get("host")}`,
    demo: DEMO, v: ASSET_V, leagues, ticker: t, liveCount: (live.matches || []).length, verify: VERIFY,
    notice: getNotice(), potd: getPotd(todayKey())
  };
}

// Builds one page: gets the data, runs the page function, wraps it in the layout.
// Live matches, with our pick attached when the match is on the board.
function liveItems(matches, liveList) {
  const byId = new Map(matches.map((m) => [m.id, m]));
  return dedupeFixtures((liveList || []).map((l) => byId.get(l.id) || annotate([l], [l], [])[0]));
}

// Games that kicked off 3+ hours ago but still have no final score in the live or results lists:
// ask odds-api for that match directly (hourly per game, at most 4 per check).
const lookedUp = new Map(); // match id -> when we last asked odds-api for its final score
async function finalScoresFor(matches, liveList, resultList) {
  const now = Date.now();
  if (upstreamBackoff()) return []; // odds-api is capped or failing: do not pile more calls on it
  // Gentle on the API: a game is only asked about 3 hours after kick-off (about an hour after the final whistle), then at most
  // once an hour, and at most 4 games per check. Results that already reached the list cost nothing extra.
  const stuck = annotate(matches, liveList, resultList)
    .filter((m) => m.res.state === "wait" && m.ts && now - m.ts >= 3 * 3600e3 && now - m.ts < 72 * 3600e3 && now - (lookedUp.get(m.id) || 0) >= 60 * 60e3)
    .sort((a, b) => a.ts - b.ts)
    .slice(0, 4);
  for (const m of stuck) lookedUp.set(m.id, now);
  if (!stuck.length) return [];
  const got = await Promise.all(stuck.map((m) => withTimeout(getMatch(m.id).catch(() => null), 3000, null)));
  return got
    .filter((x) => x && x.score && x.score.home != null && x.score.away != null && (!x.status || /finish|ended|full|^ft$|after|final|complete/i.test(String(x.status))))
    .map((x) => ({ id: x.id, score: x.score, status: x.status || "Full time" }));
}

function dayCountsFor(matches) {
  const t = todayKey();
  const tm = addDays(t, 1);
  const wk = new Set();
  for (let i = 0; i < 7; i++) {
    const k = addDays(t, i);
    const dow = new Date(k + "T12:00:00Z").getUTCDay();
    if (dow === 5 || dow === 6 || dow === 0) wk.add(k);
  }
  const c = { today: 0, tomorrow: 0, weekend: 0 };
  for (const m of matches) {
    const k = dayKey(m.ts);
    if (k === t) c.today++;
    if (k === tm) c.tomorrow++;
    if (wk.has(k)) c.weekend++;
  }
  return c;
}

function route(build, { maxAge = 60, needsBoard = false, needsRecord = false } = {}) {
  return async (req, res) => {
    try {
      const [board0, live, done0] = await Promise.all([getBoard(), withTimeout(getLive(), 4000, { matches: [] }), withTimeout(getResults(), 4000, { results: [] })]);
      const done = { ...done0, results: [...(done0.results || []), ...(await finalScoresFor(board0.matches, live.matches, done0.results))] };
      const board = { ...board0, matches: annotate(board0.matches, live.matches, done.results) };
      rememberFinished(board.matches);
      const ctx = makeCtx(req, board, live);
      ctx.matches = board.matches; ctx.updatedAt = board.updatedAt; ctx.dayCounts = dayCountsFor(board.matches); ctx.articles = publishedPosts();
      ctx.liveItems = liveItems(board.matches, live.matches);
      if (needsRecord) ctx.record = await getRecord();
      logPicks(board.matches); settleFinished(board.matches);
      ctx.scoresFor = (m) => annotate([m], live.matches, done.results)[0];
      setAccaContext({ matches: board.matches, scoresFor: ctx.scoresFor });
      if (needsBoard && !board.matches.length) {
        // No matches yet (odds-api is probably waking up). Show a friendly page that reloads itself.
        return res.status(503).set({ "Cache-Control": "no-store", "Retry-After": "20" }).type("html").send(V.layout(ctx, V.warmingPage()));
      }
      const pg = await build({ req, res, ctx, board, live });
      if (!pg) return send404(req, res, ctx);
      if (pg.redirect) return res.redirect(301, pg.redirect);
      res.status(pg.status || 200).set("Cache-Control", `public, max-age=${maxAge}`).type("html").send(V.layout(ctx, pg));
    } catch (err) {
      console.error("Page error:", req.path, err.message);
      try {
        const ctx = { origin: SITE_URL || `${req.protocol}://${req.get("host")}`, demo: DEMO, v: ASSET_V, leagues: [], ticker: { label: "NEXT UP", items: "" }, liveCount: 0, verify: VERIFY, notice: getNotice(), potd: null };
        res.status(503).set("Cache-Control", "no-store").type("html").send(V.layout(ctx, V.errorPage()));
      } catch { res.status(503).send("Please try again in a minute."); }
    }
  };
}

function send404(req, res, ctx) {
  res.status(404).set("Cache-Control", "no-store").type("html").send(V.layout(ctx, V.notFoundPage()));
}

const dayList = (board) => {
  const today = todayKey();
  const keys = new Set([today, addDays(today, 1)]);
  for (const m of board.matches) {
    const k = dayKey(m.ts);
    if (k >= today && k <= addDays(today, 2)) keys.add(k);
  }
  return [...keys].sort();
};

// ---------- pages ----------
// "Yesterday in 10 seconds" and "Streak corner", from saved picks and stored results only.
let cardMemo = { at: 0, v: [] };
async function homeExtras(matches) {
  const yKey = dayKey(Date.now() - 864e5);
  const picks = await withTimeout(picksBetween(Date.now() - 3 * 864e5, Date.now()).catch(() => []), 4000, []);
  const yday = { key: yKey, list: picks.filter((p) => dayKey(p.ts) === yKey && (p.result === "won" || p.result === "lost")) };
  const all = await withTimeout(allFinished().catch(() => []), 4000, []);
  const norm = (n) => String(n || "").toLowerCase().replace(/\b(fc|cf)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const names = new Set(matches.filter((m) => dayKey(m.ts) >= todayKey()).flatMap((m) => [m.home.name, m.away.name]));
  const kinds = [["wins in a row", (f, a) => f > a], ["games unbeaten", (f, a) => f >= a], ["games with both teams scoring", (f, a) => f > 0 && a > 0]];
  const best = kinds.map(([text, ok]) => {
    let top = null;
    for (const name of names) {
      let n = 0;
      for (let i = all.length - 1; i >= 0; i--) {
        const x = all[i], home = norm(x.home.name) === norm(name);
        if (!home && norm(x.away.name) !== norm(name)) continue;
        if (!ok(home ? x.score.home : x.score.away, home ? x.score.away : x.score.home)) break;
        n++;
      }
      if (n >= 3 && (!top || n > top.n)) top = { n, name, text };
    }
    return top;
  }).filter(Boolean);
  // Lower homepage: scorecard (30 days of saved picks, read at most every 6 hours to stay light), form and goals, one table.
  if (Date.now() - cardMemo.at > 6 * 3600e3) {
    const month = await withTimeout(picksBetween(Date.now() - 30 * 864e5, Date.now()).catch(() => null), 4000, null);
    if (month) cardMemo = { at: Date.now(), v: scorecard(month) };
  }
  let table = null;
  const ids = [...new Map(matches.map((m) => [m.league.id, m.league])).values()].sort(byLeague).slice(0, 2);
  for (const league of ids) {
    const standings = await withTimeout(getStandings(league).catch(() => null), 3000, null);
    if (standings) { table = { league, standings }; break; }
  }
  return { yday, streaks: best, extra: { card: cardMemo.v, res: fromResults(all, matches), table } };
}
app.get("/", route(async ({ ctx, board, live }) => { Object.assign(ctx, await homeExtras(board.matches)); return V.homePage(ctx, { matches: board.matches, live: live.matches || [], updatedAt: board.updatedAt }); }, { needsBoard: true, needsRecord: true, maxAge: 20 }));

app.get("/football-predictions-today", route(({ ctx, board }) => V.dayPage(ctx, { matches: board.matches, days: dayList(board), key: todayKey() }), { needsBoard: true }));
app.get("/football-predictions-tomorrow", route(({ ctx, board }) => V.dayPage(ctx, { matches: board.matches, days: dayList(board), key: addDays(todayKey(), 1) }), { needsBoard: true }));
app.get("/tonight-football-predictions", route(({ ctx, board }) => {
  const hourOf = (ts) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Lagos" }).format(new Date(ts)));
  const evening = board.matches.filter((m) => hourOf(m.ts) >= 17);
  const page = V.dayPage(ctx, { matches: evening, days: dayList(board), key: todayKey() });
  return { ...page, title: "Tonight's Football Predictions Today | GoalDossier", desc: `Tonight's football predictions: ${evening.length} matches kicking off from 17:00 West Africa Time, with odds, win chances and our picks.`, path: "/tonight-football-predictions", noindex: evening.length < 3 };
}, { needsBoard: true }));
app.get("/midnight-football-predictions", route(({ ctx, board }) => {
  const hourOf = (ts) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Lagos" }).format(new Date(ts)));
  const inWindow = (m) => hourOf(m.ts) <= 4;
  const lateAll = board.matches.filter(inWindow).sort((a, b) => a.ts - b.ts);
  const lateToday = lateAll.filter((m) => dayKey(m.ts) === todayKey());
  const late = lateToday.length ? lateToday : lateAll;
  const key = lateToday.length || !lateAll.length ? todayKey() : dayKey(lateAll[0].ts);
  const page = V.dayPage(ctx, { matches: late, days: dayList(board), key });
  return { ...page, title: "Midnight Football Predictions: Late-Night Tips | GoalDossier", desc: `Midnight football predictions: matches kicking off between 00:00 and 04:59 West Africa Time. ${lateToday.length ? `${lateToday.length} today.` : "None today, so the next ones are shown."}`, path: "/midnight-football-predictions", noindex: late.length < 3 };
}, { needsBoard: true }));
app.get("/early-kick-offs", route(({ ctx, board }) => {
  const minuteOfDay = (ts) => { const parts = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" }).formatToParts(new Date(ts)); const h = Number(parts.find((p) => p.type === "hour").value), mi = Number(parts.find((p) => p.type === "minute").value); return h * 60 + mi; };
  const early = board.matches.filter((m) => { const t = minuteOfDay(m.ts); return t >= 690 && t <= 870; });
  const page = V.dayPage(ctx, { matches: early, days: dayList(board), key: todayKey() });
  return { ...page, title: "Early Kick-Off Football Predictions (11:30 to 14:30 WAT) | GoalDossier", desc: `Early kick-off football predictions: ${early.length} matches starting between 11:30 and 14:30 West Africa Time, with odds and win chances.`, path: "/early-kick-offs", noindex: early.length < 3 };
}, { needsBoard: true }));
app.get("/3pm-kickoff-predictions", route(({ ctx, board }) => {
  const hourOf = (ts) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Lagos" }).format(new Date(ts)));
  const three = board.matches.filter((m) => hourOf(m.ts) === 15);
  const page = V.dayPage(ctx, { matches: three, days: dayList(board), key: todayKey() });
  return { ...page, title: "3pm Kick-Off Football Predictions Today | GoalDossier", desc: `3pm kick-off football predictions: ${three.length} matches starting at 15:00 West Africa Time, with odds and win chances.`, path: "/3pm-kickoff-predictions", noindex: three.length < 3 };
}, { needsBoard: true }));
app.get("/correct-score-predictions", route(({ ctx, board }) => V.correctScorePage(ctx, { matches: board.matches }), { needsBoard: true }));
app.get("/draw-no-bet-predictions", route(({ ctx, board }) => V.drawNoBetPage(ctx, { matches: board.matches }), { needsBoard: true }));
app.get("/accumulator-calculator", route(({ ctx }) => V.calculatorPage(ctx)));
app.get("/double-chance-over-1-5-goals", route(({ ctx, board }) => V.comboPage(ctx, { matches: board.matches, market: "dc1xo15" }), { needsBoard: true }));
app.get("/multi-goals-2-4-goals", route(({ ctx, board }) => V.comboPage(ctx, { matches: board.matches, market: "g24" }), { needsBoard: true }));
app.get("/win-either-half", route(({ ctx, board }) => V.comboPage(ctx, { matches: board.matches, market: "half" }), { needsBoard: true }));
app.get("/corners-predictions", route(({ ctx, board }) => {
  const rows = board.matches.map((m) => ({ m, c: cornerProbs(m.home.name, m.away.name) })).filter((x) => x.c && (x.c.over85 >= 60 || x.c.over95 >= 60) && x.m.ts > Date.now() - 3 * 3600 * 1000);
  return V.cornersPage(ctx, { rows });
}, { needsBoard: true }));
app.get("/glossary", route(({ ctx }) => V.glossaryPage(ctx)));
app.get("/football-predictions/:date", route(({ req, ctx, board }) => {
  const key = req.params.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !dayList(board).includes(key)) return null;
  return V.dayPage(ctx, { matches: board.matches, days: dayList(board), key });
}, { needsBoard: true }));

app.get("/predictions", route(({ ctx, board }) => V.hubPage(ctx, { matches: board.matches }), { needsBoard: true }));
app.get("/predictions/weekend-match-predictions", route(async ({ ctx, board }) => {
  const { weekKey, days } = weekendKeys();
  const frozen = await withTimeout(getWeekend(weekKey, days), 20000, []);
  // Friday to Sunday come from the frozen weekend list; the rest of the board is added as well.
  const merged = new Map();
  for (const m of board.matches) merged.set(m.id, m);
  for (const m of frozen) merged.set(m.id, m);
  const matches = [...merged.values()].map(ctx.scoresFor);
  const results = (await withTimeout(getResults(), 6000, { results: [] })).results || [];
  return V.weekendPage(ctx, { matches, results });
}, { needsBoard: true }));
app.get("/predictions/:slug", route(({ req, ctx, board }) => {
  const cat = CAT_BY_SLUG[req.params.slug];
  if (!cat) return null;
  const page = V.categoryPage(ctx, { cat, matches: board.matches });
  // Thin page: a tip page with no picks yet is kept out of Google until it has real content.
  const picks = cat.kind === "acca" || cat.kind === "acca-hub" ? null : rankPicks(cat.slug, board.matches).filter((x) => !x.weak).length;
  if (page && picks === 0) page.noindex = true;
  return page;
}, { needsBoard: true }));

// African football hub: one page that links to every African league the feed currently covers.
// A league with no match data is not listed, so no thin pages are published. Add a league name here when its data arrives.
const AFRICA_HUB = /nigeria|caf |botola|tunisia|ghana|kenya|south africa|psl/i;
const AFRICA_BLURB = {
  nigeria: "The Nigeria Premier Football League is the top domestic league in Nigeria. Its fixtures, table and predictions appear here as our data feed provides them.",
  caf: "The CAF Champions League is Africa's top club competition. Its matches appear here as our data feed provides them.",
  botola: "The Botola Pro is the top tier of Moroccan football. Its fixtures and predictions appear here as our data feed provides them.",
  tunisia: "The Tunisian Ligue Professionnelle is the top tier of Tunisian football. Its fixtures and predictions appear here as our data feed provides them.",
  ghana: "The Ghana Premier League is the top tier of Ghanaian football.",
  kenya: "The Kenyan Premier League is the top tier of Kenyan football.",
  "south africa": "The South African Premiership is the top tier of South African football.",
};
function africaBlurb(name) {
  const n = String(name || "").toLowerCase();
  const key = Object.keys(AFRICA_BLURB).find((k) => n.includes(k));
  return key ? AFRICA_BLURB[key] : "Fixtures and predictions for this league appear here as our data feed provides them.";
}
app.get("/african-football-predictions", route(({ ctx }) => {
  const leagues = shownLeagues()
    .filter((l) => AFRICA_HUB.test(`${l.name || ""} `))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const sections = leagues.map((l) => `<h2>${esc(l.name)}</h2><p>${esc(africaBlurb(l.name))}</p><p><a href="${leaguePath(l)}">Open the ${esc(l.name)} page</a> for fixtures, the table and predictions.</p>`).join("");
  const empty = "<p>We are adding African league coverage as our data feed supports it. Check back soon.</p>";
  const body = `<article class="prose page"><h1>African football predictions</h1><p>This page brings together the African leagues and competitions we cover. Predictions are estimates built from market odds and a model, not guarantees, and the leagues listed depend on the data our feed provides. Use the odds explainers on this site to read the numbers, and bet only where it is legal for you.</p>${sections || empty}<p>New to odds? Read our guides on <a href="/decimal-odds-explained">decimal odds</a>, <a href="/accumulator-odds-explained">accumulator odds</a>, and <a href="/bookmaker-margin-explained">bookmaker margin</a>.</p><p><b>18+ only.</b> Information only. We do not take bets.</p></article>`;
  return { title: "African Football Predictions: Nigeria, CAF and North Africa | GoalDossier", desc: "Football predictions and fixtures for the African leagues and competitions we cover, including the Nigeria Premier Football League and the CAF Champions League.", path: "/african-football-predictions", body, ld: [
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Home", "/"], ["African football predictions", "/african-football-predictions"]].map(([n, p], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: ctx.origin + p })) },
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "African football predictions", url: `${ctx.origin}/african-football-predictions`, description: "Football predictions and fixtures for the African leagues and competitions we cover.", isPartOf: { "@type": "WebSite", name: "GoalDossier", url: ctx.origin } }
  ] };
}, { maxAge: 900 }));

app.get("/leagues", route(({ ctx, board }) => {
  const counts = new Map();
  for (const m of board.matches) counts.set(m.league.id, (counts.get(m.league.id) || 0) + 1);
  for (const l of ctx.leagues) counts.set(l.id, groupOf(l.id).reduce((n, g) => n + (counts.get(g.id) || 0), 0));
  return V.leaguesPage(ctx, { leagues: ctx.leagues, counts });
}, { needsBoard: true }));
app.get("/teams", route(({ ctx }) => V.teamsIndexPage(ctx, { teams: TEAMS }), { maxAge: 3600 }));
app.get("/team/:slug", route(async ({ req, ctx, board }) => {
  const team = TEAM_BY_SLUG[req.params.slug];
  if (!team) return null;
  const fx = await withTimeout(fixtureMatches(dayKey(Date.now() - 60 * 864e5) + "T00:00:00Z", dayKey(Date.now() + 60 * 864e5) + "T00:00:00Z").catch(() => []), 6000, []);
  const matches = attachFixtureScores(dedupeFixtures([...board.matches, ...fx.filter((m) => !m.res || m.res.state === "pre")]), fx).filter((m) => V.teamMatches([m], team).length);
  const done = await withTimeout(getResults(), 6000, { results: [] });
  // The results list only holds the latest 100 games from every league, so also look through the saved matches of the last two weeks.
  const stored = await withTimeout(loadMatchesBetween(dayKey(Date.now() - 14 * 864e5), todayKey()).catch(() => []), 5000, []);
  const seen = new Set();
  const past = V.teamMatches(dedupeFixtures([...(done.results || []), ...(stored || []), ...fx.filter((m) => m.score)]), team)
    .filter((m) => m.score && m.score.home != null && m.score.away != null && !seen.has(m.id) && seen.add(m.id));
  // The club's league: from its matches if we have any, otherwise from where we know it plays.
  let leagues = [...new Map([...matches, ...past].filter((m) => m.league && m.league.id != null).map((m) => [m.league.id, m.league])).values()].slice(0, 2);
  if (!leagues.length && team.lk) {
    const hit = [...leagueGroups().entries()].find(([k]) => k === team.lk || (team.lk.endsWith("|") && k.startsWith(team.lk)));
    if (hit) leagues = [hit[1][0]];
  }
  const tables = await Promise.all(leagues.map(async (league) => {
    let standings = null;
    for (const g of groupOf(league.id)) { standings = await withTimeout(getStandings(g).catch(() => null), 6000, null); if (standings) break; }
    return { league: groupOf(league.id)[0] || league, standings };
  }));
  const mates = team.lk ? TEAMS.filter((t) => t.slug !== team.slug && TEAM_BY_SLUG[t.slug].lk === team.lk).slice(0, 19) : [];
  return V.teamPage(ctx, { team, matches, past, tables, mates, knownLeague: leagues[0] || null, info: getTeamInfo(team.slug) });
}, { maxAge: 300, needsBoard: false }));
app.get("/leagues/:slug", route(async ({ req, ctx, board }) => {
  const id = parseLeagueSlug(req.params.slug);
  const found = id != null ? seenLeagues.get(id) : null;
  if (!found) return null;
  const group = groupOf(id);
  const league = group[0] || found;
  // An older duplicate address goes to the main page for the same league.
  if (league.id !== id) return { redirect: leaguePath(league) };
  const ids = new Set(group.map((g) => g.id));
  const matches = board.matches.filter((m) => ids.has(m.league.id)).map(ctx.scoresFor);
  let standings = null;
  for (const g of group) { standings = await withTimeout(getStandings(g), 12000, null); if (standings) break; }
  const seenIds = new Set(matches.map((m) => m.id));
  const recent = ((await withTimeout(getResults(), 6000, { results: [] })).results || [])
    .filter((x) => x.league && ids.has(x.league.id) && !seenIds.has(x.id)).map(ctx.scoresFor);
  let snapshot = null;
  for (const g of group) { snapshot = await withTimeout(loadSnapshotNear(g.id, 7), 4000, null); if (snapshot) break; }
  // Matches and results from our own fixtures table, so the page still has fixtures when the live board is empty.
  const code = codeForLeague(league.name);
  const fx = code ? await withTimeout(fixtureMatches(dayKey(Date.now() - 14 * 864e5) + "T00:00:00Z", dayKey(Date.now() + 14 * 864e5) + "T00:00:00Z").catch(() => []), 6000, []) : [];
  const mine = fx.filter((m) => m.league && m.league.code === code);
  const allMatches = attachFixtureScores(dedupeFixtures([...matches, ...mine.filter((m) => !m.score)]), fx);
  const allRecent = [...recent, ...mine.filter((m) => m.score)];
  return V.leaguePage(ctx, { league, matches: allMatches, standings, allLeagues: ctx.leagues, recent: allRecent, snapshot });
}));

// Everything a match page needs about the past: each club's last results, the last meetings and the league table.
// Results come from three places, plus a direct lookup per club when the first three leave a club short.
// `diag` counts what each place gave, so the private check page can show what is missing.
async function loadMatchContext(m, board) {
  const diag = { sources: {}, notes: [] };
  const doneRes = await withTimeout(getResults(), 6000, { results: [] });
  const storedRes = await withTimeout(loadMatchesBetween(dayKey(Date.now() - 60 * 864e5), todayKey()).catch((e) => { diag.notes.push("stored matches failed: " + e.message); return []; }), 5000, []);
  // The football-data results table goes back further than the live feed.
  const fxDone = await withTimeout(fixtureMatches(dayKey(Date.now() - 90 * 864e5) + "T00:00:00Z", dayKey(Date.now() + 864e5) + "T00:00:00Z").catch((e) => { diag.notes.push("fixtures window failed: " + e.message); return []; }), 6000, []);
  const hasScore = (x) => x && x.score && x.score.home != null && x.score.away != null;
  diag.sources = { liveResults: (doneRes.results || []).filter(hasScore).length, storedMatches: (storedRes || []).filter(hasScore).length, fixturesWindow: fxDone.filter(hasScore).length };
  // Give both clubs one spelling ("Chelsea FC" becomes "Chelsea") before matching.
  const named = (t) => ({ ...t, name: [m.home.name, m.away.name].find((n) => sameClub(n, t.name)) || t.name });
  const involves = (x, name) => sameClub(x.home.name, name) || sameClub(x.away.name, name);
  const build = (extra) => {
    // Keep one copy of each game. Two games are the same only when both clubs match exactly (strict names), within an hour.
    const kept = [];
    for (const x of [...(doneRes.results || []), ...(storedRes || []), ...fxDone, ...extra]) {
      if (!x || !x.home || !x.away || !hasScore(x) || !(x.ts < m.ts) || x.id === m.id || V.isWomens(x) !== V.isWomens(m)) continue;
      if (!involves(x, m.home.name) && !involves(x, m.away.name)) continue;
      const y = { ...x, home: named(x.home), away: named(x.away) };
      if (!kept.some((k) => Math.abs(k.ts - y.ts) < 36e5 && k.home.name === y.home.name && k.away.name === y.away.name)) kept.push(y);
    }
    return kept;
  };
  let pool = build([]);
  const formOf = (name) => pool.filter((x) => x.home.name === name || x.away.name === name).sort((a, b) => b.ts - a.ts).slice(0, 5);
  diag.direct = {};
  const short = [m.home.name, m.away.name].filter((n) => formOf(n).length < 5);
  if (short.length) {
    const before = new Date(m.ts || Date.now()).toISOString();
    const extra = [];
    for (const n of short) {
      const got = await withTimeout(clubResults(n, before).catch((e) => { diag.notes.push(`direct lookup for ${n} failed: ${e.message}`); return []; }), 7000, []);
      const mine = got.filter((x) => sameClub(x.home.name, n) || sameClub(x.away.name, n));
      diag.direct[n] = { asked: got.length, kept: mine.length };
      extra.push(...mine);
    }
    pool = build(extra);
  }
  const past = {
    homeForm: formOf(m.home.name),
    awayForm: formOf(m.away.name),
    // Full history first (every stored finished match, up to ~2.5 seasons). Fall back to the recent pool if that is empty.
    meetings: await withTimeout(meetingsFor(m.home.name, m.away.name, m.ts, 5).catch(() => []), 3000, []).then((full) => full.length ? full : pool.filter((x) => (x.home.name === m.home.name && x.away.name === m.away.name) || (x.home.name === m.away.name && x.away.name === m.home.name)).sort((a, b) => b.ts - a.ts).slice(0, 5)),
  };
  let standings = null;
  for (const g of groupOf(m.league.id)) { standings = await withTimeout(getStandings(g), 8000, null); if (standings) break; }
  if (!standings) diag.notes.push("no league table found for " + m.league.name + " (id " + m.league.id + ")");
  const later = board.matches.filter((x) => x.ts > m.ts && x.id !== m.id && V.isWomens(x) === V.isWomens(m)).sort((x, y) => x.ts - y.ts);
  const nextFor = {
    home: later.find((x) => x.home.name === m.home.name || x.away.name === m.home.name) || null,
    away: later.find((x) => x.home.name === m.away.name || x.away.name === m.away.name) || null
  };
  diag.found = { homeForm: past.homeForm.length, awayForm: past.awayForm.length, meetings: past.meetings.length, tableRows: ((standings && standings.groups && standings.groups[0] && standings.groups[0].rows) || []).length };
  return { past, standings, nextFor, diag };
}

app.get("/match/:id/:slug?", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return next();
  try {
    await getBoard(); // on a cold start, load the board first so the match can be found
    const m = id >= FIXTURE_ID_OFFSET && !DEMO ? await getFixtureMatch(id) : await getMatch(id);
    if (!m) { const alt = await recoverMatch(req.params.slug); if (alt) return res.redirect(302, matchPath(alt)); }
    if (m && req.params.slug !== slugify(`${m.home.name} vs ${m.away.name}`)) return res.redirect(301, matchPath(m));
    return route(async ({ ctx, board }) => {
      if (!m) return null;
      const related = board.matches.filter((x) => x.league.id === m.league.id && x.id !== m.id).slice(0, 5);
      const { past, standings, nextFor } = await loadMatchContext(m, board);
      return V.matchPage(ctx, { m: m.fromFixtures ? m : ctx.scoresFor(m), related, standings, nextFor, past });
    }, { maxAge: 45 })(req, res);
  } catch (err) {
    console.error("Match error:", err.message);
    const alt = await recoverMatch(req.params.slug).catch(() => null);
    if (alt) return res.redirect(302, matchPath(alt));
    return route(() => ({ ...V.errorPage(), status: 503 }), { maxAge: 0 })(req, res);
  }
});

// Private check page: open /admin/match-check/<match number> after logging in at /admin.
// Shows how many past results and table rows each match page can find, and where they came from.
app.get("/admin/match-check/:id", async (req, res) => {
  if (!isAdmin(req)) return res.status(401).type("text").send("Please log in at /admin first.");
  try {
    const id = Number(req.params.id);
    const board = await getBoard();
    const m = id >= FIXTURE_ID_OFFSET && !DEMO ? await getFixtureMatch(id) : await getMatch(id);
    if (!m) return res.type("text").send("Match not found: " + id);
    const { past, diag } = await loadMatchContext(m, board);
    const lines = [
      `${m.home.name} vs ${m.away.name} (${m.league.name})`,
      ``,
      `Past results found, by place:`,
      `  live results feed: ${diag.sources.liveResults}`,
      `  saved matches (last 60 days): ${diag.sources.storedMatches}`,
      `  fixtures table (last 90 days): ${diag.sources.fixturesWindow}`,
      `  direct lookup per club: ${Object.keys(diag.direct).length ? Object.entries(diag.direct).map(([n, v]) => `${n} asked ${v.asked}, kept ${v.kept}`).join("; ") : "not needed"}`,
      ``,
      `What the page ended up with:`,
      `  ${m.home.name} recent games: ${diag.found.homeForm}`,
      `  ${m.away.name} recent games: ${diag.found.awayForm}`,
      `  earlier meetings: ${diag.found.meetings}`,
      `  league table rows: ${diag.found.tableRows}`,
      ``,
      `Problems noticed: ${diag.notes.length ? "" : "none"}`,
      ...diag.notes.map((n) => "  - " + n),
      ``,
      `Odds on this match: ${m.odds && m.odds.home_win ? "yes" : "NO"}`,
      `Model prediction on this match: ${m.prediction ? "yes" : "NO"}`
    ];
    res.set("Cache-Control", "no-store").type("text").send(lines.join("\n"));
  } catch (e) {
    res.status(500).type("text").send("Check failed: " + e.message);
  }
});

app.get("/track-record", route(({ ctx }) => V.trackRecordPage(ctx, { record: ctx.record }), { maxAge: 300, needsRecord: true }));
app.get("/live", route(({ ctx, board }) => V.livePage(ctx, { live: ctx.liveItems, upcoming: board.matches.filter((m) => !m.res || m.res.state === "pre") }), { maxAge: 10 }));
app.get("/results/archive", route(async ({ ctx }) => V.archivePage(ctx, { days: await withTimeout(loadFinishedDays(120).catch(() => []), 6000, []) }), { maxAge: 600 }));
app.get("/results/archive/:day", route(async ({ req, ctx }) => {
  const day = String(req.params.day || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > todayKey()) return null;
  const stored = await withTimeout(loadFinishedOnDay(day).catch(() => []), 6000, []);
  const from = dayKey(keyToTs(day) - 864e5) + "T00:00:00Z", to = dayKey(keyToTs(day) + 2 * 864e5) + "T00:00:00Z";
  const fx = (await withTimeout(fixtureMatches(from, to).catch(() => []), 6000, [])).filter((m) => m.score && dayKey(m.ts) === day);
  const matches = dedupeFixtures([...stored.filter((m) => m && m.home && m.away && m.league), ...fx]);
  const days = await withTimeout(loadFinishedDays(400).catch(() => []), 6000, []);
  const i = days.findIndex((d) => d.day === day);
  return V.archiveDayPage(ctx, { day, matches, prev: i >= 0 && days[i + 1] ? days[i + 1].day : null, next: i > 0 ? days[i - 1].day : null });
}, { maxAge: 300 }));
app.get("/results", route(async ({ ctx }) => V.resultsPage(ctx, { results: (await getResults()).results || [] }), { maxAge: 60, needsRecord: true }));
app.get("/advertise", route(({ ctx }) => V.advertisePage(ctx), { maxAge: 3600 }));
app.get("/favourites", route(({ ctx }) => V.favouritesPage(ctx), { maxAge: 300 }));
for (const slug of Object.keys(PAGES)) app.get(`/${slug}`, route(({ ctx }) => V.staticPage(ctx, slug), { maxAge: 3600 }));
// The Know-How guides: listing page and one page per guide (files live in ./knowhow).
app.get("/the-know-how", route(({ ctx }) => knowHowIndexPage(ctx), { maxAge: 3600 }));
app.get("/the-know-how/:slug", route(({ req, ctx }) => knowHowGuidePage(ctx, req.params.slug) || null, { maxAge: 3600 }));
// GoalDossier News: articles written and published from /admin/blog.
app.get("/news", route(({ req, ctx }) => newsIndexPage(ctx, req.query.page), { maxAge: 300 }));
// The branded banner picture of each published article (also its share picture on social sites).
// Team names, crests, league and kickoff for a match-preview banner. Falls back to the saved label if the match has left the board.
async function bannerArtOf(post) {
  const auto = autoArt(post);
  if (auto) return auto;
  const id = String(post.matchPath || "").match(/^\/match\/(\d+)\//);
  if (!id) {
    // "<League> Week 13 review" or "<League> weekend review": show that league's logo.
    const name = String(post.title || "").match(/^(.+?)\s+(?:week\s+\d+|weekend)\s+review\b/i)?.[1];
    if (!name) return null;
    try {
      const board = await getBoard();
      const league = (await reviewLeagues(board || { matches: [] })).filter((l) => l.name.toLowerCase() === name.toLowerCase()).sort((a, b) => a.id - b.id)[0];
      return league ? await leagueArt(league) : null;
    } catch { return null; }
  }
  try {
    const board = await getBoard(), m = board && board.matches.find((x) => String(x.id) === id[1]);
    if (m) {
      const when = new Date(m.ts).toLocaleString("en-GB", { timeZone: process.env.SITE_TZ || "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(",", "");
      return await matchArt(m, `${when} ${(process.env.SITE_TZ || "Africa/Lagos") === "Africa/Lagos" ? "WAT" : ""}`.trim());
    }
    const old = (await withTimeout(matchById(Number(id[1])).catch(() => null), 3000, null)) || (await recoverMatch(String(post.matchPath).split("/")[3] || ""));
    if (old && old.home && old.away && old.league) {
      const when = new Date(old.ts).toLocaleString("en-GB", { timeZone: process.env.SITE_TZ || "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(",", "");
      return await matchArt(old, `${when} ${(process.env.SITE_TZ || "Africa/Lagos") === "Africa/Lagos" ? "WAT" : ""}`.trim());
    }
  } catch (e) { console.error("Banner match:", e.message); }
  return labelArt(post.matchLabel);
}
app.get("/news/:slug/banner.png", async (req, res) => {
  const p = getPost(req.params.slug);
  if (!p || p.status !== "published") return res.status(404).send("Not found");
  try { const art = await bannerArtOf(p); res.set("Cache-Control", "public, max-age=3600").type("png").send(bannerPng(p, req.query.w, art)); }
  catch (e) { console.error("Banner:", e.message); res.status(500).send("Banner error"); }
});
app.get("/news/:slug", route(({ req, ctx }) => newsPostPage(ctx, req.params.slug) || null, { maxAge: 300 }));

// ---------- small JSON endpoints for the browser ----------
app.get("/api/live", async (req, res) => {
  const [board0, live, done] = await Promise.all([getBoard(), getLive(), withTimeout(getResults(), 4000, { results: [] })]);
  const list = live.matches || [];
  const matches = annotate(board0.matches, list, done.results);
  rememberFinished(matches);
  const items = liveItems(matches, list);
  res.set("Cache-Control", "no-store").json({
    count: list.length,
    ticker: V.tickerHtml(list, matches.filter((m) => m.res.state === "pre")),
    list: V.liveList(items),
    scores: scoreMap(matches)
  });
});

app.get("/api/status", (req, res) => {
  res.json({ mode: DEMO ? "demo" : "live", upstream: API_BASE.replace(/^https?:\/\//, ""), assets: ASSET_V, board: boardInfo(), store: storeStatus, egress: egressStats(), articles: autoStatus, teamInfo: teamInfoStatus, accas: accaStatus, pickLog: LOG_ON ? logStatus : "off (set SUPABASE_URL and SUPABASE_SERVICE_KEY to turn on)", ...status });
});

// Debug: shows the SHAPE of a league table from odds-api (no keys, no secrets). Handy if a table looks empty.
app.get("/api/debug/standings/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "id must be a number" });
  try { res.json(await standingsShape(id)); }
  catch (err) { res.status(502).json({ error: err instanceof UpstreamError ? `odds-api answered ${err.code}` : err.message }); }
});

if (/^google[a-z0-9]+\.html$/i.test(VERIFY_FILE)) {
  app.get(`/${VERIFY_FILE}`, (req, res) => res.type("text/html").send(`google-site-verification: ${VERIFY_FILE}`));
}

// ---------- admin: set the accumulators by hand ----------
// Needs ADMIN_PASSWORD in Render > Environment. Without it the page stays switched off.
const ADMIN_PW = process.env.ADMIN_PASSWORD || "";
const ADMIN_TOKEN = ADMIN_PW ? crypto.createHmac("sha256", ADMIN_PW).update("sportypredictz-admin-v1").digest("hex") : "";
const sameStr = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const cookieOf = (req, name) => { for (const part of String(req.headers.cookie || "").split(";")) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim()); } return ""; };
const isAdmin = (req) => !!ADMIN_TOKEN && sameStr(cookieOf(req, "sp_admin"), ADMIN_TOKEN);
const loginTries = new Map();
const adminForm = express.urlencoded({ extended: false, limit: "20kb" });
const ACCA_CATS = CATEGORIES.filter((c) => c.kind === "acca");
const ADMIN_CATS = [["1", "Home win"], ["X", "Draw"], ["2", "Away win"], ["1X", "Home or draw"], ["X2", "Draw or away"], ["12", "Home or away"], ["O1.5", "Over 1.5 goals"], ["O2.5", "Over 2.5 goals"], ["U2.5", "Under 2.5 goals"], ["O3.5", "Over 3.5 goals"], ["U3.5", "Under 3.5 goals"], ["GG", "Both teams to score"], ["NG", "Both teams to score: No"]];

// Games waiting for a final score. Games that have already left the board (yesterday's slips, for example) are added from the
// Telegram record, so their score is still looked up and the result card can be finished.
async function watchLookup(boardMatches) {
  const stubs = await tgWatchStubs().catch(() => []);
  const ids = new Set(stubs.map((s) => s.id));
  const onBoard = new Set(boardMatches.map((m) => m.id));
  const extra = stubs.filter((s) => !onBoard.has(s.id) && s.ts > 0 && s.ts <= Date.now());
  return { lookup: [...boardMatches.filter((m) => ids.has(m.id)), ...extra], extra };
}
async function adminData() {
  const [board0, live, done0] = await Promise.all([getBoard(), withTimeout(getLive(), 4000, { matches: [] }), withTimeout(getResults(), 4000, { results: [] })]);
  const { lookup, extra } = await watchLookup(board0.matches);
  const results0 = [...(done0.results || []), ...(lookup.length ? await finalScoresFor(lookup, live.matches, done0.results) : [])];
  const board = { ...board0, matches: annotate(board0.matches, live.matches, results0) };
  const scoresFor = (m) => annotate([m], live.matches, results0)[0];
  setAccaContext({ matches: board.matches, scoresFor });
  // tgMatches: the board plus the finished watched games, used only for the Telegram posts (never for the site or the slips)
  const tgMatches = [...board.matches, ...annotate(extra, live.matches, results0)];
  return { board, live, scoresFor, tgMatches, upcoming: board.matches.filter((m) => !m.res || m.res.state === "pre") };
}
const sendAdminPage = (res, html, status = 200) => res.status(status).set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" }).type("html").send(html);
const adminWhen = (m) => new Date(m.ts).toLocaleString("en-GB", { timeZone: process.env.SITE_TZ || "Africa/Lagos", weekday: "short", hour: "2-digit", minute: "2-digit" });
// Checks the password first, then loads the data. Returns null after it has already answered.
async function adminGate(req, res) {
  if (!ADMIN_PW) { sendAdminPage(res, offPage()); return null; }
  if (!isAdmin(req)) { sendAdminPage(res, loginPage()); return null; }
  return adminData();
}
function slipSummaries(upcoming, day = todayKey()) {
  return ACCA_CATS.map((c) => {
    const acca = resolveAcca(c, upcoming, day), rec = recordFor(c.slug, day);
    return { cat: c, acca, slug: c.slug, name: c.name, legs: acca ? acca.legs.length : 0, total: acca ? acca.total : 0, manual: !!(rec && rec.mode === "manual"), target: (c.acca && c.acca.target) || 2 };
  });
}
const adminPage = (res, page, slips) => sendAdminPage(res, shell({ ...page, slips }));

app.get("/admin", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    const slips = slipSummaries(d.upcoming), today = todayKey(), st = await tgSnapshot();
    const cards = slips.map((s) => ({ slug: s.slug, name: s.name, legs: s.legs, total: s.total, manual: s.manual,
      note: !s.manual && s.legs > ((s.cat.acca && s.cat.acca.legs) || 3) + 1 ? `The automatic slip has ${s.legs} legs at low odds each. A shorter hand-picked slip reads better.` : "" }));
    const saveWarn = !accaStatus.on ? "Slips are NOT being saved: SUPABASE_URL or SUPABASE_SERVICE_KEY is missing on the server, so every restart wipes your hand-picked slips."
      : accaStatus.degraded ? `The database is not answering (${accaStatus.lastError || "unknown"}). Slips are kept on this server for now. Open Supabase and run supabase-setup.sql once if the acca_slips table is missing.`
      : !accaStatus.ready ? "Your saved slips are still loading from the database. Edits are paused until they load." + (accaStatus.lastError ? ` (${accaStatus.lastError})` : "")
      : accaStatus.lastError ? `The last save to the database failed: ${accaStatus.lastError}. Hand-picked slips may not survive a restart.` : "";
    adminPage(res, dashboardPage({ saveWarn, slips: cards, flash: req.query.r ? String(req.query.r).slice(0, 200) : "",
      stats: { board: d.board.matches.length, today: d.upcoming.filter((m) => dayKey(m.ts) === today).length, live: (d.live.matches || []).length },
      tg: { enabled: tgEnabled, chat: tgStatus.chat, storage: tgStatus.storage, lastError: tgStatus.lastError, morningDay: st.morningDay, resultsDay: st.resultsDay } }), slips);
  } catch (e) { console.error("Admin error:", e.message); res.status(500).send("Admin page error"); }
});
app.get("/admin/ui.js", (req, res) => res.set("Cache-Control", "no-cache").type("application/javascript").send(ADMIN_JS));
app.get("/admin/slips/:slug", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    const days = potdDays(), day = days.some((x) => x.key === req.query.day) ? String(req.query.day) : days[0].key;
    const navSlips = slipSummaries(d.upcoming), slips = slipSummaries(d.upcoming, day), cur = slips.find((s) => s.slug === req.params.slug);
    if (!cur) return res.redirect(303, "/admin");
    const dayGames = d.upcoming.filter((m) => dayKey(m.ts) === day).sort((a, b) => a.ts - b.ts);
    const eligible = (k) => dayGames.map((m) => ({ m, x: Object.values(marketsOf(m)).flat().find((y) => y.k === k && Number(y.odd) > 1) }))
      .filter((r) => r.x).sort((a, b) => (Number(b.x.pct) || 0) - (Number(a.x.pct) || 0));
    const selected = ADMIN_CATS.some(([k]) => k === req.query.cat) ? String(req.query.cat) : "";
    const legs = cur.acca ? cur.acca.legs : [];
    const pageLegs = legs.map((l) => ({ id: l.m.id, home: l.m.home.name, away: l.m.away.name, league: l.m.league.name, when: adminWhen(l.m), label: l.label, odd: l.odd, pct: Number(l.pct), score: l.m.res && l.m.res.state !== "pre" ? l.m.res.label : "" }));
    const list = selected ? eligible(selected).map(({ m, x }) => ({ home: m.home.name, away: m.away.name, league: m.league.name, when: adminWhen(m), pick: x.pick, odd: x.odd, pct: Number(x.pct), choice: `${m.id}|${x.k}`, inSlip: legs.some((l) => l.m.id === m.id && l.k === x.k) })) : [];
    // Which later days already hold a hand-picked slip for this accumulator.
    const dayTabs = days.map((x) => { const r = recordFor(cur.slug, x.key); return { ...x, manual: !!(r && r.mode === "manual"), games: d.upcoming.filter((m) => dayKey(m.ts) === x.key).length }; });
    adminPage(res, slipPage({ cat: cur.cat, slips, manual: cur.manual, target: cur.target, selected, list, day, days: dayTabs, flash: req.query.r ? String(req.query.r).slice(0, 200) : "",
      acca: cur.acca ? { total: cur.acca.total, legs: pageLegs } : null,
      markets: ADMIN_CATS.map(([k, label]) => ({ k, label, count: eligible(k).length })) }), navSlips);
  } catch (e) { console.error("Admin slip error:", e.message); res.status(500).send("Admin page error"); }
});
app.post("/admin/login", adminForm, async (req, res) => {
  const ip = req.ip || "x", now = Date.now();
  const t = (loginTries.get(ip) || []).filter((x) => now - x < 10 * 60e3);
  if (!ADMIN_PW || t.length >= 6) return res.status(429).send("Too many tries. Wait ten minutes.");
  if (!sameStr(crypto.createHash("sha256").update(String(req.body.pw || "")).digest("hex"), crypto.createHash("sha256").update(ADMIN_PW).digest("hex"))) {
    loginTries.set(ip, [...t, now]);
    return res.status(401).set("Cache-Control", "no-store").send("Wrong password. Go back and try again.");
  }
  res.set("Set-Cookie", `sp_admin=${ADMIN_TOKEN}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${30 * 86400}${req.protocol === "https" ? "; Secure" : ""}`);
  res.redirect(303, "/admin");
});
app.post("/admin/logout", adminForm, (req, res) => {
  res.set("Set-Cookie", "sp_admin=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0");
  res.redirect(303, "/admin");
});
const adminAction = (fn) => [adminForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  try {
    const cat = ACCA_CATS.find((c) => c.slug === req.body.slug);
    if (!cat) return res.status(400).send("Unknown accumulator.");
    const days = potdDays().map((x) => x.key), day = days.includes(req.body.day) ? req.body.day : days[0];
    const d = await adminData();
    const ok = fn(cat, d, req.body, day);
    if (req.get("X-Requested-With") === "fetch") return res.set("Cache-Control", "no-store").json({ ok: ok !== false });
    const base = `/admin/slips/${encodeURIComponent(cat.slug)}`, dq = `day=${encodeURIComponent(day)}`;
    const back = ADMIN_CATS.some(([k]) => k === req.body.cat) ? `${base}?${dq}&cat=${encodeURIComponent(req.body.cat)}&r=${encodeURIComponent("Slip updated.")}` : `${base}?${dq}&r=${encodeURIComponent("Slip updated.")}`;
    res.redirect(303, ok === false ? `${base}?${dq}&r=${encodeURIComponent("That change could not be made.")}` : back);
  } catch (e) { console.error("Admin action:", e.message); res.status(500).send("Admin action failed"); }
}];
app.post("/admin/add", ...adminAction((cat, d, b, day) => {
  const [mid, k] = String(b.choice || "").split("|");
  const m = d.upcoming.find((x) => String(x.id) === mid);
  return m && dayKey(m.ts) === day ? addLeg(cat, d.upcoming, m, k, day) : false;
}));
app.post("/admin/remove", ...adminAction((cat, d, b, day) => removeLeg(cat, d.upcoming, b.mid, day)));
app.post("/admin/reset", ...adminAction((cat, d, b, day) => resetAuto(cat, day)));


// ---------- Telegram channel (see telegram.js) ----------
// What the 07:30 post contains: today's banker picks and the 2 odds accumulator (a hand-picked one from /admin if there is one).
function tgBuild(matches, upcoming) {
  // Only the pick of the day goes out by itself: the one chosen in /admin/potd, otherwise the model's strongest pick, exactly as the home page shows it.
  const today = todayKey();
  const todays = upcoming.filter((m) => dayKey(m.ts) === today);
  const chosen = getPotd(today);
  let pick = null;
  const forced = chosen && todays.find((m) => String(m.id) === String(chosen.mid));
  const fx = forced && Object.values(marketsOf(forced)).flat().find((x) => x.k === chosen.k && Number(x.odd) > 1);
  if (fx) pick = { m: forced, k: fx.k, label: fx.pick, pct: Number(fx.pct) || 0, odd: Number(fx.odd) };
  else {
    // Odds 1.35 to 1.55, highest chance first (see potdChoice in logic.js); only games not yet kicked off.
    const pc = potdChoice(todays.filter((m) => !m.res || m.res.state === "pre"));
    if (pc) pick = { m: pc.m, k: pc.k, label: pc.label, pct: Number(pc.pct) || 0, odd: Number(pc.odd) || null };
  }
  return { banker: pick ? [pick] : [], acca: null };
}
app.get("/admin/telegram", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    const slips = slipSummaries(d.upcoming), st = await tgSnapshot(), has = st.banker.length || st.acca;
    adminPage(res, telegramPage({ flash: req.query.r ? String(req.query.r).slice(0, 200) : "",
      tg: { enabled: tgEnabled, chat: tgStatus.chat, storage: tgStatus.storage, lastError: tgStatus.lastError, morningDay: st.morningDay, resultsDay: st.resultsDay, owner: !!(process.env.TELEGRAM_OWNER_CHAT_ID || st.ownerChat) },
      xMorning: has ? xIntent(xMorningText(st), SITE_URL_OR(req) + "/predictions/banker-picks") : null,
      xResults: has ? xIntent(xResultsText(st, d.tgMatches), SITE_URL_OR(req) + "/track-record") : null }), slips);
  } catch (e) { console.error("Admin telegram:", e.message); res.status(500).send("Admin page error"); }
});
const SITE_URL_OR = (req) => SITE_URL || `${req.protocol}://${req.get("host")}`;
app.post("/admin/telegram/:action", adminForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  let r;
  try {
    if (req.params.action === "test") { await sendTest(); r = "Test message sent."; }
    else if (req.params.action === "connect") { const o = await connectOwner(); r = o.ok ? `Connected${o.name ? " as " + o.name : ""}. Check your private chat with the bot.` : "No message found. Open the bot in Telegram, press Start, then press this button again."; }
    else if (req.params.action === "morning") {
      const d = await adminData();
      const o = await postMorning(d.tgMatches, d.upcoming, tgBuild, { force: true });
      r = o.posted ? "Picks posted." : `Nothing posted: ${o.skipped}.`;
    } else if (req.params.action === "results") {
      const d = await adminData();
      const o = await postResults(d.tgMatches, { force: true });
      r = o.posted ? "Results posted." : `Nothing posted: ${o.skipped}.`;
    } else return res.status(404).send("Unknown action.");
  } catch (e) { console.error("Admin telegram action:", e.message); r = `Failed: ${e.message}`; }
  res.redirect(303, `/admin/telegram?r=${encodeURIComponent(r)}`);
});

// ---------- admin: AI card (build a slip with the AI, post the card to the channel) ----------
let aiDraft = null, aiVersion = 0;
app.get("/admin/ai-card", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    adminPage(res, aiCardPage({ draft: aiDraft, today: await aiCardsToday(), tg: { enabled: tgEnabled }, v: aiVersion, flash: req.query.r ? String(req.query.r).slice(0, 200) : "" }), slipSummaries(d.upcoming));
  } catch (e) { console.error("Admin ai-card:", e.message); res.status(500).send("Admin page error"); }
});
app.post("/admin/ai-card/build", adminForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  let r = "";
  try {
    const d = await adminData(), today = todayKey(), tomorrow = addDays(today, 1);
    const target = [2, 3, 5, 10].includes(Number(req.body.target)) ? Number(req.body.target) : 3, risk = Math.min(100, Math.max(0, Number(req.body.risk) || 50));
    const day = ["today", "tomorrow", "both"].includes(req.body.day) ? req.body.day : "both";
    const out = buildCase(slipMatchesOf(d.board), { target, risk, day, today, tomorrow, noise: req.body.shuffle ? 0.4 : 0, rng: Math.random, spread: true });
    if (!out || !out.legs.length) r = "The AI could not build that from the games available. Try another day or a lower number.";
    else {
      const t = totalsOf(out.legs);
      const draft = { target, risk, day, total: t.total, chance: t.chance, sub: `Target ${target} odds · ${riskName(risk)}`, legs: out.legs.map((l) => ({ id: l.id, k: l.k, h: l.match.h, a: l.match.a, lg: l.match.lg || l.lg || "", t: l.match.t, pick: l.pick, odd: l.odd, pct: l.pct })) };
      draft.id = rememberDraft(draft);
      draft.x = aiCardX(draft);
      aiDraft = draft; aiVersion++;
    }
  } catch (e) { console.error("Admin ai-card build:", e.message); r = `Failed: ${e.message}`; }
  res.redirect(303, `/admin/ai-card${r ? `?r=${encodeURIComponent(r)}` : ""}`);
});
app.get("/admin/ai-card/preview.png", (req, res) => {
  if (!isAdmin(req) || !aiDraft) return res.status(404).end();
  try { res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" }).type("png").send(aiCardPng({ ...aiDraft, no: 0, sub: aiDraft.sub })); } catch (e) { res.status(500).send("Card error"); }
});
// The card as a picture file, to save and attach to an X post by hand.
app.get("/admin/ai-card/download.png", (req, res) => {
  if (!isAdmin(req) || !aiDraft) return res.status(404).end();
  try { res.set({ "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="goaldossier-slip-${aiDraft.id}.png"` }).type("png").send(aiCardPng({ ...aiDraft, no: 0 })); } catch (e) { res.status(500).send("Card error"); }
});
app.post("/admin/ai-card/post", adminForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  let r;
  try {
    if (!aiDraft) r = "Build a card first.";
    else { const c = await postAiCard(aiDraft); r = `Posted as Case No. ${String(c.no).padStart(3, "0")}. Tonight the result goes on the same card.`; }
  } catch (e) { console.error("Admin ai-card post:", e.message); r = `Failed: ${e.message}`; }
  res.redirect(303, `/admin/ai-card?r=${encodeURIComponent(r)}`);
});
app.post("/admin/ai-card/results", adminForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  let r;
  try { const d = await adminData(); const o = await postCardResults(d.tgMatches, { force: true }); r = o.posted ? `${o.posted} result card${o.posted === 1 ? "" : "s"} posted.` : "Nothing waiting for results."; }
  catch (e) { console.error("Admin ai-card results:", e.message); r = `Failed: ${e.message}`; }
  res.redirect(303, `/admin/ai-card?r=${encodeURIComponent(r)}`);
});

// ---------- admin: pick of the day (today and the next two days) ----------
const potdDays = () => [0, 1, 2].map((i) => { const key = addDays(todayKey(), i); return { key, label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : "Day after", nice: new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }) }; });
const potdEligible = (upcoming, day, k) => {
  const games = upcoming.filter((m) => dayKey(m.ts) === day).sort((a, b) => a.ts - b.ts);
  if (!k) return potdRank(games).map((r) => ({ m: r.m, x: r.x }));
  return games.map((m) => ({ m, x: Object.values(marketsOf(m)).flat().find((y) => y.k === k && Number(y.odd) > 1) })).filter((r) => r.x).sort((a, b) => (Number(b.x.pct) || 0) - (Number(a.x.pct) || 0));
};
app.get("/admin/potd", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    await loadSettings().catch(() => {});
    const slips = slipSummaries(d.upcoming), days = potdDays();
    const day = days.some((x) => x.key === req.query.day) ? String(req.query.day) : days[0].key;
    const selected = ADMIN_CATS.some(([k]) => k === req.query.cat) ? String(req.query.cat) : "";
    const cards = days.map((x) => {
      const p = getPotd(x.key); let set = null, auto = null;
      if (p) {
        const m = d.board.matches.find((y) => String(y.id) === p.mid), mk = m && Object.values(marketsOf(m)).flat().find((y) => y.k === p.k);
        set = m && mk ? { ok: true, match: `${m.home.name} v ${m.away.name}`, pick: mk.pick } : { ok: false };
      }
      const top = potdEligible(d.upcoming, x.key, "")[0];
      if (top) auto = { match: `${top.m.home.name} v ${top.m.away.name}`, pick: top.x.pick };
      return { ...x, set, auto };
    });
    const chosen = getPotd(day);
    const list = potdEligible(d.upcoming, day, selected).map(({ m, x }) => ({ home: m.home.name, away: m.away.name, league: m.league.name, when: adminWhen(m), pick: x.pick, odd: x.odd, pct: Number(x.pct), choice: `${m.id}|${x.k}`, chosen: !!chosen && chosen.mid === String(m.id) && chosen.k === x.k }));
    const counts = ADMIN_CATS.map(([k, label]) => ({ k, label, count: potdEligible(d.upcoming, day, k).length }));
    adminPage(res, potdPage({ days: cards, day, markets: counts, selected, list, flash: req.query.r ? String(req.query.r).slice(0, 200) : "" }), slips);
  } catch (e) { console.error("Admin potd:", e.message); res.status(500).send("Admin page error"); }
});
app.post("/admin/potd/set", adminForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  const day = String(req.body.day || ""); let r;
  try {
    if (!potdDays().some((x) => x.key === day)) throw new Error("That day is outside the next three days.");
    const d = await adminData();
    const [mid, k] = String(req.body.choice || "").split("|");
    const m = d.upcoming.find((x) => String(x.id) === mid);
    if (!m || dayKey(m.ts) !== day || !Object.values(marketsOf(m)).flat().some((y) => y.k === k && Number(y.odd) > 1)) throw new Error("That game is not available for this day.");
    await setPotd(day, mid, k); r = "Pick of the day saved.";
  } catch (e) { r = `Not saved: ${e.message}`; }
  res.redirect(303, `/admin/potd?day=${encodeURIComponent(day)}${ADMIN_CATS.some(([k]) => k === req.body.cat) ? `&cat=${encodeURIComponent(req.body.cat)}` : ""}&r=${encodeURIComponent(r)}`);
});
app.post("/admin/potd/clear", adminForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  const day = String(req.body.day || ""); let r;
  try { await clearPotd(day); r = "Back to automatic."; } catch (e) { r = `Not saved: ${e.message}`; }
  res.redirect(303, `/admin/potd?day=${encodeURIComponent(day)}&r=${encodeURIComponent(r)}`);
});

// ---------- admin: notice bar ----------
app.get("/admin/notice", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    await loadSettings().catch(() => {});
    adminPage(res, noticePage({ n: getNoticeRaw(), live: !!getNotice(), flash: req.query.r ? String(req.query.r).slice(0, 200) : "" }), slipSummaries(d.upcoming));
  } catch (e) { console.error("Admin notice:", e.message); res.status(500).send("Admin page error"); }
});
app.post("/admin/notice/save", adminForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  let r;
  try {
    await setNotice({ on: req.body.on === "1", text: req.body.text, link: req.body.link, linkText: req.body.linkText, style: req.body.style, until: req.body.until, dismissible: req.body.dismissible === "1" });
    r = req.body.on === "1" && String(req.body.text || "").trim() ? "Notice saved and showing." : "Notice saved. It is switched off.";
  } catch (e) { r = `Not saved: ${e.message}`; }
  res.redirect(303, `/admin/notice?r=${encodeURIComponent(r)}`);
});

// ---------- admin: blog (raw feeds, editor, publish) ----------
const blogForm = express.urlencoded({ extended: false, limit: "300kb" });
const flashOf = (req) => (req.query.r ? String(req.query.r).slice(0, 220) : "");
const blogWarn = () => blogStatus.lastError || (blogStatus.storage === "file" ? "Articles are being kept in a temporary file on this server, so a restart can wipe them. Add SUPABASE_URL and SUPABASE_SERVICE_KEY on your host and run supabase-setup.sql once in Supabase." : "");
const newPost = () => ({ slug: "", title: "", summary: "", body: "", sources: "", status: "draft", matchPath: "" });
const splitMatch = (v) => { const i = String(v || "").indexOf("|"); return i > 0 ? { path: String(v).slice(0, i), label: String(v).slice(i + 1) } : { path: "", label: "" }; };
const editPageOf = async (res, d, { post, isNew, flash = "", problems = [], preview = "" }) => {
  const opts = adminMatchOptions(d.board.matches);
  if (post.matchPath && !opts.some((o) => o.path === post.matchPath)) opts.unshift({ path: post.matchPath, label: post.matchLabel || "Related match (kept)" });
  return adminPage(res, blogEditPage({ post, isNew, flash, warn: blogWarn(), problems, preview, words: wordCount(post.body), sheets: adminSheets(d.upcoming), matchOptions: opts, selMatch: post.matchPath || "" }), slipSummaries(d.upcoming));
};
// Today's ideas: the matches, news, results and old articles worth writing about, each with its evidence.
async function gatherIdeas(upcoming, { refresh = false } = {}) {
  const [feeds, record] = await Promise.all([getFeeds(refresh).catch(() => ({ items: [], errors: [] })), withTimeout(getRecord(), 5000, null).catch(() => null)]);
  return { ideas: buildIdeas({ upcoming, record, feedItems: feeds.items, guides: loadGuides() }), errors: feeds.errors || [] };
}
app.get("/admin/blog/ideas", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    if (!blogStatus.loaded) await loadPosts();
    const g = await gatherIdeas(d.upcoming, { refresh: req.query.refresh === "1" });
    adminPage(res, blogIdeasPage({ ideas: g.ideas, feedErrors: g.errors, flash: flashOf(req), warn: blogWarn(), tg: { ready: tgEnabled && !!ownerChatId() } }), slipSummaries(d.upcoming));
  } catch (e) { console.error("Admin blog ideas:", e.message); res.status(500).send("Admin page error"); }
});
app.post("/admin/blog/ideas/telegram", blogForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  let r;
  try {
    const d = await adminData(), g = await gatherIdeas(d.upcoming);
    const out = await dmIdeas(ideasDigest(g.ideas, SITE_URL || `${req.protocol}://${req.get("host")}`));
    r = out.sent ? "Sent to your private Telegram." : `Not sent: ${out.why}`;
  } catch (e) { r = `Not sent: ${e.message}`; }
  res.redirect(303, `/admin/blog/ideas?r=${encodeURIComponent(r)}`);
});

app.get("/admin/blog", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    if (!blogStatus.loaded) await loadPosts();
    const all = allPosts().map((p) => ({ ...p, words: wordCount(p.body) }));
    const filter = ["draft", "published"].includes(req.query.s) ? req.query.s : "all";
    const counts = { all: all.length, draft: all.filter((p) => p.status !== "published").length, published: all.filter((p) => p.status === "published").length };
    const posts = filter === "all" ? all : all.filter((p) => (filter === "published") === (p.status === "published"));
    adminPage(res, blogListPage({ posts, filter, counts, flash: flashOf(req), warn: blogWarn() }), slipSummaries(d.upcoming));
  } catch (e) { console.error("Admin blog:", e.message); res.status(500).send("Admin page error"); }
});

// /admin/auto shows what the writer has done. ?test=review|miss|preview|streak|report writes one sample and saves nothing. ?run=1 runs now.
app.get("/admin/auto", async (req, res) => {
  if (!isAdmin(req)) return res.status(401).type("text").send("Please log in at /admin first.");
  res.set("Cache-Control", "no-store").type("text");
  try {
    if (req.query.test) {
      const r = await testStory(String(req.query.test));
      return res.send(r.article ? `${r.article.title}\n\n${r.article.body}\n\n--- facts used ---\n${r.facts.join("\n")}` : JSON.stringify(r, null, 2));
    }
    if (req.query.run === "1") await runStories();
    res.send(JSON.stringify(autoStatus, null, 2));
  } catch (e) { res.status(500).send(e.message); }
});
app.get("/admin/blog/banner.png", async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  try {
    const title = String(req.query.title || "Your article title").slice(0, 120), mp = String(req.query.mp || ""), post = { slug: String(req.query.slug || "preview"), title, matchPath: /^\/match\/\d+\//.test(mp) ? mp : "", matchLabel: String(req.query.ml || "").slice(0, 120) };
    const art = await bannerArtOf(post);
    res.set("Cache-Control", "no-store").type("png").send(renderBanner({ title, tag: String(req.query.tag || bannerTag(post)), slug: post.slug, art, width: 600 }));
  } catch (e) { res.status(500).send("Banner error"); }
});
// Weekend review: pick a league at the top, then write it in the normal editor. Title and banner are filled in.
const lastFriday = () => { const t = new Date(Date.now() + 3600e3); const d = new Date(t.getTime() - ((t.getUTCDay() + 2) % 7) * 864e5); return Date.parse(`${d.toISOString().slice(0, 10)}T00:00:00+01:00`); };
async function reviewLeagues(board) {
  const r = await getResults().catch(() => ({ results: [] }));
  const seen = new Map();
  for (const m of [...(r.results || []), ...(board.matches || [])]) if (m.league?.name && m.league.id != null) seen.set(String(m.league.id), m.league);
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}
// "Week N" comes from the feed's round label; if it has none, from the most games any club has played. The title stays editable.
const roundNo = (v) => Number(String(v ?? "").trim().match(/^(?:(?:matchday|match day|round|week|gameweek|regular season)[\s-]*)?(\d{1,2})$/i)?.[1] || 0);
async function reviewInfo(league) {
  const standings = await withTimeout(getStandings(league).catch(() => null), 8000, null);
  const from = lastFriday(), to = from + 4 * 864e5; // Friday to Monday
  const results = await withTimeout(getLeagueResults(league, from, to).catch(() => []), 8000, []);
  const rounds = results.filter((m) => String(m.league?.id) === String(league.id) && m.ts >= from && m.ts < to).map((m) => roundNo(m.round)).filter(Boolean);
  // The round most of the weekend's games belong to, so one rearranged match does not change it.
  const times = (n) => rounds.filter((x) => x === n).length;
  const common = [...rounds].sort((a, b) => times(b) - times(a))[0];
  const groups = standings?.groups || [];
  const week = common || (groups.length === 1 ? Math.max(0, ...(groups[0].rows || []).map((r) => Number(r.p ?? r.played) || 0)) : 0);
  return { standings, results, from, to, week, title: week ? `${league.name} Week ${week} review` : `${league.name} weekend review` };
}
// Who moved since the last table saved before this weekend.
async function tableMovement(league, standings, from) {
  const rows = standings?.groups?.length === 1 ? standings.groups[0].rows || [] : [];
  const old = rows.length ? await loadSnapshotNear(league.id, Math.floor((Date.now() - from) / 864e5) + 1) : null;
  if (!old) return "## Table movement\n\nNo earlier table is saved yet, so there is nothing to compare.";
  const was = new Map(old.rows.map((r) => [r.team, r.pos]));
  const moved = rows.map((r) => ({ team: r.team, now: r.pos, was: was.get(r.team) })).filter((r) => r.was && r.was !== r.now).sort((a, b) => Math.abs(b.was - b.now) - Math.abs(a.was - a.now));
  return `## Table movement (since ${old.day})\n\n${moved.length ? moved.map((r) => `- ${r.team}: ${r.was} to ${r.now} (${r.now < r.was ? "up" : "down"} ${Math.abs(r.was - r.now)})`).join("\n") : "No club changed position."}`;
}

app.get("/admin/blog/review", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    if (!blogStatus.loaded) await loadPosts();
    const leagues = await reviewLeagues(d.board);
    const league = leagues.find((l) => String(l.id) === String(req.query.l || "")) || leagues[0];
    let card = null;
    if (league) {
      const { title, week } = await reviewInfo(league);
      const done = allPosts().find((p) => p.title === title);
      card = { id: String(league.id), title, week, slug: done?.slug || "" };
    }
    adminPage(res, reviewPage({ leagues, card, flash: flashOf(req) }), slipSummaries(d.upcoming));
  } catch (e) { console.error("Admin review:", e.message); res.status(500).send("Admin page error"); }
});

app.get("/admin/blog/feeds", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    const feeds = await getFeeds(req.query.refresh === "1");
    const q = String(req.query.q || "").trim().slice(0, 60), source = String(req.query.src || "");
    const sources = [...new Set(feeds.items.map((i) => i.source))];
    let items = feeds.items.filter((i) => !source || i.source === source);
    if (q) { const k = q.toLowerCase(); items = items.filter((i) => (i.title + " " + i.snippet).toLowerCase().includes(k)); }
    adminPage(res, blogFeedsPage({ items: items.slice(0, 60), errors: feeds.errors, sources, source, q, at: feeds.at, flash: flashOf(req) }), slipSummaries(d.upcoming));
  } catch (e) { console.error("Admin blog feeds:", e.message); res.status(500).send("Admin page error"); }
});

app.get("/admin/blog/edit", async (req, res) => {
  try {
    const d = await adminGate(req, res); if (!d) return;
    if (!blogStatus.loaded) await loadPosts();
    if (req.query.slug) {
      const post = getPost(String(req.query.slug));
      if (!post) return res.redirect(303, "/admin/blog?r=" + encodeURIComponent("That article was not found."));
      return editPageOf(res, d, { post: post.pending ? { ...post, ...post.pending } : post, isNew: false, flash: flashOf(req) });
    }
    const post = newPost();
    const reviewId = String(req.query.review || "");
    if (reviewId) {
      const league = (await reviewLeagues(d.board)).find((l) => String(l.id) === reviewId);
      if (!league) return res.redirect(303, "/admin/blog/review?r=" + encodeURIComponent("That league is not listed now. Pick one from the top."));
      const { title, standings, results, from, to } = await reviewInfo(league);
      const facts = reviewDraft({ league, from, to, standings, results });
      post.title = title;
      // Results and table go in the private notes only. The article itself is the writer's.
      post.notes = facts.error || `${facts.body.split("## Our take")[0].trim()}\n\n${await tableMovement(league, standings, from)}`;
      return editPageOf(res, d, { post, isNew: true, flash: "Title and banner are ready. Write your review. This weekend's results are in Research notes." });
    }
    const ideaId = String(req.query.idea || "");
    if (ideaId) {
      const g = await gatherIdeas(d.upcoming), idea = g.ideas.find((x) => x.id === ideaId);
      if (!idea) return res.redirect(303, "/admin/blog/ideas?r=" + encodeURIComponent("That idea has changed. Pick one from the list."));
      if (idea.kind === "improve") return res.redirect(303, `/admin/blog/edit?slug=${encodeURIComponent(idea.slug)}`);
      Object.assign(post, { title: idea.title, body: idea.outline, sources: idea.sources, notes: notesText(idea), matchPath: idea.matchPath, matchLabel: idea.matchLabel });
      return editPageOf(res, d, { post, isNew: true, flash: "Outline, sources and research notes are filled in. Replace every TODO with your own writing." });
    }
    const mid = String(req.query.match || "");
    const m = mid ? d.board.matches.find((x) => String(x.id) === mid) : null;
    if (m) {
      post.title = `${m.home.name} vs ${m.away.name}: match preview`;
      post.body = "";
      post.matchPath = matchPath(m);
      post.matchLabel = `${m.home.name} vs ${m.away.name}`;
    } else if (/^https:\/\//.test(String(req.query.src || ""))) {
      const name = String(req.query.name || "").slice(0, 60), h = String(req.query.h || "").slice(0, 160);
      post.sources = `${name ? name + ": " : ""}${h ? h + " " : ""}- ${String(req.query.src).slice(0, 400)}`.replace(/\s+/g, " ");
      post.body = "TODO: write what you think about this news in your own words. Say why it matters for the team and for the next match, and add what our numbers say.";
    }
    editPageOf(res, d, { post, isNew: true, flash: flashOf(req) || (req.query.h ? `Writing about: ${String(req.query.h).slice(0, 140)}` : "") });
  } catch (e) { console.error("Admin blog edit:", e.message); res.status(500).send("Admin page error"); }
});

app.post("/admin/blog/save", blogForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  try {
    const d = await adminData();
    const act = ["draft", "preview", "publish"].includes(req.body.act) ? req.body.act : "draft";
    let mt = splitMatch(req.body.match);
    const pasted = (String(req.body.matchlink || "").match(/\/match\/\d+\/[A-Za-z0-9-]*/) || [])[0];
    if (!mt.path && pasted) {
      const pid = (pasted.match(/\/match\/(\d+)\//) || [])[1];
      let pm = d.board.matches.find((x) => String(x.id) === pid);
      if (!pm) pm = await withTimeout(matchById(Number(pid)).catch(() => null), 3000, null);
      if (!pm) pm = await recoverMatch(pasted.split("/")[3] || "");
      if (pm && !(pm.home && pm.away && pm.league)) pm = null;
      const tm = /^(.{2,60}?)\s+vs\.?\s+(.{2,60}?)(?:\s*[:|\u2013\u2014-]|\s+(?:prediction|preview|odds|tip)\b|$)/i.exec(String(req.body.title || ""));
      mt = { path: pm ? matchPath(pm) : pasted, label: pm ? `${pm.home.name} vs ${pm.away.name} (${pm.league.name})` : tm ? `${tm[1].trim()} vs ${tm[2].trim()}` : pasted.split("/").pop().replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) };
    }
    const form = { slug: String(req.body.slug || ""), title: req.body.title, summary: req.body.summary, body: req.body.body, sources: req.body.sources, notes: req.body.notes, matchPath: mt.path, matchLabel: mt.label };
    if (act === "preview") {
      const cur = form.slug ? getPost(form.slug) : null;
      const post = { ...(cur || newPost()), title: String(form.title || ""), summary: String(form.summary || ""), body: String(form.body || ""), sources: String(form.sources || ""), notes: String(form.notes || ""), matchPath: mt.path };
      return editPageOf(res, d, { post, isNew: !cur, flash: "Preview only. Nothing is saved yet. Press Save draft or Publish to keep it.", preview: renderMarkdown(post.body) });
    }
    const { post, problems, pending } = await savePost(form, act);
    if (problems.length) return editPageOf(res, d, { post: pending ? { ...post, ...post.pending } : post, isNew: false, problems, flash: pending ? "Not published. Your edits are saved, and the live article is unchanged." : "Saved as a draft. It was not published." });
    res.redirect(303, `/admin/blog/edit?slug=${encodeURIComponent(post.slug)}&r=${encodeURIComponent(pending ? "Saved. The live article is unchanged until you press Publish." : act === "publish" ? "Published. It is live at /news/" + post.slug : "Draft saved.")}`);
  } catch (e) { res.redirect(303, "/admin/blog?r=" + encodeURIComponent(`Not saved: ${e.message}`)); }
});

app.post("/admin/blog/unpublish", blogForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  const ok = await unpublishPost(String(req.body.slug || ""));
  res.redirect(303, `/admin/blog?r=${encodeURIComponent(ok ? "Taken offline. It is a draft again." : "Article not found.")}`);
});
app.post("/admin/blog/delete", blogForm, async (req, res) => {
  if (!isAdmin(req)) return res.status(401).send("Please log in at /admin first.");
  if (req.body.sure !== "1") return res.redirect(303, `/admin/blog/edit?slug=${encodeURIComponent(String(req.body.slug || ""))}&r=${encodeURIComponent("Tick the box first if you really want to delete it.")}`);
  const ok = await deletePost(String(req.body.slug || ""));
  res.redirect(303, `/admin/blog?r=${encodeURIComponent(ok ? "Article deleted." : "Article not found.")}`);
});

app.get("/healthz", (req, res) => res.send("ok"));

// ---------- search-engine files ----------
// Share pages for X: /card/<id> carries the posted card as its picture, so a tweet with this link shows the card under it.
app.get(/^\/card\/([A-Za-z0-9-]+)\.png$/, async (req, res) => {
  try {
    const board = await getBoard().catch(() => null), c = await publicCard(req.params[0], (board && board.matches) || []);
    if (!c) return res.status(404).send("Not found");
    res.set({ "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex" }).type("png").send(c.png);
  } catch (e) { console.error("card png:", e.message); res.status(500).send("Card error"); }
});
app.get(/^\/card\/([A-Za-z0-9-]+)$/, async (req, res) => {
  try {
    const id = req.params[0], board = await getBoard().catch(() => null), c = await publicCard(id, (board && board.matches) || []);
    if (!c) return res.status(404).send("Card not found");
    const origin = SITE_URL || `${req.protocol}://${req.get("host")}`, img = `${origin}/card/${id}.png`, e = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
    const w = c.png.readUInt32BE(16), h = c.png.readUInt32BE(20);
    res.set({ "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex" }).type("html").send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(c.title)}</title><meta name="robots" content="noindex"><meta name="description" content="${e(c.desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="GoalDossier"><meta property="og:title" content="${e(c.title)}"><meta property="og:description" content="${e(c.desc)}"><meta property="og:url" content="${e(origin)}/card/${e(id)}"><meta property="og:image" content="${e(img)}"><meta property="og:image:width" content="${w}"><meta property="og:image:height" content="${h}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(c.title)}"><meta name="twitter:description" content="${e(c.desc)}"><meta name="twitter:image" content="${e(img)}">
<style>body{margin:0;background:#16120c;color:#efe3c0;font:16px system-ui,sans-serif;display:grid;justify-items:center;gap:18px;padding:20px}img{width:100%;max-width:520px;height:auto;border-radius:10px}a{color:#16120c;background:#d8b467;padding:12px 20px;border-radius:10px;font-weight:700;text-decoration:none}</style></head><body><img src="${e(img)}" alt="${e(c.title)}"><a href="${e(origin)}/build-slip">Build your own slip</a></body></html>`);
  } catch (e2) { console.error("card page:", e2.message); res.status(500).send("Card error"); }
});
app.get("/robots.txt", (req, res) => {
  const origin = SITE_URL || `${req.protocol}://${req.get("host")}`;
  res.type("text/plain").send(DEMO
    ? "User-agent: *\nDisallow: /\n"
    : `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /odds-api/\nDisallow: /admin\nDisallow: /favourites\n\nSitemap: ${origin}/sitemap.xml\n`);
});

// ads.txt: tells ad buyers which publisher account may sell this site's ad space. Only served once ADSENSE_CLIENT is set.
app.get("/ads.txt", (req, res) => {
  if (!ADSENSE) return res.status(404).type("text/plain").send(process.env.ADSENSE_CLIENT ? "ADSENSE_CLIENT is set but the value is not a valid ca-pub ID (ca-pub- then 10 to 20 digits)." : "ADSENSE_CLIENT is not set on this running service.");
  res.set("Cache-Control", "public, max-age=3600").type("text/plain").send(`google.com, ${ADSENSE.replace("ca-", "")}, DIRECT, f08c47fec0942fa0\n`);
});

app.use("/tools", express.static(path.join(__dirname, "tools"), { maxAge: "1d" }));
app.get("/odds-converter", (req, res) => res.sendFile(path.join(__dirname, "tools", "odds-converter.html")));
app.get("/sitemap.xml", async (req, res) => {
  const origin = SITE_URL || `${req.protocol}://${req.get("host")}`;
  const board = await getBoard();
  const today = todayKey();
  const urls = [
    ["/", 1.0], ["/build-slip", 0.9], ["/football-predictions-today", 0.9], ["/football-predictions-tomorrow", 0.9], ["/tonight-football-predictions", 0.9], ["/midnight-football-predictions", 0.9], ["/3pm-kickoff-predictions", 0.9], ["/early-kick-offs", 0.9], ["/double-chance-over-1-5-goals", 0.8], ["/multi-goals-2-4-goals", 0.8], ["/win-either-half", 0.8], ["/corners-predictions", 0.8], ["/glossary", 0.6], ["/draw-no-bet-predictions", 0.8], ["/accumulator-calculator", 0.8], ["/predictions", 0.8],
    ...CATEGORIES.filter((c) => c.kind === "acca" || c.kind === "acca-hub" || rankPicks(c.slug, board.matches.filter((m) => !m.res || m.res.state === "pre")).length >= 3).map((c) => [`/predictions/${c.slug}`, 0.8]),
    ["/predictions/weekend-match-predictions", 0.9],
    ["/leagues", 0.7], ["/results", 0.5], ["/results/archive", 0.5], ["/track-record", 0.6], ["/odds-converter", 0.6], ["/advertise", 0.3],
    ...Object.keys(PAGES).map((s) => [`/${s}`, 0.3]),
    ...shownLeagues().map((l) => [leaguePath(l), 0.6]),
    ["/teams", 0.6], ["/african-football-predictions", 0.7],
    ...TEAMS.filter((t) => V.teamMatches(board.matches, t).length >= 2 || hasTeamInfo(getTeamInfo(t.slug))).map((t) => [`/team/${t.slug}`, 0.6]),
      ["/the-know-how", 0.8], ...loadGuides().map((g) => [`/the-know-how/${g.slug}`, 0.7]),
      ...(publishedPosts().length ? [["/news", 0.8, String(publishedPosts()[0].updatedAt).slice(0, 10)], ...publishedPosts().map((x) => [`/news/${x.slug}`, 0.7, String(x.updatedAt).slice(0, 10)])] : []),
    ...board.matches.filter((m) => m.prediction && m.odds?.home_win && m.res?.state !== "live").slice(0, 400).map((m) => [matchPath(m), 0.5, dayKey(m.ts)])
  ];
  const day = today;
  const steady = new Set(["/advertise", "/teams", ...Object.keys(PAGES).map((s) => `/${s}`)]); // fixed writing: no made-up update date
  res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([p, pr, lm]) => `<url><loc>${origin}${p}</loc>${steady.has(p) ? "" : `<lastmod>${lm || day}</lastmod>`}<priority>${pr}</priority></url>`).join("\n")}\n</urlset>`);
});

// ---------- brand assets, install manifest, AI-readable summary ----------
app.use("/assets", express.static(path.join(__dirname, "assets"), { maxAge: "30d", immutable: false }));

app.get("/site.webmanifest", (req, res) => {
  res.type("application/manifest+json").set("Cache-Control", "public, max-age=86400").send(JSON.stringify({
    name: "GoalDossier",
    short_name: "GoalDossier",
    description: "Football predictions, odds, live scores and results.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0a1020",
    theme_color: "#0a1020",
    icons: [
      { src: "/assets/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/assets/icon-512.png", sizes: "512x512", type: "image/png" }
    ]
  }, null, 2));
});

app.get("/llms.txt", (req, res, next) => {
  if (DEMO) return next();
  const origin = SITE_URL || `${req.protocol}://${req.get("host")}`;
  res.type("text/plain").set("Cache-Control", "public, max-age=86400").send([
    "# GoalDossier",
    "",
    "> Free football predictions for today and tomorrow. Each match shows the bookmaker-consensus odds, a model win probability and a pick where the numbers are strong enough. Live scores and final results are published as they happen.",
    "",
    "GoalDossier is an information site. It does not take bets and does not guarantee any result. Odds are a single market consensus price, not a bookmaker-by-bookmaker comparison.",
    "",
    "## Main pages",
    `- [Predictions today](${origin}/football-predictions-today): today's matches with odds and picks`,
    `- [Predictions tomorrow](${origin}/football-predictions-tomorrow): tomorrow's matches`,
    `- [Predictions by bet type](${origin}/predictions): 1X2, over/under, both teams to score, double chance and accumulators`,
    `- [Leagues](${origin}/leagues): every league with fixtures, standings and recent results`,
    `- [Live scores](${origin}/live): matches in play`,
    `- [Results](${origin}/results): latest final scores`,
    "",
    "## Policies",
    `- [How predictions work](${origin}/how-it-works)`,
    `- [Terms of use](${origin}/terms)`,
    `- [Privacy policy](${origin}/privacy)`,
    `- [Responsible gambling](${origin}/responsible-gambling)`,
    "",
    "Sitemap: " + `${origin}/sitemap.xml`
  ].join("\n") + "\n");
});

// ---------- the two browser files ----------
const sendAsset = (file, type) => (req, res) => {
  res.type(type).set("Cache-Control", req.query.v ? "public, max-age=31536000, immutable" : "public, max-age=300");
  res.sendFile(file, { root: __dirname });
};
app.get("/styles.css", sendAsset("styles.css", "text/css"));
app.get("/v9.css", sendAsset("v9.css", "text/css"));
app.get("/gd-client.js", sendAsset("gd-client.js", "application/javascript"));
app.get("/app.js", sendAsset("app.js", "application/javascript"));
app.get("/festive.js", sendAsset("festive.js", "application/javascript"));
app.get("/scout.js", sendAsset("scout.js", "application/javascript"));
app.get("/case.css", sendAsset("case.css", "text/css"));
app.get("/slip.js", sendAsset("slip.js", "application/javascript"));
// slip.js imports this file by its plain name, so it must always be re-checked (a stale copy would break the Case Room for a few minutes after an update).
app.get("/slip-engine.js", (req, res) => { res.type("application/javascript").set("Cache-Control", "no-cache"); res.sendFile("slip-engine.js", { root: __dirname }); });
app.get("/editor.js", (req, res) => { res.type("application/javascript").set("Cache-Control", "no-cache"); res.sendFile("editor.js", { root: __dirname }); });
app.get("/league-country.js", (req, res) => { res.type("application/javascript").set("Cache-Control", "no-cache"); res.sendFile("league-country.js", { root: __dirname }); });

// Data for the AI slip builder: upcoming matches with their prices and model chances. No keys, no personal data.
const SLIP_ODDS = ["home_win", "draw", "away_win", "over_15_goals", "over_25_goals", "under_25_goals", "over_35_goals", "under_35_goals", "btts_yes", "btts_no"];
const SLIP_PRED = ["home_win_pct", "draw_pct", "away_win_pct", "over_15_pct", "over_25_pct", "over_35_pct", "btts_yes_pct"];
const keep = (obj, keys) => Object.fromEntries(keys.filter((k) => obj && obj[k] !== undefined && obj[k] !== null).map((k) => [k, obj[k]]));
const slipMatchesOf = (board) => {
  const today = todayKey(), tomorrow = addDays(today, 1);
  return board.matches
    .filter((m) => m.odds && m.prediction && (!m.res || m.res.state === "pre") && m.ts - Date.now() > 15 * 60 * 1000 && [today, tomorrow].includes(dayKeyOf(m.ts)))
    .map((m) => ({ id: m.id, lg: m.league?.name || "", h: m.home.name, a: m.away.name, t: m.kickoff || new Date(m.ts).toISOString(), d: dayKeyOf(m.ts), o: keep(m.odds, SLIP_ODDS), p: keep(m.prediction, SLIP_PRED) }));
};
// Calendar: our saved picks for one month, won out of settled, per day.
app.get("/api/month", async (req, res) => {
  try {
    const today = todayKey();
    const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.m) ? req.query.m : today.slice(0, 7);
    const [y, mo] = m.split("-").map(Number);
    const count = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const picks = await picksBetween(Date.UTC(y, mo - 1, 1) - 864e5, Date.UTC(y, mo, 1) + 864e5);
    const days = Array.from({ length: count }, (_, i) => {
      const key = `${m}-${String(i + 1).padStart(2, "0")}`;
      const list = picks.filter((p) => dayKey(p.ts) === key && (p.result === "won" || p.result === "lost"));
      return { key, total: list.length, won: list.filter((p) => p.result === "won").length };
    });
    const title = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    res.set("Cache-Control", "public, max-age=300").json({ title, offset: (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7, days });
  } catch { res.status(503).json({}); }
});
// Form: each side's last four stored results.
app.get("/api/form", async (req, res) => {
  try {
    const board = await getBoard();
    const match = board.matches.find((x) => String(x.id) === String(req.query.mid));
    if (!match) return res.status(404).json({});
    const all = await withTimeout(allFinished(), 5000, []);
    const norm = (n) => String(n || "").toLowerCase().replace(/\b(fc|cf)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const side = (name) => ({ name, rows: all.filter((x) => norm(x.home.name) === norm(name) || norm(x.away.name) === norm(name)).slice(-5).reverse().map((x) => {
      const home = norm(x.home.name) === norm(name);
      const f = home ? x.score.home : x.score.away, a = home ? x.score.away : x.score.home;
      return { r: f > a ? "W" : f < a ? "L" : "D", vs: home ? x.away.name : x.home.name, f, a };
    }) });
    const h2h = (await withTimeout(meetingsFor(match.home.name, match.away.name, match.ts, 3).catch(() => []), 4000, [])).map((x) => ({ d: dayKey(x.ts), t: `${x.home.name} ${x.score.home}-${x.score.away} ${x.away.name}` }));
    res.set("Cache-Control", "public, max-age=600").json({ home: side(match.home.name), away: side(match.away.name), h2h });
  } catch { res.status(503).json({}); }
});
// Votes are held in memory, so they start again when the server restarts.
const votes = new Map();
app.post("/api/vote", express.json({ limit: "1kb" }), async (req, res) => {
  try {
    const { mid, side } = req.body || {};
    const match = (await getBoard()).matches.find((x) => x.id === Number(mid));
    if (!match || !["h", "d", "a"].includes(side) || match.ts <= Date.now()) return res.status(400).json({});
    const v = votes.get(match.id) || { h: 0, d: 0, a: 0, who: new Map() };
    const old = v.who.get(req.ip);
    if (old) v[old]--;
    v[side]++; v.who.set(req.ip, side); votes.set(match.id, v);
    res.json({ h: v.h, d: v.d, a: v.a });
  } catch { res.status(503).json({}); }
});
// One past day for the home page calendar: final scores, plus the pick we saved before kick-off.
app.get("/api/day", async (req, res) => {
  try {
    const d = String(req.query.d || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return res.status(400).json({});
    const picks = (await picksBetween(keyToTs(d) - 2 * 864e5, keyToTs(d) + 2 * 864e5)).filter((p) => dayKey(p.ts) === d);
    const stored = await withTimeout(loadFinishedOnDay(d).catch(() => []), 6000, []);
    const byId = new Map(picks.map((p) => [p.id, p]));
    const list = stored.filter((m) => m && m.home && m.away).map((m) => {
      const p = byId.get(Number(m.id)); byId.delete(Number(m.id));
      return { lg: m.league?.name || "", home: m.home.name, away: m.away.name, h: m.score?.home ?? p?.h ?? null, a: m.score?.away ?? p?.a ?? null, pick: p?.label || "", result: p?.result || "" };
    });
    for (const p of byId.values()) list.push({ lg: p.league, home: p.home, away: p.away, h: p.h, a: p.a, pick: p.label, result: p.result || "" });
    res.set("Cache-Control", "public, max-age=300").json({ list });
  } catch { res.status(503).json({}); }
});
// Save picks and settle them every 15 minutes, so a day is recorded even with no visitors.
setInterval(async () => {
  try {
    const [board, live, done] = await Promise.all([getBoard(), withTimeout(getLive(), 4000, { matches: [] }), withTimeout(getResults(), 4000, { results: [] })]);
    const results = [...(done.results || []), ...(await finalScoresFor(board.matches, live.matches, done.results))];
    const matches = annotate(board.matches, live.matches, results);
    rememberFinished(matches);
    await logPicks(matches); await settleFinished(matches);
  } catch (e) { console.error("Pick timer:", e.message); }
}, 15 * 60 * 1000).unref();
app.get("/api/slip-data", async (req, res, next) => {
  try {
    const board = await getBoard();
    const today = todayKey(), tomorrow = addDays(today, 1);
    const matches = slipMatchesOf(board);
    res.set("Cache-Control", "public, max-age=120").json({ today, tomorrow, demo: !!DEMO, updatedAt: board.updatedAt, matches });
  } catch (e) { next(e); }
});
// Final scores for saved cases (the Archive tab marks picks won or lost from these). ids = comma-separated match ids.
app.get("/api/slip-scores", async (req, res) => {
  try {
    const want = new Set(String(req.query.ids || "").split(",").map((x) => Number(x)).filter((x) => Number.isFinite(x)).slice(0, 80));
    const [board0, live, done0] = await Promise.all([getBoard(), withTimeout(getLive(), 4000, { matches: [] }), withTimeout(getResults(), 4000, { results: [] })]);
    const results = [...(done0.results || []), ...(await finalScoresFor(board0.matches, live.matches, done0.results))];
    const map = scoreMap(annotate(board0.matches, live.matches, results));
    for (const r of results) {
      if (map[r.id]) continue;
      const x = annotate([r], [], [r])[0].res;
      if (x && x.state === "ft") map[r.id] = ["ft", x.h, x.a, "FT"];
    }
    const out = {};
    for (const id of want) if (map[id]) out[id] = map[id];
    res.set("Cache-Control", "no-store").json({ scores: out, at: new Date().toISOString() });
  } catch (e) { res.status(200).set("Cache-Control", "no-store").json({ scores: {}, error: true }); }
});
app.get("/build-slip", route(({ ctx }) => V.slipPage(ctx), { maxAge: 300 }));

// anything else
const INDEXNOW_KEY = (process.env.INDEXNOW_KEY || "3f9c1a7e5b2d4f8a9c6e0b1d2f3a4b5c").replace(/[^a-z0-9-]/gi, "").slice(0, 128);
app.get(`/${INDEXNOW_KEY}.txt`, (req, res) => res.type("text/plain").send(INDEXNOW_KEY));
app.use(route(() => null));


// IndexNow: tells Bing, Yandex and others when pages change, so they are found sooner. The key is public by design.
async function pingIndexNow() {
  if (DEMO || !SITE_URL) return;
  try {
    const host = new URL(SITE_URL).host;
    const board = await getBoard();
    const today = todayKey(), tomorrow = addDays(today, 1);
    const urls = [
      `${SITE_URL}/`, `${SITE_URL}/football-predictions-today`, `${SITE_URL}/football-predictions-tomorrow`,
      `${SITE_URL}/predictions/weekend-match-predictions`,
      ...CATEGORIES.filter((c) => c.kind !== "acca" && c.kind !== "acca-hub").map((c) => `${SITE_URL}/predictions/${c.slug}`),
      ...TEAMS.map((t) => `${SITE_URL}/team/${t.slug}`),
      ...board.matches.filter((m) => m.prediction && [today, tomorrow].includes(dayKeyOf(m.ts))).slice(0, 200).map((m) => `${SITE_URL}${matchPath(m)}`)
    ];
    const r = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`, urlList: urls.slice(0, 10000) })
    });
    status.indexnow = { at: new Date().toISOString(), sent: urls.length, http: r.status };
  } catch (err) { status.indexnow = { at: new Date().toISOString(), error: err.message }; }
}
setInterval(pingIndexNow, 60 * 60 * 1000).unref();

if (!DEMO) startCornerSync({ save: saveCornerStats, load: loadCornerStats });
app.listen(PORT, () => {
  console.log(`GoalDossier running on port ${PORT}`);
  console.log(DEMO ? "ODDS_API_KEY_SPORTY is not set: showing DEMO data (and hiding from Google)." : `Using odds-api at ${API_BASE}`);
  if (oddsApi) oddsApi.startJobs();
  // Club facts: load the saved copy now, look up anything missing 90 s later, then check once a day.
  loadTeamInfo().then(() => setTimeout(() => refreshTeamInfo(TEAMS), 90 * 1000).unref?.());
  setInterval(() => refreshTeamInfo(TEAMS), 24 * 3600 * 1000).unref?.();
  startBoardLoop();
  setTimeout(pingIndexNow, 90 * 1000).unref();
  startStoreJanitor();
  loadAccas();
  // Every 3 minutes, even with no visitors: save picks before kick-off and settle finished matches.
  const tick = async () => {
    try {
      const [b0, live, done] = await Promise.all([getBoard(), getLive(), getResults()]);
      // The results list only holds the latest 100 finished games. For a game that kicked off 100+ minutes ago and is still
      // without a score, ask odds-api for it directly (the website pages already do this; the Telegram posts must too).
      const { lookup, extra } = await watchLookup(b0.matches);
      const results = [...(done.results || []), ...(lookup.length ? await finalScoresFor(lookup, live.matches, done.results) : [])];
      const matches = annotate(b0.matches, live.matches, results);
      const tgMatches = [...matches, ...annotate(extra, live.matches, results)];
      rememberFinished(matches);
      setAccaContext({ matches, scoresFor: (m) => annotate([m], live.matches, results)[0] });
      const upcoming = matches.filter((m) => !m.res || m.res.state === "pre");
      for (const c of CATEGORIES) if (c.kind === "acca") resolveAcca(c, upcoming);
      await logPicks(matches);
      await settleFinished(matches);
      await tgTick(tgMatches, upcoming, tgBuild);
      try { if (await ideasDue()) { const g = await gatherIdeas(upcoming); await dmIdeas(ideasDigest(g.ideas, SITE_URL || "https://goaldossier.com")); } } catch (e) { console.error("Ideas message:", e.message); }
    } catch (e) { console.error("Background tick:", e.message); }
  };
  setTimeout(tick, 15 * 1000);
  setInterval(tick, 3 * 60 * 1000).unref?.();
});

// Automatic articles (weekly reviews, misses, previews, streaks, monthly report). Needs GEMINI_API_KEY.
import { startStories, runStories, testStory, autoStatus } from "./stories.js";
startStories();
