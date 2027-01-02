/* The place behind the verse of the day: every theme has its own map, the map is small, the dove has a spot in it, and the words can be read on it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i > -1, 'missing: ' + a); return html.slice(i, html.indexOf(b, i)) };
const MAPS = new Function(cut('var MAPS={', ',MAPV=') + ';return MAPS')();
const themes = [...new Set([...html.matchAll(/html:root\[data-vtheme=(\w+)\]:not\(#_\)\{[^}]*--sky:#\w{6}/g)].map(m => m[1]))];

/* an 8 bit picture with a list of colors, which is how the maps are saved */
function png(f) {
  const b = fs.readFileSync(f); let i = 8, w, h, pal; const d = [];
  while (i < b.length) { const n = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8), c = b.subarray(i + 8, i + 8 + n); i += n + 12;
    if (t === 'IHDR') { w = c.readUInt32BE(0); h = c.readUInt32BE(4); assert.deepEqual([c[8], c[9]], [8, 3], f + ' is not an 8 bit picture with a list of colors'); } else if (t === 'PLTE') pal = c; else if (t === 'IDAT') d.push(c); }
  const r = zlib.inflateSync(Buffer.concat(d)), o = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) { const k = r[y * (w + 1)]; for (let x = 0; x < w; x++) { const A = x ? o[y * w + x - 1] : 0, B = y ? o[(y - 1) * w + x] : 0, C = x && y ? o[(y - 1) * w + x - 1] : 0, p = A + B - C, pa = Math.abs(p - A), pb = Math.abs(p - B), pc = Math.abs(p - C);
    o[y * w + x] = r[y * (w + 1) + 1 + x] + [0, A, B, (A + B) >> 1, pa <= pb && pa <= pc ? A : pb <= pc ? B : C][k]; } }
  return { w, h, at: (x, y) => [0, 1, 2].map(q => pal[o[y * w + x] * 3 + q]) };
}
const lum = c => c.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);

test('every theme has a map of its own, and the dove has a spot in it', () => {
  assert.equal(themes.length, 16);
  assert.deepEqual(Object.keys(MAPS).sort(), [...themes].sort());
  for (const [id, m] of Object.entries(MAPS)) {
    const f = new URL(`img/maps/${id}.png`, root), p = png(f);
    assert.deepEqual([p.w, p.h], [560, 248], id);
    assert.ok(fs.statSync(f).size < 24000, id + ' is ' + fs.statSync(f).size + ' bytes');
    assert.ok(m.x > 340 && m.x < 440 && m.y > 180 && m.y < 232, id + ' dove is out of place');
  }
});

test('the words can be read on every map', () => {
  for (const [id, m] of Object.entries(MAPS)) {
    const p = png(new URL(`img/maps/${id}.png`, root)), ink = m.k ? 1 : lum([0x1B, 0x17, 0x12]);
    /* the verse on a phone and on a computer, in pieces the size of a letter. Dark maps lie under a shade: see ui-v1188 */
    for (const [x0, x1, y0, y1, s] of [[200, 430, 14, 116, .36], [20, 320, 14, 104, .4]]) {
      let n = 0, bad = 0;
      for (let y = y0; y + 8 <= y1; y += 8) for (let x = x0; x + 8 <= x1; x += 8) {
        let c = [0, 0, 0]; for (let a = 0; a < 64; a++) c = p.at(x + a % 8, y + (a >> 3)).map((v, i) => c[i] + v / 64);
        if (m.k) c = c.map((v, i) => v * (1 - s) + [8, 6, 14][i] * s);
        const l = lum(c), r = (Math.max(l, ink) + .05) / (Math.min(l, ink) + .05); n++; if (r < 4.5) bad++;
      }
      assert.ok(bad / n < .06, `${id}: ${bad} of ${n} pieces are too close to the words`);
    }
  }
});
