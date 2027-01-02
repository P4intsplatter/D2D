// clothes.js: pure. Clothes (data/clothes.json, docs/MOVING_UP.md). Hats help at the counter, clothes on the road: aim, outlaws, weather,
// cattle trails, loading, and what people tell you. Tailor's Togs sells them in every town. An outfit is bought once: state.clothes = [ids],
// and any wagon's driver can wear it: wagon.clothes = id (none: the shirt and trousers everyone starts in).
// It can be changed whenever the wagon stands in a town, so it is always the one it leaves in. The town it comes to has seen it
// arrive: wagon.cameIn = id decides what people there tell you, whatever is put on afterwards.
// A secret outfit is never for sale: it is a gift for bringing in livestock (drove). state.drives = how often that was done.
let ALL = [], BY_ID = new Map();

export function init(data) {
  ALL = (data && data.clothes && data.clothes.clothes) || [];
  BY_ID = new Map(ALL.map((c) => [c.id, c]));
}

export const all = () => ALL;
export const def = (id) => BY_ID.get(id) || null;
const num = (id, key, usual) => { const c = BY_ID.get(id), v = c && Number(c[key]); return v > 0 ? v : usual; };

// ---- what they do; each takes an outfit's id, or none ----
/** How much longer the sights take to cross in a shootout, before the Sharpshooter skill: 1 in plain clothes (combat.js). */
export const steady = (id) => num(id, 'steady', 1);
/** The chance that a rumor is so. */
export const truth = (id, usual) => num(id, 'truth', usual) * num(id, 'truth_times', 1);
/** What the outlaws on a road are multiplied by. */
export const outlaws = (id) => num(id, 'outlaws', 1);
/** What the weather trouble is multiplied by, on a stretch whose weather is `sky` (road_settings.js) in a month (1-12). */
export const weather = (id, sky, month) => (month >= 11 || month <= 3 || (sky === 'cold' && (month < 6 || month > 8)) ? num(id, 'cold', 1) : 1);
/** What the speed on cattle trails is multiplied by. */
export const trail = (id) => num(id, 'trail', 1);
/** What the chance to lose an animal running alongside is multiplied by. */
export const strays = (id) => num(id, 'strays', 1);
/** Does the crew load the wagon at once? */
export const loadsAtOnce = (id) => Boolean((BY_ID.get(id) || {}).loads);

// ---- owning and wearing ----
export const owned = (state) => (Array.isArray(state.clothes) ? state.clothes : []).map(def).filter(Boolean);
/** What Tailor's Togs has for the player: every outfit they do not own yet. */
export const forSale = (state) => ALL.filter((c) => !c.secret && !(state.clothes || []).includes(c.id));

const wagonOf = (state, uid) => (state.wagons || []).find((x) => x.uid === uid);
const inTown = (w) => Boolean(w && !w.trip && w.location);

/** Dress a parked wagon's driver, or put them back in shirt and trousers (null). */
export function wear(state, uid, id) {
  const w = wagonOf(state, uid);
  if (!inTown(w)) return { ok: false, error: 'CLOTHES_NOT_IN_TOWN' };
  if (id && !(def(id) && (state.clothes || []).includes(id))) return { ok: false, error: 'CLOTHES_NOT_YOURS' };
  if (id) w.clothes = id; else delete w.clothes;
  return { ok: true };
}

/** Buy an outfit with the wagon's money and put it on. { ok, price } or { ok:false, error }. */
export function buy(state, uid, id) {
  const w = wagonOf(state, uid), c = def(id);
  if (!c || c.secret) return { ok: false, error: 'CLOTHES_UNKNOWN' };
  if (!inTown(w)) return { ok: false, error: 'CLOTHES_NOT_IN_TOWN' };
  if ((state.clothes || []).includes(id)) return { ok: false, error: 'CLOTHES_OWNED' };
  if ((Number(w.cash) || 0) < c.price) return { ok: false, error: 'NO_MONEY_FOR_CLOTHES' };
  w.cash -= c.price;
  state.clothes = [...(state.clothes || []), id];
  wear(state, uid, id);
  return { ok: true, price: c.price };
}

/** The wagon has come to a town: people there have seen what its driver has on. */
export function arrive(w) { if (w.clothes) w.cameIn = w.clothes; else delete w.cameIn; }

/** A wagon has brought livestock to a town and lost none on the way. Returns the secret outfit that earns the player, or null. */
export function drove(state, w) {
  const c = ALL.find((x) => x.secret && x.after.wearing === w.clothes && !(state.clothes || []).includes(x.id));
  if (!c) return null;
  state.drives = (Number(state.drives) || 0) + 1;
  if (state.drives < c.after.drives) return null;
  state.clothes = [...(state.clothes || []), c.id];
  return c;
}

/** The saved fields of a wagon, checked (state.js migrate). */
export const sanitize = (w) => Object.fromEntries(['clothes', 'cameIn'].filter((k) => typeof w?.[k] === 'string').map((k) => [k, w[k]]));
