// Fords and ferries (2.0-alpha.19, docs/ROADS.md): the river data, the wait a wagon takes at a ford (by size, scaled by its
// cost scale, longer in snowmelt), and the ferry fee paid from the wagon's cash, refused when it cannot pay.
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

const A = data.road_attrs, RULES = data.road_rules, R = data.roads;
const SIZES = A.fordSizes;
const scaleOf = (id) => data.wagons.find((w) => w.id === id).road_cost_scale;
const HOURS = RULES.fords.hours;

// ---- the data ----
assert.deepEqual(SIZES, ['small', 'medium', 'large'], 'three ford sizes, by index');
assert.deepEqual(A.ferries.map((e) => R.crossings[e]).sort(), ['Columbia River crossing', 'Galveston Bay narrow ferry approach'], 'the two ferries are the Galveston Bay and Columbia crossings');
for (const [e, list] of Object.entries(A.fords)) {
  assert.ok(!A.ferries.includes(Number(e)), `edge ${e}: a ferry is not also a ford`);
  const km = R.edges[Number(e)][4];
  for (const [at, size, river] of list) {
    assert.ok(at >= 0.5 && at <= km - 0.5, `edge ${e} ${river}: a ford sits inside the edge (${at} of ${km} km)`);
    assert.ok(size >= 0 && size <= 2, `edge ${e} ${river}: size is small, medium or large`);
    assert.ok(typeof river === 'string' && river.length > 0, `edge ${e}: the river has a name`);
  }
}
assert.ok(HOURS.small < HOURS.medium && HOURS.medium < HOURS.large, 'bigger rivers cost more hours');
assert.ok(RULES.fords.snowmelt.mult >= 1, 'snowmelt is never shorter');

// a wagon on a road, at a town, at a game hour
const mk = (loc, hour, type = 'freight_wagon', extra = {}) => {
  const s = { ...stateMod.newGame(2), wagons: [{ uid: 'w1', type_id: type, hp: 100, guards: 0, cargo: {}, cash: 1e9, location: loc, trip: null, ...extra }] };
  s.clock.hour = hour;
  return s;
};

// the towns, and the shortest road from each to each in July 1870 (no pass shut): find roads with fords and with ferries
const probe = mk('denver', hourOf(1870, 7, 1));
const towns = world.activeTowns(probe).map((t) => t.id);
let fordRoad = null, ferryRoad = null;
for (const a of towns) for (const b of towns) {
  if (a === b || (fordRoad && ferryRoad)) continue;
  const s = mk(a, hourOf(1870, 7, 1), 'freight_wagon', { cargo: {} });
  const q = travel.quote(s, 'w1', b, s.clock.hour);
  const road = q.road;
  if (!road) continue;
  if (!fordRoad && (road.fords || []).length >= 2) fordRoad = { a, b, road };
  if (!ferryRoad && (road.ferries || []).length >= 1) ferryRoad = { a, b, road };
}
assert.ok(fordRoad, 'some road in the 1870 network crosses two or more fords');
assert.ok(ferryRoad, 'some road in the 1870 network takes a ferry');

// ---- the ford waits ----
// the Buckboard (cost scale 0) is never held at a ford
{
  const s = mk(fordRoad.a, hourOf(1870, 7, 1), 'buckboard');
  assert.ok(travel.startTrip(s, 'w1', fordRoad.b, s.clock.hour).ok, 'the Buckboard starts');
  assert.ok(!(s.wagons[0].trip.waits || []).length, 'the Buckboard waits at no ford');
}
// a freight wagon (cost scale 0.5) waits at each ford by its size times the scale, once per ford, in July
const expectedFords = (road, month) => road.fords.reduce((sum, [, size]) => {
  const melt = RULES.fords.snowmelt.months.includes(month) ? RULES.fords.snowmelt.mult : 1;
  return sum + HOURS[SIZES[size]] * melt * scaleOf('freight_wagon');
}, 0);
{
  const s = mk(fordRoad.a, hourOf(1870, 7, 1));
  assert.ok(travel.startTrip(s, 'w1', fordRoad.b, s.clock.hour).ok, 'July: the freight wagon starts');
  const trip = s.wagons[0].trip;
  const waited = (trip.waits || []).reduce((t, [, h]) => t + h, 0);
  assert.ok(Math.abs(waited - expectedFords(trip.road, 7)) < 1e-6, `July: waits add up to the fords (${waited} vs ${expectedFords(trip.road, 7)})`);
  assert.equal(travel.hoursBetween(s, 'w1', fordRoad.a, fordRoad.b, s.clock.hour), trip.eta_h - trip.depart_h, 'the time between towns counts the fords');
}
// in May the rivers are high: the same crossings take longer
{
  const s = mk(fordRoad.a, hourOf(1870, 5, 10));
  assert.ok(travel.startTrip(s, 'w1', fordRoad.b, s.clock.hour).ok, 'May: the freight wagon starts');
  const trip = s.wagons[0].trip;
  const waited = (trip.waits || []).reduce((t, [, h]) => t + h, 0);
  assert.ok(Math.abs(waited - expectedFords(trip.road, 5)) < 1e-6, `May: snowmelt doubles the ford hours (${waited})`);
}

// ---- the ferry fee ----
{
  // the Buckboard pays nothing
  const s = mk(ferryRoad.a, hourOf(1870, 7, 1), 'buckboard');
  assert.equal(travel.ferryFee(s, 'w1', ferryRoad.road), 0, 'the Buckboard crosses free');
}
{
  // a freight wagon with cargo pays per hundredweight, times the cost scale, per crossing
  const cargo = { hard_tack: 400 }; // 400 x 15 lb = 6000 lb = 60 cwt
  const s = mk(ferryRoad.a, hourOf(1870, 7, 1), 'freight_wagon', { cargo });
  const n = ferryRoad.road.ferries.length;
  const want = Math.round(n * 60 * RULES.ferries.fee_per_cwt * scaleOf('freight_wagon'));
  assert.equal(travel.ferryFee(s, 'w1', ferryRoad.road), want, 'the fee is per cwt of cargo, per crossing, times the cost scale');
  const cashBefore = s.wagons[0].cash;
  const r = travel.startTrip(s, 'w1', ferryRoad.b, s.clock.hour);
  assert.ok(r.ok, 'the wagon that can pay starts');
  assert.equal(s.wagons[0].cash, cashBefore - want, 'the fee comes out of the wagon\'s cash when the leg starts');
}
{
  // an empty wagon pays nothing even on a ferry road
  const s = mk(ferryRoad.a, hourOf(1870, 7, 1), 'freight_wagon', { cargo: {} });
  assert.equal(travel.ferryFee(s, 'w1', ferryRoad.road), 0, 'an empty wagon pays no ferry fee');
}
{
  // a wagon that cannot pay is refused and stays where it is
  const cargo = { hard_tack: 400 };
  const s = mk(ferryRoad.a, hourOf(1870, 7, 1), 'freight_wagon', { cargo, cash: 0 });
  const r = travel.startTrip(s, 'w1', ferryRoad.b, s.clock.hour);
  assert.equal(r.ok, false, 'no money, no crossing');
  assert.equal(r.error, 'NO_MONEY_FOR_FERRY', 'the refusal says why');
  assert.equal(s.wagons[0].trip, null, 'no trip started');
  assert.equal(s.wagons[0].location, ferryRoad.a, 'the wagon stays at its town');
  assert.equal(s.wagons[0].cash, 0, 'and pays nothing');
}

console.log('fords and ferries: ok');
