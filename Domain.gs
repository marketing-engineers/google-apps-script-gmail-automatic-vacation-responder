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

/** Template file names (without `.html`) that may be selected via TEMPLATE_NAME. */
const TEMPLATE_NAMES = Object.freeze(['gmail-response', 'gmail-response-compatible']);

const DEFAULT_OUT_OF_OFFICE_MESSAGE = "I'm currently out of office with limited access to email.";

/** Generic fallbacks used when a Script Property is missing or empty. */
const CONFIG_DEFAULTS = Object.freeze({
  DAYS_ACTIVE: '3.5',
  RESPONSE_SUBJECT: "I'm currently out of office",
  RESTRICT_TO_CONTACTS: 'true',
  RESTRICT_TO_DOMAIN: 'false',
  TEMPLATE_NAME: 'gmail-response',
  COMPANY_LOGO_URL: '',
  YOUR_NAME: 'Your Name',
  PHONE_NUMBER: '',
  URGENT_EMAIL: '',
  WEBSITE_URL: '',
  CUSTOM_MESSAGE: '',
  LOGO_MAX_WIDTH: '200px',
  LOGO_ALT_TEXT: '',
  FONT_STYLESHEET_URL: ''
});

const MAX_DAYS_ACTIVE = 366;
const MAX_LOGO_WIDTH_PX = 600;

/**
 * A responder that ends before this local hour means you are back that same
 * day; one that ends at or after it means you are back the next day.
 */
const RETURN_CUTOFF_HOUR = 12;

/** Largest gap in calendar days between start and return date that still names the weekday. */
const WEEKDAY_MENTION_MAX_DAYS = 7;

const WEEKDAY_NAMES = Object.freeze(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
const MONTH_NAMES = Object.freeze(['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December']);

/**
 * Returns the trimmed property value, or the default when it is missing or blank.
 * @param {Object<string, *>} props
 * @param {string} key
 * @returns {string}
 */
function readSetting_(props, key) {
  const raw = props[key];
  if (raw === undefined || raw === null) {
    return CONFIG_DEFAULTS[key];
  }
  const value = String(raw).trim();
  return value === '' ? CONFIG_DEFAULTS[key] : value;
}

/**
 * Returns the trimmed property value, or throws when it is missing or blank.
 * @param {Object<string, *>} props
 * @param {string} key
 * @returns {string}
 */
function requireSetting_(props, key) {
  const raw = props[key];
  const value = raw === undefined || raw === null ? '' : String(raw).trim();
  if (value === '') {
    throw new Error(`${key} is required; set it in Script Properties.`);
  }
  return value;
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {boolean}
 */
function parseBoolean_(key, value) {
  const normalized = value.toLowerCase();
  if (normalized === 'true') {
    return true;
  }
  if (normalized === 'false') {
    return false;
  }
  throw new Error(`${key} must be "true" or "false".`);
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {string} The URL, or an empty string when unset.
 */
function parseHttpsUrl_(key, value) {
  if (value === '') {
    return '';
  }
  if (!/^https:\/\/[^\s"'<>`]+$/i.test(value)) {
    throw new Error(`${key} must be an https:// URL without spaces or quotes.`);
  }
  return value;
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {string} The address, or an empty string when unset.
 */
function parseEmailAddress_(key, value) {
  if (value === '') {
    return '';
  }
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(value)) {
    throw new Error(`${key} must be a plain email address such as name@example.com.`);
  }
  return value;
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {string} The number as entered, or an empty string when unset.
 */
function parsePhoneNumber_(key, value) {
  if (value === '') {
    return '';
  }
  const digits = value.replace(/\D/g, '');
  if (!/^\+?[0-9 ().-]+$/.test(value) || digits.length < 3 || digits.length > 15) {
    throw new Error(`${key} must be a phone number with 3 to 15 digits, using only digits, spaces and + ( ) . -, for example "+1 555 010 0199".`);
  }
  return value;
}

/**
 * Builds a `tel:` link target from a phone number accepted by parseConfig.
 * @param {string} phoneNumber
 * @returns {string} For example "tel:+15550100199", or an empty string when unset.
 */
function phoneHref(phoneNumber) {
  if (phoneNumber === '') {
    return '';
  }
  return `tel:${phoneNumber.trim().charAt(0) === '+' ? '+' : ''}${phoneNumber.replace(/\D/g, '')}`;
}

/**
 * Picks an email template from the allowlist.
 * @param {string} name Template file name without `.html`.
 * @returns {string}
 */
function selectTemplate(name) {
  if (TEMPLATE_NAMES.indexOf(name) === -1) {
    throw new Error(`TEMPLATE_NAME must be one of: ${TEMPLATE_NAMES.join(', ')}.`);
  }
  return name;
}

/**
 * Turns raw Script Properties into a validated configuration object.
 * COMPANY_NAME is required. Other missing or blank keys fall back to generic defaults; present but invalid
 * values throw, so a typo never silently changes the email people receive.
 * @param {Object<string, *>} props Plain key/value map, e.g. from
 *   `PropertiesService.getScriptProperties().getProperties()`.
 * @returns {Readonly<Object>}
 */
function parseConfig(props) {
  const source = props || {};

  const companyName = requireSetting_(source, 'COMPANY_NAME');
  const daysText = readSetting_(source, 'DAYS_ACTIVE');
  const daysActive = Number(daysText);
  if (!/^\d+(\.\d+)?$/.test(daysText) || !(daysActive > 0) || daysActive > MAX_DAYS_ACTIVE) {
    throw new Error(`DAYS_ACTIVE must be a number above 0 and at most ${MAX_DAYS_ACTIVE}, using a dot for decimals.`);
  }

  const widthMatch = /^(\d+)(px)?$/i.exec(readSetting_(source, 'LOGO_MAX_WIDTH'));
  const logoMaxWidthPx = widthMatch ? Number(widthMatch[1]) : NaN;
  if (!(logoMaxWidthPx >= 1 && logoMaxWidthPx <= MAX_LOGO_WIDTH_PX)) {
    throw new Error(`LOGO_MAX_WIDTH must be a pixel width from 1 to ${MAX_LOGO_WIDTH_PX}, for example "200px".`);
  }

  return Object.freeze({
    daysActive: daysActive,
    responseSubject: readSetting_(source, 'RESPONSE_SUBJECT'),
    restrictToContacts: parseBoolean_('RESTRICT_TO_CONTACTS', readSetting_(source, 'RESTRICT_TO_CONTACTS')),
    restrictToDomain: parseBoolean_('RESTRICT_TO_DOMAIN', readSetting_(source, 'RESTRICT_TO_DOMAIN')),
    templateName: selectTemplate(readSetting_(source, 'TEMPLATE_NAME')),
    companyLogoUrl: parseHttpsUrl_('COMPANY_LOGO_URL', readSetting_(source, 'COMPANY_LOGO_URL')),
    companyName: companyName,
    yourName: readSetting_(source, 'YOUR_NAME'),
    phoneNumber: parsePhoneNumber_('PHONE_NUMBER', readSetting_(source, 'PHONE_NUMBER')),
    urgentEmail: parseEmailAddress_('URGENT_EMAIL', readSetting_(source, 'URGENT_EMAIL')),
    websiteUrl: parseHttpsUrl_('WEBSITE_URL', readSetting_(source, 'WEBSITE_URL')),
    outOfOfficeMessage: readSetting_(source, 'CUSTOM_MESSAGE') || DEFAULT_OUT_OF_OFFICE_MESSAGE,
    logoMaxWidthPx: logoMaxWidthPx,
    logoAltText: readSetting_(source, 'LOGO_ALT_TEXT') || companyName,
    fontStylesheetUrl: parseHttpsUrl_('FONT_STYLESHEET_URL', readSetting_(source, 'FONT_STYLESHEET_URL'))
  });
}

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
 * Parses a `yyyy-MM-dd` calendar date into a UTC midnight Date.
 * @param {string} isoDate
 * @param {string} caller Function name used in error messages.
 * @returns {Date}
 */
function parseIsoDate_(isoDate, caller) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`${caller} expects a yyyy-MM-dd date.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) {
    throw new Error(`${caller} received a date that does not exist.`);
  }
  return date;
}

/**
 * Adds calendar days to a `yyyy-MM-dd` date. Works on the calendar date
 * itself, so daylight saving changes can never skip or repeat a day.
 * @param {string} isoDate Date in `yyyy-MM-dd` form.
 * @param {number} days Whole number of days, may be negative.
 * @returns {string} Date in `yyyy-MM-dd` form.
 */
function addCalendarDays(isoDate, days) {
  if (!Number.isInteger(days)) {
    throw new Error('addCalendarDays expects a yyyy-MM-dd date and a whole number of days.');
  }
  const base = parseIsoDate_(isoDate, 'addCalendarDays');
  return new Date(base.getTime() + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/**
 * Works out the first working day from the moment the responder switches off.
 *
 * Ending before RETURN_CUTOFF_HOUR (for example Tuesday 09:00) means you are
 * back that day, because the responder stops replying that morning. Ending
 * later (for example Sunday 18:00) means you are back the next day.
 * @param {string} endDateTime Responder end in the script time zone, `yyyy-MM-dd HH:mm`.
 * @returns {string} Return date in `yyyy-MM-dd` form.
 */
function computeBackToWorkDate(endDateTime) {
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})$/.exec(endDateTime);
  if (!match || Number(match[2]) > 23 || Number(match[3]) > 59) {
    throw new Error('computeBackToWorkDate expects a yyyy-MM-dd HH:mm date and time.');
  }
  return addCalendarDays(match[1], Number(match[2]) < RETURN_CUTOFF_HOUR ? 0 : 1);
}

/**
 * Formats the return date for the email without numeric date notation, which
 * reads differently per region (12/01 vs 01/12).
 *
 * The weekday is named only when the return date is at most
 * WEEKDAY_MENTION_MAX_DAYS calendar days after the start date. The email is
 * fixed when the responder starts, so within that window the named weekday is
 * always the first one of its kind after any day a reply is sent, and
 * "Monday" can never be read as an earlier Monday.
 * @param {string} startDate Responder start date, `yyyy-MM-dd` in the script time zone.
 * @param {string} backToWorkDate Return date, `yyyy-MM-dd` in the script time zone.
 * @returns {string} For example "Monday, December 21" or "January 4".
 */
function formatBackToWorkDate(startDate, backToWorkDate) {
  const start = parseIsoDate_(startDate, 'formatBackToWorkDate');
  const back = parseIsoDate_(backToWorkDate, 'formatBackToWorkDate');
  const daysAhead = Math.round((back.getTime() - start.getTime()) / MS_PER_DAY);
  // 0 is valid: a short morning run that ends before noon returns the same day.
  if (daysAhead < 0) {
    throw new Error('formatBackToWorkDate expects the return date on or after the start date.');
  }
  const monthDay = `${MONTH_NAMES[back.getUTCMonth()]} ${back.getUTCDate()}`;
  return daysAhead <= WEEKDAY_MENTION_MAX_DAYS
    ? `${WEEKDAY_NAMES[back.getUTCDay()]}, ${monthDay}`
    : monthDay;
}

/**
 * Parses a UTC offset as formatted with the `XXX` date pattern.
 * @param {string} text For example "+01:00", "-05:30" or "Z".
 * @returns {number} Offset east of UTC in minutes.
 */
function parseUtcOffset(text) {
  if (text === 'Z') {
    return 0;
  }
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(text);
  if (!match) {
    throw new Error(`parseUtcOffset expects an offset like "+01:00" or "Z", got "${text}".`);
  }
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === '-' ? -minutes : minutes;
}

/**
 * Finds the epoch milliseconds of 00:00 local time on a calendar date.
 * The offset is looked up at the candidate instant itself, so a date whose
 * offset differs from the day before (a daylight saving change) still lands
 * on its own midnight. When midnight is skipped by a daylight saving jump,
 * the first instant of the day is returned.
 * @param {string} isoDate Date in `yyyy-MM-dd` form.
 * @param {function(number): number} offsetMinutesAt Returns the time zone's
 *   offset east of UTC, in minutes, at an epoch millisecond instant.
 * @returns {number}
 */
function localMidnightMs(isoDate, offsetMinutesAt) {
  const utcMidnight = parseIsoDate_(isoDate, 'localMidnightMs').getTime();
  const localDateAt = function (ms) {
    return new Date(ms + offsetMinutesAt(ms) * 60 * 1000).toISOString().slice(0, 10);
  };
  const first = utcMidnight - offsetMinutesAt(utcMidnight) * 60 * 1000;
  const second = utcMidnight - offsetMinutesAt(first) * 60 * 1000;
  // Where clocks jump forward at midnight (e.g. 23:59 -> 01:00), 00:00 does not
  // exist and the second guess falls back into the previous day; the first
  // guess is then the day's earliest instant.
  return localDateAt(second) === isoDate ? second : first;
}

/**
 * Margin between the responder's end and the start of the return day. A full
 * minute keeps the end on the last day away even if Gmail stores or shows
 * the time rounded to whole seconds or minutes.
 */
const END_BEFORE_RETURN_DAY_MS = 60 * 1000;

/**
 * Moves the responder's end to 23:59 on the last day away, so Gmail stops
 * replying when the email says you are back and its settings page shows your
 * last day away as "Last day".
 * A responder that returns the same day it starts has no full day away, so
 * it keeps its computed end.
 * @param {{startMs: number, endMs: number}} schedule Output of computeSchedule.
 * @param {number} returnDayStartMs Local midnight of the return day, from localMidnightMs.
 * @returns {{startMs: number, endMs: number}}
 */
function alignScheduleToReturnDay(schedule, returnDayStartMs) {
  const alignedEndMs = returnDayStartMs - END_BEFORE_RETURN_DAY_MS;
  return Object.freeze({
    startMs: schedule.startMs,
    endMs: alignedEndMs > schedule.startMs ? alignedEndMs : schedule.endMs
  });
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

/**
 * Builds the placeholder values for both email templates.
 * @param {Readonly<Object>} config Output of parseConfig.
 * @param {string} backToWorkDate Display-ready date string.
 * @returns {Object<string, string>}
 */
function buildTemplateVariables(config, backToWorkDate) {
  return {
    backToWorkDate: backToWorkDate,
    companyLogoUrl: config.companyLogoUrl,
    yourName: config.yourName,
    phoneNumber: config.phoneNumber,
    phoneHref: phoneHref(config.phoneNumber),
    urgentEmail: config.urgentEmail,
    websiteUrl: config.websiteUrl,
    logoMaxWidth: String(config.logoMaxWidthPx),
    logoAltText: config.logoAltText,
    outOfOfficeMessage: config.outOfOfficeMessage,
    fontStylesheetUrl: config.fontStylesheetUrl
  };
}

/**
 * Escapes text for safe use in HTML element content and quoted attributes.
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders an email template.
 *
 * - `{{#key}}...{{/key}}` keeps its content only when `key` is non-empty.
 * - `{{key}}` is replaced with the HTML-escaped value.
 *
 * Values are inserted through a replacer function, so `$` sequences in
 * values are never treated as replacement patterns. Any placeholder without
 * a matching variable throws, which keeps both templates in sync with the code.
 * @param {string} html
 * @param {Object<string, string>} variables
 * @returns {string}
 */
function renderTemplate(html, variables) {
  const has = function (key) {
    return Object.prototype.hasOwnProperty.call(variables, key);
  };
  const requireKey = function (key) {
    if (!has(key)) {
      throw new Error(`Template placeholder {{${key}}} has no value.`);
    }
    return variables[key] === undefined || variables[key] === null ? '' : String(variables[key]);
  };

  const sectionPattern = /\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g;
  let output = html;
  let previous;
  do {
    previous = output;
    output = output.replace(sectionPattern, function (match, key, body) {
      return requireKey(key) === '' ? '' : body;
    });
  } while (output !== previous);

  const leftovers = output.match(/\{\{[^}]*\}\}/g) || [];
  for (let i = 0; i < leftovers.length; i++) {
    if (!/^\{\{\w+\}\}$/.test(leftovers[i])) {
      throw new Error(`Template contains an unbalanced or malformed placeholder: ${leftovers[i]}`);
    }
  }

  // Single pass: inserted values are never scanned for placeholders again.
  return output.replace(/\{\{(\w+)\}\}/g, function (match, key) {
    return escapeHtml(requireKey(key));
  });
}

// Node.js test hook. Apps Script has no `module`, so it skips this block.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TEMPLATE_NAMES: TEMPLATE_NAMES,
    CONFIG_DEFAULTS: CONFIG_DEFAULTS,
    DEFAULT_OUT_OF_OFFICE_MESSAGE: DEFAULT_OUT_OF_OFFICE_MESSAGE,
    parseConfig: parseConfig,
    selectTemplate: selectTemplate,
    computeSchedule: computeSchedule,
    WEEKDAY_MENTION_MAX_DAYS: WEEKDAY_MENTION_MAX_DAYS,
    RETURN_CUTOFF_HOUR: RETURN_CUTOFF_HOUR,
    addCalendarDays: addCalendarDays,
    computeBackToWorkDate: computeBackToWorkDate,
    parseUtcOffset: parseUtcOffset,
    localMidnightMs: localMidnightMs,
    END_BEFORE_RETURN_DAY_MS: END_BEFORE_RETURN_DAY_MS,
    alignScheduleToReturnDay: alignScheduleToReturnDay,
    formatBackToWorkDate: formatBackToWorkDate,
    needsUpdate: needsUpdate,
    phoneHref: phoneHref,
    buildTemplateVariables: buildTemplateVariables,
    escapeHtml: escapeHtml,
    renderTemplate: renderTemplate
  };
}
