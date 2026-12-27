// The engravings of the goods, Contracts and Current Freight (WebP, 200 x 200, clear background), and offline play.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ART } from '../src/ui/fmt.js';

const read = path => fs.readFileSync(new URL('../'+path, import.meta.url));
const goods = JSON.parse(read('data/goods.json'));
const sw = read('sw.js').toString();
function engraving(path) {
  const b = read(path), kind = b.toString('ascii', 12, 16);
  assert.equal(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), 'RIFFWEBP', path+': not a webp');
  assert.ok(b.length < 40 * 1024, `${path}: ${b.length} bytes`);
  const [w, h, clear] = kind === 'VP8X' ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1, Boolean(b[20] & 16)]
    : kind === 'VP8L' ? [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1, Boolean((b.readUInt32LE(21) >> 28) & 1)] : [0, 0, false];
  assert.deepEqual([w, h, clear], [200, 200, true], path+': 200 x 200 with a clear background');
}

for (const {id} of goods) {
  const path = ART.good(id);
  assert.ok(sw.includes(JSON.stringify(path)), 'Missing offline artwork: '+path);
  engraving(path);
}
for (const path of [ART.board, ART.freight, ART.ledger]) { engraving(path); assert.ok(sw.includes(JSON.stringify(path)), 'Missing offline artwork: '+path); }
console.log(`${goods.length} goods, Contracts and Current Freight: pictures and offline paths verified.`);
