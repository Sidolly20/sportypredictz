// gd-client.js - theme, full-screen menu, homepage filters, calendar, form, slips, my-slip bar and voting.
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject()));
  const toggle = (list, el) => list.forEach((b) => b.classList.toggle("v-on", b === el));

  let status = "all", lg = "all";
  function filter() {
    $$(".v-m").forEach((m) => {
      const st = m.dataset.state;
      const okS = status === "all" || (status === "saved" ? $(".star", m)?.classList.contains("on") : status === "pre" ? st === "pre" || st === "wait" : st === status);
      m.hidden = !(okS && (lg === "all" || m.dataset.lg === lg));
    });
    $$(".v-group,.v-slot").forEach((g) => { g.hidden = !$(".v-m:not([hidden])", g); });
    const none = $("#gdNone"); if (none) none.hidden = !!$(".v-m:not([hidden])");
  }

  let groups = null;
  function order(by) {
    const box = $("#gdList"); if (!box) return;
    if (!groups) groups = $$(".v-group", box).map((g) => [g, $$(".v-m", g)]);
    $$(".v-slot", box).forEach((s) => s.remove());
    box.classList.toggle("v-bytime", by === "time");
    groups.forEach(([g, ms]) => { g.style.display = by === "time" ? "none" : ""; ms.forEach((m) => g.appendChild(m)); });
    if (by === "time") {
      let last = "", col = null;
      groups.flatMap(([, ms]) => ms).sort((a, b) => a.dataset.ts - b.dataset.ts).forEach((m) => {
        const t = new Date(Number(m.dataset.ts)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        if (t !== last) {
          last = t;
          const slot = document.createElement("div");
          slot.className = "v-slot";
          slot.innerHTML = `<div class="v-tc">${t}</div><div></div>`;
          box.appendChild(slot); col = slot.lastChild;
        }
        col.appendChild(m);
      });
    }
    filter();
  }

  let formN = 4;
  async function form(btn) {
    const card = btn.closest(".v-m");
    let box = $(".v-form", card);
    if (box) { box.remove(); btn.textContent = "Form ▾"; return; }
    btn.textContent = "Form ▴";
    box = document.createElement("div"); box.className = "v-form"; card.appendChild(box);
    box.textContent = "Loading…";
    try {
      const d = await get(`/api/form?mid=${card.dataset.sc}`);
      const side = (t) => `<div><b>${esc(t.name)}</b>${t.rows.length ? t.rows.slice(0, formN).map((x) => `<div class="v-fr"><i class="v-${esc(x.r)}">${esc(x.r)}</i><span>${esc(x.vs)}</span><b>${Number(x.f)}-${Number(x.a)}</b></div>`).join("") : "<div>No recent results yet</div>"}</div>`;
      const paint = () => {
        box.innerHTML = `<div class="v-sw">Last <button type="button" data-n="3" class="${formN === 3 ? "v-on" : ""}">3</button><button type="button" data-n="4" class="${formN === 4 ? "v-on" : ""}">4</button> matches</div>${side(d.home)}${side(d.away)}`;
        $$("[data-n]", box).forEach((b) => { b.onclick = () => { formN = Number(b.dataset.n); paint(); }; });
      };
      paint();
    } catch { box.textContent = "Form is not available right now."; }
  }

  async function calendar(month) {
    const box = $("#gdCal"); box.hidden = false; box.textContent = "Loading…";
    try {
      const d = await get("/api/month" + (month ? `?m=${month}` : ""));
      let won = 0, lost = 0;
      const cells = d.days.map((x) => { won += x.won; lost += x.total - x.won; return `<a href="/results/archive/${esc(x.key)}">${Number(x.key.slice(8))}<small>${x.total ? `${x.won}/${x.total}` : "–"}</small></a>`; }).join("");
      box.innerHTML = `<div class="v-mh"><b class="v-f">${esc(d.title)}</b><span>Won ${won} · Lost ${lost}</span></div><div class="v-g">${["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((n) => `<span>${n}</span>`).join("")}${"<span></span>".repeat(d.offset)}${cells}</div>`;
    } catch { box.textContent = "The month record is not available right now."; }
  }

  async function vote(box, side) {
    try {
      const r = await fetch("/api/vote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mid: Number(box.dataset.mid), side }) }).then((x) => (x.ok ? x.json() : Promise.reject()));
      const tot = r.h + r.d + r.a || 1;
      $$("[data-vote]", box).forEach((b) => { b.classList.toggle("v-on", b.dataset.vote === side); $("b", b).textContent = Math.round((100 * r[b.dataset.vote]) / tot) + "%"; });
      const msg = $(".v-cmsg", box); if (msg) msg.textContent = "Your vote is in. Come back after full time.";
    } catch { /* keep the buttons as they are */ }
  }

  // The pink "My slip" bar. The slip itself is kept by app.js; this only shows it.
  function mine() {
    const bar = $("#gdMine"); if (!bar) return;
    let list = [];
    try { list = Object.values(JSON.parse(localStorage.getItem("sp_slip")) || {}); } catch { /* private mode */ }
    bar.hidden = !list.length;
    document.body.style.paddingBottom = list.length ? "56px" : "";
    if (!list.length) return;
    const total = list.reduce((t, s) => t * Number(s.odd), 1).toFixed(2);
    const msg = `My GoalDossier slip\n${list.map((s) => `${s.teams}: ${s.pick} @ ${Number(s.odd).toFixed(2)}`).join("\n")}\nTotal: ${total}`;
    bar.innerHTML = `<span>My slip · ${list.length} ${list.length > 1 ? "picks" : "pick"} · ${total}</span><span><button type="button" data-clear>Clear</button><a href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Share</a></span>`;
  }

  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    const b = $("#gdTheme"); if (b) b.textContent = t === "light" ? "☾" : "☀";
  }
  setTheme(document.documentElement.dataset.theme || "dark");
  const menu = (open) => { $("#gdMenu").hidden = !open; document.body.style.overflow = open ? "hidden" : ""; };

  // Leagues show from the start; Filter hides them and the choice is remembered.
  function leagues(show) {
    const m = $("#gdMore"), b = $("#gdFil"); if (!m || !b) return;
    m.hidden = !show; b.textContent = show ? "Filter ▴" : "Filter ▾"; b.setAttribute("aria-expanded", String(show));
  }
  try { if (localStorage.getItem("gd-leagues") === "off") leagues(false); } catch { /* private mode */ }

  document.addEventListener("click", (e) => {
    setTimeout(mine, 0);
    if (e.target.closest("[data-clear]")) { $("#slipClear")?.click(); return; }
    if (e.target.closest("#gdMine") && !e.target.closest("a")) { $("#slipFab")?.click(); return; }
    if (e.target.closest("#gdMenu a[href*='#']")) menu(false);
    const t = e.target.closest("button");
    if (!t) return;
    if (t.id === "gdTheme") {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      try { localStorage.setItem("gd-theme", next); } catch { /* private mode */ }
      return setTheme(next);
    }
    if (t.id === "gdMenuBtn") return menu(true);
    if (t.hasAttribute("data-close")) return menu(false);
    if (t.id === "gdCalBtn" || t.hasAttribute("data-cal")) {
      const c = $("#gdCal");
      if (!c) { location.href = "/results/archive"; return; }
      menu(false);
      if (t.id === "gdCalBtn" && !c.hidden) { c.hidden = true; return; }
      c.scrollIntoView({ block: "nearest" });
      return calendar();
    }
    if (t.dataset.st) { status = t.dataset.st; toggle($$("[data-st]"), t); return filter(); }
    if (t.id === "gdFil") {
      const hide = !$("#gdMore").hidden;
      try { localStorage.setItem("gd-leagues", hide ? "off" : "on"); } catch { /* private mode */ }
      return leagues(!hide);
    }
    if (t.dataset.lg) { lg = t.dataset.lg; toggle($$("button[data-lg]"), t); return filter(); }
    if (t.dataset.by) { toggle($$("[data-by]"), t); return order(t.dataset.by); }
    if (t.classList.contains("v-fb")) return form(t);
    if (t.dataset.tab) { const s = $("#gdSlips"); s.scrollTo({ left: Number(t.dataset.tab) * s.clientWidth, behavior: "smooth" }); return; }
    if (t.dataset.vote) return vote(t.closest("[data-mid]"), t.dataset.vote);
  });
  const slips = $("#gdSlips");
  if (slips) {
    const fit = () => {
      const i = Math.round(slips.scrollLeft / slips.clientWidth) || 0, c = slips.children[i];
      toggle($$("[data-tab]"), $$("[data-tab]")[i]);
      if (c) slips.style.height = c.offsetHeight + "px";
    };
    slips.onscroll = fit; fit(); addEventListener("load", fit); addEventListener("resize", fit);
    document.fonts?.ready.then(fit);
  }
  const q = $("#gdQ");
  if (q) q.onkeydown = (e) => {
    if (e.key !== "Enter") return;
    const v = q.value.trim().toLowerCase();
    const hit = $$(".v-m").find((m) => m.dataset.name.includes(v));
    if (hit) { menu(false); hit.scrollIntoView({ block: "center" }); } else location.href = "/teams";
  };
  mine();
  addEventListener("storage", mine);
})();
