// clock.js: pure. The one simulation clock. Time is a whole number of game HOURS since 00:00 on
// 1 January of CLOCK.startYear (state.clock.hour). Nothing in the engine reads a real-time clock.
import { CLOCK, mulberry32 } from './config.js';

export const HOURS_PER_DAY = 24;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Proleptic Gregorian calendar (1860 is a leap year; 1900 is not).
function daysFromCivil(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function civilFromDays(z) {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return { year: yoe + era * 400 + (m <= 2 ? 1 : 0), month: m, day: d };
}

const epochDay = () => daysFromCivil(CLOCK.startYear, 1, 1);

/** {year, month 1-12, day 1-31, hourOfDay 0-23, dayIndex} for a game hour. */
export function dateOf(hour) {
  const h = Math.floor(Number(hour) || 0);
  const dayIndex = Math.floor(h / HOURS_PER_DAY);
  const c = civilFromDays(epochDay() + dayIndex);
  return { ...c, hourOfDay: h - dayIndex * HOURS_PER_DAY, dayIndex };
}

/** Game hour of 00:00 on a calendar date. */
export function hourOf(year, month, day) {
  return (daysFromCivil(year, month, day) - epochDay()) * HOURS_PER_DAY;
}

/** "March 4, 1860" */
export function formatDate(hour) {
  const d = dateOf(hour);
  return `${MONTHS[d.month - 1]} ${d.day}, ${d.year}`;
}

export const daysToHours = (days) => Math.round(days * HOURS_PER_DAY);
export const hoursToDays = (hours) => hours / HOURS_PER_DAY;

/** Game hours that pass per real second at a speed (0 = paused). */
export function hoursPerRealSecond(speed) {
  const secs = CLOCK.secondsPerDay[speed];
  return secs > 0 ? HOURS_PER_DAY / secs : 0;
}

export function newClock() {
  return { hour: 0, speed: 1 };
}

// Deterministic random numbers keyed by what is happening, not by when the page was loaded:
// the same seed + the same key always gives the same stream. This is what makes "advance 30 days at once"
// and "advance 1 day, 30 times" produce identical worlds.
function hashString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
export function rngFor(seed, ...keys) {
  return mulberry32(hashString(`${seed >>> 0}|${keys.join('|')}`));
}

/**
 * Real-time driver for the UI layer. It owns no game state: it turns elapsed real seconds into whole game
 * hours to hand to the scheduler, and keeps the leftover fraction so the map can animate smoothly.
 */
export function createDriver() {
  let carry = 0;
  return {
    /** Whole hours to advance for `dtSec` real seconds at `speed`. */
    step(dtSec, speed) {
      const rate = hoursPerRealSecond(speed);
      if (!(rate > 0) || !(dtSec > 0)) return 0;
      carry += dtSec * rate;
      const whole = Math.floor(carry);
      carry -= whole;
      return whole;
    },
    /** Fraction of the next hour already elapsed, for smooth animation only. */
    fraction: () => carry,
    reset() { carry = 0; },
  };
}
