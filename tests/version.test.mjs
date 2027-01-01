// Release metadata must agree in every place, named files must exist, and the
// phone layout must use one breakpoint. These checks need no browser.
// Run: node --test tests/  (or: npm run check:version)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const exists = (name) => {
  try { return fs.statSync(path.join(root, name)).isFile(); } catch { return false; }
};

const version = JSON.parse(read('version.json'));
const files = {
  'index.html': read('index.html'),
  'privacy.html': read('privacy.html'),
  'sw.js': read('sw.js'),
  'manifest.webmanifest': read('manifest.webmanifest'),
};
const index = files['index.html'];

function changesList() {
  const mark = 'var CHANGES=[';
  const a = index.indexOf(mark);
  assert.notEqual(a, -1, 'CHANGES list not found in index.html');
  const start = a + mark.length - 1;
  const end = index.indexOf('\n];', start);
  assert.ok(end > start, 'end of CHANGES list not found');
  return new Function('return ' + index.slice(start, end + 2))();
}

test('version.json has a build number and a dotted version name', () => {
  assert.ok(Number.isInteger(version.v) && version.v > 222, 'v must be a build number after the beta');
  assert.match(version.name, /^\d+\.\d+\.\d+$/);
});

test('the app says the same build and version as version.json', () => {
  const appv = [...index.matchAll(/\bAPPV='([^']*)'/g)].map((m) => m[1]);
  const appname = [...index.matchAll(/\bAPPNAME='([^']*)'/g)].map((m) => m[1]);
  assert.equal(appv.length, 1, 'expected one APPV');
  assert.equal(appname.length, 1, 'expected one APPNAME');
  assert.equal(appv[0], String(version.v), 'APPV must equal version.json v');
  assert.equal(appname[0], version.name, 'APPNAME must equal version.json name');
});

test('the newest update note matches version.json', () => {
  const list = changesList();
  assert.ok(Array.isArray(list) && list.length > 1);
  assert.equal(list[0].v, version.v);
  assert.equal(list[0].name, version.name);
  assert.match(list[0].d, /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/, 'date must look like Dec 25, 2026');
  assert.ok(typeof list[0].t === 'string' && list[0].t.length > 0, 'update needs a title');
  assert.ok(Array.isArray(list[0].s) && list[0].s.length > 0 && list[0].s.every((x) => typeof x === 'string' && x.trim()), 'update needs plain sentences');
  assert.ok(list[0].s.join(' ').length < 1200, 'update note should stay short enough for the What is new popup');
  for (let i = 1; i < list.length; i++) {
    assert.ok(list[i].v < list[i - 1].v, `CHANGES must be newest first (${list[i].v} after ${list[i - 1].v})`);
  }
});

test('every versioned asset link uses the current build number', () => {
  for (const [name, text] of Object.entries(files)) {
    const vals = [...text.matchAll(/\?v=(\d+)/g)].map((m) => m[1]);
    assert.ok(vals.length > 0, `${name} has no ?v= links`);
    for (const v of vals) assert.equal(v, String(version.v), `${name} still has ?v=${v}`);
  }
});

test('the service worker cache has a valid name number', () => {
  const m = files['sw.js'].match(/const CACHE = 'manna-v(\d+)';/);
  assert.ok(m, 'CACHE line not found in sw.js');
  assert.ok(Number(m[1]) >= 16, 'raise the cache number when you release (manna-v16 or higher)');
  // Every cache name mentioned in sw.js must be the same one, so old copies are cleaned up.
  const names = [...new Set(files['sw.js'].match(/manna-v\d+/g) || [])];
  assert.deepEqual(names, ['manna-v' + m[1]]);
});

test('files named in the manifest, the offline list and the pages exist', () => {
  const manifest = JSON.parse(files['manifest.webmanifest']);
  const missing = [];
  const check = (ref, from) => {
    const clean = decodeURIComponent(ref.split(/[?#]/)[0]).replace(/^\.\//, '');
    if (!clean || clean === '.' || clean.endsWith('/')) return;
    if (!exists(clean)) missing.push(`${from}: ${ref}`);
  };
  for (const icon of manifest.icons) check(icon.src, 'manifest');

  const shell = files['sw.js'].match(/const SHELL = \[([\s\S]*?)\];/);
  assert.ok(shell, 'SHELL list not found in sw.js');
  for (const m of shell[1].matchAll(/'([^']+)'/g)) check(m[1], 'sw.js SHELL');

  for (const [name, text] of [['index.html', index], ['privacy.html', files['privacy.html']]]) {
    for (const m of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const ref = m[1];
      if (/['"`+${}]/.test(ref)) continue; // built in a script, not a static file name
      if (/^(?:[a-z]+:)?\/\//i.test(ref) || /^(?:data|mailto|tel|sms|javascript|blob):/i.test(ref) || ref.startsWith('#')) continue;
      check(ref, name);
    }
    // Hashed data files named directly in the page (for example data/changes-....json).
    for (const m of text.matchAll(/\bdata\/[A-Za-z0-9_.-]+\.(?:json|bin|webp|png)\b/g)) check(m[0], name);
  }
  check('data/changes-18fe533d9f.json', 'older updates');
  assert.deepEqual(missing, [], 'missing files:\n' + missing.join('\n'));
});

test('the phone layout has one breakpoint (899px and below, or a big phone held sideways; desktop everywhere else)', () => {
  // Smaller cutoffs for one component (640, 760, 820 and so on) are fine.
  // What must not come back is a second phone/desktop cutoff in the 860 to 898 band.
  for (const m of index.matchAll(/(max|min)-width:\s*(\d+(?:\.\d+)?)px/g)) {
    const px = Number(m[2]);
    assert.ok(!(px >= 860 && px <= 898), `stray phone breakpoint (${m[0]}); use max-width:899px or min-width:900px`);
  }
  assert.ok(/@media \(max-width:899px\)/.test(index), 'the phone media query (max-width:899px) is missing');
  // 1.1.81: a phone 900 to 999px wide and 500px or less tall is a big phone on its side. It keeps the phone layout, so
  // every bare phone or desktop query carries that case, and exactly one of the two layouts applies at any size.
  const PHONE = '(max-width:899px),(min-width:900px) and (max-width:999px) and (max-height:500px)';
  const DESK = '(min-width:1000px),(min-width:900px) and (max-width:999px) and (min-height:501px)';
  assert.ok(index.includes(`@media ${PHONE}{`), 'the phone media query is missing its sideways case');
  assert.ok(index.includes(`@media ${DESK}{`), 'the desktop media query is missing its sideways case');
  assert.ok(!/@media \((?:max-width:899px|min-width:900px)\)\s*\{/.test(index), 'a phone or desktop query leaves out big phones held sideways');
  assert.ok(!/matchMedia\('\((?:max-width:899px|min-width:900px)\)'\)/.test(index), 'JavaScript leaves out big phones held sideways');
  const fits = (query, w, h) => query.split(',').some((part) => [...part.matchAll(/\((min|max)-(width|height):(\d+)px\)/g)]
    .every(([, end, side, px]) => (end === 'min' ? (side === 'width' ? w : h) >= +px : (side === 'width' ? w : h) <= +px)));
  for (const [w, h, phone] of [[390, 844, true], [844, 390, true], [899, 900, true], [932, 430, true], [956, 440, true], [430, 932, true],
    [999, 500, true], [900, 501, false], [999, 501, false], [1000, 400, false], [1235, 571, false], [1440, 900, false]]) {
    assert.equal(fits(PHONE, w, h), phone, `${w}x${h}`);
    assert.equal(fits(DESK, w, h), !phone, `${w}x${h}`);
  }
  // No JavaScript may use the old cutoff to choose the phone layout.
  assert.ok(!/innerWidth\s*<=?\s*86[01]\b/.test(index), 'JavaScript still checks an 860/861px cutoff');
  assert.ok(!/\.innerWidth\s*<=?\s*86[01]\b/.test(index), 'JavaScript still checks an 860/861px cutoff');
});

test('every inline script in index.html parses', () => {
  const codes = [...index.matchAll(/<script(?:\s(?![^>]*ld\+json)[^>]*)?>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).filter((c) => c.trim());
  assert.ok(codes.length > 20, 'expected the app scripts');
  for (const code of codes) assert.doesNotThrow(() => new Function(code), 'an inline script has a syntax error');
});

test('what Google reads parses, and its questions are the ones on the welcome page', () => {
  const ld = JSON.parse(index.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const text = index.replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
  const faq = ld['@graph'].find((x) => x['@type'] === 'FAQPage').mainEntity;
  assert.equal(faq.length, 6);
  for (const q of faq) { assert.ok(text.includes('<summary>' + q.name) || text.includes(q.name + '</summary>'), q.name); assert.ok(q.acceptedAnswer.text.length > 20); }
  const title = index.match(/<title>([^<]*)/)[1];
  assert.ok(title.length >= 50 && title.length <= 60);
});

test('a background photo stays on the device: it is not synced, and deleting your data removes it', () => {
  const key = index.match(/var PXK='([^']+)'/)[1];
  assert.ok(!index.match(/var SYNC_KEYS=\[[^\]]*\]/)[0].includes(key));
  const block = index.slice(index.indexOf("var PXK='"), index.indexOf('/* ----- Creating: one pop-up'));
  assert.ok(block.length > 4000 && !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(block), 'the photo code makes no request');
  assert.match(index, /'manna\.cl\.v1',PXK\]\.forEach\(function\(k\)\{localStorage\.removeItem/);
});
