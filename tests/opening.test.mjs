// 1.1.90: what keeps the opening quick, and the Manna Pro lettering. Needs no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i > -1, 'missing: ' + a); return html.slice(i, html.indexOf(b, i)); };

test('nothing heavy is drawn under the dove while it flies', () => {
  const end = cut('function end(skip){', 'function key(){end(1)}');
  assert.ok(!/pxNow\(|pxIn\(/.test(end), 'Home must not sharpen from squares during the flight: phones draw that in seconds, and the dove waits for it');
});

test('a phone that is slow at the squares shows the page at once and skips them next time', () => {
  const src = cut("var PXS=[", 'function pxNow()');
  const run = (ms, hidden) => {
    const store = {}, q = []; let now = 0;
    const el = { offsetWidth: 390, style: {} }, doc = { hidden, createElement: () => ({ setAttribute() {}, style: {}, remove() {} }), body: { appendChild() {} } };
    const win = { innerHeight: 844 }, clock = { now: () => now };
    const pxIn = new Function('swCalm', 'window', 'document', 'performance', 'requestAnimationFrame', 'setTimeout', 'clearTimeout', 'localStorage', 'addEventListener', 'removeEventListener', src + ';return pxIn')(
      () => false, win, doc, clock, (f) => q.push(f), () => 1, () => {}, { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } }, () => {}, () => {});
    const first = pxIn(el); for (let i = 0; i < 9 && q.length; i++) { now += ms; q.shift()(now); }
    return [first, el.style.filter !== '', !!store['manna.pxslow.v1'], pxIn(el)];
  };
  assert.deepEqual(run(16, false), [true, true, false, true], 'a quick phone keeps them');
  assert.deepEqual(run(700, false), [true, false, true, false], 'a slow phone stops them');
  assert.deepEqual(run(700, true), [true, true, false, true], 'a page in the background says nothing about speed');
});

test('Manna Pro has its own letters built in, and the plain name keeps its old ones', () => {
  const css = cut('<style id="v1190">', '</style>');
  assert.match(css, /@font-face\{font-family:'Manna Pro';[^}]*url\(data:font\/woff2;base64,[A-Za-z0-9+/=]{800,4000}\)/);
  assert.ok(!/\.brand b|\.mh-word\{|ld-brand/.test(css));
  assert.ok((html.match(/<i class="mpro-w">Manna<\/i><span class="mpro-p">Pro<\/span>/g) || []).length === 3);
});
