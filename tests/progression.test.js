// The player's level, skill points and what the four skills do (data/skills.json).
import assert from 'node:assert/strict';
import { loadData, initEngine } from '../tools/playtest.js';
import * as P from '../src/progression.js';
import * as stateMod from '../src/state.js';
import * as sim from '../src/sim.js';
import * as economy from '../src/economy.js';
import * as travel from '../src/travel.js';
import * as repair from '../src/repair.js';
import * as combat from '../src/combat.js';

const data = loadData();
initEngine(data);
const near = (a, b, e = 1e-9, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a}, not ${b}`);

// the owner's numbers (2 Jan 2027), at level 10
{
  const at10 = { ranks: Object.fromEntries(data.skills.map((s) => [s.id, 10])) };
  assert.deepEqual(data.skills.map((s) => s.name), ['Pioneer', 'Vaquero', 'Shrewd Operator', 'Sharpshooter']);
  for (const [skill, boons] of Object.entries({
    trailcraft: { speed: 0.4, safety: 0.5, repairs: 0.5 }, animal_handling: { speed: 0.4, strays: 0.5, livestock: 0.3, store: 0.15 },
    bargaining: { sell: 0.2, buy: 0.2, payoff: 0.5, freight: 0.5 }, marksmanship: { aim: 0.5, extra_shot: 0.3, health: 60, guns: 0.3 },
  })) for (const [b, v] of Object.entries(boons)) near(P.boon(at10, skill, b), v, 1e-9, `${skill} ${b}`);
  assert.equal(P.boon({}, 'trailcraft', 'speed'), 0); assert.equal(P.boon(at10, 'nope', 'speed'), 0); assert.equal(P.boon(at10, 'trailcraft', 'nope'), 0);
  assert.equal(P.rank({ ranks: { trailcraft: 99 } }, 'trailcraft'), 10);
}

// two points a level, one for each level of a skill, ten at most
{
  const s = { level: 1, ranks: {} };
  assert.deepEqual(P.points(s), { earned: 0, spent: 0, left: 0 }); assert.equal(P.spend(s, 'trailcraft').error, 'NO_POINTS');
  s.level = 3; assert.deepEqual(P.spend(s, 'trailcraft'), { ok: true, rank: 1 }); P.spend(s, 'bargaining');
  assert.deepEqual(P.points(s), { earned: 4, spent: 2, left: 2 }); assert.equal(P.spend(s, 'nope').error, 'SKILL_UNKNOWN');
  s.level = 30; assert.equal(P.points(s).earned, 58);
  while (P.spend(s, 'trailcraft').ok); assert.equal(s.ranks.trailcraft, 10); assert.equal(P.spend(s, 'trailcraft').error, 'SKILL_FULL');
}

// the level: 35% of a deed counts, levels 2 to 10 come sooner, and it ends at 30
{
  const s = { level: 1, xp: 0 };
  assert.equal(P.addXp(s, 100), 0); assert.equal(s.xp, 35); assert.equal(P.addXp(s, 200), 1); assert.deepEqual([s.level, s.xp], [2, 45]);
  assert.equal(P.addXp(s, 1e7), 28); assert.equal(s.level, 30); assert.equal(P.playerProgress(s).need, 0); assert.equal(P.addXp(s, 1e6), 0);
  assert.deepEqual([P.playerProgress({ level: 1, xp: 30 }).need, P.playerProgress({ level: 1, xp: 30 }).pct, P.playerProgress({}).level], [60, 0.5, 1]);
  assert.deepEqual([9, 10].map((level) => P.playerProgress({ level }).need), [2018, 3981]);
  const old = { level: 5, xp: 1000 }; assert.deepEqual([P.playerProgress(old).xp, P.playerProgress(old).need], [788, 788]); // from before levels came sooner
  assert.equal(P.addXp(old, 1), 1); assert.deepEqual([old.level, old.xp], [6, 212]);
}

// prices: each side moves by its boon, in the right goods only
{
  const s = stateMod.newGame(5); sim.start(s);
  const price = (id, side, ranks) => { s.ranks = ranks; return economy.getPrice(s, 'denver', id, side); };
  const ratio = (id, side, ranks) => price(id, side, ranks) / price(id, side, {});
  const shrewd = { bargaining: 10 }, vaq = { animal_handling: 10 }, sharp = { marksmanship: 10 };
  for (const [id, cat] of [['breeding_horses', 'livestock'], ['surgeon_kits', 'medicine'], ['silk_ribbons', 'textile'], ['lever_rifles', 'weapon'], ['gold_dust', 'ore']]) {
    near(ratio(id, 'buy', shrewd), 0.8, 0.02, id); near(ratio(id, 'sell', shrewd), 0.65 / 0.45, 0.05, id);
    const v = { livestock: 0.3, medicine: 0.15, textile: 0.15 }[cat] || 0;
    near(ratio(id, 'buy', vaq), 1 - v, 0.02, id); near(ratio(id, 'sell', vaq), 1 + v, 0.05, id);
    near(ratio(id, 'buy', sharp), cat === 'weapon' ? 0.7 : 1, 0.02, id); near(ratio(id, 'sell', sharp), 1, 0.001, `${id}: guns sell as before`);
  }
}

// the road: a Pioneer's wagon wears half as much, costs half as much to mend, and both riders are faster
{
  const s = stateMod.newGame(5); sim.start(s);
  const w = s.wagons[0], wear = () => travel.quote(s, w.uid, 'santa_fe').options[0].wear, plain = wear(), mph = travel.speedFor(s, w.uid, 'plains');
  w.hp = 8; w.cargo = { gold_dust: 10 }; const cost = repair.quote(s, w.uid).cost;
  s.ranks = { trailcraft: 10 }; near(wear(), plain / 2); near(repair.quote(s, w.uid).cost, cost / 2, 1); near(travel.speedFor(s, w.uid, 'plains'), mph * 1.4);
  const hp = w.hp; w.hp = 80; const trip = { road: travel.quote(s, w.uid, 'santa_fe').road, depart_h: s.clock.hour }; near(travel.wearOnArrival({ ...w }, trip, s), plain * 80 / 2, 0.02); w.hp = hp;
  s.ranks.animal_handling = 10; near(travel.speedFor(s, w.uid, 'plains'), mph * 1.96, 1e-6);
  assert.equal(combat.startCombat(s, w.uid, 2).playerMax + 60, (s.ranks.marksmanship = 10, combat.startCombat(s, w.uid, 2).playerMax));
}

console.log('progression.test.js OK');
