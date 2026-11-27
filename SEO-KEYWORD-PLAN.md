# GoalDossier: SEO keyword plan

## Evidence and limits

- Phrase-level competitor notes come from a search export supplied by the site owner (27 phrases,
  tier-1 and local competitors listed per phrase). They were not re-checked here.
- No search volumes are included. Confirm volumes with Google Keyword Planner (free account, no ads needed).
- Ignore sponsored listings in the export. They are adverts, not organic results.
- Do not target "sure", "100%", "fixed match" or "guaranteed" phrasing. Those attract scams and
  conflict with the site's promise.

## Dropped by decision

- Correct score predictions: the market is very hard to model, and it implies certainty the site cannot give.
- Half time / full time predictions: no odds source for this market.

## Built

1. /decimal-odds-explained: decimal, fractional and American odds, implied chance, accumulator multiplication.
   Targets the odds-literacy phrases (decimal odds to percentage, fractional odds to decimal, implied probability).
2. /accumulator-odds-explained: step-by-step acca sums, what happens when one leg loses,
   why the chance falls as picks are added. Targets "how to calculate accumulator odds".
3. /bookmaker-margin-explained: overround worked example on a 1X2 market. Targets "what is a bookmaker margin".

## Blocked by data (check the /leagues page after deploy)

- NPFL / Nigeria Premier League, Ghana Premier League, Kenya Premier League, South Africa PSL.
  The league list in the code has no African leagues. Pages for these only make sense once the feed covers them.
- Local city phrases ("Lagos football betting tips", "Accra football predictions", "Nairobi football tips today")
  return weak or unrelated results. "Accra" is often read as "acca". Do not build city-named pages.
  Revisit a single country-level guide once league coverage exists.

## Watch (build only if the data supports it)

- Kenya football prediction today: local blogs dominate, so a well-written page could rank.
- Over 2.5 and both teams to score by league: already have category pages. Add original intro and FAQ text.

## Skip for now (heavy competition from tier-1 publishers)

- Champions League, Europa League and La Liga draw predictions
- Bet builder tips (UK tipster sites dominate)
- Generic "odds explained for beginners" (Investopedia, Goal.com and Yahoo Sports dominate)

## Next steps

1. Check /leagues after deploy for African league coverage.
2. Add original intro and FAQ text to the top market pages (over 2.5, both teams to score, double chance, accumulator tips, banker picks).
3. Verify goaldossier.com in Google Search Console and submit /sitemap.xml.
4. After 4 to 6 weeks, read the Search Console queries and write more pages where impressions are rising.

## Rules for every page

- Give specific, checkable information. No thin pages that only list picks.
- Say what the model can and cannot see.
- Keep the 18+ and "information only" note on every page.
- Make no promise of results or rankings.

## Status update

- Done: the three explainer pages are linked from every market page (views.js, category layout).
- Done: the five top market pages (banker picks, over 2.5 goals, both teams to score, double chance,
  accumulator tips) have a second intro section and extra FAQ questions.
- Pending: Nigeria league page, waiting on the site owner's check of /leagues for Ghana, Kenya and South Africa.

## African football hub (built)

- Route: /african-football-predictions (server.js). Lists only African leagues that have data
  (Nigeria Premier Football League, CAF Champions League, Botola Pro, Tunisian Ligue Professionnelle),
  each linking to its existing league page. Ghana, Kenya and South Africa appear automatically once the feed covers them.
- Added to the sitemap at priority 0.7.
- Pending: a link to the hub from the main navigation or leagues page (not done yet).
