// tools/playtest.js: a bot that plays Frontier Freight through the real engine modules, for balance checks.
//
//   node tools/playtest.js                          default: 12 game-hours, 5 seeds, every strategy
//   node tools/playtest.js --hours 24 --seeds 3 --strategy trader
//   node tools/playtest.js --strategy casual --hours 72     a 15-minute session every 4 hours (6 a day, 90 minutes of play)
//   node tools/playtest.js --no-crossings           the same, with no fords or ferries (the alpha.18 baseline)
//   node tools/playtest.js --load pack              how it loads: wait (default), hands (always pays) or pack (always packs well)
//   node tools/playtest.js --strategy ignores,reads,listens --hours 24     is the news worth following? (see STRATEGIES)
//   node tools/playtest.js --seeds 1 --from 3       only the third seed, to run several at once
//   node tools/playtest.js --json                   machine-readable output
//   node tools/playtest.js --tune '{"economy":{"priceMax":1.6},"awards":{"payoutPerXp":40}}'   try balance numbers without editing files
//
// "Hours" are real hours of play at Normal speed (1 game day = CLOCK.secondsPerDay[1] real seconds), so 1 hour is
// 30 game days. The bot drives the world through sim.advance(), exactly like main.js, and only plays the fights and
// decisions itself. It decides instantly and never misclicks, so continuous strategies show the fastest possible
// pace; "casual" only checks in every couple of game days, closer to a real player.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { mulberry32, CLOCK } from '../src/config.js';
import { HOURS_PER_DAY } from '../src/clock.js';
import * as sim from '../src/sim.js';
import * as world from '../src/world.js';
import * as jobs from '../src/jobs.js';
import * as upkeep from '../src/upkeep.js';
import * as loading from '../src/loading.js';
import * as stateMod from '../src/state.js';
import * as economy from '../src/economy.js';
import * as travel from '../src/travel.js';
import * as events from '../src/events.js';
import * as combat from '../src/combat.js';
import * as progression from '../src/progression.js';
import * as contracts from '../src/contracts.js';
import * as awards from '../src/awards.js';
import * as repair from '../src/repair.js';
import * as status from '../src/status.js';
import * as mishaps from '../src/mishaps.js';
import * as purse from '../src/purse.js';
import * as fleet from '../src/fleet.js';
import * as guards from '../src/guards.js';
import * as press from '../src/press.js';
import * as rumors from '../src/rumors.js';
import * as happenings from '../src/happenings.js';
import * as encounters from '../src/encounters.js';
import * as locales from '../src/locales.js';
import * as haul from '../src/haul.js';
import * as hats from '../src/hats.js';
import * as clothes from '../src/clothes.js';
import * as home from '../src/home.js';
import * as crafts from '../src/crafts.js';

// Time is in game hours. One real minute at Normal speed is this many game hours:
const MIN = (HOURS_PER_DAY * 60) / CLOCK.secondsPerDay[1];
const HOUR = MIN * 60;
const T0 = 0;
const DATA_FILES = ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes', 'specialties', 'locales', 'hats', 'clothes', 'happenings', 'history', 'rumors', 'encounters', 'home', 'crafts'];

export const STRATEGIES = {
  trader:   { combat: 'smart',   hireGuards: true,  maxWagons: 6, minMarginRatio: 0.8, session: null },
  cautious: { combat: 'pay',     hireGuards: false, maxWagons: 6, minMarginRatio: 0.8, session: null },
  fighter:  { combat: 'fight',   hireGuards: true,  maxWagons: 6, minMarginRatio: 0.8, session: null },
  casual:   { combat: 'smart',   hireGuards: true,  maxWagons: 3, minMarginRatio: 0.8, session: { everyH: 2 * HOURS_PER_DAY, lengthH: 1 } },
};
// The strategies above know every price in the West. These four play like casual, but know only the town they are in,
// the prices they saw in the last ten days, and what each town usually charges. Compare them to value the news.
for (const [id, news, rounds] of [['ignores', 'none', 0], ['reads', 'headlines', 0], ['overhears', 'rumors', 0], ['listens', 'rumors', 0.01]]) STRATEGIES[id] = { ...STRATEGIES.casual, news, rounds };
// rounds: buys a round of drinks when it costs no more than this share of the wagon's money


export function loadData(dir = new URL('../data/', import.meta.url)) {
  const data = {};
  for (const n of DATA_FILES) data[n] = JSON.parse(fs.readFileSync(new URL(`${n}.json`, dir), 'utf8'));
  return data;
}

export function initEngine(data) {
  for (const m of [haul, hats, clothes, stateMod, economy, travel, events, combat, progression, contracts, repair, status, guards, mishaps, fleet, sim, world, jobs, upkeep, locales, press, rumors, happenings, encounters, home, crafts]) m.init(data);
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const round = (x, d = 0) => { const k = 10 ** d; return Math.round(x * k) / k; };

/** Play one game. Returns a report with checkpoints, milestones and counters. */
export function simulate({ data, seed = 1, hours = 12, strategy = 'trader', load = 'wait', checkpointMin = 30, trace = null, craft = false }) {
  const strat = typeof strategy === 'string' ? STRATEGIES[strategy] : strategy;
  const name = typeof strategy === 'string' ? strategy : 'custom';
  const state = stateMod.newGame(seed);
  const rng = mulberry32(seed * 31 + 7);
  const estRng = mulberry32(seed * 131 + 11);
  const goodsById = new Map(data.goods.map((g) => [g.id, g]));
  const wagonDefs = new Map(data.wagons.map((w) => [w.id, w]));
  const allTowns = data.towns;
  const activeNow = () => world.activeTowns(state); // only towns that exist on the map right now
  const endH = T0 + hours * HOUR;
  let t = T0;

  const C = {
    trips: 0, miles: 0, sold: 0, bought: 0, tradeProfit: 0, contractIncome: 0, contractsDone: 0, handsSpend: 0, sundries: 0, loads: 0, loadH: 0, loadValue: 0, loadBundles: 0,
    fights: 0, won: 0, lost: 0, fled: 0, paid: 0, payoffSpend: 0, lootCash: 0, cargoLostValue: 0,
    repairSpend: 0, guardSpend: 0, wagonSpend: 0, desertions: 0, guardsHired: 0, idleH: 0, softlockH: 0,
    newsJobs: 0, newsPay: 0, hatSpend: 0, hatVisits: 0, rounds: 0, meetings: 0, events: 0, weatherEvents: 0, taxPaid: 0, pieces: 0, rarePieces: 0, craftMoney: 0, mishaps: 0, mishapUnits: 0, bankRuns: 0,
  };
  const milestones = {};
  const mark = (key) => { if (milestones[key] === undefined) milestones[key] = round((t - T0) / HOUR, 2); };
  const routePairs = new Map();
  const checkpoints = [];
  let lastNet = null;

  const priceCache = { at: -1, buy: null, sell: null };
  // What a player with limited knowledge expects a price to be somewhere else (strat.news).
  const SEEN_H = 10 * HOURS_PER_DAY;
  const outlook = () => { // town -> { since, status, mult: { good }, hope: { good } }, from the paper and the talk
    const out = {}, at = (id) => (out[id] ||= { since: -1, status: undefined, mult: {}, hope: {} });
    if (!strat.news || strat.news === 'none') return out;
    for (const x of press.headlines(state)) {
      if (x.ev) { const e = state.happenings.find((y) => y.id === x.ev), ty = e && happenings.typeOf(e.type); if (ty) { const o = at(e.town); o.since = Math.max(o.since, x.h); for (const g of ty.goods) o.mult[g] = ty.mult; } }
      else if ((x.k === 'boom' || x.k === 'bust') && press.knownStatus(state, x.town) === x.k) { const o = at(x.town); o.since = Math.max(o.since, x.h); o.status = x.k; }
    }
    if (strat.news === 'rumors') for (const x of rumors.list(state)) {
      if (x.res) continue;
      if (x.k === 'event' && t < rumors.staleAt(x)) { const ty = happenings.typeOf(x.ev.split(':')[0]); for (const g of ty.goods) at(x.about).hope[g] = 1 + (ty.mult - 1) * 0.5; }
      else if (x.k === 'price' && t - x.h < SEEN_H) at(x.about).hope[x.good] = 1.2;
    }
    return out;
  };
  const expected = (o, id, gid, side) => {
    const e = state.seen[id], hope = (o && o.hope[gid]) || 1;
    if (e && t - e.at_h <= SEEN_H && !(o && o.since > e.at_h)) return e.g[gid][side === 'buy' ? 0 : 1] * hope;
    return economy.usualPrice(state, id, gid, side, o && o.status) * ((o && o.mult[gid]) || 1) * hope;
  };
  const loadPrices = () => {
    if (priceCache.at === t && priceCache.stamp === state.clock.hour) return;
    priceCache.at = t; priceCache.stamp = state.clock.hour;
    priceCache.buy = new Map(); priceCache.sell = new Map();
    const known = strat.news ? outlook() : null, here = new Set(state.wagons.filter((w) => !w.trip).map((w) => w.location));
    for (const tn of activeNow()) {
      const b = [], s = [];
      if (known && !here.has(tn.id)) {
        for (const g of data.goods) { b.push(expected(known[tn.id], tn.id, g.id, 'buy')); s.push(expected(known[tn.id], tn.id, g.id, 'sell')); }
        priceCache.buy.set(tn.id, b); priceCache.sell.set(tn.id, s);
        continue;
      }
      for (const g of data.goods) {
        b.push(economy.getPrice(state, tn.id, g.id, 'buy'));
        s.push(economy.getPrice(state, tn.id, g.id, 'sell'));
      }
      priceCache.buy.set(tn.id, b); priceCache.sell.set(tn.id, s);
    }
  };
  // Work the paper has told of: the notices on other towns' boards (a player who reads the headlines goes and gets them).
  const wantedAt = (townId) => {
    if (!strat.news || strat.news === 'none') return [];
    const told = new Set(press.headlines(state).map((x) => x.ev).filter(Boolean));
    return state.contracts.available.filter((c) => c.ev && c.fromId === townId && told.has(c.ev));
  };
  // Hats: the best one for a list of [good, value]; and, for planning a sale, half of what the best hat could add there.
  const bestHat = (rows) => { let b = null, bv = 0; for (const h of hats.owned(state)) { const v = rows.reduce((s, [g, value]) => s + hats.edge(h.id, g) * value, 0); if (v > bv) { bv = v; b = h.id; } } return b; };
  const hatHope = (g) => hats.owned(state).reduce((m, h) => Math.max(m, hats.edge(h.id, g)), 0) * 0.5;
  const putOn = (w, rows) => { const h = bestHat(rows); if (hats.wear(state, w.uid, h).ok && h) C.hatVisits++; };
  const goodIdx = new Map(data.goods.map((g, i) => [g.id, i]));
  const stockOf = (townId, gid) => Math.floor(Number(state.towns[townId]?.stock?.[gid]) || 0);
  const cargoWeight = (w) => Object.entries(w.cargo || {}).reduce((s, [gid, q]) => s + q * (goodsById.get(gid)?.weight || 0), 0);
  const cargoValue = (w) => repair.cargoValue(w);
  const netWorth = () => {
    let n = purse.totalCash(state);
    for (const w of state.wagons) n -= Number(w.owed) || 0;
    for (const w of state.wagons) n += (wagonDefs.get(w.type_id)?.cost || 0) + cargoValue(w) + (w.guards || 0) * guards.GUARD_COST;
    return n;
  };

  // Money rides on each wagon. Like a player would, the bot evens out the money between wagons parked in the same town
  // before one of them sets off, so no wagon sits broke next to a rich one.
  function shareMoney(w) {
    const here = purse.TUNING.requireTogether ? state.wagons.filter((x) => x.location === w.location && !x.trip) : state.wagons;
    if (here.length < 2) return;
    for (const x of here) if (x !== w) purse.transfer(state, x.uid, w.uid, purse.cashOf(x));
    const share = Math.floor(purse.cashOf(w) / here.length);
    for (const x of here) if (x !== w && share > 0) purse.transfer(state, w.uid, x.uid, share);
  }

  // ---------- trip maths (same formula as travel.startTrip) ----------
  // the shortest road open this year, its stretches at their own speeds (Infinity: no road)
  const tripH = (w, toId) => travel.hoursBetween(state, w.uid, w.location, toId);

  // ---------- market planning ----------
  // Best cargo to load at A for a sale at D: greedy by margin per pound.
  function bestFill(type, A, D, capLbs, cash, reserveUnits = null, capVol = Infinity, hat = null) {
    loadPrices();
    const buy = priceCache.buy.get(A), sell = priceCache.sell.get(D);
    const items = [];
    for (let i = 0; i < data.goods.length; i++) {
      const g = data.goods[i];
      if (!haul.canBuy(type, g.id)) continue;
      const stock = stockOf(A, g.id) - (reserveUnits?.[g.id] || 0);
      const pay = buy[i] * (1 - hats.edge(hat, g.id)), margin = sell[i] * (1 + hatHope(g.id)) - pay;
      if (margin > 0 && stock >= 1) items.push({ g, i, margin, stock, buy: pay, density: margin / Math.max(g.weight, (g.volume || 0) * 12) }); // 12 lb per cu ft: a wagon's own density
    }
    items.sort((a, b) => b.density - a.density);
    let cap = capLbs, vol = capVol, cashLeft = cash, profit = 0, cost = 0, lbsLoaded = 0;
    const load = [];
    for (const it of items) {
      const byVol = it.g.volume > 0 && Number.isFinite(vol) ? Math.floor(vol / it.g.volume) : Infinity;
      const units = Math.min(it.stock, Math.floor(cap / it.g.weight), byVol, Math.floor(cashLeft / it.buy));
      if (units < 1) continue;
      load.push({ gid: it.g.id, qty: units });
      cap -= units * it.g.weight; vol -= units * (it.g.volume || 0); lbsLoaded += units * it.g.weight; cashLeft -= units * it.buy; profit += units * it.margin; cost += units * it.buy;
    }
    return { profit, cost, load, lbs: lbsLoaded };
  }

  function planRoute(w) {
    loadPrices();
    const A = w.location;
    const def = wagonDefs.get(w.type_id);
    const cap = def.capacity - cargoWeight(w);
    const capVol = Number.isFinite(def.volume) ? def.volume - economy.cargoLoad(w).volume : Infinity;
    const maxH = 20 * MIN;
    const towns = activeNow();
    // hours of loading here and unloading there: the crew's pace, or the dock's if that is slower
    // loading: the crew's hours for a load this heavy (loading.js), or none if the bot pays or packs
    const loadH = (lbs, townId) => (load === 'wait' ? loading.TUNING.slow * Math.max(def.load_hours * Math.min(1, lbs / def.capacity), lbs / Math.max(1, world.dockRate(state, townId))) : 0);
    const handle = (lbs, townId) => lbs / Math.max(1, Math.min(def.load_rate || 800, world.dockRate(state, townId)));
    let best = null;
    const dests = towns.filter((d) => d.id !== A).map((d) => ({ d, ms: tripH(w, d.id) })).filter((x) => x.ms <= maxH);

    const cands = []; // direct options; only the most promising few get the (expensive) follow-up look
    const consider = (D, ms, direct) => cands.push({ D, ms, direct, score: (direct.profit + (direct.reward || 0) - (direct.contractCost || 0)) / (ms + 4) });
    const evaluate = (D, ms, direct) => {
      const afterCash = purse.cashOf(w) - direct.cost + direct.profit + (direct.reward || 0);
      // one step of lookahead: the best follow-up trip from D with the cash we expect to have
      let follow = { profit: 0, ms: 0 };
      for (const e of towns) {
        if (e.id === D.id) continue;
        const m2 = travel.hoursBetween(state, w.uid, D.id, e.id);
        if (!Number.isFinite(m2)) continue;
        if (m2 > maxH) continue;
        const f = bestFill(w.type_id, D.id, e.id, def.capacity, afterCash, null, def.volume);
        const m2h = m2 + loadH(f.lbs, D.id) + handle(f.lbs, e.id);
        if (f.profit / (m2h + 4) > follow.profit / (follow.ms + 4)) follow = { profit: f.profit, ms: m2h };
      }
      for (const c of wantedAt(D.id)) { // or a notice the paper says hangs there
        if (!haul.canTake(w.type_id, c.goodId, c.qty) || state.contracts.active.length >= 5 || c.until_h <= t + ms) continue;
        const m2 = travel.hoursBetween(state, w.uid, D.id, c.toId), g = goodsById.get(c.goodId), cost = priceCache.buy.get(D.id)[goodIdx.get(c.goodId)] * c.qty;
        if (!(m2 <= maxH) || m2 > c.deadlineDays * HOURS_PER_DAY * 0.85 || cost > afterCash) continue;
        const m2h = m2 + loadH(c.qty * g.weight, D.id), profit = c.reward - cost;
        if (profit / (m2h + 4) > follow.profit / (follow.ms + 4)) follow = { profit, ms: m2h };
      }
      const total = direct.profit + (direct.reward || 0) - (direct.contractCost || 0) + 0.8 * follow.profit;
      const rate = total / (ms + loadH(direct.lbs || 0, A) + handle(direct.lbs || 0, D.id) + 0.8 * follow.ms + 4);
      if (!best || rate > best.rate) best = { rate, D, ms, direct };
    };

    const flush = () => { cands.sort((a, b) => b.score - a.score); for (const [i, c] of cands.entries()) if (i < 8 || wantedAt(c.D.id).length) evaluate(c.D, c.ms, c.direct); };
    for (const { d, ms } of dests) {
      const f = bestFill(w.type_id, A, d.id, cap, purse.cashOf(w), null, capVol, w.hat);
      if (f.profit > 0 || wantedAt(d.id).length) consider(d, ms, f);
    }

    // contracts: buy the contract good here, deliver it there, fill the rest of the wagon with trade goods
    const view = contracts.view(state, t, A);
    if (view.active.length < 5) {
      for (const c of view.available) {
        if (c.locked) continue;
        const raw = state.contracts.available.find((x) => x.id === c.id);
        const g = goodsById.get(raw.goodId);
        if (!haul.canTake(w.type_id, raw.goodId, raw.qty)) continue; // it asks for a bigger wagon
        const need = raw.qty * g.weight;
        if (need > cap || stockOf(A, raw.goodId) < raw.qty) continue;
        const unit = priceCache.buy.get(A)[goodIdx.get(raw.goodId)];
        const cCost = unit * raw.qty;
        if (cCost > purse.cashOf(w)) continue;
        const toTown = towns.find((x) => x.id === raw.toId);
        if (!toTown || raw.toId === A) continue;
        const ms = tripH(w, raw.toId);
        const deadlineH = raw.deadlineDays != null ? raw.deadlineDays * HOURS_PER_DAY : Infinity;
        if (ms > deadlineH * 0.85 || ms > maxH) continue;
        const fill = bestFill(w.type_id, A, raw.toId, cap - need, purse.cashOf(w) - cCost, { [raw.goodId]: raw.qty }, capVol - raw.qty * (g.volume || 0), w.hat);
        consider(toTown, ms, { profit: fill.profit, cost: fill.cost + cCost, load: fill.load, reward: raw.reward, contractCost: cCost, contractId: raw.id, contractGood: { gid: raw.goodId, qty: raw.qty } });
      }
    }
    flush();
    return best;
  }

  // ---------- actions at a town ----------
  // Buying and selling are timed jobs now. The bot queues them and waits, like a player watching the progress bars.
  const botState = new Map(); // uid -> {phase, since, plan}
  // Orders go through the game's own rule: small deals are instant, big ones take dock time (the bot never hires hands).
  // What a job has moved is counted when it ends (its money includes the part done at once).
  const place = (w, order) => {
    const r = sim.placeOrder(state, w.uid, order);
    if (r.ok && !r.job && r.instant.units > 0) { if (order.kind === 'sell') C.sold += r.instant.money; else C.bought += r.instant.money; }
    return r;
  };
  const orderSell = (w, dump) => {
    let any = false;
    for (const [gid, qty] of Object.entries({ ...w.cargo })) {
      const paid = Number(w.cost && w.cost[gid]) || 0;
      // a sensible dealer does not take a loss on the sale if it can wait; after one stuck attempt it takes what it can get
      const limit = dump ? 1 : Math.max(1, Math.floor(paid * 0.95));
      if (place(w, { kind: 'sell', good: gid, qty, limit }).ok) any = true;
    }
    return any;
  };
    const abandonJobs = (w) => { // give up on jobs that are stuck; count what they did
    for (const j of w.jobs || []) { if (j.kind === 'sell') C.sold += j.money; else C.bought += j.money; }
    sim.cancelOrder(state, w.uid, null);
  };

  function deliverContracts(w) {
    for (const c of [...state.contracts.active]) {
      if (c.toId !== w.location) continue;
      const r = contracts.deliver(state, w.uid, c.id, t);
      if (r.ok) {
        C.contractIncome += r.reward; C.contractsDone++;
        if (c.ev) { C.newsJobs++; C.newsPay += r.reward; }
        awards.forDelivery(state, r.reward);
        mark('first_contract');
      }
    }
  }

  function maintain(w) {
    // repair
    const q = repair.quote(state, w.uid);
    if (q && !q.full) {
      const mustFix = !q.canTravel;
      if ((mustFix || q.hp < q.max * 0.5) && purse.cashOf(w) >= q.cost * (mustFix ? 1 : 4)) {
        const r = repair.repair(state, w.uid);
        if (r.ok) C.repairSpend += r.cost;
      }
    }
    // guards
    if (strat.hireGuards) {
      for (let i = 0; i < 6; i++) {
        const gq = guards.quote(state, w.uid);
        if (!gq || !gq.canHire || purse.cashOf(w) < gq.cost * 3 + 200) break;
        const r = guards.hire(state, w.uid);
        if (r.ok) { C.guardSpend += r.cost; C.guardsHired++; }
      }
    }
    // wagons: add the most expensive type we do not own yet, while cash stays comfortable
    if (state.wagons.length < strat.maxWagons) {
      const owned = new Set(state.wagons.map((x) => x.type_id));
      const options = data.wagons
        .filter((d) => !owned.has(d.id) && d.cost <= purse.cashOf(w) * 0.6)
        .sort((a, b) => b.cost - a.cost);
      if (options.length) {
        const d = options[0];
        const bought = fleet.buy(state, w.uid, d.id);
        if (bought.ok) {
          C.wagonSpend += d.cost;
          mark(`buy_${d.id}`);
          shareMoney(w); // the new wagon starts with nothing: split what is left
        }
      }
    }
  }

  // Serve a parked wagon: unload and sell, then (when that is done) plan, load, and go.
  function serve(w) {
    const b = botState.get(w.uid) || { phase: 'arrive', since: t };
    botState.set(w.uid, b);
    if (jobs.busy(w)) { // work in progress: wait, but not forever on a stuck job
      const stuck = w.jobs[0].status !== 'working' && w.jobs[0].status !== 'queued';
      if (stuck && t - b.since > 12) { abandonJobs(w); if (b.phase === 'selling') b.dump = true; } else return 'work';
    }
    if (b.phase === 'arrive') {
      if (craft) { const r = crafts.sell(state, w.uid, state.clock.hour); if (r.ok) { C.craftMoney += r.money; awards.forSale(state, r.money); } crafts.choose(state, w.uid, CRAFT); }
      const s = loading.sellSundries(state, w.uid); if (s.ok) C.sundries += s.money;
      shareMoney(w);
      deliverContracts(w);
      b.phase = 'selling'; b.since = t; loadPrices();
      putOn(w, Object.entries(w.cargo || {}).map(([g, q]) => [g, q * priceCache.sell.get(w.location)[goodIdx.get(g)]]));
      if (orderSell(w, b.dump)) { b.dump = false; return 'work'; }
    }
    if (b.phase === 'selling') {
      if (b.dump && Object.keys(w.cargo || {}).length && !b.dumped) { b.dumped = true; if (orderSell(w, true)) { b.since = t; return 'work'; } }
      b.dumped = false;
      shareMoney(w); // what the wagons just earned is split too, before the next load is bought
      maintain(w);
      const q = repair.quote(state, w.uid);
      if (q && !q.canTravel) { w.idleUntil = t + MIN; return 'wait'; } // too damaged: heal for free
      for (let q; strat.rounds && (q = rumors.round(state, w.location, t)).left > 0 && q.cost <= purse.cashOf(w) * strat.rounds;) { if (!sim.buyRound(state, w.uid).ok) break; C.rounds++; }
      if (strat.hats !== false) for (const h of [...hats.all()].sort((x, y) => x.price - y.price)) if (h.pct && !(state.hats || []).includes(h.id) && h.price <= purse.cashOf(w) * 0.1 && hats.buy(state, w.uid, h.id).ok) { C.hatSpend += h.price; mark('hat_' + h.id); }
      if (strat.clothes) { // one outfit, worn all the time: what is it worth?
        const c = clothes.def(strat.clothes);
        if (!(state.clothes || []).includes(c.id) && c.price <= purse.cashOf(w) * 0.2 && clothes.buy(state, w.uid, c.id).ok) mark('clothes');
        clothes.wear(state, w.uid, c.id);
      }
      const plan = planRoute(w);
      if (!plan) { w.idleUntil = t + MIN; return 'idle'; }
      if (plan.direct.contractId) {
        const a = contracts.accept(state, plan.direct.contractId, t);
        if (!a.ok) { w.idleUntil = t + MIN; return 'idle'; }
        place(w, { kind: 'buy', good: plan.direct.contractGood.gid, qty: plan.direct.contractGood.qty, limit: 0 });
      }
      if (!w.hatSet) putOn(w, plan.direct.load.map((it) => [it.gid, it.qty * priceCache.buy.get(w.location)[goodIdx.get(it.gid)]])); // sold nothing here: dress for buying
      for (const it of plan.direct.load) {
        const dest = priceCache.sell.get(plan.D.id)[goodIdx.get(it.gid)]; // stop buying once the price eats the margin
        place(w, { kind: 'buy', good: it.gid, qty: it.qty, limit: Math.max(1, Math.floor(dest * strat.minMarginRatio)) });
      }
      b.phase = 'buying'; b.since = t; b.plan = plan;
      if (jobs.busy(w)) return 'work';
    }
    // loaded (or nothing worth loading): go
    const plan = b.plan; b.plan = null; b.phase = 'arrive'; b.since = t;
    if (!plan) { w.idleUntil = t + MIN; return 'idle'; }
    const from = w.location;
    if (trace) trace(`t+${round((t - T0) / MIN, 1)}min ${w.uid} ${from} -> ${plan.D.id} load ${JSON.stringify(plan.direct.load)} plannedProfit ${round(plan.direct.profit)} cash ${purse.cashOf(w)}`);
    const lq = loading.quote(state, w.uid);
    let r = sim.depart(state, w.uid, plan.D.id, 'shortest', load === 'pack' ? 'packed' : load); // loads it, then rolls road events and queues them and the arrival
    if (!r.ok && load === 'hands') r = sim.depart(state, w.uid, plan.D.id); // cannot pay: the crew does it
    if (r.ok && lq.needed) { C.loads++; C.loadH += r.loading ? lq.hours : 0; C.loadValue += lq.value; C.loadBundles += lq.bundles; C.handsSpend += r.fee || 0; }
    if (!r.ok) { w.idleUntil = t + MIN; return 'idle'; }
    C.trips++; C.miles += r.miles || sim.quoteTrip(state, w.uid, plan.D.id).distanceMiles || 0;
    const key = [from, plan.D.id].sort().join('~');
    const rp = routePairs.get(key) || { n: 0, profit: 0 };
    rp.n++; rp.profit += plan.direct.profit; routePairs.set(key, rp);
    w.idleUntil = 0;
    return 'go';
  }

  // ---------- combat ----------
  function estimateWin(uid, strength) {
    let wins = 0;
    const N = 60;
    for (let i = 0; i < N; i++) {
      let c = combat.startCombat(state, uid, strength, estRng), n = 0;
      while (c.status === 'active' && n++ < 60) c = combat.playerAction(c, 'shoot', estRng);
      if (c.status === 'won') wins++;
    }
    return wins / N;
  }

  function fight(w, strength) {
    C.fights++;
    let c = combat.startCombat(state, w.uid, strength, rng);
    const val = cargoValue(w);
    const p = estimateWin(w.uid, strength);
    const lossFrac = Math.min(0.85, 0.35 + 0.08 * strength);
    const expLoss = (1 - p) * (lossFrac * val + 120);
    let mode = 'fight';
    const wc = purse.cashOf(w);
    if (strat.combat === 'pay') mode = wc >= c.payoffCost ? 'pay' : 'flee';
    else if (strat.combat === 'smart') mode = (c.payoffCost < expLoss && wc >= c.payoffCost) ? 'pay' : p < 0.25 ? 'flee' : 'fight';
    let fleeTries = 0, n = 0;
    while (c.status === 'active' && n++ < 80) {
      let a;
      if (mode === 'pay') a = 'payoff';
      else if (mode === 'flee' && fleeTries < 3) { a = 'flee'; fleeTries++; }
      else a = 'shoot';
      c = combat.playerAction(c, a, rng);
    }
    const res = combat.resolve(state, w.uid, c);
    awards.forCombat(state, c.status, c.outlawStrength);
    if (c.status === 'won') { C.won++; C.lootCash += res.lootCash; }
    else if (c.status === 'paid') { C.paid++; C.payoffSpend += res.paid; }
    else if (c.status === 'fled') C.fled++;
    else C.lost++;
    if (res.cargoLost) {
      for (const [gid, q] of Object.entries(res.cargoLost)) C.cargoLostValue += q * (goodsById.get(gid)?.base_price || 0);
    }
  }

  // ---------- engine glue: the world runs through sim.advance, the bot only reacts to notices ----------
  const pendingFights = [];
  function onNotice(n) {
    if (n.type === 'event') { C.events++; C.weatherEvents++; }
    else if (n.type === 'combat') { C.weatherEvents--; pendingFights.push({ uid: n.uid, strength: n.strength }); }
    else if (n.type === 'mishap') { if (!n.foiled) { C.mishaps++; C.mishapUnits += Object.values(n.lost || {}).reduce((a, b) => a + b, 0); } }
    else if (n.type === 'encounter') C.meetings++;
    else if (n.type === 'crafted') { C.pieces += n.made.length; C.rarePieces += n.made.filter((p) => p.rare).length; }
    else if (n.type === 'desertion') C.desertions += n.count;
    else if (n.type === 'job_done') { if (n.kind === 'sell') C.sold += n.money; else C.bought += n.money; }
  }

  function runWorld() {
    for (;;) {
      const r = sim.advance(state, t);
      r.notices.forEach(onNotice);
      while (pendingFights.length) {
        const f = pendingFights.shift();
        const w = state.wagons.find((x) => x.uid === f.uid);
        if (w) fight(w, f.strength);
      }
      if (!r.stopped) break; // a fight halted the clock; carry on to the target hour
    }
  }

  const LEARNS = [['animal_handling', 'bargaining'], ['trailcraft', 'marksmanship']]; // the trades first, and the lower of the two
  // craft: learns one as soon as it can, then gives every other point to its branches, and works at it on every wagon
  const CRAFT = typeof craft === 'string' ? craft : 'carving'; // --craft, or --craft=songs
  function learnCraft() {
    if (!crafts.isOpen(state)) return;
    if (!crafts.learned(state, CRAFT)) crafts.learn(state, CRAFT);
    else if (progression.points(state).spent % 2) for (const b of ['art', 'hands', 'finds']) if (crafts.learn(state, CRAFT, b).ok) break;
  }
  function spendPoints() {
    if (craft) learnCraft();
    while (progression.points(state).left > 0) {
      const next = LEARNS.flatMap((two) => [...two].sort((a, b) => progression.rank(state, a) - progression.rank(state, b))).find((id) => progression.rank(state, id) < 10);
      if (!next || !progression.spend(state, next).ok) return;
    }
  }

  function engineStep() {
    runWorld();
    spendPoints();
    for (const w of state.wagons) {
      if (!w.location || w.trip || w.loading) continue;
      if (strat.session && !inSession(t)) continue;
      if (w.idleUntil && t < w.idleUntil) continue;
      const res = serve(w);
      if (res === 'idle' || res === 'wait') {
        const cheapest = 2;
        if (purse.cashOf(w) < cheapest && Object.keys(w.cargo || {}).length === 0) C.softlockH += MIN;
      }
    }
  }

  // ---------- sessions (casual play): the bot only checks in now and then ----------
  const inSession = (at) => {
    if (!strat.session) return true;
    const { everyH, lengthH } = strat.session;
    return (at - T0) % everyH < lengthH;
  };
  const nextSessionStart = (at) => {
    const { everyH } = strat.session;
    return T0 + Math.floor((at - T0) / everyH + 1) * everyH;
  };

  // ---------- main loop ----------
  sim.start(state);
  let nextCheckpoint = T0 + checkpointMin * MIN;
  const record = () => {
    const n = netWorth();
    const hrs = (t - T0) / HOUR;
    const lvl = (id) => progression.rank(state, id);
    checkpoints.push({
      h: round(hrs, 2), cash: purse.totalCash(state), net: n, level: state.level,
      tc: lvl('trailcraft'), ms: lvl('marksmanship'), bg: lvl('bargaining'), ah: lvl('animal_handling'),
      wagons: state.wagons.length, guards: state.wagons.reduce((s, w) => s + (w.guards || 0), 0),
      trips: C.trips, fights: C.fights, netPerHour: lastNet === null ? null : round((n - lastNet.n) / Math.max(0.01, hrs - lastNet.h)),
    });
    lastNet = { n, h: hrs };
  };
  record();

  let guardSteps = 0;
  while (t < endH && guardSteps++ < 2_000_000) {
    // next moment the bot might want to act: a wagon arriving, a parked wagon retrying, a session starting
    let next = endH;
    for (const w of state.wagons) {
      if (w.trip) next = Math.min(next, w.trip.eta_h);
      else if (w.loading) next = Math.min(next, w.loading.until);
      else next = Math.min(next, jobs.busy(w) ? t + 1 : (w.idleUntil && w.idleUntil > t ? w.idleUntil : t + 1));
    }
    for (const q of state.queue) { if (q.type === 'trip_event') { next = Math.min(next, q.at); break; } }
    if (strat.session && !inSession(t)) next = Math.max(nextSessionStart(t), t + 1);
    next = Math.max(next, t + 1);
    if (next >= nextCheckpoint) next = Math.min(next, nextCheckpoint);

    // idle accounting: wagons parked while the clock moves
    const dt = next - t;
    for (const w of state.wagons) if (!w.trip && !w.loading && !jobs.busy(w)) C.idleH += dt;

    t = Math.min(next, endH);
    engineStep();
    if (t >= nextCheckpoint) { record(); nextCheckpoint += checkpointMin * MIN; }

    // level milestones
    for (const L of [2, 3, 5, 7, 10, 15]) if ((state.level || 1) >= L) mark(`level_${L}`);
    if (state.wagons.length >= 2) mark('second_wagon');
    if (purse.totalCash(state) >= 5000) mark('cash_5k');
    if (purse.totalCash(state) >= 25000) mark('cash_25k');
    if (netWorth() >= 100000) mark('net_100k');
  }
  record();

  const top = [...routePairs.entries()].sort((a, b) => b[1].profit - a[1].profit).slice(0, 5)
    .map(([k, v]) => ({ route: k, trips: v.n, planned_profit_per_trip: round(v.profit / v.n) }));
  const report = {
    strategy: name, seed, hours, final: checkpoints.at(-1), milestones, counters: C, topRoutes: top,
    skills: { ...state.ranks },
    wagons: state.wagons.map((w) => ({ type: w.type_id, guards: w.guards, hp: round(w.hp) })),
    checkpoints,
    invariants: {
      cashOk: state.wagons.every((w) => Number.isFinite(w.cash) && w.cash >= 0),
      hpOk: state.wagons.every((w) => w.hp >= 0 && w.hp <= (wagonDefs.get(w.type_id).durability + 1e-6)),
      finite: JSON.stringify(state).indexOf('NaN') === -1,
    },
  };
  Object.defineProperty(report, 'state', { value: state, enumerable: false }); // for debugging in scripts
  return report;
}

// ---------- aggregation and printing ----------
export function aggregate(reports) {
  const first = reports[0];
  const cp = (hAt) => reports.map((r) => r.checkpoints.reduce((best, c) => (Math.abs(c.h - hAt) < Math.abs(best.h - hAt) ? c : best)));
  const hoursList = [1, 2, 4, 8, 12, 24, 48, 72].filter((h) => h <= first.hours);
  const rows = hoursList.map((h) => {
    const cs = cp(h);
    return { h, cash: median(cs.map((c) => c.cash)), net: median(cs.map((c) => c.net)), level: median(cs.map((c) => c.level)),
      wagons: median(cs.map((c) => c.wagons)), guards: median(cs.map((c) => c.guards)),
      tc: median(cs.map((c) => c.tc)), ms: median(cs.map((c) => c.ms)), bg: median(cs.map((c) => c.bg)), ah: median(cs.map((c) => c.ah)),
      trips: median(cs.map((c) => c.trips)) };
  });
  const keys = new Set(reports.flatMap((r) => Object.keys(r.milestones)));
  const milestones = {};
  for (const k of keys) {
    const vals = reports.map((r) => r.milestones[k]).filter((v) => v !== undefined);
    milestones[k] = { reached: `${vals.length}/${reports.length}`, medianHours: vals.length ? median(vals) : null };
  }
  const sum = (f) => median(reports.map(f));
  const counters = Object.fromEntries(Object.keys(first.counters).map((k) => [k, sum((r) => r.counters[k])]));
  return { strategy: first.strategy, seeds: reports.length, hours: first.hours, rows, milestones, counters, topRoutes: first.topRoutes,
    netRange: [Math.min(...reports.map((r) => r.final.net)), Math.max(...reports.map((r) => r.final.net))] };
}

function printAgg(a) {
  const f = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : String(n));
  console.log(`\n=== ${a.strategy}: ${a.seeds} seeds, ${a.hours} h (medians) ===`);
  console.log('  hour   cash    net  level wagons guards pioner sharp shrw vaquer  trips');
  for (const r of a.rows) {
    console.log(`  ${String(r.h).padStart(4)} ${f(r.cash).padStart(6)} ${f(r.net).padStart(6)} ${String(r.level).padStart(5)} ${String(r.wagons).padStart(6)} ${String(r.guards).padStart(6)} ${String(r.tc).padStart(6)} ${String(r.ms).padStart(5)} ${String(r.bg).padStart(4)} ${String(r.ah).padStart(6)} ${String(r.trips).padStart(6)}`);
  }
  console.log('  milestones (median hours):', Object.entries(a.milestones).sort((x, y) => (x[1].medianHours ?? 1e9) - (y[1].medianHours ?? 1e9)).map(([k, v]) => `${k} ${v.medianHours ?? 'never'}${v.reached.startsWith(`${a.seeds}/`) ? '' : ` (${v.reached})`}`).join(', '));
  const c = a.counters;
  console.log(`  trips ${c.trips}, miles ${f(c.miles)}, trade sold ${f(c.sold)} (bought ${f(c.bought)}), contracts ${c.contractsDone} for ${f(c.contractIncome)}`);
  console.log(`  fights ${c.fights}: won ${c.won}, paid ${c.paid} (${f(c.payoffSpend)}), fled ${c.fled}, lost ${c.lost}; loot ${f(c.lootCash)}, cargo lost ${f(c.cargoLostValue)}`);
  console.log(`  spent: wagons ${f(c.wagonSpend)}, guards ${f(c.guardSpend)} (${c.guardsHired} hired, ${c.desertions} deserted), repairs ${f(c.repairSpend)}; softlock minutes ${round(c.softlockH / MIN)}`);
  console.log(`  final net worth range across seeds: ${f(a.netRange[0])} to ${f(a.netRange[1])}`);
}

function main() {
  const args = process.argv.slice(2);
  const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
  const hours = Number(opt('hours', 12));
  const seeds = Number(opt('seeds', 5));
  const from = Number(opt('from', 1));
  const which = opt('strategy', 'all');
  const names = which === 'all' ? ['trader', 'cautious', 'fighter'] : which.split(',');
  const json = args.includes('--json');
  const data = loadData();
  // --no-crossings: a baseline without fords and ferries (the same engine; their data is emptied)
  if (args.includes('--no-crossings') && data.road_attrs) data.road_attrs = { ...data.road_attrs, fords: {}, ferries: [] };
  initEngine(data);
  const tune = opt('tune', null);
  if (tune) {
    const t = JSON.parse(tune);
    for (const [k, v] of Object.entries(t.economy || {})) economy.TUNING[k] = v;
    for (const [k, v] of Object.entries(t.awards || {})) awards.RATES[k] = v;
  }
  const out = [];
  for (const name of names) {
    const reports = [];
    for (let s = from; s < from + seeds; s++) reports.push(simulate({ data, seed: s * 101, hours, strategy: name, load: opt('load', 'wait'), craft: (args.find((a) => a.startsWith('--craft=')) || '').slice(8) || args.includes('--craft') }));
    const agg = aggregate(reports);
    out.push(agg);
    if (!json) printAgg(agg);
    const bad = reports.filter((r) => !r.invariants.cashOk || !r.invariants.hpOk);
    if (bad.length) console.log(`  INVARIANT FAILURES in seeds ${bad.map((r) => r.seed).join(', ')}`);
  }
  if (json) console.log(JSON.stringify(out, null, 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
