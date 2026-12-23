#!/usr/bin/env node
/**
 * gen_economy.js
 * Generates economy.json from towns.json, goods.json and specialties.json, and a population scale factor.
 * What a town MAKES is its line in specialties.json, edited by hand. What it USES comes from its tags (TAG_RULES).
 *
 * Schema output: { "<town_id>": { "<good_id>": { prod, cons, near? } } }
 * near: what arrives from towns close by that make the good. It meets part of the demand, so a good is cheap near
 * its source and dearest REACH_MILES away or farther. For everyday goods the share stays within EVERYDAY_NEAR, so a
 * short haul still pays a little; for goods marked "precious" in goods.json it runs from all to none.
 * (units per game-day; omits goods where both prod and cons are 0)
 *
 * MARKET_SIZE scales every rate after rounding. It was set to 0.12 by the v1.4 balance pass
 * (see docs/PLAYTEST.md); the whole-number rules below describe the *relative* shape of the economy.
 *
 * Usage: node gen_economy.js [dataDir]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve data directory (defaults to ./data if present, otherwise script dir)
const defaultDir = fs.existsSync(path.join(__dirname, 'data', 'towns.json'))
  ? path.join(__dirname, 'data')
  : __dirname;
const dataDir = process.argv[2] ? path.resolve(process.argv[2]) : defaultDir;

const towns = JSON.parse(fs.readFileSync(path.join(dataDir, 'towns.json'), 'utf8'));
const goods = JSON.parse(fs.readFileSync(path.join(dataDir, 'goods.json'), 'utf8'));
// { town: { known: [goods made in the largest amounts], makes: [goods made in normal amounts] } }
const specialties = JSON.parse(fs.readFileSync(path.join(dataDir, 'specialties.json'), 'utf8'));

const KNOWN_MULT = 1.5;   // a town makes this much more of what it is known for
const REACH_MILES = 600;  // straight-line miles at which a source no longer helps (docs/BALANCE.md)
const EVERYDAY_NEAR = [0.1, 0.4]; // share of the demand for an everyday good met from close by: at REACH_MILES, and next door

/**
 * Tag -> Good base daily production & consumption rules (at reference pop = 2,500).
 * The prod numbers are now only a yardstick: a town that
 * makes a good makes the largest amount any tag gives for it (STANDARD). Valid tags: mining, farming, ranching, railhead, fort, lumber, river_port,
 *             coastal, trading_post, boomtown, capital, native ("hub" only affects moods, see src/status.js)
 */
const TAG_RULES = {
  mining: {
    dried_salmon: { prod: 0, cons: 7 },
    iron_ore: { prod: 18, cons: 0 },
    lead_galena: { prod: 14, cons: 0 },
    copper_ingots: { prod: 10, cons: 0 },
    silver_bullion: { prod: 6, cons: 0 },
    gold_dust: { prod: 5, cons: 0 },
    picks_shovels: { prod: 0, cons: 12 },
    blacksmith_anvils: { prod: 0, cons: 4 },
    assay_scales: { prod: 0, cons: 3 },
    charcoal_sacks: { prod: 0, cons: 14 },
    bituminous_coal: { prod: 8, cons: 10 },
    pine_timber: { prod: 0, cons: 14 },
    hard_tack: { prod: 0, cons: 12 },
    salt_pork: { prod: 0, cons: 10 },
    dried_beans: { prod: 0, cons: 10 },
    gateway_whiskey: { prod: 0, cons: 9 },
    laudanum_vials: { prod: 0, cons: 4 }
  },
  farming: {
    cornmeal: { prod: 26, cons: 0 },
    dried_beans: { prod: 24, cons: 0 },
    hard_tack: { prod: 18, cons: 0 },
    canned_peaches: { prod: 10, cons: 0 },
    draft_oxen: { prod: 6, cons: 4 },
    barbed_wire: { prod: 0, cons: 8 },
    picks_shovels: { prod: 0, cons: 6 },
    wagon_spokes: { prod: 0, cons: 5 },
    canvas_bolt: { prod: 0, cons: 6 },
    denim_bolts: { prod: 0, cons: 7 },
    cedar_shingles: { prod: 0, cons: 6 }
  },
  ranching: {
    range_cattle: { prod: 22, cons: 0 },
    salt_pork: { prod: 16, cons: 0 },
    trail_mules: { prod: 8, cons: 3 },
    draft_oxen: { prod: 8, cons: 2 },
    breeding_horses: { prod: 7, cons: 2 },
    wool_blankets: { prod: 8, cons: 3 },
    barbed_wire: { prod: 0, cons: 14 },
    cornmeal: { prod: 0, cons: 12 },
    dried_beans: { prod: 0, cons: 10 },
    denim_bolts: { prod: 0, cons: 8 },
    lever_rifles: { prod: 0, cons: 4 },
    brass_ammunition: { prod: 0, cons: 7 }
  },
  lumber: {
    pine_timber: { prod: 28, cons: 0 },
    cedar_shingles: { prod: 18, cons: 0 },
    wagon_spokes: { prod: 12, cons: 0 },
    redwood_planks: { prod: 10, cons: 0 },
    charcoal_sacks: { prod: 16, cons: 0 },
    picks_shovels: { prod: 0, cons: 7 },
    blacksmith_anvils: { prod: 0, cons: 3 },
    salt_pork: { prod: 0, cons: 11 },
    hard_tack: { prod: 0, cons: 10 },
    coffee_beans: { prod: 0, cons: 6 }
  },
  railhead: {
    bituminous_coal: { prod: 14, cons: 22 },
    iron_ore: { prod: 0, cons: 16 },
    copper_ingots: { prod: 0, cons: 8 },
    lead_galena: { prod: 0, cons: 8 },
    blacksmith_anvils: { prod: 8, cons: 3 },
    barbed_wire: { prod: 10, cons: 4 },
    picks_shovels: { prod: 10, cons: 4 },
    brass_ammunition: { prod: 9, cons: 4 },
    kerosene_drums: { prod: 10, cons: 6 },
    pocket_watches: { prod: 4, cons: 5 },
    wagon_spokes: { prod: 0, cons: 8 },
    range_cattle: { prod: 0, cons: 16 },
    pine_timber: { prod: 0, cons: 12 }
  },
  fort: {
    dried_salmon: { prod: 0, cons: 7 },
    brass_ammunition: { prod: 6, cons: 16 },
    cap_ball_revolvers: { prod: 0, cons: 7 },
    lever_rifles: { prod: 0, cons: 7 },
    hard_tack: { prod: 0, cons: 18 },
    salt_pork: { prod: 0, cons: 14 },
    cornmeal: { prod: 0, cons: 10 },
    lead_galena: { prod: 0, cons: 5 },
    dried_beans: { prod: 0, cons: 12 },
    coffee_beans: { prod: 0, cons: 10 },
    wool_blankets: { prod: 0, cons: 9 },
    canvas_bolt: { prod: 0, cons: 8 },
    trail_mules: { prod: 0, cons: 6 },
    breeding_horses: { prod: 0, cons: 6 },
    surgeon_kits: { prod: 0, cons: 4 },
    quinine_tincture: { prod: 0, cons: 6 }
  },
  river_port: {
    dried_salmon: { prod: 0, cons: 5 },
    cornmeal: { prod: 8, cons: 10 },
    salt_pork: { prod: 8, cons: 8 },
    gateway_whiskey: { prod: 12, cons: 6 },
    canvas_bolt: { prod: 10, cons: 6 },
    kerosene_drums: { prod: 8, cons: 6 },
    pine_timber: { prod: 0, cons: 12 },
    cedar_shingles: { prod: 0, cons: 8 },
    bituminous_coal: { prod: 0, cons: 12 },
    quinine_tincture: { prod: 6, cons: 5 }
  },
  coastal: {
    beaver_pelts: { prod: 0, cons: 7 },
    coffee_beans: { prod: 16, cons: 4 },
    canned_peaches: { prod: 12, cons: 4 },
    silk_ribbons: { prod: 10, cons: 4 },
    havana_cigars: { prod: 11, cons: 5 },
    quinine_tincture: { prod: 10, cons: 3 },
    laudanum_vials: { prod: 8, cons: 3 },
    surgeon_kits: { prod: 6, cons: 2 },
    parlor_organs: { prod: 5, cons: 3 },
    pocket_watches: { prod: 6, cons: 3 },
    redwood_planks: { prod: 6, cons: 10 },
    silver_bullion: { prod: 0, cons: 6 },
    gold_dust: { prod: 0, cons: 5 }
  },
  trading_post: {
    beaver_pelts: { prod: 2, cons: 3 },
    wool_blankets: { prod: 6, cons: 7 },
    denim_bolts: { prod: 7, cons: 7 },
    canvas_bolt: { prod: 7, cons: 6 },
    gateway_whiskey: { prod: 6, cons: 8 },
    coffee_beans: { prod: 4, cons: 8 },
    brass_ammunition: { prod: 4, cons: 7 },
    cap_ball_revolvers: { prod: 4, cons: 5 },
    trail_mules: { prod: 5, cons: 5 },
    assay_scales: { prod: 3, cons: 2 }
  },
  boomtown: {
    gateway_whiskey: { prod: 4, cons: 18 },
    picks_shovels: { prod: 0, cons: 10 },
    havana_cigars: { prod: 0, cons: 10 },
    silk_ribbons: { prod: 0, cons: 7 },
    cap_ball_revolvers: { prod: 0, cons: 8 },
    brass_ammunition: { prod: 0, cons: 10 },
    canned_peaches: { prod: 0, cons: 11 },
    coffee_beans: { prod: 0, cons: 10 },
    laudanum_vials: { prod: 0, cons: 7 },
    kerosene_drums: { prod: 0, cons: 9 },
    cedar_shingles: { prod: 0, cons: 10 }
  },
  // Native settlements sell what their own country yields and want manufactured goods. (Kettle Falls: the salmon
  // fishery, furs and the horse herds of the Columbia Plateau.) They do not buy whiskey.
  native: {
    dried_salmon: { prod: 30, cons: 0 },
    beaver_pelts: { prod: 14, cons: 0 },
    breeding_horses: { prod: 10, cons: 0 },
    wool_blankets: { prod: 0, cons: 12 },
    canvas_bolt: { prod: 0, cons: 7 },
    denim_bolts: { prod: 0, cons: 6 },
    picks_shovels: { prod: 0, cons: 7 },
    coffee_beans: { prod: 0, cons: 8 },
    lever_rifles: { prod: 0, cons: 5 },
    brass_ammunition: { prod: 0, cons: 10 },
    silk_ribbons: { prod: 0, cons: 4 }
  },
  capital: {
    beaver_pelts: { prod: 0, cons: 5 },
    parlor_organs: { prod: 0, cons: 6 },
    pocket_watches: { prod: 0, cons: 7 },
    silk_ribbons: { prod: 0, cons: 9 },
    havana_cigars: { prod: 0, cons: 9 },
    surgeon_kits: { prod: 4, cons: 5 },
    assay_scales: { prod: 4, cons: 4 },
    lever_rifles: { prod: 6, cons: 5 },
    cap_ball_revolvers: { prod: 6, cons: 5 },
    silver_bullion: { prod: 0, cons: 5 },
    gold_dust: { prod: 0, cons: 4 },
    copper_ingots: { prod: 0, cons: 6 },
    redwood_planks: { prod: 0, cons: 8 },
    canned_peaches: { prod: 0, cons: 9 }
  }
};

// Baseline civic consumption per town (scaled sublinearly by population)
const BASE_CIVIC_CONS = {
  cornmeal: 4,
  dried_beans: 4,
  salt_pork: 3,
  kerosene_drums: 2,
  denim_bolts: 2
};

// Tier dampening so high-value Tier 3 goods remain scarce and high-margin
const TIER_MULT = {
  1: 1.0,
  2: 0.75,
  3: 0.5
};

/**
 * Sublinear population scaling centered at pop = 2,500.
 * Small outposts (~600) scale to ~0.49x; major hubs (~50,000) scale to ~4.47x.
 */
function popScale(pop) {
  const safePop = Math.max(250, Number(pop) || 1000);
  return Math.pow(safePop / 2500, 0.5);
}

// The usual output of a good where it is made, at the reference population.
const STANDARD = {};
for (const rules of Object.values(TAG_RULES)) {
  for (const [id, r] of Object.entries(rules)) STANDARD[id] = Math.max(STANDARD[id] || 0, r.prod);
}

function milesBetween(a, b) {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 3959 * Math.asin(Math.sqrt(h));
}
const makes = (townId, goodId) => {
  const s = specialties[townId] || {};
  return (s.known || []).includes(goodId) ? KNOWN_MULT : (s.makes || []).includes(goodId) ? 1 : 0;
};

/** How well a town is supplied from its neighbours: 1 next door to a source, 0 at REACH_MILES. Only sources that were
 *  there when the town joined the game count (1860 for the first towns). */
function nearness(town, goodId) {
  const from = towns.filter((t) => t.id !== town.id && t.founded <= Math.max(1860, town.founded) && makes(t.id, goodId));
  return Math.max(0, 1 - Math.min(Infinity, ...from.map((t) => milesBetween(town, t))) / REACH_MILES);
}

const MARKET_SIZE = 0.12;
const goodMeta = new Map(goods.map((g) => [g.id, g]));
const economy = {};

for (const town of towns) {
  if (!specialties[town.id]) throw new Error(`specialties.json has no line for "${town.id}"`);
  const scale = popScale(town.pop);
  const accum = {};

  for (const good of goods) {
    accum[good.id] = { prod: 0, cons: 0 };
  }

  // Apply baseline civic consumption
  for (const [goodId, baseCons] of Object.entries(BASE_CIVIC_CONS)) {
    if (accum[goodId]) {
      accum[goodId].cons += baseCons * scale;
    }
  }

  // Apply tag-based consumption rules
  for (const tag of town.tags || []) {
    if (tag === 'hub') continue;
    const rules = TAG_RULES[tag];
    if (!rules) {
      console.warn(`Warning: Unknown tag "${tag}" on town "${town.id}"`);
      continue;
    }
    for (const [goodId, delta] of Object.entries(rules)) {
      if (!accum[goodId]) {
        console.warn(`Warning: Unknown good "${goodId}" in rule for tag "${tag}"`);
        continue;
      }
      accum[goodId].cons += (delta.cons || 0) * scale;
    }
  }

  // What the town makes. It uses little of its own goods, so it always has some to sell.
  for (const good of goods) {
    const m = makes(town.id, good.id), a = accum[good.id];
    if (!m) continue;
    a.prod = (STANDARD[good.id] || 0) * scale * m;
    a.cons = Math.min(a.cons, a.prod * 0.25);
  }

  // Round to integer units/game-day and omit goods where both prod and cons are 0
  const townEcon = {};
  for (const [goodId, vals] of Object.entries(accum)) {
    const meta = goodMeta.get(goodId);
    const tierMult = TIER_MULT[meta?.tier] ?? 1.0;

    const prod = Math.round(vals.prod * tierMult);
    const cons = Math.round(vals.cons * tierMult);

    if (prod > 0 || cons > 0) {
      townEcon[goodId] = {
        prod: Math.round(prod * MARKET_SIZE * 100) / 100,
        cons: Math.round(cons * MARKET_SIZE * 100) / 100,
      };
      const [least, most] = meta?.precious ? [0, 1] : EVERYDAY_NEAR;
      const near = prod > 0 ? 0 : Math.round(townEcon[goodId].cons * (least + (most - least) * nearness(town, goodId)) * 100) / 100;
      if (near > 0) townEcon[goodId].near = near;
    }
  }

  economy[town.id] = townEcon;
}

const outPath = path.join(dataDir, 'economy.json');
fs.writeFileSync(outPath, JSON.stringify(economy, null, 2) + '\n', 'utf8');
console.log(`Wrote ${outPath} for ${Object.keys(economy).length} towns.`);
