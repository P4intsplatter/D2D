// borders.js: pure. Which of the atlas's border lines to draw. Where a border ran along the coast, the atlas (frozen, see
// docs/MAP.md) kept hundreds of loose scraps of shoreline that read as stray paths, most of them round Puget Sound and the
// Gulf. The real borders are one connected network, and the scraps touch nothing: a loose piece shorter than SCRAP_KM is
// left out, unless it lies on the 49th parallel, where the border with Canada comes in short pieces. (Since 28 Dec 2026
// they are cut from the file too; this stays for the next freeze, which would bring them back.)
const SCRAP_KM = 60, CANADA = 49, ON_LINE = 0.02; // degrees

const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.32 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110.57);
const lengthOf = (line) => line.reduce((s, p, i) => (i ? s + km(line[i - 1], p) : 0), 0);
const endKey = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;

/** The lines (arrays of [lon, lat]) without the loose scraps. Lines whose ends meet are one piece. */
export function withoutScraps(lines) {
  const up = lines.map((_, i) => i), at = new Map();
  const top = (i) => { while (up[i] !== i) i = up[i]; return i; };
  lines.forEach((line, i) => {
    for (const p of [line[0], line[line.length - 1]]) { const k = endKey(p); if (at.has(k)) up[top(i)] = top(at.get(k)); else at.set(k, i); }
  });
  const size = new Map();
  lines.forEach((line, i) => size.set(top(i), (size.get(top(i)) || 0) + lengthOf(line)));
  return lines.filter((line, i) => size.get(top(i)) >= SCRAP_KM || line.every((p) => Math.abs(p[1] - CANADA) < ON_LINE));
}

// ---- hand-tinted borders ----
// Maps of the period had a thin printed line and, just inside it, a band of colour painted by hand, each territory in its
// own. The atlas has the lines only, so which side belongs to whom is worked out here: the lines become a closed network,
// its faces are walked, and the atlas's name label inside a face tells whose land it is.
// Two places that ever share a border differ in colour, and a place keeps its colour from Territory to State, all but
// Nebraska, whose neighbours use up the rest by then (tests/borders.test.js).
export const TINTS = { rose: '#D0486F', blue: '#2F7FA3', green: '#4F8F3A', gold: '#E0A21B', violet: '#7B5AA6' };
const TINT_OF = {
  ut: 'green', ia: 'green', it: 'green', mt: 'green', la: 'green',
  dk: 'blue', sd: 'blue', ks: 'blue', nv: 'blue', tx: 'blue', uf: 'blue',
  ne_terr: 'rose', nm: 'rose', wy: 'rose', or: 'rose', mn: 'rose', ar: 'rose',
  ca: 'gold', id: 'gold', ne: 'gold', ok: 'gold', strip: 'gold',
  co: 'violet', wa: 'violet', az: 'violet', nd: 'violet', mo: 'violet',
};
const STRIP_FROM = 18610302; // "Unorganized Federal Territory": the later Dakota, then only the strip north of Texas

/** The name of the colour for one of the atlas's labels (`p`: its properties). */
export function tintOf(p) {
  if (p.jurisdictionId === 'uf_terr' && p.fromDay >= STRIP_FROM) return TINT_OF.strip;
  return TINT_OF[p.jurisdictionId] || TINT_OF[p.jurisdictionId.split('_')[0]];
}

/** What the map draws for the border lines and labels of one day: { lines: the thin line, bands: GeoJSON, one feature to a
 *  place with `color`, its lines running with the place on their right }. */
export function tinted(atlasLines, labels) {
  const kept = withoutScraps(atlasLines), lines = [...kept, ...canadaGaps(kept)];
  const sides = sidesOf(lines, labels.map((f) => ({ place: f.properties, at: f.geometry.coordinates })));
  return { lines, bands: { type: 'FeatureCollection', features: sides.map((s) => ({ type: 'Feature', properties: { place: s.place.name, color: TINTS[tintOf(s.place)] }, geometry: { type: 'MultiLineString', coordinates: s.lines } })) } };
}
const LAKE_WOODS = -95.15, BLAINE = [-122.757, CANADA]; // the 49th parallel's two ends; the atlas left gaps between them
const MIDDLE = [-108, 40], OUT = 1.6; // the frame round the network: its loose ends (coast, east edge), pushed outward

/** The pieces of the Canadian border the atlas left out, as lines: between any two neighbouring line ends on the 49th
 *  parallel that no line joins. */
export function canadaGaps(lines) {
  const on = (p) => Math.abs(p[1] - CANADA) < ON_LINE && p[0] < LAKE_WOODS, ends = new Map([[endKey(BLAINE), BLAINE]]), spans = [];
  for (const l of lines) {
    for (const p of [l[0], l[l.length - 1]]) if (on(p)) ends.set(endKey(p), p);
    for (let i = 1; i < l.length; i++) if (on(l[i - 1]) && on(l[i]) && Math.abs(l[i][0] - l[i - 1][0]) > 0.05) spans.push([l[i - 1][0], l[i][0]].sort((x, y) => x - y));
  }
  const row = [...ends.values()].sort((p, q) => p[0] - q[0]), out = [];
  for (let i = 1; i < row.length; i++) { const mid = (row[i - 1][0] + row[i][0]) / 2; if (!spans.some(([w, e]) => w < mid && mid < e)) out.push([row[i - 1], row[i]]); }
  return out;
}
function inside([x, y], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

/** The border lines sorted by whose they are: [{ place, lines }], each line running with that place on its right.
 *  `lines`: a whole network (withoutScraps and canadaGaps). `labels`: [{ place, at: [lon, lat] }], one inside each place. */
export function sidesOf(lines, labels) {
  const used = new Map();
  for (const l of lines) for (const p of [l[0], l[l.length - 1]]) { const k = endKey(p), u = used.get(k); if (u) u.n++; else used.set(k, { n: 1, p }); }
  const turnOf = (p) => Math.atan2(p[1] - MIDDLE[1], p[0] - MIDDLE[0]);
  const loose = [...used.values()].filter((u) => u.n === 1).map((u) => u.p).sort((a, b) => turnOf(a) - turnOf(b));
  const outer = (p) => MIDDLE.map((m, i) => m + (p[i] - m) * OUT);
  const frame = loose.flatMap((p, i) => [[p, outer(p)], [outer(p), outer(loose[(i + 1) % loose.length])]]);
  // every line twice, once each way; round each joint, sorted by direction
  const ways = [...lines, ...frame].flatMap((l, i) => [{ pts: l, real: i < lines.length }, { pts: [...l].reverse(), real: i < lines.length }]);
  const from = new Map();
  ways.forEach((w, i) => {
    const [a, b] = w.pts, k = endKey(a);
    w.back = i ^ 1; w.dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (from.has(k)) from.get(k).push(i); else from.set(k, [i]);
  });
  for (const list of from.values()) list.sort((a, b) => ways[a].dir - ways[b].dir);
  // with the land on the right: at each joint, take the next line anticlockwise from the one just walked
  const next = (i) => { const w = ways[i], list = from.get(endKey(w.pts[w.pts.length - 1])); return list[(list.indexOf(w.back) + 1) % list.length]; };
  const out = [], seen = new Set();
  for (let s = 0; s < ways.length; s++) {
    if (seen.has(s)) continue;
    const face = [];
    for (let i = s; !seen.has(i); i = next(i)) { seen.add(i); face.push(ways[i]); }
    const ring = face.flatMap((w) => w.pts.slice(1));
    let area = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    if (area >= 0) continue; // the outside of the frame
    const label = labels.find((l) => inside(l.at, ring));
    if (!label) continue; // Canada, Mexico and Greer County, which two places claimed
    // join the pieces that follow on, so that the band turns corners without a break
    const at = face.findIndex((w) => !w.real), run = at < 0 ? face : [...face.slice(at), ...face.slice(0, at)], mine = [];
    let open = null;
    for (const w of run) { if (!w.real) open = null; else if (open) open.push(...w.pts.slice(1)); else mine.push(open = [...w.pts]); }
    out.push({ place: label.place, lines: mine });
  }
  return out;
}
