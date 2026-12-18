'use strict';
// Settings schema, defaults and sanitising. Pure module (no Electron) so it can be unit-tested.

const BLUR_MODES = ['all_hover', 'all_always', 'chat_hover', 'off'];
const LANGUAGES = ['', 'en', 'id']; // '' = follow system
const AUTO_LOCK_CHOICES = [0, 5, 15, 30, 60];

const DEFAULTS = Object.freeze({
  personal: { notifications: true },
  business: { notifications: true },
  app: {
    darkMode: true,
    blurMode: 'all_hover',
    blurOnFocusLoss: false,
    preloadBusiness: true,
    closeToTray: true,
    minimizeToTray: false,
    startOnLogin: false,
    autoLockMinutes: 0,
    language: '',
  },
});

const bool = (value, fallback) => (typeof value === 'boolean' ? value : fallback);
const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/** Returns a complete, valid settings object from any input (old versions, garbage, partial). */
function sanitize(input) {
  const src = input && typeof input === 'object' ? input : {};
  const personal = src.personal && typeof src.personal === 'object' ? src.personal : {};
  const business = src.business && typeof src.business === 'object' ? src.business : {};
  const app = src.app && typeof src.app === 'object' ? src.app : {};
  const d = DEFAULTS;
  return {
    personal: { notifications: bool(personal.notifications, d.personal.notifications) },
    business: { notifications: bool(business.notifications, d.business.notifications) },
    app: {
      darkMode: bool(app.darkMode, d.app.darkMode),
      blurMode: pick(app.blurMode, BLUR_MODES, d.app.blurMode),
      blurOnFocusLoss: bool(app.blurOnFocusLoss, d.app.blurOnFocusLoss),
      preloadBusiness: bool(app.preloadBusiness, d.app.preloadBusiness),
      closeToTray: bool(app.closeToTray, d.app.closeToTray),
      minimizeToTray: bool(app.minimizeToTray, d.app.minimizeToTray),
      startOnLogin: bool(app.startOnLogin, d.app.startOnLogin),
      autoLockMinutes: pick(Number(app.autoLockMinutes), AUTO_LOCK_CHOICES, d.app.autoLockMinutes),
      language: pick(app.language, LANGUAGES, d.app.language),
    },
  };
}

module.exports = { DEFAULTS, BLUR_MODES, LANGUAGES, AUTO_LOCK_CHOICES, sanitize };
