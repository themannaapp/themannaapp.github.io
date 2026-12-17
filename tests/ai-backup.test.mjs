// 1.1.37: Claude steps in when every Gemini model fails, and only when its key is set.
import assert from 'node:assert/strict';
import test from 'node:test';
const { _askAI } = await import('../api/ai.js');
const { perkPro, plusWeek, WEEK_MS } = await import('../api/_perks.js');

function fake(gem, claude, calls) {
  return (url, init) => {
    const isG = String(url).includes('generativelanguage');
    calls.push(isG ? 'gemini' : 'claude');
    const p = isG ? gem : claude;
    if (p.status) return Promise.resolve(new Response(JSON.stringify({ error: { message: 'x' } }), { status: p.status }));
    const body = isG ? { candidates: [{ content: { parts: [{ text: '{"by":"gemini"}' }] } }] } : { content: [{ type: 'text', text: '{"by":"claude"}' }] };
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  };
}
const opt = { models: ['a', 'b'], timeout: 500 };

test('Gemini answers: Claude is never called', async () => {
  const calls = []; globalThis.fetch = fake({}, {}, calls);
  assert.equal(JSON.parse(await _askAI('g', 'c', 'hi', null, opt)).by, 'gemini');
  assert.deepEqual(calls, ['gemini']);
});
test('every Gemini model fails: Claude answers when its key is set', async () => {
  const calls = []; globalThis.fetch = fake({ status: 503 }, {}, calls);
  assert.equal(JSON.parse(await _askAI('g', 'c', 'hi', null, opt)).by, 'claude');
  assert.deepEqual(calls, ['gemini', 'gemini', 'claude']);
});
test('no Claude key: the Gemini error is passed on', async () => {
  const calls = []; globalThis.fetch = fake({ status: 503 }, {}, calls);
  await assert.rejects(_askAI('g', undefined, 'hi', null, opt), e => e.status === 503);
  assert.ok(!calls.includes('claude'));
});
test('a free Pro week: on while it lasts, and stacks on the current end', () => {
  const now = Date.now();
  assert.equal(perkPro({ app: { pro_until: new Date(now + 1000).toISOString() } }), true);
  assert.equal(perkPro({ app: { pro_until: new Date(now - 1000).toISOString() } }), false);
  assert.equal(perkPro({ app: {} }), false);
  assert.equal(Date.parse(plusWeek({}, now)), now + WEEK_MS);
  const end = now + 3 * 86400e3;
  assert.equal(Date.parse(plusWeek({ pro_until: new Date(end).toISOString() }, now)), end + WEEK_MS);
});
