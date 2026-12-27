// banner.js - draws the GoalDossier News banner for every article: one recognisable brand look, no player or team photos.
// Navy background, gold pitch lines, the ball mark and wordmark, a tag chip and either the two teams (match previews) or the title. No author name.
// Drawn on the server as a PNG (1200 x 630, the size social sites use), so it also works as the share picture.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const reg = (f, name) => { try { GlobalFonts.registerFromPath(path.join(dir, f), name); } catch { /* falls back to a system font */ } };
reg("Inter-Regular.otf", "GDSans"); reg("Inter-SemiBold.otf", "GDSans"); reg("Inter-Bold.otf", "GDSans");
const SANS = '"GDSans", Arial, sans-serif';

const NAVY = "#0a1020", NAVY2 = "#121c32", GOLD = "#d8b467", IVORY = "#eeeae0", MUTE = "#98a2b8";

// The small label above the title.
export function bannerTag(post) {
  const auto = autoArt(post);
  if (auto) return { review: "THE WEEKEND", shock: "WHERE WE GOT IT WRONG", preview: "WORTH WATCHING", streak: "THE RUN", report: "REPORT CARD" }[auto.kind] || "ANALYSIS";
  if (post.matchPath) return "MATCH PREVIEW";
  if (/\breview\b/i.test(post.title || "")) return "REVIEW";
  if (/\b(guide|explained|explainer|how to|what is|what are|why)\b/i.test(post.title || "")) return "EXPLAINER";
  return "ANALYSIS";
}


// Automatic articles keep their banner data in the post's private notes.
export function autoArt(post) {
  const m = String(post?.notes || "").match(/^gd-auto:(\{.*\})/);
  try { const d = m && JSON.parse(m[1]); return d?.art ? { ...d.art, kind: d.kind } : null; } catch { return null; }
}
function fit(x, text, max, size, weight = "bold") { for (; size > 18; size -= 2) { x.font = `${weight} ${size}px ${SANS}`; if (x.measureText(text).width <= max) break; } return text; }
function say(x, text, px, py, { size = 30, color = IVORY, align = "left", max = 1000, weight = "bold" } = {}) {
  x.textAlign = align; x.fillStyle = color; x.fillText(fit(x, String(text), max, size, weight), px, py); x.textAlign = "left";
}
// One layout per kind of article, drawn from that article's own numbers. Drawing area: y 130 to 530.
function drawAuto(x, a) {
  if (a.kind === "review") {
    say(x, a.league, 72, 168, { size: 46, color: GOLD });
    const rows = a.scores.slice(0, 10), col = Math.ceil(rows.length / 2);
    rows.forEach((s, i) => {
      const left = i < col ? 72 : 624, y = 226 + (i % col) * 52;
      say(x, s.home, left + 205, y, { size: 26, align: "right", max: 205 });
      say(x, `${s.h} - ${s.a}`, left + 252, y, { size: 30, color: GOLD, align: "center" });
      say(x, s.away, left + 299, y, { size: 26, max: 205 });
    });
    (a.moved || []).forEach((m, i) => {
      const px = 72 + i * 264, up = m.d > 0;
      x.fillStyle = up ? "#5fbf8a" : "#e0707a"; x.beginPath();
      x.moveTo(px, up ? 516 : 498); x.lineTo(px + 20, up ? 516 : 498); x.lineTo(px + 10, up ? 498 : 516); x.closePath(); x.fill();
      say(x, `${m.team} ${Math.abs(m.d)}`, px + 30, 515, { size: 22, max: 220 });
    });
  } else if (a.kind === "shock") {
    say(x, `${a.h} - ${a.a}`, 600, 320, { size: 170, color: GOLD, align: "center" });
    say(x, a.home, 330, 400, { size: 44, align: "center", max: 480 });
    say(x, a.away, 870, 400, { size: 44, align: "center", max: 480 });
    say(x, `We had "${a.label}" at ${a.pct}%`, 600, 500, { size: 36, color: MUTE, align: "center" });
  } else if (a.kind === "streak") {
    say(x, a.team, 72, 230, { size: 64, max: 1050 });
    say(x, a.type === "ended" ? `${a.n}-match unbeaten run over` : a.type === "losing" ? `${a.n} straight defeats` : `${a.n} matches unbeaten`, 72, 300, { size: 40, color: GOLD });
    a.form.forEach((r, i) => {
      const px = 112 + i * 108;
      x.fillStyle = r === "W" ? "#5fbf8a" : r === "D" ? MUTE : "#e0707a"; x.beginPath(); x.arc(px, 420, 42, 0, Math.PI * 2); x.fill();
      say(x, r, px, 434, { size: 40, color: NAVY, align: "center" });
    });
  } else if (a.kind === "report") {
    say(x, `${a.rate}%`, 600, 340, { size: 200, color: GOLD, align: "center" });
    say(x, `${a.won} of ${a.total} picks won`, 600, 430, { size: 44, align: "center" });
    say(x, a.month, 600, 500, { size: 34, color: MUTE, align: "center" });
  } else {
    a.games.forEach((g, i) => {
      const y = 236 + i * 110;
      say(x, `${g.home}  v  ${g.away}`, 72, y, { size: 44, max: 880 });
      say(x, `${g.pct}%`, 1128, y, { size: 44, color: GOLD, align: "right" });
      x.fillStyle = "rgba(216,180,103,0.3)"; x.fillRect(72, y + 24, 1056, 2);
    });
  }
}

// ---- match art: team names, crests, league and kickoff for match previews ----
const logoCache = new Map();
async function loadLogo(url) {
  if (!url) return null;
  if (logoCache.has(url)) return logoCache.get(url);
  let img = null;
  try {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 4000);
    const r = await fetch(url, { signal: ac.signal, headers: { "user-agent": "GoalDossier-banner" } }); clearTimeout(t);
    if (r.ok) img = await loadImage(Buffer.from(await r.arrayBuffer()));
  } catch { img = null; }
  if (logoCache.size > 200) logoCache.delete(logoCache.keys().next().value);
  logoCache.set(url, img);
  return img;
}
// m is a match from the board: { home:{name,logo}, away:{name,logo}, league:{name} }. whenText is the kickoff text.
export async function matchArt(m, whenText = "") {
  const [hi, ai] = await Promise.all([loadLogo(m.home && m.home.logo), loadLogo(m.away && m.away.logo)]);
  return { home: { name: m.home.name, img: hi }, away: { name: m.away.name, img: ai }, league: (m.league && m.league.name) || "", when: whenText };
}
// Fallback when the match is no longer on the board: read the two team names from the saved label.
export function labelArt(label) {
  const t = String(label || "").replace(/\s*(prediction|match preview)\s*$/i, "").replace(/:\s*match preview$/i, "").trim();
  const p = t.split(/\s+vs\.?\s+/i);
  return p.length === 2 && p[0] && p[1] ? { home: { name: p[0].trim(), img: null }, away: { name: p[1].trim(), img: null }, league: "", when: "" } : null;
}
// League review art: the league name and its logo (initials if the logo cannot be loaded).
export async function leagueArt(league) {
  const url = league.logo || (league.id != null ? `https://sports.bzzoiro.com/img/league/${league.id}/` : null);
  return { league: league.name, emblem: await loadLogo(url) };
}
const initials = (n) => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
function crest(x, img, name, cx, cy, r, ring = false) {
  x.save();
  if (ring) { x.beginPath(); x.arc(cx, cy, r + 10, 0, Math.PI * 2); x.fillStyle = NAVY; x.fill(); }
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = img ? "#f4efe4" : GOLD; x.fill();
  x.lineWidth = 4; x.strokeStyle = GOLD; x.stroke();
  if (img) {
    const box = r * 1.35, k = Math.min(box / img.width, box / img.height);
    x.drawImage(img, cx - img.width * k / 2, cy - img.height * k / 2, img.width * k, img.height * k);
  } else {
    x.fillStyle = NAVY; x.font = `bold ${Math.round(r * 0.8)}px ${SANS}`; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(initials(name), cx, cy + 2); x.textAlign = "left"; x.textBaseline = "alphabetic";
  }
  x.restore();
}
function fitName(x, text, maxW) { for (let s = 76; s >= 36; s -= 4) { x.font = `bold ${s}px ${SANS}`; if (x.measureText(text).width <= maxW) return s; } return 36; }

const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

function ball(x, cx, cy, size) {
  const k = size / 64;
  x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(k, k);
  x.fillStyle = NAVY; x.beginPath(); x.roundRect(0, 0, 64, 64, 16); x.fill();
  x.fillStyle = "#f4efe4"; x.strokeStyle = GOLD; x.lineWidth = 2; x.beginPath(); x.arc(32, 32, 18, 0, Math.PI * 2); x.fill(); x.stroke();
  x.strokeStyle = NAVY; x.lineWidth = 2.2; x.lineCap = "round";
  for (const [a, b, c, d] of [[32, 25, 32, 14], [38.66, 29.84, 49.12, 26.44], [36.12, 37.66, 42.58, 46.56], [27.88, 37.66, 21.42, 46.56], [25.34, 29.84, 14.88, 26.44]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
  x.fillStyle = NAVY; x.beginPath(); x.moveTo(32, 25); x.lineTo(38.66, 29.84); x.lineTo(36.12, 37.66); x.lineTo(27.88, 37.66); x.lineTo(25.34, 29.84); x.closePath(); x.fill();
  x.restore();
}

// Breaks the title into at most `max` lines that fit `width`. Returns null if it does not fit.
function wrap(x, text, width, max) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = []; let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (x.measureText(t).width <= width) cur = t;
    else { if (!cur) return null; lines.push(cur); cur = w; if (x.measureText(cur).width > width) return null; }
  }
  if (cur) lines.push(cur);
  return lines.length <= max ? lines : null;
}

export function renderBanner({ title, tag, slug, art = null, width = 1200 }) {
  const W = 1200, H = 630, out = Math.min(1200, Math.max(300, Math.round(Number(width) || 1200)));
  const cv = createCanvas(out, Math.round(out * H / W)), x = cv.getContext("2d");
  x.scale(out / W, out / W);
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, NAVY2); g.addColorStop(1, NAVY); x.fillStyle = g; x.fillRect(0, 0, W, H);

  // pitch lines, in a place that depends on the article so the banners are alike but not identical
  const v = hash(slug || title) % 3, cx = [1020, 960, 1070][v], cy = [300, 360, 250][v];
  x.strokeStyle = "rgba(216,180,103,0.13)"; x.lineWidth = 4;
  x.beginPath(); x.arc(cx, cy, 190, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(cx, cy, 8, 0, Math.PI * 2); x.fillStyle = "rgba(216,180,103,0.18)"; x.fill();
  x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, H); x.stroke();
  x.strokeRect(cx + 250, cy - 170, 240, 340);
  // gold edge on the left
  x.fillStyle = GOLD; x.fillRect(0, 0, 14, H);

  // brand row
  ball(x, 104, 82, 64);
  x.textBaseline = "alphabetic"; x.font = `bold 38px ${SANS}`;
  x.fillStyle = IVORY; x.fillText("Goal", 150, 96);
  const gw = x.measureText("Goal").width; x.fillStyle = GOLD; x.fillText("Dossier", 150 + gw, 96);

  // tag chip
  const label = String(tag || "FOOTBALL NEWS").toUpperCase();
  x.font = `bold 22px ${SANS}`;
  const tw = x.measureText(label).width + 40;
  const two = !!(art?.home || art?.kind);
  const cxp = two ? 1128 - tw : 72, cyp = two ? 60 : 150;
  x.fillStyle = GOLD; x.beginPath(); x.roundRect(cxp, cyp, tw, 44, 22); x.fill();
  x.fillStyle = NAVY; x.fillText(label, cxp + 20, cyp + 31);

  if (art?.kind) drawAuto(x, art);
  else if (two) {
    // two big badges at the top, the second one overlapping the first, then the names underneath
    const r = 118, cy2 = 262, gap = 78;
    crest(x, art.home.img, art.home.name, 600 - gap, cy2, r);
    crest(x, art.away.img, art.away.name, 600 + gap, cy2, r, true);
    x.textAlign = "center";
    const vsW = 70, hn = art.home.name, an = art.away.name;
    let sz = 62; for (; sz >= 40; sz -= 2) { x.font = `bold ${sz}px ${SANS}`; if (x.measureText(hn).width + x.measureText(an).width + vsW <= 1056) break; }
    if (sz >= 40) {
      x.font = `bold ${sz}px ${SANS}`; const hw = x.measureText(hn).width, aw = x.measureText(an).width, left = 600 - (hw + aw + vsW) / 2;
      x.textAlign = "left"; x.fillStyle = IVORY; x.fillText(hn, left, 462);
      x.fillStyle = GOLD; x.font = `bold 28px ${SANS}`; x.fillText("VS", left + hw + 20, 462);
      x.fillStyle = IVORY; x.font = `bold ${sz}px ${SANS}`; x.fillText(an, left + hw + vsW, 462);
    } else {
      const s2 = Math.min(fitName(x, hn, 1056), fitName(x, an, 1056), 50); x.font = `bold ${s2}px ${SANS}`; x.fillStyle = IVORY;
      x.fillText(hn, 600, 440); x.fillStyle = GOLD; x.font = `bold 24px ${SANS}`; x.fillText("VS", 600, 472); x.fillStyle = IVORY; x.font = `bold ${s2}px ${SANS}`; x.fillText(an, 600, 516);
    }
    const info = [art.league, art.when].filter(Boolean).join("  ·  ");
    if (info) { x.fillStyle = MUTE; x.font = `600 26px ${SANS}`; x.textAlign = "center"; x.fillText(info, 600, sz >= 40 ? 512 : 538); }
    x.textAlign = "left";
  } else {
    // league review: the league logo sits to the right of the title
    if (art) crest(x, art.emblem, art.league, 1000, 320, 118);
    const maxW = art ? 750 : 880;
    // title: biggest size that fits in at most 3 lines (4 at the smallest size)
    let lines = null, size = 66;
    for (const [s, max] of [[66, 3], [58, 3], [50, 3], [44, 4], [38, 4]]) { x.font = `bold ${s}px ${SANS}`; lines = wrap(x, title, maxW, max); size = s; if (lines) break; }
    if (!lines) { x.font = `bold 38px ${SANS}`; lines = wrap(x, String(title).slice(0, 110) + "…", 880, 4) || [String(title).slice(0, 40)]; size = 38; }
    x.fillStyle = IVORY; x.font = `bold ${size}px ${SANS}`;
    lines.forEach((l, i) => x.fillText(l, 72, 292 + i * Math.round(size * 1.2)));
  }

  // footer (no author name)
  x.fillStyle = "rgba(216,180,103,0.55)"; x.fillRect(72, 548, 1056, 2);
  x.fillStyle = GOLD; x.font = `600 26px ${SANS}`; x.textAlign = "right"; x.fillText("goaldossier.com", 1128, 596); x.textAlign = "left";
  return cv.toBuffer("image/png");
}

// Small in-memory cache: the same article banner is only drawn once per size.
const cache = new Map();
export function bannerPng(post, width = 1200, art = null) {
  const w = Number(width) >= 900 ? 1200 : 600;
  const key = `v3|${post.slug}|${post.title}|${bannerTag(post)}|${w}|${art?.kind ? JSON.stringify(art) : art && !art.home ? `L${art.league}${art.emblem ? 1 : 0}` : art ? art.home.name + art.away.name + art.league + art.when + (art.home.img ? 1 : 0) + (art.away.img ? 1 : 0) : ""}`;
  if (!cache.has(key)) {
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    cache.set(key, renderBanner({ title: post.title, tag: bannerTag(post), slug: post.slug, art, width: w }));
  }
  return cache.get(key);
}
