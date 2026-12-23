// The atlas's border lines without the loose scraps of coast (src/ui/borders.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { withoutScraps } from '../src/ui/borders.js';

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

console.log('borders.test.js OK');
