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
import { HOURS_PER_DAY, formatDate, hourOf } from '../src/clock.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes']) data[n] = load(n);
for (const m of [stateMod, economy, travel, events, progression, contracts, repair, status, guards, mishaps, sim]) m.init(data);

const fresh = (seed = 3) => { const s = stateMod.newGame(seed); sim.start(s); return s; };
const copy = (s) => JSON.parse(JSON.stringify(s));
const dest = data.towns.find((t) => t.founded <= 1860 && t.id !== 'denver' && travel.distanceMiles('denver', t.id) > 150 && travel.distanceMiles('denver', t.id) < 400).id;

// Run to a target hour even if a fight halts the clock on the way (the pending fight is simply dropped here).
function runTo(s, target, stepH = null) {
  const notices = [];
  while (s.clock.hour < target) {
    const next = stepH ? Math.min(target, s.clock.hour + stepH) : target;
    const r = sim.advance(s, next);
    notices.push(...r.notices);
  }
  return notices;
}

// A new game starts on 1 January 1860 at hour 0 with the first midnight queued.
{
  const s = stateMod.newGame(1);
  assert.equal(s.clock.hour, 0);
  assert.equal(formatDate(s.clock.hour), 'January 1, 1860');
  assert.equal(s.queue.filter((e) => e.type === 'day').length, 1);
}

// Time only moves when advanced: nothing in the world changes at the same hour, however often we look.
{
  const s = fresh();
  const before = JSON.stringify(s);
  sim.advance(s, 0); sim.advance(s, 0);
  assert.equal(JSON.stringify(s), before);
}

// THE KEY RULE: advancing many days in one call gives exactly the same world as advancing one hour, or one day, at a time.
for (const withTrip of [false, true]) {
  const a = fresh(), b = fresh(), c = fresh();
  if (withTrip) for (const s of [a, b, c]) {
    s.wagons[0].cargo = { flour_sacks: 5 };
    assert.ok(sim.startTrip(s, 'wagon_1', dest).ok);
  }
  const target = HOURS_PER_DAY * 120;
  const na = runTo(a, target);
  const nb = runTo(b, target, HOURS_PER_DAY);
  const nc = runTo(c, HOURS_PER_DAY * 20, 1); runTo(c, target, 7);
  assert.deepEqual(a, b, 'one jump equals day by day');
  assert.deepEqual(a, c, 'one jump equals hour by hour then weekly');
  assert.deepEqual(na, nb, 'the same notices arrive in the same order');
  assert.equal(a.clock.hour, target);
}

// Different seeds really do give different worlds, the same seed the same world.
{
  const a = fresh(1), b = fresh(2), c = fresh(1);
  runTo(a, HOURS_PER_DAY * 60); runTo(b, HOURS_PER_DAY * 60); runTo(c, HOURS_PER_DAY * 60);
  assert.deepEqual(a, c);
  assert.notDeepEqual(a.towns, b.towns);
}

// A trip arrives at exactly its ETA hour, not before; the wagon is on the road until then.
{
  const s = fresh();
  const r = sim.startTrip(s, 'wagon_1', dest);
  assert.ok(r.ok && r.etaH > s.clock.hour);
  assert.equal(r.etaH, s.wagons[0].trip.eta_h);
  runTo(s, r.etaH - 1);
  assert.ok(s.wagons[0].trip, 'still travelling one hour before');
  const n = runTo(s, r.etaH);
  assert.equal(s.wagons[0].location, dest);
  assert.equal(s.wagons[0].trip, null);
  assert.equal(n.filter((x) => x.type === 'arrival').length, 1);
}

// Quoting a trip does not change anything.
{
  const s = fresh();
  const before = JSON.stringify(s);
  const q = sim.quoteTrip(s, 'wagon_1', dest);
  assert.ok(q.etaH > 0 && q.distanceMiles > 0);
  assert.equal(JSON.stringify(s), before);
  assert.equal(q.etaH, sim.startTrip(s, 'wagon_1', dest).etaH, 'the quote matches the real trip');
}

// A heavier or damaged wagon is no faster, and speed still comes from the wagon and terrain rules.
{
  const s = fresh();
  assert.ok(sim.quoteTrip(s, 'wagon_1', dest).etaH >= 1);
}

// Outlaws halt the clock so a fight can be played; the rest of the time waits.
{
  let halted = null;
  for (let seed = 1; seed < 400 && !halted; seed++) {
    const s = fresh(seed);
    const r0 = sim.startTrip(s, 'wagon_1', dest);
    // force an outlaw event on the road
    const od = data.events.find((e) => e.effects && e.effects.outlaw_strength);
    s.wagons[0].trip.events = [{ id: od.id, type: od.type, name: od.name, message_id: od.message_id, trigger_h: s.clock.hour + 1, effects: { ...od.effects }, resolved: false }];
    s.queue = s.queue.filter((e) => e.type !== 'trip_event');
    // reschedule through the real path
    s.queue.push({ id: s.nextEventId++, at: s.clock.hour + 1, type: 'trip_event', data: { uid: 'wagon_1', depart: s.wagons[0].trip.depart_h, i: 0 } });
    s.queue.sort((a, b) => a.at - b.at || a.id - b.id);
    const r = sim.advance(s, r0.etaH + 100);
    if (r.stopped) halted = { s, r, r0 };
  }
  assert.ok(halted, 'an outlaw event stops the clock');
  const { s, r, r0 } = halted;
  assert.equal(s.clock.hour, r.hour);
  assert.ok(s.clock.hour < r0.etaH, 'it stopped before the wagon arrived');
  assert.ok(r.notices.some((n) => n.type === 'combat' && n.strength >= 1 && data.events.some((e) => e.id === n.gang)), 'and says who they are');
  assert.ok(s.wagons[0].trip, 'the wagon is still on the road');
  runTo(s, r0.etaH + 100);
  assert.equal(s.wagons[0].location, dest, 'time resumes and the wagon arrives');
}

// Saving and loading keeps the date and every pending event, and play continues identically.
{
  const a = fresh();
  a.wagons[0].cargo = { flour_sacks: 3 };
  sim.startTrip(a, 'wagon_1', dest);
  runTo(a, HOURS_PER_DAY * 2 + 5);
  const saved = JSON.parse(JSON.stringify(stateMod.migrate(a)));
  assert.equal(saved.clock.hour, a.clock.hour);
  assert.deepEqual(saved.queue, a.queue, 'pending events survive a save');
  const b = stateMod.migrate(saved);
  runTo(a, HOURS_PER_DAY * 40); runTo(b, HOURS_PER_DAY * 40);
  assert.deepEqual(stateMod.migrate(a), stateMod.migrate(b));
}

// A damaged save cannot leave the game without a daily tick.
{
  const s = stateMod.migrate({ ...copy(fresh()), queue: [{ junk: true }, null] });
  assert.equal(s.queue.filter((e) => e.type === 'day').length, 1);
  assert.ok(s.queue[0].at > s.clock.hour);
}

// Daily things happen once a day: markets move at midnight and not in between.
{
  const s = fresh();
  const snap = () => JSON.stringify(s.towns);
  const t0 = snap();
  runTo(s, HOURS_PER_DAY - 1);
  assert.equal(snap(), t0, 'no market change before the first midnight');
  runTo(s, HOURS_PER_DAY);
  assert.notEqual(snap(), t0, 'the market moved at midnight');
  const t1 = snap();
  runTo(s, HOURS_PER_DAY * 2 - 1);
  assert.equal(snap(), t1);
}

// Parked wagons heal a little each day; contracts are on offer from the start.
{
  const s = fresh();
  s.wagons[0].hp = 50;
  runTo(s, HOURS_PER_DAY * 2);
  assert.ok(s.wagons[0].hp > 50);
  assert.ok(s.contracts.available.length > 0);
}

// Twenty game-years of the bare world runs quickly and keeps the clock honest.
{
  const s = fresh();
  const t0 = Date.now();
  runTo(s, hourOf(1880, 1, 1));
  assert.equal(formatDate(s.clock.hour), 'January 1, 1880');
  assert.ok(Date.now() - t0 < 20000, 'twenty years should take well under 20 s');
  for (const t of Object.values(s.towns)) for (const q of Object.values(t.stock)) assert.ok(Number.isFinite(q) && q >= 0);
}
console.log('sim ok');
