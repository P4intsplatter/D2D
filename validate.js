// validate.js: checks data/*.json (schemas, ranges, cross-references) and that the art files exist.
// Run from the repo root:  node validate.js     Exit code 1 if any ERROR; warnings do not fail.
import fs from 'node:fs';
import { TERRAINS } from './src/config.js';
import { ART } from './src/ui/fmt.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`./data/${n}.json`, import.meta.url), 'utf8'));
const exists = (p) => fs.existsSync(new URL(`./${p}`, import.meta.url));
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const SNAKE = /^[a-z][a-z0-9_]*$/;
const TAGS = ['mining', 'farming', 'ranching', 'railhead', 'fort', 'lumber', 'river_port', 'coastal', 'trading_post', 'boomtown', 'capital', 'hub', 'native'];
const EVENT_TYPES = ['weather', 'outlaw', 'unrest']; // unrest (2.0-alpha.17): delays only, never fights
const MAP = { lonMin: -125, lonMax: -93, latMin: 25.5, latMax: 49.5 };
const num = (x) => typeof x === 'number' && Number.isFinite(x);

function uniqueIds(list, what) {
  const seen = new Set();
  for (const x of list) {
    if (!x || typeof x.id !== 'string' || !SNAKE.test(x.id)) err(`${what}: bad id ${JSON.stringify(x && x.id)}`);
    else if (seen.has(x.id)) err(`${what}: duplicate id ${x.id}`);
    else seen.add(x.id);
  }
  return seen;
}

let towns, goods, wagons, economy, specialties, events, contracts, skills, flavor;
try {
  towns = load('towns'); goods = load('goods'); wagons = load('wagons'); economy = load('economy'); specialties = load('specialties');
  events = load('events'); contracts = load('contracts'); skills = load('skills'); flavor = load('flavor');
} catch (e) {
  console.error(`Could not read data: ${e.message}`);
  process.exit(1);
}

// towns
const townIds = uniqueIds(towns, 'towns');
for (const t of towns) {
  const w = `towns.${t.id}`;
  if (typeof t.name !== 'string' || !t.name) err(`${w}: missing name`);
  if (!num(t.lat) || t.lat < MAP.latMin || t.lat > MAP.latMax) err(`${w}: lat ${t.lat} outside ${MAP.latMin}..${MAP.latMax}`);
  if (!num(t.lon) || t.lon < MAP.lonMin || t.lon > MAP.lonMax) err(`${w}: lon ${t.lon} outside ${MAP.lonMin}..${MAP.lonMax}`);
  if (typeof t.region !== 'string' || !t.region) err(`${w}: missing region`);
  if (!num(t.pop) || t.pop <= 0) err(`${w}: pop must be a positive number`);
  if (!TERRAINS.includes(t.terrain)) err(`${w}: terrain ${t.terrain} not in ${TERRAINS.join(', ')}`);
  if (!Array.isArray(t.tags) || t.tags.length < 1 || t.tags.length > 5) err(`${w}: needs 1-5 tags`);
  else for (const tag of t.tags) if (!TAGS.includes(tag)) err(`${w}: unknown tag ${tag}`);
}

// goods
const goodIds = uniqueIds(goods, 'goods');
for (const g of goods) {
  const w = `goods.${g.id}`;
  if (typeof g.name !== 'string' || !g.name) err(`${w}: missing name`);
  if (!num(g.base_price) || g.base_price <= 0) err(`${w}: base_price must be > 0`);
  if (!num(g.weight) || g.weight <= 0) err(`${w}: weight must be > 0`);
  if (!num(g.perish) || g.perish < 0 || g.perish > 1) err(`${w}: perish must be 0..1`);
  if (!Number.isInteger(g.tier) || g.tier < 1) err(`${w}: tier must be an integer >= 1`);
  if (![1, 2, 3].includes(g.haul)) err(`${w}: haul must be 1, 2 or 3 (src/haul.js)`);
  if (g.precious !== undefined && g.precious !== true) err(`${w}: precious must be true or left out`);
  const goodArt = ART.good(g.id);
  if (!exists(goodArt)) err(`${w}: ${goodArt} is missing`);
  else {
    const b = fs.readFileSync(new URL(`./${goodArt}`, import.meta.url));
    if (b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12) !== 'RIFFWEBP' || b.length > 40 * 1024) err(`${w}: ${goodArt} must be a WebP under 40 KB`);
  }
}

// wagons
const wagonIds = uniqueIds(wagons, 'wagons');
for (const v of wagons) {
  const w = `wagons.${v.id}`;
  for (const k of ['capacity', 'speed_mph', 'durability', 'cost']) if (!num(v[k]) || v[k] <= 0) err(`${w}: ${k} must be > 0`);
  if (!Number.isInteger(v.guard_slots) || v.guard_slots < 0) err(`${w}: guard_slots must be an integer >= 0`);
  if (![1, 2, 3].includes(v.haul)) err(`${w}: haul must be 1, 2 or 3 (src/haul.js)`);
  if (typeof v.trades !== 'string' || !v.trades) err(`${w}: missing trades`);
  for (const terrain of TERRAINS) if (!num((v.terrain_mult || {})[terrain]) || v.terrain_mult[terrain] <= 0) err(`${w}: terrain_mult.${terrain} must be > 0`);
  for (const terrain of Object.keys(v.terrain_mult || {})) if (!TERRAINS.includes(terrain)) err(`${w}: terrain_mult has unknown terrain ${terrain}`);
}
if (wagons.length && !wagons.some((v) => v.haul === 3)) err('wagons: no wagon can trade every good (haul 3)');

// economy
const produced = new Set();
const consumed = new Set();
for (const id of Object.keys(economy)) if (!townIds.has(id)) err(`economy: unknown town ${id}`);
for (const id of townIds) {
  const row = economy[id];
  if (!row) { err(`economy: town ${id} has no entry`); continue; }
  let prod = 0, cons = 0;
  for (const [gid, e] of Object.entries(row)) {
    if (!goodIds.has(gid)) { err(`economy.${id}: unknown good ${gid}`); continue; }
    if (!e || !num(e.prod) || !num(e.cons) || e.prod < 0 || e.cons < 0) { err(`economy.${id}.${gid}: prod and cons must be numbers >= 0`); continue; }
    if (e.near !== undefined && (!num(e.near) || e.near < 0 || e.near > e.cons || e.prod > 0)) err(`economy.${id}.${gid}: near must be from 0 to cons, and only for goods the town does not make`);
    if (e.prod > 0) { prod++; produced.add(gid); }
    if (e.cons > 0) { cons++; consumed.add(gid); }
  }
  if (prod === 0) err(`economy.${id}: produces no goods`);
  if (cons === 0) err(`economy.${id}: consumes no goods`);
}
for (const gid of goodIds) {
  if (!produced.has(gid)) warn(`goods.${gid}: no town produces it`);
  if (!consumed.has(gid)) warn(`goods.${gid}: no town consumes it`);
}

// locales: every goods category belongs to exactly one place of the market
{
  const places = (load('locales').places) || [], seen = new Map();
  for (const p of places) {
    for (const k of ['id', 'name', 'about']) if (!p[k]) err(`locales: a place has no ${k}`);
    if (!goodIds.has(p.sign)) err(`locales.${p.id}: unknown sign ${p.sign}`);
    for (const c of p.categories || []) { if (seen.has(c)) err(`locales: ${c} is in both ${seen.get(c)} and ${p.id}`); seen.set(c, p.id); }
  }
  for (const c of new Set(goods.map((g) => g.category))) if (!seen.has(c)) err(`locales: no place sells ${c}`);
}

// hats: with a picture; a strength needs a place where it helps
{
  const placeIds = new Set(load('locales').places.map((p) => p.id)), seen = new Set();
  for (const h of load('hats').hats) {
    const w = `hats.${h.id}`;
    if (!h.id || seen.has(h.id)) err(`${w}: missing or repeated id`); seen.add(h.id);
    if (!h.name || !h.about || !(h.price > 0)) err(`${w}: needs a name, an about line and a price`);
    for (const k of ['better', 'worse']) if (h[k] && !placeIds.has(h[k])) err(`${w}: unknown place ${h[k]}`);
    if (h.pct ? !(h.pct > 0 && h.pct <= 10 && h.better) : h.better || h.worse) err(`${w}: pct (up to 10) and better go together`);
    if (!fs.existsSync(new URL(`./art/hats/${h.id}.png`, import.meta.url))) err(`${w}: art/hats/${h.id}.png is missing`);
  }
}

// clothes: every effect is one the engine knows, and does what its line says it does
{
  const seen = new Set(), known = { steady: [1, 2], truth: [0.05, 0.95], truth_times: [0.1, 2], outlaws: [0.1, 3], cold: [0.1, 1], trail: [1, 1.5], strays: [0, 1], loads: [1, 1] };
  for (const c of load('clothes').clothes) {
    const w = `clothes.${c.id}`;
    if (!c.id || seen.has(c.id)) err(`${w}: missing or repeated id`); seen.add(c.id);
    if (!c.name || !c.about || !c.does || !(c.secret || c.price > 0)) err(`${w}: needs a name, an about line, a does line and a price`);
    if (c.secret && !(c.gift && !c.price && c.after && c.after.drives > 0 && load('clothes').clothes.some((x) => x.id === c.after.wearing && !x.secret))) err(`${w}: a secret outfit needs a gift line, no price, and after: { wearing, drives }`);
    for (const [k, v] of Object.entries(c)) if (!['id', 'name', 'price', 'about', 'does', 'secret', 'after', 'gift'].includes(k) && !(known[k] && Number(v) >= known[k][0] && Number(v) <= known[k][1])) err(`${w}: ${k} ${v} is unknown or out of range`);
  }
}

// home: the steps of the ladder and the letters
{
  const h = load('home');
  uniqueIds(h.steps, 'home.steps'); uniqueIds(h.letters, 'home.letters');
  for (const s of h.steps) if (!s.name || !s.buy || !s.done || !s.hint || !s.text || !(s.price > 0)) err(`home.steps.${s.id}: needs a name, buy, done, hint, text and a price`);
  for (const l of h.letters) if (!l.from || !Array.isArray(l.date) || l.date.length !== 3 || !Array.isArray(l.text) || !l.text.length) err(`home.letters.${l.id}: needs from, a date [year, month, day] and text`);
  for (const s of h.steps) {
    if (s.replaces && !h.steps.some((x) => x.id === s.replaces)) err(`home.steps.${s.id}: replaces unknown step ${s.replaces}`);
    for (const [gid, n] of Object.entries(s.grows || {})) if (!goodIds.has(gid) || !(Number.isInteger(n) && n > 0)) err(`home.steps.${s.id}: grows ${gid}: ${n}`);
    if (s.grows && !(s.keeps_months > 0)) err(`home.steps.${s.id}: needs keeps_months`);
    if (s.stages && (s.stages[0].days !== 0 || s.stages.some((x, i) => !x.label || !x.art || (i > 0 && !(x.days > s.stages[i - 1].days))))) err(`home.steps.${s.id}: stages start at day 0, go up, and need a label and art`);
    if (s.patron !== undefined && s.patron !== true) err(`home.steps.${s.id}: patron is true or left out`);
    for (const e of s.earns || []) if (!e.name || !(e.month > 0) || !(e.luck >= 0 && e.luck <= 1)) err(`home.steps.${s.id}: earns needs a name, month and luck (0 to 1)`);
  }
  if (!h.letters.some((l) => l.opens === 'home')) err('home.letters: no letter opens settling');
}

// specialties: what each town makes (economy.json is generated from it: node data/gen_economy.js)
for (const id of Object.keys(specialties)) if (!townIds.has(id)) err(`specialties: unknown town ${id}`);
for (const id of townIds) {
  const s = specialties[id];
  if (!s || !Array.isArray(s.known) || !s.known.length || !Array.isArray(s.makes)) { err(`specialties.${id}: needs "known" (at least one good) and "makes"`); continue; }
  const all = [...s.known, ...s.makes];
  for (const gid of all) if (!goodIds.has(gid)) err(`specialties.${id}: unknown good ${gid}`);
  if (new Set(all).size !== all.length) err(`specialties.${id}: a good is listed twice`);
  for (const gid of [...s.known, ...s.makes]) if (!(((economy[id] || {})[gid] || {}).prod > 0)) err(`specialties.${id}: ${gid} is not made in economy.json; run node data/gen_economy.js`);
}

// flavor
if (!flavor.towns || !flavor.events) err('flavor: needs "towns" and "events"');
for (const id of townIds) {
  const d = flavor.towns && flavor.towns[id] && flavor.towns[id].desc;
  if (typeof d !== 'string' || !d) err(`flavor.towns.${id}: missing desc`);
  else if (d.length > 140) err(`flavor.towns.${id}: desc is ${d.length} chars (max 140)`);
}
for (const id of Object.keys((flavor.towns) || {})) if (!townIds.has(id)) err(`flavor.towns: unknown town ${id}`);

// events
uniqueIds(events, 'events');
for (const e of events) {
  const w = `events.${e.id}`;
  if (!EVENT_TYPES.includes(e.type)) err(`${w}: type must be ${EVENT_TYPES.join(' or ')}`);
  if (typeof e.name !== 'string' || !e.name) err(`${w}: missing name`);
  if (!num(e.weight) || e.weight <= 0) err(`${w}: weight must be > 0`);
  if (!Array.isArray(e.terrains) || !e.terrains.length) err(`${w}: needs at least one terrain`);
  else for (const t of e.terrains) if (!TERRAINS.includes(t)) err(`${w}: unknown terrain ${t}`);
  if (!e.effects || typeof e.effects !== 'object') err(`${w}: missing effects`);
  else if (e.type === 'outlaw' && !(num(e.effects.outlaw_strength) && e.effects.outlaw_strength >= 1 && e.effects.outlaw_strength <= 10)) err(`${w}: outlaw_strength must be 1..10`);
  else if (e.type === 'unrest' && (!(num(e.effects.delay_h) && e.effects.delay_h > 0 && e.effects.delay_h <= 72) || e.effects.outlaw_strength || e.effects.damage)) err(`${w}: an unrest event delays (delay_h 1..72) and never fights or damages`);
  if (!e.message_id || !(flavor.events || {})[e.message_id]) err(`${w}: message_id ${e.message_id} has no text in flavor.events`);
}
for (const mid of Object.keys(flavor.events || {})) if (!events.some((e) => e.message_id === mid || (e.type === 'outlaw' && e.terrains.some((t) => mid === `${e.message_id}_${t}`)))) warn(`flavor.events.${mid}: no event uses it`);

// mishaps (trail losses): every good needs at least one scene, written without counts; the game adds the count
const mishaps = load('mishaps');
const KINDS = ['theft', 'escape', 'weather', 'accident', 'charity'];
for (const id of goodIds) {
  const m = (mishaps.goods || {})[id];
  if (!m) { err(`mishaps.goods.${id}: no entry`); continue; }
  if (!Array.isArray(m.noun) || m.noun.length !== 2 || !m.noun.every((x) => typeof x === 'string' && x)) err(`mishaps.goods.${id}: noun must be [singular, plural]`);
  if (!Array.isArray(m.scenarios) || !m.scenarios.length) { err(`mishaps.goods.${id}: needs at least one scenario`); continue; }
  m.scenarios.forEach((sc, i) => {
    const w = `mishaps.goods.${id}[${i}]`;
    if (!KINDS.includes(sc.kind)) err(`${w}: kind must be one of ${KINDS.join(', ')}`);
    if (typeof sc.text !== 'string' || sc.text.length < 20) err(`${w}: text is missing or too short`);
    else if (sc.text.length > 180) err(`${w}: text is ${sc.text.length} chars (max 180)`);
    else if (/[{}]/.test(sc.text)) err(`${w}: write the scene without placeholders; the game adds the count`);
  });
}
for (const id of Object.keys(mishaps.goods || {})) if (!goodIds.has(id)) err(`mishaps.goods: unknown good ${id}`);
if (!Array.isArray(mishaps.catastrophes) || mishaps.catastrophes.length < 3) err('mishaps.catastrophes: need at least 3 scenes for fortunes');
for (const terrain of TERRAINS) {
  for (const type of EVENT_TYPES) if (!events.some((e) => e.type === type && e.terrains.includes(terrain))) warn(`events: no ${type} event can happen on ${terrain}`);
}

// contracts
const tagsInUse = new Set(towns.flatMap((t) => t.tags || []));
uniqueIds(contracts, 'contracts');
for (const c of contracts) {
  const w = `contracts.${c.id}`;
  if (typeof c.title !== 'string' || !c.title) err(`${w}: missing title`);
  if (typeof c.thanks !== 'string' || !c.thanks.includes('{town}')) err(`${w}: needs thanks, a line with {town} in it, for when it is delivered`);
  if (!goodIds.has(c.good_id)) err(`${w}: unknown good ${c.good_id}`);
  if (!Number.isInteger(c.qty) || c.qty <= 0) err(`${w}: qty must be a positive integer`);
  for (const k of ['from_tag', 'to_tag']) if (c[k] !== 'any' && !tagsInUse.has(c[k])) err(`${w}: ${k} ${c[k]} matches no town`);
  if (c.from_makes !== undefined && c.from_makes !== true) err(`${w}: from_makes must be true or left out`);
  if (c.from_makes && !Object.values(economy).some((e) => e[c.good_id] && e[c.good_id].prod > 0)) err(`${w}: no town makes ${c.good_id}`);
  if (c.from_tag === c.to_tag && towns.filter((t) => t.tags.includes(c.from_tag)).length < 2) err(`${w}: from_tag and to_tag need two different towns`);
  if (!num(c.reward_mult) || c.reward_mult <= 0) err(`${w}: reward_mult must be > 0`);
  if (!num(c.deadline_game_days) || c.deadline_game_days <= 0) err(`${w}: deadline_game_days must be > 0`);
  if (!Number.isInteger(c.min_level) || c.min_level < 1) err(`${w}: min_level must be an integer >= 1`);
  const g = goods.find((x) => x.id === c.good_id);
  const v = wagons.reduce((m, x) => Math.max(m, x.capacity), 0);
  if (g && c.qty * g.weight > v) warn(`${w}: ${c.qty} x ${g.name} weighs ${c.qty * g.weight} lbs, more than any wagon carries (${v})`);
}

// skills
const skillIds = uniqueIds(skills, 'skills');
for (const id of ['trailcraft', 'marksmanship', 'bargaining', 'animal_handling']) if (!skillIds.has(id)) err(`skills: missing ${id}`);
for (const s of skills) {
  const w = `skills.${s.id}`;
  if (!Number.isInteger(s.max_level) || s.max_level < 5) err(`${w}: max_level must be an integer >= 5`);
  if (!Array.isArray(s.boons) || !s.boons.length) err(`${w}: needs boons`);
  for (const b of s.boons || []) if (!b.id || !b.name || !(b.per_level > 0) || !['+%', '-%', '+'].includes(b.show)) err(`${w}.${b.id}: a boon needs a name, per_level > 0 and show (+%, -% or +)`);
}

// crafts
{
  const c = load('crafts'), pieces = new Set();
  for (const k of ['unlock_level', 'hours', 'material_chance', 'repeat', 'repeat_least', 'forget_days']) if (!(c[k] > 0)) err(`crafts: ${k} must be > 0`);
  if (c.branches.map((b) => b.id).join() !== 'hands,art,finds') err('crafts: the branches are hands, art and finds');
  for (const b of c.branches) if (!b.name || !b.what || !(b.per_level > 0) || b.max_level !== 3 || !['+%', '-%'].includes(b.show)) err(`crafts.${b.id}: needs a name, what, per_level > 0, max_level 3 and show`);
  for (const x of c.crafts) {
    if (!x.id || !x.name || !x.text || !x.free) err(`crafts.${x.id}: needs a name, a text and free`);
    for (const k of ['plain', 'scraps', 'materials']) if (!Array.isArray(x[k]) || !x[k].length) err(`crafts.${x.id}: needs ${k}`);
    for (const p of [...x.plain, ...x.scraps, ...x.materials]) {
      if (!p.id || pieces.has(p.id) || !p.name || !(p.worth > 0)) err(`crafts.${x.id}.${p.id}: a piece needs an id of its own, a name and a worth`);
      pieces.add(p.id);
      if (p.art && !exists(ART.craft(p.id))) err(`crafts.${p.id}: missing ${ART.craft(p.id)}`);
    }
    for (const m of x.materials) if (!goodIds.has(m.good)) err(`crafts.${x.id}: unknown good ${m.good}`);
  }
}

// art that every build needs
const needed = ['art/icon_192.png', 'art/icon_512.png', 'art/ui_panel.png',
  ...['camp', 'bust', 'normal', 'boom', 'city', 'hub'].map((t) => ART.town(t)),
  ...['bust', 'normal', 'boom', 'miner'].map((t) => ART.folk(t)),
  ...['map', 'town', 'holdings', 'news', 'saloon', 'settings'].map((t) => ART.tab(t)), ...['fleet', 'inventory', 'home'].map((t) => ART.sub(t)), 'art/help_wanted.webp', 'art/current_freight.webp', 'art/title.webp', ART.wagon, ART.ledger, ART.purse.hand, ART.purse.total, ART.frame.corner, ART.frame.edge, ART.frame.paper,
  'fonts/EBGaramond-Regular.woff2', 'fonts/EBGaramond-Bold.woff2', 'fonts/EBGaramond-Italic.woff2'];
for (const p of needed) if (!exists(p)) err(`missing ${p}`);
for (const f of ['ambient', 'travel', 'gunshot', 'cash']) {
  if (!exists(`audio/${f}.ogg`)) err(`missing audio/${f}.ogg`);
  else if (fs.statSync(new URL(`./audio/${f}.ogg`, import.meta.url)).size > 200 * 1024) err(`audio/${f}.ogg is over 200 KB`);
}
for (const f of fs.readdirSync(new URL('./art/', import.meta.url))) {
  const kb = fs.statSync(new URL(`./art/${f}`, import.meta.url)).size / 1024;
  if (kb > 300) err(`art/${f} is ${Math.round(kb)} KB (limit 300)`);
}

// the map (docs/MAP.md): its core files, and roads that agree with the frozen map files and reach every game town
for (const p of ['vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'map/styles/west-1860.json', 'map/data/route-graph.json', 'map/data/routes.geojson', 'map/data/towns.geojson', 'map/attribution.json', 'data/roads.json']) if (!exists(p)) err(`missing ${p}`);
if (exists('data/roads.json') && exists('map/data/towns.geojson')) {
  const roads = load('roads');
  const mapTowns = new Map(JSON.parse(fs.readFileSync(new URL('./map/data/towns.geojson', import.meta.url), 'utf8')).features.map((f) => [f.properties.id, f]));
  if (roads.schema !== 1) err('roads: schema must be 1 (rebuild with node tools/build_roads.js)');
  for (const t of towns) {
    const f = mapTowns.get(t.id);
    if (!f) { err(`towns.${t.id}: not in map/data/towns.geojson (map town ids must not change)`); continue; }
    const [lon, lat] = f.geometry.coordinates;
    if (Math.abs(lon - t.lon) > 1e-4 || Math.abs(lat - t.lat) > 1e-4) err(`towns.${t.id}: lat/lon differ from the map (${lat}, ${lon})`);
    if (f.properties.founded !== t.founded) err(`towns.${t.id}: founded ${t.founded} but the map says ${f.properties.founded}`);
    if (!roads.access.some((a) => a[0] === t.id)) err(`roads: no road reaches ${t.id}`);
  }
  const { build } = await import('./tools/build_roads.js'), built = build();
  if (JSON.stringify(built.roads) !== JSON.stringify(roads)) err('data/roads.json is out of date with tools/roads_drawn.geojson: run node tools/build_roads.js');
  for (const p of load('road_passes').passes) if (JSON.stringify(p.edges) !== JSON.stringify(built.passEdges[p.id])) err(`road_passes.${p.id}: edges are out of date: run node tools/build_roads.js`);
  // road attributes (docs/ROADS.md): built from roads, the terrain areas and the road rules
  if (!exists('data/road_attrs.json') || !exists('data/road_rules.json') || !exists('data/road_regions.json') || !exists('data/road_dangers.json')) err('missing data/road_attrs.json, road_rules.json, road_regions.json or road_dangers.json');
  else {
    const { build: buildAttrs } = await import('./tools/build_road_attrs.js');
    if (JSON.stringify(buildAttrs()) !== JSON.stringify(load('road_attrs'))) err('data/road_attrs.json is out of date: run node tools/build_road_attrs.js');
    const rules = load('road_rules');
    for (const w of wagons) if (!(w.load_hours > 0) || !Number.isInteger(w.bundles) || w.bundles < 1 || w.bundles > 8) err(`wagons.${w.id}: load_hours must be above 0, bundles 1 to 8`);
    for (const w of wagons) if (!(Number(w.road_cost_scale) >= 0 && Number(w.road_cost_scale) <= 1)) err(`wagons.${w.id}: road_cost_scale must be 0 to 1`);
    for (const [id, c] of Object.entries(rules.classes)) if (!(c.slow >= 0 && c.slow < 1 && c.wear > 0)) err(`road_rules.classes.${id}: slow must be 0 to below 1, wear above 0`);
    const dz = load('road_dangers'), ids = new Set();
    if (!(dz.rate > 0) || !dz.base || !(dz.base.outlaw >= 0) || !(dz.base.mainRoad > 0 && dz.base.mainRoad <= 1)) err('road_dangers: rate above 0, base.outlaw 0 or more, base.mainRoad above 0 and at most 1');
    for (const a of dz.areas) {
      const w = `road_dangers.${a.id}`;
      if (ids.has(a.id)) err(`${w}: duplicate id`); ids.add(a.id);
      if (!['outlaw', 'unrest'].includes(a.kind)) err(`${w}: kind must be outlaw or unrest`);
      if (!(a.level > 0) || !(a.from >= 1860 && a.to >= a.from)) err(`${w}: level above 0, years from 1860 with to >= from`);
      if (!Array.isArray(a.ring) || a.ring.length < 3) err(`${w}: ring needs 3 or more points`);
    }
    // passes that close for the season (2.0-alpha.18): each edge exists with the source key it was drafted with
    if (!exists('data/road_passes.json')) err('missing data/road_passes.json');
    else {
      const rp = load('road_passes'), pids = new Set();
      if (!Array.isArray(rp.passes)) err('road_passes: passes must be a list');
      else for (const p of rp.passes) {
        const w = `road_passes.${p.id}`;
        if (pids.has(p.id)) err(`${w}: duplicate id`); pids.add(p.id);
        if (!Array.isArray(p.closed) || !p.closed.every((m) => Number.isInteger(m) && m >= 1 && m <= 12)) err(`${w}: closed must be months 1 to 12`);
        if (!Array.isArray(p.summit) || p.summit.length !== 2) err(`${w}: summit must be [lon, lat]`);
        if (!Array.isArray(p.edges) || !p.edges.length) err(`${w}: needs edges`);
        else for (const e of p.edges) {
          const edge = roads.edges[e.i];
          if (!edge) err(`${w}: no road edge ${e.i}`);
          else if (edge[7] !== e.key) err(`${w}: edge ${e.i} has source key ${edge[7]}, not ${e.key}`);
        }
      }
    }
  }
}

// stream tiles (tools/build_stream_tiles.js): built from the map's current streams, every listed tile present.
// A full byte-for-byte check takes about 15 s: node tools/build_stream_tiles.js --check
if (!exists('tiles/streams/meta.json')) err('missing tiles/streams/meta.json: run node tools/build_stream_tiles.js');
else {
  const meta = JSON.parse(fs.readFileSync(new URL('./tiles/streams/meta.json', import.meta.url), 'utf8'));
  const crypto = await import('node:crypto');
  const hash = (p) => crypto.createHash('sha256').update(fs.readFileSync(new URL('./' + p, import.meta.url))).digest('hex');
  if (meta.schema !== 1) err('tiles/streams: schema must be 1');
  for (const [p, h] of [[meta.source, meta.sourceSha256], [meta.labels, meta.labelsSha256]]) {
    if (!exists(p) || hash(p) !== h) err(`tiles/streams: built from another ${p}: run node tools/build_stream_tiles.js`);
  }
  let n = 0;
  const walk = (u) => { for (const e of fs.readdirSync(u, { withFileTypes: true })) { if (e.isDirectory()) walk(new URL(e.name + '/', u)); else if (e.name.endsWith('.pbf')) n++; } };
  walk(new URL('./tiles/streams/', import.meta.url));
  if (n !== meta.tiles) err(`tiles/streams: ${n} tiles on disk, meta.json lists ${meta.tiles}: run node tools/build_stream_tiles.js`);
  for (const p of ['labels-major.geojson', 'labels-minor.geojson']) if (!exists('tiles/streams/' + p)) err(`missing tiles/streams/${p}`);
  const st = JSON.parse(fs.readFileSync(new URL('./map/styles/west-1860.json', import.meta.url), 'utf8'));
  if (!st.sources.streams || !st.sources['stream-name-anchors'] || !st.layers.some((l) => l.id === 'creek-labels')) err('map style: streams, stream-name-anchors or creek-labels changed; src/ui/map_view.js swaps them for tiles/streams');
}

// route tiles (tools/build_route_tiles.js): the same check for the roads, trails, rail and river lines on the map
if (!exists('tiles/routes/meta.json')) err('missing tiles/routes/meta.json: run node tools/build_route_tiles.js');
else {
  const meta = JSON.parse(fs.readFileSync(new URL('./tiles/routes/meta.json', import.meta.url), 'utf8'));
  const { createHash } = await import('node:crypto');
  for (const [p, h] of [[meta.source, meta.sourceSha256], [meta.roads, meta.roadsSha256]]) if (!p || createHash('sha256').update(fs.readFileSync(new URL('./' + p, import.meta.url))).digest('hex') !== h) err(`tiles/routes: built from another ${p}: run node tools/build_route_tiles.js`);
  const n = fs.readdirSync(new URL('./tiles/routes/', import.meta.url), { recursive: true }).filter((f) => String(f).endsWith('.pbf')).length;
  if (n !== meta.tiles) err(`tiles/routes: ${n} tiles on disk, meta.json lists ${meta.tiles}: run node tools/build_route_tiles.js`);
}

// the news (Milestone 7): economic events, dated history, rumors, meetings on the road
{
  const hp = load('happenings'), hs = load('history'), ru = load('rumors'), en = load('encounters'), T = load('towns'), G = load('goods'), E = load('economy');
  const towns = Array.isArray(T) ? T : T.towns, goods = new Set((Array.isArray(G) ? G : G.goods).map((g) => g.id)), tags = new Set(towns.flatMap((t) => t.tags || []));
  const once = (list, w) => { const ids = list.map((x) => x.id); if (new Set(ids).size !== ids.length) err(`${w}: duplicate id`); };
  const months = (m) => m === undefined || (Array.isArray(m) && m.length && m.every((x) => Number.isInteger(x) && x >= 1 && x <= 12));
  once(hp.types, 'happenings'); once(en.nations, 'encounters.nations'); once(en.landmarks, 'encounters.landmarks');
  for (const t of hp.types) {
    const w = `happenings.${t.id}`;
    if (t.wanted && !(['agent', 'merchant'].includes(t.wanted.by) && typeof t.wanted.title === 'string' && t.wanted.title.includes('{town}'))) err(`${w}: wanted needs by (agent or merchant) and a title with {town}`);
    if (t.wanted && !(typeof t.wanted.thanks === 'string' && t.wanted.thanks.includes('{town}'))) err(`${w}: wanted needs thanks, a line with {town} in it, for when the goods are delivered`);
    if (t.wanted && !(t.mult > 1)) err(`${w}: wanted is for a shortage (mult above 1)`);
    if (!(t.weight > 0) || !(t.mult > 0) || !(t.stock > 0)) err(`${w}: weight, mult and stock must be above 0`);
    for (const g of t.goods) if (!goods.has(g)) err(`${w}: unknown good ${g}`);
    for (const x of t.tags || []) if (!tags.has(x)) err(`${w}: no town has the tag ${x}`);
    for (const x of t.towns || []) if (!towns.some((y) => y.id === x)) err(`${w}: unknown town ${x}`);
    if (!t.tags === !t.towns) err(`${w}: needs tags or towns, not both`);
    if (!months(t.months)) err(`${w}: months must be 1 to 12`);
    if (!/\{town\}/.test(t.headline || '') || !/\{goods\}/.test(t.headline || '')) err(`${w}: headline needs {town} and {goods}`);
    if (!ru.event[t.id]) err(`rumors.event: no line for ${t.id}`);
    if (!towns.some((y) => (t.towns ? t.towns.includes(y.id) : (y.tags || []).some((x) => t.tags.includes(x))) && t.goods.some((g) => E[y.id] && E[y.id][g]))) err(`${w}: could never happen`);
  }
  let last = -Infinity;
  for (const [y, m, d, t] of hs.events) {
    const at = Date.UTC(y, m - 1, d), back = new Date(at);
    if (back.getUTCMonth() !== m - 1 || y < 1860 || y > 1890 || !t) err(`history: bad entry ${y}-${m}-${d}`);
    if (at < last) err(`history: ${y}-${m}-${d} is out of order`); last = at;
  }
  // the words of the Journal: whatever is in { } must be something the game fills in
  const blanks = (w, line, may) => { for (const x of [line].flat()) if (typeof x !== 'string' || !x) err(`${w}: must be a line of text`); else for (const [all] of x.replace(/\{(\w+)\}/g, (a, k) => (may.includes(k) ? '' : a)).matchAll(/[{}]\w*\}?/g)) err(`${w}: ${all} is not one of {${may.join('}, {')}}`); };
  for (const [k, v] of Object.entries(ru.event)) blanks(`rumors.event.${k}`, v, ['who', 'town', 'goods']);
  for (const k of ['price', 'specialty']) blanks(`rumors.${k}`, ru[k], ['who', 'town', 'goods']);
  blanks('rumors.gossip', ru.gossip, ['who']); blanks('rumors.sources', [...ru.sources, ru.road_source], []);
  for (const k of ['saw', 'paper', 'looked', 'nothing', 'unknown', 'over', 'not_so', 'too_late']) blanks(`rumors.verdict.${k}`, ru.verdict[k], k === 'looked' ? ['date'] : []);
  const jr = load('journal'), main = fs.readFileSync(new URL('./src/main.js', import.meta.url), 'utf8');
  blanks('journal.heading.in_town', jr.heading.in_town, ['date', 'town']); blanks('journal.heading.on_road', jr.heading.on_road, ['date']);
  const MAY = { arrived: 'wagon town worn', arrived_worn: 'wagon town worn', left: 'wagon to', held: 'wagon to why', turned: 'wagon to', hands: 'wagon money', packed: 'wagon bundles to', sold: 'count goods money town', bought: 'count goods money town', sundries: 'bundles money', hat: 'item money town', outfit: 'item money town', gave_up: 'title', ambush: '', delayed: 'what hours', deserted_one: 'count town', deserted_many: 'count town', letter: 'from town', harvest: 'town goods', barn_full: 'town', saloon: 'town money takings', crafted: 'items', craft_sold: 'item money', crafts_sold: 'count money', crafts_open: '', craft_learned: 'craft', soap: 'paid back', soap_nothing: 'paid back', wagon_bought: 'wagon town', wagon_sold: 'wagon town' };
  const lines = { ...jr.daybook, ...jr.fame };
  for (const [k, may] of Object.entries(MAY)) { if (!lines[k]) err(`journal: no line for ${k}`); else blanks(`journal.${k}`, lines[k], may.split(' ')); if (!main.includes(`'${k}'`)) err(`journal.${k}: src/main.js does not use it`); }
  for (const k of Object.keys(lines)) if (!(k in MAY)) err(`journal.${k}: nothing uses this line`);
  if (!ru.sources.length || !ru.gossip.length || !en.trains.length) err('rumors and encounters: need sources, gossip and trains');
  for (const x of [...en.trains, ...(en.quiet || [])]) if (typeof x !== 'string' || !x) err('encounters: trains and quiet must be lines of text');
  for (const x of [...en.nations, ...en.landmarks]) if (!Array.isArray(x.at) || x.at[0] > -90 || x.at[0] < -125 || x.at[1] < 25 || x.at[1] > 50 || !x.text) err(`encounters.${x.id}: needs a text and a place on the map, [lon, lat]`);
  for (const n of en.nations) if (!(n.miles > 0) || !(n.from >= 1860 && n.to >= n.from && n.to <= 1890) || !n.source || !n.check || !months(n.months)) err(`encounters.${n.id}: needs miles, years, source and check`);
}

for (const w of warnings) console.log(`warning: ${w}`);
for (const e of errors) console.log(`ERROR: ${e}`);
console.log(`${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
