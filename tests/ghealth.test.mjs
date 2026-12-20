// Google Health sync against a fake Google and a fake Supabase.
// Run: node tests/ghealth.test.mjs   (no network, no real keys)
import assert from 'node:assert/strict';
process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_ANON_KEY = 'anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.GOOGLE_HEALTH_CLIENT_ID = 'cid';
process.env.GOOGLE_HEALTH_CLIENT_SECRET = 'csec';
process.env.GH_LINK_SECRET = 'link-secret';
const ok = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'content-type': 'application/json' } });
let link = null, scope = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';
let google = 'ok', seen = [];
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url);
  if (u.host === 'db.test') {
    if (u.pathname === '/auth/v1/user') return ok({ id: 'user-a' });
    const n = u.pathname.split('/').pop(), b = JSON.parse(o.body || '{}');
    if (n === 'gh_link_get') return ok(link);
    if (n === 'gh_link_set') { link = b.p_rt; return ok(null); }
    if (n === 'gh_link_del') { link = null; return ok(null); }
  }
  if (u.host === 'oauth2.googleapis.com') return ok({ access_token: 'at', refresh_token: 'rt', scope });
  if (u.host === 'health.googleapis.com') {
    seen.push(u.pathname + u.search);
    if (google === 'denied') return ok({ error: { status: 'PERMISSION_DENIED', message: 'no' } }, 403);
    if (u.pathname.includes('exercise')) {
      const ps = +u.searchParams.get('pageSize');
      if (ps > 25) return ok({ error: { status: 'INVALID_ARGUMENT', message: 'page size' } }, 400);
      return ok({ dataPoints: [{ name: 'x/1', exercise: { exerciseType: 'RUNNING', interval: { startTime: '2026-12-19T10:00:00Z', endTime: '2026-12-19T10:30:00Z' }, metricsSummary: {} } }] });
    }
    if (u.pathname.includes('heart-rate')) return ok({ dataPoints: [] });
    if (u.pathname.includes('steps')) return ok({ rollupDataPoints: [{ civilStartTime: { date: { year: 2026, month: 12, day: 19 } }, steps: { countSum: '4000' } }] });
  }
  return ok({}, 404);
};
const { default: handler } = await import('../api/ghealth.js');
function call(body, auth = 'Bearer tok') {
  return new Promise((done) => {
    const res = { h: {}, code: 200, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(j) { done({ code: this.code, j }); }, send(t) { done({ code: this.code, t }); }, end() { done({ code: this.code }); }, writeHead(c, h) { this.code = c; this.h = { ...this.h, ...h }; } };
    handler({ method: 'POST', headers: { authorization: auth, host: 'themannaapp.vercel.app' }, query: {}, body }, res);
  });
}
// Link one account through the real sign-in return path.
const t = (await call({ action: 'ticket' })).j.t;
await new Promise((done) => {
  const st = Buffer.from(JSON.stringify({ b: 'https://themannaapp.vercel.app/', n: 'abc', t })).toString('base64url');
  const res = { h: {}, setHeader(k, v) { this.h[k] = v; }, writeHead(c, h) { this.loc = h.location; }, end() { done(); } };
  handler({ method: 'GET', headers: { host: 'themannaapp.vercel.app' }, query: { code: 'c', state: st } }, res);
});
assert.ok(link, 'link saved');
let r = await call({ action: 'sync', days: 14 });
assert.equal(r.j.ok, true, 'sync works');
assert.equal(r.j.workouts.length, 1);
assert.equal(r.j.steps['2026-12-19'], 4000);
assert.ok(seen.some((s) => s.includes('pageSize=25')), 'asks for 25 workouts a page');
google = 'denied'; r = await call({ action: 'sync', days: 14 });
assert.equal(r.j.ok, false); assert.equal(r.j.error, 'denied', 'says why');
google = 'ok'; scope = 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';
r = await call({ action: 'sync', days: 14 });
assert.equal(r.j.error, 'scope', 'unticked permission');
console.log('ghealth tests passed');
