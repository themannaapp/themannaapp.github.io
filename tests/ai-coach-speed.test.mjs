// 1.1.18: Coach should not wait a minute when the first model is slow.
import assert from 'node:assert/strict';
import test from 'node:test';
const { _askGemini } = await import('../api/ai.js');

// Fake Gemini: each model answers after a delay, or fails with a status, or never answers.
function fakeFetch(plan, calls) {
  return (url, init) => {
    const model = decodeURIComponent(url.split('/models/')[1].split(':')[0]);
    calls.push({ model, at: Date.now() });
    const p = plan[model] || { ms: 10 };
    return new Promise((resolve, reject) => {
      const abort = () => reject(Object.assign(new Error('aborted'), { name: init.signal.reason?.name || 'AbortError' }));
      if (init.signal.aborted) return abort();
      init.signal.addEventListener('abort', abort, { once: true });
      if (p.never) { const k = setInterval(() => {}, 1000); init.signal.addEventListener('abort', () => clearInterval(k), { once: true }); return; } // a real socket keeps the process alive
      setTimeout(() => {
        if (p.status) resolve(new Response(JSON.stringify({ error: { message: 'x' } }), { status: p.status }));
        else resolve(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"m":"' + model + '"}' }] } }] }), { status: 200 }));
      }, p.ms);
    });
  };
}
const SMART = ['a-first', 'b-quick', 'c-strong'];
const opt = { smart: true, models: SMART, timeout: 600, hedgeMs: 150 };

test('fast first model answers alone', async () => {
  const calls = []; globalThis.fetch = fakeFetch({ 'a-first': { ms: 20 } }, calls);
  const out = await _askGemini('k', 'hi', null, opt);
  assert.equal(JSON.parse(out).m, 'a-first'); assert.equal(calls.length, 1);
});

test('slow first model: the backup starts after the hedge time and wins', async () => {
  const calls = []; globalThis.fetch = fakeFetch({ 'a-first': { never: true }, 'b-quick': { ms: 30 } }, calls);
  const t0 = Date.now(); const out = await _askGemini('k', 'hi', null, opt); const ms = Date.now() - t0;
  assert.equal(JSON.parse(out).m, 'b-quick'); assert.ok(ms < 400, 'took ' + ms); assert.deepEqual(calls.map(c => c.model), ['a-first', 'b-quick']);
});

test('first model fails at once: backup starts at once', async () => {
  const calls = []; globalThis.fetch = fakeFetch({ 'a-first': { ms: 5, status: 503 }, 'b-quick': { ms: 20 } }, calls);
  const t0 = Date.now(); const out = await _askGemini('k', 'hi', null, opt);
  assert.equal(JSON.parse(out).m, 'b-quick'); assert.ok(Date.now() - t0 < 120);
});

test('both quick models fail: the strong model is the last try', async () => {
  const calls = []; globalThis.fetch = fakeFetch({ 'a-first': { status: 503, ms: 5 }, 'b-quick': { status: 500, ms: 5 }, 'c-strong': { ms: 20 } }, calls);
  const out = await _askGemini('k', 'hi', null, opt);
  assert.equal(JSON.parse(out).m, 'c-strong'); assert.equal(calls.length, 3);
});

test('first two models slow: the third joins after two hedge times and wins', async () => {
  const calls = []; globalThis.fetch = fakeFetch({ 'a-first': { never: true }, 'b-quick': { never: true }, 'c-strong': { ms: 20 } }, calls);
  const t0 = Date.now(); const out = await _askGemini('k', 'hi', null, opt); const ms = Date.now() - t0;
  assert.equal(JSON.parse(out).m, 'c-strong'); assert.ok(ms < 450, 'took ' + ms); assert.deepEqual(calls.map(c => c.model), SMART);
});

test('a bad key stops at once', async () => {
  const calls = []; globalThis.fetch = fakeFetch({ 'a-first': { status: 403, ms: 5 } }, calls);
  await assert.rejects(_askGemini('k', 'hi', null, opt), e => e.status === 403); assert.equal(calls.length, 1);
});

test('everything times out: gives up well before a minute (scaled)', async () => {
  const calls = []; globalThis.fetch = fakeFetch({ 'a-first': { never: true }, 'b-quick': { never: true }, 'c-strong': { never: true } }, calls);
  const t0 = Date.now(); await assert.rejects(_askGemini('k', 'hi', null, opt)); const ms = Date.now() - t0;
  // the last model starts after two hedge times, then times out: about 150 + 150 + 600
  assert.ok(ms < 1100, 'took ' + ms);
});

test('food and other calls keep the old one-at-a-time order', async () => {
  const calls = []; globalThis.fetch = fakeFetch({ 'x1': { status: 503, ms: 5 }, 'x2': { ms: 5 } }, calls);
  const out = await _askGemini('k', 'hi', null, { models: ['x1', 'x2'], timeout: 500 });
  assert.equal(JSON.parse(out).m, 'x2'); assert.deepEqual(calls.map(c => c.model), ['x1', 'x2']);
});
