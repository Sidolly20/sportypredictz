// case.js - the GoalDossier Case Room: every slip is a case file that gets investigated before kick-off.
// No paid AI, no sign-up. Saved cases live in this browser only.
import { poolOf, buildCase, makeCase, riskInfo, weakestIndex, legFlags, caseFlags, strength, verdict, oneIn, why, exhibit, softer, twin, simulate, rng, seedOf, parsePaste, markCase, recordBands, returnOf, fmt, MARKETS, ODDS_MIN, ODDS_MAX } from "/case-engine.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const root = $("#caseRoom");
try { const m = root.closest("main"); if (m) { m.style.zIndex = "150"; document.body.style.overflow = "hidden"; } } catch { /* ignore */ }
const sc = () => root.parentElement; // the full-screen app layer is the thing that scrolls
if (!root) throw new Error("case room missing");
const LS = { cases: "gd_cases_v1", data: "gd_data_v1", fx: "gd_fx_v1", stake: "gd_stake_v1" };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const time = (t) => { const d = new Date(t); return Number.isNaN(+d) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };

const S = {
  tab: "new", door: "target", data: null, offlineAt: null,
  target: 3, risk: 40, day: "both", markets: [], picks: [], find: "", paste: "", pasteInfo: null,
  cur: null, locked: new Set(), open: new Set(), busy: false, notice: "",
  cases: load(LS.cases, []), stake: load(LS.stake, 10), fx: load(LS.fx, { sound: false }), sim: 0, replay: null, tickerId: 0, daily: null
};

// ---------- data ----------
async function loadData() {
  try {
    const r = await fetch("/api/slip-data", { headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(r.status);
    S.data = await r.json(); S.offlineAt = null;
    save(LS.data, { at: Date.now(), d: S.data });
  } catch {
    const c = load(LS.data, null);
    if (c && c.d) { S.data = c.d; S.offlineAt = c.at; } else S.data = null;
  }
}
const pool = () => (S.data ? poolOf(S.data.matches || [], { day: S.day, today: S.data.today, tomorrow: S.data.tomorrow, markets: S.markets }) : []);
const allLegs = () => pool().flatMap((x) => x.legs);

// ---------- feel ----------
function buzz(ms = 25) { if (S.fx.sound && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ } }
function toast(msg) { const t = $("#crToast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2200); }
function countUp(el, to, dec = 0, ms = 700) {
  if (!el) return; if (calm) { el.textContent = to.toFixed(dec); return; }
  const t0 = performance.now();
  (function f(n) { const k = Math.min(1, (n - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = (to * e).toFixed(dec); if (k < 1) requestAnimationFrame(f); })(t0);
}
function confetti() {
  if (calm) return;
  const box = document.createElement("div"); box.className = "cr-conf";
  const cols = ["#1f7a45", "#d8b467", "#b3261e", "#f7f0dc", "#8fb3e8"];
  for (let i = 0; i < 36; i++) { const p = document.createElement("i"); p.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % 5]};--dx:${(Math.random() - .5) * 160}px;--r:${Math.random() * 720}deg;animation-delay:${Math.random() * .25}s`; box.appendChild(p); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 1800);
}

// ---------- tabs, history ----------
function go(tab, push = true) {
  S.tab = tab;
  if (push) { try { history.pushState({ tab }, ""); } catch { /* ignore */ } }
  draw();
  sc().scrollTo(0, 0);
}
addEventListener("popstate", (e) => { S.tab = (e.state && e.state.tab) || "new"; draw(); });

// ---------- main drawing ----------
function draw() {
  const hasCase = !!S.cur;
  root.innerHTML = `
  <header class="cr-top"><a class="cr-back" href="/" aria-label="Back to GoalDossier">←</a><div class="cr-title"><b>The Case Room</b><small>${hasCase && S.tab === "case" ? "Case file open" : "Slips, investigated before kick-off"}</small></div>
    <button class="cr-fx" id="fxBtn" aria-pressed="${S.fx.sound}" title="Stamp vibration">${S.fx.sound ? "Vibrate on" : "Vibrate off"}</button></header>
  ${S.offlineAt ? `<p class="cr-off">Offline copy of matches from ${esc(new Date(S.offlineAt).toLocaleString())}. Odds may have moved.</p>` : ""}
  <main class="cr-main">${S.tab === "new" ? newTab() : S.tab === "case" ? caseTab() : archiveTab()}</main>
  <nav class="cr-tabs" aria-label="Case Room"><button data-tab="case" aria-current="${S.tab === "case"}"><i>▤</i>Case${hasCase ? `<em>${S.cur.legs.length}</em>` : ""}</button><button data-tab="new" aria-current="${S.tab === "new"}"><i>＋</i>New</button><button data-tab="archive" aria-current="${S.tab === "archive"}"><i>▦</i>Archive${S.cases.some((c) => c.status === "pending") ? `<em class="dot"></em>` : ""}</button></nav>`;
  if (S.tab === "case" && S.cur) afterCase();
}

// ---------- NEW tab ----------
const mkChips = () => Object.entries(MARKETS).map(([k, v]) => `<button class="cr-chip" data-mk="${k}" aria-pressed="${S.markets.includes(k)}">${v}</button>`).join("");
const sliderVal = (v) => Math.round((Math.log(v / ODDS_MIN) / Math.log(ODDS_MAX / ODDS_MIN)) * 100);
const fromSlider = (s) => +(ODDS_MIN * Math.pow(ODDS_MAX / ODDS_MIN, s / 100)).toFixed(2);

function newTab() {
  if (!S.data) return `<section class="cr-sheet"><h2>No matches loaded</h2><p>The match feed is waking up and there is no saved copy on this phone yet. Try again in a moment.</p><button class="cr-btn" id="retry">Try again</button></section>`;
  if (!(S.data.matches || []).length) return `<section class="cr-sheet"><h2>No prices yet</h2><p>There are no games with prices for today or tomorrow right now. Check back later.</p></section>`;
  const doors = [["target", "Set the odds", "Tell us the target"], ["pick", "Pick the games", "Build around yours"], ["paste", "Paste a slip", "Check one you were sent"]];
  const daily = S.daily ? dailyCard() : "";
  return `${daily}<div class="cr-doors" role="tablist">${doors.map(([k, a, b]) => `<button role="tab" aria-selected="${S.door === k}" data-door="${k}"><b>${a}</b><small>${b}</small></button>`).join("")}</div>
  <section class="cr-sheet">${S.door === "target" ? targetDoor() : S.door === "pick" ? pickDoor() : pasteDoor()}</section>
  <p class="cr-fine">Information only. No slip is guaranteed, and longer odds win less often. 18+. <a href="/responsible-gambling">Responsible gambling</a></p>`;
}
function dayChips() { return `<div class="cr-seg" role="group" aria-label="Day">${[["today", "Today"], ["tomorrow", "Tomorrow"], ["both", "Both days"]].map(([k, v]) => `<button data-day="${k}" aria-pressed="${S.day === k}">${v}</button>`).join("")}</div>`; }
function targetDoor() {
  const ri = riskInfo(S.risk);
  return `<h2>Open a case by target odds</h2>
  <label class="cr-l" for="tOdds">Target total odds</label>
  <div class="cr-oddsrow"><input id="tOdds" class="cr-num" type="number" inputmode="decimal" min="${ODDS_MIN}" max="${ODDS_MAX}" step="0.1" value="${S.target}"><input id="tSlide" type="range" min="0" max="100" value="${sliderVal(S.target)}" aria-label="Target odds slider"></div>
  <div class="cr-quick">${[2, 3, 5, 10, 20].map((n) => `<button data-q="${n}">${n}</button>`).join("")}</div>
  <label class="cr-l" for="tRisk">Risk dial: <b id="riskTxt">${ri.label}</b></label>
  <input id="tRisk" type="range" min="0" max="100" value="${S.risk}"><div class="cr-scale"><span>Careful</span><span>Bold</span></div>
  <label class="cr-l">Day</label>${dayChips()}
  <label class="cr-l">Markets <small>(none ticked means all)</small></label><div class="cr-chips">${mkChips()}</div>
  <button class="cr-btn big" id="openCase">Open the case</button>`;
}
function matchRows() {
  const q = S.find.trim().toLowerCase();
  const rows = pool().filter((x) => !q || `${x.m.h} ${x.m.a} ${x.lg}`.toLowerCase().includes(q)).slice(0, 60);
  if (!rows.length) return `<p class="cr-empty">No games match.</p>`;
  const has = (l) => S.picks.some((p) => p.id === l.id && p.k === l.k);
  return rows.map((x) => `<div class="cr-mrow"><div class="cr-mt"><b>${esc(x.m.h)} v ${esc(x.m.a)}</b><small>${esc(x.lg)} · ${esc(time(x.m.t))}</small></div><div class="cr-legs">${x.legs.filter((l) => l.pct >= 50).sort((a, b) => b.pct - a.pct).slice(0, 5).map((l) => `<button class="cr-leg${has(l) ? " on" : ""}" data-add="${l.id}|${l.k}"><span>${esc(l.label)}</span><b>${fmt(l.odd)}</b><i>${l.pct}%</i></button>`).join("")}</div></div>`).join("");
}
function pickDoor() {
  const t = S.picks.length ? makeCase(S.picks) : null;
  return `<h2>Build around your own games</h2><p class="cr-sub">Tap a pick to add it. Each tap shows the price and our chance.</p>
  ${dayChips()}<input id="finder" class="cr-find" type="search" placeholder="Search a team or league" value="${esc(S.find)}">
  <div id="mrows">${matchRows()}</div>
  <div class="cr-pickbar"><span><b>${S.picks.length}</b> picks${t ? ` · odds <b>${fmt(t.total)}</b> · chance <b>${t.chance}%</b>` : ""}</span><button class="cr-btn sm" id="pickCheck" ${S.picks.length ? "" : "disabled"}>Check them</button><button class="cr-btn sm alt" id="pickFill" ${S.picks.length ? "" : "disabled"}>Fill to ${fmt(+S.target)}</button><button class="cr-link" id="pickClear" ${S.picks.length ? "" : "hidden"}>Clear</button></div>`;
}
function pasteDoor() {
  const i = S.pasteInfo;
  return `<h2>Paste a slip someone sent you</h2><p class="cr-sub">One game per line, like “Arsenal v Chelsea over 2.5” or “Napoli to win”. We match the teams to today's and tomorrow's games and read the market from the words. Odds come from our feed, not from the message.</p>
  <textarea id="pasteBox" rows="6" placeholder="Home v Away over 2.5&#10;Team to win&#10;Home v Away btts">${esc(S.paste)}</textarea>
  <button class="cr-btn big" id="pasteGo">Investigate this slip</button>
  ${i ? `<p class="cr-sub">${i.legs.length ? `Found ${i.legs.length} game${i.legs.length > 1 ? "s" : ""}.` : "Could not match any line."} ${i.missed.length ? `Not recognised (${i.missed.length}): ${esc(i.missed.slice(0, 4).join(" · "))}. Only games with prices for today or tomorrow can be read.` : ""}</p>` : ""}`;
}
function dailyCard() {
  const c = S.daily;
  return `<button class="cr-daily" id="dailyOpen"><span class="cr-stamp ${verdict(c).cls} small">${verdict(c).v}</span><span><small>Case of the day</small><b>${c.legs.length} games · odds ${fmt(c.total)}</b><em>${c.chance}% chance · opens a careful file</em></span><i>→</i></button>`;
}

// ---------- investigation ----------
function investigate(make, label = "Investigating") {
  if (S.busy) return; S.busy = true;
  const lines = ["checking the prices…", "checking the model's chances…", "looking for the weak link…", "stamping the file…"];
  const ov = document.createElement("div"); ov.className = "cr-scan"; ov.innerHTML = `<div class="cr-lens"><svg viewBox="0 0 120 40" aria-hidden="true"><circle cx="20" cy="18" r="12" fill="none" stroke="#f7f0dc" stroke-width="4"/><line x1="29" y1="27" x2="40" y2="38" stroke="#f7f0dc" stroke-width="5" stroke-linecap="round"/></svg></div><p>${esc(label)}…<br><span id="scanTxt">${lines[0]}</span></p>`;
  document.body.appendChild(ov);
  let i = 0; const iv = setInterval(() => { i++; const e = $("#scanTxt"); if (e) e.textContent = lines[i % lines.length]; }, 260);
  setTimeout(() => {
    clearInterval(iv); ov.remove(); S.busy = false;
    const c = make();
    if (!c) { toast("Not enough strong games for that. Try a lower target or a bolder dial."); return; }
    S.cur = c; S.locked = new Set(); S.open = new Set(); S.replay = null; S.sim = 0;
    setHash(c); go("case"); buzz(35);
  }, calm ? 80 : 1050);
}
const opts = () => ({ target: S.target, risk: S.risk });
const tag = (c) => ({ ...c, day: S.day });
function openByTarget() {
  const t = Math.min(ODDS_MAX, Math.max(ODDS_MIN, +S.target || 3)); S.target = t;
  investigate(() => {
    const c = buildCase(pool(), opts());
    if (c && c.thr < riskInfo(S.risk).thr) S.notice = `To reach ${fmt(t)} we had to accept picks as low as ${c.thr}% chance.`; else S.notice = "";
    return c && tag(c);
  });
}

// ---------- CASE tab ----------
function ringHtml(score) { return `<div class="cr-ring" style="--p:${score}"><b id="ringNum">0</b><small>/100</small></div>`; }
function legCard(l, i, c) {
  const w = i === weakestIndex(c.legs) && c.legs.length > 1, fl = legFlags(l), key = `${l.id}${l.k}`, open = S.open.has(key), lock = S.locked.has(key);
  const m = l.match;
  const ex = open ? (S.data ? exhibitHtml(l) : "") : "";
  return `<article class="cr-leg-card${w ? " weak" : ""}${open ? " open" : ""}" style="--i:${i}" data-key="${key}">
    <div class="cr-lc-top" data-flip="${key}"><span class="cr-no">${String(i + 1).padStart(2, "0")}</span><div><b>${esc(m.h)} v ${esc(m.a)}</b><small>${esc(m.lg)} · ${esc(time(m.t))}</small><span class="cr-pk">${esc(l.pick)}</span></div><strong>${fmt(l.odd)}</strong></div>
    <div class="cr-bar"><i style="--w:${l.pct}%"></i></div>
    <p class="cr-why">${esc(why(l))}</p>
    ${fl.length ? `<p class="cr-flags">${fl.map((f) => `<span class="cr-flag">${esc(f.t)}</span>`).join("")}</p>` : ""}
    ${w ? `<p class="cr-thread"><span>Weakest link</span> This game carries the most risk in the file.</p>` : ""}
    ${ex}
    <div class="cr-lc-act"><button data-flip="${key}">${open ? "Close exhibit" : "Exhibit"}</button><button data-lock="${key}" aria-pressed="${lock}">${lock ? "Locked" : "Lock"}</button>${w ? `<button class="red" data-soft="${i}">Softer pick</button>` : ""}<button data-drop="${i}" aria-label="Remove game ${i + 1}">Remove</button></div></article>`;
}
function exhibitHtml(l) {
  const m = (S.data.matches || []).find((x) => x.id === l.id);
  const rows = m ? exhibit(m, l) : [];
  return `<div class="cr-exh"><b>Exhibit: the evidence</b>
    <div class="cr-cmp"><label>Our model <em>${l.pct}%</em></label><i style="--w:${l.pct}%"></i><label>Bookmaker's price <em>${l.fair == null ? "n/a" : l.fair + "%"}</em></label><i class="mk" style="--w:${l.fair || 0}%"></i></div>
    <p>At ${fmt(l.odd)} the price implies about ${Math.round(100 / l.odd)}%. ${l.pct * l.odd >= 100 ? "Our model rates the pick above its price." : "Our model rates the pick below its price, so you are paying a premium."}</p>
    ${rows.length ? `<p class="cr-sub">Other reads for this game:</p><ul>${rows.map((r) => `<li>${esc(r.pick)}: ${r.pct}% at ${fmt(r.odd)}</li>`).join("")}</ul>` : ""}
    <small>We hold prices and model chances for each game. Team form and head-to-head are not in this feed yet, so they are not shown.</small></div>`;
}
function caseTab() {
  const c = S.cur;
  if (!c) return `<section class="cr-sheet"><h2>No case open</h2><p>Open one from the New tab, or tap the case of the day.</p><button class="cr-btn" data-tab="new">Open a case</button></section>`;
  const v = verdict(c), cf = caseFlags(c), sc = strength(c), sim = simulate(c);
  const bk = sim.topBreaker >= 0 ? c.legs[sim.topBreaker] : null;
  const rp = S.replay;
  return `<section class="cr-folder"><div class="cr-tab-label">CASE ${String(seedOf(c.legs) % 9000 + 1000)}</div>
    <div class="cr-head"><div class="cr-stampbox"><span class="cr-stamp ${v.cls}" id="stamp">${v.v}</span></div>${ringHtml(sc)}</div>
    <div class="cr-facts"><div><small>Total odds</small><b id="fOdds">0.00</b></div><div><small>Real chance</small><b id="fCh">0</b><em>%</em></div><div><small>Lands about</small><b>1 in ${oneIn(c)}</b></div></div>
    <p class="cr-score">Case strength ${sc}/100 · ${c.legs.length} game${c.legs.length > 1 ? "s" : ""}</p>
    ${S.notice ? `<p class="cr-flag wide">${esc(S.notice)}</p>` : ""}
    ${cf.length ? `<p class="cr-flags">${cf.map((f) => `<span class="cr-flag">${esc(f.t)}</span>`).join("")}</p>` : ""}
    <div class="cr-actions"><button data-twin="safer">Safer twin</button><button data-twin="bolder">Bolder twin</button><button data-rebuild>Rebuild unlocked</button></div>
    <div class="cr-legs-list">${c.legs.map((l, i) => legCard(l, i, c)).join("")}</div>
    <h3 class="cr-h">100 tries</h3><p class="cr-sub">We ran this exact slip 100 times using each game's chance. Green tickets landed.</p>
    <div class="cr-grid" aria-label="${sim.wins} of 100 tries landed">${sim.tickets.map((w, i) => `<i class="${w ? "w" : "l"}" style="--i:${i}"></i>`).join("")}</div>
    <p class="cr-sub"><b>${sim.wins} of 100</b> landed${bk ? `. It broke most often on <b>${esc(bk.match.h)} v ${esc(bk.match.a)}</b> (${sim.breaks[sim.topBreaker]} times).` : "."} A real day can differ a lot from this.</p>
    <h3 class="cr-h">Match-day replay</h3>
    <div class="cr-replay" id="replay">${rp ? replayHtml(c, rp) : `<p class="cr-sub">Watch one possible match day, game by game, in kick-off order. It is one imagined day, not a forecast.</p>`}</div>
    <button class="cr-btn alt" id="playReplay">${rp ? "Play another day" : "Play a possible day"}</button>
    <h3 class="cr-h">Stake guard</h3>
    <div class="cr-stake"><label>Stake <input id="stake" class="cr-num sm" type="number" min="0" step="1" value="${S.stake}"></label><p>Possible return <b id="ret">${fmt(returnOf(c.total, S.stake))}</b> if every game lands. About ${100 - Math.round(c.chance)} times in 100 it does not.</p><small>Only stake what you can afford to lose.</small></div>
    <div class="cr-actions end"><button class="cr-btn" id="saveCase">Save to archive</button><button class="cr-btn alt" id="shareImg">Share picture</button><button class="cr-btn alt" id="copyTxt">Copy as text</button><button class="cr-btn alt" id="copyLink">Copy link</button></div>
  </section>`;
}
function replayHtml(c, rp) {
  return `<ol class="cr-rl">${c.legs.map((l, i) => { const st = rp.res[i]; const shown = i < rp.shown; return `<li class="${shown ? (st ? "w" : "l") : "wait"}"><time>${esc(time(l.match.t))}</time><span>${esc(l.match.h)} v ${esc(l.match.a)}<small>${esc(l.pick)}</small></span><b class="cr-st ${shown ? (st ? "w" : "l") : ""}">${shown ? (st ? "✔" : "✘") : "…"}</b></li>`; }).join("")}</ol>
    <p class="cr-sub">${rp.shown >= c.legs.length ? (rp.res.every(Boolean) ? "Every game landed on this imagined day." : `This imagined day, the slip fell at game ${rp.res.indexOf(false) + 1}.`) : "Playing…"}</p>`;
}
function afterCase() {
  const c = S.cur;
  countUp($("#fOdds"), c.total, 2); countUp($("#fCh"), c.chance, 0); countUp($("#ringNum"), strength(c), 0);
  if (!S.stamped) { S.stamped = true; }
}

// ---------- link, text, picture ----------
function setHash(c) { try { history.replaceState(history.state, "", "#c=" + c.legs.map((l) => `${l.id}.${l.k}`).join(",")); } catch { /* ignore */ } }
function fromHash() {
  const m = /#c=([\w.,]+)/.exec(location.hash); if (!m || !S.data) return null;
  const all = Object.fromEntries(allLegsFor("both").map((l) => [`${l.id}.${l.k}`, l]));
  const legs = m[1].split(",").map((k) => all[k]).filter(Boolean);
  return legs.length ? tag(makeCase(legs, { target: makeCase(legs).total, risk: 40 })) : null;
}
function allLegsFor(day) { return poolOf(S.data.matches || [], { day, today: S.data.today, tomorrow: S.data.tomorrow }).flatMap((x) => x.legs); }
function caseText(c) {
  const v = verdict(c);
  return ["GoalDossier case file", `${v.v} · ${c.legs.length} games · odds ${fmt(c.total)} · chance ${c.chance}%`, ...c.legs.map((l, i) => `${i + 1}. ${l.match.h} v ${l.match.a}: ${l.pick} @ ${fmt(l.odd)} (${l.pct}%)`), "Information only. Not a guarantee. 18+. Bet responsibly.", location.origin + "/build-slip" + location.hash].join("\n");
}
async function copy(txt, msg) { try { await navigator.clipboard.writeText(txt); toast(msg); } catch { const t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); toast(msg); } catch { toast("Copy not allowed here"); } t.remove(); } }
function drawCard(c, status) {
  const W = 1080, H = Math.min(2000, 640 + c.legs.length * 120 + 160), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), v = verdict(c);
  g.fillStyle = "#e9d8a6"; g.fillRect(0, 0, W, H); g.fillStyle = "#f7f0dc"; g.fillRect(40, 70, W - 80, H - 110);
  g.fillStyle = "#1d1a14"; g.font = "bold 44px 'Courier New', monospace"; g.fillText("GOALDOSSIER · CASE FILE", 80, 140);
  g.font = "28px 'Courier New', monospace"; g.fillStyle = "#6f6548"; g.fillText(`${c.legs.length} games · ${new Date().toLocaleDateString()}`, 80, 185);
  const col = status === "won" ? "#1f7a45" : status === "lost" ? "#b3261e" : v.cls === "strong" ? "#1f7a45" : v.cls === "fair" ? "#9a6b00" : "#b3261e";
  g.save(); g.translate(790, 250); g.rotate(-0.16); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 8; g.strokeRect(-150, -52, 300, 104); g.font = "bold 60px 'Courier New', monospace"; g.textAlign = "center"; g.fillText((status && status !== "pending" ? status : v.v).toUpperCase(), 0, 22); g.restore();
  g.textAlign = "left"; g.fillStyle = "#1d1a14"; g.font = "bold 120px Georgia, serif"; g.fillText(fmt(c.total), 80, 360);
  g.font = "30px Georgia, serif"; g.fillStyle = "#6f6548"; g.fillText("total odds", 80, 405); g.fillStyle = "#1d1a14"; g.font = "bold 70px Georgia, serif"; g.fillText(`${c.chance}%`, 560, 350); g.font = "30px Georgia, serif"; g.fillStyle = "#6f6548"; g.fillText("real chance", 560, 405);
  c.legs.forEach((l, i) => { const y = 480 + i * 120; g.strokeStyle = "#d9ceb0"; g.lineWidth = 2; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(80, y - 30); g.lineTo(W - 80, y - 30); g.stroke(); g.setLineDash([]); g.fillStyle = "#1d1a14"; g.font = "bold 36px Georgia, serif"; g.fillText(`${l.match.h} v ${l.match.a}`.slice(0, 34), 80, y + 18); g.font = "30px Georgia, serif"; g.fillStyle = "#0b6b3f"; g.fillText(`${l.pick} · ${l.pct}%`.slice(0, 40), 80, y + 62); g.textAlign = "right"; g.fillStyle = "#1d1a14"; g.font = "bold 44px Georgia, serif"; g.fillText(fmt(l.odd), W - 80, y + 40); g.textAlign = "left"; });
  g.fillStyle = "#6f6548"; g.font = "24px Georgia, serif"; g.fillText("Information only. Not a guarantee. 18+. Bet responsibly.", 80, H - 70);
  return cv;
}
async function sharePicture(c, status) {
  const cv = drawCard(c, status);
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  if (!blob) return toast("Could not make the picture");
  const file = new File([blob], "goaldossier-case.png", { type: "image/png" });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: "GoalDossier case file" }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "goaldossier-case.png"; document.body.appendChild(a); a.click(); a.remove(); toast("Picture saved");
}

// ---------- archive ----------
const scoreText = (r) => (r.score ? ` ${r.score}` : "");
function archiveTab() {
  const list = S.cases;
  const rec = recordBands(list), done = list.filter((c) => c.status === "won" || c.status === "lost");
  const wins = done.filter((c) => c.status === "won").length;
  return `<section class="cr-sheet"><h2>Archive</h2><p class="cr-sub">Saved on this phone only. Pending cases are marked from real scores each time you open this page.</p>
  <div class="cr-record"><div><b>${list.length}</b><small>cases</small></div><div><b>${wins}</b><small>won</small></div><div><b>${done.length - wins}</b><small>lost</small></div></div>
  ${done.length ? `<table class="cr-band"><thead><tr><th>Odds</th><th>Closed</th><th>Won</th></tr></thead><tbody>${rec.map((r) => `<tr><td>${r.name}</td><td>${r.n}</td><td>${r.won}</td></tr>`).join("")}</tbody></table>` : ""}</section>
  ${list.length ? list.map(archiveCard).join("") : `<section class="cr-sheet"><p>Nothing saved yet. Open a case and tap Save to archive.</p></section>`}`;
}
function archiveCard(c, i) {
  const st = c.status || "pending";
  const moved = (c.moved || []).map((m) => `<li>${esc(m)}</li>`).join("");
  return `<article class="cr-arc ${st}"><div class="cr-arc-h"><span class="cr-stamp ${st === "won" ? "strong" : st === "lost" ? "risky" : "fair"} small">${st.toUpperCase()}</span><div><b>${c.legs.length} games · odds ${fmt(c.total)}</b><small>${esc(new Date(c.at).toLocaleDateString())} · chance ${c.chance}%</small></div></div>
  <ul class="cr-arc-l">${c.legs.map((l, j) => { const r = (c.res || [])[j] || { st: "pending" }; return `<li class="${r.st}"><span>${esc(l.match.h)} v ${esc(l.match.a)}<small>${esc(l.pick)}${esc(scoreText(r))}</small></span><b>${r.st === "won" ? "✔" : r.st === "lost" ? "✘" : r.st === "check" ? "?" : "…"}</b></li>`; }).join("")}</ul>
  ${moved ? `<p class="cr-flag wide">Odds moved</p><ul class="cr-mv">${moved}</ul>` : ""}
  ${(c.res || []).some((r) => r.st === "check") ? `<p class="cr-sub">“?” means the final score is in but this pick cannot be judged automatically.</p>` : ""}
  <div class="cr-actions"><button data-aopen="${i}">Open file</button><button data-ashare="${i}">Share picture</button><button data-adel="${i}">Delete</button></div></article>`;
}
async function refreshArchive() {
  const pend = S.cases.filter((c) => c.status !== "won" && c.status !== "lost");
  if (!pend.length) return;
  const ids = [...new Set(pend.flatMap((c) => c.legs.map((l) => l.id)))].slice(0, 80);
  let scores = {};
  try { const r = await fetch("/api/case-results?ids=" + ids.join(","), { headers: { accept: "application/json" } }); if (r.ok) scores = (await r.json()).scores || {}; } catch { /* offline */ }
  let changed = false, wonNow = false;
  for (const c of pend) {
    const m = markCase(c, scores);
    if (m.status !== c.status || JSON.stringify(m.res) !== JSON.stringify(c.res)) { if (m.status === "won" && !c.celebrated) { wonNow = true; c.celebrated = true; } c.res = m.res; c.status = m.status; changed = true; }
    // odds moved alert for games still to come
    if (S.data && c.status === "pending") {
      const now = Object.fromEntries(allLegsFor("both").map((l) => [`${l.id}.${l.k}`, l]));
      const mv = c.legs.map((l) => { const n = now[`${l.id}.${l.k}`]; return n && Math.abs(n.odd - l.odd) >= 0.05 ? `${l.match.h} v ${l.match.a}: ${fmt(l.odd)} → ${fmt(n.odd)} (chance now ${n.pct}%)` : null; }).filter(Boolean);
      if (JSON.stringify(mv) !== JSON.stringify(c.moved || [])) { c.moved = mv; changed = true; }
    }
  }
  if (changed) { save(LS.cases, S.cases); if (S.tab === "archive") draw(); if (wonNow) { confetti(); buzz(60); } }
}

// ---------- replay ----------
function playReplay() {
  const c = S.cur, r = rng((Date.now() & 0xffff) + seedOf(c.legs));
  const res = c.legs.map((l) => r() * 100 < l.pct);
  S.replay = { res, shown: 0 }; const id = ++S.tickerId;
  const step = () => {
    if (id !== S.tickerId || S.tab !== "case" || !S.replay) return;
    S.replay.shown++; const el = $("#replay"); if (el) el.innerHTML = replayHtml(c, S.replay);
    const last = $$(".cr-rl li")[S.replay.shown - 1]; if (last) last.classList.add("stamp");
    buzz(res[S.replay.shown - 1] ? 20 : 45);
    if (S.replay.shown < c.legs.length) setTimeout(step, calm ? 120 : 650); else { const b = $("#playReplay"); if (b) b.textContent = "Play another day"; }
  };
  const el = $("#replay"); if (el) el.innerHTML = replayHtml(c, S.replay); setTimeout(step, 300);
}

// ---------- events ----------
root.addEventListener("click", (e) => {
  const t = e.target.closest("button, a, [data-flip]"); if (!t) return;
  const d = t.dataset;
  if (d.tab) return go(d.tab);
  if (t.id === "fxBtn") { S.fx.sound = !S.fx.sound; save(LS.fx, S.fx); buzz(30); return draw(); }
  if (t.id === "retry") { return loadData().then(draw); }
  if (d.door) { S.door = d.door; return draw(); }
  if (d.day) { S.day = d.day; return draw(); }
  if (d.mk) { S.markets = S.markets.includes(d.mk) ? S.markets.filter((x) => x !== d.mk) : [...S.markets, d.mk]; if (S.tab === "new") draw(); return; }
  if (d.q) { S.target = +d.q; return draw(); }
  if (t.id === "openCase") return openByTarget();
  if (t.id === "dailyOpen") { S.cur = S.daily; S.locked = new Set(); S.open = new Set(); S.replay = null; S.notice = ""; setHash(S.cur); return go("case"); }
  if (d.add) { const [id, k] = d.add.split("|"); const leg = allLegs().find((l) => String(l.id) === id && l.k === k); if (!leg) return;
    const same = S.picks.findIndex((p) => String(p.id) === id); if (same >= 0 && S.picks[same].k === k) S.picks.splice(same, 1); else if (same >= 0) S.picks[same] = leg; else S.picks.push(leg);
    buzz(12); const y = sc().scrollTop; draw(); sc().scrollTop = y; return; }
  if (t.id === "pickClear") { S.picks = []; return draw(); }
  if (t.id === "pickCheck") return investigate(() => tag(makeCase(S.picks, { target: makeCase(S.picks).total, risk: 40 })), "Checking your picks");
  if (t.id === "pickFill") { const keep = [...S.picks]; return investigate(() => { const c = buildCase(pool(), { ...opts(), keep }); S.notice = ""; return c && tag(c); }, "Filling the case"); }
  if (t.id === "pasteGo") { S.paste = $("#pasteBox").value; const r = parsePaste(S.paste, S.data.matches || []); S.pasteInfo = r; if (!r.legs.length) return draw();
    return investigate(() => { S.notice = r.missed.length ? `${r.missed.length} line${r.missed.length > 1 ? "s were" : " was"} not recognised and left out.` : ""; return tag(makeCase(r.legs, { target: makeCase(r.legs).total, risk: 40 })); }, "Reading the slip"); }
  // case actions
  const c = S.cur;
  if (d.flip) { const k = d.flip; S.open.has(k) ? S.open.delete(k) : S.open.add(k); return keepScroll(); }
  if (d.lock) { const k = d.lock; S.locked.has(k) ? S.locked.delete(k) : S.locked.add(k); return keepScroll(); }
  if (d.drop !== undefined) { if (c.legs.length < 2) return toast("A case needs at least one game"); const legs = c.legs.filter((_, i) => i !== +d.drop); S.cur = { ...makeCase(legs, c), day: c.day }; S.notice = ""; setHash(S.cur); return draw(); }
  if (d.soft !== undefined) { const r = softer(c, +d.soft, pool()); if (!r) return toast("No softer pick fits without changing the odds a lot"); const el = t.closest(".cr-leg-card"); if (el && !calm) el.classList.add("flipout"); setTimeout(() => { S.cur = { ...r.next, day: c.day }; S.notice = ""; setHash(S.cur); draw(); toast(`Swapped for ${r.leg.pick} (${r.leg.pct}%)`); buzz(30); }, calm ? 0 : 280); return; }
  if (d.twin) { const r = twin(pool(), c, d.twin); if (!r) return toast(`No ${d.twin} twin found for this target`); S.cur = tag(r); S.notice = ""; setHash(S.cur); S.replay = null; return draw(); }
  if (t.hasAttribute("data-rebuild")) { const keep = c.legs.filter((l) => S.locked.has(`${l.id}${l.k}`)); if (!keep.length) return toast("Lock the games you want to keep first"); const r = buildCase(pool(), { target: c.target || c.total, risk: c.risk ?? 40, keep, noise: 0.6 }); if (!r) return toast("Could not rebuild around those"); S.cur = tag(r); setHash(S.cur); return draw(); }
  if (t.id === "playReplay") return playReplay();
  if (t.id === "saveCase") { const key = (x) => x.legs.map((l) => l.id + l.k).sort().join(); if (S.cases.some((x) => key(x) === key(c))) return toast("Already in the archive"); S.cases.unshift({ at: Date.now(), legs: c.legs, total: c.total, chance: c.chance, status: "pending", res: [] }); S.cases = S.cases.slice(0, 60); save(LS.cases, S.cases); toast("Saved to archive"); buzz(30); return draw(); }
  if (t.id === "shareImg") return sharePicture(c);
  if (t.id === "copyTxt") return copy(caseText(c), "Copied as text");
  if (t.id === "copyLink") return copy(location.origin + "/build-slip" + location.hash, "Link copied");
  // archive actions
  if (d.aopen !== undefined) { const a = S.cases[+d.aopen]; S.cur = makeCase(a.legs, { target: a.total, risk: 40 }); S.cur.day = "both"; S.notice = ""; S.locked = new Set(); S.open = new Set(); S.replay = null; setHash(S.cur); return go("case"); }
  if (d.ashare !== undefined) { const a = S.cases[+d.ashare]; return sharePicture(a, a.status); }
  if (d.adel !== undefined) { S.cases.splice(+d.adel, 1); save(LS.cases, S.cases); return draw(); }
});
function keepScroll() { const y = sc().scrollTop; draw(); sc().scrollTop = y; }
root.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "tOdds") { S.target = +t.value || S.target; const s = $("#tSlide"); if (s && S.target >= ODDS_MIN && S.target <= ODDS_MAX) s.value = sliderVal(S.target); }
  else if (t.id === "tSlide") { S.target = fromSlider(+t.value); const n = $("#tOdds"); if (n) n.value = S.target; }
  else if (t.id === "tRisk") { S.risk = +t.value; $("#riskTxt").textContent = riskInfo(S.risk).label; }
  else if (t.id === "finder") { S.find = t.value; $("#mrows").innerHTML = matchRows(); }
  else if (t.id === "stake") { S.stake = Math.max(0, +t.value || 0); save(LS.stake, S.stake); $("#ret").textContent = fmt(returnOf(S.cur.total, S.stake)); }
  else if (t.id === "pasteBox") S.paste = t.value;
});

// ---------- start ----------
(async function start() {
  root.innerHTML = `<div class="cr-loading"><div class="cr-lens"><svg viewBox="0 0 120 40" aria-hidden="true"><circle cx="20" cy="18" r="12" fill="none" stroke="#1d1a14" stroke-width="4"/><line x1="29" y1="27" x2="40" y2="38" stroke="#1d1a14" stroke-width="5" stroke-linecap="round"/></svg></div><p>Opening the case room…</p></div>`;
  await loadData();
  if (S.data) {
    const dp = poolOf(S.data.matches || [], { day: "today", today: S.data.today, tomorrow: S.data.tomorrow });
    const c = dp.length ? buildCase(dp, { target: 3, risk: 20 }) : null; if (c) S.daily = { ...c, day: "today" };
    const h = fromHash(); if (h) { S.cur = h; S.tab = "case"; }
  }
  try { history.replaceState({ tab: S.tab }, ""); } catch { /* ignore */ }
  draw();
  refreshArchive();
})();
