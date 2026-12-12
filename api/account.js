// POST /api/account: no longer makes accounts (Version 234). New accounts are made with Supabase's own
// sign-up, which emails a link to confirm the address. Older copies of the app fall back to that
// sign-up when this answers 'signup', so they keep working.
// DELETE /api/account with the person's sign-in token: permanently deletes their
// account and, through the database's cascade, their saved data and AI usage.
import { supaEnv, bearer, getUser, deleteUser, cors } from './_supa.js';
import { stripeEnv, stripe, PRO_STATES } from './_stripe.js';
import { subOf } from './_billing.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader('cache-control', 'no-store');
  const env = supaEnv();
  if (req.method === 'POST') return res.status(410).json({ ok: false, code: 'signup' });
  if (req.method !== 'DELETE') return res.status(405).json({ ok: false, code: 'method' });
  if (!env.ready) return res.status(503).json({ ok: false, code: 'noaccounts' });
  const user = await getUser(env, bearer(req)).catch(() => null);
  if (!user) return res.status(401).json({ ok: false, code: 'login' });
  // A paid Manna Pro subscription ends with the account, so nobody is charged for an account that's gone.
  // If Stripe can't be reached, the account is kept and the app says why, rather than leaving a live subscription behind.
  const senv = stripeEnv();
  if (senv.ready) {
    const row = await subOf(env, user.id);
    if (row && row.subscription_id && PRO_STATES.has(row.status)) {
      try { await stripe(senv, 'DELETE', 'subscriptions/' + encodeURIComponent(row.subscription_id)); }
      catch (e) { if (e.status !== 404) { console.error('account delete: cancel subscription', e.status || '', e.message); return res.status(502).json({ ok: false, code: 'billing' }); } }
    }
  }
  const ok = await deleteUser(env, user.id).catch(() => false);
  return ok ? res.status(200).json({ ok: true }) : res.status(502).json({ ok: false, code: 'failed' });
}
