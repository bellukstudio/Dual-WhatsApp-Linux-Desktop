'use strict';
// Loaded as a plain <script> in the (sandboxed) UI -> window.NWBlur, and via require() in tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NWBlur = factory();
})(typeof self !== 'undefined' ? self : this, function () {
// Chat privacy blur for WhatsApp Web webviews.
// Port of the blur logic from the reference Tauri app: CSS is generated per mode and injected
// into each webview; "reveal on hover" is driven by an attribute set from script (not :hover),
// and is suspended while scrolling so there is no extra per-frame work.

const BLUR_MODES = ['all_hover', 'all_always', 'chat_hover', 'off'];
const DEFAULT_BLUR_MODE = 'all_hover';
const REVEAL_ATTR = 'data-nw-reveal';

const LIST_SELECTORS = [
  '[data-testid="cell-frame-container"]',
  ':is(#pane-side, [data-testid="chat-list"], [data-testid="archived-chatlist"]) [role="listitem"]',
  ':is(#pane-side, [data-testid="chat-list"], [data-testid="archived-chatlist"]) [role="row"]',
  '[data-testid*="yourself" i]',
];
const HEADER_SELECTORS = [
  ':is(#main, [data-testid="conversation-panel-wrapper"]) > header',
  ':is(#main, [data-testid="conversation-panel-wrapper"]) header',
  '[data-testid="conversation-header"]',
  '[data-testid*="conversation-header" i]',
  '[data-testid*="conversation-panel-header" i]',
];
// Message bubbles: blurred with `filter` per bubble.
const MESSAGE_SELECTOR =
  ':is(#main, [data-testid="conversation-panel-wrapper"]) [data-testid="msg-container"]';
// Last-message preview in the chat list row.
const LAST_MESSAGE_SELECTOR = '[data-testid="last-msg-status"]';
// Chat-list avatars are SVG (<image> inside a status ring), not <img>.
const STATUS_RING_SELECTOR =
  '[data-testid*="status-ring" i], svg:has(> g > image), svg:has(> image)';
const AVATAR_SELECTOR =
  ':is(#pane-side, [data-testid="chat-list"], [data-testid="archived-chatlist"]) ' +
  ':is(img, canvas, [data-icon*="default" i], [data-icon*="user" i], [data-icon*="group" i], [data-icon*="avatar" i])';
// Profile pictures anywhere, recognised by source. Images inside message bubbles/dialogs excluded.
const PROFILE_IMG_SELECTOR =
  'img:is([src*="whatsapp.net"], [src^="blob:"], [src^="data:image/jpeg"], [src^="data:image/webp"])';

function normalizeMode(mode) {
  return BLUR_MODES.includes(mode) ? mode : DEFAULT_BLUR_MODE;
}

// Chat list + header (text via text-shadow, images via filter).
function textSelectors(mode) {
  return mode === 'off' || mode === 'chat_hover' ? [] : [...LIST_SELECTORS, ...HEADER_SELECTORS];
}

// Last-message preview only (used by "chat_hover").
function previewTextSelectors(mode) {
  return mode === 'chat_hover' ? [LAST_MESSAGE_SELECTOR] : [];
}

function messageSelectors(mode) {
  return mode === 'off' ? [] : [MESSAGE_SELECTOR];
}

function revealsOnHover(mode) {
  return mode !== 'off' && mode !== 'all_always';
}

function revealSelector(mode) {
  mode = normalizeMode(mode);
  if (!revealsOnHover(mode)) return '';
  return [...textSelectors(mode), ...previewTextSelectors(mode), ...messageSelectors(mode)].join(', ');
}

function blurCss(mode) {
  mode = normalizeMode(mode);
  const texts = textSelectors(mode);
  const previews = previewTextSelectors(mode);
  const messages = messageSelectors(mode);
  if (!texts.length && !previews.length && !messages.length) return '';

  const hover = revealsOnHover(mode);
  const guard = hover ? `:not([${REVEAL_ATTR}])` : '';
  const join = (list, tail) => list.map((s) => `${s}${guard}${tail}`).join(', ');
  const textBlur = 'color: transparent !important; text-shadow: 0 0 8px rgba(150,160,155,.9) !important;';

  let css = '';
  if (messages.length) css += `${join(messages, '')} { filter: blur(8px) !important; } `;
  if (previews.length) css += `${join(previews, '')}, ${join(previews, ' *')} { ${textBlur} } `;
  if (texts.length) {
    css += `${join(texts, '')}, ${join(texts, ' *')} { ${textBlur} } `;
    const inside = ':not(:is([data-testid="msg-container"], [role="dialog"]) *)';
    const avatarGuard = hover ? `:not([${REVEAL_ATTR}] *)` : '';
    css += [
      join(texts, ' img'),
      join(texts, ' video'),
      join(texts, ' canvas'),
      join(texts, ' [data-icon]'),
      `${AVATAR_SELECTOR}${avatarGuard}`,
      `${PROFILE_IMG_SELECTOR}${avatarGuard}${inside}`,
      `${STATUS_RING_SELECTOR}${avatarGuard}${inside}`,
    ].join(', ') + ' { filter: blur(8px) !important; }';
  }
  return css;
}

// Runs inside the webview page. Installed once; later calls only update CSS + reveal selector.
function installer(css, reveal, revealAttr) {
  if (!window.__NW_BLUR_INSTALLED__) {
    window.__NW_BLUR_INSTALLED__ = true;
    const styleId = '__nw_blur';
    let revealSel = '';
    let revealed = [];
    let scrolling = false;
    let scrollTimer = 0;
    const clearReveal = () => {
      for (const el of revealed) el.removeAttribute(revealAttr);
      revealed = [];
    };
    window.__NW_SET_BLUR__ = (nextCss, nextReveal) => {
      let style = document.getElementById(styleId);
      if (!style) {
        style = document.createElement('style');
        style.id = styleId;
        (document.head || document.documentElement).appendChild(style);
      }
      style.textContent = nextCss;
      revealSel = nextReveal || '';
      clearReveal();
    };
    // While scrolling everything stays blurred and hover is ignored.
    document.addEventListener('scroll', () => {
      if (!scrolling) clearReveal();
      scrolling = true;
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => { scrolling = false; }, 150);
    }, { capture: true, passive: true });
    document.addEventListener('mouseover', (event) => {
      if (scrolling || !revealSel) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const first = target.closest(revealSel);
      if (first === (revealed[0] || null)) return;
      clearReveal();
      // Reveal all matching ancestors too, so a parent's blur doesn't cover the revealed child.
      for (let el = first; el; el = el.parentElement ? el.parentElement.closest(revealSel) : null) {
        el.setAttribute(revealAttr, '');
        revealed.push(el);
      }
    }, { passive: true });
    document.addEventListener('mouseout', (event) => {
      if (!event.relatedTarget) clearReveal();
    }, { passive: true });
    window.addEventListener('blur', clearReveal);
  }
  window.__NW_SET_BLUR__(css, reveal);
}

function buildBlurScript(mode) {
  mode = normalizeMode(mode);
  return `(${installer.toString()})(${JSON.stringify(blurCss(mode))}, ${JSON.stringify(
    revealSelector(mode)
  )}, ${JSON.stringify(REVEAL_ATTR)});`;
}

return { BLUR_MODES, DEFAULT_BLUR_MODE, normalizeMode, blurCss, revealSelector, buildBlurScript };

});
