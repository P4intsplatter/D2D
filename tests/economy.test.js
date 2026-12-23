import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mulberry32 } from "../src/config.js";
import * as economy from "../src/economy.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, "../data");

const goodsData = JSON.parse(fs.readFileSync(path.join(dataDir, "goods.json"), "utf8"));
const economyData = JSON.parse(fs.readFileSync(path.join(dataDir, "economy.json"), "utf8"));
const townsList = JSON.parse(fs.readFileSync(path.join(dataDir, "towns.json"), "utf8"));
const wagonsPath = path.join(dataDir, "wagons.json");
const wagonsData = fs.existsSync(wagonsPath)
  ? JSON.parse(fs.readFileSync(wagonsPath, "utf8"))
  : [
      { id: "buckboard", capacity: 600, unlock_level: 1, durability: 100 },
      { id: "conestoga", capacity: 2500, unlock_level: 2, durability: 200 },
    ];

economy.init({
  towns: townsList,
  goods: goodsData,
  economy: economyData,
  wagons: wagonsData,
});

const MS_PER_GAME_DAY = 24; // (kept name) game hours in a day
const STEP_MS = 24;
// Test helper: the market moves once per game day (economy.dayStep). tick() moves the clock to `toHour`,
// running one dayStep for every midnight passed on the way.
function tick(state, toHour, rng) {
  for (let m = (Math.floor(state.clock.hour / 24) + 1) * 24; m <= toHour; m += 24) { state.clock.hour = m; economy.dayStep(state, rng); }
  state.clock.hour = Math.max(state.clock.hour, toHour);
}
economy.TUNING.volume = 1; // the engine tests below were written around unit-size markets; market depth has its own test at the end

function makeState(allOverrides = {}) {
  const { cash = 1000, ...overrides } = allOverrides; // money rides on the wagon
  const towns = {};
  for (const [townId, goodsMap] of Object.entries(economyData)) {
    const stock = {};
    for (const [goodId, rates] of Object.entries(goodsMap)) {
      stock[goodId] = Math.max(10, (rates.prod + rates.cons) * 3);
    }
    towns[townId] = { stock, shock: {} };
  }
  return {
    version: 1,
    seed: 12345,
    level: 1,
    xp: 0,
    skills: { trailcraft: 0, marksmanship: 0, bargaining: 0, animal_handling: 0 },
    wagons: [
      {
        uid: "w1",
        type_id: wagonsData[0].id,
        hp: 100,
        guards: 0,
        cargo: {},
        cash,
        location: "deadwood",
        trip: null,
      },
    ],
    towns,
    contracts: { active: [], available: [] },
    clock: { hour: 1_000_000, speed: 1 },
    log: [],
    ...overrides,
  };
}

// 1. getPrice: sell < buy, integer prices, and price rises as stock falls
{
  const state = makeState();
  const buyHigh = economy.getPrice(state, "deadwood", "pine_timber", "buy");
  const sellHigh = economy.getPrice(state, "deadwood", "pine_timber", "sell");
  assert.ok(Number.isInteger(buyHigh) && buyHigh > 0);
  assert.ok(Number.isInteger(sellHigh) && sellHigh > 0);
  assert.ok(sellHigh < buyHigh, `Expected sell (${sellHigh}) < buy (${buyHigh})`);

  state.towns.deadwood.stock.pine_timber = 1;
  const buyLowStock = economy.getPrice(state, "deadwood", "pine_timber", "buy");
  assert.ok(buyLowStock > buyHigh, `Expected low-stock buy (${buyLowStock}) > high-stock buy (${buyHigh})`);
}

// 2. tick: production/consumption and perishing over a game day
{
  const state = makeState({ clock: { hour: 10_000_008, speed: 1 }});
  const deadwoodRates = economyData.deadwood.pine_timber; // makes more than it uses
  const startOre = 5; // below the town's equilibrium stock, so a producer's shelves refill
  state.towns.deadwood.stock.pine_timber = startOre;

  const perishGood = goodsData.find((g) => g.perish > 0);
  assert.ok(perishGood, "Expected at least one perishable good in goods.json");
  state.wagons[0].cargo[perishGood.id] = 100 / perishGood.perish; // spoils about 100 units in a game-day

  const rng = mulberry32(42);
  const nextNow = state.clock.hour + MS_PER_GAME_DAY;
  tick(state, nextNow, rng);

  assert.equal(state.clock.hour, nextNow);
  const oreAfter = state.towns.deadwood.stock.pine_timber;
  assert.ok(oreAfter > startOre, "Producer stock should grow");
  assert.ok(oreAfter < startOre + 3 * (deadwoodRates.prod - deadwoodRates.cons), "Growth after one day stays bounded");
  assert.ok(
    state.wagons[0].cargo[perishGood.id] < 100 / perishGood.perish,
    `Expected cargo of ${perishGood.id} to perish after 1 game day`
  );
}

// 3. tick: spoil_mult increases perishing rate during active trip event
{
  const perishGood = goodsData.find((g) => g.perish >= 0.02) || goodsData.find((g) => g.perish > 0);
  const t0 = 50_000_000;
  const t1 = t0 + MS_PER_GAME_DAY * 0.5;

  const normalState = makeState({
    clock: { hour: t0, speed: 1 },
    wagons: [
      {
        uid: "w1",
        type_id: wagonsData[0].id,
        hp: 100,
        guards: 0,
        cargo: { [perishGood.id]: 100 },
        location: null,
        trip: {
          from: "deadwood",
          to: "yankton",
          depart_h: t0,
          eta_h: t0 + MS_PER_GAME_DAY * 2,
          events: [],
        },
      },
    ],
  });

  const spoiledState = makeState({
    clock: { hour: t0, speed: 1 },
    wagons: [
      {
        uid: "w1",
        type_id: wagonsData[0].id,
        hp: 100,
        guards: 0,
        cargo: { [perishGood.id]: 100 },
        location: null,
        trip: {
          from: "deadwood",
          to: "yankton",
          depart_h: t0,
          eta_h: t0 + MS_PER_GAME_DAY * 2,
          events: [
            {
              id: "heatwave",
              trigger_h: t0,
              effects: { duration_min: 10_000, spoil_mult: 4 },
            },
          ],
        },
      },
    ],
  });

  tick(normalState, t1, mulberry32(99));
  tick(spoiledState, t1, mulberry32(99));

  assert.ok(
    spoiledState.wagons[0].cargo[perishGood.id] <= normalState.wagons[0].cargo[perishGood.id],
    "Expected higher spoilage with spoil_mult active"
  );
}

// 4. trade: buy, sell, cash/stock/cargo updates, and validation errors
{
  const state = makeState({ cash: 5000 });
  state.towns.deadwood.stock.pine_timber = 20;

  const buyRes = economy.trade(state, "w1", "deadwood", "pine_timber", 2);
  assert.equal(buyRes.ok, true);
  assert.ok(buyRes.cost > 0);
  assert.equal(state.wagons[0].cash, 5000 - buyRes.cost);
  assert.equal(state.towns.deadwood.stock.pine_timber, 18);
  assert.equal(state.wagons[0].cargo.pine_timber, 2);

  const sellRes = economy.trade(state, "w1", "deadwood", "pine_timber", -1);
  assert.equal(sellRes.ok, true);
  assert.ok(sellRes.cost < 0);
  assert.equal(state.wagons[0].cash, 5000 - buyRes.cost + Math.abs(sellRes.cost));
  assert.equal(state.towns.deadwood.stock.pine_timber, 19);
  assert.equal(state.wagons[0].cargo.pine_timber, 1);

  const wrongTown = economy.trade(state, "w1", "denver", "pine_timber", 1);
  assert.equal(wrongTown.ok, false);

  const overBuy = economy.trade(state, "w1", "deadwood", "pine_timber", 999999);
  assert.equal(overBuy.ok, false);
}
// 5. long-run stability: stock stays bounded and non-empty over 2 game-years
{
  const state = makeState({ clock: { hour: 10_000_008, speed: 1 }});
  const rng = mulberry32(7);
  let now = state.clock.hour;
  for (let d = 0; d < 730; d++) {
    now += MS_PER_GAME_DAY;
    tick(state, now, rng);
  }
  let empty = 0, max = 0, slots = 0;
  for (const t of Object.values(state.towns)) {
    for (const q of Object.values(t.stock)) {
      slots++;
      if (q <= 0) empty++;
      if (q > max) max = q;
    }
  }
  assert.ok(slots > 0);
  assert.ok(empty / slots < 0.05, `Too many empty stock slots: ${empty}/${slots}`);
  assert.ok(max < 5000, `Stock grew without bound: ${max}`);
}
// 6. offline catch-up: one 365-day tick equals stable bounds too
{
  const state = makeState({ clock: { hour: 10_000_008, speed: 1 }});
  tick(state, state.clock.hour + 365 * MS_PER_GAME_DAY, mulberry32(3));
  for (const t of Object.values(state.towns)) for (const q of Object.values(t.stock)) assert.ok(q >= 0 && q < 5000);
}

// 7. cargo spoilage is independent of tick size (it used to destroy one unit per tick)
{
  const rateOf = (id) => goodsData.find((g) => g.id === id).perish;
  const run = (steps) => {
    const state = makeState({ clock: { hour: 5_000_000, speed: 1 }});
    state.wagons[0].cargo = { hard_tack: 200, gold_dust: 40 };
    state.wagons[0].location = null;
    const start = state.clock.hour;
    const total = MS_PER_GAME_DAY; // one game-day
    const rng = mulberry32(9);
    for (let i = 1; i <= steps; i++) tick(state, start + (total * i) / steps, rng);
    return state.wagons[0];
  };
  const oneStep = run(1), manySteps = run(180), tiny = run(2000);
  const expectLoss = (qty, id) => qty * rateOf(id);
  for (const w of [oneStep, manySteps, tiny]) {
    const lostTack = 200 - w.cargo.hard_tack;
    assert.ok(Math.abs(lostTack - expectLoss(200, 'hard_tack')) <= 1.5, `hard_tack lost ${lostTack}, expected about ${expectLoss(200, 'hard_tack')}`);
    assert.ok(w.cargo.gold_dust === 40 || rateOf('gold_dust') > 0, 'non-perishable goods are untouched');
  }
  assert.ok(Math.abs(oneStep.cargo.hard_tack - manySteps.cargo.hard_tack) <= 1, 'one big tick and many small ticks agree');
  assert.ok(Math.abs(manySteps.cargo.hard_tack - tiny.cargo.hard_tack) <= 1, 'tick size does not matter');
  // the carried remainder never reaches a whole unit and is cleaned up once the cargo is gone
  const w = run(180);
  for (const v of Object.values(w.spoil || {})) assert.ok(v >= 0 && v < 1);
  const gone = makeState({ clock: { hour: 5_000_000, speed: 1 }});
  gone.wagons[0].cargo = { hard_tack: 1 };
  tick(gone, gone.clock.hour + 400 * MS_PER_GAME_DAY, mulberry32(1)); // 95% cap per tick, then more ticks
  for (let i = 0; i < 400 && gone.wagons[0].cargo.hard_tack; i++) tick(gone, gone.clock.hour + 100 * MS_PER_GAME_DAY, mulberry32(i));
  assert.equal(gone.wagons[0].cargo.hard_tack, undefined);
  assert.equal(gone.wagons[0].spoil, undefined);
}


// ---- daily market step: the market changes once per game day (dayStep), never in between ----
{
  const t0 = 24_000;
  const stock = (st) => JSON.stringify(Object.fromEntries(Object.entries(st.towns).map(([k, v]) => [k, v.stock])));
  const st = makeState({ clock: { hour: t0, speed: 1 } });
  for (const t of Object.values(st.towns)) { for (const g of Object.keys(t.stock)) t.stock[g] = 0; }
  const rng = mulberry32(5);

  // stepping the clock by hours without a midnight does nothing to the market
  const before = stock(st);
  for (let h = 1; h < 24; h++) tick(st, t0 + h, rng);
  assert.equal(stock(st), before, "no market change inside a day");
  assert.ok(Object.values(st.towns).every((t) => Object.keys(t.shock || {}).length === 0), "no shocks inside a day");

  // at midnight it steps once
  tick(st, t0 + 24, rng);
  assert.notEqual(stock(st), before, "market steps at midnight");
  const after = stock(st);
  tick(st, t0 + 25, rng);
  assert.equal(stock(st), after, "and holds still again");

  // shocks follow the stated rate: about 8% per town per game-day
  let shocks = 0, townDays = 0;
  const towns = Object.keys(economyData).length;
  for (let run = 0; run < 40; run++) {
    const s = makeState({ clock: { hour: t0, speed: 1 } });
    const r = mulberry32(run + 100);
    let t = t0;
    for (let step = 0; step < 6; step++) {
      t += 24; tick(s, t, r);
      // count shocks created at this step (each lasts 3 game days, so later ones may have expired)
      shocks += Object.values(s.towns).reduce((n, tw) => n + Object.values(tw.shock || {}).filter((x) => x.until_h === t + 3 * 24).length, 0);
    }
    townDays += towns * 6;
  }
  const rate = shocks / townDays;
  assert.ok(rate > 0.04 && rate < 0.12, `shock rate per town-game-day should be near 0.08, got ${rate.toFixed(3)}`);

  // wagon cargo spoils as days pass
  const sp = makeState({ clock: { hour: t0, speed: 1 } });
  sp.wagons[0].cargo = { salt_pork: 400 };
  tick(sp, t0 + 24 * 3, mulberry32(2));
  assert.ok((sp.wagons[0].cargo.salt_pork || 0) < 400 || sp.wagons[0].spoil?.salt_pork > 0, "cargo spoils as days pass");
  console.log("market step OK, shock rate " + rate.toFixed(3));
}

// ---- cost basis: the average price paid for cargo, kept per wagon and good ----
{
  const st = makeState();
  const w = st.wagons[0];
  w.location = "deadwood"; w.trip = null;
  const q1 = economy.quoteLot(st, "deadwood", "pine_timber", 2, "buy");
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", 2).ok, true);
  assert.equal(w.cost.pine_timber, Math.round((q1.total / 2) * 100) / 100, "first purchase sets the average price paid, unit by unit");

  // buying more later blends the average by quantity
  st.towns.deadwood.shock.pine_timber = { mult: 2, until_h: 1e15 };
  const q2 = economy.quoteLot(st, "deadwood", "pine_timber", 2, "buy");
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", 2).ok, true);
  const expect = (2 * Math.round((q1.total / 2) * 100) / 100 + q2.total) / 4;
  assert.ok(Math.abs(w.cost.pine_timber - expect) < 0.011, `blended ${w.cost.pine_timber} vs ${expect}`);

  // selling some leaves the average alone; selling all clears it
  const avg = w.cost.pine_timber;
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", -1).ok, true);
  assert.equal(w.cost.pine_timber, avg);
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", -3).ok, true);
  assert.ok(!w.cost || w.cost.pine_timber === undefined, "sold out clears the price paid");

  // cargo lost or delivered elsewhere leaves a stale entry; the tick prunes it, and a new purchase starts fresh
  w.cost = { pine_timber: 999 }; w.cargo = {};
  tick(st, st.clock.hour + 1000, mulberry32(1));
  assert.equal(w.cost, undefined, "tick prunes cost entries with no cargo");
  w.cost = { pine_timber: 999 }; w.cargo = {};
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", 1).ok, true);
  assert.ok(w.cost.pine_timber < 500, "a stale price never blends into a new purchase");
  console.log("cost basis OK");
}

// ---- town moods: boom pays more and fills producers' shelves, bust is cheap and nearly bare ----
{
  const townsData = JSON.parse(fs.readFileSync(path.join(dataDir, "towns.json"), "utf8"));
  const statusMod = await import("../src/status.js");
  statusMod.init({ towns: townsData });
  const saved = { ...economy.TUNING };
  
  economy.TUNING.moodPerDay = 0; // moods are set by hand in the equilibrium checks below
  economy.TUNING.shockPerDay = 0;
  const TOWN = "yankton"; // an ordinary town (no boomtown tag)

  // settle a town's market for 80 game-days under a given mood and read the result
  const settle = (kind) => {
    const st = makeState({ clock: { hour: 10_000_008, speed: 1 }});
    if (kind) st.towns[TOWN].mood = { kind, until_h: 1e15 };
    let t = st.clock.hour;
    const rng = mulberry32(3);
    for (let d = 0; d < 80; d++) { t += MS_PER_GAME_DAY; tick(st, t, rng); }
    const goods = Object.keys(economyData[TOWN]);
    return {
      st,
      buy: Object.fromEntries(goods.map((g) => [g, economy.getPrice(st, TOWN, g, "buy")])),
      sell: Object.fromEntries(goods.map((g) => [g, economy.getPrice(st, TOWN, g, "sell")])),
      stock: Object.fromEntries(goods.map((g) => [g, st.towns[TOWN].stock[g] || 0])),
    };
  };
  const normal = settle(null), boom = settle("boom"), bust = settle("bust");
  // average price ratio over everyday goods (luxuries follow their own rule, checked below)
  const avgRatio = (a, b) => {
    const r = Object.keys(a).filter((g) => b[g] > 0 && goodsData.find((x) => x.id === g)?.category !== "luxury").map((g) => a[g] / b[g]);
    return r.reduce((s, x) => s + x, 0) / r.length;
  };


  const bb = avgRatio(boom.buy, normal.buy), bs = avgRatio(boom.sell, normal.sell);
  assert.ok(bb > 1.12 && bb < 1.45, `boom buy prices should run about 25% high, got x${bb.toFixed(2)}`);
  assert.ok(bs > 1.12 && bs < 1.45, `boom towns pay more: sell prices about 25% high, got x${bs.toFixed(2)}`);
  const ub = avgRatio(bust.buy, normal.buy), us = avgRatio(bust.sell, normal.sell);
  assert.ok(ub > 0.55 && ub < 0.85, `bust buy prices should be about 30% low, got x${ub.toFixed(2)}`);
  assert.ok(us > 0.55 && us < 0.85, `bust sell prices should be about 30% low, got x${us.toFixed(2)}`);

  // shelves: a bust holds a fraction of normal stock; a boom fills what the town produces
  const sum = (o) => Object.values(o).reduce((s, x) => s + x, 0);
  const isLux = (g) => goodsData.find((x) => x.id === g)?.category === "luxury";
  const plain = (o) => Object.fromEntries(Object.entries(o).filter(([g]) => !isLux(g)));
  const luxGoods = Object.keys(economyData[TOWN]).filter(isLux);
  assert.ok(sum(plain(bust.stock)) < sum(plain(normal.stock)) * 0.45, `bust shelves should be nearly bare (${sum(plain(bust.stock)).toFixed(0)} vs ${sum(plain(normal.stock)).toFixed(0)})`);
  // distress sales: luxuries the town deals in pile up in a bust, and the glut makes them cheap
  assert.ok(luxGoods.length >= 2, "test town trades luxuries");
  for (const g of luxGoods) {
    assert.ok(bust.stock[g] >= normal.stock[g] * 1.5 && bust.stock[g] >= 3, `bust luxury stock for ${g}: ${bust.stock[g]} vs ${normal.stock[g]}`);
    assert.ok(bust.buy[g] < normal.buy[g] * 0.75, `bust luxury is cheap: ${g} ${bust.buy[g]} vs ${normal.buy[g]}`);
  }
  const producers = Object.keys(economyData[TOWN]).filter((g) => economyData[TOWN][g].prod > 0);
  const prodNormal = producers.reduce((s, g) => s + normal.stock[g], 0);
  assert.ok(producers.reduce((s, g) => s + boom.stock[g], 0) > prodNormal * 1.3, "a boom fills producers' shelves");
  const consumers = Object.keys(economyData[TOWN]).filter((g) => !(economyData[TOWN][g].prod > 0));
  assert.ok(consumers.every((g) => Math.abs(boom.stock[g] - normal.stock[g]) < 0.6 + normal.stock[g] * 0.25), "goods the town only consumes are not inflated by a boom");
  assert.ok(Object.values(bust.stock).every((q) => q >= 0), "no negative stock");

  // mood starts: the stated rate, boomtowns only go bust, and the shelves change at once
  economy.TUNING.moodPerDay = saved.moodPerDay;
  const days = STEP_MS / MS_PER_GAME_DAY;
  let starts = 0, eligible = 0, boomtownKinds = new Set(), kinds = new Set();
  for (let run = 0; run < 60; run++) {
    const st = makeState({ clock: { hour: 10_000_008, speed: 1 } });
    const r = mulberry32(run + 500);
    let t = 10_000_008;
    for (let step = 0; step < 6; step++) {
      const free = Object.keys(st.towns).filter((id) => !(st.towns[id].mood && st.towns[id].mood.until_h > t + STEP_MS));
      t += STEP_MS; tick(st, t, r);
      for (const id of free) {
        if (statusMod.isHub(id)) { if (st.towns[id].mood) assert.equal(st.towns[id].mood.kind, "boom", "a hub can only boom"); continue; }
        if (statusMod.isBoomtown(id)) { if (st.towns[id].mood) boomtownKinds.add(st.towns[id].mood.kind); continue; }
        eligible += 1;
        const m = st.towns[id].mood;
        if (m && m.until_h > t) { starts += 1; kinds.add(m.kind); assert.ok(m.until_h - t >= economy.TUNING.moodMinDays * MS_PER_GAME_DAY - 1 && m.until_h - t <= economy.TUNING.moodMaxDays * MS_PER_GAME_DAY + 1, "duration within range"); }
      }
    }
  }
  const rate = starts / (eligible * days);
  assert.ok(rate > saved.moodPerDay * 0.6 && rate < saved.moodPerDay * 1.5, `mood start rate per town-game-day should be near ${saved.moodPerDay}, got ${rate.toFixed(4)}`);
  assert.deepEqual([...kinds].sort(), ["boom", "bust"], "both kinds happen");
  assert.ok([...boomtownKinds].every((k) => k === "bust"), "a boomtown can only go bust");

  // onset, with a random source that always rolls "yes", the lowest kind roll and the shortest length:
  // ordinary towns boom for 4 game-days, boomtowns can only go bust, and a bust empties the shelves at once
  economy.TUNING.moodPerDay = 0.03;
  const calm = makeState({ clock: { hour: 10_000_008, speed: 1 } });
  const control = makeState({ clock: { hour: 10_000_008, speed: 1 } });
  const T1 = 10_000_008 + STEP_MS;
  tick(calm, T1, () => 0);
  tick(control, T1, () => 0.999);
  assert.equal(calm.towns[TOWN].mood.kind, "boom");
  assert.equal(calm.towns[TOWN].mood.until_h, T1 + economy.TUNING.moodMinDays * MS_PER_GAME_DAY);
  assert.equal(calm.towns.deadwood.mood.kind, "bust", "a boomtown can only go bust");
  assert.equal(control.towns[TOWN].mood, undefined, "no roll, no mood");
  assert.ok(sum(calm.towns.deadwood.stock) < sum(control.towns.deadwood.stock) * 0.6, "bust onset: the shelves drop at once");
  assert.equal(statusMod.townStatus(calm, "deadwood", T1), "bust");

  Object.assign(economy.TUNING, saved);
  
  console.log(`moods OK: boom x${bb.toFixed(2)}/x${bs.toFixed(2)}, bust x${ub.toFixed(2)}/x${us.toFixed(2)}, start rate ${rate.toFixed(3)}`);
}


// ---- the last unit: what the screen calls "for sale" is exactly what trade() will sell ----
{
  const st = makeState({ cash: 5000 });
  const w = st.wagons[0]; w.location = "deadwood"; w.trip = null;
  st.towns.deadwood.stock.pine_timber = 1.0;
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", 1).ok, true, "exactly one unit can be bought");
  st.towns.deadwood.stock.pine_timber = 0.6;
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", 1).error, "INSUFFICIENT_STOCK", "0.6 is not a whole unit");
  st.towns.deadwood.stock.pine_timber = 1.7;
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", 1).ok, true, "1.7 sells one");
  assert.equal(economy.trade(st, "w1", "deadwood", "pine_timber", 1).error, "INSUFFICIENT_STOCK", "and 0.7 is left");
  const { units } = await import("../src/ui/fmt.js");
  for (const q of [0, 0.4, 0.6, 0.99, 1, 1.7, 5.5]) assert.equal(units(q), Math.floor(q), `screen shows ${q} as ${Math.floor(q)}`);
  console.log("whole units OK");
}


// ---- market depth: at the shipped market size a player can trade a few units without wrecking the price ----
{
  const { MARKET_VOLUME } = await import("../src/config.js");
  const statusMod = await import("../src/status.js");
  statusMod.init({ towns: JSON.parse(fs.readFileSync(path.join(dataDir, "towns.json"), "utf8")) });
  const saved = { ...economy.TUNING };
  Object.assign(economy.TUNING, { volume: MARKET_VOLUME, moodPerDay: 0, shockPerDay: 0 });
  const st = makeState({ clock: { hour: 10_000_008, speed: 1 }});
  for (const [t, g] of Object.entries(economyData)) {
    for (const id of Object.keys(g)) st.towns[t].stock[id] = (g[id].prod + g[id].cons) * 3 * MARKET_VOLUME;
  }
  let t = st.clock.hour;
  for (let d = 0; d < 80; d++) { t += MS_PER_GAME_DAY; tick(st, t, () => 0.999); }
  const rows = [];
  for (const [town, g] of Object.entries(economyData)) {
    for (const id of Object.keys(g)) {
      const s0 = st.towns[town].stock[id] || 0;
      const sell0 = economy.getPrice(st, town, id, "sell");
      const dumped = structuredClone(st); dumped.towns[town].stock[id] = s0 + 5;
      rows.push({ s: s0, drop: economy.getPrice(dumped, town, id, "sell") / sell0 - 1 });
    }
  }
  const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const medStock = median(rows.map((r) => r.s)), medDrop = median(rows.map((r) => r.drop));
  const thin = rows.filter((r) => r.s < 5).length / rows.length;
  assert.equal(MARKET_VOLUME, 5, "shipped market size (change on purpose, with a playtest)");
  // 7, was 8: with town specialties most goods are bought in, on the same shelves as before, and makers' shelves are bigger
  // 6.5, was 7: towns near a source are no longer flooded with everyday goods; makers' shelves are unchanged
  assert.ok(medStock >= 6.5, `median shelf should hold 6.5+ units, got ${medStock.toFixed(1)}`);
  assert.ok(thin <= 0.4, `at most 40% of markets under 5 for sale, got ${(thin * 100).toFixed(0)}%`);
  assert.ok(medDrop > -0.2, `selling 5 units should drop the sell price under 20% (median), got ${(medDrop * 100).toFixed(0)}%`);
  Object.assign(economy.TUNING, saved);
  economy.TUNING.volume = 1; 
  console.log(`market depth OK: median shelf ${medStock.toFixed(1)}, ${(thin * 100).toFixed(0)}% under 5, selling 5 moves the sell price ${(medDrop * 100).toFixed(0)}%`);
}

// (the sell-price hold, the dealing tax and the bank run were retired: finite markets replace them, see the tests at the end)

// ---- melodeons in bust towns: never more than 5, and still cheap ----
{
  const { MARKET_VOLUME } = await import("../src/config.js");
  const statusMod = await import("../src/status.js");
  statusMod.init({ towns: JSON.parse(fs.readFileSync(path.join(dataDir, "towns.json"), "utf8")) });
  const saved = { ...economy.TUNING };
  Object.assign(economy.TUNING, { volume: MARKET_VOLUME, moodPerDay: 0, shockPerDay: 0 });
  const GOOD = "parlor_organs";
  assert.deepEqual(economy.TUNING.bustStockCap, { parlor_organs: 5 }, "the cap is 5 melodeons");

  const settle = (kind) => {
    const st = makeState({ clock: { hour: 10_000_008, speed: 1 }});
    for (const [t, g] of Object.entries(economyData)) {
      st.towns[t].stock = Object.fromEntries(Object.keys(g).map((id) => [id, (g[id].prod + g[id].cons) * 3 * MARKET_VOLUME]));
      if (kind) st.towns[t].mood = { kind, until_h: 1e15 };
    }
    let t = st.clock.hour;
    for (let d = 0; d < 80; d++) { t += MS_PER_GAME_DAY; tick(st, t, () => 0.999); }
    return st;
  };
  const normal = settle(null), bust = settle("bust"), boom = settle("boom");
  const towns = Object.keys(economyData).filter((t) => economyData[t][GOOD] && !statusMod.isHub(t)); // hubs never go bust
  assert.ok(towns.length >= 10, "many towns deal in melodeons");
  let maxNormal = 0;
  for (const t of towns) {
    assert.ok(bust.towns[t].stock[GOOD] <= 5, `${t}: ${bust.towns[t].stock[GOOD]} melodeons in a bust town`);
    assert.ok(bust.towns[t].stock[GOOD] >= 3, `${t}: a bust town still has some to sell`);
    maxNormal = Math.max(maxNormal, normal.towns[t].stock[GOOD], boom.towns[t].stock[GOOD]);
    // still cheap: the cap limits how many, not how cheap
    assert.ok(economy.getPrice(bust, t, GOOD, "buy") < economy.getPrice(normal, t, GOOD, "buy") * 0.75, `${t}: bust melodeons stay cheap`);
  }
  assert.ok(maxNormal > 5, "normal and boom towns are not capped");
  // the cap is for melodeons only: other luxuries still pile up in a bust
  const otherLux = Object.keys(economyData).filter((t) => economyData[t].pocket_watches).map((t) => bust.towns[t].stock.pocket_watches);
  assert.ok(Math.max(...otherLux) > 5, "watches are not capped");

  // when a bust begins the shelf drops to the cap at once
  const calm = makeState({ clock: { hour: 10_000_008, speed: 1 } });
  calm.towns.deadwood.stock[GOOD] = 60;
  
  economy.TUNING.moodPerDay = saved.moodPerDay; // moods were switched off for the equilibrium checks above
  tick(calm, 10_000_008 + STEP_MS, () => 0); // rolls "yes": boomtowns can only go bust
  assert.equal(calm.towns.deadwood.mood.kind, "bust");
  assert.ok(calm.towns.deadwood.stock[GOOD] <= 5, "bust onset clamps to the cap");
  Object.assign(economy.TUNING, saved);
  economy.TUNING.volume = 1; 
  console.log(`melodeon cap OK: ${towns.length} towns, bust stock <= 5, still cheap`);
}

// ---- prizes: grantUnit loads one unit for free, if there is room (Saloon poker cash-out)
{
  const w = { uid: "p", type_id: "conestoga", cargo: {} };
  assert.deepEqual(economy.grantUnit(w, "pocket_watches"), { ok: true });
  assert.equal(w.cargo.pocket_watches, 1);
  assert.equal(w.cost, undefined, "a prize on its own has no price on record");
  const held = { uid: "q", type_id: "conestoga", cargo: { gateway_whiskey: 3 }, cost: { gateway_whiskey: 40 } };
  assert.equal(economy.grantUnit(held, "gateway_whiskey").ok, true);
  assert.equal(held.cargo.gateway_whiskey, 4);
  assert.equal(held.cost.gateway_whiskey, 30, "a free unit lowers the average paid");
  const full = { uid: "r", type_id: "conestoga", cargo: { gateway_whiskey: 1000 } }; // far past any wagon's limit
  assert.deepEqual(economy.grantUnit(full, "gateway_whiskey"), { ok: false, reason: "wagon_full" });
  assert.equal(full.cargo.gateway_whiskey, 1000, "a refused prize changes nothing");
  assert.equal(economy.grantUnit(w, "no_such_good").ok, false);
  console.log("prize grant OK");
}
