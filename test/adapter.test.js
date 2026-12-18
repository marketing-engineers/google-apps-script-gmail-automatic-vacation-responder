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
      getScriptProperties: () => ({ getProperties: () => ({ ...props }) })
    },
    Session: { getScriptTimeZone: () => timeZone },
    Utilities: {
      formatDate: (date, zone, pattern) => {
        assert.equal(pattern, 'yyyy-MM-dd');
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
        }).format(date);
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
  assert.equal(settings.endTime, String(Date.UTC(2026, 0, 18, 17, 0, 0)));
  assert.match(settings.responseBodyHtml, /DTD XHTML 1\.0 Transitional/);
  assert.match(settings.responseBodyHtml, /I will be back on 2026-01-19/);
  assert.match(settings.responseBodyHtml, /Back soon, \$&amp; friends\./);
  assert.match(settings.responseBodyHtml, /Jane Doe/);
});

test('turnOnVacationResponder shows the next calendar day across spring-forward DST', () => {
  // Ends Saturday 2026-03-28 23:30 in Brussels, the night before clocks move forward.
  const endMs = Date.UTC(2026, 2, 28, 22, 30, 0);
  const { sandbox, updates } = loadScript({ nowMs: endMs - 2 * 24 * MS_PER_HOUR, props: { DAYS_ACTIVE: '2' } });
  sandbox.turnOnVacationResponder();
  assert.match(updates[0].settings.responseBodyHtml, /I will be back on 2026-03-29/);
});

test('turnOnVacationResponder leaves a matching responder alone', () => {
  const nowMs = Date.UTC(2026, 0, 15, 17, 0, 0);
  const endMs = Date.UTC(2026, 0, 19, 5, 0, 0);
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

test('turnOffVacationResponder disables the auto-reply', () => {
  const { sandbox, updates } = loadScript({ nowMs: 0 });
  sandbox.turnOffVacationResponder();
  assert.deepEqual(JSON.parse(JSON.stringify(updates)), [{ settings: { enableAutoReply: false }, user: 'me' }]);
});
