// Work from the news (contracts.postWanted): a shortage in the paper puts well-paid notices up where the goods are made.
import assert from 'node:assert/strict';
import { loadData, initEngine } from '../tools/playtest.js';
import { rngFor } from '../src/clock.js';
import * as stateMod from '../src/state.js';
import * as sim from '../src/sim.js';
import * as economy from '../src/economy.js';
import * as travel from '../src/travel.js';
import * as haul from '../src/haul.js';
import * as happenings from '../src/happenings.js';
import * as contracts from '../src/contracts.js';

const data = loadData();
initEngine(data);
const DAY = 24, T = contracts.TUNING, copy = (x) => JSON.parse(JSON.stringify(x));
const good = (id) => data.goods.find((g) => g.id === id), nameOf = (id) => data.towns.find((t) => t.id === id).name;

// 1. every shortage has work, and no glut does
for (const t of data.happenings.types) assert.equal(Boolean(t.wanted), t.mult > 1, t.id);

// 2. a year of news: each notice is for goods its town makes, can be carried and delivered, pays, and the paper names its town
{
  let notices = 0, told = 0;
  const by = {}, s = stateMod.newGame(3); sim.start(s);
  for (let d = 1; d <= 365; d++) {
    const had = new Set(s.contracts.available.map((c) => c.id));
    sim.advance(s, d * DAY);
    const now = s.clock.hour;
    for (const c of s.contracts.available.filter((x) => x.ev && !had.has(x.id))) {
      const e = s.happenings.find((x) => x.id === c.ev), type = happenings.typeOf(e.type), g = good(c.goodId), mi = travel.directMiles(c.fromId, c.toId, now);
      notices++; by[c.by] = (by[c.by] || 0) + 1;
      assert.ok(e.on && c.toId === e.town && type.goods.includes(c.goodId) && economy.produces(c.fromId, c.goodId), c.id);
      assert.ok(c.qty >= 1 && c.qty <= s.towns[c.fromId].stock[c.goodId], `${c.id}: the town has that many`);
      assert.ok(haul.canTake(g.haul === 1 ? 'buckboard' : g.haul === 2 ? 'farm_wagon' : 'freight_wagon', c.goodId, c.qty), `${c.id}: fits the first wagon that may buy it`);
      assert.ok(mi <= T.wantedMiles && c.deadlineDays * T.milesPerDay >= mi + T.milesPerDay, `${c.id}: time enough`);
      assert.ok(c.reward > 1.25 * c.qty * economy.getPrice(s, c.fromId, c.goodId, 'buy'), `${c.id}: pays well`);
      assert.ok(c.until_h > now && c.until_h <= e.until_h && c.minLevel === 1);
      assert.equal(c.title, type.wanted.title.replace('{town}', nameOf(e.town)));
    }
    for (const x of s.press.items.filter((y) => y.h === now && y.k === 'event')) {
      const at = s.contracts.available.filter((c) => c.ev === x.ev).map((c) => nameOf(c.fromId));
      assert.ok(at.length <= T.wantedTowns);
      if (at.length) { told++; assert.ok(at.every((n) => x.t.split('see the board in ')[1].includes(n)), x.t); assert.match(x.t, /government agent is paying well for aid|Local merchants need a restock/); }
      else assert.ok(!x.t.includes('see the board'), 'no promise without a notice');
    }
    const perTown = {}; for (const c of s.contracts.available) if (!c.ev) perTown[c.fromId] = (perTown[c.fromId] || 0) + 1;
    assert.ok(Object.values(perTown).every((n) => n <= T.perTown), 'ordinary work keeps to its own places');
  }
  assert.ok(notices > 25 && told > 12, `${notices} notices from ${told} headlines`);
  assert.ok(by.agent > 0 && by.merchant > 0, JSON.stringify(by));
}

// 3. taken, delivered and paid like any other; the notice survives a save; a second look at the same event posts nothing new
{
  const s = stateMod.newGame(3), w = s.wagons[0]; sim.start(s);
  sim.advance(s, 150 * DAY);
  s.contracts.available = s.contracts.available.filter((c) => !c.ev);
  const now = s.clock.hour, e = { id: `ore_strike:denver:${now}`, type: 'ore_strike', town: 'denver', start_h: now, until_h: now + 20 * DAY }, type = happenings.typeOf(e.type), goods = happenings.goodsAt(type, 'denver');
  const make = (st) => contracts.postWanted(st, e, type, goods, now, rngFor(1, 'x')), twin = copy(s), towns = make(s);
  assert.ok(towns.includes('pueblo'), 'Pueblo makes salt pork, next door');
  assert.deepEqual(make(twin), towns); assert.deepEqual(twin.contracts, s.contracts, 'the same each time');
  assert.deepEqual(make(s), [], 'once only');
  assert.deepEqual(stateMod.migrate(copy(s)).contracts, s.contracts, 'kept in the save');
  const id = `${e.id}:pueblo`;
  assert.match(contracts.accept(s, id, now).error, /need a wagon in Pueblo/);
  w.location = 'pueblo'; w.trip = null;
  const v = contracts.view(s, now, 'pueblo').available.find((c) => c.id === id);
  assert.deepEqual([v.by, v.locked, v.needs], ['merchant', false, null]);
  assert.equal(contracts.accept(s, id, now).ok, true);
  w.cargo = { [v.goodId]: v.qty }; w.location = 'denver';
  const cash = w.cash;
  assert.equal(contracts.deliver(s, w.uid, id, now + DAY).ok, true);
  assert.equal(w.cash, cash + v.reward);
  // a glut asks for nothing
  assert.deepEqual(contracts.postWanted(s, { id: 'g', type: 'salmon_run', town: 'portland', until_h: now + 99 }, happenings.typeOf('salmon_run'), ['dried_salmon'], now, rngFor(1, 'y')), []);
}
console.log('wanted.test.js OK');
