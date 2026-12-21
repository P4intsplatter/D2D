// Checks that your folder matches the files the assistant last delivered.
//   node tools/verify_files.js           lists MISSING / DIFFERENT files (exit code 1 if any)
//   node tools/verify_files.js --write   rewrites tools/file_hashes.json from the current folder
// Text files are compared with line endings normalised, so Windows CRLF does not cause false alarms.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = path.join(root, 'tools', 'file_hashes.json'); // not named manifest.json: that is the app's PWA manifest
const SKIP = new Set(['node_modules', '.git']);
// Folders with thousands of files are checked as one entry: a fingerprint of every file's path and hash, in order.
const BUNDLES = ['map/tiles', 'tiles/streams'];
const TEXT = /\.(js|json|geojson|css|html|md|txt|svg|webmanifest)$/;

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = path.join(dir, name);
    const rel = path.relative(root, full).split(path.sep).join('/');
    if (BUNDLES.includes(rel)) { out.push(rel + '/'); continue; }
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else out.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return out;
}

function hash(rel) {
  if (rel.endsWith('/')) { // a bundle
    const h = crypto.createHash('sha256');
    for (const f of walkAll(path.join(root, rel))) h.update(f + ':' + hash(f) + '\n');
    return h.digest('hex').slice(0, 16);
  }
  let buf = fs.readFileSync(path.join(root, rel));
  if (TEXT.test(rel)) buf = Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'));
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
}

function walkAll(dir, out = []) {
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walkAll(full, out);
    else out.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return out;
}

if (process.argv.includes('--write')) {
  const m = {};
  for (const rel of walk(root).sort()) if (rel !== 'tools/file_hashes.json') m[rel] = hash(rel);
  fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 1) + '\n');
  console.log(`wrote tools/file_hashes.json (${Object.keys(m).length} files)`);
} else {
  if (!fs.existsSync(MANIFEST)) { console.error('tools/file_hashes.json is missing.'); process.exit(1); }
  const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const bad = [];
  for (const [rel, h] of Object.entries(m)) {
    if (!fs.existsSync(path.join(root, rel))) bad.push(`MISSING    ${rel}`);
    else if (hash(rel) !== h) bad.push(`DIFFERENT  ${rel}`);
  }
  if (bad.length) { console.log(bad.join('\n')); console.log(`\n${bad.length} of ${Object.keys(m).length} files do not match.`); process.exit(1); }
  console.log(`All ${Object.keys(m).length} files match.`);
}
