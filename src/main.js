// main.js: bootstrap, real-time driver for the game clock, and the `api` the UI modules use.
// The simulation itself lives in sim.js; this file only turns elapsed real time into whole game hours,
// passes player actions to the engine, and turns the engine's notices into news, fights and sounds.
// UI modules receive `now` = the game hour as a number (fractional while time is running, for smooth animation).
import { rngFor, createDriver, formatDate, dateOf, hoursPerRealSecond } from './clock.js';
import * as sim from './sim.js';
import * as world from './world.js';
import * as jobs from './jobs.js';
import * as loading from './loading.js';
import * as upkeep from './upkeep.js';
import * as stateMod from './state.js';
import * as economy from './economy.js';
import * as locales from './locales.js';
import * as travel from './travel.js';
import * as events from './events.js';
import * as combat from './combat.js';
import * as progression from './progression.js';
import * as contracts from './contracts.js';
import * as awards from './awards.js';
import * as repair from './repair.js';
import * as status from './status.js';
import * as routes from './routes.js';
import * as guards from './guards.js';
import * as seen from './seen.js';
import * as ledgerUi from './ui/ledger_ui.js';
import * as splashUi from './ui/splash_ui.js';
import * as mishaps from './mishaps.js';
import * as purse from './purse.js';
import * as soap from './soap.js';
import * as fleet from './fleet.js';
import * as haul from './haul.js';
import * as herd from './herd.js';
import * as hats from './hats.js';
import * as clothes from './clothes.js';
import * as home from './home.js';
import * as crafts from './crafts.js';
import * as transfer from './transfer.js';
import * as settingsUi from './ui/settings_ui.js';
import * as hud from './ui/hud.js';
import * as mapView from './ui/map_view.js';
import * as mapPanel from './ui/map_panel.js';
import { toast, TOAST_MS } from './ui/dialog.js';
import { upright, durH } from './ui/fmt.js';
import * as overviewUi from './ui/overview_ui.js';
import * as townUi from './ui/town_ui.js';
import * as cargoUi from './ui/cargo_ui.js';
import * as newsUi from './ui/news_ui.js';
import * as fleetUi from './ui/fleet_ui.js';
import * as homeUi from './ui/home_ui.js';
import * as saloonUi from './ui/saloon_ui.js';
import * as news from './news.js';
import * as press from './press.js';
import * as rumors from './rumors.js';
import * as happenings from './happenings.js';
import * as encounters from './encounters.js';
import * as install from './ui/install.js';
import { createAudio } from './ui/audio.js';
import * as combatUi from './ui/combat_ui.js';

const DATA_FILES = ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes', 'specialties', 'locales', 'hats', 'clothes', 'happenings', 'history', 'rumors', 'journal', 'encounters', 'home', 'crafts'];
const SAVE_KEY = stateMod.STORAGE_KEY;
const BACKUP_KEY = 'dtd_save_backup';
const DEVICE_KEY = 'dtd_device_id';
const SAVE_EVERY_MS = 5000;
const TICK_MS = 500;
const MAX_FRAME_S = 0.5; // a hidden or frozen tab fast-forwards nothing when it wakes up but a journey (tick)

const ERRORS = {
  INVALID_QTY: 'Choose a quantity first.',
  UNKNOWN_GOOD: 'Unknown goods.',
  WAGON_NOT_FOUND: 'No such wagon.',
  WAGON_IN_TRANSIT: 'The wagon must be in a town to trade.',
  WAGON_LOADING: 'This wagon is being loaded. Stop the loading first.',
  NOT_LOADING: 'That wagon is not being loaded.',
  CANNOT_PACK: 'You have already had your try at packing this load.',
  NO_SUNDRIES: 'There are no sundries this town will buy.',
  WAGON_WRONG_TOWN: 'The wagon must be in this town to trade.',
  TOWN_NOT_FOUND: 'Unknown town.',
  INSUFFICIENT_STOCK: 'The town does not have that much for sale.',
  INSUFFICIENT_CAPACITY: 'The wagon cannot carry that much.',
  INSUFFICIENT_CASH: 'Not enough money on this wagon. A wagon parked in the same town can move money across (Fleet panel).',
  INSUFFICIENT_CARGO: 'Your wagon is not carrying that much (or you have already queued it).',
  STORAGE_FULL: 'The town has no warehouse room for that.',
  TOWN_NOT_FOUNDED: 'That town has not been founded yet.',
  NO_WAGON_THERE: 'None of your wagons is in that town.',
  HANDS_NEED_CASH: 'This wagon does not have enough money to hire hands.',
  NOT_TRAVELLING: 'That wagon is not on the road.',
  SAME_DESTINATION: 'The wagon is already heading there.',
  INVALID_KIND: 'Choose buy or sell.',
  WAGON_ALREADY_IN_TRANSIT: 'This wagon is already on the trail.',
  INVALID_ORIGIN: 'This wagon is not in a town.',
  INVALID_DESTINATION: 'Unknown destination.',
  SAME_TOWN: 'The wagon is already there.',
  NO_ROAD: 'No wagon road or cattle trail reaches that town yet.',
  WAGON_TOO_DAMAGED: 'This wagon is too damaged to travel. Repair it, or wait while it heals.',
  NOT_IN_TOWN: 'The wagon must be in a town to be repaired.',
  ALREADY_FULL: 'This wagon needs no repairs.',
  NO_SLOTS: 'This wagon has no room for guards.',
  FULL: 'All guard slots are filled.',
  NOT_IN_SALOON: 'Your wagon has to be in a town.',
  TALKED_OUT: 'There is nothing new to hear in this town for now.',
  HAT_NOT_IN_TOWN: 'Your wagon has to be in a town.',
  HAT_NOT_YOURS: 'You do not have that hat.',
  HAT_SETTLED: 'You have traded here already. The hat stays on until this wagon leaves town.',
  HAT_UNKNOWN: 'There is no such hat.',
  HAT_OWNED: 'You already have that hat.',
  NO_MONEY_FOR_HAT: 'This wagon cannot pay for that hat.',
  CLOTHES_NOT_IN_TOWN: 'You can only change clothes in a town.',
  CLOTHES_NOT_YOURS: 'You do not have those clothes.',
  CLOTHES_UNKNOWN: 'There are no such clothes.',
  CLOTHES_OWNED: 'You already have those clothes.',
  NO_MONEY_FOR_CLOTHES: 'This wagon cannot pay for those clothes.',
  NOT_AT_HOME: 'The wagon has to be parked in your home town.',
  NO_SAFE: 'You have no safe yet.',
  NO_HARVEST: 'There is no harvest to collect yet.',
  NO_WAREHOUSE: 'You have no warehouse yet.',
  NOT_STORED: 'There is none of that in the warehouse.',
  WAGON_FULL: 'This wagon has no room for that.',
  NO_ROOM: 'This wagon has no room for the harvest.',
  SAFE_SHORT: 'The safe does not hold that much.',
  BAD_AMOUNT: 'Enter an amount.',
  CRAFT_UNKNOWN: 'There is no such craft.',
  CRAFTS_CLOSED: 'You are not ready for a craft yet.',
  CRAFT_NOT_LEARNED: 'You have not learned that craft.',
  CRAFT_NOT_IN_TOWN: 'Your wagon has to be in a town.',
  NO_SUCH_PIECE: 'You do not have that piece.',
  PIECE_KEPT: 'One just as good is in your Collection.',
  SKILL_FULL: 'You have learned all there is to it.',
  NO_POINTS: 'You have no skill points to spend.',
  NO_MONEY_FOR_DRINKS: 'This wagon cannot pay for a round.',
};
const friendly = (r) => (r && r.ok === false && r.error === 'WRONG_WAGON' ? { ...r, error: `You need a ${r.needs || 'bigger wagon'} to buy that.` } : r && r.ok === false && r.error === 'PASS_CLOSED' ? { ...r, error: `${r.pass} is snowed in. No road until ${r.reopens}.` } : r && r.ok === false && r.error === 'NO_MONEY_FOR_FERRY' ? { ...r, error: `The ferry costs $${r.fee}. This wagon cannot pay it.` } : r && r.ok === false && ERRORS[r.error] ? { ...r, error: ERRORS[r.error] } : r);

let data, state, api, hadSave = false;
let activeUid = null;
let selectedTown = null; // the town shown in the Town panel (picked on the map)
let routeChoice = null; // { key: 'uid|town', kind }: the route the player picked in the Town panel; anything else goes the shortest way
const routeKindFor = (uid, toId) => (routeChoice && routeChoice.key === `${uid}|${toId}` ? routeChoice.kind : 'shortest');
let lastSave = 0;
let lastFrame = 0; // real time up to which the clock has run
let owed = 0; // hours of a journey still to catch up on when a fight stopped the clock: they pass once it is over
const ROAD_SPEED = 3; // while a wagon is on the road or being loaded
const RUN_SPEED = 2; // while goods are handled, or the player whiles away a day, with no wagon on the road
const IDLE_SPEED = 1; // while the player is at a game of Idle Pursuits and nothing is on the road
let autoResumed = false; // the clock was un-paused to let timed handling run, and goes back to paused when it is done
let waitUntil = null; // game hour at which a day whiled away ends; Infinity: when the player leaves the game they are playing
let playing = false; // a game of Idle Pursuits is on screen
let waiting = null; // { uid, to }: a trip that could not start, and the player was told what to wait for
const driver = createDriver();
let appEl;
let staleTab = false; // another tab saved this game: stop saving so we do not overwrite it
let pendingImport = null;
let device = '';
const audio = createAudio();
const modules = []; // [{ mod, el }] updated every second

const list = (x, key) => (Array.isArray(x) ? x : x && Array.isArray(x[key]) ? x[key] : x ? Object.values(x) : []);
const now = () => Date.now(); // real time: only for save stamps, the frame timer and how long the player was away, never for the simulation
const hourNow = () => (state.clock.hour + driver.fraction()); // game hour for display and animation
// The hour the map draws: the clock moves only every TICK_MS, so the map adds the real time since then, and wagons glide instead of hopping.
function mapHour() {
  if (!state.clock.speed || clockBlocked()) return hourNow();
  const since = Math.min(MAX_FRAME_S, Math.max(0, (now() - lastFrame) / 1000));
  return Math.min(hourNow() + since * hoursPerRealSecond(state.clock.speed), waitUntil === null ? Infinity : waitUntil);
}
const townById = (id) => data.towns.find((t) => t.id === id) || null;
const goodById = (id) => data.goods.find((g) => g.id === id) || null;
function wagonLabel(w) {
  const t = wagonType(w.type_id);
  const base = t ? t.name : w.type_id;
  const i = state.wagons.indexOf(w);
  return state.wagons.length > 1 && i >= 0 ? `${base} #${i + 1}` : base;
}
const activeWagonOf = () => wagonByUid(activeUid) || state.wagons[0] || null;
const wagonType = (id) => data.wagons.find((w) => w.id === id) || null;
const wagonByUid = (uid) => state.wagons.find((w) => w.uid === uid) || null;
const lonLatOf = (id) => travel.lonLatOf(id); // [lon, lat]
const flavorEvent = (msgId) => (data.flavor && data.flavor.events && data.flavor.events[msgId]) || '';

// { cornmeal: 18, dried_beans: 14 } -> "18 cornmeal and 14 dried beans"
function goodsList(units) {
  const a = Object.entries(units).map(([id, n]) => `${n} ${goodById(id).name.toLowerCase()}`);
  return a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0];
}

/** Write in the Journal. town: where it happened, by id; null on the road. */
const jot = (kind, text, town = null) => news.add(state, state.clock.hour, kind, text, town);
const whereIs = (w) => (w && !w.trip && w.location) || null;
const townName = (id) => (townById(id) ? townById(id).name : id);
const dollars = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const bundles = (n) => `${n} ${n === 1 ? 'bundle' : 'bundles'}`;

// Level-ups go in the Journal, under Fame. `ups` comes from awards.js.
function logLevels(ups, town = whereIs(activeWagonOf())) {
  jot('level', awards.describe(ups || []), town);
  const opens = crafts.unlockLevel();
  if ((ups || []).some((u) => u.level >= opens && u.level - u.points / progression.POINTS_PER_LEVEL < opens)) jot('level', news.line('crafts_open'), town);
}
/** "a cross-stitch sampler" */
const aPiece = (name) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
const inWords = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);

// ---------- api for UI modules ----------
function buildApi() {
  return {
    data: { towns: data.towns, goods: data.goods, wagons: data.wagons },
    lonLatOf,
    town: townById,
    townName: (id) => (townById(id) ? townById(id).name : id),
    blurb: (id) => (data.flavor && data.flavor.towns && data.flavor.towns[id] ? data.flavor.towns[id].desc : ''),
    townStatus: (id) => press.knownStatus(state, id), // as far as the player knows: from the last paper they read
    townIcon: (id) => status.iconOf(state, id, press.knownStatus(state, id)), // the icon on the map
    townFolk: (id) => status.folkOf(state, id, press.knownStatus(state, id)), // the picture in the Town wealth box
    trailsOnlyTo: (year, ids) => routes.trailsOnlyTo(year, ids), // trails the map leaves out while nobody lives at their end

    // ---- game clock ----
    // Time passes by itself: from the moment a wagon is sent until one arrives, and while the player waits at Idle Pursuits.
    // idle: is a wagon on the road, is time passing, and what the player is waiting for ('' if nothing)
    idle() {
      const w = waiting && wagonByUid(waiting.uid), held = w && holdUp(w, waiting.to);
      return { ...passing(), why: held ? held.text : '' };
    },
    whileAway: () => { if (setOff()) updateUi(); }, // until a wagon arrives; with none on the road, a day
    playing(on) { // a game of Idle Pursuits was opened or closed
      playing = on;
      if (on) { if (state.clock.speed === 0) passTime(); }
      else if (waitUntil === Infinity) { waitUntil = null; state.clock.speed = pace(); settleClock(); }
    },
    // Why a parked wagon cannot leave for a town: { text, wait } or null. wait: time will mend it.
    heldUp: (uid, toId) => holdUp(wagonByUid(uid), toId),
    waitFor(uid, toId) { const h = holdUp(wagonByUid(uid), toId); if (h && h.wait) waiting = { uid, to: toId }; },
    soundOn: () => !audio.isMuted(),
    setSound: (on) => audio.setMuted(!on),
    gender: () => state.gender,
    setGender(g) { state.gender = g === 'female' ? 'female' : 'male'; save(); updateUi(); },

    activeWagon: () => activeWagonOf(),
    cycleWagon() {
      if (!state.wagons.length) return;
      const i = state.wagons.findIndex((w) => w.uid === activeUid);
      activeUid = state.wagons[(i + 1) % state.wagons.length].uid;
      updateUi();
    },
    showTab: (id) => hud.showTab(id),
    redraw: () => updateUi(), // a panel just opened: do not wait for the next tick
    // The town in the Town panel: the one picked on the map, else where the active wagon is (or is heading).
    selectTown(id, open = true) {
      selectedTown = id && world.isActive(state, id) ? id : null;
      if (selectedTown && open) hud.showTab('town');
      updateUi();
    },
    // A town tapped on the map: a popup below it (map_panel.js). null: open map was tapped; true if that closed the popup.
    pickTown(id) {
      if (!id) return mapPanel.pick(null);
      if (upright()) hud.showTab('map'); // phone held upright: the popup needs the whole map
      api.selectTown(id, false);
      mapPanel.pick(id);
      return true;
    },
    // The live market if the active wagon is there, else the prices last seen
    openMarket(id) { api.selectTown(id); townUi.showMarket(); },
    // Current Freight for a parked wagon, which becomes the active one: the Fleet page's Sell Goods
    openFreight(uid) {
      activeUid = uid;
      api.selectTown(null, false); // the Town page shows the town this wagon is in
      hud.showTab('town'); updateUi();
      townUi.showFreight();
    },
    selectedTown: () => (selectedTown && world.isActive(state, selectedTown) ? selectedTown : null),
    passMarks: (hour, also) => travel.passMarksAt(hour, also), // closed roads on the map (2.0-alpha.18)
    snowedIn: (toId, arriveH) => travel.snowedIn(toId, arriveH), // will snow trap a wagon that gets there then? { leaveBy, until } or null
    shutOnWay: (uid, toId) => travel.shutOnWay(state, uid, toId, state.clock.hour), // passes that will be shut on arrival
    townInFocus() {
      if (selectedTown && world.isActive(state, selectedTown)) return selectedTown;
      const w = activeWagonOf();
      return w ? (w.trip ? w.trip.to : w.location) : null;
    },
    // ---- the Journal, Due Diligence (news_ui.js) ----
    headlines: () => press.headlines(state),
    readAt: () => state.press.read_h,
    rumors: () => rumors.list(state),
    rumorRound() {
      const w = activeWagonOf(), town = w && !w.trip ? w.location : null;
      return town ? { town, cash: purse.cashOf(w), cameIn: clothes.def(w.cameIn), ...rumors.round(state, town, state.clock.hour) } : { town: null };
    },
    buyRound() {
      const w = activeWagonOf(), r = friendly(sim.buyRound(state, w && w.uid));
      if (r.ok) audio.play('cash');
      updateUi();
      return r;
    },
    almanac: () => travel.almanac(state.clock.hour),
    journal: (section) => news.recent(state, news.MAX, section),
    letters: () => home.letters(state),
    openJournal(section) { newsUi.open(section); hud.showTab('news'); updateUi(); },
    dateOf: (h) => formatDate(h),
    journalHead: (h, townId) => news.heading(formatDate(h).replace(/, \d+$/, ''), townId ? townName(townId) : ''), // over an entry: the day, without the year, and the town
    setActiveWagon(uid) {
      if (wagonByUid(uid)) activeUid = uid;
      updateUi();
    },
    // "Buckboard Wagon", or "Buckboard Wagon #2" once you own several, so two of a kind can be told apart
    wagonName: (w) => wagonLabel(w),

    // market and travel (pre-bound to state)
    seenAt: (townId) => seen.get(state, townId),
    openLedger: (townId) => ledgerUi.open(townId),
    // with a wagon's uid: the price its driver gets, hat and all
    getPrice: (townId, goodId, side, uid = null) => economy.getPrice(state, townId, goodId, side, uid ? (wagonByUid(uid) || {}).hat : null),
    // ---- buying and selling are timed jobs (see jobs.js) ----
    // quoteLot: what `qty` units would cost or pay unit by unit -> {units, total, first, last, avg}
    quoteLot: (townId, goodId, qty, side, uid = null) => economy.quoteLot(state, townId, goodId, qty, side, uid ? (wagonByUid(uid) || {}).hat : null),
    storage: (townId) => economy.storage(state, townId),               // {used, capacity} cubic feet of warehouse
    dockRate: (townId) => world.dockRate(state, townId),               // pounds per hour the town can handle in all
    loadRate: (uid) => { const w = wagonByUid(uid); const t = w && wagonType(w.type_id); return t ? Number(t.load_rate) || 0 : 0; },
    population: (townId) => world.popAt(townId, state.clock.hour),
    isActive: (id) => world.isActive(state, id),
    // Queue buying (kind 'buy') or selling (kind 'sell') for a parked wagon. `limit` is the most to pay / least to accept ($, 0 = none).
    //   Small deals (worth $50 or less, or the first 3 items of a bigger one) happen at once; the rest becomes timed work.
    //   opts.hands: pay for hired hands on the timed part. opts.alongside: livestock there is no room for may run alongside (herd.js). Returns {ok, instant:{units, money}, timed, job?} or {ok:false, error}.
    order(uid, kind, goodId, qty, limit = 0, opts = {}) {
      const r = friendly(sim.placeOrder(state, uid, { kind, good: goodId, qty, limit, alongside: Boolean(opts.alongside) }, { hands: Boolean(opts.hands) }));
      if (r.ok) {
        logLevels(r.ups);
        if (r.instant.units > 0 && kind === 'sell') audio.play('cash');
        if (r.timed > 0 && jobs.working(wagonByUid(uid)) && state.clock.speed === 0) { state.clock.speed = pace(); autoResumed = true; } // the work needs the clock: un-pause, and pause again when it is done
      }
      updateUi();
      return r;
    },
    // What an order would involve: {ok, value, units, instant, timed, hours, handsHours, handsCost}
    quoteOrder: (uid, kind, goodId, qty) => sim.quoteOrder(state, uid, { kind, good: goodId, qty }),
    canBuy: (uid, goodId) => { const w = wagonByUid(uid); return Boolean(w) && haul.canBuy(w.type_id, goodId); }, // what each wagon may buy (haul.js)
    // livestock running alongside a wagon: { walking: of this good, total, max, places: how many more of this good could }
    alongside(uid, goodId = null) { const w = wagonByUid(uid); return { walking: herd.walking(w, goodId), total: herd.total(w), max: herd.TUNING.max, places: herd.places(w, goodId) }; },
    wagonFor: (goodId) => (haul.wagonFor(goodId) || { name: 'bigger wagon' }).name,
    produces: (townId, goodId) => economy.produces(townId, goodId),
    places: (townId) => locales.placesOf(townId), // the market's five places, big or small in this town
    // ---- hats (hats.js): { owned: [hat], worn: hat or null, settled } for a wagon; a hat = its entry in data/hats.json ----
    hats(uid) { const w = wagonByUid(uid); return { owned: hats.owned(state), worn: w ? hats.def(w.hat) : null, settled: Boolean(w && w.hatSet) }; },
    hatEdge: (hatId, placeId) => hats.edgeAt(hatId, placeId),
    hatsForSale: () => hats.forSale(state),
    wearHat(uid, hatId) { const r = friendly(hats.wear(state, uid, hatId)); updateUi(); return r; },
    buyHat(uid, hatId) {
      const r = friendly(hats.buy(state, uid, hatId));
      if (r.ok) { audio.play('cash'); const at = whereIs(wagonByUid(uid)); jot('trade', news.line('hat', { item: hats.def(hatId).name, money: dollars(r.price), town: townName(at) }), at); }
      updateUi();
      return r;
    },
    // ---- clothes (clothes.js): { owned: [outfit], worn, cameIn: outfit or null } for a wagon; an outfit = its entry in data/clothes.json ----
    clothes(uid) { const w = wagonByUid(uid) || {}; return { owned: clothes.owned(state), worn: clothes.def(w.clothes), cameIn: clothes.def(w.cameIn) }; },
    clothesForSale: () => clothes.forSale(state),
    wearClothes(uid, id) { const r = friendly(clothes.wear(state, uid, id)); updateUi(); return r; },
    buyClothes(uid, id) {
      const r = friendly(clothes.buy(state, uid, id));
      if (r.ok) { audio.play('cash'); const at = whereIs(wagonByUid(uid)); jot('trade', news.line('outfit', { item: clothes.def(id).name, money: dollars(r.price), town: townName(at) }), at); }
      updateUi();
      return r;
    },
    moveOrder(uid, jobId, delta) { const r = sim.moveOrder(state, uid, jobId, delta); updateUi(); return r; },
    // ---- Saloon prizes: minigame chips or points cashed out for goods (saloon_ui.js) ----
    // Put one unit of goodId into the active wagon for free, and note it in News. {ok, wagon} or {ok:false, error}
    // Up to n units, as many as there is room for. note: words for the news, or a function of how many were loaded.
    grantPrize(goodId, note, n = 1) {
      const w = activeWagonOf();
      if (!w) return { ok: false, error: 'You have no wagon to carry it.' };
      const r = economy.grantUnit(w, goodId);
      if (!r.ok) return { ok: false, error: r.reason === 'wagon_full' ? `Your ${wagonLabel(w)} has no room for it.` : 'That cannot be traded.' };
      let moved = 1;
      while (moved < n && economy.grantUnit(w, goodId).ok) moved++;
      jot('trade', `${typeof note === 'function' ? note(moved) : note} ${moved > 1 ? 'They are' : 'It is'} loaded on your ${wagonLabel(w)}.`, whereIs(w));
      updateUi();
      return { ok: true, wagon: wagonLabel(w), moved };
    },
    // ---- Soapy Smith's soap (soap.js): the page asks through saloon_ui.js. what: 'take' dollars off the active wagon,
    // 'change' by cents (a bar bought, and what was in it), or 'home' (walk away). {ok, error?, back?, purse, cash, wagon}
    soap(what, amount) {
      const w = activeWagonOf();
      let r = { ok: false, error: 'That cannot be done.' };
      if (what === 'home') r = soapHome();
      else if (what === 'take' && w && w.trip) r.error = 'Your wagon has left town. Soapy only sells in town.';
      else if (what === 'take') { r = soap.take(state, w && w.uid, amount); if (r.error === 'INSUFFICIENT_CASH') r.error = `Your ${wagonLabel(w)} carries only $${purse.cashOf(w).toLocaleString('en-US')}.`; else r = friendly(r); }
      else if (what === 'change') r = friendly(soap.change(state, amount));
      updateUi();
      return { ...r, purse: soap.purseOf(state), cash: purse.cashOf(w), wagon: w ? wagonLabel(w) : 'wagon' };
    },
    cancelOrder(uid, jobId = null) { const r = sim.cancelOrder(state, uid, jobId); updateUi(); return r; },
    isWorking: (uid) => jobs.working(wagonByUid(uid)), // the crew is handling something now (buying and selling are switched off meanwhile)
    jobsOf: (uid) => { const w = wagonByUid(uid); return w && Array.isArray(w.jobs) ? w.jobs : []; },
    // Wagons of yours working at a town now, for the map marker: {working, waiting, blocked}
    workAt(townId) {
      let working = 0, waiting = 0, blocked = 0;
      for (const w of state.wagons) {
        if (w.trip || w.location !== townId || !(jobs.busy(w) || w.loading)) continue;
        if (w.loading) { working++; continue; }
        const st = w.jobs[0].status;
        if (st === 'working') working++; else if (st === 'queued') waiting++; else blocked++;
      }
      return { working, waiting, blocked };
    },
    owed: (uid) => { const w = wagonByUid(uid); return w ? Math.round(Number(w.owed) || 0) : 0; },
    upkeep: (uid) => { const w = wagonByUid(uid); return w ? upkeep.dailyCost(w) : { wages: 0, feed: 0, total: 0 }; },
    cargoWeight(uid) { const w = wagonByUid(uid); return w ? economy.cargoLoad(w).weight : 0; },
    cargoVolume(uid) { const w = wagonByUid(uid); return w ? economy.cargoLoad(w).volume : 0; },
    capacityFor(uid) { const w = wagonByUid(uid); return w ? economy.wagonLimits(w).weight : 0; },
    volumeFor(uid) { const w = wagonByUid(uid); return w ? economy.wagonLimits(w).volume : 0; },
    // What a trip would take, without starting it: {distanceMiles, etaH} (etaH is an absolute game hour).
    // Route options (docs/ROADS.md): the route the player picked for this wagon and town, else the shortest.
    routeKind: (uid, toId) => routeKindFor(uid, toId),
    setRouteKind(uid, toId, kind) { routeChoice = { key: `${uid}|${toId}`, kind }; updateUi(); },
    quoteTrip: (uid, toId, kind = routeKindFor(uid, toId)) => sim.quoteTrip(state, uid, toId, kind),
    // the same with the two roads the map offers (map_panel.js): { ...quote, count, two, at } (travel.topTwo)
    topRoutes(uid, toId) {
      const q = sim.quoteTrip(state, uid, toId), key = `${uid}|${toId}`;
      return { ...q, ...travel.topTwo(q.options || [], state.clock.hour, routeChoice && routeChoice.key === key ? routeChoice.kind : null) };
    },
    // Send a wagon that is already on the road somewhere else, from where it is now.
    reroute(uid, toId, kind = routeKindFor(uid, toId)) {
      const r = sim.reroute(state, uid, toId, kind);
      if (r.ok) { routeChoice = null; setOff(); }
      if (r.ok) jot('trail', news.line('turned', { wagon: wagonLabel(wagonByUid(uid)), to: townName(toId) }));
      updateUi();
      return friendly(r);
    },
    // ---- leaving town: loading (loading.js) ----
    // what loading would take: {needed, lbs, hours, fee, bundles, canPack}; then depart(uid, town, 'wait' | 'hands')
    loadQuote: (uid) => loading.quote(state, uid),
    canDepart: (uid, toId, kind = routeKindFor(uid, toId)) => { const r = friendly(travel.canStart(state, uid, toId, state.clock.hour, kind)); return { ok: r.ok, error: r.error }; },
    depart(uid, toId, how = 'wait', kind = routeKindFor(uid, toId)) {
      if (how === 'packed') return { ok: false, error: 'Pack the wagon first.' }; // only a finished packing game does that
      return leave(uid, toId, how, kind);
    },
    // The player packs the wagon: starting uses up the one try (and saves, so a reload does not give it back).
    // The clock is held while the game is open. Call the returned finish(won) once: a poor job goes to the crew.
    startPacking(uid, toId, kind = routeKindFor(uid, toId)) {
      const s = friendly(sim.startPacking(state, uid));
      if (!s.ok) return s;
      save();
      let over = false;
      return { ...s, finish(won) { if (over) return { ok: false }; over = true; return leave(uid, toId, won ? 'packed' : 'wait', kind); } };
    },
    stopLoading(uid) { const r = friendly(sim.stopLoading(state, uid)); settleClock(); updateUi(); return r; },
    sundries: (uid) => loading.sundries(wagonByUid(uid)),
    sellSundries(uid) {
      const r = friendly(loading.sellSundries(state, uid));
      if (r.ok) { audio.play('cash'); jot('trade', news.line('sundries', { bundles: bundles(r.bundles), money: dollars(r.money) }), whereIs(wagonByUid(uid))); }
      updateUi();
      return r;
    },
    // Pure: where the wagon is at game hour `h` (fractional for smooth movement), along its road: {fraction, lon, lat, arrived}.
    progress(uid, h = hourNow()) {
      const w = wagonByUid(uid);
      if (!w) return { fraction: 0, lon: 0, lat: 0, arrived: false };
      if (!w.trip) {
        const p = lonLatOf(w.location) || [0, 0];
        return { fraction: 1, lon: p[0], lat: p[1], arrived: Boolean(w.location) };
      }
      const span = Math.max(1, w.trip.eta_h - w.trip.depart_h);
      const f = Math.max(0, Math.min(1, (h - w.trip.depart_h) / span));
      const p = travel.tripPoint(w.trip, h);
      return { fraction: f, lon: p.lon, lat: p.lat, arrived: h >= w.trip.eta_h };
    },
    // The point on a travelling wagon's road `kmOn` km ahead of it (behind it if negative), to see which way the road runs: [lon, lat] or null.
    alongTrip(uid, kmOn, h = hourNow()) {
      const w = wagonByUid(uid);
      if (!w || !w.trip) return null;
      const p = travel.tripPoint(w.trip, h, kmOn);
      return [p.lon, p.lat];
    },
    // The game date, for the map's borders, snow and roads: {year, month 1-12, day}.
    mapDate: () => { const d = dateOf(state.clock.hour); return { year: d.year, month: d.month, day: d.day }; },

    // Buying a wagon is paid from the active wagon's own money, and the new wagon starts in its town with none of its own.
    buyWagon(typeId) {
      const buyer = activeWagonOf();
      const t = wagonType(typeId);
      const r = fleet.buy(state, buyer && buyer.uid, typeId);
      if (!r.ok) {
        const msg = {
          UNKNOWN_WAGON: 'Unknown wagon.',
          NOT_IN_TOWN: 'Your active wagon has to be in a town to buy a new one.',
          INSUFFICIENT_CASH: `This wagon only has ${'$' + Math.round(r.have || 0).toLocaleString('en-US')}. Move money to it from another wagon in the same town first.`,
        }[r.error] || 'Purchase failed.';
        return { ok: false, error: msg };
      }
      audio.play('cash');
      jot('fleet', news.line('wagon_bought', { wagon: t ? t.name : 'wagon', town: townName(buyer.location) }), buyer.location);
      updateUi();
      return { ok: true, uid: r.uid, name: t ? t.name : '' };
    },

    // ---- money lives on each wagon ----
    wagonCash: (uid) => purse.cashOf(state.wagons.find((w) => w.uid === uid)),
    totalCash: () => purse.totalCash(state),
    /** Other wagons parked in the same town as this one: [{uid, cash}] */
    moneyPartners: (uid) => purse.partners(state, uid).map((w) => ({ uid: w.uid, cash: purse.cashOf(w) })),
    transferMoney(fromUid, toUid, amount) {
      const r = purse.transfer(state, fromUid, toUid, amount);
      if (r.ok) { audio.play('cash'); updateUi(); return r; }
      return { ok: false, error: { NOT_TOGETHER: 'Both wagons have to be parked in the same town.', INSUFFICIENT_CASH: 'That wagon does not have that much.', BAD_AMOUNT: 'Enter an amount.', SAME_WAGON: 'Pick a different wagon.', WAGON_NOT_FOUND: 'No such wagon.' }[r.error] || 'Transfer failed.' };
    },

    // ---- home (home.js, home_ui.js) ----
    // open: the letter has come. quote: can the active wagon pay for the next step? wagonsHome: uids parked in the home town.
    home() {
      const h = home.homeOf(state), w = activeWagonOf(), q = home.quote(state, w && w.uid);
      return {
        open: home.canSettle(state), home: h, steps: home.steps(), standing: home.standing(h, state.clock.hour), hasSafe: home.hasSafe(h), next: home.nextStep(state), quote: q,
        farm: home.stepWith(h, 'grows'), bar: home.stepWith(h, 'earns'), stores: Boolean(home.stepWith(h, 'stores')),
        wagonsHome: h ? state.wagons.filter((x) => !x.trip && x.location === h.town).map((x) => x.uid) : [],
        // what the player's gifts have done for the town (status.js): 0 to 1, and how much higher its prices are, in %
        lift: h ? status.lift(state, h.town) : 0, booms: Boolean(h) && status.isBoomtown(h.town),
        pricesUp: h ? Math.round((economy.TUNING.boomPrice - 1) * 100 * status.lift(state, h.town)) : 0,
        thrives: Boolean(q.town) && (status.isHub(q.town) || status.isBoomtown(q.town)), // does not need a patron
      };
    },
    buildHome(uid) {
      const r = friendly(home.build(state, uid, state.clock.hour));
      if (r.ok) {
        r.text = r.step.done.replace('{town}', townById(r.town).name);
        audio.play('cash');
        jot('home', r.text, r.town);
        press.look(state); // the wagon is in town, so what the gift did is known at once
        save();
      }
      updateUi();
      return r;
    },
    collectHarvest(uid) {
      const r = friendly(home.collect(state, uid));
      if (r.ok) { r.text = `Loaded ${goodsList(r.took)}.${r.left ? ' The rest would not fit.' : ''}`; save(); }
      updateUi();
      return r;
    },
    /** Put goods in the warehouse (a positive number) or take them out (negative). */
    moveGoods(uid, goodId, qty) {
      const r = friendly(home.moveGoods(state, uid, goodId, qty));
      if (r.ok) save();
      updateUi();
      return r;
    },
    /** Put money in the safe (a positive amount) or take it out (negative). */
    useSafe(uid, amount) {
      const r = friendly(home.useSafe(state, uid, amount));
      if (r.ok) { audio.play('cash'); save(); }
      updateUi();
      return r;
    },

    // ---- selling an old wagon ----
    sellQuote: (uid) => fleet.sellQuote(state, uid),
    sellWagon(uid, toUid) {
      const old = wagonByUid(uid), what = old && wagonLabel(old), where = old && old.location;
      const r = fleet.sell(state, uid, toUid);
      if (!r.ok) {
        return { ok: false, error: { LAST_WAGON: 'You cannot sell your last wagon.', NOT_IN_TOWN: 'The wagon has to be parked in a town.', HAS_CARGO: 'Empty the wagon first (sell its goods at the Market).', NO_PARTNER: 'Another of your wagons has to be parked here to receive the money.' }[r.error] || 'Could not sell the wagon.' };
      }
      if (activeUid === uid) activeUid = r.receiver;
      audio.play('cash');
      jot('fleet', news.line('wagon_sold', { wagon: what, town: townName(where) }), where);
      updateUi();
      return r;
    },

    contracts: (t = state.clock.hour, townId = null) => contracts.view(state, t, townId), // with a town: the notices on its board
    acceptContract(id) {
      const r = contracts.accept(state, id, state.clock.hour);
      updateUi();
      return r;
    },
    deliverContract(id) {
      const order = [api.activeWagon(), ...state.wagons].filter((w, i, a) => w && a.indexOf(w) === i);
      let last = { ok: false, error: 'No wagon can deliver this.' };
      for (const w of order) {
        const r = contracts.deliver(state, w.uid, id, state.clock.hour);
        if (r.ok) {
          economy.settleHerd(w); // room for an animal that ran alongside
          logLevels(awards.forDelivery(state, r.reward), whereIs(w));
          audio.play('cash');
          toast(r.thanks); // whoever ordered it
          updateUi();
          return r;
        }
        last = r;
        if (r.error === 'Contract not active.' || r.error === 'Contract expired.') break;
      }
      updateUi();
      return last;
    },
    giveUpContract(id) {
      const r = contracts.giveUp(state, id);
      if (r.ok) { jot('trade', news.line('gave_up', { title: r.title }), whereIs(activeWagonOf())); save(); }
      updateUi();
      return r;
    },

    // wagon condition: quote -> {hp,max,full,inTown,canTravel,cost,healsPerDay}
    repairQuote: (uid) => repair.quote(state, uid),
    repair(uid) {
      const r = friendly(repair.repair(state, uid));
      if (r.ok) {
        audio.play('cash');
        save();
      }
      updateUi();
      return r;
    },

    // guards: quote -> {guards,slots,cost,canHire,reason}
    guardQuote: (uid) => guards.quote(state, uid),
    hireGuard(uid) {
      const r = friendly(guards.hire(state, uid));
      if (r.ok) {
        audio.play('cash');
        save();
      }
      updateUi();
      return r;
    },

    // settings and save transfer
    openSettings: () => settingsUi.open(),
    openLoad: () => settingsUi.open('load'),
    showSplash: () => splashUi.show(),
    hideSplash: () => splashUi.hide(),
    hasSave: () => hadSave,
    summary: () => transfer.summarize(state),
    exportCode: () => transfer.encodeSave(state, { compact: true }),
    exportFile: () => ({ filename: 'dust-to-dollars-save.json', text: transfer.fileText(state) }),
    async previewImport(text) {
      const r = await transfer.decodeSave(text, { wagonTypes: new Set(data.wagons.map((w) => w.id)) });
      if (!r.ok) return r;
      pendingImport = transfer.prepareImport(r.state);
      return {
        ok: true,
        compact: r.compact,
        relation: transfer.compare(state, pendingImport),
        current: transfer.summarize(state),
        incoming: transfer.summarize(pendingImport),
      };
    },
    applyImport() {
      if (!pendingImport) return { ok: false, error: 'Nothing to import.' };
      writeBackup();
      const next = pendingImport;
      pendingImport = null;
      replaceState(next);
      return { ok: true };
    },
    hasBackup: () => readBackup() !== null,
    undoImport() {
      const prev = readBackup();
      if (!prev) return { ok: false, error: 'Nothing to undo.' };
      try {
        localStorage.removeItem(BACKUP_KEY);
      } catch (e) { /* storage unavailable */ }
      replaceState(transfer.prepareImport(stateMod.migrate(prev)));
      return { ok: true };
    },
    newGame() {
      writeBackup();
      replaceState(stateMod.newGame(now()));
      return { ok: true };
    },
    storagePersisted: async () => (navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : null),
    requestPersist: async () => (navigator.storage && navigator.storage.persist ? navigator.storage.persist() : false),

    // Skills (Fleet panel): the player's level, the points to spend, and the skills with what they do, straight from data/skills.json
    skills: () => ({
      player: progression.playerProgress(state), points: progression.points(state).left,
      skills: data.skills.map((def) => ({ id: def.id, name: def.name, level: progression.rank(state, def.id), max: def.max_level, boons: def.boons })),
    }),
    spendPoint(id) {
      const r = progression.spend(state, id);
      if (r.ok) save();
      updateUi();
      return r;
    },

    // ---- crafts (crafts.js) ----
    crafts: () => ({
      open: crafts.isOpen(state), level: crafts.unlockLevel(), points: progression.points(state).left, branches: crafts.branches(),
      list: crafts.all().map((c) => ({ id: c.id, name: c.name, text: c.text, learned: crafts.learned(state, c.id), ranks: Object.fromEntries(crafts.branches().map((b) => [b.id, crafts.rank(state, c.id, b.id)])) })),
    }),
    learnCraft(id, branch = null) { // a skill point for a craft, or for one of its branches
      const r = friendly(crafts.learn(state, id, branch));
      if (r.ok) { if (!branch) jot('level', news.line('craft_learned', { craft: crafts.def(id).name }), whereIs(activeWagonOf())); save(); }
      updateUi();
      return r;
    },
    // a wagon's craft: { crafts: the ones learned, craft: id or null, inTown, pct, ready, materials: [{good, n, name, worth}] or null, material } or null with none learned
    craftOf(uid) {
      const w = wagonByUid(uid), known = crafts.all().filter((c) => crafts.learned(state, c.id));
      if (!w || !known.length) return null;
      const craft = crafts.learned(state, w.craft) ? w.craft : null;
      return { crafts: known, craft, inTown: Boolean(w.location && !w.trip), ...crafts.progress(state, w, state.clock.hour), materials: craft ? crafts.materials(state, w) : null, material: w.craftMat || null };
    },
    setCraft(uid, id) { const r = friendly(crafts.choose(state, uid, id)); if (r.ok) save(); updateUi(); return r; },
    setCraftMaterial(uid, good) { const r = friendly(crafts.chooseMaterial(state, uid, good)); if (r.ok) save(); updateUi(); return r; },
    // finished pieces: those in the trunk with what the active wagon's town pays, and the Collection
    handiwork() {
      const w = activeWagonOf(), town = whereIs(w), h = state.clock.hour, show = (x) => ({ ...crafts.pieceDef(x.id), ...x });
      return {
        town, kinds: crafts.kinds(), total: town ? crafts.priceAll(state, town, h) : 0,
        trunk: state.trunk.filter((x) => crafts.pieceDef(x.id)).map((x) => ({ ...show(x), pays: town ? crafts.price(state, town, x.id, x.worth, h) : 0, canKeep: !(crafts.kept(state, x.id) && crafts.kept(state, x.id).worth >= x.worth) })),
        collection: state.collection.filter((x) => crafts.pieceDef(x.id)).map(show),
      };
    },
    sellPiece(id = null, worth = 0) { // one piece, or all of them
      const w = activeWagonOf(), r = friendly(crafts.sell(state, w && w.uid, state.clock.hour, id, worth));
      if (r.ok) {
        audio.play('cash');
        jot('trade', id ? news.line('craft_sold', { item: aPiece(crafts.pieceDef(id).name), money: dollars(r.money) }) : news.line('crafts_sold', { count: r.n, money: dollars(r.money) }), whereIs(w));
        logLevels(awards.forSale(state, r.money));
        save();
      }
      updateUi();
      return r;
    },
    keepPiece(id, worth) { const r = friendly(crafts.keep(state, id, worth, state.clock.hour)); if (r.ok) save(); updateUi(); return r; },
    unkeepPiece(id) { const r = friendly(crafts.unkeep(state, id)); if (r.ok) save(); updateUi(); return r; },

    // combat_ui calls combatResolve once; it applies the result and clears combat() to null. `hit` is for "shoot": did it? In Take Cover it says where.
    // The fight is saved after every action, and its luck comes from the seed: closing the game neither ends it nor changes it.
    combat: () => state.fight || null,
    fleeChance: () => combat.fleeChance(state.fight),
    combatOdds: () => combat.odds(state.fight),
    coverGround: () => combat.coverGround(state.fight),
    gang() { const g = state.fight && data.events.find((e) => e.type === 'outlaw' && e.id === state.fight.gang); return g ? { id: g.id, name: g.name, story: flavorEvent(`${g.message_id}_${state.fight.ground}`) || flavorEvent(g.message_id) } : null; }, // who they are, with a story of their own for this ground if there is one; null in a fight saved before this was kept
    hidden: () => state.fight.hide || combat.newHide(state.fight, rngFor(state.seed, 'combat', state.clock.hour, state.fight.wagonUid, state.fight.rounds)), // Take Cover as it stands, or not yet placed
    combatAction(action, hit) {
      const f = state.fight;
      state.fight = combat.playerAction(f, action, rngFor(state.seed, 'combat', state.clock.hour, f.wagonUid, f.rounds), hit);
      if (action === 'payoff' && state.fight.status === 'paid') audio.play('cash');
      save();
      return state.fight;
    },
    combatResolve() {
      const cs = state.fight;
      const res = combat.resolve(state, cs.wagonUid, cs);
      const xp = awards.combatXp(cs.status, cs.outlawStrength);
      const ups = awards.forCombat(state, cs.status, cs.outlawStrength);
      logLevels(ups, null);
      delete state.fight;
      save();
      if (res.lootCash) audio.play('cash');
      // the result screen shows the XP and any level-ups
      return { ...res, status: cs.status, xp: progression.gained(xp), levelUps: awards.describe(ups) };
    },
  };
}

// What keeps a parked wagon from leaving for a town: { text, wait } or null (see api.heldUp). Money for a ferry is not
// here: it depends on the road picked, and is told when the wagon is sent.
function holdUp(w, toId) {
  if (!w || w.trip || w.location === toId) return null;
  if (w.loading) return w.loading.to === toId ? null : { text: `It is being loaded for ${townById(w.loading.to).name} and leaves in ${durH(w.loading.until - hourNow())}. Stop the loading to send it elsewhere.`, wait: false };
  const r = travel.canStart(state, w.uid, toId, state.clock.hour);
  if (r.error === 'WAGON_TOO_DAMAGED') return { text: `The wagon is too damaged to travel. A day in town mends it enough, or repair it now for $${repair.quote(state, w.uid).cost} under Freight.`, wait: true };
  return r.error === 'PASS_CLOSED' || r.error === 'NO_ROAD' ? { text: friendly(r).error, wait: r.error === 'PASS_CLOSED' } : null;
}

// Snow melts and wagons mend at midnight. Once the trip the player was waiting for can start, stop the clock and say so.
function checkWait() {
  const w = wagonByUid(waiting.uid);
  if (w && !w.trip && !w.loading && holdUp(w, waiting.to)) return;
  const to = townById(waiting.to).name;
  waiting = null;
  if (w && !w.trip && !w.loading) { stopClock(); say(`Your ${wagonLabel(w)} can leave for ${to} now.`); }
}

/** A message that also reaches a player who is at a game of Idle Pursuits. */
function say(text) { if (saloonUi.isOpen()) saloonUi.notify(text); else toast(text); }

function leave(uid, toId, how, kind) {
  const r = friendly(sim.depart(state, uid, toId, kind, how));
  if (r.ok) {
    routeChoice = null;
    const w = wagonByUid(uid), to = townName(toId), from = w.trip ? w.trip.from : whereIs(w);
    if (waiting && waiting.uid === uid) waiting = null;
    setOff(); // the journey starts at once: time runs until a wagon arrives
    if (r.fee) jot('trade', news.line('hands', { wagon: wagonLabel(w), money: dollars(r.fee) }), from);
    if (how === 'packed') jot('trade', news.line('packed', { wagon: wagonLabel(w), bundles: bundles(r.bundles), to }), from);
  }
  updateUi();
  return r;
}

// ---------- the clock loop ----------
function startFight(uid, strength, ground, gang) {
  audio.play('gunshot'); // the ambush
  state.fight = { ...combat.startCombat(state, uid, strength), ...(ground ? { ground } : {}), ...(gang ? { gang } : {}) };
  jot('trail', news.line('ambush'));
  save();
}

// The town is not in the state the map showed. Waits for a Saloon game to end, so it never covers one.
function tellLate(uid, town) {
  const w = wagonByUid(uid);
  if (!w || w.location !== town) return; // it has left, or another game was loaded
  if (saloonUi.isOpen()) setTimeout(() => tellLate(uid, town), 500);
  else toast('Something\u2019s different, but it looks like you\u2019re the last to know.');
}

// Something to tell on arrival, such as a letter handed over. Never covers a Saloon game.
function tell(text) {
  if (saloonUi.isOpen()) setTimeout(() => tell(text), 500);
  else toast(text);
}

const NEXT_TOAST_MS = TOAST_MS + 400; // one message after another: the first has faded by then

// What the engine tells us happened while the clock ran (see sim.js notices).
function handleNotices(notices) {
  const lost = (a) => notices.some((x) => x.type === 'stock_lost' && x.uid === a.uid); // did that wagon lose an animal? One more message, then
  for (const n of notices) {
    if (n.type === 'arrival') {
      const aw = wagonByUid(n.uid);
      const wornPct = aw && n.worn > 0 ? Math.round((100 * n.worn) / repair.maxHp(aw)) : 0;
      jot('arrival', news.line(wornPct >= 1 ? 'arrived_worn' : 'arrived', { wagon: aw ? wagonLabel(aw) : 'A wagon', town: townName(n.to), worn: wornPct }), n.to);
      logLevels(n.ups, n.to);
      stopClock(); // the player gets their bearings: read the news, look over the town
      const place = townById(n.to) ? townById(n.to).name : n.to;
      if (saloonUi.isOpen()) saloonUi.notify(`Arrived in ${place}. The clock has stopped.`);
      else toast(`${aw ? wagonLabel(aw) : 'A wagon'} reached ${place}`);
      if (n.changed) setTimeout(() => tellLate(n.uid, n.to), (lost(n) ? 2 : 1) * NEXT_TOAST_MS); // once the arrival message has faded
      // Watching the map as your wagon pulls in? Open the market so you can start trading. Not if you are somewhere
      // else in the app, another wagon arrived, or something (title screen, ledger, settings, a fight) is on screen.
      const watched = wagonByUid(activeUid) || state.wagons[0];
      if (watched && n.uid === watched.uid && hud.currentTab() === 'map'
          && !document.querySelector('.splash:not([hidden]), .ledger:not([hidden]), .modal:not([hidden])')) {
        hud.showTab('town');
      }
    } else if (n.type === 'stock_lost') {
      jot('trail', n.text);
      setTimeout(() => tell(n.text), NEXT_TOAST_MS);
    } else if (n.type === 'crafted') {
      const w = wagonByUid(n.uid), names = n.made.map((p) => p.name), items = inWords([...new Set(names)].map((x) => { const k = names.filter((y) => y === x).length; return aPiece(x) + (k > 1 ? ` (${k})` : ''); }));
      jot('trade', news.line('crafted', { items }), whereIs(w));
      const came = notices.find((x) => x.type === 'arrival'); // after the arrival's own messages, and a letter's or a gift's. Not for every spoon
      if (n.made.some((p) => p.rare) || state.trunk.reduce((k, p) => k + p.n, 0) === n.made.length) {
        setTimeout(() => tell(`You finished ${items}. See Inventory.`), (1 + Boolean(came && came.changed) + notices.filter((x) => ['letter', 'gift', 'stock_lost'].includes(x.type)).length) * NEXT_TOAST_MS);
      }
    } else if (n.type === 'gift') { // a secret outfit (clothes.js)
      jot('trail', clothes.def(n.id).gift);
      const came = notices.find((x) => x.type === 'arrival'); // after the arrival's own messages, and a letter's
      setTimeout(() => tell('An old gaucho gave you a gift. Look at your clothes.'), (1 + Boolean(came && came.changed) + notices.filter((x) => x.type === 'letter').length) * NEXT_TOAST_MS);
    } else if (n.type === 'letter') {
      const l = home.letterDef(n.id);
      jot('letter', news.line('letter', { from: l.from.toLowerCase(), town: townName(n.town) }), n.town);
      const came = notices.find((x) => x.type === 'arrival'); // let the arrival's own messages finish first
      setTimeout(() => tell('A letter from home. It is in your Journal.'), came ? (1 + Boolean(came.changed) + lost(came)) * NEXT_TOAST_MS : 0);
    } else if (n.type === 'home_stage') {
      jot('home', n.text.replace('{town}', townName(n.town)), n.town);
    } else if (n.type === 'home_month') {
      const town = townName(n.town);
      if (n.crop && Object.keys(n.crop).length) jot('trade', news.line('harvest', { town, goods: goodsList(n.crop) }), n.town);
      if (n.full) jot('trade', news.line('barn_full', { town }), n.town);
      if (n.money) jot('trade', news.line('saloon', { town, money: dollars(n.money), takings: n.takings.map((t) => `${dollars(t.money)} ${t.name}`).join(', ') }), n.town);
    } else if (n.type === 'left') {
      const w = wagonByUid(n.uid);
      jot('trail', news.line('left', { wagon: wagonLabel(w), to: townName(n.to) }), w.trip ? w.trip.from : whereIs(w));
    } else if (n.type === 'held') {
      const w = wagonByUid(n.uid);
      jot('trail', news.line('held', { wagon: wagonLabel(w), to: townName(n.to), why: friendly(n.result).error || '' }), whereIs(w));
      stopClock();
      say(`Could not leave for ${townById(n.to).name}. ${friendly(n.result).error || ''}`);
      api.waitFor(n.uid, n.to);
    } else if (n.type === 'event') {
      const msg = flavorEvent(n.messageId) || n.log || n.name;
      jot('trail', n.delayH > 0 ? news.line('delayed', { what: msg, hours: n.delayH }) : msg);
    } else if (n.type === 'mishap') {
      jot('trail', n.text);
    } else if (n.type === 'desertion') {
      jot('crew', news.line(n.count === 1 ? 'deserted_one' : 'deserted_many', { count: n.count, town: townName(n.town) }), n.town);
    } else if (n.type === 'encounter') {
      jot(n.kind === 'landmark' ? 'sight' : 'trail', n.text);
      logLevels(n.ups, null);
    } else if (n.type === 'xp') {
      logLevels(n.ups, whereIs(wagonByUid(n.uid)));
    } else if (n.type === 'job_done') {
      if (n.kind === 'sell') audio.play('cash');
      const w = wagonByUid(n.uid);
      const g = goodById(n.good), nm = g ? g.name : n.good;
      if (n.units > 0 && w) jot('trade', news.line(n.kind === 'sell' ? 'sold' : 'bought', { count: n.units, goods: nm, money: dollars(n.money), town: townName(w.location) }), whereIs(w));
    } else if (n.type === 'combat') {
      startFight(n.uid, n.strength, n.ground, n.gang);
      if (saloonUi.isOpen()) saloonUi.notify('Outlaws! Time has stopped. Leave the game to face them.'); // the fight is behind the game
    }
  }
}

// Time stands still while a fight is on, while you pack a wagon, while the title screen is up, or while the Dev Tools hold it.
const clockBlocked = () => Boolean(state.fight) || document.body.classList.contains('dev-paused') || Boolean(document.querySelector('.splash:not([hidden]), .mg[data-hold]'));

function deviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `${now()}${Math.random().toString(36).slice(2)}`).slice(0, 36);
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch (e) {
    return '';
  }
}

function save() {
  if (staleTab) return;
  state.clock.at_ms = lastFrame;
  try {
    stateMod.save(state, { now: now(), deviceId: device });
  } catch (e) {
    console.error('save failed', e);
  }
  lastSave = now();
}

function blockStaleTab() {
  if (staleTab) return;
  staleTab = true;
  const m = document.createElement('div');
  m.className = 'modal notice';
  m.style.zIndex = 60;
  m.innerHTML = '<h3>Game open elsewhere</h3><p>This game was saved from another tab or window. Reload to continue with the latest save, so nothing gets overwritten.</p><button class="btn" type="button">Reload</button>';
  m.querySelector('button').addEventListener('click', () => location.reload());
  appEl.appendChild(m);
}

// ----- save transfer: replace the running game in place (UI modules hold a reference to `state`)
function readBackup() {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function writeBackup() {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(stateMod.migrate(state)));
  } catch (e) {
    console.error('backup failed', e);
  }
}

const onRoad = () => state.wagons.some((w) => w.trip || w.loading); // a wagon being loaded leaves by itself
const pace = () => (onRoad() ? ROAD_SPEED : RUN_SPEED);
const anyWorking = () => state.wagons.some((w) => jobs.working(w));
function stopClock() { state.clock.speed = 0; autoResumed = false; waitUntil = null; }

// Is a wagon on the road, and is time passing for it (or, with none, for a wait)?
function passing() {
  const travel = onRoad();
  return { travel, going: state.clock.speed > 0 && !autoResumed && travel === (waitUntil === null) };
}

// Start the clock: until a wagon arrives, or for a day if none is on the road. False if it is already doing that.
function setOff() {
  const { travel, going } = passing();
  if (going) return false;
  waitUntil = travel ? null : state.clock.hour + 24;
  autoResumed = false;
  state.clock.speed = pace();
  return true;
}

// A game of Idle Pursuits passes the time too: slowly in town, at the speed of the road with a wagon on it.
function passTime() {
  if (onRoad()) { setOff(); return; }
  waitUntil = Infinity; autoResumed = false;
  state.clock.speed = IDLE_SPEED;
}

// There is no pause button, so the clock stops by itself as soon as it has no reason to run:
// the wait is over, the handling is done (or only stuck jobs are left), or no wagon is on the road.
function settleClock() {
  if (state.clock.speed === 0 || (waitUntil !== null && state.clock.hour < waitUntil)) return;
  if (waitUntil !== null || !onRoad()) { waitUntil = null; autoResumed = true; }
  if (autoResumed && !anyWorking()) { stopClock(); if (playing) passTime(); }
}

// A game opens with the clock stopped if it was saved that way, or in the middle of a game of Idle Pursuits. With every
// wagon on the road there is nothing to do in any town, so time runs.
function holdAtStart() {
  autoResumed = false; waitUntil = null; waiting = null;
  if (state.clock.speed === IDLE_SPEED) state.clock.speed = 0;
  settleClock();
  if (state.wagons.length && state.wagons.every((w) => w.trip || w.loading)) setOff();
}

// Whole dollars in the purse at the soap stand go back to their wagon: on walking away, when the game over the map is
// closed, and when a save is opened that was made in the middle of a round.
function soapHome() {
  const r = soap.home(state, activeUid);
  if (r.ok && r.out > 0) jot('trade', news.line(r.back ? 'soap' : 'soap_nothing', { paid: `$${r.out}`, back: `$${r.back}` }), whereIs(activeWagonOf()));
  return r;
}

function replaceState(next) {
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, next);
  holdAtStart();
  selectedTown = null;
  driver.reset();
  lastFrame = now(); owed = 0; // a save from elsewhere goes on from where it was, however old
  activeUid = state.wagons[0] ? state.wagons[0].uid : null;
  soapHome();
  sim.start(state);
  save();
  tick();
}

function updateUi() {
  const h = hourNow();
  for (const m of modules) m.mod.update(state, m.mod === mapView ? mapHour() : h);
}

function tick() {
  try {
    // A journey goes on in real time while the player is away: the page hidden, closed, or behind the title screen. Its time
    // is not counted meanwhile but all at once when they are back, so they see the wagon where it has got to, or its arrival.
    const journey = state.clock.speed > 0 && onRoad();
    if (journey && !state.fight && (document.hidden || document.querySelector('.splash:not([hidden])'))) { updateUi(); return; }
    const t = now(), gone = Math.max(0, (t - lastFrame) / 1000), dt = journey ? gone : Math.min(MAX_FRAME_S, gone);
    lastFrame = t;
    if (!clockBlocked()) {
      if (state.clock.speed >= RUN_SPEED) state.clock.speed = pace(); // a wagon has set off or pulled in
      let hours = driver.step(dt, state.clock.speed) + owed;
      owed = 0;
      while (hours > 0 && state.clock.speed > 0) { // an hour at a time, so that a long absence goes just as it would have on screen
        const day = Math.floor(state.clock.hour / 24);
        const r = sim.advance(state, Math.min(state.clock.hour + 1, waitUntil === null ? Infinity : waitUntil), { stopOnArrival: true });
        hours--;
        if (r.stopped) driver.reset(); // a fight or an arrival halted the clock: no leftover time carries over
        handleNotices(r.notices);
        settleClock();
        if (waiting && Math.floor(state.clock.hour / 24) !== day) checkWait();
        if (state.fight) { owed = hours; break; }
      }
    }
    audio.setTraveling(state.wagons.some((w) => w.trip) && !state.fight);
    if (!wagonByUid(activeUid) && state.wagons.length) activeUid = state.wagons[0].uid;
    if (now() - lastSave > SAVE_EVERY_MS && !document.hidden) save();
    updateUi();
  } catch (e) {
    console.error('tick failed', e);
  }
}

// ---------- boot ----------
async function loadData() {
  const out = {};
  await Promise.all(
    DATA_FILES.map(async (n) => {
      const r = await fetch(`data/${n}.json`);
      if (!r.ok) throw new Error(`Could not load data/${n}.json`);
      out[n] = await r.json();
    })
  );
  return out;
}

async function boot() {
  data = await loadData();
  for (const k of ['towns', 'goods', 'wagons', 'skills']) data[k] = list(data[k], k);

  haul.init(data);
  hats.init(data);
  clothes.init(data);
  home.init(data);
  crafts.init(data);
  stateMod.init(data);
  economy.init(data);
  locales.init(data);
  travel.init(data);
  events.init(data);
  combat.init(data);
  progression.init(data);
  contracts.init(data);
  repair.init(data);
  status.init(data);
  guards.init(data);
  mishaps.init(data);
  fleet.init(data);
  sim.init(data);
  world.init(data);
  jobs.init(data);
  upkeep.init(data);
  news.init(data);
  press.init(data);
  rumors.init(data);
  happenings.init(data);
  encounters.init(data);

  device = deviceId();
  const loaded = stateMod.load();
  hadSave = Boolean(loaded);
  state = loaded || stateMod.newGame(now());
  const ran = state.clock.speed > 0 ? Number(state.clock.at_ms) || 0 : 0;
  holdAtStart();
  activeUid = state.wagons[0] ? state.wagons[0].uid : null;
  soapHome();

  appEl = document.getElementById('app');

  api = buildApi();
  const panel = (id) => appEl.querySelector(`[data-panel="${id}"]`);

  const plan = [
    [hud, appEl], // hud.js builds the status bar and the navigation tabs, and switches panels
    [mapView, appEl.querySelector('#map-area')],
    [mapPanel, appEl.querySelector('#map-area')],
    [overviewUi, panel('map')],
    [townUi, panel('town')],
    [cargoUi, panel('inventory')],
    [newsUi, panel('news')],
    [fleetUi, panel('fleet')],
    [homeUi, panel('home')],
    [saloonUi, panel('saloon')],
    [settingsUi, appEl],
    [ledgerUi, appEl],
    [combatUi, appEl],
    [splashUi, appEl],
  ];
  for (const [mod, el] of plan) {
    mod.mount(el, state, api);
    modules.push({ mod, el });
  }
  splashUi.show(); // title screen: Resume Trail, New Game, Load Game

  sim.start(state);
  lastSave = now();
  lastFrame = ran > 0 && state.clock.speed > 0 ? Math.min(ran, now()) : now(); // time was running when the game was closed: tick() catches up on a journey

  tick();
  setInterval(tick, TICK_MS);
  (function frame() {
    // map redraws only when dirty or a wagon is moving
    try {
      mapView.update(state, mapHour());
    } catch (e) {
      console.error(e);
    }
    requestAnimationFrame(frame);
  })();

  window.addEventListener('storage', (e) => {
    if (e.key === SAVE_KEY && e.newValue !== null) blockStaleTab();
  });
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); // ask the browser not to evict the save
  } catch (e) { /* not supported */ }

  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else tick(); });
  window.addEventListener('pagehide', save);

  install.mount(document.getElementById('map-area')); // floats over the map, top corner
  audio.mount();

  // Dev Tools (docs/DEVTOOLS.md): only when the address has ?dev, so players never load them
  if (new URLSearchParams(location.search).has('dev')) import('../tools/devtools.js').then((m) => m.mount({ api, mapAt: mapView.describeAt })).catch((e) => console.error(e));

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot().catch((e) => {
  console.error(e);
  const a = document.getElementById('app') || document.body;
  a.textContent = `Could not start the game: ${e.message}`;
});
