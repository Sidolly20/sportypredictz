// slip.js - the GoalDossier Case Room. Every slip is a case file that gets investigated before kick-off.
// Runs in the browser only. It uses slip-engine.js (no language model, no paid service) and the site's own
// /api/slip-data and /api/slip-scores. Saved cases live in this browser's localStorage.
import {
  buildCase, totalsOf, verdictOf, softerSwap, swapOne, simulate, seededRng, parseSlipText, judgeFinal,
  legsOf, upcoming, shapeFor, riskName, clampTarget, MARKET_NAMES, ALL_MARKETS, priceNote, poolFor
} from "/slip-engine.js";
import { whereOf } from "/league-country.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const root = $("#caseApp");
if (!root) throw new Error("case room missing");

const KEY_CASES = "gd_cases_v1", KEY_FORM = "gd_form_v1";
const REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const fmt = (n) => (Number.isFinite(+n) ? (+n).toFixed(2) : "–");
const legKey = (l) => `${l.id}:${l.k}`;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
};

const S = {
  open: false, depth: 0, tab: "new", door: "odds", data: null, loadErr: false,
  form: Object.assign({ target: "4", day: "both", risk: 50, markets: [...ALL_MARKETS], leagues: [] }, store.get(KEY_FORM, {})),
  picks: [], q: "", openGame: null, pasteText: "", paste: null, pickDay: "both",
  cas: null, exh: null, invest: false, animate: false, sim: null, soft: null, seen: {}, stake: 10, savedId: null,
  replay: null, archive: store.get(KEY_CASES, []), scores: {}, scoresAt: 0, installEvt: null, caseNo: 0
};
S.form.markets = (S.form.markets || []).filter((m) => ALL_MARKETS.includes(m));
if (!S.form.markets.length) S.form.markets = [...ALL_MARKETS];

const live = () => (S.data ? upcoming(S.data.matches) : []);
const dayOf = (d) => (S.data && d === S.data.today ? "Today" : S.data && d === S.data.tomorrow ? "Tomorrow" : d || "");
const timeOf = (t) => { const d = new Date(t); return Number.isFinite(+d) ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""; };
const kickOf = (t) => { const d = new Date(t); return Number.isFinite(+d) ? d.toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).replace(",", " ·") + " WAT" : ""; };
const dateShort = (ts) => new Date(ts).toLocaleDateString([], { day: "numeric", month: "short" });
const baseOpts = (f = S.form) => ({ day: f.day, today: S.data.today, tomorrow: S.data.tomorrow, markets: f.markets.length === ALL_MARKETS.length ? null : f.markets, leagues: f.leagues.length ? f.leagues : null });
const saveForm = () => store.set(KEY_FORM, S.form);
const saveCases = () => store.set(KEY_CASES, S.archive.slice(0, 60));

function toast(msg) {
  let t = $("#crToast");
  if (!t) { t = document.createElement("div"); t.id = "crToast"; t.className = "cr-toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = msg; t.classList.add("on");
  clearTimeout(toast._h); toast._h = setTimeout(() => t.classList.remove("on"), 2400);
}
const buzz = (ms = 25) => { if (!REDUCED && navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* ignore */ } } };

// ---------- shell (built once when the app opens) ----------
function shell() {
  root.innerHTML = `<div class="cr-desk" role="dialog" aria-modal="true" aria-label="The Case Room">
    <header class="cr-top"><button type="button" class="cr-x" data-act="close" aria-label="Close the Case Room">×</button><div class="cr-top-t"><b>Case Room</b><span id="crSub">Open a new case</span></div><button type="button" class="cr-ghost" id="crInstall" data-act="install" hidden>Add to home screen</button></header>
    <main class="cr-main" id="crMain" tabindex="-1"></main>
    <nav class="cr-tabs" aria-label="Case Room sections">
      <button type="button" data-tab="cases"><i aria-hidden="true">▤</i><span>Cases</span></button>
      <button type="button" data-tab="new"><i aria-hidden="true">＋</i><span>New</span></button>
      <button type="button" data-tab="archive"><i aria-hidden="true">▥</i><span>Archive</span><em id="crArchN" hidden>0</em></button>
    </nav></div>`;
  S.installEvt && ($("#crInstall").hidden = false);
}

function setTab(tab) {
  S.tab = tab;
  $$(".cr-tabs button", root).forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-current", on ? "page" : "false"); });
  const sub = { cases: S.cas ? "Your open case" : "No open case", new: "Open a new case", archive: "Filed cases" }[tab];
  const el = $("#crSub"); if (el) el.textContent = sub;
  render();
  const m = $("#crMain"); if (m) m.scrollTop = 0;
}

function render() {
  const m = $("#crMain"); if (!m) return;
  if (!S.data) { m.innerHTML = S.loadErr
    ? `<div class="cr-paper cr-pad"><h2 class="cr-h">Matches are loading</h2><p class="cr-p">Our data source is waking up. Try again in a moment.</p><button class="cr-btn cr-btn-ink" data-act="retry">Try again</button></div>`
    : `<div class="cr-paper cr-pad cr-center"><div class="cr-dots" aria-hidden="true"><i></i><i></i><i></i></div><p class="cr-p">Pulling today's files…</p></div>`; return; }
  if (!live().length) { m.innerHTML = `<div class="cr-paper cr-pad cr-center"><h2 class="cr-h">No prices yet</h2><p class="cr-p">There are no games with odds and model chances for today or tomorrow right now. Check back later.</p></div>`; return; }
  const n = S.archive.length, badge = $("#crArchN"); if (badge) { badge.hidden = !n; badge.textContent = n; }
  if (S.tab === "new") m.innerHTML = viewNew();
  else if (S.tab === "cases") m.innerHTML = viewCase();
  else { m.innerHTML = viewArchive(); }
  if (S.tab === "cases" && S.cas && !S.invest) afterCaseRender();
  if (S.tab === "archive") afterArchiveRender();
}

// ---------- NEW: three doors ----------
const doorTabs = () => `<div class="cr-doors" role="tablist" aria-label="Three ways to open a case">${[["odds", "By odds"], ["pick", "Pick games"], ["paste", "Paste a slip"]].map(([k, t]) => `<button type="button" role="tab" aria-selected="${S.door === k}" class="${S.door === k ? "on" : ""}" data-door="${k}">${t}</button>`).join("")}</div>`;
const seg = (name, cur, opts) => `<div class="cr-seg" role="group" aria-label="${name}">${opts.map(([v, t]) => `<button type="button" class="${cur === v ? "on" : ""}" aria-pressed="${cur === v}" data-seg="${name}" data-val="${v}">${t}</button>`).join("")}</div>`;
const countDay = (d) => live().filter((m) => d === "both" || m.d === (d === "today" ? S.data.today : S.data.tomorrow)).length;

function leagueList() {
  const c = {}; live().forEach((m) => { c[m.lg || "Other"] = (c[m.lg || "Other"] || 0) + 1; });
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}

function dialText() {
  const sh = shapeFor(S.form.target, S.form.risk);
  return `${riskName(sh.risk)} · about ${sh.pref} game${sh.pref === 1 ? "" : "s"} · each rated ${sh.thresholds[0]}%+ where it can`;
}

function viewNew() {
  const f = S.form;
  let body = "";
  if (S.door === "odds") {
    const leagues = leagueList();
    body = nothingHtml() + `<div class="cr-card"><label class="cr-lab" for="crTarget">Target odds</label>
      <div class="cr-target"><input id="crTarget" class="cr-in cr-big" inputmode="decimal" autocomplete="off" value="${esc(f.target)}" aria-describedby="crTargetHint"><div class="cr-quick">${[2, 3, 5, 10, 25].map((v) => `<button type="button" class="${+f.target === v ? "on" : ""}" data-quick="${v}">${v}</button>`).join("")}</div></div>
      <p class="cr-hint" id="crTargetHint">Any number from 1.5 to 50. Longer odds mean a lower chance.</p></div>
      <div class="cr-card"><span class="cr-lab">Day</span>${seg("day", f.day, [["today", `Today · ${countDay("today")}`], ["tomorrow", `Tomorrow · ${countDay("tomorrow")}`], ["both", `Both · ${countDay("both")}`]])}</div>
      <div class="cr-card"><label class="cr-lab" for="crRisk">Risk dial</label>
        <input id="crRisk" class="cr-range" type="range" min="0" max="100" step="1" value="${f.risk}" style="--v:${f.risk}%" aria-describedby="crDial">
        <div class="cr-range-l" aria-hidden="true"><span>Careful</span><span>Balanced</span><span>Bold</span></div>
        <p class="cr-hint" id="crDial">${esc(dialText())}</p></div>
      <div class="cr-card"><span class="cr-lab">Markets</span><div class="cr-chips">${ALL_MARKETS.map((k) => `<button type="button" class="cr-chip${f.markets.includes(k) ? " on" : ""}" aria-pressed="${f.markets.includes(k)}" data-mk="${k}">${MARKET_NAMES[k]}</button>`).join("")}</div>
        <details class="cr-more"><summary>Leagues${f.leagues.length ? ` · ${f.leagues.length} chosen` : " · all"}</summary><div class="cr-chips">${leagues.map(([n, c]) => `<button type="button" class="cr-chip${f.leagues.includes(n) ? " on" : ""}" aria-pressed="${f.leagues.includes(n)}" data-lg="${esc(n)}">${esc(n)} <em>${c}</em></button>`).join("")}</div>${f.leagues.length ? `<button type="button" class="cr-link" data-act="allLeagues">Use all leagues</button>` : ""}</details></div>
      <button type="button" class="cr-btn cr-btn-ink cr-wide" data-act="build">Open case</button>`;
  } else if (S.door === "pick") {
    body = viewPick();
  } else {
    body = viewPaste();
  }
  return `<div class="cr-new">${doorTabs()}<div class="cr-paper cr-pad cr-fade">${body}</div></div>`;
}

function viewPick() {
  const q = S.q.trim().toLowerCase();
  const d = S.pickDay;
  const ms = live().filter((m) => (d === "both" || m.d === (d === "today" ? S.data.today : S.data.tomorrow)) && (!q || `${m.h} ${m.a} ${m.lg}`.toLowerCase().includes(q)))
    .sort((a, b) => Date.parse(a.t) - Date.parse(b.t)).slice(0, 60);
  const picked = new Map(S.picks.map((l) => [l.id, l]));
  const t = totalsOf(S.picks);
  const rows = ms.map((m) => {
    const on = picked.get(m.id), open = S.openGame === m.id;
    const legs = open ? legsOf(m).sort((a, b) => b.pct - a.pct) : [];
    return `<li class="cr-game${on ? " has" : ""}"><button type="button" class="cr-game-b" data-game="${m.id}" aria-expanded="${open}"><span class="cr-gt"><b>${esc(m.h)} v ${esc(m.a)}</b><i>${esc(m.lg)} · ${dayOf(m.d)} ${timeOf(m.t)}</i></span><span class="cr-gs">${on ? `<b>${esc(on.label)} ${fmt(on.odd)}</b>` : `<em>Add</em>`}</span></button>${open ? `<div class="cr-gl">${legs.map((l) => `<button type="button" class="cr-leg-chip${on && on.k === l.k ? " on" : ""}" data-pickleg="${m.id}:${l.k}" aria-pressed="${!!(on && on.k === l.k)}"><span>${esc(l.pick)}</span><b>${fmt(l.odd)}</b><em>${l.pct}%</em></button>`).join("")}</div>` : ""}</li>`;
  }).join("");
  return `${seg("pickDay", d, [["today", "Today"], ["tomorrow", "Tomorrow"], ["both", "Both"]])}
    <label class="cr-lab" for="crSearch">Find a game</label><input id="crSearch" class="cr-in" type="search" placeholder="Team or league" value="${esc(S.q)}" autocomplete="off">
    <ul class="cr-games">${rows || `<li class="cr-empty">No games match. Try another day or clear the search.</li>`}</ul>
    <div class="cr-pickbar"><div><b>${S.picks.length} pick${S.picks.length === 1 ? "" : "s"}</b><span>${S.picks.length ? `Odds ${fmt(t.total)} · chance ${t.chance}%` : "Tap a game, then a market"}</span></div>
      <div class="cr-pickact"><label class="sr" for="crFill">Fill up to odds</label><input id="crFill" class="cr-in cr-fill" inputmode="decimal" placeholder="Fill to…" value="${esc(S.fill || "")}"><button type="button" class="cr-btn" data-act="fill" ${S.picks.length ? "" : "disabled"}>Fill</button><button type="button" class="cr-btn cr-btn-ink" data-act="openPicks" ${S.picks.length ? "" : "disabled"}>Open case</button></div></div>`;
}

function viewPaste() {
  const p = S.paste;
  let res = "";
  if (p) {
    const t = totalsOf(p.found);
    res = `<div class="cr-pasted">${p.found.length ? `<h3 class="cr-h3">Found ${p.found.length} pick${p.found.length === 1 ? "" : "s"}</h3><ul class="cr-mini">${p.found.map((l) => `<li><b>${esc(l.match.h)} v ${esc(l.match.a)}</b><span>${esc(l.pick)} · ${fmt(l.odd)} · ${l.pct}%</span></li>`).join("")}</ul><p class="cr-hint">Prices and chances here are our own, not the sender's. Total odds ${fmt(t.total)}.</p>` : `<p class="cr-p">No picks found.</p>`}
      ${p.lost.length ? `<h3 class="cr-h3">Could not use</h3><ul class="cr-mini cr-bad">${p.lost.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="cr-hint">Games already played or in play are not offered.</p>` : ""}
      ${p.missing.length ? `<p class="cr-hint">Add the market for: ${p.missing.map((x) => esc(x.line)).join("; ")}</p>` : ""}
      ${p.found.length ? `<button type="button" class="cr-btn cr-btn-ink cr-wide" data-act="openPaste">Open case</button>` : ""}</div>`;
  }
  return `<label class="cr-lab" for="crPaste">Paste the slip</label>
    <textarea id="crPaste" class="cr-in cr-ta" rows="6" placeholder="Arsenal v Chelsea over 2.5&#10;Liverpool v Man City both teams to score&#10;Bayern to win">${esc(S.pasteText)}</textarea>
    <p class="cr-hint">One pick per line. Names, over/under, both teams to score, draw, win, 1X, X2 and 12 are understood.</p>
    <button type="button" class="cr-btn cr-btn-ink cr-wide" data-act="readPaste">Read the slip</button>${res}`;
}

// ---------- CASES: the case file ----------
const pad = (n) => String(n).padStart(3, "0");
const nextNo = () => S.archive.reduce((m, c) => Math.max(m, c.no || 0), 0) + 1;
const caseOpts = (c) => ({ day: c.day || "both", today: S.data.today, tomorrow: S.data.tomorrow, markets: c.markets || null, leagues: c.leagues || null, thr: c.thr || 70 });
const oneInText = (chance) => Math.max(1, Math.round(100 / Math.max(0.1, chance)));

function recompute() {
  const c = S.cas; if (!c) return;
  S.sim = simulate(c.legs); S.simFresh = true;
  S.soft = c.legs.length ? softerSwap(live(), { legs: c.legs }, caseOpts(c)) : null;
}

function openCase(legs, meta) {
  const t = totalsOf(legs);
  S.cas = { legs: legs.map((l) => ({ ...l, locked: !!l.locked })), target: meta.target || t.total, risk: meta.risk ?? 50, day: meta.day || "both", markets: meta.markets || null, leagues: meta.leagues || null, thr: meta.thr || 70, fallback: !!meta.fallback, origin: meta.origin || "odds", no: nextNo(), madeAt: Date.now() };
  S.exh = null; S.replay = null; S.seen = {}; S.savedId = null; S.nothing = null;
  recompute();
  S.invest = true; S.animate = true;
  if (S.depth === 1) { history.pushState({ cr: 2 }, "", "#desk-case"); S.depth = 2; }
  setTab("cases");
  setTimeout(() => { S.invest = false; if (S.open && S.tab === "cases") render(); }, REDUCED ? 250 : 1250);
}

function investHtml() {
  const lines = ["Reading today's prices…", "Checking the model's chances…", "Comparing with each bookmaker price…", "Looking for the weakest link…"];
  return `<div class="cr-paper cr-pad cr-invest" aria-live="polite"><div class="cr-lens" aria-hidden="true"></div><h2 class="cr-h">Investigating</h2><ul class="cr-typed">${lines.map((l, i) => `<li style="--d:${(i * 0.28).toFixed(2)}s">${l}</li>`).join("")}</ul></div>`;
}

function legHtml(l, i, weakKey) {
  const key = legKey(l), open = S.exh === key, weak = key === weakKey && S.cas.legs.length > 1;
  let exh = "";
  if (open) {
    const raw = live().find((m) => m.id === l.id);
    const alts = raw ? legsOf(raw).filter((x) => x.k !== l.k).sort((a, b) => b.pct - a.pct).slice(0, 6) : [];
    exh = `<div class="cr-exh"><div class="cr-bars"><label>Model <em>${l.pct}%</em></label><i style="--w:${l.pct}%"></i><label>Bookmaker <em>${l.fair === null || l.fair === undefined ? "–" : l.fair + "%"}</em></label><i class="mk" style="--w:${l.fair || 0}%"></i></div>
      <p class="cr-p">Price ${fmt(l.odd)}. ${esc(priceNote(l))}</p>
      ${alts.length ? `<span class="cr-lab">Other markets in this game</span><div class="cr-chips">${alts.map((a) => `<button type="button" class="cr-chip" data-alt="${a.id}:${a.k}">${esc(a.pick)} <em>${fmt(a.odd)} · ${a.pct}%</em></button>`).join("")}</div>` : ""}
      <a class="cr-link" href="/match/${esc(l.id)}">Open the match page →</a></div>`;
  }
  return `<li class="cr-leg${weak ? " weak" : ""}${l.locked ? " locked" : ""}" style="--i:${i}">
    <div class="cr-leg-row"><button type="button" class="cr-leg-main" data-exh="${esc(key)}" aria-expanded="${open}"><span class="cr-n">${i + 1}</span><span class="cr-lt"><b>${esc(l.match.h)} v ${esc(l.match.a)}</b><i>${esc(l.pick)} · ${dayOf(l.match.d)} ${timeOf(l.match.t)}</i>${l.match.lg ? `<small class="cr-where">${esc(whereOf(l.match.lg))}</small>` : ""}${weak ? `<u class="cr-tag">Weakest link</u>` : ""}</span><span class="cr-od"><b>${fmt(l.odd)}</b><em>${l.pct}%</em></span></button>
    <div class="cr-leg-act"><button type="button" class="cr-ic${l.locked ? " on" : ""}" data-lock="${esc(key)}" aria-pressed="${!!l.locked}" aria-label="${l.locked ? "Unlock" : "Lock"} ${esc(l.match.h)} v ${esc(l.match.a)}" title="Lock this pick">${l.locked ? "🔒" : "🔓"}</button><button type="button" class="cr-ic" data-swap="${esc(key)}" aria-label="Swap ${esc(l.match.h)} v ${esc(l.match.a)}" title="Swap">⇄</button><button type="button" class="cr-ic" data-rm="${esc(key)}" aria-label="Remove ${esc(l.match.h)} v ${esc(l.match.a)}" title="Remove">×</button></div></div>${exh}</li>`;
}

function missLine() {
  const L = S.cas.legs; if (L.length < 2) return "";
  const q = L.map((l) => Math.min(0.99, Math.max(0.01, l.pct / 100))), all = q.reduce((a, b) => a * b, 1);
  const one = q.reduce((s, _, i) => s + (1 - q[i]) * q.reduce((p, x, j) => (j === i ? p : p * x), 1), 0);
  return `<p class="cr-p">In 100 match days like this: about <b>${Math.round(all * 100)}</b> all land, about <b>${Math.round(one * 100)}</b> miss by one game only, and <b>${Math.max(0, 100 - Math.round(all * 100) - Math.round(one * 100))}</b> miss by two or more.</p>`;
}

function gridHtml() {
  const s = S.sim; if (!s) return "";
  const cells = s.tickets.map((t, i) => `<i class="${t.win ? "win" : "lose"}${S.simFresh && !REDUCED ? " pop" : ""}" style="--i:${i}"></i>`).join("");
  const fails = s.tries - s.won, w = s.worstLeg >= 0 ? S.cas.legs[s.worstLeg] : null;
  return `<div class="cr-grid" role="img" aria-label="${s.won} of ${s.tries} simulated tickets landed">${cells}</div>
    ${missLine()}
    <p class="cr-p"><b>${s.won} of ${s.tries}</b> tickets landed in this run. The model chance is ${s.exact}%, so a run can come out higher or lower.</p>
    ${w && fails ? `<p class="cr-p">Most failed tickets died at game ${s.worstLeg + 1}: ${esc(w.match.h)} v ${esc(w.match.a)} (${esc(w.pick)}).</p>` : ""}`;
}

function weakHtml(t) {
  const c = S.cas, w = t.weakest, sf = S.soft;
  if (!w) return "";
  let inner;
  if (sf) {
    inner = `<div class="cr-thread"><div class="cr-from"><small>Weakest · ${sf.from.pct}%</small><b>${esc(sf.from.pick)}</b><span>${esc(sf.from.match.h)} v ${esc(sf.from.match.a)}</span></div><svg viewBox="0 0 80 24" class="cr-wire" aria-hidden="true"><path d="M2 12 C 22 0, 58 24, 78 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="5 4" stroke-linecap="round"/><circle cx="3" cy="12" r="3.2" fill="currentColor"/><circle cx="77" cy="12" r="3.2" fill="currentColor"/></svg><div class="cr-to"><small>Softer · ${sf.to.pct}%</small><b>${esc(sf.to.pick)}</b><span>${esc(sf.to.match.h)} v ${esc(sf.to.match.a)}</span></div></div>
      <p class="cr-p">Total odds ${fmt(sf.oldTotal)} → <b>${fmt(sf.newTotal)}</b>. Chance ${sf.oldChance}% → <b>${sf.newChance}%</b>.</p><button type="button" class="cr-btn cr-btn-ink" data-act="soften">Swap it in</button>`;
  } else {
    inner = `<p class="cr-p">${w.pct >= 78 ? `Every game is rated ${w.pct}% or more, so there is no weak link worth fixing.` : `The weakest game is ${esc(w.match.h)} v ${esc(w.match.a)} at ${w.pct}%. No safer pick fits this slip right now.`}</p>`;
  }
  return `<section class="cr-paper cr-pad cr-weak"><h3 class="cr-h3">Weakest link</h3>${inner}</section>`;
}

function replayHtml() {
  const c = S.cas, r = S.replay;
  const order = r ? r.order : [...c.legs].sort((a, b) => Date.parse(a.match.t) - Date.parse(b.match.t));
  const dead = r ? r.outcome.indexOf(false) : -1;
  const rows = order.map((l, i) => {
    const shown = r && i < r.shown, ok = r && r.outcome[i];
    const late = shown && dead !== -1 && i > dead;
    return `<li class="cr-rp-row${shown ? " shown" : ""}${late ? " late" : ""}"><time>${timeOf(l.match.t)}</time><span><b>${esc(l.match.h)} v ${esc(l.match.a)}</b><i>${esc(l.pick)}</i></span><u class="cr-mark ${shown ? (ok ? "ok" : "no") : ""}" aria-label="${shown ? (ok ? "landed" : "missed") : "waiting"}">${shown ? (ok ? "✔" : "✘") : "·"}</u></li>`;
  }).join("");
  const done = r && r.shown >= order.length;
  const banner = done ? `<p class="cr-rp-end ${dead === -1 ? "ok" : "no"}">${dead === -1 ? "This ticket landed." : `This ticket died at ${esc(order[dead].match.h)} v ${esc(order[dead].match.a)}.`} One simulated day, not a forecast.</p>` : "";
  return `<ol class="cr-rp">${rows}</ol>${banner}<div class="cr-row"><button type="button" class="cr-btn" data-act="replay">${r ? "Play another day" : "Play a match day"}</button>${r && !done ? `<button type="button" class="cr-link" data-act="skipReplay">Skip to the end</button>` : ""}</div>`;
}

function stakeHtml(t) {
  const note = t.chance < 10 ? "Most slips this long lose. Only use money you can afford to lose." : "Even a strong slip can lose. Only use money you can afford to lose.";
  return `<label class="cr-lab" for="crStake">Stake</label><div class="cr-stake"><input id="crStake" class="cr-in" type="number" min="0" step="1" inputmode="decimal" value="${esc(S.stake)}"><div><small>Possible return</small><b id="crRet">${fmt((+S.stake || 0) * t.total)}</b></div></div><p class="cr-hint">${note} If it loses, the stake is gone. GoalDossier takes no bets.</p>`;
}

function viewCase() {
  const c = S.cas;
  if (!c) return `<div class="cr-paper cr-pad cr-center"><h2 class="cr-h">No open case</h2><p class="cr-p">Open a case by odds, pick games yourself or paste a slip.</p><button type="button" class="cr-btn cr-btn-ink" data-tab="new">Open a case</button></div>`;
  if (S.invest) return investHtml();
  const t = totalsOf(c.legs), v = verdictOf(c.legs), weakKey = t.weakest ? legKey(t.weakest) : "";
  const filed = S.savedId && S.archive.some((x) => x.id === S.savedId);
  const slam = S.animate && !REDUCED;
  const note = [c.fallback ? `Some picks are at a lower model chance, because the list was short of strong options.` : "", c.legs.some((l) => l.locked) ? "Locked picks stay when you rebuild." : ""].filter(Boolean).join(" ");
  const originTxt = c.origin === "paste" ? "From a pasted slip" : c.origin === "pick" ? "Hand-picked" : `Target ${fmt(c.target)} odds · ${riskName(c.risk)}`;
  return `<div class="cr-case${slam ? " fresh" : ""}">
    <section class="cr-paper cr-sheet" aria-label="Case file">
      <div class="cr-tab-label">CASE No. ${pad(c.no)}</div>
      <header><h2 class="cr-h">${c.legs.length} game${c.legs.length === 1 ? "" : "s"} · ${fmt(t.total)} odds</h2><p class="cr-hint">${dateShort(c.madeAt)} · ${esc(originTxt)}</p></header>
      <ol class="cr-ticket${slam ? " printing" : ""}" style="--n:${c.legs.length}">${c.legs.map((l, i) => legHtml(l, i, weakKey)).join("")}</ol>
      <div class="cr-totals" style="--n:${c.legs.length}"><div class="cr-tot"><small>Total odds</small><b class="cr-count" data-to="${t.total}">${fmt(t.total)}</b></div>
        <div class="cr-ring" style="--p:${Math.min(100, t.chance)}"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34"/><circle class="v" cx="40" cy="40" r="34" pathLength="100"/></svg><div><b>${t.chance}%</b><small>chance</small></div></div>
        <div class="cr-stampbox"><div class="cr-stamp cr-stamp-${v.key}${slam ? " slam" : ""}" aria-label="Verdict ${v.word}">${v.word}</div></div></div>
      <p class="cr-verdict"><b>${v.word}.</b> ${esc(v.text)}</p>
      <p class="cr-hint">About 1 in ${oneInText(t.chance)} slips like this come in, on average. A guide, not a promise.${note ? " " + esc(note) : ""}</p>
      <div class="cr-rebuild"><label class="cr-lab" for="crCaseRisk">Risk dial · <span id="crCaseRiskT">${riskName(c.risk)}</span></label><input id="crCaseRisk" class="cr-range" type="range" min="0" max="100" value="${c.risk}" style="--v:${c.risk}%"><div class="cr-range-l" aria-hidden="true"><span>Careful</span><span>Balanced</span><span>Bold</span></div>
        <div class="cr-row"><button type="button" class="cr-btn" data-act="rebuild">Rebuild the rest</button><button type="button" class="cr-link" data-act="newcase">New case</button></div></div>
      <div class="cr-actions"><button type="button" class="cr-btn cr-btn-ink" data-act="save" ${filed ? "disabled" : ""}>${filed ? "Filed ✓" : "File this case"}</button><button type="button" class="cr-btn" data-act="share">Share card</button><a class="cr-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(caseText(c))}">WhatsApp</a><button type="button" class="cr-btn" data-act="copy">Copy</button></div>
      <p class="cr-fine-p">Estimates, not guarantees, and not betting advice. 18+ only. Bet responsibly, and only what you can afford to lose.</p>
    </section>
    <aside class="cr-side">
      ${weakHtml(t)}
      <section class="cr-paper cr-pad"><h3 class="cr-h3">100 tries</h3><div id="crTries">${gridHtml()}</div><button type="button" class="cr-btn" data-act="retry100">Run 100 more</button></section>
      <section class="cr-paper cr-pad"><h3 class="cr-h3">Match-day replay</h3><p class="cr-hint">Watch one possible day unfold. Each game lands by its model chance. It is a simulation.</p><div id="crReplay">${replayHtml()}</div></section>
      <section class="cr-paper cr-pad"><h3 class="cr-h3">Stake guard</h3>${stakeHtml(t)}</section>
    </aside></div>`;
}

function afterCaseRender() {
  const anim = S.animate && !REDUCED; S.animate = false; S.simFresh = false;
  if (!anim) return;
  const el = $(".cr-count", root);
  if (el) {
    const to = +el.dataset.to, t0 = performance.now(), dur = 700 + S.cas.legs.length * 120;
    const step = (now) => { const p = Math.min(1, (now - t0) / dur); el.textContent = fmt(1 + (to - 1) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(to); };
    requestAnimationFrame(step);
  }
  setTimeout(() => buzz(30), 350 + S.cas.legs.length * 180);
}

function caseText(c) {
  const t = totalsOf(c.legs), v = verdictOf(c.legs);
  const lines = c.legs.map((l, i) => `${i + 1}. ${l.match.h} v ${l.match.a}${l.match.lg ? ` (${whereOf(l.match.lg)})` : ""}: ${l.pick}${kickOf(l.match.t) ? ` · ${kickOf(l.match.t)}` : ""} @ ${fmt(l.odd)}`);
  return [`GoalDossier case No. ${pad(c.no)}`, ...lines, `Total odds ${fmt(t.total)} · model chance ${t.chance}% · ${v.word}`, `Estimates, not guarantees. 18+ · Bet responsibly.`, `${location.origin}/build-slip`].join("\n");
}

// ---------- case actions ----------
function mutateLegs(fn) { const c = S.cas; c.legs = fn(c.legs); if (!c.legs.length) { S.cas = null; S.sim = null; S.soft = null; return setTab("cases"); } recompute(); render(); }
function doSwap(key) {
  const c = S.cas, leg = c.legs.find((l) => legKey(l) === key); if (!leg) return;
  const seen = S.seen[key] || (S.seen[key] = new Set());
  let next = swapOne(live(), c.legs, leg, caseOpts(c), seen);
  if (!next && seen.size) { seen.clear(); next = swapOne(live(), c.legs, leg, caseOpts(c), seen); }
  if (!next) return toast("No other pick with a similar price fits.");
  seen.add(legKey(next));
  S.exh = null;
  mutateLegs((ls) => ls.map((l) => (l === leg ? { ...next, locked: l.locked } : l)));
  toast("Swapped. The rest of the case stays.");
}
function doAlt(id, k) {
  const c = S.cas, raw = live().find((m) => String(m.id) === String(id)); if (!raw) return;
  const nl = legsOf(raw).find((l) => l.k === k); if (!nl) return;
  const old = c.legs.find((l) => String(l.id) === String(id));
  S.exh = legKey({ id: raw.id, k });
  mutateLegs((ls) => ls.map((l) => (l === old ? { ...nl, lg: raw.lg, locked: l.locked, match: { id: raw.id, h: raw.h, a: raw.a, lg: raw.lg, t: raw.t, d: raw.d } } : l)));
}
function doRebuild(riskOverride) {
  const c = S.cas, locked = c.legs.filter((l) => l.locked);
  const risk = riskOverride ?? c.risk;
  const r = buildCase(live(), { target: c.target, risk, ...caseOpts(c), keep: locked, noise: 0.45 });
  if (!r) return toast("Nothing fits with those locks. Unlock a pick or change the dial.");
  c.legs = r.legs.map((l) => ({ ...l, locked: locked.some((k) => legKey(k) === legKey(l)) }));
  c.risk = risk; c.thr = r.thr; c.fallback = r.fallback; S.exh = null;
  recompute(); S.animate = true; render();
}
function doSoften() {
  const sf = S.soft, c = S.cas; if (!sf) return;
  const from = c.legs.find((l) => legKey(l) === legKey(sf.from)); if (!from) return;
  mutateLegs((ls) => ls.map((l) => (l === from ? { ...sf.to, locked: false } : l)));
  toast("Swapped in the softer pick.");
}
function doSave() {
  const c = S.cas, t = totalsOf(c.legs), v = verdictOf(c.legs);
  const id = Date.now();
  S.archive.unshift({ id, no: c.no, madeAt: c.madeAt, target: c.target, risk: c.risk, total: t.total, chance: t.chance, verdict: v.key, origin: c.origin,
    legs: c.legs.map((l) => ({ id: l.id, k: l.k, h: l.match.h, a: l.match.a, lg: l.match.lg || "", t: l.match.t, pick: l.pick, odd: l.odd, pct: l.pct })) });
  saveCases(); S.savedId = id;
  fileStamp(); toast("Filed. Open the Archive after full time to see the result.");
  render();
}
function fileStamp() {
  if (REDUCED) return;
  const s = document.createElement("div"); s.className = "cr-filed"; s.textContent = "FILED"; $(".cr-desk", root).append(s);
  buzz(35); setTimeout(() => s.remove(), 1300);
}
function doCopy() {
  const text = caseText(S.cas);
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast("Copied. Paste it anywhere."), () => toast("Could not copy. Select the text and copy it."));
  else toast("Could not copy on this browser.");
}
function startReplay() {
  const c = S.cas; if (!c) return;
  clearInterval(S.replayTimer);
  const order = [...c.legs].sort((a, b) => Date.parse(a.match.t) - Date.parse(b.match.t));
  S.replay = { order, outcome: order.map((l) => Math.random() * 100 < l.pct), shown: 0 };
  const paint = () => { const el = $("#crReplay"); if (el) el.innerHTML = replayHtml(); };
  paint();
  S.replayTimer = setInterval(() => {
    if (!S.replay || !S.open) return clearInterval(S.replayTimer);
    S.replay.shown++;
    const i = S.replay.shown - 1;
    paint();
    if (!REDUCED && !S.replay.outcome[i]) buzz(40);
    if (S.replay.shown >= order.length) clearInterval(S.replayTimer);
  }, REDUCED ? 250 : 950);
}

// ---------- ARCHIVE ----------
function legStatus(l) {
  if (l.res) return l.res;
  const sc = S.scores[l.id];
  if (sc && sc[0] === "ft") { const r = judgeFinal(l.k, sc[1], sc[2]); if (r) { l.res = r; l.sc = [sc[1], sc[2]]; return r; } }
  return "open";
}
function caseStatus(c) {
  const st = c.legs.map(legStatus);
  if (st.includes("lost")) return "lost";
  if (st.every((x) => x === "won")) return "won";
  return "open";
}
const BANDS = [["Under 3", 0, 3], ["3 to 6", 3, 6], ["6 to 12", 6, 12], ["12 and over", 12, 1e9]];

function viewArchive() {
  const list = S.archive;
  if (!list.length) return `<div class="cr-paper cr-pad cr-center"><h2 class="cr-h">The archive is empty</h2><p class="cr-p">File a case and it is marked won or lost from the real scores after full time.</p><button type="button" class="cr-btn cr-btn-ink" data-tab="new">Open a case</button></div>`;
  const stat = list.map((c) => ({ c, s: caseStatus(c) }));
  const won = stat.filter((x) => x.s === "won").length, lost = stat.filter((x) => x.s === "lost").length, open = stat.length - won - lost;
  const settled = won + lost;
  const bands = BANDS.map(([n, lo, hi]) => { const g = stat.filter((x) => x.c.total >= lo && x.c.total < hi && x.s !== "open"); return [n, g.filter((x) => x.s === "won").length, g.length]; }).filter((b) => b[2]);
  return `<div class="cr-arch-wrap"><section class="cr-paper cr-pad"><h2 class="cr-h">Your record</h2>
    <div class="cr-stats"><div><b>${list.length}</b><span>filed</span></div><div class="ok"><b>${won}</b><span>won</span></div><div class="no"><b>${lost}</b><span>lost</span></div><div><b>${open}</b><span>open</span></div></div>
    <p class="cr-p">${settled ? `<b>${Math.round((won / settled) * 100)}%</b> of settled cases won (${won} of ${settled}).` : "No case has finished yet."} Small samples say very little.</p>
    ${bands.length ? `<h3 class="cr-h3">By total odds</h3><ul class="cr-bands">${bands.map(([n, w, t]) => `<li><span>${n}</span><i style="--w:${Math.round((w / t) * 100)}%"></i><b>${w} of ${t}</b></li>`).join("")}</ul>` : ""}
    <p class="cr-hint" id="crSync">Results come from the site's saved final scores. Cases stay on this device.</p></section>
    <ul class="cr-arch">${stat.map(({ c, s }) => `<li class="cr-paper cr-pad cr-ac ${s}" data-case="${c.id}"><div class="cr-ac-top"><div><b class="cr-no">CASE No. ${pad(c.no || 0)}</b><span class="cr-hint">${dateShort(c.madeAt)} · ${c.legs.length} games · ${fmt(c.total)} odds · ${c.chance}%</span></div><div class="cr-stamp cr-stamp-${s === "won" ? "strong" : s === "lost" ? "lost" : "open"} sm">${s === "won" ? "WON" : s === "lost" ? "LOST" : "OPEN"}</div></div>
      <ul class="cr-al">${c.legs.map((l) => { const r = legStatus(l); return `<li class="${r}"><u class="cr-mark ${r === "won" ? "ok" : r === "lost" ? "no" : ""}" aria-label="${r === "won" ? "won" : r === "lost" ? "lost" : "waiting"}">${r === "won" ? "✔" : r === "lost" ? "✘" : "·"}</u><span><b>${esc(l.h)} v ${esc(l.a)}</b><i>${esc(l.pick)} @ ${fmt(l.odd)}${l.sc ? ` · FT ${l.sc[0]}-${l.sc[1]}` : ""}</i></span></li>`; }).join("")}</ul>
      <div class="cr-row"><button type="button" class="cr-btn" data-share-arch="${c.id}">Share card</button><button type="button" class="cr-link" data-rm-arch="${c.id}">Remove</button></div></li>`).join("")}</ul></div>`;
}

async function afterArchiveRender() {
  const need = [...new Set(S.archive.flatMap((c) => c.legs).filter((l) => !l.res && Date.parse(l.t) < Date.now()).map((l) => l.id))];
  const done = (celebrate) => { saveCases(); if (S.open && S.tab === "archive") { render(); if (celebrate) confetti(); } };
  const before = new Set(S.archive.filter((c) => caseStatus(c) === "won").map((c) => c.id));
  // anything already settled this run
  if (!need.length || Date.now() - S.scoresAt < 45000) return;
  S.scoresAt = Date.now();
  try {
    const r = await fetch(`/api/slip-scores?ids=${need.slice(0, 80).join(",")}`, { headers: { accept: "application/json" } });
    const j = await r.json();
    Object.assign(S.scores, j.scores || {});
    const nowWon = S.archive.filter((c) => caseStatus(c) === "won" && !before.has(c.id) && !c.cel);
    nowWon.forEach((c) => { c.cel = 1; });
    done(nowWon.length > 0);
  } catch { const el = $("#crSync"); if (el) el.textContent = "Could not check scores right now. Try again in a minute."; }
}
function confetti() {
  if (REDUCED || !S.open) return;
  const box = document.createElement("div"); box.className = "cr-confetti"; box.setAttribute("aria-hidden", "true");
  const cols = ["#1f7a4d", "#d8b467", "#b3261e", "#1f1a12", "#7ab8a1"];
  for (let i = 0; i < 34; i++) { const p = document.createElement("i"); p.style.cssText = `--x:${Math.random() * 100}%;--r:${Math.random() * 360}deg;--d:${(Math.random() * 0.4).toFixed(2)}s;--c:${cols[i % cols.length]};--dx:${(Math.random() * 120 - 60).toFixed(0)}px`; box.append(p); }
  $(".cr-desk", root).append(box); setTimeout(() => box.remove(), 2200);
}

// ---------- build from the three doors ----------
function nothingHtml() {
  if (!S.nothing) return "";
  return `<div class="cr-note" role="alert"><b>No safe case for that right now.</b><span>${esc(S.nothing)}</span><div class="cr-row"><button type="button" class="cr-btn" data-fix="day">Use both days</button><button type="button" class="cr-btn" data-fix="lower">Lower the target</button><button type="button" class="cr-btn" data-fix="bold">Turn the dial to bold</button></div></div>`;
}
function doBuild() {
  const f = S.form, t = parseFloat(String(f.target).replace(",", "."));
  if (!Number.isFinite(t) || t < 1.5 || t > 50) { toast("Type odds between 1.5 and 50."); return $("#crTarget") && $("#crTarget").focus(); }
  f.target = String(+clampTarget(t).toFixed(2)); saveForm();
  const r = buildCase(live(), { target: t, risk: f.risk, ...baseOpts() });
  if (!r) { S.nothing = `Not enough games with prices and a high enough chance fit ${fmt(t)} odds with these filters. That is a quiet list, not a bad sign.`; return render(); }
  S.nothing = null;
  openCase(r.legs, { target: t, risk: f.risk, day: f.day, markets: baseOpts().markets, leagues: baseOpts().leagues, thr: r.thr, fallback: r.fallback, origin: "odds" });
}
function togglePick(id, k) {
  const m = live().find((x) => String(x.id) === String(id)); if (!m) return;
  const leg = legsOf(m).find((l) => l.k === k); if (!leg) return;
  const i = S.picks.findIndex((l) => String(l.id) === String(id));
  const full = { ...leg, lg: m.lg, match: { id: m.id, h: m.h, a: m.a, lg: m.lg, t: m.t, d: m.d } };
  if (i >= 0 && S.picks[i].k === k) S.picks.splice(i, 1);
  else if (i >= 0) S.picks[i] = full; else S.picks.push(full);
  render();
}
function doFill() {
  const t = parseFloat(String(S.fill || "").replace(",", "."));
  if (!Number.isFinite(t) || t < 1.5 || t > 50) return toast("Type the odds to fill up to, from 1.5 to 50.");
  const cur = totalsOf(S.picks);
  if (cur.total >= t * 0.93) return toast(`Your picks already reach ${fmt(cur.total)} odds.`);
  const f = { ...S.form, day: S.pickDay };
  const r = buildCase(live(), { target: t, risk: f.risk, ...baseOpts(f), markets: null, leagues: null, keep: S.picks });
  if (!r) return toast("Could not fill to that without a very weak pick. Try a lower number.");
  const keepKeys = new Set(S.picks.map(legKey));
  openCase(r.legs.map((l) => ({ ...l, locked: keepKeys.has(legKey(l)) })), { target: t, risk: f.risk, day: S.pickDay, thr: r.thr, fallback: r.fallback, origin: "pick" });
}

// ---------- share card (a picture for WhatsApp status) ----------
function fitText(ctx, text, w) { let s = String(text); while (ctx.measureText(s).width > w && s.length > 4) s = s.slice(0, -2); return s === text ? s : s.trim() + "…"; }
function drawCard(o) {
  const W = 1080, rowsN = Math.min(9, o.legs.length), by = Math.max(1010, 360 + rowsN * 112 + (o.legs.length > 9 ? 40 : 0) + 20), H = by + 340, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), mono = 'ui-monospace, "SF Mono", Menlo, Consolas, "Courier New", monospace', sans = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#efe3c0"); g.addColorStop(1, "#e3d3a6"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = "#16120c"; x.fillRect(0, 0, W, 150);
  x.fillStyle = "#d8b467"; x.font = `800 34px ${mono}`; x.fillText("GOALDOSSIER", 60, 70);
  x.fillStyle = "#efe3c0"; x.font = `600 28px ${mono}`; x.fillText(`CASE No. ${pad(o.no || 0)}  ·  ${o.date}`, 60, 114);
  x.fillStyle = "#1f1a12"; x.font = `800 58px ${mono}`; x.fillText(`${o.legs.length} GAME${o.legs.length === 1 ? "" : "S"}`, 60, 250);
  x.font = `500 30px ${sans}`; x.fillStyle = "#5d5442"; x.fillText(o.sub, 60, 296);
  const rows = o.legs.slice(0, 9); let y = 360;
  rows.forEach((l, i) => {
    x.fillStyle = "#1f1a12"; x.font = `800 30px ${mono}`; x.fillText(String(i + 1).padStart(2, "0"), 60, y);
    x.font = `700 34px ${sans}`; x.fillText(fitText(x, `${l.h} v ${l.a}`, 700), 130, y);
    x.font = `500 28px ${sans}`; x.fillStyle = "#5d5442"; x.fillText(fitText(x, l.pick, 700), 130, y + 38);
    if (l.lg) { x.font = `600 22px ${sans}`; x.fillStyle = "#7a705a"; x.fillText(fitText(x, whereOf(l.lg), 470).toUpperCase(), 130, y + 68); }
    if (l.t && kickOf(l.t)) { x.font = `600 22px ${sans}`; x.fillStyle = "#7a705a"; x.textAlign = "right"; x.fillText(kickOf(l.t), W - 60, y + 68); x.textAlign = "left"; }
    x.textAlign = "right"; x.fillStyle = "#1f1a12"; x.font = `800 42px ${mono}`; x.fillText(fmt(l.odd), W - 60, y + 14); x.textAlign = "left";
    if (l.mark) { x.font = `800 36px ${sans}`; x.fillStyle = l.mark === "won" ? "#1f7a4d" : l.mark === "lost" ? "#b3261e" : "#98907a"; x.fillText(l.mark === "won" ? "✔" : l.mark === "lost" ? "✘" : "·", W - 190, y + 12); }
    x.strokeStyle = "rgba(31,26,18,.25)"; x.lineWidth = 2; x.setLineDash([3, 8]); x.beginPath(); x.moveTo(60, y + 86); x.lineTo(W - 60, y + 86); x.stroke(); x.setLineDash([]);
    y += 112;
  });
  if (o.legs.length > rows.length) { x.fillStyle = "#5d5442"; x.font = `600 28px ${sans}`; x.fillText(`+ ${o.legs.length - rows.length} more`, 130, y - 20); }
  x.fillStyle = "#1f1a12"; x.font = `800 30px ${mono}`; x.fillText("TOTAL ODDS", 60, by); x.font = `800 110px ${mono}`; x.fillText(fmt(o.total), 60, by + 110);
  x.font = `800 30px ${mono}`; x.fillText("CHANCE", 460, by); { let fs = 110; const ct = `${o.chance}%`; x.font = `800 ${fs}px ${mono}`; while (x.measureText(ct).width > 230 && fs > 50) { fs -= 4; x.font = `800 ${fs}px ${mono}`; } x.fillText(ct, 460, by + 110); }
  const col = { strong: "#1f7a4d", fair: "#9a6b00", risky: "#b3261e", won: "#1f7a4d", lost: "#b3261e", open: "#5d5442" }[o.stamp] || "#5d5442";
  x.save(); x.translate(W - 230, by + 40); x.rotate(-0.12); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 8; x.strokeRect(-150, -60, 300, 120); x.lineWidth = 3; x.strokeRect(-140, -50, 280, 100);
  x.font = `800 64px ${mono}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(o.word, 0, 4); x.restore();
  x.fillStyle = "#5d5442"; x.font = `500 24px ${sans}`; x.fillText("Estimates, not guarantees. Not betting advice. 18+ · Bet responsibly.", 60, H - 80);
  x.fillStyle = "#1f1a12"; x.font = `700 26px ${mono}`; x.fillText(`${location.host}/build-slip`, 60, H - 42);
  return cv.toDataURL("image/png");
}
function dataUrlToBlob(u) { const [h, b] = u.split(","), m = /:(.*?);/.exec(h)[1], bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: m }); }
function cardFromCase(c) {
  const t = totalsOf(c.legs), v = verdictOf(c.legs);
  return { no: c.no, date: dateShort(c.madeAt), sub: c.origin === "paste" ? "From a pasted slip" : c.origin === "pick" ? "Hand-picked" : `Target ${fmt(c.target)} odds · ${riskName(c.risk)}`, legs: c.legs.map((l) => ({ h: l.match.h, a: l.match.a, lg: l.match.lg, t: l.match.t, pick: l.pick, odd: l.odd })), total: t.total, chance: t.chance, stamp: v.key, word: v.word };
}
function cardFromArchive(c) {
  const s = caseStatus(c);
  return { no: c.no, date: dateShort(c.madeAt), sub: s === "open" ? "Filed, waiting for results" : "Marked from the final scores", legs: c.legs.map((l) => ({ h: l.h, a: l.a, lg: l.lg, t: l.t, pick: l.pick, odd: l.odd, mark: legStatus(l) })), total: c.total, chance: c.chance, stamp: s, word: s === "won" ? "WON" : s === "lost" ? "LOST" : "OPEN" };
}
function showShare(card) {
  closeShare();
  const url = drawCard(card);
  const el = document.createElement("div"); el.className = "cr-share"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Share card");
  el.innerHTML = `<div class="cr-share-in"><img src="${url}" alt="Case card preview"><div class="cr-row"><button type="button" class="cr-btn cr-btn-ink" data-sh="share">Share picture</button><a class="cr-btn" data-sh="dl" href="${url}" download="goaldossier-case-${pad(card.no || 0)}.png">Download</a><button type="button" class="cr-btn" data-sh="close">Close</button></div></div>`;
  el._url = url; $(".cr-desk", root).append(el); requestAnimationFrame(() => el.classList.add("on")); $("[data-sh=close]", el).focus();
}
function closeShare() { const e = $(".cr-share", root); if (e) e.remove(); }
async function doShareImg(el) {
  try {
    const f = new File([dataUrlToBlob(el._url)], "goaldossier-case.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: "GoalDossier case. Estimates, not guarantees. 18+" }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  toast("Sharing a picture is not supported here. Use Download.");
}

// ---------- events ----------
root.addEventListener("click", (e) => {
  const t = e.target.closest("button, a, summary"); if (!t) return;
  if (t.closest(".cr-share")) {
    const sh = t.dataset.sh; if (sh === "close") return closeShare(); if (sh === "share") return doShareImg(t.closest(".cr-share")); return;
  }
  const d = t.dataset;
  if (d.tab) return setTab(d.tab);
  if (d.door) { S.door = d.door; S.nothing = null; return render(); }
  if (d.seg) { if (d.seg === "day") { S.form.day = d.val; saveForm(); } else S.pickDay = d.val; return render(); }
  if (d.quick) { S.form.target = d.quick; saveForm(); S.nothing = null; return render(); }
  if (d.mk) { const a = S.form.markets, i = a.indexOf(d.mk); if (i >= 0) { if (a.length > 1) a.splice(i, 1); else toast("Keep at least one market."); } else a.push(d.mk); saveForm(); return render(); }
  if (d.lg) { const a = S.form.leagues, i = a.indexOf(d.lg); if (i >= 0) a.splice(i, 1); else a.push(d.lg); saveForm(); const open = $(".cr-more", root); render(); const n = $(".cr-more", root); if (n && open && open.open) n.open = true; return; }
  if (d.fix) { const f = S.form; if (d.fix === "day") f.day = "both"; if (d.fix === "lower") f.target = String(Math.max(1.5, Math.round(parseFloat(f.target) * 0.6 * 10) / 10 || 2)); if (d.fix === "bold") f.risk = 85; return doBuild(); }
  if (d.game) { S.openGame = S.openGame === +d.game ? null : +d.game; return render(); }
  if (d.pickleg) { const [id, k] = d.pickleg.split(":"); return togglePick(id, k); }
  if (d.exh) { S.exh = S.exh === d.exh ? null : d.exh; return render(); }
  if (d.lock) { const l = S.cas.legs.find((x) => legKey(x) === d.lock); if (l) { l.locked = !l.locked; render(); } return; }
  if (d.swap) return doSwap(d.swap);
  if (d.rm) { S.exh = null; return mutateLegs((ls) => ls.filter((l) => legKey(l) !== d.rm)); }
  if (d.alt) { const [id, k] = d.alt.split(":"); return doAlt(id, k); }
  if (d.shareArch) { const c = S.archive.find((x) => String(x.id) === d.shareArch); return c && showShare(cardFromArchive(c)); }
  if (d.rmArch) {
    const i = S.archive.findIndex((x) => String(x.id) === d.rmArch); if (i < 0) return;
    const [gone] = S.archive.splice(i, 1); saveCases(); render();
    let tt = $("#crToast"); toast("Removed from the archive.");
    const u = document.createElement("button"); u.type = "button"; u.className = "cr-toast-undo"; u.textContent = "Undo";
    u.onclick = () => { S.archive.splice(i, 0, gone); saveCases(); if (S.open) render(); u.remove(); toast("Restored."); };
    $("#crToast").append(u); return;
  }
  switch (d.act) {
    case "close": return closeApp();
    case "retry": return loadData();
    case "install": if (S.installEvt) { S.installEvt.prompt(); S.installEvt = null; t.hidden = true; } return;
    case "allLeagues": S.form.leagues = []; saveForm(); return render();
    case "build": return doBuild();
    case "openPicks": return openCase(S.picks, { origin: "pick", day: S.pickDay });
    case "fill": return doFill();
    case "readPaste": S.pasteText = ($("#crPaste") || {}).value || S.pasteText; S.paste = parseSlipText(S.pasteText, live()); return render();
    case "openPaste": return S.paste && S.paste.found.length && openCase(S.paste.found, { origin: "paste" });
    case "rebuild": return doRebuild();
    case "soften": return doSoften();
    case "newcase": return setTab("new");
    case "save": return doSave();
    case "share": return showShare(cardFromCase(S.cas));
    case "copy": return doCopy();
    case "retry100": S.sim = simulate(S.cas.legs, 100, seededRng((Math.random() * 4294967295) >>> 0)); S.simFresh = true; { const el = $("#crTries"); if (el) { el.innerHTML = gridHtml(); S.simFresh = false; } } return;
    case "replay": return startReplay();
    case "skipReplay": if (S.replay) { clearInterval(S.replayTimer); S.replay.shown = S.replay.order.length; const el = $("#crReplay"); if (el) el.innerHTML = replayHtml(); } return;
  }
});

root.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "crTarget") { S.form.target = t.value; S.nothing = null; const h = $("#crDial"); if (h) h.textContent = dialText(); $$(".cr-quick button", root).forEach((b) => b.classList.toggle("on", +b.dataset.quick === parseFloat(t.value))); }
  else if (t.id === "crRisk") { S.form.risk = +t.value; t.style.setProperty("--v", t.value + "%"); const h = $("#crDial"); if (h) h.textContent = dialText(); }
  else if (t.id === "crCaseRisk") { t.style.setProperty("--v", t.value + "%"); const s = $("#crCaseRiskT"); if (s) s.textContent = riskName(+t.value); }
  else if (t.id === "crSearch") { S.q = t.value; const pos = t.selectionStart; render(); const n = $("#crSearch"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch { /* ignore */ } } }
  else if (t.id === "crPaste") S.pasteText = t.value;
  else if (t.id === "crFill") S.fill = t.value;
  else if (t.id === "crStake") { S.stake = t.value; const o = $("#crRet"); if (o && S.cas) o.textContent = fmt((+t.value || 0) * totalsOf(S.cas.legs).total); }
});
root.addEventListener("change", (e) => {
  if (e.target.id === "crRisk") saveForm();
  if (e.target.id === "crCaseRisk") doRebuild(+e.target.value);
});

// ---------- opening and closing (the phone's back button goes back one screen) ----------
const focusables = () => $$("button:not([disabled]):not([hidden]), a[href], input, textarea, summary", root).filter((x) => x.offsetParent !== null);
function setBackground(on) { $$(".cr-page > :not(#caseApp)").forEach((el) => { if (on) el.setAttribute("inert", ""); else el.removeAttribute("inert"); }); }
function openApp(door) {
  if (S.open) return;
  if (door) S.door = door;
  S.open = true; shell(); root.hidden = false; setBackground(true);
  document.body.classList.add("cr-lock");
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("on")));
  history.pushState({ cr: 1 }, "", "#desk"); S.depth = 1;
  setTab(S.cas && !door ? "cases" : "new");
  if (!S.data) loadData();
  setTimeout(() => { const x = $(".cr-x", root); x && x.focus(); }, 60);
}
function closeApp(fromPop) {
  if (!S.open) return;
  S.open = false; clearInterval(S.replayTimer);
  root.classList.remove("on"); document.body.classList.remove("cr-lock"); setBackground(false);
  setTimeout(() => { if (!S.open) { root.hidden = true; root.innerHTML = ""; } }, REDUCED ? 0 : 260);
  if (!fromPop && S.depth > 0) { const n = S.depth; S.depth = 0; S.byCode = true; history.go(-n); } else S.depth = 0;
  const b = $("#crOpen"); b && b.focus();
}
window.addEventListener("popstate", () => {
  if (S.byCode) { S.byCode = false; return; }
  if (!S.open) return;
  if (S.depth === 2) { S.depth = 1; closeShare(); return setTab("new"); }
  closeApp(true);
});
document.addEventListener("keydown", (e) => {
  if (!S.open) return;
  if (e.key === "Escape") { if ($(".cr-share", root)) return closeShare(); return closeApp(); }
  if (e.key === "Tab") { const f = focusables(); if (!f.length) return; const a = document.activeElement, first = f[0], last = f[f.length - 1]; if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); } }
});
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); S.installEvt = e; const b = $("#crInstall"); if (b) b.hidden = false; });

// ---------- data, the landing page widgets, start ----------
function renderGlance() {
  const box = $("#sbGlance");
  if (!box || !S.data) return;
  const all = live(), today = all.filter((m) => m.d === S.data.today), tomorrow = all.filter((m) => m.d === S.data.tomorrow);
  const top = all.map((m) => ({ m, best: legsOf(m).sort((a, b) => b.pct - a.pct)[0] })).filter((x) => x.best).sort((a, b) => b.best.pct - a.best.pct).slice(0, 3);
  box.innerHTML = `<h3>Matches with prices</h3><div class="sb-stat2"><div><b>${today.length}</b><span>today</span></div><div><b>${tomorrow.length}</b><span>tomorrow</span></div></div><h3>Strongest model picks</h3>${top.length ? `<ul class="sb-top3">${top.map((x) => `<li><a href="/match/${esc(x.m.id)}"><b>${esc(x.m.h)} vs ${esc(x.m.a)}</b><span>${esc(x.best.pick)} · ${x.best.pct}% model</span></a></li>`).join("")}</ul>` : `<p class="sb-q-sub">No picks above the minimum right now.</p>`}`;
}
function wireCalc() {
  const o = $("#calcOdds"), s = $("#calcStake"), out = $("#calcOut");
  if (!o || !s || !out) return;
  const update = () => { out.textContent = ((+o.value || 0) * (+s.value || 0)).toFixed(2); };
  o.addEventListener("input", update); s.addEventListener("input", update); update();
}
async function loadData() {
  if (S.loading) return S.loading;
  return (S.loading = loadNow().finally(() => { S.loading = null; }));
}
async function loadNow() {
  S.loadErr = false; S.data = null; if (S.open) render();
  try {
    const r = await fetch("/api/slip-data", { headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(String(r.status));
    S.data = await r.json();
  } catch { S.data = null; S.loadErr = true; }
  renderGlance();
  if (S.open) render();
}

$("#crOpen") && $("#crOpen").addEventListener("click", () => openApp("odds"));
$("#crOpenPaste") && $("#crOpenPaste").addEventListener("click", () => openApp("paste"));
wireCalc();
loadData().then(() => {
  // Arriving from another page on this site, or from a #desk link, opens the Case Room straight away.
  let same = false; try { same = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch { /* ignore */ }
  const wantsDesk = location.hash.startsWith("#desk");
  if (wantsDesk) history.replaceState(null, "", location.pathname + location.search);
  if (wantsDesk || (same && !location.hash)) openApp();
});
