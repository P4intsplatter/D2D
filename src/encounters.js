// encounters.js: pure. Peaceful meetings on the road (data/encounters.json), rolled apart from the road's dangers, so
// those are as likely as before. At most one a leg:
//   train      another wagon train: a rumor, as good as any heard in town
//   quiet      as often as a train line, but nobody to talk to: no rumor
//   camp       a night beside the camp or village of the nation that lives there: a rumor that is nearly always right
//   landmark   a natural wonder near the road: a little trailcraft the first time you see it (state.sights)
// Camps are named for the nation living there in that year, and none is met inside a war area (road_dangers.json, unrest)
// unless the nation was at peace there (`always`).
import * as travel from './travel.js';
import * as rumors from './rumors.js';
import * as awards from './awards.js';
import { pick } from './happenings.js';
import { HOURS_PER_DAY, dateOf } from './clock.js';
import * as world from './world.js';

export const TUNING = { perDay: 0.18, fromFrac: 0.15, toFrac: 0.85, landmarkMiles: 40, weight: { train: 2, camp: 3, landmark: 3 } };

let DATA = null, WARS = [], TOWNS = [];

export function init(data) {
  DATA = (data && data.encounters) || null;
  WARS = ((data && data.road_dangers && data.road_dangers.areas) || []).filter((a) => a.kind === 'unrest');
  TOWNS = (data && Array.isArray(data.towns) && data.towns) || [];
}

const miles = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180), a[1] - b[1]) * 69.05;
function inside(ring, [x, y]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** When a leg starts: maybe put one meeting part-way along it. */
export function roll(state, uid, hour, rng) {
  const w = state.wagons.find((x) => x.uid === uid), trip = w && w.trip;
  if (!DATA || !trip) return null;
  const hours = Math.max(1, trip.eta_h - hour);
  if (rng() >= 1 - Math.pow(1 - TUNING.perDay, hours / HOURS_PER_DAY)) return null;
  const frac = TUNING.fromFrac + rng() * (TUNING.toFrac - TUNING.fromFrac);
  const e = { id: 'encounter', type: 'encounter', trigger_h: Math.round(hour + hours * frac), resolved: false };
  (trip.events ||= []).push(e);
  trip.events.sort((a, b) => a.trigger_h - b.trigger_h);
  return e;
}

/** The nation whose camp could be met at a point: the nearest living there in `year` (and `month`, for a fishing season), or null. */
export function nationAt(point, year, month = 7) {
  if (!DATA) return null;
  const war = WARS.some((a) => year >= a.from && year <= a.to && inside(a.ring, point));
  return DATA.nations.filter((n) => year >= n.from && year <= n.to && (!n.months || n.months.includes(month)) && (n.always || !war) && miles(n.at, point) <= n.miles)
    .sort((a, b) => miles(a.at, point) - miles(b.at, point))[0] || null;
}

/** The nearest natural wonder in sight of a point, or null. */
export function landmarkAt(point) {
  if (!DATA) return null;
  return DATA.landmarks.filter((l) => miles(l.at, point) <= TUNING.landmarkMiles).sort((a, b) => miles(a.at, point) - miles(b.at, point))[0] || null;
}

/** The meeting happens. Returns { kind, text, rumor?, ups, first? } or null. */
export function meet(state, uid, e, hour, rng) {
  if (e.resolved) return null;
  e.resolved = true;
  const w = state.wagons.find((x) => x.uid === uid);
  if (!DATA || !w || !w.trip) return null;
  const p = travel.tripPoint(w.trip, hour), point = [p.lon, p.lat], date = dateOf(hour);
  const nation = nationAt(point, date.year, date.month), mark = landmarkAt(point);
  if (!Array.isArray(state.sights)) state.sights = [];
  const first = Boolean(mark) && !state.sights.includes(mark.id);
  const kind = pick(['train', ...(nation ? ['camp'] : []), ...(first ? ['landmark'] : [])], (k) => TUNING.weight[k], rng);
  if (kind === 'landmark') {
    state.sights.push(mark.id);
    return { kind, first, text: mark.text, ups: awards.forLandmark(state) };
  }
  const quiet = DATA.quiet || [];
  const line = kind === 'train' ? pick([...DATA.trains, ...quiet], () => 1, rng) : nation.text;
  if (kind === 'train' && quiet.includes(line)) return { kind: 'quiet', text: line, rumor: null, ups: [] };
  const near = TOWNS.filter((t) => world.isActive(state, t.id)).sort((a, b) => miles([a.lon, a.lat], point) - miles([b.lon, b.lat], point))[0];
  const camp = kind === 'camp';
  const rumor = rumors.hear(state, null, hour, rng, { near: near && near.id, reliable: camp, worn: w.clothes, src: camp ? nation.source : 'A wagon train on the road' });
  return { kind, text: rumor ? `${line} ${camp ? 'They share' : 'They pass on'} some news (see Rumors).` : line, rumor, ups: [] };
}
