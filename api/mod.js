// Moderation for reports in Friends. Only people whose email is in the ADMIN_EMAILS setting
// (comma separated, in Vercel) can use it. Everyone else gets "not allowed".
import { cors, supaEnv, bearer, getUser, rpc } from './_supa.js';

function admins() { return String(process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean); }

export default async function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const env = supaEnv();
  const user = await getUser(env, bearer(req)).catch(() => null);
  if (!user) return res.status(401).json({ ok: false, error: 'signin' });
  const ok = admins().includes(String(user.email || '').toLowerCase());
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  if (b.action === 'check') return res.status(200).json({ ok: true, admin: ok });
  if (!ok) return res.status(403).json({ ok: false, error: 'not_allowed' });
  try {
    if (b.action === 'list') return res.status(200).json({ ok: true, reports: (await rpc(env, 'mod_reports', {})) || [] });
    if (b.action === 'handled') { await rpc(env, 'mod_handled', { p_id: Number(b.id) || 0, p_handled: b.handled !== false }); return res.status(200).json({ ok: true }); }
    if (b.action === 'remove') { const r = await rpc(env, 'mod_remove', { p_username: String(b.username || '') }); return res.status(200).json(r || { ok: true }); }
  } catch (e) {
    return res.status(200).json({ ok: false, error: e.status === 404 ? 'sql' : 'server' });
  }
  return res.status(400).json({ ok: false, error: 'action' });
}
