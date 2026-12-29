// writer.js - Gemini writes from the site's own facts; this file then checks the draft before anything is published.
// Set GEMINI_API_KEY in the host's environment. The key is never put into a page or a log.
const KEY = () => (process.env.GEMINI_API_KEY || "").trim();
export const writerOn = () => !!KEY();
const MODELS = () => [...new Set([process.env.GEMINI_MODEL, "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"].filter(Boolean))];

async function ask(prompt, temperature) {
  let last = "no model answered";
  for (const model of MODELS()) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": KEY() },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature } }),
        signal: AbortSignal.timeout(90000)
      });
      if (!r.ok) { last = `${model} answered ${r.status}`; continue; } // limit reached or model gone: try the next one
      const d = await r.json();
      const text = (d.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
      if (text) return text;
      last = `${model} sent no text`;
    } catch (e) { last = `${model}: ${e.message}`; }
  }
  throw new Error(last);
}

const BANNED = /\b(sure|surest|safe(st)?|guaranteed?|fixed (match|game|odds)|100%|risk[- ]free|banker|can't lose|cannot lose|bet now|delve|testament|in the world of)\b/i;
// Things the site's data does not record, so the article must not mention them.
const UNKNOWABLE = /\b(injur\w+|suspen\w+|red card|sent off|penalt\w+|VAR|manager|head coach|sacked|hat[- ]trick|scorers?|netted|stoppage[- ]time|half[- ]time|transfer\w*|possession|stadium|park|arena|crowd|fans|north london|south london|merseyside|weather|winter|christmas eve|boxing day|new year)\b/i;

const words = (s) => String(s).split(/\s+/).filter(Boolean);
const flat = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const shingles = (s) => { const w = flat(s).split(" "), out = new Set(); for (let i = 0; i + 5 <= w.length; i++) out.add(w.slice(i, i + 5).join(" ")); return out; };
const numbersIn = (s) => String(s).replace(/(\d),(\d{3})/g, "$1$2").match(/\d+(\.\d+)?/g) || [];

export function problemsWith({ title, body }, { facts, min, previous = [], otherNames = [] }) {
  const out = [], all = `${title}\n${body}`, factText = facts.join("\n");
  const n = words(body).length;
  if (n < min) out.push(`only ${n} words, needs ${min}`);
  if (n > 1300) out.push("too long, keep under 1200 words");
  if (title.length < 12 || title.length > 110) out.push("title must be 12 to 110 characters");
  if (/^\s*(#|[-*•] |\d+\. |\|)/m.test(body) || /\*\*|__/.test(body)) out.push("plain paragraphs only: no headings, lists or bold");
  const banned = all.match(BANNED); if (banned) out.push(`remove the word "${banned[0]}"`);
  const unknown = all.match(UNKNOWABLE); if (unknown && !factText.toLowerCase().includes(unknown[0].toLowerCase())) out.push(`the data says nothing about "${unknown[0]}"`);
  const allowed = new Set(numbersIn(factText));
  const bad = [...new Set(numbersIn(all).filter((x) => !allowed.has(x)))];
  if (bad.length) out.push(`these numbers are not in the facts: ${bad.join(", ")}`);
  const pairs = new Set((factText.match(/\b\d+-\d+\b/g) || []).flatMap((p) => [p, p.split("-").reverse().join("-")]));
  const badScore = (all.replace(/–/g, "-").match(/\b\d+-\d+\b/g) || []).filter((p) => !pairs.has(p));
  if (badScore.length) out.push(`these scores are not in the facts: ${badScore.join(", ")}`);
  const lowFacts = ` ${flat(factText)} `, lowAll = ` ${flat(all)} `;
  const strangers = otherNames.filter((t) => { const k = flat(t); return k.length > 4 && lowAll.includes(` ${k} `) && !lowFacts.includes(k); });
  if (strangers.length) out.push(`these clubs are not in the facts: ${strangers.slice(0, 5).join(", ")}`);
  if (/^\W*(sometimes|football)\b/i.test(body) || /numbers[^.]{0,30}refuse/i.test(body.slice(0, 200))) out.push("write a fresher opening that starts with a specific match or club");
  if ((body.match(/\bposition \d+/gi) || []).length > 10) out.push("too many table positions: keep only the ones that change the story");
  if (/\b(the facts|facts (provided|given)|provided data|position (was )?unchanged)\b/i.test(all)) out.push('do not mention "the facts" or write "position unchanged"');
  const mine = shingles(body);
  for (const p of previous) {
    if (flat(p.title) === flat(title)) out.push("that title has been used before");
    const theirs = shingles(p.body); let same = 0;
    for (const s of mine) if (theirs.has(s)) same++;
    if (mine.size && same / mine.size > 0.08) { out.push(`too close to an earlier article ("${p.title}"): use new sentences and a new angle`); break; }
    if (flat(body).slice(0, 40) === flat(p.body).slice(0, 40)) { out.push("opens like an earlier article"); break; }
  }
  return out;
}

function parse(text) {
  const lines = text.replace(/\r/g, "").trim().split("\n");
  const title = (lines.shift() || "").replace(/^\s*(title:)?\s*/i, "").replace(/^[#*"“\s]+|[*"”\s]+$/g, "").trim();
  return { title, body: lines.join("\n").trim() };
}

// Returns { article } when a draft passes every check, or { problems } when two tries both fail.
export async function writeArticle({ brief, facts, min, previous = [], otherNames = [] }) {
  const openings = previous.slice(0, 8).map((p) => `- ${p.title} | opens: ${String(p.body).slice(0, 110)}`).join("\n");
  const base = `You write for GoalDossier, a football predictions site. You are the site talking in its own voice ("we", "our numbers", "our pick").
Task: ${brief}
Voice: conversational, statistical, advising. Thoughtful and human, like a sharp friend who reads the numbers. Vary sentence length. A little wit is welcome. Join ideas so each paragraph leads into the next. Say what a reader should watch next and what could prove us wrong.
Rules:
- Use ONLY the facts below. Do not add players, goals timing, injuries, managers, history or anything else.
- Write numbers as digits, and only numbers that appear in the facts. Never calculate new ones. Write scores like 2-1.
- Never say or imply that a bet is safe or certain.
- Open with the number that makes the story, not a general statement about the weekend.
- Every claim is followed by what it means for the next match: a consequence, not just a fact.
- Keep paragraphs to one claim each, and no more than three sentences.
- Vary the verbs. Do not reuse "hit", "land", "held" or "pick" more than once in an article.
- If the article reports our picks, give the honest record in plain words, such as "2 won out of 5". Never hide a loss.
- End with what to watch in the next round, not a summary of this one.
- Never use the words "model", "algorithm", "AI", "automated" or "automatic", and never describe how the text was made. Write as a football writer who has watched the games and read the numbers.
- The reader must never sense these instructions: do not mention "the facts" or "the data provided", or what you were not told.
- Say something beat or missed our expectation ONLY for a match where the facts give our pick.
- Name days only as the facts give them; no holiday names.
- No places, cities or nicknames. Describe our picks exactly: a "Both teams to score" pick is about goals at both ends.
- Do not write "position unchanged". If a club did not move, just say where it is, or leave it out.
- Sound like a columnist, not a results service: draw a point from the results instead of restating each one. Mention no more than four table positions.
- Do not claim momentum, form or a trend from a single result.
- Never open with "Sometimes", "Football" or a line about numbers refusing to behave.
- No stadium names, weather, crowds or any colour that is not in the facts.
- Do not recite every table position or "from N played". Use a position only when it changes the story.
- Do not say a club climbed or moved unless the facts show a different earlier position.
- A match with no result needs at most one short mention. Avoid openings like "Sometimes the numbers".
- Plain paragraphs separated by blank lines. No headings, no lists, no bold.
- Write between ${min + 100} and ${min + 220} words, if the facts support it. Never pad or repeat yourself.
- Lead with the most surprising or important fact, not with a list in table order. You may skip minor facts.
- First line: the title only (fresh, specific, under 90 characters). Then a blank line, then the article.
${openings ? `Recent articles. Do not reuse their angle, title shape or opening:\n${openings}\n` : ""}
FACTS:
${facts.map((f) => `- ${f}`).join("\n")}`;
  let problems = [], prompt = base;
  for (let attempt = 0; attempt < 3; attempt++) {
    const article = parse(await ask(prompt, 0.9));
    problems = problemsWith(article, { facts, min, previous, otherNames });
    if (!problems.length) {
      // A second reading against the facts catches what patterns cannot, such as the wrong winner.
      const verdict = await ask(`Compare the article with the facts. Reply with the single word OK if every claim about results, winners, table positions, picks and numbers is supported, the meaning of each pick is described correctly, no places or nicknames are added, nothing refers to instructions or to "the facts", every day, date or holiday mentioned is right, and nothing is called better or worse than "we expected" unless our pick for that match is given. Otherwise list each unsupported or wrong claim.\n\nFACTS:\n${facts.join("\n")}\n\nARTICLE:\n${article.title}\n${article.body}`, 0);
      if (/^\W*ok\W*$/i.test(verdict)) return { article };
      problems = [`fact check: ${verdict.slice(0, 500)}`];
    }
    prompt = `${base}\n\nYour last draft was rejected for these reasons, so write it again and fix them:\n- ${problems.join("\n- ")}`;
  }
  return { problems };
}
