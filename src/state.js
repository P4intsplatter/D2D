import { STARTING_CASH, MARKET_VOLUME, START_TOWN, mulberry32 } from "./config.js";
import { sanitize as sanitizeSeen } from "./seen.js";
import { newClock, HOURS_PER_DAY } from "./clock.js";
import * as world from "./world.js";
import { sanitize as sanitizeNews, add as addNews } from "./news.js";
import { sanitize as sanitizeLoading } from "./loading.js";
import * as press from "./press.js";
import { sanitize as sanitizeHats } from "./hats.js";
import { sanitize as sanitizeClothes } from "./clothes.js";
import * as rumors from "./rumors.js";
import * as soap from "./soap.js";
import * as herd from "./herd.js";
import { sanitize as sanitizeHappenings } from "./happenings.js";
import { sanitizeHomes, sanitizeLetters } from "./home.js";
import { sanitize as sanitizeFight } from "./combat.js";
import * as progression from "./progression.js";
import * as crafts from "./crafts.js";

// Version 3: the 1849 map and its new towns. Older saves are not read.
export const STORAGE_KEY = "dtd_save_v3";
export const CURRENT_VERSION = 3;

let catalog = {
  towns: [],
  economy: {},
  wagons: [],
  goods: [],
};

export function init(data) {
  if (!data || typeof data !== "object") return;
  world.init(data);
  catalog = {
    towns: Array.isArray(data.towns) ? data.towns : [],
    economy: data.economy && typeof data.economy === "object" ? data.economy : {},
    wagons: Array.isArray(data.wagons) ? data.wagons : [],
    goods: Array.isArray(data.goods) ? data.goods : [],
  };
}

function buildInitialTowns(townsList, economyMap, rng) {
  const townsState = {};
  const day0 = { clock: { hour: 0 } };
  for (const town of townsList) {
    if (!town || !town.id) continue;
    if (!world.isActive(day0, town.id)) continue; // founded later: its market is created the day it appears
    townsState[town.id] = {
      stock: world.freshStock(economyMap[town.id] || {}, world.marketScale(day0, town.id), MARKET_VOLUME, rng),
      shock: {},
    };
  }
  return townsState;
}

function buildStarterWagon(townsList) {
  const startTownId =
    townsList.find((t) => t && t.id === START_TOWN)?.id ||
    townsList[0]?.id ||
    null;
  const wagonDef =
    [...catalog.wagons].sort(
      (a, b) => (a.cost || 0) - (b.cost || 0)
    )[0] || null;
  return {
    uid: "wagon_1",
    type_id: wagonDef?.id || "buckboard",
    hp: Number(wagonDef?.durability) || 100,
    guards: 0,
    cargo: {},
    location: startTownId,
    trip: null,
  };
}

export function newGame(seed) {
  const numericSeed = Number.isFinite(Number(seed)) ? Number(seed) >>> 0 : 1;
  const rng = mulberry32(numericSeed);
  const towns = buildInitialTowns(catalog.towns, catalog.economy, rng);
  const wagon = { ...buildStarterWagon(catalog.towns), cash: STARTING_CASH }; // the starting money rides on the first wagon

  return {
    version: CURRENT_VERSION,
    seed: numericSeed,
    level: 1,
    xp: 0,
    ranks: {}, // the levels of the skills bought with skill points (progression.js)
    crafts: {}, // the crafts learned, the pieces made on the road and the ones kept for the home (crafts.js)
    trunk: [],
    collection: [],
    craftSold: {},
    wagons: [wagon],
    towns,
    contracts: { active: [], available: [] },
    seen: {},
    clock: newClock(),
    // The first midnight; sim.js's day handler reschedules itself every day after that.
    queue: [{ id: 1, at: HOURS_PER_DAY, type: "day", data: {} }],
    nextEventId: 2,
    nextJobId: 1,
    news: [],
    press: press.fresh(),
    rumors: rumors.fresh(),
    happenings: [],
    sights: [],
    gender: "male", // the player's figure in the Character Profile: male or female, chosen on the Player page
    hats: [],
    clothes: [],
    drives: 0, // times livestock was brought in dressed for it (clothes.js)
    letters: [],
    homes: [],
    log: [],
  };
}

function sanitizeClock(c) {
  const hour = Number.isFinite(Number(c?.hour)) && Number(c.hour) >= 0 ? Math.floor(Number(c.hour)) : 0;
  const speed = [0, 1, 2, 3].includes(Number(c?.speed)) ? Number(c.speed) : 1;
  const at_ms = Number(c?.at_ms); // real time up to which the clock has run (main.js save), so that a journey goes on while the game is closed
  return { hour, speed, ...(at_ms > 0 ? { at_ms } : {}) };
}

// Keep well-formed events only, in (at, id) order; guarantee a daily event is always pending.
function sanitizeQueue(q, hour) {
  const out = (Array.isArray(q) ? q : [])
    .filter((e) => e && typeof e.type === "string" && Number.isFinite(Number(e.at)) && Number.isFinite(Number(e.id)))
    .map((e) => ({ id: Math.floor(Number(e.id)), at: Math.max(0, Math.floor(Number(e.at))), type: e.type, data: e.data && typeof e.data === "object" ? JSON.parse(JSON.stringify(e.data)) : {} }))
    .sort((a, b) => a.at - b.at || a.id - b.id);
  let next = out.reduce((m, e) => Math.max(m, e.id), 0) + 1;
  if (!out.some((e) => e.type === "day")) {
    const at = (Math.floor(hour / HOURS_PER_DAY) + 1) * HOURS_PER_DAY;
    let i = out.length;
    while (i > 0 && out[i - 1].at > at) i--;
    out.splice(i, 0, { id: next++, at, type: "day", data: {} });
  }
  return { queue: out, nextEventId: next };
}

/**
 * Saves up to 2.0-alpha.20 could leave goods and money with local agents (state.holdings), which are gone from the game.
 * What they still owe the player: the money taken in, and the goods at the price paid for them (or half their base price).
 */
function owedByAgents(holdings) {
  let sum = 0;
  for (const h of Object.values(holdings && typeof holdings === "object" ? holdings : {})) {
    sum += Math.max(0, Number(h?.cash) || 0);
    for (const l of Array.isArray(h?.lots) ? h.lots : []) {
      const each = Number(l?.cost) > 0 ? Number(l.cost) : (Number(catalog.goods.find((g) => g.id === l?.good)?.base_price) || 0) * 0.5;
      sum += Math.max(0, Math.floor(Number(l?.qty) || 0)) * each;
    }
  }
  return Math.round(sum);
}

export function migrate(state) {
  if (!state || typeof state !== "object") {
    return newGame(1);
  }

  const base = newGame(state.seed ?? 1);
  // Saves from before skill points had skills that grew by themselves: their levels come back as points to spend.
  const level = Number.isFinite(Number(state.level)) ? Number(state.level) : 1;
  const oldSkills = !state.ranks && state.skills && typeof state.skills === "object";
  const skills = progression.sanitize(oldSkills ? { extraPoints: progression.fromOldSkills(state.skills, level) } : state, level);

  const migratedWagons = Array.isArray(state.wagons)
    ? state.wagons.map((w, idx) => ({
        uid: w?.uid || `wagon_${idx + 1}`,
        type_id: w?.type_id || "buckboard",
        hp: Number.isFinite(Number(w?.hp)) ? Number(w.hp) : 100,
        guards: Number.isFinite(Number(w?.guards)) ? Number(w.guards) : 0,
        cargo: w?.cargo && typeof w.cargo === "object" ? { ...w.cargo } : {},
        cash: Number.isFinite(Number(w?.cash)) ? Math.max(0, Math.round(Number(w.cash))) : 0,
        ...(w?.spoil && typeof w.spoil === "object" && Object.keys(w.spoil).length
          ? { spoil: Object.fromEntries(Object.entries(w.spoil).filter(([, v]) => Number.isFinite(Number(v)) && Number(v) >= 0).map(([k, v]) => [k, Number(v)])) }
          : {}),
        ...(w?.cost && typeof w.cost === "object"
          ? (() => {
              const c = Object.fromEntries(Object.entries(w.cost).filter(([k, v]) => Number.isFinite(Number(v)) && Number(v) > 0 && Number(w?.cargo?.[k]) > 0).map(([k, v]) => [k, Number(v)]));
              return Object.keys(c).length ? { cost: c } : {};
            })()
          : {}),
        ...(Number(w?.owed) > 0 ? { owed: Math.round(Number(w.owed)) } : {}),
        ...(Number(w?.upkeepCarry) > 0 ? { upkeepCarry: Number(w.upkeepCarry) } : {}),
        ...(Array.isArray(w?.jobs) && w.jobs.length
          ? {
              jobSince: Number(w.jobSince) || 0,
              jobs: w.jobs
                .filter((j) => j && ["buy", "sell"].includes(j.kind) && typeof j.good === "string" && Number(j.qty) >= 1)
                .map((j) => ({
                  id: Math.floor(Number(j.id)) || 0, kind: j.kind, good: j.good,
                  qty: Math.floor(Number(j.qty)), total: Math.floor(Number(j.total)) || Math.floor(Number(j.qty)),
                  done: Math.max(0, Math.floor(Number(j.done)) || 0), money: Math.max(0, Math.round(Number(j.money)) || 0),
                  carry: Math.max(0, Number(j.carry) || 0), limit: Number(j.limit) > 0 ? Math.round(Number(j.limit)) : 0,
                  status: typeof j.status === "string" ? j.status : "queued",
                  ...(j.hands ? { hands: true } : {}), ...(j.alongside ? { alongside: true } : {}),
                })),
            }
          : {}),
        ...sanitizeLoading(w),
        ...herd.sanitize(w),
        ...(typeof w?.hat === "string" ? { hat: w.hat } : {}),
        ...(w?.hatSet ? { hatSet: true } : {}),
        ...sanitizeClothes(w),
        ...crafts.sanitizeWagon(w),
        location: w?.location ?? null,
        trip: w?.trip && typeof w.trip === "object" ? { ...w.trip } : null,
      }))
    : base.wagons;

  const migratedTowns = { ...base.towns };
  if (state.towns && typeof state.towns === "object") {
    for (const [townId, tData] of Object.entries(state.towns)) {
      const existingStock = migratedTowns[townId]?.stock || {};
      migratedTowns[townId] = {
        stock:
          tData?.stock && typeof tData.stock === "object"
            ? { ...tData.stock }
            : { ...existingStock },
        shock:
          tData?.shock && typeof tData.shock === "object"
            ? { ...tData.shock }
            : {},
        ...((tData?.mood?.kind === "boom" || tData?.mood?.kind === "bust") && Number.isFinite(Number(tData.mood.until_h))
          ? { mood: { kind: tData.mood.kind, until_h: Number(tData.mood.until_h) } }
          : {}),
      };
    }
  }

  // Saves from before every wagon had its own purse kept one pool of money in state.cash: it goes on the first wagon.
  if (!migratedWagons.length) migratedWagons.push({ ...base.wagons[0] });
  if (Number.isFinite(Number(state.cash))) {
    const own = Number.isFinite(Number(state.wagons?.[0]?.cash)) ? migratedWagons[0].cash : 0;
    migratedWagons[0].cash = own + Math.max(0, Math.round(Number(state.cash)));
  }

  const settled = owedByAgents(state.holdings); // not saved again, so it is paid only once
  migratedWagons[0].cash += settled;

  const contracts =
    state.contracts && typeof state.contracts === "object"
      ? {
          active: Array.isArray(state.contracts.active) ? [...state.contracts.active] : [],
          available: Array.isArray(state.contracts.available)
            ? [...state.contracts.available]
            : [],
          ...(Number.isFinite(state.contracts.board_h) ? { board_h: state.contracts.board_h } : {}),
        }
      : { active: [], available: [] };

  const clock = sanitizeClock(state.clock);
  const q = sanitizeQueue(state.queue, clock.hour);

  const meta =
    state.meta && typeof state.meta === "object"
      ? {
          rev: Number.isFinite(Number(state.meta.rev)) ? Math.max(0, Math.floor(Number(state.meta.rev))) : 0,
          savedAt_ms: Number.isFinite(Number(state.meta.savedAt_ms)) ? Number(state.meta.savedAt_ms) : 0,
          deviceId: typeof state.meta.deviceId === "string" ? state.meta.deviceId.slice(0, 64) : "",
        }
      : null;

  const out = {
    version: CURRENT_VERSION,
    seed: Number.isFinite(Number(state.seed)) ? Number(state.seed) >>> 0 : base.seed,
    level,
    xp: Number.isFinite(Number(state.xp)) ? Number(state.xp) : 0,
    ...skills,
    ...crafts.sanitize(state),
    wagons: migratedWagons,
    towns: migratedTowns,
    contracts,
    seen: sanitizeSeen(state.seen),
    clock,
    queue: q.queue,
    news: sanitizeNews(state.news),
    press: press.sanitize(state.press),
    rumors: rumors.sanitize(state.rumors),
    happenings: sanitizeHappenings(state.happenings),
    sights: Array.isArray(state.sights) ? state.sights.filter((x) => typeof x === "string") : [],
    gender: state.gender === "female" ? "female" : "male",
    hats: sanitizeHats(state.hats),
    clothes: sanitizeHats(state.clothes), // a list of ids too
    drives: Math.max(0, Math.floor(Number(state.drives) || 0)),
    letters: sanitizeLetters(state.letters),
    ...soap.sanitize(state.soap), // the purse at Soapy Smith's stand, only while there is something in it
    ...sanitizeFight(state.fight, migratedWagons), // a fight with outlaws, only while there is one: closing the game is no way out of it
    homes: sanitizeHomes(state.homes),
    nextJobId: Number.isFinite(Number(state.nextJobId)) && Number(state.nextJobId) >= 1 ? Math.floor(Number(state.nextJobId)) : 1,
    nextEventId: Math.max(q.nextEventId, Number.isFinite(Number(state.nextEventId)) ? Math.floor(Number(state.nextEventId)) : 0),
    log: Array.isArray(state.log) ? [...state.log] : [],
    ...(meta ? { meta } : {}),
  };
  if (settled > 0) addNews(out, clock.hour, "trade", `Your local agents have closed their books and paid you $${settled.toLocaleString("en-US")} for the goods and money they held.`);
  const free = oldSkills ? progression.points(out).left : 0;
  if (free > 0) addNews(out, clock.hour, "level", `Skills are now bought with points. For what you had learned you have ${free} to spend, under Freight.`);
  return out;
}

function getStorage() {
  return typeof globalThis !== "undefined" && globalThis.localStorage
    ? globalThis.localStorage
    : null;
}

/**
 * Save to localStorage. With a stamp {now, deviceId} the live state also gets meta
 * {rev, savedAt_ms, deviceId}: used to compare saves from different devices.
 */
export function save(state, stamp) {
  const storage = getStorage();
  if (!storage) return false;
  if (stamp && typeof stamp === "object") {
    const prev = state.meta && typeof state.meta === "object" ? state.meta : {};
    state.meta = {
      rev: (Number(prev.rev) || 0) + 1,
      savedAt_ms: Number(stamp.now) || 0,
      deviceId: String(stamp.deviceId || prev.deviceId || ""),
    };
  }
  const normalized = migrate(state);
  storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return true;
}

export function load() {
  const storage = getStorage();
  if (!storage) return null;
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (Number(parsed.version) !== CURRENT_VERSION) return null; // saves from before the 1849 map are not read
    return migrate(parsed);
  } catch {
    return null;
  }
}