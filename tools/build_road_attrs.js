// tools/build_road_attrs.js: builds data/road_attrs.json, the facts about each road that road rules apply to
// (docs/ROADS.md): its class with the danger and weather the owner gave it, and its km in each terrain.
//
//   node tools/build_road_attrs.js            write data/road_attrs.json
//   node tools/build_road_attrs.js --check    fail if it is out of date
//
// Inputs: data/roads.json (built from the owner's drawn roads), data/road_regions.json (hand-drawn terrain areas, reviewed by
// the owner), data/road_rules.json (which road sources and modes make each class), data/road_dangers.json (danger
// areas: each edge's km inside each, whatever the year; the years are applied in play). Run it after either road build.
// Terrain: each piece of a road's shape is sampled about every SAMPLE_KM at its middle; the edge's map km is shared
// out by length, so an edge's terrain km always add up to its km.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawnRoads } from './build_roads.js';
import { DANGER, WEATHER, HARD } from '../src/road_settings.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'data', 'road_attrs.json');
const SAMPLE_KM = 1;
export const TERRAINS = ['plains', 'mountain', 'desert', 'forest'];

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const RAD = Math.PI / 180;
const kmBetween = (a, b) => Math.hypot((b[0] - a[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * RAD), (b[1] - a[1]) * 110.574);

function inRing(p, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** terrainAt([lon, lat]) for the given regions file: the first terrain in regions.order whose area holds the point, else plains. */
export function terrainLookup(regions) {
  const byTerrain = regions.order.map((t) => regions.areas.filter((a) => a.terrain === t).map((a) => {
    const xs = a.ring.map((p) => p[0]), ys = a.ring.map((p) => p[1]);
    return { ring: a.ring, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  }));
  return (p) => {
    for (let k = 0; k < regions.order.length; k++) {
      for (const a of byTerrain[k]) if (p[0] >= a.box[0] && p[0] <= a.box[2] && p[1] >= a.box[1] && p[1] <= a.box[3] && inRing(p, a.ring)) return regions.order[k];
    }
    return 'plains';
  };
}

/** The class of an edge: by mode first (cattle trails), then by source (main roads), else a wagon road. */
export function classOf(rules, sourceId, mode) {
  for (const [id, c] of Object.entries(rules.classes)) if (c.modes && c.modes.includes(mode)) return id;
  for (const [id, c] of Object.entries(rules.classes)) if (c.sources && c.sources.includes(sourceId)) return id;
  return 'wagon';
}

/** areasAt([lon, lat]) for the given danger areas: the indexes of every area holding the point. */
export function areaLookup(areas) {
  const boxed = areas.map((a) => {
    const xs = a.ring.map((p) => p[0]), ys = a.ring.map((p) => p[1]);
    return { ring: a.ring, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
  return (p) => {
    const out = [];
    boxed.forEach((a, i) => { if (p[0] >= a.box[0] && p[0] <= a.box[2] && p[1] >= a.box[1] && p[1] <= a.box[3] && inRing(p, a.ring)) out.push(i); });
    return out;
  };
}

// ---- river crossings (2.0-alpha.19): fords by the river's size, and ferries where the road notes one ----
export const RIVER_SIZES = ['small', 'medium', 'large']; // index in road_attrs fords
const sizeOfRank = (rank) => (rank <= 3 ? 2 : rank <= 6 ? 1 : 0); // map river ranks: 1-3 large, 4-6 medium, 7-10 small
const segCross = (p1, p2, p3, p4) => {
  const d = (a, b, c) => (c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0]);
  return d(p3, p4, p1) * d(p3, p4, p2) < 0 && d(p1, p2, p3) * d(p1, p2, p4) < 0;
};
/** The river lines of the map (featureClass River; lakes are not crossed by fords): { name, rank, c: [[lon, lat]...] }. */
function riverLines() {
  const g = JSON.parse(fs.readFileSync(path.join(root, 'map', 'data', 'rivers.geojson'), 'utf8'));
  const out = [];
  for (const f of g.features) {
    if (f.properties?.featureClass !== 'River') continue;
    const geom = f.geometry;
    const parts = geom.type === 'LineString' ? [geom.coordinates] : geom.type === 'MultiLineString' ? geom.coordinates : [];
    for (const c of parts) out.push({ name: f.properties.name || '', rank: Number(f.properties.rank) || 10, c });
  }
  return out;
}

export function build() {
  const roads = read('data/roads.json'), regions = read('data/road_regions.json'), rules = read('data/road_rules.json');
  const dangers = read('data/road_dangers.json');
  const rivers = riverLines();
  const isFerry = (i) => Boolean(roads.crossings && roads.crossings[i] && /ferry|crossing/i.test(roads.crossings[i]));
  for (const a of regions.areas) if (!TERRAINS.includes(a.terrain)) throw new Error(`road_regions: ${a.name} has unknown terrain ${a.terrain}`);
  const terrainAt = terrainLookup(regions), areasAt = areaLookup(dangers.areas);
  // a class label is "class|danger|weather|hard" (src/road_settings.js), the settings being the drawn road's
  const drawn = new Map(drawnRoads().map((r) => [r.n, r])), classes = [];
  const labelOf = (e) => {
    const r = drawn.get(e[5]);
    if (!DANGER[r.danger] || !(r.weather === 'land' || WEATHER[r.weather]) || !HARD[r.hard]) throw new Error(`road ${r.n} has an unknown setting: ${r.danger}, ${r.weather}, ${r.hard}`);
    const label = [classOf(rules, e[6], e[8]), r.danger, r.weather, r.hard].join('|'), at = classes.indexOf(label);
    return at < 0 ? classes.push(label) - 1 : at;
  };
  const zones = {}; // edge index -> [[area index, km]]: km of the edge inside each danger area (any year)
  const edges = roads.edges.map((e, i) => {
    const s = roads.shapes[i], km = e[4];
    const share = Object.fromEntries(TERRAINS.map((t) => [t, 0]));
    const inArea = new Map();
    let total = 0;
    for (let k = 0; k + 3 < s.length; k += 2) {
      const a = [s[k], s[k + 1]], b = [s[k + 2], s[k + 3]], len = kmBetween(a, b);
      const n = Math.max(1, Math.ceil(len / SAMPLE_KM));
      for (let j = 0; j < n; j++) {
        const f = (j + 0.5) / n, p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        share[terrainAt(p)] += len / n;
        for (const ai of areasAt(p)) inArea.set(ai, (inArea.get(ai) || 0) + len / n);
      }
      total += len;
    }
    if (total > 0 && inArea.size) {
      const z = [...inArea].sort((x, y) => x[0] - y[0]).map(([ai, l]) => [ai, Math.round((km * Math.min(1, l / total)) * 1000) / 1000]).filter((x) => x[1] > 0);
      if (z.length) zones[i] = z;
    }
    if (total <= 0) share[terrainAt([s[0], s[1]])] = 1, total = 1;
    // the edge's km shared out by length; the last terrain with any share takes the rounding, so they add up exactly
    const out = TERRAINS.map((t) => Math.round((km * share[t] / total) * 1000) / 1000);
    const last = TERRAINS.map((t) => share[t] > 0).lastIndexOf(true);
    out[last] = Math.round((km - out.reduce((x, y, j) => (j === last ? x : x + y), 0)) * 1000) / 1000;
    return [labelOf(e), ...out];
  });
  // fords: where each non-ferry road crosses a mapped river, [kmAlong, size index, river name] (size: RIVER_SIZES)
  const fords = {}, ferries = [];
  roads.edges.forEach((e, i) => {
    if (isFerry(i)) { ferries.push(i); return; }
    const s = roads.shapes[i], km = e[4];
    if (!(km > 0) || s.length < 4) return;
    const pts = [], cum = [0];
    for (let k = 0; k + 1 < s.length; k += 2) pts.push([s[k], s[k + 1]]);
    for (let a = 1; a < pts.length; a++) cum.push(cum[a - 1] + kmBetween(pts[a - 1], pts[a]));
    const total = cum[cum.length - 1];
    if (!(total > 0)) return;
    const list = [];
    for (const ln of rivers) {
      for (let a = 1; a < pts.length; a++) {
        let hit = false;
        for (let b = 1; b < ln.c.length && !hit; b++) hit = segCross(pts[a - 1], pts[a], ln.c[b - 1], ln.c[b]);
        if (!hit) continue;
        const at = Math.round((km * cum[a - 1] / total) * 1000) / 1000;
        // at a junction the same crossing would be on two edges: only fords well inside an edge count
        if (at < 0.5 || at > km - 0.5) continue;
        // one river can wiggle across a road several times in a few km: one ford
        if (!list.some((x) => x[2] === ln.name && Math.abs(x[0] - at) < 2)) list.push([at, sizeOfRank(ln.rank), ln.name]);
      }
    }
    if (list.length) fords[i] = list.sort((x, y) => x[0] - y[0]);
  });
  return {
    schema: 1,
    note: 'Built by tools/build_road_attrs.js from data/roads.json, tools/roads_drawn.geojson, data/road_regions.json, data/road_rules.json, data/road_dangers.json and the map rivers. Do not edit by hand.',
    fordSizes: RIVER_SIZES, fords, ferries, // river crossings (alpha.19)
    edgeCount: roads.edges.length,
    classes, terrains: TERRAINS,
    columns: ['class', ...TERRAINS.map((t) => t + 'Km')],
    edges,
    areas: dangers.areas.map((a) => a.id), // danger areas, in road_dangers.json order
    zones, // edge index -> [[area index, km inside it]]
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const text = JSON.stringify(build()) + '\n';
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
    if (cur !== text) { console.error('data/road_attrs.json is out of date: run node tools/build_road_attrs.js'); process.exit(1); }
    console.log('data/road_attrs.json is up to date');
  } else {
    fs.writeFileSync(OUT, text);
    console.log(`wrote data/road_attrs.json (${(text.length / 1024).toFixed(0)} KB)`);
  }
}
