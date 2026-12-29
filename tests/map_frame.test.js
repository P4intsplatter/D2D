// The frame around the map (src/ui/map_frame.js): how wide it is, and repeats that fill each side exactly.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { frameWidth, repeats, holdView } from '../src/ui/map_frame.js';
import { ART } from '../src/ui/fmt.js';

const thin = frameWidth(4, 4, 10);
assert.ok(Math.abs(frameWidth(10, 4, 10) / thin - 3) < 1e-9, 'three times as wide at the closest zoom');
assert.equal(frameWidth(3, 4, 10), thin); assert.equal(frameWidth(12, 4, 10), frameWidth(10, 4, 10));
for (let z = 4; z < 10; z += 0.25) assert.ok(frameWidth(z + 0.25, 4, 10) > frameWidth(z, 4, 10), 'grows all the way in');

for (const [len, t] of [[717, 18], [702, 18], [45875, 54], [2868, 26], [30, 18]]) {
  const { n, size } = repeats(len, t);
  assert.ok(Number.isInteger(n) && n >= 1);
  assert.ok(Math.abs((n + 0.5) * size - len) < 1e-6, 'fills the side');
  if (len > 700) assert.ok(Math.abs(size / ((t * 120) / 108) - 1) < 0.02, 'hardly stretched');
}

// the view stays by the frame
const edge = [[-125, 25], [-93.5, 49.13]], outer = [[-129, 22], [-89.5, 52]];
const hold = (c, z, w = 375, h = 720, low = 0) => holdView(c, z, w, h, edge, outer, 4, low);
const pxEast = (lon, z) => ((lon + 180) / 360) * 512 * 2 ** z;
assert.deepEqual(hold([-105, 39.7], 8), [-105, 39.7], 'inland, nothing changes');
assert.deepEqual(hold([-128, 51], 4), [-128, 51], 'nor with the whole map in view');
for (const [w, h] of [[375, 720], [686, 724], [1600, 900]]) {
  let first = 0;
  for (const z of [6, 7.5, 9, 10]) {
    const [lon, lat] = hold([-129, 52], z, w, h), past = pxEast(-125, z) - (pxEast(lon, z) - w / 2);
    first ||= past;
    assert.ok(Math.abs(past - first) < 0.01, 'the same strip at every zoom');
    assert.ok(past > frameWidth(z, 4, 10) && past < 170, 'the whole frame, and little more');
    const again = hold([lon, lat], z, w, h);
    assert.ok(Math.abs(again[0] - lon) < 1e-9 && Math.abs(again[1] - lat) < 1e-9, 'held once is held');
  }
}
assert.ok(hold([-97, 22], 8, 375, 720, 200)[1] < hold([-97, 22], 8)[1], 'a card at the bottom leaves room to pull the coast above it');

const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
for (const f of ['src/ui/map_frame.js', ART.frame.corner, ART.frame.edge]) assert.ok(sw.includes(`"${f}"`), `${f} works offline`);
console.log('map_frame: ok');
