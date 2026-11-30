// Apple Health sync through an iPhone Shortcut (Version 206).
//
// Websites can't read Apple Health, but the Shortcuts app can. The person's Shortcut reads today's
// steps, active calories and recent workouts, and sends them here with their personal key:
//   POST /api/ahealth?k=<key>   {steps, kcal, workouts}   -> kept for the app to collect
// The app (signed in to a Manna account) then:
//   GET  /api/ahealth?key=1     -> the person's key, for the Shortcut
//   GET  /api/ahealth           -> anything the Shortcut sent since last time (then it's cleared)
//
// The key is the account id plus a signature made with the server's secret, so nothing extra has to be
// stored to check it. What the Shortcut sends waits in the account's app_metadata (server-only, small,
// cleared as soon as the app collects it). No new database table is needed.
import crypto from 'node:crypto';
import { cors, supaEnv, bearer, getUser } from './_supa.js';

const KEEP_DAYS = 14, KEEP_WORKOUTS = 30;

function sign(env, id) {
  return crypto.createHmac('sha256', env.service).update('ah1:' + id).digest('base64url').slice(0, 22);
}
function keyFor(env, id) { return id + '.' + sign(env, id); }
function idFromKey(env, k) {
  const m = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{22})$/i.exec(String(k || '').trim());
  if (!m) return '';
  const want = Buffer.from(sign(env, m[1])), got = Buffer.from(m[2]);
  return want.length === got.length && crypto.timingSafeEqual(want, got) ? m[1] : '';
}

function adminHeaders(env) {
  const h = { apikey: env.service, 'content-type': 'application/json' };
  if (env.service.startsWith('eyJ')) h.authorization = 'Bearer ' + env.service;
  return h;
}
async function readBox(env, id) {
  const r = await fetch(env.url + '/auth/v1/admin/users/' + encodeURIComponent(id), { headers: adminHeaders(env), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('read ' + r.status);
  const u = await r.json();
  return (u && u.app_metadata && u.app_metadata.ah) || null;
}
async function writeBox(env, id, box) {
  // Supabase merges app_metadata by key, so this only touches "ah"; null removes it.
  const r = await fetch(env.url + '/auth/v1/admin/users/' + encodeURIComponent(id), {
    method: 'PUT', headers: adminHeaders(env), body: JSON.stringify({ app_metadata: { ah: box } }), signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('write ' + r.status);
}

// Shortcuts sends numbers as numbers or as text like "8,432" or "412.6 kcal".
function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const m = /-?\d[\d,]*(\.\d+)?/.exec(String(v || ''));
  return m ? parseFloat(m[0].replace(/,/g, '')) || 0 : 0;
}
function when(v) {
  const t = Date.parse(String(v || '').trim().replace(' at ', ' '));
  return isFinite(t) ? t : 0;
}
// Workouts arrive as one line each: Name;Start;End;Calories;Distance (km). Extra spaces and missing parts are fine.
function workouts(v) {
  const lines = Array.isArray(v) ? v.map(String) : String(v || '').split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    const p = line.split(';').map((s) => s.trim());
    if (p.length < 3) continue;
    const s = when(p[1]), e = when(p[2]);
    if (!s || !e || e <= s || e - s > 864e5) continue;
    out.push({ n: p[0].slice(0, 60) || 'Workout', s, e, kcal: Math.round(num(p[3])), km: Math.round(num(p[4]) * 100) / 100 });
    if (out.length >= 20) break;
  }
  return out;
}
function parseBody(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  return b && typeof b === 'object' ? b : {};
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader('cache-control', 'no-store');
  const env = supaEnv();
  if (!env.ready) return res.status(503).json({ ok: false, error: 'accounts_off' });

  try {
    // From the Shortcut
    if (req.method === 'POST') {
      const id = idFromKey(env, req.query.k || req.headers['x-manna-key']);
      if (!id) return res.status(403).send('That Manna key is wrong. Copy it again from Manna: Settings, Connected apps, Apple Health.');
      const b = parseBody(req), now = Date.now();
      const steps = Math.round(num(b.steps)), kcal = Math.round(num(b.kcal)), w = workouts(b.workouts);
      const box = (await readBox(env, id)) || { d: [], w: [] };
      if (steps || kcal) box.d = (box.d || []).concat([{ at: now, steps, kcal }]).slice(-KEEP_DAYS * 3);
      const seen = new Set((box.w || []).map((x) => x.s));
      box.w = (box.w || []).concat(w.filter((x) => !seen.has(x.s))).slice(-KEEP_WORKOUTS);
      box.t = now;
      await writeBox(env, id, box);
      const bits = [];
      if (steps) bits.push(steps.toLocaleString('en-US') + ' steps');
      if (w.length) bits.push(w.length + ' workout' + (w.length === 1 ? '' : 's'));
      return res.status(200).send(bits.length ? 'Sent to Manna: ' + bits.join(' and ') + '.' : 'Connected to Manna, but nothing came through. Check the Shortcut steps.');
    }

    // From the app
    if (req.method === 'GET') {
      const u = await getUser(env, bearer(req));
      if (!u) return res.status(401).json({ ok: false, error: 'login' });
      if (req.query.key) return res.status(200).json({ ok: true, key: keyFor(env, u.id) });
      const box = await readBox(env, u.id);
      if (box) await writeBox(env, u.id, null);
      return res.status(200).json({ ok: true, box });
    }
    return res.status(405).json({ ok: false });
  } catch (e) {
    return res.status(502).json({ ok: false, error: 'server' });
  }
}
