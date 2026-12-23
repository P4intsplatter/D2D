// Town specialties (data/specialties.json) and prices that rise with distance from the source (rate field `near`).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as economy from "../src/economy.js";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const load = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8"));
const list = (x) => (Array.isArray(x) ? x : Object.values(x)[0]);
const towns = list(load("towns.json")), goods = list(load("goods.json")), rates = load("economy.json"), spec = load("specialties.json");
const made = (id) => Object.keys(rates[id]).filter((g) => rates[id][g].prod > 0);

// 1. economy.json is what the generator makes from the lists: nobody edited one without the other
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "d2d-economy-"));
  for (const f of ["towns.json", "goods.json", "specialties.json"]) fs.copyFileSync(path.join(dataDir, f), path.join(tmp, f));
  execFileSync(process.execPath, [path.join(dataDir, "gen_economy.js"), tmp]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, "economy.json"), "utf8")), rates, "economy.json is out of date: run node data/gen_economy.js");
  fs.rmSync(tmp, { recursive: true });
}

// 2. a town makes exactly what its line says, and always more of it than it uses
for (const t of towns) {
  assert.deepEqual(made(t.id).sort(), [...spec[t.id].known, ...spec[t.id].makes].sort(), `${t.id} makes its list`);
  for (const g of made(t.id)) assert.ok(rates[t.id][g].prod > rates[t.id][g].cons, `${t.id} has ${g} to spare`);
}

// 3. towns differ: in 1860 two towns share under 15% of what they make, and every good can be bought somewhere
{
  const first = towns.filter((t) => t.founded <= 1860).map((t) => t.id);
  let sum = 0, n = 0;
  for (let i = 0; i < first.length; i++) for (let j = i + 1; j < first.length; j++) {
    const a = made(first[i]), b = made(first[j]), both = a.filter((g) => b.includes(g)).length;
    sum += both / (a.length + b.length - both); n++;
  }
  assert.ok(sum / n < 0.15, `average overlap ${(100 * sum / n).toFixed(0)}%`);
  for (const g of goods) assert.ok(first.some((id) => made(id).includes(g.id)), `${g.id} has a source in 1860`);
}

// 4. the nearer the source, the lower the price: same town and demand, settled for 60 days
{
  const good = "copper_ingots";
  const settle = (rate) => {
    economy.init({ goods, wagons: [], towns, economy: { denver: { [good]: rate } } });
    const state = { clock: { hour: 0 }, towns: { denver: { stock: { [good]: 10 }, shock: {} } }, wagons: [] };
    for (let d = 1; d <= 60; d++) { state.clock.hour = d * 24; economy.dayStep(state, null); }
    return { price: economy.getPrice(state, "denver", good, "buy"), stock: state.towns.denver.stock[good] };
  };
  const source = settle({ prod: 4, cons: 0 }), close = settle({ prod: 0, cons: 4, near: 3 }), mid = settle({ prod: 0, cons: 4, near: 1.5 }), far = settle({ prod: 0, cons: 4 });
  assert.ok(source.price < close.price && close.price < mid.price && mid.price < far.price, `prices ${[source, close, mid, far].map((x) => x.price)}`);
  assert.ok(source.stock > close.stock && close.stock > far.stock, "shelves thin out with distance");
}
// 5. an everyday good sells for more than it cost where it was made, and more so farther away (Dev Tools note, 23 Dec 2026).
// Precious goods still need a long haul: next door they sell at a loss, or silk and watches would make a fortune.
{
  const state0 = { clock: { hour: 24 * 130 }, towns: {}, wagons: [] };
  economy.init({ goods, wagons: [], towns, economy: rates });
  const miles = (a, b) => { const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2; return 7918 * Math.asin(Math.sqrt(h)); };
  const first = towns.filter((t) => t.founded <= 1860), price = (t, g, side) => economy.usualPrice(state0, t.id, g.id, side, "normal");
  const share = (precious, lo, hi) => {
    let n = 0, up = 0;
    for (const g of goods) if (Boolean(g.precious) === precious) for (const m of first) if (economy.produces(m.id, g.id)) for (const t of first) {
      const d = miles(m, t); if (t === m || d < lo || d >= hi || !rates[t.id][g.id] || economy.produces(t.id, g.id)) continue;
      n++; if (price(t, g, "sell") > price(m, g, "buy")) up++;
    }
    assert.ok(n > 5, `${n} hauls from ${lo} to ${hi} miles`);
    return up / n;
  };
  for (const [lo, hi, least] of [[0, 300, 0.7], [300, 3000, 0.85]]) assert.ok(share(false, lo, hi) >= least, `everyday goods, ${lo} to ${hi} miles: ${(100 * share(false, lo, hi)).toFixed(0)}% at a profit`);
  assert.ok(share(true, 0, 300) < 0.1, `precious goods, under 300 miles: ${(100 * share(true, 0, 300)).toFixed(0)}% at a profit`);
  const at = (id) => towns.find((t) => t.id === id), corn = goods.find((g) => g.id === "cornmeal");
  for (const id of ["portland", "the_dalles", "denver"]) assert.ok(price(at(id), corn, "sell") > price(at("walla_walla"), corn, "buy"), `cornmeal from Walla Walla pays in ${id}`);
}
console.log("specialties.test.js OK");
