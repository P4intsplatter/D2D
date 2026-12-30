// Leaving town: buying is instant, then the load waits for the crew, is paid for (3%), or is packed for Sundries.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadData, initEngine } from '../tools/playtest.js';
import * as stateMod from '../src/state.js';
import * as sim from '../src/sim.js';
import * as economy from '../src/economy.js';
import * as fleet from '../src/fleet.js';
import * as loading from '../src/loading.js';

const data = loadData(); initEngine(data);
const TO = 'pueblo', good = 'picks_shovels', wt = data.goods.find((g) => g.id === good).weight;
const game = (qty = 12) => {
  const s = stateMod.newGame(5); sim.start(s); const w = s.wagons[0]; w.cash = 5000; s.towns.denver.stock[good] = 40;
  const r = qty ? sim.placeOrder(s, w.uid, { kind: 'buy', good, qty, limit: 0 }) : null;
  return { s, w, r };
};
const run = (s, h) => { const n = []; const end = s.clock.hour + h; while (s.clock.hour < end) n.push(...sim.advance(s, end).notices); return n; };

{ // a big purchase is instant and has to be loaded; the fee is 3% of what it cost
  const { s, w, r } = game();
  assert.equal(r.instant.units, 12); assert.equal(r.timed, 0); assert.equal(w.jobs, undefined); assert.equal(w.cargo[good], 12);
  const q = loading.quote(s, w.uid);
  assert.ok(q.needed && q.canPack); assert.equal(q.lbs, 12 * wt);
  assert.equal(q.fee, Math.max(5, Math.round(q.value * 0.03)));
  assert.equal(loading.TUNING.slow, 7.5); assert.equal(q.hours, Math.ceil(7.5 * 6 * 12 * wt / 800), '7.5 times the hours in wagons.json'); assert.equal(q.bundles, 2);
  // selling some back here shrinks the load; a small deal needs none
  economy.sellUnit(s, w, 'denver', good); loading.removed(w, good); assert.equal(loading.quote(s, w.uid).lbs, 11 * wt);
  const small = game(1); assert.equal(loading.quote(small.s, small.w.uid).needed, false);
  assert.ok(sim.depart(small.s, small.w.uid, TO).ok && small.w.trip, 'nothing to load: it leaves at once');
}

{ // waiting: the crew loads, trading is off, the wagon leaves by itself, and a save in the middle keeps it going
  const g = game(); const q = loading.quote(g.s, g.w.uid);
  const r = sim.depart(g.s, g.w.uid, TO); assert.ok(r.ok && r.loading); assert.equal(r.hours, q.hours);
  assert.equal(sim.placeOrder(g.s, g.w.uid, { kind: 'sell', good, qty: 1 }).error, 'WAGON_LOADING');
  assert.equal(sim.depart(g.s, g.w.uid, TO).error, 'WAGON_LOADING');
  const s = stateMod.migrate(JSON.parse(JSON.stringify(g.s))), w = s.wagons[0];
  run(s, q.hours - 1); assert.ok(!w.trip && w.loading);
  const n = run(s, 1); assert.ok(n.some((x) => x.type === 'left')); assert.equal(w.trip.to, TO); assert.ok(!w.loading && !w.fresh && !w.sundries);
  // called off: it stays put, and the whole load is still to do
  const c = game(); sim.depart(c.s, c.w.uid, TO); run(c.s, 1); assert.ok(sim.stopLoading(c.s, c.w.uid).ok); run(c.s, 30);
  assert.equal(c.w.location, 'denver'); assert.equal(loading.quote(c.s, c.w.uid).lbs, 12 * wt);
}

{ // hired hands: paid, gone at once; without the money nothing changes
  const { s, w } = game(); const q = loading.quote(s, w.uid), cash = w.cash;
  const r = sim.depart(s, w.uid, TO, 'shortest', 'hands'); assert.ok(r.ok && w.trip); assert.equal(cash - w.cash, q.fee); assert.ok(!w.sundries);
  const p = game(); p.w.cash = 1; assert.equal(sim.depart(p.s, p.w.uid, TO, 'shortest', 'hands').error, 'HANDS_NEED_CASH'); assert.ok(p.w.cash === 1 && !p.w.trip);
}

{ // packing: one try for each departure, kept through a save; Sundries sell anywhere but where they were packed
  const { s, w } = game();
  assert.equal(sim.startPacking(s, w.uid).bundles, 2); assert.equal(sim.startPacking(s, w.uid).ok, false);
  assert.equal(stateMod.migrate(JSON.parse(JSON.stringify(s))).wagons[0].packTried, true);
  const load = economy.cargoLoad(w);
  assert.ok(sim.depart(s, w.uid, TO, 'shortest', 'packed').ok); assert.deepEqual(w.sundries, { denver: 2 });
  assert.deepEqual(economy.cargoLoad(w), load, 'no weight, no room');
  assert.deepEqual(stateMod.migrate(JSON.parse(JSON.stringify(s))).wagons[0].sundries, { denver: 2 });
  w.trip = null; w.location = 'denver'; assert.equal(loading.sellSundries(s, w.uid).error, 'NO_SUNDRIES');
  w.location = TO; const cash = w.cash, r = loading.sellSundries(s, w.uid);
  assert.equal(r.money, 2 * loading.TUNING.sundriesPrice); assert.equal(w.cash, cash + r.money); assert.equal(w.sundries, undefined);
  assert.ok(!w.packTried, 'the next load gets its own try');
}

{ // a load that cannot leave when it is ready (the wagon broke down): kept, with word to the player
  const { s, w } = game(); const h = sim.depart(s, w.uid, TO).hours; run(s, h - 1); w.hp = 1; // just before it is ready: a night in town would mend it
  const n = run(s, 1).find((x) => x.type === 'held'); assert.equal(n.result.error, 'WAGON_TOO_DAMAGED');
  assert.ok(!w.loading && w.location === 'denver' && w.cargo[good] === 12); assert.equal(loading.quote(s, w.uid).needed, false);
}

{ // a wagon with Sundries aboard is not empty; every wagon at a full load stays within 2 to 4 bundles
  const { s, w } = game(0); s.wagons.push({ ...JSON.parse(JSON.stringify(w)), uid: 'w2' }); w.sundries = { denver: 1 };
  assert.equal(fleet.sellQuote(s, w.uid).reason, 'HAS_CARGO');
  for (const t of data.wagons) assert.ok(t.bundles >= 2 && t.bundles <= 4 && t.load_hours >= 6 && t.load_hours <= 11);
}

{ // the packing game: every item has its picture, listed for offline play, and the four metals are gone
  const page = fs.readFileSync(new URL('../minigames/packing/index.html', import.meta.url), 'utf8'), sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const [, f] of page.matchAll(/'art\/([\w.]+)'/g)) { assert.ok(fs.existsSync(new URL(`../minigames/packing/art/${f}`, import.meta.url)), f); assert.ok(sw.includes(`"${f}"`), `${f} in PRECACHE`); }
  assert.ok(!/Gold Bars|Copper Ingots|Silver Bullion|Iron Ore/.test(page));
}
console.log('loading.test.js OK');
