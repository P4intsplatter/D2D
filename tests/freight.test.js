// Finite markets and freight: unit-by-unit prices, handling time, dock sharing, storage, wagon space,
// wages and feed, and towns appearing when they are founded.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as stateMod from '../src/state.js';
import * as economy from '../src/economy.js';
import * as travel from '../src/travel.js';
import * as events from '../src/events.js';
import * as progression from '../src/progression.js';
import * as contracts from '../src/contracts.js';
import * as repair from '../src/repair.js';
import * as status from '../src/status.js';
import * as guards from '../src/guards.js';
import * as mishaps from '../src/mishaps.js';
import * as sim from '../src/sim.js';
import * as world from '../src/world.js';
import * as jobs from '../src/jobs.js';
import * as upkeep from '../src/upkeep.js';
import { HOURS_PER_DAY, hourOf } from '../src/clock.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps']) data[n] = load(n);
for (const m of [stateMod, economy, travel, events, progression, contracts, repair, status, guards, mishaps, sim, world, jobs, upkeep]) m.init(data);
const good = (id) => data.goods.find((g) => g.id === id);
const fresh = (seed = 3) => { const s = stateMod.newGame(seed); sim.start(s); return s; };
const runTo = (s, h) => { while (s.clock.hour < h) sim.advance(s, h); };

// ---- a lot is priced one unit at a time: sales push the price down, purchases push it up ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = 'denver'; w.cash = 100000;
  const G = Object.entries(s.towns.denver.stock).filter(([id]) => good(id).weight * 10 <= 700 && good(id).volume * 10 <= 60).sort((a, b) => b[1] - a[1])[0][0]; // something Denver has plenty of
  const sell = economy.quoteLot(s, 'denver', 'salt_pork', 40, 'sell');
  assert.ok(sell.units === 40 && sell.last < sell.first && sell.avg < sell.first, 'dumping 40 barrels lowers the price as it goes');
  const buy = economy.quoteLot(s, 'denver', G, 10, 'buy');
  assert.ok(buy.last > buy.first, 'buying drains the shelf, so the next unit costs more');
  const before = w.cash;
  const r = economy.trade(s, w.uid, 'denver', G, 10);
  assert.equal(r.ok, true);
  assert.equal(r.cost, buy.total, 'trade pays exactly what quoteLot said');
  assert.equal(before - w.cash, buy.total);
  const s2 = economy.trade(s, w.uid, 'denver', G, -10);
  assert.equal(s2.ok, true);
  assert.ok(-s2.cost < buy.total, 'selling the same sacks straight back loses money (the dealer\'s cut and the price slide)');
}

// ---- a town is never an infinite buyer: its warehouse fills and then refuses goods ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = 'denver';
  const room0 = economy.storage(s, 'denver');
  assert.ok(room0.capacity > room0.used, 'there is room to start with');
  const g = good('parlor_organs');
  s.towns.denver.stock.parlor_organs = Math.ceil(room0.capacity / g.volume) + 5; // stuff the warehouse
  w.cargo = { parlor_organs: 1 };
  const q = economy.quoteLot(s, 'denver', 'parlor_organs', 1, 'sell');
  assert.equal(q.units, 0, 'no room for even one more');
  assert.equal(economy.trade(s, w.uid, 'denver', 'parlor_organs', -1).error, 'STORAGE_FULL');
}

// ---- wagon space: pounds AND cubic feet ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = 'denver'; w.cash = 100000;
  const g = good('parlor_organs'); // 190 lb, 19 cu ft: the buckboard (800 lb, 70 cu ft) runs out of room before weight
  s.towns.denver.stock.parlor_organs = 50;
  const lim = economy.wagonLimits(w);
  assert.equal(lim.volume, 70);
  const byWeight = Math.floor(lim.weight / g.weight), byVolume = Math.floor(lim.volume / g.volume);
  assert.ok(byVolume < byWeight, 'organs are bulky: volume binds first');
  assert.equal(economy.trade(s, w.uid, 'denver', 'parlor_organs', byVolume + 1).error, 'INSUFFICIENT_CAPACITY');
  assert.equal(economy.trade(s, w.uid, 'denver', 'parlor_organs', byVolume).ok, true);
  assert.ok(economy.cargoLoad(w).volume <= lim.volume);
}

// ---- timed selling: nothing moves until the clock runs; crews are slow; the hour count follows weight / rate ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = 'denver'; w.cargo = { cornmeal: 16 }; w.cash = 0; // 16 x 50 lb = 800 lb
  const rate = data.wagons.find((x) => x.id === w.type_id).load_rate; // 800 lb/h for a buckboard
  const r = sim.order(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 16 });
  assert.equal(r.ok, true);
  assert.equal(w.cargo.cornmeal, 16, 'ordering sells nothing by itself');
  const t0 = s.clock.hour;
  sim.advance(s, t0); assert.equal(w.cargo.cornmeal, 16, 'no time, no work');
  const first = sim.advance(s, t0 + 1);
  const sold1 = 16 - (w.cargo.cornmeal || 0);
  assert.ok(sold1 > 0 && sold1 <= Math.floor(rate / 50), 'one hour moves at most the crew rate');
  const notices = [...first.notices];
  while (w.jobs) { const x = sim.advance(s, s.clock.hour + 1); notices.push(...x.notices); assert.ok(s.clock.hour - t0 < 100); }
  assert.ok(s.clock.hour - t0 >= Math.ceil(800 / rate), 'a full wagon takes at least weight / rate hours');
  assert.equal(w.cargo.cornmeal, undefined);
  assert.ok(w.cash > 0);
  assert.equal(notices.filter((n) => n.type === 'job_done').length, 1);
}

// ---- a price limit stops the job, and it waits ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = 'denver'; w.cargo = { cornmeal: 20 };
  const p = economy.getPrice(s, 'denver', 'cornmeal', 'sell');
  sim.order(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 20, limit: p + 1000 }); // wants far more than the market pays
  sim.advance(s, s.clock.hour + 5);
  assert.equal(w.cargo.cornmeal, 20, 'nothing sold below the limit');
  assert.equal(w.jobs[0].status, 'limit');
  assert.ok(sim.cancelOrder(s, w.uid, null).ok);
  assert.equal(w.jobs, undefined);
}

// ---- docks are shared: a second wagon waits its turn at a small town ----
{
  const s = fresh();
  const a = s.wagons[0];
  const b = { ...structuredClone(a), uid: 'wagon_2', cargo: {}, cash: 5000 };
  s.wagons.push(b);
  const small = 'fort_benton';
  for (const w of [a, b]) { w.location = small; w.cash = 5000; }
  s.towns[small] = s.towns[small] || stateMod.newGame(1).towns.denver;
  assert.ok(world.dockRate(s, small) < 700, 'a tiny post has small docks');
  a.cargo = { cornmeal: 16 }; b.cargo = { cornmeal: 16 };
  sim.order(s, a.uid, { kind: 'sell', good: 'cornmeal', qty: 16 });
  sim.order(s, b.uid, { kind: 'sell', good: 'cornmeal', qty: 16 });
  const rate = data.wagons.find((x) => x.id === a.type_id).load_rate;
  assert.ok(world.dockRate(s, small) < 2 * rate, 'the docks cannot serve both wagons at full speed');
  sim.advance(s, s.clock.hour + 1);
  assert.ok(a.jobs[0].done > 0, 'the first wagon is served');
  assert.ok(b.jobs[0].done < a.jobs[0].done || b.jobs[0].status === 'queued', 'the second gets what is left of the dock');
  assert.deepEqual(Object.keys(sim.advance(s, s.clock.hour).notices).length, 0);
}

// ---- jobs survive a save, and the world is the same however time is advanced ----
{
  const mk = () => { const s = fresh(); const w = s.wagons[0]; w.location = 'denver'; w.cargo = { cornmeal: 30 }; sim.order(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 30 }); return s; };
  const a = mk(), b = mk();
  sim.advance(a, 6);
  const saved = stateMod.migrate(JSON.parse(JSON.stringify(a)));
  assert.deepEqual(saved.wagons[0].jobs, a.wagons[0].jobs, 'jobs are saved');
  runTo(a, HOURS_PER_DAY * 40);
  for (let h = 1; h <= HOURS_PER_DAY * 40; h++) sim.advance(b, h);
  assert.deepEqual(a, b, 'one jump equals hour by hour, with work in progress');
  runTo(saved, HOURS_PER_DAY * 40);
  assert.deepEqual(stateMod.migrate(saved), stateMod.migrate(a), 'and a loaded save carries on identically');
}

// ---- leaving with work unfinished cancels it, and the goods stay on the wagon ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = 'denver'; w.cargo = { cornmeal: 10 };
  sim.order(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 10 });
  const dest = data.towns.find((t) => t.id === 'pueblo').id;
  assert.ok(sim.startTrip(s, w.uid, dest).ok);
  assert.equal(w.jobs, undefined);
  assert.equal(w.cargo.cornmeal, 10);
}

// ---- wages and feed: charged each midnight; what cannot be paid is owed and settled from the next money earned ----
// The Buckboard runs free (2.0-alpha.15, docs/ROADS.md), so this uses a farm wagon.
{
  const s = fresh();
  const w = s.wagons[0];
  assert.equal(w.type_id, 'buckboard');
  assert.equal(upkeep.dailyCost(w).total, 0, 'the Buckboard has no wages or feed');
  w.type_id = 'farm_wagon';
  const daily = upkeep.dailyCost(w).total;
  assert.ok(daily > 0);
  const cash0 = w.cash;
  runTo(s, HOURS_PER_DAY * 10);
  assert.ok(Math.abs((cash0 - w.cash) - daily * 10) <= 1.5, `ten days cost about ${daily * 10}, took ${cash0 - w.cash}`);
  w.cash = 0; w.cargo = { cornmeal: 10 }; w.location = 'denver';
  runTo(s, s.clock.hour + HOURS_PER_DAY * 5);
  assert.ok(w.owed > 0, 'a broke wagon runs up a debt');
  const debt = w.owed;
  const have = w.cargo.cornmeal; // some spoiled while it sat
  assert.equal(sim.order(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: have }).ok, true);
  const proceeds = economy.quoteLot(s, 'denver', 'cornmeal', have, 'sell').total;
  runTo(s, s.clock.hour + 6);
  assert.ok(!w.jobs);
  if (proceeds >= debt) assert.ok(!w.owed || w.owed < debt, 'the first money earned pays the debt');
  assert.ok(w.owed === undefined || w.owed <= debt, 'the debt does not grow while the sale pays it');
  w.guards = 2;
  assert.ok(upkeep.dailyCost(w).wages > data.wagons.find((x) => x.id === w.type_id).wages, 'guards draw wages');
}

// ---- towns appear when founded ----
{
  const s = fresh();
  assert.equal(world.isActive(s, 'deadwood'), false);
  assert.equal(world.isActive(s, 'denver'), true);
  assert.equal(s.towns.deadwood, undefined);
  assert.equal(world.activeTowns(s).length, data.towns.filter((t) => t.founded <= 1860).length);
  const w = s.wagons[0];
  assert.equal(travel.startTrip(s, w.uid, 'deadwood', 0).error, 'TOWN_NOT_FOUNDED');
  assert.ok(s.contracts.available.every((c) => world.isActive(s, c.fromId) && world.isActive(s, c.toId)), 'contracts only link founded towns');
  // run to the day Cheyenne is founded (1 January 1867): a notice arrives that very midnight and its market starts
  const day = hourOf(1867, 1, 1);
  runTo(s, day - 1);
  assert.equal(s.towns.cheyenne, undefined);
  const n = sim.advance(s, day).notices;
  assert.ok(n.some((x) => x.type === 'town_founded' && x.id === 'cheyenne'));
  assert.ok(world.isActive(s, 'cheyenne') && s.towns.cheyenne && Object.keys(s.towns.cheyenne.stock).length > 5, 'its market opens with stock on the shelves');
  assert.equal(s.towns.deadwood, undefined, 'later towns stay away');
}

// ---- populations run from pop0 toward the 1876 figure and set the size of the market ----
{
  const s0 = { clock: { hour: 0 } };
  for (const t of data.towns) {
    const y0 = Math.max(t.founded, 1860);
    const a = world.popAt(t.id, hourOf(y0, 1, 1)), z = world.popAt(t.id, hourOf(1876, 1, 1));
    assert.ok(Math.abs(a - t.pop0) <= 1 || t.founded >= 1876, `${t.id} starts at pop0`);
    assert.ok(Math.abs(z - t.pop) <= 1, `${t.id} reaches its 1876 figure`);
  }
  const small = world.marketScale(s0, 'denver'), big = world.marketScale({ clock: { hour: hourOf(1876, 1, 1) } }, 'denver');
  assert.ok(small < big && big === 1, 'Omaha grows into its 1876 market');
  assert.ok(world.dockRate({ clock: { hour: hourOf(1876, 1, 1) } }, 'denver') > world.dockRate(s0, 'denver'), 'and its docks grow with it');
}
console.log('freight ok');
