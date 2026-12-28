// The letter from the family, settling for good, and the safe at home (src/home.js, data/home.json).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as stateMod from '../src/state.js';
import * as economy from '../src/economy.js';
import * as travel from '../src/travel.js';
import * as events from '../src/events.js';
import * as progression from '../src/progression.js';
import * as contracts from '../src/contracts.js';
import * as repair from '../src/repair.js';
import * as status from '../src/status.js';
import * as guards from '../src/guards.js';
import * as mishaps from '../src/mishaps.js';
import * as sim from '../src/sim.js';
import * as world from '../src/world.js';
import * as jobs from '../src/jobs.js';
import * as upkeep from '../src/upkeep.js';
import * as home from '../src/home.js';
import * as purse from '../src/purse.js';
import * as press from '../src/press.js';
import * as transfer from '../src/transfer.js';
import { hourOf } from '../src/clock.js';
import { streetLayers } from '../src/ui/fmt.js';
import { road } from '../src/ui/home_ui.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps', 'home']) data[n] = load(n);
for (const m of [stateMod, economy, travel, events, progression, contracts, repair, status, guards, mishaps, sim, world, jobs, upkeep, home]) m.init(data);
const LETTER = hourOf(1860, 7, 1), APRIL = hourOf(1860, 4, 1), copy = (x) => JSON.parse(JSON.stringify(x));
const fresh = () => { const s = stateMod.newGame(3); sim.start(s); return s; };
const [shop, flat, farm, bar, barn, mansion, ...gifts] = data.home.steps;
const priceTo = (step) => data.home.steps.slice(0, data.home.steps.indexOf(step) + 1).reduce((n, s) => n + s.price, 0);
const wagon2 = (over = {}) => ({ uid: 'w2', type_id: 'buckboard', hp: 100, guards: 0, cargo: {}, cash: 0, location: 'denver', trip: null, ...over });
const ready = (cash) => { const s = fresh(); s.wagons[0].cash = cash; home.mail(s, LETTER); return s; };

// ---- the letter comes once, on 1 July 1860 (six months in; the owner, 28 Dec 2026), and it opens settling ----
{
  const s = fresh(), w = s.wagons[0];
  w.cash = 20000;
  const before = sim.advance(s, LETTER - 1).notices;
  assert.equal(before.some((n) => n.type === 'letter'), false);
  assert.equal(home.canSettle(s), false);
  assert.equal(home.build(s, w.uid, s.clock.hour).error, 'NOT_YET', 'no settling before the letter');
  const got = sim.advance(s, LETTER + 24 * 5).notices.filter((n) => n.type === 'letter');
  assert.deepEqual(got.map((n) => [n.id, n.town]), [['sister_settle', 'denver']], 'one letter, once');
  assert.equal(s.letters[0].h, LETTER);
  assert.equal(home.canSettle(s), true);
  assert.match(home.letters(s)[0].text.join(' '), /immediately/);
}

// ---- it waits for a wagon to be in a town ----
{
  const s = fresh(); s.wagons[0].location = null; s.wagons[0].trip = { from: 'denver', to: 'pueblo' };
  assert.deepEqual(home.mail(s, LETTER), []);
  s.wagons[0].trip = null; s.wagons[0].location = 'pueblo';
  assert.equal(home.mail(s, LETTER + 30)[0].town, 'pueblo');
  // and is handed over on arrival, without waiting for midnight
  const t = fresh(), w = t.wagons[0];
  sim.advance(t, LETTER - 1);
  assert.ok(sim.startTrip(t, w.uid, 'pueblo').ok);
  const out = sim.advance(t, w.trip.eta_h + 24 * 30, { stopOnArrival: true });
  assert.deepEqual(out.notices.filter((n) => n.type === 'letter').map((n) => n.town), ['pueblo'], 'the midnight on the road brought nothing');
}

// ---- settling: in any town, with the wagon that is there, for good ----
{
  const s = ready(shop.price - 1), w = s.wagons[0];
  assert.equal(home.build(s, w.uid, APRIL).error, 'INSUFFICIENT_CASH');
  assert.deepEqual([s.homes, w.cash], [[], shop.price - 1], 'a failed build changes nothing');
  w.cash = 10000; w.location = 'santa_fe';
  const r = home.build(s, w.uid, APRIL + 5);
  assert.equal(r.ok, true); assert.equal(r.town, 'santa_fe');
  assert.deepEqual(s.homes, [{ town: 'santa_fe', built: ['shop'], made: { shop: APRIL + 5 }, since_h: APRIL + 5, safe: 0, crop: {}, last: null, store: {} }]);
  assert.equal(w.cash, 10000 - shop.price);
  w.location = 'denver';
  assert.equal(home.quote(s, w.uid).town, 'santa_fe');
  assert.equal(home.build(s, w.uid, APRIL + 6).error, 'NOT_AT_HOME', 'the next step is built at home, nowhere else');
  assert.equal(home.useSafe(s, w.uid, 100).error, 'NO_SAFE', 'the shop has no safe');
  w.location = 'santa_fe';
  assert.equal(home.build(s, w.uid, APRIL + 6).step.id, 'apartment');
  assert.equal(w.cash, 10000 - shop.price - flat.price);
  w.cash = priceTo(gifts[3]) - priceTo(flat);
  assert.equal(home.build(s, w.uid, APRIL + 7).step.id, 'homestead');
  assert.equal(home.build(s, w.uid, APRIL + 8).step.id, 'saloon');
  assert.equal(home.build(s, w.uid, APRIL + 8).step.id, 'warehouse');
  assert.equal(home.build(s, w.uid, APRIL + 8).step.id, 'mansion');
  for (const id of ['school', 'bank', 'theatre', 'opera_house']) assert.equal(home.build(s, w.uid, APRIL + 8).step.id, id);
  assert.equal(w.cash, 0);
  assert.equal(home.nextStep(s), null);
  assert.equal(home.build(s, w.uid, APRIL + 9).error, 'ALL_BUILT');
}

// ---- the road on the Home page: built steps ticked, the next one with its price, the later ones only a hint ----
{
  const s = ready(shop.price + 100), w = s.wagons[0];
  const look = () => {
    const h = home.homeOf(s), html = road({ home: h, steps: home.steps(), standing: home.standing(h, APRIL), next: home.nextStep(s), quote: home.quote(s, w.uid) });
    const rows = html.split('<li ').slice(1);
    assert.equal(rows.length, data.home.steps.length);
    return rows.map((r, i) => ({ kind: r.match(/^class="(\w+)"/)[1], price: r.includes('$'), told: r.includes(data.home.steps[i].text), hint: r.includes(data.home.steps[i].hint), off: /data-build disabled/.test(r), html: r }));
  };
  const later = { price: false, told: false, hint: true, off: false };
  const plain = (rows) => rows.map(({ html, ...r }) => r);
  assert.deepEqual(plain(look()), [{ kind: 'next', price: true, told: true, hint: false, off: false }, ...Array(9).fill({ kind: 'later', ...later })], 'before settling');
  home.build(s, w.uid, APRIL);
  assert.deepEqual(plain(look()).slice(0, 3), [{ kind: 'built', ...later }, { kind: 'next', price: true, told: true, hint: false, off: true }, { kind: 'later', ...later }], 'the next step opens; it cannot be paid yet');
  w.cash = 1e6;
  while (home.build(s, w.uid, APRIL).ok);
  assert.ok(look().every((r) => r.kind === 'built' && !r.price));
  assert.ok(look()[5].html.includes('Mansion, foundations laid'), 'the mansion says how far it is');
}

// ---- the safe is a bank: one wagon leaves money, another takes it out, and they never meet ----
{
  const s = ready(60000), [a] = s.wagons;
  home.build(s, a.uid, APRIL); home.build(s, a.uid, APRIL);
  const all = purse.totalCash(s);
  assert.deepEqual(home.useSafe(s, a.uid, 40000), { ok: true, moved: 40000 });
  assert.equal(s.homes[0].safe, 40000);
  assert.equal(purse.totalCash(s), all, 'money in the safe is still yours');
  a.location = null; a.trip = { from: 'denver', to: 'pueblo', depart_h: 0, eta_h: 9 };
  assert.equal(home.useSafe(s, a.uid, -10).error, 'NOT_AT_HOME', 'not from the road');
  s.wagons.push(wagon2());
  assert.deepEqual(home.useSafe(s, 'w2', -15000), { ok: true, moved: 15000 });
  assert.deepEqual([s.wagons[1].cash, s.homes[0].safe], [15000, 25000]);
  assert.equal(home.useSafe(s, 'w2', -25001).error, 'SAFE_SHORT');
  assert.equal(home.useSafe(s, 'w2', 15001).error, 'INSUFFICIENT_CASH');
  for (const bad of [0, NaN, 'abc']) assert.equal(home.useSafe(s, 'w2', bad).error, 'BAD_AMOUNT');
  assert.equal(home.useSafe(s, 'nope', 5).error, 'WAGON_NOT_FOUND');
  assert.equal(purse.totalCash(s), all, 'nothing is made or lost');
}

// ---- later steps are paid from the safe first, then from the wagon ----
{
  home.init({ home: { ...data.home, steps: [shop, flat, { id: 'extra', name: 'Extra', price: 1000 }] } });
  const s = ready(20000), w = s.wagons[0];
  home.build(s, w.uid, APRIL); home.build(s, w.uid, APRIL);
  home.useSafe(s, w.uid, 600);
  const cash = w.cash;
  assert.equal(home.build(s, w.uid, APRIL).ok, true);
  assert.deepEqual([s.homes[0].safe, w.cash], [0, cash - 400]);
  home.init(data);
}

// ---- saves keep all of it, and old or damaged ones still load ----
{
  const s = ready(60000), w = s.wagons[0];
  home.build(s, w.uid, APRIL); home.build(s, w.uid, APRIL); home.useSafe(s, w.uid, 1234);
  const m = stateMod.migrate(copy(s));
  assert.deepEqual([m.homes, m.letters], [s.homes, s.letters]);
  const back = await transfer.decodeSave(await transfer.encodeSave(s));
  assert.deepEqual(back.state.homes, s.homes, 'save codes too');
  assert.equal(transfer.summarize(s).cash, purse.totalCash(s));
  const old = copy(fresh()); delete old.homes; delete old.letters;
  const o = stateMod.migrate(old);
  assert.deepEqual([o.homes, o.letters], [[], []]);
  sim.start(o); sim.advance(o, LETTER + 48);
  assert.equal(home.canSettle(o), true, 'an old save gets its letter');
  const bad = stateMod.migrate({ ...copy(s), homes: [null, { town: 4 }, { town: 'denver', built: ['shop', 'shop', 7], safe: -5 }], letters: [{}, { id: 'x' }, { id: 'x' }] });
  assert.deepEqual(bad.homes, [{ town: 'denver', built: ['shop'], made: {}, since_h: 0, safe: 0, crop: {}, last: null, store: {} }]);
  assert.deepEqual(bad.letters, [{ id: 'x', h: 0, town: null }]);
  assert.deepEqual(home.letters(bad), [], 'a letter this version does not know is skipped');
}
// ---- the homestead and the saloon settle up on the first of each month ----
{
  const MAY = hourOf(1860, 5, 1), JUNE = hourOf(1860, 6, 1), S = hourOf(1860, 9, 1);
  const s = ready(shop.price + flat.price + farm.price + bar.price), w = s.wagons[0];
  s.wagons.push(wagon2({ type_id: 'farm_wagon' }));
  for (let i = 0; i < 3; i++) assert.equal(home.build(s, w.uid, APRIL).ok, true);
  s.clock.hour = APRIL; s.queue = [{ id: 1, at: APRIL + 24, type: 'day', data: {} }];
  const months = (h) => sim.advance(s, h).notices.filter((n) => n.type === 'home_month');
  assert.deepEqual(months(MAY - 1), [], 'nothing before the month is over');
  assert.equal(home.collect(s, 'w2').error, 'NO_HARVEST');
  let [m] = months(MAY);
  assert.deepEqual([m.crop, m.full, m.takings, s.homes[0].crop], [farm.grows, false, null, farm.grows], 'a whole month');
  assert.equal(s.homes[0].safe, 0);

  // half way through May the saloon opens: it earns for half a month
  home.build(s, w.uid, (MAY + JUNE) / 2);
  [m] = months(JUNE);
  assert.ok(m.money >= 300 * 0.65 && m.money <= 300 * 1.35, `half a month: ${m.money}`);
  assert.equal(m.money, m.takings.reduce((n, t) => n + t.money, 0));
  assert.deepEqual([s.homes[0].safe, s.homes[0].last], [m.money, { h: JUNE, money: m.money }], 'the takings are in the safe');

  // the barn holds three months, and what does not fit is lost
  const later = months(S);
  assert.deepEqual(later.map((x) => x.full), [false, true, true]);
  assert.deepEqual(s.homes[0].crop, Object.fromEntries(Object.entries(farm.grows).map(([g, n]) => [g, n * 3])));

  // a Farm Wagon takes as much as fits, a full wagon nothing, and only at home
  const all = home.cropUnits(s.homes[0]), r = home.collect(s, 'w2'), took = Object.values(r.took).reduce((a, b) => a + b, 0);
  assert.ok(r.ok && r.left > 0 && took + r.left === all, 'nothing is made or lost');
  const load = economy.cargoLoad(s.wagons[1]), lim = economy.wagonLimits(s.wagons[1]);
  assert.ok(load.weight <= lim.weight && load.volume <= lim.volume);
  assert.equal(home.collect(s, 'w2').ok, false); // nothing more fits, or only what is left of a lighter good did
  assert.equal(home.cropUnits(s.homes[0]), r.left);
  w.location = 'pueblo';
  assert.equal(home.collect(s, w.uid).error, 'NOT_AT_HOME');
  // one month is one Farm Wagon load
  s.homes[0].crop = { ...farm.grows }; s.wagons[1].cargo = {};
  assert.equal(home.collect(s, 'w2').left, 0);
  assert.deepEqual([s.wagons[1].cargo, s.homes[0].crop], [farm.grows, {}]);
  assert.equal(s.wagons[1].fresh, undefined, 'nothing to load again when it leaves');

  // saves keep it, and a home from before these steps still works
  s.homes[0].crop = { cornmeal: 5 };
  assert.deepEqual(stateMod.migrate(copy(s)).homes, s.homes);
  const old = copy(s); old.homes = [{ town: 'denver', built: ['shop', 'apartment'], since_h: APRIL, safe: 70000 }];
  const o = stateMod.migrate(old); o.wagons[0].location = 'denver';
  assert.equal(home.build(o, o.wagons[0].uid, o.clock.hour).ok, true);
  sim.advance(o, hourOf(1860, 10, 1));
  assert.ok(o.homes[0].crop.cornmeal >= 17);
}

// ---- a year of the saloon comes to about $600 a month, and the same however time is advanced ----
{
  const run = (step) => {
    const s = ready(priceTo(bar)), w = s.wagons[0];
    while (home.build(s, w.uid, APRIL).ok);
    s.clock.hour = APRIL; s.queue = [{ id: 1, at: APRIL + 24, type: 'day', data: {} }];
    for (let h = APRIL; h < APRIL + 24 * 365;) sim.advance(s, h = Math.min(h + step, APRIL + 24 * 365));
    return s.homes[0].safe;
  };
  const year = run(24 * 365);
  assert.ok(year > 12 * 480 && year < 12 * 720, `a year's takings: ${year}`);
  assert.equal(run(31), year);
}
// ---- the warehouse: goods keep, with the price paid for them, and any wagon at home can use it ----
{
  const s = ready(priceTo(barn)), [a] = s.wagons;
  assert.equal(home.moveGoods(s, a.uid, 'cornmeal', 1).error, 'NO_WAREHOUSE');
  while (home.build(s, a.uid, APRIL).ok);
  assert.equal(home.nextStep(s).id, 'mansion');
  const h = s.homes[0];
  a.cargo = { salt_pork: 12, cornmeal: 3 }; a.cost = { salt_pork: 8 }; a.fresh = { salt_pork: 12 };
  assert.deepEqual(home.moveGoods(s, a.uid, 'salt_pork', 5), { ok: true, moved: 5 });
  assert.deepEqual([h.store, a.cargo.salt_pork, a.fresh], [{ salt_pork: { n: 5, cost: 8 } }, 7, { salt_pork: 7 }]);
  assert.equal(home.moveGoods(s, a.uid, 'salt_pork', Infinity).moved, 7, 'all the rest');
  assert.deepEqual([a.cargo, a.cost, a.fresh], [{ cornmeal: 3 }, {}, undefined]);
  assert.equal(home.moveGoods(s, a.uid, 'salt_pork', 1).error, 'INSUFFICIENT_CARGO');
  // goods waiting for a buyer stay on the wagon
  a.jobs = [{ id: 1, kind: 'sell', good: 'cornmeal', qty: 2 }];
  assert.equal(home.moveGoods(s, a.uid, 'cornmeal', Infinity).moved, 1);
  delete a.jobs;
  // four months on nothing has spoiled, while a load on a wagon has
  s.wagons.push(wagon2({ type_id: 'farm_wagon', cargo: { cornmeal: 12 }, cost: { cornmeal: 4 } }));
  s.clock.hour = APRIL; s.queue = [{ id: 1, at: APRIL + 24, type: 'day', data: {} }];
  sim.advance(s, APRIL + 24 * 120);
  assert.deepEqual(h.store, { salt_pork: { n: 12, cost: 8 }, cornmeal: { n: 1, cost: 0 } });
  const b = s.wagons[1];
  assert.ok((b.cargo.cornmeal || 0) < 12);
  // another wagon picks them up: the prices paid are averaged, and it all has to be loaded when it leaves
  b.cargo = { salt_pork: 6 }; b.cost = { salt_pork: 4 };
  assert.equal(home.moveGoods(s, 'w2', 'salt_pork', -6).moved, 6);
  assert.deepEqual([b.cargo.salt_pork, b.cost.salt_pork, b.fresh], [12, 6, { salt_pork: 6 }]);
  assert.deepEqual(h.store.salt_pork, { n: 6, cost: 8 });
  assert.equal(home.moveGoods(s, 'w2', 'silk_ribbons', -1).error, 'NOT_STORED');
  h.store.cornmeal = { n: 500, cost: 3 };
  const got = home.moveGoods(s, 'w2', 'cornmeal', -Infinity).moved, load = economy.cargoLoad(b), lim = economy.wagonLimits(b);
  assert.ok(got > 0 && got < 500 && load.weight <= lim.weight && load.volume <= lim.volume, 'as much as fits');
  assert.equal(h.store.cornmeal.n + got, 500);
  assert.equal(home.moveGoods(s, 'w2', 'cornmeal', -1).error, 'WAGON_FULL');
  assert.deepEqual(stateMod.migrate(copy(s)).homes, s.homes, 'saved');
  b.loading = { to: 'pueblo' };
  assert.equal(home.moveGoods(s, 'w2', 'cornmeal', 1).error, 'WAGON_LOADING');
  delete b.loading; b.location = 'pueblo';
  assert.equal(home.moveGoods(s, 'w2', 'cornmeal', 1).error, 'NOT_AT_HOME');
}

// ---- the mansion rises over three months, and the picture follows what stands ----
{
  const s = ready(priceTo(mansion)), w = s.wagons[0];
  home.build(s, w.uid, APRIL);
  assert.deepEqual(home.standing(s.homes[0], APRIL).map((x) => x.art), ['shop']);
  while (home.build(s, w.uid, APRIL).ok);
  const art = (days) => home.standing(s.homes[0], APRIL + 24 * days).map((x) => x.art).pop();
  assert.deepEqual([art(0), art(29), art(30), art(89), art(90), art(900)], ['mansion_1', 'mansion_1', 'mansion_2', 'mansion_2', 'mansion_3', 'mansion_3']);
  assert.deepEqual(home.standing(s.homes[0], APRIL).map((x) => x.id), ['apartment', 'homestead', 'saloon', 'warehouse', 'mansion'], 'the saloon took the place of the shop');
  s.clock.hour = APRIL; s.queue = [{ id: 1, at: APRIL + 24, type: 'day', data: {} }];
  const told = sim.advance(s, APRIL + 24 * 200).notices.filter((n) => n.type === 'home_stage').map((n) => n.text);
  assert.deepEqual(told, mansion.stages.slice(1).map((x) => x.news), 'each stage is told once');
  assert.deepEqual(home.standing(null, APRIL), []);
  // Main Street: the scene first, then the buildings that have a picture
  assert.deepEqual(streetLayers(['shop', 'apartment'], []), []);
  assert.deepEqual(streetLayers(['shop', 'apartment'], ['shop']), [], 'no scene, no street');
  assert.deepEqual(streetLayers(['shop', 'apartment'], ['shop', 'street']), ['art/street/street.webp', 'art/street/shop.webp']);
}
// ---- the patron steps: no more busts, each a quarter of a boom, and the opera house makes it last ----
{
  const at = (town, given) => {
    const s = ready(0);
    s.homes = [{ town, built: ['shop', ...gifts.slice(0, given).map((g) => g.id)], made: {}, since_h: 0, safe: 0, crop: {}, last: null, store: {} }];
    return s;
  };
  const days = (s, n, rng = () => 0.999) => { for (let i = 0; i < n; i++) { s.clock.hour += 24; economy.dayStep(s, rng); } return s; }; // 0.999: no mood, no shock
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => status.lift(at('omaha', n), 'omaha')), [0, 0.25, 0.5, 0.75, 1]);
  assert.equal(status.lift(at('omaha', 4), 'pueblo'), 0, 'only the home town');
  assert.equal(status.lift({}, 'omaha'), 0);

  // prices rise by a quarter of a boom at each step, and the town's own goods fill the shelves
  const goods = Object.keys(data.economy.omaha), made = goods.filter((g) => data.economy.omaha[g].prod > 0);
  const runs = [0, 1, 2, 3, 4].map((n) => days(at('omaha', n), 60));
  const level = (s, side) => goods.reduce((sum, g) => sum + economy.getPrice(s, 'omaha', g, side) / economy.getPrice(runs[0], 'omaha', g, side), 0) / goods.length;
  const shelf = (s) => made.reduce((sum, g) => sum + s.towns.omaha.stock[g], 0);
  for (let n = 1; n < 5; n++) {
    for (const side of ['buy', 'sell']) assert.ok(Math.abs(level(runs[n], side) - (1 + 0.0625 * n)) < 0.04, `step ${n}, ${side}: x${level(runs[n], side).toFixed(3)}`);
    assert.ok(shelf(runs[n]) > shelf(runs[n - 1]), 'fuller shelves');
    assert.equal(status.townStatus(runs[n], 'omaha'), n < 4 ? 'normal' : 'boom');
  }
  // with all four it is a boom like any other, and lasts
  const boom = at('omaha', 0); boom.towns.omaha.mood = { kind: 'boom', until_h: 1e9 };
  assert.deepEqual(days(boom, 60).towns.omaha.stock, runs[4].towns.omaha.stock);
  assert.deepEqual(goods.map((g) => economy.getPrice(boom, 'omaha', g)), goods.map((g) => economy.getPrice(runs[4], 'omaha', g)));
  assert.equal(press.knownStatus(runs[4], 'omaha'), 'boom', 'and you know it, so the map shows it');
  assert.equal(economy.usualPrice(runs[2], 'omaha', made[0]) >= economy.usualPrice(runs[0], 'omaha', made[0]), true);
  // no other town is touched
  assert.deepEqual(runs[4].towns.pueblo, runs[0].towns.pueblo);

  // the school ends hard times at once, and they never come back
  const s = at('omaha', 0), w = s.wagons[0];
  s.homes[0].built = data.home.steps.slice(0, 6).map((x) => x.id);
  w.location = 'omaha'; w.cash = gifts[0].price;
  s.towns.omaha.mood = { kind: 'bust', until_h: 1e9 };
  assert.equal(status.townStatus(s, 'omaha'), 'bust');
  assert.equal(home.build(s, w.uid, APRIL).step.id, 'school');
  assert.deepEqual([status.townStatus(s, 'omaha'), s.towns.omaha.mood, w.cash], ['normal', undefined, 0]);
  const rngs = (town, given) => { const kinds = new Set(), x = at(town, given); let i = 1; const dice = () => { i = (i * 48271) % 2147483647; return i % 3 ? 0 : i / 2147483647; }; for (let d = 0; d < 300; d++) { delete x.towns[town].mood; days(x, 1, dice); if (x.towns[town].mood) kinds.add(x.towns[town].mood.kind); } return [...kinds].sort().join(); };
  assert.match(rngs('omaha', 0), /bust/);
  assert.equal(rngs('omaha', 1), 'boom', 'a passing boom can still come');
  assert.equal(rngs('omaha', 4), '', 'nothing left to begin');
  // a boomtown only loses its busts
  assert.match(rngs('carson_city', 0), /bust/);
  assert.equal(rngs('carson_city', 1), '');
  assert.equal(status.townStatus(at('carson_city', 1), 'carson_city'), 'boom');

  // guards leave for the gold fields, not for the opera
  const g = at('omaha', 3); g.wagons[0].guards = 2; g.towns.omaha.mood = { kind: 'boom', until_h: 1e9 };
  assert.equal(guards.rollDesertion(copy(g), g.wagons[0].uid, 'omaha', () => 0, APRIL), 2);
  g.homes[0].built.push(gifts[3].id);
  assert.equal(guards.rollDesertion(g, g.wagons[0].uid, 'omaha', () => 0, APRIL), 0);
}
console.log('home ok');
