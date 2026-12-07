// Shared Stripe helpers for the server functions. Files starting with _ are not routes.
// No Stripe package: Manna calls Stripe's REST API with fetch and checks webhook signatures itself,
// so there is nothing to install and nothing that can break on a package update.
//
// Set these in Vercel > Project > Settings > Environment Variables (Production):
//   STRIPE_SECRET_KEY       sk_live_... or a restricted rk_live_... (sk_test_/rk_test_ while testing)
//   STRIPE_WEBHOOK_SECRET   whsec_...  (from the webhook endpoint you add in Stripe)
//   STRIPE_PRICE_MONTH      price_...  (the monthly Manna Pro price)
//   STRIPE_PRICE_YEAR       price_...  (the yearly Manna Pro price)
//   STRIPE_PRICE_LIFETIME   price_...  (optional: the one-time Lifetime Pro price; Lifetime is offered only when this is set)
import crypto from 'node:crypto';
import { supaEnv } from './_supa.js';

export function stripeEnv() {
  const key = process.env.STRIPE_SECRET_KEY || '';
  const hook = process.env.STRIPE_WEBHOOK_SECRET || '';
  const month = process.env.STRIPE_PRICE_MONTH || '', year = process.env.STRIPE_PRICE_YEAR || '', lifetime = process.env.STRIPE_PRICE_LIFETIME || '';
  return { key, hook, prices: { month, year, lifetime }, ready: !!(key && hook && month && year && supaEnv().ready), live: /^[sr]k_live_/.test(key) };
}

// Stripe takes form-encoded bodies with nested keys: a[b][0]=c
function form(obj, pre = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = pre ? `${pre}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((x, i) => typeof x === 'object' ? form(x, `${key}[${i}]`, out) : out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(x)}`));
    else if (typeof v === 'object') form(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return out;
}

export async function stripe(env, method, path, body, idem) {
  const h = { authorization: 'Bearer ' + env.key };
  let data;
  if (body) { h['content-type'] = 'application/x-www-form-urlencoded'; data = form(body).join('&'); }
  if (idem) h['idempotency-key'] = idem;   // a retried request never makes a second checkout or charge
  const r = await fetch('https://api.stripe.com/v1/' + path, { method, headers: h, body: data, signal: AbortSignal.timeout(12000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error('stripe ' + path + ' ' + r.status + ': ' + (j.error && j.error.message || '')), { status: r.status, stripe: j.error });
  return j;
}

// Stripe-Signature: t=timestamp,v1=hex[,v1=hex]. The signed payload is `${t}.${raw body}`.
// Rejects anything older than 5 minutes so a captured request can't be replayed later.
export function verifySignature(raw, header, secret, tolerance = 300) {
  if (!header || !secret) return false;
  const parts = String(header).split(',').map(s => s.trim().split('='));
  const t = parts.find(p => p[0] === 't')?.[1];
  const sigs = parts.filter(p => p[0] === 'v1').map(p => p[1]);
  if (!t || !sigs.length) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(t)) > tolerance) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${raw}`, 'utf8').digest('hex');
  const e = Buffer.from(expected, 'hex');
  return sigs.some(s => { try { const b = Buffer.from(s, 'hex'); return b.length === e.length && crypto.timingSafeEqual(b, e); } catch { return false; } });
}

// Subscription states that count as Pro. past_due keeps Pro while Stripe retries a failed card
// (Stripe then moves it to canceled or unpaid, which end Pro).
export const PRO_STATES = new Set(['active', 'trialing', 'past_due']);

// The end of the period that has been paid for. Newer Stripe API versions keep it on the items.
export function periodEnd(sub) {
  const top = sub && sub.current_period_end;
  const item = sub && sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].current_period_end;
  return Number(top || item || 0);
}
