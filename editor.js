document.addEventListener("DOMContentLoaded", function () {
  var ta = document.querySelector('textarea[name="body"], textarea.big');
  if (!ta) return;
  var bar = document.createElement("div");
  bar.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin:6px 0";
  bar.innerHTML = '<button type="button" data-act="h2">Subheading</button>' +
    '<button type="button" data-act="bold">Bold</button>' +
    '<button type="button" data-act="quote">Quote</button>' +
    '<button type="button" data-act="list">Bullet</button>';
  bar.querySelectorAll("button").forEach(function (b) {
    b.style.cssText = "padding:6px 10px;border:1px solid #c9ced8;background:#fff;border-radius:8px;font:inherit;font-size:.85rem;cursor:pointer";
  });
  ta.parentNode.insertBefore(bar, ta);
  bar.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) apply(b.getAttribute("data-act"));
  });
  function apply(act) {
    var s = ta.selectionStart, en = ta.selectionEnd, v = ta.value;
    if (act === "bold") {
      var sel = v.slice(s, en) || "bold text";
      ta.value = v.slice(0, s) + "**" + sel + "**" + v.slice(en);
      ta.setSelectionRange(s + 2, s + 2 + sel.length);
      ta.focus();
      return;
    }
    var ls = v.lastIndexOf("\n", s - 1) + 1;
    var le = v.indexOf("\n", en);
    if (le === -1) le = v.length;
    var prefix = act === "h2" ? "## " : act === "quote" ? "> " : "- ";
    var out = v.slice(ls, le).split("\n").map(function (l) {
      return l.indexOf(prefix) === 0 ? l : prefix + l;
    }).join("\n");
    ta.value = v.slice(0, ls) + out + v.slice(le);
    ta.focus();
  }
});

// Related match: search box and suggested links once a match is picked.
document.addEventListener("DOMContentLoaded", function () {
  var sel = document.querySelector('select[name="match"]');
  if (!sel) return;
  var all = Array.from(sel.options).map(function (o) { return { value: o.value, text: o.text }; });
  var wrap = document.createElement("div");
  wrap.style.cssText = "margin:6px 0";
  var search = document.createElement("input");
  search.type = "text";
  search.placeholder = "Type a team name to find the match";
  search.style.cssText = "width:100%;padding:8px 10px;border:1px solid #c9ced8;border-radius:8px;font:inherit;margin-bottom:6px";
  sel.parentNode.insertBefore(wrap, sel);
  wrap.appendChild(search);
  var links = document.createElement("div");
  links.style.cssText = "margin:8px 0;font-size:.92rem";
  sel.parentNode.insertBefore(links, sel.nextSibling);

  function refill(q) {
    var keep = sel.value;
    var list = all.filter(function (o) {
      return !o.value || !q || o.text.toLowerCase().indexOf(q) !== -1;
    });
    sel.innerHTML = "";
    list.forEach(function (o) {
      var op = document.createElement("option");
      op.value = o.value; op.text = o.text;
      if (o.value === keep) op.selected = true;
      sel.appendChild(op);
    });
  }
  function showLinks() {
    var v = sel.value;
    if (!v) { links.innerHTML = ""; return; }
    links.innerHTML = '<a href="' + v + '" target="_blank" rel="noopener">Open this match prediction page</a> · <a href="/leagues" target="_blank" rel="noopener">Leagues page</a>';
  }
  search.addEventListener("input", function () { refill(search.value.trim().toLowerCase()); showLinks(); });
  sel.addEventListener("change", showLinks);
  showLinks();
});
