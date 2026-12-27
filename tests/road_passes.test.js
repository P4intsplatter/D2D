// Passes that close for the season (2.0-alpha.18, docs/ROADS.md): the calendar, the planner's closures, the wait a
// wagon takes at a pass it reaches while shut, and the reason no road is open.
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
import { hourOf } from '../src/clock.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes']) data[n] = load(n);
for (const m of [stateMod, economy, travel, events, progression, contracts, repair, status, guards, mishaps, sim]) m.init(data);

const P = data.road_passes, R = data.roads;
const idxOf = (id) => P.passes.findIndex((p) => p.id === id);
const raton = idxOf('raton'), sierra = idxOf('sierra_carson');
assert.ok(raton >= 0 && sierra >= 0, 'the passes exist');

// the pass list matches the road network: each edge exists and carries the source key it was drafted with
for (const p of P.passes) {
  assert.ok(p.edges.length > 0, `${p.id} has edges`);
  for (const e of p.edges) assert.equal(R.edges[e.i][7], e.key, `${p.id}: edge ${e.i} is ${e.key}`);
  assert.ok(p.closed.every((m) => Number.isInteger(m) && m >= 1 && m <= 12), `${p.id}: months 1-12`);
  assert.ok(Array.isArray(p.summit) && p.summit.length === 2, `${p.id}: summit`);
}
assert.ok(!P.passes.some((p) => p.id === 'south_pass'), 'South Pass never closes, so it is not listed');

// the calendar: Raton shut in January and February; Carson route from November to April
assert.ok(travel.passClosedAt(raton, hourOf(1870, 1, 15)));
assert.ok(!travel.passClosedAt(raton, hourOf(1870, 3, 1)));
assert.ok(!travel.passClosedAt(raton, hourOf(1870, 12, 31)));
assert.equal(travel.passReopenAt(raton, hourOf(1870, 1, 15)), hourOf(1870, 3, 1), 'Raton reopens on 1 March');
assert.equal(travel.passReopenAt(raton, hourOf(1870, 7, 4)), hourOf(1870, 7, 4), 'an open pass reopens at once');
assert.equal(travel.passReopenAt(sierra, hourOf(1870, 11, 20)), hourOf(1871, 5, 1), 'the Carson route reopens on 1 May, across the year');

// a wagon on the Denver to Santa Fe road, in July (open) and in January (Raton shut)
const mk = (loc, hour) => {
  const s = { ...stateMod.newGame(2), wagons: [{ uid: 'w1', type_id: 'freight_wagon', hp: 100, guards: 0, cargo: {}, location: loc, trip: null }] };
  s.clock.hour = hour;
  return s;
};
{
  const s = mk('denver', hourOf(1870, 7, 1));
  const r = travel.startTrip(s, 'w1', 'santa_fe', s.clock.hour);
  assert.ok(r.ok, 'July: the trip starts');
  assert.ok(!(s.wagons[0].trip.waits || []).some(([at]) => travel.passClosedAt(raton, at)), 'July: no wait at a pass');
}
{
  const s = mk('denver', hourOf(1870, 1, 15));
  const q = travel.quote(s, 'w1', 'santa_fe', s.clock.hour);
  if (!q.road) {
    assert.equal(q.error, 'PASS_CLOSED', 'January: no road says why');
    assert.equal(q.pass, 'Raton Pass');
    assert.equal(q.reopens, 'March');
  }
  const r = travel.startTrip(s, 'w1', 'santa_fe', s.clock.hour);
  if (r.ok) {
    const trip = s.wagons[0].trip;
    const usesRaton = (trip.road.passes || []).some(([, i]) => i === raton);
    if (usesRaton) {
      const w = (trip.waits || []).find(([start]) => travel.passClosedAt(raton, start));
      assert.ok(w, 'January: a wagon that goes over Raton waits at it');
      assert.equal(w[0] + w[1], hourOf(1870, 3, 1), 'and waits until 1 March');
    }
  } else {
    assert.equal(r.error, 'PASS_CLOSED', 'January: or the trip says why it cannot start');
    assert.equal(r.pass, 'Raton Pass');
  }
}

// no wagon waits past a pass that is open when it leaves the pass: every pass wait ends when the pass reopens
// a wagon that reaches a shut pass waits at that pass until it reopens: the wait at the pass's position ends open
const waitAtPass = (trip, idx) => {
  const f = (kmAt) => trip.depart_h + (trip.eta_h - trip.depart_h - (trip.waits || []).reduce((s, [, h]) => s + h, 0)) * (kmAt / trip.road.km);
  for (const [kmAt, i] of trip.road.passes || []) {
    if (i !== idx) continue;
    let at = f(kmAt);
    for (let r = 0; r < 3; r++) at = f(kmAt) + (trip.waits || []).reduce((s, [st, h]) => s + (st <= at + 1e-6 ? h : 0), 0);
    const w = (trip.waits || []).find(([st]) => Math.abs(st - at) < 1e-3);
    if (w && travel.passClosedAt(idx, at)) return w;
  }
  return null;
};
for (const hour of [hourOf(1870, 1, 15), hourOf(1870, 2, 20), hourOf(1870, 12, 10), hourOf(1871, 1, 3)]) {
  const probe = mk('denver', hour);
  const towns = world.activeTowns(probe).map((t) => t.id);
  let checked = 0;
  for (const a of towns) for (const b of towns) {
    if (a === b) continue;
    const s = mk(a, hour);
    const r = travel.startTrip(s, 'w1', b, hour);
    if (!r.ok) { assert.ok(r.error === 'PASS_CLOSED' || r.error === 'NO_ROAD', `${a}-${b}: a reason`); continue; }
    const trip = s.wagons[0].trip;
    for (const [, idx] of trip.road.passes || []) {
      const w = waitAtPass(trip, idx);
      if (!w) continue;
      assert.ok(!travel.passClosedAt(idx, w[0] + w[1]), `${a}-${b} at ${hour}: the wait at ${P.passes[idx].name} ends when it reopens`);
      checked++;
    }
  }
  assert.ok(towns.length > 20, 'the probe covers the active towns');
  void checked;
}

// a reroute keeps the rule: a wagon leaving Denver in January on the way to Santa Fe is not sent over a shut Raton
{
  const s = mk('denver', hourOf(1870, 7, 1));
  const r = travel.startTrip(s, 'w1', 'santa_fe', s.clock.hour);
  assert.ok(r.ok);
  const w = s.wagons[0];
  const t = hourOf(1870, 1, 10);
  s.clock.hour = t;
  const rr = travel.reroute(s, 'w1', 'albuquerque', t);
  if (rr.ok) {
    const crossing = (w.trip.road.passes || []).find(([, i]) => i === raton);
    if (crossing) assert.ok((w.trip.waits || []).some(([start]) => travel.passClosedAt(raton, start)), 'rerouted over Raton: waits there');
  } else {
    assert.ok(['PASS_CLOSED', 'NO_ROAD'].includes(rr.error), 'the reroute says why it cannot go');
  }
  void r; void rr;
}

// the map marks every road a closed pass shuts, and passes that will be shut by the time the wagon arrives
{
  const mar = travel.passMarksAt(hourOf(1860, 3, 11)), jan = travel.passMarksAt(hourOf(1860, 1, 11)), jul = travel.passMarksAt(hourOf(1860, 7, 1));
  assert.deepEqual([...new Set(mar.map((m) => m.pass))], [sierra], 'March: only the Carson route is shut');
  assert.equal(jan.length, P.passes.filter((p) => p.closed.includes(1)).reduce((n, p) => n + p.edges.length, 0), 'January: every shut edge is marked, not one per pass');
  assert.equal(jul.length, 0, 'July: nothing is shut');
  for (const m of jan) assert.ok(m.at >= 0 && m.at < m.pts.length / 2, 'the summit is on the road');
  // the ways in, where the map draws a bar: both ends of a pass that shuts one piece of road
  const ways = (id) => jan.filter((m) => m.pass === idxOf(id)).map((m) => m.ways);
  for (const id of ['raton', 'sierra_carson', 'trinity_summit', 'siskiyou']) assert.deepEqual(ways(id), [[true, true]], `${id}: a way in at each end, also where two shut roads meet an open one`);
  assert.ok(ways('bear_river_divide').some((w) => !w[0] && !w[1]), 'Bear River Divide: pieces inside the closed stretch have no way in');
  assert.equal([...ways('lookout'), ...ways('mullan')].flat().filter(Boolean).length, 2, 'Lookout and Mullan join into one closed stretch in 1860: two ways in, not four');
  const oct = hourOf(1860, 10, 31) + 12, s = mk('san_francisco', oct);
  assert.equal(travel.passMarksAt(oct).length, 0, '31 October: the Carson route is still open');
  assert.deepEqual(travel.shutOnWay(s, 'w1', 'carson_city', oct), [sierra], 'but shut when a wagon gets there');
  assert.ok(travel.passMarksAt(oct, [sierra]).length > 0, 'so the map can mark it');
  assert.deepEqual(travel.shutOnWay(mk('sacramento', hourOf(1860, 7, 1)), 'w1', 'carson_city', hourOf(1860, 7, 1)), [], 'July: the way is open');
}

// a town that snow will shut in: known before the wagon is sent, and it agrees with what a wagon there can really do
{
  const leaves = (town, h) => { const s = mk(town, h); s.clock.hour = h; return data.towns.some((t) => t.id !== town && travel.canStart(s, 'w1', t.id, h).ok); };
  const at = travel.snowedIn('eureka', hourOf(1862, 12, 24) + 10);
  assert.ok(at && at.leaveBy !== null, 'Eureka, Christmas Eve: snow is coming, but there is still time to leave');
  assert.ok(leaves('eureka', at.leaveBy + 23), 'a wagon can leave to the last hour of the day it is told to leave by');
  assert.ok(!leaves('eureka', at.leaveBy + 47), 'and the next day it cannot');
  assert.ok(!leaves('eureka', at.until - 24) && leaves('eureka', at.until), 'it can leave again on the day it is told');
  assert.equal(travel.snowedIn('eureka', hourOf(1863, 1, 10)).leaveBy, null, 'arriving in January: shut in at once');
  assert.equal(travel.snowedIn('eureka', hourOf(1862, 12, 1)), null, 'a month ahead: no warning');
  assert.equal(travel.snowedIn('eureka', hourOf(1862, 7, 1)), null, 'July: no warning');
  assert.equal(travel.snowedIn('denver', hourOf(1862, 12, 24)), null, 'Denver always has a way out');
}

console.log('road_passes.test.js OK');
