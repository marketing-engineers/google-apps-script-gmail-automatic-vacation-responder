'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const domain = require('../Domain.gs');

// Fictional fixture values only.
const FULL_PROPS = Object.freeze({
  DAYS_ACTIVE: '3',
  RESPONSE_SUBJECT: 'Away until Monday',
  RESTRICT_TO_CONTACTS: 'FALSE',
  RESTRICT_TO_DOMAIN: 'true',
  TEMPLATE_NAME: 'gmail-response-compatible',
  COMPANY_LOGO_URL: 'https://example.com/assets/logo.png',
  COMPANY_NAME: 'Example Corp',
  YOUR_NAME: 'Jane Doe',
  PHONE_NUMBER: '+1 555 010 0199',
  URGENT_EMAIL: 'urgent@example.com',
  WEBSITE_URL: 'https://example.com',
  CUSTOM_MESSAGE: 'I am at a conference.',
  LOGO_MAX_WIDTH: '150px',
  LOGO_ALT_TEXT: 'Example Corp logo',
  FONT_STYLESHEET_URL: 'https://example.com/fonts/email-fonts.css'
});

test('parseConfig falls back to generic defaults for missing or blank optional keys', () => {
  for (const props of [{ COMPANY_NAME: 'Example Corp' }, { COMPANY_NAME: ' Example Corp ', DAYS_ACTIVE: '  ', YOUR_NAME: '' }]) {
    const config = domain.parseConfig(props);
    assert.deepEqual({ ...config }, {
      daysActive: 3.5,
      responseSubject: "I'm currently out of office",
      restrictToContacts: true,
      restrictToDomain: false,
      templateName: 'gmail-response',
      companyLogoUrl: '',
      companyName: 'Example Corp',
      yourName: 'Your Name',
      phoneNumber: '',
      urgentEmail: '',
      websiteUrl: '',
      outOfOfficeMessage: domain.DEFAULT_OUT_OF_OFFICE_MESSAGE,
      logoMaxWidthPx: 200,
      logoAltText: 'Example Corp',
      fontStylesheetUrl: ''
    });
    assert.ok(Object.isFrozen(config));
  }
});

test('parseConfig reads and trims every supported Script Property', () => {
  const config = domain.parseConfig({ ...FULL_PROPS, YOUR_NAME: '  Jane Doe  ' });
  assert.equal(config.daysActive, 3);
  assert.equal(config.responseSubject, 'Away until Monday');
  assert.equal(config.restrictToContacts, false);
  assert.equal(config.restrictToDomain, true);
  assert.equal(config.templateName, 'gmail-response-compatible');
  assert.equal(config.companyLogoUrl, 'https://example.com/assets/logo.png');
  assert.equal(config.companyName, 'Example Corp');
  assert.equal(config.yourName, 'Jane Doe');
  assert.equal(config.phoneNumber, '+1 555 010 0199');
  assert.equal(config.urgentEmail, 'urgent@example.com');
  assert.equal(config.websiteUrl, 'https://example.com');
  assert.equal(config.outOfOfficeMessage, 'I am at a conference.');
  assert.equal(config.logoMaxWidthPx, 150);
  assert.equal(config.fontStylesheetUrl, 'https://example.com/fonts/email-fonts.css');
  assert.equal(config.logoAltText, 'Example Corp logo');
});

test('parseConfig requires COMPANY_NAME', () => {
  for (const props of [undefined, {}, { COMPANY_NAME: '' }, { COMPANY_NAME: '   ' }, { COMPANY_NAME: null }]) {
    assert.throws(() => domain.parseConfig(props), /COMPANY_NAME is required/, JSON.stringify(props));
  }
});

test('parseConfig uses the company name as logo alt text unless LOGO_ALT_TEXT is set', () => {
  assert.equal(domain.parseConfig({ COMPANY_NAME: 'Example Corp' }).logoAltText, 'Example Corp');
  assert.equal(domain.parseConfig({ COMPANY_NAME: 'Example Corp', LOGO_ALT_TEXT: 'Example logo' }).logoAltText, 'Example logo');
});

test('parseConfig accepts a unitless logo width and fractional days', () => {
  const config = domain.parseConfig({ COMPANY_NAME: 'Example Corp', LOGO_MAX_WIDTH: '120', DAYS_ACTIVE: '0.5' });
  assert.equal(config.logoMaxWidthPx, 120);
  assert.equal(config.daysActive, 0.5);
});

test('parseConfig rejects invalid values instead of guessing', () => {
  const cases = [
    [{ DAYS_ACTIVE: '0' }, /DAYS_ACTIVE/],
    [{ DAYS_ACTIVE: '-1' }, /DAYS_ACTIVE/],
    [{ DAYS_ACTIVE: '3,5' }, /DAYS_ACTIVE/],
    [{ DAYS_ACTIVE: 'three' }, /DAYS_ACTIVE/],
    [{ DAYS_ACTIVE: '367' }, /DAYS_ACTIVE/],
    [{ DAYS_ACTIVE: '1e2' }, /DAYS_ACTIVE/],
    [{ RESTRICT_TO_CONTACTS: 'yes' }, /RESTRICT_TO_CONTACTS/],
    [{ RESTRICT_TO_DOMAIN: '1' }, /RESTRICT_TO_DOMAIN/],
    [{ TEMPLATE_NAME: 'Code' }, /TEMPLATE_NAME/],
    [{ TEMPLATE_NAME: '../gmail-response' }, /TEMPLATE_NAME/],
    [{ COMPANY_LOGO_URL: 'http://example.com/logo.png' }, /COMPANY_LOGO_URL/],
    [{ COMPANY_LOGO_URL: 'javascript:alert(1)' }, /COMPANY_LOGO_URL/],
    [{ WEBSITE_URL: 'https://example.com/" onmouseover="x' }, /WEBSITE_URL/],
    [{ WEBSITE_URL: 'example.com' }, /WEBSITE_URL/],
    [{ FONT_STYLESHEET_URL: 'http://example.com/fonts.css' }, /FONT_STYLESHEET_URL/],
    [{ FONT_STYLESHEET_URL: 'https://example.com/a.css" onload="x' }, /FONT_STYLESHEET_URL/],
    [{ PHONE_NUMBER: 'call me' }, /PHONE_NUMBER/],
    [{ PHONE_NUMBER: '12' }, /PHONE_NUMBER/],
    [{ PHONE_NUMBER: '+1 555 010 0199 ext. 7' }, /PHONE_NUMBER/],
    [{ PHONE_NUMBER: '1234567890123456' }, /PHONE_NUMBER/],
    [{ PHONE_NUMBER: '+1 555" onclick="x' }, /PHONE_NUMBER/],
    [{ URGENT_EMAIL: 'urgent' }, /URGENT_EMAIL/],
    [{ URGENT_EMAIL: 'Jane Doe <urgent@example.com>' }, /URGENT_EMAIL/],
    [{ URGENT_EMAIL: 'urgent@example.com?subject=x' }, /URGENT_EMAIL/],
    [{ URGENT_EMAIL: 'urgent@example.com" onclick="x' }, /URGENT_EMAIL/],
    [{ URGENT_EMAIL: 'mailto:urgent@example.com' }, /URGENT_EMAIL/],
    [{ LOGO_MAX_WIDTH: '50%' }, /LOGO_MAX_WIDTH/],
    [{ LOGO_MAX_WIDTH: '0px' }, /LOGO_MAX_WIDTH/],
    [{ LOGO_MAX_WIDTH: '601px' }, /LOGO_MAX_WIDTH/],
    [{ LOGO_MAX_WIDTH: '200px; background: red' }, /LOGO_MAX_WIDTH/]
  ];
  for (const [props, message] of cases) {
    assert.throws(() => domain.parseConfig({ COMPANY_NAME: 'Example Corp', ...props }), message, JSON.stringify(props));
  }
});

test('selectTemplate only allows the shipped templates', () => {
  assert.equal(domain.selectTemplate('gmail-response'), 'gmail-response');
  assert.equal(domain.selectTemplate('gmail-response-compatible'), 'gmail-response-compatible');
  assert.throws(() => domain.selectTemplate('appsscript'), /TEMPLATE_NAME/);
  assert.throws(() => domain.selectTemplate(''), /TEMPLATE_NAME/);
});
