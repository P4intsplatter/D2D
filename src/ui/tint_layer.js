// tint_layer.js: the bands of colour just inside each territory's border (borders.js), as a layer of the map of our own.
// MapLibre can only draw a line moved to one side, and such lines overlap wherever they turn or meet. Here a band is all of
// the territory that lies within so many px of its border: the stencil keeps it inside the territory's own shape and lets
// no pixel be painted twice, so the bands meet in clean corners like the edges of polygons. (docs/MAP.md, "Tinted borders")

const FROM_ZOOM = 4, TO_ZOOM = 9; // the shapes are simplified once for each whole zoom, by at most ROUGH px at the next one
const ROUGH = 0.35;
const POINTED = 4; // a corner is pointed if both its sides are this many times as long as the band is wide; else (rivers) round
const SHARPEST = 2; // and if its point reaches no farther than this many widths
const OPACITY = 0.5;

/** The band's width in px at a zoom. */
export function bandWidth(zoom) {
  const stops = [[4, 3.4], [6, 5.5], [10, 10]];
  if (zoom <= 4) return 3.4;
  for (let i = 1; i < stops.length; i++) { const [z0, w0] = stops[i - 1], [z1, w1] = stops[i]; if (zoom <= z1) return w0 + ((w1 - w0) * (zoom - z0)) / (z1 - z0); }
  return 10;
}

const mercator = ([lon, lat]) => [(lon + 180) / 360, 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)]; // 0 to 1, y downward

function toSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
  const f = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - a[0] - f * dx, p[1] - a[1] - f * dy);
}
function simplify(pts, off) { // Douglas-Peucker
  const keep = new Uint8Array(pts.length), todo = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (todo.length) {
    const [s, e] = todo.pop(); let far = off, at = 0;
    for (let i = s + 1; i < e; i++) { const d = toSegment(pts[i], pts[s], pts[e]); if (d > far) { far = d; at = i; } }
    if (at) { keep[at] = 1; todo.push([s, at], [at, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** One territory for one whole zoom. `runs` = its outline, clockwise: [{ pts: [lon, lat]..., real }], `real` false where no
 *  border is drawn. Gives { ring: x, y of both ends of each side; band: for each real side both its ends, the end of the
 *  next, and the corner between them (0 none, 1 round, 2 pointed); box: [w, n, e, s] }, all from 0 to 1 across the world. */
export function shapeAt(runs, zoom) {
  const world = 512 * 2 ** zoom, sides = [], ring = [], band = [];
  for (const r of runs) {
    const pts = simplify(r.pts.map(mercator), ROUGH / (2 * world));
    for (let i = 1; i < pts.length; i++) if (pts[i][0] !== pts[i - 1][0] || pts[i][1] !== pts[i - 1][1]) sides.push({ a: pts[i - 1], b: pts[i], real: r.real });
  }
  sides.forEach((s, i) => { s.a = sides[(i || sides.length) - 1].b; }); // the atlas's line ends meet to a metre or so: here exactly, so that no crack is left
  const box = [1, 1, 0, 0], long = (POINTED * bandWidth(zoom)) / world;
  sides.forEach(({ a, b, real }, i) => {
    ring.push(...a, ...b);
    if (!real) return;
    for (const [x, y] of [a, b]) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    const next = sides[(i + 1) % sides.length], c = next.b;
    const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    const cos = (u[0] * v[0] + u[1] * v[1]) / (lu * lv), left = u[0] * v[1] - u[1] * v[0] < 0; // the land lies on the right: only a left turn leaves a gap to fill
    const pointed = left && lu > long && lv > long && 2 / (1 + cos) <= SHARPEST ** 2;
    band.push(...a, ...b, ...c, !next.real ? 0 : pointed ? 2 : 1);
  });
  return { ring: new Float32Array(ring), band: new Float32Array(band), box };
}

const HEAD = '#version 300 es\nprecision highp float;\n';
const RING_VS = `${HEAD}uniform mat4 m; uniform vec2 o; in vec2 a; in vec2 b;
void main() { gl_Position = m * vec4(gl_VertexID == 0 ? o : gl_VertexID == 1 ? a : b, 0., 1.); }`;
const RING_FS = `${HEAD}out vec4 c; void main() { c = vec4(0.); }`;
// 18 points to a side: its strip, the round corner at its end, the pointed one. v = how far from the border, in px: the
// length of v.xy, or in a pointed corner the larger of the two.
const BAND_VS = `${HEAD}uniform mat4 m; uniform vec2 px; uniform float r; in vec2 a; in vec2 b; in vec2 c; in float k; out vec3 v;
const vec2 Q[6] = vec2[6](vec2(0., 0.), vec2(1., 0.), vec2(1., 1.), vec2(0., 0.), vec2(1., 1.), vec2(0., 1.));
void main() {
  int i = gl_VertexID % 6, part = gl_VertexID / 6; vec2 d = normalize(b - a), n = vec2(-d.y, d.x), at = b, off = vec2(0.); v = vec3(0.);
  if (part == 0) { float y = Q[i].y > 0. ? r : -1.; at = Q[i].x > 0. ? b : a; off = n * y; v.x = y; }
  else if (part == 1) { if (k > .5) off = (Q[i] * 2. - 1.) * r; v.xy = off; }
  else if (k > 1.5) {
    vec2 e = normalize(c - b), n2 = vec2(-e.y, e.x), tip = (n + n2) / (1. + dot(n, n2));
    off = (i == 0 || i == 3 ? vec2(0.) : i == 1 ? n : i == 5 ? n2 : tip) * r; v = vec3(dot(off, n), dot(off, n2), 1.);
  }
  gl_Position = m * vec4(at, 0., 1.); gl_Position.xy += off * px * gl_Position.w;
}`;
// First all that is wholly in the band (soft = 0), then its inner rim, one pixel of the screen wide and half clear.
const BAND_FS = `${HEAD}uniform vec4 color; uniform float r, dot1, soft; in vec3 v; out vec4 c;
void main() { float d = v.z > .5 ? max(v.x, v.y) : length(v.xy), f = (r - d) / dot1; if (f <= 0. || (soft < .5 && f < 1.)) discard; c = color * min(f, 1.); }`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Border tints: ${gl.getProgramInfoLog(p)}`);
  const at = {}; for (const n of ['m', 'o', 'px', 'r', 'color', 'dot1', 'soft']) at[n] = gl.getUniformLocation(p, n);
  return { p, at };
}
function buffer(gl, prog, data, parts) { // parts: [name, how many numbers]
  const vao = gl.createVertexArray(), buf = gl.createBuffer(), stride = 4 * parts.reduce((s, [, n]) => s + n, 0);
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  let at = 0;
  for (const [name, n] of parts) {
    const l = gl.getAttribLocation(prog.p, name);
    gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride, at); gl.vertexAttribDivisor(l, 1); at += 4 * n;
  }
  gl.bindVertexArray(null);
  return { vao, buf, n: (data.length * 4) / stride };
}
const rgba = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) * OPACITY).concat(OPACITY);

/** The layer, for map.addLayer. `set(tints)` gives it the territories of a day: [{ color, runs }] (borders.js). */
export function tintLayer(id) {
  let map = null, tints = [], built = new Map(), ringProg = null, bandProg = null; // built: whole zoom -> the shapes on the graphics card
  const drop = (gl) => { for (const list of built.values()) for (const s of list) for (const b of [s.ring, s.band]) { gl.deleteVertexArray(b.vao); gl.deleteBuffer(b.buf); } built = new Map(); };
  const shapes = (gl, z) => {
    if (!built.has(z)) {
      built.set(z, tints.map((t) => {
        const s = shapeAt(t.runs, z);
        return { color: rgba(t.color), box: s.box, from: s.ring.slice(0, 2), ring: buffer(gl, ringProg, s.ring, [['a', 2], ['b', 2]]), band: buffer(gl, bandProg, s.band, [['a', 2], ['b', 2], ['c', 2], ['k', 1]]) };
      }));
    }
    return built.get(z);
  };
  let stale = false;
  return {
    id, type: 'custom', renderingMode: '2d',
    onAdd(m) { map = m; },
    set(list) { tints = list; stale = true; if (map) map.triggerRepaint(); },
    render(gl, args) {
      if (!gl.createVertexArray) return; // WebGL 1: the thin lines alone
      if (!ringProg || !gl.isProgram(ringProg.p)) { ringProg = program(gl, RING_VS, RING_FS); bandProg = program(gl, BAND_VS, BAND_FS); built = new Map(); } // the first time, or the phone took the graphics card back
      if (stale) { drop(gl); stale = false; }
      const zoom = map.getZoom(), ratio = map.getPixelRatio(), m = args.defaultProjectionData.mainMatrix, b = map.getBounds();
      const [w, n] = mercator([b.getWest(), b.getNorth()]), [e, s] = mercator([b.getEast(), b.getSouth()]);
      const { p, at } = bandProg;
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.enable(gl.STENCIL_TEST); gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearStencil(0);
      gl.useProgram(ringProg.p); gl.uniformMatrix4fv(ringProg.at.m, false, m);
      gl.useProgram(p); gl.uniformMatrix4fv(at.m, false, m);
      gl.uniform2f(at.px, (2 * ratio) / gl.drawingBufferWidth, (-2 * ratio) / gl.drawingBufferHeight);
      gl.uniform1f(at.r, bandWidth(zoom) + 0.5 / ratio); gl.uniform1f(at.dot1, 1 / ratio);
      for (const t of shapes(gl, Math.max(FROM_ZOOM, Math.min(TO_ZOOM, Math.floor(zoom))))) {
        if (t.box[0] > e || t.box[2] < w || t.box[1] > s || t.box[3] < n) continue;
        gl.stencilMask(255); gl.clear(gl.STENCIL_BUFFER_BIT);
        // its shape: a fan of triangles from one point, each turning the first bit over, leaves it set inside
        gl.useProgram(ringProg.p); gl.uniform2fv(ringProg.at.o, t.from); gl.colorMask(false, false, false, false);
        gl.stencilMask(1); gl.stencilFunc(gl.ALWAYS, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT);
        gl.bindVertexArray(t.ring.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, t.ring.n);
        // its band: only where that bit is set and the second, "painted", is not
        gl.useProgram(p); gl.uniform4fv(at.color, t.color); gl.colorMask(true, true, true, true);
        gl.stencilMask(2); gl.stencilFunc(gl.EQUAL, 1, 3);
        gl.bindVertexArray(t.band.vao);
        for (const soft of [0, 1]) { gl.uniform1f(at.soft, soft); gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, t.band.n); }
      }
      gl.bindVertexArray(null); gl.stencilMask(255); gl.clear(gl.STENCIL_BUFFER_BIT);
      map.painter.currentStencilSource = undefined; map.painter.nextStencilID = 1; // MapLibre's own stencil is gone: have it made again (internal: vendor/ is pinned)
    },
  };
}
