// Each road's own danger and weather (src/road_settings.js, 29 Dec 2026): they come from the drawing, they change a trip as
// they should, and Try a trip on the drawing page (tools/road_plan.js) says what the game says.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as travel from '../src/travel.js';
import * as repair from '../src/repair.js';
import * as routes from '../src/routes.js';
import { hourOf } from '../src/clock.js';
import { DANGER, WEATHER, HARD, settingsOf, weatherPerKm, dragOf } from '../src/road_settings.js';
import { planTrip } from '../tools/road_plan.js';
import { drawnRoads } from '../tools/build_roads.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8')), data = {};
for (const n of ['towns', 'wagons', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes']) data[n] = load(n);
travel.init(data); repair.init(data);
const stateAt = (location, type_id, hour) => ({ version: 1, seed: 1, cash: 500, level: 1, xp: 0, skills: {}, wagons: [{ uid: 'w1', type_id, hp: 100, guards: 0, cargo: {}, location, trip: null }], towns: {}, contracts: { active: [], available: [] }, clock: { hour, speed: 1 }, log: [] });

// every edge carries its road's settings
{
  const drawn = new Map(drawnRoads().map((r) => [r.n, r]));
  data.roads.edges.forEach((e, i) => { const r = drawn.get(e[5]); assert.equal(data.road_attrs.classes[data.road_attrs.edges[i][0]], [r.kind, r.danger, r.weather, r.hard].join('|'), `road ${r.n}`); });
}

// the numbers: weather averages about 1 over the year, a key without settings is a usual road under the weather of its land
{
  for (const [k, w] of Object.entries(WEATHER)) { assert.equal(w.months.length, 12); const mean = w.months.reduce((a, b) => a + b, 0) / 12; assert.ok(mean > 0.95 && mean < 1.35, `${k}: ${mean}`); }
  const plain = settingsOf('mountain|wagon');
  assert.ok(plain.danger === DANGER.usual && plain.hard === HARD.usual && plain.sky === 'cold');
  assert.equal(weatherPerKm('plains|main|usual|cold|severe', 1), WEATHER.cold.months[0] * 2, 'a road set to cold is cold on the plains too');
  assert.equal(dragOf('desert|main', 1), 1, 'mild weather never speeds a wagon up');
  assert.ok(dragOf('desert|main', 7) > 1);
}

// danger by setting, on the same stretch of road; and the season
{
  const road = (label) => ({ km: 100, mix: { [`plains|wagon|${label}`]: 100 }, zones: {} }), of = (label, month = 7) => travel.roadDanger(road(label), hourOf(1882, month, 10));
  const chance = (d) => of(`${d}|land|usual`).dangerChance;
  assert.ok(chance('patrolled') < chance('usual') && chance('usual') < chance('risky') && chance('risky') < chance('notorious'));
  assert.ok(of('usual|cold|usual', 1).weatherChance > 4 * of('usual|cold|usual', 7).weatherChance, 'cold roads are worst in winter');
  assert.ok(of('usual|hot|usual', 7).weatherChance > 4 * of('usual|hot|usual', 1).weatherChance, 'hot roads in summer');
  assert.deepEqual(Object.keys(of('usual|cold|usual').weather), ['mountain'], 'what happens on a cold road is mountain weather');
  assert.deepEqual(Object.keys(of('usual|cold|usual').ground), ['plains'], 'outlaws go by the ground');
  assert.ok(travel.roadWear(road('usual|hot|severe'), hourOf(1882, 7, 10)) > travel.roadWear(road('usual|hot|severe'), hourOf(1882, 1, 10)));
}

// Try a trip on the drawing page and the game's own quote: the same routes and the same figures
{
  const net = { roads: data.roads, attrs: data.road_attrs, passes: data.road_passes, label: data.roads.edges.map((e) => e[5]) }, wagonOf = (id) => data.wagons.find((w) => w.id === id);
  let compared = 0;
  for (const [year, month] of [[1862, 1], [1870, 7], [1882, 5], [1888, 11]]) {
    const now = hourOf(year, month, 10) + 8, ids = data.towns.filter((t) => t.founded <= year).map((t) => t.id);
    for (let i = 0; i < ids.length; i++) {
      const from = ids[i], to = ids[(i * 7 + 3) % ids.length], type = ['buckboard', 'freight_wagon', 'mule_team'][i % 3]; if (from === to) continue;
      const q = travel.quote(stateAt(from, type, now), 'w1', to, now), plan = planTrip({ net, from, to, year, month, wagon: wagonOf(type), rules: data.road_rules, dangers: data.road_dangers }), where = `${year}/${month} ${type} ${from}-${to}`;
      const mine = q.options.filter((o) => !o.dup);
      assert.deepEqual(mine.map((o) => [o.kind, ...o.same]), plan.options.map((o) => [o.kind, ...o.same]), where);
      mine.forEach((o, k) => { const p = plan.options[k]; compared++;
        assert.ok(Math.abs(o.road.km - p.km) < 0.01 && Math.abs(o.etaH - now - p.hours) < 0.01 && Math.abs(o.wear - p.wear) < 1e-4, `${where} ${o.kind}: ${o.road.km} km ${o.etaH - now} h ${o.wear} / ${p.km} ${p.hours} ${p.wear}`);
        assert.ok(Math.abs(o.danger.dangerChance - p.danger.chance) < 1e-3 && Math.abs(o.danger.weatherChance - p.weather.chance) < 1e-3, `${where} ${o.kind}: danger and weather`); });
    }
  }
  assert.ok(compared > 100, `${compared} routes compared`);
}

console.log('Road settings verified, and the drawing page agrees with the game.');
