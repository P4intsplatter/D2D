// Clothes (data/clothes.json, src/clothes.js): what each outfit does on the road, and whom it is seen by.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CLOTHES_ART } from '../src/ui/fmt.js';
import { loadData, initEngine } from '../tools/playtest.js';
import { rngFor, dateOf, HOURS_PER_DAY } from '../src/clock.js';
import * as stateMod from '../src/state.js';
import * as sim from '../src/sim.js';
import * as travel from '../src/travel.js';
import * as events from '../src/events.js';
import * as combat from '../src/combat.js';
import * as rumors from '../src/rumors.js';
import * as herd from '../src/herd.js';
import * as loading from '../src/loading.js';
import * as clothes from '../src/clothes.js';

const data = loadData();
initEngine(data);
const copy = (x) => JSON.parse(JSON.stringify(x));
const fresh = (cash = 3000) => { const s = stateMod.newGame(5); sim.start(s); s.wagons[0].cash = cash; return s; };
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected about ${b}`);

// 1. the owner's seven, and the Gaucho, which is a secret (29 Dec 2026)
{
  const by = Object.fromEntries(clothes.all().map((c) => [c.id, c]));
  assert.deepEqual(Object.keys(by), ['buckskins', 'gentlemans_coat', 'furs', 'drovers_outfit', 'bib_overalls', 'threadbare_coat', 'leather_duster', 'gaucho']);
  assert.deepEqual([by.buckskins.steady, by.gentlemans_coat.truth, by.gentlemans_coat.outlaws, by.furs.cold, by.drovers_outfit.trail, by.drovers_outfit.strays, by.bib_overalls.loads, by.bib_overalls.truth_times, by.threadbare_coat.outlaws], [1.333, 0.9, 1.5, 0.75, 1.15, 0.5, true, 0.5, 0.5]);
  for (const id of ['leather_duster', undefined, null, 'nonsense']) {
    assert.deepEqual([clothes.steady(id), clothes.truth(id, 0.65), clothes.outlaws(id), clothes.weather(id, 'cold', 1), clothes.trail(id), clothes.strays(id), clothes.loadsAtOnce(id)], [1, 0.65, 1, 1, 1, 1, false], `${id} does nothing`);
  }
  near(clothes.truth('bib_overalls', 0.65), 1 / 3, 0.01, 'about one rumor in three is so');
}

// 2. bought once with the wagon's money and put on; changed in town as often as you like, also after a trade; never on the road
{
  const s = fresh(1500), w = s.wagons[0];
  assert.equal(clothes.wear(s, w.uid, 'furs').error, 'CLOTHES_NOT_YOURS');
  assert.deepEqual(clothes.buy(s, w.uid, 'furs'), { ok: true, price: clothes.def('furs').price });
  assert.deepEqual([w.cash, w.clothes, w.cameIn], [1500 - clothes.def('furs').price, 'furs', undefined]);
  assert.equal(clothes.buy(s, w.uid, 'furs').error, 'CLOTHES_OWNED'); assert.equal(clothes.buy(s, w.uid, 'nonsense').error, 'CLOTHES_UNKNOWN');
  assert.equal(clothes.buy(s, w.uid, 'gentlemans_coat').error, 'NO_MONEY_FOR_CLOTHES');
  assert.equal(clothes.forSale(s).length, 6); assert.deepEqual(clothes.owned(s).map((c) => c.id), ['furs']);
  w.hatSet = true; // traded here
  assert.ok(clothes.wear(s, w.uid, null).ok && !w.clothes); assert.ok(clothes.wear(s, w.uid, 'furs').ok);
  assert.ok(sim.startTrip(s, w.uid, 'pueblo').ok);
  assert.equal(clothes.wear(s, w.uid, null).error, 'CLOTHES_NOT_IN_TOWN'); assert.equal(clothes.buy(s, w.uid, 'buckskins').error, 'CLOTHES_NOT_IN_TOWN');
  sim.advance(s, w.trip.eta_h);
  assert.deepEqual([w.clothes, w.cameIn], ['furs', 'furs'], 'seen arriving in them');
  clothes.wear(s, w.uid, null); assert.equal(w.cameIn, 'furs', 'a change of clothes does not undo that');
  const kept = stateMod.migrate(copy(s)); assert.deepEqual([kept.clothes, kept.wagons[0].clothes, kept.wagons[0].cameIn], [['furs'], undefined, 'furs']);
  const old = copy(fresh()); delete old.clothes; assert.deepEqual(stateMod.migrate(old).clothes, []);
  assert.deepEqual(stateMod.migrate({ ...old, clothes: [1, 'furs', 'furs'] }).clothes, ['furs']);
}

// 3. Buckskins: the sights move a third slower in a shootout, and a Sharpshooter slows them further (30 Dec 2026)
{
  const s = fresh(), w = s.wagons[0], slower = (id) => { w.clothes = id; return combat.startCombat(s, w.uid, 5).slower; };
  assert.equal(slower(undefined), 1); assert.equal(slower('buckskins'), 1.333);
  s.ranks.marksmanship = 10; s.level = 6; near(slower('buckskins'), 1.333 * 1.5, 0.001, 'a master in buckskins');
  assert.deepEqual(stateMod.migrate(copy(s)).fight, undefined); // no fight, nothing in the save
  s.fight = combat.playerAction(combat.startCombat(s, w.uid, 5), 'fight');
  assert.equal(stateMod.migrate(copy(s)).fight.slower, s.fight.slower, 'and a fight that is on stays on');
}

// 4. outlaws: 50% more or half as many fights, and as much weather and unrest as before; Furs: a quarter less weather when it is cold
{
  const s = fresh(), w = s.wagons[0];
  const road = travel.roadBetween('denver', 'santa_fe', 0), tally = (id, hour) => {
    const n = { outlaw: 0, weather: 0, unrest: 0 }, d = travel.roadDanger(road, hour, id), N = 30000, rng = rngFor(2, 'road', hour);
    for (let i = 0; i < N; i++) { w.trip = { depart_h: hour, eta_h: hour + 200, events: [] }; for (const e of events.rollEvents(s, w.uid, hour, rng, d, 0.5)) n[e.type]++; }
    w.trip = null;
    return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / N]));
  };
  const plain = tally(null, 0);
  assert.ok(plain.outlaw > 0.02 && plain.weather > 0.02, JSON.stringify(plain));
  for (const [id, k, times] of [['gentlemans_coat', 'outlaw', 1.5], ['threadbare_coat', 'outlaw', 0.5]]) {
    const t = tally(id, 0); near(t[k] / plain[k], times, 0.15, `${id}: ${k}`); near(t.weather / plain.weather, 1, 0.1, `${id}: weather`);
  }
  const d = (id, hour) => travel.roadDanger(road, hour, id), inMonth = (m) => [...Array(400).keys()].map((x) => x * 24).find((h) => dateOf(h).month === m), winter = inMonth(1), summer = inMonth(7);
  near(d('furs', winter).weatherChance / d(null, winter).weatherChance, 0.75, 1e-9, 'furs in winter'); assert.equal(d('furs', winter).dangerChance, d(null, winter).dangerChance);
  assert.deepEqual(d('furs', summer), d(null, summer), 'furs in summer');
  assert.deepEqual([clothes.weather('furs', 'cold', 5), clothes.weather('furs', 'open', 5), clothes.weather('furs', 'hot', 12)], [0.75, 1, 0.75]);
  w.clothes = 'threadbare_coat'; // the road list tells the player
  const q = (id) => { w.clothes = id; return sim.quoteTrip(s, w.uid, 'santa_fe').danger.dangerChance; };
  assert.ok(q('threadbare_coat') < q(undefined) && q(undefined) < q('gentlemans_coat'));
}

// 5. Drover's Outfit: 15% faster on cattle trails and no faster elsewhere; half the risk to animals alongside
{
  const s = fresh(), w = s.wagons[0], km = 2000, one = (cls) => ({ km, mix: { [`plains|${cls}`]: km }, zones: {} });
  const hours = (cls, id) => { w.clothes = id; return travel.roadHours(s, w.uid, one(cls), 'santa_fe', 0); };
  near(hours('trail') / hours('trail', 'drovers_outfit'), 1.15, 0.01, 'on a trail');
  for (const cls of Object.keys(data.road_rules.classes).filter((c) => c !== 'trail')) assert.equal(hours(cls, 'drovers_outfit'), hours(cls), cls);
  const lost = (times) => { const rng = rngFor(3, 'herd'); let n = 0; for (let i = 0; i < 8000; i++) if (herd.rollLoss({ type_id: w.type_id, cargo: { range_cattle: 2 }, herd: { range_cattle: 2 } }, rng, 0, times)) n++; return n / 8000; };
  const usual = lost(1); assert.ok(usual > 0.1, `animals are lost at all: ${usual}`);
  near(lost(clothes.strays('drovers_outfit')) / usual, 0.5, 0.06, 'half as many');
}

// 6. Overalls: the crew loads at once, and packing well yourself still earns sundries
{
  const s = fresh(), w = s.wagons[0], g = data.goods.find((x) => x.haul === 1 && s.towns[w.location].stock[x.id] >= 10 && x.base_price > 20);
  for (let i = 0; i < 6; i++) sim.placeOrder(s, w.uid, { kind: 'buy', good: g.id, qty: 1, limit: 0 });
  const usual = loading.quote(s, w.uid); assert.ok(usual.needed && usual.hours >= 1);
  const slow = copy(s); assert.ok(sim.depart(slow, w.uid, 'pueblo').loading, 'plain clothes: it takes time');
  w.clothes = 'bib_overalls';
  const q = loading.quote(s, w.uid); assert.deepEqual([q.hours, q.bundles, q.canPack], [0, usual.bundles, true]);
  const r = sim.depart(s, w.uid, 'pueblo'); assert.ok(r.ok && !r.loading && w.trip && !w.fresh, 'off at once');
}

// 7. what people tell you follows what you arrived in: nine in ten so in a fine coat, a third in overalls
{
  const share = (id) => {
    let yes = 0, all = 0;
    for (let i = 0; i < 700; i++) { // a specialty can be checked against the data at once
      const s = base(), x = rumors.hear(s, 'denver', 24, rngFor(i, 'talk'), { worn: id });
      if (x && x.k === 'specialty') { all++; if (data.specialties[x.about].known.includes(x.good)) yes++; }
    }
    return yes / all;
  };
  const start = fresh(); start.rumors = rumors.fresh(); const base = () => { start.rumors = rumors.fresh(); return start; };
  const plain = share(null), fine = share('gentlemans_coat'), odd = share('bib_overalls');
  near(plain, 0.65, 0.12, 'plain clothes'); near(fine, 0.9, 0.09, 'a fine coat'); near(odd, 0.325, 0.12, 'overalls');
  // a round of drinks: the coat you rode in with counts, not the one put on at the bar
  const told = (cameIn, worn) => { const s = fresh(); s.wagons[0].cameIn = cameIn; s.wagons[0].clothes = worn; return [1, 2, 3].map(() => sim.buyRound(s, s.wagons[0].uid).item?.t); };
  assert.deepEqual(told(undefined, 'gentlemans_coat'), told(undefined, undefined));
}

// 8. the Gaucho: never for sale; a gift for the tenth time livestock is brought in, none lost, in the Drover's Outfit
{
  const s = fresh(9000), w = s.wagons[0], drives = clothes.def('gaucho').after.drives;
  assert.equal(drives, 10);
  assert.ok(!clothes.forSale(s).some((c) => c.secret)); assert.equal(clothes.buy(s, w.uid, 'gaucho').error, 'CLOTHES_UNKNOWN'); assert.equal(clothes.wear(s, w.uid, 'gaucho').error, 'CLOTHES_NOT_YOURS');
  assert.ok(clothes.buy(s, w.uid, 'drovers_outfit').ok);
  const go = (animals, id, beside = 0) => { // to the other town with these animals; returns what the road brought
    const to = w.location === 'denver' ? 'pueblo' : 'denver', before = s.drives, notices = [];
    w.cargo = animals ? { range_cattle: animals } : {}; if (beside) w.herd = { range_cattle: beside }; else delete w.herd;
    w.hp = 80; clothes.wear(s, w.uid, id);
    assert.ok(sim.startTrip(s, w.uid, to).ok);
    for (const e of w.trip.events) e.resolved = true; // a quiet road
    while (w.trip) notices.push(...sim.advance(s, w.trip.eta_h).notices);
    return { more: s.drives - before, gift: notices.find((n) => n.type === 'gift'), lost: notices.some((n) => n.type === 'stock_lost') };
  };
  assert.equal(go(1, null).more, 0, 'in plain clothes'); assert.equal(go(0, 'drovers_outfit').more, 0, 'no animals');
  let lost = false; for (let i = 0; i < 60 && !lost && s.drives < 9; i++) { const r = go(3, 'drovers_outfit', 2); lost = r.lost; assert.equal(r.more, r.lost ? 0 : 1, 'a lost animal does not count'); }
  assert.equal(stateMod.migrate(copy(s)).drives, s.drives, 'kept in the save');
  s.drives = 8; assert.deepEqual([go(1, 'drovers_outfit').gift, s.clothes.includes('gaucho')], [undefined, false]);
  assert.equal(go(1, 'drovers_outfit').gift.id, 'gaucho'); assert.ok(s.clothes.includes('gaucho'));
  assert.deepEqual([go(1, 'gaucho').more, go(1, 'drovers_outfit').gift], [0, undefined], 'once');
  assert.deepEqual([clothes.trail('gaucho'), clothes.strays('gaucho')], [clothes.trail('drovers_outfit'), clothes.strays('drovers_outfit')], 'as good as the outfit that earned it');
  assert.equal(stateMod.migrate({ ...copy(s), drives: 'x' }).drives, 0);
}

// 9. shop pictures: there, and kept for offline play
{
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), want = CLOTHES_ART.flatMap((id) => ['female', 'male'].map((g) => `${g}_${id}.webp`)).sort();
  assert.deepEqual(fs.readdirSync(new URL('../art/clothes/', import.meta.url)).sort(), want);
  for (const f of want) assert.ok(sw.includes(`"art/clothes/${f}"`), f);
  for (const id of CLOTHES_ART) assert.ok(clothes.def(id), id);
  assert.ok(sim.advance(fresh(), 3 * HOURS_PER_DAY));
}

console.log('clothes.test.js OK');
