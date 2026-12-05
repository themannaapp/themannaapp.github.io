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
