// The wagons on the map (art/wagon.webp, src/ui/wagon_sprite.js): which way they face, how they walk, and the look ahead along the trail.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as travel from '../src/travel.js';
import { FRAME, viewOf, turn, frameOf, sideways } from '../src/ui/wagon_sprite.js';
import { ART } from '../src/ui/fmt.js';

// 1. the picture: seven frames in a row, three times their size on the map, with a clear background
const b = fs.readFileSync(new URL('../' + ART.wagon, import.meta.url));
assert.equal(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 16), 'RIFFWEBPVP8X');
assert.deepEqual([b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1, Boolean(b[20] & 16)], [FRAME.w * 3 * 7, FRAME.h * 3, true]);

// 2. within 30 degrees of vertical a wagon is seen from the front (south) or from behind (north), else from the side
const at = (deg) => viewOf(100 * Math.sin((deg * Math.PI) / 180), -100 * Math.cos((deg * Math.PI) / 180)); // degrees clockwise from north
for (const [deg, view] of [[0, 'n'], [29, 'n'], [31, 'e'], [90, 'e'], [149, 'e'], [151, 's'], [180, 's'], [209, 's'], [211, 'w'], [270, 'w'], [329, 'w'], [331, 'n']]) assert.equal(at(deg), view, `${deg} degrees`);
assert.equal(viewOf(0, 0), null, 'no direction');
assert.ok(sideways('e') && sideways('w') && !sideways('n') && !sideways('s'));

// 3. a view holds for a moment, so that a crooked trail does not make the wagon flicker
let v = turn(null, 'e', 1000);
assert.equal(v.view, 'e');
assert.equal(turn(v, 's', 1200), v, 'too soon');
assert.equal(turn(v, null, 9000), v, 'no direction: as it was');
v = turn(v, 's', 1500);
assert.deepEqual(v, { view: 's', since: 1500 });
assert.equal(turn(null, null, 0).view, 'e', 'to begin with');

// 4. walking goes through the frames of the view; standing still shows the first
const walk = (view) => { const out = []; for (let t = 0; t < 2400; t += 10) { const f = frameOf(view, true, t); if (f.i !== out.at(-1)) out.push(f.i); } return out; };
assert.deepEqual(walk('e').slice(0, 5), [0, 1, 2, 1, 0]);
assert.deepEqual(walk('s').slice(0, 3), [3, 4, 3]);
assert.deepEqual(walk('n').slice(0, 3), [5, 6, 5]);
assert.ok(frameOf('w', true, 0).flip && !frameOf('e', true, 0).flip, 'west is east in the mirror');
for (const [view, i] of [['e', 0], ['w', 0], ['s', 3], ['n', 5]]) for (const t of [0, 155, 777]) assert.equal(frameOf(view, false, t).i, i, `${view} standing`);

// 5. the points behind and ahead on the trail stop at its ends
const trip = { depart_h: 0, eta_h: 10, road: { km: 100, pts: [0, 0, 1, 0], marks: [[0, 0], [1, 100]] } };
const near = (p, lon) => assert.ok(Math.abs(p.lon - lon) < 1e-9 && p.lat === 0, `${p.lon} is not ${lon}`);
near(travel.tripPoint(trip, 5), 0.5);
near(travel.tripPoint(trip, 5, 20), 0.7);
near(travel.tripPoint(trip, 5, -20), 0.3);
near(travel.tripPoint(trip, 0, -20), 0);
near(travel.tripPoint(trip, 9, 20), 1);
console.log('Wagons on the map verified.');
