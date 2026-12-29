// Hats (data/hats.json, src/hats.js): better prices in one place, sometimes worse in another, one hat per town visit.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLAYER_ART, playerLayers } from '../src/ui/fmt.js';
import { loadData, initEngine } from '../tools/playtest.js';
import * as stateMod from '../src/state.js';
import * as sim from '../src/sim.js';
import * as economy from '../src/economy.js';
import * as jobs from '../src/jobs.js';
import * as progression from '../src/progression.js';
import * as hats from '../src/hats.js';

const data = loadData();
initEngine(data);
const DAY = 24, copy = (x) => JSON.parse(JSON.stringify(x));
const fresh = (cash = 2000) => { const s = stateMod.newGame(5); sim.start(s); s.wagons[0].cash = cash; return s; };
const goodsOf = (place) => { const p = data.locales.places.find((x) => x.id === place); return data.goods.filter((g) => p.categories.includes(g.category)); };

// 1. the owner's strengths (24 Dec 2026), and the name, which is not a typo
{
  const by = Object.fromEntries(hats.all().map((h) => [h.id, h]));
  assert.deepEqual(['straw_hat', 'felt_hat', '10_gallon_hat', 'top_hat'].map((id) => by[id].pct), [5, 5, 10, 3]);
  assert.equal(by['10_gallon_hat'].name, '10 Galón Hat');
  for (const id of ['knit_hat', 'racoon_hat', 'railroad_hat']) for (const p of data.locales.places) assert.equal(hats.edgeAt(id, p.id), 0, `${id} is for looks`);
  assert.equal(hats.edgeAt('felt_hat', 'mine_camp'), 0.05); assert.equal(hats.edgeAt('felt_hat', 'general_store'), -0.05); assert.equal(hats.edgeAt('felt_hat', 'pawnbroker'), 0);
  assert.equal(hats.edge('no_such_hat', 'cornmeal'), 0); assert.equal(hats.edge(null, 'cornmeal'), 0);
}

// 2. both sides of a price move by the hat's strength, in its two places and nowhere else
{
  const s = fresh();
  for (const h of hats.all()) for (const p of data.locales.places) for (const g of goodsOf(p.id)) {
    if (g.base_price < 100) continue; // small prices are whole dollars, so they move in steps
    const e = hats.edgeAt(h.id, p.id), buy = economy.getPrice(s, 'denver', g.id, 'buy'), sell = economy.getPrice(s, 'denver', g.id, 'sell');
    assert.ok(Math.abs(economy.getPrice(s, 'denver', g.id, 'buy', h.id) - buy * (1 - e)) <= 1.1, `${h.id} ${g.id} buy`);
    assert.ok(Math.abs(economy.getPrice(s, 'denver', g.id, 'sell', h.id) - sell * (1 + e)) <= 1.1, `${h.id} ${g.id} sell`);
  }
}

// 3. at no skill level does a hat let you sell goods back for more than the same shelf charges
{
  const s = fresh();
  let lvl = 0;
  for (let xp = 0; lvl < 10 && xp < 1e6; xp += 50) {
    s.skills.bargaining = xp;
    const now = progression.skillLevelFromXp('bargaining', xp); if (now === lvl && xp) continue; lvl = now;
    for (const h of hats.all()) for (const g of data.goods) {
      const buy = economy.getPrice(s, 'denver', g.id, 'buy', h.id), sell = economy.getPrice(s, 'denver', g.id, 'sell', h.id);
      assert.ok(sell <= buy, `level ${lvl}, ${h.id}, ${g.id}: pays ${sell}, charges ${buy}`);
      if (hats.edge(h.id, g.id) > 0) assert.ok(sell >= economy.getPrice(s, 'denver', g.id, 'sell'), 'a good hat never makes a price worse');
    }
  }
  assert.equal(lvl, 10);
}

// 4. bought once with the wagon's money, put on at once; changed freely until the first trade, then settled until the wagon leaves
{
  const s = fresh(500), w = s.wagons[0]; // prices: the owner's, three times the first ones (29 Dec 2026)
  assert.equal(hats.wear(s, w.uid, 'straw_hat').error, 'HAT_NOT_YOURS');
  assert.deepEqual(hats.buy(s, w.uid, 'straw_hat'), { ok: true, price: 225, worn: true });
  assert.equal(w.cash, 275); assert.equal(w.hat, 'straw_hat');
  assert.equal(hats.buy(s, w.uid, 'straw_hat').error, 'HAT_OWNED');
  assert.equal(hats.buy(s, w.uid, 'nonsense').error, 'HAT_UNKNOWN');
  assert.deepEqual(hats.forSale(s).map((h) => h.id), ['10_gallon_hat', 'felt_hat', 'top_hat', 'knit_hat', 'racoon_hat', 'railroad_hat'], "Tailor's Togs: all but the one you own, those that help first");
  assert.ok(hats.wear(s, w.uid, null).ok && !w.hat); assert.ok(hats.wear(s, w.uid, 'straw_hat').ok);
  const g = goodsOf('general_store').find((x) => economy.getPrice(s, w.location, x.id, 'buy', 'straw_hat') < economy.getPrice(s, w.location, x.id, 'buy') && s.towns[w.location].stock[x.id] >= 2 && x.haul === 1);
  const price = economy.getPrice(s, w.location, g.id, 'buy', 'straw_hat'), cash = w.cash;
  assert.ok(sim.placeOrder(s, w.uid, { kind: 'buy', good: g.id, qty: 1, limit: 0 }).ok);
  assert.equal(w.cash, cash - price, 'the hat price is the price paid');
  assert.equal(hats.wear(s, w.uid, null).error, 'HAT_SETTLED');
  assert.ok(hats.wear(s, w.uid, 'straw_hat').ok, 'keeping it on is no change');
  w.cash = 1199; assert.equal(hats.buy(s, w.uid, 'top_hat').error, 'NO_MONEY_FOR_HAT');
  w.cash = 500;
  assert.deepEqual(hats.buy(s, w.uid, '10_gallon_hat'), { ok: true, price: 450, worn: false }, 'too late to wear it here');
  const kept = stateMod.migrate(copy(s));
  assert.deepEqual([kept.hats, kept.wagons[0].hat, kept.wagons[0].hatSet], [['straw_hat', '10_gallon_hat'], 'straw_hat', true], 'kept in the save');
  assert.ok(sim.startTrip(s, w.uid, 'pueblo').ok);
  assert.equal(hats.wear(s, w.uid, null).error, 'HAT_NOT_IN_TOWN');
  sim.advance(s, w.trip.eta_h);
  assert.equal(w.hat, 'straw_hat', 'still on at the next town'); assert.ok(hats.wear(s, w.uid, '10_gallon_hat').ok);
}

// 5. a quote is what is paid; the ledger and other wagons do not see the hat
{
  const s = fresh(), w = s.wagons[0], g = 'range_cattle';
  s.hats = ['10_gallon_hat']; w.hat = '10_gallon_hat'; w.cargo = { [g]: 1 };
  const plain = economy.getPrice(s, 'denver', g, 'sell'), better = economy.getPrice(s, 'denver', g, 'sell', w.hat);
  assert.ok(better >= plain * 1.08, `${plain} to ${better}: visible for livestock`);
  assert.equal(jobs.quoteOrder(s, w.uid, { kind: 'sell', good: g, qty: 1 }).value, better);
  sim.observe(s); assert.equal(s.seen.denver.g[g][1], plain);
  assert.equal(economy.acceptUnit(copy(s), 'denver', g).price, plain);
  const other = { ...copy(w), uid: 'wagon_2' }; delete other.hat; s.wagons.push(other);
  assert.equal(economy.sellUnit(copy(s), other, 'denver', g).price, plain, 'each wagon has its own hat on');
  const cash = w.cash; assert.equal(economy.sellUnit(s, w, 'denver', g).price, better); assert.equal(w.cash, cash + better);
}

// 6. old saves have no hats; nonsense is dropped; every picture is there and kept for offline play
{
  const old = copy(fresh()); delete old.hats;
  assert.deepEqual(stateMod.migrate(old).hats, []);
  assert.deepEqual(stateMod.migrate({ ...old, hats: [1, null, 'top_hat', 'top_hat'] }).hats, ['top_hat']);
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const h of hats.all()) {
    const png = fs.readFileSync(new URL(`../art/hats/${h.id}.png`, import.meta.url));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [160, 160, 6], `${h.id}: 160x160 with transparency`);
    assert.ok(sw.includes(`"art/hats/${h.id}.png"`), h.id);
  }
  assert.ok(sim.advance(fresh(), 3 * DAY));
}

// 7. the player's figure: male unless they chose female, kept in the save; its picture is there and kept for offline play
{
  const old = copy(fresh()); delete old.gender;
  assert.deepEqual([fresh().gender, stateMod.migrate(old).gender, stateMod.migrate({ ...old, gender: 'x' }).gender], ['male', 'male', 'male']);
  assert.equal(stateMod.migrate({ ...old, gender: 'female' }).gender, 'female');
  const have = ['male', 'male_top_hat'], file = (n) => `art/player/${n}.webp`;
  assert.deepEqual(playerLayers('male', ['top_hat'], have), [file('male'), file('male_top_hat')], 'the hat over the figure');
  assert.deepEqual(playerLayers('male', ['felt_hat'], have), [file('male')], 'a piece that is not drawn is left out');
  assert.deepEqual(playerLayers('female', ['top_hat'], have), [], 'no figure, no pieces');
  assert.deepEqual(fs.readdirSync(new URL('../art/player/', import.meta.url)).sort(), PLAYER_ART.map((n) => `${n}.webp`).sort(), 'files in art/player and PLAYER_ART differ');
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const n of PLAYER_ART) assert.ok(sw.includes(`"${file(n)}"`), n);
}
console.log('hats.test.js OK');
