// tools/road_trips.js: pure. How far it is from town to town on the drawn roads and in today's game, and which trips have
// become long detours, for tools/route_editor.html. No DOM, no files.
import { nearestOn, kmBetween, FAR_TOWN_KM } from './road_join.js';

/** A trip is a detour if it is this many times as long as in today's game, and this many km longer. */
export const TIMES = 1.25, MORE_KM = 80;
const PASSING_KM = 16; // a trip that goes this little out of its way for a town passes through it
const isLong = (km, was) => km > was * TIMES && km - was > MORE_KM;

/** A road network. Edges are { u, v, km, from, to, road }: two nodes, the first and last open year, and any label. */
export function network(size, edges) {
  const at = Array.from({ length: size }, () => []), changes = new Set();
  edges.forEach((e, i) => { at[e.u].push(i); at[e.v].push(i); changes.add(e.from); changes.add(e.to + 1); });
  /** Shortest ways from a node in year y (null: every road open): { km, via }, via being the edge each node is reached by. */
  function run(start, y) {
    const km = new Float64Array(size).fill(Infinity), via = new Int32Array(size).fill(-1), heap = [[0, start]]; km[start] = 0;
    while (heap.length) {
      const [d, v] = heap[0], last = heap.pop();
      if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; }
      if (d > km[v]) continue;
      for (const i of at[v]) {
        const e = edges[i]; if (y !== null && (y < e.from || y > e.to)) continue;
        const w = e.u === v ? e.v : e.u, k = d + e.km; if (k >= km[w]) continue;
        km[w] = k; via[w] = i; let c = heap.length; while (c) { const up = (c - 1) >> 1; if (heap[up][0] <= k) break; heap[c] = heap[up]; c = up; } heap[c] = [k, w];
      }
    }
    return { km, via };
  }
  return { size, edges, changes, run };
}

/** The drawn roads as a network. Towns come first, in the order of `towns`; `found` is what joins() returned. */
export function drawnNetwork(roads, towns, found) {
  const ids = Object.keys(towns), edges = [], stops = roads.map(() => []); let size = ids.length;
  const along = roads.map((r) => { let s = 0; return r.pts.map((p, i) => (s += i ? kmBetween(r.pts[i - 1], p) : 0)); });
  const stop = (i, q) => { stops[i].push([along[i][q.i] + q.t * (along[i][q.i + 1] - along[i][q.i]), size]); return size++; };
  for (const [a, b, pt] of found.pairs) edges.push({ u: stop(a, nearestOn(roads[a].pts, pt)), v: stop(b, nearestOn(roads[b].pts, pt)), km: 0, from: Math.max(roads[a].from, roads[b].from), to: Math.min(roads[a].to, roads[b].to), road: -1 });
  ids.forEach((id, k) => { for (const i of found.served.get(id)) { const q = nearestOn(roads[i].pts, towns[id].lonlat); edges.push({ u: k, v: stop(i, q), km: q.km, from: Math.max(roads[i].from, towns[id].founded), to: roads[i].to, road: -1 }); } });
  stops.forEach((l, i) => { l.sort((x, y) => x[0] - y[0]); for (let j = 1; j < l.length; j++) edges.push({ u: l[j - 1][1], v: l[j][1], km: l[j][0] - l[j - 1][0], from: roads[i].from, to: roads[i].to, road: i }); });
  return network(size, edges);
}

/**
 * The detours, as a generator, so that a page can stop for breath at every yield. Returns [{ town, trips }], one entry to a
 * town, worst first; a trip is { to, km, was, y, years, help }: its length on the drawn roads and today's in the worst year
 * y, and all its years. A trip that is long only because it passes along another long one is left out.
 * `today` = { net, nodeOf(id) }; `cache` = a Map kept between calls, for today's distances. `help` says what would shorten it:
 * { shut: [road index] } roads closed that year, { near: [road index], town, km } roads that pass a town by, or null.
 */
export function* detours({ roads, towns, found, game, today, cache, years }) {
  const ids = Object.keys(towns), net = drawnNetwork(roads, towns, found), place = new Map(ids.map((id, k) => [id, k])), all = new Map();
  let last = [];
  for (const y of years) {
    const first = y === years[0];
    if (!cache.has(y)) {
      if (!first && !today.net.changes.has(y) && cache.has(y - 1)) cache.set(y, cache.get(y - 1));
      else { const rows = new Map(); for (const p of game) { if (towns[p].founded > y) continue; const { km } = today.net.run(today.nodeOf(p), y); rows.set(p, new Map(game.map((q) => [q, km[today.nodeOf(q)]]))); yield; } cache.set(y, rows); }
    }
    if (first || net.changes.has(y) || today.net.changes.has(y)) {
      const was = cache.get(y), here = [...was.keys()], long = new Map(); last = [];
      here.forEach((p, i) => { const { km } = net.run(place.get(p), y); for (const q of here.slice(i + 1)) { const a = km[place.get(q)], b = was.get(p).get(q); if (Number.isFinite(a) && Number.isFinite(b) && isLong(a, b)) { long.set(`${p}|${q}`, 1).set(`${q}|${p}`, 1); last.push({ p, q, km: a, was: b, y }); } } });
      last = last.filter(({ p, q, was: b }) => !here.some((r) => r !== p && r !== q && was.get(p).get(r) + was.get(r).get(q) <= b + PASSING_KM && (long.has(`${p}|${r}`) || long.has(`${r}|${q}`))));
      yield;
    }
    for (const t of last) { const k = `${t.p}|${t.q}`, a = all.get(k); if (!a) all.set(k, { ...t, years: [y] }); else { a.years.push(y); if (t.km - t.was > a.km - a.was) Object.assign(a, t); } }
  }
  // one entry to a town: the town with the most of them first
  let left = [...all.values()]; const out = [], more = (l) => l.reduce((s, t) => s + t.km - t.was, 0);
  while (left.length) {
    const by = new Map(); for (const t of left) for (const id of [t.p, t.q]) (by.get(id) || by.set(id, []).get(id)).push(t);
    const [town, mine] = [...by].sort((a, b) => b[1].length - a[1].length || more(b[1]) - more(a[1]))[0];
    out.push({ town, trips: mine.sort((a, b) => b.km - b.was - a.km + a.was).map((t) => ({ to: t.p === town ? t.q : t.p, km: t.km, was: t.was, y: t.y, years: t.years })) });
    left = left.filter((t) => !mine.includes(t));
  }
  for (const { town, trips } of out) { trips[0].help = helpFor(town, trips[0]); yield; }
  return out;

  function helpFor(town, { to, was, y }) {
    const open = (i) => roads[i].from <= y && y <= roads[i].to, { km, via } = net.run(place.get(town), null);
    if (!isLong(km[place.get(to)], was)) { const shut = new Set(); for (let v = place.get(to); via[v] >= 0;) { const e = net.edges[via[v]]; if (e.road >= 0 && !open(e.road)) shut.add(e.road); v = e.u === v ? e.v : e.u; }
      // the shortest way may use closed roads it could do without: keep only those the trip needs
      const mends = (set) => !isLong(drawnNetwork(roads.map((r, i) => (set.has(i) ? { ...r, from: Math.min(r.from, y), to: Math.max(r.to, y) } : r)), towns, found).run(place.get(town), y).km[place.get(to)], was);
      for (const i of [...shut]) { const less = new Set(shut); less.delete(i); if (less.size && mends(less)) shut.delete(i); }
      if (shut.size) return { shut: [...shut] };
    }
    for (const id of [town, to]) { // a road that passes close by without serving the town, and would mend the trip if it did
      const near = roads.map((r, i) => [i, nearestOn(r.pts, towns[id].lonlat).km]).filter(([i, d]) => d <= FAR_TOWN_KM && open(i) && !found.served.get(id).includes(i)); if (!near.length) continue;
      const with_ = drawnNetwork(roads, towns, { pairs: found.pairs, served: new Map(found.served).set(id, [...found.served.get(id), ...near.map(([i]) => i)]) });
      if (!isLong(with_.run(place.get(town), y).km[place.get(to)], was)) return { near: near.map(([i]) => i), town: id, km: Math.min(...near.map(([, d]) => d)) };
    }
    return null;
  }
}
