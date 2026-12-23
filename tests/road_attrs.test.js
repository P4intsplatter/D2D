// Road attributes (2.0-alpha.16, docs/ROADS.md): terrain areas and road classes built into data/road_attrs.json;
// time and wear along the road; route options (shortest by default, fastest, easiest on the wagon).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as travel from '../src/travel.js';
import * as repair from '../src/repair.js';
import * as routes from '../src/routes.js';
import { build, terrainLookup, classOf } from '../tools/build_road_attrs.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = { towns: load('towns'), wagons: load('wagons'), roads: load('roads'), road_attrs: load('road_attrs'), road_rules: load('road_rules'), road_dangers: load('road_dangers'), road_passes: load('road_passes') };
const regions = load('road_regions');
travel.init(data); repair.init(data);
const KM = routes.KM_PER_MILE;

const T0 = 24 * 365 * 10; // 1870
const mkState = (typeId = 'buckboard', location = 'denver') => ({
  version: 1, seed: 1, cash: 500, level: 1, xp: 0, skills: {},
  wagons: [{ uid: 'w1', type_id: typeId, hp: repair.maxHp({ type_id: typeId }), guards: 0, cargo: {}, location, trip: null }],
  towns: {}, contracts: { active: [], available: [] }, clock: { hour: T0, speed: 1 }, log: [],
});

// the built file: up to date, one row per road edge, terrain km adding up to the edge's km
{
  assert.deepEqual(build(), data.road_attrs, 'data/road_attrs.json is up to date (node tools/build_road_attrs.js)');
  assert.equal(data.road_attrs.edges.length, data.roads.edges.length);
  data.road_attrs.edges.forEach((row, i) => {
    const sum = row.slice(1).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - data.roads.edges[i][4]) < 0.002, `edge ${i}: terrain km add up to its km`);
  });
}

// terrain areas agree with the game towns' own terrain (river towns aside; Redding sits on the valley floor)
{
  const at = terrainLookup(regions);
  for (const t of data.towns) {
    if (t.terrain === 'river' || t.id === 'redding') continue;
    assert.equal(at([t.lon, t.lat]), t.terrain, `${t.id} is ${t.terrain} in road_regions.json`);
  }
  assert.equal(at([-108.9, 42.35]), 'plains', 'South Pass stays an easy crossing');
}

// road classes come from the map's sources: national historic trails are main roads, cattle trails are trails
{
  const rules = data.road_rules;
  assert.equal(classOf(rules, 'oregon', 'wagon'), 'main');
  assert.equal(classOf(rules, 'connectivity-corridors', 'wagon'), 'wagon');
  assert.equal(classOf(rules, 'cattle', 'cattle'), 'trail');
}

// every road found now carries its mix; distances are unchanged by it
{
  const r = travel.roadBetween('denver', 'santa_fe', T0);
  assert.ok(r.mix, 'a road has a mix');
  const mixKm = Object.values(r.mix).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(mixKm - r.km) < 0.05, `the mix covers the road (${mixKm} vs ${r.km})`);
}

// time: the Buckboard is never slowed by lesser roads; a mule team is, so its trip on the same road takes longer than
// its plain speed alone would give
{
  const s = mkState('buckboard'), road = travel.roadBetween('denver', 'santa_fe', T0);
  const byTerrain = Object.entries(road.mix).reduce((h, [k, km]) => h + km / KM / travel.speedFor(s, 'w1', k.split('|')[0]), 0);
  assert.equal(travel.roadHours(s, 'w1', road, 'santa_fe'), Math.max(1, Math.ceil(byTerrain - 1e-9)), 'Buckboard: terrain speed only');
  const m = mkState('mule_team');
  const plain = Object.entries(road.mix).reduce((h, [k, km]) => h + km / KM / travel.speedFor(m, 'w1', k.split('|')[0]), 0);
  assert.ok(travel.roadHours(m, 'w1', road, 'santa_fe') > Math.ceil(plain), 'a mule team is slowed on wagon roads and trails');
}

// another way (Dev Tools note, 23 Dec 2026): Portland to The Dalles goes up the river, or round the south of Mount Hood
{
  const s = mkState('buckboard', 'portland'), q = travel.quote(s, 'w1', 'the_dalles', T0), rows = q.options.filter((o) => !o.dup);
  assert.deepEqual(rows.map((o) => o.kind), ['shortest', 'other'], 'the best roads all go up the river: one choice, and another way');
  assert.deepEqual(rows[0].same, ['fastest', 'easiest', 'safest']);
  const south = (road) => { for (let i = 0; i < road.pts.length; i += 2) if (road.pts[i] > -121.9 && road.pts[i] < -121.6 && road.pts[i + 1] < 45.4) return true; return false; };
  assert.ok(south(rows[1].road) && !south(rows[0].road));
  assert.ok(rows[1].distanceMiles <= rows[0].distanceMiles * travel.OTHER_WAY.maxLonger);
  const r = travel.startTrip(s, 'w1', 'the_dalles', T0, 'other');
  assert.ok(r.ok && Math.abs(r.miles - rows[1].distanceMiles) < 1e-6 && south(s.wagons[0].trip.road), 'the wagon takes the road the list showed');
  // from the road it is still offered, or not, without upsetting anything; and where there is no other way, the shortest is taken
  assert.ok(travel.quote(s, 'w1', 'olympia', T0 + 5).options.length >= 4);
  assert.ok(travel.reroute(s, 'w1', 'olympia', T0 + 5, 'other').ok);
  // two games with the same wagon at the same hour on different roads never see each other's answer
  const fresh = (from) => { const g = mkState('buckboard', from); travel.startTrip(g, 'w1', 'the_dalles', T0); return travel.quote(g, 'w1', 'portland', T0 + 3).options.map((o) => o.distanceMiles); };
  const alone = fresh('olympia'); fresh('walla_walla');
  assert.deepEqual(fresh('olympia'), alone);
  const d = mkState(), none = travel.quote(d, 'w1', 'pueblo', T0);
  assert.ok(!none.options.some((o) => o.kind === 'other'));
  assert.equal(travel.startTrip(d, 'w1', 'pueblo', T0, 'other').miles, none.distanceMiles);
  assert.equal(d.wagons[0].trip.route, undefined);
}

// route options: shortest is never longer, fastest never slower, easiest never wears more; identical ones merge
for (const type of ['buckboard', 'freight_wagon', 'mule_team']) {
  for (const [a, b] of [['denver', 'santa_fe'], ['santa_fe', 'tucson'], ['denver', 'salt_lake_city'], ['omaha', 'galveston']]) {
    const s = mkState(type, a);
    const q = travel.quote(s, 'w1', b, T0);
    const o = Object.fromEntries(q.options.map((x) => [x.kind, x]));
    assert.ok(o.shortest && o.fastest && o.easiest, `${type} ${a}-${b}: three options`);
    assert.ok(o.shortest.distanceMiles <= o.fastest.distanceMiles + 1e-6 && o.shortest.distanceMiles <= o.easiest.distanceMiles + 1e-6, `${a}-${b}: shortest is shortest`);
    assert.ok(o.fastest.etaH <= o.shortest.etaH && o.fastest.etaH <= o.easiest.etaH, `${type} ${a}-${b}: fastest is fastest`);
    assert.ok(o.easiest.wear <= o.shortest.wear + 1e-9 && o.easiest.wear <= o.fastest.wear + 1e-9, `${a}-${b}: easiest wears least`);
    assert.equal(q.kind, 'shortest', 'the shortest by default');
    for (const x of q.options) if (x.dup) assert.ok(q.options.some((y) => !y.dup && y.same.includes(x.kind)), 'a merged option is noted on the one it matches');
  }
}
{
  const s = mkState('freight_wagon', 'santa_fe');
  const q = travel.quote(s, 'w1', 'tucson', T0, 'easiest');
  assert.equal(q.kind, 'easiest');
  assert.ok(q.distanceMiles > travel.quote(s, 'w1', 'tucson', T0).distanceMiles, 'Santa Fe-Tucson: the easiest road keeps to the main road and is longer');
}

// a trip by a chosen route uses that road; wear is charged on arrival, never below 1 HP
{
  const s = mkState('freight_wagon', 'santa_fe');
  const q = travel.quote(s, 'w1', 'tucson', T0, 'easiest');
  const r = travel.startTrip(s, 'w1', 'tucson', T0, 'easiest');
  assert.ok(r.ok);
  const w = s.wagons[0];
  assert.equal(w.trip.route, 'easiest');
  assert.ok(Math.abs(w.trip.road.km - q.road.km) < 1e-6 && w.trip.eta_h === q.etaH);
  const hp0 = w.hp, trip = w.trip;
  const lost = travel.wearOnArrival(w, trip);
  // a wear share above what the wagon has left is cut at the floor (road_rules wear.minHp)
  const expect = Math.min(q.wear * repair.maxHp(w), hp0 - Math.min(hp0, Number(data.road_rules.wear.minHp) || 1));
  assert.ok(Math.abs(lost - expect) < 0.02, `wear charged (${lost} HP for ${q.wear}, expected ${expect})`);
  assert.ok(w.hp < hp0);
  w.hp = 2; travel.applyWear(w, 0.9);
  assert.equal(w.hp, 1, 'wear never takes a wagon below 1 HP');
  w.hp = 0.5; travel.applyWear(w, 0.5);
  assert.equal(w.hp, 0.5, 'nor lower than it already is');
}

// rerouting charges the wear of the stretch already travelled
{
  const s = mkState('buckboard', 'denver');
  travel.startTrip(s, 'w1', 'santa_fe', T0);
  const w = s.wagons[0], full = travel.roadWear(w.trip.road), half = T0 + Math.round((w.trip.eta_h - T0) / 2);
  const hp0 = w.hp;
  assert.ok(travel.reroute(s, 'w1', 'albuquerque', half).ok);
  const lost = hp0 - w.hp;
  assert.ok(lost > 0 && lost < full * repair.maxHp(w), `part of the road's wear (${lost} HP)`);
}

// a trip saved before road attributes (no mix) still runs, and does not wear
{
  const s = mkState('buckboard', 'denver');
  travel.startTrip(s, 'w1', 'pueblo', T0);
  const w = s.wagons[0];
  delete w.trip.road.mix;
  assert.equal(travel.roadWear(w.trip.road), 0);
  assert.equal(travel.wearOnArrival(w, w.trip), 0);
}

// the bot and hired hands take the shortest road: hoursBetween is the shortest road's time
{
  const s = mkState('mule_team', 'denver');
  const q = travel.quote(s, 'w1', 'santa_fe', T0);
  assert.equal(travel.hoursBetween(s, 'w1', 'denver', 'santa_fe', T0), q.options.find((o) => o.kind === 'shortest').etaH - T0);
}

console.log('road_attrs.test.js OK');
