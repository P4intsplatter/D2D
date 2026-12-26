// locales.js: pure. The places a town's market is split into (data/locales.json): Livestock Lot, General Store, Mine Camp,
// Stockpiles and Pawnbroker. They only sort the goods for the player: prices, stock and what a town buys are economy.js's.
// One place in each town is big: the one the town is known for most goods in (data/specialties.json), and on a tie the first
// in "big_order". A place with nothing on its shelves is still listed, since the town buys every good there.
import { produces } from "./economy.js";

let PLACES = [], ORDER = [], known = new Map(); // town id -> Set of the goods it is known for

export function init(data) {
  const goods = data.goods || [];
  PLACES = ((data.locales && data.locales.places) || []).map((p) => ({
    id: p.id, name: p.name, sign: p.sign, about: p.about,
    goods: goods.filter((g) => p.categories.includes(g.category)).map((g) => g.id),
  }));
  ORDER = (data.locales && data.locales.big_order) || [];
  known = new Map(Object.entries(data.specialties || {}).map(([id, s]) => [id, new Set(s.known || [])]));
}

/** The places of a town, in a fixed order: [{ id, name, sign, about, goods (ids), big, made (ids of goods made here) }]. */
export function placesOf(townId) {
  const k = known.get(townId) || new Set();
  const score = (p) => p.goods.filter((g) => k.has(g)).length;
  const [big] = PLACES.filter((p) => score(p) > 0).sort((a, b) => score(b) - score(a) || ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  return PLACES.map((p) => ({ ...p, big: p === big, made: p.goods.filter((g) => produces(townId, g)) }));
}
