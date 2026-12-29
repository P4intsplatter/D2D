// tools/build_route_tiles.js: builds the game's route tiles, so a phone loads the lines on screen instead of one large
// file: rail, river and coastal lines from the frozen map, roads and cattle trails from the owner's drawing.
//
//   node tools/build_route_tiles.js            write tiles/routes/
//   node tools/build_route_tiles.js --check    fail if tiles/routes/ is out of date
//
// Inputs: map/data/routes.geojson (never edited; it comes from the map freeze, see docs/MAP.md) and
// tools/roads_drawn.geojson (tools/build_roads.js), which takes the place of the map's wagon roads and cattle trails.
// Output: tiles/routes/{z}/{x}/{y}.pbf, one layer "routes", zoom 4 to 10, and meta.json. Only empty tiles are left out.
// These are for drawing only: the roads wagons use come from tools/build_roads.js.
//
// The cutting is build_stream_tiles.js's, with this source's own tolerance, so the lines look as the map drew them.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DRAWN } from './build_roads.js';
import { tileLines, encodeTile, hashFiles, runBuild } from './build_stream_tiles.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT_REL = 'tiles/routes', SRC = 'map/data/routes.geojson';
export const MIN_ZOOM = 4, MAX_ZOOM = 10;
const TOLERANCE_PX = 0.4; // as the map style's routes source

// Only what the filters in src/ui/map_view.js read (routeFilter, basisFilter, notToCamp).
export function propsOf(p) {
  const keep = { mode: p.mode, basis: p.basis, fromYear: p.fromYear, toYear: p.toYear };
  return ['gameplay-corridor', 'invented-cattle-trail'].includes(p.basis) ? { ...keep, sourceId: p.sourceId, sourceKey: String(p.sourceKey) } : keep;
}

/** The drawn roads as the map's own features: documented, invented, or an invented cattle trail (drawn as a cattle trail). */
export const drawnFeatures = (features) => features.map(({ properties: p, geometry }) => ({ type: 'Feature', geometry, properties: { mode: p.kind === 'trail' ? 'cattle' : 'wagon', basis: p.basis === 'documented' ? 'historic-corridor-reference' : p.kind === 'trail' ? 'invented-cattle-trail' : 'gameplay-corridor', fromYear: p.fromYear, toYear: p.toYear, sourceId: p.kind, sourceKey: p.n } }));

export function build() {
  const buf = fs.readFileSync(path.join(root, SRC));
  const drawn = fs.readFileSync(path.join(root, DRAWN));
  const features = [...JSON.parse(buf.toString('utf8')).features.filter((f) => !['wagon', 'cattle'].includes(f.properties.mode)), ...drawnFeatures(JSON.parse(drawn.toString('utf8')).features)];
  const { tiles, bounds } = tileLines(features, { firstZoom: () => MIN_ZOOM, propsOf, minzoom: MIN_ZOOM, maxzoom: MAX_ZOOM, tolerancePx: TOLERANCE_PX });
  const order = ([a], [b]) => (a < b ? -1 : 1), files = new Map();
  for (const [tk, groups] of [...tiles].sort(order)) files.set(`${tk}.pbf`, encodeTile([...groups].sort(order), 'routes'));
  const meta = {
    schema: 1,
    note: 'Built by tools/build_route_tiles.js from the frozen map and the drawn roads. Do not edit; rebuild instead.',
    source: SRC, sourceSha256: crypto.createHash('sha256').update(buf).digest('hex'), roads: DRAWN, roadsSha256: crypto.createHash('sha256').update(drawn).digest('hex'),
    minzoom: MIN_ZOOM, maxzoom: MAX_ZOOM, tolerancePx: TOLERANCE_PX, bounds, tiles: files.size, outputSha256: hashFiles(files),
  };
  files.set('meta.json', Buffer.from(JSON.stringify(meta, null, 1) + '\n'));
  return { files, meta };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runBuild(build, OUT_REL, 'tools/build_route_tiles.js');
