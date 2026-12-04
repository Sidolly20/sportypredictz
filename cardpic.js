// cardpic.js - draws the GoalDossier case card as a PNG picture on the server, so the Telegram bot can post
// the same card people see on the site. Same look as the share card in slip.js (manila paper, mono type).
// Fonts are in the fonts/ folder so the picture looks the same on any server.
import path from "path";
import { fileURLToPath } from "url";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { whereOf } from "./league-country.js";
import { SITE_URL } from "./siteUrl.js";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const reg = (f, name, w) => { try { GlobalFonts.registerFromPath(path.join(dir, f), name); } catch { /* the picture falls back to a system font */ } };
reg("LiberationMono-Regular.ttf", "GDMono"); reg("LiberationMono-Bold.ttf", "GDMono");
reg("Inter-Regular.otf", "GDSans"); reg("Inter-SemiBold.otf", "GDSans"); reg("Inter-Bold.otf", "GDSans");
reg("DejaVuSans-Bold.ttf", "GDMark");
const MONO = '"GDMono", "Courier New", monospace', SANS = '"GDSans", Arial, sans-serif', MARK = '"GDMark", "GDSans", sans-serif';

const pad = (n) => String(n).padStart(3, "0");
const fmt = (n) => (Number.isFinite(+n) ? (+n).toFixed(2) : "–");
export const kickWat = (t) => { const d = new Date(t); return Number.isFinite(+d) ? d.toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).replace(",", " ·") + " WAT" : ""; };
const host = () => { try { return new URL(SITE_URL).host; } catch { return "www.goaldossier.com"; } };

// o: { no, date, sub, legs:[{h,a,lg,t,pick,odd,note,mark}], total, chance, kpi?:[[label,value],[label,value]] }
//   mark: "won" | "lost" | "open" (puts a tick or cross beside the game)   note: text shown instead of odds when there is no price
export function renderCard(o) {
  const W = 1080, rowsN = Math.min(9, o.legs.length), by = Math.max(1010, 360 + rowsN * 112 + (o.legs.length > 9 ? 40 : 0) + 20), H = by + 340;
  const cv = createCanvas(W, H), x = cv.getContext("2d");
  const fit = (text, w) => { let s = String(text); while (x.measureText(s).width > w && s.length > 4) s = s.slice(0, -2); return s === text ? s : s.trim() + "…"; };
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#efe3c0"); g.addColorStop(1, "#e3d3a6"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = "#16120c"; x.fillRect(0, 0, W, 150);
  x.fillStyle = "#d8b467"; x.font = `bold 34px ${MONO}`; x.fillText("GOALDOSSIER", 60, 70);
  x.fillStyle = "#efe3c0"; x.font = `28px ${MONO}`; x.fillText(`CASE No. ${pad(o.no || 0)}  ·  ${o.date}`, 60, 114);
  x.fillStyle = "#1f1a12"; x.font = `bold 58px ${MONO}`; x.fillText(`${o.legs.length} GAME${o.legs.length === 1 ? "" : "S"}`, 60, 250);
  x.font = `500 30px ${SANS}`; x.fillStyle = "#5d5442"; x.fillText(o.sub || "", 60, 296);
  let y = 360;
  o.legs.slice(0, 9).forEach((l, i) => {
    x.fillStyle = "#1f1a12"; x.font = `bold 30px ${MONO}`; x.fillText(String(i + 1).padStart(2, "0"), 60, y);
    x.font = `bold 34px ${SANS}`; x.fillText(fit(`${l.h} v ${l.a}`, 700), 130, y);
    x.font = `500 28px ${SANS}`; x.fillStyle = "#5d5442"; x.fillText(fit(l.pick, 700), 130, y + 38);
    const where = l.lg ? whereOf(l.lg) : "";
    if (where) { x.font = `600 22px ${SANS}`; x.fillStyle = "#7a705a"; x.fillText(fit(where, 470).toUpperCase(), 130, y + 68); }
    const k = l.t ? kickWat(l.t) : "";
    if (k) { x.font = `600 22px ${SANS}`; x.fillStyle = "#7a705a"; x.textAlign = "right"; x.fillText(k, W - 60, y + 68); x.textAlign = "left"; }
    x.textAlign = "right"; x.fillStyle = "#1f1a12";
    if (Number.isFinite(+l.odd) && +l.odd > 0) { x.font = `bold 42px ${MONO}`; x.fillText(fmt(l.odd), W - 60, y + 14); }
    else if (l.note) { x.font = `bold 38px ${MONO}`; x.fillText(l.note, W - 60, y + 14); }
    x.textAlign = "left";
    if (l.mark) { x.font = `bold 36px ${MARK}`; x.fillStyle = l.mark === "won" ? "#1f7a4d" : l.mark === "lost" ? "#b3261e" : "#98907a"; x.fillText(l.mark === "won" ? "✔" : l.mark === "lost" ? "✘" : l.late ? "?" : "·", W - 225, y + 12); }
    x.strokeStyle = "rgba(31,26,18,.25)"; x.lineWidth = 2; x.setLineDash([3, 8]); x.beginPath(); x.moveTo(60, y + 86); x.lineTo(W - 60, y + 86); x.stroke(); x.setLineDash([]);
    y += 112;
  });
  if (o.legs.length > 9) { x.fillStyle = "#5d5442"; x.font = `600 28px ${SANS}`; x.fillText(`+ ${o.legs.length - 9} more`, 130, y - 20); }
  const [[la, va], [lb, vb]] = o.kpi || [["TOTAL ODDS", fmt(o.total)], ["CHANCE", `${o.chance}%`]];
  x.fillStyle = "#1f1a12"; x.font = `bold 30px ${MONO}`; x.fillText(la, 60, by); x.font = `bold 110px ${MONO}`; x.fillText(String(va), 60, by + 110);
  x.font = `bold 30px ${MONO}`; x.fillText(lb, 460, by);
  { let fs = 110; x.font = `bold ${fs}px ${MONO}`; while (x.measureText(String(vb)).width > 230 && fs > 50) { fs -= 4; x.font = `bold ${fs}px ${MONO}`; } x.fillText(String(vb), 460, by + 110); }
  // The stamp carries the brand. Only a finished card (results) is sealed WON or LOST, in green or red.
  const seal = o.seal || { text: "GOALDOSSIER", color: "#8a5a00" };
  x.save(); x.translate(W - 230, by + 40); x.rotate(-0.12); x.strokeStyle = seal.color; x.fillStyle = seal.color; x.lineWidth = 8; x.strokeRect(-150, -60, 300, 120); x.lineWidth = 3; x.strokeRect(-140, -50, 280, 100);
  x.font = `bold ${seal.text.length > 6 ? 40 : 76}px ${MONO}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(seal.text, 0, 4); x.restore();
  x.fillStyle = "#5d5442"; x.font = `500 24px ${SANS}`; x.fillText("Estimates, not guarantees. Not betting advice. 18+ · Bet responsibly.", 60, H - 80);
  x.fillStyle = "#1f1a12"; x.font = `bold 26px ${MONO}`; x.fillText(`${host()}/build-slip`, 60, H - 42);
  return cv.toBuffer("image/png");
}
