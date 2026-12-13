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
