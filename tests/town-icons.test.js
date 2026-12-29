// The town icons (art/town_*.webp), which one a town gets, and the trails that wait for a town at their end.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as stateMod from '../src/state.js';
import * as world from '../src/world.js';
import * as status from '../src/status.js';
import * as economy from '../src/economy.js';
import * as travel from '../src/travel.js';
import * as contracts from '../src/contracts.js';
import * as home from '../src/home.js';
import * as routes from '../src/routes.js';
import { hourOf } from '../src/clock.js';
import { ART } from '../src/ui/fmt.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = Object.fromEntries(['towns', 'goods', 'wagons', 'economy', 'skills', 'contracts', 'home', 'events', 'roads'].map((n) => [n, load(n)]));
for (const m of [stateMod, world, status, economy, contracts, home, travel]) m.init(data);
routes.init(data.roads);

// 1. a picture for each name, stored for offline play
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
for (const name of ['camp', 'bust', 'normal', 'boom', 'city', 'hub']) {
  const b = fs.readFileSync(new URL('../' + ART.town(name), import.meta.url));
  assert.equal(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), 'RIFFWEBP', name);
  assert.ok(sw.includes(JSON.stringify(ART.town(name))), `${name}: missing offline`);
}

// 2. which icon a town gets
const s = stateMod.newGame(5), icon = (id, known = status.townStatus(s, id)) => status.iconOf(s, id, known);
assert.equal(icon('deadwood'), 'camp', 'not a town yet');
assert.equal(icon('kettle_falls'), 'camp', 'a native settlement...');
assert.ok(world.isActive(s, 'kettle_falls') && s.towns.kettle_falls, '...open for trade all the same');
assert.deepEqual(['bust', 'normal', 'boom'].map((k) => icon('pueblo', k)), ['bust', 'normal', 'boom']);
for (const id of ['denver', 'san_francisco', 'salt_lake_city']) for (const k of ['normal', 'boom']) assert.equal(icon(id, k), 'city', id);
assert.deepEqual([icon('carson_city'), icon('carson_city', 'bust')], ['boom', 'bust'], 'a boomtown can go bust, so it gets no flag');
const patron = data.home.steps.filter((x) => x.patron).map((x) => x.id);
s.homes = [{ town: 'pueblo', built: patron.slice(0, -1) }];
assert.equal(icon('pueblo'), 'normal');
s.homes[0].built = patron;
assert.equal(icon('pueblo'), 'city', 'your home town, once you have given it everything');
s.homes = [];
s.clock.hour = hourOf(1876, 1, 1);
assert.equal(icon('deadwood'), 'boom', 'founded, and a boomtown');
assert.equal(icon('kettle_falls'), 'camp');
s.clock.hour = 0;

// 2b. who stands in the Town wealth box
for (const name of ['bust', 'normal', 'boom', 'miner']) {
  const b = fs.readFileSync(new URL('../' + ART.folk(name), import.meta.url));
  assert.equal(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), 'RIFFWEBP', name);
  assert.ok(sw.includes(JSON.stringify(ART.folk(name))), `${name}: missing offline`);
}
const folk = (id, y) => { s.clock.hour = hourOf(y, 1, 1); return ['bust', 'normal', 'boom'].map((k) => status.folkOf(s, id, k)); };
assert.deepEqual(folk('sacramento', 1860), ['bust', 'normal', 'boom']);
assert.deepEqual(folk('yankton', 1860), ['bust', 'normal', 'boom'], 'small, but no mining town');
assert.deepEqual(folk('silver_city', 1876), ['bust', 'miner', 'miner'], 'a small mining town, hard times aside');
assert.deepEqual(folk('carson_city', 1860), ['bust', 'miner', 'miner']);
assert.deepEqual(folk('carson_city', 1876), ['bust', 'normal', 'boom'], 'it has outgrown the miners');
s.clock.hour = 0;

// 3. the game's own trails to a place that is not a town yet are left off the map until it is founded
const camps = (y) => data.towns.filter((t) => t.founded > y).map((t) => t.id), hidden = (y) => routes.trailsOnlyTo(y, camps(y));
for (const [key, year] of [['wagon:153', 1867], ['wagon:82', 1864], ['trail:281', 1868], // Cheyenne-Denver, Fort Benton-Helena, Laramie
  ['wagon:228', 1863]]) { // from 1863 it goes on to Fort Worth, so it no longer leads only to Wichita (1868)
  assert.ok(hidden(year - 1).includes(key), `${key} is hidden before ${year}`);
  assert.ok(!hidden(year).includes(key), `${key} shows from ${year}`);
}
assert.ok(!hidden(1860).some((k) => ['wagon:55', 'wagon:291'].includes(k)), 'Kettle Falls has its trail from the start');
assert.deepEqual(hidden(1876), []);
console.log('Town icons and the trails to camps verified.');
