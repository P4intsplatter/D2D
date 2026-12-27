// map_view.js: the map. The frozen Western Atlas (map/, MapLibre GL in vendor/) is the base: terrain, seasonal snow,
// water, dated borders and the period's roads. On top sits a 2D canvas with the game's own marks: towns, your wagons
// and what they are doing, and the road a trip would take. The base follows the game date.
// MapLibre handles panning and zooming; the overlay only draws and lets taps through.
import { ART, upright } from './fmt.js';
import { withoutScraps } from './borders.js';

const INK = '#2E2A22', PAPER = '#F0E4C6', LABEL = '700 15px "EB Garamond", Garamond, Georgia, serif';
const STYLE_URL = 'map/styles/west-1860.json';
const OPEN_ZOOM = 6, MIN_ZOOM = 4, MAX_ZOOM = 10;
const WINTER = [1, .94, .72, .42, .14, .02, 0, 0, .08, .30, .68, .94]; // seasonal snow by month (from the atlas)
const GAME_TOWN_LAYERS = ['towns', 'future-towns', 'town-labels-major', 'town-labels']; // the game draws its own towns
const ROUTE_MODES = ['rail', 'wagon', 'cattle', 'river', 'coastal'];
// Phone performance (docs/MAP.md, "Performance"): streams come from the game's own vector tiles (tools/build_stream_tiles.js)
// instead of the map's 29 MB GeoJSON; creek names load only when the map first zooms in far enough to show them.
const STREAM_TILES = 'tiles/streams/';
const ROUTE_TILES = 'tiles/routes/'; // the same for roads, trails, rail and river lines (tools/build_route_tiles.js), 6.6 MB as one file
const MAX_DPR = 2; // phones at 2.6-3.5x draw at 2x: far fewer pixels for every layer, lines a little softer there
const RASTER_FADE_MS = 150;
// Squares kept in memory per layer, as screens' worth of zoom levels (MapLibre's default is 5): zooming out and back in
// reuses them instead of fetching again. The map spans zooms 4 to 10.
const TILE_CACHE_ZOOMS = 7;
const MOVE_PX = 0.5, MAX_FPS = 30, REFRESH_MS = 500; // overlay: redraw when a wagon moves half a pixel, at most 30 times a second

let api, S, N = 0, wrap, cv, ctx, map = null, ready = false, failed = '';
let cw = 0, ch = 0, dpr = 1, dirty = true, lastSel = null, lastFocus = null, lastRoute = '', lastHome = '', opened = false;
let lastDraw = 0, drawnWagons = [], creeks = null; // creeks: { zoom, url } until the creek names are loaded
let afterDraw = null; // map_panel.js keeps its popup beside the town
let reveal = null, homeBtn = null; // reveal: { id, until } a town just tapped, kept in view if the panel then covers it
let pts = [], byId = new Map(), political = null, shownYear = 0, shownMonth = 0, shownSnapshot = null;
let preview = { key: '', road: null, others: [], shut: [] };
let bounds = [[-125, 25], [-93.5, 49]];
const imgs = {};
const CROSSHAIR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><path d="M12 2.5V7M12 17v4.5M2.5 12H7M17 12h4.5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>';

function img(src) {
  if (!imgs[src]) { const i = new Image(); i.onload = () => { i.ok = true; dirty = true; }; i.src = src; imgs[src] = i; }
  return imgs[src].ok ? imgs[src] : null;
}

// ---- projection: MapLibre when it is running, else a plain fit of the map's bounds (no WebGL) ----
function project(lonlat) {
  if (map && ready) { const p = map.project(lonlat); return { x: p.x, y: p.y }; }
  const [[w, s], [e, n]] = bounds, k = Math.min(cw / (e - w), ch / (n - s));
  return { x: (cw - (e - w) * k) / 2 + (lonlat[0] - w) * k, y: (ch - (n - s) * k) / 2 + (n - lonlat[1]) * k };
}
const zoom = () => (map && ready ? map.getZoom() : MIN_ZOOM);

function resize() {
  const r = wrap.getBoundingClientRect();
  if (!r.width || !r.height) return;
  cw = r.width; ch = r.height; dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  if (map) map.resize();
  if (ready && !opened) openOnWagon();
  if (reveal && performance.now() < reveal.until) { ensureVisible(reveal.id); reveal = null; }
  dirty = true;
}

function openOnWagon() {
  const w = api.activeWagon(), id = w && (w.trip ? w.trip.to : w.location), p = id && api.lonLatOf(id);
  if (p) map.jumpTo({ center: p, zoom: OPEN_ZOOM });
  opened = true;
}

// The map never moves by itself after it opens (the player pans it). Two exceptions, both answers to a tap:
// a town just tapped is kept in view when the phone's panel slides up over the map, and the wagon button.
function ensureVisible(id) {
  const ll = id && api.lonLatOf(id);
  if (!ll || !cw || !map || !ready) return;
  const { x, y } = project(ll), low = dock();
  if (x < 24 || y < 24 || x > cw - 24 || y > ch - low - 24) map.easeTo({ center: ll, offset: [0, -low / 2], duration: 300 });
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
// Borders are stored once per unique line (format dated-lines-v1); decode only the snapshot in force on `day`.
function boundaryOn(data, day) {
  const s = data.snapshots.find((f) => f.properties.fromDay <= day && day < f.properties.toDay);
  if (!s) return { id: null, fc: { type: 'FeatureCollection', features: [] } };
  return { id: s.properties.id, fc: { type: 'FeatureCollection', features: [{ type: 'Feature', id: s.id, properties: s.properties, geometry: { type: 'MultiLineString', coordinates: withoutScraps(s.lineIds.map((i) => data.features[i].geometry.coordinates)) } }] } };
}

const routeFilter = (mode, year) => ['all', ['==', ['get', 'mode'], mode], ['!=', ['get', 'basis'], 'schematic-rail-reference'], ['!=', ['get', 'basis'], 'gameplay-corridor'], ['<=', ['get', 'fromYear'], year], ['>', ['get', 'toYear'], year]];
const basisFilter = (basis, year) => ['all', ['==', ['get', 'basis'], basis], ['<=', ['get', 'fromYear'], year], ['>', ['get', 'toYear'], year]];
// The fictional trails, with the game's own opening years (data/road_overrides.json) taking the place of the map's.
function gameplayFilter(year) {
  const early = (api.data.roadOverrides || []).filter((o) => o.fromYear <= year).map((o) => o.sourceId + ':' + o.sourceKey);
  const opened = early.length
    ? ['any', ['<=', ['get', 'fromYear'], year], ['in', ['concat', ['get', 'sourceId'], ':', ['to-string', ['get', 'sourceKey']]], ['literal', early]]]
    : ['<=', ['get', 'fromYear'], year];
  return ['all', ['==', ['get', 'basis'], 'gameplay-corridor'], opened, ['>', ['get', 'toYear'], year]];
}

function applyDate(force = false) {
  if (!map || !ready) return;
  const d = api.mapDate(), day = dayNum(d);
  if (force || d.year !== shownYear) {
    for (const m of ROUTE_MODES) map.setFilter('route-' + m, routeFilter(m, d.year));
    map.setFilter('route-rail-reference', basisFilter('schematic-rail-reference', d.year));
    map.setFilter('route-gameplay', gameplayFilter(d.year));
    shownYear = d.year;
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
    const b = boundaryOn(political.boundaries, day);
    if (force || b.id !== shownSnapshot) {
      shownSnapshot = b.id;
      map.getSource('political-boundaries').setData(b.fc);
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
    creeks = { zoom: (creekLayer.minzoom || 0) - 0.3, url: base + STREAM_TILES + 'labels-minor.geojson' };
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
  const d = api.mapDate(), day = dayNum(d), b = boundaryOn(boundaries, day);
  style.sources['political-boundaries'].data = b.fc; shownSnapshot = b.id;
  style.sources['political-labels'].data = activeOn(labels, day);
  const [w, s, e, n] = style.sources.summer.bounds; bounds = [[w, s], [e, n]];

  map = new maplibregl.Map({
    container: holder, style, bounds, fitBoundsOptions: { padding: 10 },
    // the map's credits are on the Settings screen (settings_ui.js), not on the map
    minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM, maxBounds: [[w - 4, s - 3], [e + 4, n + 3]],
    renderWorldCopies: false, maxPitch: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    attributionControl: false, pixelRatio: Math.min(window.devicePixelRatio || 1, MAX_DPR),
    maxTileCacheZoomLevels: TILE_CACHE_ZOOMS,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.on('move', () => { dirty = true; });
  map.on('render', () => { if (dirty) draw(); }); // keep the marks glued to the base while it moves
  map.on('zoom', () => {
    if (!creeks || map.getZoom() < creeks.zoom) return;
    map.getSource('stream-name-anchors-minor').setData(creeks.url); creeks = null;
  });
  map.on('click', (ev) => tap(ev.point.x, ev.point.y));
  map.on('error', (ev) => { if (!retryTile(ev)) console.error('Map:', (ev && ev.error) || ev); });
  window.addEventListener('online', () => { for (const t of failedTiles.values()) if (t.timer) { t.tries = 0; reloadTile(t); } });
  map.on('load', () => {
    ready = true; applyDate(true); if (cw) openOnWagon(); dirty = true;
    homeBtn.hidden = false; // the wagon button needs a map to move (none in the no-WebGL fallback)
  });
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
  startMap(holder).catch((e) => {
    console.error(e);
    failed = e.message; map = null; ready = false;
    const p = root.querySelector('.map-error'); p.textContent = `${failed} Towns are still shown and can be picked.`; p.hidden = false;
    cv.style.pointerEvents = 'auto';
    cv.addEventListener('click', (ev) => { const r = cv.getBoundingClientRect(); tap(ev.clientX - r.left, ev.clientY - r.top); });
    dirty = true;
  });
}

function tap(x, y) {
  let best = null, bd = 24; // 24 px radius = 48 px tap target
  for (const p of pts) { if (!api.isActive(p.t.id)) continue; const q = project(p.ll), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = p; } }
  if (best) { reveal = { id: best.t.id, until: performance.now() + 1000 }; api.pickTown(best.t.id); ensureVisible(best.t.id); dirty = true; } // a popup beside the town (map_panel.js)
  else if (api.pickTown(null)) dirty = true; // a tap on open map puts the popup away
  else if (upright()) { // phone held upright: a tap on open map puts away the town's card, or the panel
    api.selectTown(null, false); api.showTab('map'); dirty = true;
  }
}

/** Calls `fn` after every redraw. */
export function onDraw(fn) { afterDraw = fn; }
/** Where a town is on the map area, in CSS pixels: { x, y }, or null. */
export function screenPoint(id) { const p = byId.get(id); return p && cw ? project(p.ll) : null; }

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

function strokeRoad(road) {
  ctx.beginPath();
  for (let i = 0; i < road.pts.length; i += 2) { const q = project([road.pts[i], road.pts[i + 1]]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
  ctx.stroke();
}

// Shut roads: red bars across the whole closed stretch, one at the summit and more every BAR_GAP pixels, so a closed road
// shows as closed at any zoom and from either end. `also` = passes that will be shut when the wagon gets there;
// `crossed` = passes the picked road goes over (they will have reopened by then), left unmarked.
const BAR = 9, BAR_GAP = 56;
function drawClosed(also, crossed) {
  const bars = [];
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
    const spots = [top];
    // clear of the ends, where a bar would seem to shut the open road it joins
    for (let s = top - BAR_GAP; s > BAR; s -= BAR_GAP) spots.push(s);
    for (let s = top + BAR_GAP; s < total - BAR; s += BAR_GAP) spots.push(s);
    for (const s of spots) {
      const c = at(s);
      if (c.x < -20 || c.y < -20 || c.x > cw + 20 || c.y > ch + 20) continue;
      if (bars.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 14)) continue; // parallel tracks share a bar
      const p = at(s - 6), q = at(s + 6), len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      bars.push({ x: c.x, y: c.y, dx: (-(q.y - p.y) / len) * BAR, dy: ((q.x - p.x) / len) * BAR });
    }
  }
  ctx.lineCap = 'round';
  for (const [col, width] of [[PAPER, 8], ['#B0201A', 4.5]]) { // a pale edge first, so the red stands out on snow and forest
    ctx.strokeStyle = col; ctx.lineWidth = width; ctx.beginPath();
    for (const o of bars) { ctx.moveTo(o.x - o.dx, o.y - o.dy); ctx.lineTo(o.x + o.dx, o.y + o.dy); }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  return bars;
}

function draw() {
  dirty = false; lastDraw = performance.now(); drawnWagons = [];
  const sel = api.selectedTown();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (!map || !ready) { ctx.fillStyle = failed ? '#D8C9A3' : 'rgba(0,0,0,0)'; ctx.fillRect(0, 0, cw, ch); if (!failed) return; }

  const aw = api.activeWagon();
  let closing = [], crossed = [];
  if (sel && aw && (aw.trip ? aw.trip.to !== sel : aw.location && aw.location !== sel) && byId.get(sel)) { // route preview (for a wagon on the road: a reroute from where it is)
    const { road, others, shut } = previewRoad(aw, sel);
    closing = shut; crossed = ((road && road.passes) || []).map(([, idx]) => idx);
    ctx.lineJoin = 'round';
    // the other route options, faint, under the picked one
    ctx.strokeStyle = 'rgba(155,74,56,.38)'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 6]);
    for (const o of others || []) if (o && o.pts.length >= 4) strokeRoad(o);
    if (road && road.pts.length >= 4) {
      ctx.strokeStyle = '#9B4A38'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
      strokeRoad(road);
    }
    ctx.setLineDash([]);
  }

  const bars = drawClosed(closing, crossed);
  const minPop = zoom() < 5.5 ? 1500 : 0, names = [];
  const taken = bars.map((o) => ({ x: o.x - 11, y: o.y - 11, w: 22, h: 22 })); // names keep clear of the bars, too
  const home = new Set(S.wagons.filter((w) => !w.trip).map((w) => w.location));
  ctx.font = LABEL; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const p of pts) {
    if (!api.isActive(p.t.id)) continue; // not founded yet
    const { x: sx, y: sy } = project(p.ll);
    if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 40) continue;
    const st = api.townStatus(p.t.id), m = img(ART.town[st]), r0 = 13; // r0 = the space names keep clear around the icon
    if (m) ctx.drawImage(m, sx - 16, sy - 16, 32, 32);
    else {
      ctx.beginPath(); ctx.arc(sx, sy, 7, 0, 6.2832);
      ctx.fillStyle = st === 'boom' ? '#E8B04A' : st === 'bust' ? '#6F7580' : '#E7DDC7'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#393A32'; ctx.stroke();
    }
    if (p.t.id === sel) { ctx.beginPath(); ctx.arc(sx, sy, 14, 0, 6.2832); ctx.lineWidth = 3; ctx.strokeStyle = '#9B4A38'; ctx.stroke(); }
    // your wagons working at this town: green = loading or unloading, orange = waiting for dock room, grey = stuck
    const wk = api.workAt(p.t.id);
    let bx = sx + 16;
    for (const [n, col] of [[wk.working, '#4C7A34'], [wk.waiting, '#D9822B'], [wk.blocked, '#6F7580']]) {
      if (!n) continue;
      ctx.beginPath(); ctx.arc(bx, sy - 14, 8, 0, 6.2832); ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#393A32'; ctx.stroke();
      ctx.fillStyle = '#FFF'; ctx.font = '700 11px "Alegreya Sans", sans-serif'; ctx.fillText(String(n), bx, sy - 14);
      ctx.font = LABEL; bx += 18;
    }
    const first = p.t.id === sel || home.has(p.t.id);
    taken.push({ x: sx - r0, y: sy - r0, w: 2 * r0, h: 2 * r0 }); // names keep clear of every town's mark
    if (first || api.population(p.t.id) >= minPop) names.push({ p, sx, sy, r0, first });
  }

  // Names go on after all the marks: the picked town and your wagons' towns first, then the biggest. Each tries above,
  // below, right and left of its mark, and is left out if none is free (zooming in makes room).
  for (const n of names.sort((a, b) => b.first - a.first)) {
    const name = n.p.t.name, w = ctx.measureText(name).width + 6, dy = n.r0 + 11, dx = n.r0 + 4 + w / 2;
    const spots = [[0, -dy], [0, dy], [dx, 0], [-dx, 0]].map(([ox, oy]) => ({ x: n.sx + ox - w / 2, y: n.sy + oy - 9, w, h: 18 }));
    const r = spots.find((s) => !taken.some((o) => s.x < o.x + o.w && o.x < s.x + s.w && s.y < o.y + o.h && o.y < s.y + s.h)) || (n.first ? spots[0] : null);
    if (!r) continue;
    taken.push(r);
    ctx.lineWidth = 5; ctx.strokeStyle = PAPER; ctx.strokeText(name, r.x + w / 2, r.y + 9);
    ctx.fillStyle = INK; ctx.fillText(name, r.x + w / 2, r.y + 9);
  }

  for (const wg of S.wagons) {
    let x, y, ang = 0;
    if (wg.trip) {
      const pr = api.progress(wg.uid, N), q = project([pr.lon, pr.lat]), ahead = api.heading(wg.uid, N);
      x = q.x; y = q.y; drawnWagons.push(x, y);
      if (ahead) { const a = project(ahead); if (Math.hypot(a.x - x, a.y - y) > 0.5) ang = Math.atan2(a.y - y, a.x - x); } // the wagon art faces right (+x): point the oxen along the road
    } else { const p = byId.get(wg.location); if (!p) continue; const q = project(p.ll); x = q.x + 24; y = q.y + 12; } // beside the town's mark, not on it
    ctx.save(); ctx.translate(x, y);
    if (aw && wg.uid === aw.uid) { ctx.beginPath(); ctx.arc(0, 0, 16, 0, 6.2832); ctx.lineWidth = 3; ctx.strokeStyle = '#E8B04A'; ctx.stroke(); }
    ctx.rotate(ang);
    const m = img(ART.wagon);
    if (m) ctx.drawImage(m, -16, -16, 32, 32);
    else {
      ctx.rotate(Math.PI / 2); // the fallback arrow is drawn pointing up, so turn it to face right like the art
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 9); ctx.lineTo(0, 5); ctx.lineTo(-8, 9); ctx.closePath();
      ctx.fillStyle = '#9B4A38'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#E7DDC7'; ctx.stroke();
    }
    ctx.restore();
  }
  if (afterDraw) afterDraw();
}

// For the Dev Tools: what is drawn at a point of the window: { town, wagon, lon, lat, zoom, layers: ["layer: name", ...] }
export function describeAt(clientX, clientY) {
  const r = cv.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
  const near = (q, d) => Math.hypot(q.x - x, q.y - y) < d;
  const town = pts.find((p) => api.isActive(p.t.id) && near(project(p.ll), 18));
  const wagon = S.wagons.find((w) => {
    if (w.trip) { const p = api.progress(w.uid, N); return near(project([p.lon, p.lat]), 16); }
    const p = byId.get(w.location); if (!p) return false;
    const q = project(p.ll); return near({ x: q.x + 24, y: q.y + 12 }, 16); // drawn beside its town, as in draw()
  });
  const out = { town: town ? town.t.name : '', wagon: wagon ? api.wagonName(wagon) : '', lon: null, lat: null, zoom: null, layers: [] };
  if (map && ready) {
    const ll = map.unproject([x, y]);
    out.lon = ll.lng; out.lat = ll.lat; out.zoom = map.getZoom();
    out.layers = [...new Set(map.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]]).map((f) => f.layer.id + (f.properties.name ? `: ${f.properties.name}` : '')))].slice(0, 5);
  }
  return out;
}

// Has a wagon on the road moved at least MOVE_PX on screen since the last draw?
function wagonsMoved() {
  let i = 0;
  for (const wg of S.wagons) {
    if (!wg.trip) continue;
    const pr = api.progress(wg.uid, N), q = project([pr.lon, pr.lat]);
    if (i + 1 >= drawnWagons.length || Math.abs(q.x - drawnWagons[i]) >= MOVE_PX || Math.abs(q.y - drawnWagons[i + 1]) >= MOVE_PX) return true;
    i += 2;
  }
  return i !== drawnWagons.length;
}

// Redraws only when something changed (D11): the map moved, a pick changed, or a wagon moved half a pixel, at most
// MAX_FPS times a second. While wagons travel or work, it also refreshes every REFRESH_MS for the work marks.
// The base map follows the game date.
export function update(state, now) {
  S = state; N = now;
  if (!wrap || !wrap.offsetWidth || !cw) return;
  applyDate();
  const aw = api.activeWagon();
  const cur = api.selectedTown(), route = cur && aw && api.routeKind ? api.routeKind(aw.uid, cur) : '';
  const focus = api.townInFocus(), home = S.homes[0] ? api.townStatus(S.homes[0].town) : ''; // a gift can change the home town's icon while time stands still
  if (cur !== lastSel || focus !== lastFocus || route !== lastRoute || home !== lastHome) { lastSel = cur; lastFocus = focus; lastRoute = route; lastHome = home; dirty = true; } // redraw only: the map stays where the player left it
  if (dirty) { draw(); return; }
  const since = performance.now() - lastDraw;
  if (since < 1000 / MAX_FPS || !S.wagons.some((w) => w.trip || w.loading || (w.jobs && w.jobs.length))) return;
  if (since >= REFRESH_MS || wagonsMoved()) draw();
}
