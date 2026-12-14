// The job queue (stuck jobs do not block, reordering) and goods left with a local agent.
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
import * as agent from '../src/agent.js';
import { HOURS_PER_DAY } from '../src/clock.js';
import { START_TOWN } from '../src/config.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps']) data[n] = load(n);
for (const m of [stateMod, economy, travel, events, progression, contracts, repair, status, guards, mishaps, sim, world, jobs, upkeep, agent]) m.init(data);
const good = (id) => data.goods.find((g) => g.id === id);
const T = 'denver';
const fresh = (seed = 3) => { const s = stateMod.newGame(seed); sim.start(s); return s; };
const hours = (s, n) => { for (let i = 0; i < n; i++) sim.advance(s, s.clock.hour + 1); };
const price = (s, g) => economy.getPrice(s, T, g, 'sell');
const boom = (s, g, mult) => { s.towns[T].shock[g] = { mult, until_h: 1e12 }; };

// ---- the game starts in Denver ----
{
  const s = stateMod.newGame(1);
  assert.equal(START_TOWN, 'denver');
  assert.equal(s.wagons[0].location, 'denver');
  assert.ok(s.towns.denver && s.towns.central_city, 'Denver and its neighbour are open for trade at the start');
}

// ---- a stuck job no longer holds up the jobs behind it ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = T; w.cargo = { cornmeal: 6, salt_pork: 6 };
  const a = sim.order(s, w.uid, { kind: 'sell', good: 'cornmeal', qty: 6, limit: 9999 }).job; // can never be met
  const b = sim.order(s, w.uid, { kind: 'sell', good: 'salt_pork', qty: 6 }).job;
  hours(s, 1);
  assert.equal(w.cargo.salt_pork, undefined, 'the second sale went through in the first hour');
  assert.equal(w.cargo.cornmeal, 6, 'the first is still waiting for its price');
  assert.equal(w.jobs.length, 1);
  assert.equal(w.jobs[0].id, a.id);
  assert.equal(w.jobs[0].status, 'limit');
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
}

// ---- consign: a sale that cannot meet its price leaves the goods with an agent and frees the wagon ----
function consigned(over = 1.8, qty = 10, good_ = 'cornmeal') {
  const s = fresh();
  const w = s.wagons[0]; w.location = T; w.cargo = { [good_]: qty }; w.cost = { [good_]: 3 }; w.cash = 100;
  const limit = Math.ceil(price(s, good_) * over);
  sim.order(s, w.uid, { kind: 'sell', good: good_, qty, limit, consign: true });
  return { s, w, limit, good_ };
}
{
  const { s, w, limit } = consigned();
  hours(s, 4);
  assert.equal(w.cargo.cornmeal, undefined, 'the goods left the wagon');
  assert.equal(w.jobs, undefined, 'the wagon has nothing left to do');
  const h = agent.holdingsIn(s, T);
  assert.equal(h.lots.length, 1);
  assert.equal(h.lots[0].qty, 10);
  assert.equal(h.lots[0].limit, limit);
  assert.equal(h.lots[0].cost, 3, 'what you paid is remembered');
  assert.equal(h.cash, 0, 'nothing is sold while the price is out of reach');
  const left = sim.startTrip(s, w.uid, 'central_city'); assert.ok(left.ok, 'the wagon is free to leave');
}

// ---- when the market recovers the agent sells at your price or better, takes 2%, and you collect the rest ----
{
  const { s, w, limit } = consigned(1.8, 10);
  hours(s, 4);
  const lot = agent.holdingsIn(s, T).lots[0];
  boom(s, 'cornmeal', 5); // the market comes back
  assert.ok(price(s, 'cornmeal') >= limit, 'the price now clears the limit');
  const before = agent.holdingsIn(s, T).cash;
  hours(s, 30);
  const h = agent.holdingsIn(s, T);
  assert.equal(h.lots.length, 0, 'sold out');
  assert.ok(h.cash > before + 10, 'the agent took in money');
  // each unit paid at least the limit, and the agent kept 2% of it
  assert.ok(h.cash >= 10 * limit * 0.98 - 1e-6, `proceeds ${h.cash} at least 98% of ${10 * limit}`);
  assert.ok(h.cash <= 10 * price(s, 'cornmeal') * 1.5, 'and nothing absurd');
  const cash0 = w.cash;
  const c = sim.collect(s, w.uid);
  assert.equal(c.ok, true);
  assert.equal(w.cash, cash0 + c.amount);
  assert.ok(c.amount >= Math.floor(10 * limit * 0.98) - 1);
  assert.equal(sim.collect(s, w.uid).ok, false, 'nothing left to collect');
}

// ---- the agent never sells below your price, and sells no faster than a quarter of the dock pace ----
{
  const { s } = consigned(1.8, 30);
  hours(s, 6);
  const lot = agent.holdingsIn(s, T).lots[0];
  boom(s, 'cornmeal', 0.05); // a bust: far below the limit
  hours(s, 24);
  assert.equal(agent.holdingsIn(s, T).lots[0].qty, 30, 'no sales below the limit');
  boom(s, 'cornmeal', 6);
  const before = agent.holdingsIn(s, T).lots[0].qty;
  hours(s, 1);
  const sold = before - (agent.holdingsIn(s, T).lots[0]?.qty ?? 0);
  const cap = Math.ceil((agent.AGENT.paceShare * world.dockRate(s, T)) / good('cornmeal').weight) + 1;
  assert.ok(sold >= 1 && sold <= cap, `sold ${sold} in an hour; pace allows about ${cap}`);
}

// ---- the agent's share of the warehouse is limited; what does not fit stays on the wagon ----
{
  const s = fresh();
  const w = s.wagons[0]; w.location = T;
  const g = good('parlor_organs');
  const room = agent.space(s, T);
  const fit = Math.floor(room.capacity / g.volume);
  assert.ok(fit > 0 && fit < 400, `${fit} organs fit in the agent's share`);
  w.cargo = { parlor_organs: 3 };
  const limit = 5000;
  // fill the share first, then ask to store three more
  s.holdings = { [T]: { lots: [{ id: 1, good: 'parlor_organs', qty: fit, limit: 9999, cost: 0, spoil: 0 }], cash: 0 } };
  sim.order(s, w.uid, { kind: 'store', good: 'parlor_organs', qty: 3, limit });
  hours(s, 3);
  assert.equal(w.cargo.parlor_organs, 3, 'nothing more fits');
  assert.equal(w.jobs[0].status, 'agent_full');
}

// ---- recalling goods puts them back on the wagon (and the wagon\'s own limits apply) ----
{
  const { s, w } = consigned(1.8, 10);
  hours(s, 4);
  const lot = agent.holdingsIn(s, T).lots[0];
  assert.equal(sim.recall(s, w.uid, lot.id, 4).ok, true);
  hours(s, 3);
  assert.equal(w.cargo.cornmeal, 4);
  assert.equal(agent.holdingsIn(s, T).lots[0].qty, 6);
  assert.equal(sim.recall(s, w.uid, lot.id, 7).ok, false, 'cannot recall more than is held');
  assert.equal(sim.recall(s, w.uid, 999, 1).ok, false);
  // a new price for what is left
  assert.equal(sim.setLotPrice(s, T, lot.id, 4).ok, true);
  assert.equal(agent.holdingsIn(s, T).lots[0].limit, 4);
}

// ---- goods spoil in the warehouse like goods on a wagon ----
{
  const perish = data.goods.find((g) => g.id === 'havana_cigars'); // spoils 3% a day
  const { s } = consigned(1.8, 40, perish.id);
  hours(s, 6);
  const q0 = agent.holdingsIn(s, T).lots[0].qty;
  hours(s, HOURS_PER_DAY * 20);
  const l = agent.holdingsIn(s, T).lots[0];
  assert.ok(!l || l.qty < q0, 'some spoiled');
}

// ---- saved and loaded: the agent keeps working, and time can be skipped without changing the result ----
{
  const mk = () => { const x = consigned(1.8, 12); hours(x.s, 4); return x.s; };
  const a = mk(), b = mk();
  boom(a, 'cornmeal', 6); boom(b, 'cornmeal', 6);
  const saved = stateMod.migrate(JSON.parse(JSON.stringify(a)));
  assert.deepEqual(saved.holdings, a.holdings, 'holdings are saved');
  assert.ok(saved.nextLotId >= 2);
  sim.start(saved); // what loading does: make sure the hourly work clock is running
  const target = a.clock.hour + HOURS_PER_DAY * 5;
  sim.advance(a, target);
  for (let h = b.clock.hour + 1; h <= target; h++) sim.advance(b, h);
  assert.deepEqual(a, b, 'one jump equals hour by hour with an agent at work');
  sim.advance(saved, target);
  assert.deepEqual(stateMod.migrate(saved), stateMod.migrate(a), 'a loaded save carries on identically');
  assert.equal(agent.holdingsIn(a, T).lots.length, 0);
}

// ---- collecting needs a wagon in that town ----
{
  const { s, w } = consigned(1.8, 5);
  hours(s, 4); boom(s, 'cornmeal', 6); hours(s, 20);
  const away = { ...structuredClone(w), uid: 'wagon_2', location: 'central_city', cash: 0, cargo: {}, jobs: undefined };
  s.wagons.push(away);
  assert.equal(sim.collect(s, 'wagon_2').ok, false, 'a wagon elsewhere cannot collect');
  assert.equal(sim.collect(s, w.uid).ok, true);
}
console.log('agent ok');
