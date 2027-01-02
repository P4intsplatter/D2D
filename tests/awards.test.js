import assert from 'node:assert/strict';
import * as awards from '../src/awards.js';
import { gained } from '../src/progression.js';

const mk = () => ({ level: 1, xp: 0, ranks: {} }), R = awards.RATES;
const after = (f) => { const s = mk(); s.level = 20; f(s); return s.xp; }; // high enough not to level up

// every deed counts toward the level, in proportion
{
  assert.equal(after((s) => awards.forArrival(s, 200)), gained(75)); assert.equal(after((s) => awards.forArrival(s, 0)), 0);
  assert.equal(after((s) => awards.forSale(s, 1000)), gained(100)); assert.equal(after((s) => awards.forDelivery(s, 320)), gained(40));
  assert.equal(after((s) => awards.forLandmark(s)), gained(15));
  assert.equal(after((s) => { for (let i = 0; i < 100; i++) awards.forSale(s, R.payoutPerXp - 1); }), 0, 'a hundred tiny sales give nothing, so they cannot be farmed');
}

// combat: win beats lose/flee, bonus scales with strength, paying off earns nothing
{
  assert.deepEqual([awards.combatXp('won', 1), awards.combatXp('won', 4), awards.combatXp('lost', 4), awards.combatXp('fled', 1), awards.combatXp('paid', 3), awards.combatXp('won', undefined)], [20, 35, 5, 5, 0, 20]);
  for (const how of ['won', 'lost', 'fled', 'paid']) assert.equal(after((s) => awards.forCombat(s, how, 3)), gained(awards.combatXp(how, 3)), how);
}

// level-ups are reported with their points, and the level only goes up
{
  const s = mk(), seen = [];
  let last = s.level;
  for (let i = 0; i < 400; i++) { seen.push(...awards.forArrival(s, 200)); assert.ok(s.level >= last); last = s.level; }
  assert.ok(s.level >= 3, 'level 3 reachable by repeated trips');
  assert.equal(seen.reduce((n, u) => n + u.points, 0), (s.level - 1) * 2);
  assert.equal(awards.describe(seen.slice(0, 1)), 'You reached level 2! That is 2 skill points to spend, under Freight.'); assert.equal(awards.describe([]), '');
}

// bad input is ignored
{
  for (const v of ['abc', -20, 0, NaN, undefined]) assert.equal(after((s) => { awards.forSale(s, v); awards.forDelivery(s, v); awards.forArrival(s, v); }), 0);
}

console.log('awards.test.js OK');
