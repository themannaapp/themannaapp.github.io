// 1.1.40 reminders: wake-ups, streak saver, Coach check-ins, Pro tips. Run: node tests/push-extra.test.mjs
import assert from 'node:assert/strict';
process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
const sent = []; let rows = [];
const ok = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url);
  if (u.host === 'db.test') {
    if (u.pathname.endsWith('/push_subs') && (o.method || 'GET') === 'GET') return ok(rows);
    if (o.method === 'PATCH') return ok([{}]);
    return ok([]);
  }
  sent.push(u.host); return new Response('', { status: 201 });
};
const { default: handler } = await import('../api/push.js');
const now = new Date(), tz = 'UTC', hh = String(now.getUTCHours()).padStart(2, '0') + ':' + String(now.getUTCMinutes()).padStart(2, '0');
const day = now.toISOString().slice(0, 10), dow = (now.getUTCDay() + 6) % 7;
const wake = [null, null, null, null, null, null, null]; wake[dow] = { t: hh, w: 'Leg day' };
const sub = { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') } };
// a real P-256 point for the phone key
import crypto from 'node:crypto'; const ec = crypto.createECDH('prime256v1'); ec.generateKeys(); sub.keys.p256dh = ec.getPublicKey().toString('base64url');
rows = [{ endpoint: sub.endpoint, sub, tz, last: {}, prefs: { wake, streak: true, log: null, coach: false, pro: false, ctx: { d: day, act: false, ls: 5 } } }];
const run = () => new Promise(done => { const res = { status(c) { this.c = c; return this; }, json(j) { done(j); }, setHeader() {} }; handler({ method: 'GET', query: { run: 'tick' }, headers: {} }, res); });
const j = await run();
assert.ok(j.due >= 1, 'wake-up is due'); console.log('tick', j);
console.log('push extra tests passed');
