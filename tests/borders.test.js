// The atlas's border lines without the loose scraps of coast (src/ui/borders.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { withoutScraps, canadaGaps, sidesOf, tintOf, tinted, TINTS } from '../src/ui/borders.js';

{ // a long line in two pieces stays whole, a loose scrap goes, and a short piece of the Canadian border stays
  const a = [[-110, 41], [-109, 41]], b = [[-109, 41], [-109, 41.1]], scrap = [[-123, 47.05], [-122.98, 47.06]], north = [[-117.4, 49], [-117.2, 49.001]];
  assert.deepEqual(withoutScraps([a, scrap, b, north]), [a, b, north]);
}

{ // the real map: in every period the scraps go, and with them hardly any of the length
  const g = JSON.parse(fs.readFileSync(new URL('../map/data/political-boundaries.geojson', import.meta.url), 'utf8'));
  const len = (ls) => ls.reduce((s, l) => s + l.reduce((t, p, i) => (i ? t + Math.hypot((p[0] - l[i - 1][0]) * 85, (p[1] - l[i - 1][1]) * 111) : 0), 0), 0);
  for (const s of g.snapshots) {
    const all = s.lineIds.map((i) => g.features[i].geometry.coordinates), kept = withoutScraps(all), gone = all.filter((l) => !kept.includes(l));
    assert.ok(gone.length > 200, `${s.id}: ${gone.length} scraps`);
    assert.ok(len(gone) / len(all) < 0.05, `${s.id}: ${(100 * len(gone) / len(all)).toFixed(1)}% of the length`);
    // nothing inland is lost: every line left out is within reach of the sea
    for (const l of gone) for (const [x, y] of l) assert.ok((x < -117 && y < 49.1) || (x > -98.5 && y < 31), `${s.id}: ${x},${y}`);
    // and the marks the owner pointed at, by Olympia, are gone
    assert.ok(!kept.some((l) => l.some(([x, y]) => Math.hypot(x + 123.001, y - 47.058) < 0.05)), 'no stray line by Olympia');
  }
}

{ // two squares side by side: each gets its own sides, running with the place on the right
  const lines = [[[-110, 41], [-110, 42], [-109, 42]], [[-109, 42], [-109, 41]], [[-109, 41], [-110, 41]], [[-109, 42], [-108, 42], [-108, 41], [-109, 41]]];
  const sides = sidesOf(lines, [{ place: 'west', at: [-109.5, 41.5] }, { place: 'east', at: [-108.5, 41.5] }]);
  assert.deepEqual(sides.map((s) => s.place).sort(), ['east', 'west']);
  for (const s of sides) { // clockwise: the sum over the edges is positive
    const ring = s.lines.flat(); let sum = 0; for (let i = 1; i < ring.length; i++) sum += (ring[i][0] - ring[i - 1][0]) * (ring[i][1] + ring[i - 1][1]);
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
      for (const l of x.lines) for (let i = 1; i < l.length; i++) {
        const k = [l[i - 1].join(), l[i].join()].sort().join('|'), other = own.get(k);
        if (!other) own.set(k, x.place);
        else if (other !== x.place) assert.notEqual(tintOf(other), tintOf(x.place), `${s.id}: ${other.name} and ${x.place.name}`);
      }
    }
    assert.equal(tinted(drawn, labels).bands.features.length, labels.length);
  }
}

console.log('borders.test.js OK');
