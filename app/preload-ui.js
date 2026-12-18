'use strict';
// Preload for the app shell window only. With contextIsolation on, this is the single
// bridge between the UI and the main process; no Node APIs reach the page.
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel, callback) => {
  const handler = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  restartApp: () => ipcRenderer.invoke('app:restart'),
  clearCache: (accounts) => ipcRenderer.invoke('cache:clear', accounts),
  getLockState: () => ipcRenderer.invoke('lock:state'),
  setPin: (account, pin) => ipcRenderer.invoke('pin:set', account, pin),
  changePin: (account, oldPin, newPin) => ipcRenderer.invoke('pin:change', account, oldPin, newPin),
  removePin: (account, pin) => ipcRenderer.invoke('pin:remove', account, pin),
  unlock: (account, pin) => ipcRenderer.invoke('pin:unlock', account, pin),
  lock: (account) => ipcRenderer.invoke('lock:now', account),
  setUnread: (account, count) => ipcRenderer.send('unread:update', account, count),
  onMemoryWarning: (cb) => on('memory-warning', cb),
  onShortcut: (cb) => on('shortcut', cb),
  onWindowFocus: (cb) => on('window-focus', cb),
  onLockChanged: (cb) => on('lock-changed', cb),
});
