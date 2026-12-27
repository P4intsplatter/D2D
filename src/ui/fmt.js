// Shared UI helpers. Commodity engraving IDs are explicit; all others retain SVG art.
export const APPROVED_GOOD_ART = Object.freeze([
  'assay_scales',
  'barbed_wire',
  'beaver_pelts',
  'bituminous_coal',
  'blacksmith_anvils',
  'brass_ammunition',
  'breeding_horses',
  'canned_peaches',
  'canvas_bolt',
  'cap_ball_revolvers',
  'cedar_shingles',
  'charcoal_sacks',
  'coffee_beans',
  'copper_ingots',
  'cornmeal',
  'denim_bolts',
  'draft_oxen',
  'dried_beans',
  'dried_salmon',
  'gateway_whiskey',
  'gold_dust',
  'hard_tack',
  'havana_cigars',
  'iron_ore',
  'kerosene_drums',
  'laudanum_vials',
  'lead_galena',
  'lever_rifles',
  'parlor_organs',
  'picks_shovels',
  'pine_timber',
  'pocket_watches',
  'quinine_tincture',
  'range_cattle',
  'redwood_planks',
  'salt_pork',
  'silk_ribbons',
  'silver_bullion',
  'surgeon_kits',
  'trail_mules',
  'wagon_spokes',
  'wool_blankets',
]);
const APPROVED_GOOD_ART_SET = new Set(APPROVED_GOOD_ART);
export const ART = {
  wagon: 'art/marker_wagon.svg',
  town: { normal: 'art/town_normal.svg', boom: 'art/town_boom.svg', bust: 'art/town_bust.svg' },
  good: id => `art/goods_${id}.${APPROVED_GOOD_ART_SET.has(id) ? 'png' : 'svg'}`,
  tab: id => `art/nav_${id}.svg`,
  purse: { hand: 'art/purse_hand.svg', total: 'art/purse_total.svg' }, // the money button in the status bar
  board: 'art/help_wanted.png', // Contracts, on the Town panel
  freight: 'art/current_freight.png',
  hat: id => `art/hats/${id}.png`,
  townPicture: id => (TOWN_PICTURES.includes(id) ? `art/towns/${id}.webp` : null),
};
// Towns with a picture of their own in art/towns/<id>.webp (about 800 x 300, under 60 KB). A town not listed shows a placeholder.
// A picture is loaded only when its town is opened.
const TOWN_PICTURES = ['albuquerque', 'baker_city', 'bismarck', 'boise', 'carson_city', 'cheyenne', 'deadwood', 'denver', 'dodge_city', 'el_paso', 'elko', 'eureka', 'evanston', 'fargo', 'fort_benton', 'fort_kearny', 'fort_laramie', 'fort_worth', 'galveston', 'helena', 'kettle_falls', 'laramie', 'los_angeles', 'north_platte', 'olympia', 'omaha', 'portland', 'prescott', 'pueblo', 'redding', 'sacramento', 'salt_lake_city', 'san_antonio', 'san_francisco', 'santa_fe', 'seattle', 'silver_city', 'silver_city_nm', 'the_dalles', 'tucson', 'virginia_city_mt', 'walla_walla', 'wichita', 'yankton', 'yuma'];
// Main Street (docs/HANG_YOUR_HAT.md): one scene for every town, art/street/street.webp, and the player's buildings laid
// over it, each its own art/street/<name>.webp of the same size with a clear background. List a name here (and in sw.js
// PRECACHE) once its picture is there; a building without one is left out. Names: the step ids in data/home.json, or the
// "art" of its stage. Until 'street' is listed, the header shows the placeholder.
const STREET_ART = [];
/** The pictures to lay over each other, bottom first ([] if there is no scene yet). */
export const streetLayers = (buildings, have = STREET_ART) => (have.includes('street') ? ['street', ...buildings.filter(b => have.includes(b))].map(n => `art/street/${n}.webp`) : []);

/** A phone held upright: the layout with the tabs along the bottom (style.css has the same 699px). */
export const upright = () => window.matchMedia('(max-width: 699px)').matches;

export const num = n => Math.round(n).toLocaleString('en-US');
export const money = n => '$' + num(n);
export const lbs = n => num(n) + ' lbs';
// What a place is called by its size.
export const settlement = pop => pop < 400 ? 'Camp or trading post' : pop < 2000 ? 'Settlement' : pop < 10000 ? 'Town' : 'City';
// Why a buying or selling job is waiting (see jobs.js).
export const JOB_STATUS = {
  working: 'Working',
  queued: 'Waiting for dock room',
  limit: 'Waiting: price is outside your limit',
  cash: 'Out of money on this wagon',
  stock: 'The town has none left',
  wagon_full: 'Wagon is full',
  wrong_wagon: 'This takes a bigger wagon: cancel the order',
  storage: 'The town warehouse is full',
  gone: 'Those goods are gone',
};
export const pretty = s => String(s).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

// Duration from milliseconds: "3 h 20 m", "4 m 12 s", "9 s".
export function dur(ms) {
  const t = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h} h ${m} m` : m ? `${m} m ${s} s` : `${s} s`;
}

// Coarse age for text that must not change every second: "under a minute", "3 m", "2 h 5 m".
export function ago(ms) {
  const m = Math.floor(Math.max(0, ms) / 60000);
  return m < 1 ? 'under a minute ago' : m < 60 ? `${m} m ago` : `${Math.floor(m / 60)} h ${m % 60} m ago`;
}

// Game-time durations (the simulation counts hours): "5 h", "2 d 4 h", "3 d".
export function durH(hours) {
  const t = Math.max(0, Math.round(hours));
  const d = Math.floor(t / 24), h = t % 24;
  return d ? (h ? `${d} d ${h} h` : `${d} d`) : `${h} h`;
}
export function agoH(hours) {
  const t = Math.max(0, Math.floor(hours));
  return t < 1 ? 'just now' : `${durH(t)} ago`;
}

// Whole units a town can actually sell: trade() sells floor(stock), so the screen must too.
export const units = n => Math.floor((Number(n) || 0) + 1e-9);
