// routes.js: the road network from the map freeze (data/roads.json). Checks the handoff's connectivity figures, the
// junction rules (towns only, and only once founded), shapes, symmetry and rerouting from mid-road.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as routes from '../src/routes.js';
import { build } from '../tools/build_roads.js';

const load = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const roads = load('data/roads.json');
const gameTowns = load('data/towns.json');
const mapTowns = load('map/data/towns.geojson').features.map((f) => f.properties);
routes.init(roads);

// Partition of the given towns into road-connected groups in `year`.
function groups(year, ids) {
  const left = new Set(ids), out = [];
  while (left.size) {
    const [first] = left, reach = new Set(routes.reachable(year, first));
    const g = [...left].filter((id) => id === first || reach.has(id));
    g.forEach((id) => left.delete(id)); out.push(g.sort());
  }
  return out.sort((a, b) => b.length - a.length);
}
const activeMap = (y) => mapTowns.filter((t) => t.founded <= y).map((t) => t.id);
const activeGame = (y) => gameTowns.filter((t) => t.founded <= y).map((t) => t.id);

// The handoff's figures for all 75 markets, on the map's own dates (no game overrides): 35 of 44 together in 1860 (a seven-town
// Texas/northern Mexico cluster, Pueblo and Yankton alone), then every active market connected from 1861 to 1890.
routes.init(build({ useOverrides: false, junctions: false }));
{
  const g = groups(1860, activeMap(1860));
  assert.equal(activeMap(1860).length, 44);
  assert.equal(g[0].length, 35);
  assert.deepEqual(g.slice(1).map((x) => x.length).sort(), [1, 1, 7]);
  assert.ok(g.some((x) => x.length === 1 && x[0] === 'pueblo') && g.some((x) => x.length === 1 && x[0] === 'yankton'));
  assert.ok(g.find((x) => x.length === 7).includes('galveston'));
  for (let y = 1861; y <= 1890; y++) assert.equal(groups(y, activeMap(y)).length, 1, `all map markets connected in ${y}`);
  assert.equal(routes.find(1860, 'denver', 'pueblo'), null, 'on the map dates Pueblo has no wagon road in 1860');
}
routes.init(roads);

// The game's overrides (data/road_overrides.json): Denver-Pueblo and Pueblo-Las Vegas open in 1860, so Pueblo joins the
// main network and Denver reaches Santa Fe directly; City of Kansas-Dallas opens in 1860, so Texas joins too. Only fictional trails may be moved.
{
  assert.ok(roads.overrides.length >= 1);
  const g = groups(1860, activeMap(1860));
  assert.equal(g[0].length, 43, 'Pueblo and the Texas/northern Mexico cluster join the main network in 1860');
  assert.ok(g[0].includes('pueblo') && g[0].includes('galveston'));
  assert.ok(routes.find(1860, 'omaha', 'galveston'), 'Omaha reaches Galveston in 1860 by City of Kansas-Dallas');
  assert.ok(g.some((x) => x.length === 1 && x[0] === 'yankton'), 'Yankton still has no road in 1860');
  assert.ok(Math.abs(routes.km(1860, 'denver', 'pueblo') / routes.KM_PER_MILE - 118) < 2, 'Denver-Pueblo is 118 miles');
  assert.ok(routes.km(1860, 'denver', 'santa_fe') / routes.KM_PER_MILE < 450, 'Denver-Santa Fe goes by Pueblo');
  const feats = load('map/data/routes.geojson').features;
  for (const o of roads.overrides) assert.ok(feats.some((f) => f.properties.sourceId === o.sourceId && f.properties.sourceKey === o.sourceKey && f.properties.basis === 'gameplay-corridor'), `override ${o.sourceKey} is a fictional trail`);
}

// Junctions where roads cross (2.0-alpha.15): the map's nodes keep their numbers (saved trips name them), every map
// edge keeps its km in total, ferries are never split, no junction sits near a settlement, and no road gets longer.
{
  const plain = build({ junctions: false });
  assert.ok(roads.firstJunction === plain.nodes.length && roads.nodes.length > roads.firstJunction, 'junctions come after the map nodes');
  for (let i = 0; i < plain.nodes.length; i++) assert.deepEqual(roads.nodes[i], plain.nodes[i], `map node ${i} keeps its number`);
  const kmBy = (r) => { const m = new Map(); for (const e of r.edges) m.set(e[5], (m.get(e[5]) || 0) + e[4]); return m; };
  const a = kmBy(plain), b = kmBy(roads);
  for (const [fid, km] of a) assert.ok(Math.abs(b.get(fid) - km) < 0.01, `map edge ${fid} keeps its km (${km} vs ${b.get(fid)})`);
  for (const i of Object.keys(roads.crossings)) {
    const e = roads.edges[i];
    assert.ok(e[0] < roads.firstJunction && e[1] < roads.firstJunction, 'a ferry crossing is never split');
  }
  const places = Object.values(roads.places).map((p) => p.lonlat);
  for (let n = roads.firstJunction; n < roads.nodes.length; n++) {
    const p = roads.nodes[n];
    assert.ok(places.every((t) => routes.greatCircleKm(p, t) > 4.5), `junction ${n} is not at a settlement`);
  }
  const before = (y, x, z) => { routes.init(plain); const k = routes.km(y, x, z); routes.init(roads); return k; };
  for (const [x, z] of [['denver', 'fort_laramie'], ['denver', 'salt_lake_city'], ['denver', 'santa_fe'], ['omaha', 'galveston'], ['santa_fe', 'el_paso']]) {
    const k0 = before(1860, x, z), k1 = routes.km(1860, x, z);
    assert.ok(k1 <= k0 + 1e-6, `${x}-${z} is no longer with junctions (${k0} -> ${k1})`);
  }
  // the case that asked for them: Denver to Fort Laramie crossed the Overland Trail near Julesburg without joining it
  assert.ok(Math.abs(routes.km(1860, 'denver', 'fort_laramie') / routes.KM_PER_MILE - 328) < 3, 'Denver-Fort Laramie is about 328 mi in 1860 (678 without junctions)');
}

// The game's 45 towns: roads may pass through the 30 towns the game does not trade at yet, so every founded game town
// is reachable from every other from 1861 on (Virginia City MT and Elko depend on that).
{
  for (let y = 1861; y <= 1890; y++) assert.equal(groups(y, activeGame(y)).length, 1, `all game towns connected in ${y}`);
  assert.ok(routes.find(1870, 'denver', 'virginia_city_mt'), 'Virginia City MT has a road');
  assert.ok(routes.find(1870, 'denver', 'elko'), 'Elko has a road');
  assert.equal(routes.find(1860, 'denver', 'yankton'), null, 'no wagon road to Yankton in 1860');
  assert.ok(routes.find(1861, 'denver', 'yankton'), 'it opens in 1861');
}

// A town is a junction only once it is founded: before that no road may pass through it.
{
  const mapFounded = new Map(mapTowns.map((t) => [t.id, t.founded]));
  for (const [town, , y0] of roads.access) assert.ok(y0 >= mapFounded.get(town), `${town}: road access opens no earlier than its founding`);
  for (const y of [1860, 1865, 1870, 1880]) {
    for (const [a, b] of [['denver', 'santa_fe'], ['denver', 'salt_lake_city'], ['omaha', 'san_francisco'], ['el_paso', 'portland']]) {
      const r = routes.find(y, a, b);
      if (!r) continue;
      for (const [, , key] of r.marks) if (key && key.startsWith('t:')) assert.ok(mapFounded.get(key.slice(2)) <= y, `${a}-${b} ${y} passes ${key} before it is founded`);
    }
  }
}

// Every edge joins one mode only, and its shape runs from its first node to its second.
{
  roads.edges.forEach((e, i) => {
    assert.ok(roads.modes.includes(e[8]), `edge ${i} mode ${e[8]}`);
    const s = roads.shapes[i], a = roads.nodes[e[0]], b = roads.nodes[e[1]];
    assert.ok(Math.hypot(s[0] - a[0], s[1] - a[1]) < 0.01, `edge ${i} starts at its first node`);
    assert.ok(Math.hypot(s.at(-2) - b[0], s.at(-1) - b[1]) < 0.01, `edge ${i} ends at its second node`);
  });
  assert.equal(Object.keys(roads.crossings).length, 2, 'the Galveston Bay ferry and the Columbia crossing are marked');
}

// Roads: same length both ways, never shorter than the straight line, start and end at the towns.
{
  for (const [a, b] of [['denver', 'omaha'], ['santa_fe', 'el_paso'], ['sacramento', 'portland'], ['denver', 'galveston']]) {
    const r = routes.find(1875, a, b), back = routes.find(1875, b, a);
    assert.ok(r && back, `${a}-${b} has a road in 1875`);
    assert.ok(Math.abs(r.km - back.km) < 1e-6, `${a}-${b} same both ways`);
    assert.ok(r.km >= routes.greatCircleKm(routes.placeOf(a), routes.placeOf(b)) * 0.999, `${a}-${b} not shorter than straight`);
    assert.deepEqual([r.pts[0], r.pts[1]], routes.placeOf(a));
    assert.deepEqual(r.pts.slice(-2), routes.placeOf(b));
    assert.equal(r.marks[0][2], 't:' + a); assert.equal(r.marks.at(-1)[2], 't:' + b);
    assert.ok(Math.abs(r.marks.at(-1)[1] - r.km) < 1e-6);
  }
}

// Points along a road move steadily from start to end.
{
  const r = routes.find(1875, 'denver', 'santa_fe');
  assert.deepEqual(routes.pointAt(r, 0), routes.placeOf('denver'));
  assert.deepEqual(routes.pointAt(r, r.km), routes.placeOf('santa_fe'));
  const mid = routes.pointAt(r, r.km / 2);
  assert.ok(mid[1] < routes.placeOf('denver')[1] && mid[1] > routes.placeOf('santa_fe')[1], 'half way is between them');
}

// Rerouting from mid-road: the new road starts where the wagon is, and turning back costs what was travelled.
{
  const r = routes.find(1875, 'denver', 'santa_fe');
  const here = r.km * 0.4, p = routes.pointAt(r, here);
  const back = routes.fromRoad(1875, r, here, 'denver');
  assert.ok(back, 'can turn back');
  assert.ok(Math.abs(back.pts[0] - p[0]) < 1e-6 && Math.abs(back.pts[1] - p[1]) < 1e-6, 'starts where the wagon is');
  assert.ok(Math.abs(back.km - here) < 1, `turning back is the distance travelled (${back.km} vs ${here})`);
  const on = routes.fromRoad(1875, r, here, 'santa_fe');
  assert.ok(Math.abs(on.km - (r.km - here)) < 1, 'carrying on is the distance left');
  const other = routes.fromRoad(1875, r, here, 'albuquerque');
  assert.ok(other && other.marks.at(-1)[2] === 't:albuquerque');
  assert.deepEqual(routes.pointAt(other, 0).map((x) => Math.round(x * 1e4)), p.map((x) => Math.round(x * 1e4)));
  // and again from the middle of a rerouted road (it starts with an unnamed mark)
  const again = routes.fromRoad(1875, other, other.km * 0.01, 'denver');
  assert.ok(again && again.marks.at(-1)[2] === 't:denver');
}

console.log('routes.test.js OK');
