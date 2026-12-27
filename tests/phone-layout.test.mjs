// Phone layout checks in a real browser: the bottom tab bar must not cover
// content, Faith must fit, the bar must be easy to use with a screen reader,
// and it must get out of the way while a phone keyboard is open.
// These tests need Playwright. They skip when no browser can be found.
// Run: node --test tests/  (or: npm run check:phone)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './helpers/browser.mjs';
import { startSite } from './helpers/site.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = await openBrowser();
const skip = env ? false : 'No Playwright browser found. Set MANNA_PLAYWRIGHT and MANNA_CHROME to run the phone checks.';
let browser = null;
let site = null;

before(async () => {
  if (!env) return;
  browser = env.browser;
  site = await startSite(ROOT);
});
after(async () => {
  try { await site?.close(); } catch {}
  try { await browser?.close(); } catch {}
});

async function openPhone(width, height) {
  const ctx = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA,
  });
  await ctx.addInitScript((seenV) => {
    if (localStorage.getItem('manna.prefs.v1')) return;
    const d = new Date();
    const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const now = Date.now();
    const mk = (name, kcal, p, c, f, t) => ({ id: 'x' + Math.random().toString(36).slice(2), k: Math.random().toString(36).slice(2), name, q: 1, n: { kcal, p, c, f, fib: 8, fe: 4, b12: 2, vd: 3, na: 600, k: 800 }, al: [], t, via: 'typed' });
    const hist = [
      { id: 'h1', wid: 'g1', name: 'Push Day', cat: 'gym', ts: now - 2 * 864e5, date: 'Dec 23', sets: 21, vol: 9800, unit: 'lb', top: { 0: { w: 40, r: 12, t: 0 } }, ms: 2700000, kcal: 240, prs: [], log: [{ n: 'Bench press', k: 'reps', s: [{ w: 40, r: 12, t: 0 }, { w: 40, r: 12, t: 0 }] }, { n: 'Incline dumbbell press', k: 'reps', s: [{ w: 30, r: 12, t: 0 }] }] },
      { id: 'h2', wid: 'g3', name: 'Leg Day', cat: 'gym', ts: now - 4 * 864e5, date: 'Dec 21', sets: 18, vol: 12000, unit: 'lb', top: { 0: { w: 60, r: 8, t: 0 } }, ms: 2880000, kcal: 260, prs: [], log: [{ n: 'Back squat', k: 'reps', s: [{ w: 60, r: 8, t: 0 }] }] },
      { id: 'h3', wid: 'fs4', name: 'Freestyle Workout', cat: 'cardio', ts: now - 6 * 864e5, date: 'Dec 19', sets: 1, vol: 0, unit: 'lb', top: {}, ms: 1500000, kcal: 180, prs: [], log: [], free: 1 },
    ];
    const prefs = {
      onboarded: true, toured: true, name: 'Sam', sex: 'female', age: 31, weight: 68, height: 168, units: 'lb', goals: ['lose'], goal: 'lose', activity: 'light', themeMode: 'paper', useSched: true, seenV,
      meals: [mk('Oatmeal with berries', 330, 13, 54, 7, '08:10'), mk('Chicken rice bowl', 520, 38, 58, 14, '12:40'), mk('Greek yogurt', 150, 15, 12, 4, '15:20')], mealsD: stamp,
      water: { d: stamp, n: 5 }, waterGoal: 8, wdays: { [d.toDateString()]: 1 }, readD: stamp, xp: { water: true },
      savedW: ['g1', 'g2', 'g3', 'fs4'], savedSeen: ['g1', 'g2', 'g3', 'fs4'], hist,
    };
    localStorage.setItem('manna.prefs.v1', JSON.stringify(prefs));
    localStorage.setItem('manna.landed', '1');
    localStorage.setItem('manna.a2hs.v1', JSON.stringify({ never: true }));
    // Lets the keyboard test shorten only the visual viewport, like a phone keyboard does.
    const vv = window.visualViewport;
    if (vv) {
      try {
        const proto = Object.getPrototypeOf(vv);
        const desc = Object.getOwnPropertyDescriptor(proto, 'height');
        if (desc && desc.get) {
          Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vvh != null ? window.__vvh : desc.get.call(vv); } });
        }
      } catch {}
    }
  }, String(version.v));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(site.url + '/#today', { waitUntil: 'load', timeout: 30000 });
  await sleep(1800);
  await dismiss(page);
  return { ctx, page, errs };
}

async function dismiss(page) {
  for (let k = 0; k < 5; k++) {
    const did = await page.evaluate(() => {
      for (const m of document.querySelectorAll('.modal:not([hidden])')) {
        const b = m.querySelector('[data-act="wnclose"],[data-act="apclose"],[data-act="uplater"],[data-act="fmclose"],.x');
        if (b) { b.click(); return true; }
      }
      return false;
    });
    if (!did) break;
    await sleep(460);
  }
}

async function go(page, route) {
  await page.evaluate((r) => { location.hash = '#' + r; }, route);
  await sleep(1200);
  await dismiss(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await sleep(250);
  await dismiss(page);
}

// Runs inside the page. Reports anything an interactive element or visible text
// that sits inside the tab bar's rectangle.
function auditInPage() {
  const tabs = document.getElementById('tabs');
  if (!tabs) return { fatal: 'no #tabs' };
  const cs = getComputedStyle(tabs);
  const tb = tabs.getBoundingClientRect();
  const shown = cs.display !== 'none' && cs.visibility !== 'hidden' && tb.width > 0 && tb.height > 0;
  const vw = innerWidth, vh = innerHeight;
  const dupIds = (() => {
    const seen = new Map();
    for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
    return [...seen].filter(([, n]) => n > 1).map(([id, n]) => id + ' x' + n);
  })();
  const res = {
    shown, dupIds,
    bar: { top: Math.round(tb.top), bottom: Math.round(tb.bottom), left: Math.round(tb.left), right: Math.round(tb.right), h: Math.round(tb.height) },
    barOff: tb.left < -1 || tb.right > vw + 1 || tb.bottom > vh + 1 || tb.top < 0,
    overflowX: Math.max(0, document.documentElement.scrollWidth - vw),
    inter: [], texts: [],
  };
  if (!shown) return res;
  const inTabs = (el) => el === tabs || tabs.contains(el);
  const vis = (el) => {
    if (el.closest('details:not([open])') && !el.closest('summary')) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true, contentVisibilityAuto: true })) return false;
    const st = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!(r.width > 1 && r.height > 1 && st.visibility !== 'hidden' && st.display !== 'none' && parseFloat(st.opacity) > 0.05 && r.bottom > 0 && r.top < vh)) return false;
    let a = el.parentElement;
    while (a && a !== document.body) {
      const ac = getComputedStyle(a);
      const clipY = ac.overflowY === 'hidden' || ac.overflowY === 'auto' || ac.overflowY === 'scroll';
      const clipX = ac.overflowX === 'hidden' || ac.overflowX === 'auto' || ac.overflowX === 'scroll';
      if (clipY || clipX) {
        const ar = a.getBoundingClientRect();
        if (clipY && (r.bottom < ar.top - 1 || r.top > ar.bottom + 1)) return false;
        if (clipX && (r.right < ar.left - 1 || r.left > ar.right + 1)) return false;
      }
      a = a.parentElement;
    }
    return true;
  };
  const label = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const text = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const overlap = (r) => r.bottom > tb.top + 1 && r.top < tb.bottom - 1 && r.right > tb.left + 1 && r.left < tb.right - 1;
  const all = [...document.querySelectorAll('body *')];
  const isel = 'a[href],button,input,select,textarea,summary,[role="button"],[data-act]';
  for (const el of all) {
    if (inTabs(el) || !vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (!overlap(r)) continue;
    if (el.matches(isel)) {
      const p = el.parentElement, pr = p && p.getBoundingClientRect();
      if (p && p !== document.body && pr && overlap(pr) && p.matches(isel)) continue;
      res.inter.push({ el: label(el), text: text(el), r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
    } else {
      const direct = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
      if (!direct) continue;
      if (el.closest('[aria-hidden="true"]') && !el.matches('.fxhint,.wfhint,[class*="hint"]')) continue;
      res.texts.push({ el: label(el), text: text(el), r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
    }
  }
  return res;
}

async function checkRoutes(page, routes) {
  const bad = [];
  for (const route of routes) {
    await go(page, route);
    await page.evaluate(() => window.scrollTo({ top: document.scrollingElement.scrollHeight + 2000, behavior: 'instant' }));
    await sleep(650);
    const states = { bottom: await page.evaluate(auditInPage) };
    await page.evaluate(() => window.scrollTo({ top: Math.max(0, window.scrollY - 40), behavior: 'instant' }));
    await sleep(400);
    states.afterUp = await page.evaluate(auditInPage);
    for (const [state, res] of Object.entries(states)) {
      if (res.fatal) { bad.push(`${route} ${state}: ${res.fatal}`); continue; }
      if (!res.shown) { bad.push(`${route} ${state}: the tab bar is not shown`); continue; }
      if (res.barOff) bad.push(`${route} ${state}: the tab bar is off the screen (${JSON.stringify(res.bar)})`);
      if (res.overflowX > 1) bad.push(`${route} ${state}: the page is ${res.overflowX}px wider than the screen`);
      for (const d of res.dupIds) bad.push(`${route} ${state}: duplicate id ${d}`);
      for (const x of res.inter) bad.push(`${route} ${state}: ${x.el} "${x.text}" is under the tab bar`);
      for (const x of res.texts) bad.push(`${route} ${state}: text ${x.el} "${x.text}" is under the tab bar`);
    }
  }
  return bad;
}

const MAIN_ROUTES = ['today', 'workouts', 'history', 'stats', 'eat', 'drink', 'meals', 'foods', 'friends', 'scripture', 'themes', 'settings', 'schedule'];

test('the tab bar does not cover the end of any main page on a phone', { skip }, async () => {
  const { ctx, page, errs } = await openPhone(390, 844);
  const bad = await checkRoutes(page, MAIN_ROUTES);
  assert.deepEqual(bad, []);
  assert.deepEqual(errs, [], 'the page threw errors');
  await ctx.close();
});

test('the tab bar does not cover content in phone landscape, on a tiny phone, or at the 899px edge', { skip }, async () => {
  for (const [w, h, routes] of [
    [844, 390, ['today', 'eat', 'scripture', 'settings']],
    [320, 568, ['today', 'eat', 'scripture', 'settings']],
    [899, 400, ['today', 'workouts', 'eat', 'scripture', 'settings']],
  ]) {
    const { ctx, page, errs } = await openPhone(w, h);
    const bad = await checkRoutes(page, routes);
    assert.deepEqual(bad, [], `${w}x${h}`);
    assert.deepEqual(errs, [], `${w}x${h} threw errors`);
    await ctx.close();
  }
});

test('all Faith verse cards fit on every phone shape and keep the five buttons on one row', { skip }, async () => {
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [568, 320], [844, 390], [896, 414]]) {
    const { ctx, page, errs } = await openPhone(w, h);
    await page.evaluate(() => { location.hash = '#scripture'; });
    await sleep(2200);
    await dismiss(page);
    const data = await page.evaluate(() => {
      const feed = document.querySelector('#sc-feed');
      if (!feed) return { missing: '#sc-feed' };
      const slides = [...feed.querySelectorAll('.vslide')];
      const tab = document.querySelector('#tabs');
      const tb = tab.getBoundingClientRect();
      const tabShown = getComputedStyle(tab).display !== 'none' && tb.width > 0 && tb.height > 0;
      const rows = slides.map((s, i) => {
        const sr = s.getBoundingClientRect();
        const btns = [...s.querySelectorAll('.vs-btn')];
        const rail = s.querySelector('.vs-rail');
        const q = s.querySelector('.vs-q');
        const deep = Math.max(0, ...[...s.querySelectorAll('*')].map((e) => e.getBoundingClientRect().bottom - sr.top));
        const tops = btns.map((b) => Math.round(b.getBoundingClientRect().top));
        return {
          i, sh: s.scrollHeight, ch: s.clientHeight, sw: s.scrollWidth, cw: s.clientWidth,
          deep: Math.round(deep), btnCount: btns.length, oneRow: new Set(tops).size <= 1,
          btnClip: btns.some((b) => {
            const br = b.getBoundingClientRect();
            const sp = b.querySelector('span');
            const sr2 = sp && sp.getBoundingClientRect();
            return b.scrollWidth > b.clientWidth + 1 || (sr2 && (sr2.right > br.right + 1 || sr2.left < br.left - 1));
          }),
          qSpill: q ? (q.scrollWidth > q.clientWidth + 1 || q.getBoundingClientRect().right > sr.right + 1 || q.getBoundingClientRect().left < sr.left - 1) : false,
        };
      });
      return { slides: slides.length, tabShown, tabTop: Math.round(tb.top), rows };
    });
    const tag = `${w}x${h}`;
    assert.ok(!data.missing, data.missing);
    assert.equal(data.slides, 16, `${tag}: expected 16 slides`);
    for (const r of data.rows) {
      assert.ok(r.deep <= r.ch + 1, `${tag} slide ${r.i}: content reaches ${r.deep}px but the card is ${r.ch}px tall`);
      assert.ok(r.sw <= r.cw + 1, `${tag} slide ${r.i}: content is wider than the card`);
      assert.equal(r.btnCount, 5, `${tag} slide ${r.i}: expected five buttons`);
      assert.ok(r.oneRow, `${tag} slide ${r.i}: the five buttons are not on one row`);
      assert.ok(!r.btnClip, `${tag} slide ${r.i}: a button label is clipped`);
      assert.ok(!r.qSpill, `${tag} slide ${r.i}: the verse spills out of the card`);
    }
    // Only the part of a button or verse that is inside the verse window counts. If that visible part
    // meets the tab bar, the bar is covering it.
    const overlaps = () => page.evaluate(() => {
      const tab = document.querySelector('#tabs');
      const tb = tab.getBoundingClientRect();
      if (getComputedStyle(tab).display === 'none' || !(tb.width > 0 && tb.height > 0)) return [];
      const clip = (el) => {
        const r = el.getBoundingClientRect();
        let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
        for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
          const ac = getComputedStyle(a);
          if (/hidden|auto|scroll|clip/.test(ac.overflowY) || /hidden|auto|scroll|clip/.test(ac.overflowX)) {
            const ar = a.getBoundingClientRect();
            x1 = Math.max(x1, ar.left); y1 = Math.max(y1, ar.top); x2 = Math.min(x2, ar.right); y2 = Math.min(y2, ar.bottom);
          }
        }
        x2 = Math.min(x2, innerWidth); y2 = Math.min(y2, innerHeight);
        return { x1, y1, x2, y2 };
      };
      const hits = [];
      for (const el of document.querySelectorAll('#sc-feed .vs-btn, #sc-feed .vs-q')) {
        const c = clip(el);
        if (c.x2 - c.x1 < 2 || c.y2 - c.y1 < 2) continue;
        if (c.y2 > tb.top + 1 && c.y1 < tb.bottom - 1 && c.x2 > tb.left + 1 && c.x1 < tb.right - 1) hits.push((el.className || el.tagName) + ': ' + (el.textContent || '').trim().slice(0, 24));
      }
      return hits;
    });
    // Upright, the card must be clear as soon as the page opens. Sideways, the page scrolls the card up, so check it at the bottom.
    if (h >= w) assert.deepEqual(await overlaps(), [], `${tag}: verse text or a button sits under the tab bar at the top`);
    await page.evaluate(() => window.scrollTo({ top: document.scrollingElement.scrollHeight + 2000, behavior: 'instant' }));
    await sleep(500);
    assert.deepEqual(await overlaps(), [], `${tag}: verse text or a button sits under the tab bar at the bottom`);
    assert.deepEqual(errs, [], `${tag} threw errors`);
    await ctx.close();
  }
});

test('the bottom tab bar has clear names, marks the current page, has big targets, and stays off on desktop', { skip }, async () => {
  const { ctx, page } = await openPhone(390, 844);
  await go(page, 'today');
  const bar = page.locator('#tabs');
  assert.equal(await bar.evaluate((el) => el.tagName), 'NAV');
  assert.equal(await bar.getAttribute('aria-label'), 'Main');
  for (const name of ['Home', 'Fitness', 'Fuel', 'Friends', 'Faith']) {
    assert.equal(await bar.getByRole('link', { name, exact: true }).count(), 1, `tab bar needs a link named ${name}`);
  }
  const info = await page.evaluate(() => {
    const tabs = document.getElementById('tabs');
    const items = [...tabs.querySelectorAll('[data-tab]')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none');
    return {
      items: items.map((e) => {
        const r = e.getBoundingClientRect();
        const svg = e.querySelector('svg');
        return {
          tab: e.dataset.tab,
          label: ((e.querySelector('span') || {}).textContent || '').trim(),
          svgHidden: !svg || svg.getAttribute('aria-hidden') === 'true',
          w: Math.round(r.width), h: Math.round(r.height),
          current: e.getAttribute('aria-current'),
        };
      }),
      currentCount: tabs.querySelectorAll('[aria-current="page"]').length,
    };
  });
  assert.equal(info.items.length, 5, 'five tabs are visible on a phone');
  for (const it of info.items) {
    assert.ok(it.label.length > 0, `${it.tab} needs a text label for screen readers`);
    assert.ok(it.svgHidden, `${it.tab} icon must be hidden from screen readers`);
    assert.ok(it.w >= 44 && it.h >= 44, `${it.tab} target is only ${it.w}x${it.h}`);
  }
  assert.equal(info.currentCount, 1);
  assert.equal(info.items.find((x) => x.current).tab, 'today');

  await page.evaluate(() => { location.hash = '#eat'; });
  await sleep(800);
  const after = await page.evaluate(() => ({
    current: [...document.querySelectorAll('#tabs [aria-current="page"]')].map((e) => e.dataset.tab),
    title: document.title,
  }));
  assert.deepEqual(after.current, ['eat']);
  assert.match(after.title, /Manna/);

  const dupIds = await page.evaluate(() => {
    const seen = new Map();
    for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
    return [...seen].filter(([, n]) => n > 1).map(([id, n]) => id + ' x' + n);
  });
  assert.deepEqual(dupIds, [], 'the page must not have duplicate ids');
  await ctx.close();

  // 900px wide is the desktop layout: no bottom bar, sidebar in use.
  const dctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await dctx.addInitScript((seenV) => {
    localStorage.setItem('manna.prefs.v1', JSON.stringify({ onboarded: true, toured: true, seenV, name: 'Sam' }));
    localStorage.setItem('manna.landed', '1');
    localStorage.setItem('manna.a2hs.v1', JSON.stringify({ never: true }));
  }, String(version.v));
  const dpage = await dctx.newPage();
  await dpage.goto(site.url + '/#today', { waitUntil: 'load', timeout: 30000 });
  await sleep(1500);
  await dismiss(dpage);
  const desk = await dpage.evaluate(() => {
    const tabs = document.getElementById('tabs'), nav = document.getElementById('nav');
    return {
      tabsDisplay: getComputedStyle(tabs).display,
      navShown: !!nav && nav.getClientRects().length > 0 && getComputedStyle(nav).display !== 'none',
    };
  });
  assert.equal(desk.tabsDisplay, 'none', 'no bottom tab bar at 900px and wider');
  assert.ok(desk.navShown, 'the sidebar takes over at 900px and wider');
  await dctx.close();
});

test('the tab bar gets out of the way while a phone keyboard is open, then comes back', { skip }, async () => {
  const { ctx, page, errs } = await openPhone(390, 844);
  await go(page, 'eat');
  const input = page.locator('#l-text');
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await page.evaluate(() => {
    const a = document.activeElement;
    if (a && a.scrollIntoView) a.scrollIntoView({ block: 'center' });
    window.__vvh = 470; // what a phone reports when the keyboard takes the lower part of the screen
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await sleep(800);
  const open = await page.evaluate(() => {
    const t = document.getElementById('tabs');
    const cs = getComputedStyle(t), r = t.getBoundingClientRect();
    const a = document.activeElement, ar = a && a.getBoundingClientRect();
    return {
      kb: document.documentElement.classList.contains('kb'),
      hidden: cs.display === 'none' || cs.visibility === 'hidden' || r.height === 0,
      activeTag: a && a.id,
      activeVisible: !!(ar && ar.top >= 0 && ar.bottom <= 471),
    };
  });
  assert.equal(open.kb, true, 'the page should mark the keyboard as open (html.kb)');
  assert.equal(open.activeTag, 'l-text', 'the text box should keep focus');
  assert.ok(open.hidden, 'the tab bar should hide while the keyboard is open');
  assert.ok(open.activeVisible, 'the text box should stay inside the visible area');

  await page.evaluate(() => {
    window.__vvh = null;
    if (document.activeElement) document.activeElement.blur();
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await sleep(1300);
  const closed = await page.evaluate(() => ({
    kb: document.documentElement.classList.contains('kb'),
    display: getComputedStyle(document.getElementById('tabs')).display,
  }));
  assert.equal(closed.kb, false, 'html.kb should clear when the keyboard closes');
  assert.notEqual(closed.display, 'none', 'the tab bar should return when the keyboard closes');
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('a pop-up takes keyboard focus, keeps Tab inside, and gives focus back when it closes', { skip }, async () => {
  const { ctx, page, errs } = await openPhone(390, 844);
  await go(page, 'settings');
  const trigger = page.locator('[data-act="proopen"]:visible').first();
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  await trigger.click();
  await sleep(700);
  const info = await page.evaluate(() => {
    const top = () => [...document.querySelectorAll('.modal:not([hidden])')].filter((x) => x.getClientRects().length && !x.classList.contains('closing')).pop();
    const m = top();
    const a = document.activeElement;
    return { open: !!m, id: m && m.id, inside: !!m && m.contains(a), active: a && (a.id || a.tagName + ':' + (a.textContent || '').trim().slice(0, 24)) };
  });
  assert.ok(info.open, 'the Pro pop-up should open');
  assert.ok(info.inside, `focus should move inside the open pop-up (#${info.id}); it is on ${info.active}`);
  let escaped = null;
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    const where = await page.evaluate(() => {
      const m = [...document.querySelectorAll('.modal:not([hidden])')].filter((x) => x.getClientRects().length && !x.classList.contains('closing')).pop();
      const a = document.activeElement;
      return { inside: !!m && m.contains(a), where: a && (a.id || a.tagName + ':' + (a.textContent || '').trim().slice(0, 24)) };
    });
    if (!where.inside) { escaped = where.where; break; }
  }
  assert.equal(escaped, null, `Tab moved focus out of the pop-up to ${escaped}`);
  await page.evaluate(() => {
    const m = [...document.querySelectorAll('.modal:not([hidden])')].filter((x) => x.getClientRects().length).pop();
    const b = m && m.querySelector('[data-act="proclose"], .mcard .btn, .x');
    if (b) b.click();
  });
  await sleep(800);
  const after = await page.evaluate(() => {
    const a = document.activeElement;
    return {
      open: [...document.querySelectorAll('.modal:not([hidden])')].filter((x) => x.getClientRects().length && !x.classList.contains('closing')).length,
      back: !!(a && a.matches && a.matches('[data-act="proopen"]') && a.getClientRects().length > 0),
      where: a && (a.tagName + ':' + (a.textContent || '').trim().slice(0, 24)),
    };
  });
  assert.equal(after.open, 0, 'the pop-up should close');
  assert.equal(after.back, true, `focus should go back to the button that opened the pop-up; it is on ${after.where}`);
  // A pop-up opened from inside another pop-up (Pro, then Terms) must give focus back to the page too.
  await trigger.click();
  await sleep(700);
  await page.locator('.modal:not([hidden]) [data-act="terms"]:visible').first().click();
  await sleep(700);
  const chain1 = await page.evaluate(() => {
    const m = document.querySelector('#terms');
    return {
      open: [...document.querySelectorAll('.modal:not([hidden])')].filter((x) => x.getClientRects().length && !x.classList.contains('closing')).map((x) => x.id),
      inside: !!m && !m.hidden && m.contains(document.activeElement),
      where: document.activeElement && (document.activeElement.id || document.activeElement.tagName),
    };
  });
  assert.ok(chain1.open.includes('terms'), `the Terms pop-up should open from the Pro pop-up; open: ${JSON.stringify(chain1.open)}`);
  assert.ok(chain1.inside, `focus should move into the Terms pop-up; it is on ${chain1.where}`);
  await page.evaluate(() => {
    const b = document.querySelector('#terms [data-act="termsclose"].btn');
    if (b) b.click();
  });
  await sleep(800);
  const chain2 = await page.evaluate(() => {
    const a = document.activeElement;
    return {
      open: [...document.querySelectorAll('.modal:not([hidden])')].filter((x) => x.getClientRects().length && !x.classList.contains('closing')).length,
      back: !!(a && a.matches && a.matches('[data-act="proopen"]') && a.getClientRects().length > 0),
      where: a && (a.tagName + ':' + (a.textContent || '').trim().slice(0, 24)),
    };
  });
  assert.equal(chain2.open, 0, 'both pop-ups should be closed');
  assert.equal(chain2.back, true, `focus should go back to the page button after the second pop-up closes; it is on ${chain2.where}`);
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('the Faith tab pill stays put on every tap, and the reader header never covers it', { skip }, async () => {
  for (const calm of [false, true]) {
    const { ctx, page, errs } = await openPhone(390, 844);
    await page.evaluate((c) => {
      localStorage.setItem('manna.gfx.v1', 'high');
      const de = document.documentElement.classList;
      de.remove('lite', 'gfx-med');
      de.toggle('rm', c);
    }, calm);
    await go(page, 'scripture');
    const top = () => page.evaluate(() => Math.round(document.querySelector('#v-scripture .sctabs').getBoundingClientRect().top + scrollY));
    const start = await top();
    const tabs = page.locator('#v-scripture .sctabs .sctab');
    const n = await tabs.count();
    assert.equal(n, 5);
    for (let i = 0; i < n * 2; i++) {
      await tabs.nth(i % n).tap();
      await sleep(450);
      assert.equal(await top(), start, `tap ${i + 1}${calm ? ', reduced motion' : ''}: the pill moved`);
      const hit = await page.evaluate(() => [...document.querySelectorAll('#v-scripture .sctabs .sctab')].filter((b) => {
        const r = b.getBoundingClientRect();
        const e = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4);
        return !(e && b.contains(e));
      }).map((b) => b.textContent));
      assert.deepEqual(hit, [], `tap ${i + 1}${calm ? ', reduced motion' : ''}: something covers the pill`);
    }
    assert.deepEqual(errs, []);
    await ctx.close();
  }
});
