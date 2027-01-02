import * as haul from "./haul.js";
import * as herd from "./herd.js";
import * as hats from "./hats.js";
import { MARKET_VOLUME } from "./config.js";
import { HOURS_PER_DAY } from "./clock.js";
import { boon } from "./progression.js";
import { townStatus, isBoomtown, alwaysBooms, neverBusts, lift } from "./status.js";
import { cashOf, earn } from "./purse.js";
import * as world from "./world.js";


let goodsById = new Map();
let economyByTown = {};
let wagonsById = new Map();

export function init(data) {
  world.init(data);
  herd.init(data);
  goodsById = new Map();
  economyByTown = {};
  wagonsById = new Map();

  if (!data || typeof data !== "object") return;

  if (Array.isArray(data.goods)) {
    for (const g of data.goods) {
      if (g && g.id) {
        goodsById.set(g.id, { ...g });
      }
    }
  }

  if (data.economy && typeof data.economy === "object") {
    economyByTown = data.economy;
  }

  if (Array.isArray(data.wagons)) {
    for (const w of data.wagons) {
      if (w && w.id) {
        wagonsById.set(w.id, { ...w });
      }
    }
  }
}

// Market tuning in one place (tools/playtest.js can override these for balance runs).
export const TUNING = {
  priceMin: 0.6,    // cheapest a good gets when a town is flooded with it (multiple of base price)
  priceMax: 1.7,    // dearest when a town has none
  priceExp: 0.55,   // how sharply price follows stock
  demandCap: 0.2,   // extra price pressure in towns that consume more than they produce (capped by this value)
  sellMult: 0.45,   // what a town pays you, as a share of its buy price (the dealer's cut). Money is very sensitive to it; see docs/BALANCE.md
  makerMult: 0.75,  // everyday goods cost this much less in a town that makes them, so they sell at a profit elsewhere (not goods marked "precious")
  // Finite markets: a town buys only as fast as its docks (world.dockRate) and wagon crews can unload, every unit sold
  // raises its shelf and lowers the next unit's price, and its warehouse (world.TUNING.storage*) can fill up.
  volume: MARKET_VOLUME, // market size: multiplies every town's production and consumption in economy.json (set in config.js)
  depthFloor: 3,    // minimum baseline stock (units) for any good a town deals in
  driftK: 0.3,      // per game-day pull of stock toward its baseline (regional trade refilling shelves)
  shockPerDay: 0.08,           // chance per town per game-day of a market shock
  // Town moods (see status.js). A mood changes the whole town's price level and how full its shelves are.
  moodPerDay: 0.006,           // chance per town per game-day that a boom or bust begins (half of that for boomtowns, which can only go bust; hub towns only ever boom)
  moodMinDays: 30,             // a mood lasts this many game-days at least ...
  moodMaxDays: 60,             // ... and at most: long enough for a player to plan around
  boomPrice: 1.25,             // boom: every price (what you pay and what you are paid) is this much higher
  bustPrice: 0.7,              // bust: every price is this much lower
  boomStock: 1.6,              // boom: goods the town produces stock up to this many times the normal level
  bustStock: 0.3,              // bust: every good stocks up to only this share of the normal level
  boomOnset: 1.4,              // when a boom begins, producers' shelves jump by this much at once
  bustOnset: 0.4,              // when a bust begins, every shelf drops to this share at once
  bustLuxury: 2.0,             // bust: luxury goods the town deals in pile up to this many times the normal shelf (families sell what they can to eat) ...
  bustStockCap: { parlor_organs: 5 }, // goods a bust town never holds more than this many of, whatever the distress sales (a melodeon is worth $400+ and took a buckboard load to a boom town)
  bustLuxuryOnset: 1.5,        // ... and a bust brings at least this many times the normal shelf at once. The glut makes them cheap.
};

/**
 * Price level and shelf size for a town's current status: { price, stock(prodUnits) }. `raised` (0 to 1, status.lift) is how
 * far the player's gifts have brought an ordinary town toward a boom.
 */
function moodEffects(status, prod, luxury = false, raised = 0) {
  if (status === "bust" && luxury) return { price: TUNING.bustPrice, stock: 1 }; // not scarce: the glut is what makes them cheap
  if (status === "bust") return { price: TUNING.bustPrice, stock: TUNING.bustStock };
  const share = status === "boom" ? 1 : raised;
  return { price: 1 + (TUNING.boomPrice - 1) * share, stock: prod > 0 ? 1 + (TUNING.boomStock - 1) * share : 1 };
}

function getStockAndDemand(state, townId, goodId) {
  const townState = state?.towns?.[townId];
  const stock = Number.isFinite(Number(townState?.stock?.[goodId]))
    ? Math.max(0, Number(townState.stock[goodId]))
    : 0;
  const rates = economyByTown?.[townId]?.[goodId] || {};
  const scale = world.marketScale(state, townId);
  const prod = (Number(rates.prod) || 0) * TUNING.volume * scale;
  const cons = (Number(rates.cons) || 0) * TUNING.volume * scale;
  const near = (Number(rates.near) || 0) * TUNING.volume * scale; // brought in from sources close by (data/gen_economy.js)
  const normalBaseline = Math.max(TUNING.depthFloor, (prod + cons) * 4);
  // the mood scales the shelves, so the price ratio below stays neutral and the mood sets the price level
  const lux = goodsById.get(goodId)?.category === "luxury";
  const baselineStock = normalBaseline * moodEffects(townStatus(state, townId, state?.clock?.hour), prod, lux, lift(state, townId)).stock;
  const demandPressure = cons > prod + near ? 1 + Math.min(TUNING.demandCap, (cons - prod - near) / Math.max(1, normalBaseline)) : 1;
  return { stock, prod, cons, near, normalBaseline, baselineStock, demandPressure };
}

/** The price level of a good where it is made. Precious goods (goods.json) pay only on long hauls, so they have no such discount. */
const makerLevel = (good, prod) => (prod > 0 && !good.precious ? TUNING.makerMult : 1);

function getActiveShockMult(townState, goodId, now) {
  const shock = townState?.shock?.[goodId];
  if (!shock || typeof shock !== "object") return 1;
  const untilH = Number(shock.until_h) || 0;
  if (untilH > 0 && now >= untilH) return 1;
  const mult = Number(shock.mult);
  return Number.isFinite(mult) && mult > 0 ? mult : 1;
}

/** `hat` is the id of the hat the dealer sees (hats.js), or null: the ledger and other towns' prices have none. */
export function getPrice(state, townId, goodId, side = "buy", hat = null) {
  return priceAt(state, townId, goodId, side, undefined, hat);
}

// The town's share on each side: what it pays you (sell) and what it charges (buy), with the skills and the hat.
// A Vaquero does better on both sides with livestock and in the General Store (food, cloth and medicine), a Sharpshooter buys guns for less.
// However good the dealer, a town never pays more than PAYS_AT_MOST of what it charges, or goods could be sold back where they were bought.
// A hat helps up to that line and no further: it never makes either price worse.
const PAYS_AT_MOST = 0.95;
const STORE = new Set(["food", "textile", "medicine"]);
function sideShare(state, good, side, hatEdge = 0) {
  const cat = good.category, deal = cat === "livestock" ? boon(state, "animal_handling", "livestock") : STORE.has(cat) ? boon(state, "animal_handling", "store") : 0;
  const guns = cat === "weapon" ? boon(state, "marksmanship", "guns") : 0;
  const bare = (1 - boon(state, "bargaining", "buy")) * (1 - deal) * (1 - guns), pays = (TUNING.sellMult + boon(state, "bargaining", "sell")) * (1 + deal);
  const charges = Math.max(bare * (1 - hatEdge), Math.min(pays / PAYS_AT_MOST, bare));
  return side !== "sell" ? charges : Math.min(pays * (1 + hatEdge), charges * PAYS_AT_MOST);
}

/** The unit price at a given shelf level (default: the town's current stock). Used to price a lot unit by unit. */
export function priceAt(state, townId, goodId, side, stockOverride, hat = null) {
  const good = goodsById.get(goodId);
  if (!good) return 0;

  const basePrice = Math.max(1, Number(good.base_price) || 1);
  const sd = getStockAndDemand(state, townId, goodId);
  const { baselineStock, demandPressure } = sd;
  const stock = stockOverride === undefined ? sd.stock : Math.max(0, stockOverride);

  // Price rises as stock falls relative to baseline stock / demand
  const ratio = baselineStock / Math.max(1, stock + baselineStock * 0.25);
  const clampedRatio = Math.max(TUNING.priceMin, Math.min(TUNING.priceMax, Math.pow(ratio, TUNING.priceExp)));
  const shockMult = getActiveShockMult(state?.towns?.[townId], goodId, state?.clock?.hour ?? 0);

  const sideMult = sideShare(state, good, side, hats.edge(hat, goodId));

  const statusNow = townStatus(state, townId, state?.clock?.hour);
  const moodMult = moodEffects(statusNow, 0, false, lift(state, townId)).price;
  // A capped good in a bust town stays at the cheap glut price however few are on the shelf, so the cap limits how
  // many you can take, not how cheap they are.
  const bustCapped = statusNow === "bust" && Number(TUNING.bustStockCap?.[goodId]) >= 0;
  const rawPrice = basePrice * makerLevel(good, sd.prod) * (bustCapped ? TUNING.priceMin : clampedRatio) * demandPressure * shockMult * moodMult * sideMult;
  return Math.max(1, Math.round(rawPrice));
}

/**
 * What a good usually costs (or pays) in a town: its price with the shelf where it settles by itself and no shock.
 * `status` is the town's condition to assume, by default its ordinary one. For judging rumors, and for the balance bot.
 */
export function usualPrice(state, townId, goodId, side = "buy", status = alwaysBooms(state, townId) ? "boom" : "normal") {
  const good = goodsById.get(goodId);
  if (!good) return 0;
  const { prod, cons, near, normalBaseline, demandPressure } = getStockAndDemand(state, townId, goodId);
  const lux = good.category === "luxury", mood = moodEffects(status, prod, lux, lift(state, townId));
  const baseline = normalBaseline * mood.stock;
  let qEq = baseline + (prod * mood.stock - (cons - near) * (status === "bust" ? TUNING.bustStock : 1)) / TUNING.driftK;
  if (status === "bust" && lux) qEq = normalBaseline * TUNING.bustLuxury;
  const keep = 1 - Math.max(0, Number(good.perish) || 0), pull = 1 - Math.exp(-TUNING.driftK);
  const stock = Math.max(0, (keep * pull * qEq) / (1 - keep * (1 - pull))); // where the daily step comes to rest
  const ratio = Math.pow(baseline / Math.max(1, stock + baseline * 0.25), TUNING.priceExp);
  const sideMult = sideShare(state, good, side);
  return Math.max(1, Math.round(Math.max(1, Number(good.base_price) || 1) * makerLevel(good, prod) * Math.max(TUNING.priceMin, Math.min(TUNING.priceMax, ratio)) * demandPressure * mood.price * sideMult));
}

function getActiveSpoilMult(state, now) {
  let mult = 1;
  if (Array.isArray(state?.wagons)) {
    for (const w of state.wagons) {
      const evs = w?.trip?.events;
      if (!Array.isArray(evs)) continue;
      for (const ev of evs) {
        if (!ev) continue;
        const startH = Number(ev.trigger_h ?? w.trip.depart_h ?? 0);
        const durMin = Number(ev.effects?.duration_min ?? ev.duration_min ?? 0);
        const endH = durMin > 0 ? startH + durMin / 60 : Number(w.trip.eta_h ?? now);
        const active = now >= startH && now <= endH;
        const spoil = Number(ev.effects?.spoil_mult ?? ev.spoil_mult);
        if (active && Number.isFinite(spoil) && spoil > 0) {
          mult *= spoil;
        }
      }
    }
  }
  return mult;
}

function pruneExpiredShocks(townState, now) {
  if (townState.mood && !(Number(townState.mood.until_h) > now)) delete townState.mood;
  if (!townState.shock || typeof townState.shock !== "object") {
    townState.shock = {};
    return;
  }
  for (const [goodId, shock] of Object.entries(townState.shock)) {
    const untilH = Number(shock?.until_h) || 0;
    if (untilH <= now) {
      delete townState.shock[goodId];
    }
  }
}

// Maybe start a boom or bust (one daily roll). Boomtowns are
// already booming, so for them it can only be a bust, at half the rate. The shelves change at once.
// Goods a bust town can never hold more than a few of (TUNING.bustStockCap).
function applyBustCaps(townState) {
  if (!townState || !townState.stock) return;
  for (const [goodId, cap] of Object.entries(TUNING.bustStockCap || {})) {
    if (Number(townState.stock[goodId]) > cap) townState.stock[goodId] = cap;
  }
}

function maybeStartMood(state, townId, townState, now, rng, days) {
  if (!rng) return;
  const cur = townState.mood;
  if (cur && Number(cur.until_h) > now) return;
  const tagged = isBoomtown(townId);
  const hub = neverBusts(state, townId); // historic hubs and a town with a patron: for them a mood can only be a boom
  if (hub && alwaysBooms(state, townId)) return; // nothing left to begin
  const p = (1 - Math.pow(1 - TUNING.moodPerDay, days)) * (tagged && !hub ? 0.5 : 1);
  if (rng() >= p) return;
  const kind = hub ? "boom" : tagged ? "bust" : (rng() < 0.5 ? "boom" : "bust");
  const span = TUNING.moodMinDays + rng() * (TUNING.moodMaxDays - TUNING.moodMinDays);
  townState.mood = { kind, until_h: now + Math.round(span * HOURS_PER_DAY) };
  const afterOnset = () => { if (kind === "bust") applyBustCaps(townState); };
  for (const [goodId, rates] of Object.entries(economyByTown[townId] || {})) {
    const prod = Number(rates?.prod) || 0;
    if (!townState.stock) continue;
    if (kind === "bust" && goodsById.get(goodId)?.category === "luxury") {
      const depth = Math.max(TUNING.depthFloor, (prod + (Number(rates?.cons) || 0) * 1) * 4);
      townState.stock[goodId] = Math.max(Number(townState.stock[goodId]) || 0, Math.round(depth * TUNING.bustLuxuryOnset * 100) / 100);
      continue;
    }
    const f = kind === "bust" ? TUNING.bustOnset : (prod > 0 ? TUNING.boomOnset : 1);
    if (f !== 1 && Number(townState.stock[goodId]) > 0) {
      townState.stock[goodId] = Math.round(Number(townState.stock[goodId]) * f * 100) / 100;
    }
  }
  afterOnset();
}

function maybeTriggerTownShock(townId, townState, now, rng, chance) {
  if (!rng) return;
  const econ = economyByTown[townId];
  if (!econ || typeof econ !== "object") return;
  const goodIds = Object.keys(econ);
  if (goodIds.length === 0) return;

  // one daily roll (drought, strike, gold strike, etc.)
  if (rng() >= chance) return;

  const goodId = goodIds[Math.floor(rng() * goodIds.length)];
  const good = goodsById.get(goodId);
  const roll = rng();
  if (townState.shock[goodId]?.ev) return; // an event has hold of this good (happenings.js)

  let mult = 1.35;
  if (good?.category === "ore" && roll > 0.55) {
    // Gold/ore strike: supply surge lowers price slightly
    mult = 0.7;
    townState.stock[goodId] = (Number(townState.stock[goodId]) || 0) + 15;
  } else if (roll < 0.5) {
    // Drought / strike shortage: price spike & stock drop
    mult = 1.45;
    townState.stock[goodId] = Math.max(0, (Number(townState.stock[goodId]) || 0) - 10);
  } else {
    // Surplus / bumper harvest
    mult = 0.75;
    townState.stock[goodId] = (Number(townState.stock[goodId]) || 0) + 12;
  }

  townState.shock[goodId] = {
    mult,
    until_h: now + HOURS_PER_DAY * 3,
  };
}

/** A town's market the day it is founded: shelves at about their normal level, a little random. */
export function freshTown(state, townId, rng) {
  return { stock: world.freshStock(economyByTown[townId] || {}, world.marketScale(state, townId), TUNING.volume, rng), shock: {} };
}

/**
 * One game day of market life, run by the scheduler at every midnight (see sim.js). Town stock drifts toward
 * its baseline, moods and shocks are rolled, sell-price holds and visit totals end, and cargo on wagons spoils.
 * It always advances exactly one day, so any number of days passed at once gives the same world as one at a time.
 * `rng` should come from clock.rngFor(seed, 'market', hour).
 */
export function dayStep(state, rng) {
  if (!state || typeof state !== "object") return;
  const now = Number(state.clock?.hour) || 0;
  const DAYS = 1;
  if (!state.towns || typeof state.towns !== "object") state.towns = {};
  const shockChance = TUNING.shockPerDay;
  const spoilMult = getActiveSpoilMult(state, now);

  for (const [townId, econ] of Object.entries(economyByTown)) {
    if (!world.isActive(state, townId)) continue; // not founded yet
    if (!state.towns[townId]) state.towns[townId] = freshTown(state, townId, rng);
    const townState = state.towns[townId];
    const scale = world.marketScale(state, townId); // a growing town has a growing market
    if (!townState.stock || typeof townState.stock !== "object") {
      townState.stock = {};
    }
    pruneExpiredShocks(townState, now);
    maybeStartMood(state, townId, townState, now, rng, DAYS);
    const status = townStatus(state, townId, now), raised = lift(state, townId);

    for (const [goodId, rates] of Object.entries(econ || {})) {
      const good = goodsById.get(goodId);
      const prod = (Number(rates?.prod) || 0) * TUNING.volume * scale;
      const cons = (Number(rates?.cons) || 0) * TUNING.volume * scale;
      const near = (Number(rates?.near) || 0) * TUNING.volume * scale; // meets part of what the town uses
      const perishRate = Math.max(0, Number(good?.perish) || 0);

      let qty = Number(townState.stock[goodId]) || 0;
      // Bounded stock model: net production plus regional trade pulling stock
      // toward a baseline. Exact solution of dq/dt = (prod-cons) + K*(base-q),
      // so any elapsed time (including offline) stays stable.
      const lux = good?.category === "luxury";
      const shelf = moodEffects(status, prod, lux, raised).stock; // a bust empties the shelves, a boom fills producers'
      const depth = Math.max(TUNING.depthFloor, (prod + cons) * 4);
      const baseline = depth * shelf;
      let cap = Math.max(baseline * 2, prod * 20 * shelf);
      const consShelf = status === "bust" ? TUNING.bustStock : 1; // in a bust people also buy much less
      let qEq = baseline + (prod * shelf - (cons - near) * consShelf) / TUNING.driftK;
      if (status === "bust" && lux) { // distress sales: luxuries pile up whatever the town normally produces
        qEq = depth * TUNING.bustLuxury;
        cap = qEq * 2;
      }
      qty = qEq + (qty - qEq) * Math.exp(-TUNING.driftK * DAYS);
      qty = Math.min(cap, Math.max(0, qty));

      if (perishRate > 0 && qty > 0) {
        const effectivePerish = Math.min(0.95, perishRate * spoilMult * DAYS);
        qty *= 1 - effectivePerish;
      }

      const hardCap = status === "bust" ? Number(TUNING.bustStockCap?.[goodId]) : NaN;
      if (hardCap >= 0) qty = Math.min(qty, hardCap);
      townState.stock[goodId] = Math.max(0, Math.round(qty * 100) / 100);
    }

    maybeTriggerTownShock(townId, townState, now, rng, shockChance);
  }

  for (const wagon of Array.isArray(state.wagons) ? state.wagons : []) {
    if (!wagon || !wagon.cost || typeof wagon.cost !== "object") continue;
    for (const goodId of Object.keys(wagon.cost)) {
      if (!(Number(wagon.cargo && wagon.cargo[goodId]) > 0)) delete wagon.cost[goodId];
    }
    if (!Object.keys(wagon.cost).length) delete wagon.cost;
  }

  // Perishing on wagon cargo (once a day)
  if (Array.isArray(state.wagons)) {
    for (const wagon of state.wagons) {
      if (!wagon?.cargo || typeof wagon.cargo !== "object") continue;
      // Cargo is whole units, so fractional spoilage is carried in wagon.spoil[goodId] until it adds up
      // to a unit. (Flooring on every tick used to destroy a unit per tick, however small the rate.)
      const spoil = wagon.spoil && typeof wagon.spoil === "object" ? wagon.spoil : {};
      for (const [goodId, rawQty] of Object.entries(wagon.cargo)) {
        const qty = Number(rawQty) || 0;
        if (qty <= 0) continue;
        const good = goodsById.get(goodId);
        const perishRate = Math.max(0, Number(good?.perish) || 0);
        if (perishRate > 0) {
          const effectivePerish = Math.min(0.95, perishRate * spoilMult * DAYS);
          const owed = qty * effectivePerish + (Number(spoil[goodId]) || 0);
          const lost = Math.min(qty, Math.floor(owed));
          const remaining = qty - lost;
          if (remaining <= 0) {
            delete wagon.cargo[goodId];
            delete spoil[goodId];
          } else {
            wagon.cargo[goodId] = remaining;
            spoil[goodId] = owed - lost;
          }
        }
      }
      for (const goodId of Object.keys(spoil)) {
        if (!(Number(wagon.cargo[goodId]) > 0) || !(spoil[goodId] > 0)) delete spoil[goodId];
      }
      if (Object.keys(spoil).length) wagon.spoil = spoil;
      else delete wagon.spoil;
    }
  }

}

// ---------------------------------------------------------------------------------------------------------------
// Cargo space, storage, and trading. Every unit moves one at a time, so a lot's price follows the market as it
// fills or empties the shelf. Timed buying and selling (jobs.js) uses buyUnit/sellUnit; trade() is the same
// thing done in one go, for tools and tests.
// ---------------------------------------------------------------------------------------------------------------

/** Does this town produce this good (make it, rather than only trade it)? */
export function produces(townId, goodId) {
  return (Number(economyByTown[townId]?.[goodId]?.prod) || 0) > 0;
}

/** What a wagon can carry: pounds and cubic feet. (Cubic feet are unlimited for wagon types without a volume.) */
export function wagonLimits(wagon) {
  const def = wagonsById.get(wagon?.type_id);
  const cap = Number(def?.capacity);
  const vol = Number(def?.volume);
  return { weight: Number.isFinite(cap) && cap > 0 ? cap : 500, volume: Number.isFinite(vol) && vol > 0 ? vol : Infinity };
}

/** What is on a wagon: { weight, volume }. Livestock running alongside (herd.js) is not on it. */
export function cargoLoad(wagon) {
  let weight = 0, volume = 0;
  if (wagon?.cargo && typeof wagon.cargo === "object") {
    for (const [goodId, rawQty] of Object.entries(wagon.cargo)) {
      const qty = (Number(rawQty) || 0) - herd.walking(wagon, goodId);
      if (qty <= 0) continue;
      const g = goodsById.get(goodId);
      weight += qty * (Number(g?.weight) || 1);
      volume += qty * (Number(g?.volume) || 0);
    }
  }
  return { weight, volume };
}

/** Is there room on the wagon for one more of this good? */
function hasRoom(wagon, good) {
  const lim = wagonLimits(wagon), load = cargoLoad(wagon);
  return load.weight + (Number(good.weight) || 1) <= lim.weight + 1e-9 && load.volume + (Number(good.volume) || 0) <= lim.volume + 1e-9;
}

/** Animals running alongside go aboard as soon as there is room for them. */
export function settleHerd(wagon) {
  herd.tidy(wagon);
  for (const goodId of Object.keys((wagon && wagon.herd) || {})) while (herd.walking(wagon, goodId) > 0 && hasRoom(wagon, goodsById.get(goodId) || {})) herd.less(wagon, goodId);
}

/** A town's warehouse room: { used, capacity } in cubic feet. Goods in stock fill it; it holds a good deal more than the shelves normally do. */
export function storage(state, townId) {
  const stock = state?.towns?.[townId]?.stock || {};
  const scale = world.marketScale(state, townId);
  let used = 0, shelves = 0;
  for (const [goodId, rates] of Object.entries(economyByTown[townId] || {})) {
    const vol = Number(goodsById.get(goodId)?.volume) || 0;
    const normal = Math.max(TUNING.depthFloor, ((Number(rates?.prod) || 0) + (Number(rates?.cons) || 0)) * TUNING.volume * scale * 4);
    shelves += normal * vol;
  }
  for (const [goodId, qty] of Object.entries(stock)) used += (Number(qty) || 0) * (Number(goodsById.get(goodId)?.volume) || 0);
  return { used, capacity: world.TUNING.storageBase + world.TUNING.storageMult * shelves };
}

/**
 * What buying or selling `qty` units would cost or pay, unit by unit as the shelf changes.
 * Returns { units, total, first, last, avg }; units may be fewer than asked (a town can only sell what it has,
 * and a full warehouse stops buying).
 */
export function quoteLot(state, townId, goodId, qty, side, hat = null) {
  const n = Math.max(0, Math.floor(Number(qty) || 0));
  let stock = Number(state?.towns?.[townId]?.stock?.[goodId]) || 0;
  const vol = Number(goodsById.get(goodId)?.volume) || 0;
  const room = storage(state, townId);
  let free = room.capacity - room.used;
  let total = 0, units = 0, first = 0, last = 0;
  for (let i = 0; i < n; i++) {
    if (side === "sell") { if (vol > free) break; free -= vol; }
    else if (Math.floor(stock) < 1) break;
    const p = priceAt(state, townId, goodId, side, stock, hat);
    if (i === 0) first = p;
    last = p; total += p; units++;
    stock += side === "sell" ? 1 : -1;
  }
  return { units, total, first, last, avg: units ? total / units : 0 };
}

const roundCents = (x) => Math.round(x * 100) / 100;

/**
 * Buy one unit into the wagon at the current price, if it is at most `maxPrice`. { ok, price } or { ok:false, reason }.
 * `alongside`: an animal there is no room for may run alongside the wagon (herd.js).
 */
export function buyUnit(state, wagon, townId, goodId, maxPrice = Infinity, alongside = false) {
  const good = goodsById.get(goodId);
  const town = state?.towns?.[townId];
  if (!good || !town || !wagon) return { ok: false, reason: "invalid" };
  if (!town.stock || typeof town.stock !== "object") town.stock = {};
  if (Math.floor(Number(town.stock[goodId]) || 0) < 1) return { ok: false, reason: "stock" };
  if (!haul.canBuy(wagon.type_id, goodId)) return { ok: false, reason: "wrong_wagon" };
  herd.tidy(wagon);
  const walks = !hasRoom(wagon, good);
  if (walks && !(alongside && herd.places(wagon, goodId) > 0)) return { ok: false, reason: "wagon_full" };
  const price = getPrice(state, townId, goodId, "buy", wagon.hat);
  if (price > maxPrice) return { ok: false, reason: "limit", price };
  if (cashOf(wagon) < price) return { ok: false, reason: "cash", price };
  if (!wagon.cargo || typeof wagon.cargo !== "object") wagon.cargo = {};
  wagon.cash = cashOf(wagon) - price;
  wagon.hatSet = true; // the first trade settles the hat for this visit
  town.stock[goodId] = Math.max(0, roundCents(Number(town.stock[goodId]) - 1));
  // average price paid per unit, kept per wagon and good for the ledger's "bought at"
  const heldBefore = Number(wagon.cargo[goodId]) || 0;
  const paidBefore = Number(wagon.cost && wagon.cost[goodId]) || 0;
  const avg = heldBefore > 0 && paidBefore > 0 ? (heldBefore * paidBefore + price) / (heldBefore + 1) : price;
  if (!wagon.cost || typeof wagon.cost !== "object") wagon.cost = {};
  wagon.cost[goodId] = roundCents(avg);
  wagon.cargo[goodId] = heldBefore + 1;
  if (walks) herd.add(wagon, goodId);
  return { ok: true, price };
}

/**
 * Put one unit into the wagon for nothing (a prize, e.g. poker chips cashed out in the Saloon).
 * Refused if the wagon has no room. Counts as paid $0: it lowers the average "bought at" of goods
 * already held; on its own it has no price on record. { ok } or { ok:false, reason }.
 */
export function grantUnit(wagon, goodId) {
  const good = goodsById.get(goodId);
  if (!good || !wagon) return { ok: false, reason: "invalid" };
  herd.tidy(wagon);
  if (!hasRoom(wagon, good)) return { ok: false, reason: "wagon_full" };
  if (!wagon.cargo || typeof wagon.cargo !== "object") wagon.cargo = {};
  const heldBefore = Number(wagon.cargo[goodId]) || 0;
  const paidBefore = Number(wagon.cost && wagon.cost[goodId]) || 0;
  if (heldBefore > 0 && paidBefore > 0) wagon.cost[goodId] = roundCents((heldBefore * paidBefore) / (heldBefore + 1));
  wagon.cargo[goodId] = heldBefore + 1;
  return { ok: true };
}

/**
 * The town buys one unit onto its shelf at the current sell price, if that is at least `minPrice` and its
 * warehouse has room. { ok, price } or { ok:false, reason }.
 */
export function acceptUnit(state, townId, goodId, minPrice = 0, hat = null) {
  const good = goodsById.get(goodId);
  const town = state?.towns?.[townId];
  if (!good || !town) return { ok: false, reason: "invalid" };
  if (!town.stock || typeof town.stock !== "object") town.stock = {};
  const room = storage(state, townId);
  if (room.used + (Number(good.volume) || 0) > room.capacity) return { ok: false, reason: "storage" };
  const price = getPrice(state, townId, goodId, "sell", hat);
  if (price < minPrice) return { ok: false, reason: "limit", price };
  town.stock[goodId] = roundCents((Number(town.stock[goodId]) || 0) + 1);
  return { ok: true, price };
}

/** Sell one unit from the wagon at the current price, if it is at least `minPrice` and the warehouse has room. */
export function sellUnit(state, wagon, townId, goodId, minPrice = 0) {
  if (!wagon || !state?.towns?.[townId] || !goodsById.has(goodId)) return { ok: false, reason: "invalid" };
  if (!(Number(wagon.cargo && wagon.cargo[goodId]) >= 1)) return { ok: false, reason: "cargo" };
  const r = acceptUnit(state, townId, goodId, minPrice, wagon.hat);
  if (!r.ok) return r;
  const price = r.price;
  wagon.hatSet = true;
  if (herd.walking(wagon, goodId) > 0) herd.less(wagon, goodId); // the ones alongside are led off first
  if (wagon.cargo[goodId] <= 1) { delete wagon.cargo[goodId]; if (wagon.cost) delete wagon.cost[goodId]; }
  else wagon.cargo[goodId] -= 1;
  settleHerd(wagon);
  earn(wagon, price); // what a wagon earns stays on it (and pays any wages it owes first)
  return { ok: true, price };
}

/**
 * Buy (qty > 0) or sell (qty < 0) a whole lot at once, with no handling time. Atomic: all or nothing.
 * The game itself trades through timed jobs (jobs.js); this is for tools and tests.
 */
export function trade(state, wagonUid, townId, goodId, qty) {
  if (!state || typeof state !== "object") return { ok: false, cost: 0, error: "INVALID_STATE" };
  if (!Number.isInteger(qty) || qty === 0) return { ok: false, cost: 0, error: "INVALID_QTY" };
  const good = goodsById.get(goodId);
  if (!good) return { ok: false, cost: 0, error: "UNKNOWN_GOOD" };
  const wagon = Array.isArray(state.wagons) ? state.wagons.find((w) => w && w.uid === wagonUid) : null;
  if (!wagon) return { ok: false, cost: 0, error: "WAGON_NOT_FOUND" };
  if (wagon.trip) return { ok: false, cost: 0, error: "WAGON_IN_TRANSIT" };
  if (wagon.location !== townId) return { ok: false, cost: 0, error: "WAGON_WRONG_TOWN" };
  if (!state.towns || !state.towns[townId]) return { ok: false, cost: 0, error: "TOWN_NOT_FOUND" };
  const n = Math.abs(qty);
  if (qty > 0) {
    if (!haul.canBuy(wagon.type_id, goodId)) return { ok: false, cost: 0, error: "WRONG_WAGON" };
    const q = quoteLot(state, townId, goodId, n, "buy", wagon.hat);
    if (q.units < n) return { ok: false, cost: 0, error: "INSUFFICIENT_STOCK" };
    const lim = wagonLimits(wagon), load = cargoLoad(wagon);
    if (load.weight + n * (Number(good.weight) || 1) > lim.weight + 1e-9 || load.volume + n * (Number(good.volume) || 0) > lim.volume + 1e-9) {
      return { ok: false, cost: 0, error: "INSUFFICIENT_CAPACITY" };
    }
    if (cashOf(wagon) < q.total) return { ok: false, cost: q.total, error: "INSUFFICIENT_CASH", have: cashOf(wagon) };
    for (let i = 0; i < n; i++) buyUnit(state, wagon, townId, goodId);
    return { ok: true, cost: q.total };
  }
  if ((Number(wagon.cargo && wagon.cargo[goodId]) || 0) < n) return { ok: false, cost: 0, error: "INSUFFICIENT_CARGO" };
  const q = quoteLot(state, townId, goodId, n, "sell", wagon.hat);
  if (q.units < n) return { ok: false, cost: 0, error: "STORAGE_FULL" };
  for (let i = 0; i < n; i++) sellUnit(state, wagon, townId, goodId);
  return { ok: true, cost: -q.total, gross: q.total };
}
