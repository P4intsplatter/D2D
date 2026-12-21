import { loadData, initEngine, simulate } from './tools/playtest.js';
const data = loadData();
const variants = {
  'Jan-Feb (as drafted)': data.road_passes,
  'January only': { ...data.road_passes, passes: data.road_passes.passes.map((x) => (x.closed.length === 2 && x.closed.includes(1) && x.closed.includes(2) ? { ...x, closed: [1] } : x)) },
  'no closures': null,
};
for (const [name, rp] of Object.entries(variants)) {
  const d = { ...data, road_passes: rp };
  initEngine(d);
  const net = [], trips = [];
  for (const seed of [101, 303, 505, 707, 909]) {
    const r = simulate({ data: d, seed, hours: 12, strategy: 'trader' });
    const c = r.checkpoints[r.checkpoints.length - 1];
    net.push(Math.round(c.netWorth ?? c.net ?? c.worth ?? 0)); trips.push(r.counters.trips);
  }
  const mean = net.reduce((a, b) => a + b, 0) / net.length;
  console.log(name.padEnd(22), '12h net', net.join(' '), 'mean', Math.round(mean), 'trips', trips.join(' '));
}
