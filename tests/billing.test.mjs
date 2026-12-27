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
let paidSessions = [], charges = [];
const rateDb = new Map(); let rateGone = false;
let customers = 0, checkouts = 0, stripeCalls = [], deletedUsers = [], stripeDown = false;
const users = { 'tok-a': { id: 'user-a', email: 'a@x.com' }, 'tok-b': { id: 'user-b', email: 'b@x.com' }, 'tok-c': { id: 'user-c', email: 'c@x.com' }, 'tok-d': { id: 'user-d', email: 'd@x.com' }, 'tok-e': { id: 'user-e', email: 'e@x.com' }, 'tok-f': { id: 'user-f', email: 'f@x.com' } };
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
    if (table === 'rpc/rate_hit') { if (rateGone) return ok({ message: 'not found' }, 404); const b = JSON.parse(o.body); const n = (rateDb.get(b.p_key) || 0) + 1; rateDb.set(b.p_key, n); return ok(n <= b.p_max); }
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
    if (p.startsWith('customers/') && method === 'GET') { const id = p.split('/')[1]; return id.includes('testonly') ? ok({ error: { message: 'No such customer: ' + id } }, 404) : ok({ id }); }
    if (p === 'subscriptions' && method === 'GET') return ok({ data: [...stripeSubs.values()].filter(x => x.customer === u.searchParams.get('customer')) });
    if (p.startsWith('charges/') && method === 'GET') { const c = charges.find(x => x.id === p.split('/')[1]); return c ? ok(c) : ok({ error: { message: 'nope' } }, 404); }
    if (p === 'charges' && method === 'GET') return ok({ data: charges.filter(x => x.customer === u.searchParams.get('customer')) });
    if (p === 'checkout/sessions' && method === 'GET') return ok({ data: paidSessions.filter(x => x.customer === u.searchParams.get('customer')) });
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
await t('bad plan is refused', async () => { const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a' }, body: { action: 'checkout', plan: 'weekly' } }); assert.equal(r.code, 400); });
await t('lifetime is refused while no Lifetime price is set', async () => { const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a' }, body: { action: 'checkout', plan: 'lifetime' } }); assert.equal(r.code, 400); assert.equal(r.j.code, 'plan'); });
await t('checkout: one customer, a subscription checkout, back to the right site', async () => {
  const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a', origin: 'https://themannaapp.github.io' }, body: { action: 'checkout', plan: 'year' } });
  assert.equal(r.code, 200); assert.match(r.j.url, /^https:\/\/checkout\.stripe\.com/);
  const cs = stripeCalls.find(c => c.p === 'checkout/sessions');
  assert.equal(cs.body.mode, 'subscription'); assert.equal(cs.body['line_items[0][price]'], 'price_year');
  assert.equal(cs.body.client_reference_id, 'user-a'); assert.equal(cs.body['subscription_data[metadata][user_id]'], 'user-a');
  assert.equal(cs.body.success_url, 'https://themannaapp.github.io/#pro-success'); assert.ok(cs.idem);
  assert.match(cs.body['custom_text[submit][message]'], /renews by itself every year .* until you cancel/);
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
await t('checkout turns Managed Payments off unless asked', async () => {
  stripeCalls = [];
  await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a' }, body: { action: 'checkout', plan: 'year' } });
  const cs = stripeCalls.find(c => c.p === 'checkout/sessions'); assert.equal(cs.body['managed_payments[enabled]'], 'false');
});
await t('a customer from Stripe test mode is forgotten, then checkout goes ahead', async () => {
  db.subscriptions.set('user-a', { ...db.subscriptions.get('user-a'), customer_id: 'cus_testonly', subscription_id: 'sub_testonly', status: 'active', lifetime: false });
  stripeCalls = [];
  const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-a' }, body: { action: 'checkout', plan: 'year' } });
  assert.equal(r.code, 200); assert.ok(r.j.url.includes('checkout.stripe.com'));
  assert.ok(stripeCalls.some(c => c.p === 'customers' && c.method === 'POST'));
  assert.notEqual(db.subscriptions.get('user-a').customer_id, 'cus_testonly');
  assert.equal(db.subscriptions.get('user-a').subscription_id, null);
});
await t('webhook missing: coming back from checkout asks Stripe and turns Pro on', async () => {
  db.subscriptions.set('user-c', { user_id: 'user-c', customer_id: 'cus_c', status: 'none' });
  paidSessions.push({ id: 'cs_c', customer: 'cus_c', mode: 'payment', payment_status: 'paid', client_reference_id: 'user-c', payment_intent: 'pi_c', metadata: { user_id: 'user-c', plan: 'lifetime' } });
  const plain = await call(billing, { headers: { authorization: 'Bearer tok-c' } }); assert.equal(plain.j.pro, false);
  const r = await call(billing, { headers: { authorization: 'Bearer tok-c' }, query: { fresh: '1' } });
  assert.equal(r.j.pro, true); assert.equal(r.j.lifetime, true);
  db.subscriptions.delete('user-c'); paidSessions = [];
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
// ---------- Lifetime Pro ----------
const lifeSession = (id, user, extra = {}) => ({ id, object: 'checkout.session', mode: 'payment', customer: 'cus_' + user, client_reference_id: user, payment_intent: 'pi_' + id, payment_status: 'paid', metadata: { user_id: user, plan: 'lifetime' }, ...extra });
const hook = async (id, type, object) => { const raw = event(id, type, object); return call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw }); };
const me = tok => call(billing, { headers: { authorization: 'Bearer ' + tok } });
await t('lifetime: once the price is set, checkout is a one-time payment', async () => {
  process.env.STRIPE_PRICE_LIFETIME = 'price_life';
  const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-d' }, body: { action: 'checkout', plan: 'lifetime' } });
  assert.equal(r.code, 200); assert.match(r.j.url, /checkout\.stripe\.com/);
  const c = stripeCalls.filter(x => x.p === 'checkout/sessions').pop();
  assert.equal(c.body.mode, 'payment'); assert.equal(c.body['line_items[0][price]'], 'price_life'); assert.equal(c.body['metadata[plan]'], 'lifetime');
  assert.equal((await me('tok-d')).j.lifetimeOffered, true);
});
await t('lifetime: an unpaid (still processing) checkout does not grant Pro', async () => {
  await hook('evt_l1', 'checkout.session.completed', lifeSession('cs_l1', 'user-d', { payment_status: 'unpaid' }));
  assert.equal((await me('tok-d')).j.pro, false);
});
await t('lifetime: payment arrives, Pro for good', async () => {
  await hook('evt_l2', 'checkout.session.async_payment_succeeded', lifeSession('cs_l1', 'user-d'));
  const r = await me('tok-d'); assert.equal(r.j.pro, true); assert.equal(r.j.lifetime, true); assert.equal(r.j.plan, 'lifetime');
});
await t('lifetime: buying it again is refused', async () => {
  const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-d' }, body: { action: 'checkout', plan: 'lifetime' } }); assert.equal(r.code, 400); assert.equal(r.j.code, 'already');
});
await t('lifetime: the AI server counts it as Pro', async () => {
  const r = await call(ai, { headers: { authorization: 'Bearer tok-d' } }); assert.equal(r.j.usage.plan, 'pro');
});
await t('lifetime from a subscription: the subscription is cancelled and Pro stays on', async () => {
  stripeSubs.set('sub_c', { ...sub('sub_c', 'active'), customer: 'cus_user-c', metadata: { user_id: 'user-c' } });
  await hook('evt_c1', 'customer.subscription.created', stripeSubs.get('sub_c'));
  assert.equal((await me('tok-c')).j.pro, true);
  const r = await call(billing, { method: 'POST', headers: { authorization: 'Bearer tok-c' }, body: { action: 'checkout', plan: 'lifetime' } });
  assert.match(r.j.url, /checkout\.stripe\.com/);   // not the portal: upgrading to Lifetime is allowed
  await hook('evt_c2', 'checkout.session.completed', lifeSession('cs_c', 'user-c'));
  assert.equal(stripeSubs.get('sub_c').status, 'canceled');
  await hook('evt_c3', 'customer.subscription.deleted', stripeSubs.get('sub_c'));   // Stripe then reports the old one ended
  const s = await me('tok-c'); assert.equal(s.j.pro, true); assert.equal(s.j.lifetime, true);
});
await t('lifetime: a full refund ends it', async () => {
  await hook('evt_l3', 'charge.refunded', { id: 'ch_1', object: 'charge', refunded: true, payment_intent: 'pi_cs_l1' });
  const r = await me('tok-d'); assert.equal(r.j.pro, false); assert.equal(r.j.lifetime, false);
});
await t('lifetime: a partial refund changes nothing', async () => {
  await hook('evt_l4', 'charge.refunded', { id: 'ch_2', object: 'charge', refunded: false, amount_refunded: 500, payment_intent: 'pi_cs_c' });
  assert.equal((await me('tok-c')).j.lifetime, true);
});
await t('monthly/yearly: a full refund cancels the subscription now and ends Pro', async () => {
  stripeSubs.set('sub_e', sub('sub_e', 'active', { customer: 'cus_e', cancel_at_period_end: true, metadata: { user_id: 'user-e' } }));
  await hook('evt_e1', 'customer.subscription.updated', stripeSubs.get('sub_e'));
  assert.equal((await me('tok-e')).j.pro, true);   // cancelled at period end: keeps the paid time
  await hook('evt_e2', 'charge.refunded', { id: 'ch_e', object: 'charge', refunded: true, customer: 'cus_e', payment_intent: 'pi_e' });
  assert.equal(stripeSubs.get('sub_e').status, 'canceled');
  const r = await me('tok-e'); assert.equal(r.j.pro, false);
});
await t('a refund event is handled again when resent', async () => {
  stripeSubs.get('sub_e').status = 'active'; db.subscriptions.set('user-e', { ...db.subscriptions.get('user-e'), status: 'active' });
  await hook('evt_e2', 'charge.refunded', { id: 'ch_e', object: 'charge', refunded: true, customer: 'cus_e', payment_intent: 'pi_e' });
  assert.equal((await me('tok-e')).j.pro, false);
});
await t('monthly/yearly: a partial refund keeps Pro', async () => {
  stripeSubs.set('sub_f', sub('sub_f', 'active', { customer: 'cus_f', metadata: { user_id: 'user-f' } }));
  await hook('evt_f1', 'customer.subscription.created', stripeSubs.get('sub_f'));
  await hook('evt_f2', 'charge.refunded', { id: 'ch_f', object: 'charge', refunded: false, amount_refunded: 100, customer: 'cus_f', payment_intent: 'pi_f' });
  assert.equal(stripeSubs.get('sub_f').status, 'active'); assert.equal((await me('tok-f')).j.pro, true);
});
await t('refund webhook missed: the app re-checks Stripe and ends Pro', async () => {
  db.subscriptions.set('user-f', { ...db.subscriptions.get('user-f'), updated_at: new Date(Date.now() - 7 * 3600e3).toISOString() });
  charges.push({ id: 'ch_f2', customer: 'cus_f', paid: true, refunded: true, payment_intent: 'pi_f2' });
  const r = await me('tok-f'); assert.equal(r.j.pro, false); assert.equal(stripeSubs.get('sub_f').status, 'canceled');
});
await t('thin events (v1. type, no data): the object is fetched and handled', async () => {
  stripeSubs.set('sub_g', sub('sub_g', 'active', { customer: 'cus_g', metadata: { user_id: 'user-g' } }));
  await hook('evt_g1', 'customer.subscription.created', stripeSubs.get('sub_g'));
  assert.equal(db.subscriptions.get('user-g').status, 'active');
  stripeSubs.get('sub_g').status = 'canceled';
  const thin = (id, type, rid, url) => { const raw = JSON.stringify({ id, object: 'v2.core.event', type, related_object: { id: rid, type: 'x', url } }); return call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw }); };
  const r = await thin('evt_g2', 'v1.customer.subscription.deleted', 'sub_g', '/v1/subscriptions/sub_g');
  assert.equal(r.code, 200); assert.equal(db.subscriptions.get('user-g').status, 'canceled');
  stripeSubs.get('sub_g').status = 'active'; await hook('evt_g3', 'customer.subscription.updated', stripeSubs.get('sub_g'));
  charges.push({ id: 'ch_g', customer: 'cus_g', paid: true, refunded: true, payment_intent: 'pi_g' });
  await thin('evt_g4', 'v1.charge.refunded', 'ch_g', '/v1/charges/ch_g');
  assert.equal(stripeSubs.get('sub_g').status, 'canceled'); assert.equal(db.subscriptions.get('user-g').status, 'canceled');
  const again = await thin('evt_g2', 'v1.customer.subscription.deleted', 'sub_g', '/v1/subscriptions/sub_g'); assert.equal(again.j.duplicate, undefined);   // resent: handled again
});
await t('an event destination ping (a v2 event Manna does not use) is acknowledged, not retried', async () => {
  const raw = JSON.stringify({ id: 'evt_ping', object: 'v2.core.event', type: 'v2.core.event_destination.ping', related_object: { id: 'ed_1', type: 'v2.core.event_destination', url: '/v2/core/event_destinations/ed_1' } });
  const r = await call(webhook, { method: 'POST', headers: { 'stripe-signature': sign(raw) }, body: raw });
  assert.equal(r.code, 200); assert.equal(r.j.ignored, true);
});
await t('only Manna\'s own sites may call the server from a browser', async () => {
  const { mannaOrigin } = await import('../api/_supa.js');
  const req = o => ({ headers: { host: 'manna-git-x-team.vercel.app', origin: o } });
  for (const o of ['https://themannaapp.vercel.app', 'https://themannaapp.github.io', 'https://manna-git-x-team.vercel.app', 'http://localhost:5173', undefined]) assert.ok(mannaOrigin(req(o)), String(o));
  for (const o of ['https://manna-evil.vercel.app', 'https://mannaapp.vercel.app', 'https://evil.example', 'http://themannaapp.vercel.app', 'null']) assert.ok(!mannaOrigin(req(o)), o);
  const r = await call(ai, { method: 'POST', headers: { origin: 'https://manna-evil.vercel.app' }, body: { prompt: 'hi' } }); assert.equal(r.code, 403);
});
await t('rate limits are counted in the database, and in memory until its table exists', async () => {
  const { overRate, supaEnv } = await import('../api/_supa.js');
  const env = supaEnv();
  assert.equal(await overRate(env, 'test', '1.2.3.4', 2, 60), false);
  assert.equal(await overRate(env, 'test', '1.2.3.4', 2, 60), false);
  assert.equal(await overRate(env, 'test', '1.2.3.4', 2, 60), true);
  assert.ok([...rateDb.keys()].every(k => !k.includes('1.2.3.4')));   // the address is hashed
  rateGone = true;
  assert.equal(await overRate(env, 'test2', '5.6.7.8', 1, 60), false);
  assert.equal(await overRate(env, 'test2', '5.6.7.8', 1, 60), true);
  rateGone = false;
});
await t('sign-up goes through Supabase, which emails a confirmation link', async () => {
  const r = await call(account, { method: 'POST', body: { email: 'new@x.com', password: 'longenough' } });
  assert.equal(r.code, 410); assert.equal(r.j.code, 'signup');
});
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
