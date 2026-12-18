/**
 * @file Domain.gs
 * @description Pure vacation responder logic: configuration parsing, schedule
 * math, template selection and HTML rendering.
 *
 * Nothing in this file touches Apps Script services (Gmail, PropertiesService,
 * Session, Utilities, HtmlService) or the clock. Every input arrives as an
 * argument, so the same code runs unchanged in Apps Script and under
 * `node --test`.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;


/**
 * Works out when the responder starts and ends.
 * @param {number} nowMs Current time in epoch milliseconds.
 * @param {number} daysActive Duration in (possibly fractional) days.
 * @returns {{startMs: number, endMs: number}}
 */
function computeSchedule(nowMs, daysActive) {
  if (!Number.isFinite(nowMs)) {
    throw new Error('nowMs must be a finite epoch millisecond value.');
  }
  if (!(daysActive > 0)) {
    throw new Error('daysActive must be above 0.');
  }
  return Object.freeze({
    startMs: nowMs,
    endMs: nowMs + Math.round(daysActive * MS_PER_DAY)
  });
}

/**
 * Adds calendar days to a `yyyy-MM-dd` date. Works on the calendar date
 * itself, so daylight saving changes can never skip or repeat a day.
 * @param {string} isoDate Date in `yyyy-MM-dd` form.
 * @param {number} days Whole number of days, may be negative.
 * @returns {string} Date in `yyyy-MM-dd` form.
 */
function addCalendarDays(isoDate, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match || !Number.isInteger(days)) {
    throw new Error('addCalendarDays expects a yyyy-MM-dd date and a whole number of days.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const base = new Date(Date.UTC(year, month, day));
  if (base.getUTCFullYear() !== year || base.getUTCMonth() !== month || base.getUTCDate() !== day) {
    throw new Error('addCalendarDays received a date that does not exist.');
  }
  return new Date(base.getTime() + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/**
 * Decides whether Gmail's current vacation settings must be rewritten.
 * Replaces an exact millisecond comparison that never matched, which made
 * every trigger run push the end date forward.
 * @param {{enabled: boolean, endMs: number}} current Settings read from Gmail.
 * @param {{endMs: number}} schedule Freshly computed schedule.
 * @param {number} toleranceMs Largest end-time difference treated as "same".
 * @returns {boolean}
 */
function needsUpdate(current, schedule, toleranceMs) {
  if (!current || !current.enabled || !Number.isFinite(current.endMs)) {
    return true;
  }
  return Math.abs(current.endMs - schedule.endMs) > toleranceMs;
}

// Node.js test hook. Apps Script has no `module`, so it skips this block.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    computeSchedule: computeSchedule,
    addCalendarDays: addCalendarDays,
    needsUpdate: needsUpdate
  };
}
