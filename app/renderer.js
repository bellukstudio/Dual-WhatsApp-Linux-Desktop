'use strict';
// UI logic for the app shell. Runs sandboxed (no Node); talks to the main process via window.api.
(() => {
  const api = window.api;
  const { normalizeMode, buildBlurScript, DEFAULT_BLUR_MODE } = window.NWBlur;
  const { translate } = window.NWI18n;

  const ACCOUNTS = ['personal', 'business'];
  const WA_URL = 'https://web.whatsapp.com';
  const MAX_RELOADS = 3;
  const NETWORK_ERRORS = [-2, -7, -21, -100, -101, -102, -105, -106, -109, -118];
  const AUTO_LOCK_CHOICES = [0, 5, 15, 30, 60];

  const $ = (id) => document.getElementById(id);
  const state = {
    settings: null,
    lang: 'en',
    locale: 'en',
    blurMode: DEFAULT_BLUR_MODE, // current (possibly previewed) mode
    quickBlur: false,
    windowFocused: true,
    activeTab: 'personal',
    locks: { personal: { hasPin: false, locked: false }, business: { hasPin: false, locked: false } },
    unread: { personal: 0, business: 0 },
    pinDialog: null, // { mode, account }
  };

  const t = (key, vars) => translate(state.lang, key, vars);

  const accounts = ACCOUNTS.map((id) => ({
    id,
    wv: $(`${id}Webview`),
    container: $(`${id}Container`),
    error: $(`${id}Error`),
    errorText: $(`${id}ErrorText`),
    lock: $(`${id}Lock`),
    lockForm: $(`${id}LockForm`),
    pinInput: $(`${id}Pin`),
    pinError: $(`${id}PinError`),
    badge: $(`${id}Badge`),
    tab: document.querySelector(`.tab-button[data-tab="${id}"]`),
    started: false,
    reloads: 0,
    outdatedReloads: 0,
  }));
  const byId = Object.fromEntries(accounts.map((a) => [a.id, a]));

  const settingsModal = $('settingsModal');
  const pinDialog = $('pinDialog');
  const isSettingsOpen = () => settingsModal.classList.contains('active');
  const isPinDialogOpen = () => pinDialog.classList.contains('active');

  // ------------------------------------------------------------------ i18n
  function resolveLanguage(setting, locale) {
    const chosen = setting || locale || navigator.language || 'en';
    return String(chosen).toLowerCase().startsWith('id') ? 'id' : 'en';
  }

  function buildAutoLockOptions(selected) {
    const select = $('autoLockMinutes');
    select.innerHTML = '';
    for (const minutes of AUTO_LOCK_CHOICES) {
      const option = document.createElement('option');
      option.value = String(minutes);
      option.textContent = minutes === 0 ? t('autolock.off') : t('autolock.n', { n: minutes });
      select.appendChild(option);
    }
    select.value = String(selected);
  }

  function applyI18n() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    buildAutoLockOptions(state.settings ? state.settings.app.autoLockMinutes : 0);
    renderPinRows();
  }

  // ------------------------------------------------------------------ toast
  let toastTimer = 0;
  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3500);
  }

  // ------------------------------------------------------------------ theme
  function applyTheme(isDark) {
    document.body.classList.toggle('light-theme', !isDark);
  }

  // ------------------------------------------------------------------ blur
  function effectiveBlurMode() {
    const forced = state.quickBlur || (state.settings?.app.blurOnFocusLoss && !state.windowFocused);
    return forced ? 'all_always' : state.blurMode;
  }

  function applyBlur(acc) {
    try {
      acc.wv.executeJavaScript(buildBlurScript(effectiveBlurMode())).catch(() => {});
    } catch {
      // Not ready yet: dom-ready applies it.
    }
  }
  const applyBlurAll = () => accounts.forEach(applyBlur);

  function setQuickBlur(on) {
    state.quickBlur = on;
    $('quickBlurBtn').setAttribute('aria-pressed', String(on));
    applyBlurAll();
    showToast(t(on ? 'toast.blurOn' : 'toast.blurOff'));
  }

  $('quickBlurBtn').addEventListener('click', () => setQuickBlur(!state.quickBlur));

  // ------------------------------------------------------------------ webviews
  function showError(acc, message) {
    if (message) acc.errorText.textContent = message;
    acc.error.style.display = 'flex';
  }
  function hideError(acc) {
    acc.error.style.display = 'none';
  }

  function ensureLoaded(acc) {
    if (acc.started) return;
    acc.started = true;
    acc.wv.setAttribute('src', WA_URL);
  }

  function safeReload(acc) {
    if (acc.reloads >= MAX_RELOADS) {
      showError(acc, t('err.text'));
      return;
    }
    acc.reloads += 1;
    setTimeout(() => {
      try { acc.wv.reload(); } catch { /* not attached */ }
    }, 3000);
  }

  function tryOfflineMode(acc) {
    acc.wv.executeJavaScript(`
      (async () => {
        if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return false;
        window.location.reload();
        return true;
      })()
    `).then((ok) => {
      if (!ok) {
        acc.errorText.textContent = t('err.noOffline');
        return;
      }
      setTimeout(() => {
        acc.wv.executeJavaScript(`document.querySelector('[data-testid="chat-list"] > div') !== null`)
          .then((hasContent) => {
            if (hasContent) hideError(acc);
            else acc.errorText.textContent = t('err.noCache');
          })
          .catch(() => {});
      }, 5000);
    }).catch(() => {
      acc.errorText.textContent = t('err.offlineFail');
    });
  }

  function checkOutdated(acc) {
    acc.wv.executeJavaScript(`!!document.body && document.body.innerText.includes('Google Chrome 49+')`)
      .then((outdated) => {
        if (!outdated) {
          acc.outdatedReloads = 0;
        } else if (acc.outdatedReloads < 2) {
          acc.outdatedReloads += 1;
          acc.wv.reload();
        }
      })
      .catch(() => {});
  }

  function updateUnread(acc, title) {
    const match = /^\s*\((\d+)\)/.exec(title || '');
    const count = match ? Number.parseInt(match[1], 10) : 0;
    if (state.unread[acc.id] === count) return;
    state.unread[acc.id] = count;
    acc.badge.hidden = count === 0;
    acc.badge.textContent = count > 99 ? '99+' : String(count);
    api.setUnread(acc.id, count);
    const total = state.unread.personal + state.unread.business;
    document.title = total > 0 ? `(${total}) Dual WhatsApp` : 'Dual WhatsApp';
  }

  function wireWebview(acc) {
    const { wv, container } = acc;
    wv.addEventListener('did-start-loading', () => {
      container.classList.add('loading');
      hideError(acc);
    });
    wv.addEventListener('did-stop-loading', () => {
      container.classList.remove('loading');
      hideError(acc);
      acc.reloads = 0;
      checkOutdated(acc);
    });
    wv.addEventListener('did-fail-load', (event) => {
      if (!event.isMainFrame || event.errorCode === -3) return; // -3 = aborted, harmless
      container.classList.remove('loading');
      if (!navigator.onLine) showError(acc, t('err.offline'));
      else if (NETWORK_ERRORS.includes(event.errorCode)) safeReload(acc);
      else showError(acc, event.errorDescription || t('err.text'));
    });
    wv.addEventListener('dom-ready', () => {
      wv.insertCSS(`
        [data-testid="banner-download-app"] { display: none !important; }
        body { height: 100vh !important; overflow: hidden !important; }
      `).catch(() => {});
      applyBlur(acc);
    });
    wv.addEventListener('render-process-gone', () => safeReload(acc));
    wv.addEventListener('page-title-updated', (event) => updateUnread(acc, event.title));

    document.querySelector(`[data-retry="${acc.id}"]`).addEventListener('click', () => {
      acc.reloads = 0;
      try { wv.reload(); } catch { /* not attached */ }
    });
    document.querySelector(`[data-offline="${acc.id}"]`).addEventListener('click', () => tryOfflineMode(acc));
  }

  window.addEventListener('online', () => {
    accounts.forEach((acc) => {
      if (acc.error.style.display === 'flex') {
        acc.reloads = 0;
        try { acc.wv.reload(); } catch { /* not attached */ }
      }
    });
  });
  window.addEventListener('offline', () => {
    accounts.forEach((acc) => {
      try {
        if (acc.started && acc.wv.isLoading()) showError(acc, t('err.offline'));
      } catch { /* not ready */ }
    });
  });

  // ------------------------------------------------------------------ tabs
  function selectTab(id) {
    const acc = byId[id];
    state.activeTab = id;
    accounts.forEach((a) => {
      const active = a.id === id;
      a.tab.classList.toggle('active', active);
      a.tab.setAttribute('aria-selected', String(active));
      $(a.id).classList.toggle('active', active);
    });
    ensureLoaded(acc);
    focusActive();
  }

  function focusActive() {
    const acc = byId[state.activeTab];
    if (state.locks[acc.id].locked) acc.pinInput.focus();
    else try { acc.wv.focus(); } catch { /* not ready */ }
  }

  accounts.forEach((acc) => acc.tab.addEventListener('click', () => selectTab(acc.id)));

  // ------------------------------------------------------------------ app lock
  function renderLocks() {
    accounts.forEach((acc) => {
      const { locked } = state.locks[acc.id];
      const wasLocked = acc.lock.classList.contains('active');
      acc.lock.classList.toggle('active', locked);
      acc.wv.classList.toggle('concealed', locked);
      if (locked && !wasLocked) {
        acc.pinInput.value = '';
        acc.pinError.textContent = '';
        try { acc.wv.blur(); } catch { /* ignore */ }
      }
    });
    renderPinRows();
    if (!isSettingsOpen() && !isPinDialogOpen()) focusActive();
  }

  accounts.forEach((acc) => {
    acc.lockForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const pin = acc.pinInput.value;
      if (!pin) {
        acc.pinError.textContent = t('lock.empty');
        return;
      }
      const result = await api.unlock(acc.id, pin);
      acc.pinInput.value = '';
      if (result.ok) {
        acc.pinError.textContent = '';
        return; // 'lock-changed' will update the UI
      }
      acc.pinError.textContent = result.error === 'wait' ? t('lock.wait', { s: result.wait }) : t('lock.wrong');
      acc.pinInput.focus();
    });
  });

  $('lockBtn').addEventListener('click', async () => {
    if (!ACCOUNTS.some((a) => state.locks[a].hasPin)) {
      showToast(t('toast.needPin'));
      openSettings();
      return;
    }
    await api.lock('all');
  });

  function renderPinRows() {
    document.querySelectorAll('[data-pin-row]').forEach((row) => {
      const has = state.locks[row.dataset.pinRow].hasPin;
      row.querySelector('[data-pin-status]').textContent = has ? `· ${t('pin.on')}` : `· ${t('pin.none')}`;
      row.querySelector('[data-pin-action="set"]').hidden = has;
      row.querySelector('[data-pin-action="change"]').hidden = !has;
      row.querySelector('[data-pin-action="remove"]').hidden = !has;
    });
  }

  // PIN dialog (set / change / remove)
  function openPinDialog(mode, account) {
    state.pinDialog = { mode, account };
    $('pinDialogTitle').textContent = `${t(`pin.dlg.${mode}`)} · ${t(`tab.${account}`)}`;
    document.querySelector('[data-field="current"]').hidden = mode === 'set';
    document.querySelector('[data-field="new"]').hidden = mode === 'remove';
    document.querySelector('[data-field="repeat"]').hidden = mode === 'remove';
    ['pinCurrent', 'pinNew', 'pinRepeat'].forEach((id) => { $(id).value = ''; });
    $('pinDialogError').textContent = '';
    pinDialog.classList.add('active');
    (mode === 'set' ? $('pinNew') : $('pinCurrent')).focus();
  }
  function closePinDialog() {
    pinDialog.classList.remove('active');
    ['pinCurrent', 'pinNew', 'pinRepeat'].forEach((id) => { $(id).value = ''; });
    state.pinDialog = null;
  }

  $('pinCancel').addEventListener('click', closePinDialog);
  pinDialog.addEventListener('mousedown', (event) => {
    if (event.target === pinDialog) closePinDialog();
  });
  $('pinForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const { mode, account } = state.pinDialog;
    const current = $('pinCurrent').value;
    const next = $('pinNew').value;
    const repeat = $('pinRepeat').value;
    const fail = (key, vars) => { $('pinDialogError').textContent = t(key, vars); };
    const digits = /^\d{4,12}$/;

    if (mode !== 'remove') {
      if (!digits.test(next)) return fail('pin.err.invalid');
      if (next !== repeat) return fail('pin.err.mismatch');
    }
    if (mode !== 'set' && !current) return fail('pin.err.wrong');

    const result = mode === 'set' ? await api.setPin(account, next)
      : mode === 'change' ? await api.changePin(account, current, next)
        : await api.removePin(account, current);
    if (!result.ok) {
      return result.error === 'wait' ? fail('pin.err.wait', { s: result.wait }) : fail(`pin.err.${result.error}`);
    }
    closePinDialog();
    state.locks = await api.getLockState();
    renderLocks();
    showToast(t(mode === 'remove' ? 'pin.removed' : 'pin.saved'));
  });
  document.querySelectorAll('[data-pin-action]').forEach((button) => {
    button.addEventListener('click', () => openPinDialog(button.dataset.pinAction, button.dataset.account));
  });

  // ------------------------------------------------------------------ settings drawer
  const FIELDS = {
    checkboxes: {
      personalNotifications: ['personal', 'notifications'],
      businessNotifications: ['business', 'notifications'],
      blurOnFocusLoss: ['app', 'blurOnFocusLoss'],
      darkMode: ['app', 'darkMode'],
      closeToTray: ['app', 'closeToTray'],
      minimizeToTray: ['app', 'minimizeToTray'],
      startOnLogin: ['app', 'startOnLogin'],
      preloadBusiness: ['app', 'preloadBusiness'],
    },
  };

  function fillForm(settings) {
    for (const [id, [group, key]] of Object.entries(FIELDS.checkboxes)) $(id).checked = settings[group][key];
    $('blurMode').value = settings.app.blurMode;
    $('autoLockMinutes').value = String(settings.app.autoLockMinutes);
    $('language').value = settings.app.language;
  }

  function readForm() {
    const result = { personal: {}, business: {}, app: {} };
    for (const [id, [group, key]] of Object.entries(FIELDS.checkboxes)) result[group][key] = $(id).checked;
    result.app.blurMode = normalizeMode($('blurMode').value);
    result.app.autoLockMinutes = Number($('autoLockMinutes').value);
    result.app.language = $('language').value;
    return result;
  }

  function openSettings() {
    fillForm(state.settings);
    renderPinRows();
    settingsModal.classList.add('active');
    $('closeSettings').focus();
  }

  // Cancel / Esc / click outside: drop unsaved previews.
  function closeSettings() {
    settingsModal.classList.remove('active');
    state.blurMode = state.settings.app.blurMode;
    applyBlurAll();
    applyTheme(state.settings.app.darkMode);
    focusActive();
  }

  $('settingsBtn').addEventListener('click', openSettings);
  $('closeSettings').addEventListener('click', closeSettings);
  settingsModal.addEventListener('mousedown', (event) => {
    if (event.target === settingsModal) closeSettings();
  });

  $('blurMode').addEventListener('change', () => {
    state.blurMode = normalizeMode($('blurMode').value);
    applyBlurAll();
  });
  $('darkMode').addEventListener('change', () => applyTheme($('darkMode').checked));

  $('saveSettings').addEventListener('click', async () => {
    const previous = state.settings;
    const result = await api.saveSettings(readForm());
    if (!result || !result.success) {
      showToast(t('toast.saveFail', { e: result?.error || 'unknown' }));
      return;
    }
    state.settings = result.settings;
    state.blurMode = result.settings.app.blurMode;
    state.lang = resolveLanguage(result.settings.app.language, state.locale);
    applyI18n();
    applyTheme(result.settings.app.darkMode);
    applyBlurAll();
    // The page caches its notification permission, so reload an account whose toggle changed.
    accounts.forEach((acc) => {
      if (acc.started && previous[acc.id].notifications !== result.settings[acc.id].notifications) {
        try { acc.wv.reload(); } catch { /* not attached */ }
      }
    });
    if (result.settings.app.preloadBusiness) ensureLoaded(byId.business);
    settingsModal.classList.remove('active');
    showToast(t('toast.saved'));
    focusActive();
  });

  $('clearCache').addEventListener('click', async () => {
    const result = await api.clearCache(ACCOUNTS);
    if (!result.success) {
      showToast(t('toast.cacheFail', { e: result.error }));
      return;
    }
    showToast(t('toast.cacheCleared'));
    accounts.forEach((acc) => {
      if (acc.started) {
        try { acc.wv.reload(); } catch { /* not attached */ }
      }
    });
  });

  const restart = () => api.restartApp().catch(() => window.location.reload());
  $('restartApp').addEventListener('click', restart);
  $('restartForMemory').addEventListener('click', restart);
  $('dismissMemoryWarning').addEventListener('click', () => { $('memoryWarning').style.display = 'none'; });

  // ------------------------------------------------------------------ shortcuts
  function handleShortcut(name) {
    if (isPinDialogOpen()) return;
    if (name === 'settings') {
      if (isSettingsOpen()) closeSettings();
      else openSettings();
      return;
    }
    if (isSettingsOpen()) return;
    if (name === 'tab-personal') selectTab('personal');
    else if (name === 'tab-business') selectTab('business');
    else if (name === 'quick-blur') setQuickBlur(!state.quickBlur);
    else if (name === 'lock') $('lockBtn').click();
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (isPinDialogOpen()) closePinDialog();
      else if (isSettingsOpen()) closeSettings();
      return;
    }
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    const map = { '1': 'tab-personal', '2': 'tab-business', ',': 'settings' };
    const name = event.shiftKey ? { b: 'quick-blur', l: 'lock' }[key] : map[key];
    if (name) {
      event.preventDefault();
      handleShortcut(name);
    }
  });

  // ------------------------------------------------------------------ events from main
  api.onShortcut(handleShortcut);
  api.onWindowFocus((focused) => {
    state.windowFocused = focused;
    if (state.settings?.app.blurOnFocusLoss) applyBlurAll();
  });
  api.onLockChanged((locks) => {
    state.locks = locks;
    renderLocks();
  });
  api.onMemoryWarning(() => { $('memoryWarning').style.display = 'flex'; });

  // ------------------------------------------------------------------ init
  async function init() {
    accounts.forEach(wireWebview);
    try {
      const { settings, locale } = await api.getSettings();
      state.settings = settings;
      state.locale = locale;
      state.blurMode = settings.app.blurMode;
      state.lang = resolveLanguage(settings.app.language, locale);
      state.locks = await api.getLockState();
    } catch (error) {
      console.error('Failed to initialise:', error);
      document.body.textContent = String(error);
      return;
    }
    applyI18n();
    applyTheme(state.settings.app.darkMode);
    renderLocks();
    ensureLoaded(byId.personal);
    if (state.settings.app.preloadBusiness) ensureLoaded(byId.business);
  }

  window.addEventListener('error', (event) => console.error('Renderer error:', event.error));
  window.addEventListener('unhandledrejection', (event) => console.error('Unhandled rejection:', event.reason));

  void init();
})();
