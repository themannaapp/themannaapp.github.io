// 1.1.81: correcting a food's numbers, foods added from their label, and a plain 5 credits a day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { takeCredit, freeDay } from '../api/ai.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i > -1, a); return html.slice(i, html.indexOf(b, i)); };
function app() {
  const src = "var KEYS=['kcal','p','c','f','fib','fe','b12','vd','na','k'],uid=1,ACT={},BC={};"
    + "var BASE=[{id:'oats',name:'Oats',serv:'1 cup',kcal:300,p:10,c:54,f:5}],CHAIN=[],GENF=[];"
    + "var S={recipes:[{id:'r1',name:'Bowl',serv:'1',kcal:500,p:20,c:60,f:10}],est:[],meals:[],fxm:{},bcx:{}};"
    + 'function sugOf(){return null}function nowTime(){return "08:00"}function estSave(){}function fpDaySum(){}function esc(x){return String(x)}'
    + 'function F(id,name,region,serv,kcal,p,c,f,fib,fe,b12,vd,na,k,al,src,keys){return {id:id,name:name,serv:serv,kcal:kcal,p:p,c:c,f:f,fib:fib,na:na,al:al}}'
    + cut('function bcCk(', 'function bcOk(') + cut('function mkMeal(', 'function fmtT(') + cut('function find(', 'var PSKIP')
    + cut('function allFoods()', '\n') + '\n' + cut('/* ===== 1.1.81: correct the numbers', 'function bcPut(') + cut('function bcFromMine(', 'function bcAsk(')
    + ';return {S:S,mkMeal,find,nfFix,nfBack,nfSnap,nfRestore,nfApply,bcKeep,bcMine,bcKey,bcFromMine}';
  return new Function(src)();
}

test("a food on Manna's list: the correction is there next time, and can be undone", () => {
  const a = app(), m = a.mkMeal(a.find('oats'), 2);
  assert.equal(m.n.kcal, 600);
  const before = a.nfSnap(m);
  assert.equal(a.nfFix(m, { kcal: 500, p: 20, c: 108, f: 10 }), 1);   // only calories changed
  assert.equal(m.n.kcal, 500);
  assert.equal(a.mkMeal(a.find('oats'), 1).n.kcal, 250);
  assert.equal(a.mkMeal(a.find('oats'), 1).n.p, 10);
  a.nfRestore(m, before);
  assert.equal(m.n.kcal, 600); assert.equal(a.find('oats').kcal, 300);
  a.nfFix(m, { kcal: 500, p: 20, c: 108, f: 10 }); a.nfBack(m);
  assert.equal(m.n.kcal, 600); assert.equal(a.find('oats').kcal, 300);
});
test("a saved meal: only this log changes, the recipe keeps its own numbers", () => {
  const a = app(), m = a.mkMeal(a.find('r1'), 1);
  a.nfFix(m, { kcal: 450, p: 25, c: 60, f: 10 });
  assert.deepEqual([m.n.kcal, m.n.p], [450, 25]); assert.equal(a.find('r1').kcal, 500);
  m.q = 2; a.nfApply(m, a.find('r1')); assert.deepEqual([m.n.kcal, m.n.p, m.n.c], [900, 50, 120]);
});
test('a scanned food: the next scan has your numbers, whichever way the barcode is written', () => {
  const a = app(), o = a.bcFromMine('012345678905', { n: 'Bar', s: '40 g', v: [200, 8, 20, 9, 0, 0] });
  a.S.est.unshift(o); const m = a.mkMeal(o, 1);
  a.nfFix(m, { kcal: 180, p: 8, c: 20, f: 7 });
  const again = a.bcMine('0012345678905');
  assert.deepEqual(again.v.slice(0, 4), [180, 8, 20, 7]); assert.deepEqual(again.o, [200, 8, 20, 9]);
  assert.equal(a.bcFromMine('012345678905', again).kcal, 180);
  a.nfBack(m); assert.equal(a.bcMine('012345678905'), null); assert.equal(m.n.kcal, 200);
});
test('a food typed in from its label is kept for that barcode', () => {
  const a = app(), o = a.bcFromMine('96385074', { n: 'Snack', s: '1 bag', v: [150, 2, 18, 8, 0, 0], own: 1 });
  a.bcKeep(o); assert.equal(a.bcMine('96385074').n, 'Snack'); assert.equal(a.bcMine('12345670'), null);
});
function db() {   // the live database's rules: 3 a day, plus up to 2 more it was asked to open
  const u = { n: 0, bonus: 0, calls: [] };
  return Object.assign(async (env, fn) => { u.calls.push(fn);
    if (fn === 'ai_bonus') return u.bonus < 2 ? { ok: true, bonus: ++u.bonus } : { ok: false, error: 'bonus_max' };
    const limit = 3 + u.bonus; if (u.n >= limit) return { allowed: false, used: limit, limit, plan: 'free' };
    return { allowed: true, used: ++u.n, limit, plan: 'free' } }, { u });
}
test('free accounts get exactly 5 credits a day', async () => {
  const call = db(), got = [];
  for (let i = 0; i < 7; i++) got.push(await takeCredit({}, 'x', call));
  assert.deepEqual(got.map(r => r.allowed), [true, true, true, true, true, false, false]);
  assert.deepEqual(got.map(r => r.limit), [5, 5, 5, 5, 5, 5, 5]); assert.equal(got[4].used, 5);
});
test('a paid account is never topped up, and a missing extra keeps the old limit', async () => {
  const paid = async (e, fn) => { assert.equal(fn, 'use_ai'); return { allowed: false, used: 100, limit: 100, plan: 'paid' }; };
  assert.equal((await takeCredit({}, 'x', paid)).allowed, false);
  const off = async (e, fn) => { if (fn === 'ai_bonus') throw new Error('404'); return { allowed: false, used: 3, limit: 3, plan: 'free' }; };
  assert.deepEqual(await takeCredit({}, 'x', off), { allowed: false, used: 3, limit: 3, plan: 'free' });
  assert.equal(freeDay({ plan: 'free', limit: 3, used: 1 }).limit, 5); assert.equal(freeDay(null), null);
});
test('nothing offers a video, 30 days of history or paid Bible help any more', () => {
  const now = html.replace(/\{v:\d+,(?:name|d):'.*/g, '');
  for (const old of ['Your video plays here', 'x40ad', 'adbonus', "'Last 30 days'", 'not just 30 days', "proNeed('bible')", 'last 30 days of history']) assert.ok(!now.includes(old), old);
});
