/* Take Cover: the rules. A game of Battleship against the outlaws in an ambush.
   The outlaws hide on a small board, two by two behind crates (two squares side by side), and one alone if their number is odd. The player's crew is placed on a map of the ground, 9 squares by 12.
   The player fires one shot a turn, and a hit drops one outlaw; then a pair fires twice, or once if one of them is down, and one alone fires once: a shot for every outlaw left standing, but never more than MAX_SHOTS. A shot that lands next to a target is "near",
   for both sides. All of it is plain data and pure functions of (state, random), so that it can be saved and tested.
   src/combat.js plays it in a real ambush (`hide` in state.fight); the page, minigames/cover, only shows it. */

export const OUTLAW_ROWS = 4, COLS = 9, ROWS = 12, MAX_SHOTS = 4;
/* How wide the outlaws' board is, by strength: the two biggest gangs have more room to hide. A game keeps it in `cols`. */
export const OUTLAW_COLS = { 1: 6, 2: 6, 3: 6, 4: 7, 5: 8 };

/* How often each gang uses what it has learned (0 to 1), by strength; otherwise it fires anywhere. A big gang fires so
   many shots that it must be less clever, or nobody could beat it. With these an ordinary player without hired guards wins
   about 100, 96, 87, 69 and 51 games in 100 on the canyon. */
export const WITS = { 1: 0.9, 2: 0.75, 3: 0.5, 4: 0.32, 5: 0.28 };

/* What each square of a map is: . open ground, r rough (brush, rubble, a ledge), h high (the top of a cliff, boulder, wall), c the face or edge of a cliff, where nobody stands
   (owner, 2 Jan 2027), w water, i ice.
   Ice holds everything but the wagon. On the mountain, anything can stand on the two bodies, so they are open ground (the owner's rules). */
export const LAND = {
  canyon: [
    'c...rcr..',
    'c.rrrcrhr',
    'c....rrr.',
    'c.r.r....',
    'crhh.hhr.',
    'hcw..r...',
    'hcwr.....',
    'hcwr..hh.',
    'ccrrr.hh.',
    'crrrrr...',
    'rrrhrc...',
    'rrrrrrc..',
  ],
  mountain: [
    'rrrrii..r',
    'iiiiiiirr',
    'rrirriir.',
    'rr....i.r',
    'cr.r.rric',
    'hr.rrrrch',
    'hcccrrich',
    'c..h..ich',
    '...c..rch',
    'rrrc...ch',
    'rrrc...cc',
    '...h...cc',
  ],
  plains: [
    '.rwwwrrr.',
    '.rwwwwwww',
    '.rrwrrwwr',
    'r.wr...rr',
    '.rr..r.rr',
    'rr..r...r',
    'r.rrrrrrr',
    'rrrr.....',
    'r.rr...rr',
    '.rr...rrr',
    '..r...rr.',
    '.r...r.rr',
  ],
  forest: [ // trees, logs, stumps and the wall are high: they block like cliffs (the owner's rule)
    'hrhhrhrrh',
    'hhhhh.rrh',
    'hhrh.rr.h',
    'hh....r.r',
    'hhr..hhhh',
    'hr.hr...r',
    'hhhh.hrrh',
    'r......rh',
    'rrrh...rh',
    'hhhhh...r',
    'hhrr....r',
    'rrr...rrr',
  ],
};

/* A piece is one square wide and takes as many hits as it has squares. `on`: the land it can stand on. */
export const PIECES = {
  wagon: { size: 3, on: '.', name: 'wagon' },
  barrels: { size: 2, on: '.ri', name: 'barrels' },
  crates: { size: 2, on: '.ri', name: 'crates' },
  guard: { size: 1, on: '.rhi', name: 'guard' },
};

const around = (x, y) => {
  const out = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) out.push([x + a, y + b]);
  return out;
};
const key = (x, y) => y * COLS + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

/** A new game, with nothing placed yet. `guards`: how many hired guards ride along, besides the one who is always there. `count`: how many outlaws, if some are down already. */
export function newCover({ ground = 'canyon', strength = 1, guards = 0, count = Infinity } = {}, rnd = Math.random) {
  const s = Math.max(1, Math.min(5, Math.round(strength) || 1)), cols = OUTLAW_COLS[s], total = Math.max(1, Math.min(s + 1, count)), outlaws = [];
  for (let group = 0; outlaws.length < total;) { // the first of a pair is above the second, or to its left
    const across = rnd() < 0.5, size = Math.min(2, total - outlaws.length), row = Math.floor(rnd() * OUTLAW_ROWS), col = Math.floor(rnd() * cols);
    const at = Array.from({ length: size }, (_, i) => ({ row: row + (across ? 0 : i), col: col + (across ? i : 0), group, down: false }));
    if (at.some((a) => a.row >= OUTLAW_ROWS || a.col >= cols || outlaws.some((o) => o.row === a.row && o.col === a.col))) continue;
    outlaws.push(...at); group += 1;
  }
  const kinds = ['wagon', 'barrels', 'crates', ...Array(1 + Math.max(0, Math.min(4, Math.round(guards) || 0))).fill('guard')];
  const first = rnd() < 0.5 ? 0 : 1; // the guards are a man and a woman by turns
  return {
    ground: Object.hasOwn(LAND, ground) ? ground : 'canyon', strength: s, cols, phase: 'place', outlaws, shots: [], theirs: [],
    pieces: kinds.map((kind, i) => ({ kind, art: kind === 'guard' && (i + first) % 2 ? 'sharpshooter' : kind, x: null, y: null, turn: 0, hits: 0 })),
  };
}

/** The squares a piece covers at (x, y), its top left square. An odd quarter turn lies across the map. */
export function squares(kind, x, y, turn) {
  return Array.from({ length: PIECES[kind].size }, (_, i) => (turn % 2 ? [x + i, y] : [x, y + i]));
}
const placed = (p) => p.x !== null;
const covers = (p, x, y) => placed(p) && squares(p.kind, p.x, p.y, p.turn).some(([a, b]) => a === x && b === y);

/** Which of the squares piece `i` would cover are bad: off the map, on the wrong land or on another piece. */
export function badSquares(state, i, x, y, turn) {
  const kind = state.pieces[i].kind, land = LAND[state.ground];
  return squares(kind, x, y, turn).filter(([a, b]) => !inside(a, b) || !PIECES[kind].on.includes(land[b][a])
    || state.pieces.some((p, j) => j !== i && covers(p, a, b)));
}

/** Puts piece `i` down if it fits there. Returns whether it did. */
export function place(state, i, x, y, turn) {
  if (state.phase !== 'place' || badSquares(state, i, x, y, turn).length) return false;
  Object.assign(state.pieces[i], { x, y, turn: PIECES[state.pieces[i].kind].size > 1 ? turn : 0 }); // guards never turn: they face the outlaws
  return true;
}

/** Turns piece `i` a quarter on the map, moving it along by a square or two if that makes it fit. Returns whether it turned. */
export function turnPiece(state, i) {
  const p = state.pieces[i], turn = (p.turn + 1) % 4, n = PIECES[p.kind].size;
  if (n === 1) return false;
  if (!placed(p)) { p.turn = turn; return true; }
  const mid = Math.floor((n - 1) / 2), tries = [];
  for (let from = 0; from < n; from++) for (let to = 0; to < n; to++) tries.push([from, to]);
  tries.sort((a, b) => Math.abs(a[0] - mid) + Math.abs(a[1] - mid) - Math.abs(b[0] - mid) - Math.abs(b[1] - mid));
  for (const [from, to] of tries) { // the square `from` stays covered, now by the piece's square `to`
    const x = turn % 2 ? p.x - to : p.x + from, y = turn % 2 ? p.y + from : p.y - to;
    if (place(state, i, x, y, turn)) return true;
  }
  return false;
}

/** Puts down whatever is not on the map yet, anywhere it fits. */
export function placeRest(state, rnd = Math.random) {
  const spotsFor = (i) => {
    const out = [];
    for (let turn = 0; turn < (PIECES[state.pieces[i].kind].size > 1 ? 4 : 1); turn++) for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (!badSquares(state, i, x, y, turn).length) out.push([x, y, turn]);
    }
    return out;
  };
  const todo = () => state.pieces.map((p, i) => i).filter((i) => !placed(state.pieces[i])).sort((a, b) => PIECES[state.pieces[b].kind].size - PIECES[state.pieces[a].kind].size);
  for (const i of todo()) {
    const spots = spotsFor(i);
    if (!spots.length) { // the player's own placing left no room for it: start over with all of them
      state.pieces.forEach((p) => { p.x = null; p.y = null; });
      return placeRest(state, rnd);
    }
    place(state, i, ...pick(spots, rnd));
  }
  return state;
}

/** Ends the placing. False while something is not on the map. */
export function begin(state) {
  if (state.phase !== 'place' || !state.pieces.every(placed)) return false;
  state.phase = 'you';
  return true;
}

export const standing = (state) => state.outlaws.filter((o) => !o.down).length;
export const sunk = (p) => p.hits >= PIECES[p.kind].size;

/** The player's shot. Returns { row, col, what: 'hit' | 'near' | 'miss' }, or null if it cannot be fired. */
export function shoot(state, row, col) {
  if (state.phase !== 'you' || !(row >= 0 && row < OUTLAW_ROWS && col >= 0 && col < state.cols) || state.shots.some((s) => s.row === row && s.col === col)) return null;
  const hit = state.outlaws.find((o) => o.row === row && o.col === col);
  if (hit) hit.down = true;
  const near = state.outlaws.some((o) => !o.down && Math.abs(o.row - row) <= 1 && Math.abs(o.col - col) <= 1);
  const shot = { row, col, what: hit ? 'hit' : near ? 'near' : 'miss' };
  state.shots.push(shot);
  state.phase = standing(state) ? 'them' : 'won';
  state.volley = Math.min(MAX_SHOTS, standing(state)); // how many shots they still have this turn
  return shot;
}

/** Where the outlaws aim: only from what their own shots have shown them, never from the player's layout. */
export function aim(state, rnd = Math.random, wits = WITS[state.strength]) {
  const done = new Set(state.theirs.map((s) => key(s.x, s.y))), land = LAND[state.ground], free = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!done.has(key(x, y)) && land[y][x] !== 'w') free.push([x, y]);
  if (rnd() >= wits) return pick(free, rnd);
  const open = (x, y) => inside(x, y) && !done.has(key(x, y)) && land[y][x] !== 'w';
  const cold = new Set(), hits = new Set(state.theirs.filter((s) => s.what === 'hit').map((s) => key(s.x, s.y)));
  for (const s of state.theirs) if (s.what === 'miss') for (const [x, y] of around(s.x, s.y)) if (inside(x, y)) cold.add(key(x, y));
  // something is hit but not finished: go on along it, else beside it
  const line = [], side = [];
  for (const a of state.theirs) {
    if (a.what !== 'hit' || sunk(state.pieces[a.piece])) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = a.x + dx, y = a.y + dy;
      if (open(x, y) && !cold.has(key(x, y))) (state.theirs.some((b) => b.piece === a.piece && b.x === a.x - dx && b.y === a.y - dy) ? line : side).push([x, y]);
    }
  }
  if (line.length || side.length) return pick(line.length ? line : side, rnd);
  // else next to the most near misses that nothing explains yet, and never where a clean miss rules it out
  const hot = state.theirs.filter((s) => s.what === 'near' && !around(s.x, s.y).some(([x, y]) => inside(x, y) && hits.has(key(x, y))));
  const ok = free.filter(([x, y]) => !cold.has(key(x, y))), list = ok.length ? ok : free;
  const score = list.map(([x, y]) => hot.filter((s) => Math.abs(s.x - x) <= 1 && Math.abs(s.y - y) <= 1).length), best = Math.max(...score);
  return pick(list.filter((_, i) => score[i] === best), rnd);
}

/** One outlaw's shot. Returns { x, y, what: 'hit' | 'near' | 'miss', piece?, sunk? }, or null if it is not their turn. */
export function theyShoot(state, rnd = Math.random, wits = WITS[state.strength]) {
  if (state.phase !== 'them') return null;
  const [x, y] = aim(state, rnd, wits), piece = state.pieces.findIndex((p) => covers(p, x, y));
  const shot = { x, y, what: 'miss' };
  if (piece >= 0) {
    state.pieces[piece].hits += 1;
    Object.assign(shot, { what: 'hit', piece, sunk: sunk(state.pieces[piece]) });
  } else if (around(x, y).some(([a, b]) => inside(a, b) && !state.theirs.some((s) => s.x === a && s.y === b) && state.pieces.some((p) => covers(p, a, b)))) shot.what = 'near';
  state.theirs.push(shot);
  state.volley -= 1;
  if (state.pieces.every(sunk)) state.phase = 'lost';
  else if (state.volley <= 0) state.phase = 'you';
  return shot;
}

/** A Sharpshooter's second shot: it is the player's turn again before they answer. False when the game is over. */
export function again(state) {
  if (state.phase !== 'them') return false;
  state.phase = 'you'; state.volley = 0; state.extra = true;
  return true;
}

/** The outlaws' whole answer to a shot, or to a player who tried to run and gave them a turn for nothing (`free`). */
export function volley(state, rnd = Math.random, wits, free = false) {
  if (free && state.phase === 'you') { state.phase = 'them'; state.volley = Math.min(MAX_SHOTS, standing(state)); }
  while (state.phase === 'them') theyShoot(state, rnd, wits);
}

/** The same game after only the first `n` of the outlaws' shots, so that a page can show them one by one. */
export function rewind(state, n) {
  const theirs = state.theirs.slice(0, n);
  return { ...state, theirs, phase: n < state.theirs.length ? 'them' : state.phase, pieces: state.pieces.map((p, i) => ({ ...p, hits: theirs.filter((t) => t.piece === i).length })) };
}

/** A game out of a save, waiting for the player's shot: built again from where things are, so that nothing in it can be wrong. Null if it is no such game. */
export function restore(old) {
  const whole = (v, below) => Number.isInteger(v) && v >= 0 && v < below, list = (v, most) => Array.isArray(v) && v.length <= most && v.every((o) => o && typeof o === 'object');
  const twice = (all, at) => new Set(all.map(at)).size !== all.length;
  if (!old || typeof old !== 'object' || !Object.hasOwn(LAND, old.ground) || !whole(old.strength, 6) || !old.strength) return null;
  const cols = OUTLAW_COLS[old.strength], { outlaws, pieces, shots, theirs } = old;
  if (!list(outlaws, old.strength + 1) || !outlaws.length || !list(pieces, 8) || pieces.length < 4 || !list(shots, OUTLAW_ROWS * cols) || !list(theirs, COLS * ROWS)) return null;
  if (![...outlaws, ...shots].every((o) => whole(o.row, OUTLAW_ROWS) && whole(o.col, cols)) || !outlaws.every((o) => whole(o.group, 3)) || !theirs.every((t) => whole(t.x, COLS) && whole(t.y, ROWS))) return null;
  if (twice(outlaws, (o) => o.row * cols + o.col) || twice(shots, (o) => o.row * cols + o.col) || twice(theirs, (t) => key(t.x, t.y))) return null;
  const s = newCover({ ground: old.ground, strength: old.strength, guards: pieces.length - 4 });
  s.outlaws = outlaws.map(({ row, col, group }) => ({ row, col, group, down: shots.some((q) => q.row === row && q.col === col) }));
  for (const [i, p] of pieces.entries()) {
    if (!whole(p.x, COLS) || !whole(p.y, ROWS) || !whole(p.turn, 4) || !place(s, i, p.x, p.y, p.turn)) return null;
    if (s.pieces[i].kind === 'guard') s.pieces[i].art = p.art === 'sharpshooter' ? 'sharpshooter' : 'guard';
  }
  s.shots = shots.map(({ row, col, what }) => ({ row, col, what: s.outlaws.some((o) => o.row === row && o.col === col) ? 'hit' : what === 'near' ? 'near' : 'miss' }));
  for (const t of theirs) {
    const piece = s.pieces.findIndex((p) => covers(p, t.x, t.y)), shot = { x: t.x, y: t.y, what: t.what === 'near' ? 'near' : 'miss' };
    if (piece >= 0) { s.pieces[piece].hits += 1; Object.assign(shot, { what: 'hit', piece, sunk: sunk(s.pieces[piece]) }); }
    s.theirs.push(shot);
  }
  if (!standing(s) || s.pieces.every(sunk)) return null;
  s.phase = 'you'; s.volley = 0;
  if (old.extra === true) s.extra = true; // closed during a second shot: there is no third
  return s;
}
