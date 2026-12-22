// locales.js: pure. The places a town's market is split into (data/locales.json): Livestock Lot, General Store, Mine Camp,
// Stockpiles and Pawnbroker. They only sort the goods for the player: prices, stock and what a town buys are economy.js's.
// A place is big in a town that is known for one of its goods (data/specialties.json), else small. A place with nothing
// on its shelves is still listed, since the town buys every good there.
import { produces } from "./economy.js";

let PLACES = [], known = new Map(); // town id -> Set of the goods it is known for

export function init(data) {
  const goods = data.goods || [];
  PLACES = ((data.locales && data.locales.places) || []).map((p) => ({
    id: p.id, name: p.name, sign: p.sign, about: p.about,
    goods: goods.filter((g) => p.categories.includes(g.category)).map((g) => g.id),
  }));
  known = new Map(Object.entries(data.specialties || {}).map(([id, s]) => [id, new Set(s.known || [])]));
}

/** The places of a town, in a fixed order: [{ id, name, sign, about, goods (ids), big, made (ids of goods made here) }]. */
export function placesOf(townId) {
  const k = known.get(townId) || new Set();
  return PLACES.map((p) => ({ ...p, big: p.goods.some((g) => k.has(g)), made: p.goods.filter((g) => produces(townId, g)) }));
}
