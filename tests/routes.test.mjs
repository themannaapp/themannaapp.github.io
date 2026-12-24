// Running routes against a fake foot router (no network, no real keys).
// Run: node tests/routes.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

let calls = [];
let mode = 'ok';
const ok = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'content-type': 'application/json' } });

// A fake OSRM foot router: a loop is 1.3 times its straight-line length, drawn as a square around the start.
function fakeRouter(url) {
  calls.push(url);
  if (mode === 'down') return ok({ message: 'nope' }, 500);
  if (mode === 'none') return ok({ code: 'NoRoute', message: 'no route' }, 400);
  if (mode === 'badopt') return ok({ code: 'InvalidOptions', message: 'bad' }, 400);
  const path = new URL(url).pathname.split('/route/v1/foot/')[1];
  const pts = path.split(';').map((x) => { const [lon, lat] = x.split(',').map(Number); return [lat, lon]; });
  const r = 6371008.8, rad = (d) => d * Math.PI / 180;
  let straight = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    straight += 2 * r * Math.asin(Math.min(1, Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2)));
  }
  let dist = straight * 1.3;
  if (mode === 'snap') dist += 500;   // the path cannot be shorter than the streets allow
  // the geometry walks from point to point in small steps, like a real path
  const coords = [];
  for (let i = 1; i < pts.length; i++) {
    for (let k = 0; k < 5; k++) {
      const t = k / 5;
      coords.push([pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t]);
    }
  }
  coords.push([pts[pts.length - 1][1], pts[pts.length - 1][0]]);
  return ok({
    code: 'Ok',
    waypoints: pts.map((p) => ({ location: [p[1], p[0]], name: '' })),
    routes: [{
      distance: dist, duration: dist / 1.25,
      geometry: { coordinates: coords },
      legs: [{ steps: [{ name: 'Main Street', distance: dist * 0.6 }, { name: 'Riverside Path', distance: dist * 0.4 }, { name: '', distance: 0 }] }],
    }],
  });
}
globalThis.fetch = async (url) => fakeRouter(String(url));

const { default: handler, _destPoint, _haversine, _simplify, _CACHE } = await import('../api/routes.js');

function call(query, opts = {}) {
  return new Promise((done) => {
    const res = {
      h: {}, code: 200,
      setHeader(k, v) { this.h[k] = v; },
      status(c) { this.code = c; return this; },
      json(j) { done({ code: this.code, j, h: this.h }); },
      end() { done({ code: this.code, h: this.h }); },
    };
    handler({ method: opts.method || 'GET', headers: opts.headers || { host: 'themannaapp.vercel.app' }, query, url: opts.url }, res);
  });
}
const near = { lat: 40.7812, lon: -73.9665 };

test('destPoint goes the right distance and wraps longitude', () => {
  const p = _destPoint(40.7812, -73.9665, 90, 1000);
  assert.ok(Math.abs(_haversine([40.7812, -73.9665], p) - 1000) < 2, 'distance off');
  assert.ok(p[1] > -73.9665, 'east is +longitude');
  const w = _destPoint(0, 179.999, 90, 1000);
  assert.ok(w[1] < 0 && w[1] > -180, 'wraps past 180');
});

test('simplify keeps the ends and drops a point on the line', () => {
  const pts = [[0, 0], [0, 0.5], [0, 1], [0.2, 1]];
  assert.deepEqual(_simplify(pts, 5), [[0, 0], [0, 1], [0.2, 1]]);
  assert.deepEqual(_simplify([[1, 1]], 5), [[1, 1]]);
});

test('bad place, bad distance, method and origin are refused', async () => {
  assert.equal((await call({ lat: 'x', lon: '2', d: '5000' })).j.code, 'bad_place');
  assert.equal((await call({ lat: '', lon: '2', d: '5000' })).j.code, 'bad_place');
  assert.equal((await call({ d: '5000' })).j.code, 'bad_place');
  assert.equal((await call({ lat: '95', lon: '2', d: '5000' })).j.code, 'bad_place');
  assert.equal((await call({ lat: '40', lon: '2', d: '100' })).j.code, 'bad_distance');
  assert.equal((await call({ lat: '40', lon: '2', d: '90000' })).j.code, 'bad_distance');
  assert.equal((await call({ lat: '40', lon: '2', d: '5000' }, { method: 'POST' })).code, 405);
  assert.equal((await call({ lat: '40', lon: '2', d: '5000' }, { headers: { host: 'themannaapp.vercel.app', origin: 'https://evil.example' } })).code, 403);
  assert.equal(calls.length, 0);
});

test('making a loop: two routes, both close to the distance asked for', async () => {
  calls = []; mode = 'ok'; _CACHE.clear();
  const { code, j } = await call({ ...near, d: '5000', v: '0' });
  assert.equal(code, 200); assert.equal(j.ok, true);
  assert.equal(j.routes.length, 2, 'two different loops');
  for (const r of j.routes) {
    assert.ok(Math.abs(r.m - 5000) / 5000 <= 0.06, 'route is ' + r.m + ' m');
    assert.ok(r.pts.length >= 4 && r.pts.length <= 64, 'points ' + r.pts.length);
    assert.ok(r.st[0] > 40 && r.st[0] < 41 && r.st[1] < -73 && r.st[1] > -75, 'start is [lat, lon]');
    assert.ok(r.via.length >= 2 && r.via.length <= 3, 'turn points ' + r.via.length);
    assert.ok(r.sec >= 1600 && r.sec <= 2000, 'easy-pace time is ' + r.sec + ' s');   // about 31 min for 5 km
    assert.deepEqual(r.names, ['Main Street', 'Riverside Path']);
  }
  assert.ok(calls.length >= 2 && calls.length <= 8, 'router calls: ' + calls.length);
  assert.ok(calls.every((u) => u.includes('routing.openstreetmap.de/routed-foot') && u.includes('geometries=geojson')));
});

test('the same request is served from memory the second time', async () => {
  calls = []; mode = 'ok'; _CACHE.clear();
  const a = await call({ ...near, d: '8000', v: '0' });
  const after = calls.length;
  const b = await call({ ...near, d: '8010', v: '0' });   // same 25 m bucket
  assert.equal(b.j.ok, true);
  assert.equal(b.j.routes[0].m, a.j.routes[0].m);
  assert.equal(calls.length, after, 'no new router calls');
});

test('a place with no paths says so', async () => {
  calls = []; mode = 'none'; _CACHE.clear();
  const { code, j } = await call({ lat: '0.1', lon: '0.2', d: '4000', v: '0' });
  assert.equal(code, 200); assert.deepEqual(j, { ok: false, code: 'no_route' });
  assert.ok(calls.length >= 1);
});

test('a broken router gives a failed reply, not a crash', async () => {
  calls = []; mode = 'down'; _CACHE.clear();
  const { code, j } = await call({ lat: '0.3', lon: '0.4', d: '4000', v: '0' });
  assert.equal(code, 502); assert.equal(j.ok, false); assert.equal(j.code, 'failed');
});

test('router input warnings count as no route, and loops far off the distance are dropped', async () => {
  calls = []; mode = 'badopt'; _CACHE.clear();
  const a = await call({ lat: '0.5', lon: '0.6', d: '4000', v: '0' });
  assert.equal(a.code, 200); assert.deepEqual(a.j, { ok: false, code: 'no_route' });
  calls = []; mode = 'snap'; _CACHE.clear();
  const b = await call({ lat: '0.7', lon: '0.8', d: '300', v: '0' });   // every loop comes out over 500 m
  assert.equal(b.code, 200); assert.deepEqual(b.j, { ok: false, code: 'no_route' });
});

test('query works from the request URL too', async () => {
  mode = 'ok'; _CACHE.clear(); calls = [];
  const { j } = await call({}, { url: '/api/routes?lat=40.7&lon=-73.9&d=3000&v=1' });
  assert.equal(j.ok, true); assert.equal(j.routes.length, 2);
});
