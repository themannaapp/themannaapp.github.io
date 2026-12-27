// Run: node tests/recap.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecap, wantsRecap } from '../api/_recap.js';

const now = Date.parse('2026-12-17T12:00:00Z'), day = 864e5;
test('only quiet people with email get a recap, once a week', () => {
  assert.equal(wantsRecap({ email: 'a@b.c', lastSeen: new Date(now - 10 * day).toISOString() }, now), true);
  assert.equal(wantsRecap({ email: 'a@b.c', lastSeen: new Date(now - 2 * day).toISOString() }, now), false);
  assert.equal(wantsRecap({ email: 'a@b.c', lastSeen: new Date(now - 10 * day).toISOString(), recapAt: new Date(now - 3 * day).toISOString() }, now), false);
  assert.equal(wantsRecap({ email: 'a@b.c', lastSeen: new Date(now - 10 * day).toISOString(), recapOff: true }, now), false);
  assert.equal(wantsRecap({ lastSeen: new Date(now - 10 * day).toISOString() }, now), false);
});
const legal = { unsub: 'https://themannaapp.vercel.app/stop?t=abc', address: 'PO Box 1, Example, NY 10001' };
test('a recap is never built without a way out and a postal address', () => {
  assert.throws(() => buildRecap({ name: 'Sam' }), /unsubscribe/);
  assert.throws(() => buildRecap({ name: 'Sam' }, { unsub: legal.unsub }), /postal/);
  const r = buildRecap({ name: 'Sam' }, legal);
  for (const part of [r.text, r.html]) { assert.ok(part.includes(legal.unsub)); assert.ok(part.includes(legal.address)); }
});
test('recap text and html', () => {
  const r = buildRecap({ name: 'Sam Lee', workouts: 1, minutes: 30, foodDays: 3, friends: [{ name: 'Jo', workouts: 2 }] }, legal);
  assert.equal(r.subject, 'Your week in Manna, Sam');
  assert.match(r.text, /You did 1 workout \(30 min\)/);
  assert.match(r.text, /3 days/);
  assert.match(r.text, /Jo did 2 workouts/);
  const x = buildRecap({ name: '<b>x</b>' }, legal);
  assert.ok(!x.html.includes('<b>x</b>'));
  assert.match(x.text, /still there/);
});
