// critical.js - a short, critical read of one match, written only from numbers the page already holds.
// No outside service. Every sentence carries a figure from this match. Nothing is written if a figure is missing.

const r0 = (x) => Math.round(x);
const f1 = (x) => Number(x).toFixed(1);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

// Form string such as "WWDLW" (oldest first) -> points, goals are passed separately.
const pts = (s) => [...(s || "")].reduce((t, c) => t + (c === "W" ? 3 : c === "D" ? 1 : 0), 0);

export function criticalRead(f) {
  const out = [];
  const h = f.home, a = f.away;
  const hp = f.homePct, ap = f.awayPct, dp = f.drawPct;

  // 1. Price against our chance, for the pick the page is showing.
  if (f.pick && f.pick.price && f.pick.pct) {
    const implied = (100 / f.pick.price);
    const edge = (f.pick.pct / 100) * f.pick.price - 1;
    const e = r0(edge * 100);
    const verdict = edge < 0
      ? `a lean at a short price rather than value, with an expected return of ${e}%`
      : `an expected return of +${e}% on paper`;
    out.push(`Our pick, ${f.pick.label}, is priced at ${f1(f.pick.price)}, which implies ${r0(implied)}%. Our ${r0(f.pick.pct)}% is ${edge < 0 ? "below" : "above"} that, so it is ${verdict}.`);
  }

  // 2. Our numbers against recent form. Where they agree with the market, say so.
  if (f.marketHome && hp !== undefined && ap !== undefined && f.marketHome.pct !== undefined) {
    const same = r0(f.marketHome.pct) === r0(hp) && r0(f.marketAway.pct) === r0(ap);
    if (same) {
      out.push(`Our ${r0(ap)}% on ${a} matches the price exactly, so on this game the numbers add nothing beyond the market.`);
    }
  }
  if (f.formHome && f.formAway) {
    const ph = pts(f.formHome), pa = pts(f.formAway);
    if (ph !== pa) {
      const better = ph > pa ? h : a, worse = ph > pa ? a : h;
      const bp = Math.max(ph, pa), wp = Math.min(ph, pa);
      out.push(`${better} have ${bp} points from their last five against ${wp} for ${worse}.`);
    }
  }

  // 3. What breaks the pick: the goals each side relies on.
  if (f.pick && /both teams to score|btts/i.test(f.pick.label) && f.goalsScoredHome !== undefined && f.goalsScoredAway !== undefined) {
    const weak = f.goalsScoredHome <= f.goalsScoredAway ? h : a;
    const wv = Math.min(f.goalsScoredHome, f.goalsScoredAway);
    out.push(`Both teams to score needs ${weak} to score, and they have averaged ${f1(wv)} a game over their last five, so that is where this breaks.`);
  }
  if (f.goalsScoredHome !== undefined && f.goalsConcededAway !== undefined && f.goalsScoredAway !== undefined && f.goalsConcededHome !== undefined) {
    const expGoals = f.expectedGoals;
    if (expGoals !== undefined) out.push(`${h} and ${a} have averaged ${f1(f.goalsScoredHome + f.goalsScoredAway)} goals a game between them over five, against ${f1(expGoals)} expected in this match.`);
  }
  return out;
}

// One connected read: each sentence states a fact, says what it means, and how sure we are.
// Built only from figures passed in. A sentence is left out when its figure is missing.
const pick2 = (arr, seed) => arr[seed % arr.length];
const hsh = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export function connectedRead(f) {
  const seed = hsh(f.home + f.away);
  const parts = [];
  const h = f.home, a = f.away;
  const fh = f.formHome || "", fa = f.formAway || "";
  const pts = (s) => [...s].reduce((t, c) => t + (c === "W" ? 3 : c === "D" ? 1 : 0), 0);

  // What the recent form says, and why it matters for this match.
  if (fh.length >= 3 && fa.length >= 3) {
    const ph = pts(fh), pa = pts(fa);
    if (ph !== pa) {
      const better = ph > pa ? h : a, worse = ph > pa ? a : h;
      const bp = Math.max(ph, pa), wp = Math.min(ph, pa);
      parts.push(`${better} come in on the better run, ${bp} points from their last ${fh.length} against ${wp} for ${worse}, and that is the first thing a price has to account for.`);
    } else {
      parts.push(`Recent form does not separate them, with both on ${ph} points from their last ${fh.length}, so the result turns on the match itself.`);
    }
  }

  // What the goals say, and what that implies for the pick.
  if (f.goalsScoredHome !== undefined && f.goalsScoredAway !== undefined && f.expectedGoals !== undefined) {
    const total = f.goalsScoredHome + f.goalsScoredAway;
    const weak = f.goalsScoredHome <= f.goalsScoredAway ? h : a;
    const weakScore = Math.min(f.goalsScoredHome, f.goalsScoredAway);
    const open = total >= f.expectedGoals;
    parts.push(open
      ? `Together they score ${total.toFixed(1)} goals a game, more than the ${f.expectedGoals.toFixed(1)} expected here, so the game is likely to be open. That makes ${weak}, who average ${weakScore.toFixed(1)}, the side the result depends on.`
      : `Together they score ${total.toFixed(1)} goals a game, below the ${f.expectedGoals.toFixed(1)} expected here, which suggests a tighter game than the scoring alone would show.`);
  }

  // The price, and whether our figure beats it.
  if (f.pick && f.pick.price && f.pick.pct) {
    const implied = 100 / f.pick.price;
    const edge = (f.pick.pct / 100) * f.pick.price - 1;
    parts.push(edge < 0
      ? `${f.pick.label} is priced at ${f1(f.pick.price)}, which implies ${r0(implied)}%, and our ${r0(f.pick.pct)}% sits under that, so this is a lean at a short price rather than value.`
      : `${f.pick.label} is priced at ${f1(f.pick.price)}, which implies ${r0(implied)}%, and our ${r0(f.pick.pct)}% sits above that, so the price offers a margin of about ${r0(edge * 100)}%.`);
  }

  // How sure we are, and why.
  const full = fh.length >= 5 && fa.length >= 5;
  if (parts.length) {
    const conf = full ? pick2(["We are reasonably confident in the read", "The read is solid enough to act on", "We would call this a fair read"], seed) : pick2(["We are less sure than the wording suggests", "Treat this as a lean, not a conclusion", "The sample is small, so hold the view loosely"], seed + 1);
    const why = full ? "because both sides have five recent results to work from" : "because one or both sides have fewer than five recent results";
    parts.push(`${conf}, ${why}.`);
  }
  return parts.join(" ");
}
