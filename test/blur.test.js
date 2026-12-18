'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { blurCss, revealSelector, normalizeMode, buildBlurScript } = require('../app/blur');

test('off produces no css and no reveal selector', () => {
  assert.strictEqual(blurCss('off'), '');
  assert.strictEqual(revealSelector('off'), '');
});

test('unknown modes fall back to the default', () => {
  assert.strictEqual(normalizeMode('nonsense'), 'all_hover');
  assert.strictEqual(blurCss('nonsense'), blurCss('all_hover'));
});

test('all_hover blurs list, header, messages, avatars and can be revealed', () => {
  const css = blurCss('all_hover');
  for (const needle of [':not([data-nw-reveal])', '#pane-side', '> header', 'yourself', 'msg-container',
    'status-ring', 'whatsapp.net', 'archived-chatlist', 'cell-frame-container']) {
    assert.ok(css.includes(needle), `missing ${needle}`);
  }
  assert.ok(revealSelector('all_hover').includes('#pane-side'));
});

test('all_always never reveals', () => {
  assert.ok(!blurCss('all_always').includes('data-nw-reveal'));
  assert.strictEqual(revealSelector('all_always'), '');
});

test('chat_hover only blurs messages and last-message preview, not avatars', () => {
  const css = blurCss('chat_hover');
  assert.ok(css.includes('msg-container'));
  assert.ok(css.includes('last-msg-status'));
  assert.ok(!css.includes('#pane-side'));
  assert.ok(!css.includes('status-ring'));
  assert.ok(!css.includes('whatsapp.net'));
  assert.ok(revealSelector('chat_hover').includes('last-msg-status'));
});

test('generated injection script is valid JavaScript for every mode', () => {
  for (const mode of ['all_hover', 'all_always', 'chat_hover', 'off']) {
    assert.doesNotThrow(() => new Function(buildBlurScript(mode)));
  }
});
