// Flags match pages whose intro and analysis are too similar to another page.
// Usage: node tools/voice-check.mjs texts.json   (texts.json = array of strings, one per page)
// Exit code 1 when any pair is above the limit, so it can be used in a build step.
import fs from 'node:fs';

// Measured on content words (common words like 'the' and 'model' are ignored).
// LIMIT = share of the smaller page's content words that also appear in the other page.
const LIMIT = 0.7;
const STOP = new Set('the a an and or of to in on at for with by is are be as it its this that from their his her they them against over under both have has had will would could should up down if so but not no than then there here which who what when while'.split(' '));
const words = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9% .]/g, '').split(/\s+/).filter((w) => w && !STOP.has(w)));

const file = process.argv[2];
if (!file) { console.error('Usage: node tools/voice-check.mjs texts.json'); process.exit(2); }
const texts = JSON.parse(fs.readFileSync(file, 'utf8'));
const sets = texts.map(words);
const flagged = [];
let sum = 0, n = 0;
for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
  const A = sets[i], B = sets[j];
  if (!A.size || !B.size) continue;
  const shared = [...A].filter((w) => B.has(w)).length / Math.min(A.size, B.size);
  sum += shared; n++;
  if (shared > LIMIT) flagged.push({ a: i, b: j, overlap: Math.round(shared * 100) });
}
console.log(`pages: ${texts.length}, average overlap: ${n ? Math.round((sum / n) * 100) : 0}%, pairs above ${Math.round(LIMIT * 100)}%: ${flagged.length}`);
for (const f of flagged.slice(0, 50)) console.log(`  page ${f.a} and page ${f.b}: ${f.overlap}%`);
process.exit(flagged.length ? 1 : 0);
