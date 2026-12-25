// The job queue (stuck jobs do not block, reordering), and old saves whose goods or money were with a local agent.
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
import { START_TOWN } from '../src/config.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps']) data[n] = load(n);
for (const m of [stateMod, economy, travel, events, progression, contracts, repair, status, guards, mishaps, sim, world, jobs, upkeep]) m.init(data);
const T = 'denver';
const fresh = (seed = 3) => { const s = stateMod.newGame(seed); sim.start(s); return s; };
const hours = (s, n) => { for (let i = 0; i < n; i++) sim.advance(s, s.clock.hour + 1); };

// ---- the game starts in Denver ----
{
  const s = stateMod.newGame(1);
  assert.equal(START_TOWN, 'denver');
  assert.equal(s.wagons[0].location, 'denver');
  assert.ok(s.towns.denver && s.towns.pueblo, 'Denver and its neighbour are open for trade at the start');
}

// ---- a stuck job no longer holds up the jobs behind it ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = T; w.cargo = { cornmeal: 6, salt_pork: 6 };
  const a = sim.order(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 6, limit: 9999 }).job; // can never be met
  sim.order(s, w.uid, { kind: 'sell', good: 'salt_pork', qty: 6 });
  hours(s, 1);
  assert.equal(w.cargo.salt_pork, undefined, 'the second sale went through in the first hour');
  assert.equal(w.cargo.cornmeal, 6, 'the first is still waiting for its price');
  assert.equal(w.jobs.length, 1);
  assert.equal(w.jobs[0].id, a.id);
  assert.equal(w.jobs[0].status, 'limit');
  // the goods stay on the wagon, and it is free to leave with them
  hours(s, 24);
  assert.equal(w.cargo.cornmeal, 6);
  assert.ok(sim.startTrip(s, w.uid, 'pueblo').ok);
  assert.equal(w.jobs, undefined); assert.equal(w.cargo.cornmeal, 6);
}

// ---- reordering decides who gets the dock time first ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = T; w.cargo = { cornmeal: 40, salt_pork: 40 }; // far more than a buckboard's crew moves in an hour
  const a = sim.order(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 40 }).job;
  const b = sim.order(s, w.uid, { kind: 'sell', good: 'salt_pork', qty: 40 }).job;
  assert.equal(sim.moveOrder(s, w.uid, a.id, -1).ok, false, 'cannot move the first job up');
  assert.equal(sim.moveOrder(s, w.uid, b.id, 1).ok, false, 'or the last job down');
  assert.equal(sim.moveOrder(s, w.uid, b.id, -1).ok, true);
  assert.deepEqual(w.jobs.map((j) => j.id), [b.id, a.id]);
  hours(s, 1);
  assert.ok((w.cargo.salt_pork || 0) < 40 && w.cargo.cornmeal === 40, 'the job moved to the front got the crew');
  assert.equal(sim.moveOrder(s, w.uid, 9999, 1).ok, false);
  assert.equal(sim.order(s, w.uid, { kind: 'store', good: 'cornmeal', qty: 1, limit: 5 }).error, 'INVALID_KIND', 'there are no agents to leave goods with');
}

// ---- a save from when there were local agents: what they held is paid out, once ----
{
  const old = JSON.parse(JSON.stringify(fresh())), base = data.goods.find((g) => g.id === 'silk_ribbons').base_price;
  old.wagons[0].cash = 500;
  old.wagons[0].cargo = { cornmeal: 5 };
  old.wagons[0].jobs = [
    { id: 1, kind: 'store', good: 'cornmeal', qty: 2, total: 2, limit: 9 },
    { id: 2, kind: 'sell', good: 'cornmeal', qty: 3, total: 3, limit: 9999, consign: true },
  ];
  old.holdings = {
    denver: { lots: [{ id: 1, good: 'cornmeal', qty: 10, limit: 9, cost: 3, spoil: 0 }], cash: 120.4 },
    pueblo: { lots: [{ id: 2, good: 'silk_ribbons', qty: 2, limit: 90, cost: 0, spoil: 0 }], cash: 0 }, // no record of the price paid
    omaha: null,
  };
  old.nextLotId = 3;
  const due = Math.round(120.4 + 10 * 3 + 2 * base * 0.5);
  const s = stateMod.migrate(old);
  assert.equal(s.wagons[0].cash, 500 + due);
  assert.equal(s.holdings, undefined); assert.equal(s.nextLotId, undefined);
  assert.equal(s.wagons[0].cargo.cornmeal, 5, 'goods that were still on the wagon stay there');
  assert.deepEqual(s.wagons[0].jobs.map((j) => [j.kind, j.consign]), [['sell', undefined]]);
  assert.match(s.news.at(-1).t, /agents have closed their books and paid you \$/);
  const again = stateMod.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(again.wagons[0].cash, 500 + due, 'paid only once');
  assert.equal(again.news.length, s.news.length);
  hours(s, 48); // and the game carries on
  assert.equal(stateMod.migrate(JSON.parse(JSON.stringify(fresh()))).news.some((n) => /agents/.test(n.t)), false, 'nothing is said when nothing is owed');
}
console.log('queue ok');
