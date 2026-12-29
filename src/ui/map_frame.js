// map_frame.js: the engraved frame around the map (docs/MAP.md, "The frame"). It lies just outside the map's edge and
// grows far more slowly than the map does. The owner's two drawings: a corner, and a strip of four repeats.
// Around it lies the worn edge of the owner's sheet of paper, the same size at every zoom.
import { ART } from './fmt.js';

const THIN = 18, GROWS = 3; // px wide with the whole map in view, and how many times that at the closest zoom
const ART_H = 108, CELL = 120, CELLS = 4; // the strip: its height, and the length and number of its repeats (a plain scallop, then one with an X under it)
const LAP = 1; // px the frame lies over the map, so that no light shows between them

/** The frame's width in px at a zoom. */
export const frameWidth = (zoom, min, max) => THIN * GROWS ** Math.max(0, Math.min(1, (zoom - min) / (max - min)));

/** The repeats along a side of `len`, for a frame `t` wide: { n, size }. A half repeat, a plain scallop, ends the side, so
 *  that both its corners look alike: n + 0.5 repeats of `size` fill it exactly. */
export function repeats(len, t) {
  const n = Math.max(1, Math.round(len / ((t * CELL) / ART_H) - 0.5));
  return { n, size: len / (n + 0.5) };
}

const SHEET = 627, DEEP = 105, CALM = 120, OFF = 2; // the sheet's picture: px across, how far in its folds reach, the length of the plain piece that repeats, and px from the edge of the farthest view
const CALM_AT = { t: 265, r: 280, b: 280, l: 190 }; // where the plain piece starts on each side, from its left or its top

/** The plain pieces that make a side of the sheet `len` long: { n, size }. They lie back to back, every other one mirrored,
 *  so that each joins the next; an odd number ends as the picture goes on. */
export function plain(len) {
  const room = Math.max(1, len - SHEET + CALM), n = Math.max(1, 2 * Math.round((room / CALM - 1) / 2) + 1);
  return { n, size: room / n };
}

const mercator = ([lon, lat]) => ({ x: (lon + 180) / 360, y: 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI) }); // 0 to 1 across the world
const middle = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));

const worldSize = (w, h, a, b, minZoom) => Math.max(512 * 2 ** minZoom, w / (b.x - a.x), h / (a.y - b.y)); // in px, with the whole map in view

/** The zoom at which the sheet of paper just fills a view `w` by `h`: any farther out, and its end would show. */
export const sheetZoom = (w, h, outer) => { const [a, b] = outer.map(mercator); return Math.log2(worldSize(w, h, a, b, -Infinity) / 512); };

/** The px between the map's edge and the end of the farthest view, on each side, in a view `w` by `h`: { l, t, r, b }.
 *  `zoom`: the view's own. Out past `minZoom` (map_view.js, two roads to choose from) they shrink with the map. */
export function margins(w, h, edge, outer, minZoom, zoom = Infinity) {
  const [a, b] = edge.map(mercator), [oa, ob] = outer.map(mercator), far = Math.min(worldSize(w, h, oa, ob, minZoom), 512 * 2 ** zoom);
  return { l: (a.x - oa.x) * far, t: (b.y - ob.y) * far, r: (ob.x - b.x) * far, b: (oa.y - a.y) * far };
}

/** Keeps the view by the frame: the center [lon, lat] nearest to `center` that shows no more parchment past the map's edge,
 *  in px, than the farthest zoom does, nor the end of the sheet of paper. `edge` and `outer` = [[west, south], [east, north]]: the map's edge, and as far as
 *  the farthest zoom shows. `low` = px at the bottom of the view that a card covers. */
export function holdView(center, zoom, w, h, edge, outer, minZoom, low = 0) {
  const c = mercator(center), [a, b] = edge.map(mercator), [oa, ob] = outer.map(mercator), size = 512 * 2 ** zoom;
  const k = Math.min(1, worldSize(w, h, oa, ob, minZoom) / size), hw = w / 2 / size, hh = h / 2 / size;
  const x = middle(c.x, a.x - (a.x - oa.x) * k + hw, b.x + (ob.x - b.x) * k - hw);
  const y = middle(c.y, b.y - (b.y - ob.y) * k + hh, a.y + (oa.y - a.y) * k + low / size - hh);
  return [x === c.x ? center[0] : x * 360 - 180, y === c.y ? center[1] : (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];
}

/** Draws the paper's worn edge: the corners as they are, and between them the plain piece of each side, repeated. `gap` =
 *  px from the map to the sheet's end (margins); the rest as for drawFrame, which draws over it. */
export function drawPaper(ctx, box, gap, cw, ch, dpr, img, stamp) {
  const m = img(ART.frame.paper);
  if (!m) return;
  const snap = (v) => Math.round(v * dpr) / dpr;
  const l = snap(box.l - gap.l + OFF), t = snap(box.t - gap.t + OFF), r = snap(box.r + gap.r - OFF), b = snap(box.b + gap.b - OFF);
  if (l + DEEP <= 0 && t + DEEP <= 0 && r - DEEP >= cw && b - DEEP >= ch) return; // out of view
  const sheet = stamp(m, SHEET, SHEET), k = sheet.width / SHEET;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, cw, ch); ctx.rect(box.l, box.t, box.r - box.l, box.b - box.t); ctx.clip('evenodd'); // never over the map
  // One side: `from` its start, `len` its length, `deep` where it lies across, `skip` px at each end that another side draws.
  const side = (flat, from, len, deep, inPicture, calm, skip) => {
    if (deep + DEEP < 0 || deep > (flat ? ch : cw)) return;
    const put = (s0, s1, d0, d1, back) => {
      const a = snap(from + d0), z = snap(from + d1);
      if (z <= 0 || a >= (flat ? cw : ch)) return;
      ctx.save();
      if (back) { if (flat) { ctx.translate(a + z, 0); ctx.scale(-1, 1); } else { ctx.translate(0, a + z); ctx.scale(1, -1); } }
      if (flat) ctx.drawImage(sheet, s0 * k, inPicture * k, (s1 - s0) * k, DEEP * k, a, deep, z - a, DEEP);
      else ctx.drawImage(sheet, inPicture * k, s0 * k, DEEP * k, (s1 - s0) * k, deep, a, DEEP, z - a);
      ctx.restore();
    };
    const { n, size } = plain(len), end = calm + CALM, seen = flat ? cw : ch;
    put(skip, calm, skip, calm);
    for (let i = Math.max(0, Math.floor((-from - calm) / size)); i < n && from + calm + i * size < seen; i++) put(calm, end, calm + i * size, calm + (i + 1) * size, i % 2);
    put(end, SHEET - skip, calm + n * size, len - skip);
  };
  side(true, l, r - l, t, 0, CALM_AT.t, 0);
  side(true, l, r - l, b - DEEP, SHEET - DEEP, CALM_AT.b, 0);
  side(false, t, b - t, l, 0, CALM_AT.l, DEEP);
  side(false, t, b - t, r - DEEP, SHEET - DEEP, CALM_AT.r, DEEP);
  ctx.restore();
}

/** Draws the frame. `box` = the map's edge on screen, { l, t, r, b } in px; `img` gives a picture once it has loaded, and
 *  `stamp` a smooth copy of it at one size (map_view.js). */
export function drawFrame(ctx, box, width, cw, ch, dpr, img, stamp) {
  const corner = img(ART.frame.corner), edge = img(ART.frame.edge);
  if (!corner || !edge) return;
  const snap = (v) => Math.round(v * dpr) / dpr, t = snap(width);
  const l = snap(box.l + LAP), r = snap(box.r - LAP), top = snap(box.t + LAP), b = snap(box.b - LAP);
  if (l <= 0 && top <= 0 && r >= cw && b >= ch) return; // only map in view
  const strip = stamp(edge, (t * CELL * CELLS) / ART_H, t), piece = stamp(corner, t, t);
  // Each side as if it were the top one: `x, y` its left end on the map's edge, (ax, ay) along it, (ox, oy) outward.
  const side = (x, y, ax, ay, ox, oy, len, across, along) => {
    if (across + t < 0 || across - t > (ax ? ch : cw)) return;
    const { n, size } = repeats(len, t), w = strip.width / CELLS, seen = ax ? cw : ch;
    ctx.save();
    ctx.transform(ax, ay, -ox, -oy, x + ox * t, y + oy * t);
    for (let i = Math.max(0, Math.floor(-along / size)); i <= n && along + i * size < seen; i++) {
      const part = i === n ? 0.5 : 1, x0 = snap(i * size);
      ctx.drawImage(strip, (i % CELLS) * w, 0, w * part, strip.height, x0, 0, snap((i + part) * size) - x0, t);
    }
    ctx.restore();
  };
  side(l, top, 1, 0, 0, -1, r - l, top, l);
  side(l, b, 1, 0, 0, 1, r - l, b, l);
  side(l, top, 0, 1, -1, 0, b - top, l, top);
  side(r, top, 0, 1, 1, 0, b - top, r, top);
  for (const [x, y, sx, sy] of [[l, top, 1, 1], [r, top, -1, 1], [l, b, 1, -1], [r, b, -1, -1]]) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy); ctx.drawImage(piece, -t, -t, t, t); ctx.restore();
  }
}
