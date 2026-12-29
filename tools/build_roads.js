// tools/build_roads.js: builds data/roads.json, the road network wagons travel on, from the owner's drawn roads.
//
//   node tools/build_roads.js            write data/roads.json, and the edges of each pass in data/road_passes.json
//   node tools/build_roads.js --check    fail if either is out of date
//
// Then run tools/build_road_attrs.js and tools/build_route_tiles.js, which build on the same drawing.
//
// Inputs:
//   tools/roads_drawn.geojson   the roads, drawn and saved in tools/route_editor.html (toYear is exclusive)
//   map/data/towns.geojson      all 75 map settlements (the game trades at 45 of them; the rest are junctions only)
//   data/road_passes.json       summits, and `sources`: the roads each pass lies on
//
// What joins what is decided by tools/road_join.js, and the roads are cut into edges by gameNetwork in
// tools/road_plan.js, the same as on the drawing page. Here, places that count as joined become one node. Distances are
// measured along the drawn lines. Each road's danger and weather go into data/road_attrs.json (tools/build_road_attrs.js).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { joins, nearestOn, lengthKm } from './road_join.js';
import { gameNetwork, FERRIES } from './road_plan.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DRAWN = 'tools/roads_drawn.geojson';
const OUT = path.join(root, 'data', 'roads.json'), PASSES = path.join(root, 'data', 'road_passes.json');
const SIMPLIFY = 0.002; // degrees, about 200 m: shapes are thinned so that saved trips stay small; distances are not
const text = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const read = (rel) => JSON.parse(text(path.join(root, rel)));
const r5 = (x) => Math.round(x * 1e5) / 1e5, r3 = (x) => Math.round(x * 1000) / 1000;

/** The drawn roads: [{ n, name, kind, basis, from, to, danger, weather, hard, sourceKeys, pts }], `to` being the last year a road is open. */
export const drawnRoads = () => read(DRAWN).features.map(({ properties: p, geometry }) => ({ n: p.n, name: p.name, kind: p.kind, basis: p.basis, from: p.fromYear, to: p.toYear - 1, danger: p.danger || 'usual', weather: p.weather || 'land', hard: p.weatherLevel || 'usual', sourceKeys: p.sourceKeys || '', pts: geometry.coordinates }));

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i], t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** { roads, passEdges }: data/roads.json, and for each pass (by id) the edges it shuts, [{ i, key }]. */
export function build() {
  const places = {}; for (const { properties: p, geometry } of read('map/data/towns.geojson').features) places[p.id] = { name: p.name, lonlat: geometry.coordinates.map(r5), founded: p.founded };
  const drawn = drawnRoads(), passes = read('data/road_passes.json');
  const net = gameNetwork({ roads: drawn, towns: places, found: joins(drawn, places), survey: { land: () => [], fords: () => [] }, dangers: { areas: [] }, passes });
  // places that count as joined (a link of no length between two roads) become one node
  const up = net.roads.nodes.map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  net.roads.edges.forEach(([u, v], e) => { if (!net.label[e]) up[Math.max(top(u), top(v))] = Math.min(top(u), top(v)); });
  const nodes = [], number = new Map(), node = (i) => { const t = top(i); if (!number.has(t)) { number.set(t, nodes.length); nodes.push(net.roads.nodes[t].map(r5)); } return number.get(t); };
  const byNumber = new Map(drawn.map((r) => [r.n, r])), edges = [], shapes = [], place = new Map();
  net.roads.edges.forEach(([u, v, from, to, km], e) => {
    const r = byNumber.get(net.label[e]); if (!r) return;
    const a = node(u), b = node(v); if (a === b) return; // a scrap between two crossings that became one
    const s = net.roads.shapes[e], pts = []; for (let k = 0; k < s.length; k += 2) pts.push([s[k], s[k + 1]]);
    pts[0] = nodes[a]; pts[pts.length - 1] = nodes[b];
    place.set(e, edges.length);
    edges.push([a, b, from, to, r3(km), r.n, r.kind, String(r.n), r.kind === 'trail' ? 'cattle' : 'wagon']);
    shapes.push(simplify(pts, SIMPLIFY).flat().map(r5));
  });
  const access = net.roads.access.map(([town, at, from, to, km]) => [town, node(at), from, to, r3(km)]);
  // a ferry is one edge: the piece of its road that crosses the water
  const crossings = {};
  for (const f of FERRIES) {
    const own = edges.flatMap((e, i) => (` ${byNumber.get(e[5]).sourceKeys} `.includes(` ${f.key} `) ? [i] : [])), far = (i) => { const s = shapes[i], pts = []; for (let k = 0; k < s.length; k += 2) pts.push([s[k], s[k + 1]]); return nearestOn(pts, f.at).km; };
    if (!own.length) throw new Error(`no drawn road carries the ferry ${f.key}`);
    crossings[own.reduce((x, y) => (far(y) < far(x) ? y : x))] = f.text;
  }
  const passEdges = Object.fromEntries(net.passes.passes.map((p) => [p.id, p.edges.filter((e) => place.has(e.i)).map((e) => ({ i: place.get(e.i), key: edges[place.get(e.i)][7] })).sort((x, y) => x.i - y.i)]));
  for (const [id, l] of Object.entries(passEdges)) if (!l.length) throw new Error(`no drawn road crosses the pass ${id}`);
  const roads = {
    schema: 1,
    note: 'Built by tools/build_roads.js from tools/roads_drawn.geojson. Do not edit by hand.',
    modes: ['wagon', 'cattle'],
    // changes whenever the nodes do: a trip saved on other roads is known by it (src/routes.js)
    net: crypto.createHash('sha256').update(JSON.stringify([nodes, edges])).digest('hex').slice(0, 8),
    columns: { edges: ['from', 'to', 'fromYear', 'toYearExclusive', 'km', 'road', 'kind', 'roadKey', 'mode'], access: ['town', 'node', 'fromYear', 'toYearExclusive', 'km'] },
    nodes, edges, shapes, crossings, access, places,
  };
  return { roads, passEdges };
}

/** data/road_passes.json with each pass's edges filled in; everything else in it is written by hand and stays. */
export function withEdges(passText, passEdges) {
  for (const [id, l] of Object.entries(passEdges)) {
    const from = passText.indexOf(`"id": "${id}"`), at = passText.indexOf('"edges": [', from), end = passText.indexOf(']', at);
    if (from < 0 || at < 0) throw new Error(`road_passes: no edges for ${id}`);
    passText = `${passText.slice(0, at)}"edges": [${l.map((e) => `{ "i": ${e.i}, "key": "${e.key}" }`).join(', ')}${passText.slice(end)}`;
  }
  return passText;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { roads, passEdges } = build(), out = JSON.stringify(roads) + '\n', had = text(PASSES), passes = withEdges(had, passEdges);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(OUT) || text(OUT) !== out || had !== passes) { console.error('data/roads.json or data/road_passes.json is out of date: run node tools/build_roads.js'); process.exit(1); }
    console.log('data/roads.json is up to date');
  } else {
    fs.writeFileSync(OUT, out); fs.writeFileSync(PASSES, passes);
    console.log(`wrote data/roads.json (${(out.length / 1024).toFixed(0)} KB): ${roads.edges.length} edges, ${roads.nodes.length} nodes, ${Math.round(roads.edges.reduce((s, e) => s + e[4], 0) / 1.609344)} miles of ${Math.round(drawnRoads().reduce((s, r) => s + lengthKm(r.pts), 0) / 1.609344)} drawn`);
  }
}
