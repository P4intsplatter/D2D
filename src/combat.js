// combat.js: pure engine module (no DOM, Date.now(), Math.random()).
import { boon } from "./progression.js";
import { cargoValue } from "./repair.js";
import * as clothes from "./clothes.js";
import * as cover from "./cover.js";

// Every combat number lives here so balance changes (and the tests) touch one block.
export const TUNING = {
  playerHpBase: 44,         // crew HP = this + wagon durability * playerHpFrac ...
  playerHpFrac: 0.45,
  guardHp: 16,              // ... + this per guard, and what a Sharpshooter adds (data/skills.json)
  outlawsMore: 1,           // a gang is this many more than its strength; one hit drops one of them
  rounds: 6,                // shots before you must reload, which costs nothing but the pause
  hitBase: 0.51,            // whether a shot hits is up to the player's timing (minigames/shootout). Only where nobody aims
  hitMax: 0.92,             // (tools/playtest.js, the tests) is it rolled: base * how much slower the sights move, max hitMax
  guardDrop: 0.2,           // each guard also fires once per round, and may drop an outlaw ...
  guardDucked: 0.5,         // ... half as well while you duck
  outlawHitBase: 0.37,      // outlaw hit chance = base + strength * perStrength (max outlawHitMax)
  outlawHitPerStrength: 0.045,
  outlawHitMax: 0.85,
  outlawDmgBase: 5,         // outlaw damage = base + strength * perStrength + random 0..spread
  outlawDmgPerStrength: 6,
  outlawDmgSpread: 6,
  coverFactor: 0.35,        // damage taken while in cover, or when you duck
  fleeBase: 0.45,           // flee chance = base + hpRatio * fleeHp - strength * fleeStrength
  fleeHp: 0.3,
  fleeStrength: 0.03,
  fleeMin: 0.15,
  fleeMax: 0.9,
  fleeChased: 0.5,          // once you have chosen to fight they come after you: the chance is this times what it was
  payoffFrac: 0.25,         // pay-off = this share of the cargo's base value ...
  payoffMin: 25,            // ... but never less than this
};

let catalog = { wagons: [] };

export function init(data) {
  if (!data || typeof data !== "object") return;
  catalog = { wagons: Array.isArray(data.wagons) ? data.wagons : [] };
}

const findWagon = (state, uid) => (Array.isArray(state?.wagons) ? state.wagons.find((w) => w && w.uid === uid) || null : null);
const wagonDef = (typeId) => catalog.wagons.find((w) => w && w.id === typeId) || null;

/** Dollars to pay the outlaws off for this wagon's current cargo: less for a Shrewd Operator. */
export function payoffCost(wagon, state) {
  return Math.round(Math.max(TUNING.payoffMin, cargoValue(wagon || {}) * TUNING.payoffFrac) * (1 - boon(state, "bargaining", "payoff")));
}

/**
 * Start a combat encounter.
 * @returns combatState
 */
export function startCombat(state, wagonUid, outlawStrength, rng) {
  const T = TUNING;
  const wagon = findWagon(state, wagonUid);
  const strength = Math.max(1, Math.min(10, Number(outlawStrength) || 1));
  const guards = Math.max(0, Number(wagon?.guards) || 0);
  const def = wagon ? wagonDef(wagon.type_id) : null;
  const baseHp = Number(def?.durability) || Number(wagon?.hp) || 80;

  const playerHp = Math.round(T.playerHpBase + baseHp * T.playerHpFrac + guards * T.guardHp + boon(state, "marksmanship", "health"));
  const outlawHp = Math.round(strength) + T.outlawsMore; // how many there are

  return {
    wagonUid,
    outlawStrength: strength,
    outlawHp,
    outlawMax: outlawHp,
    playerHp,
    playerMax: playerHp,
    ammo: T.rounds,
    cover: false,
    fought: false, // has the player chosen to fight?
    status: "active",
    rounds: 0,
    log: [`${outlawHp} outlaws block the trail.`],
    slower: clothes.steady(wagon?.clothes) * (1 + boon(state, "marksmanship", "aim")), // how much longer the sights take to cross
    extraShot: boon(state, "marksmanship", "extra_shot"), // the chance of a second shot each turn in Take Cover
    guards,
    payoffCost: payoffCost(wagon, state),
    paid: 0,
  };
}

const theirAim = (strength) => Math.min(TUNING.outlawHitMax, TUNING.outlawHitBase + strength * TUNING.outlawHitPerStrength);
const cargoShare = (strength) => Math.min(0.85, 0.35 + strength * 0.08); // of the cargo, if you lose

/** What the player is told before choosing: { theirAim, cargoShare, hitsLeft, hitsMax }. The last two count the average hit, so they are "about". */
export function odds(c) {
  const T = TUNING, strength = Number(c.outlawStrength) || 1, hit = T.outlawDmgBase + strength * T.outlawDmgPerStrength + T.outlawDmgSpread / 2;
  return { theirAim: theirAim(strength), cargoShare: cargoShare(strength), hitsLeft: Math.ceil(c.playerHp / hit), hitsMax: Math.ceil(c.playerMax / hit) };
}

/** The chance to get away right now: half of it once you have fought. */
export function fleeChance(c) {
  const T = TUNING, hpRatio = c.playerHp / Math.max(1, c.playerMax);
  const chance = Math.max(T.fleeMin, Math.min(T.fleeMax,
    T.fleeBase + hpRatio * T.fleeHp - (Number(c.outlawStrength) || 1) * T.fleeStrength));
  return c.fought ? chance * T.fleeChased : chance;
}

/**
 * Apply a player action and resolve the outlaw response for one round.
 * actions, at the first choice: "fight" (the shootout begins: nobody fires yet, and an empty gun is loaded) | "take_cover" | "flee" | "payoff"
 *   in the shootout: "shoot" (`hit` says if it did; left out, it is rolled) | "late" (the outlaw fired first: the round is lost)
 *   | "duck" (no round spent, less damage) | "flee"
 * Status afterwards: "active" | "won" | "lost" | "fled" | "paid". `last` is what happened: { hit, dropped, dmg }, dropped being
 * the outlaws your guards brought down and dmg what your crew lost.
 * Where Take Cover is played on a map (coverGround), it is hideAction's instead.
 * @returns updated combatState
 */
export function playerAction(combatState, action, rng, hit) {
  if (!combatState || combatState.status !== "active") return combatState;
  if (combatState.hide || action === "hide") return hideAction(combatState, action, rng, hit);
  const T = TUNING;
  const next = { ...combatState, log: [...(combatState.log || [])], cover: false, last: { hit: false, dropped: 0, dmg: 0 } };

  if (action === "fight") {
    next.fought = true;
    if (!(next.ammo > 0)) next.ammo = T.rounds;
    return next;
  }
  next.rounds = (next.rounds || 0) + 1;

  const r = typeof rng === "function" ? rng : () => 0.5;
  const strength = Number(next.outlawStrength) || 1;

  if (action === "payoff") {
    next.status = "paid";
    next.paid = Number(next.payoffCost) || 0;
    next.log.push(`You hand over $${next.paid} and the outlaws let you pass.`);
    return next;
  }

  const won = () => { next.status = "won"; next.log.push("The last outlaw drops. The trail is clear."); return next; };
  const guardsFire = (chance) => {
    for (let i = 0; i < (Number(next.guards) || 0) && next.outlawHp > 0; i++) {
      if (r() < chance) { next.outlawHp -= 1; next.last.dropped += 1; next.log.push("A guard drops one of them."); }
    }
  };
  const outlawsFire = () => {
    if (r() >= theirAim(strength)) {
      next.log.push("Their shots kick dust past your boots.");
      return;
    }
    const low = next.cover || action === "duck";
    const raw = Math.round(T.outlawDmgBase + strength * T.outlawDmgPerStrength + r() * T.outlawDmgSpread);
    const dmg = Math.max(1, Math.round(raw * (low ? T.coverFactor : 1)));
    next.playerHp = Math.max(0, next.playerHp - dmg);
    next.last.dmg = dmg;
    next.log.push(low ? `Bullets crack the cover, you take ${dmg}.` : `A slug finds you for ${dmg}.`);
    if (next.playerHp <= 0) { next.status = "lost"; next.log.push("You go down under the hail of lead."); }
  };
  const spend = () => { next.fought = true; if (!(next.ammo > 0)) next.ammo = T.rounds; next.ammo -= 1; };

  if (action === "late") { // he fires before you do; then your guards answer
    spend();
    next.log.push("They fire first.");
    outlawsFire();
    if (next.status === "active") guardsFire(T.guardDrop);
    return next.outlawHp <= 0 ? won() : next;
  }

  let guard = T.guardDrop;
  if (action === "take_cover") {
    next.cover = true;
    next.log.push("You dive behind a rock and keep your head down.");
  } else if (action === "duck") {
    next.fought = true;
    guard *= T.guardDucked;
    next.log.push("You duck, and save the round.");
  } else if (action === "flee") {
    if (r() < fleeChance(next)) {
      next.status = "fled";
      next.log.push("You cut the team loose and race clear of the ambush.");
      return next;
    }
    if (next.fought) guard = 0; // they were running too
    next.log.push(next.fought ? "The outlaws chase you down." : "The outlaws cut you off, no clean escape.");
  } else if (action === "shoot") {
    spend();
    next.last.hit = hit === undefined ? r() < Math.min(T.hitMax, T.hitBase * (Number(next.slower) || 1)) : hit === true;
    if (next.last.hit) next.outlawHp -= 1;
    next.log.push(next.last.hit ? "Your shot drops one of them." : "Your shot goes wide into the dust.");
  } else {
    next.log.push("You hesitate.");
  }

  // Guards fire every round, before the outlaws do.
  guardsFire(guard);
  if (next.outlawHp <= 0) return won();
  outlawsFire();
  return next;
}

/** The map Take Cover is played on over this ground (null would leave it a throw of the dice, "take_cover"). Mountain is the snowy pass, plains the prairie; desert and unknown ground are canyon, as in the shootout. */
export const coverGround = (c) => (["forest", "mountain", "plains"].includes(c?.ground) ? c.ground : "canyon");

/** Take Cover before anything is placed. The same dice give the same gang, so "hide" lays out the one the page was shown. */
export function newHide(c, rng) {
  return cover.newCover({ ground: coverGround(c), strength: Math.max(1, c.outlawHp - 1), count: c.outlawHp, guards: c.guards }, rng);
}

/**
 * Take Cover (cover.js), kept in combatState.hide once everything is placed. Every action ends with the outlaws' answer, so closing the game dodges nothing.
 * A Sharpshooter sometimes has a second shot first (extraShot, once a turn): then hide.extra is set and they have not answered yet.
 * "hide": arg = where each piece stands, [{ x, y, turn }], what is missing or wrong is put anywhere | "shoot": arg = [row, col] | "flee": if it fails, they fire.
 * There is no way back to the shootout or to paying. `wits` is only for the trial page.
 */
function hideAction(c, action, rng, arg) {
  const next = { ...c, last: { hit: false, dropped: 0, dmg: 0 }, hide: c.hide ? JSON.parse(JSON.stringify(c.hide)) : null }, s = next.hide;
  if (!s) {
    if (!coverGround(c)) return c;
    next.hide = newHide(c, rng);
    if (Array.isArray(arg)) next.hide.pieces.forEach((p, i) => { const at = arg[i]; if (at && [at.x, at.y, at.turn].every(Number.isInteger)) cover.place(next.hide, i, at.x, at.y, at.turn & 3); });
    cover.begin(cover.placeRest(next.hide, rng));
    next.fought = true; next.log = ["Your crew is in cover."];
  } else if (action === "shoot") {
    if (!Array.isArray(arg) || !cover.shoot(s, arg[0], arg[1])) return c;
    if (!(c.extraShot > 0 && !s.extra && rng() < c.extraShot && cover.again(s))) { delete s.extra; cover.volley(s, rng, c.wits); }
  } else if (action === "flee") {
    delete s.extra;
    if (rng() < fleeChance(c)) next.status = "fled"; else cover.volley(s, rng, c.wits, true);
  } else return c;
  next.rounds = (c.rounds || 0) + 1;
  next.outlawHp = cover.standing(next.hide);
  if (["won", "lost"].includes(next.hide.phase)) next.status = next.hide.phase;
  return next;
}

/** A fight kept in the save (state.fight), checked: { fight } or nothing. Its log is not kept: no text from a save code reaches the screen. */
export function sanitize(c, wagons) {
  if (!c || typeof c !== "object" || !(wagons || []).some((w) => w.uid === c.wagonUid)) return {};
  if (!["active", "won", "lost", "fled", "paid"].includes(c.status)) return {};
  const n = (v, lo, hi, or) => (Number.isFinite(Number(v)) && v !== null ? Math.max(lo, Math.min(hi, Number(v))) : or);
  const hide = c.status === "active" && c.hide ? cover.restore(c.hide) : null; // one that makes no sense is dropped: the player chooses again
  const max = Math.round(n(c.outlawMax, 1, 20, 2)), hpMax = Math.round(n(c.playerMax, 1, 1000, TUNING.playerHpBase));
  return { fight: {
    wagonUid: c.wagonUid, outlawStrength: n(c.outlawStrength, 1, 10, 1),
    outlawHp: hide ? cover.standing(hide) : Math.round(n(c.outlawHp, c.status === "active" ? 1 : 0, max, max)), outlawMax: max,
    playerHp: Math.round(n(c.playerHp, c.status === "active" ? 1 : 0, hpMax, hpMax)), playerMax: hpMax,
    ammo: Math.round(n(c.ammo, 0, TUNING.rounds, TUNING.rounds)), cover: c.cover === true, fought: c.fought === true, status: c.status,
    rounds: Math.round(n(c.rounds, 0, 1e6, 0)), log: Array.isArray(c.log) && c.status === "active" ? ["The outlaws are still there."] : [],
    slower: n(c.slower, 1, 3, 1), extraShot: n(c.extraShot, 0, 1, 0), guards: Math.round(n(c.guards, 0, 10, 0)),
    payoffCost: Math.round(n(c.payoffCost, 0, 1e7, TUNING.payoffMin)), paid: Math.round(n(c.paid, 0, 1e7, 0)),
    ...(/^[a-z_]{1,20}$/.test(c.ground) ? { ground: c.ground } : {}), // the terrain, for the shootout's scene
    ...(/^[a-z_]{1,40}$/.test(c.gang) ? { gang: c.gang } : {}), // who they are: an id in data/events.json
    ...(hide ? { hide } : {}),
  } };
}

function takeCargo(wagon, fractionFn, roundFn) {
  const lost = {};
  const cargo = wagon.cargo && typeof wagon.cargo === "object" ? wagon.cargo : {};
  for (const [gid, qty] of Object.entries(cargo)) {
    const q = Number(qty) || 0;
    if (q <= 0) continue;
    const n = roundFn(q * fractionFn);
    if (n > 0) {
      lost[gid] = n;
      cargo[gid] = Math.max(0, q - n);
      if (cargo[gid] === 0) delete cargo[gid];
    }
  }
  wagon.cargo = cargo;
  return lost;
}

/**
 * Apply combat outcome to the game state.
 * Mutates state (wagon hp, cargo, cash).
 * @returns {won, paid, lootCash, cargoLost, damage}
 */
export function resolve(state, wagonUid, combatState) {
  const result = { won: false, paid: 0, lootCash: 0, cargoLost: {}, damage: 0 };
  if (!state || !combatState) return result;
  const wagon = findWagon(state, wagonUid);
  if (!wagon) return result;

  const strength = Number(combatState.outlawStrength) || 1;
  const status = combatState.status || "active";
  const hurt = (dmg) => {
    result.damage = dmg;
    wagon.hp = Math.max(0, (Number(wagon.hp) || 0) - dmg);
  };

  if (status === "won") {
    result.won = true;
    const hpRatio = Math.max(0, combatState.outlawMax ? combatState.outlawHp / combatState.outlawMax : 0);
    result.lootCash = Math.round(strength * 28 + (1 - hpRatio) * 15 + strength * 8);
    wagon.cash = Math.max(0, Math.round(Number(wagon.cash) || 0)) + result.lootCash;
    hurt(Math.round(strength * 1.5));
  } else if (status === "paid") {
    // Take what was agreed, or everything the player has if cash somehow fell short.
    result.paid = Math.min(Number(combatState.paid) || 0, Math.max(0, Math.round(Number(wagon.cash) || 0)));
    wagon.cash = Math.max(0, Math.round(Number(wagon.cash) || 0)) - result.paid;
  } else if (status === "lost") {
    result.cargoLost = takeCargo(wagon, cargoShare(strength), (x) => Math.max(1, Math.round(x)));
    hurt(Math.round(18 + strength * 9));
  } else if (status === "fled") {
    result.cargoLost = takeCargo(wagon, Math.min(0.3, 0.08 + strength * 0.03), Math.round);
    hurt(Math.round(6 + strength * 3));
  } else {
    hurt(Math.round(strength * 3)); // unresolved: modest damage only
  }

  const def = wagonDef(wagon.type_id);
  if (def && Number.isFinite(def.durability)) wagon.hp = Math.min(wagon.hp, def.durability);
  return result;
}
