// travel.js: pure. Trips along the road network (routes.js). Positions are [lon, lat]; distances are the map's road km,
// shown to the player in miles.
//
// Road attributes (2.0-alpha.16, docs/ROADS.md): a road's mix (km of each terrain on each class of road, from
// data/road_attrs.json) sets its time and wear:
// - time: each stretch at the wagon's speed for that terrain (wagons.json terrain_mult), slowed on lesser roads by
//   the class's `slow` times the wagon's road_cost_scale (the Buckboard's is 0); skills and events as before.
// - wear: a share of the wagon's durability per 100 miles, by class and terrain (road_rules.json), for every wagon.
//   Charged when the wagon arrives, or for the stretch travelled when it is rerouted.
// Route options: autoroute takes the shortest open road; the player may pick the fastest, the easiest on the wagon or
// (2.0-alpha.17) the safest. "other" is another way: the best road over different ground, when there is one not much longer.
// Roads without a mix (saved before alpha.16, or no road data) use the destination's terrain and do not wear.
//
// Danger (2.0-alpha.17, data/road_dangers.json): every km carries weather trouble, a little outlaw danger, and more in
// outlaw areas and (unrest: delays, never fights) in war areas in their years; main roads carry less outlaw and unrest
// danger. Since 29 Dec 2026 each road also has its own danger and weather, as the owner set them (road_settings.js): weather
// goes by the month the wagon leaves, and hard weather slows and wears it too. A trip's chance of trouble is 1 - exp(-rate x danger km), less with trailcraft. events.js picks
// what happens from the same parts. Waits on the road (unrest delays) push the arrival back; the wagon stands still.
import * as world from "./world.js";
import * as routes from "./routes.js";
import { dateOf, hourOf } from "./clock.js";
import { skillBonus, skillLevelFromXp } from "./progression.js";
import { canTravel, maxHp } from "./repair.js";
import * as clothes from "./clothes.js";
import { settingsOf, weatherPerKm, dragOf, GROUND, SAFE_SKY } from "./road_settings.js";

const KM = routes.KM_PER_MILE;
export const ROUTE_KINDS = ["shortest", "fastest", "easiest", "safest", "other"];
const BEST_KINDS = ROUTE_KINDS.slice(0, 4); // each the best road by one measure
// Another way: at most maxLonger times the shortest road, with at least newGround of it away from every best road. In the
// search a km beside one of those costs besideCost km.
export const OTHER_WAY = { maxLonger: 1.4, newGround: 0.5, besideCost: 3 };
// Two options over the same ground (all but `apart` of each) that differ by no more than this are one choice.
const SAME_CHOICE = { apart: 0.1, time: 0.05, wear: 0.01, danger: 0.03 };
let townsById = new Map();
let wagonsById = new Map();
let RULES = null;
let DANGER = null; // road_dangers.json, with areasById
const memo = new Map(); // `${year}|${kind}|${wagonType}|${from}|${to}` -> road (or null); roads never change within a year
const openMemo = new Map(); // the same for the shortest road with every pass open
const snowMemo = new Map(); // `town|arrival hour` -> snowedIn's answer: it is asked for at every redraw
const otherFrom = new WeakMap(); // trip -> { key, road }: another way for a wagon on the road, the last one asked for

export function init(data) {
  world.init(data);
  townsById = new Map();
  wagonsById = new Map();
  memo.clear(); openMemo.clear(); snowMemo.clear();
  RULES = null;
  if (!data || typeof data !== "object") return;
  if (Array.isArray(data.towns)) for (const town of data.towns) if (town && town.id) townsById.set(town.id, { ...town });
  if (Array.isArray(data.wagons)) for (const wagon of data.wagons) if (wagon && wagon.id) wagonsById.set(wagon.id, { ...wagon });
  RULES = data.road_rules && data.road_rules.classes ? data.road_rules : null;
  PASSES = data.road_passes && Array.isArray(data.road_passes.passes) ? data.road_passes : null;
  goodsWeight = new Map((Array.isArray(data.goods) ? data.goods : []).map((g) => [g.id, Number(g.weight) || 0]));
  FORD_SIZES = Array.isArray(data.road_attrs?.fordSizes) ? data.road_attrs.fordSizes : ['small', 'medium', 'large'];
  routes.init(data.roads || null, RULES ? data.road_attrs || null : null, PASSES); // without road data (some engine tests) trips run in straight lines
  const d = data.road_dangers;
  DANGER = d && d.base && Array.isArray(d.areas) && routes.hasZones() ? { ...d, areasById: new Map(d.areas.map((a) => [a.id, a])) } : null;
}

// ---- danger ----
const mainF = (cls) => (cls === "main" ? Number(DANGER.base.mainRoad) || 1 : 1);
const activeArea = (id, year) => { const a = DANGER.areasById.get(id); return a && year >= a.from && year <= a.to ? a : null; };
/** Outlaw or unrest danger per km of a zone key "areaId|class|danger..." in `year`, above the everywhere outlaw danger. */
function zoneDanger(key, year) {
  const a = activeArea(key.slice(0, key.indexOf("|")), year);
  if (!a) return { kind: null, perKm: 0 };
  const { cls, danger } = settingsOf(key), extra = a.kind === "outlaw" ? Math.max(0, a.level - (Number(DANGER.base.outlaw) || 0)) : a.level;
  return { kind: a.kind, perKm: extra * mainF(cls) * danger.share };
}
/** Outlaw danger per km of a mix key, outside every area. */
const outlawPerKm = (key) => { const { cls, danger } = settingsOf(key); return (Number(DANGER.base.outlaw) || 0) * mainF(cls) * danger.share + danger.more; };
const chanceOf = (x) => 1 - Math.exp(-(Number(DANGER.rate) || 0) * x);

export const hasDanger = () => Boolean(DANGER);

/**
 * How dangerous a road is for a wagon that leaves at game hour `hour`: { weather: { terrain whose weather it is: danger km },
 * outlaw, unrest, ground: { terrain: km }, total, chance (of any trouble), dangerChance (outlaws and unrest), weatherChance,
 * risk (what the safest route keeps low) }, chances before trailcraft; or null for a road without a mix or zones (saved
 * before alpha.17, or no road data). `worn` is the driver's outfit (clothes.js): it changes how often outlaws or the weather
 * strike and leaves the rest of the road's dangers as often as they were.
 */
export function roadDanger(road, hour, worn = null) {
  if (!DANGER || !road || !road.mix || !road.zones) return null;
  const { year, month } = dateOf(Number(hour) || 0), weather = {}, ground = {};
  let outlaw = 0, unrest = 0, bare = 0; // bare: the weather in plain clothes
  for (const [k, km] of Object.entries(road.mix)) {
    const { terrain, sky } = settingsOf(k), w = GROUND[sky], bad = km * weatherPerKm(k, month);
    weather[w] = (weather[w] || 0) + bad * clothes.weather(worn, sky, month);
    bare += bad;
    ground[terrain] = (ground[terrain] || 0) + km;
    outlaw += km * outlawPerKm(k);
  }
  for (const [k, km] of Object.entries(road.zones)) {
    const z = zoneDanger(k, year);
    if (z.kind === "outlaw") outlaw += km * z.perKm;
    else if (z.kind === "unrest") unrest += km * z.perKm;
  }
  const sky = Object.values(weather).reduce((a, b) => a + b, 0), rough = outlaw + unrest, was = bare + rough;
  outlaw *= clothes.outlaws(worn);
  const lawless = outlaw + unrest, total = sky + lawless;
  // a trip has one trouble or two, so the chance itself goes up or down: half the outlaws is half as many fights, not more storms
  const chance = (now, before) => (before > 0 ? Math.min(1, chanceOf(before) * (now / before)) : 0);
  return { weather, outlaw, unrest, ground, total, chance: chance(total, was), dangerChance: chance(lawless, rough), weatherChance: chance(sky, bare), risk: sky * SAFE_SKY + lawless };
}

/** The danger of a trip's road for a wagon that sets out on it at game hour `now` (null for old trips). */
export const tripDanger = (trip, now, worn = null) => (trip ? roadDanger(trip.road, now, worn) : null);

/** Trailcraft's share of trouble avoided: 7.5% a level (as 3 points of the old flat 40%), at most 75%. */
export function trailcraftFactor(state) {
  const lvl = skillLevelFromXp("trailcraft", Number(state?.skills?.trailcraft) || 0);
  return Math.max(0.25, 1 - 0.075 * lvl);
}

/** The word for a chance of trouble (road_dangers.json ratings). */
export function dangerWord(chance) {
  const r = (DANGER && DANGER.ratings) || [];
  return (r.find((x) => chance < x.below) || r[r.length - 1] || { label: "" }).label;
}

/** The risk of one edge (the Safest route's weight): its danger, and a little of its weather. */
function edgeRisk(edge, km, year, month) {
  let d = 0;
  for (const [k, x] of routes.edgeMix(edge, km)) d += x * (weatherPerKm(k, month) * SAFE_SKY + outlawPerKm(k));
  for (const [k, x] of routes.edgeZones(edge)) d += x * zoneDanger(k, year).perKm;
  return d;
}

// ---- waits on the road (an unrest delay): the wagon stands still, the arrival moves back ----
/** Add a wait of `hours` from `startH` to a trip. Returns the new eta_h. */
export function addWait(trip, startH, hours) {
  const h = Math.max(0, Number(hours) || 0);
  if (!trip || h <= 0) return trip ? trip.eta_h : 0;
  (trip.waits ||= []).push([Number(startH) || 0, h]);
  trip.eta_h = (Number(trip.eta_h) || 0) + h;
  return trip.eta_h;
}
const waited = (trip, from, to) => (trip.waits || []).reduce((s, [a, h]) => s + Math.max(0, Math.min(to, a + h) - Math.max(from, a)), 0);

const yearAt = (now) => dateOf(Number(now) || 0).year;
const monthAt = (now) => dateOf(Number(now) || 0).month;

// ---- passes closed for the season (2.0-alpha.18, data/road_passes.json) ----
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NOMINAL_MPH = 6; // the planner's speed for the time a wagon reaches a pass, when it does not know the wagon
let PASSES = null;
let goodsWeight = new Map(); // goods id -> pounds per unit (data/goods.json)
let FORD_SIZES = ['small', 'medium', 'large']; // road_attrs fordSizes, by index

/** True if pass `idx` is closed in the calendar month of game hour `hour`. */
export function passClosedAt(idx, hour) {
  const p = PASSES && PASSES.passes[idx];
  return Boolean(p) && (p.closed || []).includes(dateOf(Number(hour) || 0).month);
}

/** The first game hour from `hour` on when pass `idx` is open (`hour` itself if it is open). */
export function passReopenAt(idx, hour) {
  let h = Number(hour) || 0;
  for (let i = 0; i < 24 && passClosedAt(idx, h); i++) {
    const { year, month } = dateOf(h);
    h = month === 12 ? hourOf(year + 1, 1, 1) : hourOf(year, month + 1, 1);
  }
  return h;
}

/** The passes that shut and the passes that opened at midnight `hour`, by name (the paper reports them: press.js). */
export function passNews(hour) {
  const out = { shut: [], opened: [] };
  (PASSES ? PASSES.passes : []).forEach((p, i) => {
    const now = passClosedAt(i, hour), was = passClosedAt(i, hour - 1);
    if (now !== was) (now ? out.shut : out.opened).push(p.name);
  });
  return out;
}

/**
 * The seasons a player can plan by: { passes: [{ name, months: [first, last], shut, change }], melt: { months, mult, on } }.
 * `change` is the game hour a pass next shuts or opens. Months are 1-12.
 */
export function almanac(hour) {
  const passes = (PASSES ? PASSES.passes : []).map((p, i) => {
    const shut = passClosedAt(i, hour);
    let h = hour;
    for (let k = 0; k < 24 && passClosedAt(i, h) === shut; k++) { const { year, month } = dateOf(h); h = month === 12 ? hourOf(year + 1, 1, 1) : hourOf(year, month + 1, 1); }
    const m = p.closed, first = m.find((x) => !m.includes(x === 1 ? 12 : x - 1)), last = m.find((x) => !m.includes(x === 12 ? 1 : x + 1));
    return { name: p.name, months: [first, last], shut, change: h };
  });
  const s = (RULES && RULES.fords && RULES.fords.snowmelt) || null;
  return { passes, melt: s && { months: s.months, mult: s.mult, on: s.months.includes(dateOf(hour).month) } };
}

/**
 * Closes the passes a wagon would reach while they are shut: (edge, kmAt) => boolean, kmAt being the road km it has
 * covered when it reaches the edge. The time it reaches there is estimated at the wagon's plains speed (or the
 * nominal speed without a wagon). Null when there are no passes.
 */
function closedTest(state, uid, now) {
  if (!PASSES) return null;
  const t = Number(now) || 0;
  const mph = state && uid != null ? speedFor(state, uid, "plains") : NOMINAL_MPH;
  return (edge, kmAt) => {
    const idx = routes.passOfEdge(edge);
    return idx >= 0 && passClosedAt(idx, t + (kmAt / KM) / mph);
  };
}

/**
 * The waits a trip needs at passes it reaches while they are shut: [[hour, hours], ...]. The wagon waits at the pass
 * until it reopens, if the planner's estimate of its time there was wrong. `departH` is when it starts moving on this
 * road, `roadH` the game hours the road takes without waits.
 */
function crossingWaits(state, uid, road, departH, roadH) {
  if (!road || !(road.km > 0)) return [];
  const passes = Array.isArray(road.passes) ? road.passes : [], fords = Array.isArray(road.fords) ? road.fords : [];
  if (!passes.length && !fords.length) return [];
  const scale = costScale(wagonsById.get(wagonOf(state, uid)?.type_id));
  const events = [...passes.map(([kmAt, idx]) => ({ kmAt, pass: idx })), ...fords.map(([kmAt, size]) => ({ kmAt, size }))];
  events.sort((a, b) => a.kmAt - b.kmAt);
  const out = [];
  let shift = 0;
  for (const ev of events) {
    const at = departH + roadH * (ev.kmAt / road.km) + shift;
    let hours;
    if (ev.pass !== undefined) {
      if (!PASSES || !passClosedAt(ev.pass, at)) continue;
      hours = passReopenAt(ev.pass, at) - at;
    } else {
      hours = fordHours(ev.size, at) * scale;
    }
    if (!(hours > 0)) continue;
    out.push([at, hours]);
    shift += hours;
  }
  return out;
}

/** Hours a ford of this size costs at game hour `hour`, before road_cost_scale (road_rules fords; snowmelt months longer). */
function fordHours(size, hour) {
  const f = RULES && RULES.fords;
  if (!f || !f.hours) return 0;
  const base = Number(f.hours[FORD_SIZES[size]]) || 0;
  const melt = Array.isArray(f.snowmelt?.months) && f.snowmelt.months.includes(dateOf(Number(hour) || 0).month);
  return base * (melt ? Number(f.snowmelt.mult) || 1 : 1);
}

/** Cargo weight of a wagon in hundredweight (goods weight is in pounds). */
function cargoCwt(wagon) {
  let lb = 0;
  for (const [id, q] of Object.entries(wagon?.cargo || {})) lb += (Number(q) || 0) * (goodsWeight.get(id) || 0);
  return lb / 100;
}

/** What crossing the road's ferries costs this wagon: fee per cwt x cargo cwt x road_cost_scale, per crossing. */
export function ferryFee(state, uid, road) {
  const n = road && Array.isArray(road.ferries) ? road.ferries.length : 0;
  if (!n || !RULES?.ferries) return 0;
  const wagon = wagonOf(state, uid);
  const scale = costScale(wagonsById.get(wagon?.type_id));
  return Math.round(n * cargoCwt(wagon) * (Number(RULES.ferries.fee_per_cwt) || 0) * scale);
}

/** Pays the ferry fee of a leg from the wagon's cash. Returns the fee, or null if the wagon cannot pay it. */
function payFerry(state, uid, road) {
  const fee = ferryFee(state, uid, road);
  const wagon = wagonOf(state, uid);
  if (fee > 0 && (Number(wagon.cash) || 0) < fee) return null;
  if (fee > 0) wagon.cash = Math.round((Number(wagon.cash) || 0) - fee);
  return fee;
}

/**
 * Every shut road at game hour `hour`, for the map: [{ name, pass, pts: [lon, lat, ...], at, ways }], one for each road edge
 * a closed pass shuts (the whole edge is shut, not just its summit); `at` is the index in pts of the point nearest the
 * summit, and `ways` says whether each end of pts is a way in from an open road or a town (routes.js waysIn). `also` lists passes to include although they are open at `hour` (see shutOnWay).
 */
export function passMarksAt(hour, also = []) {
  if (!PASSES) return [];
  const out = [], closed = (idx) => passClosedAt(idx, hour) || also.includes(idx);
  const shut = new Set(PASSES.passes.flatMap((p, idx) => (closed(idx) ? p.edges.map((e) => e.i) : [])));
  PASSES.passes.forEach((p, idx) => {
    if (!closed(idx)) return;
    for (const e of p.edges) {
      const pts = routes.edgePoints(e.i);
      if (!pts || pts.length < 4) continue;
      let at = 0, bd = Infinity;
      for (let k = 0; k + 1 < pts.length; k += 2) {
        const d = Math.hypot(pts[k] - p.summit[0], pts[k + 1] - p.summit[1]);
        if (d < bd) { bd = d; at = k / 2; }
      }
      out.push({ name: p.name, pass: idx, pts, at, ways: routes.waysIn(e.i, yearAt(hour), shut) });
    }
  });
  return out;
}

/**
 * The passes on a wagon's most direct road to `toId` that will be shut when it gets there (indexes into the pass
 * list), so the map can mark them even while they are still open today.
 */
export function shutOnWay(state, uid, toId, now = state?.clock?.hour) {
  const wagon = wagonOf(state, uid), t = Number(now) || 0;
  if (!PASSES || !routes.loaded() || !wagon || !toId) return [];
  let road = null;
  if (wagon.trip) { const old = roadOf(wagon.trip); road = routes.fromRoad(yearAt(t), old, fractionAt(wagon.trip, t) * old.km, toId); }
  else if (wagon.location) road = routes.find(yearAt(t), wagon.location, toId);
  return [...new Set(((road && road.passes) || []).filter(([kmAt, idx]) => passClosedAt(idx, t + (kmAt / KM) / NOMINAL_MPH)).map(([, idx]) => idx))];
}

export const SNOW_NOTICE = 14; // days after arriving: snow that shuts a town in later than this is no reason to stay away
/**
 * Will snow trap a wagon that reaches a town at game hour `arriveH`, so that no other town can be reached at all?
 * null if not (or not for SNOW_NOTICE days), else { leaveBy, until }, both midnights: the last day it can still leave
 * (null: it is shut in when it arrives) and the first day it can leave again.
 */
export function snowedIn(townId, arriveH) {
  if (!PASSES || !routes.loaded()) return null;
  const key = `${townId}|${arriveH}`;
  if (!snowMemo.has(key)) { if (snowMemo.size > 500) snowMemo.clear(); snowMemo.set(key, findSnow(townId, arriveH)); }
  return snowMemo.get(key);
}
function findSnow(townId, arriveH) {
  const goal = (h) => (id) => townsById.has(id) && world.foundedHour(id) <= h;
  const out = (h) => routes.leadsOut(yearAt(h), townId, goal(h), closedTest(null, null, h)); // the shortest road's own test, as in canStart
  const first = Math.floor((Number(arriveH) || 0) / 24);
  let day = first;
  while (day <= first + SNOW_NOTICE && out(day * 24 + 23)) day++; // to its last hour, so that "leave by" that day is safe
  if (day > first + SNOW_NOTICE) return null;
  const leaveBy = day > first ? day - 1 : out(arriveH) ? first : null;
  if (!routes.leadsOut(yearAt(day * 24), townId, goal(day * 24))) return null; // no road with every pass open: not the snow
  let until = day + 1;
  while (until < day + 366 && !out(until * 24)) until++;
  return { leaveBy: leaveBy === null ? null : leaveBy * 24, until: until * 24 };
}

/** Why no road can be found: { error: "PASS_CLOSED", pass, reopens } when a closed pass is the only way, else null. */
function passBlock(fromId, toId, now) {
  if (!PASSES) return null;
  const road = routes.find(yearAt(now), fromId, toId); // every road, closed passes included
  if (!road || !Array.isArray(road.passes)) return null;
  for (const [kmAt, idx] of road.passes.slice().sort((a, b) => a[0] - b[0])) {
    const at = (Number(now) || 0) + (kmAt / KM) / NOMINAL_MPH;
    if (passClosedAt(idx, at)) {
      return { error: "PASS_CLOSED", pass: PASSES.passes[idx].name, reopens: MONTHS[dateOf(passReopenAt(idx, at)).month - 1] };
    }
  }
  return null;
}
const wagonOf = (state, uid) => (Array.isArray(state?.wagons) ? state.wagons.find((w) => w && w.uid === uid) : null);
const costScale = (def) => Math.max(0, Math.min(1, Number(def?.road_cost_scale) || 0));

// ---- time and wear per km of each mix key ("terrain|class|danger|weather|hard") ----
/** Hours per km on stretches of `key` in a month, for this wagon now (its speed, terrain, skills, events, road class). */
function hoursPerKm(state, uid, key, month) {
  const { terrain, cls } = settingsOf(key);
  const w = wagonOf(state, uid), def = wagonsById.get(w?.type_id);
  const slow = RULES && RULES.classes[cls] ? Number(RULES.classes[cls].slow) || 0 : 0;
  const mph = speedFor(state, uid, terrain) * Math.max(0.05, 1 - slow * costScale(def)) * (cls === "trail" ? clothes.trail(w?.clothes) : 1);
  return dragOf(key, month) / (mph * KM);
}

/** Share of durability worn per km on stretches of `key` in a month (every wagon wears; not scaled by road_cost_scale). */
function wearPerKm(key, month) {
  if (!RULES || !RULES.wear) return 0;
  const { terrain, cls } = settingsOf(key);
  const c = RULES.classes[cls], t = RULES.wear.terrain || {};
  return ((Number(RULES.wear.per100mi) || 0) / 100 / KM) * (c ? Number(c.wear) || 1 : 1) * (Number(t[terrain]) || 1) * dragOf(key, month);
}

const sumMix = (mix, f) => Object.entries(mix || {}).reduce((s, [k, km]) => s + km * f(k), 0);

/** The search weight for a route kind, or null for the shortest. */
function weightFor(state, uid, kind, now) {
  if (kind === "shortest" || !routes.hasMix()) return null;
  const { year, month } = dateOf(Number(now) || 0);
  if (kind === "safest") return DANGER ? (edge, km) => edgeRisk(edge, km, year, month) + km * 1e-9 : null;
  const per = new Map(); // mix key -> cost per km, for this search
  const rate = (k) => { if (!per.has(k)) per.set(k, kind === "fastest" ? hoursPerKm(state, uid, k, month) : wearPerKm(k, month)); return per.get(k); };
  // the fastest route counts the hours of the fords on it (for this wagon's cost scale, not the month)
  const scale = kind === "fastest" ? costScale(wagonsById.get(wagonOf(state, uid)?.type_id)) : 0;
  const fordH = (edge) => (kind === "fastest" ? routes.fordsOf(edge).reduce((s, [, size]) => s + fordHours(size, 0) * scale, 0) : 0);
  // a hair of distance in every cost, so that of two equally good roads the shorter wins
  return (edge, km) => routes.edgeMix(edge, km).reduce((s, [k, x]) => s + x * rate(k), 0) + fordH(edge) + km * 1e-9;
}

/** Game hours for a road, leaving at `now`: its stretches at their own speeds (or, without a mix, all at the destination's terrain). */
export function roadHours(state, uid, road, toId, now = state?.clock?.hour) {
  if (!road) return Infinity;
  const month = monthAt(now), raw = road.mix && RULES ? sumMix(road.mix, (k) => hoursPerKm(state, uid, k, month)) : road.km / KM / speedFor(state, uid, townsById.get(toId)?.terrain);
  return Math.max(1, Math.ceil(raw - 1e-9));
}

/** Share of the wagon's durability a road wears when it leaves at game hour `now` (0 without a mix). */
export function roadWear(road, now) {
  if (!road || !road.mix || !RULES) return 0;
  // a detour forced by a shut pass wears less (road_rules wear.detour), since the wagon had no better road
  const month = monthAt(now);
  return sumMix(road.mix, (k) => wearPerKm(k, month)) * (road.detour ? Number(RULES.wear?.detour) || 1 : 1);
}

/** Marks a road as a detour when the closed passes changed it: `open` is the same search with no passes shut. */
function markDetour(road, open) {
  if (road && open && road.km !== open.km) road.detour = true;
  return road;
}

/** Take `share` of durability off a wagon, never below road_rules wear.minHp. Returns the HP lost. */
export function applyWear(wagon, share) {
  if (!wagon || !(share > 0)) return 0;
  const max = maxHp(wagon), hp = Number.isFinite(Number(wagon.hp)) ? Number(wagon.hp) : max;
  const floor = Math.min(hp, Number(RULES?.wear?.minHp) || 1);
  const next = Math.max(floor, Math.round((hp - share * max) * 100) / 100);
  wagon.hp = next;
  return hp - next;
}

/** [lon, lat] of a town. */
export function lonLatOf(id) {
  const p = routes.placeOf(id);
  if (p) return p;
  const t = townsById.get(id);
  return t ? [Number(t.lon) || 0, Number(t.lat) || 0] : null;
}

/** Miles as the crow flies between two towns. */
export function distanceMiles(townA, townB) {
  const a = lonLatOf(typeof townA === "string" ? townA : townA?.id), b = lonLatOf(typeof townB === "string" ? townB : townB?.id);
  if (!a || !b) return 0;
  return routes.greatCircleKm(a, b) / KM;
}

/** The shortest road between two towns in a year with every pass open: the same all year, so it is looked up once. */
function openRoad(year, fromId, toId) {
  const key = `open|${year}|${fromId}|${toId}`;
  if (!openMemo.has(key)) { if (openMemo.size > 20000) openMemo.clear(); openMemo.set(key, routes.find(year, fromId, toId)); }
  return openMemo.get(key);
}
/** Will a wagon that leaves at `now` find a pass on this road shut? */
const shutAhead = (road, now) => Boolean(PASSES) && (road.passes || []).some(([kmAt, idx]) => passClosedAt(idx, (Number(now) || 0) + (kmAt / KM) / NOMINAL_MPH));

/** Road miles between two towns by the direct road, or null if there is none or a pass on it will be shut. Quick to ask often. */
export function directMiles(fromId, toId, now) {
  if (!routes.loaded()) return distanceMiles(fromId, toId);
  const road = openRoad(yearAt(now), fromId, toId);
  return road && !shutAhead(road, now) ? road.km / KM : null;
}

/** Another way (OTHER_WAY), or null. `best` are the roads of BEST_KINDS, the shortest first; `search(weight)` finds a road. */
function anotherWay(best, search) {
  const shown = best.filter(Boolean);
  if (!shown.length || !routes.hasMix()) return null;
  const c = routes.covers(shown), road = search((edge, km) => km * (1 + (OTHER_WAY.besideCost - 1) * c.edge(edge)));
  return road && road.km <= shown[0].km * OTHER_WAY.maxLonger && c.road(road) <= 1 - OTHER_WAY.newGround ? road : null;
}

/**
 * The road between two towns in the year of game hour `now`, or null if none is open. The shortest unless `kind` and
 * a wagon (state, uid) are given: then the fastest or the easiest on the wagon for that wagon type, or another way.
 */
export function roadBetween(fromId, toId, now, kind = "shortest", state = null, uid = null) {
  const year = yearAt(now);
  const k = kind === "shortest" || !state ? "shortest" : kind;
  // the closed passes depend on the day (the month, and the hour the wagon reaches each pass), so the memo is per day
  const key = `${year}|${Math.floor((Number(now) || 0) / 24)}|${k}|${k === "shortest" ? "" : `${wagonOf(state, uid)?.type_id}|${clothes.trail(wagonOf(state, uid)?.clothes)}`}|${fromId}|${toId}`;
  if (memo.has(key)) return memo.get(key);
  let road = null;
  if (fromId !== toId && lonLatOf(fromId) && lonLatOf(toId)) {
    if (routes.loaded()) {
      const w = k === "shortest" || k === "other" ? null : weightFor(state, uid, k, now);
      if (k === "shortest") {
        const open = openRoad(year, fromId, toId); // still the shortest unless a shut pass is on it
        road = open && shutAhead(open, now) ? markDetour(routes.find(year, fromId, toId, null, closedTest(null, null, now)), open) : open;
      } else if (k === "other") {
        road = anotherWay(BEST_KINDS.map((b) => roadBetween(fromId, toId, now, b, state, uid)), (cost) => routes.find(year, fromId, toId, cost, closedTest(state, uid, now)));
      } else {
        road = routes.find(year, fromId, toId, w, closedTest(state, uid, now));
        if (road && PASSES) markDetour(road, routes.find(year, fromId, toId, w));
      }
    } else road = routes.straight(lonLatOf(fromId), lonLatOf(toId), "t:" + fromId, "t:" + toId);
  }
  if (memo.size > 5000) memo.clear();
  memo.set(key, road);
  return road;
}

/** Game hours for a wagon to go from one town to another by the shortest road at `now`, or Infinity (no road). */
export function hoursBetween(state, uid, fromId, toId, now = state?.clock?.hour) {
  const road = roadBetween(fromId, toId, now);
  if (!road) return Infinity;
  const h = roadHours(state, uid, road, toId, now);
  return h + crossingWaits(state, uid, road, Number(now) || 0, h).reduce((s, [, w]) => s + w, 0); // waits at passes and fords count
}

/** Road miles between two towns at game hour `now` (default: the state's clock), or null if there is no road. */
export function roadMiles(state, fromId, toId, now = state?.clock?.hour) {
  const r = roadBetween(fromId, toId, now);
  return r ? r.km / KM : null;
}

export function speedFor(state, wagonUid, terrain) {
  const wagon = Array.isArray(state?.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  const wagonDef = wagon ? wagonsById.get(wagon.type_id) : null;

  const baseSpeed = Math.max(1, Number(wagonDef?.speed_mph) || 6);
  const terrainMultMap = wagonDef?.terrain_mult && typeof wagonDef.terrain_mult === "object" ? wagonDef.terrain_mult : {};
  const terrainMult = terrain && Number.isFinite(Number(terrainMultMap[terrain])) ? Math.max(0.1, Number(terrainMultMap[terrain])) : 1;

  // Effect sizes come from data/skills.json (trailcraft and animal_handling both raise speed).
  const trailcraftBonus = (1 + skillBonus(state, "trailcraft")) * (1 + skillBonus(state, "animal_handling"));

  let eventSpeedMult = 1;
  const now = Number(state?.clock?.hour) || 0;
  const trip = wagon?.trip;
  if (trip && Array.isArray(trip.events)) {
    for (const ev of trip.events) {
      if (!ev) continue;
      const startH = Number(ev.trigger_h ?? trip.depart_h ?? 0);
      const durMin = Number(ev.effects?.duration_min ?? ev.duration_min ?? 0);
      const endH = durMin > 0 ? startH + durMin / 60 : Number(trip.eta_h ?? now);
      const active = now >= startH && now <= endH;
      const mult = Number(ev.effects?.speed_mult ?? ev.speed_mult);
      if (active && Number.isFinite(mult) && mult > 0) eventSpeedMult *= mult;
    }
  }

  return Math.max(0.5, baseSpeed * terrainMult * trailcraftBonus * eventSpeedMult);
}

// ---- where a wagon is on its road ----
/** The trip's road. A trip saved before roads existed gets a straight one from its town to its destination. */
function roadOf(trip) {
  if (!trip.road || !Array.isArray(trip.road.pts)) {
    const a = lonLatOf(trip.from), b = lonLatOf(trip.to);
    trip.road = a && b ? routes.straight(a, b, null, null) : { km: 0, pts: [0, 0], marks: [], crossings: [] };
    delete trip.origin;
  }
  return trip.road;
}

// the share of the road behind the wagon: hours on the move so far over hours on the move in all (waits excluded)
const fractionAt = (trip, now) => {
  const d = Number(trip.depart_h) || 0, e = Number(trip.eta_h) || 0, t = Math.min(Number(now), e);
  const span = Math.max(1, e - d - waited(trip, d, e));
  return Math.max(0, Math.min(1, (t - d - waited(trip, d, t)) / span));
};

/** Where a travelling wagon is at game hour `now`, or the point `kmOn` km farther along its road (behind it if negative): { lon, lat }. */
export function tripPoint(trip, now, kmOn = 0) {
  const road = roadOf(trip);
  const p = routes.pointAt(road, fractionAt(trip, now) * road.km + kmOn) || [road.pts[0], road.pts[1]];
  return { lon: p[0], lat: p[1] };
}

/** Miles covered on one trip in all (every leg, if it was rerouted): used for experience on arrival. */
export function tripMiles(trip) {
  return (Number(trip.milesBefore) || 0) + roadOf(trip).km / KM;
}

/** Miles of a road on cattle trails (0 without a mix). */
const trailMiles = (road) => sumMix(road.mix, (k) => (settingsOf(k).cls === "trail" ? 1 : 0)) / KM;
/** The share of a trip's miles that was on cattle trails, 0 to 1 (every leg, if it was rerouted): herd.js loses fewer animals there. */
export function trailShare(trip) {
  const miles = tripMiles(trip);
  return miles > 0 ? Math.max(0, Math.min(1, ((Number(trip.trailBefore) || 0) + trailMiles(roadOf(trip))) / miles)) : 0;
}

/** The road a wagon would take to `toId` from where it is now (parked or on the road) by route `kind`, or null. */
function roadFrom(state, wagon, toId, now, kind = "shortest") {
  if (!wagon.trip) return wagon.location ? roadBetween(wagon.location, toId, now, kind, state, wagon.uid) : null;
  const road = roadOf(wagon.trip), here = fractionAt(wagon.trip, now) * road.km;
  if (!routes.loaded()) {
    const p = routes.pointAt(road, here), b = lonLatOf(toId);
    return p && b ? routes.straight(p, b, null, "t:" + toId) : null;
  }
  const year = yearAt(now);
  const weight = kind === "shortest" || kind === "other" ? null : weightFor(state, wagon.uid, kind, now);
  // turning back along the old road costs what that road costs per km, on average
  let rate = 1;
  if (weight && kind === "safest") { const dd = roadDanger(road, now); rate = dd && road.km > 0 ? dd.risk / road.km : 1; }
  else if (weight && road.mix && road.km > 0) rate = sumMix(road.mix, (k) => (kind === "fastest" ? hoursPerKm(state, wagon.uid, k, monthAt(now)) : wearPerKm(k, monthAt(now)))) / road.km;
  const block = closedTest(state, wagon.uid, now);
  if (kind === "other") {
    const key = `${toId}|${now}|${wagon.trip.eta_h}`; // asked for by the list and by the map
    if (otherFrom.get(wagon.trip)?.key !== key) otherFrom.set(wagon.trip, { key, road: anotherWay(BEST_KINDS.map((b) => roadFrom(state, wagon, toId, now, b)), (cost) => routes.fromRoad(year, road, here, toId, cost, 1, block)) });
    return otherFrom.get(wagon.trip).road;
  }
  const r = routes.fromRoad(year, road, here, toId, weight, rate, block);
  return block && r ? markDetour(r, routes.fromRoad(year, road, here, toId, weight, rate)) : r;
}

/** Wear for the stretch of the current trip already travelled (charged when the wagon is rerouted). */
function wearSoFar(trip, now) {
  const road = roadOf(trip);
  return roadWear(road, trip.depart_h) * fractionAt(trip, now);
}

const kindOf = (kind) => (ROUTE_KINDS.includes(kind) ? kind : "shortest");

function check(state, wagonUid, toId) {
  if (!state || typeof state !== "object") return "INVALID_STATE";
  const wagon = Array.isArray(state.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon) return "WAGON_NOT_FOUND";
  if (!toId || !townsById.has(toId)) return "INVALID_DESTINATION";
  if (!world.isActive(state, toId)) return "TOWN_NOT_FOUNDED";
  return null;
}

/** Could this wagon leave for `toId` now? { ok, ... } or startTrip's { ok:false, error }. Changes nothing. */
export function canStart(state, wagonUid, toId, now = state?.clock?.hour, kind = "shortest") {
  const currentNow = Number.isFinite(Number(now)) ? Number(now) : 0;
  if (!state || typeof state !== "object") return { ok: false, etaH: 0, error: "INVALID_STATE" };
  const wagon = Array.isArray(state.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon) return { ok: false, etaH: 0, error: "WAGON_NOT_FOUND" };
  if (wagon.trip) return { ok: false, etaH: 0, error: "WAGON_ALREADY_IN_TRANSIT" };
  const fromId = wagon.location;
  if (!fromId || !townsById.has(fromId)) return { ok: false, etaH: 0, error: "INVALID_ORIGIN" };
  const bad = check(state, wagonUid, toId);
  if (bad) return { ok: false, etaH: 0, error: bad };
  if (fromId === toId) return { ok: false, etaH: 0, error: "SAME_TOWN" };
  if (!canTravel(wagon)) return { ok: false, etaH: 0, error: "WAGON_TOO_DAMAGED" };

  let route = kindOf(kind), road = roadBetween(fromId, toId, currentNow, route, state, wagonUid);
  if (!road && route === "other") { route = "shortest"; road = roadBetween(fromId, toId, currentNow); } // no other way any more
  if (!road) return { ok: false, etaH: 0, ...(passBlock(fromId, toId, currentNow) || { error: "NO_ROAD" }) };
  const fee = ferryFee(state, wagonUid, road);
  if (fee > 0 && (Number(wagon.cash) || 0) < fee) return { ok: false, etaH: 0, error: "NO_MONEY_FOR_FERRY", fee };
  return { ok: true, wagon, fromId, road, route, currentNow, fee };
}

export function startTrip(state, wagonUid, toId, now = state?.clock?.hour, kind = "shortest") {
  const c = canStart(state, wagonUid, toId, now, kind);
  if (!c.ok) return c;
  const { wagon, fromId, road, route, currentNow } = c;
  const miles = road.km / KM;
  const roadH = roadHours(state, wagonUid, road, toId, currentNow);
  payFerry(state, wagonUid, road);

  wagon.location = null;
  wagon.trip = { from: fromId, to: toId, depart_h: currentNow, eta_h: currentNow + roadH, events: [], road };
  for (const [at, h] of crossingWaits(state, wagonUid, road, currentNow, roadH)) addWait(wagon.trip, at, h);
  if (route !== "shortest") wagon.trip.route = route;
  return { ok: true, etaH: wagon.trip.eta_h, miles };
}

/**
 * Send a wagon that is on the road to a different town. The new leg starts where the wagon is now: it carries on or
 * turns back to a junction on its road, then takes the shortest open road. Events that already happened stay; the
 * rest are dropped (the caller rolls new ones for the new leg).
 */
export function reroute(state, wagonUid, toId, now = state?.clock?.hour, kind = "shortest") {
  const t = Number.isFinite(Number(now)) ? Number(now) : 0;
  const wagon = Array.isArray(state?.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon) return { ok: false, etaH: 0, error: "WAGON_NOT_FOUND" };
  const old = wagon.trip;
  if (!old) return { ok: false, etaH: 0, error: "NOT_TRAVELLING" };
  const bad = check(state, wagonUid, toId);
  if (bad) return { ok: false, etaH: 0, error: bad };
  if (toId === old.to) return { ok: false, etaH: 0, error: "SAME_DESTINATION" };

  let route = kindOf(kind);
  const here = tripPoint(old, t);
  const legDone = fractionAt(old, t) * roadOf(old).km / KM;
  const trailBefore = (Number(old.trailBefore) || 0) + fractionAt(old, t) * trailMiles(roadOf(old));
  let road = roadFrom(state, wagon, toId, t, route);
  if (!road && route === "other") { route = "shortest"; road = roadFrom(state, wagon, toId, t); }
  if (!road) return { ok: false, etaH: 0, error: "NO_ROAD" };
  if (payFerry(state, wagonUid, road) === null) return { ok: false, etaH: 0, error: "NO_MONEY_FOR_FERRY", fee: ferryFee(state, wagonUid, road) };
  applyWear(wagon, wearSoFar(old, t)); // the stretch already behind it
  const miles = road.km / KM;
  // a wait under way goes on: the wagon cannot leave before the road reopens or its escort comes
  const waitLeft = (old.waits || []).reduce((s, [a, h]) => s + (a <= t ? Math.max(0, a + h - t) : 0), 0);
  const roadH = roadHours(state, wagonUid, road, toId, t);
  const fired = (old.events || []).filter((e) => e && e.resolved);
  wagon.trip = {
    from: old.from,
    to: toId,
    origin: here,
    milesBefore: (Number(old.milesBefore) || 0) + legDone,
    ...(trailBefore > 0 ? { trailBefore } : {}),
    depart_h: t,
    eta_h: t + roadH + waitLeft,
    events: fired,
    road,
  };
  if (waitLeft > 0) wagon.trip.waits = [[t, waitLeft]];
  for (const [at, h] of crossingWaits(state, wagonUid, road, t + waitLeft, roadH)) addWait(wagon.trip, at, h);
  if (route !== "shortest") wagon.trip.route = route;
  return { ok: true, etaH: wagon.trip.eta_h, miles };
}

/** Charge the wear of a finished trip's road (called on arrival). Returns the HP lost. */
export function wearOnArrival(wagon, trip) {
  return trip ? applyWear(wagon, roadWear(roadOf(trip), trip.depart_h)) : 0;
}

/** What a road is like, for the route list: share of km by terrain and by class (each sorted, largest first). */
function describe(road) {
  const terrain = {}, cls = {};
  for (const [k, km] of Object.entries(road.mix || {})) { const [t, c] = k.split("|"); terrain[t] = (terrain[t] || 0) + km; cls[c] = (cls[c] || 0) + km; }
  const order = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([id, km]) => ({ id, share: road.km > 0 ? km / road.km : 0 }));
  return { terrain: order(terrain), classes: order(cls).map((c) => ({ ...c, label: RULES?.classes[c.id]?.label || c.id })) };
}

const sameRoad = (a, b) => a && b && Math.abs(a.km - b.km) < 1e-6 && a.marks.length === b.marks.length && a.marks.every((m, i) => m[2] === b.marks[i][2]);
// How much of road b runs beside road a. Roads are remembered (memo), so each pair is worked out once.
const beside = new WeakMap();
function besideShare(a, b) {
  if (!beside.has(a)) beside.set(a, { c: routes.covers([a]), of: new WeakMap() });
  const e = beside.get(a);
  if (!e.of.has(b)) e.of.set(b, e.c.road(b));
  return e.of.get(b);
}
const asRisky = (a, b, by) => ['dangerChance', 'weatherChance'].every((k) => Math.abs((a ? a[k] : 0) - (b ? b[k] : 0)) < by);
// two options the player could not tell apart are one: on the map they are the same line, and the figures are as good as equal
const asQuick = (o, etaH, wear, t) => Math.abs(o.etaH - etaH) <= Math.max(1, (o.etaH - t) * SAME_CHOICE.time) && Math.abs(o.wear - wear) < SAME_CHOICE.wear;
const sameGround = (a, b) => besideShare(a, b) >= 1 - SAME_CHOICE.apart && besideShare(b, a) >= 1 - SAME_CHOICE.apart;
const sameChoice = (o, road, etaH, wear, danger, t) => asQuick(o, etaH, wear, t) && asRisky(o.danger, danger, SAME_CHOICE.danger) && sameGround(o.road, road);
const looksSame = (o, road, etaH, wear, danger, t) => sameRoad(o.road, road) || sameChoice(o, road, etaH, wear, danger, t) || (Math.abs(o.road.km - road.km) < KM && Math.abs(o.etaH - etaH) < 1 && Math.abs(o.wear - wear) < 0.005 && asRisky(o.danger, danger, 0.01));

/**
 * What a trip would take from where the wagon is now (parked or on the road). Changes nothing.
 * { distanceMiles, etaH, road, kind, wear, options } for the chosen route `kind` (default the shortest), where options
 * lists every route kind: { kind, road, distanceMiles, etaH, wear (share of durability), wearHp, terrain, classes,
 * danger (roadDanger with its chances after trailcraft, a word for danger and a weatherWord; null without danger data),
 * same (the kinds this road also is, listed on the first of them only), dup (true if an earlier option is the same road) }.
 * When no road is open: { distanceMiles: null, etaH: null, road: null, options: [], error: 'NO_ROAD' }.
 */
export function quote(state, wagonUid, toId, now = state?.clock?.hour, kind = "shortest") {
  const t = Number.isFinite(Number(now)) ? Number(now) : 0;
  const wagon = Array.isArray(state?.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon || !toId || !townsById.has(toId)) return { distanceMiles: 0, etaH: t, road: null, options: [] };
  if (wagon.location === toId && !wagon.trip) return { distanceMiles: 0, etaH: t, road: null, options: [] };
  const kinds = routes.hasMix() ? ROUTE_KINDS.filter((k) => k !== "safest" || DANGER) : ["shortest"];
  const tf = trailcraftFactor(state);
  const options = [];
  for (const k of kinds) {
    const road = roadFrom(state, wagon, toId, t, k);
    if (!road) continue;
    // the arrival includes the waits at shut passes and fords, as the trip itself will have them
    const roadH = roadHours(state, wagonUid, road, toId, t);
    const waitH = crossingWaits(state, wagonUid, road, t, roadH).reduce((s, [, h]) => s + h, 0);
    const wear = roadWear(road, t), etaH = t + roadH + waitH;
    const dd = roadDanger(road, t, wagon.clothes);
    const danger = dd ? { ...dd, chance: dd.chance * tf, dangerChance: dd.dangerChance * tf, weatherChance: dd.weatherChance * tf, word: dangerWord(dd.dangerChance * tf), weatherWord: dangerWord(dd.weatherChance * tf) } : null;
    const first = k === "other" ? null : options.find((o) => !o.dup && looksSame(o, road, etaH, wear, danger, t));
    const o = { kind: k, road, distanceMiles: road.km / KM, etaH, wear, wearHp: wear * maxHp(wagon), danger, ferryFee: ferryFee(state, wagonUid, road), ...describe(road), same: [], dup: Boolean(first) };
    if (first) first.same.push(k);
    options.push(o);
  }
  if (!options.length) {
    const block = wagon.location ? passBlock(wagon.location, toId, t) : null;
    return { distanceMiles: null, etaH: null, road: null, options: [], ...(block || { error: "NO_ROAD" }) };
  }
  const pick = options.find((o) => o.kind === kindOf(kind)) || options[0];
  return { distanceMiles: pick.distanceMiles, etaH: pick.etaH, road: pick.road, kind: pick.kind, wear: pick.wear, danger: pick.danger, options };
}

// The two roads offered side by side on the map: the first two different ones in this order. The shortest is seldom the best
// second choice: it is nearly always as good as the fastest (about 1% apart), while the safest is a real trade.
const TOP_ORDER = ["fastest", "safest", "easiest", "shortest", "other"];
export const rankKinds = (o) => [o.kind, ...o.same].sort((a, b) => TOP_ORDER.indexOf(a) - TOP_ORDER.indexOf(b));
/**
 * The top two of the options of a quote made at hour `t`: { count: how many different roads there are, two: [option, option]
 * (fewer if there are fewer), at: which of them is picked }. `chosen` = the route kind the player has picked already, or null;
 * it is always one of them. A trail beside a road, the same line on the map and as quick, is not a second road: the safer of
 * the two stands for both.
 */
export function topTwo(options, t, chosen = null) {
  const rows = [];
  for (const o of options.filter((x) => !x.dup)) {
    const i = rows.findIndex((r) => asQuick(r, o.etaH, o.wear, t) && sameGround(r.road, o.road));
    if (i < 0) { rows.push(o); continue; }
    const [best, rest] = o.danger && o.danger.chance < rows[i].danger.chance ? [o, rows[i]] : [rows[i], o];
    rows[i] = { ...best, same: [...best.same, rest.kind, ...rest.same] };
  }
  const of = (k) => rows.find((o) => o.kind === k || o.same.includes(k)), two = [];
  for (const k of TOP_ORDER) { const o = of(k); if (o && two.length < 2 && !two.includes(o)) two.push(o); }
  const mine = chosen && of(chosen);
  if (mine && !two.includes(mine)) two[1] = mine;
  return { count: rows.length, two, at: mine ? two.indexOf(mine) : 0 };
}

export function progress(state, wagonUid, now) {
  const currentNow = Number.isFinite(Number(now)) ? Number(now) : 0;
  const wagon = Array.isArray(state?.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon) return { fraction: 0, lon: 0, lat: 0, arrived: false };

  if (!wagon.trip) {
    const p = (wagon.location && lonLatOf(wagon.location)) || [0, 0];
    return { fraction: 1, lon: p[0], lat: p[1], arrived: Boolean(wagon.location) };
  }

  const fraction = fractionAt(wagon.trip, currentNow);
  const { lon, lat } = tripPoint(wagon.trip, currentNow);
  const arrived = currentNow >= (Number(wagon.trip.eta_h) || 0);
  if (arrived) {
    wagon.location = wagon.trip.to;
    wagon.trip = null;
  }
  return { fraction, lon, lat, arrived };
}
