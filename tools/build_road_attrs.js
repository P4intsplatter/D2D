// tools/build_road_attrs.js: builds data/road_attrs.json, the facts about each road that road rules apply to
// (docs/ROADS.md): its class, and its km in each terrain.
//
//   node tools/build_road_attrs.js            write data/road_attrs.json
//   node tools/build_road_attrs.js --check    fail if it is out of date
//
// Inputs: data/roads.json (built from the map freeze), data/road_regions.json (hand-drawn terrain areas, reviewed by
// the owner), data/road_rules.json (which road sources and modes make each class). Run it after either road build.
// Terrain: each piece of a road's shape is sampled about every SAMPLE_KM at its middle; the edge's map km is shared
// out by length, so an edge's terrain km always add up to its km.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

export function build() {
  const roads = read('data/roads.json'), regions = read('data/road_regions.json'), rules = read('data/road_rules.json');
  for (const a of regions.areas) if (!TERRAINS.includes(a.terrain)) throw new Error(`road_regions: ${a.name} has unknown terrain ${a.terrain}`);
  const terrainAt = terrainLookup(regions);
  const classes = Object.keys(rules.classes);
  const edges = roads.edges.map((e, i) => {
    const s = roads.shapes[i], km = e[4];
    const share = Object.fromEntries(TERRAINS.map((t) => [t, 0]));
    let total = 0;
    for (let k = 0; k + 3 < s.length; k += 2) {
      const a = [s[k], s[k + 1]], b = [s[k + 2], s[k + 3]], len = kmBetween(a, b);
      const n = Math.max(1, Math.ceil(len / SAMPLE_KM));
      for (let j = 0; j < n; j++) {
        const f = (j + 0.5) / n;
        share[terrainAt([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])] += len / n;
      }
      total += len;
    }
    if (total <= 0) share[terrainAt([s[0], s[1]])] = 1, total = 1;
    // the edge's km shared out by length; the last terrain with any share takes the rounding, so they add up exactly
    const out = TERRAINS.map((t) => Math.round((km * share[t] / total) * 1000) / 1000);
    const last = TERRAINS.map((t) => share[t] > 0).lastIndexOf(true);
    out[last] = Math.round((km - out.reduce((x, y, j) => (j === last ? x : x + y), 0)) * 1000) / 1000;
    return [classes.indexOf(classOf(rules, e[6], e[8])), ...out];
  });
  return {
    schema: 1,
    note: 'Built by tools/build_road_attrs.js from data/roads.json, data/road_regions.json and data/road_rules.json. Do not edit by hand.',
    edgeCount: roads.edges.length,
    classes, terrains: TERRAINS,
    columns: ['class', ...TERRAINS.map((t) => t + 'Km')],
    edges,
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
