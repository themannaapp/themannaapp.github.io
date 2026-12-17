import crypto from 'node:crypto';
// Shared Supabase helpers for the server functions. Files starting with _ are not
// routes, so this is never reachable from the web on its own.
//
// Reads the names Vercel's Supabase integration sets, or the ones you add by hand.

// Lets the copy of Manna on GitHub Pages (fimstqrs.github.io) call these functions.
// Returns true when the request was a preflight check that has now been answered.
const PAGES_ORIGIN = /^https:\/\/(fimstqrs|themannaapp)\.github\.io$/i; // the GitHub Pages copy moved to themannaapp.github.io
export function cors(req, res) {
  const o = req.headers.origin || '';
  // Always vary by Origin, so a cached reply made for one site is never handed to another (that hid Sign in on GitHub Pages)
  res.setHeader('Vary', 'Origin');
  if (PAGES_ORIGIN.test(o)) {
    res.setHeader('Access-Control-Allow-Origin', o);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') { res.status(204).end(); return true; }
  return false;
}

// Manna's own sites. Only these may call the server functions from a browser.
// Each deployment (including a preview) may call itself; nothing else on vercel.app may.
const HOSTS = new Set(['themannaapp.vercel.app', 'manna-beta-five.vercel.app', 'themannaapp.github.io', 'fimstqrs.github.io', 'localhost', '127.0.0.1']);
export function mannaOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;   // same-origin requests from some browsers omit it
  try {
    const u = new URL(o), h = u.hostname;
    if (h === String(req.headers.host || '').split(':')[0]) return true;
    if (h === 'localhost' || h === '127.0.0.1') return u.protocol === 'http:' || u.protocol === 'https:';
    return u.protocol === 'https:' && HOSTS.has(h);
  } catch { return false; }
}

// Rate limits that last across server restarts and are shared by every server instance.
// They are counted in the database (supabase/v234-ratelimit.sql). Until that file has been run,
// or if the database can't be reached quickly, each instance counts in memory instead, as before.
// Network addresses are hashed first, so the database never stores one.
let RATE_DB = null;   // null: not tried yet; false: the table isn't there, so use memory
const RATE_MEM = new Map();
export async function overRate(env, bucket, who, max, windowSec) {
  const key = bucket + ':' + crypto.createHash('sha256').update(String(who || 'unknown')).digest('base64url').slice(0, 22);
  if (env.ready && RATE_DB !== false) {
    try {
      const ok = await rpc(env, 'rate_hit', { p_key: key, p_window: windowSec, p_max: max }, 2500);
      RATE_DB = true;
      if (typeof ok === 'boolean') return !ok;
    } catch (e) { if (e.status === 404) RATE_DB = false; }
  }
  const w = Math.floor(Date.now() / 1000 / windowSec), k = key + '|' + w;
  const n = (RATE_MEM.get(k) || 0) + 1;
  if (RATE_MEM.size > 5000) RATE_MEM.clear();
  RATE_MEM.set(k, n);
  return n > max;
}

export function supaEnv() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '';
  return { url, anon, service, ready: !!(url && anon && service) };
}

// Older keys are JWTs and also go in Authorization; newer sb_ keys go in apikey only.
function keyHeaders(key, bearer) {
  const h = { apikey: key };
  if (bearer) h.authorization = 'Bearer ' + bearer;
  else if (key.startsWith('eyJ')) h.authorization = 'Bearer ' + key;
  return h;
}

export function bearer(req) {
  const a = String(req.headers.authorization || '');
  return a.startsWith('Bearer ') ? a.slice(7).trim() : '';
}

// Who is this token? Returns { id, email } or null.
export async function getUser(env, token) {
  if (!token || !env.ready) return null;
  const r = await fetch(env.url + '/auth/v1/user', { headers: keyHeaders(env.anon, token), signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  // app_metadata can only be set with the server key, so a person can't give themselves a Pro week (1.1.37)
  return u && u.id ? { id: u.id, email: u.email || '', created: u.created_at || '', app: (u.app_metadata && typeof u.app_metadata === 'object') ? u.app_metadata : {} } : null;
}

// 1.1.37: read or change one account's app_metadata with the server key (Supabase admin API). Returns the new metadata or null.
export async function adminUser(env, id) {
  if (!env.ready || !id) return null;
  const r = await fetch(env.url + '/auth/v1/admin/users/' + encodeURIComponent(id), { headers: keyHeaders(env.service), signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}
export async function setAppMeta(env, id, patch) {
  const u = await adminUser(env, id);
  if (!u) return null;
  const app_metadata = { ...(u.app_metadata || {}), ...patch };
  const r = await fetch(env.url + '/auth/v1/admin/users/' + encodeURIComponent(id), {
    method: 'PUT', headers: { ...keyHeaders(env.service), 'content-type': 'application/json' },
    body: JSON.stringify({ app_metadata }), signal: AbortSignal.timeout(8000),
  });
  return r.ok ? app_metadata : null;
}
// The account id for a Manna username (or '').
export async function idOfUsername(env, name) {
  const n = String(name || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '').slice(0, 20);
  if (!env.ready || !n) return '';
  const r = await fetch(env.url + '/rest/v1/handles?select=id&username=eq.' + encodeURIComponent(n), { headers: keyHeaders(env.service), signal: AbortSignal.timeout(5000) });
  if (!r.ok) return '';
  const j = await r.json().catch(() => []);
  return (Array.isArray(j) && j[0] && j[0].id) || '';
}

// Call a database function with the server's key.
export async function rpc(env, name, args, timeout = 8000) {
  const r = await fetch(env.url + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { ...keyHeaders(env.service), 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw Object.assign(new Error('rpc ' + name + ' ' + r.status), { status: r.status });
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export async function deleteUser(env, id) {
  const r = await fetch(env.url + '/auth/v1/admin/users/' + encodeURIComponent(id), {
    method: 'DELETE', headers: keyHeaders(env.service), signal: AbortSignal.timeout(8000),
  });
  return r.ok;
}

// A person's Manna username (or ''), looked up with the server key.
export async function usernameOf(env, id) {
  if (!env.ready || !id) return '';
  const r = await fetch(env.url + '/rest/v1/handles?select=username&id=eq.' + encodeURIComponent(id), {
    headers: keyHeaders(env.service), signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) return '';
  const j = await r.json().catch(() => []);
  return (Array.isArray(j) && j[0] && j[0].username) || '';
}

// Read rows from a table with the server key: path is the PostgREST query, e.g. 'subscriptions?user_id=eq.<id>&select=*'.
export async function restGet(env, path) {
  const r = await fetch(env.url + '/rest/v1/' + path, { headers: keyHeaders(env.service), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Object.assign(new Error('rest get ' + r.status), { status: r.status });
  return r.json();
}

// Insert or update one row by its key column(s), with the server key.
export async function restUpsert(env, table, row, onConflict) {
  const r = await fetch(env.url + '/rest/v1/' + table + (onConflict ? '?on_conflict=' + onConflict : ''), {
    method: 'POST',
    headers: { ...keyHeaders(env.service), 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(row), signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw Object.assign(new Error('rest upsert ' + table + ' ' + r.status + ' ' + (await r.text().catch(() => ''))), { status: r.status });
}
