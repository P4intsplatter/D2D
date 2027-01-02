// The news (Milestone 7): headlines, rumors, economic events, meetings on the road, the almanac, the ledger's opening pair.
import assert from 'node:assert/strict';
import { loadData, initEngine } from '../tools/playtest.js';
import { rngFor, hourOf } from '../src/clock.js';
import * as stateMod from '../src/state.js';
import * as sim from '../src/sim.js';
import * as economy from '../src/economy.js';
import * as status from '../src/status.js';
import * as travel from '../src/travel.js';
import * as press from '../src/press.js';
import * as rumors from '../src/rumors.js';
import * as happenings from '../src/happenings.js';
import * as encounters from '../src/encounters.js';
import * as news from '../src/news.js';
import * as ledger from '../src/ledger.js';

const data = loadData();
initEngine(data);
const DAY = 24, copy = (x) => JSON.parse(JSON.stringify(x));
const fresh = (seed = 7) => { const s = stateMod.newGame(seed); sim.start(s); return s; };
const run = (s, to, step = to) => { const out = []; while (s.clock.hour < to) out.push(...sim.advance(s, Math.min(to, s.clock.hour + step)).notices); return out; };

// THE KEY RULE still holds with every news system on: one jump, day by day, and through a save all give the same world.
{
  const a = fresh(), b = fresh();
  let c = fresh();
  for (const s of [a, b, c]) assert.ok(sim.startTrip(s, 'wagon_1', 'omaha').ok);
  run(a, 200 * DAY); run(b, 200 * DAY, DAY);
  for (let d = 10; d <= 200; d += 10) { run(c, d * DAY); c = stateMod.migrate(copy(c)); }
  assert.deepEqual(a, b, 'one jump equals day by day');
  for (const k of ['press', 'rumors', 'happenings', 'sights', 'towns']) assert.deepEqual(c[k], a[k], `${k} is the same through saves`);
  assert.ok(a.press.items.length > 20 && a.press.items.length <= press.MAX);
}

// Headlines are true and complete: every new mood is reported the day it starts, and only then.
{
  const s = fresh(3); s.press.items = [];
  let prev = {};
  for (let d = 1; d <= 150; d++) {
    const n = s.press.items.length;
    run(s, d * DAY);
    const printed = s.press.items.slice(n).filter((x) => x.k === 'boom' || x.k === 'bust').map((x) => `${x.town} ${x.k}`).sort();
    const now = Object.fromEntries(Object.keys(s.towns).map((id) => [id, status.moodInfo(s, id, s.clock.hour)?.kind]).filter(([, k]) => k));
    assert.deepEqual(printed, Object.entries(now).filter(([id, k]) => prev[id] !== k).map(([id, k]) => `${id} ${k}`).sort(), `day ${d}`);
    prev = now;
    if (s.press.items.length > 80) s.press.items = [];
  }
}

// The paper is read in a town. On the road the player knows only what they last read, and so does the map.
{
  const s = fresh();
  assert.ok(sim.startTrip(s, 'wagon_1', 'san_francisco').ok);
  const left = s.press.read_h, eta = s.wagons[0].trip.eta_h;
  run(s, eta - 1);
  assert.equal(s.press.read_h, left);
  assert.ok(press.headlines(s).every((x) => x.h <= left));
  s.towns.omaha.mood = { kind: 'bust', until_h: 9e5 };
  assert.equal(status.townStatus(s, 'omaha', s.clock.hour), 'bust');
  assert.equal(press.knownStatus(s, 'omaha'), 'normal', 'no paper on the road');
  run(s, eta);
  assert.equal(press.knownStatus(s, 'omaha'), 'bust', 'read on arrival');
  assert.equal(s.press.read_h, eta);
  assert.deepEqual(press.headlines(s).map((x) => x.t), s.press.items.filter((x) => !x.q).map((x) => x.t).reverse(), 'all it carries, newest first');
}

// It is read on arrival only: not on the trail while another wagon waits in a town, and not by staying in one. A parked
// wagon still shows how its own town is doing. The paper carries about half of what happens, and saves keep which half.
{
  const s = fresh(), w = s.wagons[0]; s.wagons.push({ ...copy(w), uid: 'wagon_2', location: 'pueblo' });
  assert.ok(sim.startTrip(s, w.uid, 'san_francisco').ok);
  const eta = w.trip.eta_h, had = s.press.read_h;
  s.towns.pueblo.mood = { kind: 'bust', until_h: 9e5 };
  run(s, eta - 1);
  assert.equal(s.press.read_h, had, 'no paper while a wagon only stands in town');
  assert.equal(press.knownStatus(s, 'pueblo'), 'bust', 'but it sees the town it is in');
  sim.start(s); assert.equal(s.press.read_h, had, 'nor when the game is opened again');
  run(s, eta); assert.equal(s.press.read_h, eta);
  let all = 0, out = 0;
  for (const seed of [1, 2, 3, 4]) { const z = fresh(seed); run(z, 150 * DAY); for (const x of z.press.items) { if (x.q) out++; all++; } z.press.read_h = 9e5; assert.ok(press.headlines(z).every((x) => !x.q)); assert.deepEqual(stateMod.migrate(copy(z)).press, z.press); assert.ok(z.press.items.every((x) => !x.q || ['boom', 'bust', 'event'].includes(x.k)), 'history, passes and new towns are always in it'); }
  assert.ok(out / all > 0.38 && out / all < 0.6, `${out} of ${all} left out`);
}

// An arrival says so when the town is not in the state the map showed, and only then.
{
  const arrive = (before, after, parked) => {
    const s = fresh(), w = s.wagons[0];
    if (before) s.towns.pueblo.mood = { kind: before, until_h: 9e5 }; else s.towns.pueblo.mood = null;
    if (parked) s.wagons.push({ ...copy(w), uid: 'wagon_2' });
    press.read(s);
    assert.ok(sim.startTrip(s, w.uid, 'pueblo').ok);
    const eta = w.trip.eta_h;
    run(s, eta - 1);
    s.towns.pueblo.mood = after ? { kind: after, until_h: 9e5 } : null;
    if (parked) press.read(s);
    return run(s, eta).find((n) => n.type === 'arrival').changed;
  };
  assert.equal(arrive(null, 'bust'), true); assert.equal(arrive('boom', null), true); assert.equal(arrive('boom', 'bust'), true);
  assert.equal(arrive(null, null), false); assert.equal(arrive('bust', 'bust'), false);
  assert.equal(arrive(null, 'bust', true), false, 'another wagon in a town had already read it');
}

// History and the passes are in the paper on their day.
{
  const s = fresh();
  run(s, hourOf(1860, 4, 4));
  const at = (y, m, d) => s.press.items.filter((x) => x.h === hourOf(y, m, d)).map((x) => x.t).join(' ');
  assert.match(at(1860, 4, 3), /Pony Express begins/);
  assert.match(at(1860, 3, 1), /Raton Pass.*open again/);
  const jan = travel.almanac(0), raton = jan.passes.find((p) => p.name === 'Raton Pass'), carson = jan.passes.find((p) => p.name === 'Carson Pass');
  assert.deepEqual(raton, { name: 'Raton Pass', months: [1, 2], shut: true, change: hourOf(1860, 3, 1) });
  assert.deepEqual([carson.months, carson.change], [[11, 4], hourOf(1860, 5, 1)], 'a winter that spans the new year');
  assert.equal(travel.almanac(hourOf(1860, 6, 1)).melt.on, true);
}

// Economic events: known ahead, they move prices for their whole length, and random shocks never overwrite them.
{
  const s = fresh(11);
  let checked = 0;
  for (let d = 1; d <= 200; d++) {
    run(s, d * DAY);
    for (const e of s.happenings) {
      assert.ok(e.until_h > s.clock.hour);
      if (!e.on) { assert.ok(e.start_h > s.clock.hour); continue; }
      const type = happenings.typeOf(e.type);
      for (const g of happenings.goodsAt(type, e.town)) { assert.deepEqual(s.towns[e.town].shock[g], { mult: type.mult, until_h: e.until_h, ev: e.id }); checked++; }
    }
  }
  assert.ok(checked > 200);
  const n = s.press.items.filter((x) => x.k === 'event').length;
  assert.ok(n >= 15 && n <= 60, `${n} events in 200 days`);
  assert.ok(s.press.items.every((x) => !/[{}]/.test(x.t)), 'every blank is filled in');
  // a save code leaves the markets out: a running event takes hold again the next day
  const on = s.happenings.find((e) => e.on && e.until_h > s.clock.hour + 2 * DAY), bare = copy(s);
  delete bare.towns;
  const back = stateMod.migrate(bare); run(back, back.clock.hour + DAY);
  assert.equal(Object.values(back.towns[on.town].shock).filter((x) => x.ev === on.id).length, happenings.goodsAt(happenings.typeOf(on.type), on.town).length);
}

// usualPrice is where a quiet market really settles.
{
  const s = fresh(2);
  for (const [t, g] of [['denver', 'iron_ore'], ['denver', 'coffee_beans'], ['omaha', 'cornmeal'], ['san_francisco', 'silk_ribbons']]) {
    const c = copy(s); c.towns[t].shock = {};
    for (let d = 1; d <= 60; d++) { c.clock.hour = d * DAY; economy.dayStep(c, () => 0.999); }
    assert.ok(Math.abs(economy.getPrice(c, t, g, 'buy') - economy.usualPrice(c, t, g, 'buy')) <= 1, `${t} ${g}`);
  }
}

// Rumors: one free on arrival, more for a round, at the stated odds, and marked once the player can know.
{
  const s = fresh(), w = s.wagons[0], T = rumors.TUNING;
  assert.equal(s.rumors.items.length, 1, 'a new game opens with one');
  w.cash = 1000;
  const costs = [];
  for (let r; (r = sim.buyRound(s, w.uid)).ok;) costs.push(r.cost);
  assert.deepEqual(costs, [10, 15, 20]);
  assert.equal(w.cash, 955);
  assert.equal(sim.buyRound(s, w.uid).error, 'TALKED_OUT');
  run(s, 7 * DAY); assert.equal(rumors.round(s, 'denver', s.clock.hour).cost, 10, 'a week later there is new talk');
  w.cash = 5; assert.equal(sim.buyRound(s, w.uid).error, 'NO_MONEY_FOR_DRINKS');
  const n = s.rumors.next; assert.ok(sim.startTrip(s, w.uid, 'pueblo').ok);
  assert.equal(sim.buyRound(s, w.uid).error, 'NOT_IN_SALOON');
  run(s, w.trip.eta_h); assert.ok(s.rumors.next > n, 'heard one on arrival');

  const c = { specialty: [0, 0], price: [0, 0], event: [0, 0] }, z = fresh(5);
  for (let d = 1; d <= 900; d++) {
    run(z, d * DAY); z.rumors.items = [];
    const x = rumors.hear(z, 'denver', z.clock.hour, rngFor(1, 'test', d)); if (!x || !c[x.k]) continue;
    assert.notEqual(x.about, 'denver', 'never about the town you are in');
    c[x.k][1]++;
    c[x.k][0] += x.k === 'specialty' ? economy.produces(x.about, x.good)
      : x.k === 'price' ? economy.getPrice(z, x.about, x.good, 'sell') >= T.priceAbove * economy.usualPrice(z, x.about, x.good, 'sell')
      : z.happenings.some((e) => e.id === x.ev && e.start_h <= x.by_h && e.until_h >= z.clock.hour + T.eventLeft * DAY);
  }
  for (const [k, [yes, all]] of Object.entries(c)) assert.ok(all > 80 && Math.abs(yes / all - T.truth[k]) < 0.12, `${k}: ${yes} of ${all} true`);

  const y = fresh();
  y.rumors.items = [
    { id: 1, h: 0, k: 'specialty', about: 'pueblo', good: 'range_cattle', t: 'a' }, { id: 2, h: 0, k: 'specialty', about: 'pueblo', good: 'silk_ribbons', t: 'b' },
    { id: 3, h: 0, k: 'event', about: 'omaha', ev: 'fever:omaha:', by_h: -400, t: 'c' }, { id: 4, h: 0, k: 'specialty', about: 'omaha', good: 'cornmeal', t: 'd' }, { id: 5, h: 0, k: 'gossip', about: null, t: 'e' }];
  sim.startTrip(y, 'wagon_1', 'pueblo'); run(y, y.wagons[0].trip.eta_h);
  assert.deepEqual(y.rumors.items.slice(0, 5).map((x) => x.res), ['true', 'false', 'false', undefined, undefined]);
}

// An event rumor is proved only by what the player saw or read, and it says which (owner, 2 Jan 2027).
{
  const ID = 'fever:omaha:120', at = (o) => {
    const s = fresh(); s.clock.hour = o.hour; s.wagons[0].location = o.town || 'denver';
    s.rumors.items = [{ id: 1, h: 10, k: 'event', about: 'omaha', ev: o.real ? ID : 'fever:omaha:', by_h: 130, t: '', ...o.rumor }];
    s.happenings = o.on ? [{ id: ID, type: 'fever', town: 'omaha', start_h: 120, until_h: 900, on: true }] : [];
    s.press.items = o.item ? [{ h: 120, k: 'event', t: 'x', town: 'omaha', ev: ID, ...o.item }] : []; s.press.read_h = o.read ?? o.hour;
    rumors.settle(s); const x = s.rumors.items[0]; return [x.res, x.how, rumors.list(s)[0].mark];
  };
  assert.deepEqual(at({ hour: 300, on: true, item: { q: true }, town: 'omaha' }), ['true', 'saw', data.rumors.verdict.saw], 'there while it is on, printed or not');
  assert.deepEqual(at({ hour: 300, on: true, item: {} }).slice(0, 2), ['true', 'paper']);
  assert.deepEqual(at({ hour: 300, on: true, item: {}, read: 100 }).slice(0, 2), [undefined, undefined], 'printed, but not read yet');
  assert.deepEqual(at({ hour: 300, on: true, item: { q: true } }).slice(0, 2), [undefined, undefined], 'the paper left it out: nobody told you');
  assert.deepEqual(at({ hour: 520, on: true, item: { q: true } }).slice(0, 2), ['old', 'unknown']);
  assert.deepEqual(at({ hour: 520, on: true, item: { q: true }, town: 'omaha', rumor: { res: 'old', how: 'unknown' } }).slice(0, 2), ['true', 'saw'], 'seen after all');
  assert.deepEqual(at({ hour: 520 }).slice(0, 2), ['false', 'nothing']);
  assert.deepEqual(at({ hour: 400 }).slice(0, 2), [undefined, undefined], 'there is still time to go and see');
  assert.deepEqual(at({ hour: 300, town: 'omaha' }).slice(0, 2), ['false', 'not_so'], 'it would have begun by now');
  assert.deepEqual(at({ hour: 300, town: 'omaha', item: { q: true } }).slice(0, 2), ['old', 'over']);
  assert.deepEqual(at({ hour: 300, on: true, town: 'omaha', real: true, rumor: { h: 200 } }).slice(0, 2), ['true', 'saw'], 'heard of after it had begun');
  assert.deepEqual(at({ hour: 300, on: true, town: 'omaha', rumor: { h: 200, by_h: 320 } }).slice(0, 2), [undefined, undefined], 'a false one is not proved by an older event');
  const looked = at({ hour: 100, town: 'omaha' }); assert.equal(looked[0], undefined); assert.ok(looked[2].includes('January 5'), looked[2]);
  assert.equal(at({ hour: 100, rumor: { res: 'true' } })[2], 'This proved true.', 'marked in an older save');
  const s = fresh(); s.rumors.items = [{ id: 1, h: 10, at: null, src: 'x', k: 'event', about: 'omaha', ev: 'fever:omaha:', by_h: 394, t: 'y', res: 'old', how: 'unknown', looked: 50 }];
  assert.deepEqual(stateMod.migrate(copy(s)).rumors.items, s.rumors.items, 'kept in a save');
}

// A true price tip is for a price that will still be there in a week, never for a shock of three days.
{
  const s = fresh(), hear = () => { for (let i = 0; i < 400; i++) { s.rumors.items = []; const x = rumors.hear(s, 'denver', s.clock.hour, rngFor(i, 'tip'), { reliable: true }); if (x && x.k === 'price' && economy.getPrice(s, x.about, x.good, 'sell') >= 1.25 * economy.usualPrice(s, x.about, x.good, 'sell')) return x; } return null; };
  for (const t of Object.values(s.towns)) { t.shock = {}; delete t.mood; }
  s.towns.omaha.shock = Object.fromEntries(Object.keys(data.economy.omaha).map((g) => [g, { mult: 2, until_h: s.clock.hour + 3 * DAY }]));
  assert.equal(hear(), null, 'gone in three days');
  for (const x of Object.values(s.towns.omaha.shock)) x.until_h = s.clock.hour + 8 * DAY;
  assert.equal(hear().about, 'omaha');
}

// Meetings on the road: a nation is met only where and when it lived there, and never in a war area unless at peace.
{
  const at = (p, y, m) => encounters.nationAt(p, y, m)?.id;
  assert.equal(at([-97.8, 41.4], 1862), 'pawnee'); assert.equal(at([-97.8, 41.4], 1880), undefined);
  assert.equal(at([-109.1, 35.9], 1862), undefined, 'the Navajo camp only after the return of 1868'); assert.equal(at([-109.1, 35.9], 1870), 'navajo');
  assert.equal(at([-103.6, 39.7], 1865), undefined, 'the Colorado War');
  assert.equal(at([-111.8, 33.1], 1865), 'oodham', 'at peace inside the Apache war area');
  assert.equal(at([-118.1, 48.6], 1865, 1), undefined, 'no fishing camp in January');
  assert.equal(encounters.landmarkAt([-104.9, 38.9]).id, 'pikes_peak');
  const s = fresh(), kinds = {}, w = s.wagons[0]; let trips = 0;
  for (let i = 0; i < 60; i++) {
    const xp = s.skills.trailcraft; w.hp = 100; w.cash = 1000;
    if (!sim.startTrip(s, w.uid, w.location === 'denver' ? 'omaha' : 'denver').ok) { run(s, s.clock.hour + DAY); continue; }
    trips++; let guard = 0;
    while (w.trip && guard++ < 50) for (const n of sim.advance(s, w.trip.eta_h).notices) if (n.type === 'encounter') { if (n.kind === 'quiet') assert.ok(!n.rumor && !/news/.test(n.text) && data.encounters.quiet.includes(n.text)); else if (/lone figure|bleached wagon/.test(n.text)) assert.fail('nobody there to pass on a rumor'); kinds[n.kind] = (kinds[n.kind] || 0) + 1; if (n.kind === 'landmark') assert.ok(s.skills.trailcraft >= xp + 15); }
  }
  assert.ok(kinds.train > 3 && kinds.camp > 0 && kinds.quiet > 0, JSON.stringify(kinds));
  assert.ok((kinds.train + kinds.camp + kinds.quiet + (kinds.landmark || 0)) < trips, 'not on every trip');
  assert.equal(new Set(s.sights).size, s.sights.length, 'each sight counts once');
}

// The player's own record: a busy Daybook never pushes out Fame.
{
  const s = { news: [] };
  news.add(s, 1, 'level', 'You reached level 2!');
  for (let i = 0; i < 300; i++) news.add(s, i, 'trade', `sale ${i}`);
  assert.equal(news.recent(s, 500, 'fame').length, 1);
  assert.equal(news.recent(s, 500, 'daybook').length, news.MAX);
  assert.equal(news.recent(s, 1, 'daybook')[0].t, 'sale 299');
}

// Old saves: the new parts start empty, running booms are explained, and nonsense is dropped.
{
  const old = copy(fresh()); for (const k of ['press', 'rumors', 'happenings', 'sights']) delete old[k];
  old.towns.omaha.mood = { kind: 'boom', until_h: 900 };
  const s = stateMod.migrate(old);
  assert.deepEqual([s.press.items, s.rumors.items, s.happenings, s.sights], [[], [], [], []]);
  sim.start(s);
  assert.match(press.headlines(s)[0].t, /Omaha is booming/);
  const bad = stateMod.migrate({ ...old, press: { items: [null, { t: 5 }], known: { omaha: 'odd' } }, rumors: 'x', happenings: [{}], sights: [1] });
  assert.deepEqual([bad.press, bad.rumors, bad.happenings, bad.sights], [press.fresh(), rumors.fresh(), [], []]);
}

// The ledger opens on the selected wagon's last town, then the town picked, its destination, or the town seen last.
{
  const seen = (h) => ({ at_h: h, st: 'normal', g: {} });
  const s = { seen: { denver: seen(1), pueblo: seen(9), omaha: seen(5) } };
  const at = (loc) => ({ location: loc, trip: null }), road = (from, to) => ({ location: null, trip: { from, to } });
  assert.deepEqual(ledger.openingPair(s, at('denver')), ['denver', 'pueblo']);
  assert.deepEqual(ledger.openingPair(s, at('denver'), 'omaha'), ['denver', 'omaha']);
  assert.deepEqual(ledger.openingPair(s, at('denver'), 'denver'), ['denver', 'pueblo']);
  assert.deepEqual(ledger.openingPair(s, road('denver', 'omaha')), ['denver', 'omaha']);
  assert.deepEqual(ledger.openingPair(s, road('denver', 'yuma')), ['denver', 'pueblo'], 'a destination never seen has no prices to show');
  assert.deepEqual(ledger.openingPair({ seen: { denver: seen(1) } }, at('denver')), ['denver']);
  assert.deepEqual(ledger.openingPair({ seen: {} }, null), []);
}
console.log('press.test.js OK');
