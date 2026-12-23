import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mulberry32 } from '../src/config.js';
import { daysToHours } from '../src/clock.js';
import * as contracts from '../src/contracts.js';
import * as travel from '../src/travel.js';
import * as world from '../src/world.js';
import * as stateMod from '../src/state.js';
import * as economy from '../src/economy.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'wagons', 'contracts', 'economy', 'skills', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes']) data[n] = load(n);
for (const m of [stateMod, economy, travel, contracts]) m.init(data);

const list = (x, k) => (Array.isArray(x) ? x : Array.isArray(x[k]) ? x[k] : Object.values(x));
const towns = list(data.towns, 'towns');
const goods = list(data.goods, 'goods');
const templates = list(data.contracts, 'contracts');

const mkState = () => ({
  version: 1, seed: 1, level: 1, xp: 0, skills: {},
  wagons: [{ uid: 'w1', type_id: 'buckboard', hp: 100, guards: 0, cargo: {}, cash: 500, location: 'denver', trip: null }],
  towns: {}, contracts: { active: [], available: [] }, clock: { hour: 0, speed: 1 }, log: [],
});

const NOW = 24 * 150; // 30 May 1860
const T = contracts.TUNING;

// the first refresh fills the boards with resolved towns, correct prices and work that can be done in time
{
  const s = mkState();
  contracts.refresh(s, NOW, mulberry32(42));
  const av = s.contracts.available;
  assert.ok(av.length > 10, 'fills the boards');
  assert.equal(new Set(av.map((c) => c.id)).size, av.length, 'unique ids');
  for (const c of av) {
    const tpl = templates.find((t) => t.id === c.tplId);
    const from = towns.find((t) => t.id === c.fromId);
    const to = towns.find((t) => t.id === c.toId);
    assert.ok(from && to && from.id !== to.id, 'towns resolved and distinct');
    if (tpl.from_tag && tpl.from_tag !== 'any') assert.ok(from.tags.includes(tpl.from_tag), 'from_tag matches');
    if (tpl.to_tag && tpl.to_tag !== 'any') assert.ok(to.tags.includes(tpl.to_tag), 'to_tag matches');
    if (tpl.from_makes) assert.ok(economy.produces(c.fromId, c.goodId), 'from_makes: the town makes it');
    const g = goods.find((x) => x.id === c.goodId);
    assert.equal(c.reward, Math.max(1, Math.round(g.base_price * c.qty * (tpl.reward_mult || 1))), 'price formula');
    assert.ok(travel.directMiles(c.fromId, c.toId, NOW) <= c.deadlineDays * T.milesPerDay, 'a road leads there, and the deadline can be met');
  }
  // over a year: never more than a boardful, never the same work twice on one board, and notices hang 1 to 3 weeks
  const first = new Map(), last = new Map(); let busy = 0, seenTowns = new Set();
  for (let d = 1; d <= 365; d++) {
    const now = NOW + 24 * d;
    contracts.refresh(s, now, mulberry32(d));
    const by = new Map();
    for (const c of s.contracts.available) {
      if (!first.has(c.id)) first.set(c.id, d);
      last.set(c.id, d); seenTowns.add(c.fromId);
      by.set(c.fromId, [...(by.get(c.fromId) || []), c.tplId]);
      assert.ok(c.until_h > now && c.until_h <= now + 24 * T.maxDays, 'comes down in time');
    }
    for (const [t, tpls] of by) { assert.ok(tpls.length <= T.perTown, t); assert.equal(new Set(tpls).size, tpls.length, 'no duplicate work'); }
    busy += s.contracts.available.length;
  }
  const lives = [...first].filter(([, d]) => d > 1 && d < 340).map(([id, d]) => last.get(id) - d + 1);
  assert.ok(Math.min(...lives) >= T.minDays && Math.max(...lives) <= T.maxDays, `notices hang ${Math.min(...lives)} to ${Math.max(...lives)} days`);
  assert.ok(busy / 365 > 15, 'the boards stay in use');
}

// loading a save again does not put up more notices; an older save keeps its contracts on their towns' boards
{
  const s = stateMod.newGame(5);
  assert.equal(contracts.posted(s), false);
  contracts.refresh(s, 0, mulberry32(5));
  assert.equal(contracts.posted(stateMod.migrate(JSON.parse(JSON.stringify(s)))), true, 'kept in the save');
  const old = mkState();
  old.contracts.available.push({ id: 'old', tplId: 'x', title: 'Old', goodId: goods[0].id, qty: 1, fromId: 'denver', toId: 'pueblo', reward: 10, deadlineDays: 5, minLevel: 1 });
  contracts.refresh(old, NOW, mulberry32(5));
  assert.ok(old.contracts.available.some((c) => c.id === 'old' && c.until_h > NOW), 'an older notice stays, for a while');
}

// refresh is deterministic for the same rng seed
{
  const a = mkState(), b = mkState();
  contracts.refresh(a, NOW, mulberry32(5));
  contracts.refresh(b, NOW, mulberry32(5));
  assert.deepEqual(a.contracts, b.contracts);
}

// accept: sets the deadline in game hours from game-days, enforces level
{
  const s = mkState();
  contracts.refresh(s, NOW, mulberry32(3));
  const c = s.contracts.available.find((x) => x.minLevel <= 1 && x.deadlineDays != null);
  assert.ok(c, 'some work for a beginner');
  {
    const days = c.deadlineDays;
    s.wagons[0].location = 'kettle_falls';
    assert.match(contracts.accept(s, c.id, NOW).error, /need a wagon in/, 'only where it is posted');
    s.wagons[0].location = c.fromId;
    assert.equal(contracts.accept(s, c.id, c.until_h).ok, false, 'not once it is down');
    const board = contracts.view(s, NOW, c.fromId).available;
    assert.ok(board.length && board.length < s.contracts.available.length && board.some((x) => x.id === c.id), 'a board shows its own town only');
    const r = contracts.accept(s, c.id, NOW);
    assert.equal(r.ok, true);
    const act = s.contracts.active.find((x) => x.id === c.id);
    assert.ok(act && !s.contracts.available.some((x) => x.id === c.id), 'moved to active');
    assert.equal(act.deadlineH, NOW + daysToHours(days));
  }
  assert.equal(contracts.accept(s, 'nope', NOW).ok, false);

  const hi = mkState();
  hi.contracts.available.push({ id: 'hi', tplId: 'x', title: 'Hi', goodId: goods[0].id, qty: 1, fromId: towns[0].id, toId: towns[1].id, reward: 10, deadlineDays: 5, minLevel: 99 });
  const r = contracts.accept(hi, 'hi', NOW);
  assert.equal(r.ok, false);
  assert.equal(contracts.view(hi, NOW).available[0].locked, true);
}

// deliver: success, wrong place, missing cargo, expiry
{
  const s = mkState();
  const gid = goods[0].id;
  s.contracts.active.push({ id: 'a1', tplId: 't', title: 'Run', goodId: gid, qty: 3, fromId: 'denver', toId: towns.find((t) => t.id !== 'denver').id, reward: 120, deadlineDays: 5, minLevel: 1, deadlineH: NOW + 100000 });
  const toId = s.contracts.active[0].toId;

  let r = contracts.deliver(s, 'w1', 'a1', NOW);
  assert.equal(r.ok, false, 'wrong town');

  s.wagons[0].location = toId;
  r = contracts.deliver(s, 'w1', 'a1', NOW);
  assert.equal(r.ok, false, 'no cargo');
  assert.equal(contracts.view(s, NOW).active[0].canDeliver, false);

  s.wagons[0].cargo = { [gid]: 5 };
  assert.equal(contracts.view(s, NOW).active[0].canDeliver, true);
  const cash = s.wagons[0].cash;
  r = contracts.deliver(s, 'w1', 'a1', NOW);
  assert.deepEqual([r.ok, r.reward], [true, 120]);
  assert.equal(s.wagons[0].cash, cash + 120);
  assert.equal(s.wagons[0].cargo[gid], 2);
  assert.equal(s.contracts.active.length, 0);

  // expiry
  s.contracts.active.push({ id: 'a2', tplId: 't2', title: 'Late', goodId: gid, qty: 1, fromId: 'denver', toId, reward: 50, deadlineDays: 1, minLevel: 1, deadlineH: NOW });
  r = contracts.deliver(s, 'w1', 'a2', NOW + 1);
  assert.equal(r.ok, false);
  assert.equal(s.contracts.active.length, 0, 'expired removed');
}

// refresh drops expired active contracts
{
  const s = mkState();
  s.contracts.active.push({ id: 'e', tplId: 'e', title: 'E', goodId: goods[0].id, qty: 1, fromId: 'a', toId: 'b', reward: 1, minLevel: 1, deadlineH: NOW - 1 });
  contracts.refresh(s, NOW, mulberry32(1));
  assert.equal(s.contracts.active.length, 0);
}

// view shape
{
  const s = mkState();
  contracts.refresh(s, NOW, mulberry32(9));
  const v = contracts.view(s, NOW);
  assert.ok(Array.isArray(v.available) && Array.isArray(v.active));
  for (const c of v.available) {
    for (const k of ['id', 'title', 'goodId', 'qty', 'fromName', 'toName', 'reward', 'deadlineH', 'minLevel', 'locked', 'canDeliver']) {
      assert.ok(k in c, `V has ${k}`);
    }
    assert.equal(typeof c.fromName, 'string');
    assert.equal(c.deadlineH, null);
  }
}

console.log('contracts.test.js OK');
