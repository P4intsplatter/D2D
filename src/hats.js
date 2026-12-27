// hats.js: pure. Hats (data/hats.json, docs/MOVING_UP.md). A hat makes prices better in one place of the market (data/locales.json)
// and sometimes worse in another; some are only for looks. Tailor's Togs sells them all, in every town. A hat is bought once: state.hats = [ids], and any wagon can wear it:
// wagon.hat = id. It can be changed freely until the wagon's first trade in a town (wagon.hatSet), then stays on until it leaves.
let HATS = [], BY_ID = new Map(), PLACE_OF = new Map(); // good id -> id of the place that deals in it

export function init(data) {
  HATS = (data && data.hats && data.hats.hats) || [];
  BY_ID = new Map(HATS.map((h) => [h.id, h]));
  const places = (data && data.locales && data.locales.places) || [], goods = Array.isArray(data && data.goods) ? data.goods : [];
  PLACE_OF = new Map(goods.map((g) => [g.id, (places.find((p) => p.categories.includes(g.category)) || {}).id]));
}

export const all = () => HATS;
export const def = (id) => BY_ID.get(id) || null;

/** What a hat does in a place: 0.05 = prices 5% better, -0.05 = 5% worse, 0 = nothing. */
export function edgeAt(hatId, placeId) {
  const h = BY_ID.get(hatId);
  if (!h || !h.pct || !placeId) return 0;
  return placeId === h.better ? h.pct / 100 : placeId === h.worse ? -h.pct / 100 : 0;
}
/** The same for a good, by the place that deals in it. */
export const edge = (hatId, goodId) => (hatId ? edgeAt(hatId, PLACE_OF.get(goodId)) : 0);

export const owned = (state) => (Array.isArray(state.hats) ? state.hats : []).map(def).filter(Boolean);
/** What Tailor's Togs has for the player: every hat they do not own yet, those that help first. */
export const forSale = (state) => HATS.filter((h) => !(state.hats || []).includes(h.id)).sort((a, b) => Boolean(b.pct) - Boolean(a.pct));

const inTown = (w) => Boolean(w && !w.trip && w.location);

/** Put a hat on a parked wagon's driver, or take it off (null). */
export function wear(state, uid, hatId) {
  const w = (state.wagons || []).find((x) => x.uid === uid);
  if (!inTown(w)) return { ok: false, error: 'HAT_NOT_IN_TOWN' };
  if (hatId && !(def(hatId) && (state.hats || []).includes(hatId))) return { ok: false, error: 'HAT_NOT_YOURS' };
  if ((w.hat || null) === (hatId || null)) return { ok: true };
  if (w.hatSet) return { ok: false, error: 'HAT_SETTLED' };
  if (hatId) w.hat = hatId; else delete w.hat;
  return { ok: true };
}

/** Buy a hat with the wagon's money. It goes on at once unless the wagon has already traded here. { ok, price, worn }. */
export function buy(state, uid, hatId) {
  const w = (state.wagons || []).find((x) => x.uid === uid), h = def(hatId);
  if (!h) return { ok: false, error: 'HAT_UNKNOWN' };
  if (!inTown(w)) return { ok: false, error: 'HAT_NOT_IN_TOWN' };
  if ((state.hats || []).includes(hatId)) return { ok: false, error: 'HAT_OWNED' };
  if ((Number(w.cash) || 0) < h.price) return { ok: false, error: 'NO_MONEY_FOR_HAT' };
  w.cash -= h.price;
  state.hats = [...(state.hats || []), hatId];
  return { ok: true, price: h.price, worn: !w.hatSet && wear(state, uid, hatId).ok };
}

/** The wagon has left town: the hat can be changed again at the next one. */
export function leave(w) { if (w) delete w.hatSet; }

export const sanitize = (list) => [...new Set((Array.isArray(list) ? list : []).filter((x) => typeof x === 'string'))];
