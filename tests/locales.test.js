// Town Locales (data/locales.json, src/locales.js): every good is sold in exactly one place, and a place is big where the
// town is known for one of its goods.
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
  assert.ok(places.some((p) => p.big), `${t.id}: at least one big place`);
  assert.ok(places.some((p) => !p.big), `${t.id}: not every place is big`);
  for (const p of places) {
    assert.ok(p.made.every((g) => p.goods.includes(g) && economy.produces(t.id, g)), `${t.id} ${p.id}: made here`);
    if (p.big) assert.ok(p.made.length > 0, `${t.id} ${p.id}: a big place sells something made here`);
  }
}
const big = (id) => locales.placesOf(id).filter((p) => p.big).map((p) => p.id);
assert.deepEqual(big('pueblo'), ['livestock_lot']);
assert.deepEqual(big('denver'), ['mine_camp']);
assert.deepEqual(big('eureka'), ['stockpiles']);
assert.deepEqual(big('san_francisco'), ['general_store', 'pawnbroker']);
assert.deepEqual(locales.placesOf('no_such_town').filter((p) => p.big), [], 'an unknown town has no big place');

console.log('locales.test.js OK');
