// The one public address of this site. Used for canonical links, the sitemap, sharing tags and Telegram posts.
// A SITE_URL that is empty, points at the sister site or is a *.onrender.com address is replaced,
// so search engines are always told the real domain.
const HOME = "https://goaldossier.com";
const set = String(process.env.SITE_URL || "").trim().replace(/\/+$/, "");
const wrong = !/^https?:\/\/[^/]+$/i.test(set) || /zurepick|\.onrender\.com$/i.test(set);
export const SITE_URL = wrong ? HOME : set;
if (set && wrong) console.warn(`SITE_URL "${set}" ignored; using ${HOME}`);
