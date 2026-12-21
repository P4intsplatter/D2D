import { loadData, initEngine, simulate } from './tools/playtest.js';
const data = loadData();
for (const withPasses of [true, false]) {
  const d = { ...data, road_passes: withPasses ? data.road_passes : null };
  initEngine(d);
  const out = [];
  for (const seed of [101, 303, 505, 707, 909]) {
    const r = simulate({ data: d, seed, hours: 4, strategy: 'trader' });
    out.push(seed + ':' + r.counters.trips);
  }
  console.log(withPasses ? 'with passes ' : 'without passes', out.join('  '));
}