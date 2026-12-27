# SEO round: what changed

## New files
- WRITING-SKILL.md: the writing rules for every page (four-part structure, uniqueness rule, banned and preferred words).
- pageVoice.js: builds each match page's intro and analysis from that match's own data. Uses only facts the match has. Deterministic: the same match always gets the same text.
- tools/odds-converter.html and tools/odds-converter.js: free odds converter at /odds-converter (decimal, fractional, American, implied chance, margin removal, accumulator odds). Runs in the browser, no outside calls, no storage. Added to the sitemap at priority 0.6.

## Changed files
- views.js: match page now uses voiceParas() to add the intro and analysis around the existing story text. Existing story text is kept.
- server.js: new routes /odds-converter and /tools/* (static). Sitemap entry for /odds-converter.
- knowhow/ (three pairs of overlapping guides): each guide in a pair now links to the other with a "See also" line. Nothing was deleted. Pairs: over/under 2.5 goals; value betting (two guides); draw no bet and double chance.

## Checks run
- node --check on server.js, views.js, pageVoice.js, tools/odds-converter.js and tools/voice-check.mjs: passes.
- Dependencies installed in a scratch copy. pageVoice, views, content, logic, data and writeups all load. The server starts in demo mode, and /, /odds-converter, /tools/odds-converter.js and /sitemap.xml return 200.
- A real match page (demo data) renders with the new intro and analysis, with no "undefined" or "NaN" in the output.
- pageVoice.js on 300 synthetic matches (20 teams, random leagues, dates and figures). Content words only (common words removed): average overlap 30%, worst pair 78%. Pairs above 70%: 19 of 44,850. No broken text. The worst pairs share a sentence structure and a repeated team pair, which is more common in this synthetic set than on the live site.
- Fixed: when the draw is the model's most likely result, the intro says so instead of calling one side the lead.
- Fixed: removed a claim about what stalemate rates are 'usually' in a league, which the data does not support.
- Bug fixed during testing: a draw of 1% was being read as 100%. Model figures are now read as percentages unless they are non-integer fractions below 1.

## Still to do
- Worst-case overlap is about 78% on content words in the synthetic test. These pairs share the same sentence frames and similar figures. Real pages have more data, which should help. Run `node tools/voice-check.mjs texts.json` over the real match texts (export one per page) to find close pairs. The check measures content words and lists any pair above 70%.
- Head-to-head and form lines are built from resOf(), which returns { h, a }. Checked against the code. If a past match has no score, that line is skipped.
- The match page builds the existing story and the new intro and analysis, so some facts may appear twice. Review a few pages.
- The sitemap cap of 400 match URLs is unchanged.

## Round 4: Supabase egress and remaining SEO
- Egress: caching added to every uncached read in store.js, the pick-log query now selects only the needed columns, and odds-api fixtures, standings and match extras are cached. Details in SUPABASE-EGRESS.md.
- /api/status now includes an `egress` list (top queries by size) so the next cause can be seen on the live site.
- Tests: the store caching was checked against a local fake Supabase server. Each read runs once while cached, failed reads are not cached, and the counter records rows and bytes.
- New guides: BTTS and over 2.5 (combined market), African football predictions (data coverage), and head-to-head records (how to read them).
- Checked and already in place: the methodology page (/how-it-works) and the African hub link are in the footer.
- Not built: separate head-to-head pages and combined market hub pages. Both need new routes and data checks. The match page already shows head-to-head, and the new guide covers the combined market. Build them after Search Console shows which searches get impressions.

## Round 5: full head-to-head history
- h2h.js: builds one index of every finished match in the last ~900 days (compact columns only), refreshed once a day. Each match page asks for the last five meetings between the two clubs, in either home/away order, before the match date. Pairs that met last season now show their record. Falls back to the recent pool if the index is empty.
- store.js: new loadFinishedPairRows(), cached for 24 hours, reading id, kick-off, club names, league and scores only.
- pageVoice.js fixes: meeting scores are read from score (match pages) as well as res, and club names match loosely ("Arsenal FC" equals "Arsenal"). Without these, the head-to-head sentence would never have shown on real pages.
- Tested against a fake Supabase server: order, the exclusion of matches on or after the current one, both home/away orders, club-name matching, and the head-to-head sentence on score-shaped records.

## Round 6: data check from the live store
- Query 3 on match_store returned names, league and scores for finished matches. Scores are stored under `score`, which h2h.js reads first.
- The same match can be stored twice under different ids and club spellings ("Newcastle United FC" and "Newcastle United"). h2h.js now keeps one copy per pair of clubs within an hour.
- Club names with other spellings (for example "Man City") will still not match. Club names are matched on case, punctuation and FC/CF only.
