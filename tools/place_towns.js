// tools/place_towns.js: works out where a real latitude and longitude falls on the 1849 map (art/map.jpg).
// The old map is drawn on a curved grid and its surveyors were often wrong, so modern coordinates cannot be used directly.
// LANDMARKS pairs real places with where the map itself draws them, in map pixels (2000 x 1730). A smooth warp
// (thin-plate spline) through all of them gives every other place. Towns the map draws, or that belong on a particular
// river or coast, are pinned in PINS instead.
//   node tools/place_towns.js            show every town's position and how far the landmarks disagree
//   node tools/place_towns.js --write    store x and y in data/towns.json
import fs from 'node:fs';

// [name, lat, lon, x, y]
const LANDMARKS = [
  ['Cape Flattery', 48.38, -124.72, 330, 120], ['Mount Baker', 48.78, -121.81, 459, 113], ['Fort Nisqually', 47.12, -122.65, 417, 222],
  ['Columbia mouth', 46.25, -124.05, 328, 270], ['Fort Vancouver', 45.62, -122.66, 387, 311], ['The Dalles', 45.6, -121.18, 471, 329],
  ['Fort Walla Walla', 46.06, -118.92, 573, 301], ['Fort Colville', 48.6, -118.08, 627, 145], ['Fort Boise', 43.82, -117.02, 714, 435],
  ['Fort Hall', 43.02, -112.43, 864, 522], ['Flathead Lake', 47.9, -114.1, 824, 216], ['Great Falls', 47.5, -111.3, 996, 250],
  ['Gates of the Mountains', 46.86, -111.9, 986, 317], ['Fremont Peak', 43.12, -109.6, 992, 522], ['Fort Union', 48.0, -104.04, 1282, 170],
  ['Fort Mandan', 47.3, -101.1, 1424, 219], ['James River mouth', 42.87, -97.29, 1640, 504], ['Fort Laramie', 42.21, -104.54, 1252, 576],
  ['Platte forks', 41.11, -100.68, 1456, 642], ['Bellevue', 41.15, -95.9, 1727, 610], ["Long's Peak", 40.25, -105.6, 1202, 711],
  ["St Vrain's Fort", 40.28, -104.8, 1240, 707], ["Pike's Peak", 38.84, -105.04, 1224, 805], ['Pueblo', 38.25, -104.61, 1254, 839],
  ["Bent's Fort", 38.04, -103.43, 1330, 845], ['Great Bend of the Arkansas', 38.36, -98.76, 1576, 816], ['Salt Lake City', 40.76, -111.89, 880, 684],
  ['Green and Grand confluence', 38.19, -109.88, 988, 782], ['Santa Fe', 35.69, -105.94, 1212, 977], ['Paso del Norte', 31.75, -106.49, 1251, 1252],
  ['Austin', 30.27, -97.74, 1692, 1332], ['San Antonio', 29.42, -98.49, 1642, 1426], ['Galveston Bay', 29.35, -94.75, 1870, 1392],
  ['Cape Mendocino', 40.44, -124.41, 242, 660], ['Trinidad Bay', 41.06, -124.15, 268, 616], ["Sutter's Fort", 38.57, -121.47, 357, 780],
  ['San Francisco', 37.77, -122.42, 314, 838], ['Monterey', 36.6, -121.9, 348, 915], ['Los Angeles', 34.05, -118.24, 528, 1104],
  ['San Diego', 32.72, -117.16, 584, 1196], ['Gila mouth', 32.73, -114.62, 728, 1240], ['San Pedro and Gila', 32.98, -110.78, 933, 1147],
  ['Tubac', 31.61, -111.05, 888, 1247],
];

// Towns set by hand against what the map draws there: a fort, a river bank, a bend, a harbour. [x, y, why]
const PINS = {
  seattle: [428, 183, 'east shore of Puget Sound'], olympia: [390, 228, 'southern tip of the Sound'], portland: [383, 322, 'Willamette mouth, across from Fort Vancouver'],
  the_dalles: [471, 329, 'marked Dalles'], walla_walla: [598, 308, "Whitman's mission"], kettle_falls: [627, 143, 'Columbia at Fort Colville'],
  baker_city: [654, 370, 'Oregon route at Powder River'], boise: [742, 438, 'Boise River above the fort'],
  fort_benton: [1000, 239, 'Missouri between the Great Falls and Fort McKenzie'], bismarck: [1443, 245, 'east bank of the Missouri below Fort Mandan'],
  fargo: [1623, 234, 'Red River at the Sheyenne'], yankton: [1633, 502, 'Missouri above the James River'],
  fort_laramie: [1252, 576, 'marked Fort Laramie'], north_platte: [1456, 642, 'forks of the Platte'], fort_kearny: [1532, 665, 'south bend of the Platte, head of Grand Island'],
  omaha: [1726, 600, 'Missouri above Bellevue'], denver: [1232, 755, 'South Platte at Cherry Creek'], pueblo: [1254, 839, 'marked Pueblo'],
  dodge_city: [1532, 866, 'Arkansas below the Santa Fe crossing'], wichita: [1664, 840, 'Arkansas below the Great Bend'],
  santa_fe: [1212, 977, 'marked Santa Fe'], albuquerque: [1184, 1037, 'Rio Grande below San Domingo'], el_paso: [1252, 1250, 'marked Paso del Norte'],
  san_antonio: [1642, 1426, 'marked San Antonio de Bexar'], galveston: [1868, 1394, 'Galveston Island'], salt_lake_city: [880, 684, 'marked Salt Lake City'],
  yuma: [729, 1238, 'mouth of the Gila'], los_angeles: [528, 1104, 'marked Pueblo de los Angeles'], san_francisco: [314, 838, 'marked San Francisco'],
  sacramento: [357, 780, "marked Sutter's Fort"], redding: [340, 627, 'head of the Sacramento valley'], eureka: [257, 637, 'coast between Trinidad Bay and Cape Mendocino'],
};

function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
const U = (d2) => (d2 > 0 ? d2 * Math.log(d2) : 0);
const norm = (lat, lon) => [(lon + 109) * Math.cos(lat * Math.PI / 180) / 10, (lat - 40) / 10];

export function warp(points) {
  const P = points.map(([, lat, lon]) => norm(lat, lon)), n = P.length;
  const A = Array.from({ length: n + 3 }, () => new Array(n + 3).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) A[i][j] = U((P[i][0] - P[j][0]) ** 2 + (P[i][1] - P[j][1]) ** 2) + (i === j ? 0.002 : 0);
    [1, P[i][0], P[i][1]].forEach((v, k) => { A[i][n + k] = v; A[n + k][i] = v; });
  }
  const fit = [3, 4].map((k) => solve(A, [...points.map((p) => p[k]), 0, 0, 0]));
  return (lat, lon) => {
    const q = norm(lat, lon);
    return fit.map((w) => P.reduce((s, p, i) => s + w[i] * U((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2), w[n] + w[n + 1] * q[0] + w[n + 2] * q[1]));
  };
}

const miles = (a, b) => {
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
};

const file = new URL('../data/towns.json', import.meta.url);
const towns = JSON.parse(fs.readFileSync(file, 'utf8'));
console.log('Landmarks, predicted from all the others (pixels off):');
console.log(LANDMARKS.map((l, i) => { const [x, y] = warp(LANDMARKS.filter((_, j) => j !== i))(l[1], l[2]); return [l[0], Math.round(Math.hypot(x - l[3], y - l[4]))]; })
  .sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, d]) => `${n} ${d}`).join(', '));
const at = warp(LANDMARKS);
for (const t of towns) {
  const [wx, wy] = at(t.lat, t.lon).map(Math.round), pin = PINS[t.id];
  t.x = pin ? pin[0] : wx; t.y = pin ? pin[1] : wy;
  console.log(`${t.id.padEnd(18)} ${t.x},${t.y}  ${pin ? `${pin[2]} (warp says ${wx},${wy})` : 'from the warp'}`);
}
const ratios = [];
for (let i = 0; i < towns.length; i++) for (let j = 0; j < i; j++) ratios.push(miles(towns[i], towns[j]) / Math.hypot(towns[i].x - towns[j].x, towns[i].y - towns[j].y));
ratios.sort((a, b) => a - b);
console.log(`real miles per map pixel: median ${ratios[ratios.length >> 1].toFixed(3)}, middle 80% ${ratios[Math.floor(ratios.length * 0.1)].toFixed(2)} to ${ratios[Math.floor(ratios.length * 0.9)].toFixed(2)}`);
if (process.argv.includes('--write')) { fs.writeFileSync(file, JSON.stringify(towns, null, 1) + '\n'); console.log('wrote data/towns.json'); }
