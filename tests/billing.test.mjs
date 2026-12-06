// End-to-end test of Manna Pro billing against a fake Stripe and a fake Supabase.
// Run: node tests/billing.test.mjs   (no network, no real keys)
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';

process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_ANON_KEY = 'anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
process.env.STRIPE_PRICE_MONTH = 'price_month';
process.env.STRIPE_PRICE_YEAR = 'price_year';
process.env.GEMINI_API_KEY = 'g';

// ---------- fakes ----------
const db = { subscriptions: new Map(), stripe_events: new Map() };
const stripeSubs = new Map();
let customers = 0, checkouts = 0, stripeCalls = [], deletedUsers = [], stripeDown = false;
const users = { 'tok-a': { id: 'user-a', email: 'a@x.com' }, 'tok-b': { id: 'user-b', email: 'b@x.com' } };
const ok = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'content-type': 'application/json' } });
const formToObj = s => Object.fromEntries(new URLSearchParams(s));

globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url), method = o.method || 'GET';
  if (u.host === 'db.test') {
    if (u.pathname === '/auth/v1/user') { const t = (o.headers.authorization || '').replace('Bearer ', ''); return users[t] ? ok(users[t]) : ok({}, 401); }
    if (u.pathname === '/rest/v1/handles') return ok([]);
    if (u.pathname.startsWith('/auth/v1/admin/users/') && method === 'DELETE') { deletedUsers.push(decodeURIComponent(u.pathname.split('/').pop())); return ok({}); }
    const table = u.pathname.replace('/rest/v1/', '');
    if (table === 'rpc/ai_today' || table === 'rpc/use_ai') return ok({ allowed: true, used: 1, limit: 5 });
    const t = db[table]; if (!t) return ok({}, 404);
    if (method === 'GET') {
      const rows = [...t.values()].filter(r => [...u.searchParams].every(([k, v]) => k === 'select' || String(r[k]) === v.replace(/^eq\./, '')));
      return ok(rows);
    }
    const row = JSON.parse(o.body), key = u.searchParams.get('on_conflict');
    t.set(row[key], { ...(t.get(row[key]) || {}), ...row }); return new Response(null, { status: 201 });
  }
  if (u.host === 'api.stripe.com') {
    const p = u.pathname.replace('/v1/', ''), body = o.body ? formToObj(o.body) : {};
    stripeCalls.push({ method, p, body, idem: o.headers['idempotency-key'] });
    assert.equal(o.headers.authorization, 'Bearer sk_test_x');
    if (p === 'customers') return ok({ id: 'cus_' + (++customers) });
    if (p === 'checkout/sessions') { checkouts++; return ok({ id: 'cs_' + checkouts, url: 'https://checkout.stripe.com/c/' + checkouts }); }
    if (p === 'billing_portal/sessions') return ok({ url: 'https://billing.stripe.com/p/1' });
    if (p.startsWith('subscriptions/') && method === 'DELETE') { if (stripeDown) return ok({ error: { message: 'down' } }, 500); const s = stripeSubs.get(p.split('/')[1]); if (!s) return ok({ error: { message: 'nope' } }, 404); s.status = 'canceled'; return ok(s); }
    if (p.startsWith('subscriptions/')) { const s = stripeSubs.get(p.split('/')[1]); return s ? ok(s) : ok({ error: { message: 'nope' } }, 404); }
  }
  throw new Error('unexpected fetch ' + url);
};

// minimal Vercel-style req/res
function call(handler, { method = 'GET', headers = {}, body, query = {} } = {}) {
  return new Promise(async (resolve) => {
    const raw = typeof body === 'string' ? body : body ? JSON.stringify(body) : '';
    const req = Readable.from(raw ? [Buffer.from(raw)] : []);
    Object.assign(req, { method, headers: { host: 'manna-beta-five.vercel.app', ...headers }, query });
    if (!headers['stripe-signature']) req.body = body;   // the webhook reads the raw stream; others get a parsed body
    const res = { code: 200, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(j) { resolve({ code: this.code, j }); return this; }, end() { resolve({ code: this.code }); } };
    await handler(req, res);
  });
}
const sign = (raw, t = Math.floor(Date.now() / 1000), secret = 'whsec_test') => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex')}`;
const event = (id, type, object) => JSON.stringify({ id, type, data: { object } });
const sub = (id, status, extra = {}) => ({ id, object: 'subscription', customer: 'cus_1', status, cancel_at_period_end: false, metadata: { user_id: 'user-a' }, items: { data: [{ price: { id: 'price_year' }, current_period_end: Math.floor(Date.now() / 1000) + 365 * 86400 }] }, ...extra });

const billing = (await import('../api/billing.js')).default;
const webhook = (await import('../api/stripe-webhook.js')).default;
const config = (await import('../api/config.js')).default;
const ai = (await import('../api/ai.js')).default;
const account = (await import('../api/account.js')).default;
const { verifySignature } = await import('../api/_stripe.js');
let passed = 0; const t = async (name, fn) => { await fn(); passed++; console.log('  ok -', name); };

console.log('Manna Pro billing');
await t('config says billing is on', async () => { const r = await call(config); assert.equal(r.j.billing, true); });
await t('signatures: good passes, tampered, old or wrong-secret fail', async () => {
  const raw = '{"a":1}';
  assert.ok(verifySignature(raw, sign(raw), 'whsec_test'));
  assert.ok(!verifySignature(raw + ' ', sign(raw), 'whsec_test'));
  assert.ok(!verifySignature(raw, sign(raw, Math.floor(Date.now() / 1000) - 600), 'whsec_test'));
  assert.ok(!verifySignature(raw, sign(raw, undefined, 'whsec_other'), 'whsec_test'));
  assert.ok(!verifySignature(raw, '', 'whsec_test'));
});
await t('signed out: checkout is refused', async () => { const r = await call(billing, { method: 'POST', body: { action: 'checkout', plan: 'year' } }); assert.equal(r.code, 401); });
await t('bad plan is refused', async () => { const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a' }, body: { action: 'checkout', plan: 'lifetime' } }); assert.equal(r.code, 400); });
await t('checkout: one customer, a subscription checkout, back to the right site', async () => {
  const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a', origin: 'https://themannaapp.github.io' }, body: { action: 'checkout', plan: 'year' } });
  assert.equal(r.code, 200); assert.match(r.j.url, /^https:\/\/checkout\.stripe\.com/);
  const cs = stripeCalls.find(c => c.p === 'checkout/sessions');
  assert.equal(cs.body.mode, 'subscription'); assert.equal(cs.body['line_items[0][price]'], 'price_year');
  assert.equal(cs.body.client_reference_id, 'user-a'); assert.equal(cs.body['subscription_data[metadata][user_id]'], 'user-a');
  assert.equal(cs.body.success_url, 'https://themannaapp.github.io/#pro-success'); assert.ok(cs.idem);
  assert.equal(db.subscriptions.get('user-a').customer_id, 'cus_1');
});
await t('a second checkout reuses the same Stripe customer', async () => {
  await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a' }, body: { action: 'checkout', plan: 'month' } });
  assert.equal(customers, 1);
});
await t('a foreign return address is never used', async () => {
  stripeCalls = [];
  await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a', origin: 'https://evil.example' }, body: { action: 'checkout', plan: 'month' } });
  const cs = stripeCalls.find(c => c.p === 'checkout/sessions'); assert.match(cs.body.success_url, /^https:\/\/manna-beta-five\.vercel\.app\//);
});
await t('unsigned webhook is rejected and changes nothing', async () => {
  const raw = event('evt_bad', 'customer.subscription.updated', sub('sub_1', 'active'));
  const r = await call(webhook, { method: 'POST', headers: { 'stripe-signature': 't=1,v1=00' }, body: raw }); assert.equal(r.code, 400);
  assert.notEqual(db.subscriptions.get('user-a').status, 'active');
});
await t('not Pro before paying', async () => { const r = await call(billing, { headers: { authorization: 'Bearer tok-a' } }); assert.equal(r.j.pro, false); });
await t('checkout.session.completed makes them Pro', async () => {
  stripeSubs.set('sub_1', sub('sub_1', 'active'));
  const raw = event('evt_1', 'checkout.session.completed', { mode: 'subscription', subscription: 'sub_1', client_reference_id: 'user-a' });
  const r = await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw }); assert.equal(r.code, 200);
  const s = await call(billing, { headers: { authorization: 'Bearer tok-a' } });
  assert.equal(s.j.pro, true); assert.equal(s.j.plan, 'year'); assert.equal(s.j.manage, true);
});
await t('the AI server now reports plan pro for them, and not for someone else', async () => {
  const a = await call(ai, { headers: { authorization: 'Bearer tok-a' } }); assert.equal(a.j.usage.plan, 'pro');
  const b = await call(ai, { headers: { authorization: 'Bearer tok-b' } }); assert.notEqual(b.j.usage && b.j.usage.plan, 'pro');
});
await t('the same event delivered twice is handled once', async () => {
  const raw = event('evt_1', 'checkout.session.completed', { mode: 'subscription', subscription: 'sub_1', client_reference_id: 'user-a' });
  const r = await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw }); assert.equal(r.j.duplicate, true);
});
await t('already Pro: "checkout" opens the portal instead of charging twice', async () => {
  checkouts = 0; const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a' }, body: { action: 'checkout', plan: 'month' } });
  assert.equal(r.j.portal, true); assert.equal(checkouts, 0);
});
await t('cancel at period end: still Pro, marked as ending', async () => {
  stripeSubs.set('sub_1', sub('sub_1', 'active', { cancel_at_period_end: true }));
  const raw = event('evt_2', 'customer.subscription.updated', stripeSubs.get('sub_1'));
  await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw });
  const s = await call(billing, { headers: { authorization: 'Bearer tok-a' } }); assert.equal(s.j.pro, true); assert.equal(s.j.cancelAtEnd, true);
});
await t('a stale event is ignored: status always comes fresh from Stripe', async () => {
  const raw = event('evt_3', 'customer.subscription.updated', sub('sub_1', 'incomplete'));   // old payload, but Stripe says active
  await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw });
  assert.equal(db.subscriptions.get('user-a').status, 'active');
});
await t('failed card: past_due keeps Pro while Stripe retries', async () => {
  stripeSubs.set('sub_1', sub('sub_1', 'past_due'));
  const raw = event('evt_4', 'invoice.payment_failed', { subscription: 'sub_1' });
  await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw });
  assert.equal((await call(billing, { headers: { authorization: 'Bearer tok-a' } })).j.pro, true);
});
await t('subscription ends: Pro ends', async () => {
  stripeSubs.set('sub_1', sub('sub_1', 'canceled'));
  const raw = event('evt_5', 'customer.subscription.deleted', stripeSubs.get('sub_1'));
  await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw });
  assert.equal((await call(billing, { headers: { authorization: 'Bearer tok-a' } })).j.pro, false);
});
await t('resubscribe, then a late event about the old one can\'t undo it', async () => {
  stripeSubs.set('sub_2', sub('sub_2', 'active'));
  let raw = event('evt_6', 'checkout.session.completed', { mode: 'subscription', subscription: 'sub_2', client_reference_id: 'user-a' });
  await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw });
  raw = event('evt_7', 'customer.subscription.deleted', stripeSubs.get('sub_1'));
  await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw });
  const row = db.subscriptions.get('user-a'); assert.equal(row.subscription_id, 'sub_2'); assert.equal(row.status, 'active');
});
await t('an event for an unknown customer asks Stripe to retry (500), not a silent drop', async () => {
  stripeSubs.set('sub_9', { ...sub('sub_9', 'active'), customer: 'cus_unknown', metadata: {} });
  const raw = event('evt_8', 'customer.subscription.created', stripeSubs.get('sub_9'));
  const r = await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw }); assert.equal(r.code, 500);
  assert.ok(!db.stripe_events.has('evt_8'));
});
await t('portal works for a customer', async () => { const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a' }, body: { action: 'portal' } }); assert.match(r.j.url, /billing\.stripe\.com/); });
await t('portal without a customer is a clear error', async () => { const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-b' }, body: { action: 'portal' } }); assert.equal(r.code, 400); });
await t('deleting an account with live Pro: Stripe down keeps the account and says why', async () => {
  stripeDown = true;
  const r = await call(account, { method: 'DELETE', headers: { authorization: 'Bearer tok-a' } });
  stripeDown = false;
  assert.equal(r.code, 502); assert.equal(r.j.code, 'billing'); assert.ok(!deletedUsers.includes('user-a'));
});
await t('deleting an account with live Pro cancels the subscription first', async () => {
  const r = await call(account, { method: 'DELETE', headers: { authorization: 'Bearer tok-a' } });
  assert.equal(r.code, 200); assert.equal(stripeSubs.get('sub_2').status, 'canceled'); assert.ok(deletedUsers.includes('user-a'));
  assert.ok(stripeCalls.some(c => c.method === 'DELETE' && c.p === 'subscriptions/sub_2'));
});
await t('deleting an account without Pro never touches Stripe', async () => {
  const before = stripeCalls.length;
  const r = await call(account, { method: 'DELETE', headers: { authorization: 'Bearer tok-b' } });
  assert.equal(r.code, 200); assert.equal(stripeCalls.length, before);
});
console.log(`\n${passed} passed`);
