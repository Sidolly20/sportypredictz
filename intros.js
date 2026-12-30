// intros.js - the opening words for each page, in our own voice. Edit the text here.
const PAGE = {
  "/": "We pick today’s games one by one and put our call beside the price. Start with the pick of the day, then tap Stats on any match to see how both sides have been playing.",
  "/football-predictions-today": "This is our card for today, in kick-off order. We say what we fancy in each game and how strongly, so you can skip the ones that look too close.",
  "/football-predictions-tomorrow": "Tomorrow’s games are up early, so take your time. We will keep an eye on the prices, and a pick can look different by kick-off.",
  "/predictions/weekend-match-predictions": "Saturday and Sunday bring the long list. We have set out our weekend calls here so you can compare leagues before choosing where to look.",
  "/predictions/home-wins": "Playing at home helps, but it does not win matches by itself. These are the hosts we back, with the draw and away chances beside them.",
  "/predictions/away-wins": "Winning on the road is harder, and the prices usually show it. Here are the visitors we think can still take all three points.",
  "/predictions/draws": "Draws are the awkward ones. We list the games where we find little between the two sides, and we expect to miss more often here than elsewhere.",
  "/predictions/over-1-5-goals": "Two goals is all these picks need. We use this page for games where we expect a breakthrough and at least one reply or follow-up.",
  "/predictions/over-2-5-goals": "Here we want three goals or more. These are the fixtures where we see both ends getting busy.",
  "/predictions/over-3-5-goals": "Four goals is a big ask, so the chances here run lower. We only put a game up when we can see it opening right out.",
  "/predictions/under-2-5-goals": "Some games are tight from the first whistle. These are the ones where we expect two goals at most.",
  "/predictions/under-3-5-goals": "This gives a match room for three goals but no more. We use it where we expect football without a shoot-out.",
  "/predictions/both-teams-to-score": "The winner does not matter on this page. We are looking for two sides we each expect to find the net.",
  "/predictions/both-teams-not-to-score": "One clean sheet settles these. We pick games where we doubt that both attacks will get through.",
  "/predictions/double-chance": "Two results out of three go your way here. The price is shorter for it, and we show the one outcome that would beat the pick.",
  "/predictions/double-chance-1x": "Home side or draw: we use this when we do not expect the hosts to lose, even if we are not ready to back them to win.",
  "/predictions/double-chance-x2": "Draw or away: these are visitors we expect to come home with something.",
  "/predictions/double-chance-12": "Either team to win, so only a draw beats it. We look for games where we think someone will force a result.",
  "/predictions/banker-picks": "These are among our strongest calls on the board. Strong does not mean safe, and the short prices are worth weighing.",
  "/predictions/value-bets": "Here we rate a result higher than the price suggests. It can still lose often; the point is the gap between our view and the odds.",
  "/predictions/accumulator-tips": "Every extra leg lifts the odds and lowers the chance. We put our combinations together with that trade in plain sight.",
  "/predictions/acca-2-odds": "Our short slip, built to land near odds of 2. Fewer legs means fewer ways to go wrong.",
  "/predictions/acca-3-odds": "A step up from the short slip, aiming near odds of 3. Read each leg before you take the lot.",
  "/predictions/acca-5-odds": "This one reaches for odds around 5. We would treat it as a small-stake slip.",
  "/predictions/acca-10-odds": "The long shot of our slips. It needs a lot to go right, so only play what you are happy to lose.",
  "/predictions": "Pick your market. Each page has its own list, so whether you follow results, goals or slips, you can go straight to it.",
  "/live": "Matches in play, with the scores as they reach us. We leave our pre-match pick in view so you can see how it is holding up.",
  "/results": "Full time is where we get marked. Check the scores and see which of our calls came in.",
  "/results/archive": "Go back to any stored day. We keep the losing picks alongside the winners.",
  "/leagues": "Choose a competition to see its fixtures, table and our picks together in one place.",
  "/teams": "Follow a club. Its matches, recent form and our calls sit on one page.",
  "/news": "Previews, talking points and plain explanations from us, for the reading you do before the football starts.",
  "/the-know-how": "New to a term or a market? We explain it here in everyday language.",
  "/track-record": "This is our scorecard. We count the misses with the hits, so you can judge us on the whole run."
};
const LEAGUE = {
  "premier league": "Big names, short turnarounds and prices that move fast. Here is how we see the Premier League’s next games.",
  "la liga": "From the title chasers to the clubs scrapping at the bottom, this is our read on La Liga’s coming fixtures.",
  "serie a": "A tight Italian game can turn on one chance. We set out our Serie A picks with the table close by.",
  "bundesliga": "We watch the goal lines closely in Germany. Here are our Bundesliga calls and the standings behind them.",
  "champions league": "European nights bring together sides that rarely meet. We lay out our picks and tell you how strongly we feel.",
  "brasileirao serie a": "Long trips and a crowded calendar shape football in Brazil. Here is our view of the Brasileirão games ahead."
};
export function introFor(path, heading) {
  if (PAGE[path]) return PAGE[path];
  if (!/^\/leagues\/[^/]+$/.test(path)) return "";
  const name = String(heading || "").replace(/\s+predictions.*$/i, "").trim();
  return LEAGUE[name.toLowerCase()] || (name ? `Our ${name} page: the next fixtures, what we fancy in them, and where each side stands.` : "");
}
