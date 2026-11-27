// siteSettings.js - small settings the admin controls: the notice bar and the pick of the day (set up to 3 days ahead).
// Kept in Supabase (table site_settings, see supabase-setup.sql) when Supabase is set up, otherwise in a file.
// A pick of the day that was set ahead of time is used automatically on its day, so nothing needs touching each morning.

import fs from "fs";
import os from "os";
import path from "path";
import { todayKey } from "./logic.js";

const SB = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "";
const FILE = process.env.SETTINGS_FILE || path.join(os.tmpdir(), "goaldossier-settings.json");
export const settingsStatus = { storage: SB && SB_KEY ? "supabase" : "file", lastError: null };

let state = { notice: null, potd: {} };
let loaded = false;

async function sbFetch(url, opt = {}) {
  const r = await fetch(url, {
    ...opt,
    headers: { apikey: SB_KEY, ...(SB_KEY.startsWith("sb_") ? {} : { authorization: `Bearer ${SB_KEY}` }), "content-type": "application/json", ...(opt.headers || {}) },
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error(`supabase answered ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export async function loadSettings() {
  try {
    if (SB && SB_KEY) {
      const rows = await sbFetch(`${SB}/rest/v1/site_settings?key=eq.main&select=value`);
      if (rows && rows[0] && rows[0].value) state = { notice: null, potd: {}, ...rows[0].value };
      loaded = true; return;
    }
  } catch (e) { settingsStatus.lastError = `load: ${e.message}`; }
  try { if (fs.existsSync(FILE)) state = { notice: null, potd: {}, ...JSON.parse(fs.readFileSync(FILE, "utf8")) }; } catch { /* start fresh */ }
  loaded = true;
}
async function save() {
  // Old days are dropped so the list never grows.
  const t = todayKey();
  for (const k of Object.keys(state.potd || {})) if (k < t) delete state.potd[k];
  try {
    if (SB && SB_KEY) {
      await sbFetch(`${SB}/rest/v1/site_settings?on_conflict=key`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ key: "main", value: state, updated_at: new Date().toISOString() }]) });
      settingsStatus.lastError = null; return;
    }
  } catch (e) { settingsStatus.lastError = `save: ${e.message}`; throw e; }
  try { fs.writeFileSync(FILE, JSON.stringify(state)); } catch (e) { settingsStatus.lastError = `file: ${e.message}`; throw e; }
}

// ---------- notice bar ----------
const STYLES = ["info", "promo", "warning"];
export const NOTICE_STYLES = STYLES;
export function getNoticeRaw() { return state.notice; }
// What the website shows right now: null when it is off, empty or past its end date.
export function getNotice() {
  const n = state.notice;
  if (!n || !n.on || !n.text) return null;
  if (n.until && todayKey() > n.until) return null;
  return n;
}
export async function setNotice(b) {
  const text = String(b.text || "").replace(/\s+/g, " ").trim().slice(0, 220);
  let link = String(b.link || "").trim().slice(0, 300);
  if (link && !/^(\/(?!\/)|https:\/\/)/.test(link)) link = "";
  const until = /^\d{4}-\d{2}-\d{2}$/.test(String(b.until || "")) ? String(b.until) : "";
  state.notice = {
    on: !!b.on && !!text, text, link,
    linkText: String(b.linkText || "").replace(/\s+/g, " ").trim().slice(0, 40) || "Read more",
    style: STYLES.includes(b.style) ? b.style : "info",
    until, dismissible: b.dismissible !== false && b.dismissible !== "0"
  };
  await save();
}

// ---------- pick of the day ----------
export const getPotd = (day) => (state.potd && state.potd[day]) || null;
export const allPotd = () => ({ ...(state.potd || {}) });
export async function setPotd(day, mid, k) {
  state.potd = { ...(state.potd || {}), [day]: { mid: String(mid), k: String(k), at: Date.now() } };
  await save();
}
export async function clearPotd(day) {
  if (state.potd) delete state.potd[day];
  await save();
}
