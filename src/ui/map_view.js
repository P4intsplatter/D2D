// map_view.js: the map. The frozen Western Atlas (map/, MapLibre GL in vendor/) is the base: terrain, seasonal snow,
// water, dated borders and the period's roads. On top sits a 2D canvas with the game's own marks: towns, your wagons
// and what they are doing, and the road a trip would take. The base follows the game date.
// MapLibre handles panning and zooming; the overlay only draws and lets taps through.
import { ART, upright } from './fmt.js';
import { tinted } from './borders.js';
import { tintLayer } from './tint_layer.js';
import { toast } from './dialog.js';
import { frameWidth, holdView, margins, sheetZoom, drawPaper, drawFrame } from './map_frame.js';
import { FRAME, viewOf, turn, frameOf, sideways } from './wagon_sprite.js';

const INK = '#2E2A22', PAPER = '#F0E4C6', LABEL = '700 15px "EB Garamond", Garamond, Georgia, serif';
const CAMP_INK = '#6B5F4A', CAMP_LABEL = LABEL.replace('700 15px', '400 14px'); // places that are not towns yet
const STYLE_URL = 'map/styles/west-1860.json';
const OPEN_ZOOM = 6, MIN_ZOOM = 4, MAX_ZOOM = 10;
const NORTH_EDGE = 49.13; // the terrain runs a little past the 49th parallel: the frame lies there, clear of the border line. The other sides end at the style's bounds
const WINTER = [1, .94, .72, .42, .14, .02, 0, 0, .08, .30, .68, .94]; // seasonal snow by month (from the atlas)
const GAME_TOWN_LAYERS = ['towns', 'future-towns', 'town-labels-major', 'town-labels']; // the game draws its own towns
const ROUTE_MODES = ['rail', 'wagon', 'cattle', 'river', 'coastal'];
// Phone performance (docs/MAP.md, "Performance"): streams come from the game's own vector tiles (tools/build_stream_tiles.js)
// instead of the map's 29 MB GeoJSON; creek names load only when the map first zooms in far enough to show them.
const STREAM_TILES = 'tiles/streams/';
const ROUTE_TILES = 'tiles/routes/'; // the same for roads, trails, rail and river lines (tools/build_route_tiles.js), 6.6 MB as one file
const MAX_DPR = 2; // phones at 2.6-3.5x draw at 2x: far fewer pixels for every layer, lines a little softer there
const RASTER_FADE_MS = 150;
const byZoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
const BORDER_INK = { 'line-color': '#3F3B3A', 'line-width': byZoom(4, 0.6, 6, 0.9, 10, 1.4), 'line-opacity': 0.7 };
// Squares kept in memory per layer, as screens' worth of zoom levels (MapLibre's default is 5): zooming out and back in
// reuses them instead of fetching again. The map spans zooms 4 to 10.
const TILE_CACHE_ZOOMS = 7;
// Town icons: width in px from zoom 6 on, down to 62% of it at zoom 4, where the whole West is in view. A town's place on
// the map is a little below the middle of its icon, where its streets would be.
const ICON_W = { camp: 32, bust: 40, normal: 42, boom: 50, city: 64, hub: 74 }, ICON_AT = 0.6;
const ICON_GROW = 1.5, ICON_FULL = 6; // they grow on from ICON_FULL to this many times as wide at MAX_ZOOM: 3 px of the picture to 1, so at MAX_DPR it is shown pixel for pixel and never blurs
const MOVE_PX = 0.5, MAX_FPS = 30, REFRESH_MS = 500; // overlay: redraw when a wagon moves half a pixel or takes a step, at most 30 times a second
const ROADS_ZOOM = 8.5; // the closest the map comes to show two roads to choose from
const LOOK_PX = 14; // a wagon faces the way its trail runs from this far behind it to this far ahead, on screen
const STILL = window.matchMedia('(prefers-reduced-motion: reduce)');

let api, S, N = 0, wrap, cv, ctx, map = null, ready = false, styled = false, failed = ''; // ready: the map has opened; styled: its layers can be changed
let cw = 0, ch = 0, dpr = 1, dirty = true, lastSel = null, lastFocus = null, lastRoute = '', lastHome = '', lastDay = -1, opened = false;
let lastDraw = 0, drawnWagons = [], creekNames = null, creeks = null; // creekNames: { zoom, url }; creeks: the same until they are loaded
const walks = new Map(); // wagons on the road: uid -> { shown: its view (wagon_sprite.js), lon, lat, moved: when it last moved, ms, phase: ms, so that they do not step in time }
let afterDraw = null; // map_panel.js keeps its popup by the town
let choice = null; // the roads offered in the panel below (map_panel.js): { key, to, roads: [road, road], at: which one is picked }
let roomFor = 0; // the height of the panel when the roads to choose from were last brought into view
let slack = 0; // px of the bottom that a card has just stopped covering: the view may stand that much too low while it comes back
export let sliding = false; // the map is moving to make room for the popup of a town just tapped
let reveal = null, homeBtn = null; // reveal: { id, until } a town just tapped, kept in view if the panel then covers it
const tintBands = tintLayer('border-tints');
let pts = [], byId = new Map(), political = null, shownRoutes = '', shownMonth = 0, shownSnapshot = null;
let preview = { key: '', road: null, others: [], shut: [] };
let bounds = [[-125, 25], [-93.5, 49]], edge = null, outer = null; // the map; where its frame lies; and as far as the farthest zoom shows
const imgs = {};
const CROSSHAIR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><path d="M12 2.5V7M12 17v4.5M2.5 12H7M17 12h4.5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>';

function img(src) {
  if (!imgs[src]) { const i = new Image(); i.onload = () => { i.ok = true; dirty = true; }; i.src = src; imgs[src] = i; }
  return imgs[src].ok ? imgs[src] : null;
}

// An icon at one size, scaled down once and smoothly: the pictures are three times their size on the map.
const stamps = new Map();
// `frame` = { i, flip }: one frame of the wagons' picture, or its mirror image.
function stamp(m, w, h, frame = null) {
  const key = `${m.src}|${w}|${dpr}${frame ? `|${frame.i}${frame.flip}` : ''}`;
  if (!stamps.has(key)) {
    if (stamps.size > 200) stamps.clear(); // zooming goes through many sizes
    const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    if (!frame) g.drawImage(m, 0, 0, c.width, c.height);
    else { if (frame.flip) { g.translate(c.width, 0); g.scale(-1, 1); } g.drawImage(m, frame.i * FRAME.w * 3, 0, FRAME.w * 3, m.height, 0, 0, c.width, c.height); }
    stamps.set(key, c);
  }
  return stamps.get(key);
}

// ---- projection: MapLibre when it is running, else a plain fit of the map's bounds (no WebGL) ----
function project(lonlat) {
  if (map && ready) { const p = map.project(lonlat); return { x: p.x, y: p.y }; }
  const [[w, s], [e, n]] = bounds, k = Math.min(cw / (e - w), ch / (n - s));
  return { x: (cw - (e - w) * k) / 2 + (lonlat[0] - w) * k, y: (ch - (n - s) * k) / 2 + (n - lonlat[1]) * k };
}
const zoom = () => (map && ready ? map.getZoom() : MIN_ZOOM);
const scale = () => Math.max(0.62, Math.min(1, 0.62 + (zoom() - 4) * 0.19)); // of the wagons and, up to there, the towns' icons: full size at zoom 6
const iconScale = () => scale() * (1 + (ICON_GROW - 1) * Math.max(0, Math.min(1, (zoom() - ICON_FULL) / (MAX_ZOOM - ICON_FULL)))); // the towns' icons alone
/** A town's icon on screen: { kind, m: the picture or null, x, y, w, h }, x and y its top left corner. */
function iconBox(p) {
  const q = project(p.ll), kind = api.townIcon(p.t.id), m = img(ART.town(kind));
  const w = Math.round(ICON_W[kind] * iconScale()), h = m ? Math.round((w * m.height) / m.width) : w;
  return { kind, m, x: q.x - w / 2, y: q.y - h * ICON_AT, w, h };
}
// A wagon's picture: w and h of a frame, and how far down it the wheels stand.
const wagonSize = () => { const w = Math.round(FRAME.w * scale()), k = w / FRAME.w; return { w, h: FRAME.h * k, ground: FRAME.ground * k }; };
/** Where a parked wagon stands, beside its town: { x: its middle, y: the ground under it }. */
const besideTown = (p) => { const b = iconBox(p); return { x: b.x + b.w + wagonSize().w / 2 + 1, y: b.y + b.h - 2 }; };
const wagonBox = ({ x, y }) => { const s = wagonSize(); return { x: x - s.w / 2, y: y - s.ground, w: s.w, h: s.h }; };

/** A wagon on the road, now: { x, y, i, flip, view }: the point of the trail under it, and the frame to show. */
function onRoad(wg) {
  const t = performance.now(), pr = api.progress(wg.uid, N), q = project([pr.lon, pr.lat]);
  let k = walks.get(wg.uid);
  if (!k) walks.set(wg.uid, k = { shown: null, lon: pr.lon, lat: pr.lat, moved: -Infinity, phase: walks.size * 190 });
  if (pr.lon !== k.lon || pr.lat !== k.lat) { k.lon = pr.lon; k.lat = pr.lat; k.moved = t; }
  const km = (LOOK_PX * 11.1) / Math.max(0.01, q.y - project([pr.lon, pr.lat + 0.1]).y); // LOOK_PX on the ground; a tenth of a degree north is 11.1 km
  const a = project(api.alongTrip(wg.uid, -km, N)), b = project(api.alongTrip(wg.uid, km, N));
  k.shown = turn(k.shown, viewOf(b.x - a.x, b.y - a.y), t);
  return { x: q.x, y: q.y, view: k.shown.view, ...frameOf(k.shown.view, t - k.moved < 200 && !STILL.matches, t + k.phase) }; // time stands still, or it waits at a pass or a ford: so does the wagon
}

function resize() {
  const r = wrap.getBoundingClientRect();
  if (!r.width || !r.height) return;
  cw = r.width; ch = r.height; dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  if (map) { map.resize(); docked(); }
  if (ready && !opened) openOnWagon();
  if (choice && dock()) showRoads(true);
  if (reveal && performance.now() < reveal.until) { ensureVisible(reveal.id); reveal = null; }
  dirty = true;
}

function openOnWagon() {
  const w = api.activeWagon(), id = w && (w.trip ? w.trip.to : w.location), p = id && api.lonLatOf(id);
  if (p) map.jumpTo({ center: p, zoom: OPEN_ZOOM });
  opened = true;
}

// The map never moves by itself after it opens (the player pans it). Three exceptions, all answers to a tap: a town just
// tapped is kept in view, with room for its popup below it, when a card or a panel comes up; the wagon button; and two
// roads to choose from are shown whole.
function ensureVisible(id) {
  const p = byId.get(id);
  if (!p || !cw || !map || !ready) return;
  const { x, y } = project(p.ll), b = iconBox(p), low = dock(), duration = STILL.matches ? 0 : 300;
  const pop = wrap.querySelector('.mp-pop'), over = pop && !pop.hidden ? b.y + b.h + pop.offsetHeight + 12 - (ch - low) : 0;
  if (x < 24 || y < 24 || x > cw - 24 || y > ch - low - 24) map.easeTo({ center: p.ll, offset: [0, -low / 2], duration });
  else if (over > 0) map.panBy([0, over], { duration });
  else return;
  sliding = map.isMoving(); // until it is at rest (atRest)
}

/** Sets how far out the player may zoom, and returns the farthest zoom there is now. With two roads to choose from it is farther
 *  than usual: until the sheet of paper just fills the view above the panel. A view that far out may stay there until the
 *  player zooms in again. */
function limitZoom() {
  const far = Math.max(MIN_ZOOM, sheetZoom(cw, ch, outer)), out = Math.min(far, sheetZoom(cw, ch - dock(), outer)), now = map.getZoom();
  map.setMinZoom(choice || now < far - 1e-3 ? Math.min(now, out) : far);
  return out;
}
/** The size of the view has changed, or how much of it the card or the panel along the bottom covers (`was`: until now, in
 *  px): brings the view back within its limits, if it is outside them now. */
export function docked(was = 0) {
  if (!map || !ready || !cw) return;
  const c = map.getCenter(), now = map.getZoom(), z = Math.max(now, limitZoom());
  if (choice) { if (dock() !== roomFor) showRoads(); return; } // a taller panel would hide part of them
  const at = holdView([c.lng, c.lat], z, cw, ch, edge, outer, MIN_ZOOM, dock());
  if (z - now < 1e-3 && Math.abs(at[0] - c.lng) < 1e-4 && Math.abs(at[1] - c.lat) < 1e-4) return;
  slack = was;
  map.easeTo({ center: at, zoom: z, duration: STILL.matches ? 0 : 300 });
}
// After a move. MapLibre also says "moveend" when one move cuts another short, halfway through starting it: a move started at
// that point breaks it for good. So this waits until that is over, and starts none itself.
function atRest() {
  if (!map || !ready || !cw || map.isMoving()) return;
  if (sliding) { sliding = false; dirty = true; }
  slack = 0;
  limitZoom();
}

/** The roads to choose from, as on `choice`, or null when the panel closes. New ones are brought into view. */
export function chooseRoads(c) {
  if (!c && !choice) return;
  const old = choice;
  choice = c;
  if (!c || !old || c.at !== old.at || c.roads.some((r, i) => r !== old.roads[i])) dirty = true;
  if (c && (!old || old.key !== c.key)) showRoads();
}
function showRoads(still = STILL.matches) {
  if (!map || !ready || !cw) return;
  roomFor = dock();
  let w = 180, s = 90, e = -180, n = -90;
  for (const { pts: q } of choice.roads) for (let i = 0; i < q.length; i += 2) { w = Math.min(w, q[i]); e = Math.max(e, q[i]); s = Math.min(s, q[i + 1]); n = Math.max(n, q[i + 1]); }
  // clear of the buttons in the corners, the money at the top and the wagon at the bottom: over and under the roads on a tall view, beside them on a flat one
  const flat = ch - dock() < cw * 0.8, top = flat ? 44 : 56, bottom = dock() + (flat ? 26 : 62), left = flat ? 66 : 46, right = 46;
  if (e < w || ch - top - bottom < 40) return;
  limitZoom();
  map.fitBounds([[w, s], [e, n]], { padding: { top, bottom, left, right }, maxZoom: ROADS_ZOOM, linear: true, duration: still ? 0 : 600 });
}
// The height of whatever covers the bottom of the map (the town's card or the strip of routes: map_panel.js).
const dock = () => parseFloat(wrap.style.getPropertyValue('--dock')) || 0;

// Where the active wagon is now: on the road, or in its town.
function wagonLonLat() {
  const w = api.activeWagon();
  if (!w) return null;
  if (w.trip) { const p = api.progress(w.uid, N); return [p.lon, p.lat]; }
  return w.location ? api.lonLatOf(w.location) : null;
}

function showWagon() {
  const ll = wagonLonLat();
  if (!ll || !map || !ready) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  map.easeTo({ center: ll, offset: [0, -dock() / 2], duration: still ? 0 : 400 });
}

// ---- the atlas style, with the game's date applied ----
const dayNum = (d) => d.year * 10000 + d.month * 100 + d.day;
const activeOn = (fc, day) => ({ type: 'FeatureCollection', features: fc.features.filter((f) => f.properties.fromDay <= day && day < f.properties.toDay) });
// Borders are stored once per unique line (format dated-lines-v1); decode only the snapshot in force on `day`: the thin
// line (fc) and the colours along it, one to a territory (borders.js).
function boundaryOn(data, labels, day) {
  const s = data.snapshots.find((f) => f.properties.fromDay <= day && day < f.properties.toDay);
  if (!s) return { id: null, fc: { type: 'FeatureCollection', features: [] }, tints: [] };
  const { lines, tints } = tinted(s.lineIds.map((i) => data.features[i].geometry.coordinates), activeOn(labels, day).features);
  return { id: s.properties.id, tints, fc: { type: 'FeatureCollection', features: [{ type: 'Feature', id: s.id, properties: s.properties, geometry: { type: 'MultiLineString', coordinates: lines } }] } };
}

const routeFilter = (mode, year) => ['all', ['==', ['get', 'mode'], mode], ['!=', ['get', 'basis'], 'schematic-rail-reference'], ['!=', ['get', 'basis'], 'gameplay-corridor'], ['<=', ['get', 'fromYear'], year], ['>', ['get', 'toYear'], year]];
const basisFilter = (basis, year) => ['all', ['==', ['get', 'basis'], basis], ['<=', ['get', 'fromYear'], year], ['>', ['get', 'toYear'], year]];
// Invented roads and cattle trails (tools/build_route_tiles.js) that lead only to a camp are left out; documented ones, which
// carry no key in the tiles, never are.
const notToCamp = (year, camps) => ['!', ['in', ['concat', ['get', 'sourceId'], ':', ['to-string', ['get', 'sourceKey']]], ['literal', api.trailsOnlyTo(year, camps)]]];

function applyDate(force = false) {
  if (!map || !ready || !styled) return;
  const d = api.mapDate(), day = dayNum(d);
  const camps = pts.map((p) => p.t.id).filter((id) => !api.isActive(id)), routes = d.year + camps.join();
  if (force || routes !== shownRoutes) {
    for (const m of ROUTE_MODES) map.setFilter('route-' + m, m === 'cattle' ? [...routeFilter(m, d.year), notToCamp(d.year, camps)] : routeFilter(m, d.year));
    map.setFilter('route-rail-reference', basisFilter('schematic-rail-reference', d.year));
    map.setFilter('route-gameplay', [...basisFilter('gameplay-corridor', d.year), notToCamp(d.year, camps)]);
    shownRoutes = routes;
  }
  if (force || d.month !== shownMonth) {
    // snow is switched off when there is none (July, August), so its tiles are neither loaded nor drawn. Summer always
    // stays on, even under full snow: the map leaves winter tiles blank where no snow falls, for summer to show through.
    const snow = WINTER[d.month - 1];
    map.setPaintProperty('winter', 'raster-opacity', snow);
    map.setLayoutProperty('winter', 'visibility', snow > 0 ? 'visible' : 'none');
    shownMonth = d.month;
  }
  if (political) {
    const s = political.boundaries.snapshots.find((f) => f.properties.fromDay <= day && day < f.properties.toDay);
    if (force || (s ? s.properties.id : null) !== shownSnapshot) {
      const b = boundaryOn(political.boundaries, political.labels, day);
      shownSnapshot = b.id;
      map.getSource('political-boundaries').setData(b.fc);
      tintBands.set(b.tints);
      map.getSource('political-labels').setData(activeOn(political.labels, day));
      const historical = ['all', ['<=', ['get', 'fromDay'], day], ['>', ['get', 'toDay'], day]];
      map.setFilter('political-boundaries', historical);
      for (const z of [4, 6]) map.setFilter('political-labels-' + z, ['all', historical, ['==', ['get', 'minZoom'], z]]);
    }
  }
}

// A square that fails to download (weak signal) is shown blurred from the zoom above, but MapLibre never asks for it
// again. Ask again after 2, 4, 8, 16 and then every 30 seconds, and at once when the connection comes back. Only squares
// still on screen are fetched (refreshTiles skips the rest), so the asking stops by itself.
const failedTiles = new Map(); // 'source/z/x/y' -> { source, at, tries, timer }
function reloadTile(t) {
  clearTimeout(t.timer); t.timer = 0;
  const src = map.getSource(t.source); if (!src) return;
  if (src.type !== 'raster') { map.refreshTiles(t.source, [t.at]); return; }
  // refreshTiles marks a failed picture as drawable before it has arrived, and MapLibre 5.6 then fails to draw it.
  // Asked for as "loading", it keeps its blurred stand-in until the picture is there. (Internal calls: vendor/ is pinned.)
  const cache = map.style.sourceCaches[t.source];
  for (const [id, tile] of Object.entries(cache._tiles)) {
    const c = tile.tileID.canonical;
    if (tile.state === 'errored' && c.z === t.at.z && c.x === t.at.x && c.y === t.at.y) cache._reloadTile(id, 'loading');
  }
}
function retryTile(ev) {
  const at = ev && ev.tile && ev.tile.tileID && ev.tile.tileID.canonical;
  if (!at || !ev.sourceId) return false; // not about a tile
  const key = `${ev.sourceId}/${at.z}/${at.x}/${at.y}`, t = failedTiles.get(key) || { source: ev.sourceId, at: { z: at.z, x: at.x, y: at.y }, tries: 0, timer: 0 };
  failedTiles.set(key, t);
  clearTimeout(t.timer);
  t.timer = setTimeout(() => reloadTile(t), Math.min(30000, 2000 * 2 ** t.tries++));
  return true;
}

async function startMap(holder) {
  if (!window.maplibregl) throw new Error('The map library did not load.');
  if (maplibregl.supported && !maplibregl.supported()) throw new Error('This browser cannot draw the map (WebGL is off or unsupported).');
  const get = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };
  const [style, boundaries, labels, streams, routes] = await Promise.all([STYLE_URL, 'map/data/political-boundaries.geojson', 'map/data/political-labels.geojson', STREAM_TILES + 'meta.json', ROUTE_TILES + 'meta.json'].map(get));
  const base = new URL('./', document.baseURI).href;
  // streams and routes: the game's vector tiles take the place of the map's GeoJSON (same lines, same filters)
  for (const [id, dir, meta] of [['streams', STREAM_TILES, streams], ['routes', ROUTE_TILES, routes]]) {
    style.sources[id] = {
      type: 'vector', tiles: [dir + '{z}/{x}/{y}.pbf'], minzoom: meta.minzoom, maxzoom: meta.maxzoom,
      bounds: meta.bounds, attribution: style.sources[id].attribution,
    };
    for (const l of style.layers) if (l.source === id) l['source-layer'] = id;
  }
  // stream names: the major ones at start, the creek names (style layer creek-labels) once the map zooms in to them
  const names = style.sources['stream-name-anchors'], creekLayer = style.layers.find((l) => l.id === 'creek-labels');
  names.data = STREAM_TILES + 'labels-major.geojson';
  if (creekLayer) {
    style.sources['stream-name-anchors-minor'] = { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: names.attribution };
    creekLayer.source = 'stream-name-anchors-minor';
    creekNames = { zoom: (creekLayer.minzoom || 0) - 0.3, url: base + STREAM_TILES + 'labels-minor.geojson' };
  }
  style.glyphs = base + style.glyphs; style.sprite = base + style.sprite;
  for (const src of Object.values(style.sources)) {
    if (typeof src.data === 'string') src.data = base + src.data;
    if (src.tiles) src.tiles = src.tiles.map((t) => base + t);
  }
  style.layers = style.layers.filter((l) => !GAME_TOWN_LAYERS.includes(l.id));
  delete style.sources.towns;
  // terrain squares that arrive late blend in instead of popping in (the atlas sets no fade)
  for (const l of style.layers) if (l.type === 'raster') l.paint = { ...l.paint, 'raster-fade-duration': RASTER_FADE_MS };
  political = { boundaries, labels };
  const d = api.mapDate(), day = dayNum(d), b = boundaryOn(boundaries, labels, day);
  style.sources['political-boundaries'].data = b.fc; shownSnapshot = b.id;
  style.sources['political-labels'].data = activeOn(labels, day);
  // borders as on the hand-tinted maps of the time: a fine ink line, and inside it each territory's own colour. Nothing
  // brown and dashed: that is what the trails look like.
  const borderLine = style.layers.find((l) => l.id === 'political-boundaries');
  Object.assign(borderLine.paint, BORDER_INK);
  delete borderLine.paint['line-dasharray'];
  tintBands.set(b.tints);
  const [w, s, e, n] = style.sources.summer.bounds; bounds = [[w, s], [e, n]];

  // Outside the frame there is only parchment: it covers what the atlas draws past its own edge, terrain and lines alike.
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], hole = [[w, s], [w, NORTH_EDGE], [e, NORTH_EDGE], [e, s], [w, s]];
  style.sources.surround = { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, hole] } } };
  style.layers.push({ id: 'surround', type: 'fill', source: 'surround', paint: { 'fill-pattern': 'parchment', 'fill-antialias': false } });

  edge = [[w, s], [e, NORTH_EDGE]]; outer = [[w - 4, s - 3], [e + 4, n + 3]];
  window.addEventListener('online', () => { for (const t of failedTiles.values()) if (t.timer) { t.tries = 0; reloadTile(t); } });
  openMap(holder, style);
}

/** Makes the map. `view` = { center, zoom } to open at, or null: the active wagon's town. */
function openMap(holder, style, view = null) {
  creeks = creekNames; styled = false;
  map = new maplibregl.Map({
    container: holder, style, ...(view || { bounds, fitBoundsOptions: { padding: 10 } }),
    // the map's credits are on the Settings screen (settings_ui.js), not on the map
    minZoom: Math.min(MIN_ZOOM, view ? view.zoom : MIN_ZOOM), maxZoom: MAX_ZOOM, maxBounds: [[outer[0][0], -40], outer[1]], // the south is held by holdView alone: a card may cover the bottom of the view
    transformCameraUpdate: (v) => ({ center: new maplibregl.LngLat(...holdView([v.center.lng, v.center.lat], v.zoom, v.width, v.height, edge, outer, MIN_ZOOM, Math.max(dock(), slack))) }), // the view stays by the frame
    renderWorldCopies: false, maxPitch: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    attributionControl: false, pixelRatio: Math.min(window.devicePixelRatio || 1, MAX_DPR),
    maxTileCacheZoomLevels: TILE_CACHE_ZOOMS,
  });
  map.on('style.load', () => { map.addLayer(tintBands, 'political-boundaries'); styled = true; applyDate(true); loadCreeks(); });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.on('move', () => { dirty = true; });
  map.on('render', () => { if (dirty) draw(); }); // keep the marks glued to the base while it moves
  map.on('zoom', loadCreeks);
  map.on('moveend', () => setTimeout(atRest));
  map.on('click', (ev) => tap(ev.point.x, ev.point.y));
  map.on('error', (ev) => { if (!retryTile(ev)) console.error('Map:', (ev && ev.error) || ev); });
  map.on('load', () => {
    if (!ready) { ready = true; applyDate(true); if (cw) openOnWagon(); }
    docked();
    dirty = true;
    homeBtn.hidden = false; // the wagon button needs a map to move (none in the no-WebGL fallback)
  });
  // A phone may take the graphics card away from a page in the background. MapLibre 5.6 goes on using what it had on the
  // card before, and draws nothing: so once the card is back, a new map takes the old one's place, at the same view.
  map.on('webglcontextrestored', () => {
    const at = ready ? { center: map.getCenter(), zoom: map.getZoom() } : null;
    for (const t of failedTiles.values()) clearTimeout(t.timer);
    failedTiles.clear();
    try { map.remove(); openMap(holder, style, at); } catch (e) { noMap(e); }
  });
}

function loadCreeks() {
  if (!creeks || !styled || map.getZoom() < creeks.zoom) return;
  map.getSource('stream-name-anchors-minor').setData(creeks.url); creeks = null;
}

/** The map cannot be drawn: the towns alone, on plain paper. */
function noMap(e) {
  console.error(e);
  failed = e.message; map = null; ready = false; homeBtn.hidden = true;
  const p = wrap.querySelector('.map-error'); p.textContent = `${failed} Towns are still shown and can be picked.`; p.hidden = false;
  cv.style.pointerEvents = 'auto';
  cv.addEventListener('click', (ev) => { const r = cv.getBoundingClientRect(); tap(ev.clientX - r.left, ev.clientY - r.top); });
  dirty = true;
}

export function mount(root, state, a) {
  api = a; S = state; wrap = root;
  root.innerHTML = '<div class="map-base" aria-label="Map of the frontier"></div><canvas class="map-marks" aria-hidden="true"></canvas><p class="map-error" hidden></p>'
    + `<button class="map-home" type="button" hidden title="Show the current wagon" aria-label="Show the current wagon">${CROSSHAIR}</button>`;
  const holder = root.querySelector('.map-base');
  homeBtn = root.querySelector('.map-home');
  homeBtn.addEventListener('click', showWagon);
  cv = root.querySelector('canvas'); ctx = cv.getContext('2d');
  pts = api.data.towns.map((t) => ({ t, ll: api.lonLatOf(t.id) })).filter((p) => p.ll).sort((x, y) => y.t.pop - x.t.pop);
  byId = new Map(pts.map((p) => [p.t.id, p]));
  new ResizeObserver(resize).observe(root);
  if (document.fonts) document.fonts.load(LABEL).then(() => { dirty = true; }, () => {}); // canvas text does not wait for a web font
  startMap(holder).catch(noMap);
}

function tap(x, y) {
  let best = null, bd = Infinity, camp = null, cd = Infinity;
  for (const p of pts) {
    const b = iconBox(p), d = Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y);
    if (d >= Math.max(24, b.w / 2)) continue; // 24 px radius = 48 px tap target
    if (api.isActive(p.t.id)) { if (d < bd) { bd = d; best = p; } } else if (d < cd) { cd = d; camp = p.t; }
  }
  if (best) { reveal = { id: best.t.id, until: performance.now() + 1000 }; api.pickTown(best.t.id); ensureVisible(best.t.id); dirty = true; } // a popup below the town (map_panel.js)
  else if (camp) { api.pickTown(null); dirty = true; toast(`${camp.name} is not a town yet.`); }
  else if (api.pickTown(null)) dirty = true; // a tap on open map puts the popup away
  else if (upright()) { // phone held upright: a tap on open map puts away the town's card, or the panel
    api.selectTown(null, false); api.showTab('map'); dirty = true;
  }
}

/** Calls `fn` after every redraw. */
export function onDraw(fn) { afterDraw = fn; }
/** Where a town is on the map area, in CSS pixels: { x, y, top, bottom }, the last two of its icon, or null. */
export function screenPoint(id) { const p = byId.get(id); if (!p || !cw) return null; const b = iconBox(p); return { ...project(p.ll), top: b.y, bottom: b.y + b.h }; }

// The road the active wagon would take to the picked town, by the route picked in the Town panel, and the other route
// options (drawn faintly): recomputed when the wagon, the destination, the route or the hour changes.
function previewRoad(aw, sel) {
  const kind = api.routeKind ? api.routeKind(aw.uid, sel) : 'shortest';
  const key = `${aw.uid}|${sel}|${kind}|${aw.location || ''}|${aw.trip ? aw.trip.depart_h + ':' + Math.floor(N) : Math.floor(N / 24)}`; // by the day when parked: passes open and close
  if (key !== preview.key) {
    const q = api.quoteTrip(aw.uid, sel);
    const others = q && q.options ? q.options.filter((o) => !o.dup && o.road !== q.road && !o.same.includes(kind) && o.kind !== kind).map((o) => o.road) : [];
    preview = { key, road: q && q.road, others, shut: api.shutOnWay(aw.uid, sel) };
  }
  return preview;
}

/** Draws a road, once with each pen: [color, width]. */
function strokeRoad(road, ...pens) {
  ctx.beginPath();
  for (let i = 0; i < road.pts.length; i += 2) { const q = project([road.pts[i], road.pts[i + 1]]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
  for (const [col, w] of pens) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); }
}

// Snowed-in roads: a red bar across each way in, and small red x's along the trail between them, so a closed road shows as
// closed at any zoom. `also` = passes that will be shut when the wagon gets there; `crossed` = passes the picked road goes
// over (they will have reopened by then), left unmarked. A pass can shut several pieces of road that join (m.ways: travel.js).
const BAR = 9, BAR_IN = 26, CROSS = 3.6, CROSS_GAP = 17; // half the bar's length, how far in it stands, half an x, and px from x to x
function drawClosed(also, crossed) {
  const bars = [], xs = [], roads = [];
  const seen = (c) => c.x > -20 && c.y > -20 && c.x < cw + 20 && c.y < ch + 20;
  const near = (list, c, d) => list.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < d);
  for (const m of api.passMarks(N, also)) {
    if (crossed.includes(m.pass)) continue;
    const line = [], along = [0];
    for (let i = 0; i < m.pts.length; i += 2) line.push(project([m.pts[i], m.pts[i + 1]]));
    for (let i = 1; i < line.length; i++) along.push(along[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
    const total = along[along.length - 1], top = along[m.at];
    const at = (s) => {
      const d = Math.max(0, Math.min(total, s));
      let i = 1; while (i < line.length - 1 && along[i] < d) i++;
      const f = along[i] > along[i - 1] ? (d - along[i - 1]) / (along[i] - along[i - 1]) : 0;
      return { x: line[i - 1].x + (line[i].x - line[i - 1].x) * f, y: line[i - 1].y + (line[i].y - line[i - 1].y) * f };
    };
    const inset = Math.min(BAR_IN, total / 5), [first, last] = m.ways; // clear of the town or the open road it joins
    roads.push({ at, from: first ? inset + CROSS_GAP : CROSS_GAP / 2, to: total - (last ? inset + CROSS_GAP : CROSS_GAP / 2) });
    for (const s of first && last && total < 3 * BAR ? [top] : [...(first ? [inset] : []), ...(last ? [total - inset] : [])]) {
      const c = at(s);
      if (!seen(c) || near(bars, c, 14)) continue; // parallel tracks share a bar
      const p = at(s - 6), q = at(s + 6), len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      bars.push({ x: c.x, y: c.y, dx: (-(q.y - p.y) / len) * BAR, dy: ((q.x - p.x) / len) * BAR });
    }
  }
  for (const { at, from, to } of roads) {
    if (to < from) continue;
    const n = Math.round((to - from) / CROSS_GAP);
    for (let i = 0; i <= n; i++) {
      const c = at(n ? from + ((to - from) * i) / n : (from + to) / 2);
      if (seen(c) && !near(bars, c, 16) && !near(xs, c, 11)) xs.push(c);
    }
  }
  ctx.lineCap = 'round';
  for (const [col, bar, cross] of [[PAPER, 8, 5.5], ['#B0201A', 4.5, 2.4]]) { // a pale edge first, so the red stands out on snow and forest
    ctx.strokeStyle = col; ctx.lineWidth = cross; ctx.beginPath();
    for (const { x, y } of xs) { ctx.moveTo(x - CROSS, y - CROSS); ctx.lineTo(x + CROSS, y + CROSS); ctx.moveTo(x + CROSS, y - CROSS); ctx.lineTo(x - CROSS, y + CROSS); }
    ctx.stroke();
    ctx.lineWidth = bar; ctx.beginPath();
    for (const o of bars) { ctx.moveTo(o.x - o.dx, o.y - o.dy); ctx.lineTo(o.x + o.dx, o.y + o.dy); }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  return { bars, xs };
}

function draw() {
  dirty = false; lastDraw = performance.now(); drawnWagons = [];
  const sel = api.selectedTown();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (!map || !ready) { ctx.fillStyle = failed ? '#D8C9A3' : 'rgba(0,0,0,0)'; ctx.fillRect(0, 0, cw, ch); if (!failed) return; }

  if (map && ready) { // first, so that towns by the edge stand over it
    const nw = project([bounds[0][0], NORTH_EDGE]), se = project([bounds[1][0], bounds[0][1]]);
    const box = { l: nw.x, t: nw.y, r: se.x, b: se.y };
    drawPaper(ctx, box, margins(cw, ch, edge, outer, MIN_ZOOM, zoom()), cw, ch, dpr, img, stamp);
    drawFrame(ctx, box, frameWidth(zoom(), MIN_ZOOM, MAX_ZOOM), cw, ch, dpr, img, stamp);
  }

  const aw = api.activeWagon();
  let closing = [], crossed = [];
  if (sel && aw && (aw.trip ? aw.trip.to !== sel : aw.location && aw.location !== sel) && byId.get(sel)) { // route preview (for a wagon on the road: a reroute from where it is)
    const pre = previewRoad(aw, sel), two = choice && choice.to === sel ? choice : null, { shut } = pre;
    const road = two ? two.roads[two.at] : pre.road, others = two ? two.roads.filter((r) => r !== road) : pre.others;
    closing = shut; crossed = ((road && road.passes) || []).map(([, idx]) => idx);
    ctx.lineJoin = 'round';
    // the other route options, faint, under the picked one. To choose between two: solid lines with a pale edge, the picked one strong
    const pens = two ? [[], [[PAPER, 6], ['#8F7F6B', 3.5]], [], [[PAPER, 9], ['#9B4A38', 5.5]]] : [[5, 6], [['rgba(155,74,56,.38)', 2.5]], [8, 6], [['#9B4A38', 3]]];
    if (two) ctx.lineCap = 'round';
    ctx.setLineDash(pens[0]);
    for (const o of others || []) if (o && o.pts.length >= 4) strokeRoad(o, ...pens[1]);
    ctx.setLineDash(pens[2]);
    if (road && road.pts.length >= 4) strokeRoad(road, ...pens[3]);
    ctx.setLineDash([]); ctx.lineCap = 'butt';
  }

  const { bars, xs } = drawClosed(closing, crossed);
  const minPop = zoom() < 5.5 ? 1500 : 0, names = [];
  const taken = bars.map((o) => ({ x: o.x - 11, y: o.y - 11, w: 22, h: 22 })); // names keep clear of the bars, too
  const home = new Set(S.wagons.filter((w) => !w.trip).map((w) => w.location));
  ctx.font = LABEL; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  // camps go under the towns, and a town in front (farther south) over the one behind it
  const icons = pts.map((p) => ({ p, b: iconBox(p), camp: !api.isActive(p.t.id) })).sort((a, b) => b.camp - a.camp || a.b.y + a.b.h - b.b.y - b.b.h);
  for (const { p, b, camp } of icons) {
    if (b.x + b.w < -40 || b.y + b.h < -40 || b.x > cw + 40 || b.y > ch + 40) continue;
    const mx = b.x + b.w / 2, my = b.y + b.h / 2;
    if (b.m) ctx.drawImage(stamp(b.m, b.w, b.h), Math.round(b.x * dpr) / dpr, Math.round(b.y * dpr) / dpr, b.w, b.h);
    else { // the picture has not come yet
      ctx.beginPath(); ctx.arc(mx, my, 7, 0, 6.2832);
      ctx.fillStyle = b.kind === 'boom' ? '#E8B04A' : b.kind === 'bust' ? '#6F7580' : '#E7DDC7'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#393A32'; ctx.stroke();
    }
    if (p.t.id === sel) { ctx.beginPath(); ctx.ellipse(mx, my, b.w / 2 + 5, b.h / 2 + 5, 0, 0, 6.2832); ctx.lineWidth = 3; ctx.strokeStyle = '#9B4A38'; ctx.stroke(); }
    const first = p.t.id === sel || home.has(p.t.id);
    taken.push(b); // names keep clear of every town's icon, and of the wagons beside it
    if (home.has(p.t.id)) taken.push(wagonBox(besideTown(p)));
    const people = camp ? 0 : api.population(p.t.id);
    if (first || people >= minPop) names.push({ p, b, first, camp, people });
  }

  // Names go on after all the marks: the picked town and your wagons' towns first, then the biggest. Each tries above,
  // below, right and left of its mark, clear of the x's on shut roads if it can, and is left out if none is free (zooming in makes room).
  const crosses = xs.map((o) => ({ x: o.x - 5, y: o.y - 5, w: 10, h: 10 })), hits = (s) => (o) => s.x < o.x + o.w && o.x < s.x + s.w && s.y < o.y + o.h && o.y < s.y + s.h;
  for (const n of names.sort((a, b) => b.first - a.first || a.camp - b.camp || b.people - a.people)) {
    ctx.font = n.camp ? CAMP_LABEL : LABEL;
    const name = n.p.t.name, w = ctx.measureText(name).width + 6, { b } = n, mx = b.x + b.w / 2 - w / 2, my = b.y + b.h / 2 - 9;
    const spots = [[mx, b.y - 18], [mx, b.y + b.h], [b.x + b.w + 3, my], [b.x - 3 - w, my]].map(([x, y]) => ({ x, y, w, h: 18 }));
    const free = spots.filter((s) => !taken.some(hits(s))), r = free.find((s) => !crosses.some(hits(s))) || free[0] || (n.first ? spots[0] : null);
    if (!r) continue;
    taken.push(r);
    ctx.lineWidth = 5; ctx.strokeStyle = PAPER; ctx.strokeText(name, r.x + w / 2, r.y + 9);
    ctx.fillStyle = n.camp ? CAMP_INK : INK; ctx.fillText(name, r.x + w / 2, r.y + 9);
  }

  const m = img(ART.wagon), size = wagonSize();
  for (const wg of S.wagons) {
    let at = { view: 'e', i: 0, flip: false }; // parked: from the side, standing
    if (wg.trip) { at = onRoad(wg); drawnWagons.push(at.x, at.y, at.i); at.y += 3 * scale(); } // the wheels just over the line of the trail
    else { walks.delete(wg.uid); const p = byId.get(wg.location); if (!p) continue; Object.assign(at, besideTown(p)); }
    const b = wagonBox(at);
    if (aw && wg.uid === aw.uid) { // the wagon you are looking after: a gold ring on the ground around it
      ctx.beginPath(); ctx.ellipse(at.x, at.y - 2, size.w * (sideways(at.view) ? 0.54 : 0.36), size.w * 0.15, 0, 0, 6.2832);
      ctx.lineWidth = 3; ctx.strokeStyle = '#E8B04A'; ctx.stroke();
    }
    if (m) ctx.drawImage(stamp(m, size.w, size.h, at), Math.round(b.x * dpr) / dpr, Math.round(b.y * dpr) / dpr, b.w, b.h);
    else { ctx.beginPath(); ctx.arc(at.x, at.y - 8, 7, 0, 6.2832); ctx.fillStyle = '#9B4A38'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = PAPER; ctx.stroke(); } // the picture has not come yet
  }
  // your wagons working in a town, just above them: green = loading or unloading, orange = waiting for dock room, grey = stuck
  ctx.font = '700 11px "Alegreya Sans", sans-serif';
  for (const id of home) {
    const p = byId.get(id); if (!p) continue;
    const wk = api.workAt(id), b = wagonBox(besideTown(p));
    let bx = b.x + 12;
    for (const [n, col] of [[wk.working, '#4C7A34'], [wk.waiting, '#D9822B'], [wk.blocked, '#6F7580']]) {
      if (!n) continue;
      ctx.beginPath(); ctx.arc(bx, b.y - 5, 8, 0, 6.2832); ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#393A32'; ctx.stroke();
      ctx.fillStyle = '#FFF'; ctx.fillText(String(n), bx, b.y - 5);
      bx += 18;
    }
  }
  if (afterDraw) afterDraw();
}

// For the Dev Tools: what is drawn at a point of the window: { town, wagon, lon, lat, zoom, layers: ["layer: name", ...] }
export function describeAt(clientX, clientY) {
  const r = cv.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
  const near = (q, d) => Math.hypot(q.x - x, q.y - y) < d;
  const town = pts.find((p) => { const b = iconBox(p); return x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h; });
  const wagon = S.wagons.find((w) => {
    const p = w.trip ? onRoad(w) : byId.get(w.location) && besideTown(byId.get(w.location));
    return p && near({ x: p.x, y: p.y - 14 }, 20);
  });
  const out = { town: town ? town.t.name : '', wagon: wagon ? api.wagonName(wagon) : '', lon: null, lat: null, zoom: null, layers: [] };
  if (map && ready) {
    const ll = map.unproject([x, y]);
    out.lon = ll.lng; out.lat = ll.lat; out.zoom = map.getZoom();
    out.layers = [...new Set(map.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]]).map((f) => f.layer.id + (f.properties.name ? `: ${f.properties.name}` : '')))].slice(0, 5);
  }
  return out;
}

// Has a wagon on the road moved at least MOVE_PX on screen, or taken a step, since the last draw?
function wagonsMoved() {
  let i = 0, moved = false;
  for (const wg of S.wagons) {
    if (!wg.trip) continue;
    const q = onRoad(wg);
    if (i + 2 >= drawnWagons.length || Math.abs(q.x - drawnWagons[i]) >= MOVE_PX || Math.abs(q.y - drawnWagons[i + 1]) >= MOVE_PX || q.i !== drawnWagons[i + 2]) moved = true;
    i += 3;
  }
  return moved || i !== drawnWagons.length;
}

// Redraws only when something changed (D11): the map moved, a pick changed, or a wagon moved half a pixel or took a step, at most
// MAX_FPS times a second. While wagons travel or work, it also refreshes every REFRESH_MS for the work marks.
// The base map follows the game date.
export function update(state, now) {
  S = state; N = now;
  if (!wrap || !wrap.offsetWidth || !cw) return;
  applyDate();
  const aw = api.activeWagon();
  const cur = api.selectedTown(), route = cur && aw && api.routeKind ? api.routeKind(aw.uid, cur) : '';
  const focus = api.townInFocus(), home = S.homes[0] ? api.townIcon(S.homes[0].town) : ''; // a gift can change the home town's icon while time stands still
  const day = Math.floor(N / 24); // towns are founded, boom and bust overnight
  if (cur !== lastSel || focus !== lastFocus || route !== lastRoute || home !== lastHome || day !== lastDay) { lastDay = day; lastSel = cur; lastFocus = focus; lastRoute = route; lastHome = home; dirty = true; } // redraw only: the map stays where the player left it
  if (dirty) { draw(); return; }
  const since = performance.now() - lastDraw;
  if (since < 1000 / MAX_FPS || !S.wagons.some((w) => w.trip || w.loading || (w.jobs && w.jobs.length))) return;
  if (since >= REFRESH_MS || wagonsMoved()) draw();
}
