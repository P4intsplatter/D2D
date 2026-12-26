// Town pictures (art/towns/<id>.webp): every file is listed in src/ui/fmt.js and every listed file is there, 800 x 300, under 60 KB.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ART } from '../src/ui/fmt.js';

const root = new URL('../', import.meta.url);
const towns = JSON.parse(fs.readFileSync(new URL('data/towns.json', root))).map(t => t.id);
const files = fs.readdirSync(new URL('art/towns/', root)).sort();
const listed = towns.filter(id => ART.townPicture(id));
assert.deepEqual(files, listed.map(id => `${id}.webp`).sort(), 'files in art/towns and TOWN_PICTURES differ');
for (const id of listed) {
  const path = ART.townPicture(id), b = fs.readFileSync(new URL(path, root));
  assert.equal(path, `art/towns/${id}.webp`);
  assert.equal(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), 'RIFFWEBP', `${id}: not a webp`);
  assert.ok(b.length < 60 * 1024, `${id}: ${b.length} bytes`);
  const kind = b.toString('ascii', 12, 16);
  const size = kind === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
    : kind === 'VP8X' ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]
      : [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1];
  assert.deepEqual(size, [800, 300], id);
}
assert.equal(ART.townPicture('no_such_town'), null);
console.log(`${listed.length} town pictures verified.`);
