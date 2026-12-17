// 1.1.37: free Pro weeks for a signed-in person (Authorization: Bearer <their sign-in token>). Nothing here charges anyone.
//   GET  /api/perks                                   -> { ok, proUntil, trialUsed, refBy, refCount }
//   POST /api/perks { action: 'trial' }               -> { ok, proUntil }   one free Pro week, once per account
//   POST /api/perks { action: 'referral', code: 'u' } -> { ok, proUntil }   a new account names who invited them; both get a week
import { supaEnv, bearer, getUser, cors, mannaOrigin, overRate, usernameOf, adminUser, setAppMeta, idOfUsername } from './_supa.js';
import { subOf, rowIsPro } from './_billing.js';
import { proUntil, plusWeek, MAX_REF_WEEKS, NEW_ACCOUNT_MS } from './_perks.js';

function view(app) {
  const t = proUntil(app);
  return { proUntil: t > Date.now() ? new Date(t).toISOString() : null, trialUsed: !!(app && app.trial_used), refBy: (app && app.ref_by) || null, refCount: +(app && app.ref_count) || 0 };
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader('cache-control', 'no-store');
  const env = supaEnv();
  if (!env.ready) return res.status(503).json({ ok: false, code: 'off' });
  const user = await getUser(env, bearer(req)).catch(() => null);
  if (!user) return res.status(401).json({ ok: false, code: 'login' });
  if (req.method === 'GET') return res.status(200).json({ ok: true, ...view(user.app) });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, code: 'method' });
  if (!mannaOrigin(req)) return res.status(403).json({ ok: false, code: 'origin' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  if (await overRate(env, 'perks', user.id, 10, 3600)) return res.status(429).json({ ok: false, code: 'rate_limited' });
  // read the account fresh with the server key, so two taps can't both use the trial
  const me = await adminUser(env, user.id);
  if (!me) return res.status(502).json({ ok: false, code: 'failed' });
  const app = me.app_metadata || {};
  const action = body && body.action;

  if (action === 'trial') {
    if (app.trial_used) return res.status(400).json({ ok: false, code: 'used', ...view(app) });
    const row = await subOf(env, user.id).catch(() => null);
    if (rowIsPro(row) || (row && row.lifetime)) return res.status(400).json({ ok: false, code: 'already', ...view(app) });
    const next = await setAppMeta(env, user.id, { trial_used: true, trial_at: new Date().toISOString(), pro_until: plusWeek(app) });
    if (!next) return res.status(502).json({ ok: false, code: 'failed' });
    return res.status(200).json({ ok: true, ...view(next) });
  }

  if (action === 'referral') {
    if (app.ref_by) return res.status(400).json({ ok: false, code: 'done', ...view(app) });
    const made = Date.parse(me.created_at || user.created || '');
    if (!isFinite(made) || Date.now() - made > NEW_ACCOUNT_MS) return res.status(400).json({ ok: false, code: 'old', ...view(app) });
    const code = String(body.code || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '').slice(0, 20);
    const by = code && await idOfUsername(env, code).catch(() => '');
    if (!by) return res.status(400).json({ ok: false, code: 'nobody' });
    if (by === user.id) return res.status(400).json({ ok: false, code: 'self' });
    const mine = await usernameOf(env, user.id).catch(() => '');
    const next = await setAppMeta(env, user.id, { ref_by: code, ref_at: new Date().toISOString(), pro_until: plusWeek(app) });
    if (!next) return res.status(502).json({ ok: false, code: 'failed' });
    // the inviter gets a week too, up to MAX_REF_WEEKS in all
    const them = await adminUser(env, by).catch(() => null);
    if (them) {
      const ta = them.app_metadata || {}, n = (+ta.ref_count || 0) + 1;
      await setAppMeta(env, by, n <= MAX_REF_WEEKS ? { ref_count: n, pro_until: plusWeek(ta), ref_last: mine || null } : { ref_count: n }).catch(e => console.error('perks inviter', e.message));
    }
    return res.status(200).json({ ok: true, ...view(next) });
  }
  return res.status(400).json({ ok: false, code: 'action' });
}
