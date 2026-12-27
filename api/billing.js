// Manna Pro billing for a signed-in person (Authorization: Bearer <their sign-in token>).
//   GET  /api/billing                            -> { ok, enabled, pro, status, plan, renews, cancelAtEnd, manage }
//   POST /api/billing { action: 'checkout', plan: 'month'|'year'|'lifetime' } -> { ok, url }  (Stripe Checkout; lifetime is a one-time payment)
//   POST /api/billing { action: 'portal' }       -> { ok, url }  (Stripe's page to cancel, change card, see invoices)
import { supaEnv, bearer, getUser, cors, restUpsert, overRate } from './_supa.js';
import { stripeEnv, stripe } from './_stripe.js';
import { subOf, rowIsPro, syncSub, recheckCustomer, recheckSub } from './_billing.js';

// Where people may be sent back to after paying: only Manna's own sites.
const HOMES = [/^https:\/\/(themannaapp|manna-beta-five)\.vercel\.app$/i, /^https:\/\/(themannaapp|fimstqrs)\.github\.io$/i, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i];
const DEFAULT_HOME = 'https://themannaapp.vercel.app';
function homeOf(req) {
  const o = String(req.headers.origin || '');
  if (HOMES.some(r => r.test(o))) return o + (/github\.io$/i.test(o) ? '/' : '/');
  const h = req.headers.host ? 'https://' + req.headers.host : '';
  return (HOMES.some(r => r.test(h)) ? h : DEFAULT_HOME) + '/';
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader('cache-control', 'no-store');
  const env = supaEnv(), senv = stripeEnv();
  if (!senv.ready) return res.status(200).json({ ok: true, enabled: false });
  const user = await getUser(env, bearer(req)).catch(() => null);
  if (!user) return res.status(401).json({ ok: false, code: 'login', enabled: true });

  if (req.method === 'GET') {
    let row = await subOf(env, user.id);
    // just back from checkout and the webhook hasn't landed yet? ask Stripe directly once
    if (req.query && req.query.fresh && row && !rowIsPro(row)) {
      if (row.subscription_id) await syncSub(env, senv, row.subscription_id, user.id).catch(() => {});
      row = await subOf(env, user.id);
      if (!rowIsPro(row) && row && row.customer_id) { await recheckCustomer(env, senv, user.id, row.customer_id).catch(e => console.error('billing recheck', e.message)); row = await subOf(env, user.id); }
    }
    // monthly/yearly Pro: re-check with Stripe now and then (at most once an hour, or when asked), so a cancellation
    // or refund whose webhook was missed still ends Pro
    else if (row && !row.lifetime && rowIsPro(row) && row.subscription_id && ((req.query && req.query.fresh) || !row.updated_at || Date.now() - new Date(row.updated_at).getTime() > 3600e3)) {
      await recheckSub(env, senv, row).catch(e => console.error('billing recheck sub', e.message));
      row = await subOf(env, user.id);
    }
    return res.status(200).json({
      ok: true, enabled: true, live: senv.live, pro: rowIsPro(row), lifetime: !!(row && row.lifetime), lifetimeOffered: !!senv.prices.lifetime,
      status: row ? row.status : 'none', plan: row && row.lifetime ? 'lifetime' : row ? row.plan : null,
      renews: row && row.current_period_end, cancelAtEnd: !!(row && row.cancel_at_period_end), manage: !!(row && row.customer_id),
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, code: 'method' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const action = body && body.action, home = homeOf(req);
  let row = await subOf(env, user.id);

  try {
    // A row saved while Stripe was in test mode points at a customer the live account doesn't have
    // (Stripe's test and live data are separate). Forget it, so this person can buy for real.
    if (row && row.customer_id) {
      const gone = await stripe(senv, 'GET', 'customers/' + encodeURIComponent(row.customer_id))
        .then(c => !!(c && c.deleted), e => e.status === 404 || /No such customer/i.test(e.message));
      if (gone) {
        const blank = { customer_id: null, subscription_id: null, status: 'none', price_id: null, plan: null, current_period_end: null, cancel_at_period_end: false, lifetime: false, lifetime_at: null, lifetime_pi: null };
        await restUpsert(env, 'subscriptions', { user_id: user.id, ...blank, updated_at: new Date().toISOString() }, 'user_id');
        row = { ...row, ...blank };
      }
    }
    const wantLifetime = action === 'checkout' && body.plan === 'lifetime';
    if (wantLifetime && row && row.lifetime) return res.status(400).json({ ok: false, code: 'already' });
    if (action === 'portal' || (action === 'checkout' && !wantLifetime && rowIsPro(row))) {   // already Pro: manage it instead of paying twice
      if (!row || !row.customer_id) return res.status(400).json({ ok: false, code: 'nocustomer' });
      const p = await stripe(senv, 'POST', 'billing_portal/sessions', { customer: row.customer_id, return_url: home + '#settings' });
      return res.status(200).json({ ok: true, url: p.url, portal: true });
    }
    if (action !== 'checkout') return res.status(400).json({ ok: false, code: 'action' });
    const plan = body.plan === 'month' ? 'month' : body.plan === 'year' ? 'year' : body.plan === 'lifetime' ? 'lifetime' : null;
    if (!plan || !senv.prices[plan]) return res.status(400).json({ ok: false, code: 'plan' });
    if (await overRate(env, 'checkout', user.id, 6, 60)) return res.status(429).json({ ok: false, code: 'rate_limited' });

    // one Stripe customer per Manna account, made once and remembered
    let customer = row && row.customer_id;
    if (!customer) {
      const c = await stripe(senv, 'POST', 'customers', { email: user.email || undefined, metadata: { user_id: user.id } }, 'cust-' + user.id);
      customer = c.id;
      await restUpsert(env, 'subscriptions', { user_id: user.id, customer_id: customer, status: (row && row.status) || 'none', updated_at: new Date().toISOString() }, 'user_id');
    }
    // Stripe turns on Managed Payments by default, which refuses products without a tax code.
    // Off unless STRIPE_MANAGED_PAYMENTS=true (set that only after giving each product a tax code in Stripe).
    const managed_payments = { enabled: process.env.STRIPE_MANAGED_PAYMENTS === 'true' ? 'true' : 'false' };
    const s = await stripe(senv, 'POST', 'checkout/sessions', plan === 'lifetime' ? {
      mode: 'payment',
      customer,
      client_reference_id: user.id,
      line_items: [{ price: senv.prices.lifetime, quantity: 1 }],
      payment_intent_data: { metadata: { user_id: user.id, plan: 'lifetime' } },
      metadata: { user_id: user.id, plan: 'lifetime' },
      invoice_creation: { enabled: 'true' },   // a receipt they can find later in Manage subscription
      allow_promotion_codes: 'true',
      billing_address_collection: 'auto',
      success_url: home + '#pro-success',
      cancel_url: home + '#pro-cancel',
      managed_payments,
    } : {
      mode: 'subscription',
      customer,
      client_reference_id: user.id,
      line_items: [{ price: senv.prices[plan], quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id } },
      // the renewal terms again, right above Stripe's own pay button (California's automatic renewal law)
      ...(managed_payments.enabled === 'true' ? {} : { custom_text: { submit: { message: 'This plan renews by itself every ' + plan + ' at the price shown, plus any tax, until you cancel. Cancel anytime in Manna: Settings, You, Manna Pro, Manage subscription.' } } }),
      metadata: { user_id: user.id },
      allow_promotion_codes: 'true',
      billing_address_collection: 'auto',
      success_url: home + '#pro-success',
      cancel_url: home + '#pro-cancel',
      managed_payments,
    }, 'co2-' + user.id + '-' + plan + '-' + Math.floor(Date.now() / 60000));   // a double tap within a minute reuses the same checkout
    return res.status(200).json({ ok: true, url: s.url });
  } catch (e) {
    console.error('billing', action, e.status || '', e.message);
    return res.status(502).json({ ok: false, code: 'stripe' });
  }
}
