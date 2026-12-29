// status.js: pure engine module. Is a town booming, busting, or normal right now?
// A town's mood is set by the market step in economy.js and lives in state.towns[id].mood = {kind, until_h}:
//   boom = busy and flush (a strike, a railroad): everything pays more, producers' shelves are full
//   bust = broke and quiet: prices are low on almost everything, the shelves are nearly bare
// Towns tagged "boomtown" are booming all the time, except while a bust mood is on them.
// The player's home town has a lift of 0 to 1: the share of the patron steps (data/home.json, "patron") the player has given
// it. With any lift it cannot go bust, its ordinary times are that share of the way to a boom, and at 1 it booms for good.
// Market shocks (state.towns[id].shock) are single-good price events and do not change a town's status.
import * as world from './world.js';

let TOWNS = [], PATRON = [];

export function init(data) {
  TOWNS = Array.isArray(data.towns) ? data.towns : Object.values(data.towns || {});
  PATRON = ((data.home && data.home.steps) || []).filter((s) => s.patron).map((s) => s.id);
}

/** How far the player's gifts have raised a town, 0 to 1. */
export function lift(state, townId) {
  const home = ((state && state.homes) || []).find((h) => h.town === townId);
  return home && PATRON.length ? PATRON.filter((id) => home.built.includes(id)).length / PATRON.length : 0;
}

/** Is a boom this town's ordinary state? */
export const alwaysBooms = (state, townId) => isBoomtown(townId) || lift(state, townId) >= 1;
/** Hubs never go bust, nor does a town with a patron. */
export const neverBusts = (state, townId) => isHub(townId) || lift(state, townId) > 0;

export function isBoomtown(townId) {
  const t = TOWNS.find((x) => x.id === townId);
  return Boolean(t && (t.tags || []).includes('boomtown'));
}

/** Historic hubs (San Francisco, Salt Lake City, Denver) never go bust: always normal or booming. */
export function isHub(townId) {
  const t = TOWNS.find((x) => x.id === townId);
  return Boolean(t && (t.tags || []).includes('hub'));
}

export function townStatus(state, townId, now) {
  const at = Number.isFinite(Number(now)) ? Number(now) : Number(state && state.clock && state.clock.hour) || 0;
  const mood = state && state.towns && state.towns[townId] && state.towns[townId].mood;
  if (mood && Number(mood.until_h) > at && (mood.kind === 'boom' || (mood.kind === 'bust' && !neverBusts(state, townId)))) return mood.kind;
  return alwaysBooms(state, townId) ? 'boom' : 'normal';
}

/**
 * The town's icon on the map (art/town_<name>.webp). `known`: how it is doing as far as the player knows (press.knownStatus).
 *   camp   no town yet, or a native settlement (open for trade like any town: the campfire only shows that it is not built up)
 *   bust, normal, boom
 *   city   booming for good: a historic hub, or your home town once you have given it everything
 * A sixth, `hub`, waits for Milestone 9: a city of the Gilded Age.
 */
export function iconOf(state, townId, known) {
  const t = TOWNS.find((x) => x.id === townId);
  if (!world.isActive(state, townId) || (t && (t.tags || []).includes('native'))) return 'camp';
  return isHub(townId) || lift(state, townId) >= 1 ? 'city' : known;
}

/** A mining town with fewer people than this is still a camp of miners. */
export const MINER_TOWN = 2000;
/**
 * Who stands in the Town wealth box (art/folk/<name>.webp): bust, normal or boom, as far as the player knows (`known`),
 * or the miner in a small mining town, except in hard times.
 */
export function folkOf(state, townId, known) {
  const t = TOWNS.find((x) => x.id === townId);
  const miners = Boolean(t && (t.tags || []).includes('mining')) && world.popAt(townId, Number(state?.clock?.hour) || 0) < MINER_TOWN;
  return miners && known !== 'bust' ? 'miner' : known;
}

/** What a town is going through and for how long: { kind: 'boom'|'bust', daysLeft } or null when things are normal. */
export function moodInfo(state, townId, now) {
  const at = Number.isFinite(Number(now)) ? Number(now) : Number(state && state.clock && state.clock.hour) || 0;
  const mood = state && state.towns && state.towns[townId] && state.towns[townId].mood;
  if (!mood || !(Number(mood.until_h) > at) || townStatus(state, townId, at) !== mood.kind) return null;
  return { kind: mood.kind, daysLeft: Math.max(1, Math.round((Number(mood.until_h) - at) / 24)) };
}
