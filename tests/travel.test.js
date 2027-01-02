import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as travel from '../src/travel.js';
import * as progression from '../src/progression.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = { towns: load('towns'), wagons: load('wagons'), roads: load('roads') };
travel.init(data); progression.init({ skills: load('skills') });

const T0 = 24 * 365 * 10; // 1870: every game town has a road by then
const mkState = (typeId = 'buckboard', location = 'denver') => ({
  version: 1, seed: 1, cash: 500, level: 1, xp: 0, skills: {},
  wagons: [{ uid: 'w1', type_id: typeId, hp: 80, guards: 0, cargo: {}, location, trip: null }],
  towns: {}, contracts: { active: [], available: [] }, clock: { hour: T0, speed: 1 }, log: [],
});

const dest = data.towns.find((t) => t.id !== 'denver' && t.founded <= 1870 && travel.distanceMiles('denver', t.id) > 100);

// distance as the crow flies: symmetric, zero to self, positive between towns; the road is at least as long
{
  assert.equal(travel.distanceMiles('denver', 'denver'), 0);
  const d = travel.distanceMiles('denver', dest.id);
  assert.ok(d > 0);
  assert.equal(d, travel.distanceMiles(dest.id, 'denver'));
  const s0 = mkState();
  const road = travel.roadMiles(s0, 'denver', dest.id);
  assert.ok(road >= d * 0.999, 'a road is never shorter than the straight line');
  assert.ok(Math.abs(road - travel.roadMiles(s0, dest.id, 'denver')) < 1e-6, 'roads are the same length both ways');
}

// progress is 0 at depart and 1 at ETA, and lands the wagon at ETA
{
  const s = mkState();
  const r = travel.startTrip(s, 'w1', dest.id, T0);
  assert.equal(r.ok, true);
  const w = s.wagons[0];
  assert.equal(w.location, null);
  assert.equal(w.trip.from, 'denver');
  assert.equal(w.trip.to, dest.id);
  assert.equal(w.trip.depart_h, T0);
  assert.equal(w.trip.eta_h, r.etaH);
  assert.ok(r.etaH > T0);

  const p0 = travel.progress(s, 'w1', T0);
  assert.equal(p0.fraction, 0);
  assert.equal(p0.arrived, false);
  assert.ok(w.trip, 'still travelling at depart');

  const mid = travel.progress(s, 'w1', T0 + (r.etaH - T0) / 2);
  assert.ok(mid.fraction > 0.49 && mid.fraction < 0.51);
  assert.equal(mid.arrived, false);

  const p1 = travel.progress(s, 'w1', r.etaH);
  assert.equal(p1.fraction, 1);
  assert.equal(p1.arrived, true);
  assert.equal(w.trip, null);
  assert.equal(w.location, dest.id);
}

// startTrip error cases
{
  const s = mkState();
  assert.equal(travel.startTrip(s, 'nope', dest.id, T0).ok, false);
  assert.equal(travel.startTrip(s, 'w1', 'denver', T0).error, 'SAME_TOWN');
  assert.equal(travel.startTrip(s, 'w1', 'atlantis', T0).error, 'INVALID_DESTINATION');
  assert.equal(travel.startTrip(s, 'w1', dest.id, T0).ok, true);
  assert.equal(travel.startTrip(s, 'w1', dest.id, T0).error, 'WAGON_ALREADY_IN_TRANSIT');
}

// speed uses the wagon's speed_mph and terrain_mult
{
  const s = mkState('buckboard');
  const def = data.wagons.find((w) => w.id === 'buckboard');
  for (const terrain of Object.keys(def.terrain_mult)) {
    const expected = Math.max(0.5, def.speed_mph * def.terrain_mult[terrain]);
    assert.ok(Math.abs(travel.speedFor(s, 'w1', terrain) - expected) < 1e-9, `speed on ${terrain}`);
  }
  // unknown terrain falls back to a multiplier of 1
  assert.ok(Math.abs(travel.speedFor(s, 'w1', 'swamp') - def.speed_mph) < 1e-9);

  // a slower terrain gives a later ETA for the same distance
  const terrains = Object.entries(def.terrain_mult).sort((a, b) => a[1] - b[1]);
  const [slow] = terrains[0];
  const [fast] = terrains[terrains.length - 1];
  assert.ok(def.terrain_mult[slow] < def.terrain_mult[fast]);
  assert.ok(travel.speedFor(s, 'w1', slow) < travel.speedFor(s, 'w1', fast));
}

// a Pioneer travels faster
{
  const a = mkState();
  const b = mkState();
  b.ranks = { trailcraft: 3 };
  assert.ok(travel.speedFor(b, 'w1', 'plains') > travel.speedFor(a, 'w1', 'plains'));
}

// and so does a Vaquero
{
  const a = mkState();
  const b = mkState();
  b.ranks = { animal_handling: 3 };
  assert.ok(travel.speedFor(b, 'w1', 'plains') > travel.speedFor(a, 'w1', 'plains'));
}

// trip terrain is the destination town's terrain
{
  const town = data.towns.find((t) => t.terrain === 'mountain' && t.founded <= 1870);
  const s = mkState('buckboard', 'denver');
  const r = travel.startTrip(s, 'w1', town.id, T0);
  const mph = travel.speedFor(mkState(), 'w1', 'mountain');
  const miles = travel.roadMiles(s, 'denver', town.id);
  assert.ok(Math.abs(r.miles - miles) < 1e-9, 'the trip is as long as its road');
  const expectedH = Math.max(1, Math.ceil(miles / mph));
  assert.equal(r.etaH - T0, expectedH, 'whole game hours on the road');
}

console.log('travel.test.js OK');
