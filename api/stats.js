// Private usage counts. The app sends a short list of pages that were opened, like
// ["open", "view:today", "view:eat"]. We only add 1 to each day's total for that name.
// Nothing about the person is stored: no account, no IP address, no cookies.
import { supaEnv, rpc, cors, overRate } from './_supa.js';

const OK = /^(open|install|view:[a-z]{2,20}|act:[a-z0-9_]{2,24})$/;

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  const items = Array.isArray(b.items) ? [...new Set(b.items.map(String).filter((x) => OK.test(x)))].slice(0, 30) : [];
  const env = supaEnv();
  if (!items.length || !env.ready) return res.status(204).end();
  // A flood of made-up labels must not fill the database.
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (await overRate(env, 'stats', ip, 240, 3600)) return res.status(204).end();
  try { await rpc(env, 'usage_bump', { p_items: items }); } catch (e) { /* counts are best-effort */ }
  return res.status(204).end();
}
