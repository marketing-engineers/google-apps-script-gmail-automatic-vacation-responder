/**
 * @file Code.gs
 * @description Apps Script entry points for Gmail's vacation responder.
 *
 * This file is the adapter: it reads Script Properties, the clock and the
 * script time zone, hands them to the pure functions in Domain.gs, and talks
 * to Gmail. Configure the responder in Project Settings -> Script Properties;
 * see README.md for the keys and their defaults.
 */

/** End-time difference still treated as "already set" by a repeat run. */
const UPDATE_TOLERANCE_MS = 60 * 60 * 1000;

/**
 * @description Turns on the Gmail vacation responder using the Script Properties.
 */
function turnOnVacationResponder() {
  try {
    const config = parseConfig(PropertiesService.getScriptProperties().getProperties());
    const timeZone = Session.getScriptTimeZone();
    const formatLocal = function (ms, pattern) {
      return Utilities.formatDate(new Date(ms), timeZone, pattern);
    };

    // DAYS_ACTIVE decides the return day; Gmail then stops replying when that day starts.
    const computed = computeSchedule(Date.now(), config.daysActive);
    const returnDate = computeBackToWorkDate(formatLocal(computed.endMs, 'yyyy-MM-dd HH:mm'));
    const returnDayStartMs = localMidnightMs(returnDate, function (ms) {
      return parseUtcOffset(formatLocal(ms, 'XXX'));
    });
    const schedule = alignScheduleToReturnDay(computed, returnDayStartMs);

    const current = Gmail.Users.Settings.getVacation('me');
    const currentState = {
      enabled: Boolean(current.enableAutoReply),
      endMs: Number(current.endTime)
    };
    if (!needsUpdate(currentState, schedule, UPDATE_TOLERANCE_MS)) {
      Logger.log('Vacation responder is already enabled and set to the correct end date.');
      return;
    }

    const backToWorkDate = formatBackToWorkDate(formatLocal(schedule.startMs, 'yyyy-MM-dd'), returnDate);

    const templateHtml = HtmlService.createHtmlOutputFromFile(config.templateName).getContent();
    const responseBody = renderTemplate(templateHtml, buildTemplateVariables(config, backToWorkDate));

    Gmail.Users.Settings.updateVacation({
      enableAutoReply: true,
      responseSubject: config.responseSubject,
      responseBodyHtml: responseBody,
      restrictToContacts: config.restrictToContacts,
      restrictToDomain: config.restrictToDomain,
      startTime: String(schedule.startMs),
      endTime: String(schedule.endMs)
    }, 'me');
    Logger.log('Vacation responder has been turned on.');
  } catch (error) {
    Logger.log(`Error turning on vacation responder: ${error.toString()}`);
    throw error;
  }
}

/**
 * @description Turns off the Gmail vacation responder.
 */
function turnOffVacationResponder() {
  try {
    Gmail.Users.Settings.updateVacation({ enableAutoReply: false }, 'me');
    Logger.log('Vacation responder has been turned off.');
  } catch (error) {
    Logger.log(`Error turning off vacation responder: ${error.toString()}`);
    throw error;
  }
}
