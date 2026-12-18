'use strict';
// PIN hashing (scrypt + random salt) and brute-force throttling. Pure module, unit-testable.
const crypto = require('crypto');

function validatePin(pin) {
  return typeof pin === 'string' && /^\d{4,12}$/.test(pin);
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pin, salt, 32);
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}

function verifyPin(pin, record) {
  if (!record || typeof record.salt !== 'string' || typeof record.hash !== 'string') return false;
  if (typeof pin !== 'string') return false;
  const expected = Buffer.from(record.hash, 'hex');
  if (expected.length !== 32) return false;
  const actual = crypto.scryptSync(pin, Buffer.from(record.salt, 'hex'), 32);
  return crypto.timingSafeEqual(actual, expected);
}

/** After `max` wrong attempts, refuses further attempts for `lockMs`. */
class Throttle {
  constructor(max = 5, lockMs = 30000, now = () => Date.now()) {
    this.max = max;
    this.lockMs = lockMs;
    this.now = now;
    this.failures = 0;
    this.until = 0;
  }
  /** Milliseconds left before another attempt is allowed (0 = allowed). */
  remaining() {
    return Math.max(0, this.until - this.now());
  }
  fail() {
    this.failures += 1;
    if (this.failures >= this.max) {
      this.failures = 0;
      this.until = this.now() + this.lockMs;
    }
  }
  reset() {
    this.failures = 0;
    this.until = 0;
  }
}

module.exports = { validatePin, hashPin, verifyPin, Throttle };
