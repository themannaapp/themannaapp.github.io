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
//
// Automatic checking (signed-in Manna accounts only): the app asks for a short ticket first, so the
// Google sign-in can be tied to the account. Google then gives a long-lasting refresh token, which is
// encrypted here (AES-256-GCM, key from server secrets) and kept in the gh_links table. Nobody can read
// that table except this server. The app then calls {action:'sync'} with its Manna sign-in, and the server
// gets a fresh Google access token each time. {action:'unlink'} deletes it and tells Google to forget it.
import crypto from 'node:crypto';
import { cors, supaEnv, bearer, getUser, rpc } from './_supa.js';

// Version 197: also asks for health metrics, so each workout can show a heart rate graph afterwards.
const SCOPE = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';
const BASE = 'https://health.googleapis.com/v4/users/me/dataTypes/';
const BACK_OK = /^https:\/\/(themannaapp\.vercel\.app|manna-beta-five\.vercel\.app|themannaapp\.github\.io|fimstqrs\.github\.io|[a-z0-9-]+-morningfalls\.vercel\.app)(\/[^#?]*)?$/i;

function env() {
  return { id: process.env.GOOGLE_HEALTH_CLIENT_ID || '', secret: process.env.GOOGLE_HEALTH_CLIENT_SECRET || '' };
}
// Google only accepts the sign-in return address registered in Google Cloud. The API moved from
// manna-beta-five.vercel.app to themannaapp.vercel.app (Dec 2026), and the old address now redirects to the
// new one, so production keeps using the registered old address unless GOOGLE_HEALTH_REDIRECT_URI says otherwise.
const REGISTERED = 'https://manna-beta-five.vercel.app/api/ghealth';
function selfUrl(req) {
  if (process.env.GOOGLE_HEALTH_REDIRECT_URI) return process.env.GOOGLE_HEALTH_REDIRECT_URI;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (host === 'themannaapp.vercel.app' || host === 'manna-beta-five.vercel.app') return REGISTERED;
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
  if (!r.ok) { const e = new Error((j.error && j.error.status) || ('http_' + r.status)); e.code = r.status; e.detail = String((j.error && j.error.message) || '').slice(0, 200); throw e; }
  return j;
}
async function gpost(token, url, body) {
  const r = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((j.error && j.error.status) || ('http_' + r.status)); e.code = r.status; e.detail = String((j.error && j.error.message) || '').slice(0, 200); throw e; }
  return j;
}

function zoneMins(z) {
  if (!z || typeof z !== 'object') return null;
  const o = { light: Math.round(secs(z.lightTime) / 60), mod: Math.round(secs(z.moderateTime) / 60), vig: Math.round(secs(z.vigorousTime) / 60), peak: Math.round(secs(z.peakTime) / 60) };
  return o.light + o.mod + o.vig + o.peak > 0 ? o : null;
}

async function readWorkouts(token, days) {
  const from = new Date(Date.now() - days * 864e5);
  const f = 'exercise.interval.civil_start_time >= "' + from.toISOString().slice(0, 10) + 'T00:00:00"';
  const out = [];
  let page = '';
  for (let i = 0; i < 12; i++) {
    // Version 264 (1.1.39): Google's largest page for exercise is 25. Asking for 100 is refused, so ask for 25 and page.
    const j = await gget(token, BASE + 'exercise/dataPoints?pageSize=25&filter=' + encodeURIComponent(f) + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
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
        endAt: end || 0,
        ms: Math.round((secs(x.activeDuration) * 1000) || (end > start ? end - start : 0)),
        kcal: Math.round(Number(m.caloriesKcal) || 0),
        km: Math.round((Number(m.distanceMillimeters) || 0) / 1e4) / 100,
        steps: Math.round(Number(m.steps) || 0),
        hr: Math.round(Number(m.averageHeartRateBeatsPerMinute) || 0),
        // Version 196: heart rate zones (minutes in each), Active Zone Minutes, climb and VO2 max
        zones: zoneMins(m.heartRateZoneDurations),
        azm: Math.round(Number(m.activeZoneMinutes) || 0),
        climb: Math.round((Number(m.elevationGainMillimeters) || 0) / 1000),
        vo2: Math.round((Number(m.runVo2Max) || 0) * 10) / 10,
      });
    }
    page = j.nextPageToken;
    if (!page) break;
  }
  return out;
}

// Heart rate during one workout, squeezed into up to 60 evenly spaced points (0 = no reading then).
// Not live: it is read after the watch has synced, the same as everything else here.
const HR_POINTS = 60;
async function readHeartDuring(token, w) {
  const end = w.start + (w.endAt > w.start ? w.endAt - w.start : w.ms);
  if (!(end > w.start)) return null;
  const f = 'heart_rate.sample_time.physical_time >= "' + new Date(w.start).toISOString() + '" AND heart_rate.sample_time.physical_time < "' + new Date(end).toISOString() + '"';
  const pts = [];
  let page = '';
  for (let i = 0; i < 4; i++) {
    const j = await gget(token, BASE + 'heart-rate/dataPoints?pageSize=5000&filter=' + encodeURIComponent(f) + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
    for (const p of j.dataPoints || []) {
      const h = p.heartRate || {};
      const t = Date.parse((h.sampleTime || {}).physicalTime || '');
      const bpm = Number(h.beatsPerMinute);
      if (t && bpm > 0 && bpm < 260) pts.push([t, bpm]);
    }
    page = j.nextPageToken;
    if (!page) break;
  }
  if (pts.length < 3) return null;
  const span = end - w.start, n = Math.min(HR_POINTS, pts.length), sum = new Array(n).fill(0), cnt = new Array(n).fill(0);
  let max = 0, min = 999, tot = 0;
  for (const [t, b] of pts) {
    const k = Math.min(n - 1, Math.max(0, Math.floor((t - w.start) / span * n)));
    sum[k] += b; cnt[k]++; tot += b;
    if (b > max) max = b; if (b < min) min = b;
  }
  return { hrs: sum.map((x, i) => (cnt[i] ? Math.round(x / cnt[i]) : 0)), hrMax: max, hrMin: min, hrAvg: Math.round(tot / pts.length) };
}
async function addHeart(token, workouts, have, notes) {
  const skip = new Set(Array.isArray(have) ? have.slice(0, 300).map(String) : []);
  const todo = workouts.filter((w) => !skip.has(w.id)).sort((a, b) => b.start - a.start).slice(0, 15);
  for (let i = 0; i < todo.length; i += 4) {
    const res = await Promise.allSettled(todo.slice(i, i + 4).map((w) => readHeartDuring(token, w)));
    for (let k = 0; k < res.length; k++) {
      const r = res[k], w = todo[i + k];
      if (r.status === 'fulfilled' && r.value) { Object.assign(w, r.value); if (!w.hr) w.hr = r.value.hrAvg; }
      else if (r.status === 'rejected') {
        // 403 means this sign-in was made before the heart rate permission existed: the app asks to reconnect.
        if (r.reason && r.reason.code === 403) { notes.push('hr:needs_permission'); return; }
        notes.push('hr:' + (r.reason && r.reason.message));
      }
    }
  }
}

async function readSteps(token, days) {
  const end = new Date(); end.setUTCDate(end.getUTCDate() + 1);
  const start = new Date(end.getTime() - (days + 1) * 864e5);
  let j;
  try { j = await gpost(token, BASE + 'steps/dataPoints:dailyRollUp', { range: { start: civil(start), end: civil(end) }, windowSizeDays: 1, pageSize: 90 }); }
  catch (e) {
    // Some accounts refuse a range that ends tomorrow. Try once more, ending today.
    if (e.code !== 400) throw e;
    const end2 = new Date(end.getTime() - 864e5), start2 = new Date(end2.getTime() - days * 864e5);
    j = await gpost(token, BASE + 'steps/dataPoints:dailyRollUp', { range: { start: civil(start2), end: civil(end2) }, windowSizeDays: 1, pageSize: 90 });
  }
  const out = {};
  for (const p of j.rollupDataPoints || []) {
    const d = ymd(p.civilStartTime);
    const s = p.steps || {};
    const n = Number(s.countSum ?? s.count_sum ?? s.count ?? s.sum ?? 0);
    if (d && n >= 0) out[d] = Math.round(n);
  }
  return out;
}


function secret() { return process.env.GH_LINK_SECRET || process.env.SUPABASE_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || ''; }
function sign(obj) {
  const body = Buffer.from(JSON.stringify(obj)).toString('base64url');
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return body + '.' + mac;
}
function unsign(t) {
  const [body, mac] = String(t || '').split('.');
  if (!body || !mac || !secret()) return null;
  const want = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  if (want.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(mac))) return null;
  try { const o = JSON.parse(Buffer.from(body, 'base64url').toString()); return o.exp > Date.now() ? o : null; } catch (e) { return null; }
}
function encKey() { return crypto.createHash('sha256').update('manna-gh-link:' + secret()).digest(); }
function enc(text) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
  const out = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), out].map((b) => b.toString('base64url')).join('.');
}
function dec(blob) {
  const [iv, tag, out] = String(blob || '').split('.').map((x) => Buffer.from(x || '', 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', encKey(), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(out), d.final()]).toString('utf8');
}
async function accessFromRefresh(E, rt) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: E.id, client_secret: E.secret, refresh_token: rt, grant_type: 'refresh_token' }).toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    console.error('ghealth refresh failed', r.status, j.error || '', String(j.error_description || '').slice(0, 160));
    const e = new Error(j.error || 'refresh'); e.code = j.error === 'invalid_grant' ? 'relink' : 'refresh'; throw e;
  }
  return { at: j.access_token, scope: String(j.scope || '') };
}
// Google lets people untick a permission on its consent page. Without the activity one, nothing can be read.
const ACT_SCOPE = 'googlehealth.activity_and_fitness.readonly';
const hasActivity = (scope) => !scope || scope.indexOf(ACT_SCOPE) > -1;
// Turn Google's failures into one short reason the app can explain (never a token or anything personal).
function why(notes) {
  const n = notes.filter((x) => !x.startsWith('hr:')).join(' ');
  if (/PERMISSION_DENIED|http_403/.test(n)) return 'denied';
  if (/RESOURCE_EXHAUSTED|http_429/.test(n)) return 'busy';
  if (/INVALID_ARGUMENT|http_400/.test(n)) return 'bad_request';
  if (/UNAVAILABLE|INTERNAL|http_5/.test(n)) return 'down';
  return 'google';
}
async function readAll(token, days, have) {
  const result = { ok: true, workouts: [], steps: {}, notes: [] };
  const detail = [];
  try { result.workouts = await readWorkouts(token, days); } catch (e) { if (e.code === 401) throw Object.assign(new Error('expired'), { expired: true }); result.notes.push('workouts:' + e.message); detail.push('workouts ' + e.code + ' ' + e.message + ' ' + (e.detail || '')); }
  try { await addHeart(token, result.workouts, have, result.notes); } catch (e) { result.notes.push('hr:' + e.message); }
  try { result.steps = await readSteps(token, days); } catch (e) { if (e.code === 401) throw Object.assign(new Error('expired'), { expired: true }); result.notes.push('steps:' + e.message); detail.push('steps ' + e.code + ' ' + e.message + ' ' + (e.detail || '')); }
  if (detail.length) console.error('ghealth read failed:', detail.join(' | '));
  if (result.notes.filter((n) => !n.startsWith('hr:')).length === 2) { result.ok = false; result.error = why(result.notes); }
  return result;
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
    const tk = unsign(q.t);
    const state = Buffer.from(JSON.stringify({ b: back, n: nonce, t: tk ? String(q.t) : '' })).toString('base64url');
    const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    u.searchParams.set('client_id', E.id);
    u.searchParams.set('redirect_uri', selfUrl(req));
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('scope', SCOPE);
    u.searchParams.set('access_type', tk ? 'offline' : 'online');
    if (tk) u.searchParams.set('prompt', 'consent');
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
    const back = BACK_OK.test(st.b || '') ? st.b : 'https://themannaapp.github.io/';
    const n = String(st.n || '');
    if (q.error) return backTo(res, back, 'ghealth=err.' + encodeURIComponent(String(q.error).slice(0, 40)) + '.' + n);
    try {
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: String(q.code), client_id: E.id, client_secret: E.secret, redirect_uri: selfUrl(req), grant_type: 'authorization_code' }).toString(),
      });
      const j = await r.json();
      if (!r.ok || !j.access_token) { console.error('ghealth code swap failed', r.status, j.error || ''); return backTo(res, back, 'ghealth=err.token.' + n); }
      if (!hasActivity(String(j.scope || ''))) return backTo(res, back, 'ghealth=err.scope.' + n);
      const tk = unsign(st.t), env = supaEnv();
      if (tk && j.refresh_token && env.ready) {
        try { await rpc(env, 'gh_link_set', { p_user: tk.u, p_rt: enc(j.refresh_token) }); return backTo(res, back, 'ghealth=ok.linked.' + n); } catch (e) { /* fall back to the one-hour token */ }
      }
      return backTo(res, back, 'ghealth=ok.' + encodeURIComponent(j.access_token) + '.' + n);
    } catch (e) {
      return backTo(res, back, 'ghealth=err.network.' + n);
    }
  }

  // 3) Read data with the token the app was given.
  if (req.method === 'POST') {
    let b = req.body || {};
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    res.setHeader('cache-control', 'no-store');
    if (b.action) {
      const env = supaEnv();
      const user = await getUser(env, bearer(req)).catch(() => null);
      if (!user) return res.status(401).json({ ok: false, error: 'signin' });
      if (b.action === 'ticket') {
        if (!E.id || !E.secret || !secret()) return res.status(503).json({ ok: false, error: 'off' });
        return res.status(200).json({ ok: true, t: sign({ u: user.id, exp: Date.now() + 10 * 60000 }) });
      }
      if (b.action === 'status') {
        const blob = await rpc(env, 'gh_link_get', { p_user: user.id }).catch(() => null);
        return res.status(200).json({ ok: true, linked: !!blob });
      }
      if (b.action === 'unlink') {
        const blob = await rpc(env, 'gh_link_get', { p_user: user.id }).catch(() => null);
        if (blob) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(dec(blob)), { method: 'POST' }); } catch (e) {} }
        await rpc(env, 'gh_link_del', { p_user: user.id }).catch(() => null);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'sync') {
        const days = Math.max(1, Math.min(30, parseInt(b.days, 10) || 14));
        const blob = await rpc(env, 'gh_link_get', { p_user: user.id }).catch(() => null);
        if (!blob) return res.status(200).json({ ok: false, error: 'not_linked' });
        let at, scope = '';
        let rt = '';
        try { rt = dec(blob); } catch (e) {
          // The saved link can't be opened (the server key changed), so it is useless: ask to connect again.
          console.error('ghealth sync: saved link could not be decrypted');
          await rpc(env, 'gh_link_del', { p_user: user.id }).catch(() => null);
          return res.status(200).json({ ok: false, error: 'relink' });
        }
        try { ({ at, scope } = await accessFromRefresh(E, rt)); } catch (e) {
          if (e.code === 'relink') { await rpc(env, 'gh_link_del', { p_user: user.id }).catch(() => null); return res.status(200).json({ ok: false, error: 'relink' }); }
          return res.status(200).json({ ok: false, error: 'refresh' });
        }
        if (!hasActivity(scope)) { console.error('ghealth sync: activity permission not granted'); return res.status(200).json({ ok: false, error: 'scope' }); }
        try { return res.status(200).json(await readAll(at, days, b.hrHave)); } catch (e) { console.error('ghealth sync failed', e.expired ? 'expired' : e.message); return res.status(200).json({ ok: false, error: e.expired ? 'relink' : 'google' }); }
      }
      return res.status(400).json({ ok: false, error: 'action' });
    }
    const token = String(b.token || '');
    const days = Math.max(1, Math.min(30, parseInt(b.days, 10) || 14));
    if (!token || token.length > 4096) return res.status(400).json({ ok: false, error: 'no_token' });
    res.setHeader('cache-control', 'no-store');
    try { return res.status(200).json(await readAll(token, days, b.hrHave)); } catch (e) { return res.status(e.expired ? 401 : 200).json({ ok: false, error: e.expired ? 'expired' : 'google' }); }
  }

  // Status check for the app.
  res.setHeader('cache-control', 'public, max-age=60');
  return res.status(200).json({ ready: !!(E.id && E.secret) });
}
