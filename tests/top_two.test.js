// The two roads the map offers side by side (travel.topTwo): really two, the best first, and the player's own pick kept.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as travel from '../src/travel.js';
import { hourOf } from '../src/clock.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8')), data = {};
for (const n of ['towns', 'wagons', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes']) data[n] = load(n);
travel.init(data);
const NOW = hourOf(1866, 6, 10);
const stateAt = (location) => ({ version: 1, seed: 1, cash: 500, level: 1, xp: 0, skills: {}, wagons: [{ uid: 'w1', type_id: 'buckboard', hp: 80, guards: 0, cargo: {}, location, trip: null }], towns: {}, contracts: { active: [], available: [] }, clock: { hour: NOW, speed: 1 }, log: [] });
const optionsOf = (from, to) => travel.quote(stateAt(from), 'w1', to, NOW).options;
const kinds = (o) => travel.rankKinds(o);
const ORDER = ['fastest', 'safest', 'easiest', 'shortest', 'other'];

assert.deepEqual(kinds({ kind: 'shortest', same: ['easiest', 'fastest'] }), ['fastest', 'easiest', 'shortest'], 'a road goes by the best it is');
assert.deepEqual(travel.topTwo([], NOW), { count: 0, two: [], at: 0 }, 'no road at all');

// one road, two roads
{
  const one = travel.topTwo(optionsOf('denver', 'pueblo'), NOW);
  assert.equal(one.count, 1); assert.equal(one.two.length, 1); assert.equal(one.at, 0);
  const { count, two, at } = travel.topTwo(optionsOf('denver', 'santa_fe'), NOW);
  assert.ok(count >= 2 && two.length === 2);
  assert.equal(at, 0, 'the fastest is picked until the player picks');
  assert.ok(kinds(two[0]).includes('fastest') && kinds(two[1]).includes('safest'));
}

// a trail beside a road is no second road: Denver to Fort Laramie, 333 miles or 334. The safer of the two stands for both
{
  const options = optionsOf('denver', 'fort_laramie'), apart = options.filter((o) => !o.dup), { count, two } = travel.topTwo(options, NOW);
  assert.equal(count, 1); assert.ok(apart.length > 1, 'the Town page still lists both');
  assert.equal(two[0].danger.chance, Math.min(...apart.map((o) => o.danger.chance)));
  assert.deepEqual(kinds(two[0]), ORDER.filter((k) => options.some((o) => o.kind === k)), 'and is everything both are');
}

// between every pair of towns: never the same road twice, the order kept, and whatever the player picked is there and picked
{
  const ids = data.towns.filter((t) => t.founded <= 1866).map((t) => t.id);
  let several = 0;
  for (const from of ['denver', 'san_antonio', 'olympia', 'salt_lake_city']) for (const to of ids) {
    if (from === to) continue;
    const options = optionsOf(from, to), where = `${from}-${to}`, plain = travel.topTwo(options, NOW), rank = (o) => ORDER.indexOf(kinds(o)[0]);
    assert.equal(plain.two.length, Math.min(2, plain.count), where);
    if (!plain.count) continue;
    assert.ok(kinds(plain.two[0]).includes('fastest'), where);
    if (plain.count > 1) { several++; assert.ok(plain.two[0] !== plain.two[1] && rank(plain.two[0]) < rank(plain.two[1]), where); }
    for (const { kind } of options) {
      const { two, at } = travel.topTwo(options, NOW, kind);
      assert.ok(kinds(two[at]).includes(kind), `${where}: ${kind} is offered`);
      assert.ok(kinds(two[0]).includes('fastest'), `${where}: beside the fastest`);
    }
  }
  assert.ok(several > 50, 'a choice on most trips');
}

console.log('top_two: ok');
