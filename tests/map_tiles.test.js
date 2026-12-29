// The map's tiles: route tiles keep exactly what the map's filters read, and the summer terrain is never switched off.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { propsOf, drawnFeatures, MIN_ZOOM, MAX_ZOOM } from '../tools/build_route_tiles.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const view = read('src/ui/map_view.js');

{ // every property a route filter in map_view.js reads is in the tiles, and nothing else
  const road = { mode: 'wagon', basis: 'historic-corridor-reference', fromYear: 1860, toYear: 1891, name: 'x', distanceKm: 3, sourceId: 'oregon', sourceKey: 5 };
  assert.deepEqual(propsOf(road), { mode: 'wagon', basis: 'historic-corridor-reference', fromYear: 1860, toYear: 1891 });
  assert.deepEqual(propsOf({ ...road, basis: 'gameplay-corridor' }), { mode: 'wagon', basis: 'gameplay-corridor', fromYear: 1860, toYear: 1891, sourceId: 'oregon', sourceKey: '5' });
  // the owner's roads: documented ones carry no key, invented ones do (so that a trail to a camp can be hidden)
  const [doc, own, trail] = drawnFeatures([['main', 'documented'], ['wagon', 'invented'], ['trail', 'invented']].map(([kind, basis]) => ({ properties: { n: 7, kind, basis, fromYear: 1860, toYear: 1891 }, geometry: null }))).map((f) => propsOf(f.properties));
  assert.ok(doc.mode === 'wagon' && !('sourceKey' in doc));
  assert.equal(`${own.basis} ${own.sourceId}:${own.sourceKey}`, 'gameplay-corridor wagon:7');
  assert.equal(`${trail.mode} ${trail.sourceId}:${trail.sourceKey}`, 'cattle trail:7');
  const filters = view.slice(view.indexOf('const routeFilter'), view.indexOf('function applyDate'));
  const used = new Set([...filters.matchAll(/\['get', '(\w+)'\]/g)].map((m) => m[1]));
  assert.deepEqual([...used].sort(), Object.keys(propsOf({ basis: 'gameplay-corridor' })).sort());
}

{ // the zooms the map can show
  const meta = JSON.parse(read('tiles/routes/meta.json'));
  assert.equal(meta.minzoom, MIN_ZOOM); assert.equal(meta.maxzoom, MAX_ZOOM);
  assert.match(view, new RegExp(`MIN_ZOOM = ${MIN_ZOOM}, MAX_ZOOM = ${MAX_ZOOM}`));
}

{ // Winter tiles are blank where no snow falls, for summer to show through. Hiding summer in January (alpha.12) left
  // bare parchment squares on the map, so nothing may hide it.
  assert.ok(!/setLayoutProperty\('summer'/.test(view), 'summer terrain must stay on under the snow');
}
console.log('map_tiles.test.js OK');
