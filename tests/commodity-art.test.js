// Test the approved PNG allowlist, SVG compatibility and offline asset paths.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ART, APPROVED_GOOD_ART } from '../src/ui/fmt.js';

const read = path => fs.readFileSync(new URL('../'+path, import.meta.url));
const goods = JSON.parse(read('data/goods.json'));
const sw = read('sw.js').toString();
const approved = new Set(APPROVED_GOOD_ART);
const catalog = new Set(goods.map(g => g.id));
assert.equal(approved.size, APPROVED_GOOD_ART.length, 'No duplicate approved IDs');
assert.ok(approved.size > 0);
for (const id of approved) assert.ok(catalog.has(id), 'Unknown approved ID: '+id);

for (const {id} of goods) {
  const path = ART.good(id);
  const ext = approved.has(id) ? 'png' : 'svg';
  assert.equal(path, `art/goods_${id}.${ext}`);
  assert.ok(sw.includes(JSON.stringify(path)), 'Missing offline artwork: '+path);
  if (ext === 'png') {
    const png = read(path);
    assert.deepEqual(Array.from(png.subarray(0, 8)), [137,80,78,71,13,10,26,10]);
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    assert.equal(png.readUInt32BE(16), 80);
    assert.equal(png.readUInt32BE(20), 80);
    assert.equal(png[25], 6, 'PNG must be RGBA');
    assert.ok(sw.includes(JSON.stringify(`art/goods_${id}.svg`)), 'Legacy offline fallback missing');
  }
}
assert.equal(ART.good('future_good'), 'art/goods_future_good.svg');
console.log(`Resolved ${goods.length} commodities: ${approved.size} approved PNGs, ${goods.length-approved.size} SVG fallbacks; offline paths and PNG headers verified.`);
