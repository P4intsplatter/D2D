// routes.js: pure. Finds the road a wagon takes between two towns in a given year (data/roads.json, built from the
// owner's drawn roads by tools/build_roads.js). No DOM, no real time.
//
// Rules (docs/MAP.md):
// - Only wagon roads (historical and the fictional freight trails) and cattle trails; edges are usable in
//   fromYear <= year < toYearExclusive.
// - Roads join where they cross or an end of one meets another (tools/road_join.js), wagon roads and cattle trails alike.
//   Rail, river and coast never join.
// - A town is a junction (the wagon may pass through it, and change between a wagon road and a cattle trail there) once
//   its road access opens, which is its founding/reference year. That holds for all 75 map settlements, including the
//   30 the game does not trade at yet; whether you can trade somewhere is world.isActive's business, not this module's.
// - Distances are measured along the drawn roads. Water crossings (crossingRequirement) are reported, not yet priced (Milestone 4.2).
//
// A road ("road" object, stored on trips) is { km, pts: [lon, lat, lon, lat, ...], marks: [[ptIndex, kmAlong, vertex]],
// crossings: [text], mix: { "terrain|class|danger|weather|hard": km } }. Marks are the graph vertices the road passes ("n<node>" or
// "t:<townId>"), so a reroute can leave the road at any of them. net says which road
// network those numbers belong to: a road saved on an older one is read by its towns and by where its junctions lay. The mix (2.0-alpha.16, from data/road_attrs.json) is how
// many km of the road run through each terrain on each class of road; travel.js turns it into time and wear. Roads
// saved before alpha.16 have no mix. The zones (2.0-alpha.17) are its km inside each danger area of road_dangers.json,
// { "areaId|class|danger|...": km }, whatever the year: travel.js applies the years. Roads saved before alpha.17 have no zones.
//
// Searches take an optional weight(edge, km): the cost of one hop (edge is -1 for a town's short access link). Without
// one the cost is km (the shortest road).

export const KM_PER_MILE = 1.609344;
export const ACCESS_MIX = 'plains|main'; // a town's local access link: short, and treated as easy going

let R = null;        // roads.json
let N = 0;           // node count; vertex index >= N is a town
let townIx = new Map(), townIds = [];
const adjCache = new Map(); // year -> adjacency
let MIX = null;      // edge -> [[mixKey, km], ...] from road_attrs.json (null without it)
let ZONES = null;    // edge -> [["areaId|class", km], ...] (edges outside every danger area have none)
let PASS_OF = null;  // edge -> index into data/road_passes.json's passes (2.0-alpha.18), null without it
let FORD_OF = null;  // edge -> [[kmAlong, size index, river]] (2.0-alpha.19, road_attrs fords), null without it
let FERRY = null;    // Set of edges that are ferries (2.0-alpha.19)
const edgeDots = new Map(); // edge -> its line as dots, for covers()

export function init(roads, attrs = null, passes = null) {
  R = roads && Array.isArray(roads.edges) ? roads : null;
  adjCache.clear(); edgeDots.clear();
  townIx = new Map(); townIds = [];
  MIX = null; ZONES = null; PASS_OF = null; FORD_OF = null; FERRY = null;
  if (!R) return;
  N = R.nodes.length;
  for (const id of Object.keys(R.places || {})) { townIx.set(id, N + townIds.length); townIds.push(id); }
  for (const a of R.access) if (!townIx.has(a[0])) { townIx.set(a[0], N + townIds.length); townIds.push(a[0]); }
  if (passes && Array.isArray(passes.passes)) {
    PASS_OF = new Map();
    passes.passes.forEach((p, idx) => { for (const e of p.edges || []) if (e && R.edges[e.i]) PASS_OF.set(e.i, idx); });
  }
  if (attrs && Array.isArray(attrs.edges) && attrs.edges.length === R.edges.length) {
    MIX = attrs.edges.map((row) => {
      const cls = attrs.classes[row[0]], out = [];
      attrs.terrains.forEach((t, k) => { if (row[k + 1] > 0) out.push([t + '|' + cls, row[k + 1]]); });
      return out;
    });
    if (attrs.fords) FORD_OF = new Map(Object.entries(attrs.fords).map(([e, list]) => [Number(e), list]));
    if (Array.isArray(attrs.ferries)) FERRY = new Set(attrs.ferries);
    if (Array.isArray(attrs.areas) && attrs.zones) {
      ZONES = new Map();
      // keyed "areaId|class", since main roads are safer than the country around them
      for (const [e, z] of Object.entries(attrs.zones)) ZONES.set(Number(e), z.map(([ai, km]) => [attrs.areas[ai] + '|' + attrs.classes[attrs.edges[e][0]], km]));
    }
  }
}

export const loaded = () => Boolean(R);
export const hasMix = () => Boolean(MIX);
/** [[mixKey, km], ...] for one edge (edge -1: a town's access link of `km`). */
export const edgeMix = (edge, km) => (edge >= 0 && MIX ? MIX[edge] : [[ACCESS_MIX, km]]);
export const hasZones = () => Boolean(ZONES);
/** The flat [lon, lat, ...] shape of an edge, as the map draws it (null without road data). */
export const edgePoints = (edge) => (R && R.shapes[edge] ? R.shapes[edge].slice() : null);
/** [[kmAlong, size index, river], ...] for the fords on an edge (none for access links and ferries). */
export const fordsOf = (edge) => (edge >= 0 && FORD_OF && FORD_OF.get(edge)) || [];
/** The pass (index into data/road_passes.json's passes) an edge crosses, or -1. */
export const passOfEdge = (edge) => (PASS_OF && PASS_OF.has(edge) ? PASS_OF.get(edge) : -1);
/**
 * With the edges in the set `shut` closed: is each end of `edge` a way in, a place where an open road or a town meets it?
 * [at the start of its shape, at the end]. False where only other shut edges join it, so the closed stretch goes on.
 */
export function waysIn(edge, year, shut) {
  const adj = adjacency(year);
  return R.edges[edge].slice(0, 2).map((v) => !adj[v].some(([, , e]) => shut.has(e) && e !== edge) || adj[v].some(([, , e]) => !shut.has(e)));
}
/** [["areaId|class", km], ...] for one edge: its km inside each danger area (none for access links and safe edges). */
export const edgeZones = (edge) => (edge >= 0 && ZONES && ZONES.get(edge)) || [];

/** [lon, lat] of a map settlement, or null. */
export function placeOf(id) {
  const p = R && R.places && R.places[id];
  return p ? p.lonlat : null;
}

const vKey = (v) => (v < N ? 'n' + v : 't:' + townIds[v - N]);
function vIndex(key) {
  if (key.startsWith('t:')) return townIx.has(key.slice(2)) ? townIx.get(key.slice(2)) : -1;
  const n = Number(key.slice(1));
  return Number.isInteger(n) && n >= 0 && n < N ? n : -1;
}
const vCoord = (v) => (v < N ? R.nodes[v] : placeOf(townIds[v - N]));

function adjacency(year) {
  if (adjCache.has(year)) return adjCache.get(year);
  const adj = Array.from({ length: N + townIds.length }, () => []);
  R.edges.forEach((e, i) => {
    if (!(e[2] <= year && year < e[3])) return;
    adj[e[0]].push([e[1], e[4], i, 1]);
    adj[e[1]].push([e[0], e[4], i, -1]);
  });
  for (const [town, node, y0, y1, km] of R.access) {
    if (!(y0 <= year && year < y1)) continue;
    const t = townIx.get(town);
    adj[t].push([node, km, -1, 0]);
    adj[node].push([t, km, -1, 0]);
  }
  if (adjCache.size > 40) adjCache.clear();
  adjCache.set(year, adj);
  return adj;
}

// Small binary heap of [cost, vertex].
function heap() {
  const a = [];
  return {
    get size() { return a.length; },
    push(c, v) { a.push([c, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } },
    pop() {
      const top = a[0], last = a.pop();
      if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
      return top;
    },
  };
}

/**
 * Cheapest path from seed vertices ({v, cost, km}) to vertex `goal`, by `weight` (km if none). `blocked(edge, kmAt)`,
 * if given, closes an edge to a wagon that would reach it `kmAt` road km from where it set off (passes closed for the
 * season, 2.0-alpha.18).
 * Returns {cost, seed, hops:[{v, edge, dir, km}]} or null.
 */
function shortest(year, seeds, goal, weight = null, blocked = null) {
  const adj = adjacency(year);
  const dist = new Map(), kmTo = new Map(), prev = new Map(), h = heap();
  for (const s of seeds) if (s.v >= 0 && (!dist.has(s.v) || s.cost < dist.get(s.v))) { dist.set(s.v, s.cost); kmTo.set(s.v, s.km || 0); prev.set(s.v, null); h.push(s.cost, s.v); }
  while (h.size) {
    const [d, v] = h.pop();
    if (d > dist.get(v)) continue;
    if (v === goal) break;
    // a town is only a junction if its road access is open this year: the adjacency already leaves closed ones out
    for (const [w, km, edge, dir] of adj[v]) {
      if (blocked && edge >= 0 && blocked(edge, kmTo.get(v))) continue;
      const nd = d + (weight ? weight(edge, km) : km);
      if (!dist.has(w) || nd < dist.get(w) - 1e-9) { dist.set(w, nd); kmTo.set(w, kmTo.get(v) + km); prev.set(w, { v, edge, dir, km }); h.push(nd, w); }
    }
  }
  if (!dist.has(goal)) return null;
  const hops = [];
  let v = goal;
  while (prev.get(v)) { const p = prev.get(v); hops.push({ v, edge: p.edge, dir: p.dir, km: p.km, from: p.v }); v = p.v; }
  hops.reverse();
  return { cost: dist.get(goal), seed: v, hops };
}

function edgeShape(i, dir) {
  const s = R.shapes[i], pts = [];
  for (let k = 0; k < s.length; k += 2) pts.push([s[k], s[k + 1]]);
  return dir < 0 ? pts.reverse() : pts;
}

/** Build a road object from a start vertex and its hops (optionally prefixed by points already on the road). */
function assemble(startV, hops, prefix = null) {
  const pts = prefix ? prefix.pts.slice() : [];
  const marks = prefix ? prefix.marks.slice() : [];
  let km = prefix ? prefix.km : 0;
  const crossings = prefix ? prefix.crossings.slice() : [];
  const mix = MIX ? { ...(prefix && prefix.mix) } : null;
  const zones = ZONES ? { ...(prefix && prefix.zones) } : null;
  const passes = PASS_OF ? (prefix && prefix.passes ? prefix.passes.slice() : []) : null; // [[kmAlong, passIdx], ...]
  const fords = FORD_OF ? (prefix && prefix.fords ? prefix.fords.slice() : []) : null;     // [[kmAlong, size], ...]
  const ferries = FERRY ? (prefix && prefix.ferries ? prefix.ferries.slice() : []) : null; // [kmAlong, ...]
  const push = (p) => { const n = pts.length; if (n >= 2 && pts[n - 2] === p[0] && pts[n - 1] === p[1]) return; pts.push(p[0], p[1]); };
  push(vCoord(startV));
  marks.push([pts.length / 2 - 1, km, vKey(startV)]);
  for (const h of hops) {
    if (h.edge >= 0) {
      for (const p of edgeShape(h.edge, h.dir)) push(p);
      if (R.crossings && R.crossings[h.edge] && !crossings.includes(R.crossings[h.edge])) crossings.push(R.crossings[h.edge]);
    } else push(vCoord(h.v)); // a town's local access: a short straight link
    if (mix) for (const [k, x] of edgeMix(h.edge, h.km)) mix[k] = (mix[k] || 0) + x;
    if (zones) for (const [k, x] of edgeZones(h.edge)) zones[k] = (zones[k] || 0) + x;
    if (passes && h.edge >= 0 && PASS_OF.has(h.edge)) passes.push([Math.round(km * 1000) / 1000, PASS_OF.get(h.edge)]);
    if (h.edge >= 0 && FERRY && FERRY.has(h.edge)) ferries.push(Math.round(km * 1000) / 1000);
    if (h.edge >= 0 && FORD_OF && FORD_OF.has(h.edge)) {
      // a ford's km is counted from the edge's start in the direction travelled
      const len = R.edges[h.edge][4];
      for (const [k, size] of FORD_OF.get(h.edge)) fords.push([Math.round((km + (h.dir < 0 ? len - k : k)) * 1000) / 1000, size]);
    }
    km += h.km;
    push(vCoord(h.v));
    marks.push([pts.length / 2 - 1, km, vKey(h.v)]);
  }
  const road = { km: Math.round(km * 1000) / 1000, pts, marks, crossings };
  if (R.net) road.net = R.net;
  if (mix) { for (const k of Object.keys(mix)) mix[k] = Math.round(mix[k] * 1000) / 1000; road.mix = mix; }
  if (zones) { for (const k of Object.keys(zones)) zones[k] = Math.round(zones[k] * 1000) / 1000; road.zones = zones; }
  if (passes) road.passes = passes; // where the road crosses a pass that can close, from the road's start
  if (fords) road.fords = fords.sort((x, y) => x[0] - y[0]);
  if (ferries) road.ferries = ferries.sort((x, y) => x - y);
  return road;
}

/**
 * The road from one town to another in `year` (the shortest, or the cheapest by `weight`), or null if none is open.
 * `blocked(edge, kmAt)` closes edges as in `shortest`.
 */
export function find(year, fromId, toId, weight = null, blocked = null) {
  if (!R || !townIx.has(fromId) || !townIx.has(toId) || fromId === toId) return null;
  const goal = townIx.get(toId);
  const r = shortest(year, [{ v: townIx.get(fromId), cost: 0, km: 0 }], goal, weight, blocked);
  if (!r || !r.hops.length) return null;
  return assemble(townIx.get(fromId), r.hops);
}

/** Road km between two towns in `year`, or null. */
export function km(year, fromId, toId) {
  const r = find(year, fromId, toId);
  return r ? r.km : null;
}

// ---- geometry along a road ----
const segLen = (pts, i) => Math.hypot(pts[2 * i + 2] - pts[2 * i], (pts[2 * i + 3] - pts[2 * i + 1]) * 1); // degrees, only for shares within a leg

/** [lon, lat] at `kmAlong` on a road. Within a leg (mark to mark) the share of km follows the shape's length. */
export function pointAt(road, kmAlong) {
  const { pts, marks } = road;
  if (!pts || pts.length < 2) return null;
  if (!marks || marks.length < 2) return [pts[0], pts[1]];
  const k = Math.max(0, Math.min(road.km, kmAlong));
  let m = 0;
  while (m < marks.length - 2 && marks[m + 1][1] < k) m++;
  const [i0, k0] = marks[m], [i1, k1] = marks[m + 1];
  const share = k1 > k0 ? (k - k0) / (k1 - k0) : 1;
  let total = 0;
  for (let i = i0; i < i1; i++) total += segLen(pts, i);
  let want = share * total;
  for (let i = i0; i < i1; i++) {
    const l = segLen(pts, i);
    if (want <= l || i === i1 - 1) {
      const f = l > 0 ? Math.min(1, want / l) : 0;
      return [pts[2 * i] + (pts[2 * i + 2] - pts[2 * i]) * f, pts[2 * i + 1] + (pts[2 * i + 3] - pts[2 * i + 1]) * f];
    }
    want -= l;
  }
  return [pts[2 * i1], pts[2 * i1 + 1]];
}

/** Points of the road between two km positions, in travel order (reversed if kmB < kmA). */
function slice(road, kmA, kmB) {
  const lo = Math.min(kmA, kmB), hi = Math.max(kmA, kmB);
  const out = [pointAt(road, lo)];
  // vertices strictly inside (lo, hi): walk marks and the points between them
  const { pts, marks } = road;
  for (let m = 0; m < marks.length - 1; m++) {
    const [i0, k0] = marks[m], [i1, k1] = marks[m + 1];
    if (k1 <= lo || k0 >= hi) continue;
    let total = 0; for (let i = i0; i < i1; i++) total += segLen(pts, i);
    let acc = 0;
    for (let i = i0 + 1; i <= i1; i++) {
      acc += segLen(pts, i - 1);
      const kk = k0 + (total > 0 ? acc / total : 1) * (k1 - k0);
      if (kk > lo + 1e-9 && kk < hi - 1e-9) out.push([pts[2 * i], pts[2 * i + 1]]);
    }
  }
  out.push(pointAt(road, hi));
  return kmB < kmA ? out.reverse() : out;
}

// The vertex a mark of `road` stands for now, or -1. A junction of a road saved on another network has another number
// here: take the one within SAME_KM of where it lay.
const SAME_KM = 1;
function markVertex(road, [i, , key]) {
  if (!key) return -1;
  if (key.startsWith('t:') || road.net === R.net) return vIndex(key);
  const at = [road.pts[2 * i], road.pts[2 * i + 1]]; let best = -1, near = SAME_KM;
  R.nodes.forEach((p, v) => { if (Math.abs(p[1] - at[1]) > 0.02) return; const d = greatCircleKm(at, p); if (d < near) { near = d; best = v; } });
  return best;
}

/**
 * The road from a point part-way along `road` (at `kmAlong`) to a town: the wagon may carry on or turn back to any
 * junction it has passed or is heading for, then take the shortest open road (or the cheapest by `weight`; the stretch
 * back along the old road then costs `prefixRate` per km). Returns a road or null.
 */
export function fromRoad(year, road, kmAlong, toId, weight = null, prefixRate = 1, blocked = null) {
  if (!R || !townIx.has(toId) || !road || !road.marks) return null;
  const here = Math.max(0, Math.min(road.km, kmAlong));
  const seeds = [];
  for (const mark of road.marks) { const k = mark[1], v = markVertex(road, mark); if (v >= 0) seeds.push({ v, km: Math.abs(k - here), cost: Math.abs(k - here) * (weight ? prefixRate : 1), k }); }
  const goal = townIx.get(toId);
  const r = shortest(year, seeds, goal, weight, blocked);
  if (!r) return null;
  const seed = seeds.filter((s) => s.v === r.seed).sort((a, b) => a.km - b.km)[0];
  const prefix = { pts: [], marks: [], km: Math.abs(seed.k - here), crossings: [], passes: [] };
  // passes on the old road between the wagon and the junction it turns to, measured from the wagon
  if (PASS_OF && road.passes) {
    const lo = Math.min(here, seed.k), hi = Math.max(here, seed.k);
    prefix.passes = road.passes.filter(([k]) => k >= lo && k <= hi).map(([k, idx]) => [Math.round(Math.abs(k - here) * 1000) / 1000, idx]);
  }
  // fords and ferries on the stretch of the old road the wagon turns back along (2.0-alpha.19)
  const lo2 = Math.min(here, seed.k), hi2 = Math.max(here, seed.k);
  if (FORD_OF && road.fords) prefix.fords = road.fords.filter(([k]) => k >= lo2 && k <= hi2).map(([k, size]) => [Math.round(Math.abs(k - here) * 1000) / 1000, size]);
  if (FERRY && road.ferries) prefix.ferries = road.ferries.filter((k) => k >= lo2 && k <= hi2).map((k) => Math.round(Math.abs(k - here) * 1000) / 1000);
  // the stretch of the old road it uses has the old road's mix, in proportion
  if (MIX && road.mix && road.km > 0) prefix.mix = Object.fromEntries(Object.entries(road.mix).map(([k, x]) => [k, (x * prefix.km) / road.km]));
  else if (MIX && prefix.km > 0) prefix.mix = { [ACCESS_MIX]: prefix.km };
  if (ZONES && road.zones && road.km > 0) prefix.zones = Object.fromEntries(Object.entries(road.zones).map(([k, x]) => [k, (x * prefix.km) / road.km]));
  if (prefix.km > 1e-9) {
    // the stretch of the old road from where the wagon is to the junction it leaves by; it starts at an unnamed mark
    for (const p of slice(road, here, seed.k).slice(0, -1)) prefix.pts.push(p[0], p[1]);
    prefix.marks.push([0, 0, null]);
  }
  return assemble(r.seed, r.hops, prefix);
}

// ---- the ground a road covers: many of the map's roads run side by side, and on the ground those are one road ----
const NEAR_KM = 5, DOT_KM = 2, CELL = 0.1; // degrees; a cell is wider than NEAR_KM everywhere on the map
const LAT_KM = 110.57, lonKm = (lat) => 111.32 * Math.cos((lat * Math.PI) / 180);
function dotsOf(pts) {
  const out = [];
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const [x, y, x1, y1] = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3]], n = Math.max(1, Math.ceil(Math.hypot((x1 - x) * lonKm(y), (y1 - y) * LAT_KM) / DOT_KM));
    for (let k = 0; k < n; k++) out.push(x + ((x1 - x) * k) / n, y + ((y1 - y) * k) / n);
  }
  if (pts.length > 1) out.push(pts[pts.length - 2], pts[pts.length - 1]);
  return out;
}
/** How much (0 to 1) of another road, or of one edge, runs within NEAR_KM of these roads: { road(road), edge(i) }. */
export function covers(roads) {
  const grid = new Map(), cell = (x, y) => Math.floor(x / CELL) * 10000 + Math.floor(y / CELL);
  for (const r of roads) { const d = dotsOf(r.pts); for (let i = 0; i < d.length; i += 2) { const k = cell(d[i], d[i + 1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(d[i], d[i + 1]); } }
  const near = (x, y) => {
    const kx = lonKm(y), c = cell(x, y);
    for (const dx of [0, -10000, 10000]) for (let dy = -1; dy <= 1; dy++) {
      const g = grid.get(c + dx + dy);
      if (g) for (let i = 0; i < g.length; i += 2) if (((g[i] - x) * kx) ** 2 + ((g[i + 1] - y) * LAT_KM) ** 2 < NEAR_KM * NEAR_KM) return true;
    }
    return false;
  };
  const share = (d) => { let n = 0; for (let i = 0; i < d.length; i += 2) if (near(d[i], d[i + 1])) n++; return d.length ? (2 * n) / d.length : 0; };
  const known = new Map();
  return {
    road: (r) => share(dotsOf(r.pts)),
    edge(i) {
      if (i < 0) return 0;
      if (!known.has(i)) { if (!edgeDots.has(i)) edgeDots.set(i, dotsOf(R.shapes[i])); known.set(i, share(edgeDots.get(i))); }
      return known.get(i);
    },
  };
}

/** A straight stand-in road between two [lon, lat] points (used when no road data is loaded, e.g. engine tests). */
export function straight(a, b, fromKey, toKey) {
  const km = greatCircleKm(a, b);
  return { km: Math.round(km * 1000) / 1000, pts: [a[0], a[1], b[0], b[1]], marks: [[0, 0, fromKey], [1, km, toKey]], crossings: [] };
}

export function greatCircleKm(a, b) {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Is there a road in `year` from a town to any town `isGoal(id)` accepts? `blocked(edge, kmAt)` closes edges as in `shortest`. */
export function leadsOut(year, fromId, isGoal, blocked = null) {
  if (!R || !townIx.has(fromId)) return false;
  const adj = adjacency(year), start = townIx.get(fromId), dist = new Map([[start, 0]]), h = heap();
  h.push(0, start);
  while (h.size) {
    const [d, v] = h.pop();
    if (d > dist.get(v)) continue;
    if (v >= N && v !== start && isGoal(townIds[v - N])) return true;
    for (const [w, km, edge] of adj[v]) {
      if (blocked && edge >= 0 && blocked(edge, d)) continue;
      if (!dist.has(w) || d + km < dist.get(w) - 1e-9) { dist.set(w, d + km); h.push(d + km, w); }
    }
  }
  return false;
}

/** The trails that end at one of these places in `year` and lead nowhere else: ["sourceId:sourceKey", ...]. */
export function trailsOnlyTo(year, ids) {
  if (!R) return [];
  const ends = new Map(R.access.filter((a) => ids.includes(a[0])).map((a) => [a[1], []]));
  for (const e of R.edges) if (e[2] <= year && year < e[3]) for (const v of [e[0], e[1]]) if (ends.has(v)) ends.get(v).push(`${e[6]}:${e[7]}`);
  return [...ends.values()].filter((l) => l.length === 1).flat();
}

/** Towns reachable from `fromId` in `year` (ids), for tests and tools. */
export function reachable(year, fromId) {
  if (!R || !townIx.has(fromId)) return [];
  const adj = adjacency(year), seen = new Set([townIx.get(fromId)]), q = [townIx.get(fromId)];
  while (q.length) { const v = q.pop(); for (const [w] of adj[v]) if (!seen.has(w)) { seen.add(w); q.push(w); } }
  return townIds.filter((id) => seen.has(townIx.get(id)));
}
