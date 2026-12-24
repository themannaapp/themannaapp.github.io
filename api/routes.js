// Manna's running-route planner. The app sends where the person is (latitude and
// longitude) and how far they want to run. This function makes two loop routes of
// about that length on real foot paths from OpenStreetMap, through the free FOSSGIS
// foot-routing service, and sends back a short path, the path names, and the turn
// points for a map link.
//
// The person's place is used only for this request and is not saved. Finished
// routes stay in memory for a few minutes so the same request is not sent twice.

import { supaEnv, cors, mannaOrigin, overRate } from './_supa.js';

const ROUTER = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';
const ROUTE_PER_IP_DAY = 120;
const MIN_M = 300, MAX_M = 50000;        // 0.3 km to 50 km
const TRIES = 4;                         // route calls for one loop at most
const GOOD = 0.04;                       // stop when within 4% of the distance asked for
const KEEP_ERR = 0.25;                   // drop a loop that is more than 25% off the distance asked for
const CALL_TIMEOUT_MS = 4500;            // one router call
const REQUEST_BUDGET_MS = 8500;          // all router calls for one request
const CACHE_MS = 10 * 60 * 1000;
const CACHE_MAX = 300;
const CACHE = new Map();
const R_EARTH = 6371008.8;
const WIND = 1.35;                       // foot paths wind, so a loop is about a third longer than the straight-line one
const PACE_S_PER_M = 0.373;              // easy run, about 10 minutes a mile (6:12 a km)

// Loop shapes around the start. `via` are compass bearings (degrees) of the turn
// points; `coef` is the straight-line loop length for a radius of 1 metre.
const SHAPES = [
  { via: [120, 240], coef: 2 + Math.sqrt(3) },
  { via: [90, 180, 270], coef: 3 * Math.SQRT2 + 1 },
  { via: [60, 180, 300], coef: 2 + 2 * Math.sqrt(3) },
];

const rad = (d) => d * Math.PI / 180;

// The point you reach from lat/lon when you go `dist` metres along compass `bearing`.
function destPoint(lat, lon, bearing, dist) {
  const p1 = rad(lat), l1 = rad(lon), b = rad(bearing), a = dist / R_EARTH;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(a) + Math.cos(p1) * Math.sin(a) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(p1), Math.cos(a) - Math.sin(p1) * Math.sin(p2));
  const lat2 = p2 * 180 / Math.PI, lon2 = ((l2 * 180 / Math.PI + 540) % 360) - 180;
  return [Math.round(lat2 * 1e6) / 1e6, Math.round(lon2 * 1e6) / 1e6];
}

function haversine(a, b) {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}

// How far point p is from the straight line from a to b, in metres (flat map, fine for short hops).
function offLine(p, a, b) {
  const kx = 111320 * Math.cos(rad((a[0] + b[0]) / 2)), ky = 110540;
  const ax = a[1] * kx, ay = a[0] * ky, bx = b[1] * kx, by = b[0] * ky, px = p[1] * kx, py = p[0] * ky;
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Ramer-Douglas-Peucker: drop points that sit on the line between their neighbours.
function simplify(points, eps) {
  if (points.length <= 2) return points.slice();
  const keep = new Array(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop();
    let far = 0, at = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d = offLine(points[i], points[i0], points[i1]);
      if (d > far) { far = d; at = i; }
    }
    if (at > -1 && far > eps) { keep[at] = true; stack.push([i0, at], [at, i1]); }
  }
  return points.filter((_, i) => keep[i]);
}

// Ask the foot router for one loop through these points [lat, lon] (start and end are the same).
async function routeOnce(pts, ms) {
  const coords = pts.map((p) => p[1].toFixed(6) + ',' + p[0].toFixed(6)).join(';');
  const url = ROUTER + '/' + coords + '?overview=full&geometries=geojson&steps=true&continue_straight=false';
  const r = await fetch(url, {
    signal: AbortSignal.timeout(Math.max(800, ms || CALL_TIMEOUT_MS)),
    headers: { accept: 'application/json', 'user-agent': 'Manna/1.1.52 (running routes; https://themannaapp.vercel.app)' },
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.code !== 'Ok' || !Array.isArray(j.routes) || !j.routes.length) {
    const code = (j && j.code) || ('http_' + r.status);
    const noRoute = ['NoRoute', 'NoSegment', 'NoTrips', 'InvalidOptions', 'InvalidValue', 'InvalidQuery'].includes(code) || r.status === 400;
    throw Object.assign(new Error('router ' + code), { status: r.status, code: noRoute ? 'no_route' : 'router' });
  }
  return j;
}

// The three path names that make up most of the loop.
function topNames(route) {
  const by = new Map();
  for (const leg of route.legs || []) for (const s of leg.steps || []) {
    const n = String(s.name || '').replace(/\s+/g, ' ').trim();
    if (!n) continue;
    by.set(n, (by.get(n) || 0) + (Number(s.distance) || 0));
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0].length > 56 ? x[0].slice(0, 55) + '…' : x[0]);
}

// Shape one router answer into what the app shows and saves.
function makeRoute(j) {
  const rt = j.routes[0];
  const m = Math.round(Number(rt.distance) || 0);
  if (!(m > 0)) return null;
  const raw = (((rt.geometry || {}).coordinates) || [])
    .map((c) => [Number(c[1]), Number(c[0])]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  let pts = raw.length >= 2 ? simplify(raw, Math.max(6, m / 300)) : [];
  if (pts.length > 64) {                 // keep saved chats small
    const step = Math.ceil(pts.length / 64), out = [];
    for (let i = 0; i < pts.length; i += step) out.push(pts[i]);
    if (out[out.length - 1] !== pts[pts.length - 1]) out.push(pts[pts.length - 1]);
    pts = out;
  }
  const wp = (j.waypoints || []).map((w) => [Number(w.location[1]), Number(w.location[0])]);
  const st = wp[0] || raw[0] || null, en = wp.length > 1 ? wp[wp.length - 1] : (raw[raw.length - 1] || null);
  if (!st || !en) return null;
  return {
    m, sec: Math.round(m * PACE_S_PER_M),
    st, en, via: wp.length > 2 ? wp.slice(1, -1) : [],
    pts: pts.map((p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5]),
    names: topNames(rt),
  };
}

// Make one loop of about `target` metres. Grow or shrink the ring until it fits.
async function planLoop(lat, lon, target, variant, deadline) {
  const sh = SHAPES[variant % SHAPES.length];
  const turn = (variant * 41) % 360;
  let r = Math.min(20000, target / (sh.coef * WIND)), best = null;
  for (let k = 0; k < TRIES; k++) {
    const left = deadline ? deadline - Date.now() : CALL_TIMEOUT_MS;
    if (left < 400) break;
    const pts = [[lat, lon]];
    for (const b of sh.via) pts.push(destPoint(lat, lon, b + turn, r));
    pts.push([lat, lon]);
    let j;
    try { j = await routeOnce(pts, Math.min(CALL_TIMEOUT_MS, left)); }
    catch (e) {
      if (e.code === 'no_route') { r *= 0.55; continue; }
      if (best && (e.name === 'TimeoutError' || e.name === 'AbortError')) break;
      throw e;
    }
    const made = makeRoute(j);
    if (!made) { r *= 0.55; continue; }
    const err = Math.abs(made.m - target) / target;
    if (!best || err < best.err) best = { err, made };
    if (err <= GOOD || k === TRIES - 1) break;
    r = Math.max(5, Math.min(20000, r * target / made.m));
  }
  return best ? best.made : null;
}

function cachePut(key, routes) {
  if (CACHE.size >= CACHE_MAX) CACHE.delete(CACHE.keys().next().value);
  CACHE.set(key, { t: Date.now(), routes });
}

function queryOf(req) {
  const q = req.query;
  if (q && typeof q === 'object' && Object.keys(q).length) return q;
  try { return Object.fromEntries(new URL(req.url || '/', 'http://manna').searchParams); } catch { return {}; }
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, code: 'method' });
  if (!mannaOrigin(req)) return res.status(403).json({ ok: false, code: 'origin' });

  const q = queryOf(req);
  const blank = (x) => x === undefined || x === null || String(x).trim() === '';
  const lat = Number(q.lat), lon = Number(q.lon), d = Math.round(Number(q.d));
  const v = Math.max(0, Math.min(11, Math.round(Number(q.v) || 0)));
  if (blank(q.lat) || blank(q.lon) || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return res.status(400).json({ ok: false, code: 'bad_place' });
  }
  if (!Number.isFinite(d) || d < MIN_M || d > MAX_M) return res.status(400).json({ ok: false, code: 'bad_distance' });

  const env = supaEnv();
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (await overRate(env, 'routes', ip, ROUTE_PER_IP_DAY, 86400)) return res.status(429).json({ ok: false, code: 'rate_limited' });

  const key = lat.toFixed(4) + ',' + lon.toFixed(4) + ',' + Math.round(d / 25) + ',' + v;
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.t < CACHE_MS) return res.status(200).json({ ok: true, routes: hit.routes });

  try {
    const t0 = Date.now(), deadline = t0 + REQUEST_BUDGET_MS;
    const first = await planLoop(lat, lon, d, v, deadline);
    if (!first) return res.status(200).json({ ok: false, code: 'no_route' });
    // A second loop of a different shape, when there is still time left in the request.
    let second = null;
    if (Date.now() - t0 < 4000) {
      second = await planLoop(lat, lon, d, v + 1, deadline).catch((e) => { console.error('route second loop failed', e.code || e.message); return null; });
    }
    const routes = [first, second].filter((r) => r && Math.abs(r.m - d) / d <= KEEP_ERR);
    if (!routes.length) return res.status(200).json({ ok: false, code: 'no_route' });
    cachePut(key, routes);
    return res.status(200).json({ ok: true, routes });
  } catch (e) {
    const timeout = e.name === 'TimeoutError' || e.name === 'AbortError';
    console.error('routes error', e.code || e.status || '', e.message);
    return res.status(502).json({ ok: false, code: timeout ? 'timeout' : 'failed' });
  }
}

export { destPoint as _destPoint, haversine as _haversine, simplify as _simplify, CACHE as _CACHE };
