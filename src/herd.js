// herd.js: pure. Livestock that runs alongside a full wagon instead of riding on it (the owner, 27 Dec 2026).
//
// Animals ride on the wagon and take up room like anything else. Once one is aboard and there is no room for the next, up to
// TUNING.max more may run alongside: they weigh nothing on the wagon and need no loading, but each trip there is a chance
// that one of them is lost: less on cattle trails, which are made for them (the owner, 28 Dec 2026). They are part of w.cargo like the rest; w.herd = { good: how many of them run alongside }.
// Cargo is taken away in many places (sold, stolen, delivered), so what is read here never counts more than there are.
export const TUNING = { max: 4, risk: 0.2 }; // a wagon's most alongside, all kinds together; the chance of losing one, each trip off the cattle trails
export const STORIES = [ // the owner's words
  'You lost unsecured livestock to a thief in the night.',
  'One of your animals ran off along the way.',
  'Disease struck, and one of your stock died.',
];

let stock = new Set();

export function init(data) {
  stock = new Set((Array.isArray(data && data.goods) ? data.goods : []).filter((g) => g.category === 'livestock').map((g) => g.id));
}

const held = (w, good) => Math.floor(Number(w && w.cargo && w.cargo[good]) || 0);

/** How many of a good run alongside this wagon. */
export const walking = (w, good) => Math.max(0, Math.min(Math.floor(Number(w && w.herd && w.herd[good]) || 0), held(w, good)));
/** How many animals run alongside it in all. */
export const total = (w) => Object.keys((w && w.herd) || {}).reduce((n, good) => n + walking(w, good), 0);
/** How many more of a good could run alongside: none unless it is livestock and there is livestock aboard already. */
export const places = (w, good) => (stock.has(good) && [...stock].some((id) => held(w, id) > 0) ? Math.max(0, TUNING.max - total(w)) : 0);

/** Is there any livestock with this wagon, aboard or alongside? */
export const any = (w) => [...stock].some((id) => held(w, id) > 0);

/** Forget animals that are gone. Call before the cargo grows. */
export function tidy(w) {
  if (!w || !w.herd) return;
  for (const good of Object.keys(w.herd)) { const n = walking(w, good); if (n > 0) w.herd[good] = n; else delete w.herd[good]; }
  if (!Object.keys(w.herd).length) delete w.herd;
}

/** One more runs alongside. It is counted in w.cargo by whoever puts it there. */
export function add(w, good) { w.herd = { ...(w.herd || {}), [good]: ((w.herd && w.herd[good]) || 0) + 1 }; }

/** One fewer runs alongside: it was sold, or there is room for it on the wagon now. */
export function less(w, good) {
  if (!w || !w.herd || !w.herd[good]) return;
  w.herd[good] -= 1;
  if (!w.herd[good]) delete w.herd[good];
  if (!Object.keys(w.herd).length) delete w.herd;
}

/** At the end of a trip: one animal may be lost, the less likely the larger the `trail` share (0 to 1) of its miles on cattle trails, and `times` as likely for what the driver wears (clothes.js). { good, text } or null. */
export function rollLoss(w, rng, trail = 0, times = 1) {
  tidy(w);
  const all = Object.entries((w && w.herd) || {}).flatMap(([good, n]) => Array(n).fill(good));
  if (!all.length || rng() >= TUNING.risk * (1 - trail) * times) return null;
  const good = all[Math.floor(rng() * all.length)], text = STORIES[Math.floor(rng() * STORIES.length)];
  less(w, good);
  if (w.cargo[good] > 1) w.cargo[good] -= 1;
  else { delete w.cargo[good]; if (w.cost) delete w.cost[good]; }
  return { good, text };
}

/** The saved field of a wagon, checked (state.js migrate). */
export function sanitize(w) {
  const herd = {};
  let left = TUNING.max;
  for (const good of Object.keys((w && w.herd && typeof w.herd === 'object' && w.herd) || {})) {
    const n = Math.min(left, walking(w, good));
    if (n > 0) { herd[good] = n; left -= n; }
  }
  return Object.keys(herd).length ? { herd } : {};
}
