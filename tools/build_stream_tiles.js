// tools/build_stream_tiles.js: builds the game's stream tiles and stream-name files from the frozen map's streams.
//
//   node tools/build_stream_tiles.js            write tiles/streams/
//   node tools/build_stream_tiles.js --check    fail if tiles/streams/ is out of date with map/data
//
// Why: map/data/streams.geojson is 29 MB. As a GeoJSON source MapLibre downloads and indexes all of it when the map
// opens, which froze phones for seconds. As vector tiles a phone loads only the streams on screen at the zoom shown.
//
// Inputs (never edited; they come from the map freeze, see docs/MAP.md):
//   map/data/streams.geojson               43,000 stream lines with tier, intermittent and overview_match
//   map/data/stream-name-anchors.geojson   stream name points (major names from zoom 5.8, creek names from 9.4)
//
// Output, served from tiles/streams/ (docs/MAP.md, "Stream tiles"):
//   {z}/{x}/{y}.pbf      Mapbox Vector Tile 2.1, one layer "streams", zoom 5 to 10, 512-px tiles, extent 4096.
//                        Only empty tiles are left out (MapLibre draws a missing vector tile as empty).
//   labels-major.geojson, labels-minor.geojson   the name points split by `major`, so creek names load only when needed
//   meta.json            what was built from what (validate.js checks the source hash)
//
// The tiles copy what the map's GeoJSON source did, so the map looks the same: the same per-zoom simplification
// (MapLibre's 0.5-px tolerance, all points at the highest zoom), the same properties the style's filters read, and
// each feature only from the first zoom a style layer can show it. Lines with the same properties are merged into
// one feature per tile, which draws the same and is smaller. Written without packages (the encoder is below).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT_REL = 'tiles/streams';
const SRC = 'map/data/streams.geojson', LABELS = 'map/data/stream-name-anchors.geojson';
export const MIN_ZOOM = 5, MAX_ZOOM = 10;
const EXTENT = 4096, TILE_PX = 512;
const TOLERANCE_PX = 0.5; // the map style's streams source sets tolerance 0.5 (MapLibre's GeoJSON simplification)
const BUFFER_PX = 16; // lines run this far past a tile's edge so seams never show
const SCHEMA = 1;

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// ---- which tiles a stream belongs in: the first zoom any style layer (map/styles/west-1860.json) can draw it ----
//   streams-0 z5: (tier 0 or overview_match) and not intermittent   streams-1 z6: tier 1   intermittent-streams z6.8
//   streams-2 z7: tier 2   streams-3 z7.8: tier 3   (a z6 tile is drawn from zoom 6.0 to 6.99, so 6.8 needs z6)
function firstZoom(p) {
  if (p.intermittent === true) return 6;
  if (p.intermittent !== false) return null; // no layer draws it
  if (p.tier === 0 || p.overview_match === true) return 5;
  if (p.tier === 1) return 6;
  if (p.tier === 2 || p.tier === 3) return 7;
  return null;
}
const KEEP = ['tier', 'intermittent', 'overview_match']; // the only properties the stream layers read

// ---- projection and simplification, as geojson-vt (inside MapLibre) does them ----
function project(lon, lat) {
  const s = Math.sin((lat * Math.PI) / 180);
  const y = 0.5 - (0.25 * Math.log((1 + s) / (1 - s))) / Math.PI;
  return [lon / 360 + 0.5, y < 0 ? 0 : y > 1 ? 1 : y];
}

// Douglas-Peucker importance for every point (squared distance in world units), so each zoom can keep the points
// that matter at its tolerance. Endpoints are always kept.
function importance(xs, ys) {
  const n = xs.length, imp = new Float64Array(n);
  imp[0] = imp[n - 1] = Infinity;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b - a < 2) continue;
    const ax = xs[a], ay = ys[a], dx = xs[b] - ax, dy = ys[b] - ay, len2 = dx * dx + dy * dy;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      let t = len2 ? ((xs[i] - ax) * dx + (ys[i] - ay) * dy) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = xs[i] - (ax + t * dx), ey = ys[i] - (ay + t * dy), d = ex * ex + ey * ey;
      if (d > best) { best = d; bi = i; }
    }
    imp[bi] = best;
    stack.push([a, bi], [bi, b]);
  }
  return imp;
}

// Cut a polyline (flat [x, y, ...]) to k1 <= coordinate <= k2 on one axis; returns the pieces inside.
export function clip(pts, k1, k2, axis) {
  const out = [];
  let slice = [];
  const cut = (ax, ay, bx, by, k) => {
    if (axis === 0) slice.push(k, ay + ((k - ax) * (by - ay)) / (bx - ax));
    else slice.push(ax + ((k - ay) * (bx - ax)) / (by - ay), k);
  };
  for (let i = 0; i < pts.length - 2; i += 2) {
    const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3];
    const a = axis === 0 ? ax : ay, b = axis === 0 ? bx : by;
    let exited = false;
    if (a < k1) { if (b > k1) cut(ax, ay, bx, by, k1); }
    else if (a > k2) { if (b < k2) cut(ax, ay, bx, by, k2); }
    else slice.push(ax, ay);
    if (b < k1 && a >= k1) { cut(ax, ay, bx, by, k1); exited = true; }
    if (b > k2 && a <= k2) { cut(ax, ay, bx, by, k2); exited = true; }
    if (exited) { if (slice.length >= 4) out.push(slice); slice = []; }
  }
  const lx = pts[pts.length - 2], ly = pts[pts.length - 1], l = axis === 0 ? lx : ly;
  if (l >= k1 && l <= k2) slice.push(lx, ly);
  if (slice.length >= 4) out.push(slice);
  return out;
}

// ---- Mapbox Vector Tile encoding (protobuf), just what one line layer needs ----
class Pbf {
  constructor() { this.b = []; }
  varint(v) { while (v > 127) { this.b.push((v & 127) | 128); v = Math.floor(v / 128); } this.b.push(v); }
  tag(field, type) { this.varint((field << 3) | type); }
  bytes(field, arr) { this.tag(field, 2); this.varint(arr.length); for (const x of arr) this.b.push(x); }
  string(field, s) { this.bytes(field, [...Buffer.from(s, 'utf8')]); }
  packed(field, ints) { const p = new Pbf(); for (const v of ints) p.varint(v); this.bytes(field, p.b); }
  uint(field, v) { this.tag(field, 0); this.varint(v); }
}
const zigzag = (n) => (n << 1) ^ (n >> 31);

export function encodeTile(groups, layerName = 'streams') {
  const keys = [], values = [], kIdx = new Map(), vIdx = new Map();
  const layer = new Pbf();
  layer.uint(15, 2); // version
  layer.string(1, layerName);
  for (const [propsKey, lines] of groups) {
    const props = JSON.parse(propsKey), tags = [];
    for (const k of Object.keys(props)) {
      if (!kIdx.has(k)) { kIdx.set(k, keys.length); keys.push(k); }
      const vk = typeof props[k] + ':' + props[k];
      if (!vIdx.has(vk)) { vIdx.set(vk, values.length); values.push(props[k]); }
      tags.push(kIdx.get(k), vIdx.get(vk));
    }
    const geom = [];
    let cx = 0, cy = 0;
    for (const line of lines) {
      geom.push((1 & 7) | (1 << 3), zigzag(line[0] - cx), zigzag(line[1] - cy)); // MoveTo 1
      cx = line[0]; cy = line[1];
      geom.push((2 & 7) | (((line.length >> 1) - 1) << 3)); // LineTo n-1
      for (let i = 2; i < line.length; i += 2) { geom.push(zigzag(line[i] - cx), zigzag(line[i + 1] - cy)); cx = line[i]; cy = line[i + 1]; }
    }
    const f = new Pbf();
    f.packed(2, tags);
    f.uint(3, 2); // LINESTRING
    f.packed(4, geom);
    layer.bytes(2, f.b);
  }
  for (const k of keys) layer.string(3, k);
  for (const v of values) {
    const val = new Pbf();
    if (typeof v === 'boolean') val.uint(7, v ? 1 : 0);
    else if (typeof v === 'string') val.string(1, v);
    else if (Number.isInteger(v) && v >= 0) val.uint(5, v);
    else throw new Error(`unsupported property value ${v}`);
    layer.bytes(4, val.b);
  }
  layer.uint(5, EXTENT);
  const tile = new Pbf();
  tile.bytes(3, layer.b);
  return Buffer.from(tile.b);
}

// ---- build ----
/**
 * Cut line features into tiles (also used by build_route_tiles.js). propsOf(properties) returns what to keep of a
 * feature, firstZoom(properties) the first zoom to put it in (null: none).
 * Returns { tiles: 'z/x/y' -> Map(propsKey -> [int polyline]), bounds: [w, s, e, n] }.
 */
export function tileLines(features, { firstZoom, propsOf, minzoom, maxzoom, tolerancePx }) {
  const tiles = new Map(); // 'z/x/y' -> Map(propsKey -> [int polyline])
  let lonMin = 180, latMin = 90, lonMax = -180, latMax = -90;

  for (const f of features) {
    const z0 = firstZoom(f.properties);
    if (z0 === null) continue;
    const key = JSON.stringify(propsOf(f.properties));
    const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const coords of parts) {
      if (coords.length < 2) continue;
      const xs = new Float64Array(coords.length), ys = new Float64Array(coords.length);
      let size = 0;
      coords.forEach(([lon, lat], i) => {
        [xs[i], ys[i]] = project(lon, lat);
        if (i) size += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
        if (lon < lonMin) lonMin = lon; if (lon > lonMax) lonMax = lon; if (lat < latMin) latMin = lat; if (lat > latMax) latMax = lat;
      });
      const imp = importance(xs, ys);
      for (let z = Math.max(minzoom, z0); z <= maxzoom; z++) {
        const n = 2 ** z;
        const tol = z === maxzoom ? 0 : tolerancePx / (TILE_PX * n); // all points at the highest zoom, as MapLibre
        if (tol > 0 && size < tol) continue; // shorter than the tolerance: not drawn at this zoom
        const sq = tol * tol, pts = [];
        for (let i = 0; i < xs.length; i++) if (imp[i] > sq) pts.push(xs[i] * n, ys[i] * n);
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < pts.length; i += 2) {
          if (pts[i] < minX) minX = pts[i]; if (pts[i] > maxX) maxX = pts[i];
          if (pts[i + 1] < minY) minY = pts[i + 1]; if (pts[i + 1] > maxY) maxY = pts[i + 1];
        }
        const b = BUFFER_PX / TILE_PX;
        const c0 = Math.max(0, Math.floor(minX - b)), c1 = Math.min(n - 1, Math.floor(maxX + b));
        const r0 = Math.max(0, Math.floor(minY - b)), r1 = Math.min(n - 1, Math.floor(maxY + b));
        for (let c = c0; c <= c1; c++) {
          const strips = c0 === c1 ? [pts] : clip(pts, c - b, c + 1 + b, 0);
          for (const strip of strips) {
            for (let r = r0; r <= r1; r++) {
              const pieces = r0 === r1 ? [strip] : clip(strip, r - b, r + 1 + b, 1);
              for (const piece of pieces) {
                const line = [];
                for (let i = 0; i < piece.length; i += 2) {
                  const qx = Math.round((piece[i] - c) * EXTENT), qy = Math.round((piece[i + 1] - r) * EXTENT);
                  if (line.length && line[line.length - 2] === qx && line[line.length - 1] === qy) continue;
                  line.push(qx, qy);
                }
                if (line.length < 4) continue;
                const tk = `${z}/${c}/${r}`;
                if (!tiles.has(tk)) tiles.set(tk, new Map());
                const g = tiles.get(tk);
                if (!g.has(key)) g.set(key, []);
                g.get(key).push(line);
              }
            }
          }
        }
      }
    }
  }

  const r4 = (x, up) => (up ? Math.ceil(x * 1e4) : Math.floor(x * 1e4)) / 1e4;
  return { tiles, bounds: [r4(lonMin, false), r4(latMin, false), r4(lonMax, true), r4(latMax, true)] };
}

/** One hash over every built file, for meta.json. */
export function hashFiles(files) {
  const h = crypto.createHash('sha256');
  for (const [p, buf] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) h.update(p + '\n').update(buf);
  return h.digest('hex');
}

export function build() {
  const srcBuf = fs.readFileSync(path.join(root, SRC));
  const src = JSON.parse(srcBuf.toString('utf8'));
  const propsOf = (p) => Object.fromEntries(KEEP.filter((k) => p[k] !== undefined && p[k] !== null).map((k) => [k, p[k]]));
  const { tiles, bounds } = tileLines(src.features, { firstZoom, propsOf, minzoom: MIN_ZOOM, maxzoom: MAX_ZOOM, tolerancePx: TOLERANCE_PX });

  const files = new Map(); // relative path -> Buffer
  for (const [tk, groups] of [...tiles].sort(([a], [b]) => (a < b ? -1 : 1))) {
    files.set(`${tk}.pbf`, encodeTile([...groups].sort(([a], [b]) => (a < b ? -1 : 1))));
  }

  // stream names: the same points, split so creek names (shown from zoom 9.4) load only when the map gets there
  const labBuf = fs.readFileSync(path.join(root, LABELS));
  const lab = JSON.parse(labBuf.toString('utf8'));
  for (const [name, major] of [['labels-major.geojson', true], ['labels-minor.geojson', false]]) {
    files.set(name, Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: lab.features.filter((f) => (f.properties.major === true) === major) })));
  }

  const meta = {
    schema: SCHEMA,
    note: 'Built by tools/build_stream_tiles.js from the frozen map. Do not edit; rebuild instead.',
    source: SRC, sourceSha256: sha(srcBuf), labels: LABELS, labelsSha256: sha(labBuf),
    minzoom: MIN_ZOOM, maxzoom: MAX_ZOOM, tileSize: TILE_PX, extent: EXTENT, tolerancePx: TOLERANCE_PX, bufferPx: BUFFER_PX,
    bounds, tiles: files.size - 2, outputSha256: hashFiles(files),
  };
  files.set('meta.json', Buffer.from(JSON.stringify(meta, null, 1) + '\n'));
  return { files, meta };
}

function listFiles(dir, rel = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listFiles(path.join(dir, e.name), rel + e.name + '/') : [rel + e.name]);
}

/** Run a builder from the command line: write its files under rel, or (--check) compare them. */
export function runBuild(build, rel, script) {
  const OUT = path.join(root, rel), t0 = Date.now();
  const { files, meta } = build();
  if (process.argv.includes('--check')) {
    const have = new Set(listFiles(OUT));
    const same = (p, buf) => { // meta.json may be checked out with Windows line endings
      const disk = fs.readFileSync(path.join(OUT, p));
      return p.endsWith('.json') ? disk.toString('utf8').replace(/\r/g, '') === buf.toString('utf8') : disk.equals(buf);
    };
    const bad = [...files].filter(([p, buf]) => !have.has(p) || !same(p, buf)).map(([p]) => p);
    const extra = [...have].filter((p) => !files.has(p));
    if (bad.length || extra.length) {
      console.error(`${rel} is out of date: ${bad.length} changed or missing, ${extra.length} extra (e.g. ${[...bad, ...extra].slice(0, 3).join(', ')}). Run node ${script}`);
      process.exit(1);
    }
    console.log(`${rel} is up to date (${meta.tiles} tiles)`);
  } else {
    fs.rmSync(OUT, { recursive: true, force: true }); // our own output only: stale tiles must not linger
    for (const [p, buf] of files) {
      fs.mkdirSync(path.dirname(path.join(OUT, p)), { recursive: true });
      fs.writeFileSync(path.join(OUT, p), buf);
    }
    const bytes = [...files.values()].reduce((a, b) => a + b.length, 0);
    const perZoom = {};
    for (const p of files.keys()) { const z = p.split('/')[0]; if (/^\d+$/.test(z)) perZoom[z] = (perZoom[z] || 0) + 1; }
    console.log(`wrote ${rel}: ${meta.tiles} tiles ${JSON.stringify(perZoom)}, ${(bytes / 1048576).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runBuild(build, OUT_REL, 'tools/build_stream_tiles.js');
