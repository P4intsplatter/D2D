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
//
// Junctions (2.0-alpha.15, docs/MAP.md): where two of these roads cross on the map, or a road's dead end stops within
// SNAP_KM of another road, the game joins them. Both roads are split there at a new node (numbered after the map's
// nodes, so saved trips keep theirs), and each piece gets its share of the map's km by its length along the line.
// Never near a settlement (towns are junctions on their own terms, from their founding) and never on a ferry crossing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROAD_MODES = ['wagon', 'cattle']; // decided: wagon roads (historical + fictional freight trails) and cattle trails
const SIMPLIFY = 0.002; // degrees, about 200 m
const OUT = path.join(root, 'data', 'roads.json');

const TOWN_KM = 5;      // no junction this close to a map settlement
const SNAP_KM = 1;      // a dead end this close to another road joins it
const MERGE_KM = 0.3;   // junction points closer than this are one junction
const END_KM = 0.05;    // a junction this close to an edge's end uses the end node

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const RAD = Math.PI / 180;
// km between two [lon, lat] points close together (local flat-earth scale; only used for shares and tolerances)
const kmBetween = (a, b) => Math.hypot((b[0] - a[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * RAD), (b[1] - a[1]) * 110.574);

/** Positions along a line: cumulative km at each point. */
function cumulative(line) {
  const c = [0];
  for (let i = 1; i < line.length; i++) c.push(c[i - 1] + kmBetween(line[i - 1], line[i]));
  return c;
}

/**
 * Where roads cross or a dead end meets another road. lines[i]: full shape of edge i; ends[i]: [fromNode, toNode];
 * skip(i): edge may not be split. Returns events: { a, posA, b, posB, pt } with positions in km along each line.
 */
function findJunctions(lines, ends, nodes, cums, skip, deadEnds, nearTown) {
  const CELL = 0.1;
  const grid = new Map();
  const cell = (x, y) => Math.floor(x / CELL) + ':' + Math.floor(y / CELL);
  lines.forEach((line, e) => {
    if (skip(e)) return;
    for (let i = 0; i + 1 < line.length; i++) {
      const [x0, y0] = line[i], [x1, y1] = line[i + 1];
      for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++)
        for (let cy = Math.floor(Math.min(y0, y1) / CELL); cy <= Math.floor(Math.max(y0, y1) / CELL); cy++) {
          const k = cx + ':' + cy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([e, i]);
        }
    }
  });
  const shared = (a, b) => ends[a].filter((n) => ends[b].includes(n));
  const events = [], seen = new Set();
  // crossings
  for (const segs of grid.values()) {
    for (let p = 0; p < segs.length; p++) for (let q = p + 1; q < segs.length; q++) {
      const [a, i] = segs[p], [b, j] = segs[q];
      if (a === b) continue;
      const key = a < b ? `${a}.${i}.${b}.${j}` : `${b}.${j}.${a}.${i}`;
      if (seen.has(key)) continue; seen.add(key);
      const [ax, ay] = lines[a][i], [bx, by] = lines[a][i + 1], [cx, cy] = lines[b][j], [dx, dy] = lines[b][j + 1];
      const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy, den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-14) continue; // parallel or overlapping: not a crossing
      const t = ((cx - ax) * sy - (cy - ay) * sx) / den, u = ((cx - ax) * ry - (cy - ay) * rx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const pt = [ax + t * rx, ay + t * ry];
      if (shared(a, b).some((n) => kmBetween(pt, nodes[n]) < END_KM)) continue; // they already meet at a node there
      if (nearTown(pt)) continue;
      events.push({ a, posA: cums[a][i] + t * (cums[a][i + 1] - cums[a][i]), b, posB: cums[b][j] + u * (cums[b][j + 1] - cums[b][j]), pt });
    }
  }
  // dead ends near another road (T junctions)
  for (const { edge: a, end, pt } of deadEnds) {
    if (nearTown(pt)) continue;
    let best = null;
    for (let cx = Math.floor((pt[0] - 0.02) / CELL); cx <= Math.floor((pt[0] + 0.02) / CELL); cx++)
      for (let cy = Math.floor((pt[1] - 0.02) / CELL); cy <= Math.floor((pt[1] + 0.02) / CELL); cy++)
        for (const [b, j] of grid.get(cx + ':' + cy) || []) {
          if (b === a || ends[b].some((n) => ends[a].includes(n))) continue;
          const [ax, ay] = lines[b][j], [bx, by] = lines[b][j + 1];
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
          let u = l2 ? ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / l2 : 0; u = Math.max(0, Math.min(1, u));
          const foot = [ax + u * dx, ay + u * dy], d = kmBetween(pt, foot);
          if (d <= SNAP_KM && (!best || d < best.d)) best = { d, b, posB: cums[b][j] + u * (cums[b][j + 1] - cums[b][j]) };
        }
    if (best) events.push({ a, posA: end === 0 ? 0 : cums[a].at(-1), b: best.b, posB: best.posB, pt });
  }
  return events;
}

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

/**
 * Build the road data. useOverrides: false gives the map's own dates; junctions: false joins roads only where the map's
 * graph does (tests compare both with the handoff's figures).
 */
export function build({ useOverrides = true, junctions = true } = {}) {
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
  const edges = [], shapes = [], crossings = {}, recs = [];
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
    recs.push({ from: nodeId(from), to: nodeId(to), y0, y1, km, fid, p, mode, line });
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

  // ---- junctions where roads cross (all map node ids are fixed above; junction nodes come after them) ----
  const firstJunction = nodes.length;
  const splits = recs.map(() => []); // per edge: [{ pos, node }]
  if (junctions) {
    const lines = recs.map((r) => r.line), cums = lines.map(cumulative), ends = recs.map((r) => [r.from, r.to]);
    const townPts = towns.map((t) => t.geometry.coordinates);
    const nearTown = (pt) => townPts.some((t) => Math.abs(t[1] - pt[1]) < 0.1 && kmBetween(pt, t) < TOWN_KM);
    const accessNodes = new Set(access.map((a) => a[1]));
    const degree = new Map();
    for (const r of recs) for (const n of [r.from, r.to]) degree.set(n, (degree.get(n) || 0) + 1);
    const deadEnds = [];
    recs.forEach((r, e) => {
      if (r.p.crossingRequirement) return;
      if (degree.get(r.from) === 1 && !accessNodes.has(r.from)) deadEnds.push({ edge: e, end: 0, pt: r.line[0] });
      if (degree.get(r.to) === 1 && !accessNodes.has(r.to)) deadEnds.push({ edge: e, end: 1, pt: r.line.at(-1) });
    });
    const events = findJunctions(lines, ends, nodes, cums, (e) => Boolean(recs[e].p.crossingRequirement), deadEnds, nearTown);
    // an event at (or within END_KM of) an edge's end is at that end's node
    const endNode = (e, pos) => (pos < END_KM ? recs[e].from : pos > cums[e].at(-1) - END_KM ? recs[e].to : null);
    // merge events closer than MERGE_KM into one junction (union-find over a grid)
    const parent = events.map((_, i) => i);
    const root = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    const G = 0.01, grid = new Map();
    events.forEach((ev, i) => {
      const cx = Math.floor(ev.pt[0] / G), cy = Math.floor(ev.pt[1] / G);
      for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++)
        for (const j of grid.get(x + ':' + y) || []) if (kmBetween(ev.pt, events[j].pt) < MERGE_KM) parent[root(i)] = root(j);
      const k = cx + ':' + cy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
    });
    const groups = new Map();
    events.forEach((ev, i) => { const g = root(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(ev); });
    for (const evs of groups.values()) {
      const existing = evs.map((ev) => endNode(ev.a, ev.posA) ?? endNode(ev.b, ev.posB)).find((n) => n !== null && n !== undefined);
      let node = existing;
      if (node === undefined) {
        const lon = evs.reduce((s, ev) => s + ev.pt[0], 0) / evs.length, lat = evs.reduce((s, ev) => s + ev.pt[1], 0) / evs.length;
        node = nodes.length; nodes.push([r5(lon), r5(lat)]);
      }
      for (const ev of evs) for (const [e, pos] of [[ev.a, ev.posA], [ev.b, ev.posB]]) {
        const at = endNode(e, pos);
        if (at !== null) continue; // at the edge's own end: nothing to split (joined if it is the junction's node)
        splits[e].push({ pos, node });
      }
    }
  }

  // ---- emit edges, split at their junctions; each piece gets its share of the map's km by length along the line ----
  recs.forEach((r, e) => {
    const cum = cumulative(r.line), total = cum.at(-1) || 1;
    const cuts = [], seenNodes = new Set([r.from, r.to]);
    for (const s of splits[e].sort((x, y) => x.pos - y.pos)) {
      if (seenNodes.has(s.node)) continue; // never visit one junction twice on one edge
      if (cuts.length && s.pos - cuts.at(-1).pos < END_KM) continue;
      seenNodes.add(s.node); cuts.push(s);
    }
    cuts.push({ pos: total, node: r.to });
    let startNode = r.from, startPos = 0, i = 0, kmLeft = r.km;
    let piece = [r.line[0]];
    cuts.forEach((c, n) => {
      const last = n === cuts.length - 1;
      if (last) { while (i + 1 < r.line.length) piece.push(r.line[++i]); }
      else {
        while (i + 1 < r.line.length && cum[i + 1] < c.pos) piece.push(r.line[++i]);
        piece.push(nodes[c.node]);
      }
      const km = last ? kmLeft : r.km * (c.pos - startPos) / total;
      kmLeft -= km;
      const idx = edges.length;
      edges.push([startNode, c.node, r.y0, r.y1, Math.round(km * 1000) / 1000, r.fid, r.p.sourceId, String(r.p.sourceKey), r.mode]);
      shapes.push(simplify(piece, SIMPLIFY).map(([x, y]) => [r5(x), r5(y)]).flat());
      if (r.p.crossingRequirement) crossings[idx] = r.p.crossingRequirement;
      startNode = c.node; startPos = c.pos; piece = [nodes[c.node]];
    });
  });
  return {
    schema: 1,
    note: 'Built by tools/build_roads.js from map/data (Milestone 4.1 Revision 1 freeze). Do not edit by hand.',
    modes: ROAD_MODES,
    overrides: overrides.map(({ sourceId, sourceKey, fromYear }) => ({ sourceId, sourceKey, fromYear })),
    columns: { edges: ['from', 'to', 'fromYear', 'toYearExclusive', 'km', 'featureId', 'sourceId', 'sourceKey', 'mode'], access: ['town', 'node', 'fromYear', 'toYearExclusive', 'km'] },
    firstJunction, // nodes from this index on are game junctions where roads cross, not map nodes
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
