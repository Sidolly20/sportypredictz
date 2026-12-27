// Odds converter for /odds-converter. Runs in the browser. No external calls, no storage.
(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = (x, d) => (Number.isFinite(x) ? x.toFixed(d) : "-");
  const toNums = (s) => String(s || "").split(",").map((t) => parseFloat(t.trim())).filter((x) => Number.isFinite(x));

  function convert() {
    const d = parseFloat($("dec").value);
    const out = $("conv");
    if (!(d > 1)) { out.innerHTML = "<div>Enter decimal odds above 1.00.</div>"; return; }
    const frac = d - 1;
    const american = d >= 2 ? `+${Math.round((d - 1) * 100)}` : `-${Math.round(100 / (d - 1))}`;
    out.innerHTML = [
      `<div>Decimal: <b>${fmt(d, 2)}</b></div>`,
      `<div>Fractional: <b>${fractionText(frac)}</b></div>`,
      `<div>American: <b>${american}</b></div>`,
      `<div>Implied chance: <b>${fmt(100 / d, 1)}%</b></div>`,
    ].join("");
  }

  function fractionText(x) {
    // Nearest simple fraction with denominator up to 20.
    let best = [1, 1], err = Infinity;
    for (let den = 1; den <= 20; den++) {
      const num = Math.round(x * den);
      const e = Math.abs(num / den - x);
      if (e < err - 1e-9) { err = e; best = [num, den]; }
    }
    return `${best[0]}/${best[1]}`;
  }

  function margin() {
    const odds = toNums($("mk").value).filter((x) => x > 1);
    const out = $("margin");
    if (odds.length < 2) { out.innerHTML = "<div>Enter at least two odds above 1.00.</div>"; return; }
    const probs = odds.map((x) => 1 / x);
    const total = probs.reduce((a, b) => a + b, 0);
    const rows = odds.map((x, i) => `<div>Outcome ${i + 1} (${fmt(x, 2)}): implied ${fmt(probs[i] * 100, 1)}%, margin removed ${fmt((probs[i] / total) * 100, 1)}%</div>`);
    out.innerHTML = `<div>Total implied chance: <b>${fmt(total * 100, 1)}%</b>, so the margin is <b>${fmt((total - 1) * 100, 1)}%</b>.</div>` + rows.join("");
  }

  function acca() {
    const odds = toNums($("acca").value).filter((x) => x > 1);
    const out = $("accaOut");
    if (!odds.length) { out.innerHTML = "<div>Enter the leg odds above 1.00.</div>"; return; }
    const price = odds.reduce((a, b) => a * b, 1);
    const chance = odds.reduce((a, x) => a * (1 / x), 1);
    out.innerHTML = [
      `<div>Combined decimal odds: <b>${fmt(price, 2)}</b></div>`,
      `<div>Combined chance, using the odds as given: <b>${fmt(chance * 100, 1)}%</b></div>`,
      `<div class="note">The combined chance uses the prices as they are, so it includes each leg's margin.</div>`,
    ].join("");
  }

  function run() { convert(); margin(); acca(); }
  ["dec", "mk", "acca"].forEach((id) => $(id).addEventListener("input", run));
  run();
})();
