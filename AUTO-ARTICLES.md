# Automatic articles

Writes from this site's own data only: match results, the league table, and picks saved before kick-off (pick_log).
Needs GEMINI_API_KEY, SUPABASE_URL and SUPABASE_SERVICE_KEY.

| Article | When (Lagos time) | Minimum words |
|---|---|---|
| Weekly review, one per top-five league | Monday 7am to 1pm once every match has a result; a Monday night match moves it to Tuesday | 450 |
| Where we got it wrong (a pick of 65% or more that lost) | Tuesday to Sunday morning | 250 |
| Three matches worth watching | Friday morning | 300 |
| Run stories (5+ unbeaten or 4+ defeats with a match coming, or a long run just ended) | From 10am | 250 |
| Monthly report card (needs 20 settled picks) | 1st to 3rd of the month | 300 |

A draft is rejected if it is too short, has headings or lists, uses banned words, mentions things the data does not record
(injuries, scorers, red cards and so on), has a number or score not in the facts, names a club not in the facts, repeats
an earlier article, or fails a second fact-check reading. It gets one rewrite, then it is dropped.
These checks reduce mistakes; they cannot catch every one.

Admin (log in first):
- /admin/auto : what was written and why anything was rejected
- /admin/auto?test=review (or miss, preview, streak, report) : a sample that is not saved
- /admin/auto?run=1 : run now (only writes what is due)

Settings (optional): AUTO_PUBLISH=0 saves drafts instead. AUTO_MAX_PER_WEEK (default 10). GEMINI_MODEL.
To remove an article, unpublish it rather than deleting it: a deleted one can be written again.
