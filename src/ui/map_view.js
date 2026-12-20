import { ART } from './fmt.js';
import { MAP_SIZE } from '../config.js';

const W = MAP_SIZE.w, H = MAP_SIZE.h, MAX_K = 3, OPEN_K = 0.85;
const INK = '#2E2A22', PAPER = '#F0E4C6', LABEL = '700 15px "EB Garamond", Garamond, Georgia, serif';
let api, S, N = 0, wrap, cv, ctx, lastSel = null, lastFocus = null;
let cw = 0, ch = 0, dpr = 1, k = 1, vx = 0, vy = 0, minK = 0.2;
let sel = null, dirty = true, moved = 0, pts = [], byId = new Map();
const ptr = new Map(), imgs = {};

function img(src) {
  if (!imgs[src]) { const i = new Image(); i.onload = () => { i.ok = true; dirty = true; }; i.src = src; imgs[src] = i; }
  return imgs[src].ok ? imgs[src] : null;
}

function clamp() {
  k = Math.min(MAX_K, Math.max(minK, k));
  const mw = W * k, mh = H * k;
  vx = mw <= cw ? (cw - mw) / 2 : Math.min(0, Math.max(cw - mw, vx));
  vy = mh <= ch ? (ch - mh) / 2 : Math.min(0, Math.max(ch - mh, vy));
}

function resize() {
  const r = wrap.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const first = !cw;
  cw = r.width; ch = r.height; dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  minK = Math.max(cw / W, ch / H); // the map always fills the view: zoom out stops when it covers it, then you pan
  if (first || k < minK) k = minK;
  if (first) { // open on the active wagon
    const w = api.activeWagon(), p = w && byId.get(w.trip ? w.trip.to : w.location);
    if (p) { k = Math.max(minK, Math.min(MAX_K, OPEN_K)); vx = cw / 2 - p.x * k; vy = ch / 2 - p.y * k; }
  }
  clamp(); ensureVisible(); dirty = true;
}

// If the picked town is off screen (the panel on a phone takes space), bring it back into view.
function ensureVisible() {
  const id = api && api.townInFocus(); const p = id && byId.get(id);
  if (!p || !cw) return;
  const x = p.x * k + vx, y = p.y * k + vy;
  if (x < 24 || y < 24 || x > cw - 24 || y > ch - 24) { vx = cw / 2 - p.x * k; vy = ch / 2 - p.y * k; clamp(); }
}

export function mount(root, state, a) {
  api = a; S = state; wrap = root;
  root.innerHTML = '<canvas aria-label="Map of the frontier"></canvas>';
  cv = root.querySelector('canvas'); ctx = cv.getContext('2d');
  pts = api.data.towns.map(t => ({ t, ...api.pixelOf(t.id) })).sort((x, y) => y.t.pop - x.t.pop);
  byId = new Map(pts.map(p => [p.t.id, p]));
  new ResizeObserver(resize).observe(root);
  if (document.fonts) document.fonts.load(LABEL).then(() => { dirty = true; }, () => {}); // canvas text does not wait for a web font

  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (ptr.size === 1) moved = 0;
  });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return;
    const nx = e.offsetX, ny = e.offsetY;
    if (ptr.size === 1) {
      vx += nx - p.x; vy += ny - p.y; moved += Math.abs(nx - p.x) + Math.abs(ny - p.y);
    } else {
      const [a1, b1] = [...ptr.values()].map(q => ({ x: q.x, y: q.y }));
      p.x = nx; p.y = ny;
      const [a2, b2] = [...ptr.values()];
      const d0 = Math.hypot(a1.x - b1.x, a1.y - b1.y) || 1, d1 = Math.hypot(a2.x - b2.x, a2.y - b2.y) || 1;
      const m0 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 }, m1 = { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 };
      const wx = (m0.x - vx) / k, wy = (m0.y - vy) / k;
      k = Math.min(MAX_K, Math.max(minK, k * d1 / d0));
      vx = m1.x - wx * k; vy = m1.y - wy * k; moved += 99;
    }
    p.x = nx; p.y = ny; clamp(); dirty = true;
  });
  const end = e => {
    const p = ptr.get(e.pointerId); if (!p) return;
    const wasTap = ptr.size === 1 && moved < 8 && e.type === 'pointerup';
    ptr.delete(e.pointerId);
    if (wasTap) tap(p.x, p.y);
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { // desktop testing
    e.preventDefault();
    const wx = (e.offsetX - vx) / k, wy = (e.offsetY - vy) / k;
    k *= e.deltaY < 0 ? 1.15 : 1 / 1.15; k = Math.min(MAX_K, Math.max(minK, k));
    vx = e.offsetX - wx * k; vy = e.offsetY - wy * k; clamp(); dirty = true;
  }, { passive: false });

}

function tap(x, y) {
  let best = null, bd = 24; // 24 px radius = 48 px tap target
  for (const p of pts) { if (!api.isActive(p.t.id)) continue; const d = Math.hypot(p.x * k + vx - x, p.y * k + vy - y); if (d < bd) { bd = d; best = p; } }
  if (best) { api.selectTown(best.t.id); ensureVisible(); dirty = true; } // the Town panel shows it
  else if (window.matchMedia('(max-width: 699px)').matches) { // phone held upright: the panel covers the map, so a tap on open map puts it away
    api.selectTown(null, false); api.showTab('map'); dirty = true;
  }
}

const pt = id => byId.get(id);

// A town the way an old map prints one: an inked ring with a dot, larger for bigger places and doubled for a hub.
// Boom = gold with rays, bust = grey and struck through, native settlement = a diamond. Returns the mark's radius.
function townMark(x, y, t, st, pop) {
  const tags = t.tags || [], r = pop < 1000 ? 6 : pop < 5000 ? 7 : pop < 15000 ? 8.5 : 10;
  const shape = (s) => {
    ctx.beginPath();
    if (tags.includes('native')) { const d = s * 1.35; ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.closePath(); }
    else ctx.arc(x, y, s, 0, 6.2832);
  };
  ctx.strokeStyle = INK;
  if (st === 'boom') {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * 0.7854, c = Math.cos(a), s = Math.sin(a); ctx.moveTo(x + c * (r + 2), y + s * (r + 2)); ctx.lineTo(x + c * (r + 6), y + s * (r + 6)); }
    ctx.lineWidth = 2; ctx.stroke();
  }
  shape(r + 1.5); ctx.fillStyle = PAPER; ctx.fill(); // a paper edge, so the mark stands out on dark or busy parts of the map
  shape(r); ctx.fillStyle = st === 'boom' ? '#E3AE45' : st === 'bust' ? '#9A958A' : PAPER; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  if (tags.includes('hub')) { shape(r - 3.5); ctx.lineWidth = 1.3; ctx.stroke(); }
  if (st === 'bust') { ctx.beginPath(); ctx.moveTo(x - r * 0.7, y + r * 0.7); ctx.lineTo(x + r * 0.7, y - r * 0.7); ctx.lineWidth = 2; ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(x, y, 2, 0, 6.2832); ctx.fillStyle = INK; ctx.fill(); }
  return r;
}

function draw() {
  sel = api.selectedTown();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#655344'; ctx.fillRect(0, 0, cw, ch);
  ctx.save(); ctx.translate(vx, vy); ctx.scale(k, k);
  const bg = img(ART.map);
  if (bg) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bg, 0, 0, W, H); // a sharper scan of the same sheet can be any size: it is drawn to W x H
  }
  else { // placeholder until map.jpg exists: plains with a one-degree grid
    ctx.fillStyle = '#8A8A3E'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(224,196,142,.35)'; ctx.lineWidth = 1 / k; ctx.beginPath();
    for (let x = 0; x <= W; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 0; y <= H; y += 64) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  }
  const aw = api.activeWagon();
  if (sel && aw && (aw.trip ? aw.trip.to !== sel : pt(aw.location)) && pt(sel)) { // route preview (for a wagon on the road: a reroute from where it is)
    const a = aw.trip ? api.progress(aw.uid, N) : pt(aw.location), b = pt(sel);
    ctx.strokeStyle = '#9B4A38'; ctx.lineWidth = 3 / k; ctx.setLineDash([8 / k, 6 / k]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();

  const minPop = k < 0.6 ? 1500 : 0, taken = [], names = [];
  const home = new Set(S.wagons.filter(w => !w.trip).map(w => w.location));
  ctx.font = LABEL; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const p of pts) {
    if (!api.isActive(p.t.id)) continue; // not founded yet
    const sx = p.x * k + vx, sy = p.y * k + vy;
    if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 40) continue;
    const r0 = townMark(sx, sy, p.t, api.townStatus(p.t.id), api.population(p.t.id));
    if (p.t.id === sel) { ctx.beginPath(); ctx.arc(sx, sy, r0 + 6, 0, 6.2832); ctx.lineWidth = 3; ctx.strokeStyle = '#9B4A38'; ctx.stroke(); }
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
    const ag = api.holdingsAt(p.t.id); // goods or money waiting with your agent: a small gold diamond
    if (ag) {
      ctx.beginPath(); ctx.moveTo(sx - 16, sy - 22); ctx.lineTo(sx - 9, sy - 14); ctx.lineTo(sx - 16, sy - 6); ctx.lineTo(sx - 23, sy - 14); ctx.closePath();
      ctx.fillStyle = ag.cash > 0 ? '#B49A65' : '#E7DDC7'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#393A32'; ctx.stroke();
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
    const r = spots.find(s => !taken.some(o => s.x < o.x + o.w && o.x < s.x + s.w && s.y < o.y + o.h && o.y < s.y + s.h)) || (n.first ? spots[0] : null);
    if (!r) continue;
    taken.push(r);
    ctx.lineWidth = 5; ctx.strokeStyle = PAPER; ctx.strokeText(name, r.x + w / 2, r.y + 9);
    ctx.fillStyle = INK; ctx.fillText(name, r.x + w / 2, r.y + 9);
  }

  for (const wg of S.wagons) {
    let x, y, ang = 0;
    if (wg.trip) {
      const pr = api.progress(wg.uid, N), a = wg.trip.origin || pt(wg.trip.from), b = pt(wg.trip.to);
      x = pr.x * k + vx; y = pr.y * k + vy; ang = Math.atan2(b.y - a.y, b.x - a.x); // the wagon art faces right (+x), so this points the oxen at the destination
    } else { const p = pt(wg.location); x = p.x * k + vx + 24; y = p.y * k + vy + 12; } // beside the town's mark, not on it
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
}

// Redraws only when something changed or a wagon is moving (D11).
export function update(state, now) {
  S = state; N = now;
  if (!wrap || !wrap.offsetWidth || !cw) return;
  const cur = api.selectedTown();
  const focus = api.townInFocus();
  if (cur !== lastSel || focus !== lastFocus) { lastSel = cur; lastFocus = focus; dirty = true; ensureVisible(); }
  if (dirty || S.wagons.some(w => w.trip)) { draw(); dirty = false; }
}
