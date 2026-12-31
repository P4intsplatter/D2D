import { skillLevelFromXp } from "./progression.js";

/* The owner's rule (30 Dec 2026): five or six outlaws come only for a wagon larger than a Buckboard. A gang is one more than its strength. */
export const SMALL_WAGON = { type: "buckboard", strength: 3 };
const tooMany = (ev, wagon) => wagon?.type_id === SMALL_WAGON.type && Number(ev.effects?.outlaw_strength) > SMALL_WAGON.strength;
/* Every gang of the mountains is too many for it, so there it meets those of the forest. */
const SMALL_GANGS_FROM = { mountain: "forest" };

let eventsList = [];
let eventsById = new Map();
let townsById = new Map();

export function init(data) {
  eventsList = [];
  eventsById = new Map();
  townsById = new Map();

  if (!data || typeof data !== "object") return;

  if (Array.isArray(data.events)) {
    for (const ev of data.events) {
      if (ev && ev.id) {
        const copy = {
          ...ev,
          terrains: Array.isArray(ev.terrains) ? [...ev.terrains] : [],
          effects: ev.effects && typeof ev.effects === "object" ? { ...ev.effects } : {},
        };
        eventsList.push(copy);
        eventsById.set(copy.id, copy);
      }
    }
  }

  if (Array.isArray(data.towns)) {
    for (const t of data.towns) {
      if (t && t.id) {
        townsById.set(t.id, { ...t });
      }
    }
  }
}

function getTrailcraftLevel(state) {
  const xp = Number(state?.skills?.trailcraft) || 0;
  return skillLevelFromXp("trailcraft", xp);
}

function pickWeightedEvent(candidates, rng) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  let totalWeight = 0;
  for (const c of candidates) {
    const w = Number(c.weight);
    if (Number.isFinite(w) && w > 0) totalWeight += w;
  }
  if (totalWeight <= 0) return null;

  let roll = rng() * totalWeight;
  for (const c of candidates) {
    const w = Number(c.weight);
    if (!Number.isFinite(w) || w <= 0) continue;
    roll -= w;
    if (roll <= 0) return c;
  }
  return candidates[candidates.length - 1];
}

// `ground`: the terrain an outlaw event was picked for (the shootout's scene)
const toRolled = (def, frac, triggerH) => ({
  id: def.id, type: def.type, name: def.name, message_id: def.message_id,
  fraction: frac, trigger_h: triggerH, effects: { ...def.effects }, resolved: false, ...(def.ground ? { ground: def.ground } : {}),
});

// a key of `parts` ({ key: weight }) picked in proportion to its weight
function pickPart(parts, rng) {
  const entries = Object.entries(parts).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
  return entries[entries.length - 1][0];
}

/**
 * One event along the road (2.0-alpha.17): weather, outlaws or unrest in proportion to the road's danger of each, and
 * for weather the terrain whose weather the road has, for outlaws the ground it crosses. River events are paused until
 * fords place them at real crossings (alpha.19): road terrain is never "river".
 */
function pickAlongRoad(danger, rng, wagon) {
  const weatherTotal = Object.values(danger.weather || {}).reduce((a, b) => a + b, 0);
  const cat = pickPart({ weather: weatherTotal, outlaw: danger.outlaw, unrest: danger.unrest }, rng);
  if (!cat) return null;
  const ofType = eventsList.filter((ev) => ev.type === cat && !tooMany(ev, wagon));
  if (cat === "unrest") return pickWeightedEvent(ofType, rng);
  const terrain = pickPart((cat === "outlaw" && danger.ground) || danger.weather || {}, rng);
  const on = (t) => ofType.filter((ev) => ev.terrains.includes(t));
  let here = on(terrain);
  if (!here.length && cat === "outlaw") here = on(SMALL_GANGS_FROM[terrain]);
  const ev = pickWeightedEvent(here.length ? here : ofType, rng);
  return cat === "outlaw" && ev && terrain ? { ...ev, ground: terrain } : ev;
}

/**
 * Roll what will happen on a trip, at departure. With `danger` (travel.roadDanger, 2.0-alpha.17) the chance comes
 * from the road: `danger.chance` (before trailcraft) times trailcraftFactor; a second event at a quarter of that.
 * Without it (roads saved before alpha.17, or no road data) as before: 40% less 3 points a trailcraft level, by the
 * destination's terrain.
 */
export function rollEvents(state, wagonUid, now, rng, danger = null, trailcraftFactor = 1) {
  if (!state || typeof state !== "object" || typeof rng !== "function") {
    return [];
  }

  const wagon = Array.isArray(state.wagons)
    ? state.wagons.find((w) => w && w.uid === wagonUid)
    : null;
  const trip = wagon?.trip;
  if (!trip || typeof trip !== "object") {
    return [];
  }

  if (danger && Number.isFinite(danger.chance)) {
    const departH = Number.isFinite(Number(now)) ? Number(now) : Number(trip.depart_h) || 0;
    const durationH = Math.max(1, (Number(trip.eta_h) || departH + 1) - departH);
    const p = Math.max(0, Math.min(0.95, danger.chance * trailcraftFactor));
    const rolled = [];
    if (rng() < p) {
      const first = pickAlongRoad(danger, rng, wagon);
      if (first) { const frac = 0.25 + rng() * 0.45; rolled.push(toRolled(first, frac, Math.round(departH + durationH * frac))); }
      if (durationH >= 3 && rng() < p * 0.25) {
        const second = pickAlongRoad(danger, rng, wagon);
        if (second) { const frac = 0.72 + rng() * 0.2; rolled.push(toRolled(second, frac, Math.round(departH + durationH * frac))); }
      }
    }
    rolled.sort((a, b) => a.trigger_h - b.trigger_h);
    trip.events = rolled;
    return rolled;
  }

  const destTown = trip.to ? townsById.get(trip.to) : null;
  const terrain = destTown?.terrain || trip.terrain || null;

  const candidates = eventsList.filter((ev) => {
    if (tooMany(ev, wagon)) return false;
    if (ev.type === "unrest") return false; // unrest follows the road's danger areas only
    if (!Array.isArray(ev.terrains) || ev.terrains.length === 0) return true;
    return terrain ? ev.terrains.includes(terrain) : true;
  });

  if (candidates.length === 0) return [];

  const departH = Number.isFinite(Number(now))
    ? Number(now)
    : Number(trip.depart_h) || 0;
  const etaH = Number(trip.eta_h) || departH + 1;
  const durationH = Math.max(1, etaH - departH);

  const trailcraftLvl = getTrailcraftLevel(state);
  const baseEventChance = Math.max(0.10, 0.40 - trailcraftLvl * 0.03);

  const rolled = [];
  if (rng() < baseEventChance) {
    const first = pickWeightedEvent(candidates, rng);
    if (first) {
      const frac = 0.25 + rng() * 0.45;
      const triggerH = Math.round(departH + durationH * frac);
      rolled.push({
        id: first.id,
        type: first.type,
        name: first.name,
        message_id: first.message_id,
        fraction: frac,
        trigger_h: triggerH,
        effects: { ...first.effects },
        resolved: false,
      });
    }

    const secondChance = Math.max(0.03, 0.10 - trailcraftLvl * 0.01);
    if (durationH >= 3 && rng() < secondChance) {
      const second = pickWeightedEvent(candidates, rng);
      if (second) {
        const frac = 0.72 + rng() * 0.2;
        const triggerH = Math.round(departH + durationH * frac);
        rolled.push({
          id: second.id,
          type: second.type,
          name: second.name,
          message_id: second.message_id,
          fraction: frac,
          trigger_h: triggerH,
          effects: { ...second.effects },
          resolved: false,
        });
      }
    }
  }

  rolled.sort((a, b) => a.trigger_h - b.trigger_h);
  trip.events = rolled;
  return rolled;
}

export function applyEvent(state, wagonUid, event) {
  if (!state || typeof state !== "object") {
    return { log: "" };
  }

  const wagon = Array.isArray(state.wagons)
    ? state.wagons.find((w) => w && w.uid === wagonUid)
    : null;

  const evDef = event?.id ? eventsById.get(event.id) : null;
  const effects =
    event?.effects && typeof event.effects === "object"
      ? event.effects
      : evDef?.effects && typeof evDef.effects === "object"
      ? evDef.effects
      : {};

  const eventName = event?.name || evDef?.name || event?.id || "Trail Event";
  const parts = [eventName];

  if (wagon && Number.isFinite(Number(effects.damage)) && Number(effects.damage) > 0) {
    const dmg = Math.round(Number(effects.damage));
    const currentHp = Number.isFinite(Number(wagon.hp)) ? Number(wagon.hp) : 100;
    wagon.hp = Math.max(0, currentHp - dmg);
    parts.push(`wagon took ${dmg} damage (HP: ${wagon.hp})`);
  }

  if (Number.isFinite(Number(effects.outlaw_strength)) && Number(effects.outlaw_strength) > 0) {
    const str = Number(effects.outlaw_strength);
    parts.push(`outlaw threat strength ${str}`);
    if (wagon && wagon.trip && typeof wagon.trip === "object") {
      wagon.trip.pendingCombat = {
        outlawStrength: str,
        eventId: event?.id || evDef?.id || null,
        ground: event?.ground || null,
      };
    }
  }

  if (Number.isFinite(Number(effects.speed_mult)) && Number(effects.speed_mult) > 0) {
    const dur = Number(effects.duration_min) || 0;
    parts.push(
      dur > 0
        ? `speed x${Number(effects.speed_mult)} for ${dur}m`
        : `speed x${Number(effects.speed_mult)}`
    );
  }

  if (Number.isFinite(Number(effects.delay_h)) && Number(effects.delay_h) > 0) {
    parts.push(`delayed ${Number(effects.delay_h)} hours`); // sim.js adds the wait to the trip
  }

  if (Number.isFinite(Number(effects.spoil_mult)) && Number(effects.spoil_mult) > 0) {
    parts.push(`spoilage x${Number(effects.spoil_mult)}`);
  }

  if (event && typeof event === "object") {
    event.resolved = true;
    if (!Number.isFinite(Number(event.trigger_h)) && wagon?.trip) {
      event.trigger_h = Number(wagon.trip.depart_h) || 0;
    }
    if (effects.duration_min && !event.end_h && wagon?.trip) {
      const startH = Number(event.trigger_h) || Number(wagon.trip.depart_h) || 0;
      event.end_h = startH + Number(effects.duration_min) / 60;
    }
  }

  const logEntry = parts.join(" — ");
  if (!Array.isArray(state.log)) {
    state.log = [];
  }
  state.log.push(logEntry);

  return { log: logEntry };
}
