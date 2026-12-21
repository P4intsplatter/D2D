// tools/build_stream_tiles.js and tiles/streams/: the vector-tile encoder (read back with an independent decoder), the
// line clipping, and the built tiles: the right zooms, only the properties the style reads, every stream type in place.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clip, encodeTile, MIN_ZOOM, MAX_ZOOM } from '../tools/build_stream_tiles.js';

const url = (p) => new URL(`../${p}`, import.meta.url);

// ---- a minimal Mapbox Vector Tile reader, written from the spec rather than from the encoder ----
function reader(buf) {
  let pos = 0;
  const varint = () => { let v = 0, m = 1, b; do { b = buf[pos++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const fields = (end) => {
    const out = [];
    while (pos < end) {
      const key = varint(), field = key >> 3, type = key & 7;
      if (type === 0) out.push([field, varint()]);
      else if (type === 2) { const len = varint(); out.push([field, buf.subarray(pos, pos + len)]); pos += len; }
      else throw new Error('unexpected wire type ' + type);
    }
    return out;
  };
  return fields(buf.length);
}
const msg = (b) => reader(b);
const packed = (b) => { const out = []; let pos = 0; while (pos < b.length) { let v = 0, m = 1, x; do { x = b[pos++]; v += (x & 127) * m; m *= 128; } while (x & 128); out.push(v); } return out; };
const unzig = (n) => (n >>> 1) ^ -(n & 1);

function decode(buf) {
  const layers = msg(buf).filter(([f]) => f === 3).map(([, b]) => {
    const L = msg(b), keys = [], values = [], feats = [];
    let name = '', extent = 4096, version = 0;
    for (const [f, v] of L) {
      if (f === 1) name = Buffer.from(v).toString('utf8');
      else if (f === 3) keys.push(Buffer.from(v).toString('utf8'));
      else if (f === 4) { const [[vf, vv]] = msg(v); values.push(vf === 7 ? vv === 1 : vv); }
      else if (f === 5) extent = v;
      else if (f === 15) version = v;
      else if (f === 2) feats.push(v);
    }
    const features = feats.map((fb) => {
      let tags = [], type = 0, geom = [];
      for (const [f, v] of msg(fb)) { if (f === 2) tags = packed(v); else if (f === 3) type = v; else if (f === 4) geom = packed(v); }
      const props = {};
      for (let i = 0; i < tags.length; i += 2) props[keys[tags[i]]] = values[tags[i + 1]];
      const lines = []; let x = 0, y = 0, i = 0;
      while (i < geom.length) {
        const cmd = geom[i] & 7, count = geom[i] >> 3; i++;
        for (let k = 0; k < count; k++) {
          x += unzig(geom[i++]); y += unzig(geom[i++]);
          if (cmd === 1) lines.push([x, y]); else if (cmd === 2) lines[lines.length - 1].push(x, y); else throw new Error('bad command ' + cmd);
        }
      }
      return { type, props, lines };
    });
    return { name, extent, version, features };
  });
  return layers;
}

// ---- encoder round trip ----
{
  const lines = [[0, 0, 100, 50, -20, 4100], [4000, 4000, 3999, 4001]];
  const buf = encodeTile([['{"intermittent":false,"tier":0}', lines], ['{"intermittent":true,"tier":3}', [[5, 5, 6, 6]]]]);
  const [layer] = decode(buf);
  assert.equal(layer.name, 'streams'); assert.equal(layer.version, 2); assert.equal(layer.extent, 4096);
  assert.equal(layer.features.length, 2);
  assert.deepEqual(layer.features[0].props, { intermittent: false, tier: 0 });
  assert.deepEqual(layer.features[1].props, { intermittent: true, tier: 3 });
  assert.equal(layer.features[0].type, 2, 'LINESTRING');
  assert.deepEqual(layer.features[0].lines, lines, 'geometry survives encoding, including negative steps and two parts');
}

// ---- clipping: pieces stay inside, cut points sit on the edge ----
{
  const out = clip([0, 0.5, 3, 0.5], 1, 2, 0);
  assert.deepEqual(out, [[1, 0.5, 2, 0.5]], 'a line through a strip is cut at both edges');
  const zig = clip([0.5, 0, 1.5, 1, 0.5, 2], 0, 1, 0);
  assert.equal(zig.length, 2, 'a line that leaves and comes back gives two pieces');
  assert.deepEqual(clip([5, 5, 6, 6], 0, 1, 1), [], 'outside: nothing');
}

// ---- the built tiles ----
const meta = JSON.parse(fs.readFileSync(url('tiles/streams/meta.json'), 'utf8'));
assert.equal(meta.minzoom, MIN_ZOOM); assert.equal(meta.maxzoom, MAX_ZOOM);
const tileAt = (z, lon, lat) => {
  const n = 2 ** z, s = Math.sin((lat * Math.PI) / 180);
  return [Math.floor((lon / 360 + 0.5) * n), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)];
};
const read = (z, lon, lat) => { const [x, y] = tileAt(z, lon, lat); return decode(fs.readFileSync(url(`tiles/streams/${z}/${x}/${y}.pbf`)))[0]; };
const kinds = (layer) => new Set(layer.features.map((f) => JSON.stringify(f.props)));
{
  const z5 = read(5, -105, 39.7), z6 = read(6, -105, 39.7), z8 = read(8, -105, 39.7);
  for (const L of [z5, z6, z8]) {
    for (const f of L.features) {
      assert.equal(f.type, 2);
      assert.ok(Object.keys(f.props).every((k) => ['tier', 'intermittent', 'overview_match'].includes(k)), 'only what the style filters read');
      for (const line of f.lines) for (const v of line) assert.ok(v >= -200 && v <= 4096 + 200, 'inside the tile and its buffer');
    }
  }
  assert.ok(z5.features.every((f) => f.props.intermittent === false && (f.props.tier === 0 || f.props.overview_match === true)), 'zoom 5 holds only what streams-0 draws');
  assert.ok(z6.features.some((f) => f.props.intermittent === true), 'zoom 6 holds intermittent streams (drawn from 6.8)');
  assert.ok(!z6.features.some((f) => f.props.tier === 2 && f.props.intermittent === false && f.props.overview_match !== true), 'tier 2 starts at zoom 7 (unless streams-0 draws it as an overview match)');
  assert.ok([...kinds(z8)].length >= 4, 'zoom 8 holds every stream kind');
  const pts = (L) => L.features.reduce((a, f) => a + f.lines.reduce((b, l) => b + l.length / 2, 0), 0);
  assert.ok(pts(z5) < pts(z6), 'lower zooms are simplified more');
}
assert.ok(fs.existsSync(url('tiles/streams/labels-major.geojson')) && fs.existsSync(url('tiles/streams/labels-minor.geojson')));
const major = JSON.parse(fs.readFileSync(url('tiles/streams/labels-major.geojson'), 'utf8')).features;
const minor = JSON.parse(fs.readFileSync(url('tiles/streams/labels-minor.geojson'), 'utf8')).features;
const all = JSON.parse(fs.readFileSync(url('map/data/stream-name-anchors.geojson'), 'utf8')).features;
assert.equal(major.length + minor.length, all.length, 'every stream name is in one of the two files');
assert.ok(major.every((f) => f.properties.major === true) && minor.every((f) => f.properties.major !== true));

console.log('stream_tiles.test.js OK');
