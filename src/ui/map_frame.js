// map_frame.js: the engraved frame around the map (docs/MAP.md, "The frame"). It lies just outside the map's edge and
// grows far more slowly than the map does. The owner's two drawings: a corner, and a strip of four repeats.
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

const mercator = ([lon, lat]) => ({ x: (lon + 180) / 360, y: 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI) }); // 0 to 1 across the world
const middle = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));

/** Keeps the view by the frame: the center [lon, lat] nearest to `center` that shows no more parchment past the map's edge,
 *  in px, than the farthest zoom does. `edge` and `outer` = [[west, south], [east, north]]: the map's edge, and as far as
 *  the farthest zoom shows. `low` = px at the bottom of the view that a card covers. */
export function holdView(center, zoom, w, h, edge, outer, minZoom, low = 0) {
  const c = mercator(center), [a, b] = edge.map(mercator), [oa, ob] = outer.map(mercator), size = 512 * 2 ** zoom;
  const far = Math.max(512 * 2 ** minZoom, w / (ob.x - oa.x), h / (oa.y - ob.y)); // the world's size in px with the whole map in view
  if (size <= far) return center;
  const k = far / size, hw = w / 2 / size, hh = h / 2 / size;
  const x = middle(c.x, a.x - (a.x - oa.x) * k + hw, b.x + (ob.x - b.x) * k - hw);
  const y = middle(c.y, b.y - (b.y - ob.y) * k + hh, a.y + (oa.y - a.y) * k + low / size - hh);
  return [x === c.x ? center[0] : x * 360 - 180, y === c.y ? center[1] : (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];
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
