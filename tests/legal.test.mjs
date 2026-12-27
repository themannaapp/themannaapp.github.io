// The legal checks a change to the page could quietly undo: the age question, asking before AI,
// renewal terms by the Pro button, copyright steps, and nothing loaded from other companies' servers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const between = (a, b) => { const i = page.indexOf(a); assert.ok(i > -1, 'missing: ' + a); return page.slice(i, page.indexOf(b, i + a.length)); };

test('every way to make an account asks for the birth month first', () => {
  assert.match(between('acsignup:function', 'acsignup0:function'), /ageGate\(/);
  assert.match(between('acoauth:function', '\n});'), /ageGate\(/);
  assert.equal([...page.matchAll(/\/auth\/v1\/signup\?/g)].length, 1);
  assert.equal([...page.matchAll(/\/auth\/v1\/authorize\?/g)].length, 1);
});
test('the age question does not hint at the answer', () => {
  const q = between('function ageGate(', '\n/* An age typed');
  assert.doesNotMatch(q, /\b1[23]\b.{0,12}(or older|and over|years)|under 13|parent/i);
  assert.doesNotMatch(page, /made for ages/i);
});
test('AI requests about a person only leave through aiSend', () => {
  const direct = [...page.matchAll(/fetch\(API\+'\/api\/ai',\{method:'POST'[^;]{0,160}/g)].map((m) => m[0]);
  for (const d of direct) assert.ok(/body:body|kind:'how'|kind:'ui'|action:'adbonus'/.test(d), d);
  assert.match(between('function aiSend(', '\n'), /ageNo\(\).*aiAsk\(\)/);
});
test('under 13s cannot reach accounts or AI by any road', () => {
  assert.match(between('function ageNo(', '\n'), /S\.age<13/);
  for (const f of ['function authSet(', 'function signedIn(', 'function authToken(', 'aclogin:function(', 'function getSample0(', 'function howFlush(', 'function trFetch(', 'function aiSend(', 'function remOn(', 'function rtLoc(', 'function voiceLog(', 'function usage('])
    assert.match(between(f, '\n}').slice(0, 700), /ageNo\(\)/, f);
  assert.match(between('function syncNow(', '\n}'), /ageCheck\(\)/);
});
test('renewal terms stand before the button that buys Pro', () => {
  const b = between('function proBuyHtml(', '\nfunction ');
  assert.ok(b.indexOf('prorenew') > -1 && b.indexOf('prorenew') < b.lastIndexOf('data-act="probuy"'));
  assert.match(b, /until you cancel/); assert.match(b, /Cancel anytime in Settings/);
});
test('the terms say how to report copied work', () => {
  assert.match(page, /\['Copyright','[^\n]*penalty of perjury[^\n]*repeatedly share/);
});
test('no scripts, styles or fonts come from another company', () => {
  assert.doesNotMatch(page, /cdn\.jsdelivr|unpkg\.com|cdnjs|fonts\.(googleapis|gstatic)/);
  assert.doesNotMatch(page, /<(script|link)[^>]+(src|href)="https?:\/\/(?!themannaapp)/);
  assert.ok(fs.existsSync(path.join(root, 'lib/zxing-0.21.3.min.js')));
});
test('nothing records people\'s screens', () => {
  assert.doesNotMatch(page, /posthog|hotjar|fullstory|logrocket|clarity\.ms|rrweb|smartlook|mouseflow/i);
});
