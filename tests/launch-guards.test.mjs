// 1.1.72: guards against runaway bills, a locked-out zoom and a wasteful sync.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
Object.assign(process.env, { SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's', GEMINI_API_KEY: 'g' });
const ai = (await import('../api/ai.js')).default;
const push = (await import('../api/push.js')).default;

// A pretend database whose named limits are already used up, and a pretend AI that counts its calls.
function world(full, reply = '{"ok":1}') {
  const w = { ai: 0, keys: [], other: [] };
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/rpc/rate_hit')) { const k = JSON.parse(init.body).p_key.split(':')[0]; w.keys.push(k); return new Response(JSON.stringify(!full.includes(k)), { status: 200 }); }
    if (String(url).includes('generativelanguage')) { w.ai++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] } }] }), { status: 200 }); }
    w.other.push(String(url)); return new Response('[]', { status: 200 });
  };
  return w;
}
async function call(fn, body, extra = {}) {
  const out = { status: 0, json: null };
  const res = { setHeader() {}, status(s) { out.status = s; return res; }, json(j) { out.json = j; return res; }, end() { return res; }, send() { return res; } };
  await fn({ method: 'POST', headers: { 'x-forwarded-for': '1.2.3.4', host: 'themannaapp.vercel.app' }, query: {}, body, ...extra }, res);
  return out;
}
const KINDS = [{ prompt: 'hi' }, { prompt: 'hi', tier: 'smart' }, { kind: 'food', text: '2 eggs' }, { kind: 'how', names: ['Squat'] }];

test('AI answers while under the ceiling', async () => {
  const w = world([]); const r = await call(ai, { prompt: 'hi' });
  assert.equal(r.status, 200); assert.equal(w.ai, 1); assert.ok(w.keys.includes('ai-all'));
});
test('at the daily ceiling no kind of AI request reaches the paid AI', async () => {
  for (const b of KINDS) { const w = world(['ai-all']); const r = await call(ai, b); assert.equal(r.status, 429, JSON.stringify(b)); assert.equal(w.ai, 0); }
});
test('a burst from one place is stopped', async () => {
  for (const b of KINDS) { const w = world(['aiburst']); const r = await call(ai, b); assert.equal(r.status, 429); assert.equal(w.ai, 0); }
});
test('screen translations have their own ceiling', async () => {
  const b = { kind: 'ui', lang: 'es', strings: ['Good morning'] };
  let w = world(['ai-all'], '{"t":["Buenos dias"]}'); assert.equal((await call(ai, b)).status, 200);
  w = world(['ui-all']); assert.equal((await call(ai, b)).status, 429); assert.equal(w.ai, 0);
});
test('hammering the reminder address does no work', async () => {
  const w = world(['tick']); const r = await call(push, null, { method: 'GET', query: { run: 'tick' } });
  assert.equal(r.json.skipped, true); assert.equal(w.other.length, 0);
  const w2 = world([]); await call(push, null, { method: 'GET', query: { run: 'tick' } }); assert.equal(w2.other.length, 1);
});
test('every server function has a time limit under Vercel’s 300 seconds', () => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).functions;
  const have = fs.readdirSync(path.join(ROOT, 'api')).filter((n) => !n.startsWith('_')).map((n) => 'api/' + n).sort();
  assert.deepEqual(Object.keys(f).sort(), have);
  for (const k of have) assert.ok(f[k].maxDuration <= 120, k);
});
test('people can zoom the page', () => {
  const vp = html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  assert.doesNotMatch(vp, /user-scalable=no|maximum-scale/); assert.doesNotMatch(html, /'gesturestart','gesturechange'/);
});
test('the regular sync check does not download the backup', () => {
  const s = html.slice(html.indexOf('function syncNow(){'), html.indexOf('function syncTick(){'));
  assert.ok(s.indexOf('cloudHead()') > -1 && s.indexOf('cloudHead()') < s.indexOf('cloudPull()'));
  assert.match(html, /select=updated_at&id=eq\./);
});
