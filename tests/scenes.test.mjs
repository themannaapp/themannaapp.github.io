/* The places behind the verse of the day: every scene in the list has its drawing, the drawing is small and safe, and the words can be read on it in all 16 themes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i > -1, 'missing: ' + a); return html.slice(i, html.indexOf(b, i)) };
const HSC = new Function(cut('var HSC=[', '\nvar HSCV') + ';return HSC')();
const step = new Function(cut('function hscStep(', '\nfunction hscUrl') + ';return hscStep')();
const POSES = new Function(cut('var DOVE=(function(){', '\n/* The dove on the page.') + ';return DOVE')();

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));
const lum = c => c.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) };

test('every scene has a small drawing of its own', () => {
  assert.equal(new Set(HSC.map(c => c.id)).size, HSC.length);
  for (const c of HSC) {
    const t = fs.readFileSync(new URL(`img/scenes/${c.f}.svg`, root), 'utf8');
    assert.ok(t.startsWith('<svg') && t.includes('viewBox="0 0 390 260"'), c.id + ' is not a 390 by 260 drawing');
    /* a pixel drawing has more, but far more alike, characters: about 4 KB on the way to the phone, like the others */
    assert.ok(t.length > 5000 && t.length < (t.includes('crispEdges') ? 30000 : 13000), `${c.id} is ${t.length} bytes`);
    assert.ok(!/<script|<image|<foreignObject|\son\w+=|href="(?!#)|url\((?!#)/i.test(t), c.id + ' may only draw');
    assert.ok((t.match(/class="mv"/g) || []).length <= 1, c.id + ' moves more than one thing');
    assert.ok(POSES(c.p, 1, 1).includes('<svg'), c.id + ' has no such dove');
    assert.ok(c.x > 200 && c.x < 370 && c.y > 200 && c.y < 260 && c.y - c.s * .914 > 125, c.id + ' dove is out of place');
  }
});

test('the words can be read on every sky, in every theme', () => {
  const skies = [...html.matchAll(/html:root\[data-vtheme=(\w+)\]:not\(#_\)\{[^}]*--sky:(#\w{6})/g)].map(m => [m[1], rgb(m[2])]);
  assert.equal(skies.length, 16);
  for (const c of HSC) for (const [th, sky] of skies) for (const i of [0, 1]) {
    const tint = i ? mix(sky, rgb('#10141F'), .34) : sky;
    for (const s of i ? c.eve : c.sky) {
      const r = ratio(rgb(c.ink[i]), mix(rgb(s), tint, .85));
      assert.ok(r >= 4.5, `${c.id} ${i ? 'evening' : 'day'} on ${th}: ${r.toFixed(2)}`);
    }
  }
});

test('all scenes are shown before one comes back, and never twice in a row', () => {
  const ids = Array.from({ length: 29 }, (_, i) => 's' + i);
  let st = null, last = '', next = '', seen = [];
  for (let n = 0; n < 29 * 6; n++) {
    st = step(st, ids);
    assert.notEqual(st.cur, last);
    if (next) assert.equal(st.cur, next, 'the scene fetched ahead is the one shown');
    last = st.cur; next = st.next; seen.push(last);
  }
  assert.equal(new Set(seen.slice(0, 29)).size, 29);
  for (let k = 1; k < 6; k++) assert.equal(new Set(seen.slice(k * 28 + 1, k * 28 + 29)).size, 28);
  assert.deepEqual(step({ done: ['gone'], next: 'gone' }, ['a']), { cur: 'a', done: ['a'], next: 'a' });
});
