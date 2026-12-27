// wagon_sprite.js: which picture of a wagon the map shows. Pure: no DOM, no clock of its own.
// art/wagon.webp (the owner's engravings) is seven frames in a row, each 180 x 111 px, three times its size on the map:
// 0-2 from the side, heading right: standing, a short step, a long step. 3-4 from the front. 5-6 from behind.
export const FRAME = { w: 60, h: 37, ground: 34 }; // one frame at full size on the map, and how far down its wheels stand
const UP_DOWN = Math.tan(Math.PI / 6); // a trail within 30 degrees of vertical is seen from the front or from behind
const HOLD_MS = 400; // a view stays this long at least, so a crooked trail does not make the wagon flicker
const VIEWS = { // the frames of a walk, and how long each shows
  e: { steps: [0, 1, 2, 1], ms: 150 }, w: { steps: [0, 1, 2, 1], ms: 150, flip: true },
  s: { steps: [3, 4], ms: 240 }, n: { steps: [5, 6], ms: 240 },
};

/** The view for a trail running `dx` px right and `dy` px down on screen: 'n' | 's' | 'e' | 'w', or null if it runs nowhere. */
export function viewOf(dx, dy) {
  if (Math.hypot(dx, dy) < 0.5) return null;
  if (Math.abs(dx) <= Math.abs(dy) * UP_DOWN) return dy < 0 ? 'n' : 's';
  return dx < 0 ? 'w' : 'e';
}

/** The view to show at `t` ms, given the one shown so far ({ view, since } or null). */
export function turn(shown, view, t) {
  if (!shown) return { view: view || 'e', since: t };
  return !view || view === shown.view || t - shown.since < HOLD_MS ? shown : { view, since: t };
}

/** The frame at `t` ms: { i, flip }. A wagon that is not moving stands still. */
export function frameOf(view, walking, t) {
  const { steps, ms, flip = false } = VIEWS[view];
  return { i: steps[walking ? Math.floor(t / ms) % steps.length : 0], flip };
}

/** Seen from the side? (The other views are about half as wide.) */
export const sideways = (view) => view === 'e' || view === 'w';
