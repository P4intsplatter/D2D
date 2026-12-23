// borders.js: pure. Which of the atlas's border lines to draw. Where a border ran along the coast, the atlas (frozen, see
// docs/MAP.md) kept hundreds of loose scraps of shoreline that read as stray paths, most of them round Puget Sound and the
// Gulf. The real borders are one connected network, and the scraps touch nothing: a loose piece shorter than SCRAP_KM is
// left out, unless it lies on the 49th parallel, where the border with Canada comes in short pieces.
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
