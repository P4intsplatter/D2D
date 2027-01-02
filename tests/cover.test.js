// Take Cover's rules (src/cover.js).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAND, PIECES, ROWS, COLS, newCover, squares, place, badSquares, turnPiece, placeRest, begin, shoot, theyShoot, aim, standing, sunk, OUTLAW_ROWS, OUTLAW_COLS, MAX_SHOTS, rewind, restore } from '../src/cover.js';

const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// 1. The maps: the right size, and room for the wagon.
for (const [name, land] of Object.entries(LAND)) {
  assert.equal(land.length, ROWS, name);
  for (const row of land) assert.match(row, new RegExp(`^[.rhwic]{${COLS}}$`), name);
}

// 2. Placing: land, edges and other pieces count; the owner's own layout for the canyon fits.
{
  const s = newCover({ strength: 3 }, seeded(1));
  assert.equal(s.outlaws.length, 4);
  assert.deepEqual(s.pieces.map((p) => p.kind), ['wagon', 'barrels', 'crates', 'guard']);
  assert.deepEqual(new Set(newCover({ guards: 1 }).pieces.slice(3).map((p) => p.art)), new Set(['guard', 'sharpshooter']), 'two guards are a man and a woman');
  assert.equal(place(s, 0, 0, 0, 0), false, 'no wagon on a cliff');
  assert.equal(place(s, 3, 2, 6, 0), false, 'nobody in the water');
  assert.ok([1, 2, 3].every((i) => !place(s, i, 0, 3, 0)), 'nobody on the edge of a cliff');
  assert.equal(place(s, 0, 4, 11, 0), false, 'not off the map');
  assert.equal(begin(s), false, 'not before all is placed');
  assert.ok(place(s, 0, 4, 4, 0) && place(s, 1, 6, 3, 1) && place(s, 2, 7, 10, 1) && place(s, 3, 0, 6, 0));
  assert.deepEqual(badSquares(s, 3, 4, 5, 0), [[4, 5]], 'not on the wagon');
  assert.equal(shoot(s, 0, 0), null, 'no shots while placing');
  assert.equal(turnPiece(s, 3), false, 'a guard does not turn');
  assert.ok(turnPiece(s, 1));
  assert.equal(s.pieces[1].turn, 2);
  assert.equal(squares('barrels', s.pieces[1].x, s.pieces[1].y, 2).length, 2);
  assert.ok(begin(s));
  assert.equal(place(s, 3, 0, 7, 0), false, 'nothing moves once the shooting starts');
}

// 2b. The snowy pass: the ice holds everything but the wagon, and anything can stand on the two bodies.
{
  const s = newCover({ ground: 'mountain' }, seeded(1));
  assert.deepEqual([0, 1, 2, 3].map((i) => badSquares(s, i, 4, 0, 1).length > 0), [true, false, false, false]);
  for (const [x, y] of [[4, 7], [5, 7], [4, 8], [5, 8], [5, 10], [5, 11]]) for (const i of [0, 1, 2, 3]) assert.ok(!badSquares(s, i, x, y, 0).some(([a, b]) => a === x && b === y), `${x},${y}`);
  assert.ok(place(s, 0, 5, 9, 0) && place(s, 1, 4, 7, 0));
}

// 3. The player's shot: hit, near and miss, and no square twice.
{
  const s = placeRest(newCover({ strength: 1 }, seeded(2)), seeded(3));
  s.outlaws = [{ row: 1, col: 1, group: 0, down: false }, { row: 3, col: 5, group: 1, down: false }];
  begin(s);
  assert.equal(shoot(s, 0, 0).what, 'near');
  assert.equal(shoot(s, 0, 3), null, 'their turn');
  assert.ok(theyShoot(s, seeded(4)) && theyShoot(s, seeded(5)), 'both groups fire');
  assert.equal(s.phase, 'you');
  assert.equal(shoot(s, 0, 0), null, 'not the same square again');
  assert.equal(shoot(s, 1, 1).what, 'hit');
  assert.equal(s.volley, 1, 'one is left to fire');
  theyShoot(s, seeded(6));
  assert.equal(shoot(s, 0, 1).what, 'miss', 'one who is down makes no near miss');
  theyShoot(s, seeded(7));
  shoot(s, 3, 5);
  assert.equal(s.phase, 'won');
  assert.equal(theyShoot(s), null);
}

// 3b. The gang: pairs side by side, one alone if the number is odd, and a full pair fires twice, half a pair once.
for (let g = 0; g < 200; g++) {
  const n = 1 + (g % 5), s = placeRest(newCover({ strength: n }, seeded(g)), seeded(g));
  assert.equal(s.outlaws.length, n + 1);
  assert.equal(s.cols, OUTLAW_COLS[n]);
  assert.equal(new Set(s.outlaws.map((o) => `${o.row},${o.col}`)).size, n + 1);
  assert.ok(s.outlaws.every((o) => o.row < OUTLAW_ROWS && o.col < s.cols));
  assert.equal(new Set(s.outlaws.map((o) => o.group)).size, Math.ceil((n + 1) / 2));
  for (let k = 0; k < Math.floor((n + 1) / 2); k++) { const [a, b] = s.outlaws.filter((o) => o.group === k); assert.equal(Math.abs(a.row - b.row) + Math.abs(a.col - b.col), 1); }
  begin(s); shoot(s, s.outlaws[0].row, s.outlaws[0].col);
  assert.equal(s.volley, Math.min(4, n), 'the other one of the pair still fires, and never more than four shots');
  assert.equal(MAX_SHOTS, 4);
  assert.equal(shoot({ ...s, phase: 'you' }, 0, s.cols), null, 'not beyond the edge of the board');
}

// 4. The outlaws never peek: moving what they have not found does not change where they aim.
{
  const s = placeRest(newCover({ strength: 2 }, seeded(8)), seeded(9));
  begin(s); shoot(s, 0, 0);
  const other = structuredClone(s);
  other.pieces.forEach((p) => { p.x = null; p.y = null; });
  for (let i = 0; i < 40; i++) assert.deepEqual(aim(s, seeded(i), 1), aim(other, seeded(i), 1));
}

// 5. Whole games: they end, a piece takes as many hits as it has squares, and a save in the middle changes nothing.
for (let g = 0; g < 150; g++) {
  const rnd = seeded(100 + g);
  let s = placeRest(newCover({ strength: 1 + (g % 5), guards: g % 3, ground: Object.keys(LAND)[g % Object.keys(LAND).length] }, rnd), rnd);
  assert.ok(begin(s));
  assert.equal(new Set(s.pieces.flatMap((p) => squares(p.kind, p.x, p.y, p.turn).map(String))).size, s.pieces.reduce((a, p) => a + PIECES[p.kind].size, 0));
  for (let i = 0; i < 400 && (s.phase === 'you' || s.phase === 'them'); i++) {
    if (s.phase === 'you') { const free = []; for (let r = 0; r < OUTLAW_ROWS; r++) for (let c = 0; c < s.cols; c++) if (!s.shots.some((q) => q.row === r && q.col === c)) free.push([r, c]); assert.ok(shoot(s, ...free[Math.floor(rnd() * free.length)])); }
    else { const t = theyShoot(s, rnd); assert.notEqual(LAND[s.ground][t.y][t.x], 'w'); }
    s = JSON.parse(JSON.stringify(s));
  }
  assert.ok(s.phase === 'won' ? standing(s) === 0 : s.phase === 'lost' && s.pieces.every(sunk));
  assert.equal(new Set(s.theirs.map((t) => `${t.x},${t.y}`)).size, s.theirs.length, 'never the same square twice');
}

// 5b. One game shown shot by shot, and one out of a save: the same game, or none at all.
{
  const rnd = seeded(5), s = placeRest(newCover({ strength: 4, guards: 2 }, rnd), rnd); begin(s);
  for (let i = 0; i < 6; i++) { shoot(s, i % 4, i); while (s.phase === 'them') theyShoot(s, rnd); }
  assert.equal(s.phase, 'you');
  assert.deepEqual(rewind(s, s.theirs.length), s); assert.equal(rewind(s, 1).theirs.length, 1); assert.equal(rewind(s, 1).phase, 'them');
  const back = restore(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back, s);
  const bad = (change) => { const c = JSON.parse(JSON.stringify(s)); change(c); return restore(c); };
  for (const change of [(c) => { c.strength = 9; }, (c) => { c.ground = 'constructor'; }, (c) => { c.pieces[0].x = 0; c.pieces[0].y = 0; }, (c) => { c.pieces[1].x = null; }, (c) => { c.pieces.length = 3; }, (c) => { c.outlaws[1] = c.outlaws[0]; }, (c) => { c.shots[0].col = '<b>'; }, (c) => { c.theirs = 'x'; }, (c) => { c.outlaws = []; }, (c) => { c.theirs = c.pieces.flatMap((p) => squares(p.kind, p.x, p.y, p.turn)).map(([x, y]) => ({ x, y, what: 'miss' })); }]) assert.equal(bad(change), null, String(change));
  assert.equal(restore(null), null); assert.ok(!JSON.stringify(bad((c) => { c.shots[0].what = '<b>'; c.pieces[3].art = '<b>'; c.theirs[0].what = '<b>'; })).includes('<'));
}

// 6. The page has a picture for each map and piece.
for (const name of [...Object.keys(LAND), ...Object.keys(PIECES), 'sharpshooter', ...[...Object.keys(PIECES), 'sharpshooter'].map((n) => `snow_${n}`), 'fire', 'outlaw', 'gang']) assert.ok(readFileSync(new URL(`../minigames/cover/art/${name}.webp`, import.meta.url)).length > 1000, name);

console.log('cover: all passed');
