// travel.js: pure. Trips along the road network (routes.js). Positions are [lon, lat]; distances are the map's road km,
// shown to the player in miles. Speed (wagon, terrain, skills, events) is unchanged from before the map freeze: road
// attributes such as grades, seasons and ferries are Milestone 4.2 (docs/MAP.md).
import * as world from "./world.js";
import * as routes from "./routes.js";
import { dateOf } from "./clock.js";
import { skillBonus } from "./progression.js";
import { canTravel } from "./repair.js";

const KM = routes.KM_PER_MILE;
let townsById = new Map();
let wagonsById = new Map();
const memo = new Map(); // `${year}|${from}|${to}` -> road (or null); roads never change within a year

export function init(data) {
  world.init(data);
  townsById = new Map();
  wagonsById = new Map();
  memo.clear();
  if (!data || typeof data !== "object") return;
  if (Array.isArray(data.towns)) for (const town of data.towns) if (town && town.id) townsById.set(town.id, { ...town });
  if (Array.isArray(data.wagons)) for (const wagon of data.wagons) if (wagon && wagon.id) wagonsById.set(wagon.id, { ...wagon });
  routes.init(data.roads || null); // without road data (some engine tests) trips run in straight lines
}

const yearAt = (now) => dateOf(Number(now) || 0).year;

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

/** The road between two towns in the year of game hour `now`, or null if none is open. */
export function roadBetween(fromId, toId, now) {
  const year = yearAt(now);
  const key = `${year}|${fromId}|${toId}`;
  if (memo.has(key)) return memo.get(key);
  let road = null;
  if (fromId !== toId && lonLatOf(fromId) && lonLatOf(toId)) {
    road = routes.loaded() ? routes.find(year, fromId, toId) : routes.straight(lonLatOf(fromId), lonLatOf(toId), "t:" + fromId, "t:" + toId);
  }
  if (memo.size > 5000) memo.clear();
  memo.set(key, road);
  return road;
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

const hoursFor = (miles, mph) => Math.max(1, Math.ceil(miles / Math.max(0.5, mph)));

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

const fractionAt = (trip, now) => {
  const span = Math.max(1, (Number(trip.eta_h) || 0) - (Number(trip.depart_h) || 0));
  return Math.max(0, Math.min(1, (Number(now) - (Number(trip.depart_h) || 0)) / span));
};

/** Where a travelling wagon is at game hour `now`: { lon, lat }. */
export function tripPoint(trip, now) {
  const road = roadOf(trip);
  const p = routes.pointAt(road, fractionAt(trip, now) * road.km) || [road.pts[0], road.pts[1]];
  return { lon: p[0], lat: p[1] };
}

/** Miles covered on one trip in all (every leg, if it was rerouted): used for experience on arrival. */
export function tripMiles(trip) {
  return (Number(trip.milesBefore) || 0) + roadOf(trip).km / KM;
}

/** The road a wagon would take to `toId` from where it is now (parked or on the road), or null. */
function roadFrom(wagon, toId, now) {
  if (!wagon.trip) return wagon.location ? roadBetween(wagon.location, toId, now) : null;
  const road = roadOf(wagon.trip), here = fractionAt(wagon.trip, now) * road.km;
  if (!routes.loaded()) {
    const p = routes.pointAt(road, here), b = lonLatOf(toId);
    return p && b ? routes.straight(p, b, null, "t:" + toId) : null;
  }
  return routes.fromRoad(yearAt(now), road, here, toId);
}

function check(state, wagonUid, toId) {
  if (!state || typeof state !== "object") return "INVALID_STATE";
  const wagon = Array.isArray(state.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon) return "WAGON_NOT_FOUND";
  if (!toId || !townsById.has(toId)) return "INVALID_DESTINATION";
  if (!world.isActive(state, toId)) return "TOWN_NOT_FOUNDED";
  return null;
}

export function startTrip(state, wagonUid, toId, now = state?.clock?.hour) {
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

  const road = roadBetween(fromId, toId, currentNow);
  if (!road) return { ok: false, etaH: 0, error: "NO_ROAD" };
  const miles = road.km / KM;
  const durationH = hoursFor(miles, speedFor(state, wagonUid, townsById.get(toId).terrain));
  const etaH = currentNow + durationH;

  wagon.location = null;
  wagon.trip = { from: fromId, to: toId, depart_h: currentNow, eta_h: etaH, events: [], road };
  return { ok: true, etaH, miles };
}

/**
 * Send a wagon that is on the road to a different town. The new leg starts where the wagon is now: it carries on or
 * turns back to a junction on its road, then takes the shortest open road. Events that already happened stay; the
 * rest are dropped (the caller rolls new ones for the new leg).
 */
export function reroute(state, wagonUid, toId, now = state?.clock?.hour) {
  const t = Number.isFinite(Number(now)) ? Number(now) : 0;
  const wagon = Array.isArray(state?.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon) return { ok: false, etaH: 0, error: "WAGON_NOT_FOUND" };
  const old = wagon.trip;
  if (!old) return { ok: false, etaH: 0, error: "NOT_TRAVELLING" };
  const bad = check(state, wagonUid, toId);
  if (bad) return { ok: false, etaH: 0, error: bad };
  if (toId === old.to) return { ok: false, etaH: 0, error: "SAME_DESTINATION" };

  const here = tripPoint(old, t);
  const legDone = fractionAt(old, t) * roadOf(old).km / KM;
  const road = roadFrom(wagon, toId, t);
  if (!road) return { ok: false, etaH: 0, error: "NO_ROAD" };
  const miles = road.km / KM;
  const durationH = hoursFor(miles, speedFor(state, wagonUid, townsById.get(toId).terrain));
  const fired = (old.events || []).filter((e) => e && e.resolved);
  wagon.trip = {
    from: old.from,
    to: toId,
    origin: here,
    milesBefore: (Number(old.milesBefore) || 0) + legDone,
    depart_h: t,
    eta_h: t + durationH,
    events: fired,
    road,
  };
  return { ok: true, etaH: t + durationH, miles };
}

/**
 * What a trip would take from where the wagon is now (parked or on the road). Changes nothing.
 * { distanceMiles, etaH, road } or, when no road is open, { distanceMiles: null, etaH: null, road: null, error: 'NO_ROAD' }.
 */
export function quote(state, wagonUid, toId, now = state?.clock?.hour) {
  const t = Number.isFinite(Number(now)) ? Number(now) : 0;
  const wagon = Array.isArray(state?.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon || !toId || !townsById.has(toId)) return { distanceMiles: 0, etaH: t, road: null };
  if (wagon.location === toId && !wagon.trip) return { distanceMiles: 0, etaH: t, road: null };
  const road = roadFrom(wagon, toId, t);
  if (!road) return { distanceMiles: null, etaH: null, road: null, error: "NO_ROAD" };
  const miles = road.km / KM;
  return { distanceMiles: miles, etaH: t + hoursFor(miles, speedFor(state, wagonUid, townsById.get(toId).terrain)), road };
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
