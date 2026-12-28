// Under 13s in a real browser: signed out on arrival, no AI or account request leaves the device, no new road in.
// Everyone else is asked before text goes to AI. Needs Playwright; skips when no browser can be found.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './helpers/browser.mjs';
import { startSite } from './helpers/site.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const seenV = String(JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).v);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = await openBrowser();
const skip = env ? false : 'No Playwright browser found.';
let site = null;
before(async () => { if (env) site = await startSite(ROOT); });
after(async () => { try { await site?.close(); } catch {} try { await env?.browser.close(); } catch {} });

async function open(age, lang) {
  const ctx = await env.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(([seenV, age, lang]) => {
    if (localStorage.getItem('manna.prefs.v1')) return;
    localStorage.setItem('manna.prefs.v1', JSON.stringify({ onboarded: true, toured: true, name: 'Sam', age, weight: 45, height: 150, units: 'lb', goal: 'maintain', themeMode: 'paper', seenV, lang }));
    localStorage.setItem('manna.auth.v1', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', expires_at: 4102444800, user: { id: 'u1', email: 'a@example.com' } }));
    localStorage.setItem('manna.landed', '1');
    localStorage.setItem('manna.a2hs.v1', '{"never":true}');
  }, [seenV, age, lang]);
  const page = await ctx.newPage(), sent = [], errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  // Nothing may leave this computer: answer every outside or /api request here and write it down.
  await page.route((u) => u.origin !== site.url || u.pathname.startsWith('/api/'), (r) => {
    sent.push(r.request().method() + ' ' + r.request().url());
    return r.fulfill({ status: 200, contentType: 'application/json', body: /config/.test(r.request().url()) ? '{"accounts":true,"url":"https://db.test","key":"k"}' : '{}' });
  });
  await page.goto(site.url + '/#today', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.mannaToast, null, { timeout: 30000 });
  await sleep(2500);
  return { ctx, page, sent, errs };
}
const isAI = (u) => /\/api\/(ai|how|translate|voice)/.test(u) || /generativelanguage|anthropic/.test(u);
const tap = (page, act, data = {}) => page.evaluate(([a, d]) => { const b = document.createElement('button'); b.dataset.act = a; Object.assign(b.dataset, d); document.querySelector('.view:not([hidden])').appendChild(b); b.click(); b.remove(); }, [act, data]);

for (const age of [10, 12]) {
  test(`a saved age of ${age} signs the device out and nothing reaches accounts or AI`, { skip }, async () => {
    const { ctx, page, sent, errs } = await open(age);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('manna.auth.v1') || 'null')), null, 'still signed in');
    sent.length = 0;
    for (const v of ['friends', 'workouts', 'eat', 'settings', 'today']) { await page.evaluate((x) => { location.hash = x; }, v); await sleep(700); }
    for (const a of ['aclogin', 'aigen', 'eestimate', 'voice']) { await tap(page, a); await sleep(300); }
    assert.deepEqual(sent.filter((u) => isAI(u) || /auth\/v1|rest\/v1/.test(u)), []);
    assert.deepEqual(errs, []);
    await ctx.close();
  });
}

test('on-screen translation is off for a child, and an adult is asked first', { skip }, async () => {
  const kid = await open(11, 'es');
  assert.deepEqual(kid.sent.filter(isAI), []);
  await kid.ctx.close();
  const adult = await open(30, 'es');
  assert.deepEqual(adult.sent.filter(isAI), [], 'text went to AI before the question was answered');
  await adult.ctx.close();
});
