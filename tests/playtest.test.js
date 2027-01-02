// Balance regression guard: a bot plays the real engine for a few hours and must land inside generous bounds.
// If this fails after a change to economy, awards, wagons, combat or travel, run `npm run playtest` and look at
// the curve before loosening a bound. Bounds are wide on purpose: they catch blow-ups (an $800 start turning into
// millions) and stalls, not small tuning shifts.
import assert from 'node:assert/strict';
import { loadData, initEngine, simulate, STRATEGIES } from '../tools/playtest.js';

const data = loadData();
initEngine(data);

// deterministic for a given seed
{
  const a = simulate({ data, seed: 101, hours: 1, strategy: 'trader' });
  const b = simulate({ data, seed: 101, hours: 1, strategy: 'trader' });
  assert.deepEqual(a.final, b.final);
  assert.deepEqual(a.counters, b.counters);
}

// invariants hold and the pace is sane. These traders pay for hands: since a crew takes five times as long to load (29 Dec 2026), nobody
// in a hurry waits for it. Waiting every time costs about a third of the net after 4 h (median 6.5k, was 9.9k) and half the trips.
const nets4h = [], farms = [];
for (const seed of [101, 303, 505, 707, 909]) {
  const r = simulate({ data, seed, hours: 4, strategy: 'trader', load: 'hands' });
  const at = (h) => r.checkpoints.find((c) => c.h >= h);
  assert.ok(r.invariants.cashOk && r.invariants.hpOk && r.invariants.finite, `invariants, seed ${seed}`);
  // alpha.11 (roads, $2,000 start, Denver-Pueblo-Las Vegas trails open in 1860): measured 106 and 79 trips in 4 h,
  // net 8.7k and 12.4k at 4 h, farm wagon at 1.0 and 0.9 h, freight wagon at 4.3 and 3.9 h.
  // alpha.18: the passes close January and February, which are the first four hours of a game, so the floor is 50 (54 at the
  // lowest measured seed; 80-100 without the closures)
  // the roads' own danger and weather (29 Dec 2026): 20 games, median 61.5 trips as before, lowest 46 (it was 51); nobody stuck
  assert.ok(r.counters.trips > 40, `bot actually plays, seed ${seed}`);
  assert.ok(r.counters.softlockH < 5 * 12, `no soft-lock, seed ${seed}`);
  // alpha.7: the nearest town is 89 miles from Denver (it was 28), so there are fewer trips (78-108 in 4 h over 5 seeds) and the
  // second wagon comes at 1.3-2.6 h.
  // 2.0 economy (finite markets, timed handling, wages): measured medians are about 5k at 2 h, 18k at 4 h and
  // 80k after one game year (12 h); a perfect-play bot levels off near 150k and stays there for 20 game years.
  assert.ok(at(2).net > 1_000 && at(2).net < 60_000, `net after 2h ${at(2).net}, seed ${seed}`);
  assert.ok(at(2).level >= 2 && at(2).level <= 12, `level after 2h ${at(2).level}, seed ${seed}`);
  // four hours: no runaway economy, no stall. alpha.15 (road junctions): seeds 101-909 measured 4.3k, 10.1k, 8.2k, 13.5k,
  // 12.5k; seed 101 idles about 500 game hours early, so one game is held to a stall floor and the median to 8k.
  assert.ok(r.final.net > 3_000 && r.final.net < 150_000, `net after 4h ${r.final.net}, seed ${seed}`);
  nets4h.push(r.final.net);
  // the first bigger wagon is earned, not bought on the first day, and not a long wait either. Moving Up (it costs $2,200, was $900):
  const farm = r.milestones.buy_farm_wagon;
  // skills bought with points (2 Jan 2027): 15 games, median 2.3 h (it was 2.5), slowest 4.3 h, so one game may miss it in four hours
  assert.ok(farm === undefined || (farm >= 1.0 && farm <= 4.0), `farm wagon at ${farm}h, seed ${seed}`);
  if (farm) farms.push(farm);
}
assert.ok(farms.length >= 3, `a farm wagon within 4h in ${farms.length} of 5 games`);
{
  const m = [...nets4h].sort((a, b) => a - b)[2];
  // alpha.18: the first four hours fall in the January and February closures (median 6.9k; 13.3k without them).
  // The full game year is held to the same bound as before (see below), so this only guards the early window.
  // skills bought with points: 15 games, median 7.2k (it was 9.6k), lowest 3.9k
  assert.ok(m > 5_000, `median net after 4h ${m} over five seeds`);
}

// one game year of perfect play stays in a believable range, and the freight wagon comes within it
{
  const r = simulate({ data, seed: 101, hours: 12, strategy: 'trader', load: 'hands' });
  assert.ok(r.invariants.cashOk && r.invariants.finite, 'invariants over a game year');
  // skills bought with points: 15 games, median 43k (it was 82k), 34k to 53k; the freight wagon at 6.0 to 8.4 h, median 7.4 (it was 5.3)
  assert.ok(r.final.net > 25_000 && r.final.net < 300_000, `net after a game year ${r.final.net}`);
  const freight = r.milestones.buy_freight_wagon;
  // alpha.15 (road junctions), 15 seeds: median 3.9 h (3.7 without junctions), slowest 6.1 h (5.4); this seed 5.2 h
  assert.ok(freight >= 1.0 && freight <= 9.0, `freight wagon at ${freight}h`);
}

// every strategy runs without breaking the engine
for (const name of Object.keys(STRATEGIES)) {
  const r = simulate({ data, seed: 7, hours: 1, strategy: name });
  assert.ok(r.invariants.cashOk && r.invariants.hpOk && r.invariants.finite, `${name} invariants`);
}

console.log('playtest.test.js OK');
