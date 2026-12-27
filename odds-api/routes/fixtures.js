// routes/fixtures.js — serves fixtures from OUR database, never calling
// football-data.org directly. This is what makes "unlimited calls" safe.

const express = require('express');
const router = express.Router();
const supabase = require('../lib/supabase');
const memo = require('../lib/memo');

// GET /v1/fixtures — upcoming matches, soonest first
router.get('/', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);

  // Cached for 5 minutes per limit: fixtures change slowly, and many page views ask for the same list.
  const out = await memo(`fixtures:${limit}`, 5 * 60 * 1000, async () => {
    const { data, error } = await supabase
      .from('fixtures')
      .select('*')
      .gte('utc_date', new Date().toISOString())
      .order('utc_date', { ascending: true })
      .limit(limit);
    if (error) return { error: error.message };
    return { count: data.length, fixtures: data };
  });

  if (out.error) {
    return res.status(500).json({ error: out.error });
  }
  res.json(out);
});

module.exports = router;
