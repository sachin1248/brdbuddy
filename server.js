/**
 * BRD Buddy — server
 *  - serves the web app from /public
 *  - POST /api/claude  → forwards the request to Anthropic using YOUR key
 *    (the key never reaches the browser)
 *
 * Required environment variables:  ANTHROPIC_API_KEY, ACCESS_CODE
 */
const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.ANTHROPIC_API_KEY;
const ACCESS_CODE = process.env.ACCESS_CODE;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const API_URL = process.env.ANTHROPIC_API_URL || 'https://api.anthropic.com/v1/messages'; // override only for tests
const MAX_TOKENS_CAP = parseInt(process.env.MAX_TOKENS_CAP || '8000', 10);
const RATE_MAX = parseInt(process.env.RATE_LIMIT_MAX || '40', 10);
const RATE_WINDOW_MS = parseInt(process.env.RATE_LIMIT_WINDOW_MIN || '15', 10) * 60 * 1000;
const FAIL_MAX = 10; // wrong access codes allowed per IP per window
const UPSTREAM_TIMEOUT_MS = 170 * 1000;

if (!API_KEY || !ACCESS_CODE) {
  console.error('Missing ANTHROPIC_API_KEY or ACCESS_CODE. Set them in Replit Secrets (or a local .env). Exiting.');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1); // Replit and most hosts sit behind a proxy
app.use(express.json({ limit: '30mb' })); // PDFs arrive base64-encoded

// ── tiny in-memory rate limiter (per IP) ─────────────────────────────────────
const hits = new Map();   // ip → [timestamps] of AI requests
const fails = new Map();  // ip → [timestamps] of wrong codes
function within(map, ip, max) {
  const now = Date.now();
  const arr = (map.get(ip) || []).filter(t => now - t < RATE_WINDOW_MS);
  map.set(ip, arr);
  return arr.length < max ? arr : null;
}
setInterval(() => { // keep memory tidy
  const now = Date.now();
  for (const m of [hits, fails]) for (const [ip, arr] of m)
    if (!arr.some(t => now - t < RATE_WINDOW_MS)) m.delete(ip);
}, 5 * 60 * 1000).unref();

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const codeOk = given => crypto.timingSafeEqual(sha(given || ''), sha(ACCESS_CODE));

const err = (res, status, message) => res.status(status).json({ error: { message } });

// ── API proxy ────────────────────────────────────────────────────────────────
app.post('/api/claude', async (req, res) => {
  const ip = req.ip;

  if (!within(fails, ip, FAIL_MAX)) return err(res, 429, 'Too many incorrect access codes. Try again later.');
  if (!codeOk(req.get('X-Access-Code'))) {
    fails.get(ip).push(Date.now());
    return err(res, 401, 'Access code not accepted.');
  }

  const used = within(hits, ip, RATE_MAX);
  if (!used) return err(res, 429, 'Rate limit reached. Please wait a few minutes and try again.');

  const { system, messages, max_tokens } = req.body || {};
  if (!Array.isArray(messages) || !messages.length) return err(res, 400, 'messages is required.');
  if (system !== undefined && typeof system !== 'string') return err(res, 400, 'system must be a string.');

  used.push(Date.now());

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await fetch(API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL, // fixed server-side: clients cannot choose a pricier model
        max_tokens: Math.min(parseInt(max_tokens, 10) || 4000, MAX_TOKENS_CAP),
        ...(system ? { system } : {}),
        messages,
      }),
    });
    const text = await upstream.text();
    res.status(upstream.status).type('application/json').send(text);
  } catch (e) {
    const msg = e.name === 'AbortError' ? 'The AI took too long to respond. Please try again.' : 'Could not reach the AI service.';
    err(res, 502, msg);
  } finally {
    clearTimeout(timer);
  }
});

// Body too large / malformed JSON → friendly error instead of an HTML stack trace
app.use((e, req, res, next) => {
  if (e.type === 'entity.too.large') return err(res, 413, 'That file is too large. Try a smaller document.');
  if (e.type === 'entity.parse.failed') return err(res, 400, 'Malformed request.');
  console.error(e.message);
  err(res, 500, 'Server error.');
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, '0.0.0.0', () => console.log(`BRD Buddy running on port ${PORT} (model: ${MODEL})`));
