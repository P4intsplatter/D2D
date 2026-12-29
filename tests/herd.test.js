// Livestock running alongside a full wagon (src/herd.js): when it is allowed, what it weighs, and what a trip can cost.
import assert from 'node:assert/strict';
import { loadData, initEngine } from '../tools/playtest.js';
import * as stateMod from '../src/state.js';
import * as sim from '../src/sim.js';
import * as economy from '../src/economy.js';
import * as loading from '../src/loading.js';
import * as travel from '../src/travel.js';
import { hourOf } from '../src/clock.js';
import { mulberry32 } from '../src/config.js';
import * as herd from '../src/herd.js';

const data = loadData(); initEngine(data);
const cow = 'range_cattle', ox = 'draft_oxen', mule = 'trail_mules', flour = 'cornmeal';
const good = (id) => data.goods.find((g) => g.id === id);
const game = () => {
  const s = stateMod.newGame(5); sim.start(s); const w = s.wagons[0]; w.cash = 50000;
  Object.assign(s.towns.denver.stock, { [cow]: 9, [ox]: 9, [mule]: 9, [flour]: 60 }); // more would fill the warehouse
  return { s, w };
};
const buy = (g, id, qty = 1, alongside = false) => sim.placeOrder(g.s, g.w.uid, { kind: 'buy', good: id, qty, limit: 0, alongside });
const sell = (g, id) => assert.ok(economy.sellUnit(g.s, g.w, 'denver', id).ok);
const reload = (s) => stateMod.migrate(JSON.parse(JSON.stringify(s)));

{ // a buckboard (70 cu ft) takes one cow; the next ones only if they may run alongside, four at most, all kinds together
  const g = game(); buy(g, cow);
  const load = economy.cargoLoad(g.w);
  assert.equal(buy(g, cow).instant.units, 0, 'full'); sim.cancelOrder(g.s, g.w.uid, null);
  assert.equal(herd.places(g.w, cow), 4);
  assert.equal(buy(g, cow, 3, true).instant.units, 3); assert.equal(buy(g, mule, 1, true).instant.units, 1, 'another kind');
  assert.equal(g.w.cargo[cow], 4); assert.deepEqual(g.w.herd, { [cow]: 3, [mule]: 1 }); assert.equal(herd.total(g.w), 4);
  assert.deepEqual(economy.cargoLoad(g.w), load, 'no weight and no room on the wagon');
  assert.equal(herd.places(g.w, cow), 0);
  assert.equal(buy(g, cow, 1, true).instant.units, 0, 'four is the most');
  sim.cancelOrder(g.s, g.w.uid, null);
  assert.equal(loading.quote(g.s, g.w.uid).lbs, good(cow).weight, 'only the one aboard has to be loaded');
  assert.deepEqual(reload(g.s).wagons[0].herd, g.w.herd, 'kept in a save');
}

{ // only livestock, and only with livestock aboard: a wagon full of flour cannot take a cow along
  const g = game(); buy(g, flour, 60);
  assert.ok(economy.cargoLoad(g.w).volume > 0); assert.equal(herd.places(g.w, cow), 0); assert.equal(herd.places(g.w, flour), 0);
}

{ // room on the wagon is used first: an animal that fits is never put alongside, and one that ran alongside goes aboard
  const g = game(); buy(g, cow, 1, true); assert.equal(g.w.herd, undefined);
  buy(g, cow, 2, true); assert.equal(herd.walking(g.w, cow), 2);
  sell(g, cow); assert.equal(g.w.cargo[cow], 2); assert.equal(herd.walking(g.w, cow), 1, 'the ones alongside are sold first');
  sell(g, cow); assert.equal(g.w.herd, undefined);
  const h = game(); buy(h, mule); buy(h, cow, 1, true); sell(h, mule); assert.equal(h.w.herd, undefined, 'the cow has the wagon to itself now');
}

{ // cargo that is gone, however it went, is never counted
  const g = game(); buy(g, cow); buy(g, cow, 3, true); g.w.cargo[cow] = 2;
  assert.equal(herd.walking(g.w, cow), 2); delete g.w.cargo[cow]; assert.equal(herd.total(g.w), 0); assert.equal(reload(g.s).wagons[0].herd, undefined);
  buy(g, cow); assert.equal(g.w.herd, undefined); assert.equal(economy.cargoLoad(g.w).weight, good(cow).weight);
}

{ // a trip: one in five loses one animal, never more, and never without any alongside; the same game always goes the same way
  const trip = (seed, alongside) => {
    const g = game(); g.s.seed = seed; buy(g, cow); if (alongside) buy(g, cow, 4, true);
    assert.ok(sim.depart(g.s, g.w.uid, 'pueblo', 'shortest', 'hands').ok);
    g.w.trip.events = []; // only the road itself
    const n = []; while (g.w.trip) n.push(...sim.advance(g.s, g.s.clock.hour + 1).notices);
    return { lost: n.filter((x) => x.type === 'stock_lost'), left: g.w.cargo[cow], w: g.w };
  };
  let lost = 0; const told = new Set(), N = 400;
  for (let seed = 1; seed <= N; seed++) {
    const r = trip(seed, true);
    assert.ok(r.lost.length <= 1); assert.equal(r.left, 5 - r.lost.length); assert.equal(herd.walking(r.w, cow), 4 - r.lost.length);
    for (const x of r.lost) { lost++; told.add(x.text); assert.equal(x.good, cow); }
  }
  assert.ok(lost / N > 0.14 && lost / N < 0.26, `lost one on ${lost} of ${N} trips`);
  assert.deepEqual([...told].sort(), [...herd.STORIES].sort(), 'all three stories are told');
  for (let seed = 1; seed <= 40; seed++) assert.equal(trip(seed, false).lost.length, 0);
  assert.deepEqual(trip(9, true).lost, trip(9, true).lost);
}

{ // cattle trails: the chance shrinks by the share of the trip's miles on them, to none on a trip wholly on trails
  const rate = (trail) => { let lost = 0; const rng = mulberry32(3); for (let i = 0; i < 4000; i++) if (herd.rollLoss({ cargo: { [cow]: 5 }, herd: { [cow]: 4 } }, rng, trail)) lost++; return lost / 4000; };
  assert.ok(Math.abs(rate(0) - 0.2) < 0.02 && Math.abs(rate(0.5) - 0.1) < 0.02); assert.equal(rate(1), 0);

  const at = (from, to, y) => { const s = stateMod.newGame(5); s.clock.hour = hourOf(y, 7, 10); s.wagons[0].location = from; assert.ok(travel.startTrip(s, s.wagons[0].uid, to).ok); return { s, w: s.wagons[0] }; };
  assert.ok(travel.trailShare(at('dodge_city', 'san_antonio', 1882).w.trip) > 0.98, 'the Western Trail');
  assert.equal(travel.trailShare(at('denver', 'pueblo', 1882).w.trip), 0);
  const { s, w } = at('dodge_city', 'san_antonio', 1882), half = Math.round((w.trip.depart_h + w.trip.eta_h) / 2); // sent on elsewhere: the trail behind it still counts
  assert.ok(travel.reroute(s, w.uid, 'galveston', half).ok);
  const total = travel.tripMiles(w.trip), share = travel.trailShare(w.trip);
  assert.ok(w.trip.trailBefore > 250 && share >= w.trip.trailBefore / total - 1e-9 && share < 1, `${share} of ${total} miles`);
  assert.equal(travel.trailShare(reload(s).wagons[0].trip), share, 'and it is kept in the save');
  delete w.trip.road.mix; delete w.trip.trailBefore; assert.equal(travel.trailShare(w.trip), 0, 'a trip from an old save');
}
console.log('herd.test.js OK');
