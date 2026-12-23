// haul.js: pure. What each wagon may buy (docs/MOVING_UP.md). Every good and every wagon type has a "haul" step (data/goods.json,
// data/wagons.json): 1 small everyday goods and livestock, 2 costly goods, timber and coal, 3 ore and heavy pieces. A wagon buys
// goods up to its own step. The rule is the wagon's, not the player's, and only about buying: whatever is already aboard (a prize,
// goods from an older save, goods fetched back from an agent) can always be carried and sold.
let GOODS = new Map(), TYPES = new Map(), BY_COST = [];

export function init(data) {
  const all = Array.isArray(data && data.wagons) ? data.wagons : [];
  GOODS = new Map((Array.isArray(data && data.goods) ? data.goods : []).map((g) => [g.id, g]));
  TYPES = new Map(all.map((t) => [t.id, t]));
  BY_COST = [...all].sort((a, b) => a.cost - b.cost);
}

/** May a wagon of this type buy this good? (Goods and wagons without a step are not limited.) */
export function canBuy(typeId, goodId) {
  const g = GOODS.get(goodId), t = TYPES.get(typeId);
  return !g || !t || !(Number(g.haul) > Number(t.haul));
}

/** Could it buy this many and carry them all at once? */
export function canTake(typeId, goodId, qty) {
  const g = GOODS.get(goodId), t = TYPES.get(typeId);
  return !g || !t || (canBuy(typeId, goodId) && qty * g.weight <= t.capacity && !(qty * (g.volume || 0) > t.volume));
}

/** The cheapest wagon that can take this many of a good: its type, or null if none can. */
export const wagonFor = (goodId, qty = 1) => BY_COST.find((t) => canTake(t.id, goodId, qty)) || null;
