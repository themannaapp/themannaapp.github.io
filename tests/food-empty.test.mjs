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
