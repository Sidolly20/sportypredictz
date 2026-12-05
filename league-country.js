// league-country.js - says where a league comes from, in full words ("Premier League · England").
// The odds feed gives a league name but no country, so this list is matched on the name.
// A league that is not on the list is shown by its own name only. Nothing is guessed.
const W = [
  [/brasileir|serie a.*brazil|brazil.*serie|copa do brasil/i, "Brazil"],
  [/champions league.*(caf|africa)|caf (champions|confederation)|africa cup|afcon|africa/i, "Africa"],
  [/champions league|europa league|conference league|uefa|nations league|euro(pean)? (championship|qualif)/i, "Europe"],
  [/libertadores|sudamericana|copa america/i, "South America"],
  [/world cup|friendl|international/i, "International"],
  [/scottish|scotland|^premiership$|championship.*scot/i, "Scotland"],
  [/^(english |england )?premier league$|^(english |england )?(championship|league (one|two|1|2))$|fa cup|efl|carabao|national league/i, "England"],
  [/la ?liga|primera division|segunda division|copa del rey|laliga/i, "Spain"],
  [/^serie [ab]$|coppa italia/i, "Italy"],
  [/austrian/i, "Austria"], [/swiss|switzerland/i, "Switzerland"],
  [/^(2\. )?bundesliga$|dfb|3\. liga/i, "Germany"],
  [/ligue [12]|coupe de france/i, "France"],
  [/eredivisie|eerste divisie|knvb/i, "Netherlands"],
  [/primeira liga|liga portugal|taca de portugal/i, "Portugal"],
  [/super lig|turkish|turkey/i, "Turkey"],
  [/pro league|jupiler|belgian/i, "Belgium"],
  [/primera a|liga betplay|categoria primera|colombia/i, "Colombia"],
  [/liga profesional|argentin|primera nacional/i, "Argentina"],
  [/liga mx|mexic/i, "Mexico"], [/major league soccer|^mls$|usl/i, "United States"],
  [/npfl|nigeria/i, "Nigeria"], [/ghana/i, "Ghana"], [/kenya/i, "Kenya"], [/egypt/i, "Egypt"],
  [/south africa|\bpsl\b|betway premiership|dstv/i, "South Africa"],
  [/saudi|roshn/i, "Saudi Arabia"], [/a-league|australia/i, "Australia"],
  [/\bj ?1? ?league|j\.league|japan/i, "Japan"], [/k league|korea/i, "South Korea"], [/chinese super|china/i, "China"],
  [/eliteserien|norweg/i, "Norway"], [/allsvenskan|swed/i, "Sweden"], [/danish|superliga/i, "Denmark"],
  [/ekstraklasa|polish/i, "Poland"], [/russia/i, "Russia"], [/ukrain/i, "Ukraine"], [/greece|greek/i, "Greece"],
  [/czech|fortuna liga/i, "Czech Republic"], [/croatia|hnl/i, "Croatia"], [/serbia/i, "Serbia"], [/romania/i, "Romania"],
  [/chile|uruguay|paraguay|ecuador|peru|bolivia|venezuela/i, null]
];
export function countryOf(lg) {
  const name = String(lg || "");
  for (const [re, c] of W) if (re.test(name)) return c;
  return null;
}
// "Premier League · England", or just the league when the country is not known or is already in the name.
export function whereOf(lg) {
  const name = String(lg || "").trim();
  if (!name) return "";
  const c = countryOf(name);
  return !c || name.toLowerCase().includes(c.toLowerCase()) ? name : `${name} · ${c}`;
}

// ---- one entry per real competition ----
// The odds feed gives the same competition more than one id (a new logo, a renamed season, "La Liga" and "Primera Division").
// This groups them by country and name so a visitor sees each league once. A league whose country is not known is never merged.
export function canonLeagueKey(lg) {
  const name = String((lg && lg.name) || "").trim();
  const c = countryOf(name);
  if (!c) return `id:${lg && lg.id}`;
  let n = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  n = n.replace(/^(english|england|spanish|spain|italian|italy|german|germany|french|france) /, "");
  if (/^(la ?liga|primera division|laliga|la liga ea sports|laliga ea sports|laliga santander)$/.test(n)) n = "la liga";
  if (/^(ligue 1|ligue 1 mcdonalds|ligue 1 uber eats)$/.test(n)) n = "ligue 1";
  return `${c}|${n}`;
}
// Groups a list of leagues. The first of each group (one with a logo, then the lowest id) is the one shown and linked.
export function groupLeagues(list) {
  const groups = new Map();
  for (const l of list) {
    if (!l || l.id == null) continue;
    const k = canonLeagueKey(l);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  }
  for (const g of groups.values()) g.sort((a, b) => (b.logo ? 1 : 0) - (a.logo ? 1 : 0) || Number(a.id) - Number(b.id));
  return groups;
}
