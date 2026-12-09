'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('m3Api', {
  getSettings: () => ipcRenderer.invoke('m3:settings'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveProfile: (payload) => ipcRenderer.invoke('config:save-profile', payload),
  deleteProfile: (id) => ipcRenderer.invoke('config:delete-profile', { id }),
  selectProfile: (id) => ipcRenderer.invoke('config:select-profile', { id }),
  setLanguage: (lang) => ipcRenderer.invoke('config:set-language', { lang }),
  testConnection: (payload) => ipcRenderer.invoke('config:test', payload),
  pickIonapiFile: () => ipcRenderer.invoke('config:pick-ionapi'),
  parseIonapiContent: (filename, content) =>
    ipcRenderer.invoke('config:parse-ionapi', { filename, content }),
  openExternal: (target) => ipcRenderer.invoke('app:open-external', { target }),

  getPrograms: () => ipcRenderer.invoke('m3:programs'),
  getTransactions: (minm) => ipcRenderer.invoke('m3:transactions', { minm }),
  getFields: (minm, trnm, trtp) => ipcRenderer.invoke('m3:fields', { minm, trnm, trtp }),
  executeTransaction: (minm, trnm, params, options) =>
    ipcRenderer.invoke('m3:execute', { minm, trnm, params, options }),

  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadAndInstallUpdate: () => ipcRenderer.invoke('update:download-install'),
  cancelUpdateDownload: () => ipcRenderer.invoke('update:cancel'),
  openReleasePage: () => ipcRenderer.invoke('update:open-release'),

  onOpenConfig: (cb) => subscribe('menu:open-config', cb),
  onImportIonapi: (cb) => subscribe('menu:import-ionapi', cb),
  onReloadPrograms: (cb) => subscribe('menu:reload-programs', cb),
  onToggleTheme: (cb) => subscribe('menu:toggle-theme', cb),
  onTestConnection: (cb) => subscribe('menu:test-connection', cb),
  onConfigChanged: (cb) => subscribe('config:changed', cb),
  onLanguageChanged: (cb) => subscribe('config:language-changed', cb),
  onUpdateAvailable: (cb) => subscribe('update:available', cb),
  onUpdateProgress: (cb) => subscribe('update:progress', cb),
  onCheckUpdates: (cb) => subscribe('menu:check-updates', cb),
});
