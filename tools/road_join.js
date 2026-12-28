// tools/road_join.js: pure. When drawn roads count as joined, for tools/route_editor.html (and for whatever later turns
// the drawn roads into the game's). No DOM, no files.
//
// Rules:
// - Two roads join where they cross, or where an end of one comes within JOIN_KM of the other.
// - A road serves a town if it passes within TOWN_KM. A town with no road that close is served by the nearest one within
//   FAR_TOWN_KM (Evanston, Baker City and Virginia City NV sit 8 to 11 km from their trail).
// - A road end that meets neither a road nor a town is loose.
//
// A road is { n, from, to, pts: [[lon, lat], ...] }: its number, first and last open year, and its line.

export const JOIN_KM = 1, TOWN_KM = 4, FAR_TOWN_KM = 12;
const KY = 110.574, kx = (lat) => 111.32 * Math.cos(lat * Math.PI / 180);
export const kmBetween = (a, b) => Math.hypot((b[0] - a[0]) * kx((a[1] + b[1]) / 2), (b[1] - a[1]) * KY);
export const lengthKm = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += kmBetween(pts[i - 1], pts[i]); return s; };

/** The point of a line nearest to p: { km, i, t, pt }, on the piece from point i to i + 1, a share t along it. */
export function nearestOn(pts, p) {
  const X = kx(p[1]); let best = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = (bx - ax) * X, dy = (by - ay) * KY, px = (p[0] - ax) * X, py = (p[1] - ay) * KY, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0, km = Math.hypot(px - t * dx, py - t * dy);
    if (!best || km < best.km) best = { km, i, t, pt: [ax + (bx - ax) * t, ay + (by - ay) * t] };
  }
  return best;
}

export const PIECE_KM = 2; // the shortest piece a road can be broken into
/** A line broken in two at a place on it (as nearestOn gives it): [first, second], sharing that point, or null too near an end. */
export function breakLine(pts, { i, pt }) {
  const same = (a, b) => a[0] === b[0] && a[1] === b[1], first = pts.slice(0, i + 1), second = pts.slice(i + 1);
  if (!same(first.at(-1), pt)) first.push([...pt]); if (!second.length || !same(second[0], pt)) second.unshift([...pt]);
  return lengthKm(first) < PIECE_KM || lengthKm(second) < PIECE_KM ? null : [first, second];
}

const boxOf = (pts, padKm) => { let w = 180, s = 90, e = -180, n = -90; for (const [x, y] of pts) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; } const px = padKm / kx(Math.max(Math.abs(s), Math.abs(n))), py = padKm / KY; return [w - px, s - py, e + px, n + py]; };
const inBox = (b, p) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const meet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** Which roads meet, and which ends are loose: { pairs: [[index, index, [lon, lat]]], loose: [{ road, end, pt }], served: Map town id -> [road index] }. */
export function joins(roads, towns) {
  const box = roads.map((r) => boxOf(r.pts, JOIN_KM)), pairs = [], joined = roads.map(() => [false, false]);
  for (let a = 0; a < roads.length; a++) for (let b = a + 1; b < roads.length; b++) {
    if (!meet(box[a], box[b])) continue;
    const A = roads[a].pts, B = roads[b].pts;
    for (const [i, j, L, M] of [[a, b, A, B], [b, a, B, A]]) [L[0], L.at(-1)].forEach((p, end) => {
      if (!inBox(box[j], p)) return;
      const q = nearestOn(M, p); if (q.km > JOIN_KM) return;
      pairs.push([i, j, q.pt]); joined[i][end] = true;
    });
    for (let i = 0; i + 1 < A.length; i++) { // crossings
      const [ax, ay] = A[i], [bx, by] = A[i + 1], seg = [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
      if (!meet(seg, box[b])) continue;
      for (let j = 0; j + 1 < B.length; j++) {
        const [cx, cy] = B[j], [dx, dy] = B[j + 1];
        if (Math.max(cx, dx) < seg[0] || Math.min(cx, dx) > seg[2] || Math.max(cy, dy) < seg[1] || Math.min(cy, dy) > seg[3]) continue;
        const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy, den = rx * sy - ry * sx; if (Math.abs(den) < 1e-14) continue;
        const t = ((cx - ax) * sy - (cy - ay) * sx) / den, u = ((cx - ax) * ry - (cy - ay) * rx) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) pairs.push([a, b, [ax + t * rx, ay + t * ry]]);
      }
    }
  }
  const served = new Map();
  for (const [id, town] of Object.entries(towns)) {
    const near = [];
    roads.forEach((r, i) => { if (!inBox(boxOf(r.pts, FAR_TOWN_KM), town.lonlat)) return; const q = nearestOn(r.pts, town.lonlat); if (q.km <= FAR_TOWN_KM) near.push([q.km, i]); });
    near.sort((x, y) => x[0] - y[0]);
    const list = near.filter(([km]) => km <= Math.max(TOWN_KM, near[0][0] + 0.2)).map(([, i]) => i);
    served.set(id, list);
    for (const i of list) [roads[i].pts[0], roads[i].pts.at(-1)].forEach((p, end) => { if (kmBetween(p, town.lonlat) <= (near[0][0] > TOWN_KM ? FAR_TOWN_KM : TOWN_KM)) joined[i][end] = true; });
  }
  const loose = [];
  roads.forEach((r, i) => [r.pts[0], r.pts.at(-1)].forEach((pt, end) => { if (!joined[i][end] && !(end === 1 && kmBetween(pt, r.pts[0]) < JOIN_KM)) loose.push({ road: i, end, pt }); }));
  return { pairs, loose, served };
}

/** For each year, the towns on the largest connected network: Map year -> Set of town ids. */
export function networks(roads, towns, found, years) {
  const ids = Object.keys(towns), R = roads.length, out = new Map();
  for (const y of years) {
    const up = Array.from({ length: R + ids.length }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const open = roads.map((r) => r.from <= y && y <= r.to);
    for (const [a, b] of found.pairs) if (open[a] && open[b]) up[top(a)] = top(b);
    ids.forEach((id, k) => { if (!(towns[id].founded > y)) for (const i of found.served.get(id)) if (open[i]) up[top(R + k)] = top(i); });
    const groups = new Map();
    ids.forEach((id, k) => { if (towns[id].founded > y) return; const g = top(R + k); (groups.get(g) || groups.set(g, []).get(g)).push(id); });
    out.set(y, new Set([...groups.values()].sort((a, b) => b.length - a.length)[0] || []));
  }
  return out;
}

/** Why town `id` is off the main network in year y: the roads, closed that year, on the shortest way back to it (indexes, from
 *  the town outward). Null if no drawn road leads back in any year. `main` is that year's set from networks(). */
export function wayBack(roads, towns, found, id, y, main) {
  const next = new Map(), link = (a, b) => { (next.get(a) || next.set(a, []).get(a)).push(b); (next.get(b) || next.set(b, []).get(b)).push(a); };
  for (const [a, b] of found.pairs) link(a, b);
  for (const [t, list] of found.served) if (!(towns[t].founded > y)) for (const i of list) link(t, i);
  const shut = (v) => typeof v === 'number' && !(roads[v].from <= y && y <= roads[v].to), cost = new Map([[id, 0]]), from = new Map(), done = new Set(), queue = [id];
  while (queue.length) {
    let m = 0; for (let i = 1; i < queue.length; i++) if (cost.get(queue[i]) < cost.get(queue[m])) m = i;
    const v = queue.splice(m, 1)[0]; if (done.has(v)) continue; done.add(v);
    if (main.has(v)) { const way = []; for (let w = v; w !== undefined; w = from.get(w)) if (shut(w)) way.unshift(w); return way; }
    for (const w of next.get(v) || []) { const c = cost.get(v) + (shut(w) ? 1 + lengthKm(roads[w].pts) : 0); if (c < (cost.get(w) ?? Infinity)) { cost.set(w, c); from.set(w, v); queue.push(w); } }
  }
  return null;
}
