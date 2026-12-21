// Small deals are instant, big ones take dock time (optionally with hired hands); rerouting on the road; arrival stops;
// hub towns never go bust; moods are slow.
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
import * as agent from '../src/agent.js';
import { HOURS_PER_DAY, hourOf } from '../src/clock.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes']) data[n] = load(n);
for (const m of [stateMod, economy, travel, events, progression, contracts, repair, status, guards, mishaps, sim, world, jobs, upkeep, agent]) m.init(data);
const T = 'denver';
const fresh = (seed = 3) => { const s = stateMod.newGame(seed); sim.start(s); return s; };
const hours = (s, n) => { for (let i = 0; i < n; i++) sim.advance(s, s.clock.hour + 1); };
const runTo = (s, h) => { while (s.clock.hour < h) sim.advance(s, h); };
const loaded = (s, cargo) => { const w = s.wagons[0]; w.location = T; w.cargo = cargo; w.cost = Object.fromEntries(Object.keys(cargo).map((g) => [g, 3])); return w; };

// ---- the rule: worth $50 or less is instant; bigger: 3 items at once, the rest takes time ----
{
  const s = fresh();
  const w = loaded(s, { cornmeal: 3, hard_tack: 40 });
  const small = sim.quoteOrder(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 3 });
  assert.ok(small.value <= jobs.HANDLING.freeValue && small.timed === 0 && small.instant === 3, 'a small sale is all instant');
  const t = loaded(s, { picks_shovels: 12 });
  const big = sim.quoteOrder(s, t.uid, { kind: 'sell', good: 'picks_shovels', qty: 12 });
  assert.ok(big.value > 50, `12 picks are worth more than $50 (${big.value})`);
  assert.equal(big.instant, 3); assert.equal(big.timed, 9);
  assert.ok(big.hours >= 1 && big.handsHours >= 1 && big.handsHours <= big.hours);
  assert.ok(big.handsCost >= jobs.HANDLING.handsMin);
  assert.equal(sim.quoteOrder(s, t.uid, { kind: 'sell', good: 'picks_shovels', qty: 0 }).ok, false);
}

// ---- a small sale happens at once, with no job and no clock needed ----
{
  const s = fresh();
  const w = loaded(s, { cornmeal: 3 }); w.cash = 0;
  const h0 = s.clock.hour;
  const r = sim.placeOrder(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 3 });
  assert.equal(r.ok, true);
  assert.equal(r.instant.units, 3); assert.equal(r.timed, 0);
  assert.equal(w.cargo.cornmeal, undefined); assert.equal(w.jobs, undefined);
  assert.ok(w.cash > 0 && s.clock.hour === h0, 'paid at once, no game time passed');
  assert.equal(sim.placeOrder(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 1 }).error, 'INSUFFICIENT_CARGO');
}

// ---- a big sale: three items at once, the rest on the clock ----
function bigSale(hands) {
  const s = fresh();
  const w = loaded(s, { picks_shovels: 14 }); w.cash = 100;
  const r = sim.placeOrder(s, w.uid, { kind: 'sell', good: 'picks_shovels', qty: 14 }, { hands });
  return { s, w, r };
}
{
  const { s, w, r } = bigSale(false);
  assert.equal(r.ok, true); assert.equal(r.instant.units, 3); assert.equal(r.timed, 11);
  assert.equal(w.cargo.picks_shovels, 11, 'only three went at once');
  assert.equal(w.jobs[0].qty, 11); assert.ok(!w.jobs[0].hands);
  let n = 0; while (w.jobs) { hours(s, 1); n++; assert.ok(n < 100); }
  assert.equal(w.cargo.picks_shovels, undefined);
  const crewHours = n;

  const h = bigSale(true);
  assert.equal(h.r.ok, true); assert.ok(h.w.jobs[0].hands);
  const cost = sim.quoteOrder(fresh(), h.w.uid, { kind: 'sell', good: 'picks_shovels', qty: 14 }).handsCost;
  assert.ok(cost >= 5);
  let m = 0; while (h.w.jobs) { hours(h.s, 1); m++; assert.ok(m < 100); }
  assert.ok(m <= crewHours, `hired hands are not slower (${m} vs ${crewHours} h)`);
  // and a wagon with no money cannot hire them, nor does anything else happen
  const p = fresh(); const q = loaded(p, { picks_shovels: 14 }); q.cash = 1;
  const bad = sim.placeOrder(p, q.uid, { kind: 'sell', good: 'picks_shovels', qty: 14 }, { hands: true });
  assert.equal(bad.ok, false); assert.equal(bad.error, 'HANDS_NEED_CASH');
  assert.equal(q.cargo.picks_shovels, 14, 'nothing was sold'); assert.equal(q.cash, 1);
}

// ---- reroute: a wagon on the road can be sent somewhere else from where it is ----
{
  const s = fresh();
  const w = s.wagons[0];
  const first = sim.startTrip(s, w.uid, 'santa_fe'); assert.ok(first.ok);
  const oldEta = first.etaH;
  runTo(s, s.clock.hour + Math.floor((oldEta - s.clock.hour) / 3)); // a third of the way
  assert.ok(w.trip && w.trip.to === 'santa_fe');
  const where = travel.tripPoint(w.trip, s.clock.hour);
  assert.equal(sim.reroute(s, w.uid, 'santa_fe').error, 'SAME_DESTINATION');
  assert.equal(sim.reroute(s, w.uid, 'nowhere').ok, false);
  assert.equal(sim.reroute(s, w.uid, 'deadwood').error, 'TOWN_NOT_FOUNDED');
  assert.equal(sim.reroute(s, w.uid, 'yankton').error, 'NO_ROAD', 'Yankton has no wagon road in 1860 (it opens in 1861)');
  const q = sim.quoteTrip(s, w.uid, 'omaha');
  const r = sim.reroute(s, w.uid, 'omaha');
  assert.equal(r.ok, true);
  assert.equal(r.etaH, q.etaH, 'the quote matched');
  assert.ok(Math.abs(w.trip.origin.lon - where.lon) < 1e-6 && Math.abs(w.trip.origin.lat - where.lat) < 1e-6, 'the new leg starts where the wagon was');
  assert.ok(Math.abs(w.trip.road.pts[0] - where.lon) < 1e-4 && Math.abs(w.trip.road.pts[1] - where.lat) < 1e-4, 'and its road starts there too');
  assert.ok(Math.abs(travel.tripPoint(w.trip, s.clock.hour).lon - where.lon) < 1e-4, 'the wagon does not jump when it turns');
  assert.equal(w.trip.to, 'omaha'); assert.ok(w.trip.milesBefore > 0);
  const queued = s.queue.filter((e) => e.data && e.data.uid === w.uid && (e.type === 'arrive' || e.type === 'trip_event'));
  assert.ok(queued.every((e) => e.data.depart === w.trip.depart_h), 'old trip events are gone');
  assert.equal(queued.filter((e) => e.type === 'arrive').length, 1);
  // it ends up in Omaha, not Santa Fe, and gets credit for the miles it really travelled
  const xp0 = s.xp;
  runTo(s, r.etaH + 1);
  assert.equal(w.location, 'omaha'); assert.equal(w.trip, null);
  assert.ok(s.xp >= xp0);
  // heading straight back to where it came from works too
  const x = fresh(); const v = x.wagons[0];
  sim.startTrip(x, v.uid, 'santa_fe'); hours(x, 20);
  assert.equal(sim.reroute(x, v.uid, 'denver').ok, true, 'turn back to the start');
  // and rerouting is deterministic however time is advanced afterwards
  const a = fresh(7), b = fresh(7);
  for (const z of [a, b]) { sim.startTrip(z, z.wagons[0].uid, 'santa_fe'); hours(z, 10); sim.reroute(z, z.wagons[0].uid, 'omaha'); }
  runTo(a, a.clock.hour + HOURS_PER_DAY * 30);
  for (let i = 0; i < HOURS_PER_DAY * 30; i++) sim.advance(b, b.clock.hour + 1);
  assert.deepEqual(a, b);
  const saved = stateMod.migrate(JSON.parse(JSON.stringify(x)));
  assert.deepEqual(saved.wagons[0].trip, x.wagons[0].trip, 'the rerouted trip survives a save');
}

// ---- stopping on arrival (so the player can look around) is optional and exact ----
{
  const mk = () => { const s = fresh(); sim.startTrip(s, s.wagons[0].uid, 'fort_kearny'); return s; };
  const a = mk(), eta = a.wagons[0].trip.eta_h;
  let all = [], guard = 0;
  while (!all.some((n) => n.type === 'arrival') && guard++ < 10) all.push(...sim.advance(a, eta + 50, { stopOnArrival: true }).notices); // (a fight on the way can halt it first)
  assert.ok(all.some((n) => n.type === 'arrival'));
  assert.equal(a.clock.hour, eta, 'the clock stops at the arrival hour');
  assert.equal(a.wagons[0].location, 'fort_kearny');
  const b = mk(); let got = false;
  for (let g = 0; g < 10 && b.clock.hour < eta + 50; g++) { const r2 = sim.advance(b, eta + 50); if (r2.notices.some((n) => n.type === 'arrival')) got = true; }
  assert.equal(b.clock.hour, eta + 50, 'without the option the clock runs straight on'); assert.ok(got);
}

// ---- hub towns never go bust; moods are slow ----
{
  const hubs = ['san_francisco', 'salt_lake_city', 'denver'];
  assert.ok(hubs.every((id) => status.isHub(id)));
  const s = fresh(11);
  for (const id of hubs) s.towns[id].mood = { kind: 'bust', until_h: 1e9 }; // even a forced bust has no effect
  for (const id of hubs) assert.notEqual(status.townStatus(s, id, 0), 'bust');
  let booms = 0, bustsElsewhere = 0, longest = 0, shortest = Infinity;
  for (const id of hubs) delete s.towns[id].mood;
  const seen = new Map();
  for (let d = 0; d < 365 * 6; d++) {
    runTo(s, s.clock.hour + HOURS_PER_DAY);
    for (const id of hubs) { const st = status.townStatus(s, id, s.clock.hour); assert.notEqual(st, 'bust', `${id} went bust`); if (st === 'boom') booms++; }
    for (const [id, ts] of Object.entries(s.towns)) {
      const m = ts.mood; if (!m || !(m.until_h > s.clock.hour)) continue;
      if (hubs.includes(id)) assert.equal(m.kind, 'boom');
      const key = id + m.until_h;
      if (!seen.has(key)) { seen.set(key, true); if (m.kind === 'bust') bustsElsewhere++; const len = (m.until_h - s.clock.hour) / HOURS_PER_DAY; longest = Math.max(longest, len); shortest = Math.min(shortest, len); }
    }
  }
  assert.ok(booms > 0, 'hubs do get booms');
  assert.ok(bustsElsewhere > 0, 'ordinary towns still go bust');
  assert.ok(shortest >= 28 && longest <= 61, `moods last 30-60 days (saw ${shortest.toFixed(0)}-${longest.toFixed(0)})`);
  assert.ok(seen.size < 40 * 6 * 365 * 0.02, 'and are not constant');
  const mi = status.moodInfo(s, 'denver', s.clock.hour); assert.ok(mi === null || (mi.kind === 'boom' && mi.daysLeft >= 1));
}
console.log('orders ok');
