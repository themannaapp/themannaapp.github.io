// 1.1.37: when a model names no foods, the next model gets a try, so typed food still gets logged.
import assert from 'node:assert/strict';
import test from 'node:test';
const { _askFoods, _cleanFoods } = await import('../api/ai.js');

function fake(plan, calls) {
  return (url) => {
    const model = decodeURIComponent(url.split('/models/')[1].split(':')[0]);
    calls.push(model);
    const p = plan[model] || { text: '{"foods":[]}' };
    if (p.status) return Promise.resolve(new Response(JSON.stringify({ error: { message: 'x' } }), { status: p.status }));
    return Promise.resolve(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: p.text }] } }] }), { status: 200 }));
  };
}
const egg = '{"foods":[{"name":"Egg","kcal":78,"count":2}]}';

test('first model answers with foods: one call', async () => {
  const calls = []; globalThis.fetch = fake({ 'gemini-3.5-flash-lite': { text: egg } }, calls);
  const f = await _askFoods('k', null, 'p');
  assert.equal(f.length, 1); assert.equal(f[0].name, 'Egg'); assert.equal(calls.length, 1);
});
test('empty answer moves on to the next model', async () => {
  const calls = []; globalThis.fetch = fake({ 'gemini-3.5-flash-lite': { text: '{"foods":[]}' }, 'gemini-3.6-flash': { text: egg } }, calls);
  const f = await _askFoods('k', null, 'p');
  assert.equal(f[0].name, 'Egg'); assert.deepEqual(calls, ['gemini-3.5-flash-lite', 'gemini-3.6-flash']);
});
test('two empty answers stop there and return no foods', async () => {
  const calls = []; globalThis.fetch = fake({}, calls);
  const f = await _askFoods('k', null, 'p');
  assert.deepEqual(f, []); assert.equal(calls.length, 2);
});
test('broken JSON moves on to the next model', async () => {
  const calls = []; globalThis.fetch = fake({ 'gemini-3.5-flash-lite': { text: 'not json' }, 'gemini-3.6-flash': { text: egg } }, calls);
  assert.equal((await _askFoods('k', null, 'p'))[0].name, 'Egg');
});
test('overloaded model moves on, as before', async () => {
  const calls = []; globalThis.fetch = fake({ 'gemini-3.5-flash-lite': { status: 503 }, 'gemini-3.6-flash': { text: egg } }, calls);
  assert.equal((await _askFoods('k', null, 'p'))[0].name, 'Egg');
});
test('other shapes of answer are understood', () => {
  assert.equal(_cleanFoods([{ name: 'Apple' }])[0].name, 'Apple');
  assert.equal(_cleanFoods({ items: [{ name: 'Apple' }] })[0].name, 'Apple');
  assert.equal(_cleanFoods({ name: 'Apple', kcal: 95 })[0].kcal, 95);
  assert.equal(_cleanFoods({ foods: [{ food: 'Apple' }] })[0].name, 'Apple');
  assert.deepEqual(_cleanFoods({ foods: [] }), []);
});

// 1.1.38: with ANTHROPIC_API_KEY set, Claude gets one try when Gemini fails or names no foods.
function withClaude(plan, calls, claudeText) {
  const g = fake(plan, calls);
  return (url, init) => {
    if (String(url).includes('anthropic')) { calls.push('claude'); return Promise.resolve(new Response(JSON.stringify({ content: [{ type: 'text', text: claudeText }] }), { status: 200 })); }
    return g(url, init);
  };
}
test('two empty answers: Claude answers when its key is set', async () => {
  const calls = []; globalThis.fetch = withClaude({}, calls, egg);
  const f = await _askFoods('k', 'c', 'p');
  assert.equal(f[0].name, 'Egg'); assert.equal(calls.at(-1), 'claude'); assert.equal(calls.length, 3);
});
test('every Gemini model overloaded: Claude answers when its key is set', async () => {
  const calls = []; const down = { status: 503 };
  globalThis.fetch = withClaude({ 'gemini-3.5-flash-lite': down, 'gemini-3.6-flash': down, 'gemini-3.8-flash': down }, calls, egg);
  assert.equal((await _askFoods('k', 'c', 'p'))[0].name, 'Egg'); assert.equal(calls.at(-1), 'claude');
});
test('Claude names no foods either: no foods, no error', async () => {
  const calls = []; globalThis.fetch = withClaude({}, calls, '{"foods":[]}');
  assert.deepEqual(await _askFoods('k', 'c', 'p'), []);
});
