// Manna Pro billing state, shared by /api/billing, /api/stripe-webhook and /api/ai. Not a route.
import { restGet, restUpsert } from './_supa.js';
import { stripe, PRO_STATES, periodEnd } from './_stripe.js';

// The saved subscription row for a person, or null.
export async function subOf(env, userId) {
  if (!env.ready || !userId) return null;
  const rows = await restGet(env, 'subscriptions?select=*&user_id=eq.' + encodeURIComponent(userId)).catch(() => []);
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

// Is this row a paid-up Pro subscription right now?
export function rowIsPro(row) {
  if (row && row.lifetime) return true;   // Lifetime Pro: paid once, never expires
  if (!row || !PRO_STATES.has(row.status)) return false;
  if (!row.current_period_end) return row.status === 'active' || row.status === 'trialing';
  return new Date(row.current_period_end).getTime() > Date.now() - 3 * 86400e3;   // 3 days of grace for a renewal that's still processing
}

// Copy one subscription from Stripe into the table. Always re-reads it from Stripe, so events that
// arrive late or out of order can never leave an old status behind.
export async function syncSub(env, senv, subId, userHint) {
  const sub = await stripe(senv, 'GET', 'subscriptions/' + encodeURIComponent(subId));
  let userId = (sub.metadata && sub.metadata.user_id) || userHint || '';
  if (!userId) {   // fall back to whoever this Stripe customer belongs to
    const rows = await restGet(env, 'subscriptions?select=user_id&customer_id=eq.' + encodeURIComponent(sub.customer)).catch(() => []);
    userId = rows[0] && rows[0].user_id;
  }
  if (!userId) throw Object.assign(new Error('no user for subscription ' + subId), { code: 'nouser' });
  // A late event about an old, ended subscription must never overwrite a newer live one
  const cur = await subOf(env, userId);
  if (cur && cur.subscription_id && cur.subscription_id !== sub.id && PRO_STATES.has(cur.status) && !PRO_STATES.has(sub.status)) return { userId, status: cur.status, skipped: true };
  const priceId = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price && sub.items.data[0].price.id || null;
  const end = periodEnd(sub);
  await restUpsert(env, 'subscriptions', {
    user_id: userId,
    customer_id: sub.customer,
    subscription_id: sub.id,
    status: sub.status,
    price_id: priceId,
    plan: priceId && priceId === senv.prices.year ? 'year' : priceId && priceId === senv.prices.month ? 'month' : null,
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
    cancel_at_period_end: !!sub.cancel_at_period_end,
    updated_at: new Date().toISOString(),
  }, 'user_id');
  return { userId, status: sub.status };
}

// Lifetime Pro: a one-time Checkout payment. Saved on the same row in its own columns, so subscription
// updates (which never send these columns) can't undo it. A live subscription is cancelled, so nobody pays twice.
export async function grantLifetime(env, senv, session) {
  const userId = session.client_reference_id || (session.metadata && session.metadata.user_id);
  if (!userId) throw Object.assign(new Error('no user for lifetime checkout ' + session.id), { code: 'nouser' });
  const cur = await subOf(env, userId);
  await restUpsert(env, 'subscriptions', {
    user_id: userId,
    customer_id: session.customer || (cur && cur.customer_id) || null,
    status: (cur && cur.status) || 'none',
    lifetime: true,
    lifetime_at: new Date().toISOString(),
    lifetime_pi: session.payment_intent || null,
    updated_at: new Date().toISOString(),
  }, 'user_id');
  if (cur && cur.subscription_id && PRO_STATES.has(cur.status)) {
    try { await stripe(senv, 'DELETE', 'subscriptions/' + encodeURIComponent(cur.subscription_id)); }
    catch (e) { if (e.status !== 404) console.error('lifetime: cancel old subscription', cur.subscription_id, e.message); }
  }
  return { userId };
}

// A fully refunded Lifetime payment ends Lifetime Pro.
export async function revokeLifetime(env, charge) {
  if (!charge || !charge.refunded || !charge.payment_intent) return null;
  const rows = await restGet(env, 'subscriptions?select=user_id&lifetime_pi=eq.' + encodeURIComponent(charge.payment_intent)).catch(() => []);
  const userId = rows[0] && rows[0].user_id;
  if (!userId) return null;
  await restUpsert(env, 'subscriptions', { user_id: userId, lifetime: false, updated_at: new Date().toISOString() }, 'user_id');
  return { userId };
}

// A refund ends Pro on every plan, straight away. Lifetime loses its flag. A monthly or yearly plan is
// cancelled in Stripe now (not at the end of the period), so the person doesn't keep a month they got back.
export async function refundEndsPro(env, senv, charge) {
  if (!charge || !charge.refunded) return null;   // partial refunds keep Pro
  const life = await revokeLifetime(env, charge);
  if (life) return life;
  let subId = null, userId = null;
  if (charge.invoice) {   // older Stripe API versions say which invoice the charge paid
    const inv = await stripe(senv, 'GET', 'invoices/' + encodeURIComponent(charge.invoice)).catch(() => null);
    subId = inv && (inv.subscription || (inv.parent && inv.parent.subscription_details && inv.parent.subscription_details.subscription)) || null;
  }
  if (charge.customer) {   // otherwise: the subscription saved for this customer
    const rows = await restGet(env, 'subscriptions?select=user_id,subscription_id&customer_id=eq.' + encodeURIComponent(charge.customer)).catch(() => []);
    if (rows[0]) { userId = rows[0].user_id; subId = subId || rows[0].subscription_id; }
  }
  if (!subId) return null;
  return endSubNow(env, senv, subId, userId);
}

// Cancel a subscription immediately and copy the result into the table.
export async function endSubNow(env, senv, subId, userId) {
  try { await stripe(senv, 'DELETE', 'subscriptions/' + encodeURIComponent(subId)); }
  catch (e) { console.error('refund: cancel subscription', subId, e.status || '', e.message); }   // already cancelled is fine
  const r = await syncSub(env, senv, subId, userId);
  if (r && PRO_STATES.has(r.status) && !r.skipped) throw Object.assign(new Error('subscription still ' + r.status + ' after refund'), { code: 'stillpro' });
  return r;
}

// Re-check a monthly/yearly Pro with Stripe: picks up a cancellation, or a refund whose webhook was missed.
// Reading charges needs Read on Charges for a restricted key; without it only the subscription is re-read.
export async function recheckSub(env, senv, row) {
  if (!row || !row.subscription_id) return null;
  if (row.customer_id) {
    const ch = await stripe(senv, 'GET', 'charges?customer=' + encodeURIComponent(row.customer_id) + '&limit=5').catch(() => null);
    const last = ch && Array.isArray(ch.data) ? ch.data.find(c => c.paid && c.payment_intent !== row.lifetime_pi) : null;   // newest first
    if (last && last.refunded) return endSubNow(env, senv, row.subscription_id, row.user_id);
  }
  return syncSub(env, senv, row.subscription_id, row.user_id);
}

// Ask Stripe directly what this customer has paid for, without waiting on a webhook. Used when the app
// comes back from checkout ("refresh to get Pro"), so Pro still switches on if a webhook is late or failing.
export async function recheckCustomer(env, senv, userId, customerId) {
  if (!customerId) return null;
  const q = encodeURIComponent(customerId);
  const subs = await stripe(senv, 'GET', 'subscriptions?customer=' + q + '&status=all&limit=5').catch(() => null);
  const live = subs && Array.isArray(subs.data) ? subs.data.find(s => PRO_STATES.has(s.status)) : null;
  if (live) await syncSub(env, senv, live.id, userId);
  const sessions = await stripe(senv, 'GET', 'checkout/sessions?customer=' + q + '&limit=10').catch(() => null);
  const life = sessions && Array.isArray(sessions.data) ? sessions.data.find(c => c.mode === 'payment' && c.payment_status === 'paid' && c.metadata && c.metadata.plan === 'lifetime' && (c.client_reference_id || c.metadata.user_id) === userId) : null;
  if (life) await grantLifetime(env, senv, life);
  return { sub: !!live, lifetime: !!life };
}
