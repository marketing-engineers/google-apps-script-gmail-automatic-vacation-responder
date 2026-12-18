'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const domain = require('../Domain.gs');

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/** Formats epoch ms as yyyy-MM-dd in a time zone, like Utilities.formatDate. */
function localIsoDate(ms, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(ms));
}

test('computeSchedule adds the configured days to the run time', () => {
  // Thursday 2026-01-15 18:00 UTC.
  const nowMs = Date.UTC(2026, 0, 15, 18, 0, 0);
  assert.deepEqual({ ...domain.computeSchedule(nowMs, 3) }, {
    startMs: nowMs,
    endMs: Date.UTC(2026, 0, 18, 18, 0, 0)
  });
  assert.equal(domain.computeSchedule(nowMs, 3.5).endMs, Date.UTC(2026, 0, 19, 6, 0, 0));
});

test('computeSchedule rejects invalid input', () => {
  assert.throws(() => domain.computeSchedule(NaN, 3), /nowMs/);
  assert.throws(() => domain.computeSchedule(0, 0), /daysActive/);
});

test('addCalendarDays crosses month, year and leap-day boundaries', () => {
  assert.equal(domain.addCalendarDays('2026-01-31', 1), '2026-02-01');
  assert.equal(domain.addCalendarDays('2026-12-31', 1), '2027-01-01');
  assert.equal(domain.addCalendarDays('2028-02-28', 1), '2028-02-29');
  assert.equal(domain.addCalendarDays('2027-02-28', 1), '2027-03-01');
  assert.equal(domain.addCalendarDays('2026-03-01', -1), '2026-02-28');
  assert.throws(() => domain.addCalendarDays('2026-02-30', 1), /does not exist/);
  assert.throws(() => domain.addCalendarDays('18-12-2026', 1), /yyyy-MM-dd/);
  assert.throws(() => domain.addCalendarDays('2026-12-18', 0.5), /whole number/);
});

test('back-to-work date survives the spring-forward DST change', () => {
  // Europe/Brussels jumps from 02:00 to 03:00 on Sunday 2026-03-29.
  const timeZone = 'Europe/Brussels';
  // Thursday 2026-03-26 00:30 local (UTC+1).
  const nowMs = Date.UTC(2026, 2, 25, 23, 30, 0);
  const { endMs } = domain.computeSchedule(nowMs, 3);
  const lastAwayDate = localIsoDate(endMs, timeZone);
  assert.equal(lastAwayDate, '2026-03-29');
  assert.equal(domain.addCalendarDays(lastAwayDate, 1), '2026-03-30');

  // Responder ends Saturday 23:30 local; the next calendar day is Sunday.
  // Adding 24 hours of milliseconds would land on Monday 00:30 instead.
  const saturdayLateMs = Date.UTC(2026, 2, 28, 22, 30, 0);
  assert.equal(localIsoDate(saturdayLateMs + MS_PER_DAY, timeZone), '2026-03-30');
  assert.equal(domain.addCalendarDays(localIsoDate(saturdayLateMs, timeZone), 1), '2026-03-29');
});

test('back-to-work date survives the fall-back DST change', () => {
  // Europe/Brussels jumps from 03:00 back to 02:00 on Sunday 2026-10-25.
  const timeZone = 'Europe/Brussels';
  // Responder ends Sunday 2026-10-25 00:30 local (still UTC+2), the start of a 25-hour day.
  const sundayEarlyMs = Date.UTC(2026, 9, 24, 22, 30, 0);
  assert.equal(localIsoDate(sundayEarlyMs, timeZone), '2026-10-25');
  // Adding 24 hours of milliseconds lands on Sunday 23:30 and repeats the day.
  assert.equal(localIsoDate(sundayEarlyMs + MS_PER_DAY, timeZone), '2026-10-25');
  assert.equal(domain.addCalendarDays(localIsoDate(sundayEarlyMs, timeZone), 1), '2026-10-26');
});

test('computeBackToWorkDate returns the end day for a morning end, else the next day', () => {
  assert.equal(domain.RETURN_CUTOFF_HOUR, 12);
  // Friday 21:00 + 3.5 days: ends Tuesday 09:00, back Tuesday.
  assert.equal(domain.computeBackToWorkDate('2026-12-22 09:00'), '2026-12-22');
  assert.equal(domain.computeBackToWorkDate('2026-12-21 00:00'), '2026-12-21');
  assert.equal(domain.computeBackToWorkDate('2026-12-21 11:59'), '2026-12-21');
  // Boundary: noon and later count as a day still away.
  assert.equal(domain.computeBackToWorkDate('2026-12-21 12:00'), '2026-12-22');
  // Thursday 18:00 + 3 days: ends Sunday 18:00, back Monday.
  assert.equal(domain.computeBackToWorkDate('2026-12-20 18:00'), '2026-12-21');
  assert.equal(domain.computeBackToWorkDate('2026-12-31 23:30'), '2027-01-01');
});

test('computeBackToWorkDate rejects malformed input', () => {
  for (const value of ['2026-12-21', '2026-12-21 24:00', '2026-12-21 9:00', '2026-12-21 09:60', '2026-02-30 09:00']) {
    assert.throws(() => domain.computeBackToWorkDate(value), /yyyy-MM-dd|does not exist/, value);
  }
});

test('formatBackToWorkDate names the weekday up to 7 days ahead', () => {
  assert.equal(domain.WEEKDAY_MENTION_MAX_DAYS, 7);
  // Friday 2026-12-18 to Monday 2026-12-21: 3 days.
  assert.equal(domain.formatBackToWorkDate('2026-12-18', '2026-12-21'), 'Monday, December 21');
  // Same day: a short morning responder that ends before noon.
  assert.equal(domain.formatBackToWorkDate('2026-12-21', '2026-12-21'), 'Monday, December 21');
  // Next day.
  assert.equal(domain.formatBackToWorkDate('2026-12-20', '2026-12-21'), 'Monday, December 21');
  // Boundary: exactly 7 days, Monday to Monday, still the first Monday after the start.
  assert.equal(domain.formatBackToWorkDate('2026-12-14', '2026-12-21'), 'Monday, December 21');
  // Across a year boundary.
  assert.equal(domain.formatBackToWorkDate('2026-12-31', '2027-01-04'), 'Monday, January 4');
});

test('formatBackToWorkDate leaves the weekday out beyond 7 days', () => {
  // 8 days: "Tuesday" could be read as the Tuesday of the start week.
  assert.equal(domain.formatBackToWorkDate('2026-12-14', '2026-12-22'), 'December 22');
  assert.equal(domain.formatBackToWorkDate('2026-12-18', '2027-01-04'), 'January 4');
  assert.equal(domain.formatBackToWorkDate('2028-02-01', '2028-02-29'), 'February 29');
});

test('formatBackToWorkDate counts calendar days across DST changes', () => {
  // Europe/Brussels: the week of 2026-03-29 has a 23-hour day, the week of 2026-10-25 a 25-hour day.
  assert.equal(domain.formatBackToWorkDate('2026-03-23', '2026-03-30'), 'Monday, March 30');
  assert.equal(domain.formatBackToWorkDate('2026-03-23', '2026-03-31'), 'March 31');
  assert.equal(domain.formatBackToWorkDate('2026-10-19', '2026-10-26'), 'Monday, October 26');
  assert.equal(domain.formatBackToWorkDate('2026-10-19', '2026-10-27'), 'October 27');
});

test('formatBackToWorkDate rejects invalid or out-of-order dates', () => {
  assert.throws(() => domain.formatBackToWorkDate('2026-12-22', '2026-12-21'), /on or after the start date/);
  assert.throws(() => domain.formatBackToWorkDate('21-12-2026', '2026-12-22'), /yyyy-MM-dd/);
  assert.throws(() => domain.formatBackToWorkDate('2026-12-18', '2026-02-30'), /does not exist/);
});

/** Offset east of UTC in minutes for a time zone at an instant, like Utilities.formatDate 'XXX'. */
function offsetMinutesAt(timeZone) {
  return (ms) => {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: timeZone, timeZoneName: 'longOffset' })
      .formatToParts(new Date(ms)).find((part) => part.type === 'timeZoneName').value;
    return name === 'GMT' ? 0 : domain.parseUtcOffset(name.replace('GMT', ''));
  };
}

test('parseUtcOffset reads XXX-style offsets', () => {
  assert.equal(domain.parseUtcOffset('Z'), 0);
  assert.equal(domain.parseUtcOffset('+01:00'), 60);
  assert.equal(domain.parseUtcOffset('-05:30'), -330);
  assert.equal(domain.parseUtcOffset('+0545'), 345);
  assert.throws(() => domain.parseUtcOffset('GMT+1'), /parseUtcOffset/);
});

test('localMidnightMs finds local midnight, including on daylight saving days', () => {
  const brussels = offsetMinutesAt('Europe/Brussels');
  assert.equal(domain.localMidnightMs('2026-12-21', brussels), Date.UTC(2026, 11, 20, 23, 0, 0));
  // Spring forward on 2026-03-29 at 02:00: midnight is still UTC+1, the next midnight is UTC+2.
  assert.equal(domain.localMidnightMs('2026-03-29', brussels), Date.UTC(2026, 2, 28, 23, 0, 0));
  assert.equal(domain.localMidnightMs('2026-03-30', brussels), Date.UTC(2026, 2, 29, 22, 0, 0));
  // Fall back on 2026-10-25 at 03:00: midnight is still UTC+2, the next midnight is UTC+1.
  assert.equal(domain.localMidnightMs('2026-10-25', brussels), Date.UTC(2026, 9, 24, 22, 0, 0));
  assert.equal(domain.localMidnightMs('2026-10-26', brussels), Date.UTC(2026, 9, 25, 23, 0, 0));
  assert.equal(domain.localMidnightMs('2026-07-01', offsetMinutesAt('America/New_York')), Date.UTC(2026, 6, 1, 4, 0, 0));
  assert.equal(domain.localMidnightMs('2026-07-01', () => 0), Date.UTC(2026, 6, 1));
  // Clocks jump from 24:00 to 01:00, so the day starts at 01:00 local.
  assert.equal(domain.localMidnightMs('2026-09-06', offsetMinutesAt('America/Santiago')), Date.UTC(2026, 8, 6, 4, 0, 0));
  assert.equal(domain.localMidnightMs('2026-09-05', offsetMinutesAt('America/Santiago')), Date.UTC(2026, 8, 5, 4, 0, 0));
  assert.equal(domain.localMidnightMs('2026-03-08', offsetMinutesAt('America/Havana')), Date.UTC(2026, 2, 8, 5, 0, 0));
});

test('END_BEFORE_RETURN_DAY_MS is a whole minute so rounding cannot push the end into the return day', () => {
  assert.equal(domain.END_BEFORE_RETURN_DAY_MS, 60 * 1000);
});

test('alignScheduleToReturnDay ends one minute before the return day starts', () => {
  const startMs = Date.UTC(2026, 11, 18, 20, 0, 0);
  const returnDayStartMs = Date.UTC(2026, 11, 20, 23, 0, 0);
  const aligned = domain.alignScheduleToReturnDay({ startMs, endMs: Date.UTC(2026, 11, 21, 0, 48, 0) }, returnDayStartMs);
  assert.deepEqual({ ...aligned }, { startMs, endMs: returnDayStartMs - 60 * 1000 });
  assert.ok(Object.isFrozen(aligned));
  // Ending later than computed (back Tuesday after a Monday 14:00 end) also snaps to the end of the last day away.
  assert.equal(domain.alignScheduleToReturnDay({ startMs, endMs: Date.UTC(2026, 11, 21, 13, 0, 0) },
    Date.UTC(2026, 11, 21, 23, 0, 0)).endMs, Date.UTC(2026, 11, 21, 23, 0, 0) - 60 * 1000);
});

test('alignScheduleToReturnDay keeps the computed end for a same-day return', () => {
  const startMs = Date.UTC(2026, 11, 18, 5, 0, 0);
  const endMs = startMs + 5 * MS_PER_HOUR;
  const todayStartMs = Date.UTC(2026, 11, 17, 23, 0, 0);
  assert.equal(domain.alignScheduleToReturnDay({ startMs, endMs }, todayStartMs).endMs, endMs);
});

test('needsUpdate tolerates small drift but catches real changes', () => {
  const schedule = { startMs: 0, endMs: Date.UTC(2026, 0, 18, 18, 0, 0) };
  const tolerance = MS_PER_HOUR;
  assert.equal(domain.needsUpdate({ enabled: true, endMs: schedule.endMs }, schedule, tolerance), false);
  assert.equal(domain.needsUpdate({ enabled: true, endMs: schedule.endMs - 5 * 60 * 1000 }, schedule, tolerance), false);
  assert.equal(domain.needsUpdate({ enabled: true, endMs: schedule.endMs - tolerance }, schedule, tolerance), false);
  assert.equal(domain.needsUpdate({ enabled: true, endMs: schedule.endMs - tolerance - 1 }, schedule, tolerance), true);
  assert.equal(domain.needsUpdate({ enabled: true, endMs: schedule.endMs + MS_PER_DAY }, schedule, tolerance), true);
  assert.equal(domain.needsUpdate({ enabled: false, endMs: schedule.endMs }, schedule, tolerance), true);
  assert.equal(domain.needsUpdate({ enabled: true, endMs: NaN }, schedule, tolerance), true);
  assert.equal(domain.needsUpdate(null, schedule, tolerance), true);
});
