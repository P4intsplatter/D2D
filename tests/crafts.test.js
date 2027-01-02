// Crafts (src/crafts.js, data/crafts.json): learning, the wagon's setting, making on the road, selling and the Collection.
import assert from 'node:assert/strict';
import { loadData, initEngine } from '../tools/playtest.js';
import * as crafts from '../src/crafts.js';
import * as P from '../src/progression.js';
import * as stateMod from '../src/state.js';
import * as sim from '../src/sim.js';
import * as travel from '../src/travel.js';
import { mulberry32 } from '../src/config.js';

const data = loadData(); initEngine(data);
const fresh = (level = 10) => { const s = stateMod.newGame(5); sim.start(s); s.level = level; return s; };
const copy = (x) => JSON.parse(JSON.stringify(x)), always = (v) => () => v;
const HOURS = data.crafts.hours;

// ---- they open at level 5; a craft costs a point, and so does each level of a branch ----
{
  const s = fresh(4); assert.equal(crafts.learn(s, 'carving').error, 'CRAFTS_CLOSED');
  s.level = 5; assert.equal(crafts.learn(s, 'carving', 'art').error, 'CRAFT_NOT_LEARNED'); assert.equal(crafts.learn(s, 'juggling').error, 'CRAFT_UNKNOWN');
  assert.ok(crafts.learn(s, 'carving').ok); assert.equal(crafts.learn(s, 'carving').error, 'SKILL_FULL'); assert.deepEqual(P.points(s), { earned: 8, spent: 1, left: 7 });
  for (let i = 0; i < 3; i++) assert.ok(crafts.learn(s, 'carving', 'hands').ok);
  assert.equal(crafts.learn(s, 'carving', 'hands').error, 'SKILL_FULL'); assert.equal(crafts.hoursFor(s, 'carving'), Math.round(HOURS * 0.7)); assert.equal(crafts.hoursFor(s, 'needlework'), HOURS);
  while (P.spend(s, 'trailcraft').ok); assert.equal(crafts.learn(s, 'needlework').error, 'NO_POINTS'); assert.equal(P.points(s).left, 0, 'one purse of points for both');
}

// ---- the setting: in town only, and a piece begun is not lost ----
{
  const s = fresh(), w = s.wagons[0]; assert.equal(crafts.choose(s, w.uid, 'carving').error, 'CRAFT_NOT_LEARNED');
  crafts.learn(s, 'carving'); crafts.learn(s, 'needlework'); assert.ok(crafts.choose(s, w.uid, 'carving').ok);
  assert.equal(crafts.chooseMaterial(s, w.uid, 'pine_timber').error, 'NO_WAREHOUSE');
  crafts.work(s, w, 100); crafts.choose(s, w.uid, 'needlework'); crafts.work(s, w, 30); crafts.choose(s, w.uid, null); crafts.work(s, w, 50); assert.equal(w.craft, undefined);
  crafts.choose(s, w.uid, 'carving'); assert.deepEqual(w.craftWork, { carving: 100, needlework: 30 }); assert.equal(crafts.progress(s, w, 0).pct, 100 / HOURS);
  sim.startTrip(s, w.uid, 'santa_fe'); assert.equal(crafts.choose(s, w.uid, null).error, 'CRAFT_NOT_IN_TOWN'); assert.equal(crafts.sell(s, w.uid, 0).error, 'CRAFT_NOT_IN_TOWN');
}

// ---- hours on the road, a change of mind included, and nothing in town; pieces come out on arrival ----
{
  const run = (turn) => {
    const s = fresh(), w = s.wagons[0]; crafts.learn(s, 'carving'); crafts.choose(s, w.uid, 'carving'); w.craftWork = { carving: HOURS - 20 };
    sim.advanceBy(s, 48); assert.equal(w.craftWork.carving, HOURS - 20, 'no work in town');
    const from = s.clock.hour, made = []; assert.ok(sim.startTrip(s, w.uid, 'santa_fe').ok);
    if (turn) { made.push(...sim.advanceBy(s, 10).notices); assert.ok(sim.reroute(s, w.uid, 'pueblo').ok); assert.ok(Math.abs(crafts.progress(s, w, s.clock.hour).pct - (HOURS - 10) / HOURS) < 1e-9); }
    while (w.trip) { const r = sim.advance(s, s.clock.hour + 1); made.push(...r.notices.map((n) => ({ ...n, at: s.clock.hour }))); }
    const end = made.find((n) => n.type === 'arrival').at, got = made.filter((n) => n.type === 'crafted'), total = HOURS - 20 + end - from;
    assert.equal(got.length, 1); assert.equal(got[0].made.length, Math.floor(total / HOURS)); assert.ok(Math.abs(w.craftWork.carving - total % HOURS) < 1e-9);
    assert.equal(s.trunk.reduce((n, x) => n + x.n, 0), got[0].made.length); return copy([s.trunk, s.wagons]);
  };
  assert.deepEqual(run(false), run(false), 'the same game makes the same pieces'); run(true);
}

// ---- a wagon without a craft changes nothing else in the game ----
{
  const play = (craft) => { const s = fresh(), w = s.wagons[0]; if (craft) { crafts.learn(s, 'carving'); crafts.choose(s, w.uid, 'carving'); } sim.startTrip(s, w.uid, 'santa_fe'); sim.advanceBy(s, 400); return [w.hp, w.cash, s.towns, s.contracts]; };
  assert.deepEqual(copy(play(true)), copy(play(false)));
}

// ---- what comes out: 5% rare from scraps, 30% more from the warehouse, 5% a level; Artistry makes it worth more ----
{
  const make = (ranks, mat, n = 6000) => {
    const s = fresh(30), w = s.wagons[0], rng = mulberry32(9); s.crafts = { carving: ranks }; w.craft = 'carving';
    if (mat) { s.homes = [{ town: 'denver', built: ['warehouse'], made: {}, store: { [mat]: { n: n - 1000, cost: 10 } }, crop: {}, safe: 0 }]; assert.ok(crafts.chooseMaterial(s, w.uid, mat).ok); }
    crafts.work(s, w, crafts.hoursFor(s, 'carving') * n); const made = crafts.finish(s, w, rng); assert.equal(made.length, n); return { s, made };
  };
  const share = (m) => m.filter((p) => p.rare).length / m.length, near = (a, b) => assert.ok(Math.abs(a - b) < 0.025, `${a}, not ${b}`);
  const a = make({}); near(share(a.made), 0.05); assert.ok(a.made.every((p) => crafts.pieceDef(p.id).worth === p.worth && p.used === null));
  const b = make({ hands: 3, art: 3, finds: 3 }); near(share(b.made), 0.2); assert.ok(b.made.every((p) => p.worth === Math.round(crafts.pieceDef(p.id).worth * 2.2)));
  const c = make({ finds: 1 }, 'redwood_planks'), used = c.made.filter((p) => p.used); assert.equal(used.length, 5000, 'one for each piece, as long as they last'); near(share(used), 0.4);
  assert.ok(used.filter((p) => p.rare).every((p) => p.id === 'redwood_bear')); near(share(c.made.slice(5000)), 0.1); assert.equal(c.s.homes[0].store.redwood_planks, undefined);
  assert.equal(crafts.chooseMaterial(c.s, c.s.wagons[0].uid, 'silk_ribbons').error, 'CRAFT_UNKNOWN', 'not for carving');
}

// ---- selling: each one of a kind pays less in that town, until it forgets ----
{
  const s = fresh(), w = s.wagons[0], h = s.clock.hour, cash = w.cash; s.trunk = [{ id: 'bowl', worth: 100, n: 4 }, { id: 'spoon', worth: 50, n: 1 }];
  assert.equal(crafts.priceAll(s, 'denver', h), 100 + 80 + 64 + 51 + 50);
  assert.deepEqual(crafts.sell(s, w.uid, h, 'bowl', 100), { ok: true, money: 100, n: 1 }); assert.equal(crafts.price(s, 'denver', 'bowl', 100, h), 80); assert.equal(crafts.price(s, 'pueblo', 'bowl', 100, h), 100);
  assert.equal(crafts.price(s, 'denver', 'bowl', 100, h + 15 * 24), 100, 'forgotten'); assert.equal(crafts.sell(s, w.uid, h, 'bowl', 99).error, 'NO_SUCH_PIECE');
  const all = crafts.priceAll(s, 'denver', h); assert.deepEqual(crafts.sell(s, w.uid, h), { ok: true, money: all, n: 4 }); assert.equal(w.cash, cash + 100 + all); assert.deepEqual(s.trunk, []);
  s.trunk = [{ id: 'bowl', worth: 100, n: 20 }]; crafts.sell(s, w.uid, h); assert.equal(crafts.price(s, 'denver', 'bowl', 100, h), 25, 'never below a quarter');
}

// ---- the Collection: one of a kind, and the finer one stays ----
{
  const s = fresh(); s.trunk = [{ id: 'bowl', worth: 14, n: 2 }, { id: 'bowl', worth: 20, n: 1 }];
  assert.ok(crafts.keep(s, 'bowl', 14, 7).ok); assert.equal(crafts.keep(s, 'bowl', 14, 8).error, 'PIECE_KEPT'); assert.ok(crafts.keep(s, 'bowl', 20, 9).ok);
  assert.deepEqual(s.collection, [{ id: 'bowl', worth: 20, h: 9 }]); assert.deepEqual(s.trunk, [{ id: 'bowl', worth: 14, n: 2 }]);
  assert.ok(crafts.unkeep(s, 'bowl').ok); assert.deepEqual(s.collection, []); assert.equal(s.trunk.length, 2); assert.equal(crafts.unkeep(s, 'bowl').error, 'NO_SUCH_PIECE');
}

// ---- saves: everything is kept, nonsense is not, and older saves have none ----
{
  const s = fresh(), w = s.wagons[0]; crafts.learn(s, 'carving'); crafts.learn(s, 'carving', 'art'); crafts.choose(s, w.uid, 'carving'); w.craftMat = 'pine_timber'; w.craftWork = { carving: 12.5 };
  s.trunk = [{ id: 'bowl', worth: 14, n: 2 }]; s.collection = [{ id: 'spoon', worth: 8, h: 3 }]; s.craftSold = { denver: { bowl: { n: 1.5, h: 4 } } };
  const back = stateMod.migrate(copy(s)); for (const k of ['crafts', 'trunk', 'collection', 'craftSold']) assert.deepEqual(back[k], s[k], k);
  assert.deepEqual([back.wagons[0].craft, back.wagons[0].craftMat, back.wagons[0].craftWork], ['carving', 'pine_timber', { carving: 12.5 }]);
  const bad = stateMod.migrate({ ...copy(s), crafts: { carving: { art: 99 } }, trunk: [null, { id: 3 }, { id: 'bowl', worth: 14, n: 0 }], collection: 'x', craftSold: { denver: 4 } });
  assert.deepEqual([bad.crafts, bad.trunk, bad.collection, bad.craftSold], [{ carving: { art: 3 } }, [], [], {}]);
  const old = copy(s); for (const k of ['crafts', 'trunk', 'collection', 'craftSold']) delete old[k]; old.wagons = old.wagons.map(({ craft, craftMat, craftWork, ...rest }) => rest);
  const o = stateMod.migrate(old); assert.deepEqual([o.crafts, o.trunk, o.collection, o.craftSold, o.wagons[0].craft], [{}, [], [], {}, undefined]);
  assert.deepEqual(stateMod.migrate({ ...copy(s), level: 1 }).crafts, {}, 'more than the points could buy: all given back');
}

console.log('crafts.test.js OK');
