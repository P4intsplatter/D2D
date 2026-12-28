import assert from 'node:assert/strict';
import { dateOf, hourOf, formatDate, daysToHours, hoursPerRealSecond, createDriver, rngFor, HOURS_PER_DAY } from '../src/clock.js';
import { CLOCK } from '../src/config.js';

// The calendar starts on 1 January 1860 and knows leap years (1860 yes, 1900 no).
assert.equal(CLOCK.startYear, 1860);
assert.equal(formatDate(0), 'January 1, 1860');
assert.equal(formatDate(HOURS_PER_DAY * 59), 'February 29, 1860');
assert.equal(formatDate(HOURS_PER_DAY * 60), 'March 1, 1860');
assert.equal(formatDate(HOURS_PER_DAY * 366), 'January 1, 1861');
assert.equal(formatDate(hourOf(1876, 7, 4) + 13), 'July 4, 1876');
assert.equal(dateOf(hourOf(1876, 7, 4) + 13).hourOfDay, 13);
assert.equal(dateOf(hourOf(1900, 3, 1) - 24).day, 28, '1900 is not a leap year');
assert.equal(dateOf(hourOf(1900, 3, 1) - 24).month, 2);
assert.equal(daysToHours(2.5), 60);

// Normal is 1 game day per 2 real minutes (the design bible). Fast is three times what the bible had: 1 day per 5 seconds. Pause = 0.
assert.equal(hoursPerRealSecond(0), 0);
assert.equal(hoursPerRealSecond(1) * 120, 24);
assert.equal(hoursPerRealSecond(2) * 5, 24);
assert.equal(hoursPerRealSecond(3) * 20, 24, 'on the road: four times as long as a day whiled away in town');

// The real-time driver only hands out whole hours and keeps the remainder. Frame rate cannot change the total.
{
  const a = createDriver(), b = createDriver();
  let ta = 0, tb = 0;
  for (let i = 0; i < 1200; i++) ta += a.step(0.1, 2);   // 120 s in 0.1 s frames
  for (let i = 0; i < 4; i++) tb += b.step(30, 2);       // the same 120 s in four jumps
  assert.ok(Math.abs(ta - tb) <= 1, 'frame rate changes the total by at most a rounding hour');
  assert.ok(ta >= 575 && ta <= 576); // 120 s at 24 h per 5 s
  assert.equal(createDriver().step(60, 0), 0, 'paused: no time passes');
  const c = createDriver(); c.step(1, 1);
  assert.ok(c.fraction() >= 0 && c.fraction() < 1);
}

// Random numbers depend on what is happening, never on when the page loaded.
{
  const x = rngFor(7, 'market', 48), y = rngFor(7, 'market', 48), z = rngFor(7, 'market', 72), w = rngFor(8, 'market', 48);
  const seq = (r) => [r(), r(), r()];
  assert.deepEqual(seq(x), seq(y));
  assert.notDeepEqual(seq(rngFor(7, 'market', 48)), seq(z));
  assert.notDeepEqual(seq(rngFor(7, 'market', 48)), seq(w));
  assert.ok(seq(rngFor(1, 'a')).every((v) => v >= 0 && v < 1));
}
console.log('clock ok');
