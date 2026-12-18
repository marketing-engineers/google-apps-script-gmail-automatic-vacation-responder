'use strict';

// Runs Domain.gs and Code.gs together in a sandbox with fake Apps Script
// services, the way Apps Script loads every .gs file into one global scope.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const MS_PER_HOUR = 60 * 60 * 1000;

function loadScript({ props = {}, vacation = { enableAutoReply: false }, nowMs, timeZone = 'Europe/Brussels' }) {
  const updates = [];
  const logs = [];
  const sandbox = {
    Date: class extends Date {
      static now() {
        return nowMs;
      }
    },
    Intl: Intl,
    Logger: { log: (message) => logs.push(String(message)) },
    PropertiesService: {
      getScriptProperties: () => ({ getProperties: () => ({ COMPANY_NAME: 'Example Corp', ...props }) })
    },
    Session: { getScriptTimeZone: () => timeZone },
    Utilities: {
      formatDate: (date, zone, pattern) => {
        if (pattern === 'XXX') {
          const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
            .formatToParts(date).find((part) => part.type === 'timeZoneName').value;
          return name === 'GMT' ? 'Z' : name.replace('GMT', '');
        }
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
          timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
        }).formatToParts(date).map((part) => [part.type, part.value]));
        const isoDate = `${parts.year}-${parts.month}-${parts.day}`;
        if (pattern === 'yyyy-MM-dd') return isoDate;
        assert.equal(pattern, 'yyyy-MM-dd HH:mm');
        return `${isoDate} ${parts.hour}:${parts.minute}`;
      }
    },
    HtmlService: {
      createHtmlOutputFromFile: (name) => ({
        getContent: () => fs.readFileSync(path.join(ROOT, `${name}.html`), 'utf8')
      })
    },
    Gmail: {
      Users: {
        Settings: {
          getVacation: () => vacation,
          updateVacation: (settings, user) => updates.push({ settings, user })
        }
      }
    }
  };
  vm.createContext(sandbox);
  for (const file of ['Code.gs', 'Domain.gs']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  return { sandbox, updates, logs };
}

test('turnOnVacationResponder writes the schedule, template and flags to Gmail', () => {
  // Thursday 2026-01-15 18:00 in Brussels (UTC+1).
  const nowMs = Date.UTC(2026, 0, 15, 17, 0, 0);
  const { sandbox, updates } = loadScript({
    nowMs,
    props: {
      DAYS_ACTIVE: '3',
      RESPONSE_SUBJECT: 'Away',
      RESTRICT_TO_CONTACTS: 'false',
      TEMPLATE_NAME: 'gmail-response-compatible',
      YOUR_NAME: 'Jane Doe',
      CUSTOM_MESSAGE: 'Back soon, $& friends.'
    }
  });
  sandbox.turnOnVacationResponder();

  assert.equal(updates.length, 1);
  const { settings, user } = updates[0];
  assert.equal(user, 'me');
  assert.equal(settings.enableAutoReply, true);
  assert.equal(settings.responseSubject, 'Away');
  assert.equal(settings.restrictToContacts, false);
  assert.equal(settings.restrictToDomain, false);
  assert.equal(settings.startTime, String(nowMs));
  // Sunday 18:00 means back Monday, so replies stop at the end of Sunday, Brussels time.
  assert.equal(settings.endTime, String(Date.UTC(2026, 0, 18, 23, 0, 0) - 60 * 1000));
  assert.match(settings.responseBodyHtml, /DTD XHTML 1\.0 Transitional/);
  assert.match(settings.responseBodyHtml, /I will be back on Monday, January 19/);
  assert.match(settings.responseBodyHtml, /Back soon, \$&amp; friends\./);
  assert.match(settings.responseBodyHtml, /Jane Doe/);
});

test('turnOnVacationResponder shows the next calendar day across spring-forward DST', () => {
  // Ends Saturday 2026-03-28 23:30 in Brussels, the night before clocks move forward.
  const endMs = Date.UTC(2026, 2, 28, 22, 30, 0);
  const { sandbox, updates } = loadScript({ nowMs: endMs - 2 * 24 * MS_PER_HOUR, props: { DAYS_ACTIVE: '2' } });
  sandbox.turnOnVacationResponder();
  assert.match(updates[0].settings.responseBodyHtml, /I will be back on Sunday, March 29/);
});

test('turnOnVacationResponder counts the 7-day weekday window from the local start date', () => {
  // Starts Monday 2026-12-14 00:30 in Brussels, which is still Sunday 23:30 UTC.
  const nowMs = Date.UTC(2026, 11, 13, 23, 30, 0);
  // Ends Sunday 2026-12-20: back Monday 2026-12-21, 7 local days after the start.
  const week = loadScript({ nowMs, props: { DAYS_ACTIVE: '6.5' } });
  week.sandbox.turnOnVacationResponder();
  assert.match(week.updates[0].settings.responseBodyHtml, /I will be back on Monday, December 21</);
  // Ends Monday 2026-12-21: back Tuesday 2026-12-22, 8 local days after the start.
  const longer = loadScript({ nowMs, props: { DAYS_ACTIVE: '7.5' } });
  longer.sandbox.turnOnVacationResponder();
  assert.match(longer.updates[0].settings.responseBodyHtml, /I will be back on December 22</);
});

test('turnOnVacationResponder shows the end day when the responder ends in the morning', () => {
  // Friday 2026-12-18 21:00 in Brussels plus 3.5 days ends Tuesday 2026-12-22 09:00.
  const nowMs = Date.UTC(2026, 11, 18, 20, 0, 0);
  const { sandbox, updates } = loadScript({ nowMs, props: { DAYS_ACTIVE: '3.5' } });
  sandbox.turnOnVacationResponder();
  // Back Tuesday, so replies stop at the end of Monday 2026-12-21, Brussels time.
  assert.equal(updates[0].settings.endTime, String(Date.UTC(2026, 11, 21, 23, 0, 0) - 60 * 1000));
  assert.match(updates[0].settings.responseBodyHtml, /I will be back on Tuesday, December 22</);
});

test('turnOnVacationResponder ends replies when the return day starts, so Gmail shows the last day away', () => {
  // Friday 2026-12-18 21:00 in Brussels plus 2.2 days computes Monday 01:48.
  const nowMs = Date.UTC(2026, 11, 18, 20, 0, 0);
  const { sandbox, updates } = loadScript({ nowMs, props: { DAYS_ACTIVE: '2.2' } });
  sandbox.turnOnVacationResponder();
  const { settings } = updates[0];
  assert.match(settings.responseBodyHtml, /I will be back on Monday, December 21</);
  // Sunday 2026-12-20 23:59 in Brussels.
  assert.equal(settings.endTime, String(Date.UTC(2026, 11, 20, 23, 0, 0) - 60 * 1000));
  assert.equal(settings.startTime, String(nowMs));
});

test('turnOnVacationResponder aligns the end with midnight on a daylight saving day', () => {
  // Friday 2026-03-27 21:00 in Brussels (UTC+1) plus 2.5 days: back Monday 2026-03-30, after clocks moved to UTC+2.
  const nowMs = Date.UTC(2026, 2, 27, 20, 0, 0);
  const { sandbox, updates } = loadScript({ nowMs, props: { DAYS_ACTIVE: '2.5' } });
  sandbox.turnOnVacationResponder();
  assert.equal(updates[0].settings.endTime, String(Date.UTC(2026, 2, 29, 22, 0, 0) - 60 * 1000));
});

test('turnOnVacationResponder handles a short morning responder that ends the same day', () => {
  // Friday 2026-12-18 06:00 in Brussels plus 0.2 days ends 10:48 the same day.
  const nowMs = Date.UTC(2026, 11, 18, 5, 0, 0);
  const { sandbox, updates } = loadScript({ nowMs, props: { DAYS_ACTIVE: '0.2' } });
  sandbox.turnOnVacationResponder();
  assert.match(updates[0].settings.responseBodyHtml, /I will be back on Friday, December 18</);
  // No full day away: the computed end (10:48) is kept.
  assert.equal(updates[0].settings.endTime, String(nowMs + Math.round(0.2 * 24 * MS_PER_HOUR)));
});

test('turnOnVacationResponder leaves a matching responder alone', () => {
  const nowMs = Date.UTC(2026, 0, 15, 17, 0, 0);
  // Thursday 18:00 + 3.5 days: back Monday, so the end of Sunday in Brussels.
  const endMs = Date.UTC(2026, 0, 18, 23, 0, 0) - 60 * 1000;
  const { sandbox, updates, logs } = loadScript({
    nowMs: nowMs + 10 * 60 * 1000,
    vacation: { enableAutoReply: true, endTime: String(endMs) }
  });
  sandbox.turnOnVacationResponder();
  assert.equal(updates.length, 0);
  assert.match(logs.join('\n'), /already enabled/);
});

test('turnOnVacationResponder updates a responder whose end date drifted', () => {
  const nowMs = Date.UTC(2026, 0, 15, 17, 0, 0);
  const { sandbox, updates } = loadScript({
    nowMs,
    vacation: { enableAutoReply: true, endTime: String(nowMs) }
  });
  sandbox.turnOnVacationResponder();
  assert.equal(updates.length, 1);
});

test('turnOnVacationResponder logs and rethrows invalid configuration', () => {
  const { sandbox, updates, logs } = loadScript({ nowMs: 0, props: { DAYS_ACTIVE: 'soon' } });
  assert.throws(() => sandbox.turnOnVacationResponder(), /DAYS_ACTIVE/);
  assert.equal(updates.length, 0);
  assert.match(logs.join('\n'), /Error turning on vacation responder: .*DAYS_ACTIVE/);
});

test('turnOnVacationResponder fails without COMPANY_NAME', () => {
  const { sandbox, updates } = loadScript({ nowMs: 0, props: { COMPANY_NAME: '' } });
  assert.throws(() => sandbox.turnOnVacationResponder(), /COMPANY_NAME is required/);
  assert.equal(updates.length, 0);
});

test('turnOffVacationResponder disables the auto-reply', () => {
  const { sandbox, updates } = loadScript({ nowMs: 0 });
  sandbox.turnOffVacationResponder();
  assert.deepEqual(JSON.parse(JSON.stringify(updates)), [{ settings: { enableAutoReply: false }, user: 'me' }]);
});
