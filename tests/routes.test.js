// routes.js: the road network built from the owner's drawing (data/roads.json). Checks that it is the drawing, that every
// town is on it, that a town is a junction only once founded, shapes, symmetry and rerouting from mid-road.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as routes from '../src/routes.js';
import { build, drawnRoads } from '../tools/build_roads.js';
import { lengthKm } from '../tools/road_join.js';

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
const activeGame = (y) => gameTowns.filter((t) => t.founded <= y).map((t) => t.id);

// The built files agree with the drawing, and every road in it is there with its years, its kind and its length.
{
  const built = build(), drawn = drawnRoads();
  assert.deepEqual(built.roads, roads, 'data/roads.json is up to date (node tools/build_roads.js)');
  const km = new Map(); for (const e of roads.edges) km.set(e[5], (km.get(e[5]) || 0) + e[4]);
  for (const r of drawn) {
    const own = roads.edges.filter((e) => e[5] === r.n);
    if (!own.length) { assert.ok(lengthKm(r.pts) < 1, `road ${r.n} is only a scrap between two roads that meet`); continue; }
    assert.ok(own.every((e) => e[2] === r.from && e[3] === r.to + 1 && e[6] === r.kind && e[8] === (r.kind === 'trail' ? 'cattle' : 'wagon')), `road ${r.n} keeps its years and its kind`);
    assert.ok(Math.abs(km.get(r.n) - lengthKm(r.pts)) < 2.5, `road ${r.n} keeps its length (${km.get(r.n)} of ${lengthKm(r.pts)})`);
  }
}

// Every town founded by then is on one network, from the first year to the last (Abilene, KS, is not a game town and has
// its first road in 1860 from the south).
{
  for (let y = 1860; y <= 1890; y++) assert.equal(groups(y, activeGame(y)).length, 1, `all game towns connected in ${y}`);
  assert.ok(routes.find(1860, 'omaha', 'galveston') && routes.find(1860, 'denver', 'santa_fe') && routes.find(1860, 'denver', 'yankton'));
}

// A trip saved on another network (its junction numbers mean nothing here) still goes on, turns back and turns off.
{
  const old = load('tools/roads_old.json');
  for (const [a, b, c] of [['denver', 'santa_fe', 'albuquerque'], ['omaha', 'san_francisco', 'denver'], ['portland', 'boise', 'seattle'], ['galveston', 'omaha', 'fort_worth']]) {
    routes.init(old); const r = routes.find(1875, a, b); routes.init(roads);
    assert.ok(r && !r.net);
    for (const share of [0.05, 0.4, 0.9]) for (const to of [a, b, c]) {
      const here = r.km * share, p = routes.pointAt(r, here), on = routes.fromRoad(1875, r, here, to);
      assert.ok(on && on.net === roads.net && on.marks.at(-1)[2] === 't:' + to, `${a}-${b} at ${share}: on to ${to}`);
      assert.ok(routes.greatCircleKm(p, [on.pts[0], on.pts[1]]) < 0.01, 'from where the wagon is');
      let far = 0; for (let i = 0; i + 3 < on.pts.length; i += 2) far = Math.max(far, routes.greatCircleKm([on.pts[i], on.pts[i + 1]], [on.pts[i + 2], on.pts[i + 3]]));
      assert.ok(far < 160 && on.km >= routes.greatCircleKm(p, routes.placeOf(to)) * 0.98, `${a}-${b} at ${share} to ${to}: no jump across the map (${far} km)`);
    }
  }
}

// The game's 45 towns: roads may pass through the 30 towns the game does not trade at yet, so every founded game town
// is reachable from every other from 1861 on.
{
  assert.ok(routes.find(1870, 'denver', 'virginia_city_mt'), 'Virginia City MT has a road');
  assert.ok(routes.find(1870, 'denver', 'elko'), 'Elko has a road');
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
