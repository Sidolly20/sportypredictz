// case-judge.js - did a pick win at full time? Same rules the site already uses for its own picks.
export function judgeLeg(k, h, a) {
  if (h === null || h === undefined || a === null || a === undefined) return null;
  const t = h + a, draw = h === a;
  const side = { "1": h > a, X: draw, "2": a > h, "1X": h >= a, X2: a >= h, "12": !draw }[k];
  if (side !== undefined) return side ? "won" : "lost";
  const line = { "O1.5": 1.5, "O2.5": 2.5, "O3.5": 3.5, "U2.5": 2.5, "U3.5": 3.5 }[k];
  if (line !== undefined) return k[0] === "O" ? (t > line ? "won" : "lost") : (t < line ? "won" : "lost");
  if (k === "GG") return h > 0 && a > 0 ? "won" : "lost";
  if (k === "NG") return h > 0 && a > 0 ? "lost" : "won";
  return null;
}
