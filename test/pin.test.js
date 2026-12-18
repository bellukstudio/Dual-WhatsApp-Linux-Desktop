'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { validatePin, hashPin, verifyPin, Throttle } = require('../app/lib/pin');

test('validatePin accepts 4-12 digits only', () => {
  assert.ok(validatePin('1234'));
  assert.ok(validatePin('123456789012'));
  assert.ok(!validatePin('123'));
  assert.ok(!validatePin('1234567890123'));
  assert.ok(!validatePin('12a4'));
  assert.ok(!validatePin(1234));
});

test('hash verifies only the matching pin and uses a fresh salt', () => {
  const record = hashPin('2468');
  assert.ok(verifyPin('2468', record));
  assert.ok(!verifyPin('2469', record));
  assert.notStrictEqual(hashPin('2468').salt, record.salt);
});

test('verifyPin rejects malformed records', () => {
  assert.ok(!verifyPin('1234', null));
  assert.ok(!verifyPin('1234', { salt: 'zz', hash: 'zz' }));
});

test('throttle locks after max failures and releases after the delay', () => {
  let now = 1000;
  const throttle = new Throttle(3, 30000, () => now);
  throttle.fail(); throttle.fail();
  assert.strictEqual(throttle.remaining(), 0);
  throttle.fail();
  assert.strictEqual(throttle.remaining(), 30000);
  now += 31000;
  assert.strictEqual(throttle.remaining(), 0);
});
