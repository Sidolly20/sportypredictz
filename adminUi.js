// adminUi.js - the admin panel's pages. Pure HTML builders: server.js gathers the data and passes it in.
// Self-contained (no external fonts or scripts) and never indexed.

import { esc } from "./logic.js";

const CSS = `
:root{--navy:#0b1220;--navy2:#131c30;--ink:#0f172a;--mute:#64748b;--line:#e2e8f0;--bg:#f3f5f9;--card:#fff;--gold:#b8923a;--gold-d:#8f6f26;--ok:#15803d;--okbg:#dcfce7;--warn:#a16207;--warnbg:#fef3c7;--bad:#b91c1c;--badbg:#fee2e2;--blue:#1d4ed8;--blue-bg:#e0e7ff}
*{box-sizing:border-box}html,body{margin:0}body{font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg)}
a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}
.app{display:grid;grid-template-columns:248px 1fr;min-height:100vh}
.side{background:var(--navy);color:#cbd5e1;padding:20px 14px;position:sticky;top:0;height:100vh;overflow:auto}
.brand{display:flex;align-items:center;gap:10px;padding:4px 10px 18px;border-bottom:1px solid #1e293b;margin-bottom:14px}
.brand i{width:30px;height:30px;border-radius:9px;background:#f4efe4;border:2px solid var(--gold);display:block}
.brand b{display:block;color:#fff;font-size:15px;letter-spacing:.2px}.brand small{color:#94a3b8;font-size:11px;text-transform:uppercase;letter-spacing:.8px}
.nav-h{font-size:11px;text-transform:uppercase;letter-spacing:.9px;color:#64748b;margin:18px 10px 6px}
.nav a,.nav button{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:9px 12px;border-radius:9px;color:#cbd5e1;font:inherit;background:none;border:0;cursor:pointer;text-align:left;text-decoration:none}
.nav a:hover,.nav button:hover{background:var(--navy2);color:#fff;text-decoration:none}
.nav a.on{background:var(--navy2);color:#fff;box-shadow:inset 3px 0 0 var(--gold)}
.nav em{font-style:normal;font-size:11px;color:#94a3b8;background:#1e293b;border-radius:99px;padding:1px 8px}
.main{padding:28px 34px 60px;max-width:1180px;width:100%}
.top{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:22px}
h1{font-size:24px;margin:0;letter-spacing:-.2px}.sub{color:var(--mute);margin:4px 0 0}
h2{font-size:15px;margin:0}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px;box-shadow:0 1px 2px rgba(15,23,42,.04)}
.card-h{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap}
.grid{display:grid;gap:16px}.g4{grid-template-columns:repeat(4,1fr)}.g3{grid-template-columns:repeat(3,1fr)}.g2{grid-template-columns:repeat(2,1fr)}
.kpi small{display:block;color:var(--mute);font-size:12px;text-transform:uppercase;letter-spacing:.6px}
.kpi b{display:block;font-size:26px;margin-top:4px;letter-spacing:-.4px}
.badge{display:inline-block;padding:2px 10px;border-radius:99px;font-size:12px;font-weight:600}
.b-ok{background:var(--okbg);color:var(--ok)}.b-warn{background:var(--warnbg);color:var(--warn)}.b-bad{background:var(--badbg);color:var(--bad)}.b-blue{background:var(--blue-bg);color:var(--blue)}.b-grey{background:#e2e8f0;color:#475569}
.btn{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:9px;border:1px solid var(--line);background:#fff;color:var(--ink);font:inherit;font-weight:600;cursor:pointer;text-decoration:none}
.btn:hover{background:#f8fafc;text-decoration:none}
.btn.pri{background:var(--navy);border-color:var(--navy);color:#fff}.btn.pri:hover{background:var(--navy2)}
.btn.gold{background:var(--gold);border-color:var(--gold);color:#fff}.btn.gold:hover{background:var(--gold-d)}
.btn.dng{color:var(--bad);border-color:#fecaca}.btn.dng:hover{background:var(--badbg)}
.btn.sm{padding:5px 10px;font-size:13px}.btn[disabled]{opacity:.45;cursor:default}
table{width:100%;border-collapse:collapse}th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.7px;color:var(--mute);padding:8px 10px;border-bottom:1px solid var(--line)}
td{padding:10px;border-bottom:1px solid #eef1f6;vertical-align:middle}tr:last-child td{border-bottom:0}
td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.mt small{display:block;color:var(--mute)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:18px}
.tab{padding:8px 14px;border-radius:99px;border:1px solid var(--line);background:#fff;color:var(--ink);font-weight:600;text-decoration:none}
.tab:hover{text-decoration:none;background:#f8fafc}.tab.on{background:var(--navy);border-color:var(--navy);color:#fff}.tab small{opacity:.7;font-weight:500;margin-left:6px}
.pills{display:flex;gap:6px;flex-wrap:wrap}.pill{padding:6px 12px;border-radius:8px;border:1px solid var(--line);background:#fff;color:var(--ink);font-size:13px;text-decoration:none}
.pill:hover{text-decoration:none;background:#f8fafc}.pill.on{background:var(--gold);border-color:var(--gold);color:#fff}.pill small{opacity:.75;margin-left:5px}
.flash{padding:11px 14px;border-radius:10px;background:var(--okbg);color:#14532d;border:1px solid #bbf7d0;margin-bottom:18px;font-weight:600}
.note{padding:11px 14px;border-radius:10px;background:var(--warnbg);color:#713f12;border:1px solid #fde68a;margin:0 0 14px}
.empty{padding:26px;text-align:center;color:var(--mute)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}form.inl{display:inline}
dl{display:grid;grid-template-columns:170px 1fr;gap:8px 14px;margin:0}dt{color:var(--mute)}dd{margin:0}
.login{min-height:100vh;display:grid;place-items:center;background:var(--navy);padding:20px}
.login .card{width:100%;max-width:380px;padding:30px}.login h1{font-size:20px;margin:14px 0 4px}
.login input{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:9px;font:inherit;margin:6px 0 14px}
.login .brand{border:0;padding:0;margin:0}.login .brand b,.login .brand small{color:var(--ink)}.login .brand small{color:var(--mute)}
.scroll{overflow-x:auto}
@media(max-width:980px){.app{grid-template-columns:1fr}.side{position:static;height:auto}.nav{display:flex;flex-wrap:wrap;gap:4px}.nav a,.nav button{width:auto}.nav-h{display:none}.main{padding:20px 14px 50px}.g4,.g3{grid-template-columns:repeat(2,1fr)}.g2{grid-template-columns:1fr}}
@media(max-width:520px){.g4,.g3{grid-template-columns:1fr}dl{grid-template-columns:1fr}}
.day{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:18px}
.day a{display:block;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:#fff;color:var(--ink);text-decoration:none}
.day a:hover{background:#f8fafc;text-decoration:none}.day a.on{border-color:var(--navy);box-shadow:0 0 0 2px var(--navy) inset}
.day small{display:block;color:var(--mute);font-size:12px;text-transform:uppercase;letter-spacing:.6px}.day b{display:block;margin:2px 0 4px;font-size:15px}.day span{font-size:13px;color:var(--mute)}
label.f{display:block;font-weight:600;margin:0 0 14px}label.f small{display:block;font-weight:400;color:var(--mute);margin-top:2px}
.f input[type=text],.f input[type=date],.f select,.f textarea{width:100%;margin-top:6px;padding:10px 12px;border:1px solid var(--line);border-radius:9px;font:inherit;background:#fff}
.f textarea{min-height:76px;resize:vertical}
.chk{display:flex;align-items:center;gap:10px;font-weight:600;margin:0 0 14px}.chk input{width:18px;height:18px}
.np{border-radius:10px;padding:12px 44px 12px 16px;font-size:14px;position:relative;text-align:center}
.np a{font-weight:700;text-decoration:underline;color:inherit}
.np i{position:absolute;right:14px;top:50%;transform:translateY(-50%);font-style:normal;font-size:20px;opacity:.7}
.np-info{background:#1a2744;color:#eeeae0}.np-info a{color:#d8b467}.np-promo{background:linear-gradient(90deg,#b8933f,#e9c46a);color:#1a1300}.np-warning{background:#3a1d1b;color:#ffd9d4}

.savechip{position:fixed;right:18px;bottom:18px;padding:9px 16px;border-radius:99px;background:#0b1220;color:#fff;font-weight:600;box-shadow:0 6px 20px rgba(15,23,42,.25);opacity:0;transform:translateY(8px);transition:.2s;pointer-events:none;z-index:50}
.savechip.show{opacity:1;transform:none}.savechip.ok{background:#15803d}.savechip.bad{background:#b91c1c}
@media(max-width:700px){.day{grid-template-columns:1fr}}
.ed-grid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:16px;align-items:start}
@media(max-width:980px){.ed-grid{grid-template-columns:1fr}}
.f textarea.big{min-height:420px;font:15px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.f textarea.mid{min-height:96px}
.pv{background:#fff;border:1px solid var(--line);border-radius:12px;padding:6px 22px 14px;margin-top:16px}
.pv h2{font-size:18px;margin:22px 0 8px}.pv p,.pv li{font-size:15px;line-height:1.65;margin:0 0 12px}.pv blockquote{border-left:3px solid var(--gold);margin:12px 0;padding-left:14px;color:var(--mute)}
.fs{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:10px;background:#fff}
.fs summary{cursor:pointer;font-weight:600}.fs summary small{display:block;color:var(--mute);font-weight:400}
.fs pre{white-space:pre-wrap;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;background:#f8fafc;border-radius:8px;padding:10px;margin:10px 0}
.news-i{padding:12px 0;border-bottom:1px solid #eef1f6}.news-i:last-child{border-bottom:0}.news-i b a{color:var(--ink)}
.news-i p{margin:4px 0 8px;color:var(--mute)}
.f textarea.notes{min-height:170px}
.chk-l{margin:0;padding-left:18px;color:var(--mute)}.chk-l li{margin-bottom:6px}

`;


export const ADMIN_JS = [
"(function () {",
"  var queue = [], busy = false, token = 0;",
"  var chip = document.createElement('div');",
"  chip.className = 'savechip'; chip.setAttribute('role', 'status'); document.body.appendChild(chip);",
"  var hideTimer = null;",
"  function say(text, cls) { chip.textContent = text; chip.className = 'savechip show ' + (cls || ''); clearTimeout(hideTimer); if (cls === 'ok') hideTimer = setTimeout(function () { chip.className = 'savechip'; }, 2200); }",
"  function pending() { return queue.length + (busy ? 1 : 0); }",
"  function swap(doc) {",
"    ['live-tabs', 'live-days', 'live-kpi', 'live-slip', 'live-list'].forEach(function (id) {",
"      var a = document.getElementById(id), b = doc.getElementById(id);",
"      if (a && b) a.innerHTML = b.innerHTML;",
"    });",
"  }",
"  function refresh() {",
"    var mine = ++token;",
"    return fetch(location.href, { credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } })",
"      .then(function (r) { return r.text(); })",
"      .then(function (html) {",
"        if (mine !== token || queue.length || busy) return;",
"        swap(new DOMParser().parseFromString(html, 'text/html'));",
"      }).catch(function () { /* the next click refreshes again */ });",
"  }",
"  function pump() {",
"    if (busy) return;",
"    busy = true;",
"    var failed = 0;",
"    (function next() {",
"      var job = queue.shift();",
"      if (!job) { busy = false; refresh().then(function () { say(failed ? 'Some changes could not be saved' : 'All changes saved', failed ? 'bad' : 'ok'); }); return; }",
"      say('Saving ' + (pending()) + '...', '');",
"      fetch(job.url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'fetch' }, body: job.body })",
"        .then(function (r) { return r.json(); })",
"        .then(function (j) { if (!j.ok) failed++; })",
"        .catch(function () { failed++; })",
"        .then(next);",
"    })();",
"  }",
"  function recalc() {",
"    var rows = document.querySelectorAll('#live-slip tbody tr[data-odd]'), n = 0, total = 1, chance = 1;",
"    Array.prototype.forEach.call(rows, function (r) {",
"      if (r.style.display === 'none') return;",
"      n++; total *= Number(r.getAttribute('data-odd')) || 1;",
"      chance *= (Number(r.getAttribute('data-pct')) / 100) || 1;",
"    });",
"    var set = function (k, v) { var el = document.querySelector('#live-kpi [data-k=\"' + k + '\"]'); if (el) el.textContent = v; };",
"    set('total', n ? total.toFixed(2) : '\u2013'); set('legs', String(n)); set('chance', n ? Math.round(chance * 100) + '%' : '\u2013');",
"    var tab = document.querySelector('#live-tabs .tab.on small'); if (tab) tab.textContent = n ? total.toFixed(2) : 'none';",
"  }",
"  function toBody(form) {",
"    var parts = [];",
"    Array.prototype.forEach.call(form.elements, function (el) { if (el.name) parts.push(encodeURIComponent(el.name) + '=' + encodeURIComponent(el.value)); });",
"    return parts.join('&');",
"  }",
"  function optimistic(form) {",
"    var action = form.getAttribute('action');",
"    var tr = form.closest('tr');",
"    if (action === '/admin/remove' && tr) { tr.style.display = 'none'; }",
"    if (action === '/admin/add' && tr) {",
"      var cell = form.parentNode; cell.innerHTML = '<span class=\"badge b-ok\">In slip</span>';",
"      var body = document.querySelector('#live-slip tbody');",
"      if (!body) {",
"        var empty = document.querySelector('#live-slip .empty');",
"        if (empty) { empty.outerHTML = '<div class=\"scroll\"><table><thead><tr><th>Match</th><th>Pick</th><th class=\"n\">Odds</th><th class=\"n\">Model</th><th></th></tr></thead><tbody></tbody></table></div>'; body = document.querySelector('#live-slip tbody'); }",
"      }",
"      if (body) Array.prototype.forEach.call(body.querySelectorAll('tr[data-mid=\"' + tr.getAttribute('data-mid') + '\"]'), function (old) { old.style.display = 'none'; });",
"      if (body) {",
"        var t = tr.children, row = document.createElement('tr');",
"        row.innerHTML = '<td class=\"mt\">' + t[1].innerHTML + '</td><td>' + t[2].innerHTML + '</td><td class=\"n\">' + t[3].innerHTML + '</td><td class=\"n\">' + t[4].innerHTML + '</td><td class=\"n\"><span class=\"badge b-grey\">Saving</span></td>';",
"        row.setAttribute('data-mid', tr.getAttribute('data-mid')); row.setAttribute('data-odd', tr.getAttribute('data-odd')); row.setAttribute('data-pct', tr.getAttribute('data-pct'));",
"        body.appendChild(row);",
"      }",
"    }",
"    if (action === '/admin/reset') { say('Resetting...', ''); }",
"    recalc();",
"  }",
"  document.addEventListener('submit', function (e) {",
"    var form = e.target;",
"    if (!form.matches || !form.matches('form[data-ajax]')) return;",
"    e.preventDefault();",
"    queue.push({ url: form.getAttribute('action'), body: toBody(form) });",
"    optimistic(form);",
"    pump();",
"  });",
"  window.addEventListener('beforeunload', function (e) { if (pending()) { e.preventDefault(); e.returnValue = ''; } });",
"})();"
].join("\n");

const doc = (title, inner) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} · GoalDossier Admin</title><style>${CSS}</style></head><body>${inner}<script src="/admin/ui.js" defer></script></body></html>`;

export function shell({ title, active, body, flash, slips = [] }) {
  const link = (href, label, key, extra = "") => `<a href="${href}" class="${active === key ? "on" : ""}">${label}${extra}</a>`;
  const nav = `<div class="nav-h">Overview</div>${link("/admin", "Dashboard", "dash")}
    <div class="nav-h">Accumulators</div>${slips.map((s) => link(`/admin/slips/${esc(s.slug)}`, esc(s.name), s.slug, s.manual ? "<em>manual</em>" : "<em>auto</em>")).join("")}
    <div class="nav-h">Blog</div>${link("/admin/blog/ideas", "Today's ideas", "blogi")}${link("/admin/blog", "Posts", "blog")}${link("/admin/blog/edit", "Write new article", "blogw")}${link("/admin/blog/review", "Weekend review", "blogr")}${link("/admin/blog/feeds", "Raw news feeds", "blogf")}
    <div class="nav-h">Site content</div>${link("/admin/potd", "Pick of the day", "potd")}${link("/admin/notice", "Notice bar", "notice")}
    <div class="nav-h">Channels</div>${link("/admin/ai-card", "AI card", "aic")}${link("/admin/telegram", "Telegram and X", "tg")}
    <div class="nav-h">Site</div><a href="/" target="_blank" rel="noopener">View website ↗</a><a href="/track-record" target="_blank" rel="noopener">Track record ↗</a>
    <form method="post" action="/admin/logout" style="margin-top:14px"><button type="submit">Log out</button></form>`;
  return doc(title, `<div class="app"><aside class="side"><div class="brand"><i></i><div><b>GoalDossier</b><small>Admin</small></div></div><nav class="nav">${nav}</nav></aside>
    <main class="main">${flash ? `<div class="flash">${esc(flash)}</div>` : ""}${body}</main></div>`);
}

export const loginPage = (msg = "") => doc("Log in", `<div class="login"><div class="card"><div class="brand"><i></i><div><b>GoalDossier</b><small>Admin</small></div></div>
  <h1>Sign in</h1><p class="sub">Enter the admin password.</p>${msg ? `<p class="note">${esc(msg)}</p>` : ""}
  <form method="post" action="/admin/login"><label>Password<input type="password" name="pw" autocomplete="current-password" required autofocus></label><button class="btn pri" style="width:100%;justify-content:center" type="submit">Log in</button></form></div></div>`);

export const offPage = () => doc("Admin is off", `<div class="login"><div class="card"><h1>Admin is switched off</h1><p class="sub">Add an environment variable called <b>ADMIN_PASSWORD</b> on your host, save, and reload this page.</p></div></div>`);

const odds = (n) => Number(n).toFixed(2);
const modeBadge = (manual) => (manual ? `<span class="badge b-blue">Hand-picked</span>` : `<span class="badge b-grey">Automatic</span>`);

// ---------- dashboard ----------
export function dashboardPage({ slips, stats, tg, flash, saveWarn }) {
  const kpi = (label, v) => `<div class="card kpi"><small>${esc(label)}</small><b>${esc(v)}</b></div>`;
  const cards = slips.map((s) => `<div class="card"><div class="card-h"><h2>${esc(s.name)}</h2>${modeBadge(s.manual)}</div>
    ${s.legs ? `<div class="row" style="gap:22px"><div><small class="sub">Total odds</small><div style="font-size:24px;font-weight:700">${odds(s.total)}</div></div><div><small class="sub">Legs</small><div style="font-size:24px;font-weight:700">${s.legs}</div></div></div>`
      : `<p class="sub">No slip yet. Not enough games with prices.</p>`}
    ${s.note ? `<p class="note" style="margin-top:12px">${esc(s.note)}</p>` : ""}
    <div class="row" style="margin-top:14px"><a class="btn pri sm" href="/admin/slips/${esc(s.slug)}">${s.manual ? "Edit slip" : "Pick games"}</a></div></div>`).join("");
  const tgBadge = !tg.enabled ? `<span class="badge b-bad">Bot token missing</span>` : tg.lastError ? `<span class="badge b-warn">Needs attention</span>` : `<span class="badge b-ok">Connected</span>`;
  return { title: "Dashboard", active: "dash", flash, body: `<div class="top"><div><h1>Dashboard</h1><p class="sub">Today's slips, channel status and site data at a glance.</p></div></div>
    ${saveWarn ? `<div class="note" style="margin-bottom:18px"><b>Check this:</b> ${esc(saveWarn)}</div>` : ""}
    <div class="grid g4" style="margin-bottom:18px">${kpi("Matches on the board", stats.board)}${kpi("Upcoming today", stats.today)}${kpi("Live now", stats.live)}${kpi("Slips hand-picked", `${slips.filter((s) => s.manual).length} of ${slips.length}`)}</div>
    <div class="card-h" style="margin:22px 0 10px"><h2>Accumulators</h2></div><div class="grid g2">${cards}</div>
    <div class="card" style="margin-top:18px"><div class="card-h"><h2>Telegram channel</h2>${tgBadge}</div>
      <dl><dt>Channel</dt><dd>${esc(tg.chat)}</dd><dt>Last morning post</dt><dd>${esc(tg.morningDay || "none yet")}</dd><dt>Results posted for</dt><dd>${esc(tg.resultsDay || "none yet")}</dd></dl>
      <div class="row" style="margin-top:14px"><a class="btn pri sm" href="/admin/telegram">Open Telegram and X</a></div></div>` };
}

// ---------- one slip ----------
export function slipPage({ cat, slips, acca, manual, target, markets, selected, list, day, days = [], flash }) {
  const dayIn = `<input type="hidden" name="day" value="${esc(day)}">`;
  const cur = days.find((x) => x.key === day) || { label: "Today", nice: "" };
  const legs = acca ? acca.legs : [];
  const chance = legs.length ? Math.round(legs.reduce((p, l) => p * (Number(l.pct) / 100 || 1), 1) * 100) : null;
  const tabs = slips.map((s) => `<a class="tab ${s.slug === cat.slug ? "on" : ""}" href="/admin/slips/${esc(s.slug)}?day=${esc(day)}">${esc(s.name)}<small>${s.legs ? odds(s.total) : "none"}</small></a>`).join("");
  const dayTabs = days.map((x) => `<a href="/admin/slips/${esc(cat.slug)}?day=${esc(x.key)}" class="${x.key === day ? "on" : ""}"><small>${esc(x.label)}</small><b>${esc(x.nice)}</b><span class="badge ${x.manual ? "b-blue" : "b-grey"}">${x.manual ? "Hand-picked" : "Automatic"}</span> <span>${x.games} games</span></a>`).join("");
  const kpi = (l, v, key) => `<div class="card kpi"><small>${l}</small><b${key ? ` data-k="${key}"` : ""}>${v}</b></div>`;
  const legRows = legs.map((l) => `<tr data-mid="${esc(l.id)}" data-odd="${Number(l.odd)}" data-pct="${Number.isFinite(l.pct) ? l.pct : ""}"><td class="mt"><b>${esc(l.home)} v ${esc(l.away)}</b><small>${esc(l.league)} · ${esc(l.when)}${l.score ? ` · ${esc(l.score)}` : ""}</small></td><td>${esc(l.label)}</td><td class="n">${odds(l.odd)}</td><td class="n">${Number.isFinite(l.pct) ? Math.round(l.pct) + "%" : "–"}</td>
    <td class="n"><form class="inl" data-ajax method="post" action="/admin/remove">${dayIn}<input type="hidden" name="slug" value="${esc(cat.slug)}"><input type="hidden" name="mid" value="${esc(l.id)}"><button class="btn dng sm" type="submit">Remove</button></form></td></tr>`).join("");
  const pills = markets.map((m) => `<a class="pill ${m.k === selected ? "on" : ""}" href="/admin/slips/${esc(cat.slug)}?day=${esc(day)}&cat=${encodeURIComponent(m.k)}">${esc(m.label)}<small>${m.count}</small></a>`).join("");
  const rows = list.map((g) => `<tr data-mid="${esc(String(g.choice).split("|")[0])}" data-odd="${Number(g.odd)}" data-pct="${Number.isFinite(g.pct) ? g.pct : ""}"><td class="n" style="text-align:left">${esc(g.when)}</td><td class="mt"><b>${esc(g.home)} v ${esc(g.away)}</b><small>${esc(g.league)}</small></td><td>${esc(g.pick)}</td><td class="n">${odds(g.odd)}</td><td class="n">${Number.isFinite(g.pct) ? Math.round(g.pct) + "%" : "–"}</td>
    <td class="n">${g.inSlip ? `<span class="badge b-ok">In slip</span>` : `<form class="inl" data-ajax method="post" action="/admin/add">${dayIn}<input type="hidden" name="slug" value="${esc(cat.slug)}"><input type="hidden" name="cat" value="${esc(selected)}"><input type="hidden" name="choice" value="${esc(g.choice)}"><button class="btn gold sm" type="submit">Add</button></form>`}</td></tr>`).join("");
  const longNote = !manual && legs.length > (cat.acca && cat.acca.legs ? cat.acca.legs + 1 : 4) ? `<p class="note">The automatic slip has ${legs.length} legs at low odds each. Hand-pick a shorter one for a tidier post.</p>` : "";
  return { title: cat.name, active: cat.slug, flash, body: `<div class="top"><div><h1>${esc(cat.name)}</h1><p class="sub">Pick a day, then a market, and add the games you want. A hand-picked slip goes live by itself on its own day, so you can set today, tomorrow and the day after in one go. A day you leave alone stays automatic.</p></div><div>${modeBadge(manual)}</div></div>
    <div class="tabs" id="live-tabs">${tabs}</div>
    <div class="day" id="live-days">${dayTabs}</div>
    <div class="grid g4" id="live-kpi" style="margin-bottom:18px">${kpi("Total odds", legs.length ? odds(acca.total) : "–", "total")}${kpi("Target", `≈ ${odds(target)}`)}${kpi("Legs", legs.length, "legs")}${kpi("Combined model chance", chance === null ? "–" : chance + "%", "chance")}</div>
    ${longNote}
    <div id="live-slip"><div class="card" style="margin-bottom:18px"><div class="card-h"><h2>Slip for ${esc(cur.label.toLowerCase())}${cur.nice ? `, ${esc(cur.nice)}` : ""}</h2>${manual ? `<form class="inl" data-ajax method="post" action="/admin/reset">${dayIn}<input type="hidden" name="slug" value="${esc(cat.slug)}"><button class="btn sm" type="submit">Go back to automatic</button></form>` : ""}</div>
      ${legs.length ? `<div class="scroll"><table><thead><tr><th>Match</th><th>Pick</th><th class="n">Odds</th><th class="n">Model</th><th></th></tr></thead><tbody>${legRows}</tbody></table></div>` : `<div class="empty">No slip yet. Not enough games with prices.</div>`}</div></div>
    <div id="live-list"><div class="card"><div class="card-h"><h2>Add games</h2></div><div class="pills" style="margin-bottom:14px">${pills}</div>
      ${selected ? (list.length ? `<p class="sub" style="margin:0 0 8px">${list.length} games for this market, strongest first, for ${esc(cur.label.toLowerCase())} only.</p><div class="scroll"><table><thead><tr><th>Kick-off</th><th>Match</th><th>Pick</th><th class="n">Odds</th><th class="n">Model</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty">No games with prices for this market right now.</div>`) : `<div class="empty">Choose a market above to see the games.</div>`}</div></div>` };
}

// ---------- Telegram and X ----------
export function telegramPage({ tg, xMorning, xResults, flash }) {
  const btn = (action, label, cls = "pri") => `<form class="inl" method="post" action="/admin/telegram/${action}"><button class="btn ${cls}" type="submit">${esc(label)}</button></form>`;
  const tgBadge = !tg.enabled ? `<span class="badge b-bad">Bot token missing</span>` : tg.lastError ? `<span class="badge b-warn">Needs attention</span>` : `<span class="badge b-ok">Connected</span>`;
  return { title: "Telegram and X", active: "tg", flash, body: `<div class="top"><div><h1>Telegram and X</h1><p class="sub">Morning picks and night results go to the channel by themselves. Use these tools to send now or to share on X.</p></div></div>
    <div class="grid g2"><div class="card"><div class="card-h"><h2>Telegram channel</h2>${tgBadge}</div>
      <dl><dt>Channel</dt><dd>${esc(tg.chat)}</dd><dt>Bot token</dt><dd>${tg.enabled ? "Set" : "Not set. Nothing will be posted."}</dd><dt>Your private X links</dt><dd>${tg.owner ? "Connected" : "Not connected yet. Use Connect my Telegram below."}</dd><dt>Memory</dt><dd>${esc(tg.storage)}</dd><dt>Last morning post</dt><dd>${esc(tg.morningDay || "none yet")}</dd><dt>Results posted for</dt><dd>${esc(tg.resultsDay || "none yet")}</dd>${tg.lastError ? `<dt>Last problem</dt><dd><span class="badge b-warn">${esc(tg.lastError)}</span></dd>` : ""}</dl></div>
    <div class="card"><div class="card-h"><h2>Send now</h2></div><p class="sub" style="margin-top:0">The pick of the day goes out by itself at the set time, and its result follows after the game. To get the private “Tap to post this on X” links: open your bot in Telegram, press Start, then press Connect my Telegram here. If you change a slip afterwards, post again here. A second post replaces the saved picks, so the night results follow the newest one.</p>
      <div class="row">${btn("connect", tg.owner ? "Reconnect my Telegram" : "Connect my Telegram", tg.owner ? "" : "pri")}${btn("test", "Send a test message", "")}${btn("morning", "Post today's picks")}${btn("results", "Post the results", "")}</div></div></div>
    <div class="card" style="margin-top:16px"><div class="card-h"><h2>Share on X</h2></div><p class="sub" style="margin-top:0">X only allows automatic posting on a paid plan, so these open X with the text already written. Check it, then press Post.</p>
      ${xMorning || xResults ? `<div class="row">${xMorning ? `<a class="btn pri" target="_blank" rel="noopener" href="${esc(xMorning)}">Open X with today's picks</a>` : ""}${xResults ? `<a class="btn" target="_blank" rel="noopener" href="${esc(xResults)}">Open X with the results</a>` : ""}</div>` : `<div class="empty" style="padding:10px 0 0;text-align:left">Post the day's picks first. The X links appear once picks have been posted.</div>`}</div>` };
}


// ---------- pick of the day (three days ahead) ----------
export function potdPage({ days, day, markets, selected, list, flash }) {
  const tabs = days.map((d) => `<a class="${d.key === day ? "on" : ""}" href="/admin/potd?day=${esc(d.key)}"><small>${esc(d.label)}</small><b>${esc(d.nice)}</b>${d.set
    ? `<span class="badge ${d.set.ok ? "b-ok" : "b-warn"}">${d.set.ok ? "Hand-picked" : "Match not found"}</span> <span>${d.set.ok ? `${esc(d.set.match)}, ${esc(d.set.pick)}` : "Pick again"}</span>`
    : `<span class="badge b-grey">Automatic</span> <span>${d.auto ? `${esc(d.auto.match)}, ${esc(d.auto.pick)}` : "No games yet"}</span>`}</a>`).join("");
  const cur = days.find((d) => d.key === day);
  const pills = [`<a class="pill ${selected ? "" : "on"}" href="/admin/potd?day=${esc(day)}">Model's strongest</a>`]
    .concat(markets.map((m) => `<a class="pill ${m.k === selected ? "on" : ""}" href="/admin/potd?day=${esc(day)}&cat=${encodeURIComponent(m.k)}">${esc(m.label)}<small>${m.count}</small></a>`)).join("");
  const rows = list.map((g) => `<tr><td class="n" style="text-align:left">${esc(g.when)}</td><td class="mt"><b>${esc(g.home)} v ${esc(g.away)}</b><small>${esc(g.league)}</small></td><td>${esc(g.pick)}</td><td class="n">${odds(g.odd)}</td><td class="n">${Number.isFinite(g.pct) ? Math.round(g.pct) + "%" : "–"}</td>
    <td class="n">${g.chosen ? `<span class="badge b-ok">Pick of the day</span>` : `<form class="inl" method="post" action="/admin/potd/set"><input type="hidden" name="day" value="${esc(day)}"><input type="hidden" name="cat" value="${esc(selected)}"><input type="hidden" name="choice" value="${esc(g.choice)}"><button class="btn gold sm" type="submit">Make pick of the day</button></form>`}</td></tr>`).join("");
  return { title: "Pick of the day", active: "potd", flash, body: `<div class="top"><div><h1>Pick of the day</h1><p class="sub">Choose the featured match for today and the next two days. Each one goes live by itself on its own day, so you do not have to remember each morning.</p></div></div>
    <div class="day">${tabs}</div>
    <div class="card"><div class="card-h"><h2>${esc(cur ? cur.label + ", " + cur.nice : "")}</h2>${cur && cur.set ? `<form class="inl" method="post" action="/admin/potd/clear"><input type="hidden" name="day" value="${esc(day)}"><button class="btn sm" type="submit">Go back to automatic</button></form>` : ""}</div>
      <div class="pills" style="margin-bottom:14px">${pills}</div>
      ${list.length ? `<div class="scroll"><table><thead><tr><th>Kick-off</th><th>Match</th><th>Pick</th><th class="n">Odds</th><th class="n">Model</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty">No games with prices for this day${selected ? " in this market" : ""} yet. Games for later days appear as the odds feed adds them.</div>`}</div>
    <p class="sub" style="margin-top:12px">The pick shows on the home page. If the chosen match is no longer on the board, the site falls back to the model's strongest pick.</p>` };
}

// ---------- notice bar ----------
export function noticePage({ n, live, flash }) {
  const v = n || { on: false, text: "", link: "", linkText: "Read more", style: "info", until: "", dismissible: true };
  const opt = (val, label) => `<option value="${val}" ${v.style === val ? "selected" : ""}>${label}</option>`;
  const prev = `<div class="np np-${esc(v.style)}">${v.text ? esc(v.text) : "Your message appears here."}${v.link ? ` <a href="#" onclick="return false">${esc(v.linkText)}</a>` : ""}${v.dismissible === false ? "" : "<i>&times;</i>"}</div>`;
  return { title: "Notice bar", active: "notice", flash, body: `<div class="top"><div><h1>Notice bar</h1><p class="sub">A short message across the top of every page: an announcement, a promotion or a warning.</p></div><div>${live ? `<span class="badge b-ok">Showing on the site</span>` : `<span class="badge b-grey">Not showing</span>`}</div></div>
    <div class="grid g2"><div class="card"><div class="card-h"><h2>Message</h2></div>
      <form method="post" action="/admin/notice/save">
        <label class="chk"><input type="checkbox" name="on" value="1" ${v.on ? "checked" : ""}> Show the notice on the site</label>
        <label class="f">Message<small>One or two short sentences, up to 220 characters.</small><textarea name="text" maxlength="220">${esc(v.text)}</textarea></label>
        <div class="grid g2"><label class="f">Link (optional)<small>A page like /predictions or a full https address.</small><input type="text" name="link" value="${esc(v.link)}" placeholder="/predictions/banker-picks"></label>
        <label class="f">Link text<input type="text" name="linkText" maxlength="40" value="${esc(v.linkText)}"></label></div>
        <div class="grid g2"><label class="f">Style<select name="style">${opt("info", "Info (navy)")}${opt("promo", "Promotion (gold)")}${opt("warning", "Warning (red)")}</select></label>
        <label class="f">Hide after<small>Optional. It switches itself off after this day.</small><input type="date" name="until" value="${esc(v.until)}"></label></div>
        <label class="chk"><input type="checkbox" name="dismissible" value="1" ${v.dismissible === false ? "" : "checked"}> Let visitors close it</label>
        <div class="row"><button class="btn pri" type="submit">Save notice</button></div>
      </form></div>
      <div class="card"><div class="card-h"><h2>Preview</h2></div>${prev}<p class="sub" style="margin-top:14px">This is how it looks at the top of the site. Visitors who close it do not see it again unless you change the message.</p></div></div>` };
}

export const render = (p) => shell(p);



// ---------- blog: today's ideas ----------
export function blogIdeasPage({ ideas, flash, warn, feedErrors = [], tg }) {
  const group = (kind, head, sub) => {
    const list = ideas.filter((i) => i.kind === kind);
    if (!list.length) return "";
    const card = (i) => `<div class="card" style="margin-bottom:14px"><div class="card-h"><h2>${esc(i.title)}</h2>${i.kind === "improve" ? `<a class="btn sm gold" href="/admin/blog/edit?slug=${encodeURIComponent(i.slug)}">Open it</a>` : `<a class="btn sm gold" href="/admin/blog/edit?idea=${encodeURIComponent(i.id)}">Start this article</a>`}</div>
      <p class="sub" style="margin:0 0 8px">${esc(i.why)}</p>
      ${(i.evidence || []).length ? `<details class="fs"><summary>Evidence gathered<small>${i.evidence.map((s) => esc(s.h)).join(" · ")}</small></summary>${i.evidence.map((s) => `<p style="margin:10px 0 4px"><b>${esc(s.h)}</b></p><ul class="chk-l">${s.lines.map((l) => `<li>${l.url ? `<a target="_blank" rel="noopener noreferrer" href="${esc(l.url)}">${esc(l.t)}</a>` : esc(l.t)}</li>`).join("")}</ul>`).join("")}</details>` : ""}</div>`;
    return `<div class="card-h" style="margin:22px 0 10px"><div><h2>${esc(head)}</h2><p class="sub" style="margin:2px 0 0">${esc(sub)}</p></div></div>${list.map(card).join("")}`;
  };
  const body = [
    group("roundup", "Round-up of our picks", "Built from the picks your site tracked. Honest reviews build trust."),
    group("preview", "Match previews to write", "Big games with no article yet, with the facts and the questions worth answering."),
    group("news", "News to react to", "Stories about teams playing soon. Read, close, and write your own take."),
    group("improve", "Improve what you have", "Small fixes that make existing articles stronger.")
  ].join("");
  return { title: "Today's ideas", active: "blogi", flash, body: `<div class="top"><div><h1>Today's ideas</h1><p class="sub">What is worth writing about now, with the evidence gathered. Press <b>Start this article</b> and the editor opens empty, with your site's facts in the private research notes.</p></div>
      <div class="row"><a class="btn" href="/admin/blog/ideas?refresh=1">Refresh news</a><form class="inl" method="post" action="/admin/blog/ideas/telegram"><button class="btn" type="submit" ${tg && tg.ready ? "" : "disabled"}>Send to my Telegram</button></form></div></div>
    ${warn ? `<div class="note"><b>Check this:</b> ${esc(warn)}</div>` : ""}
    ${feedErrors.length ? `<div class="note">Some news feeds did not answer: ${feedErrors.map((e) => esc(e.source)).join(", ")}. Match ideas still work from your own data.</div>` : ""}
    ${tg && !tg.ready ? `<p class="sub">Tip: connect your private Telegram (Telegram and X page) and this list also arrives on your phone every morning.</p>` : ""}
    ${body || `<div class="card"><div class="empty">No ideas right now. They appear when there are upcoming matches or news about teams that play soon.</div></div>`}` };
}

// ---------- blog: list of posts ----------
const ago = (iso) => { const d = Math.max(0, Date.now() - new Date(iso).getTime()), m = Math.round(d / 6e4); return m < 60 ? `${m || 1} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
export function blogListPage({ posts, filter, flash, warn, counts }) {
  const tabs = [["all", "All"], ["draft", "Drafts"], ["published", "Published"]].map(([k, l]) => `<a class="tab ${filter === k ? "on" : ""}" href="/admin/blog${k === "all" ? "" : `?s=${k}`}">${l}<small>${counts[k]}</small></a>`).join("");
  const rows = posts.map((p) => `<tr><td class="mt"><b>${esc(p.title)}</b><small>/news/${esc(p.slug)}</small></td><td>${p.status === "published" ? `<span class="badge b-ok">Published</span>` : `<span class="badge b-warn">Draft</span>`}</td><td class="n">${p.words}</td><td class="n">${esc(ago(p.updatedAt))}</td>
    <td class="n"><a class="btn sm" href="/admin/blog/edit?slug=${encodeURIComponent(p.slug)}">Edit</a>${p.status === "published" ? ` <a class="btn sm" target="_blank" rel="noopener" href="/news/${encodeURIComponent(p.slug)}">View</a>` : ""}</td></tr>`).join("");
  return { title: "Blog posts", active: "blog", flash, body: `<div class="top"><div><h1>Blog posts</h1><p class="sub">Write, edit and publish articles. Published articles appear at <b>/news</b> and in the sitemap.</p></div><div class="row"><a class="btn gold" href="/admin/blog/edit">Write new article</a><a class="btn" href="/admin/blog/ideas">Today's ideas</a><a class="btn" href="/admin/blog/feeds">Raw news feeds</a></div></div>
    ${warn ? `<div class="note"><b>Check this:</b> ${esc(warn)}</div>` : ""}
    <div class="tabs">${tabs}</div>
    <div class="card">${posts.length ? `<div class="scroll"><table><thead><tr><th>Article</th><th>Status</th><th class="n">Words</th><th class="n">Changed</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty">Nothing here yet. Press <b>Write new article</b>, or open <b>Raw news feeds</b> to pick a story to write about.</div>`}</div>` };
}

// ---------- blog: the editor ----------
export function blogEditPage({ post, isNew, flash, warn, problems = [], preview = "", sheets = [], words = 0, matchOptions = [], selMatch = "" }) {
  const p = post;
  const mo = [`<option value="">No related match</option>`].concat(matchOptions.map((m) => `<option value="${esc(m.path)}|${esc(m.label)}" ${selMatch === m.path ? "selected" : ""}>${esc(m.label)}</option>`)).join("");
  const sheetHtml = sheets.length ? sheets.map((s) => `<details class="fs"><summary>${esc(s.title)}<small>${esc(s.sub)}</small></summary><pre>${esc(s.text)}</pre><a class="btn sm" href="/admin/blog/edit?match=${esc(s.id)}">Start an article on this match</a></details>`).join("")
    : `<div class="empty">No matches with numbers yet. They appear when the board has upcoming games.</div>`;
  const pub = p.status === "published";
  return { title: isNew ? "Write article" : "Edit article", active: isNew ? "blogw" : "blog", flash, body: `<div class="top"><div><h1>${isNew ? "Write an article" : "Edit article"}</h1><p class="sub">${pub ? `<span class="badge b-ok">Published</span> It is live at <a target="_blank" rel="noopener" href="/news/${esc(p.slug)}">/news/${esc(p.slug)}</a>` : `<span class="badge b-warn">Draft</span> Only you can see it until you press Publish.`}</p></div><div class="row"><a class="btn" href="/admin/blog">Back to posts</a></div></div>
    ${warn ? `<div class="note"><b>Check this:</b> ${esc(warn)}</div>` : ""}
    ${problems.length ? `<div class="note"><b>Not published yet:</b><ul style="margin:6px 0 0;padding-left:18px">${problems.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    <div class="ed-grid"><div>${p.title ? `<div class="card" style="margin-bottom:16px"><div class="card-h"><h2>Banner</h2><small class="sub">Made automatically from the title. Same brand look on every article.</small></div><img alt="Banner preview" style="width:100%;max-width:600px;border-radius:12px;display:block" src="/admin/blog/banner.png?title=${encodeURIComponent(p.title)}&slug=${encodeURIComponent(p.slug || "")}&tag=${encodeURIComponent(p.matchPath ? "MATCH PREVIEW" : "")}&mp=${encodeURIComponent(p.matchPath || "")}&ml=${encodeURIComponent(p.matchLabel || "")}"></div>` : ""}<div class="card">
      <form method="post" action="/admin/blog/save" class="f">
        <input type="hidden" name="slug" value="${esc(p.slug || "")}">
        <label class="f">Title<small>Team against team, with your question or angle. 12 to 110 characters. Write it yourself.</small><input type="text" name="title" maxlength="120" value="${esc(p.title)}" required></label>
        <label class="f">Short summary<small>Write one or two sentences of 120 to 155 characters: the competition, the kickoff day and time, and your answer. Shown on the news page and in Google.</small><textarea class="mid" name="summary" maxlength="200" placeholder="Premier League, Monday 14 December, 21:00. Write your answer here.">${esc(p.summary)}</textarea></label>
        <label class="f">Article<small>Your own writing. Use ## for a heading, - for a bullet, **bold**, and [link text](/the-know-how) for links. <b>${words}</b> words so far, at least 250 needed.</small><textarea class="big" name="body" required>${esc(p.body)}</textarea></label>
        <label class="f">Related match (optional)<small>Adds a link to the match prediction page under the article.</small><select name="match">${mo}</select></label>
        <label class="f">Or paste the match page link<small>Use this if the match is not in the list. Example: https://goaldossier.com/match/12345/team-a-vs-team-b</small><input type="text" name="matchlink" placeholder="https://goaldossier.com/match/..."></label>
        <label class="f">Research notes (private)<small>Facts, links and questions to help you write. Never shown on the site.</small><textarea class="mid notes" name="notes">${esc(p.notes || "")}</textarea></label>
        ${p.matchPath ? `<input type="hidden" name="sources" value="${esc(p.sources)}">` : `<label class="f">Sources<small>One per line, like: BBC Sport - https://www.bbc.co.uk/sport/football/... Only links to where you read the facts, never copied text. Not needed for match previews.</small><textarea class="mid" name="sources">${esc(p.sources)}</textarea></label>`}
        <div class="row"><button class="btn" type="submit" name="act" value="draft">Save draft</button><button class="btn" type="submit" name="act" value="preview">Preview</button><button class="btn gold" type="submit" name="act" value="publish">${pub ? "Update live article" : "Publish"}</button></div>
      </form>
      ${!isNew ? `<div class="row" style="margin-top:18px;padding-top:14px;border-top:1px solid var(--line)">${pub ? `<form class="inl" method="post" action="/admin/blog/unpublish"><input type="hidden" name="slug" value="${esc(p.slug)}"><button class="btn sm" type="submit">Take it offline (back to draft)</button></form>` : ""}
        <form class="inl row" method="post" action="/admin/blog/delete"><input type="hidden" name="slug" value="${esc(p.slug)}"><label class="chk" style="margin:0"><input type="checkbox" name="sure" value="1"> Yes, delete this article</label><button class="btn dng sm" type="submit">Delete</button></form></div>` : ""}
      </div>
      ${preview ? `<div class="pv"><p class="sub" style="margin-top:14px">Preview, as readers will see the article text:</p>${preview}</div>` : ""}</div>
    <div><div class="card" style="margin-bottom:16px"><div class="card-h"><h2>Before you publish</h2></div><ul class="chk-l"><li>400 or more words is best. 250 is the minimum.</li><li>Your own words and your own view. Do not paste or lightly reword a news story.</li><li>Facts come from your match fact sheet. Keep them in Research notes. Sources are only for news stories.</li><li>No "bet now" or bonus wording while AdSense is reviewing the site.</li><li>Replace every line that starts with TODO:.</li></ul></div>
      <div class="card"><div class="card-h"><h2>Match fact sheets</h2><a class="btn sm" href="/admin/blog/feeds">News feeds</a></div><p class="sub" style="margin-top:0">Numbers from your own site for the big games coming up. Tap one to read it, or start an article from it.</p>${sheetHtml}</div></div></div>` };
}

// ---------- blog: raw news feeds ----------
export function blogFeedsPage({ items, errors, sources, source, q, flash, at }) {
  const pills = [`<a class="pill ${source ? "" : "on"}" href="/admin/blog/feeds${q ? `?q=${encodeURIComponent(q)}` : ""}">All</a>`].concat(sources.map((s) => `<a class="pill ${source === s ? "on" : ""}" href="/admin/blog/feeds?src=${encodeURIComponent(s)}${q ? `&q=${encodeURIComponent(q)}` : ""}">${esc(s)}</a>`)).join("");
  const rows = items.map((i) => `<div class="news-i"><b><a target="_blank" rel="noopener noreferrer" href="${esc(i.link)}">${esc(i.title)}</a></b><p>${i.snippet ? esc(i.snippet) + " " : ""}<small>${esc(i.source)}${i.ts ? " · " + esc(ago(new Date(i.ts).toISOString())) : ""}</small></p>
    <a class="btn sm gold" href="/admin/blog/edit?src=${encodeURIComponent(i.link)}&amp;name=${encodeURIComponent(i.source)}&amp;h=${encodeURIComponent(i.title)}">Write about this</a> <a class="btn sm" target="_blank" rel="noopener noreferrer" href="${esc(i.link)}">Read original</a></div>`).join("");
  return { title: "Raw news feeds", active: "blogf", flash, body: `<div class="top"><div><h1>Raw news feeds</h1><p class="sub">Headlines from free public football feeds. Read the story, close it, then write your own article from the facts. Only the headline, a short snippet and the link are kept here.</p></div><div class="row"><a class="btn" href="/admin/blog/feeds?refresh=1">Refresh now</a></div></div>
    ${errors.length ? `<div class="note">Some feeds did not answer: ${errors.map((e) => `${esc(e.source)} (${esc(e.msg)})`).join(", ")}. The others still work.</div>` : ""}
    <form method="get" action="/admin/blog/feeds" class="row" style="margin-bottom:14px"><input type="text" name="q" value="${esc(q)}" placeholder="Search headlines, for example Arsenal or injury" style="flex:1;min-width:200px;padding:9px 12px;border:1px solid var(--line);border-radius:9px;font:inherit">${source ? `<input type="hidden" name="src" value="${esc(source)}">` : ""}<button class="btn pri" type="submit">Search</button></form>
    <div class="pills" style="margin-bottom:14px">${pills}</div>
    <div class="card">${items.length ? rows : `<div class="empty">No headlines to show. ${errors.length ? "The feeds did not answer. Try Refresh now in a minute." : "Try another search."}</div>`}<p class="sub" style="margin:12px 0 0">Last updated ${at ? esc(ago(new Date(at).toISOString())) : "never"}. Feeds refresh every 15 minutes. You can add more with the NEWS_FEEDS setting.</p></div>` };
}

// ---------- AI card: build a slip with the AI, look at the card, post it to the channel ----------
export function aiCardPage({ draft, today = [], tg, flash, v = 0 }) {
  const opt = (val, label, cur) => `<option value="${esc(val)}"${String(cur) === String(val) ? " selected" : ""}>${esc(label)}</option>`;
  const d = draft || { target: 3, risk: 50, day: "both" };
  const form = `<form method="post" action="/admin/ai-card/build" class="stack"><div class="grid g3">
      <label>Odds<select name="target">${[2, 3, 5, 10].map((n) => opt(n, `${n} odds`, d.target)).join("")}</select></label>
      <label>Style<select name="risk">${opt(20, "Careful", d.risk < 34 ? 20 : -1)}${opt(50, "Balanced", d.risk >= 34 && d.risk < 67 ? 50 : -1)}${opt(85, "Bold", d.risk >= 67 ? 85 : -1)}</select></label>
      <label>Games from<select name="day">${opt("both", "Today and tomorrow", d.day)}${opt("today", "Today only", d.day)}${opt("tomorrow", "Tomorrow only", d.day)}</select></label></div>
      <div class="row"><button class="btn pri" type="submit">Build with AI</button>${draft ? `<button class="btn" type="submit" name="shuffle" value="1">Shuffle</button>` : ""}</div></form>`;
  const posted = today.length ? `<ul class="list">${today.map((c) => `<li><b>Case No. ${String(c.no).padStart(3, "0")}</b> · ${c.legs.length} games · ${Number(c.total).toFixed(2)} odds · ${c.resultsPosted ? '<span class="badge b-ok">result posted</span>' : '<span class="badge b-warn">waiting for results</span>'}</li>`).join("")}</ul>` : `<div class="empty" style="padding:10px 0 0;text-align:left">Nothing posted from here today.</div>`;
  const preview = draft ? `<img src="/admin/ai-card/preview.png?v=${v}" alt="Card preview" style="width:100%;max-width:520px;border-radius:12px;border:1px solid var(--line,#2a2a2a)">
      <div class="row" style="margin-top:12px"><form class="inl" method="post" action="/admin/ai-card/post"><button class="btn pri" type="submit"${tg.enabled ? "" : " disabled"}>Post to channel</button></form>${draft.x ? `<a class="btn" target="_blank" rel="noopener" href="${esc(draft.x)}">Open X with this slip</a>` : ""}<a class="btn" href="/admin/ai-card/download.png">Save picture</a></div>
      <p class="sub">The post goes out as the card with a "Share on X" link under it. Tonight the same card comes back with each game ticked or crossed and a WON or LOST seal.</p>` : `<div class="empty" style="padding:10px 0 0;text-align:left">Choose your odds and press Build with AI. The card appears here.</div>`;
  return { title: "AI card", active: "aic", flash, body: `<div class="top"><div><h1>AI card</h1><p class="sub">Build a slip with the AI, check the card, then post it to the Telegram channel.</p></div></div>
    <div class="grid g2"><div class="card"><div class="card-h"><h2>1. Build</h2>${!tg.enabled ? '<span class="badge b-bad">Bot token missing</span>' : '<span class="badge b-ok">Channel ready</span>'}</div>${form}</div>
    <div class="card"><div class="card-h"><h2>Posted today</h2></div>${posted}
      <div class="row" style="margin-top:12px"><form class="inl" method="post" action="/admin/ai-card/results"><button class="btn" type="submit">Post results now</button></form></div>
      <p class="sub">Results are posted by themselves tonight once every game has finished. Use this button only if you want them sooner.</p></div></div>
    <div class="card" style="margin-top:16px"><div class="card-h"><h2>2. Card</h2></div>${preview}</div>` };
}

// ---------- blog: weekend review builder ----------
export function reviewPage({ leagues = [], flash = "", defaultFrom = "" }) {
  const opts = leagues.length
    ? leagues.map((l) => `<option value="${esc(l.id ?? "")}|${esc(l.name)}">${esc(l.name)}</option>`).join("")
    : `<option value="">No finished matches in the feed yet</option>`;
  return { title: "Weekend review", active: "blogr", flash, body: `<div class="top"><div><h1>Weekend review</h1><p class="sub">Pick a league and the Friday that starts the weekend. We gather every finished match from Friday to Monday, add the league table, and write a draft with the results, the numbers and a take. You check the take, then publish.</p></div></div>
    <div class="card" style="max-width:640px"><div class="card-h"><h2>Build a review</h2></div>
    <form method="post" action="/admin/blog/review/build" class="f">
      <label class="f">League<small>Only leagues with finished matches in the feed appear here.</small><select name="league" required>${opts}</select></label>
      <label class="f">Weekend starts on (Friday)<small>We read Friday to Monday, so Monday's games are included.</small><input type="date" name="from" value="${esc(defaultFrom)}" required></label>
      <div class="row"><button class="btn" type="submit">Build the draft</button></div>
    </form></div>` };
}
