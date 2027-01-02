import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mulberry32 } from '../src/config.js';
import * as progression from '../src/progression.js';
import * as repair from '../src/repair.js';
import * as combat from '../src/combat.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = { skills: load('skills'), wagons: load('wagons'), goods: load('goods') };
progression.init(data);
repair.init(data);
combat.init(data);
const T = combat.TUNING;
const good = data.goods.find((g) => g.id === 'hard_tack');

const mk = (over = {}, ranks = {}) => ({
  level: 1, ranks,
  wagons: [{ uid: 'w1', type_id: 'buckboard', hp: 80, guards: 0, cargo: {}, cash: 500, location: null, trip: {}, ...over }],
});
const always = (v) => () => v;

// startCombat: crew HP, outlaw HP, pay-off price
{
  const s = mk();
  const c = combat.startCombat(s, 'w1', 2, always(0.5));
  const buck = data.wagons.find((w) => w.id === 'buckboard');
  assert.equal(c.playerHp, Math.round(T.playerHpBase + buck.durability * T.playerHpFrac));
  assert.equal(c.outlawHp, 3, 'a gang is one more than its strength');
  assert.equal(c.status, 'active');
  assert.equal(c.payoffCost, T.payoffMin, 'empty wagon pays the minimum');

  const g = combat.startCombat(mk({ type_id: 'farm_wagon', guards: 1 }), 'w1', 1, always(0.5));
  const g0 = combat.startCombat(mk({ type_id: 'farm_wagon', guards: 0 }), 'w1', 1, always(0.5));
  assert.equal(g.playerHp - g0.playerHp, T.guardHp);
  assert.equal(combat.startCombat(s, 'w1', 99, always(0.5)).outlawStrength, 10, 'strength is capped');
}

// pay-off price is 25% of cargo base value, never below the minimum
{
  const cargo = { hard_tack: 1000 };
  const value = 1000 * good.base_price;
  const w = mk({ cargo }).wagons[0];
  assert.equal(combat.payoffCost(w), Math.max(T.payoffMin, Math.round(value * 0.25)));
  assert.equal(T.payoffFrac, 0.25);
  const rich = mk({ cargo: { gold_dust: 200 } }).wagons[0];
  assert.ok(combat.payoffCost(rich) > combat.payoffCost(w), 'valuable cargo costs more to buy off');
  assert.equal(combat.payoffCost(rich, mk({}, { bargaining: 10 })), Math.round(combat.payoffCost(rich) / 2), 'a Shrewd Operator pays half');
}

// payoff action: ends the fight without a counter-attack, then resolve takes the money only
{
  const s = mk({ cargo: { gold_dust: 50 } });
  s.wagons[0].cash = 20000; // enough to cover the pay-off
  const c0 = combat.startCombat(s, 'w1', 3, always(0.5));
  const c = combat.playerAction(c0, 'payoff', always(0));
  assert.equal(c.status, 'paid');
  assert.equal(c.paid, c0.payoffCost);
  assert.equal(c.playerHp, c0.playerHp, 'no counter-attack after paying');
  const cash = s.wagons[0].cash;
  const cargo = { ...s.wagons[0].cargo };
  const res = combat.resolve(s, 'w1', c);
  assert.equal(res.paid, c0.payoffCost);
  assert.equal(res.won, false);
  assert.equal(s.wagons[0].cash, cash - c0.payoffCost);
  assert.deepEqual(s.wagons[0].cargo, cargo, 'cargo untouched');
  assert.equal(s.wagons[0].hp, 80, 'no damage');
  assert.deepEqual(res.cargoLost, {});

  // never takes more than the player has
  const poor = mk({ cargo: { gold_dust: 50 } });
  poor.wagons[0].cash = 10;
  const cp = combat.playerAction(combat.startCombat(poor, 'w1', 3, always(0.5)), 'payoff', always(0));
  assert.equal(combat.resolve(poor, 'w1', cp).paid, 10);
  assert.equal(poor.wagons[0].cash, 0);

  // a finished fight ignores further actions
  assert.equal(combat.playerAction(c, 'shoot', always(0)).status, 'paid');
}

// shooting: the page says whether a shot hit; each hit drops one outlaw; six rounds, and an empty gun is loaded again
{
  const s = mk();
  const miss = always(0.99); // nobody else hits anything
  let c = combat.playerAction(combat.startCombat(s, 'w1', 2, miss), 'fight', miss);
  assert.deepEqual([c.fought, c.rounds, c.ammo, c.playerHp], [true, 0, 6, c.playerMax], 'choosing to fight costs nothing');
  c = combat.playerAction(c, 'shoot', miss, true);
  assert.deepEqual([c.ammo, c.outlawHp, c.last], [5, 2, { hit: true, dropped: 0, dmg: 0 }]);
  c = combat.playerAction(c, 'shoot', always(0), false);
  assert.deepEqual([c.ammo, c.outlawHp, c.last.hit, c.playerMax - c.playerHp], [4, 2, false, c.last.dmg], 'a miss is a miss, whatever the dice; they fire back');
  assert.equal(c.last.dmg, T.outlawDmgBase + 2 * T.outlawDmgPerStrength);
  c = combat.playerAction(combat.playerAction(c, 'shoot', miss, true), 'shoot', always(0), true);
  assert.equal(c.status, 'won'); assert.equal(c.last.dmg, 0, 'nobody is left to fire');

  const empty = { ...combat.startCombat(s, 'w1', 2, miss), ammo: 0 };
  assert.equal(combat.playerAction(empty, 'fight', miss).ammo, T.rounds);
  assert.equal(combat.playerAction(empty, 'shoot', miss, false).ammo, T.rounds - 1);
  assert.equal(combat.playerAction({ ...empty, ammo: 3 }, 'fight', miss).ammo, 3, 'a half-full gun stays as it is');

  // out of time: they fire, and the round is gone
  const late = combat.playerAction(combat.startCombat(s, 'w1', 2, miss), 'late', always(0));
  assert.deepEqual([late.ammo, late.outlawHp, late.last.dmg > 0], [5, 3, true]);
}

// who they are is kept in the save, and nothing but an id
{
  const s = mk(), c = { ...combat.startCombat(s, 'w1', 2, always(0)), gang: 'prairie_rustlers' };
  assert.equal(combat.sanitize(JSON.parse(JSON.stringify(c)), s.wagons).fight.gang, 'prairie_rustlers');
  assert.equal(combat.sanitize({ ...c, gang: '<b>' }, s.wagons).fight.gang, undefined);
}

// ducking: no round spent, about a third of the damage
{
  const s = mk(), c0 = combat.playerAction(combat.startCombat(s, 'w1', 3, always(0)), 'fight');
  const open = combat.playerAction(c0, 'shoot', always(0), false), low = combat.playerAction(c0, 'duck', always(0)), cover = combat.playerAction(c0, 'take_cover', always(0));
  assert.equal(low.ammo, 6); assert.equal(open.ammo, 5);
  assert.equal(low.last.dmg, Math.round(open.last.dmg * T.coverFactor)); assert.equal(cover.last.dmg, low.last.dmg);
}

// guards fire every round, half as well while you duck, and not when you run in mid-fight
{
  const s = mk({ type_id: 'farm_wagon', guards: 2 }), c0 = combat.playerAction(combat.startCombat(s, 'w1', 5, always(0)), 'fight');
  const dropped = (action, rng) => combat.playerAction(c0, action, rng, false).last.dropped;
  assert.equal(dropped('shoot', always(0)), 2); assert.equal(dropped('late', always(0)), 2); assert.equal(dropped('take_cover', always(0)), 2);
  const between = always(T.guardDrop * 0.75);
  assert.equal(dropped('shoot', between), 2); assert.equal(dropped('duck', between), 0); assert.equal(dropped('duck', always(0)), 2);
  const seq = [0.99, 0, 0, 0]; assert.equal(dropped('flee', () => seq.shift() ?? 0), 0);
  const last = combat.playerAction({ ...c0, outlawHp: 1 }, 'duck', always(0));
  assert.deepEqual([last.status, last.last.dmg], ['won', 0], 'a guard can finish it');
}

// fleeing once you have chosen to fight: half the chance
{
  const c0 = combat.startCombat(mk(), 'w1', 2, always(0)), c1 = combat.playerAction(c0, 'fight');
  assert.equal(combat.fleeChance(c1), combat.fleeChance(c0) / 2);
  const roll = always(combat.fleeChance(c0) * 0.75);
  assert.equal(combat.playerAction(c0, 'flee', roll).status, 'fled'); assert.notEqual(combat.playerAction(c1, 'flee', roll).status, 'fled');
}

// what the player is told before choosing agrees with what happens
{
  const c0 = combat.startCombat(mk(), 'w1', 3, always(0)), o = combat.odds(c0);
  const fired = (v) => combat.playerAction(c0, 'late', always(v)).last.dmg > 0;
  assert.ok(fired(o.theirAim - 0.001) && !fired(o.theirAim), 'how often they hit');
  assert.equal(o.hitsLeft, o.hitsMax); assert.ok(combat.odds({ ...c0, playerHp: 1 }).hitsLeft === 1 && combat.odds({ ...c0, playerHp: 0 }).hitsLeft === 0);
  const s = mk({ cargo: { hard_tack: 100 } }), r = combat.resolve(s, 'w1', { ...c0, status: 'lost' });
  assert.equal(r.cargoLost.hard_tack, Math.round(100 * o.cargoShare), 'what losing costs');
}

// a fight is kept in the save, and only a real one
{
  const s = mk({ guards: 1 }), c = combat.playerAction(combat.playerAction(combat.startCombat(s, 'w1', 3, always(0)), 'fight'), 'shoot', always(0.99), true);
  const { fight } = combat.sanitize(JSON.parse(JSON.stringify(c)), s.wagons);
  for (const k of ['wagonUid', 'outlawStrength', 'outlawHp', 'outlawMax', 'playerHp', 'playerMax', 'ammo', 'fought', 'status', 'rounds', 'slower', 'guards', 'payoffCost', 'extraShot']) assert.deepEqual(fight[k], c[k], k);
  assert.equal(fight.ground, undefined); assert.equal(combat.sanitize({ ...c, ground: 'forest' }, s.wagons).fight.ground, 'forest'); assert.equal(combat.sanitize({ ...c, ground: '"><img>' }, s.wagons).fight.ground, undefined);
  assert.deepEqual(combat.sanitize(c, []), {}, 'its wagon is gone'); assert.deepEqual(combat.sanitize(null, s.wagons), {}); assert.deepEqual(combat.sanitize({ ...c, status: 'x' }, s.wagons), {});
  const odd = combat.sanitize({ wagonUid: 'w1', status: 'active', log: ['<img src=x onerror=alert(1)>'], outlawHp: 'NaN', playerHp: -5, ammo: 99, payoffCost: '<b>' }, s.wagons).fight;
  assert.deepEqual([odd.ammo, odd.playerHp, odd.payoffCost], [6, 1, T.payoffMin]); assert.ok(!JSON.stringify(odd).includes('<'), 'no text from a save code');
}

// Take Cover on a map: the board that was shown is the board that is played; every action ends with their answer, and it is kept in the save
{
  const s = mk({ guards: 2 }), dice = (n) => mulberry32(n), c0 = combat.startCombat(s, 'w1', 3, always(0));
  assert.equal(combat.coverGround({ ground: 'desert' }), 'canyon'); assert.equal(combat.coverGround({}), 'canyon'); for (const ground of ['mountain', 'plains', 'forest']) assert.equal(combat.coverGround({ ground }), ground);
  { const m = combat.playerAction({ ...c0, ground: 'mountain' }, 'hide', dice(1), []); assert.equal(m.hide.ground, 'mountain'); assert.deepEqual(combat.sanitize(JSON.parse(JSON.stringify(m)), s.wagons).fight.hide, { ...m.hide, volley: 0 }, 'kept in the save'); }
  const shown = combat.newHide(c0, dice(1)), c1 = combat.playerAction(c0, 'hide', dice(1), [{ x: 4, y: 4, turn: 0 }, { x: 0, y: 0, turn: 0 }, '<b>']);
  assert.deepEqual(c1.hide.outlaws, shown.outlaws); assert.deepEqual([shown.outlaws.length, shown.pieces.length], [4, 6]);
  assert.deepEqual([c1.hide.pieces[0].x, c1.hide.pieces[0].y, c1.hide.phase, c1.fought, c1.rounds], [4, 4, 'you', true, 1]); assert.ok(c1.hide.pieces.every((p) => p.x !== null), 'what was wrong is put anywhere');
  assert.equal(combat.playerAction(c1, 'payoff', dice(2)), c1); assert.equal(combat.playerAction(c1, 'fight', dice(2)), c1); assert.equal(combat.playerAction(c1, 'shoot', dice(2), [9, 9]), c1);
  const { row, col } = c1.hide.outlaws[0], c2 = combat.playerAction(c1, 'shoot', dice(2), [row, col]);
  assert.deepEqual([c2.outlawHp, c2.hide.theirs.length, c2.hide.phase, c1.hide.theirs.length], [3, 3, 'you', 0]);
  assert.equal(combat.fleeChance(c2), combat.fleeChance(c0) / 2);
  assert.equal(combat.playerAction(c2, 'flee', always(0)).status, 'fled');
  const cut = combat.playerAction(c2, 'flee', always(0.99)); assert.deepEqual([cut.status, cut.hide.theirs.length, cut.hide.shots.length], ['active', 6, 1]);
  const { fight } = combat.sanitize(JSON.parse(JSON.stringify(c2)), s.wagons); assert.deepEqual(fight.hide, c2.hide); assert.equal(fight.outlawHp, 3);
  assert.deepEqual(combat.playerAction(fight, 'shoot', dice(3), [3, 5]).hide, combat.playerAction(c2, 'shoot', dice(3), [3, 5]).hide, 'closing the game changes nothing');
  assert.equal(combat.sanitize({ ...c2, hide: { ...c2.hide, pieces: [] } }, s.wagons).fight.hide, undefined);
  let c = c1; for (const o of c1.hide.outlaws) c = combat.playerAction(c, 'shoot', dice(4), [o.row, o.col]);
  assert.deepEqual([c.status, c.outlawHp, combat.resolve(s, 'w1', c).won], ['won', 0, true]);
  c = c1; for (let i = 0; i < 100 && c.status === 'active'; i++) c = combat.playerAction(c, 'flee', always(0.99)); assert.equal(c.status, 'lost');
  const one = combat.playerAction({ ...c0, outlawHp: 1 }, 'hide', dice(5), []); assert.equal(one.hide.outlaws.length, 1, 'only those the shootout left standing');
}

// a Sharpshooter's extra shot in Take Cover: one at most each turn, before they answer, and kept in the save
{
  const s = mk({}, { marksmanship: 10 }), dice = (n) => mulberry32(n), c0 = combat.startCombat(s, 'w1', 3, always(0));
  assert.ok(Math.abs(c0.extraShot - 0.3) < 1e-9); assert.equal(combat.startCombat(mk(), 'w1', 3).extraShot, 0);
  const c1 = combat.playerAction({ ...c0, extraShot: 1 }, 'hide', dice(1), []), empty = [];
  for (let row = 0; row < 4; row++) for (let col = 0; col < c1.hide.cols; col++) if (!c1.hide.outlaws.some((o) => o.row === row && o.col === col)) empty.push([row, col]);
  const c2 = combat.playerAction(c1, 'shoot', dice(2), empty[0]); assert.deepEqual([c2.hide.extra, c2.hide.phase, c2.hide.theirs.length], [true, 'you', 0]);
  const kept = combat.sanitize(JSON.parse(JSON.stringify(c2)), s.wagons).fight; assert.deepEqual(kept.hide, c2.hide);
  const c3 = combat.playerAction(kept, 'shoot', dice(3), empty[1]); assert.deepEqual([c3.hide.extra, c3.hide.theirs.length, c3.hide.phase], [undefined, 4, 'you'], 'then they fire');
  assert.equal(combat.playerAction(c3, 'shoot', dice(4), empty[2]).hide.extra, true, 'and the next turn may have one again');
  assert.equal(combat.playerAction(c2, 'flee', always(0.99)).hide.extra, undefined);
  const last = { ...c1, hide: { ...c1.hide, outlaws: [c1.hide.outlaws[0]] } }, { row, col } = last.hide.outlaws[0];
  const won = combat.playerAction(last, 'shoot', dice(5), [row, col]); assert.deepEqual([won.status, won.hide.extra], ['won', undefined]);
  let n = 0; for (let i = 0; i < 3000; i++) if (combat.playerAction({ ...c1, extraShot: c0.extraShot }, 'shoot', dice(i), empty[0]).hide.extra) n++;
  assert.ok(Math.abs(n / 3000 - 0.3) < 0.03, `${n} in 3000`);
}

// fleeing: succeeds on a low roll, fails (and takes a hit) on a high roll; no skill changes it
{
  const s = mk();
  const c0 = combat.startCombat(s, 'w1', 2, always(0.5));
  const ok = combat.playerAction(c0, 'flee', always(0));
  assert.equal(ok.status, 'fled');
  const bad = combat.playerAction(c0, 'flee', always(0.999));
  assert.equal(bad.status === 'active' || bad.status === 'lost', true);
  assert.ok(bad.log.some((l) => l.includes('cut you off')));

  const rate = (ranks) => {
    const rng = mulberry32(42);
    let fled = 0;
    for (let i = 0; i < 3000; i++) {
      const c = combat.startCombat(mk({}, ranks), 'w1', 5, rng);
      if (combat.playerAction(c, 'flee', rng).status === 'fled') fled++;
    }
    return fled / 3000;
  };
  const base = rate({});
  assert.ok(base > 0.4 && base < 0.8, `flee rate ${base}`);
  assert.equal(rate({ animal_handling: 10 }), base);
}

// resolve: won, lost, fled
{
  const w = mk({ cargo: { hard_tack: 100, gold_dust: 10 } });
  const won = combat.playerAction(combat.startCombat(w, 'w1', 2, always(0)), 'shoot', always(0), true);
  let c = won;
  while (c.status === 'active') c = combat.playerAction(c, 'shoot', always(0), true);
  const cash = w.wagons[0].cash;
  const r = combat.resolve(w, 'w1', c);
  assert.equal(r.won, true);
  assert.ok(r.lootCash > 0 && w.wagons[0].cash === cash + r.lootCash);
  assert.ok(r.damage > 0 && w.wagons[0].hp === 80 - r.damage);
  assert.equal(w.wagons[0].cargo.hard_tack, 100, 'winning keeps the cargo');

  const l = mk({ cargo: { hard_tack: 100 } });
  const lost = { ...combat.startCombat(l, 'w1', 3, always(0.5)), status: 'lost' };
  const rl = combat.resolve(l, 'w1', lost);
  assert.equal(rl.won, false);
  assert.ok(rl.cargoLost.hard_tack >= 35 && l.wagons[0].cargo.hard_tack === 100 - rl.cargoLost.hard_tack);
  assert.ok(rl.damage >= 18);

  const f = mk({ cargo: { hard_tack: 100 } });
  const fled = { ...combat.startCombat(f, 'w1', 3, always(0.5)), status: 'fled' };
  const rf = combat.resolve(f, 'w1', fled);
  assert.ok(rf.cargoLost.hard_tack < rl.cargoLost.hard_tack, 'fleeing costs less cargo than losing');
  assert.ok(rf.damage < rl.damage, 'fleeing costs less damage than losing');

  // hp never goes below 0 or above durability
  const tiny = mk({ hp: 3, cargo: {} });
  combat.resolve(tiny, 'w1', { ...combat.startCombat(tiny, 'w1', 5, always(0.5)), status: 'lost' });
  assert.equal(tiny.wagons[0].hp, 0);
}

// balance regression: seeded, so the numbers are stable. For a player who hits as often as the dice used to (51%): better players win more.
// Small fights are won, big ones are deadly.
{
  const winRate = (type, guards, markLevel, strength, n = 600) => {
    const rng = mulberry32(1000 + strength * 7 + guards);
    let wins = 0;
    for (let i = 0; i < n; i++) {
      const s = mk({ type_id: type, guards }, { marksmanship: markLevel });
      let c = combat.startCombat(s, 'w1', strength, rng), k = 0;
      while (c.status === 'active' && k++ < 100) c = combat.playerAction(c, 'shoot', rng);
      if (c.status === 'won') wins++;
    }
    return wins / n;
  };
  const s1 = winRate('buckboard', 0, 0, 1), s2 = winRate('buckboard', 0, 0, 2), s3 = winRate('buckboard', 0, 0, 3), s4 = winRate('buckboard', 0, 0, 4);
  assert.ok(s1 >= 0.85, `new player vs strength 1: ${s1}`);
  assert.ok(s2 >= 0.75 && s2 <= 0.95, `new player vs strength 2: ${s2}`);
  assert.ok(s3 >= 0.35 && s3 <= 0.62, `new player vs strength 3: ${s3}`);
  assert.ok(s4 <= 0.25, `new player vs strength 4: ${s4}`);
  assert.ok(winRate('buckboard', 0, 3, 3) > s3 + 0.1, 'a Sharpshooter matters');
  assert.ok(winRate('farm_wagon', 1, 2, 4) > winRate('farm_wagon', 0, 2, 4) + 0.1, 'a guard matters');
}

console.log('combat.test.js OK');
