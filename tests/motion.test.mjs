// The movement added in 1.1.74: what must stay true when things glide, and that calm settings switch it off.
// Needs Playwright, like phone-layout.test.mjs. Skips when no browser can be found.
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

async function open(calm) {
  const ctx = await env.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: calm ? 'reduce' : 'no-preference' });
  await ctx.addInitScript((seenV) => {
    window.moved = 0;
    const a = Element.prototype.animate;
    Element.prototype.animate = function (...x) { window.moved++; return a.apply(this, x); };
    if (localStorage.getItem('manna.prefs.v1')) return;
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const mk = (id, name) => ({ id, k: id, name, q: 1, n: { kcal: 100, p: 5, c: 10, f: 3 }, al: [], t: '08:10', via: 'typed' });
    localStorage.setItem('manna.prefs.v1', JSON.stringify({
      onboarded: true, toured: true, name: 'Sam', age: 31, weight: 68, height: 168, units: 'lb', goal: 'lose', themeMode: 'paper', seenV,
      meals: [mk('m1', 'Oatmeal'), mk('m2', 'Rice bowl'), mk('m3', 'Yogurt')], mealsD: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    }));
    localStorage.setItem('manna.landed', '1');
    localStorage.setItem('manna.gfx.v1', 'high');
    localStorage.setItem('manna.a2hs.v1', '{"never":true}');
  }, seenV);
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(site.url + '/#eat', { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.mannaToast && document.querySelector('#v-eat:not([hidden]) .fd-ring b'), null, { timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById('prointro'), null, { timeout: 9000 }); // the opening has played
  await sleep(600);
  return { ctx, page, errs };
}
const go = async (page, v) => { await page.evaluate((x) => { location.hash = x; }, v); await sleep(900); };
// a tap on a button with this action, wherever the page keeps it
const act = (page, a, id) => page.evaluate(([x, i]) => { const b = document.createElement('button'); b.dataset.act = x; b.dataset.id = i; document.querySelector('.view:not([hidden])').appendChild(b); window.moved = 0; b.click(); b.remove(); }, [a, id]);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('manna.prefs.v1')).meals.map((m) => m.name));

test('Undo puts a removed food back in its own place, not at the end', { skip }, async () => {
  const { ctx, page, errs } = await open(false);
  await act(page, 'delmeal', 'm2');
  const undo = () => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Undo' && b.getClientRects().length);
  await page.waitForFunction(undo);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Undo' && b.getClientRects().length).click());
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('manna.prefs.v1')).meals.length === 3);
  assert.deepEqual(await saved(page), ['Oatmeal', 'Rice bowl', 'Yogurt']);
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('Home cards can be dragged by the grip, and Up and Down are still there', { skip }, async () => {
  const { ctx, page, errs } = await open(false);
  await go(page, 'settings');
  await page.evaluate(() => [...document.querySelectorAll('#v-settings [role=tab],#v-settings .swbar button')].find((e) => e.textContent.trim() === 'Look').click());
  await sleep(800);
  const order = () => page.evaluate(() => [...document.querySelectorAll('#hs-card .hsl>li')].map((l) => l.querySelector('[data-id]').dataset.id));
  const was = await order();
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.querySelector('#hs-card').scrollIntoView(); });
  await page.waitForFunction(() => { const t = document.querySelector('#hs-card .mv-grip').getBoundingClientRect().top, same = t === window.lastTop; window.lastTop = t; return same; }, null, { polling: 400 });
  const at = await page.evaluate(() => [...document.querySelectorAll('#hs-card .mv-grip')].slice(0, 3).map((g) => { const r = g.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
  await page.mouse.move(...at[0]);
  await page.mouse.down();
  await page.mouse.move(at[0][0], at[2][1] + 6, { steps: 6 });
  await page.mouse.up();
  await sleep(500);
  assert.deepEqual((await order()).slice(0, 3), [was[1], was[2], was[0]]);
  assert.ok(await page.locator('#hs-card [data-act=tmove]').count() >= was.length * 2 - 2);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#hs-card li')].filter((l) => l.style.transform).length), 0);
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('with reduced motion nothing glides, and everything still works', { skip }, async () => {
  const { ctx, page, errs } = await open(true);
  await act(page, 'delmeal', 'm1');
  await sleep(400);
  assert.equal(await page.evaluate(() => window.moved), 0);
  await go(page, 'workouts');
  await page.evaluate(() => { window.moved = 0; document.querySelector('#v-workouts [data-act=wsel]').click(); });
  await sleep(300);
  assert.equal(await page.evaluate(() => window.moved), 0);
  assert.ok(await page.locator('#w-detail').isVisible());
  await page.evaluate(() => document.querySelector('#w-cur [data-act=wback]').click());
  await sleep(300);
  assert.equal(await page.locator('#w-detail').isVisible(), false);
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('Home and the food diary open as squares that sharpen; scrolling ends it and calm settings skip it', { skip }, async () => {
  const filt = (page, v) => page.evaluate((x) => document.getElementById('v-' + x).style.filter, v);
  const { ctx, page, errs } = await open(false);
  for (const v of ['today', 'eat']) {
    await page.evaluate((x) => { location.hash = x; }, v);
    await page.waitForFunction((x) => document.getElementById('v-' + x).style.filter.includes('px-in'), v, { timeout: 3000 });
    await page.waitForFunction((x) => !document.getElementById('v-' + x).style.filter, v, { timeout: 5000 });
  }
  assert.equal(await page.evaluate(() => document.querySelectorAll('[id^=px-in]').length), 0);
  const left = await page.evaluate(async () => {
    const el = document.getElementById('v-today');
    location.hash = 'today'; await new Promise((r) => setTimeout(r, 150));
    const on = el.style.filter.includes('px-in');
    const hit = new Promise((r) => addEventListener('scroll', () => { if (scrollY > 4) setTimeout(() => r(el.style.filter), 0); }, true));
    window.scrollTo({ top: 200, behavior: 'instant' });
    return [on, await hit];
  });
  assert.deepEqual(left, [true, ''], 'the first scroll ends it');
  assert.deepEqual(errs, []);
  await ctx.close();
  const calm = await open(true);
  await calm.page.evaluate(() => { location.hash = 'today'; });
  await calm.page.waitForFunction(() => !document.getElementById('v-today').hidden);
  assert.equal(await filt(calm.page, 'today'), '');
  await calm.ctx.close();
});

test('Manna opens with the dove, and it lands on its spot on Home; a tap skips it', { skip }, async () => {
  const start = async (calm, tap, hash) => {
    const ctx = await env.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: calm ? 'reduce' : 'no-preference' });
    await ctx.addInitScript((v) => {
      localStorage.setItem('manna.prefs.v1', JSON.stringify({ onboarded: true, toured: true, name: 'Sam', age: 31, themeMode: 'paper', seenV: v }));
      localStorage.setItem('manna.landed', '1'); localStorage.setItem('manna.gfx.v1', 'high'); localStorage.setItem('manna.a2hs.v1', '{"never":true}');
    }, seenV);
    const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(site.url + '/' + hash, { waitUntil: 'load', timeout: 30000 });
    await page.waitForSelector('#prointro.go .pi-dv', { timeout: 8000 });
    const t = Date.now(); if (tap) await page.evaluate(() => document.getElementById('prointro').click());
    await page.waitForFunction(() => !document.getElementById('prointro'), null, { timeout: 9000 });
    const ms = Date.now() - t, d = await page.evaluate(() => { const e = document.querySelector('#t-hsc>.dvp'), b = e && e.getBoundingClientRect(), c = document.getElementById('t-hsc').getBoundingClientRect(); return b && { v: getComputedStyle(e).visibility, in: b.width > 20 && b.left >= c.left && b.right <= c.right && b.bottom <= c.bottom }; });
    await ctx.close(); return { ms, d, errs };
  };
  const a = await start(false, false, '#today');
  assert.deepEqual([a.d, a.errs], [{ v: 'visible', in: true }, []]);
  const b = await start(false, true, '#today');
  assert.ok(b.ms < 1500, 'a tap skips it: ' + b.ms); assert.deepEqual([b.d, b.errs], [{ v: 'visible', in: true }, []]);
  const c = await start(true, false, '#today');
  assert.deepEqual([c.d, c.errs], [{ v: 'visible', in: true }, []]);
  assert.deepEqual((await start(false, false, '#eat')).errs, []);
});
