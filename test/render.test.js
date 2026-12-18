'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const domain = require('../Domain.gs');

test('escapeHtml covers text and attribute contexts', () => {
  assert.equal(domain.escapeHtml(`<b>"Tom" & 'Jerry'</b>`),
    '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;');
});

test('renderTemplate escapes values and keeps $ sequences literal', () => {
  const html = '<p title="{{name}}">{{message}}</p>';
  const output = domain.renderTemplate(html, {
    name: 'Doe & "Sons"',
    message: "Costs $100, $& $' $1 $$ <script>alert(1)</script>"
  });
  assert.equal(output,
    '<p title="Doe &amp; &quot;Sons&quot;">Costs $100, $&amp; $&#39; $1 $$ &lt;script&gt;alert(1)&lt;/script&gt;</p>');
});

test('renderTemplate drops empty sections, including nested ones', () => {
  const html = '{{#logo}}[{{#link}}<a href="{{link}}">{{/link}}{{logo}}{{#link}}</a>{{/link}}]{{/logo}}';
  assert.equal(domain.renderTemplate(html, { logo: 'L', link: 'https://example.com' }),
    '[<a href="https://example.com">L</a>]');
  assert.equal(domain.renderTemplate(html, { logo: 'L', link: '' }), '[L]');
  assert.equal(domain.renderTemplate(html, { logo: '', link: 'https://example.com' }), '');
});

test('renderTemplate fails loudly on missing or malformed placeholders', () => {
  assert.throws(() => domain.renderTemplate('{{unknown}}', {}), /\{\{unknown\}\} has no value/);
  assert.throws(() => domain.renderTemplate('{{#unknown}}x{{/unknown}}', {}), /\{\{unknown\}\} has no value/);
  assert.throws(() => domain.renderTemplate('{{#open}}never closed', { open: 'x' }), /malformed/);
  assert.throws(() => domain.renderTemplate('{{ spaced }}', {}), /malformed/);
});

test('renderTemplate inserts placeholder-like values as plain text', () => {
  assert.equal(domain.renderTemplate('<p>{{message}}</p>', { message: 'Use {{name}} or {{#x}}' }),
    '<p>Use {{name}} or {{#x}}</p>');
});

test('displayUrl drops the scheme and a lone trailing slash', () => {
  assert.equal(domain.displayUrl('https://example.com'), 'example.com');
  assert.equal(domain.displayUrl('https://example.com/'), 'example.com');
  assert.equal(domain.displayUrl('HTTPS://example.com/team/'), 'example.com/team/');
  assert.equal(domain.displayUrl('https://example.com/contact'), 'example.com/contact');
  assert.equal(domain.displayUrl(''), '');
});
