'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { sanitize, DEFAULTS } = require('../app/lib/settings');
const { STRINGS, translate } = require('../app/i18n');

test('sanitize fills defaults from empty or garbage input', () => {
  assert.deepStrictEqual(sanitize(undefined), DEFAULTS);
  assert.deepStrictEqual(sanitize('x'), DEFAULTS);
});

test('sanitize migrates the old settings shape and drops unknown keys', () => {
  const s = sanitize({ personal: { notifications: false, url: 'https://x' }, business: { notifications: true }, app: { darkMode: false } });
  assert.strictEqual(s.personal.notifications, false);
  assert.strictEqual(s.personal.url, undefined);
  assert.strictEqual(s.app.darkMode, false);
  assert.strictEqual(s.app.blurMode, 'all_hover');
});

test('sanitize rejects invalid values', () => {
  const s = sanitize({ app: { blurMode: 'x', autoLockMinutes: 7, language: 'fr', closeToTray: 'yes' } });
  assert.strictEqual(s.app.blurMode, 'all_hover');
  assert.strictEqual(s.app.autoLockMinutes, 0);
  assert.strictEqual(s.app.language, '');
  assert.strictEqual(s.app.closeToTray, true);
});

test('Indonesian has every English string', () => {
  const missing = Object.keys(STRINGS.en).filter((k) => !(k in STRINGS.id));
  assert.deepStrictEqual(missing, []);
});

test('translate substitutes variables and falls back to the key', () => {
  assert.strictEqual(translate('en', 'lock.wait', { s: 5 }), 'Too many attempts. Try again in 5s.');
  assert.strictEqual(translate('id', 'no.such.key'), 'no.such.key');
});

test('every data-i18n key used in index.html exists', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '../app/index.html'), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-title|-aria|-ph)?="([^"]+)"/g)].map((m) => m[1]);
  const missing = keys.filter((k) => !(k in STRINGS.en));
  assert.deepStrictEqual(missing, []);
});
