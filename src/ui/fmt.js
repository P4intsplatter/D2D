// Shared UI helpers.
export const ART = {
  craft: (id) => `art/craft_${id}.webp`, // only for pieces with "art": true in data/crafts.json
  wagon: 'art/wagon.webp', // your wagons on the map: seven frames in one picture (wagon_sprite.js)
  frame: { corner: 'art/map_frame_corner.webp', edge: 'art/map_frame_edge.webp', paper: 'art/map_paper.webp' }, // around the map (map_frame.js)
  town: name => `art/town_${name}.webp`, // on the map: camp, bust, normal, boom, city, hub (status.js iconOf)
  folk: name => `art/folk/${name}.webp`, // on the Town page: bust, normal, boom, miner (status.js folkOf), 256 x 384, see-through round the figures
  good: id => `art/goods_${id}.webp`, // an engraving, 200 x 200 with a clear background, at every size the game shows it
  tab: id => `art/nav_${id}.webp`, // the six tabs: engravings, all to one scale on 144 x 120 (three times their size on a phone)
  sub: id => `art/nav_${id}.webp`, // the buttons inside Freight: engravings the size of the tabs'
  purse: { hand: 'art/purse_hand.webp', total: 'art/purse_total.webp' }, // the money button in the status bar: one bundle of notes, or a pile of them
  board: 'art/help_wanted.webp', // Contracts, on the Town panel
  freight: 'art/current_freight.webp',
  ledger: 'art/ledger.webp', // the Mercantile Ledger's line
  hat: id => `art/hats/${id}.png`,
  clothes: (id, gender) => (CLOTHES_ART.includes(id) ? `art/clothes/${gender}_${id}.webp` : ''), // '' until it is drawn
  fight: { fight: 'art/fight_pistols.webp', cover: 'art/fight_boulders.webp', flee: 'art/nav_holdings.webp', pay: 'art/fight_moneybag.webp' }, // the choices when outlaws attack
  outlaw: (i, ground) => `art/fight_outlaw_${ground === 'mountain' ? 'fur_' : ''}${i % 4 + 1}.webp`, // their faces, cut from the shootout's; in furs in the snow
  head: (gender, hat) => `art/heads/${gender}${PLAYER_ART.includes(`male_${hat}`) ? `_${hat}` : ''}.webp`, // the player's head alone, in the hat they wear (tools/cut_heads.py)
  vest: 'art/fight_vest.webp', // a hit your crew can still take
  coverPiece: (art, ground) => `minigames/cover/art/${ground === 'mountain' ? 'snow_' : ''}${art}.webp`,
  gang: (id, ground) => { const f = [`${id}_${ground}`, id].find(n => GANG_ART.includes(n)); return f ? `art/gangs/${f}.webp` : ''; }, // '' until it is there
  townPicture: id => (TOWN_PICTURES.includes(id) ? `art/towns/${id}.webp` : null),
};
/** The gangs (outlaws in data/events.json) whose picture for the ambush is there: art/gangs/<id>.webp, 900 x 600, or <id>_<ground>.webp for one ground only. List one here and in sw.js. */
export const GANG_ART = ['badlands_desperadoes', 'border_renegades', 'canyon_toll_gang', 'canyon_toll_gang_mountain', 'lone_highwayman', 'notorious_syndicate', 'prairie_rustlers', 'timber_bushwhackers'];
/** The outfits (data/clothes.json) whose shop pictures are there: art/clothes/<male or female>_<id>.webp, 200 x 200. */
export const CLOTHES_ART = ['bib_overalls', 'buckskins', 'drovers_outfit', 'furs', 'gaucho', 'gentlemans_coat', 'leather_duster', 'threadbare_coat'];
// The Character Profile on the Town page: a base figure, art/player/<male or female>.webp, and what they wear laid over it, each
// piece its own art/player/<male or female>_<id>.webp of the same size (270 x 540) with a clear background, cut with
// tools/cut_player.py. List a name here (and in sw.js PRECACHE) once its picture is there; a piece without one is left out.
export const PLAYER_ART = ['male', 'male_10_gallon_hat', 'male_felt_hat', 'male_knit_hat', 'male_racoon_hat', 'male_railroad_hat', 'male_straw_hat', 'male_top_hat',
  'male_bib_overalls', 'male_buckskins', 'male_drovers_outfit', 'male_furs', 'male_gaucho', 'male_gentlemans_coat', 'male_leather_duster', 'male_threadbare_coat',
  'female', 'female_bib_overalls', 'female_buckskins', 'female_drovers_outfit', 'female_furs', 'female_gaucho', 'female_gentlemans_coat', 'female_leather_duster', 'female_threadbare_coat', 'female_10_gallon_hat', 'female_felt_hat', 'female_knit_hat', 'female_racoon_hat', 'female_railroad_hat', 'female_straw_hat', 'female_top_hat'];
/** The pictures to lay over each other, bottom first ([] if the figure is not drawn yet). worn: ids, clothes before the hat. */
export const playerLayers = (gender, worn, have = PLAYER_ART) => (have.includes(gender) ? [gender, ...worn.map(id => `${gender}_${id}`).filter(n => have.includes(n))].map(n => `art/player/${n}.webp`) : []);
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

let signReady = 0; // the sign lettering has other widths than the font shown until it has loaded: 1 = asked for, 2 = here
/** Put a town's name on one line: at the stylesheet's size if it fits, else in smaller type. It is never squashed. */
export function fitName(el) {
  const room = el ? el.clientWidth : 0;
  if (!room) return; // not on screen
  if (!signReady) { signReady = 1; document.fonts.load("italic 400 27px 'Copperplate CC'").then(() => { signReady = 2; }, () => {}); }
  const key = `${el.textContent}|${room}|${signReady}`;
  if (el.dataset.fit === key) return;
  el.dataset.fit = key; el.style.fontSize = '';
  const full = parseFloat(getComputedStyle(el).fontSize), wide = el.scrollWidth;
  if (wide > room) el.style.fontSize = `${Math.floor((full * room / wide) * 9.8) / 10}px`; // a hair under: the last letter leans out
}

export const num = n => Math.round(n).toLocaleString('en-US');
export const money = n => '$' + num(n);
export const lbs = n => num(n) + ' lbs';
// What a place is called by its size.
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
