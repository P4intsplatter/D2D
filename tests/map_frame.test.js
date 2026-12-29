// The frame around the map (src/ui/map_frame.js): how wide it is, and repeats that fill each side exactly.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { frameWidth, repeats, holdView, margins, sheetZoom, plain } from '../src/ui/map_frame.js';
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

// the paper's edge: an odd number of plain pieces, every other one mirrored, fills the room between the corners
for (const len of [627, 850, 895, 1600, 5000, 46000]) {
  const { n, size } = plain(len);
  assert.ok(n >= 1 && n % 2 === 1, 'odd, so that the last piece meets the corner');
  assert.ok(Math.abs(n * size - (len - 627 + 120)) < 1e-6, 'fills the side');
  if (len > 800) assert.ok(size > 120 * 0.6 && size < 120 * 1.7, 'not stretched out of shape');
}

// the view stays by the frame
const edge = [[-125, 25], [-93.5, 49.13]], outer = [[-129, 22], [-89.5, 52]];
const hold = (c, z, w = 375, h = 720, low = 0) => holdView(c, z, w, h, edge, outer, 4, low);
const pxEast = (lon, z) => ((lon + 180) / 360) * 512 * 2 ** z;
assert.deepEqual(hold([-105, 39.7], 8), [-105, 39.7], 'inland, nothing changes');
const pxNorth = (lat, z) => (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * 512 * 2 ** z;
{ // at the farthest zoom too, the view stops where the sheet of paper ends
  const [lon, lat] = hold([-128, 51], 4);
  assert.ok(Math.abs(pxEast(lon, 4) - 375 / 2 - pxEast(-129, 4)) < 0.01, 'at its west end');
  assert.ok(Math.abs(pxNorth(lat, 4) - 720 / 2 - pxNorth(52, 4)) < 0.01, 'and at its north end');
}
{ // farther out than that, the paper's edge shrinks with the map
  const at4 = margins(375, 720, edge, outer, 4, 4), at3 = margins(375, 720, edge, outer, 4, 3);
  assert.deepEqual(at4, margins(375, 720, edge, outer, 4), 'up to there it does not');
  for (const side of Object.keys(at4)) assert.ok(Math.abs(at3[side] - at4[side] / 2) < 1e-6);
}
for (const [w, h] of [[375, 720], [1600, 900]]) { // zoomed out until the sheet just fills the view, to show two roads
  const z = sheetZoom(w, h, outer), wide = pxEast(-89.5, z) - pxEast(-129, z), tall = pxNorth(22, z) - pxNorth(52, z);
  assert.ok(wide > w - 0.01 && tall > h - 0.01 && Math.min(wide - w, tall - h) < 0.01, 'the sheet fills the view, and no more');
}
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
for (const [w, h] of [[375, 720], [686, 724], [1600, 900]]) {
  const gap = margins(w, h, edge, outer, 4), [lon] = hold([-129, 52], 9, w, h);
  assert.ok(Math.abs(pxEast(-125, 9) - (pxEast(lon, 9) - w / 2) - gap.l) < 0.01, 'the paper ends where the panning does');
  for (const side of Object.values(gap)) assert.ok(side > frameWidth(10, 4, 10) + 10, 'and shows past the frame at the closest zoom');
}
assert.ok(hold([-97, 22], 8, 375, 720, 200)[1] < hold([-97, 22], 8)[1], 'a card at the bottom leaves room to pull the coast above it');

const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
for (const f of ['src/ui/map_frame.js', ART.frame.corner, ART.frame.edge, ART.frame.paper]) assert.ok(sw.includes(`"${f}"`), `${f} works offline`);
console.log('map_frame: ok');
