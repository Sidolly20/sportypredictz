// knowHow.js - "The Know-How": football analytics and betting guides, written as Markdown files in ./knowhow.
// Each file starts with a small front-matter block (title, desc, pillar, order). The site builds the listing
// at /the-know-how and one page per guide at /the-know-how/<slug>. Nothing here calls any data source.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "knowhow");
const PILLARS = {
  "core-markets": "Core betting markets",
  "analytics": "Football analytics and stats",
  "competition": "Competition and table mechanics",
  "bankroll": "Bankroll and risk management",
  "more-markets": "Player, live and bet-builder markets"
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Inline Markdown: links, bold, italics and code. Input is escaped first, so the text can't inject HTML.
function inline(text) {
  let s = esc(text);
  s = s.replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, (_, t, href) => `<a href="${href}">${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return s;
}

// Block Markdown: headings (## and ###), paragraphs, bullet lists, tables and block quotes.
export function markdownToHtml(md) {
  const lines = md.replace(/\r/g, "").split("\n");
  const out = [];
  let para = [], list = null, table = null;
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join("")}</ul>`); list = null; } };
  const flushTable = () => {
    if (!table) return;
    const [head, , ...rows] = table;
    const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    out.push(`<table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    table = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); flushTable(); continue; }
    if (line.startsWith("|")) { flushPara(); flushList(); (table ||= []).push(line); continue; }
    flushTable();
    if (line.startsWith("### ")) { flushPara(); flushList(); out.push(`<h3>${inline(line.slice(4))}</h3>`); continue; }
    if (line.startsWith("## ")) { flushPara(); flushList(); out.push(`<h2>${inline(line.slice(3))}</h2>`); continue; }
    if (line.startsWith("- ")) { flushPara(); (list ||= []).push(line.slice(2)); continue; }
    if (line.startsWith("> ")) { flushPara(); flushList(); out.push(`<blockquote><p>${inline(line.slice(2))}</p></blockquote>`); continue; }
    flushList();
    para.push(line);
  }
  flushPara(); flushList(); flushTable();
  return out.join("\n");
}

// Reads "key: value" front matter between two --- lines, then the Markdown body.
export function parseGuide(text, slug) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`guide ${slug} is missing its front matter`);
  const meta = Object.fromEntries(m[1].split("\n").filter(Boolean).map((l) => {
    const i = l.indexOf(":");
    return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
  }));
  return { slug, title: meta.title, desc: meta.desc, pillar: meta.pillar, order: Number(meta.order) || 999, body: m[2] };
}

let cache = null;
export function loadGuides() {
  if (cache) return cache;
  const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith(".md")) : [];
  cache = files.map((f) => parseGuide(fs.readFileSync(path.join(DIR, f), "utf8"), f.replace(/\.md$/, "")))
    .sort((a, b) => (a.pillar || "").localeCompare(b.pillar || "") || a.order - b.order);
  return cache;
}

const crumbHtml = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([t, h], i) => i === items.length - 1 ? `<span>${esc(t)}</span>` : `<a href="${h}">${esc(t)}</a>`).join(" / ")}</nav>`;

export function knowHowIndexPage(ctx) {
  const guides = loadGuides();
  const groups = Object.entries(PILLARS).map(([key, name]) => {
    const items = guides.filter((g) => g.pillar === key);
    if (!items.length) return "";
    return `<section class="kh-group"><h2>${esc(name)}</h2><ul class="kh-list">${items.map((g) => `<li><a href="/the-know-how/${g.slug}"><strong>${esc(g.title)}</strong></a><span>${esc(g.desc)}</span></li>`).join("")}</ul></section>`;
  }).join("");
  const body = `${crumbHtml([["Home", "/"], ["The Know-How", "/the-know-how"]])}<article class="prose page"><h1>The Know-How</h1><p>Plain explanations of how football markets, analytics and tournament rules work, with worked examples you can check yourself. Start with the core markets, or pick the topic you're stuck on.</p>${groups}</article>`;
  return { title: "The Know-How: Football Analytics and Betting Guides", desc: "Clear guides to football markets, expected goals, tiebreakers and staking, with worked examples you can check.", path: "/the-know-how", body, noindex: false, ld: [] };
}

export function knowHowGuidePage(ctx, slug) {
  const guide = loadGuides().find((g) => g.slug === slug);
  if (!guide) return null;
  const path_ = `/the-know-how/${guide.slug}`;
  const body = `${crumbHtml([["Home", "/"], ["The Know-How", "/the-know-how"], [guide.title, path_]])}<article class="prose page know-how"><h1>${esc(guide.title)}</h1>${markdownToHtml(guide.body)}</article>`;
  return { title: `${guide.title} | The Know-How`, desc: guide.desc, path: path_, body, noindex: false, ld: [] };
}
