// server.js — odds-api
// Fixtures + predictions + standings (from our database); live scores and odds (cached).

require('dotenv').config();
require('./lib/fixDns'); // fixes "fetch failed" on some Windows/ISP networks
const express = require('express');
const cors = require('cors');
const fixturesRouter = require('./routes/fixtures');
const predictRouter = require('./routes/predict');
const standingsRouter = require('./routes/standings');
const liveRouter = require('./routes/live');
const oddsRouter = require('./routes/odds');
const matchesRouter = require('./routes/matches');
const resultsRouter = require('./routes/results');
const fetchAndStoreFixtures = require('./jobs/fetchFixtures');
const fetchAndStoreStandings = require('./jobs/fetchStandings');
const apiKeyAuth = require('./lib/apiKeyAuth');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Health check — Render and you can both use this to confirm the server is alive.
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'odds-api is running',
    time: new Date().toISOString()
  });
});

app.get('/v1/ping', (req, res) => {
  res.json({ pong: true });
});

// Real data, served from our own database, never live from football-data.org.
// Protected by API key: every call must send a valid x-api-key header.
app.use('/v1/fixtures', apiKeyAuth, fixturesRouter);

// The core product — win/draw/away probability for a given fixture.
// Protected by API key: every call must send a valid x-api-key header.
app.use('/v1/predict', apiKeyAuth, predictRouter);

// League tables. Also protected by API key.
app.use('/v1/standings', apiKeyAuth, standingsRouter);

// Live scores (from Bzzoiro). Also protected by API key.
app.use('/v1/live', apiKeyAuth, liveRouter);

// Bookmaker odds (consensus, from Bzzoiro). Also protected by API key.
app.use('/v1/odds', apiKeyAuth, oddsRouter);

// Upcoming matches with badges, odds and predictions, plus single-match detail. Also protected by API key.
app.use('/v1/matches', apiKeyAuth, matchesRouter);

// Finished matches with final scores. Also protected by API key.
app.use('/v1/results', apiKeyAuth, resultsRouter);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Fixtures first, then a one-minute pause, then standings.
// The pause keeps us under football-data.org's 10-calls-per-minute limit.
async function refreshAll() {
  try {
    await fetchAndStoreFixtures();
  } catch (err) {
    console.error('Fixtures fetch failed:', err.message);
  }

  await sleep(65 * 1000);

  try {
    await fetchAndStoreStandings();
  } catch (err) {
    console.error('Standings fetch failed:', err.message);
  }
}

// Fetch once on startup, then every 6 hours.
// Fixtures and final scores every 30 minutes, so a finished game gets its score soon after full time.
// Standings every 6 hours. The 65-second gap keeps us inside football-data.org's 10-calls-a-minute limit.
function startJobs() {
  const fixturesRun = async () => {
    try { await fetchAndStoreFixtures(); } catch (err) { console.error('Fixtures fetch failed:', err.message); }
  };
  const standingsRun = async () => {
    try { await fetchAndStoreStandings(); } catch (err) { console.error('Standings fetch failed:', err.message); }
  };
  fixturesRun();
  setTimeout(standingsRun, 65 * 1000);
  setInterval(fixturesRun, 30 * 60 * 1000);      // 30 minutes
  setInterval(standingsRun, 6 * 60 * 60 * 1000); // 6 hours
}

// Run on its own (node server.js), or inside the website, which imports it.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`odds-api listening on port ${PORT}`);
    startJobs();
  });
}

module.exports = { app, startJobs };
