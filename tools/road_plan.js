// tools/road_plan.js: pure. What a trip on the drawn roads would be like, for tools/route_editor.html: the routes the game
// would offer between two towns, with each road's own danger and weather. No DOM, no files.
//
// It hands the drawing to the game's own road search (src/routes.js) and follows src/travel.js for time, wear, fords, shut
// passes and which routes are worth listing. Danger and weather are new and not in the game yet; every number of theirs is
// at the top here. With `game: true` planTrip leaves them out and must give what travel.quote gives.
import * as routes from '../src/routes.js';
import { hourOf, dateOf } from '../src/clock.js';
import { nearestOn, kmBetween, JOIN_KM } from './road_join.js';

// ---- the two settings of a road ----
/** Danger: outlaws and unrest. A road keeps `share` of what the game has there (its war and outlaw years too), plus `more` per km. */
export const DANGER = { patrolled: { label: 'Patrolled', share: 0.25, more: 0 }, usual: { label: 'Usual', share: 1, more: 0 }, risky: { label: 'Risky', share: 1, more: 0.8 }, notorious: { label: 'Notorious', share: 1, more: 2 } };
/** Weather: trouble per km from January to December. Each averages over the year what the game has for that ground all year. */
export const WEATHER = {
  hot: { label: 'Hot and dry', months: [0.3, 0.3, 0.6, 0.9, 1.3, 1.9, 2.1, 2, 1.4, 0.6, 0.3, 0.3] },
  cold: { label: 'Cold and snowy', months: [2.6, 2.6, 2, 1.4, 0.7, 0.4, 0.3, 0.3, 0.5, 0.9, 1.6, 2.3] },
  wet: { label: 'Wet and muddy', months: [1.7, 1.7, 1.5, 1.3, 0.9, 0.5, 0.3, 0.3, 0.5, 1.1, 1.7, 1.7] },
  open: { label: 'Open plains', months: [1.2, 1.1, 1, 1.2, 1.3, 1.2, 1, 0.9, 0.7, 0.6, 0.8, 1] },
};
export const HARD = { mild: { label: 'Mild', times: 0.5 }, usual: { label: 'Usual', times: 1 }, severe: { label: 'Severe', times: 2 } };
/** The weather of a road set to "land": it follows the ground, mile by mile. */
export const LAND = { desert: 'hot', mountain: 'cold', forest: 'wet', plains: 'open' };
const SAFE_SKY = 0.15; // how much weather counts, against danger, when the safest route is looked for (in the game: as much)
const DRAG = 0.12; // weather above 1 per km slows and wears a wagon by this much for each 1 more
const WORDS = { danger: [[0.3, 'low'], [0.8, 'fair'], [1.6, 'high'], [Infinity, 'very high']], weather: [[0.6, 'mild'], [1.3, 'fair'], [2.3, 'hard'], [Infinity, 'severe']] };
const word = (what, perKm) => WORDS[what].find(([below]) => perKm < below)[1];

// ---- the ground a line crosses ----
function inRing(p, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
const boxOf = (pts) => { let w = 180, s = 90, e = -180, n = -90; for (const [x, y] of pts) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; } return [w, s, e, n]; };
const inBox = (b, p) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const meet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const sizeOfRank = (rank) => (rank <= 3 ? 2 : rank <= 6 ? 1 : 0); // as tools/build_road_attrs.js

/** Reads the ground under a line, and remembers it as long as the line lives: { land(pts), fords(pts) }. */
export function surveyor({ regions, dangers, rivers = null }) {
  const boxed = (l) => l.map((a) => ({ ...a, box: boxOf(a.ring) })), grounds = regions.order.map((t) => [t, boxed(regions.areas.filter((a) => a.terrain === t))]), areas = boxed(dangers.areas), lands = new WeakMap(), crossed = new WeakMap();
  const terrainAt = (p) => { for (const [t, l] of grounds) for (const a of l) if (inBox(a.box, p) && inRing(p, a.ring)) return t; return 'plains'; };
  const water = rivers && rivers.features.filter((f) => f.properties?.featureClass === 'River').flatMap((f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates).map((c) => ({ name: f.properties.name || '', size: sizeOfRank(Number(f.properties.rank) || 10), c, box: boxOf(c) })));
  return {
    /** Stretches of one terrain and the same danger areas: [{ a, b, terrain, areas }], a and b in km along the line. */
    land(pts) {
      if (lands.has(pts)) return lands.get(pts); const out = []; let km = 0;
      for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]], len = kmBetween(p, q), n = Math.max(1, Math.ceil(len));
        for (let j = 0; j < n; j++) { const f = (j + 0.5) / n, at = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f], terrain = terrainAt(at), here = []; areas.forEach((a, k) => { if (inBox(a.box, at) && inRing(at, a.ring)) here.push(k); }); const l = out.at(-1), end = km + (len * (j + 1)) / n;
          if (l && l.terrain === terrain && l.areas.join() === here.join()) l.b = end; else out.push({ a: l ? l.b : 0, b: end, terrain, areas: here }); }
        km += len; }
      lands.set(pts, out); return out;
    },
    /** Where the line crosses a mapped river: [{ km, size, name }]. A river that winds across it within 2 km counts once. */
    fords(pts) {
      if (!water) return []; if (crossed.has(pts)) return crossed.get(pts); const out = [], box = boxOf(pts), near = water.filter((w) => meet(w.box, box)); let km = 0;
      for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]], len = kmBetween(p, q), seg = boxOf([p, q]), rx = q[0] - p[0], ry = q[1] - p[1];
        for (const w of near) if (meet(w.box, seg)) for (let j = 1; j < w.c.length; j++) { const [c, d] = [w.c[j - 1], w.c[j]], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx; if (!den) continue; const t = ((c[0] - p[0]) * sy - (c[1] - p[1]) * sx) / den, u = ((c[0] - p[0]) * ry - (c[1] - p[1]) * rx) / den; if (t >= 0 && t < 1 && u >= 0 && u < 1) out.push({ km: km + len * t, size: w.size, name: w.name }); }
        km += len; }
      out.sort((x, y) => x.km - y.km); const kept = []; for (const f of out) if (!kept.some((k) => k.name === f.name && f.km - k.km < 2)) kept.push(f);
      crossed.set(pts, kept); return kept;
    },
  };
}

// ---- the drawing as the game's own road data ----
/** Roads with a ferry, by the source key of the road they were copied from, and where it crosses. */
export const FERRIES = [{ key: 'connectivity-corridors:houston--galveston', text: 'Galveston Bay narrow ferry approach', at: [-94.88, 29.29] }, { key: 'connectivity-corridors:portland--olympia', text: 'Columbia River crossing', at: [-122.65, 45.61] }];
const PASS_KM = 5, NEAR_SUMMIT = 30, ON_SUMMIT = 8; // a pass shuts this much each way of its summit, on roads this near it
/**
 * { roads, attrs, passes, label } as src/routes.js wants them (label: each edge's road number). `found` is what joins()
 * returned. A large river on a road with a ferry is no ford. A pass belongs to the roads copied from its `sources`
 * (data/road_passes.json), and to any other right on its summit.
 */
export function gameNetwork({ roads, towns, found, survey, dangers, passes }) {
  const along = roads.map((r) => { let s = 0; return r.pts.map((p, i) => (s += i ? kmBetween(r.pts[i - 1], p) : 0)); }), stops = roads.map(() => []), nodes = [], edges = [], shapes = [], label = [], access = [], rows = [], zones = {}, fords = {}, classes = [];
  const stop = (i, km, pt) => { const have = stops[i].find((s) => Math.abs(s.km - km) < 0.05); if (have) return have.node; nodes.push(pt); stops[i].push({ km, node: nodes.length - 1 }); return nodes.length - 1; };
  const kmOf = (i, q) => along[i][q.i] + q.t * (along[i][q.i + 1] - along[i][q.i]), place = (i, p) => { const q = nearestOn(roads[i].pts, p); return stop(i, kmOf(i, q), q.pt); };
  const ptAt = (i, km) => { const a = along[i]; let k = 0; while (k < a.length - 2 && a[k + 1] < km) k++; const t = a[k + 1] > a[k] ? (km - a[k]) / (a[k + 1] - a[k]) : 0, [p, q] = [roads[i].pts[k], roads[i].pts[k + 1]]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
  const classOf = (name) => { let k = classes.indexOf(name); if (k < 0) k = classes.push(name) - 1; return k; };
  const add = (u, v, from, to, km, n, mode, pts, row) => { edges.push([u, v, from, to + 1, km, edges.length, n ? 'drawn' : 'join', String(n), mode]); shapes.push(pts.flat()); label.push(n); rows.push(row); return edges.length - 1; };
  const joined = new Set(); for (const [a, b, pt] of found.pairs) { const u = place(a, pt), v = place(b, pt), from = Math.max(roads[a].from, roads[b].from), to = Math.min(roads[a].to, roads[b].to), key = u < v ? `${u}|${v}` : `${v}|${u}`; if (from > to || joined.has(key)) continue; joined.add(key); add(u, v, from, to, 0, 0, 'wagon', [nodes[u], nodes[v]], [classOf('main'), 0, 0, 0, 0]); }
  for (const [id, list] of found.served) for (const i of list) { const q = nearestOn(roads[i].pts, towns[id].lonlat), from = Math.max(roads[i].from, towns[id].founded || 0); if (from <= roads[i].to) access.push([id, stop(i, kmOf(i, q), q.pt), from, roads[i].to + 1, q.km]); }
  // a road that only leads up to one that crosses the pass is not shut with it (a road broken in two near a summit)
  const onPass = (p, k) => { const near = roads.flatMap((r, i) => { const q = nearestOn(r.pts, p.summit), own = (p.sources || []).some((key) => ` ${r.sourceKeys || ''} `.includes(` ${key} `)); return q.km > (own ? NEAR_SUMMIT : ON_SUMMIT) ? [] : [{ i, q, end: q.i + q.t < 1e-9 || q.i + q.t > r.pts.length - 1 - 1e-9 }]; }); return near.filter((x) => !(x.end && near.some((o) => o.q.km < x.q.km - 0.05 && nearestOn(roads[o.i].pts, x.q.pt).km <= JOIN_KM))); };
  const shut = passes.passes.flatMap((p, k) => onPass(p).flatMap(({ i, q }) => { const km = kmOf(i, q), a = Math.max(0, km - PASS_KM), b = Math.min(along[i].at(-1), km + PASS_KM); if (b - a < 1) return []; stop(i, a, ptAt(i, a)); stop(i, b, ptAt(i, b)); return [{ k, i, a, b, edges: [] }]; }));
  roads.forEach((r, i) => {
    stop(i, 0, r.pts[0]); stop(i, along[i].at(-1), r.pts.at(-1)); const l = stops[i].sort((x, y) => x.km - y.km), land = survey.land(r.pts), ferry = FERRIES.some(({ key }) => ` ${r.sourceKeys || ''} `.includes(` ${key} `)), wet = survey.fords(r.pts).filter((f) => !(ferry && f.size === 2)), cls = classOf([r.kind, r.danger || 'usual', r.weather || 'land', r.hard || 'usual'].join('|'));
    for (let j = 1; j < l.length; j++) { const [a, b] = [l[j - 1], l[j]], km = { plains: 0, mountain: 0, desert: 0, forest: 0 }, inside = new Map();
      for (const s of land) { const x = Math.min(s.b, b.km) - Math.max(s.a, a.km); if (x <= 0) continue; km[s.terrain] += x; for (const k of s.areas) inside.set(k, (inside.get(k) || 0) + x); }
      const e = add(a.node, b.node, r.from, r.to, b.km - a.km, r.n, r.kind === 'trail' ? 'cattle' : 'wagon', [nodes[a.node], ...r.pts.filter((_, k) => along[i][k] > a.km + 1e-6 && along[i][k] < b.km - 1e-6), nodes[b.node]], [cls, km.plains, km.mountain, km.desert, km.forest]);
      if (inside.size) zones[e] = [...inside]; const here = wet.filter((f) => f.km >= a.km && f.km < b.km); if (here.length) fords[e] = here.map((f) => [f.km - a.km, f.size, f.name]);
      for (const s of shut) if (s.i === i && a.km < s.b - 0.1 && b.km > s.a + 0.1) s.edges.push(e); }
  });
  return { roads: { nodes, edges, shapes, access, places: towns, crossings: {} }, label, passes: { passes: passes.passes.map((p, k) => ({ ...p, edges: shut.filter((s) => s.k === k).flatMap((s) => s.edges.map((i) => ({ i }))) })) },
    attrs: { classes, terrains: ['plains', 'mountain', 'desert', 'forest'], edges: rows, zones, areas: dangers.areas.map((a) => a.id), fords, fordSizes: ['small', 'medium', 'large'], ferries: [] } };
}

// ---- a trip ----
const KM = routes.KM_PER_MILE, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], NOMINAL_MPH = 6;
const OTHER = { maxLonger: 1.4, newGround: 0.5, besideCost: 3 }, SAME = { apart: 0.1, time: 0.05, wear: 0.01, chance: 0.03 }; // as travel.js
const parts = (key) => { const [terrain, cls, danger = 'usual', weather = 'land', hard = 'usual'] = key.split('|'); return { terrain, cls, danger, weather, hard }; };
let loaded = null, ends = new Map(); // the network src/routes.js holds now, and its edges by their two nodes

/** The routes between two towns for a wagon that leaves at 8 in the morning on the 10th of the month, and how each compares.
 *  { options: [{ kind, same, km, hours, wear, danger, weather, pts, roads, areas }], shut }, where shut is { pass, reopens } if snow has
 *  shut the direct road (with no options: every road), else null.
 *  danger and weather are { perKm, chance, word }: the chance of any such trouble on the trip, and a word for how it is by the mile. */
export function planTrip({ net, from, to, year, month, wagon, rules, dangers, game = false }) {
  if (loaded !== net) { routes.init(net.roads, net.attrs, net.passes); loaded = net; ends = new Map(net.roads.edges.flatMap((e, i) => [[`${e[0]}|${e[1]}`, i], [`${e[1]}|${e[0]}`, i]])); }
  const now = hourOf(year, month, 10) + 8, scale = Math.max(0, Math.min(1, Number(wagon.road_cost_scale) || 0)), areas = new Map(dangers.areas.map((a) => [a.id, a])), base = dangers.base, chance = (x) => 1 - Math.exp(-dangers.rate * x);
  const memo = (f) => { const m = new Map(); return (k) => { if (!m.has(k)) m.set(k, f(k)); return m.get(k); }; }, main = (cls) => (cls === 'main' ? base.mainRoad : 1), level = (d) => (game ? DANGER.usual : DANGER[d] || DANGER.usual);
  const skies = memo((key) => { const p = parts(key); if (game) return Number(base.weather[p.terrain]) || 1; return WEATHER[p.weather === 'land' ? LAND[p.terrain] : p.weather].months[month - 1] * HARD[p.hard].times; });
  const drag = (key) => (game ? 1 : 1 + DRAG * Math.max(0, skies(key) - 1)), mph = (terrain) => Math.max(0.5, Math.max(1, wagon.speed_mph) * Math.max(0.1, wagon.terrain_mult?.[terrain] ?? 1));
  const hours = memo((key) => { const p = parts(key); return drag(key) / (mph(p.terrain) * Math.max(0.05, 1 - (rules.classes[p.cls]?.slow || 0) * scale) * KM); });
  const wears = memo((key) => { const p = parts(key); return ((rules.wear.per100mi / 100 / KM) * (rules.classes[p.cls]?.wear || 1) * (rules.wear.terrain[p.terrain] || 1)) * drag(key); });
  const lawless = memo((key) => { const p = parts(key), l = level(p.danger); return base.outlaw * main(p.cls) * l.share + l.more; });
  const inArea = memo((key) => { const [id, cls, d] = key.split('|'), a = areas.get(id); if (!a || year < a.from || year > a.to) return 0; return (a.kind === 'outlaw' ? Math.max(0, a.level - base.outlaw) : a.level) * main(cls) * level(d).share; });
  const sum = (l, f) => l.reduce((s, [k, km]) => s + km * f(k), 0), dangerOf = (mix, zones) => sum(mix, lawless) + sum(zones, inArea);
  const fordHours = (size, h) => rules.fords.hours[['small', 'medium', 'large'][size]] * (h !== null && rules.fords.snowmelt.months.includes(dateOf(h).month) ? rules.fords.snowmelt.mult : 1) * scale;
  const hair = 1e-9, mix = routes.edgeMix, weight = { shortest: null, fastest: (e, km) => sum(mix(e, km), hours) + routes.fordsOf(e).reduce((s, [, size]) => s + fordHours(size, null), 0) + km * hair, easiest: (e, km) => sum(mix(e, km), wears) + km * hair, safest: (e, km) => sum(mix(e, km), skies) * (game ? 1 : SAFE_SKY) + dangerOf(mix(e, km), routes.edgeZones(e)) + km * hair };
  const P = net.passes.passes, closed = (k, h) => P[k].closed.includes(dateOf(h).month), test = (speed) => (e, kmAt) => { const k = routes.passOfEdge(e); return k >= 0 && closed(k, now + kmAt / KM / speed); };
  const reopen = (k, h) => { for (let i = 0; i < 24 && closed(k, h); i++) { const d = dateOf(h); h = d.month === 12 ? hourOf(d.year + 1, 1, 1) : hourOf(d.year, d.month + 1, 1); } return h; };
  const find = (kind) => { const open = routes.find(year, from, to, weight[kind]); if (!open) return null; const road = routes.find(year, from, to, weight[kind], test(kind === 'shortest' ? NOMINAL_MPH : mph('plains'))); return road && { road, detour: road.km !== open.km }; };
  const best = ['shortest', 'fastest', 'easiest', 'safest'].map((kind) => ({ kind, ...find(kind) })).filter((x) => x.road);
  // the shut pass on the direct road, when there is no way round it or the way round is what is listed
  const direct = best[0]?.kind === 'shortest' && !best[0].detour ? null : routes.find(year, from, to), at = direct && direct.passes.slice().sort((a, b) => a[0] - b[0]).find(([km, k]) => closed(k, now + km / KM / NOMINAL_MPH));
  const shut = at ? { pass: P[at[1]].name, reopens: MONTHS[dateOf(reopen(at[1], now + at[0] / KM / NOMINAL_MPH)).month - 1] } : null;
  if (!best.length) return { options: [], shut };
  { const c = routes.covers(best.map((x) => x.road)), road = routes.find(year, from, to, (e, km) => km * (1 + (OTHER.besideCost - 1) * c.edge(e)), test(mph('plains'))); if (road && road.km <= best[0].road.km * OTHER.maxLonger && c.road(road) <= 1 - OTHER.newGround) best.push({ kind: 'other', road, detour: false }); }
  const options = [];
  for (const { kind, road, detour } of best) {
    const ground = Object.entries(road.mix), zones = Object.entries(road.zones), moving = Math.max(1, Math.ceil(sum(ground, hours) - hair)); let wait = 0;
    for (const [km, what, isPass] of [...road.passes.map((x) => [...x, true]), ...road.fords].sort((a, b) => a[0] - b[0])) { const h = now + moving * (km / road.km) + wait; wait += isPass ? reopen(what, h) - h : fordHours(what, h); }
    const d = dangerOf(ground, zones), w = sum(ground, skies), o = { kind, same: [], km: road.km, hours: moving + wait, wear: sum(ground, wears) * (detour ? rules.wear.detour : 1), danger: { perKm: d / road.km, chance: chance(d), word: word('danger', d / road.km) }, weather: { perKm: w / road.km, chance: chance(w), word: word('weather', w / road.km) }, chance: chance(d + w), pts: road.pts, road };
    const chances = (x) => (game ? [x.chance] : [x.danger.chance, x.weather.chance]), near = (x, by) => chances(x).every((c, i) => Math.abs(c - chances(o)[i]) < by);
    const alike = (x) => (Math.abs(x.km - o.km) < 1e-6 && x.road.marks.length === road.marks.length && x.road.marks.every((m, i) => m[2] === road.marks[i][2])) || (Math.abs(x.km - o.km) < KM && Math.abs(x.hours - o.hours) < 1 && Math.abs(x.wear - o.wear) < 0.005 && near(x, 0.01))
      || (Math.abs(x.hours - o.hours) <= Math.max(1, x.hours * SAME.time) && Math.abs(x.wear - o.wear) < SAME.wear && near(x, SAME.chance) && routes.covers([x.road]).road(road) >= 1 - SAME.apart && routes.covers([road]).road(x.road) >= 1 - SAME.apart);
    const twin = kind !== 'other' && options.find(alike); if (twin) { twin.same.push(kind); continue; }
    o.roads = []; for (let i = 1; i < road.marks.length; i++) { const e = ends.get(`${road.marks[i - 1][2].slice(1)}|${road.marks[i][2].slice(1)}`), n = e === undefined ? 0 : net.label[e]; if (n && !o.roads.includes(n)) o.roads.push(n); }
    const by = new Map(); for (const [k, km] of zones) if (inArea(k) > 0) { const { name } = areas.get(k.split('|')[0]); by.set(name, (by.get(name) || 0) + km); } o.areas = [...by].map(([name, km]) => ({ name: name.split(' (')[0], km })).sort((a, b) => b.km - a.km);
    options.push(o);
  }
  return { options, shut };
}
