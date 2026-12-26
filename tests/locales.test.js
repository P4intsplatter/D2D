// Town Locales (data/locales.json, src/locales.js): every good is sold in exactly one place, and one place in
// each town is big: the one it is known for.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as economy from '../src/economy.js';
import * as locales from '../src/locales.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'locales', 'specialties']) data[n] = load(n);
economy.init(data); locales.init(data);

assert.deepEqual(data.locales.places.map((p) => p.name), ['Livestock Lot', 'General Store', 'Mine Camp', 'Stockpiles', 'Pawnbroker'], 'the owner\'s five names');

for (const t of data.towns) {
  const places = locales.placesOf(t.id), all = places.flatMap((p) => p.goods);
  assert.equal(all.length, data.goods.length, `${t.id}: every good has a place`);
  assert.equal(new Set(all).size, all.length, `${t.id}: and only one`);
  assert.equal(places.filter((p) => p.big).length, 1, `${t.id}: exactly one big place`);
  for (const p of places) {
    assert.ok(p.made.every((g) => p.goods.includes(g) && economy.produces(t.id, g)), `${t.id} ${p.id}: made here`);
    if (p.big) assert.ok(p.made.length > 0, `${t.id} ${p.id}: a big place sells something made here`);
  }
}
const big = (id) => locales.placesOf(id).filter((p) => p.big).map((p) => p.id);
assert.deepEqual(big('pueblo'), ['livestock_lot']);
assert.deepEqual(big('denver'), ['mine_camp']);
assert.deepEqual(big('eureka'), ['stockpiles']);
// known for as much in two places: General Store, then Mine Camp, Livestock Lot, Pawnbroker, Stockpiles (owner, 26 Dec 2026)
assert.deepEqual([...data.locales.big_order].sort(), data.locales.places.map((p) => p.id).sort(), 'every place has its turn');
for (const id of ['san_francisco', 'galveston', 'omaha']) assert.deepEqual(big(id), ['general_store'], id);
{ // made-up towns: every pair of places on a tie, and most known goods beats the order
  const good = (place) => locales.placesOf('denver').find((p) => p.id === place).goods, order = ['general_store', 'mine_camp', 'livestock_lot', 'pawnbroker', 'stockpiles'];
  const withKnown = (known) => { locales.init({ ...data, specialties: { x: { known } } }); return big('x'); };
  const pairs = order.flatMap((a, i) => order.slice(i + 1).map((b) => [a, b])), goods = Object.fromEntries(order.map((p) => [p, good(p)]));
  for (const [a, b] of pairs) assert.deepEqual(withKnown([goods[b][0], goods[a][0]]), [a], `${a} before ${b}`);
  assert.deepEqual(withKnown([goods.general_store[0], goods.stockpiles[0], goods.stockpiles[1]]), ['stockpiles'], 'two known goods beat one');
  locales.init(data);
}
assert.deepEqual(locales.placesOf('no_such_town').filter((p) => p.big), [], 'an unknown town has no big place');

console.log('locales.test.js OK');
