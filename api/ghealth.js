// Google Health import.
//
// Three jobs, all in one function:
//   GET  /api/ghealth?go=1&back=<app address>  -> sends the person to Google's sign-in and consent page
//   GET  /api/ghealth?code=...&state=...       -> Google sends them back here; we swap the code for a
//                                                 short-lived access token and hand it to the app
//   POST /api/ghealth {token, days}            -> reads their recent workouts and daily steps
//
// The client secret lives only in Vercel environment variables (GOOGLE_HEALTH_CLIENT_ID and
// GOOGLE_HEALTH_CLIENT_SECRET). We never ask for offline access, so there is no long-lived token to
// store or leak: the access token lasts about an hour and Manna only keeps the numbers it imported.
import { cors } from './_supa.js';

const SCOPE = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';
const BASE = 'https://health.googleapis.com/v4/users/me/dataTypes/';
const BACK_OK = /^https:\/\/(manna-beta-five\.vercel\.app|themannaapp\.github\.io|fimstqrs\.github\.io|[a-z0-9-]+-morningfalls\.vercel\.app)(\/[^#?]*)?$/i;

function env() {
  return { id: process.env.GOOGLE_HEALTH_CLIENT_ID || '', secret: process.env.GOOGLE_HEALTH_CLIENT_SECRET || '' };
}
function selfUrl(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return 'https://' + host + '/api/ghealth';
}
function backTo(res, back, frag) {
  res.setHeader('cache-control', 'no-store');
  res.writeHead(302, { location: back + '#' + frag });
  res.end();
}
const pad = (n) => String(n).padStart(2, '0');
const civil = (d) => ({ date: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() } });
const ymd = (c) => c && c.date ? c.date.year + '-' + pad(c.date.month) + '-' + pad(c.date.day) : '';
const secs = (s) => (typeof s === 'string' ? parseFloat(s) : Number(s)) || 0;

async function gget(token, url) {
  const r = await fetch(url, { headers: { authorization: 'Bearer ' + token } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((j.error && j.error.status) || ('http_' + r.status)); e.code = r.status; throw e; }
  return j;
}
async function gpost(token, url, body) {
  const r = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((j.error && j.error.status) || ('http_' + r.status)); e.code = r.status; throw e; }
  return j;
}

async function readWorkouts(token, days) {
  const from = new Date(Date.now() - days * 864e5);
  const f = 'exercise.interval.civil_start_time >= "' + from.toISOString().slice(0, 10) + 'T00:00:00"';
  const out = [];
  let page = '';
  for (let i = 0; i < 5; i++) {
    const j = await gget(token, BASE + 'exercise/dataPoints?pageSize=100&filter=' + encodeURIComponent(f) + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
    for (const p of j.dataPoints || []) {
      const x = p.exercise || {};
      const iv = x.interval || {};
      const start = Date.parse(iv.startTime || '');
      const end = Date.parse(iv.endTime || '');
      if (!start) continue;
      const m = x.metricsSummary || {};
      out.push({
        id: String(p.name || '').split('/').pop() || String(start),
        type: x.exerciseType || '',
        name: x.displayName || '',
        start,
        ms: Math.round((secs(x.activeDuration) * 1000) || (end > start ? end - start : 0)),
        kcal: Math.round(Number(m.caloriesKcal) || 0),
        km: Math.round((Number(m.distanceMillimeters) || 0) / 1e4) / 100,
        steps: Math.round(Number(m.steps) || 0),
        hr: Math.round(Number(m.averageHeartRateBeatsPerMinute) || 0),
      });
    }
    page = j.nextPageToken;
    if (!page) break;
  }
  return out;
}

async function readSteps(token, days) {
  const end = new Date(); end.setUTCDate(end.getUTCDate() + 1);
  const start = new Date(end.getTime() - (days + 1) * 864e5);
  const j = await gpost(token, BASE + 'steps/dataPoints:dailyRollUp', { range: { start: civil(start), end: civil(end) }, windowSizeDays: 1, pageSize: 90 });
  const out = {};
  for (const p of j.rollupDataPoints || []) {
    const d = ymd(p.civilStartTime);
    const s = p.steps || {};
    const n = Number(s.countSum ?? s.count_sum ?? s.count ?? s.sum ?? 0);
    if (d && n >= 0) out[d] = Math.round(n);
  }
  return out;
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  const E = env();
  const q = req.query || {};

  // 1) Start: send the person to Google.
  if (req.method === 'GET' && q.go) {
    const back = String(q.back || '');
    if (!E.id || !E.secret) return res.status(503).send('Google Health is not set up on this server yet.');
    if (!BACK_OK.test(back)) return res.status(400).send('Unknown return address.');
    const nonce = String(q.nonce || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
    const state = Buffer.from(JSON.stringify({ b: back, n: nonce })).toString('base64url');
    const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    u.searchParams.set('client_id', E.id);
    u.searchParams.set('redirect_uri', selfUrl(req));
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('scope', SCOPE);
    u.searchParams.set('access_type', 'online');
    u.searchParams.set('include_granted_scopes', 'true');
    u.searchParams.set('state', state);
    res.setHeader('cache-control', 'no-store');
    res.writeHead(302, { location: u.toString() });
    return res.end();
  }

  // 2) Google sends them back with a code (or an error).
  if (req.method === 'GET' && (q.code || q.error)) {
    let st = {};
    try { st = JSON.parse(Buffer.from(String(q.state || ''), 'base64url').toString()); } catch (e) {}
    const back = BACK_OK.test(st.b || '') ? st.b : 'https://manna-beta-five.vercel.app/';
    const n = String(st.n || '');
    if (q.error) return backTo(res, back, 'ghealth=err.' + encodeURIComponent(String(q.error).slice(0, 40)) + '.' + n);
    try {
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: String(q.code), client_id: E.id, client_secret: E.secret, redirect_uri: selfUrl(req), grant_type: 'authorization_code' }).toString(),
      });
      const j = await r.json();
      if (!r.ok || !j.access_token) return backTo(res, back, 'ghealth=err.token.' + n);
      return backTo(res, back, 'ghealth=ok.' + encodeURIComponent(j.access_token) + '.' + n);
    } catch (e) {
      return backTo(res, back, 'ghealth=err.network.' + n);
    }
  }

  // 3) Read data with the token the app was given.
  if (req.method === 'POST') {
    let b = req.body || {};
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    const token = String(b.token || '');
    const days = Math.max(1, Math.min(30, parseInt(b.days, 10) || 14));
    if (!token || token.length > 4096) return res.status(400).json({ ok: false, error: 'no_token' });
    res.setHeader('cache-control', 'no-store');
    const result = { ok: true, workouts: [], steps: {}, notes: [] };
    try { result.workouts = await readWorkouts(token, days); } catch (e) { if (e.code === 401) return res.status(401).json({ ok: false, error: 'expired' }); result.notes.push('workouts:' + e.message); }
    try { result.steps = await readSteps(token, days); } catch (e) { if (e.code === 401) return res.status(401).json({ ok: false, error: 'expired' }); result.notes.push('steps:' + e.message); }
    if (result.notes.length === 2) result.ok = false;
    return res.status(200).json(result);
  }

  // Status check for the app.
  res.setHeader('cache-control', 'public, max-age=60');
  return res.status(200).json({ ready: !!(E.id && E.secret) });
}
