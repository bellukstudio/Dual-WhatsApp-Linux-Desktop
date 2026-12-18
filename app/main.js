'use strict';
const {
  app, BrowserWindow, ipcMain, Tray, Menu, dialog, session, shell, screen, powerMonitor, nativeImage,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { sanitize } = require('./lib/settings');
const pinlib = require('./lib/pin');

const ACCOUNTS = ['personal', 'business'];
const PARTITIONS = { personal: 'persist:whatsapp-personal', business: 'persist:whatsapp-business' };
const PARTITION_RE = /^persist:whatsapp-(personal|business)$/;
const WA_HOST_RE = /(^|\.)whatsapp\.com$/i;
const EXTERNAL_SCHEMES = ['https:', 'http:', 'mailto:', 'tel:'];

let mainWindow = null;
let tray = null;
let store = null;
let isQuitting = false;
const memoryStore = {};
const startHidden = process.argv.includes('--hidden');

// ---------------------------------------------------------------- persistence
async function initStore() {
  try {
    const Store = (await import('electron-store')).default;
    store = new Store();
  } catch (error) {
    console.error('Failed to initialise electron-store, using memory only:', error);
    dialog.showErrorBox('Settings storage error', `Settings can't be saved this session.\n\n${error.message}`);
  }
}
const storeGet = (key, fallback) => {
  try {
    if (store) return store.get(key, fallback);
    return key in memoryStore ? memoryStore[key] : fallback;
  } catch (error) {
    console.error(`storeGet(${key}) failed:`, error);
    return fallback;
  }
};
const storeSet = (key, value) => {
  try {
    if (store) store.set(key, value);
    else memoryStore[key] = value;
  } catch (error) {
    console.error(`storeSet(${key}) failed:`, error);
  }
};
const getSettings = () => sanitize(storeGet('settings', {}));

// ------------------------------------------------------------------ i18n (tray)
const STR = {
  en: { show: 'Show app', lock: 'Lock now', restart: 'Restart app', quit: 'Quit', unread: 'unread' },
  id: { show: 'Tampilkan aplikasi', lock: 'Kunci sekarang', restart: 'Mulai ulang', quit: 'Keluar', unread: 'belum dibaca' },
};
const lang = () => {
  const chosen = getSettings().app.language || app.getLocale() || 'en';
  return chosen.toLowerCase().startsWith('id') ? 'id' : 'en';
};
const tr = (key) => STR[lang()][key];

// ------------------------------------------------------------------ helpers
const send = (channel, ...args) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, ...args);
};

function isWhatsAppUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && WA_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

function openExternalSafe(url) {
  try {
    const parsed = new URL(url);
    if (EXTERNAL_SCHEMES.includes(parsed.protocol)) shell.openExternal(parsed.toString());
  } catch {
    /* ignore malformed URLs */
  }
}

const trustedSender = (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error('Untrusted sender');
};

// ------------------------------------------------------------------ sessions
function setupSession(account) {
  const ses = session.fromPartition(PARTITIONS[account]);

  // Present the real Chromium version without the "Electron/x" and app-name tokens,
  // so WhatsApp Web doesn't show its "unsupported browser" page.
  const cleaned = ses
    .getUserAgent()
    .split(' ')
    .filter((token) => !/^(Electron|dual[-\s]?whatsapp[^/]*)\//i.test(token) &&
      !token.toLowerCase().startsWith(`${app.getName().toLowerCase().replace(/\s+/g, '')}/`))
    .join(' ');
  ses.setUserAgent(cleaned);

  const allowed = (permission) => {
    if (permission === 'notifications') return getSettings()[account].notifications;
    return ['media', 'clipboard-sanitized-write', 'fullscreen'].includes(permission);
  };
  ses.setPermissionRequestHandler((_wc, permission, callback) => callback(allowed(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => allowed(permission));
}

async function clearCaches(accounts) {
  for (const account of accounts) {
    if (!ACCOUNTS.includes(account)) continue;
    const ses = session.fromPartition(PARTITIONS[account]);
    await ses.clearCache();
    // Service workers and Cache Storage only; cookies/localStorage stay, so you remain signed in.
    await ses.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] });
  }
}

// ------------------------------------------------------------------ app lock
const locked = { personal: false, business: false };
const throttles = { personal: new pinlib.Throttle(), business: new pinlib.Throttle() };
const getPins = () => storeGet('pins', {});
const hasPin = (account) => Boolean(getPins()[account]);

function lockState() {
  return Object.fromEntries(
    ACCOUNTS.map((a) => [a, { hasPin: hasPin(a), locked: locked[a] && hasPin(a) }]),
  );
}
function broadcastLock() {
  send('lock-changed', lockState());
  updateTrayMenu();
}
function lockAccounts(list = ACCOUNTS) {
  let changed = false;
  for (const account of list) {
    if (hasPin(account) && !locked[account]) {
      locked[account] = true;
      changed = true;
    }
  }
  if (changed) broadcastLock();
}

// ------------------------------------------------------------------ unread / badge
const unread = { personal: 0, business: 0 };
function refreshBadge() {
  const total = unread.personal + unread.business;
  try {
    app.setBadgeCount(total);
  } catch {
    /* not supported on every desktop */
  }
  if (tray) tray.setToolTip(total > 0 ? `Dual WhatsApp · ${total} ${tr('unread')}` : 'Dual WhatsApp');
}

// ------------------------------------------------------------------ window
function visibleOnSomeDisplay(bounds) {
  return screen.getAllDisplays().some(({ workArea: w }) =>
    bounds.x < w.x + w.width - 40 && bounds.x + bounds.width > w.x + 40 &&
    bounds.y < w.y + w.height - 40 && bounds.y + bounds.height > w.y);
}

let saveTimer = 0;
function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const maximized = mainWindow.isMaximized();
  const previous = storeGet('windowState', {});
  storeSet('windowState', {
    bounds: maximized || mainWindow.isMinimized() ? previous.bounds : mainWindow.getBounds(),
    maximized,
  });
}
const saveWindowStateSoon = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveWindowState, 400);
};

function hideWindow() {
  lockAccounts();
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
}

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow(true);
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function forwardShortcut(input, preventDefault) {
  if (input.type !== 'keyDown' || !(input.control || input.meta)) return;
  const key = String(input.key).toLowerCase();
  let name = null;
  if (key === '1' && !input.shift) name = 'tab-personal';
  else if (key === '2' && !input.shift) name = 'tab-business';
  else if (key === ',' && !input.shift) name = 'settings';
  else if (key === 'b' && input.shift) name = 'quick-blur';
  else if (key === 'l' && input.shift) name = 'lock';
  if (name) {
    preventDefault();
    send('shortcut', name);
  }
}

function hardenWebview(contents) {
  contents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!isWhatsAppUrl(url)) {
      event.preventDefault();
      openExternalSafe(url);
    }
  });
  // Shortcuts keep working while the keyboard focus is inside WhatsApp Web.
  contents.on('before-input-event', (event, input) => forwardShortcut(input, () => event.preventDefault()));
}

function createWindow(forceShow = false) {
  const saved = storeGet('windowState', {});
  const options = {
    width: 1200,
    height: 800,
    minWidth: 720,
    minHeight: 520,
    show: false,
    backgroundColor: '#0d1512',
    icon: path.join(__dirname, 'assets/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload-ui.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged,
    },
  };
  if (saved.bounds && visibleOnSomeDisplay(saved.bounds)) Object.assign(options, saved.bounds);

  mainWindow = new BrowserWindow(options);
  if (app.isPackaged) mainWindow.removeMenu();
  if (saved.maximized) mainWindow.maximize();

  // The <webview> tags can only be created with our hardened settings.
  mainWindow.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    delete webPreferences.preloadURL;
    webPreferences.nodeIntegration = false;
    webPreferences.nodeIntegrationInSubFrames = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.webSecurity = true;
    webPreferences.devTools = !app.isPackaged;
    if (!PARTITION_RE.test(params.partition || '') || (params.src && !isWhatsAppUrl(params.src))) {
      event.preventDefault();
    }
  });
  mainWindow.webContents.on('did-attach-webview', (_event, contents) => {
    hardenWebview(contents);
    contents.on('render-process-gone', (_e, details) => console.error('WebView process gone:', details.reason));
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (forceShow || !startHidden) mainWindow.show();
  });
  mainWindow.on('focus', () => send('window-focus', true));
  mainWindow.on('blur', () => send('window-focus', false));
  mainWindow.on('resize', saveWindowStateSoon);
  mainWindow.on('move', saveWindowStateSoon);
  mainWindow.on('minimize', () => {
    if (tray && getSettings().app.minimizeToTray) hideWindow();
  });
  mainWindow.on('close', (event) => {
    saveWindowState();
    // Without a tray icon there'd be no way to get the window back, so only hide when one exists.
    if (!isQuitting && tray && getSettings().app.closeToTray) {
      event.preventDefault();
      hideWindow();
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ------------------------------------------------------------------ tray
function updateTrayMenu() {
  if (!tray) return;
  const anyPin = ACCOUNTS.some(hasPin);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: tr('show'), click: showWindow },
    { label: tr('lock'), enabled: anyPin, click: () => lockAccounts() },
    { type: 'separator' },
    { label: tr('restart'), click: () => { app.relaunch(); app.exit(0); } },
    { label: tr('quit'), click: () => { isQuitting = true; app.quit(); } },
  ]));
  refreshBadge();
}

function createTray() {
  try {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'assets/icon.png')).resize({ width: 32, height: 32 });
    tray = new Tray(icon);
    tray.on('click', () => {
      if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) hideWindow();
      else showWindow();
    });
    updateTrayMenu();
  } catch (error) {
    tray = null;
    console.error('Failed to create tray:', error);
  }
}

// ------------------------------------------------------------------ autostart
const desktopQuote = (value) => `"${String(value).replace(/(["\\$`])/g, '\\$1')}"`;
function applyAutostart(enabled) {
  try {
    if (process.platform !== 'linux') {
      app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'] });
      return;
    }
    const file = path.join(os.homedir(), '.config', 'autostart', 'dual-whatsapp.desktop');
    if (!enabled) {
      fs.rmSync(file, { force: true });
      return;
    }
    const exec = process.env.APPIMAGE
      ? desktopQuote(process.env.APPIMAGE)
      : `${desktopQuote(process.execPath)} ${desktopQuote(app.getAppPath())}`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, [
      '[Desktop Entry]', 'Type=Application', 'Name=Dual WhatsApp',
      `Exec=${exec} --hidden`, `Icon=${path.join(__dirname, 'assets/icon.png')}`,
      'X-GNOME-Autostart-enabled=true', '',
    ].join('\n'));
  } catch (error) {
    console.error('Failed to update autostart:', error);
  }
}

// ------------------------------------------------------------------ IPC
const handle = (channel, fn) =>
  ipcMain.handle(channel, (event, ...args) => {
    trustedSender(event);
    return fn(...args);
  });

const validAccount = (a) => ACCOUNTS.includes(a);

function pinAttempt(account, pin) {
  const wait = throttles[account].remaining();
  if (wait > 0) return { ok: false, error: 'wait', wait: Math.ceil(wait / 1000) };
  if (pinlib.verifyPin(pin, getPins()[account])) {
    throttles[account].reset();
    return { ok: true };
  }
  throttles[account].fail();
  const left = throttles[account].remaining();
  return left > 0 ? { ok: false, error: 'wait', wait: Math.ceil(left / 1000) } : { ok: false, error: 'wrong' };
}

function registerIpc() {
  handle('settings:get', () => ({ settings: getSettings(), locale: app.getLocale() }));

  handle('settings:save', (incoming) => {
    try {
      const next = sanitize(incoming);
      storeSet('settings', next);
      applyAutostart(next.app.startOnLogin);
      updateTrayMenu();
      return { success: true, settings: next };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  handle('app:restart', () => {
    app.relaunch();
    app.exit(0);
    return { success: true };
  });

  handle('cache:clear', async (accounts) => {
    try {
      await clearCaches(Array.isArray(accounts) ? accounts : ACCOUNTS);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  handle('lock:state', () => lockState());

  handle('lock:now', (account) => {
    lockAccounts(validAccount(account) ? [account] : ACCOUNTS);
    return lockState();
  });

  handle('pin:set', (account, pin) => {
    if (!validAccount(account)) return { ok: false, error: 'invalid' };
    if (!pinlib.validatePin(pin)) return { ok: false, error: 'invalid' };
    if (hasPin(account)) return { ok: false, error: 'exists' };
    storeSet('pins', { ...getPins(), [account]: pinlib.hashPin(pin) });
    locked[account] = false; // just set by the owner
    broadcastLock();
    return { ok: true };
  });

  handle('pin:change', (account, oldPin, newPin) => {
    if (!validAccount(account) || !pinlib.validatePin(newPin)) return { ok: false, error: 'invalid' };
    if (!hasPin(account)) return { ok: false, error: 'none' };
    const check = pinAttempt(account, oldPin);
    if (!check.ok) return check;
    storeSet('pins', { ...getPins(), [account]: pinlib.hashPin(newPin) });
    broadcastLock();
    return { ok: true };
  });

  handle('pin:remove', (account, pin) => {
    if (!validAccount(account)) return { ok: false, error: 'invalid' };
    if (!hasPin(account)) return { ok: false, error: 'none' };
    const check = pinAttempt(account, pin);
    if (!check.ok) return check;
    const pins = { ...getPins() };
    delete pins[account];
    storeSet('pins', pins);
    locked[account] = false;
    broadcastLock();
    return { ok: true };
  });

  handle('pin:unlock', (account, pin) => {
    if (!validAccount(account)) return { ok: false, error: 'invalid' };
    if (!hasPin(account)) {
      locked[account] = false;
      broadcastLock();
      return { ok: true };
    }
    const check = pinAttempt(account, pin);
    if (check.ok) {
      locked[account] = false;
      broadcastLock();
    }
    return check;
  });

  ipcMain.on('unread:update', (event, account, count) => {
    if (!mainWindow || event.sender !== mainWindow.webContents || !validAccount(account)) return;
    unread[account] = Math.max(0, Math.min(99999, Number.parseInt(count, 10) || 0));
    refreshBadge();
  });
}

// ------------------------------------------------------------------ background timers
let lastMemoryWarning = 0;
function startTimers() {
  // Free HTTP cache periodically (login data is untouched).
  setInterval(() => {
    clearCaches(ACCOUNTS).catch((error) => console.error('Periodic cache clear failed:', error));
  }, 30 * 60 * 1000);

  // Memory across all Electron processes.
  setInterval(() => {
    try {
      const mb = app.getAppMetrics().reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024;
      if (mb > 2000 && Date.now() - lastMemoryWarning > 30 * 60 * 1000) {
        lastMemoryWarning = Date.now();
        send('memory-warning', Math.round(mb));
      }
    } catch (error) {
      console.error('Failed to read memory metrics:', error);
    }
  }, 5 * 60 * 1000);

  // Auto-lock after system inactivity.
  setInterval(() => {
    const minutes = getSettings().app.autoLockMinutes;
    if (!minutes) return;
    try {
      if (powerMonitor.getSystemIdleTime() >= minutes * 60) lockAccounts();
    } catch {
      /* idle time unavailable on this platform */
    }
  }, 30 * 1000);
}

// ------------------------------------------------------------------ lifecycle
function start() {
  app.on('second-instance', showWindow);

  app.whenReady().then(async () => {
    try {
      await initStore();
      if (app.isPackaged) Menu.setApplicationMenu(null);
      ACCOUNTS.forEach(setupSession);
      ACCOUNTS.forEach((a) => { locked[a] = hasPin(a); });
      registerIpc();
      createWindow();
      createTray();
      startTimers();
    } catch (error) {
      console.error('Error during app initialisation:', error);
      dialog.showErrorBox('Startup error', `An error occurred during startup.\n\n${error.message}`);
    }
  });

  app.on('window-all-closed', () => {
    if (!tray) app.quit();
  });
  app.on('activate', () => {
    if (!mainWindow) createWindow(true);
  });
  app.on('before-quit', () => {
    isQuitting = true;
  });
}

if (app.requestSingleInstanceLock()) start();
else app.quit();
