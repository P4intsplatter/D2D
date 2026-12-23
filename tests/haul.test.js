// What each wagon may buy (src/haul.js, docs/MOVING_UP.md): goods open with the wagon, selling is never blocked.
import assert from 'node:assert/strict';
import { loadData, initEngine } from '../tools/playtest.js';
import { mulberry32 } from '../src/config.js';
import * as haul from '../src/haul.js';
import * as economy from '../src/economy.js';
import * as sim from '../src/sim.js';
import * as stateMod from '../src/state.js';
import * as fleet from '../src/fleet.js';
import * as contracts from '../src/contracts.js';
import * as rumors from '../src/rumors.js';

const data = loadData();
initEngine(data);
const goods = data.goods, wagon = (id) => data.wagons.find((w) => w.id === id);
const opens = (type) => goods.filter((g) => haul.canBuy(type, g.id)).map((g) => g.id);

// 1. the lists: each step opens more, and the costly goods come with the Farm Wagon
{
  const [b, f, z] = ['buckboard', 'farm_wagon', 'freight_wagon'].map(opens);
  assert.deepEqual([b.length, f.length, z.length], [21, 36, 42]);
  assert.ok(b.every((g) => f.includes(g)) && f.every((g) => z.includes(g)), 'a bigger wagon loses nothing');
  for (const g of goods) {
    if (g.category === 'food' || g.category === 'livestock') assert.ok(b.includes(g.id), `${g.id} suits a Buckboard`);
    if (g.precious) assert.ok(!b.includes(g.id) && f.includes(g.id), `${g.id} comes with the Farm Wagon`);
  }
  for (const w of ['conestoga', 'mule_team']) assert.equal(opens(w).length, 42, w);
  assert.deepEqual(opens('stagecoach'), f, 'a coach trades what a Farm Wagon does');
  assert.equal(haul.wagonFor('pocket_watches').id, 'farm_wagon');
  assert.equal(haul.wagonFor('iron_ore').id, 'freight_wagon');
  assert.equal(haul.wagonFor('cornmeal').id, 'buckboard');
  assert.equal(haul.wagonFor('cedar_shingles', 24).id, 'farm_wagon', '24 bundles of shingles are too heavy for a Buckboard');
  assert.equal(haul.canBuy('no_such_wagon', 'gold_dust'), true, 'an unknown wagon is not limited');
}

// 2. every town of 1860 makes at least two goods a Buckboard can carry
for (const t of data.towns.filter((x) => x.founded <= 1860)) {
  const n = goods.filter((g) => haul.canBuy('buckboard', g.id) && economy.produces(t.id, g.id)).length;
  assert.ok(n >= 2, `${t.id} makes ${n}`);
}

// 3. buying is refused, selling and prizes are not
{
  const s = stateMod.newGame(3), w = s.wagons[0];
  w.location = 'san_francisco';
  const cash = w.cash, shelf = JSON.stringify(s.towns.san_francisco.stock);
  const no = sim.placeOrder(s, w.uid, { kind: 'buy', good: 'pocket_watches', qty: 1 });
  assert.deepEqual([no.ok, no.error, no.needs], [false, 'WRONG_WAGON', wagon('farm_wagon').name]);
  assert.equal(economy.buyUnit(s, w, 'san_francisco', 'pocket_watches').reason, 'wrong_wagon');
  assert.equal(economy.trade(s, w.uid, 'san_francisco', 'pocket_watches', 1).error, 'WRONG_WAGON');
  assert.deepEqual([w.cash, JSON.stringify(s.towns.san_francisco.stock), w.cargo.pocket_watches], [cash, shelf, undefined], 'a refused order changes nothing');
  assert.equal(economy.grantUnit(w, 'pocket_watches').ok, true, 'a prize can be carried');
  w.cargo.iron_ore = 1; // from an older save
  for (const g of ['pocket_watches', 'iron_ore']) assert.equal(sim.placeOrder(s, w.uid, { kind: 'sell', good: g, qty: 1 }).ok, true, `${g} can be sold`);
  assert.ok(w.cash > cash);
  w.type_id = 'farm_wagon';
  assert.equal(sim.placeOrder(s, w.uid, { kind: 'buy', good: 'pocket_watches', qty: 1 }).ok, true, 'a Farm Wagon buys watches');
  // an order for ore still open in an older save waits, and does not break the hour's work
  w.type_id = 'buckboard';
  w.jobs = [{ id: 99, kind: 'buy', good: 'iron_ore', qty: 2, total: 2, done: 0, money: 0, carry: 0, status: 'queued', limit: 0 }];
  sim.advance(stateMod.migrate(JSON.parse(JSON.stringify(s))), s.clock.hour + 2);
}

// 4. wagons are bought with money alone, and the first step has to be earned
{
  const s = stateMod.newGame(3), w = s.wagons[0];
  assert.equal(w.type_id, 'buckboard', 'a new game starts with the smallest wagon');
  for (const t of data.wagons) {
    assert.ok(t.unlock_level === undefined, `${t.id}: no level`);
    if (t.id !== 'buckboard') assert.ok(t.cost > w.cash, `${t.id} costs more than a new player has`);
  }
  assert.equal(fleet.buy(s, w.uid, 'farm_wagon').error, 'INSUFFICIENT_CASH');
  w.cash = wagon('farm_wagon').cost;
  assert.equal(s.level, 1);
  assert.equal(fleet.buy(s, w.uid, 'farm_wagon').ok, true, 'at level 1, if you can pay');
}

// 5. notices: work for a bigger wagon stays on the board and says so
{
  const s = stateMod.newGame(3), w = s.wagons[0];
  s.contracts.available = [{ id: 'ore', title: 'Ore', goodId: 'iron_ore', qty: 15, fromId: 'denver', toId: 'omaha', reward: 100, deadlineDays: 30, minLevel: 1, until_h: 9999 },
    { id: 'heavy', title: 'Shingles', goodId: 'cedar_shingles', qty: 24, fromId: 'denver', toId: 'omaha', reward: 100, deadlineDays: 30, minLevel: 1, until_h: 9999 },
    { id: 'picks', title: 'Picks', goodId: 'picks_shovels', qty: 8, fromId: 'denver', toId: 'pueblo', reward: 100, deadlineDays: 30, minLevel: 1, until_h: 9999 }];
  const needs = () => contracts.view(s, 0, 'denver').available.map((c) => c.needs);
  assert.equal(w.location, 'denver');
  assert.deepEqual(needs(), ['Freight Wagon', 'Farm Wagon', null]);
  assert.match(contracts.accept(s, 'ore', 0).error, /need a Freight Wagon/);
  w.cargo.iron_ore = 15;
  assert.equal(needs()[0], null, 'unless the goods are aboard already');
  delete w.cargo.iron_ore;
  s.wagons.push({ uid: 'w2', type_id: 'freight_wagon', cargo: {}, cash: 0, location: 'pueblo', trip: null });
  assert.equal(needs()[0], 'Freight Wagon', 'a wagon somewhere else does not help');
  s.wagons[1].location = 'denver';
  assert.deepEqual(needs(), [null, null, null]);
  assert.equal(contracts.accept(s, 'ore', 0).ok, true);
}

// 6. a beginner finds work: over a year, most towns with a road have some most of the time
{
  const s = stateMod.newGame(4), first = data.towns.filter((t) => t.founded <= 1860), days = Object.fromEntries(first.map((t) => [t.id, 0]));
  for (let d = 0; d < 365; d++) {
    s.clock.hour = d * 24;
    contracts.refresh(s, d * 24, mulberry32(d + 9));
    for (const t of first) if (s.contracts.available.some((c) => c.fromId === t.id && c.minLevel === 1 && haul.canTake('buckboard', c.goodId, c.qty))) days[t.id]++;
  }
  const without = Object.keys(days).filter((id) => !days[id]);
  assert.deepEqual(without, ['yankton'], 'only Yankton, which has no road yet, never has any');
  assert.ok(days.denver > 365 * 0.4, `Denver, where the game starts: ${days.denver} days`);
  assert.ok(Object.values(days).reduce((a, b) => a + b, 0) / first.length > 365 * 0.5, 'more than half the days in the average town');
}

// 7. talk is mostly of goods your wagons can buy, and more so than for a player with a Freight Wagon
{
  const share = (type) => {
    const s = stateMod.newGame(3), rng = mulberry32(5); let n = 0, mine = 0;
    s.wagons[0].type_id = type;
    for (let i = 0; i < 600; i++) { s.rumors.items = []; const x = rumors.hear(s, 'denver', 0, rng); if (x && x.good) { n++; if (haul.canBuy('buckboard', x.good)) mine++; } }
    return mine / n;
  };
  const small = share('buckboard'), big = share('freight_wagon');
  assert.ok(small > 0.65 && small > big + 0.1, `about a Buckboard's goods: ${small.toFixed(2)} with one, ${big.toFixed(2)} with a Freight Wagon`);
}
console.log('haul.test.js OK');
