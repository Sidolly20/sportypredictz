// content.js - all the written copy: prediction categories, FAQs, static pages, match analysis.
// Edit the words here. No coding needed, just keep the quotes and commas as they are.

import { num, fmtOdd, edgeOf, bestSide, longDate, clock } from "./logic.js";

export const SITE_NAME = "GoalDossier";

// ---------- prediction categories ----------
export const CATEGORIES = [
  {
    slug: "banker-picks",
    group: "Match result", featured: true,
    name: "Banker picks",
    short: "The matches where our model is most sure of the result.",
    title: "Banker Football Predictions Today: Most Likely Results",
    desc: "Today's banker football predictions: matches where the model gives one side a 62% chance or better, with odds and a quick breakdown for each.",
    h1: "Banker football predictions",
    intro: [
      "A banker is the pick you feel safest about: the match where one team is clearly ahead on the numbers. Here we list every upcoming match where the model rates one side at 62% or higher to win, strongest first.",
      "Safe does not mean certain. A 70% pick still loses three times in ten, and short odds mean a small return when it lands. Use this list to find the matches worth a closer look, then open the match page to see the full picture before you decide.",
      "A banker pick is a result the model rates at 62% or better. That is an estimate of probability, not a promise. The useful question is whether the price already reflects that chance. A 62% pick at odds of 1.45 implies about 69%, so the bookmaker is more confident than the model. The same 62% pick at 2.00 implies 50%, which may leave value. Our odds explainer shows the working.",
      "Bankers work best when read alongside the rest of the match: team news, injuries, and whether a side has anything to play for. The model cannot see a late change to the line-up, so check it before you decide anything."
    ],
    faq: [
      ["How is a banker pick chosen?", "We take the model's win probability for each side. If one side is at 62% or more, the match shows up here, ranked from highest to lowest."],
      ["Are banker picks guaranteed?", "No. Nothing in football is. Favourites lose all the time, which is why the odds next to each pick matter as much as the percentage."],
      ["Why are the odds so low on some bankers?", "Because the bookmaker market agrees with the model. When both think a team is a strong favourite, the price drops."],
      ["What does 62% mean on a banker?", "It is the model's estimated chance that the named result happens. Over many similar picks it should land about that often, but any single match can go either way."]
    ]
  },
  {
    slug: "home-wins",
    group: "Match result",
    name: "Home wins",
    short: "Teams the model backs to win in front of their own fans.",
    title: "Home Win Predictions Today: Best Home Team Tips",
    desc: "Home win football predictions for today and the next two days. Teams rated at 50% or higher to win at home, with market odds.",
    h1: "Home win predictions",
    intro: [
      "Home advantage is real, and it shows in the numbers: home teams win more often than away teams in almost every league. This page lists the upcoming matches where the model gives the home side a 50% chance or better.",
      "Look at the odds as well as the percentage. When the model rates a home team higher than the market price suggests, that match also appears in our value bets list."
    ],
    faq: [
      ["What counts as a home win prediction here?", "Any match where the model gives the home team at least a 50% chance of winning in 90 minutes."],
      ["Does this include extra time or penalties?", "No. The 1X2 market covers the 90 minutes plus stoppage time only."],
      ["Where do the odds come from?", "They are a single market consensus price from our data provider, not a comparison across bookmakers."]
    ]
  },
  {
    slug: "away-wins",
    group: "Match result",
    name: "Away wins",
    short: "Visitors the model thinks can win on the road.",
    title: "Away Win Predictions Today: Best Away Team Tips",
    desc: "Away win football predictions: road teams rated at 42% or higher to win, with odds. Updated through the day.",
    h1: "Away win predictions",
    intro: [
      "Away wins are harder to find, so the bar here is lower: we list visiting teams the model gives a 42% chance or better. That is still a strong number for a team playing in someone else's stadium.",
      "Away favourites usually pay better than home favourites. That can be a good thing, but check the match page first and see whether the gap in strength is real or just a weak home side having a bad run."
    ],
    faq: [
      ["Why is the cut-off lower than for home wins?", "Away teams win less often overall, so a 42% chance on the road is already a strong signal."],
      ["Can an away pick also appear in value bets?", "Yes. If the odds are higher than the model thinks they should be, the match appears in both lists."]
    ]
  },
  {
    slug: "draws",
    group: "Match result",
    name: "Draw predictions",
    short: "Evenly matched games where a draw is the live option.",
    title: "Draw Predictions Today: Matches Likely to End Level",
    desc: "Football draw predictions: matches where the model gives the draw 28% or more, with draw odds for each game.",
    h1: "Draw predictions",
    intro: [
      "A draw almost never looks like the obvious result, yet roughly one match in four ends level. The model flags matches where the draw sits at 28% or higher, which usually means two evenly matched sides or two cautious ones.",
      "Draw odds tend to be generous, often above 3.00. That is the appeal and the risk: you will be wrong more often than right, so treat it as a small-stakes pick."
    ],
    faq: [
      ["How often do football matches end in a draw?", "Around 25% of matches in the major leagues, though it changes a lot from league to league."],
      ["What does a 30% draw chance mean?", "That if the same match were played many times, about three in ten would finish level."]
    ]
  },
  {
    slug: "over-2-5-goals",
    group: "Goals", featured: true,
    name: "Over 2.5 goals",
    short: "Matches likely to see three goals or more.",
    title: "Over 2.5 Goals Predictions Today: High-Scoring Matches",
    desc: "Over 2.5 goals football predictions: matches where the model gives a 55% chance or better of three or more goals.",
    h1: "Over 2.5 goals predictions",
    intro: [
      "Over 2.5 goals simply means three goals or more in the match, by either team. We list every upcoming match where the model rates that at 55% or higher, with the highest chances first.",
      "Goals markets are less about who wins and more about how the game is likely to be played. Open a match page to see the expected goals for each side and the most likely scoreline.",
      "Over 2.5 goals wins when a match has three or more goals in total, counting both teams. Leagues differ a lot here. Some produce open, high-scoring games, while others are tighter. The model estimates the chance of over 2.5 from each team's scoring and conceding patterns, and that estimate sits next to the market price.",
      "Compare the two. If the model gives over 2.5 a 60% chance and the price is 2.00 (50% implied), the model rates the bet higher than the market does. If the price is 1.50 (about 67% implied), the market already expects more goals than the model. The bookmaker margin explainer shows how to measure the margin in a price."
    ],
    faq: [
      ["What does over 2.5 goals mean?", "Three or more goals in total in normal time. A 2-1 result is over 2.5. A 1-1 draw is under."],
      ["Does stoppage time count?", "Yes. Goals in added time count. Extra time in a cup match does not."],
      ["How do I find the matching under pick?", "Open the Under 2.5 goals page. It is the same model with the percentage the other way round."],
      ["What is an over 2.5 goals bet?", "It wins if the match has three or more goals in total. A 2-1 result wins, and a 1-1 result loses."]
    ]
  },
  {
    slug: "under-2-5-goals",
    group: "Goals",
    name: "Under 2.5 goals",
    short: "Tighter games where two goals or fewer is the likely outcome.",
    title: "Under 2.5 Goals Predictions Today: Low-Scoring Matches",
    desc: "Under 2.5 goals football predictions: matches where the model gives a 55% chance or better of two goals or fewer.",
    h1: "Under 2.5 goals predictions",
    intro: [
      "Under 2.5 means two goals or fewer. These are the games the model expects to be tight, cagey or defensive: matches where a single goal could decide the whole thing.",
      "Low-scoring picks are often priced close to even money, so the return is modest. They also tend to be nervous to sit through, since one early goal can change everything."
    ],
    faq: [
      ["Is under 2.5 the same as both teams not scoring?", "No. A 2-0 result is under 2.5 even though one team scored twice. Both teams to score is a different market."],
      ["How is the percentage worked out?", "It is 100% minus the model's chance of over 2.5 goals."]
    ]
  },
  {
    slug: "both-teams-to-score",
    group: "Both teams to score", featured: true,
    name: "Both teams to score",
    short: "Matches where each side is expected to find the net.",
    title: "Both Teams to Score (BTTS) Predictions Today",
    desc: "BTTS football predictions today: matches where the model gives both teams a 55% chance or better of scoring.",
    h1: "Both teams to score predictions",
    intro: [
      "Both teams to score, often called BTTS or GG, wins if each side scores at least once, whatever the final result. We list matches where the model puts that at 55% or higher.",
      "It is a popular market because you do not need to pick a winner. It helps to check the team news, though: a missing striker or a changed goalkeeper can swing it either way.",
      "Both teams to score, often shortened to BTTS, wins if each side scores at least once, whatever the final result. A 3-0 win loses, and so does a 2-0 win. The model estimates the chance of BTTS from how often each team scores and how often it concedes.",
      "BTTS is usually easier to judge in matches between two attacking sides. When one team rarely scores away from home, the price tends to be shorter, because the market already expects a clean sheet. Check team news, since a missing striker can change the picture quickly."
    ],
    faq: [
      ["What does GG mean?", "Goal-goal. Another name for both teams to score."],
      ["Does the match need to be a draw?", "No. 3-1 and 2-2 both count. 2-0 does not."],
      ["Where can I see the No option?", "On each match page. The 'one or none' price is shown next to the BTTS yes price."],
      ["Does a 3-1 result win BTTS?", "Yes. Both teams scored at least once, so the bet wins. The size of the win does not matter for this bet."]
    ]
  },
  {
    slug: "double-chance",
    group: "Double chance",
    name: "Double chance",
    short: "Two of three results covered. Safer picks, shorter odds.",
    title: "Double Chance Predictions Today: Safer Football Tips",
    desc: "Double chance football predictions: home or draw, or draw or away, where the model gives the pair a 72% chance or better.",
    h1: "Double chance predictions",
    intro: [
      "Double chance covers two of the three results in one bet: home or draw (1X), draw or away (X2), or home or away (12). You only lose if the one result you left out happens.",
      "The prices on this page are calculated from the match result odds, so they are a guide and not a quoted bookmaker price. Always check the actual price with your bookmaker before you decide.",
      "A double chance bet covers two of the three results: home or draw (1X), away or draw (X2), or home or away (12). It wins if either of the two outcomes happens, so its price is shorter than a single result.",
      "Double chance prices are worked out from the 1X2 prices, so the same bookmaker margin applies. The prices on this site are a guide calculated from the match odds, and real bookmaker prices can differ slightly. Covering two results makes a win more likely, but the return is smaller, so the choice is about price, not certainty."
    ],
    faq: [
      ["How are the double chance odds calculated?", "We combine the 1X2 prices mathematically. Real bookmaker prices can be slightly different."],
      ["When does 1X or X2 make sense?", "When you think a team will not lose but you are less sure they will win."],
      ["How does a 1X2 double chance work?", "1X means home win or draw. X2 means draw or away win. 12 means home win or away win, so a draw loses."]
    ]
  },
  {
    slug: "value-bets",
    group: "Smart picks", featured: true,
    name: "Value bets",
    short: "Where the model is more optimistic than the market.",
    title: "Football Value Bets Today: Model vs Market Odds",
    desc: "Football value bets: matches where the model's probability times the odds comes out above break-even. Model edge shown for every pick.",
    h1: "Football value bets",
    intro: [
      "A value bet is not the most likely result. It is a result the market is underpricing compared with our model. We show the edge as model probability multiplied by the odds, minus one. Above zero means the model thinks the price is too big.",
      "Be honest with yourself about what this is: one model's opinion. Models are wrong, injuries are missed, and a big edge can simply mean the model has not seen something. Use it as a reason to look closer, not a reason to bet bigger."
    ],
    faq: [
      ["What does model edge mean?", "Model probability multiplied by the odds, minus 1. A +10% edge means that, if the model is right, every 100 staked would return 110 on average over time."],
      ["Why do some picks have long odds?", "Value often hides in longer prices. We hide anything above 6.00 and anything the model rates below 30%."],
      ["Is a value bet a safe bet?", "No. Value and safety are different things. A value pick can lose most of the time."]
    ]
  },
  {
    slug: "accumulator-tips",
    group: "Accumulators", kind: "acca-hub",
    name: "Accumulator tips",
    short: "Ready-made accas built from the most likely picks.",
    title: "Accumulator Tips Today: 2, 3, 5 and 10 Odds Football Accas",
    desc: "Football accumulator tips today: 2, 3, 5 and 10 odds accas built from the model's most likely results. Add a whole acca to your slip in one tap.",
    h1: "Accumulator tips",
    intro: [
      "We build four accas each day by stacking the most likely results until the total odds reach about 2, 3, 5 and 10. We keep to two picks per league, so a single bad day in one competition cannot sink everything.",
      "Every extra leg lowers your chance of winning. A 5-odds acca of favourites can look comfortable on paper and still fall apart on one late goal. Stake small.",
      "An accumulator combines several picks into one bet, and every pick must win. The price is the product of the individual prices, so returns grow quickly as you add legs, but the chance of the whole bet winning falls.",
      "Our acca tips stack the most likely picks until the combined odds reach a target. The accumulator odds explainer shows the working, including why one losing leg loses the whole bet."
    ],
    faq: [
      ["How is the acca built?", "We take the picks with the highest model probability, skip any leg priced below 1.30 or above 3.00, and add legs until the total odds reach the target. Slips stay short because tiny-price legs are never used."],
      ["Can the acca change during the day?", "Yes. If odds move or a match kicks off, the acca is rebuilt on the next refresh."],
      ["What is the pick slip?", "A simple tracker on this site. It adds up your odds. It does not place bets."],
      ["Why do accumulators lose so often?", "Each leg must win, so the chance of the full bet is the chance of every leg multiplied together. Three picks at 60% each, if independent, win about 22% of the time."]
    ]
  },

  {
    slug: "over-1-5-goals", group: "Goals", featured: true,
    name: "Over 1.5 goals",
    short: "Matches likely to see at least two goals.",
    title: "Over 1.5 Goals Predictions Today: Safer Goals Tips",
    desc: "Over 1.5 goals predictions for today and the next two days: matches where the model gives two or more goals a 78% chance or better, with odds.",
    h1: "Over 1.5 goals predictions",
    intro: [
      "Over 1.5 is the cautious goals bet. It wins the moment a second goal goes in, whoever scores it, so the prices are short. This page lists every upcoming match where the model puts the chance of two or more goals at 78% or higher.",
      "Short prices cut both ways. At odds of 1.25 you need to win four times in five just to break even, so one 1-0 result can wipe out the profit from several wins. Use this list as a starting point and check the match page before you decide."
    ],
    faq: [
      ["What does over 1.5 goals mean?", "The match needs at least two goals in normal time. A 1-1, 2-0 or 3-2 all win. A 0-0 or a 1-0 loses."],
      ["Is over 1.5 safer than over 2.5?", "It wins more often, which is why it pays less. The extra goal you need for over 2.5 is what separates the two."],
      ["Which matches get listed?", "Any match where the model gives over 1.5 a probability of 78% or more, ranked from the highest down."]
    ]
  },
  {
    slug: "over-3-5-goals", group: "Goals",
    name: "Over 3.5 goals",
    short: "Open games where four or more goals are on the cards.",
    title: "Over 3.5 Goals Predictions Today: High-Scoring Football Tips",
    desc: "Over 3.5 goals predictions: matches where the model sees a real chance of four or more goals, with market odds and probabilities.",
    h1: "Over 3.5 goals predictions",
    intro: [
      "Four goals is a lot, and most matches fall short. That is why over 3.5 pays well and loses often. We only list matches where the model rates four or more goals at 38% or better, which is high for this market.",
      "Treat these as high-risk, high-reward picks. A 40% chance at odds of 2.60 is a fair deal on paper, but you will still lose six times in ten. Keep stakes small."
    ],
    faq: [
      ["Why is the percentage so much lower here?", "Because four goals is rare. A 40% rating in this market is a strong signal, much like 75% would be for over 1.5."],
      ["Does extra time count?", "No. Goals markets cover the 90 minutes plus stoppage time only."],
      ["Where do the odds come from?", "From the same market consensus price we show everywhere on the site. They can move before kick-off."]
    ]
  },
  {
    slug: "both-teams-not-to-score", group: "Both teams to score",
    name: "Both teams not to score",
    short: "Games where at least one side may stay quiet.",
    title: "Both Teams Not To Score Predictions Today: BTTS No Tips",
    desc: "BTTS No predictions: matches where the model thinks at least one team fails to score, with odds and a probability for each.",
    h1: "Both teams not to score predictions",
    intro: [
      "Both teams not to score, often written BTTS No, wins when one side or both go home without a goal. It suits matches with a strong favourite, a leaky underdog and little else, or two sides who rarely get chances.",
      "We list matches where the model gives the no outcome 58% or more. A 1-0 and a 0-0 both win, and so does a 4-0. One late consolation goal ends it."
    ],
    faq: [
      ["Does a 0-0 win BTTS No?", "Yes. Any score where at least one team stays on zero wins."],
      ["When does BTTS No make sense?", "When one team is very strong defensively, or the other is in poor attacking form. The match page shows the model's view."],
      ["How is it different from under 2.5 goals?", "Under 2.5 wins any 1-1 draw, but BTTS No loses it. BTTS No wins a 3-0, which loses under 2.5. The two bets react to different scores."]
    ]
  },
  {
    slug: "double-chance-1x", group: "Double chance",
    name: "Home or draw (1X)",
    short: "The home side wins or draws. Only an away win beats you.",
    title: "1X Double Chance Predictions Today: Home Win or Draw Tips",
    desc: "Home win or draw (1X) predictions: matches where the model gives the home side at least a 75% chance of not losing, with calculated odds.",
    h1: "Home or draw (1X) predictions",
    intro: [
      "Double chance 1X covers two of the three results: a home win or a draw. You lose only if the away team wins. That makes it a popular pick when a home favourite looks strong but the draw is a real worry.",
      "We list matches where the combined chance of a home win or a draw is 75% or higher. The odds shown are worked out from the match result prices and marked with a tilde, so treat them as a guide and check the real price with your bookmaker."
    ],
    faq: [
      ["What does 1X mean?", "1 is a home win and X is a draw. The bet wins if either happens."],
      ["Why are the odds marked with ~?", "Because we calculate them from the match result odds rather than quoting a bookmaker. Real prices can differ a little."],
      ["Is 1X a safe bet?", "It wins often, but the prices are short. One away win undoes several small profits."]
    ]
  },
  {
    slug: "double-chance-x2", group: "Double chance",
    name: "Draw or away (X2)",
    short: "The visitors win or draw. Only a home win beats you.",
    title: "X2 Double Chance Predictions Today: Draw or Away Win Tips",
    desc: "Draw or away win (X2) predictions: matches where the model gives the visitors at least a 70% chance of not losing, with odds.",
    h1: "Draw or away (X2) predictions",
    intro: [
      "Double chance X2 wins when the away team wins or the match is drawn. It gives you cover when you like the visitors but do not trust them to win outright, or when the home side is strong but not unbeatable.",
      "Away sides win less often than home sides, so the bar here is a little lower: we list matches where a draw or an away win comes to 70% or more. Odds are calculated from the match result prices and shown with a tilde."
    ],
    faq: [
      ["What does X2 mean?", "X is a draw and 2 is an away win. Either result wins the bet."],
      ["Why is the threshold 70% and not higher?", "Away teams carry less home advantage, so strong X2 spots are rarer. A lower bar keeps the list useful."],
      ["Can I add X2 to my slip?", "Yes. Open the Double chance tab on any match and tap the X2 price."]
    ]
  },
  {
    slug: "double-chance-12", group: "Double chance",
    name: "Home or away (12)",
    short: "Anyone wins. A draw is the only way to lose.",
    title: "12 Double Chance Predictions Today: No Draw Football Tips",
    desc: "Home or away (12) predictions: matches where the model rates a draw as unlikely and a winner at 80% or better, with calculated odds.",
    h1: "Home or away (12) predictions",
    intro: [
      "Double chance 12 wins if either team wins and loses only on a draw. It is the pick for matches that look open and attacking, where you expect a winner but cannot say who.",
      "We list matches where the model puts a win for either side at 80% or higher, which means the draw is clearly the outsider. The odds are calculated from the match result prices."
    ],
    faq: [
      ["What does 12 mean?", "1 is a home win and 2 is an away win. A draw is the only result that loses."],
      ["When is 12 a good idea?", "In matches between two attacking sides, or where both teams need the win."],
      ["Are the odds exact?", "No. They are worked out from the 1X2 prices and marked with a tilde."]
    ]
  },
  {
    slug: "acca-2-odds", group: "Accumulators", kind: "acca", acca: { target: 2, legs: 3 }, featured: true,
    name: "2 odds accumulator",
    short: "A short acca built to land around 2.00.",
    title: "2 Odds Accumulator Tips Today: 2.00 Football Acca",
    desc: "Today's 2 odds accumulator: two or three of the model's most likely results stacked to about 2.00 total odds. Add it to your slip in one tap.",
    h1: "2 odds accumulator",
    intro: [
      "A 2 odds acca is the gentlest way into accumulators. Two or three strong favourites, stacked until the total reaches about 2.00, so you only need a couple of results to land.",
      "Short does not mean safe. Even three 75% picks win together only about four times in ten. Keep the stake small and enjoy the lower variance."
    ],
    faq: [
      ["How is this acca built?", "We stack the picks with the highest model probability, skip any leg priced below 1.30 or above 3.00, and stop when the total odds reach about 2.00. Tiny-price legs are never used to pad the slip, and no more than two picks come from one league."],
      ["Why does it have so few legs?", "Every leg must pay at least 1.30, so the total is reached with fewer picks. A 2 odds slip is a short list, not a long one."],
      ["What are the chances a 2 odds accumulator wins?", "Odds of 2.00 imply a chance of about 50% before the bookmaker's margin, so roughly one in two. The margin takes a little off that, so expect slightly worse. This is an estimate, not a promise."],
      ["Does the acca change during the day?", "Yes. If a match kicks off or the odds move, it is rebuilt on the next refresh. Tap Add all to pick slip to lock in what you see."],
      ["Is an acca a good idea?", "Every extra leg lowers your chance of winning. Treat it as a small-stake bet and never chase losses with it."]
    ]
  },
  {
    slug: "acca-3-odds", group: "Accumulators", kind: "acca", acca: { target: 3, legs: 4 },
    name: "3 odds accumulator",
    short: "A balanced acca built to land around 3.00.",
    title: "3 Odds Accumulator Tips Today: Football Acca at 3.00",
    desc: "Today's 3 odds accumulator: the model's strongest picks stacked to about 3.00 total odds, with the whole acca ready to add to your slip.",
    h1: "3 odds accumulator",
    intro: [
      "Three to four likely results stacked to a total near 3.00. It pays three times your stake, which is a good middle ground between a cautious double and a long shot.",
      "We stop adding legs as soon as the target is reached, so the acca is never longer than it needs to be."
    ],
    faq: [
      ["How is this acca built?", "We stack the picks with the highest model probability, skip any leg priced below 1.30 or above 3.00, and stop when the total odds reach about 3.00. Tiny-price legs are never used to pad the slip, and no more than two picks come from one league."],
      ["Why does it have so few legs?", "Every leg must pay at least 1.30, so the total is reached with fewer picks. A 3 odds slip is a short list, not a long one."],
      ["What are the chances a 3 odds accumulator wins?", "Odds of 3.00 imply a chance of about 33% before the bookmaker's margin, so roughly one in three. The margin takes a little off that, so expect slightly worse. This is an estimate, not a promise."],
      ["Does the acca change during the day?", "Yes. If a match kicks off or the odds move, it is rebuilt on the next refresh. Tap Add all to pick slip to lock in what you see."],
      ["Is an acca a good idea?", "Every extra leg lowers your chance of winning. Treat it as a small-stake bet and never chase losses with it."]
    ]
  },
  {
    slug: "acca-5-odds", group: "Accumulators", kind: "acca", acca: { target: 5, legs: 6 }, featured: true,
    name: "5 odds accumulator",
    short: "A bigger acca built to land around 5.00.",
    title: "5 Odds Accumulator Tips Today: Football Acca at 5.00",
    desc: "Today's 5 odds accumulator built from the model's most likely results, about 5.00 total odds, with no more than two picks from one league.",
    h1: "5 odds accumulator",
    intro: [
      "Five times your stake needs four to six legs, and each one is another chance for a late goal to ruin the day. We spread the picks across leagues to avoid one bad evening in a single competition sinking everything.",
      "This is a small-stake bet. If it comes in, great. If not, tomorrow's acca is a fresh start, not a reason to raise the stake."
    ],
    faq: [
      ["How is this acca built?", "We stack the picks with the highest model probability, skip any leg priced below 1.30 or above 3.00, and stop when the total odds reach about 5.00. Tiny-price legs are never used to pad the slip, and no more than two picks come from one league."],
      ["Why does it have so few legs?", "Every leg must pay at least 1.30, so the total is reached with fewer picks. A 5 odds slip is a short list, not a long one."],
      ["What are the chances a 5 odds accumulator wins?", "Odds of 5.00 imply a chance of about 20% before the bookmaker's margin, so roughly one in five. The margin takes a little off that, so expect slightly worse. This is an estimate, not a promise."],
      ["Does the acca change during the day?", "Yes. If a match kicks off or the odds move, it is rebuilt on the next refresh. Tap Add all to pick slip to lock in what you see."],
      ["Is an acca a good idea?", "Every extra leg lowers your chance of winning. Treat it as a small-stake bet and never chase losses with it."]
    ]
  },
  {
    slug: "acca-10-odds", group: "Accumulators", kind: "acca", acca: { target: 10, legs: 9 },
    name: "10 odds accumulator",
    short: "A long acca built to land around 10.00.",
    title: "10 Odds Accumulator Tips Today: Football Acca at 10.00",
    desc: "Today's 10 odds accumulator: five to nine of the model's most likely picks stacked to about 10.00 total odds. Small stakes only.",
    h1: "10 odds accumulator",
    intro: [
      "Ten times your stake sounds great, and it usually takes five to nine legs to get there. Even when every pick is a favourite, the chance of all of them winning is small.",
      "We build it from the strongest picks on the board and keep to two per league. Think of it as a lottery ticket with better odds, and stake accordingly."
    ],
    faq: [
      ["How is this acca built?", "We stack the picks with the highest model probability, skip any leg priced below 1.30 or above 3.00, and stop when the total odds reach about 10.00. Tiny-price legs are never used to pad the slip, and no more than two picks come from one league."],
      ["Why does it have so few legs?", "Every leg must pay at least 1.30, so the total is reached with fewer picks. A 10 odds slip is a short list, not a long one."],
      ["What are the chances a 10 odds accumulator wins?", "Odds of 10.00 imply a chance of about 10% before the bookmaker's margin, so roughly one in ten. The margin takes a little off that, so expect slightly worse. This is an estimate, not a promise."],
      ["Does the acca change during the day?", "Yes. If a match kicks off or the odds move, it is rebuilt on the next refresh. Tap Add all to pick slip to lock in what you see."],
      ["Is an acca a good idea?", "Every extra leg lowers your chance of winning. Treat it as a small-stake bet and never chase losses with it."]
    ]
  },
  {
    slug: "under-3-5-goals", group: "Goals",
    name: "Under 3.5 goals",
    short: "Tight games where three goals or fewer is the likely outcome.",
    title: "Under 3.5 Goals Predictions Today: Low-Scoring Football Tips",
    desc: "Under 3.5 goals predictions: matches where the model gives a 60% chance or better of three goals or fewer, with odds.",
    h1: "Under 3.5 goals predictions",
    intro: [
      "Under 3.5 means three goals or fewer in the whole match. It is the safer side of the over 3.5 bet, and it wins in every game that finishes 2-1, 1-1, 2-0 or 1-0.",
      "We list the upcoming matches where the model gives under 3.5 a 60% chance or better. Check the open match page for the expected goals on each side before you add one to your slip."
    ],
    faq: [
      ["What does under 3.5 goals mean?", "Three goals or fewer in total in normal time. A 2-1 result is under 3.5. A 3-1 result is over."],
      ["How is it different from under 2.5?", "Under 2.5 loses to a 2-1 win, but under 3.5 wins it. Under 3.5 is the more forgiving line."],
      ["Does stoppage time count?", "Yes. Goals in added time count, and extra time in a cup match does not."]
    ]
  },
];

export const CAT_BY_SLUG = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));

// ---------- home page ----------
export const HOME = {
  title: "Football Predictions Today: Free Tips & Odds | GoalDossier",
  desc: "Free football predictions for today and tomorrow: win probabilities, over/under and BTTS picks with odds for every match, live scores and a public track record.",
  // Evergreen guide shown on the home page. Plain text only; links are added in views.js.
  guide: [
    { h: "How we make football predictions", p: [
      "Every match on GoalDossier carries two sets of numbers side by side. The first is the bookmaker price, with the bookmaker's margin taken out so it reads as a fair chance. The second is a statistical model's own estimate of how likely each result is: a home win, a draw, an away win, goals and both teams to score. When the two agree, the price is fair. When they disagree, that match deserves a closer look.",
      "A pick is only published when the model's chance clears a minimum for its market: 45% for a match result, 55% for goals and both teams to score, and 70% for double chance. A match that does not clear the bar is shown without a pick, instead of being forced into one."
    ] },
    { h: "How to read a prediction card", p: [
      "The percentage beside each team is the model's chance of that team winning, and the bar underneath splits the match into home win, draw and away win. Our pick is the single strongest market for that match, shown with the model's chance and the odds. Tap All odds to see the match result, goals, both teams to score and double chance prices.",
      "A high chance is not the same as good value. A 75% pick at odds of 1.25 pays very little, while a 45% pick at 2.60 can be worth more over time. That is why the bet-type pages show our chance and the market's own chance on the same line."
    ] },
    { h: "We publish our record", p: [
      "Every pick is saved before kick-off and marked won or lost against the 90-minute score. The track record page lists every settled pick, month by month, with the wins and the losses together. Nothing is removed afterwards."
    ] },
    { h: "Using predictions responsibly", p: [
      "GoalDossier is an information site. It does not take bets and does not promise winners. Predictions are estimates, team news can change a match after the numbers are set, and odds move. Bet only where it is legal, only if you are 18 or older, and only with money you can afford to lose."
    ] }
  ],
  faq: [
    ["Are the football predictions on GoalDossier free?", "Yes. Reading every prediction, odds table, league page and the track record is free, with no account and no subscription."],
    ["How accurate are the predictions?", "Nobody can promise accuracy in football. The model gives probabilities, not certainties, so a 70% pick still loses three times in ten. The track record page shows how every settled pick performed, wins and losses together."],
    ["How are the predictions made?", "We take bookmaker odds, remove the margin to get a fair chance, and compare it with a statistical model's own probability for the result, the goals lines and both teams to score. A pick appears only when the model's chance clears a minimum for that market."],
    ["What is a banker pick?", "A banker is the match where the model is most sure of the result, rated at 62% or higher for one side. Safe does not mean certain, and short odds mean a small return when it lands."],
    ["What does market chance mean?", "It is the chance hidden in the bookmaker's price once the margin is removed. When our chance is higher than the market's, the price may be generous. When it is lower, the market is already shorter than our numbers."],
    ["Can I bet on GoalDossier?", "No. GoalDossier does not take bets. Use a licensed bookmaker where gambling is legal, and only if you are 18 or older."],
    ["How often is the data updated?", "Odds and probabilities refresh every few minutes through the day, and live scores update about every 15 to 30 seconds."],
    ["Which time zone are kick-off times in?", "Your own. Each kick-off is converted to the time zone of your device. Pages written for search engines show West Africa Time until your browser converts them."]
  ]
};

// ---------- contact logos (inline SVG, so no extra requests) ----------
const CI = {
  whatsapp: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
  telegram: "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z",
  x: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
  email: "M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1.6 2.2 7.4 5.6 7.4-5.6zM4 8.9V17h16V8.9l-8 6.1z"
};
CI.channel = CI.telegram;
// A contact logo. kind: whatsapp | telegram | channel | x | email.
export const cIcon = (kind, size = 20) => CI[kind] ? `<svg class="ci ci-${kind}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="${CI[kind]}"/></svg>` : "";

// ---------- static pages ----------
// Contact details. Change them here only.
const CENTRAL_CHANNEL = "zurepicks"; // the part after t.me/
export const CONTACT = {
  whatsapp: "+234 915 469 7507",
  phoneIntl: "+2349154697507", // international format (E.164), used in the structured data Google reads
  whatsappLink: "https://wa.me/2349154697507",
  telegramPersonal: "@Aiam_B",
  telegramPersonalLink: "https://t.me/Aiam_B",
  // The one shared Telegram channel for all the sites (it is ZurePick's channel). When it gets its neutral business name, change CENTRAL_CHANNEL below.
  channel: `t.me/${CENTRAL_CHANNEL}`,
  channelLink: `https://t.me/${CENTRAL_CHANNEL}`,
  email: "goaldossier.official@gmail.com",
  emailLink: "mailto:goaldossier.official@gmail.com",
  // X (Twitter): fill both lines and the X logo appears everywhere. Example: x: "@yourname", xLink: "https://x.com/yourname"
  x: "@goaldossier",
  xLink: "https://x.com/goaldossier"
};


// Popular clubs with a team page. Aliases are the names the football feeds use for the same club.
export const TEAMS = [
  { name: "Arsenal", aliases: ["Arsenal"] },
  { name: "Chelsea", aliases: ["Chelsea"] },
  { name: "Liverpool", aliases: ["Liverpool"] },
  { name: "Manchester City", aliases: ["Manchester City", "Man City"] },
  { name: "Manchester United", aliases: ["Manchester United", "Man United", "Man Utd"] },
  { name: "Tottenham", aliases: ["Tottenham", "Tottenham Hotspur", "Spurs"] },
  { name: "Newcastle", aliases: ["Newcastle", "Newcastle United"] },
  { name: "Aston Villa", aliases: ["Aston Villa"] },
  { name: "Bournemouth", aliases: ["Bournemouth"] },
  { name: "Brentford", aliases: ["Brentford"] },
  { name: "Brighton", aliases: ["Brighton", "Brighton & Hove Albion", "Brighton and Hove Albion"] },
  { name: "Coventry City", aliases: ["Coventry City", "Coventry"] },
  { name: "Crystal Palace", aliases: ["Crystal Palace"] },
  { name: "Everton", aliases: ["Everton"] },
  { name: "Fulham", aliases: ["Fulham"] },
  { name: "Hull City", aliases: ["Hull City", "Hull"] },
  { name: "Ipswich Town", aliases: ["Ipswich Town", "Ipswich"] },
  { name: "Leeds United", aliases: ["Leeds United", "Leeds"] },
  { name: "Nottingham Forest", aliases: ["Nottingham Forest", "Nott'm Forest"] },
  { name: "Sunderland", aliases: ["Sunderland"] },
  { name: "Real Madrid", aliases: ["Real Madrid"] },
  { name: "Barcelona", aliases: ["Barcelona", "FC Barcelona"] },
  { name: "Atletico Madrid", aliases: ["Atletico Madrid", "Atlético Madrid", "Atletico"] },
  { name: "Bayern Munich", aliases: ["Bayern Munich", "Bayern München", "FC Bayern"] },
  { name: "Borussia Dortmund", aliases: ["Borussia Dortmund", "Dortmund"] },
  { name: "PSG", aliases: ["Paris Saint-Germain", "Paris Saint Germain", "PSG"] },
  { name: "Juventus", aliases: ["Juventus"] },
  { name: "AC Milan", aliases: ["AC Milan", "Milan"] },
  { name: "Inter Milan", aliases: ["Inter", "Inter Milan", "FC Internazionale"] },
  { name: "Napoli", aliases: ["Napoli", "SSC Napoli"] },
  { name: "Ajax", aliases: ["Ajax", "AFC Ajax"] },
  { name: "Benfica", aliases: ["Benfica", "SL Benfica"] },
  { name: "Porto", aliases: ["Porto", "FC Porto"] },
  { name: "Sporting CP", aliases: ["Sporting CP", "Sporting Clube de Portugal", "Sporting Lisbon"] },
  { name: "Celtic", aliases: ["Celtic"] },
  { name: "Galatasaray", aliases: ["Galatasaray"] },
  { name: "Fenerbahce", aliases: ["Fenerbahce", "Fenerbahçe"] },
  { name: "Al Ahly", aliases: ["Al Ahly", "Al-Ahly"] },
  { name: "Kaizer Chiefs", aliases: ["Kaizer Chiefs"] },
  { name: "Mamelodi Sundowns", aliases: ["Mamelodi Sundowns", "Sundowns"] },
  { name: "Enyimba", aliases: ["Enyimba", "Enyimba FC"] },
  { name: "Rangers", aliases: ["Rangers", "Rangers FC"] },
  { name: "Lille", aliases: ["Lille", "LOSC Lille"] },
  { name: "Kwara United", aliases: ["Kwara United", "Kwara Utd"] },
  { name: "Kano Pillars", aliases: ["Kano Pillars", "Kano Pillars FC"] }
].map((t) => ({ ...t, slug: t.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }));
// Where a club is based, and its home ground where it is well known. Only add facts that are certain.
const TEAM_FACTS = {
  "arsenal": { city: "London", stadium: "Emirates Stadium", founded: 1886, lk: "England|premier league" },
  "chelsea": { city: "London", stadium: "Stamford Bridge", founded: 1905, lk: "England|premier league" },
  "tottenham": { city: "London", stadium: "Tottenham Hotspur Stadium", founded: 1882, lk: "England|premier league" },
  "liverpool": { city: "Liverpool", stadium: "Anfield", founded: 1892, lk: "England|premier league" },
  "manchester-city": { city: "Manchester", stadium: "Etihad Stadium", founded: 1880, lk: "England|premier league" },
  "manchester-united": { city: "Manchester", stadium: "Old Trafford", founded: 1878, lk: "England|premier league" },
  "newcastle": { city: "Newcastle upon Tyne", stadium: "St James' Park", founded: 1892, lk: "England|premier league" },
  "aston-villa": { city: "Birmingham", stadium: "Villa Park", founded: 1874, lk: "England|premier league" },
  "bournemouth": { city: "Bournemouth", stadium: "Vitality Stadium", founded: 1899, lk: "England|premier league" },
  "brentford": { city: "London", stadium: "Gtech Community Stadium", founded: 1889, lk: "England|premier league" },
  "brighton": { city: "Brighton", stadium: "Amex Stadium", founded: 1901, lk: "England|premier league" },
  "coventry-city": { city: "Coventry", founded: 1883, lk: "England|premier league" },
  "crystal-palace": { city: "London", stadium: "Selhurst Park", founded: 1905, lk: "England|premier league" },
  "everton": { city: "Liverpool", stadium: "Hill Dickinson Stadium", founded: 1878, lk: "England|premier league" },
  "fulham": { city: "London", stadium: "Craven Cottage", founded: 1879, lk: "England|premier league" },
  "hull-city": { city: "Hull", stadium: "MKM Stadium", founded: 1904, lk: "England|premier league" },
  "ipswich-town": { city: "Ipswich", stadium: "Portman Road", founded: 1878, lk: "England|premier league" },
  "leeds-united": { city: "Leeds", stadium: "Elland Road", founded: 1919, lk: "England|premier league" },
  "nottingham-forest": { city: "Nottingham", stadium: "City Ground", founded: 1865, lk: "England|premier league" },
  "sunderland": { city: "Sunderland", stadium: "Stadium of Light", founded: 1879, lk: "England|premier league" },
  "real-madrid": { city: "Madrid", stadium: "Santiago Bernabéu", founded: 1902, lk: "Spain|la liga" },
  "barcelona": { city: "Barcelona", founded: 1899, lk: "Spain|la liga" },
  "atletico-madrid": { city: "Madrid", founded: 1903, lk: "Spain|la liga" },
  "bayern-munich": { city: "Munich", stadium: "Allianz Arena", founded: 1900, lk: "Germany|bundesliga" },
  "borussia-dortmund": { city: "Dortmund", stadium: "Signal Iduna Park", founded: 1909, lk: "Germany|bundesliga" },
  "psg": { city: "Paris", stadium: "Parc des Princes", founded: 1970, lk: "France|ligue 1" },
  "juventus": { city: "Turin", founded: 1897, lk: "Italy|serie a" },
  "ac-milan": { city: "Milan", stadium: "San Siro", founded: 1899, lk: "Italy|serie a" },
  "inter-milan": { city: "Milan", stadium: "San Siro", founded: 1908, lk: "Italy|serie a" },
  "napoli": { city: "Naples", founded: 1926, lk: "Italy|serie a" },
  "ajax": { city: "Amsterdam", stadium: "Johan Cruyff Arena", founded: 1900, lk: "Netherlands|eredivisie" },
  "benfica": { city: "Lisbon", stadium: "Estádio da Luz", founded: 1904, lk: "Portugal|" },
  "porto": { city: "Porto", stadium: "Estádio do Dragão", founded: 1893, lk: "Portugal|" },
  "sporting-cp": { city: "Lisbon", stadium: "Estádio José Alvalade", founded: 1906, lk: "Portugal|" },
  "celtic": { city: "Glasgow", stadium: "Celtic Park", founded: 1887, lk: "Scotland|" },
  "rangers": { city: "Glasgow", stadium: "Ibrox Stadium", founded: 1872, lk: "Scotland|" },
  "galatasaray": { city: "Istanbul", founded: 1905, lk: "Turkey|" },
  "fenerbahce": { city: "Istanbul", stadium: "Şükrü Saracoğlu Stadium", founded: 1907, lk: "Turkey|" },
  "al-ahly": { city: "Cairo", founded: 1907, lk: "Egypt|" },
  "kaizer-chiefs": { city: "Johannesburg", stadium: "FNB Stadium", founded: 1970, lk: "South Africa|" },
  "mamelodi-sundowns": { city: "Pretoria", stadium: "Loftus Versfeld", founded: 1970, lk: "South Africa|" },
  "enyimba": { city: "Aba", founded: 1976, lk: "Nigeria|" },
  "kwara-united": { city: "Ilorin", lk: "Nigeria|" },
  "kano-pillars": { city: "Kano", stadium: "Sani Abacha Stadium", lk: "Nigeria|" },
  "lille": { city: "Lille", lk: "France|ligue 1" }
};
export const TEAMS_WITH_FACTS = TEAMS.map((t) => ({ ...t, ...(TEAM_FACTS[t.slug] || {}) }));
export const TEAM_BY_SLUG = Object.fromEntries(TEAMS_WITH_FACTS.map((t) => [t.slug, t]));

export const PAGES = {
  "btts-gg-explained": {
    title: "BTTS and GG Meaning: Both Teams to Score Explained",
    desc: "What BTTS, GG and NG mean, which scorelines win, how it differs from over 2.5 goals and what to check before a match.",
    h1: "BTTS and GG: both ends of the pitch",
    body: [
      `<p>BTTS means both teams to score. Many bettors call it GG. The question is simple: will each side find the net at least once? Who wins the match makes no difference.</p>`,
      `<h2>Which scorelines win?</h2><ul><li><b>BTTS Yes (GG) wins:</b> 1-1, 2-1, 3-2.</li><li><b>BTTS No (NG) wins:</b> 0-0, 1-0, 3-0.</li></ul>`,
      `<h2>BTTS or over 2.5 goals?</h2><p>They look like twins until the final whistle. A 1-1 draw wins BTTS but loses over 2.5. A 3-0 win does the reverse. Pick BTTS when you expect both attacks to score, and a goals line when you only care about the total.</p>`,
      `<h2>Before you back it</h2><ul><li>Does each team score regularly, home or away?</li><li>Is a key striker or goalkeeper missing?</li><li>Is one side so much stronger that the other may be shut out?</li></ul>`,
      `<p>See the matches that clear our rule on <a href="/predictions/both-teams-to-score">both teams to score predictions</a> and <a href="/predictions/both-teams-not-to-score">BTTS No predictions</a>.</p>`,
      `<p><b>18+ only.</b> No bet is certain. See <a href="/responsible-gambling">responsible gambling</a>.</p>`
    ].join("")
  },
  "over-under-goals-explained": {
    title: "Over/Under Goals Explained: 1.5, 2.5 and 3.5",
    desc: "What over and under 1.5, 2.5 and 3.5 goals mean, with winning and losing scorelines and how to choose a line.",
    h1: "Over/under goals: pick your line",
    body: [
      `<p>An over/under bet is about the total number of goals, counting both teams. The half goal means there is no tie on the line: your pick wins or loses.</p>`,
      `<h2>The three common lines</h2><ul><li><b>Over 1.5</b> needs two goals or more. 1-1 wins, 1-0 loses.</li><li><b>Over 2.5</b> needs three or more. 2-1 wins, 1-1 loses.</li><li><b>Over 3.5</b> needs four or more. 3-1 wins, 2-1 loses.</li></ul><p>Each under bet wins on the other side of the same line.</p>`,
      `<h2>Choosing a line</h2><p>A lower over line lands more often and pays less. A higher one pays more and misses more. Compare the chance with the price before you choose.</p>`,
      `<p>Today's matches: <a href="/predictions/over-1-5-goals">over 1.5</a>, <a href="/predictions/over-2-5-goals">over 2.5</a>, <a href="/predictions/under-2-5-goals">under 2.5</a>, <a href="/predictions/over-3-5-goals">over 3.5</a> and <a href="/predictions/under-3-5-goals">under 3.5</a>.</p>`,
      `<p><b>18+ only.</b> No bet is certain. See <a href="/responsible-gambling">responsible gambling</a>.</p>`
    ].join("")
  },
  "double-chance-explained": {
    title: "Double Chance Explained: What 1X, X2 and 12 Mean",
    desc: "Double chance covers two of the three match results. Learn 1X, X2 and 12, why the odds are shorter and when it can still lose.",
    h1: "Double chance: two results, one pick",
    body: [
      `<p>A match can end three ways: home win, draw or away win. Double chance lets one bet cover two of them.</p>`,
      `<h2>The three choices</h2><ul><li><b>1X:</b> home win or draw. Loses only if the away team wins.</li><li><b>X2:</b> draw or away win. Loses only if the home team wins.</li><li><b>12:</b> either team wins. Loses only on a draw.</li></ul>`,
      `<h2>The trade</h2><p>Covering two results means shorter odds. At 1.25 a bet must win 80 times in 100 just to break even, so a wide net still needs a fair price.</p>`,
      `<p>See <a href="/predictions/double-chance">double chance predictions</a>, <a href="/predictions/double-chance-1x">1X</a>, <a href="/predictions/double-chance-x2">X2</a> and <a href="/predictions/double-chance-12">12</a>.</p>`,
      `<p><b>18+ only.</b> No bet is certain. See <a href="/responsible-gambling">responsible gambling</a>.</p>`
    ].join("")
  },
  "how-we-predict": {
    title: "How Our Football Predictions Work | GoalDossier",
    desc: "How GoalDossier builds football predictions: where the odds come from, how bookmaker margins are removed, what the model does, and what it cannot do.",
    h1: "How our football predictions work",
    body: [
      `<p>GoalDossier is an information site. We do not take bets. Each prediction is an estimate built from two things: the bookmaker odds for a match, and a model read of how likely each result is.</p>`,
      `<h2>Where the odds come from</h2><p>Odds are the prices bookmakers publish. Every bookmaker builds a margin into its prices, so the prices for all outcomes add up to more than 100%. We take that margin out to estimate the market's own chance for each outcome. That gives a fair comparison point for the model.</p>`,
      `<h2>What the model does</h2><p>The model gives a percentage chance for each result and market, such as a home win, a draw, over 2.5 goals or both teams to score. A pick is only shown when its chance clears the minimum for its category. Each category page says what it uses.</p>`,
      `<h2>What the model cannot do</h2><p>No model can predict a football result with certainty. Team news, injuries, weather and a single moment of play can change a match. A pick with a high chance can still lose, and a pick with a low chance can still win. Odds also move before kick-off.</p>`,
      `<h2>How we show results</h2><p>When a match finishes, each pick is marked won or lost against the final score. Picks are kept on the <a href="/track-record">track record page</a> so you can judge the whole record, not one good or bad day.</p>`,
      `<h2>Responsible use</h2><p>Use the predictions as information, not as advice to bet. Bet only where it is legal where you live, and only what you can afford to lose. See <a href="/responsible-gambling">responsible gambling</a> for help and warning signs.</p>`
    ]
  },
  contact: {
    title: "Contact GoalDossier: Email, WhatsApp, Telegram & X",
    desc: "Get in touch with GoalDossier by email, WhatsApp or Telegram. Questions about a prediction, the site or a bug are welcome.",
    h1: "Contact us",
    body: [
      `<p>Questions about a prediction, a page that looks wrong, or a bug you have spotted? Choose the channel that suits you.</p>`,
      `<div class="cbtns">`
      + `<button type="button" class="cbtn" data-contact="email"><span class="cb-ic ic-email">${cIcon("email", 24)}</span><span class="cb-t"><b>Email us</b><span>Longer questions and bug reports</span></span></button>`
      + `<button type="button" class="cbtn" data-contact="whatsapp"><span class="cb-ic ic-whatsapp">${cIcon("whatsapp", 24)}</span><span class="cb-t"><b>WhatsApp</b><span>Quick questions</span></span></button>`
      + `<button type="button" class="cbtn" data-contact="telegram"><span class="cb-ic ic-telegram">${cIcon("telegram", 24)}</span><span class="cb-t"><b>Telegram</b><span>Direct messages</span></span></button>`
      + `<button type="button" class="cbtn" data-contact="channel"><span class="cb-ic ic-telegram">${cIcon("channel", 24)}</span><span class="cb-t"><b>Telegram channel</b><span>Daily updates and results</span></span></button>`
      + (CONTACT.xLink ? `<a class="cbtn" href="${CONTACT.xLink}" target="_blank" rel="noopener"><span class="cb-ic ic-x">${cIcon("x", 22)}</span><span class="cb-t"><b>X (Twitter)</b><span>${CONTACT.x || "Follow us"}</span></span></a>` : "")
      + `</div>`,
      `<p class="ct-line"><b>Phone / WhatsApp:</b> <a href="tel:${CONTACT.phoneIntl}">${CONTACT.whatsapp}</a> &middot; <b>Email:</b> <a href="${CONTACT.emailLink}">${CONTACT.email}</a> &middot; <b>X:</b> <a href="${CONTACT.xLink}" target="_blank" rel="noopener">${CONTACT.x}</a></p>`,
      `<h2>What we do with your message</h2><p>We only use the details you send to reply to you. We do not sell them or add them to a mailing list without asking first. We are not able to give personal betting advice; the predictions on this site are the same for everyone.</p>`
    ]
  },
  "ai-football-predictions": {
    title: "AI Football Predictions and Scout, Our AI Helper | GoalDossier",
    desc: "How AI football predictions work, how accurate they are, what the odds mean, and why no AI can guarantee a win. Meet Scout, the GoalDossier AI helper.",
    h1: "AI football predictions, explained honestly",
    body: [
      `<p class="lead"><img src="/assets/scout-logo.svg" width="64" height="64" alt="Scout AI logo" style="float:left;margin:0 14px 6px 0;border-radius:16px"> Let's be straight from the start. No AI can reliably tell you who wins a football match. What an AI can do well is read a lot of odds and numbers, very quickly, and show you what they seem to say. This page explains how that works here, what it can't do, and why we built it.</p>`,
      `<h2>What is an AI football prediction?</h2><p>An AI football prediction is an estimate of what might happen in a match, worked out by a computer model rather than a hunch. On GoalDossier the model looks at the bookmaker odds for each match, takes out the bookmaker's built-in margin to get a fairer chance, and sets that beside the model's own read. You get the numbers. You decide what to make of them.</p>`,
      `<h2>Meet Scout, the AI prediction helper</h2><p>Scout is the small assistant in the corner of the screen. Tap it and ask a question: how accurate the picks are, what the odds mean, where today's matches are, or how to use the notes page. Scout doesn't chat like a person and doesn't know anything about your bets. It answers from the same plain notes written on this page.</p>`,
      `<h2>Why we built it</h2><p>Football has a lot of matches every day, and checking the odds for each one by hand takes ages. We wanted something that gets through the numbers quickly, covers more games than one person could, and keeps the wording plain. Speed and reach are the reason. Accuracy is what we aim for, but it is not something we can promise.</p>`,
      `<h2>How accurate are AI football predictions?</h2><p>Honestly? Sometimes right, sometimes not. Football is full of surprises: a red card, a late injury, a deflected shot. A sensible pick can still lose. Over a long run you can check how the picks did on the <a href="/track-record">track record page</a>, and judge the whole record rather than one good weekend or one bad one.</p>`,
      `<h2>Can AI guarantee a winning football bet?</h2><p>No. Nothing and nobody can guarantee a football result. If a site or a person says they have a sure win, treat that as a warning sign. Our predictions are estimates, not guarantees, and they are not betting advice.</p>`,
      `<h2>Free AI football tips, and what free means here</h2><p>Reading the predictions and using Scout is free. We don't take bets and we don't sell tips in a shop. The site earns nothing from a pick winning or losing, so there is no reason for us to push one on you.</p>`,
      `<h3>AI football predictions for today and tomorrow</h3><p>Today's and tomorrow's matches, each with the odds, the model's chances and the picks. Start with <a href="/football-predictions-today">today's football predictions</a> or <a href="/football-predictions-tomorrow">tomorrow's</a>.</p>`,
      `<h3>Premier League and other league AI predictions</h3><p>Browse by competition on the <a href="/leagues">leagues page</a>. Each league shows its fixtures, its table and the recent form of the teams in it.</p>`,
      `<h3>Over 2.5 goals and both teams to score predictions</h3><p>Goal markets sit next to the match result, so you can compare them side by side. The <a href="/predictions">all tips page</a> lists every category in one place.</p>`,
      `<h3>Football odds analysis explained</h3><p>Each match shows the bookmaker's price and the model's chance together. A price that looks too short or too long is easy to spot once both numbers are on the same line.</p>`,
      `<h3>Live scores and results</h3><p>Follow matches as they are played on the <a href="/live">live page</a>, then check finished games on <a href="/results">results</a>.</p>`,
      `<h2>Short notes: where Scout may not be clear</h2>`,
      `<ul><li>Team news changes fast. Lineups and injuries can land after a pick is made.</li><li>Odds move. The price you see may not be the price you get.</li><li>Smaller leagues have less data, so their picks are less reliable.</li><li>Scout explains numbers. It cannot see the pitch, the weather or the mood in the dressing room.</li><li>Scout can misread a question. If an answer is off, rephrase it or read the page.</li></ul>`,
      `<h2>Before you act on any pick</h2><p>Check the team news, compare the price with another bookmaker, and decide the most you are willing to lose before you look at a single pick. If a pick makes you want to chase a loss, step away. The <a href="/responsible-gambling">responsible gambling page</a> explains the signs to watch for and where to get help.</p>`,
      `<h2>Questions people ask</h2>`,
      `<details><summary>Is Scout a real person?</summary><p>No. Scout is an AI helper and it can make mistakes. It is not a tipster.</p></details><details><summary>Do I need to pay?</summary><p>No. Reading the predictions and using Scout is free.</p></details><details><summary>Can I use my voice?</summary><p>Yes. The <a href="/notes">notes page</a> has a microphone. Tap it, speak, and your words are typed out. Your notes stay in your own browser.</p></details><details><summary>Is this betting advice?</summary><p>No. GoalDossier is an information site. We take no bets, and odds can change at any time.</p></details>`,
      `<p><b>18+ only.</b> Please bet responsibly, only where it is legal where you live, and only what you can afford to lose.</p>`
    ]
  },
  notes: {
    title: "Notes with Voice | GoalDossier",
    desc: "Write your football notes and speak them with the microphone. Your notes stay in your own browser.",
    h1: "Your notes",
    noindex: true,
    body: [
      `<p>Jot down picks you are thinking about, questions for Scout, or your own reasons. Tap the mic to speak. Your notes are saved in this browser only, and nobody else can see them.</p>`,
      `<div class="notes-tools"><button type="button" class="mic-btn" id="micBtn" aria-pressed="false"><span aria-hidden="true">●</span> <span id="micLabel">Start speaking</span></button><button type="button" class="notes-btn" id="copyNotes">Copy</button><button type="button" class="notes-btn" id="clearNotes">Clear</button><span class="mono" id="wordCount">0 words</span></div>`,
      `<label class="sr" for="notesBox">Your notes</label><textarea class="notes-box" id="notesBox" placeholder="Type here, or tap Start speaking…"></textarea>`,
      `<p class="notes-status" id="micStatus" role="status" aria-live="polite"></p>`,
      `<p>Tip: the microphone works best in Chrome on Android or Safari on iPhone. It asks for your permission the first time, and a quiet room helps.</p>`
    ]
  },
  about: {
    title: "About GoalDossier: Free Football Predictions & Public Track Record",
    desc: "GoalDossier is a free football predictions site: market odds, model probabilities, live scores and league tables in one place.",
    h1: "About GoalDossier",
    body: [
      "<p>GoalDossier started with a simple annoyance: checking a football match meant opening four different sites for odds, form, live scores and the league table. We put the useful parts on one fast page.</p>",
      "<p>For every upcoming match you can see the market odds for the result, goals and both-teams-to-score, next to a probability from a statistical model. Where the two disagree, we point it out.</p>",
      "<h2>What we are not</h2>",
      "<p>We are not a bookmaker and we do not take bets. We do not sell tips, and we do not promise winners. Football is unpredictable and anyone who says otherwise is selling something.</p>",
      "<h2>Where the data comes from</h2>",
      "<p>Fixtures, odds, predictions and live scores come from a third-party sports data provider. The odds are one consensus price for each market, not a comparison between bookmakers. League tables come from the same provider and from public competition data.</p>",
      "<h2>Our promise</h2>",
      "<p>We will always say plainly what the numbers are and where they come from, and we will fix mistakes when we find them.</p>"
    ].join("")
  },
  "how-it-works": {
    title: "How to Read GoalDossier Predictions: Odds, Edge and Accas",
    desc: "How to read the probabilities, odds, model edge and accumulator tips on GoalDossier, and what they can and cannot tell you.",
    h1: "How to read our predictions",
    body: [
      "<h2>Model probability</h2>",
      "<p>For each match the model estimates the chance of a home win, a draw and an away win, plus the chance of over 2.5 goals and of both teams scoring. These are percentages that add up across the three results.</p>",
      "<h2>Market odds</h2>",
      "<p>The odds shown are a single consensus price. Decimal odds of 2.00 mean a stake of 10 returns 20 including the stake. Higher odds mean the market thinks the result is less likely.</p>",
      "<h2>Model edge</h2>",
      "<p>Edge is the model's probability multiplied by the odds, minus one. If the model says 50% and the odds are 2.40, the edge is +20%. It means the model likes the price, not that the bet will win.</p>",
      "<h2>Double chance prices</h2>",
      "<p>Double chance odds are calculated from the 1X2 prices. They are a guide, and real bookmaker prices can be slightly different.</p>",
      "<h2>Accumulators</h2>",
      "<p>Our acca tips stack the most likely picks until the total odds reach a target. The more legs, the lower the chance that all of them win.</p>",
      "<h2>What the numbers cannot see</h2>",
      "<p>A model does not know about a late injury, a changed line-up or a team with nothing to play for. Always check team news before you decide.</p>"
    ].join("")
  },
  "decimal-odds-explained": {
    title: "Decimal Odds Explained: How to Read and Work Out Football Betting Odds | GoalDossier",
    desc: "What decimal odds mean, how to work out your return and profit, how fractional and American odds convert, and how accumulator odds multiply.",
    h1: "Decimal odds explained",
    body: [
      "<p>Most football betting odds you will see in Nigeria, Ghana, Kenya and South Africa are decimal odds, and most bookmakers show them that way by default. This page explains what the number means, how to work out what you would get back, and how to read the other formats you may come across. It is information only, not a guide to which bet to place.</p>",
      "<h2>What a decimal price means</h2>",
      "<p>The number is the total you get back for each unit staked, including your stake. A price of 2.50 on a stake of 10 returns 25 in total, which is a profit of 15. The formula is simple: return = stake x odds, and profit = stake x (odds minus 1).</p>",
      "<h2>Working out the implied chance</h2>",
      "<p>Divide 1 by the decimal price to get the chance the bookmaker is pricing in. A price of 2.50 implies a 40% chance (1 / 2.50 = 0.40). Lower prices mean the result is seen as more likely. Across all outcomes of one match, the implied chances add up to a little over 100%. The extra is the bookmaker's margin.</p>",
      "<h2>Fractional and American odds</h2>",
      "<p>Fractional odds, common in the UK and Ireland, are the profit per unit staked. To convert, add 1 to the fraction: 5/2 is 2.50 in decimal, and 6/4 is 2.50 as well. American odds, common in the United States, come in two forms. A positive number such as +150 means 150 profit on a stake of 100, which is 2.50 in decimal. A negative number such as -200 means you must stake 200 to win 100, which is 1.50 in decimal.</p>",
      "<h2>Accumulator odds multiply</h2>",
      "<p>In an accumulator, every pick must win, and the decimal prices multiply. Three legs at 1.50, 2.00 and 1.80 give 5.40 in total (1.50 x 2.00 x 1.80 = 5.40). A stake of 10 would return 54 if all three land. Each extra leg lowers the chance that the whole bet wins, which is why accumulator prices look large.</p>",
      "<h2>Check before you bet</h2>",
      "<p>A price shown here is a guide. Bookmaker prices move, and the price you can actually get is the one on your bookmaker's own screen when you place the bet. Read their terms for stakes, void rules and withdrawals, and check what the rules are where you live.</p>",
      "<p><b>18+ only.</b> Bet only where it is legal for you, only what you can afford to lose, and take a break if it stops being fun. Help is available from responsible gambling services in your country.</p>"
    ].join("")
  },
  "accumulator-odds-explained": {
    title: "How to Calculate Accumulator Odds: Worked Examples | GoalDossier",
    desc: "How to work out accumulator (acca) odds by hand, what happens when one leg loses, and why the chance of a whole accumulator winning falls as you add picks.",
    h1: "How to calculate accumulator odds",
    body: [
      "<p>An accumulator, or acca, combines two or more picks into one bet. Every pick has to win for the bet to pay. This page shows the sums step by step, so you can check any accumulator price yourself. It is information only, not a suggestion to bet.</p>",
      "<h2>The method</h2>",
      "<p>Multiply the decimal odds of each pick together. Then multiply the total by your stake to get the return. Profit is the return minus the stake.</p>",
      "<h2>A worked example</h2>",
      "<p>Take three picks priced at 1.50, 2.00 and 1.80. The combined price is 1.50 x 2.00 x 1.80 = 5.40. On a stake of 10 the return is 54, which is a profit of 44. If you only had the first two picks, the price would be 3.00 and the return 30.</p>",
      "<h2>What happens when one leg loses</h2>",
      "<p>A standard accumulator is all or nothing. If one pick loses, the whole bet loses, even if every other pick won. Some bookmakers run promotions that return the stake on a losing leg or add a bonus for a winning accumulator. Those offers come with their own terms, so read them before relying on one.</p>",
      "<h2>Why the chance falls as you add picks</h2>",
      "<p>If each pick had a 60% chance of winning, and the picks were independent of each other, three picks together would win about 22% of the time (0.6 x 0.6 x 0.6 = 0.216). The price grows as the chance falls, but real football matches are not fully independent, so this is a simplified guide, not a forecast.</p>",
      "<h2>Terms you will see</h2>",
      "<p>A 4-fold is an accumulator of four picks. A treble is three picks, and a double is two. Combining picks from the same match is usually not allowed, and bookmakers have their own rules on this.</p>",
      "<p><b>18+ only.</b> Bet only where it is legal for you, only what you can afford to lose, and take a break if it stops being fun.</p>"
    ].join("")
  },
  "bookmaker-margin-explained": {
    title: "Bookmaker Margin Explained: How to Calculate the Overround | GoalDossier",
    desc: "What a bookmaker margin (overround or vig) is, how to calculate it on a 1X2 football market with a worked example, and why it varies between leagues and bookmakers.",
    h1: "What is a bookmaker margin?",
    body: [
      "<p>A bookmaker margin is the built-in edge a bookmaker keeps across all the outcomes of a market. It is sometimes called the overround or the vig. This page shows how to measure it on a football match, so you can compare prices for yourself. It is information only.</p>",
      "<h2>Step 1: turn each price into an implied chance</h2>",
      "<p>Divide 1 by each decimal price. Take a match priced at 2.10 for a home win, 3.40 for a draw and 3.60 for an away win. The implied chances are 1 / 2.10 = 47.6%, 1 / 3.40 = 29.4% and 1 / 3.60 = 27.8%.</p>",
      "<h2>Step 2: add them up</h2>",
      "<p>47.6% + 29.4% + 27.8% = 104.8%. If the prices were fair, the total would be exactly 100%. The extra 4.8% is the margin.</p>",
      "<h2>Why it matters</h2>",
      "<p>A lower margin means the prices are closer to the true chances, so a bet has a better expected value over time. A higher margin means the bookmaker keeps more. Margins are usually higher on small markets, lower-profile leagues and some bet types than on busy top-league 1X2 markets, but the exact figure depends on the bookmaker.</p>",
      "<h2>What the margin does not tell you</h2>",
      "<p>A low margin does not mean a bet will win. It only means the price is closer to fair. The result of a match is still uncertain, and team news, injuries and form can change a match after prices are set.</p>",
      "<p><b>18+ only.</b> Bet only where it is legal for you, only what you can afford to lose, and take a break if it stops being fun.</p>"
    ].join("")
  },
  "responsible-gambling": {
    title: "Responsible Gambling | GoalDossier",
    desc: "Gambling advice and where to get help. You must be 18 or older. GoalDossier does not take bets.",
    h1: "Responsible gambling",
    body: [
      "<p>GoalDossier is for information and entertainment. We do not take bets, and nothing here is a promise of profit. You must be 18 or older, and you should only gamble where it is legal.</p>",
      "<h2>Some simple rules</h2>",
      "<ul><li>Only stake money you can afford to lose.</li><li>Decide your limit before you start and stick to it.</li><li>Never chase losses.</li><li>Do not bet when you are angry, tired or drinking.</li><li>Take regular breaks from betting.</li></ul>",
      "<h2>Signs it may be becoming a problem</h2>",
      "<p>Betting more than you planned, hiding it from people close to you, borrowing to bet, or feeling anxious when you are not betting. If that sounds familiar, stop and talk to someone you trust.</p>",
      "<h2>Where to get help</h2>",
      "<p>In Nigeria, contact <a href=\"https://gamblealert.org/contact/\">Gamble Alert</a> on <a href=\"tel:+2347058890073\">+234 705 889 0073</a>. In the UK, call the <a href=\"https://www.gamcare.org.uk/\">National Gambling Helpline</a> on <a href=\"tel:08088020133\">0808 8020 133</a>, open 24 hours.</p>",
      "<p>Elsewhere, look for a gambling support organisation in your country. You can also ask your bookmaker to set deposit limits or close your account. Asking for help is a strong thing to do.</p>"
    ].join("")
  },
  terms: {
    title: "Terms of Use | GoalDossier",
    desc: "The terms of using GoalDossier: information only, no bets, no guarantees.",
    h1: "Terms of use",
    body: [
      "<p>By using GoalDossier you agree to these terms. If you do not agree, please do not use the site.</p>",
      "<h2>Information only</h2>",
      "<p>Everything on the site is general information about football matches. It is not financial advice or a recommendation to place any bet. We do not take bets or hold any money.</p>",
      "<h2>No guarantees</h2>",
      "<p>Predictions are estimates. Odds change and data can contain errors or be delayed. We do not guarantee any result and we are not responsible for any loss you suffer from using the site.</p>",
      "<h2>Age and local law</h2>",
      "<p>You must be 18 or older to use this site. It is your responsibility to follow the gambling laws where you live.</p>",
      "<h2>Third-party links and data</h2>",
      "<p>Some data comes from third parties. We are not responsible for their content or availability.</p>",
      "<h2>Changes</h2>",
      "<p>We may update these terms from time to time. Continued use of the site means you accept the current version.</p>"
    ].join("")
  },
  privacy: {
    title: "Privacy Policy | GoalDossier",
    desc: "What GoalDossier stores on your device, how advertising and cookies work, and the choices you have.",
    h1: "Privacy policy",
    body: [
      "<p>GoalDossier does not ask you to create an account and does not ask for your name, email or phone number.</p>",
      "<h2>What is saved on your device</h2>",
      "<p>Your favourites, your pick slip and your chosen market tab are stored in your own browser using local storage. They never leave your device and clearing your browser data removes them.</p>",
      "<h2>Server logs</h2>",
      "<p>Like any website, our hosting provider may keep basic technical logs such as IP address, browser type and the pages requested, for security and to keep the site running.</p>",
      "<h2>Fonts</h2>",
      "<p>The site loads fonts from Google Fonts, which may receive your IP address when it serves them.</p>",
      "<h2>Analytics</h2>",
      "<p>We may use GoatCounter to count page visits. It does not use cookies or build personal profiles, and it only runs when the site owner has turned it on.</p>",
      "<h2>Advertising and cookies</h2>",
      "<p>We use, or may start using, Google AdSense to show adverts on this site. Google and its advertising partners are third-party vendors. They use cookies and similar technologies, and may use your IP address and device information, to show ads based on your visits to this and other websites and to measure how ads perform.</p>",
      "<p>Google's use of advertising cookies lets it and its partners serve ads to you based on your visit to GoalDossier and other sites on the internet. You can opt out of personalised advertising at <a href=\"https://adssettings.google.com\" rel=\"noopener nofollow\" target=\"_blank\">Google Ads Settings</a> or at <a href=\"https://www.aboutads.info\" rel=\"noopener nofollow\" target=\"_blank\">aboutads.info</a>. You can read how Google uses data from sites that use its services at <a href=\"https://policies.google.com/technologies/partner-sites\" rel=\"noopener nofollow\" target=\"_blank\">policies.google.com/technologies/partner-sites</a>.</p>",
      "<p>If you are in the European Economic Area, the United Kingdom or Switzerland, we ask for your consent through a consent message before personalised ads are used, and you can change your choice at any time. You can also block or delete cookies in your browser settings; the site will still work, but ads may be less relevant.</p>",
      "<p>Some ads may be for gambling or betting services, shown only where they are legal. GoalDossier is for adults aged 18 and over. Adverts are clearly separate from our predictions, and advertisers never change a pick.</p>",
      "<h2>Children</h2>",
      "<p>GoalDossier is not directed at anyone under 18 and we do not knowingly collect information from children.</p>",
      "<h2>Changes</h2>",
      "<p>We may update this policy as the site changes. The latest version is always on this page. Questions can be sent through our <a href=\"/contact\">contact page</a>.</p>"
    ].join("")
  }
};

// ---------- match analysis (written from the numbers, varied so pages do not read the same) ----------
const pickBy = (arr, id) => arr[Math.abs(Number(id) || 0) % arr.length];

// Each match gets its own mix of angles: the same facts, told in different orders and with different words,
// chosen by match id, so no two match pages read alike and the wording never repeats across the site.
export function analysis(m) {
  const p = m.prediction, o = m.odds || {};
  const h = m.home.name, a = m.away.name, id = m.id;
  const when = `${longDate(m.ts)} at ${clock(m.ts)}`;
  const lg = m.league.name;
  const out = [];

  // 1) Set the scene
  out.push(pickBy([
    `${h} and ${a} meet in ${lg} on ${when}. ${o.home_win ? `Bookmakers price ${h} at ${fmtOdd(o.home_win)}, the draw at ${fmtOdd(o.draw)} and ${a} at ${fmtOdd(o.away_win)}.` : "Bookmaker prices for this game are still being set."}`,
    `Kick-off is ${when} in ${lg}. ${o.home_win ? `On the prices, ${h} are ${fmtOdd(o.home_win)} at home and ${a} are ${fmtOdd(o.away_win)} away, with the draw at ${fmtOdd(o.draw)}.` : "The prices have not settled yet, so check back before you decide."}`,
    `${lg}, ${when}: ${h} host ${a}. ${o.home_win ? `The market's single price for each result is ${fmtOdd(o.home_win)} / ${fmtOdd(o.draw)} / ${fmtOdd(o.away_win)} (home / draw / away).` : "Odds for this match have not been published yet."}`
  ], id));

  if (!p) {
    out.push("There is no model read for this match yet. It appears once the numbers are in, usually a few hours before kick-off.");
    out.push("This is a model estimate and not a promise. Check team news before kick-off.");
    return out;
  }

  // 2) What the model thinks
  const b = bestSide(m);
  const hp = num(p.home_win_pct), dp = num(p.draw_pct), ap = num(p.away_win_pct);
  if (b && hp !== null) {
    const who = b.k === "1" ? h : a;
    const gap = Math.abs(hp - ap);
    const read = b.k === "X"
      ? pickBy([
          `The model's most likely single result is a draw, at ${Math.round(dp)}%. Neither side pulls clearly ahead.`,
          `A draw is what the numbers point to most, at ${Math.round(dp)}%. This one is about how it is played, not who is better on paper.`
        ], id + 1)
      : b.pct >= 62
        ? pickBy([
            `${who} are the clear favourite on our numbers, at ${Math.round(b.pct)}% to win.`,
            `On the model, ${who} have a ${Math.round(b.pct)}% chance, which puts them well ahead of the other side.`
          ], id + 1)
        : b.pct >= 48
          ? pickBy([
              `${who} lean on our numbers at ${Math.round(b.pct)}%, but the match is still open.`,
              `The model gives ${who} a ${Math.round(b.pct)}% shot, a real edge without being a lock.`
            ], id + 1)
          : pickBy([
              `The model cannot separate these sides: ${h} ${Math.round(hp)}%, draw ${Math.round(dp)}%, ${a} ${Math.round(ap)}%.`,
              `Nothing stands out. Our split is ${Math.round(hp)} / ${Math.round(dp)} / ${Math.round(ap)} for home, draw and away.`
            ], id + 1);
    out.push(read + (gap < 8 && b.k !== "X" ? " The gap between the two sides is small, so small changes in team news matter." : ""));

    // 3) Price against model
    const e = b.odd ? edgeOf(b.pct, b.odd) : null;
    if (e !== null) {
      out.push(e >= 0.06
        ? pickBy([
            `At ${fmtOdd(b.odd)} the price looks generous next to the model, an edge of +${(e * 100).toFixed(1)}%.`,
            `The market is offering ${fmtOdd(b.odd)} on ${b.k === "X" ? "the draw" : b.k === "1" ? h : a}, which the model rates higher. That gap is worth noting: +${(e * 100).toFixed(1)}%.`
          ], id + 2)
        : e <= -0.08
          ? pickBy([
              `The market is shorter than the model on ${b.k === "X" ? "the draw" : b.k === "1" ? h : a}: ${fmtOdd(b.odd)} is not much of a price for the chance involved.`,
              `At ${fmtOdd(b.odd)} the bookmakers already agree with the model, so there is little left in the price.`
            ], id + 2)
          : pickBy([
              `The price of ${fmtOdd(b.odd)} sits close to where the model has it, so the market and our numbers agree.`,
              `Market and model are close here: ${fmtOdd(b.odd)} against our ${Math.round(b.pct)}%.`
            ], id + 2));
    }
  }

  // 4) Shape of the game
  const bits = [];
  if (num(p.over_25_pct) !== null) {
    const ov = p.over_25_pct;
    bits.push(ov >= 58 ? `goals are likely (over 2.5 at ${Math.round(ov)}%)` : ov <= 42 ? `a low-scoring game is the expectation (over 2.5 only ${Math.round(ov)}%)` : `over 2.5 sits in the middle at ${Math.round(ov)}%`);
  }
  if (num(p.btts_yes_pct) !== null) bits.push(`both teams scoring is ${Math.round(p.btts_yes_pct)}%`);
  if (p.most_likely_score) bits.push(`the single most likely scoreline is ${p.most_likely_score}`);
  if (p.expected_goals && num(p.expected_goals.home) !== null) bits.push(`expected goals are ${Number(p.expected_goals.home).toFixed(1)} for ${h} and ${Number(p.expected_goals.away).toFixed(1)} for ${a}`);
  if (bits.length) out.push(pickBy([
    `On the shape of the game: ${bits.join(", ")}.`,
    `How it may play out: ${bits.join("; ")}.`
  ], id + 3).replace(/^On the shape of the game: (.)/, (m0, c) => `On the shape of the game: ${c}`));

  // 5) What would change the read
  out.push(pickBy([
    "The things to watch are late team news, rotation and any move in the odds. A sharp move in the favourite's price is usually the first sign that the numbers have changed.",
    "Before you decide, check the team news and the lineups. If the favourite's price drifts out sharply, the model may be ahead of the market, or it may have missed something.",
    "Model numbers are set before the final lineups. Injuries and rest decisions can shift the picture, so read the odds again close to kick-off."
  ], id + 4));

  out.push("This is a model estimate and not a promise. Check team news before kick-off.");
  return out;
}
