// "salmon 200 g" must be worked out against the food's own serving size, never logged as one serving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const from = html.indexOf('var AMTU='), to = html.indexOf('function parseText(txt){');
const { amtOf, amtQ } = new Function(html.slice(from, to) + ';return {amtOf,amtQ}')();

test('a typed weight or volume becomes the right number of servings', () => {
  for (const [said, serving, want] of [['200 g', '120 g', 1.67], ['0.5 kg', '100 g', 5], ['7 oz', '1 fillet (198 g)', 1],
    ['12 oz', '1 can (355 ml)', 1], ['500 ml', '1 cup (240 ml)', 2.08], ['200 g', '1 cup (240 ml)', 0], ['200 g', '1 slice', 0]])
    assert.equal(amtQ(amtOf(said), serving), want, said + ' of ' + serving);
});
test('plain counts are not read as weights', () => {
  for (const said of ['2 eggs', 'a large apple', '20 grapes', '3 lattes', '1 gala apple']) assert.equal(amtOf(said), null, said);
});
