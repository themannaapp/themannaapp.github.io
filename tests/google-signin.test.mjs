// 1.1.91: Continue with Google goes straight to Google and back to Manna's own address. Needs no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i > -1, 'missing: ' + a); const j = html.indexOf(b, i); assert.ok(j > i, 'missing: ' + b); return html.slice(i, j); };
const box = (o = {}) => ({ o, getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; } });
const tick = () => new Promise((r) => setTimeout(r, 30));

function app(loc, ls, fetch) {
  const log = [], src = cut("var GOOGID='", '/* ---- Startup: read config');
  const S = {}, ACC = { cfg: { url: 'https://db.example', anonKey: 'k' } };
  const f = new Function('location', 'localStorage', 'window', 'crypto', 'ACC', 'S', 'fetch', 'authBack', 'sbHeaders', 'sbJson', 'authSet', 'sessionFrom', 'accSay', 'syncStart', 'toast', 'usageLoad', 'authErr', 'PROUI', 'proOpen', src + ';return {googOk,googGo,googIn}')(
    loc, ls, { crypto: webcrypto }, webcrypto, ACC, S, fetch, () => 'https://themannaapp.github.io/', () => ({ apikey: 'k' }),
    async (r) => { if (!r.ok) throw { status: r.status, msg: 'bad' }; return r.body; }, (a) => log.push(['session', a.access_token]), (j) => j, (m, e) => log.push(['say', m, !!e]), () => log.push(['sync']), () => {}, () => {}, () => 'No connection. Try again.', {}, () => {});
  return { ...f, log, S, ACC };
}
const home = () => ({ protocol: 'https:', hostname: 'themannaapp.github.io', href: '', hash: '' });

// the first script on the page, run on an address Google sent someone back to
function landing(hash, ls) {
  const src = cut("try{var hh=location.hash||''", "/* Apply the last-used theme before first paint");
  const loc = { hash, search: '', pathname: '/' }; let url = null;
  new Function('location', 'localStorage', 'history', 'Date', src)(loc, ls, { replaceState: (a, b, u) => { url = u; } }, Date);
  return { url, pending: JSON.parse(ls.getItem('manna.auth.pending') || 'null') };
}

test('the button asks Google for this address, with a fresh secret that only this device knows', async () => {
  const ls = box(), loc = home(), a = app(loc, ls); assert.equal(a.googOk(), true);
  a.googGo(); await tick();
  const u = new URL(loc.href), q = u.searchParams, kept = JSON.parse(ls.getItem('manna.auth.goog'));
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(q.get('redirect_uri'), 'https://themannaapp.github.io/'); assert.equal(q.get('response_type'), 'id_token');
  assert.equal(q.get('nonce'), createHash('sha256').update(kept.n).digest('hex')); assert.equal(q.get('state'), kept.s);
  assert.ok(kept.n.length === 48 && kept.n !== kept.s); assert.ok(!loc.href.includes(kept.n), 'the secret itself never goes to Google');
});

test('anywhere else, and after a failed try, the old way is used', () => {
  assert.equal(app({ ...home(), hostname: 'themannaapp.vercel.app' }, box()).googOk(), false);
  assert.equal(app({ ...home(), protocol: 'http:' }, box()).googOk(), false);
  assert.equal(app(home(), box({ 'manna.goog.old': String(Date.now()) })).googOk(), false);
  const left = box({ 'manna.auth.goog': JSON.stringify({ n: 'n', s: 's', t: 1 }) }), b = app(home(), left);
  assert.deepEqual([b.googOk(), b.googOk()], [false, true], 'a try that got no answer: the old way once, then the new one again');
  const act = cut('acoauth:function(b){', "document.addEventListener('keydown'");
  assert.ok(act.indexOf('ageGate(') > -1 && act.indexOf('ageGate(') < act.indexOf('googGo()'), 'the age question comes first');
  assert.ok(act.includes('else oauthOld(k)'), 'the old way is still there');
  for (const f of ['googGo(', 'oauthOld(']) assert.ok(act.indexOf(f) > act.indexOf('ageGate('), f);
  assert.equal(html.split('googGo()').length - 1, 2, 'made once, called once, behind the age question');
  assert.equal(html.split('oauthOld(').length - 1, 3);
});

test("Google's answer counts only if this device asked for it, and leaves the address at once", () => {
  const asked = (t = Date.now()) => box({ 'manna.auth.goog': JSON.stringify({ n: 'nnn', s: 'sss', t }), 'manna.auth.back': JSON.stringify({ h: '#friends', t: Date.now() }) });
  let ls = asked(), r = landing('#state=sss&id_token=a.b.c&authuser=0', ls);
  assert.deepEqual([r.pending.id_token, r.pending.nonce, r.url], ['a.b.c', 'nnn', '/#friends']); assert.equal(ls.getItem('manna.auth.goog'), null);
  for (const [h, l] of [['#state=other&id_token=a.b.c', asked()], ['#state=sss&id_token=a.b.c', asked(Date.now() - 4e6)], ['#id_token=a.b.c', box()]]) {
    r = landing(h, l); assert.deepEqual([r.pending.id_token, r.pending.access_token, !!r.pending.error, r.url], [undefined, undefined, true, '/#settings']);
  }
  r = landing('#error=access_denied&state=sss', asked()); assert.equal(r.pending.error, 'access_denied');
  r = landing('#access_token=t&refresh_token=r&expires_in=3600', box()); assert.deepEqual([r.pending.access_token, r.pending.refresh_token], ['t', 'r'], 'the old way still lands');
});

test('the answer is traded for a session, and a refusal turns on the old way', async () => {
  let sent; const ls = box();
  let a = app(home(), ls, async (u, o) => { sent = [u, JSON.parse(o.body)]; return { ok: true, body: { access_token: 'AT' } }; });
  await a.googIn({ id_token: 'a.b.c', nonce: 'nnn' });
  assert.deepEqual(sent, ['https://db.example/auth/v1/token?grant_type=id_token', { provider: 'google', id_token: 'a.b.c', nonce: 'nnn' }]);
  assert.deepEqual(a.log[0], ['session', 'AT']); assert.equal(a.googOk(), true);
  a = app(home(), ls, async () => ({ ok: false, status: 400 })); await a.googIn({ id_token: 'x', nonce: 'y' });
  assert.ok(a.log.some((l) => l[0] === 'say' && l[2])); assert.ok(!a.log.some((l) => l[0] === 'session')); assert.equal(a.googOk(), false);
  a = app(home(), box(), async () => { throw new TypeError('offline'); }); await a.googIn({ id_token: 'x', nonce: 'y' }); assert.equal(a.googOk(), true, 'no connection is not a refusal');
});
