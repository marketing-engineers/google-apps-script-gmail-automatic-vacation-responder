'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const domain = require('../Domain.gs');

const ROOT = path.join(__dirname, '..');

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
  WEBSITE_URL: 'https://example.com',
  CUSTOM_MESSAGE: 'I am at a conference.',
  LOGO_MAX_WIDTH: '150px',
  LOGO_ALT_TEXT: 'Example Corp logo'
});

function readTemplate(name) {
  return fs.readFileSync(path.join(ROOT, `${name}.html`), 'utf8');
}

for (const templateName of domain.TEMPLATE_NAMES) {
  test(`${templateName}.html renders fully with every option set`, () => {
    const config = domain.parseConfig({ ...FULL_PROPS, COMPANY_NAME: 'Example & Co' });
    const output = domain.renderTemplate(readTemplate(templateName),
      domain.buildTemplateVariables(config, '2026-01-19'));
    assert.doesNotMatch(output, /\{\{|\}\}/);
    assert.match(output, /<a href="https:\/\/example\.com"[^>]*>\s*<img src="https:\/\/example\.com\/assets\/logo\.png"/);
    assert.match(output, /max-width: 150px;/);
    assert.match(output, /I will be back on 2026-01-19/);
    assert.match(output, /Phone: \+1 555 010 0199/);
    assert.match(output, /Example &amp; Co/);
    assert.match(output, /I am at a conference\./);
  });

  test(`${templateName}.html hides unset logo, link and phone sections`, () => {
    const config = domain.parseConfig({});
    const output = domain.renderTemplate(readTemplate(templateName),
      domain.buildTemplateVariables(config, '2026-01-19'));
    assert.doesNotMatch(output, /\{\{|\}\}/);
    assert.doesNotMatch(output, /<img/);
    assert.doesNotMatch(output, /<a /);
    assert.doesNotMatch(output, /href="#"/);
    assert.doesNotMatch(output, /FOR URGENT MATTERS ONLY/);
    assert.doesNotMatch(output, /display: none/);
    assert.match(output, new RegExp(domain.DEFAULT_OUT_OF_OFFICE_MESSAGE.replace("'", '&#39;')));
  });

  test(`${templateName}.html shows the logo without a link when WEBSITE_URL is unset`, () => {
    const config = domain.parseConfig({ COMPANY_LOGO_URL: 'https://example.com/logo.png' });
    const output = domain.renderTemplate(readTemplate(templateName),
      domain.buildTemplateVariables(config, '2026-01-19'));
    assert.match(output, /<img src="https:\/\/example\.com\/logo\.png"/);
    assert.doesNotMatch(output, /<a /);
  });
}

test('compatible template sizes the logo for Outlook from LOGO_MAX_WIDTH', () => {
  const config = domain.parseConfig({ COMPANY_LOGO_URL: 'https://example.com/logo.png', LOGO_MAX_WIDTH: '120px' });
  const output = domain.renderTemplate(readTemplate('gmail-response-compatible'),
    domain.buildTemplateVariables(config, '2026-01-19'));
  assert.match(output, /<img [^>]*width="120"/);
  assert.doesNotMatch(output, /width="200"/);
});

test('both templates use the same placeholders', () => {
  const tokens = (name) => [...new Set(readTemplate(name).match(/\{\{[^}]*\}\}/g))].sort();
  assert.deepEqual(tokens('gmail-response'), tokens('gmail-response-compatible'));
});
