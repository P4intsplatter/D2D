// tools/routes_draft.mjs: thins tools/roads_old.json to one line per trail, as a draft for the owner to judge in
// tools/routes_draft.html. Not part of the game or its build: it reads the repo and writes only the file named.
//   node tools/routes_draft.mjs 10 tools/routes_draft.geojson     (10 = roads within 10 km on the same course are one road)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + path.sep;
const rd = (p) => JSON.parse(fs.readFileSync(R + p, 'utf8'));
const D = Number(process.argv[2] || 8), OUT = process.argv[3];
const roads = rd('tools/roads_old.json'), T = rd('data/towns.json'), passes = rd('data/road_passes.json').passes;
const gameTowns = (Array.isArray(T) ? T : T.towns || Object.values(T)).map((t) => t.id).filter(Boolean);
const routes = rd('map/data/routes.geojson').features;
const RANK = { oregon: 0, santa_fe: 1, california: 2, butterfield: 3, camino_real: 4, 'connectivity-corridors': 5, 'gameplay-trails': 6, cattle: 7 };
const YEARS = [1860, 1862, 1865, 1870, 1875, 1880, 1885, 1890];
const kx = (lat) => 111.32 * Math.cos(lat * Math.PI / 180), KY = 110.574;
const dist = (a, b) => Math.hypot((a[0] - b[0]) * kx((a[1] + b[1]) / 2), (a[1] - b[1]) * KY);

// ---- graph: map nodes 0..N-1, towns after them; access links are edges too ----
const N = roads.nodes.length, townIds = Object.keys(roads.places), tix = new Map(townIds.map((id, i) => [id, N + i]));
const TOP = N + townIds.length, extra = [];
const coord = (v) => (v < N ? roads.nodes[v] : v < TOP ? roads.places[townIds[v - N]].lonlat : extra[v - TOP]);
const INVENTED = new Set(['connectivity-corridors', 'gameplay-trails']);
const E = [];
roads.edges.forEach((e, i) => { const s = roads.shapes[i], line = []; for (let k = 0; k < s.length; k += 2) line.push([s[k], s[k + 1]]); E.push({ u: e[0], v: e[1], y0: e[2], y1: e[3], km: e[4], fid: e[5], src: e[6], key: e[7], mode: e[8], line, orig: i, ferry: Boolean(roads.crossings[i]) }); });
for (const [t, n, y0, y1, km] of roads.access) E.push({ u: tix.get(t), v: n, y0, y1, km, src: 'access', key: t, mode: 'access', line: [coord(tix.get(t)), coord(n)], orig: -1, access: true });
function dotsFor(e) { // points about every km, for corridor tests
  e.dots = []; for (let i = 0; i + 1 < e.line.length; i++) { const L = dist(e.line[i], e.line[i + 1]), n = Math.max(1, Math.ceil(L)); for (let j = 0; j < n; j++) e.dots.push([e.line[i][0] + (e.line[i + 1][0] - e.line[i][0]) * j / n, e.line[i][1] + (e.line[i + 1][1] - e.line[i][1]) * j / n]); } e.dots.push(e.line.at(-1));
}
E.forEach((e) => { e.origs = e.orig; dotsFor(e); });
const alive = new Set(E.map((_, i) => i));
const inc = Array.from({ length: N + townIds.length }, () => new Set()); E.forEach((e, i) => { inc[e.u].add(i); inc[e.v].add(i); });
const kill = (i) => { alive.delete(i); inc[E[i].u].delete(i); inc[E[i].v].delete(i); };
const other = (i, v) => (E[i].u === v ? E[i].v : E[i].u);
const isTown = (v) => v >= N && v < TOP;

function heap() { const a = []; return { get size() { return a.length; }, push(c, v) { a.push([c, v]); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }, pop() { const t = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return t; } }; }
/** Dijkstra over live edges that pass ok(i). Returns { dist, prev }. */
function dijkstra(src, ok, goal = -1, limit = Infinity) {
  const d = new Map([[src, 0]]), prev = new Map(), done = new Set(), h = heap(); h.push(0, src);
  while (h.size) { const [c, v] = h.pop(); if (done.has(v)) continue; done.add(v); if (v === goal || c > limit) break; for (const i of inc[v]) { if (!ok(i)) continue; const w = other(i, v), nd = c + E[i].km; if (nd < (d.get(w) ?? Infinity) - 1e-9) { d.set(w, nd); prev.set(w, [v, i]); h.push(nd, w); } } }
  return { d, prev };
}
function matrix() { // town-to-town km per year, and how many town pairs use each edge
  const m = {}, use = new Map();
  for (const y of YEARS) { const ok = (i) => E[i].y0 <= y && y < E[i].y1; for (const s of gameTowns) { const { d, prev } = dijkstra(tix.get(s), ok); for (const t of gameTowns) { if (t <= s) continue; const g = tix.get(t); m[`${y}|${s}|${t}`] = d.has(g) ? d.get(g) : null; let v = g; while (prev.has(v)) { const [p, i] = prev.get(v); use.set(i, (use.get(i) || 0) + 1); v = p; } } } }
  return { m, use };
}
const gridOf = (dots, r) => { const g = new Map(), cy = r / KY, cx = r / kx(Math.max(...dots.map((p) => Math.abs(p[1])))); for (const p of dots) { const k = Math.floor(p[0] / cx) + ':' + Math.floor(p[1] / cy); (g.get(k) || g.set(k, []).get(k)).push(p); } return (p) => { const X = Math.floor(p[0] / cx), Y = Math.floor(p[1] / cy); for (let x = X - 1; x <= X + 1; x++) for (let y = Y - 1; y <= Y + 1; y++) for (const q of g.get(x + ':' + y) || []) if (dist(p, q) <= r) return true; return false; }; };

const before = matrix(), kmLive = () => Math.round([...alive].reduce((s, i) => s + (E[i].access ? 0 : E[i].km), 0));
const log = { doubled: 0, spurs: 0, spurKm: 0, islands: 0, islandKm: 0, chains: 0, chainKm: 0 };
const protect = new Set(E.flatMap((e, i) => (e.ferry ? [i] : [])));

const winter0 = (() => { const shut = new Set(passes.flatMap((p) => p.edges.map((e) => e.i))), m = {}; for (const y of [1862, 1875, 1885]) { const ok = (i) => E[i].y0 <= y && y < E[i].y1 && !shut.has(E[i].orig); for (const s of gameTowns) { const { d } = dijkstra(tix.get(s), ok); for (const t of gameTowns) if (t > s) m[`${y}|${s}|${t}`] = d.has(tix.get(t)); } } return m; })();
// 1. the same road drawn twice: same two ends, never 1 km apart, open at least as long
{ const by = new Map(); for (const i of alive) { const e = E[i]; if (e.access) continue; const k = [e.u, e.v].sort((a, b) => a - b).join('-'); (by.get(k) || by.set(k, []).get(k)).push(i); }
  for (const l of by.values()) { if (l.length < 2) continue; l.sort((a, b) => RANK[E[a].src] - RANK[E[b].src] || a - b); for (let q = l.length - 1; q > 0; q--) for (let p = 0; p < q; p++) { const a = E[l[p]], b = E[l[q]]; if (alive.has(l[p]) && a.y0 <= b.y0 && a.y1 >= b.y1 && b.dots.every(gridOf(a.dots, 1)) && !protect.has(l[q])) { kill(l[q]); log.doubled++; break; } } } }

// 2. pieces no wagon can reach from any town
function islands() { const seen = new Set(); for (const id of townIds) { const st = [tix.get(id)]; while (st.length) { const v = st.pop(); if (seen.has(v)) continue; seen.add(v); for (const i of inc[v]) st.push(other(i, v)); } } for (const i of [...alive]) if (!seen.has(E[i].u)) { log.islands++; log.islandKm += E[i].km; kill(i); } }
function spurs() { let again = true; while (again) { again = false; for (const i of [...alive]) { const e = E[i]; if (e.access && !isTown(e.u)) continue; for (const v of [e.u, e.v]) if (!isTown(v) && inc[v].size === 1 && alive.has(i)) { log.spurs++; log.spurKm += e.km; kill(i); again = true; } } } }
islands(); spurs();

/** Chains: runs of live edges between towns, forks and places where the years change. */
function chains() {
  const stop = (v) => { if (isTown(v) || inc[v].size !== 2) return true; const [a, b] = [...inc[v]]; return E[a].y0 !== E[b].y0 || E[a].y1 !== E[b].y1 || E[a].access !== E[b].access; };
  const seen = new Set(), out = [];
  const walk = (v0, i0) => { const es = [i0]; seen.add(i0); let v = other(i0, v0); while (!stop(v) && v !== v0) { const n = [...inc[v]].find((i) => !seen.has(i)); if (n === undefined) break; es.push(n); seen.add(n); v = other(n, v); } return { es, a: v0, b: v }; };
  for (let v = 0; v < inc.length; v++) if (inc[v].size && stop(v)) for (const i of inc[v]) if (!seen.has(i)) out.push(walk(v, i));
  for (const i of alive) if (!seen.has(i)) out.push(walk(E[i].u, i));
  return out;
}

// 3. drop a chain when another road keeps to the same ground between its ends
const PASS = new Set(passes.flatMap((p) => p.edges.map((e) => e.i)));
const kindOK = (c, i) => { const s = E[i]; if (s.access || s.src === 'link') return true; if (s.mode !== c.mode) return false; return c.invented || !INVENTED.has(s.src); }; // cattle trails and wagon roads stay apart; an invented road never replaces a documented one
function thin() {
  for (let round = 0; round < 40; round++) {
    const { use } = matrix(); let dropped = 0;
    const list = chains().map((c) => { const real = c.es.filter((i) => E[i].src !== 'link'), f = E[real[0] ?? c.es[0]]; return { ...c, link: !real.length, mode: f.mode, invented: real.length > 0 && real.every((i) => INVENTED.has(E[i].src)), km: c.es.reduce((s, i) => s + E[i].km, 0), use: Math.max(...c.es.map((i) => use.get(i) || 0)), rank: Math.max(...c.es.map((i) => RANK[E[i].src] ?? 0)) }; })
      .filter((c) => !c.es.some((i) => E[i].access || protect.has(i)))
      .sort((x, y) => y.invented - x.invented || x.use - y.use || y.rank - x.rank || y.km - x.km);
    for (const c of list) {
      if (!c.es.every((i) => alive.has(i))) continue;
      const own = new Set(c.es), y0 = Math.max(...c.es.map((i) => E[i].y0)), y1 = Math.min(...c.es.map((i) => E[i].y1)), dots = c.es.flatMap((i) => E[i].dots), W = c.use ? D : Math.max(D, 16), near = gridOf(dots, W), onPass = c.es.some((i) => PASS.has(E[i].orig)); // a side loop on no shortest trip may be a little wider
      if (c.a === c.b) { const g = gridOf([coord(c.a)], W); if (dots.every(g)) { c.es.forEach(kill); log.chains++; log.chainKm += c.km; dropped++; } continue; }
      const cache = new Map(), ok = (i) => { const e = E[i]; if (own.has(i) || !(c.link || kindOK(c, i)) || (!onPass && PASS.has(e.orig))) return false; if ((e.y0 > y0 || e.y1 < y1) && !(c.invented && !INVENTED.has(e.src) && !e.access)) return false; if (!cache.has(i)) cache.set(i, e.dots.every(near)); return cache.get(i); };
      const maxKm = c.link ? c.km + 14 : c.use ? c.km * 1.12 + 5 : c.km * 1.5 + 2 * D;
      const { d, prev } = dijkstra(c.a, ok, c.b, maxKm);
      if (!(d.get(c.b) <= maxKm)) continue;
      const alt = [], path = []; let v = c.b; while (prev.has(v)) { const [p, i] = prev.get(v); alt.push(...E[i].dots); path.push(i); v = p; }
      if (!dots.every(gridOf(alt, W))) continue;
      for (const i of path) { const e = E[i]; if (e.y0 > y0 || e.y1 < y1) { e.was ??= [e.y0, e.y1]; e.y0 = Math.min(e.y0, y0); e.y1 = Math.max(e.y1, y1); log.extended = (log.extended || 0) + e.km; } } // the invented road now runs on the documented line
      c.es.forEach(kill); log.chains++; log.chainKm += c.km; dropped++;
    }
    spurs(); islands();
    if (!dropped) break;
  }
}
thin();

// 4. strands that share ground for only part of their length: join them where the shared part starts and ends, thin again
const LINK = 5; let links = 0;
function cut(i, k) { // split edge i at its dot k; returns the vertex there
  const e = E[i], at = e.dots[k]; if (!alive.has(i)) return null;
  const cum = [0]; for (let j = 1; j < e.dots.length; j++) cum.push(cum[j - 1] + dist(e.dots[j - 1], e.dots[j]));
  if (cum[k] < 0.7) return e.u; if (cum.at(-1) - cum[k] < 0.7) return e.v;
  const v = TOP + extra.length; extra.push([...at]); inc.push(new Set());
  const line = [], line2 = [at]; let pos = 0, done = false; // split the shape at that point
  for (let j = 0; j < e.line.length; j++) { if (j) { pos += Math.max(1, Math.ceil(dist(e.line[j - 1], e.line[j]))); } if (pos < k) line.push(e.line[j]); else if (pos > k) line2.push(e.line[j]); }
  line.push(at); const share = cum[k] / cum.at(-1);
  const mk = (u, w, l, km) => { const n = { ...e, u, v: w, line: l, km }; dotsFor(n); E.push(n); alive.add(E.length - 1); inc[u].add(E.length - 1); inc[w].add(E.length - 1); };
  kill(i); mk(e.u, v, line, e.km * share); mk(v, e.v, line2, e.km * (1 - share)); return v;
}
const vertexAt = (p) => { // the live edge nearest p within 0.6 km, cut there (edges may have been cut since)
  let b = null; for (const i of alive) { const e = E[i]; if (e.access || e.ferry || e.src === 'link' || e.mode !== p.mode) continue; const m = e.dots[0]; if (Math.abs(m[1] - p.at[1]) > 6) continue; e.dots.forEach((q, k) => { if (Math.abs(q[1] - p.at[1]) > 0.01) return; const d = dist(q, p.at); if (d < 0.6 && (!b || d < b.d)) b = { d, i, k }; }); }
  return b && cut(b.i, b.k); };
function join() {
  const want = [], cs = chains().filter((c) => !c.es.some((i) => E[i].access || E[i].ferry)).map((c, n) => { let v = c.a; const dots = []; for (const i of c.es) { const e = E[i], l = e.u === v ? e.dots : [...e.dots].reverse(); dots.push(...l); v = other(i, v); } return { n, dots, mode: E[c.es[0]].mode, y0: E[c.es[0]].y0, y1: E[c.es[0]].y1 }; });
  const g = new Map(), C = 0.08, key = (p) => Math.floor(p[0] / C) + ':' + Math.floor(p[1] / C);
  for (const c of cs) c.dots.forEach((p) => { const k = key(p); (g.get(k) || g.set(k, []).get(k)).push([p, c.n]); });
  for (const c of cs) { const by = new Map();
    c.dots.forEach((p, k) => { const X = Math.floor(p[0] / C), Y = Math.floor(p[1] / C), best = new Map(); for (let x = X - 1; x <= X + 1; x++) for (let y = Y - 1; y <= Y + 1; y++) for (const [q, n] of g.get(x + ':' + y) || []) { if (n === c.n || cs[n].mode !== c.mode) continue; const d = dist(p, q); if (d <= LINK && (!best.has(n) || d < best.get(n)[0])) best.set(n, [d, q]); } for (const [n, [d, q]] of best) (by.get(n) || by.set(n, []).get(n)).push({ k, d, p, q }); });
    for (const [n, hits] of by) { if (n < c.n) continue; let run = []; const flush = () => { if (run.length >= 10) for (const end of [run.slice(0, 8), run.slice(-8)]) { const m = end.reduce((a, b) => (b.d < a.d ? b : a)); want.push({ p: { at: m.p, mode: c.mode }, q: { at: m.q, mode: c.mode }, y0: Math.max(c.y0, cs[n].y0), y1: Math.min(c.y1, cs[n].y1) }); } run = []; };
      for (const h of hits) { if (run.length && h.k - run.at(-1).k > 6) flush(); run.push(h); } flush(); } }
  let made = 0;
  for (const w of want) { if (w.y0 >= w.y1) continue; const a = vertexAt(w.p), b = vertexAt(w.q); if (a === null || b === null || a === b || [...inc[a]].some((i) => other(i, a) === b && E[i].km < LINK)) continue; const l = [coord(a), coord(b)], km = Math.max(0.05, dist(...l)); if (km > LINK + 1) continue; const e = { u: a, v: b, y0: w.y0, y1: w.y1, km, src: 'link', key: '', mode: w.p.mode, line: l, orig: -1 }; dotsFor(e); E.push(e); alive.add(E.length - 1); inc[a].add(E.length - 1); inc[b].add(E.length - 1); made++; }
  links += made; return made;
}
for (let pass = 0; pass < 4; pass++) { const k = kmLive(); if (!join()) break; thin(); if (process.env.DEBUG) console.log('pass', pass, k, '->', kmLive()); if (k - kmLive() < 5) break; }

// ---- results ----
function winter(live) { const shut = new Set(passes.flatMap((p) => p.edges.map((e) => e.i))), m = {}; for (const y of [1862, 1875, 1885]) { const ok = (i) => live(i) && E[i].y0 <= y && y < E[i].y1 && !shut.has(E[i].orig); for (const s of gameTowns) { const { d } = dijkstra(tix.get(s), ok); for (const t of gameTowns) if (t > s) m[`${y}|${s}|${t}`] = d.has(tix.get(t)); } } return m; }
const after = matrix(); let lost = 0, n = 0; const ch = [];
for (const k of Object.keys(before.m)) { const a = before.m[k], b = after.m[k]; if (a === null) continue; n++; if (b === null) lost++; else ch.push([b / a - 1, k, a, b]); }
ch.sort((x, y) => x[0] - y[0]); const q = (p) => (100 * ch[Math.floor(p * (ch.length - 1))][0]).toFixed(1) + '%';
if (process.env.DEBUG) console.log('links', links);
const cs = chains().filter((c) => !E[c.es[0]].access);
const deg3 = inc.filter((s, v) => !isTown(v) && s.size > 2).length;
const forks = cs.length;
console.log(`D=${D} km | km ${kmLive()} | edges ${[...alive].filter((i) => !E[i].access).length} | stretches ${forks} | forks ${deg3}`, JSON.stringify(log));
console.log(`pairs ${n}, lost ${lost}; change median ${q(.5)} p90 ${q(.9)} p99 ${q(.99)} max ${q(1)}; worst`, ch.slice(-4).map((c) => `${c[1]} ${Math.round(c[2])}->${Math.round(c[3])}`).join('; '));
const src = {}; for (const i of alive) if (!E[i].access) src[E[i].src] = Math.round((src[E[i].src] || 0) + E[i].km); console.log(src);
for (const p of passes) console.log(' pass', p.id, p.edges.filter((e) => [...alive].some((i) => E[i].orig === e.i)).length + '/' + p.edges.length);
{ const a = winter0, b = winter(() => true); let opened = 0, closed = 0; for (const k in a) { if (!a[k] && b[k]) opened++; if (a[k] && !b[k]) { closed++; console.log('  cut off in winter', k); } } console.log(' with every pass shut: pairs newly open', opened, 'newly cut off', closed); }
console.log(' ferries kept', [...protect].every((i) => alive.has(i)));
if (OUT) {
  const feats = []; const used = after.use;
  for (const c of cs) { let v = c.a, line = []; const parts = []; for (const i of c.es) { const e = E[i], fwd = e.u === v; const l = fwd ? e.line : [...e.line].reverse(); line.push(...(line.length ? l.slice(1) : l)); parts.push(i); v = other(i, v); }
    const f = E[c.es[0]], by = {}; if (c.es.every((i) => E[i].src === 'link')) { feats.push({ type: 'Feature', properties: { name: 'Short join made by the thinning', sourceId: 'link', sourceKeys: '', mode: f.mode, fromYear: f.y0, toYear: f.y1, km: Math.round(f.km * 10) / 10, used: c.es.some((i) => used.has(i)) }, geometry: { type: 'LineString', coordinates: line } }); continue; } for (const i of c.es) if (E[i].src !== 'link') by[E[i].src] = (by[E[i].src] || 0) + E[i].km; const src = Object.entries(by).sort((a, b) => b[1] - a[1])[0][0], e0 = E[c.es.find((i) => E[i].src === src)];
    feats.push({ type: 'Feature', properties: { name: routes[e0.fid].properties.name, sourceId: src, sourceKeys: [...new Set(c.es.map((i) => E[i].src + ':' + E[i].key))].join(' '), mode: e0.mode, fromYear: f.y0, toYear: f.y1, ...(c.es.some((i) => E[i].was) ? { documented: c.es.map((i) => E[i].was).find(Boolean).join('-') } : {}), km: Math.round(c.es.reduce((s, i) => s + E[i].km, 0) * 10) / 10, used: c.es.some((i) => used.has(i)) }, geometry: { type: 'LineString', coordinates: line } }); }
  const mid = (f) => f.geometry.coordinates[f.geometry.coordinates.length >> 1]; // numbered west to east
  feats.sort((a, b) => mid(a)[0] - mid(b)[0]); feats.forEach((f, i) => { f.properties = { n: i + 1, ...f.properties }; });
  fs.writeFileSync(OUT, JSON.stringify({ type: 'FeatureCollection', features: feats }));
  const small = cs.map((c) => c.es.reduce((s, i) => s + E[i].km, 0)).sort((a, b) => a - b); console.log('stretch km median', Math.round(small[small.length >> 1]), 'under 5 km', small.filter((x) => x < 5).length);
}
