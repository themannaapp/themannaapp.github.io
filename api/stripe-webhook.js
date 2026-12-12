// POST /api/stripe-webhook: Stripe tells Manna about payments, renewals, cancellations and failed cards.
// In Stripe > Developers > Webhooks, add https://themannaapp.vercel.app/api/stripe-webhook with these events:
//   checkout.session.completed, customer.subscription.created, customer.subscription.updated,
//   customer.subscription.deleted, invoice.paid, invoice.payment_failed,
//   checkout.session.async_payment_succeeded (Lifetime), charge.refunded (a refund ends Pro on any plan)
// then put its signing secret in Vercel as STRIPE_WEBHOOK_SECRET.
import { supaEnv, restGet, restUpsert } from './_supa.js';
import { stripeEnv, verifySignature, stripe } from './_stripe.js';
import { syncSub, grantLifetime, refundEndsPro } from './_billing.js';

// The signature is over the exact bytes Stripe sent, so the body must not be parsed first.
export const config = { api: { bodyParser: false } };

const HANDLED = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'charge.refunded',
  'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed']);

async function rawBody(req) {
  // Read the stream itself. On Vercel, touching req.body parses (and uses up) the body, so it is never read first.
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const env = supaEnv(), senv = stripeEnv();
  if (!senv.ready) return res.status(503).json({ ok: false, code: 'nobilling' });

  const raw = await rawBody(req).catch(() => '');
  if (!verifySignature(raw, req.headers['stripe-signature'], senv.hook)) { console.error('stripe webhook: bad signature (is STRIPE_WEBHOOK_SECRET the signing secret of this endpoint, in the same mode?)', raw.length, 'bytes'); return res.status(400).json({ ok: false, code: 'signature' }); }
  let ev;
  try { ev = JSON.parse(raw); } catch { return res.status(400).json({ ok: false, code: 'json' }); }

  // Already handled this exact event (Stripe retries until it gets a 2xx)? Say yes and stop.
  // Stripe's newer event destinations can send "thin" events: the type has a v1. prefix and there is no
  // data.object, only a link to it (related_object). Fetch the object, so both payload styles work the same.
  const type = String(ev.type || '').replace(/^v1\./, '');
  // Events Manna doesn't use (like the test ping Stripe sends to a new event destination, whose link points
  // at a v2 object) are acknowledged straight away, so Stripe doesn't keep retrying them or mark the endpoint as failing.
  if (!HANDLED.has(type)) return res.status(200).json({ ok: true, ignored: true });
  let o = ev.data && ev.data.object;
  if (!o && ev.related_object && ev.related_object.url) {
    o = await stripe(senv, 'GET', String(ev.related_object.url).replace(/^\/?v1\//, '')).catch(e => { console.error('stripe webhook: fetch', ev.related_object.url, e.message); return null; });
    if (!o) return res.status(500).json({ ok: false, code: 'fetch' });   // Stripe retries later
  }
  o = o || {};

  // Only checkouts are skipped when seen before. Everything else re-reads Stripe and is safe to repeat,
  // so a resent event always takes effect.
  const seen = type.startsWith('checkout.') ? await restGet(env, 'stripe_events?select=id&id=eq.' + encodeURIComponent(ev.id)).catch(() => []) : [];
  if (Array.isArray(seen) && seen.length) return res.status(200).json({ ok: true, duplicate: true });

  console.log('stripe webhook', type, ev.id, o.id || '', o.status || '', o.mode || '', o.payment_status || '');
  try {
    switch (type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        if (o.mode === 'subscription' && o.subscription) await syncSub(env, senv, o.subscription, o.client_reference_id || (o.metadata && o.metadata.user_id));
        // Lifetime: only once the money has actually arrived (a bank payment can complete later, as async_payment_succeeded)
        else if (o.mode === 'payment' && o.metadata && o.metadata.plan === 'lifetime' && o.payment_status === 'paid') await grantLifetime(env, senv, o);
        break;
      case 'charge.refunded':   // a full refund ends Pro now, on every plan
        await refundEndsPro(env, senv, o);
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await syncSub(env, senv, o.id, o.metadata && o.metadata.user_id);
        break;
      case 'invoice.paid':
      case 'invoice.payment_failed': {
        const subId = o.subscription || (o.parent && o.parent.subscription_details && o.parent.subscription_details.subscription);
        if (subId) await syncSub(env, senv, subId);
        break;
      }
      default: break;   // other events are acknowledged and ignored
    }
  } catch (e) {
    // A user we can't match yet (the checkout event may still be on its way): 500 so Stripe retries later.
    console.error('stripe webhook', ev.type, ev.id, e.code || e.status || '', e.message);
    return res.status(500).json({ ok: false });
  }
  await restUpsert(env, 'stripe_events', { id: ev.id, type }, 'id').catch(e => console.error('stripe event log', e.message));
  return res.status(200).json({ ok: true });
}
