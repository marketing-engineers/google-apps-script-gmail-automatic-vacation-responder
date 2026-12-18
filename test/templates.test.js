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
  URGENT_EMAIL: 'urgent@example.com',
  WEBSITE_URL: 'https://example.com',
  CUSTOM_MESSAGE: 'I am at a conference.',
  LOGO_MAX_WIDTH: '150px',
  LOGO_ALT_TEXT: 'Example Corp logo',
  FONT_STYLESHEET_URL: 'https://example.com/fonts/email-fonts.css'
});

function readTemplate(name) {
  return fs.readFileSync(path.join(ROOT, `${name}.html`), 'utf8');
}

for (const templateName of domain.TEMPLATE_NAMES) {
  test(`${templateName}.html renders fully with every option set`, () => {
    const config = domain.parseConfig({ ...FULL_PROPS, COMPANY_NAME: 'Example & Co' });
    const output = domain.renderTemplate(readTemplate(templateName),
      domain.buildTemplateVariables(config, 'Monday, January 19'));
    assert.doesNotMatch(output, /\{\{|\}\}/);
    assert.match(output, /<a href="https:\/\/example\.com"[^>]*>\s*<img [^>]*src="https:\/\/example\.com\/assets\/logo\.png"/);
    assert.match(output, /max-width: 150px;/);
    assert.match(output, /I will be back on Monday, January 19/);
    assert.equal(output.match(/href="https:\/\/example\.com"/g).length, 1, 'website is linked from the logo only');
    assert.doesNotMatch(output, />(https:\/\/)?example\.com<\/a>/, 'no website line in the signature');
    assert.match(output, /For urgent matters, please email <a [^>]*href="mailto:urgent@example\.com"[^>]*>urgent@example\.com<\/a>\./);
    assert.doesNotMatch(output, />Urgent</, 'no attention-grabbing urgent badge');
    assert.match(output, />Jane Doe<\/p>\s*<p [^>]*><a [^>]*href="tel:\+15550100199"[^>]*>\+1 555 010 0199<\/a><\/p>/, 'phone number is a tel: link under the name');
    assert.doesNotMatch(output, />Example &amp; Co</, 'company name is not a signature line');
    assert.doesNotMatch(output, /call me/i, 'phone number is not a call to action');
    assert.match(output, /alt="Example Corp logo"/);
    assert.match(output, /I am at a conference\./);
  });

  test(`${templateName}.html hides unset logo, link, phone and urgent contact sections`, () => {
    const config = domain.parseConfig({ COMPANY_NAME: 'Example Corp' });
    const output = domain.renderTemplate(readTemplate(templateName),
      domain.buildTemplateVariables(config, 'Monday, January 19'));
    assert.doesNotMatch(output, /\{\{|\}\}/);
    assert.doesNotMatch(output, /<img/);
    assert.doesNotMatch(output, /<a /);
    assert.doesNotMatch(output, /href="#"/);
    assert.doesNotMatch(output, /For urgent matters/);
    assert.doesNotMatch(output, /mailto:/);
    assert.doesNotMatch(output, /\+1 555|tel:/);
    assert.doesNotMatch(output, /display: none/);
    assert.match(output, new RegExp(domain.DEFAULT_OUT_OF_OFFICE_MESSAGE.replace("'", '&#39;')));
  });

  test(`${templateName}.html shows the logo without a link when WEBSITE_URL is unset`, () => {
    const config = domain.parseConfig({ COMPANY_NAME: 'Example Corp', COMPANY_LOGO_URL: 'https://example.com/logo.png' });
    const output = domain.renderTemplate(readTemplate(templateName),
      domain.buildTemplateVariables(config, 'Monday, January 19'));
    assert.match(output, /<img [^>]*src="https:\/\/example\.com\/logo\.png"/);
    assert.doesNotMatch(output, /<a /);
    assert.match(output, /alt="Example Corp"/, 'alt text falls back to the company name');
  });

  test(`${templateName}.html uses the company design palette and square blocks`, () => {
    const html = readTemplate(templateName);
    for (const token of ['#f8f8ff', '#303030', '#e9b44c', '#c2c2c6']) {
      assert.ok(html.includes(token), `missing design token ${token}`);
    }
    assert.match(html, /border: 3px solid #303030/);
    assert.doesNotMatch(html, /#1a1a1a|#00ff41|#424242|Courier/i, 'colour or font from outside the company design system');
    assert.doesNotMatch(html, /(border-radius|box-shadow)\s*:|linear-gradient\(/);
    assert.doesNotMatch(html, /<script/i);
  });
}

test('signature keeps the name at body size so the return date stays the only heading', () => {
  for (const templateName of domain.TEMPLATE_NAMES) {
    const html = readTemplate(templateName);
    assert.match(html, /font-size: 14px;[^"]*font-weight: (700|bold);[^"]*">\{\{yourName\}\}</, templateName);
    assert.doesNotMatch(html, /border-top: 2px solid/, `${templateName}: no rule above the signature`);
  }
});

test('connector starts at the title block border and runs over its shadow', () => {
  for (const templateName of domain.TEMPLATE_NAMES) {
    const html = readTemplate(templateName);
    // 8px segment inside the shadow row plus 12px below it: one 20px connector from the border.
    assert.match(html, /width: 3px; height: 8px; background-color: #303030;/, templateName);
    assert.match(html, /width: 3px; height: 12px; background-color: #303030;/, templateName);
    assert.doesNotMatch(html, /height: 20px; background-color: #303030;/, `${templateName}: no connector starting below the shadow`);
  }
});

test('compatible template keeps every style inline and loads nothing external', () => {
  const html = readTemplate('gmail-response-compatible');
  assert.doesNotMatch(html, /<style/i);
  assert.doesNotMatch(html, /<link/i);
  assert.doesNotMatch(html, /Poppins/);
});

test('branded template falls back to web-safe fonts wherever it uses Poppins', () => {
  const html = readTemplate('gmail-response');
  const stacks = html.match(/font-family: [^;"]+/g);
  assert.ok(stacks.length > 0);
  for (const stack of stacks) {
    assert.match(stack, /(Arial, Helvetica, sans-serif|'Courier New', Courier, monospace)$/, stack);
  }
});

test('branded template only adds dark mode and small-screen rules on top of inline styles', () => {
  const html = readTemplate('gmail-response');
  const styles = html.match(/<style>([\s\S]*?)<\/style>/g);
  assert.equal(styles.length, 1);
  // Collect the top-level selectors and at-rules of the style block.
  const css = styles[0].replace(/<\/?style>/g, '');
  const topLevel = [];
  let depth = 0;
  let text = '';
  for (const ch of css) {
    if (ch === '{') {
      if (depth === 0) topLevel.push(text.trim());
      depth += 1;
      text = '';
    } else if (ch === '}') {
      depth -= 1;
      text = '';
    } else if (depth === 0) {
      text += ch;
    }
  }
  assert.deepEqual(topLevel, [':root', '@media (max-width: 600px)', '@media (prefers-color-scheme: dark)']);
  assert.match(html, /<meta name="color-scheme" content="light dark">/);
  for (const cls of ['me-bg', 'me-block', 'me-shadow', 'me-line', 'me-text']) {
    assert.ok(html.includes('class="' + cls), 'dark mode class ' + cls + ' is unused');
  }
  assert.match(styles[0], /\.me-bg \{ background-color: #1e1e1e !important; \}/);
  assert.match(html, /<img class="me-text" src="\{\{companyLogoUrl\}\}"/, 'logo alt text must turn light in dark mode');
});

test('compatible template sizes the logo for Outlook from LOGO_MAX_WIDTH', () => {
  const config = domain.parseConfig({ COMPANY_NAME: 'Example Corp', COMPANY_LOGO_URL: 'https://example.com/logo.png', LOGO_MAX_WIDTH: '120px' });
  const output = domain.renderTemplate(readTemplate('gmail-response-compatible'),
    domain.buildTemplateVariables(config, 'Monday, January 19'));
  assert.match(output, /<img [^>]*width="120"/);
  assert.doesNotMatch(output, /width="200"/);
});

// The web font stylesheet is the one branded-only placeholder: the compatible
// template loads nothing external by design.
const BRANDED_ONLY_PLACEHOLDERS = ['{{#fontStylesheetUrl}}', '{{/fontStylesheetUrl}}', '{{fontStylesheetUrl}}'];

test('both templates use the same placeholders', () => {
  const tokens = (name) => [...new Set(readTemplate(name).match(/\{\{[^}]*\}\}/g))]
    .filter((token) => !BRANDED_ONLY_PLACEHOLDERS.includes(token)).sort();
  assert.deepEqual(tokens('gmail-response'), tokens('gmail-response-compatible'));
});

test('branded template loads web fonts only from FONT_STYLESHEET_URL', () => {
  const render = (props) => domain.renderTemplate(readTemplate('gmail-response'),
    domain.buildTemplateVariables(domain.parseConfig({ COMPANY_NAME: 'Example Corp', ...props }), 'Monday, January 19'));
  assert.match(render(FULL_PROPS), /<link href="https:\/\/example\.com\/fonts\/email-fonts\.css" rel="stylesheet">/);
  const withoutFonts = render({});
  assert.doesNotMatch(withoutFonts, /<link/);
  assert.doesNotMatch(readTemplate('gmail-response'), /fonts\.googleapis\.com/);
});
