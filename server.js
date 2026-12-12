// Roadster Drop — game server: static site + leaderboard API.
// Uses Postgres when DATABASE_URL is set (Railway), otherwise an in-memory store for local dev.
const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(express.json({ limit: '10kb' }));
app.set('trust proxy', 1);

// ---------- storage ----------
let pool = null;
const mem = { scores: [], unlocks: 0 };
if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    options: '-c search_path=roadster_drop',
    ssl: /railway\.internal|localhost/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
  });
}
async function init() {
  if (!pool) return;
  // Everything lives in its own schema so it can share a database with other apps
  // without touching their tables.
  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS roadster_drop;
    CREATE TABLE IF NOT EXISTS roadster_drop.scores (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      score INTEGER NOT NULL,
      level INTEGER NOT NULL,
      skin TEXT NOT NULL DEFAULT 'white',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS ld_scores_score_idx ON roadster_drop.scores (score DESC);
    CREATE INDEX IF NOT EXISTS ld_scores_created_idx ON roadster_drop.scores (created_at);
    CREATE TABLE IF NOT EXISTS roadster_drop.unlocks (
      id SERIAL PRIMARY KEY,
      platform TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );`);
}

// ---------- helpers ----------
const hits = new Map(); // simple per-IP rate limit
function limited(ip, key, max, windowMs) {
  const k = key + ip, now = Date.now();
  const arr = (hits.get(k) || []).filter(t => now - t < windowMs);
  arr.push(now); hits.set(k, arr);
  return arr.length > max;
}
setInterval(() => hits.clear(), 60 * 60 * 1000).unref();

const POST_PATTERNS = [
  ['tiktok', /^https?:\/\/(www\.|m\.)?tiktok\.com\/@[\w.-]+\/(video|photo)\/\d+/i],
  ['tiktok', /^https?:\/\/(vm|vt)\.tiktok\.com\/[\w-]+\/?/i],
  ['tiktok', /^https?:\/\/(www\.)?tiktok\.com\/t\/[\w-]+\/?/i],
  ['instagram', /^https?:\/\/(www\.)?instagram\.com\/(p|reel|reels|tv)\/[\w-]+/i],
  ['x', /^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\/\w+\/status\/\d+/i],
  ['facebook', /^https?:\/\/(www\.|m\.)?(facebook\.com|fb\.watch)\/.+/i],
  ['youtube', /^https?:\/\/(www\.)?(youtube\.com\/shorts\/|youtu\.be\/)[\w-]+/i],
  ['snapchat', /^https?:\/\/(www\.)?snapchat\.com\/(spotlight|t)\/[\w-]+/i],
];
function platformOf(url) {
  for (const [name, re] of POST_PATTERNS) if (re.test(url)) return name;
  return null;
}

// Runs: the client asks for a run id when a run starts; scores must match a run
// and be plausible for the time it took. Not bulletproof, but stops casual curl spam.
const runs = new Map();
const SECRET = process.env.RUN_SECRET || crypto.randomBytes(16).toString('hex');
setInterval(() => { const now = Date.now(); for (const [k, v] of runs) if (now - v > 3 * 3600e3) runs.delete(k); }, 600e3).unref();

const MAX_PER_LEVEL = 3200; // generous ceiling for one landing at max combo
function plausible(score, level, ms) {
  if (!Number.isInteger(score) || !Number.isInteger(level)) return false;
  if (score < 0 || level < 1 || level > 200) return false;
  let ceil = 0; for (let l = 1; l <= level; l++) ceil += MAX_PER_LEVEL * (1 + 0.25 * (l - 1));
  return score <= ceil && ms >= level * 5000;
}
function cleanName(n) {
  return String(n || '').replace(/[^\p{L}\p{N} _.\-@]/gu, '').trim().slice(0, 16);
}

// ---------- API ----------
app.post('/api/unlock', async (req, res) => {
  const url = String(req.body.url || '').trim();
  const platform = platformOf(url);
  if (!platform) return res.status(400).json({ ok: false, error: 'That doesn’t look like a post link. Paste the full link to the TikTok, Instagram, X, YouTube Shorts, Facebook or Snapchat post.' });
  try {
    if (pool) await pool.query('INSERT INTO roadster_drop.unlocks (platform) VALUES ($1)', [platform]);
    else mem.unlocks++;
  } catch (e) { console.error(e); }
  res.json({ ok: true, platform });
});

app.post('/api/run', (req, res) => {
  if (limited(req.ip, 'run', 120, 3600e3)) return res.status(429).json({ error: 'Slow down' });
  const id = crypto.randomBytes(12).toString('hex');
  runs.set(id, Date.now());
  const sig = crypto.createHmac('sha256', SECRET).update(id).digest('hex').slice(0, 16);
  res.json({ id, sig });
});

app.post('/api/scores', async (req, res) => {
  if (limited(req.ip, 'score', 20, 3600e3)) return res.status(429).json({ error: 'Too many submissions, try again later.' });
  const { runId, sig, score, level, skin } = req.body || {};
  const name = cleanName(req.body.name);
  if (name.length < 2) return res.status(400).json({ error: 'Name must be 2–16 letters or numbers.' });
  const expect = crypto.createHmac('sha256', SECRET).update(String(runId)).digest('hex').slice(0, 16);
  const started = runs.get(runId);
  if (!started || sig !== expect) return res.status(400).json({ error: 'Run expired. Play another round to submit.' });
  if (!plausible(score, level, Date.now() - started)) return res.status(400).json({ error: 'Score rejected.' });
  runs.delete(runId);
  const sk = String(skin || 'white').slice(0, 20);
  try {
    if (pool) await pool.query('INSERT INTO roadster_drop.scores (name, score, level, skin) VALUES ($1,$2,$3,$4)', [name, score, level, sk]);
    else mem.scores.push({ name, score, level, skin: sk, created_at: new Date() });
    res.json({ ok: true, rank: await rankOf(score) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not save score.' }); }
});

async function rankOf(score) {
  if (pool) { const r = await pool.query('SELECT count(*)::int AS n FROM roadster_drop.scores WHERE score > $1', [score]); return r.rows[0].n + 1; }
  return mem.scores.filter(s => s.score > score).length + 1;
}

app.get('/api/leaderboard', async (req, res) => {
  const week = req.query.period === 'week';
  try {
    let rows;
    if (pool) {
      // best score per name
      const r = await pool.query(`
        SELECT DISTINCT ON (lower(name)) name, score, level, skin, created_at
        FROM roadster_drop.scores ${week ? "WHERE created_at > now() - interval '7 days'" : ''}
        ORDER BY lower(name), score DESC`);
      rows = r.rows.sort((a, b) => b.score - a.score).slice(0, 25);
    } else {
      const cut = Date.now() - 7 * 864e5, best = {};
      for (const s of mem.scores) {
        if (week && s.created_at < cut) continue;
        const k = s.name.toLowerCase(); if (!best[k] || best[k].score < s.score) best[k] = s;
      }
      rows = Object.values(best).sort((a, b) => b.score - a.score).slice(0, 25);
    }
    res.set('Cache-Control', 'no-store').json(rows.map(r => ({ name: r.name, score: r.score, level: r.level, skin: r.skin })));
  } catch (e) { console.error(e); res.status(500).json([]); }
});

app.get('/api/stats', async (req, res) => {
  try {
    if (pool) {
      const r = await pool.query('SELECT (SELECT count(*)::int FROM roadster_drop.scores) AS runs, (SELECT count(*)::int FROM roadster_drop.unlocks) AS players');
      return res.json(r.rows[0]);
    }
    res.json({ runs: mem.scores.length, players: mem.unlocks });
  } catch (e) { res.json({ runs: 0, players: 0 }); }
});

app.get('/healthz', (req, res) => res.send('ok'));
// HTML and our own scripts must always be revalidated, otherwise a browser can pair a new page
// with an old cached script after a deploy. Images and the vendored three.js can cache for a day.
app.use(express.static(path.join(__dirname, 'public'), {
  extensions: ['html'],
  setHeaders(res, file) {
    if (/\.(html|js|svg|json)$/.test(file) && !file.includes(path.sep + 'vendor' + path.sep)) res.setHeader('Cache-Control', 'no-cache');
    else res.setHeader('Cache-Control', 'public, max-age=86400');
  },
}));

const PORT = process.env.PORT || 3000;
init().then(() => app.listen(PORT, () => console.log('Roadster Drop on :' + PORT)))
  .catch(e => { console.error('DB init failed', e); process.exit(1); });
