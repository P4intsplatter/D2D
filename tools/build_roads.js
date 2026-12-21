// tools/build_roads.js: builds data/roads.json, the road network wagons travel on, from the frozen map files.
//
//   node tools/build_roads.js            write data/roads.json
//   node tools/build_roads.js --check    fail if data/roads.json is out of date with map/data
//
// Inputs (never edited; they come from the map freeze, see docs/MAP.md):
//   map/data/route-graph.json   candidate graph, schema v1: nodes [lon, lat, mode], edges [featureId, from, to, fromYear, toYearExclusive, km],
//                               marketAccess [townId, node, fromYear, toYearExclusive, km]
//   map/data/routes.geojson     one feature per graph edge (feature index = featureId): the line's shape and its source keys
//   map/data/towns.geojson      all 75 map settlements (the game trades at 45 of them; the rest are road junctions only)
//
// Output keeps only the modes player wagons may use (ROAD_MODES). Distances are the map's own km, never re-measured.
// Shapes are thinned (Douglas-Peucker, SIMPLIFY degrees) only so saved trips stay small; km are unchanged.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROAD_MODES = ['wagon', 'cattle']; // decided: wagon roads (historical + fictional freight trails) and cattle trails
const SIMPLIFY = 0.002; // degrees, about 200 m
const OUT = path.join(root, 'data', 'roads.json');

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const r5 = (x) => Math.round(x * 1e5) / 1e5;

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Build the road data. useOverrides: false gives the map's own dates (tests compare that with the handoff's figures). */
export function build({ useOverrides = true } = {}) {
  const graph = read('map/data/route-graph.json');
  const overrides = useOverrides && fs.existsSync(path.join(root, 'data', 'road_overrides.json')) ? read('data/road_overrides.json').open || [] : [];
  const routes = read('map/data/routes.geojson').features;
  const towns = read('map/data/towns.geojson').features;
  if (graph.schemaVersion !== 1) throw new Error(`route-graph schema ${graph.schemaVersion}, expected 1`);
  if (routes.length !== graph.edges.length) throw new Error('routes.geojson and route-graph.json disagree on edge count');

  const remap = new Map(), nodes = [];
  const nodeId = (old) => {
    if (!remap.has(old)) { remap.set(old, nodes.length); const [lon, lat] = graph.nodes[old]; nodes.push([r5(lon), r5(lat)]); }
    return remap.get(old);
  };
  const edges = [], shapes = [], crossings = {};
  const founded = new Map(towns.map((t) => [t.properties.id, t.properties.founded]));
  // overrides: a fictional trail opens in another year; road access at its ends that opened with it moves too
  const moved = new Map(); // old node -> [{ was, now }]
  const used = new Set();
  for (const [fid, from, to, y0src, y1, km] of graph.edges) {
    const mode = graph.nodes[from][2];
    let y0 = y0src;
    if (!ROAD_MODES.includes(mode)) continue;
    if (graph.nodes[to][2] !== mode) throw new Error(`edge ${fid} joins two modes`);
    const f = routes[fid], p = f.properties;
    const o = overrides.find((x) => x.sourceId === p.sourceId && String(x.sourceKey) === String(p.sourceKey));
    if (o) {
      if (p.basis !== 'gameplay-corridor') throw new Error(`override ${o.sourceId}:${o.sourceKey} is not a fictional gameplay trail`);
      used.add(o.sourceId + ':' + o.sourceKey);
      for (const n of [from, to]) { if (!moved.has(n)) moved.set(n, []); moved.get(n).push({ was: y0, now: o.fromYear }); }
      y0 = o.fromYear;
    }
    let line = f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates.flat();
    // orient the shape from the edge's first node to its second
    const [fx, fy] = graph.nodes[from], d0 = Math.hypot(line[0][0] - fx, line[0][1] - fy), d1 = Math.hypot(line.at(-1)[0] - fx, line.at(-1)[1] - fy);
    if (d1 < d0) line = [...line].reverse();
    const shape = simplify(line, SIMPLIFY).map(([x, y]) => [r5(x), r5(y)]);
    const i = edges.length;
    edges.push([nodeId(from), nodeId(to), y0, y1, Math.round(km * 1000) / 1000, fid, p.sourceId, String(p.sourceKey), mode]);
    shapes.push(shape.flat());
    if (p.crossingRequirement) crossings[i] = p.crossingRequirement;
  }
  for (const o of overrides) if (!used.has(o.sourceId + ':' + o.sourceKey)) throw new Error(`override ${o.sourceId}:${o.sourceKey} matches no road`);
  const access = [];
  for (const [town, node, y0src, y1, km] of graph.marketAccess) {
    if (!ROAD_MODES.includes(graph.nodes[node][2])) continue;
    let y0 = y0src;
    const m = (moved.get(node) || []).find((x) => x.was === y0);
    if (m) y0 = Math.max(m.now, founded.get(town) ?? m.now); // never before the town is founded
    access.push([town, nodeId(node), y0, y1, Math.round(km * 1000) / 1000]);
  }
  const places = {};
  for (const t of towns) places[t.properties.id] = { name: t.properties.name, lonlat: t.geometry.coordinates.map(r5), founded: t.properties.founded };
  return {
    schema: 1,
    note: 'Built by tools/build_roads.js from map/data (Milestone 4.1 Revision 1 freeze). Do not edit by hand.',
    modes: ROAD_MODES,
    overrides: overrides.map(({ sourceId, sourceKey, fromYear }) => ({ sourceId, sourceKey, fromYear })),
    columns: { edges: ['from', 'to', 'fromYear', 'toYearExclusive', 'km', 'featureId', 'sourceId', 'sourceKey', 'mode'], access: ['town', 'node', 'fromYear', 'toYearExclusive', 'km'] },
    nodes, edges, shapes, crossings, access, places,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const text = JSON.stringify(build()) + '\n';
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
    if (cur !== text) { console.error('data/roads.json is out of date: run node tools/build_roads.js'); process.exit(1); }
    console.log('data/roads.json is up to date');
  } else {
    fs.writeFileSync(OUT, text);
    console.log(`wrote data/roads.json (${(text.length / 1024).toFixed(0)} KB)`);
  }
}
