// crafts.js: pure. What the player makes on the road (data/crafts.json). Crafts open at level 5 and are learned with skill points.
//   state.crafts     = { craft id: { hands, art, finds } }: the crafts learned, and the levels of their branches (0 to 3).
//                      The learning costs a point and so does each level (progression.js points).
//   wagon.craft      = the craft worked at on this wagon; it is set in town and stays. wagon.craftMat = the good taken from the
//                      warehouse for it (none: scraps). wagon.craftWork = { craft id: hours put into the piece in hand }.
//   state.trunk      = [{ id, worth, n }]: finished pieces to sell or keep. They are not trade goods and take no room.
//   state.collection = [{ id, worth, h }]: pieces kept, one of each kind, for the home.
//   state.craftSold  = { town: { piece id: { n, h } } }: how many of a kind a town has lately bought. Each one pays less; they forget.
// Only time on the road counts. It is added up when a wagon arrives or turns for another town, and the pieces come out on arrival.
import { HOURS_PER_DAY } from './clock.js';
import { homeOf, stepWith } from './home.js';
import { points } from './progression.js';

let D = { crafts: [], branches: [] }, PIECES = new Map();

export function init(data) {
  D = (data && data.crafts) || { crafts: [], branches: [] };
  PIECES = new Map(D.crafts.flatMap((c) => [...c.plain, ...c.scraps.map((p) => ({ ...p, rare: true })), ...c.materials.map((p) => ({ ...p, rare: true }))].map((p) => [p.id, { ...p, craft: c.id }])));
}

export const all = () => D.crafts;
export const branches = () => D.branches;
export const unlockLevel = () => Number(D.unlock_level) || 5;
export const def = (id) => D.crafts.find((c) => c.id === id) || null;
export const pieceDef = (id) => PIECES.get(id) || null;
export const kinds = () => PIECES.size;
export const isOpen = (state) => (Number(state.level) || 1) >= unlockLevel();

// ---- learning ----
export const learned = (state, id) => Boolean(def(id) && state.crafts && state.crafts[id]);
export function rank(state, id, branch) {
  const b = D.branches.find((x) => x.id === branch);
  return b && learned(state, id) ? Math.max(0, Math.min(b.max_level, Math.floor(Number(state.crafts[id][branch]) || 0))) : 0;
}
const boon = (state, id, branch) => { const b = D.branches.find((x) => x.id === branch); return rank(state, id, branch) * b.per_level + (b.from || 0); };

/** Spend a point: learn a craft, or with a branch, one more level of it. { ok } or { ok:false, error }. */
export function learn(state, id, branch = null) {
  if (!def(id)) return { ok: false, error: 'CRAFT_UNKNOWN' };
  if (!isOpen(state)) return { ok: false, error: 'CRAFTS_CLOSED' };
  const b = branch && D.branches.find((x) => x.id === branch), known = learned(state, id);
  if (branch && !b) return { ok: false, error: 'CRAFT_UNKNOWN' };
  if (branch && !known) return { ok: false, error: 'CRAFT_NOT_LEARNED' };
  if (branch ? rank(state, id, branch) >= b.max_level : known) return { ok: false, error: 'SKILL_FULL' };
  if (points(state).left < 1) return { ok: false, error: 'NO_POINTS' };
  state.crafts = { ...(state.crafts || {}), [id]: branch ? { ...state.crafts[id], [branch]: rank(state, id, branch) + 1 } : {} };
  return { ok: true };
}

// ---- the setting on a wagon ----
const wagonOf = (state, uid) => state.wagons.find((w) => w.uid === uid) || null;
const inTown = (w) => Boolean(w && w.location && !w.trip);

/** Choose the craft for a wagon (null: none), in town only. A piece already begun waits until that craft is taken up again. */
export function choose(state, uid, id) {
  const w = wagonOf(state, uid);
  if (!inTown(w)) return { ok: false, error: 'CRAFT_NOT_IN_TOWN' };
  if (id && !learned(state, id)) return { ok: false, error: 'CRAFT_NOT_LEARNED' };
  if (id !== w.craft) delete w.craftMat;
  if (id) w.craft = id; else delete w.craft;
  return { ok: true };
}

const store = (state) => { const h = homeOf(state); return stepWith(h, 'stores') ? h.store : null; };
/** What the warehouse has for a wagon's craft: [{ good, id, name, worth, n }], or null without a warehouse. */
export function materials(state, w) {
  const s = store(state), c = def(w && w.craft);
  return s && c ? c.materials.map((m) => ({ ...m, n: (s[m.good] || { n: 0 }).n })) : null;
}
/** Use a good from the warehouse for a wagon's craft (null: scraps), in town only. */
export function chooseMaterial(state, uid, good) {
  const w = wagonOf(state, uid);
  if (!inTown(w)) return { ok: false, error: 'CRAFT_NOT_IN_TOWN' };
  const list = materials(state, w);
  if (good && !list) return { ok: false, error: 'NO_WAREHOUSE' };
  if (good && !list.some((m) => m.good === good)) return { ok: false, error: 'CRAFT_UNKNOWN' };
  if (good) w.craftMat = good; else delete w.craftMat;
  return { ok: true };
}

// ---- making ----
export const hoursFor = (state, id) => Math.round(D.hours * (1 - boon(state, id, 'hands')));
const done = (w) => Math.max(0, Number(w.craftWork && w.craftWork[w.craft]) || 0);

/** Hours on the road go into the piece in hand. */
export function work(state, w, hours) {
  if (learned(state, w.craft) && hours > 0) w.craftWork = { ...(w.craftWork || {}), [w.craft]: done(w) + hours };
}
/** How a wagon's work stands at a game hour: { pct: of the piece in hand, ready: pieces that come out on arrival }. */
export function progress(state, w, hour) {
  if (!learned(state, w.craft)) return { pct: 0, ready: 0 };
  const need = hoursFor(state, w.craft), h = done(w) + (w.trip ? Math.max(0, hour - w.trip.depart_h) : 0);
  return { pct: (h % need) / need, ready: Math.floor(h / need) };
}

const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const sameAs = (id, worth) => (x) => x.id === id && x.worth === worth;
function stow(state, id, worth) {
  state.trunk ||= [];
  const same = state.trunk.find(sameAs(id, worth));
  if (same) same.n += 1; else state.trunk.push({ id, worth, n: 1 });
}

/** A wagon has arrived: the pieces finished on the way go in the trunk. Returns [{ id, name, rare, worth, used: good or null }]. */
export function finish(state, w, rng) {
  const c = def(w.craft), out = [];
  if (!learned(state, w.craft)) return out;
  const need = hoursFor(state, c.id);
  for (; done(w) >= need; w.craftWork[c.id] -= need) {
    const s = store(state), m = s && c.materials.find((x) => x.good === w.craftMat && s[x.good] && s[x.good].n > 0);
    if (m && (s[m.good].n -= 1) < 1) delete s[m.good];
    const rare = rng() < boon(state, c.id, 'finds') + (m ? D.material_chance : 0);
    const p = !rare ? pick(c.plain, rng) : m || pick(c.scraps, rng), worth = Math.round(p.worth * (1 + boon(state, c.id, 'art')));
    stow(state, p.id, worth);
    out.push({ id: p.id, name: p.name, rare, worth, used: m ? m.good : null });
  }
  return out;
}

// ---- selling and keeping ----
/** How many of a kind a town still remembers buying. */
function remembered(state, town, id, hour) {
  const x = state.craftSold && state.craftSold[town] && state.craftSold[town][id];
  return x ? Math.max(0, x.n - Math.max(0, hour - x.h) / (D.forget_days * HOURS_PER_DAY)) : 0;
}
const pays = (worth, before) => Math.max(1, Math.round(worth * Math.max(D.repeat_least, D.repeat ** before)));

/** What the town pays now for one piece. */
export const price = (state, town, id, worth, hour) => pays(worth, remembered(state, town, id, hour));
/** What the whole trunk brings in a town, the best of each kind first. */
export function priceAll(state, town, hour) {
  const sold = {};
  return sorted(state).reduce((sum, x) => {
    for (let i = 0; i < x.n; i++) { const b = (sold[x.id] ??= remembered(state, town, x.id, hour)); sum += pays(x.worth, b); sold[x.id] = b + 1; }
    return sum;
  }, 0);
}
const sorted = (state) => (state.trunk || []).filter((x) => pieceDef(x.id)).sort((a, b) => b.worth - a.worth);

/** Sell one piece, or with no id all of them, in the town where the wagon is parked; the money goes on the wagon. { ok, money, n }. */
export function sell(state, uid, hour, id = null, worth = 0) {
  const w = wagonOf(state, uid);
  if (!inTown(w)) return { ok: false, error: 'CRAFT_NOT_IN_TOWN' };
  const list = id ? (state.trunk || []).filter(sameAs(id, worth)).map((x) => ({ ...x, n: 1 })) : sorted(state).map((x) => ({ ...x }));
  if (!list.length) return { ok: false, error: 'NO_SUCH_PIECE' };
  let money = 0, n = 0;
  const book = ((state.craftSold ||= {})[w.location] ||= {});
  for (const x of list) for (let i = 0; i < x.n; i++) {
    const before = remembered(state, w.location, x.id, hour);
    money += pays(x.worth, before); n++;
    book[x.id] = { n: before + 1, h: Math.floor(hour) };
    takeOut(state, x.id, x.worth);
  }
  w.cash = (Number(w.cash) || 0) + money;
  return { ok: true, money, n };
}
function takeOut(state, id, worth) {
  const x = (state.trunk || []).find(sameAs(id, worth));
  if (!x) return false;
  x.n -= 1;
  if (x.n < 1) state.trunk = state.trunk.filter((y) => y !== x);
  return true;
}

export const kept = (state, id) => (state.collection || []).find((x) => x.id === id) || null;
/** Put a piece in the Collection. If one of its kind is there, a finer one takes its place and the old one goes back in the trunk. */
export function keep(state, id, worth, hour) {
  const old = kept(state, id);
  if (old && old.worth >= worth) return { ok: false, error: 'PIECE_KEPT' };
  if (!takeOut(state, id, worth)) return { ok: false, error: 'NO_SUCH_PIECE' };
  if (old) stow(state, id, old.worth);
  state.collection = [...(state.collection || []).filter((x) => x !== old), { id, worth, h: Math.floor(hour) }];
  return { ok: true };
}
/** Take a piece out of the Collection, back into the trunk. */
export function unkeep(state, id) {
  const x = kept(state, id);
  if (!x) return { ok: false, error: 'NO_SUCH_PIECE' };
  state.collection = state.collection.filter((y) => y !== x);
  stow(state, id, x.worth);
  return { ok: true };
}

// ---- saves ----
const num = (v) => Math.max(0, Number(v) || 0);
const entries = (o) => Object.entries(o && typeof o === 'object' ? o : {});
export function sanitizeWagon(w) {
  if (!w) return {};
  const begun = Object.fromEntries(entries(w.craftWork).map(([k, v]) => [k, num(v)]).filter(([, v]) => v > 0));
  return {
    ...(typeof w.craft === 'string' ? { craft: w.craft } : {}), ...(typeof w.craft === 'string' && typeof w.craftMat === 'string' ? { craftMat: w.craftMat } : {}),
    ...(Object.keys(begun).length ? { craftWork: begun } : {}),
  };
}
/** { trunk, collection, craftSold } of a save, checked. */
export function sanitize(state) {
  const list = (l) => (Array.isArray(l) ? l : []).filter((x) => x && typeof x.id === 'string' && num(x.worth) > 0), had = new Set();
  return {
    trunk: list(state.trunk).filter((x) => Math.floor(num(x.n)) >= 1).map((x) => ({ id: x.id, worth: Math.round(num(x.worth)), n: Math.floor(num(x.n)) })),
    collection: list(state.collection).filter((x) => !had.has(x.id) && had.add(x.id)).map((x) => ({ id: x.id, worth: Math.round(num(x.worth)), h: Math.floor(num(x.h)) })),
    craftSold: Object.fromEntries(entries(state.craftSold).map(([t, b]) => [t, Object.fromEntries(entries(b).map(([k, x]) => [k, { n: num(x && x.n), h: Math.floor(num(x && x.h)) }]).filter(([, x]) => x.n > 0))]).filter(([, b]) => Object.keys(b).length)),
  };
}
