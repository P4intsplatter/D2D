// tools/road_ideas.js: pure. Suggestions for the drawn roads, for tools/route_editor.html. Unlike the check, nothing here is
// wrong with the drawing: each is something that might make the roads more fun. No DOM, no files.
import { nearestOn, kmBetween, lengthKm, networks, JOIN_KM } from './road_join.js';
import { network, drawnNetwork } from './road_trips.js';

const MILE = 1.609344;
export const LONG_KM = 250 * MILE; // a road longer than this could be broken up
const SHORTCUT = 1.1, TOO_FAR = 1.6; // a cattle trail is a choice if, on the trip it helps most, the way without it is this many times as long: from, to
const REPLACED = 1.15; // a road is replaced once the way round is at most this many times as long
const MIN_KM = 50; // shorter roads are links, not routes
const NEW = { crow: 300 * MILE, bend: 1.15, times: 1.5, more: 80, trip: 500 * MILE, count: 3 }; // new roads: how far apart the towns may be, how much a road winds, how bad the way is now

/** The best place to break a road, near its middle: { pt, at }, `at` being { town }, { road: index }, { area }, { land: [from, to] } or null for halfway. */
export function breakSpot(i, { roads, towns, found, survey, dangers }) {
  const pts = roads[i].pts, all = lengthKm(pts), along = [0]; for (let k = 1; k < pts.length; k++) along.push(along[k - 1] + kmBetween(pts[k - 1], pts[k]));
  const kmOf = (q) => along[q.i] + q.t * (along[q.i + 1] - along[q.i]), ptAt = (km) => { let k = 0; while (k < along.length - 2 && along[k + 1] < km) k++; const f = along[k + 1] > along[k] ? (km - along[k]) / (along[k + 1] - along[k]) : 0; return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f]; };
  const spots = [{ km: all / 2, cost: 0.2, at: null }], put = (km, cost, at) => { const share = km / all; if (share >= 0.25 && share <= 0.75) spots.push({ km, cost: cost + Math.abs(share - 0.5), at }); };
  for (const [id, list] of found.served) if (list.includes(i)) put(kmOf(nearestOn(pts, towns[id].lonlat)), 0, { town: id });
  for (const [a, b, pt] of found.pairs) if (a === i || b === i) { const j = a === i ? b : a; if (lengthKm(roads[j].pts) > 8) put(kmOf(nearestOn(pts, pt)), 0.02, { road: j }); }
  const land = survey.land(pts), run = (k, step) => { let km = 0; for (let j = k; land[j] && land[j].terrain === land[k].terrain; j += step) km += land[j].b - land[j].a; return km; };
  for (let k = 1; k < land.length; k++) { const [p, q] = [land[k - 1], land[k]], edge = [...p.areas, ...q.areas].find((x) => p.areas.includes(x) !== q.areas.includes(x));
    if (edge !== undefined) put(q.a, 0.04, { area: dangers.areas[edge].name.split(' (')[0] });
    if (p.terrain !== q.terrain && run(k - 1, -1) > 40 && run(k, 1) > 40) put(q.a, 0.05, { land: [p.terrain, q.terrain] }); }
  const best = spots.sort((a, b) => a.cost - b.cost)[0]; return { pt: ptAt(best.km), at: best.at };
}

/**
 * The suggestions, as a generator, so that a page can stop for breath at every yield. Returns a list of
 * - { kind: 'danger', of: 'trail' | 'main', roads, spared }: every road of that kind still has the usual danger. `spared` are
 *   cattle trails that are the only road to somewhere: risk there is no choice, so they are not among `roads`;
 * - { kind: 'long', road, km, pt, at }: a long road, and where to break it (breakSpot);
 * - { kind: 'trail', roads, how, from, to, km, round }: cattle trails that give no real choice. `how` is 'idle' (it shortens no
 *   trip between game towns), 'weak' (it saves next to nothing) or 'far' (it saves so much that nobody would go round), and
 *   the trip is the one it helps most, with it and without;
 * - { kind: 'fade', road, last, by: [road index] }: an invented road that others, opening the year after `last`, stand in for;
 * - { kind: 'new', from, to, km, crow, trips }: two towns with a long way round between them, and how many trips a road would shorten.
 * Roads are indexes into `roads`.
 */
export function* ideas({ roads, towns, game, found, survey, dangers, last }) {
  const out = [], ids = Object.keys(towns), net = drawnNetwork(roads, towns, found), place = new Map(ids.map((id, k) => [id, k]));
  const at = game.map((id) => place.get(id)), without = (i) => network(net.size, net.edges.filter((e) => e.road !== i || e.km <= JOIN_KM)), full = new Map(), spared = []; // without a road its forks stay: other roads meet there
  const table = (n_, y) => game.map((id, k) => (towns[id].founded > y ? null : n_.run(at[k], y).km)), whole = (y) => full.get(y) || full.set(y, table(net, y)).get(y);
  for (const [i, r] of roads.entries()) {
    if (r.kind !== 'trail') continue; const less = without(i), end = Math.min(r.to, last); let best = null, only = false;
    for (const y of [...new Set([end, Math.round((r.from + end) / 2), r.from])]) {
      const a = whole(y); yield; const b = table(less, y); yield;
      for (let p = 0; p < at.length; p++) for (let q = p + 1; q < at.length; q++) { if (!a[p] || !a[q]) continue; const km = a[p][at[q]], round = b[p][at[q]]; if (!Number.isFinite(km) || round - km < 1) continue; if (!Number.isFinite(round)) only = true; else if (!best || round / km > best.round / best.km) best = { from: game[p], to: game[q], km, round }; }
      if (best || only) break;
    }
    if (only) spared.push(i); else if (lengthKm(r.pts) >= MIN_KM) { const how = !best ? 'idle' : best.round < best.km * SHORTCUT ? 'weak' : best.round > best.km * TOO_FAR ? 'far' : null; const same = how && out.find((x) => x.how === how && x.from === best?.from && x.to === best?.to); if (same) same.roads.push(i); else if (how) out.push({ kind: 'trail', roads: [i], how, ...best }); }
  }
  for (const of of ['main', 'trail']) { const l = roads.flatMap((r, i) => (r.kind === of ? [i] : [])), able = l.filter((i) => !spared.includes(i)); if (able.length && l.every((i) => roads[i].danger === 'usual')) out.unshift({ kind: 'danger', of, roads: able, spared: l.filter((i) => spared.includes(i)) }); }

  const idle = out.find((x) => x.how === 'idle')?.roads || [], long = roads.map((r, i) => [lengthKm(r.pts), i]).filter(([km, i]) => km > LONG_KM && !idle.includes(i)).sort((a, b) => b[0] - a[0]);
  for (const [km, i] of long) { out.push({ kind: 'long', road: i, km, ...breakSpot(i, { roads, towns, found, survey, dangers }) }); yield; }

  const changes = [...net.changes].sort((a, b) => b - a);
  for (const [i, r] of roads.entries()) {
    if (r.kind === 'main' || lengthKm(r.pts) < MIN_KM) continue;
    const mine = net.edges.filter((e) => e.road === i); if (!mine.length) continue;
    const a = mine[0].u, b = mine.at(-1).v, own = mine.reduce((s, e) => s + e.km, 0), rest = without(i), way = (y) => { const { km, via } = rest.run(a, y); return { km: km[b], via }; };
    if (own < MIN_KM) continue; const limit = r.kind === 'trail' ? SHORTCUT : REPLACED; let y = r.to, now = way(y); yield;
    if (now.km >= own * limit) continue;
    let since = r.from; for (const c of changes) { if (c > y || c <= r.from) continue; const before = way(c - 1); yield; if (before.km >= own * limit) { since = c; now = way(c); break; } }
    if (since === r.from || r.basis !== 'invented') continue; // never needed, or a documented road, which closes when it did
    const by = new Set(); for (let v = b; now.via[v] >= 0;) { const e = rest.edges[now.via[v]]; if (e.road >= 0 && roads[e.road].from === since && lengthKm(roads[e.road].pts) > MIN_KM / 2) by.add(e.road); v = e.u === v ? e.v : e.u; }
    const years = [...new Set([since, ...changes.filter((c) => c > since && c <= r.to), r.to])], closed = networks(roads.map((x, k) => (k === i ? { ...x, to: since - 1 } : x)), towns, found, years), open = networks(roads, towns, found, years); yield;
    if (by.size && years.every((c) => [...open.get(c)].every((id) => closed.get(c).has(id)))) out.push({ kind: 'fade', road: i, last: since - 1, by: [...by] });
  }

  const here = game.filter((id) => !(towns[id].founded > last)), n = here.length, far = [], crow = here.map((a) => here.map((b) => kmBetween(towns[a].lonlat, towns[b].lonlat)));
  for (const id of here) { const { km } = net.run(place.get(id), last); far.push(here.map((q) => km[place.get(q)])); yield; }
  for (let round = 0; round < NEW.count; round++) {
    let best = null;
    for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) {
      const len = crow[x][y] * NEW.bend, now = far[x][y]; if (crow[x][y] > NEW.crow || !Number.isFinite(now) || now < crow[x][y] * NEW.times || now - len < NEW.more) continue;
      let gain = 0, trips = 0; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { if (crow[a][b] > NEW.trip) continue; const k = Math.min(far[a][x] + len + far[y][b], far[a][y] + len + far[x][b]); if (far[a][b] - k > 20) { gain += far[a][b] - k; trips++; } }
      if (!best || gain > best.gain) best = { x, y, len, gain, trips };
    }
    yield; if (!best) break; const { x, y, len } = best; out.push({ kind: 'new', from: here[x], to: here[y], km: far[x][y], crow: crow[x][y], trips: best.trips });
    const was = far.map((l) => [...l]); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) far[a][b] = Math.min(was[a][b], was[a][x] + len + was[y][b], was[a][y] + len + was[x][b]);
  }
  return out;
}
