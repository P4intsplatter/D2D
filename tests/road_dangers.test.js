// Road dangers (2.0-alpha.17, docs/ROADS.md): danger along the road by area and year, the Safest route, the chance of
// trouble, events picked from the road's danger, unrest delays that make the wagon wait.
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
import { mulberry32 } from '../src/config.js';
import { settingsOf, weatherPerKm } from '../src/road_settings.js';
import { dateOf } from '../src/clock.js';
import { ART, GANG_ART } from '../src/ui/fmt.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'events', 'contracts', 'skills', 'flavor', 'mishaps', 'roads', 'road_attrs', 'road_rules', 'road_dangers', 'road_passes']) data[n] = load(n);
for (const m of [stateMod, economy, travel, events, progression, contracts, repair, status, guards, mishaps, sim]) m.init(data);
const D = data.road_dangers;
const hourOfYear = (y) => (y - 1860) * 365 * 24 + 24 * 180;
assert.ok(travel.hasDanger(), 'danger data loaded');

// the danger of a road is its weather, outlaws everywhere (less on main roads), and its areas in their years, all by the road's settings
{
  const road = travel.roadBetween('denver', 'santa_fe', hourOfYear(1866));
  for (const y of [1866, 1880]) {
    const d = travel.roadDanger(road, hourOfYear(y));
    let weather = 0, outlaw = 0, unrest = 0;
    for (const [k, km] of Object.entries(road.mix)) {
      const { cls, danger } = settingsOf(k), f = cls === 'main' ? D.base.mainRoad : 1;
      weather += km * weatherPerKm(k, dateOf(hourOfYear(y)).month); outlaw += km * (D.base.outlaw * f * danger.share + danger.more);
    }
    for (const [k, km] of Object.entries(road.zones)) {
      const [id, cls] = k.split('|'), a = D.areas.find((x) => x.id === id), f = (cls === 'main' ? D.base.mainRoad : 1) * settingsOf(k).danger.share;
      if (y < a.from || y > a.to) continue;
      if (a.kind === 'outlaw') outlaw += km * (a.level - D.base.outlaw) * f; else unrest += km * a.level * f;
    }
    assert.ok(Math.abs(d.total - (weather + outlaw + unrest)) < 1e-6, `${y}: danger adds up`);
    assert.ok(Math.abs(d.unrest - unrest) < 1e-6 && Math.abs(d.outlaw - outlaw) < 1e-6);
    assert.ok(Math.abs(d.chance - (1 - Math.exp(-D.rate * d.total))) < 1e-12);
  }
}

// areas count only in their years: some 1860 road crosses the Southern Plains while the wars last, and not after
{
  const s = stateMod.newGame(1);
  s.clock.hour = hourOfYear(1870);
  let found = null;
  for (const a of world.activeTowns(s)) for (const b of world.activeTowns(s)) {
    if (found || a.id >= b.id) continue;
    const r = travel.roadBetween(a.id, b.id, hourOfYear(1870));
    if (r && r.zones && Object.keys(r.zones).some((k) => k.startsWith('southern_plains|'))) found = r;
  }
  assert.ok(found, 'a road through the Southern Plains');
  assert.ok(travel.roadDanger(found, hourOfYear(1870)).unrest > 0, 'unrest in 1870');
  assert.ok(travel.roadDanger(found, hourOfYear(1880)).unrest < travel.roadDanger(found, hourOfYear(1870)).unrest, 'less unrest after 1875');
}

// Safest never has more risk (danger, and a little of the weather) than the other routes; each option has a word for both
{
  const mk = (loc) => ({ ...stateMod.newGame(2), wagons: [{ uid: 'w1', type_id: 'freight_wagon', hp: 100, guards: 0, cargo: {}, location: loc, trip: null }] });
  for (const y of [1866, 1876]) for (const [a, b] of [['denver', 'santa_fe'], ['santa_fe', 'tucson'], ['denver', 'salt_lake_city'], ['omaha', 'galveston']]) {
    const s = mk(a); s.clock.hour = hourOfYear(y);
    const q = travel.quote(s, 'w1', b, s.clock.hour);
    const o = Object.fromEntries(q.options.map((x) => [x.kind, x]));
    assert.ok(o.safest, `${y} ${a}-${b}: a safest option`);
    for (const k of ['shortest', 'fastest', 'easiest']) assert.ok(o.safest.danger.risk <= o[k].danger.risk + 1e-6, `${y} ${a}-${b}: safest no more dangerous than ${k}`);
    for (const x of q.options) for (const word of [x.danger.word, x.danger.weatherWord]) assert.ok(['low', 'fair', 'high', 'very high'].includes(word));
  }
}

// trailcraft lowers the chance: 7.5% of it a level, never below a quarter
{
  const s = stateMod.newGame(1);
  assert.equal(travel.trailcraftFactor(s), 1);
  s.skills.trailcraft = 1e9;
  assert.equal(travel.trailcraftFactor(s), Math.max(0.25, 1 - 0.075 * progression.skillLevelFromXp('trailcraft', 1e9)));
  assert.equal(travel.dangerWord(0.1), 'low');
  assert.equal(travel.dangerWord(0.5), 'high');
  assert.equal(travel.dangerWord(0.99), 'very high');
}

// events follow the road's danger: none at no danger, unrest only where there is only unrest, weather by terrain;
// river events stay away (paused until fords, alpha.19)
{
  const s = stateMod.newGame(5);
  sim.startTrip(s, 'wagon_1', 'pueblo');
  const trip = s.wagons[0].trip, rng = mulberry32(9);
  const only = (danger) => {
    const seen = new Set();
    for (let i = 0; i < 400; i++) for (const e of events.rollEvents(s, 'wagon_1', trip.depart_h, rng, danger, 1)) seen.add(e.id);
    return [...seen].map((id) => data.events.find((e) => e.id === id));
  };
  assert.equal(only({ weather: { plains: 100 }, outlaw: 0, unrest: 0, total: 100, chance: 0 }).length, 0, 'no danger, no events');
  const unrest = only({ weather: {}, outlaw: 0, unrest: 100, total: 100, chance: 0.9 });
  assert.ok(unrest.length && unrest.every((e) => e.type === 'unrest'), 'unrest only');
  const desert = only({ weather: { desert: 100 }, outlaw: 0, unrest: 0, total: 100, chance: 0.9 });
  assert.ok(desert.length && desert.every((e) => e.type === 'weather' && e.terrains.includes('desert')), 'desert weather only');
  const mixed = only({ weather: { plains: 50, mountain: 50 }, outlaw: 40, unrest: 10, total: 150, chance: 0.9 });
  assert.ok(mixed.every((e) => !(e.terrains.length === 1 && e.terrains[0] === 'river')), 'no river-only events on the road');
  assert.ok(data.events.filter((e) => e.type === 'unrest').every((e) => !e.effects.outlaw_strength && !e.effects.damage), 'unrest never fights or damages');
}

// five or six outlaws only come for a wagon larger than a Buckboard; the ground stays the road's own, and the mountains have small gangs too
{
  const s = stateMod.newGame(5); sim.startTrip(s, 'wagon_1', 'pueblo');
  const w = s.wagons[0], rng = mulberry32(11), size = {};
  assert.equal(w.type_id, 'buckboard');
  for (const type of ['buckboard', ...data.wagons.map((x) => x.id).filter((id) => id !== 'buckboard')]) for (const ground of ['plains', 'forest', 'mountain', 'desert']) {
    w.type_id = type; const seen = size[`${type} ${ground}`] = new Set();
    for (let i = 0; i < 300; i++) for (const e of events.rollEvents(s, 'wagon_1', w.trip.depart_h, rng, { weather: {}, outlaw: 100, unrest: 0, ground: { [ground]: 1 }, total: 100, chance: 0.9 }, 1)) { assert.equal(e.type, 'outlaw'); assert.equal(e.ground, ground); seen.add(e.effects.outlaw_strength + 1); }
    assert.equal(Math.max(...seen) <= 4, type === 'buckboard', `${type} ${ground}: ${[...seen]}`);
  }
  assert.deepEqual([...size['buckboard mountain']].sort(), [2, 4]); assert.deepEqual([...size['farm_wagon mountain']].sort(), [5, 6]);
  // roads saved before there was danger data
  w.type_id = 'buckboard';
  for (let i = 0; i < 2000; i++) for (const e of events.rollEvents(s, 'wagon_1', w.trip.depart_h, rng)) assert.ok(!(e.effects.outlaw_strength > 3), e.id);
}

// an unrest delay: the wagon stands still for the wait and arrives that much later
{
  const s = stateMod.newGame(6); sim.start(s);
  const r0 = sim.startTrip(s, 'wagon_1', 'pueblo');
  const w = s.wagons[0], depart = w.trip.depart_h, eta0 = w.trip.eta_h;
  const ud = data.events.find((e) => e.type === 'unrest');
  const at = depart + Math.floor((eta0 - depart) / 2);
  w.trip.events = [{ id: ud.id, type: ud.type, name: ud.name, message_id: ud.message_id, trigger_h: at, effects: { ...ud.effects }, resolved: false }];
  s.queue = s.queue.filter((e) => e.type !== 'trip_event');
  s.queue.push({ id: s.nextEventId++, at, type: 'trip_event', data: { uid: 'wagon_1', depart, i: 0 } });
  s.queue.sort((a, b) => a.at - b.at || a.id - b.id);
  const n1 = sim.advance(s, at + 1).notices;
  assert.ok(n1.some((n) => n.type === 'event' && n.delayH === ud.effects.delay_h), 'the delay is in the news');
  assert.equal(w.trip.eta_h, eta0 + ud.effects.delay_h, 'arrival moved back');
  const p1 = travel.progress(s, 'wagon_1', at + 1).fraction, p2 = travel.progress(s, 'wagon_1', at + ud.effects.delay_h - 1).fraction;
  assert.ok(Math.abs(p1 - p2) < 1e-9, 'the wagon waits where it is');
  assert.ok(travel.progress(s, 'wagon_1', at + ud.effects.delay_h + 1).fraction > p2, 'then goes on');
  sim.advance(s, eta0 + 1);
  assert.ok(s.wagons[0].trip, 'not there at the old arrival time');
  sim.advance(s, eta0 + ud.effects.delay_h + 1);
  assert.equal(s.wagons[0].location, 'pueblo', 'arrives after the wait');
  assert.ok(r0.ok);
}

// a reroute during a wait keeps what is left of it
{
  const s = stateMod.newGame(7); sim.start(s);
  sim.startTrip(s, 'wagon_1', 'santa_fe');
  const w = s.wagons[0], at = w.trip.depart_h + 10;
  travel.addWait(w.trip, at, 12);
  s.clock.hour = at + 4;
  const r = travel.reroute(s, 'wagon_1', 'pueblo', s.clock.hour);
  assert.ok(r.ok);
  assert.deepEqual(w.trip.waits, [[at + 4, 8]], '8 hours left to wait');
  assert.equal(travel.progress(s, 'wagon_1', at + 11).fraction, 0, 'still waiting on the new leg');
}

// the gangs' photographs: there, kept for offline play, and each of a real gang (on a ground it comes from, if it names one)
{
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), gangs = data.events.filter((e) => e.type === 'outlaw');
  assert.deepEqual(fs.readdirSync(new URL('../art/gangs/', import.meta.url)).sort(), GANG_ART.map((n) => `${n}.webp`).sort());
  for (const n of GANG_ART) {
    assert.ok(sw.includes(`"art/gangs/${n}.webp"`), n);
    assert.ok(gangs.some((g) => n === g.id || g.terrains.some((t) => n === `${g.id}_${t}`)), n);
  }
  assert.equal(ART.gang('canyon_toll_gang', 'mountain'), 'art/gangs/canyon_toll_gang_mountain.webp', 'among the pines');
  assert.equal(ART.gang('canyon_toll_gang', 'desert'), 'art/gangs/canyon_toll_gang.webp');
  assert.equal(ART.gang('lone_highwayman', undefined), 'art/gangs/lone_highwayman.webp');
  assert.equal(ART.gang('nobody', 'plains'), '');
  assert.match(data.flavor.events.evt_canyon_toll_gang_mountain, /timber/, 'and a story to go with the pines');
}

console.log('road_dangers.test.js OK');
