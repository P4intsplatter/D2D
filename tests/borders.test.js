// The atlas's border lines without the loose scraps of coast (src/ui/borders.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { withoutScraps, canadaGaps, sidesOf, tintOf, tinted, TINTS } from '../src/ui/borders.js';
import { shapeAt, bandWidth } from '../src/ui/tint_layer.js';

const bordersOf = (side) => side.runs.filter((r) => r.real).map((r) => r.pts);

{ // a long line in two pieces stays whole, a loose scrap goes, and a short piece of the Canadian border stays
  const a = [[-110, 41], [-109, 41]], b = [[-109, 41], [-109, 41.1]], scrap = [[-123, 47.05], [-122.98, 47.06]], north = [[-117.4, 49], [-117.2, 49.001]];
  assert.deepEqual(withoutScraps([a, scrap, b, north]), [a, b, north]);
}

{ // the real map: the scraps were cut from the file itself (28 Dec 2026, docs/MAP.md), so in no period is there one left
  const g = JSON.parse(fs.readFileSync(new URL('../map/data/political-boundaries.geojson', import.meta.url), 'utf8'));
  g.features.forEach((f, i) => assert.equal(f.id, i, 'a line is numbered by its place in the file'));
  for (const s of g.snapshots) {
    const all = s.lineIds.map((i) => g.features[i].geometry.coordinates);
    assert.deepEqual([...s.lineIds].sort((a, b) => a - b), g.features.filter((f) => f.properties.snapshotIds.includes(s.id)).map((f) => f.id), `${s.id}: its list and the lines agree`);
    assert.equal(withoutScraps(all).length, all.length, `${s.id}: scraps`);
    // and the marks the owner pointed at, by Olympia, are gone
    assert.ok(!all.some((l) => l.some(([x, y]) => Math.hypot(x + 123.001, y - 47.058) < 0.05)), 'no stray line by Olympia');
  }
}

{ // two squares side by side: each gets its own sides, running with the place on the right
  const lines = [[[-110, 41], [-110, 42], [-109, 42]], [[-109, 42], [-109, 41]], [[-109, 41], [-110, 41]], [[-109, 42], [-108, 42], [-108, 41], [-109, 41]]];
  const sides = sidesOf(lines, [{ place: 'west', at: [-109.5, 41.5] }, { place: 'east', at: [-108.5, 41.5] }]);
  assert.deepEqual(sides.map((s) => s.place).sort(), ['east', 'west']);
  for (const s of sides) { // clockwise: the sum over the edges is positive
    const ring = bordersOf(s).flat(); let sum = 0; for (let i = 1; i < ring.length; i++) sum += (ring[i][0] - ring[i - 1][0]) * (ring[i][1] + ring[i - 1][1]);
    assert.ok(sum > 0, s.place);
  }
}

{ // the real map: in every period every territory is found, the border with Canada has no gaps, and neighbours differ in colour
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../map/data/${f}`, import.meta.url), 'utf8'));
  const g = read('political-boundaries.geojson'), all = read('political-labels.geojson').features;
  for (const s of g.snapshots) {
    const labels = all.filter((f) => f.properties.fromDay <= s.properties.fromDay && s.properties.fromDay < f.properties.toDay);
    const drawn = s.lineIds.map((i) => g.features[i].geometry.coordinates), kept = withoutScraps(drawn), lines = [...kept, ...canadaGaps(kept)];
    const sides = sidesOf(lines, labels.map((f) => ({ place: f.properties, at: f.geometry.coordinates })));
    assert.deepEqual(sides.map((x) => x.place.name).sort(), labels.map((f) => f.properties.name).sort(), s.id);
    const north = lines.flatMap((l) => l.slice(1).map((p, i) => [l[i], p])).filter(([p, q]) => Math.abs(p[1] - 49) < 0.02 && Math.abs(q[1] - 49) < 0.02)
      .map(([p, q]) => [Math.min(p[0], q[0]), Math.max(p[0], q[0])]).sort((a, b) => a[0] - b[0]);
    let at = north[0][0]; for (const [w, e] of north) { if (at > -95.2) break; assert.ok(w <= at + 1e-6, `${s.id}: a gap at ${at}`); at = Math.max(at, e); }
    assert.ok(at > -95.2, 'as far as the Lake of the Woods');
    const own = new Map(); // each piece of border -> whose it is
    for (const x of sides) {
      assert.ok(TINTS[tintOf(x.place)], `no colour for ${x.place.name}`);
      for (const l of bordersOf(x)) for (let i = 1; i < l.length; i++) {
        const k = [l[i - 1].join(), l[i].join()].sort().join('|'), other = own.get(k);
        if (!other) own.set(k, x.place);
        else if (other !== x.place) assert.notEqual(tintOf(other), tintOf(x.place), `${s.id}: ${other.name} and ${x.place.name}`);
      }
    }
    const { tints } = tinted(drawn, labels);
    assert.equal(tints.length, labels.length);
    for (const t of tints) { // each outline closes, or the colour would run out of it
      t.runs.forEach((r, i) => { const next = t.runs[(i + 1) % t.runs.length].pts[0], end = r.pts[r.pts.length - 1]; assert.ok(Math.hypot(end[0] - next[0], end[1] - next[1]) < 2e-5, `${s.id}: ${t.place} is open`); });
      for (const z of [4, 9]) { const { ring, band } = shapeAt(t.runs, z); assert.ok(band.length && [...ring, ...band].every(Number.isFinite), t.place); }
    }
  }
}

{ // the bands' corners: pointed where the land turns round a long straight corner, round at a river's bends
  const L = [[-110, 42], [-108, 42], [-108, 41], [-109, 41], [-109, 40], [-110, 40], [-110, 42]]; // clockwise, one corner turning left
  const corners = (pts, z) => { const { band } = shapeAt([{ pts, real: true }], z), out = []; for (let i = 6; i < band.length; i += 7) out.push(band[i]); return out; };
  assert.deepEqual(corners(L, 8), [1, 1, 2, 1, 1, 1]);
  assert.ok(!corners(L.map(([x, y]) => [-110 + (x + 110) / 100, 42 + (y - 42) / 100]), 8).includes(2), 'too small for a point');
  assert.equal(bandWidth(3), 3.4); assert.equal(bandWidth(6), 5.5); assert.equal(bandWidth(10), 10); assert.ok(Math.abs(bandWidth(8) - 7.75) < 1e-9);
}

console.log('borders.test.js OK');
