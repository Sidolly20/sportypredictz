# Supabase egress: what was causing it and what changed

Egress is the data Supabase sends out. On the free plan, the monthly limit is 5 GB. Each request
that reads rows adds to it, so the cause is usually reads that run on every page view.

## What was reading the most (before)
1. **Track record summary** (pickLog.js). Every refresh read up to 500 full rows with `select=*`.
   Cached for only 60 seconds, so under steady traffic it ran every minute.
2. **Archive and results pages** (store.js). Each archive view read up to 6,000 day rows, and each
   results-by-day view read up to 500 full match rows. Neither was cached.
3. **Future match windows** (store.js). Up to 1,000 full rows, uncached.
4. **League standings snapshots** (store.js). One read per league page view, uncached.
5. **Earlier picks** (store.js). Read the whole match row for each finished match on every save.
6. **odds-api fixtures, standings and match extras** (odds-api/routes). Read on every request.

## What changed
- Track record: 10-minute cache, and only the columns the summary uses. Settling a pick still
  clears the cache at once.
- Archive days: 1 hour. Results by day: 30 minutes. Standings snapshots: 6 hours. Weekend
  snapshot: 1 hour. Single match: 10 minutes. Future windows: 10 minutes. Finished matches: 5 minutes.
- Earlier picks: only the prediction and odds fields, kept in memory for the life of the process.
- odds-api fixtures: 5 minutes. Standings: 30 minutes. Match extras: 5 minutes per match.
- Errors are never cached, so a short outage does not leave empty pages behind.

## How to check it after deploying
Open `/api/status` on the live site. The `egress` list shows the top 15 queries by size, with
calls, rows and kilobytes. Watch it for a day:
- If one query is still at the top with many calls, that is the next thing to narrow.
- Compare the total with the previous month on the Supabase usage page.

## What to expect
The largest reductions come from the track record, the archive and the future windows. Exact
savings depend on traffic, and I could not measure live numbers from here.

## Still to check
- The new select syntax `prediction:data->prediction` assumes PostgREST accepts JSON paths in
  `select`. It does, but confirm the first live call returns rows in `/api/status`.
- The odds-api and GoalDossier may share one Supabase project. If so, both counts add up, and
  the odds-api changes help the same quota.
- If egress is still high, the next step is to store the track record summary in a small table
  that is rewritten once per hour, instead of summarising 500 rows on each refresh.

## Head-to-head index (added in round 5)
One read per day of compact finished-match columns for about 900 days (up to 20,000 rows of about 150 bytes, roughly 3 MB a day at most). It is cached for 24 hours in memory, so it adds about 90 MB a month at most. Check it in the `egress` list on /api/status under "match_store select=id,kickoff,...".
