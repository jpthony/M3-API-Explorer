'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeImage, safeStorage, shell } = require('electron');
const { ConfigStore } = require('./configStore');
const {
  buildExecuteEndpoint,
  callM3,
  clearTokenCache,
  parseIonapi,
  validateIdentifier,
} = require('./m3Client');
const {
  checkForUpdates,
  downloadUpdate,
  isAllowedDownloadUrl,
} = require('./updater');
const { t, LINKS } = require('../shared/i18n');

let mainWindow = null;
let configStore = null;
let cachedUpdate = null;
let activeDownloadCtrl = null;

process.on('uncaughtException', (err) => {
  try {
    dialog.showErrorBox('M3 API Explorer Error', err?.stack || String(err));
  } catch {
    console.error(err);
  }
});

if (process.env.M3_EXPLORER_SMOKE_TEST !== '1') {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });
  }
}

function lang() {
  return configStore ? configStore.getLanguage() : 'en';
}

function tr(key, vars) {
  return t(lang(), key, vars);
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function canAutoInstallUpdate(asset) {
  if (process.platform !== 'win32' || !asset) return false;
  if (!app.isPackaged) return false;
  return fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall.exe'));
}

async function performUpdateCheck(timeoutMs = 8000) {
  const info = await checkForUpdates({
    currentVersion: app.getVersion(),
    timeoutMs,
  });
  cachedUpdate = info;
  return {
    ...info,
    canAutoInstall: canAutoInstallUpdate(info.asset),
  };
}

async function pickAndParseIonapi(parentWindow) {
  const result = await dialog.showOpenDialog(parentWindow || mainWindow, {
    title: tr('openIonapiTitle'),
    properties: ['openFile'],
    filters: [
      { name: tr('filterIonapi'), extensions: ['ionapi'] },
      { name: tr('filterJson'), extensions: ['json'] },
      { name: tr('filterAll'), extensions: ['*'] },
    ],
  });

  if (result.canceled || !result.filePaths.length) {
    return { canceled: true };
  }

  const filePath = result.filePaths[0];
  const filename = path.basename(filePath);
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const { summary } = parseIonapi(content);
    return {
      canceled: false,
      success: true,
      filename,
      content,
      summary,
    };
  } catch (err) {
    return {
      canceled: false,
      success: false,
      filename,
      error: err.message,
    };
  }
}

function buildProfileMenuItems(pub) {
  if (!pub.profiles.length) {
    return [{ label: tr('menuNoProfile'), enabled: false }];
  }
  return pub.profiles.map((p) => {
    const tag = p.mode === 'cloud'
      ? `Cloud · ${p.cloud.label || 'ION'}`
      : p.env?.label || 'ISO';
    return {
      label: `${p.name} (${tag})`,
      type: 'radio',
      checked: p.id === pub.activeProfileId,
      click: () => {
        const res = configStore.setActiveProfile(p.id);
        buildAppMenu();
        if (res.switched) {
          clearTokenCache();
          sendToRenderer('config:changed', { config: res.config, reload: true });
        }
      },
    };
  });
}

function switchLanguage(nextLang) {
  const updated = configStore.setLanguage(nextLang);
  buildAppMenu();
  sendToRenderer('config:language-changed', { language: updated.language, config: updated });
  return updated;
}

function buildAppMenu() {
  const pub = configStore.getPublicConfig();
  const curLang = pub.language;

  const template = [
    {
      label: tr('menuFile'),
      submenu: [
        {
          label: tr('menuManageConnections'),
          accelerator: 'CmdOrCtrl+,',
          click: () => sendToRenderer('menu:open-config', { action: 'edit' }),
        },
        {
          label: tr('menuNewProfile'),
          accelerator: 'CmdOrCtrl+N',
          click: () => sendToRenderer('menu:open-config', { action: 'new' }),
        },
        {
          label: tr('menuImportIonapi'),
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const picked = await pickAndParseIonapi(mainWindow);
            if (!picked.canceled) {
              sendToRenderer('menu:import-ionapi', picked);
            }
          },
        },
        { type: 'separator' },
        { label: tr('menuQuit'), role: 'quit' },
      ],
    },
    {
      label: tr('menuConnection'),
      submenu: [
        {
          label: tr('menuManageConnections'),
          accelerator: 'CmdOrCtrl+,',
          click: () => sendToRenderer('menu:open-config', { action: 'edit' }),
        },
        {
          label: tr('menuNewProfile'),
          accelerator: 'CmdOrCtrl+N',
          click: () => sendToRenderer('menu:open-config', { action: 'new' }),
        },
        { type: 'separator' },
        ...buildProfileMenuItems(pub),
        { type: 'separator' },
        {
          label: tr('menuAllowExecuteActive'),
          type: 'checkbox',
          enabled: Boolean(pub.activeProfile),
          checked: pub.allowExecute,
          click: (menuItem) => {
            const updated = configStore.setAllowExecute(menuItem.checked);
            buildAppMenu();
            sendToRenderer('config:changed', { config: updated, reload: false });
          },
        },
        { type: 'separator' },
        {
          label: tr('menuTestActive'),
          enabled: Boolean(pub.isConfigured),
          click: () => sendToRenderer('menu:test-connection', {}),
        },
        {
          label: tr('menuReloadPrograms'),
          accelerator: 'F5',
          enabled: Boolean(pub.isConfigured),
          click: () => sendToRenderer('menu:reload-programs', {}),
        },
      ],
    },
    {
      label: tr('menuEdit'),
      submenu: [
        { label: tr('menuUndo'), role: 'undo' },
        { label: tr('menuRedo'), role: 'redo' },
        { type: 'separator' },
        { label: tr('menuCut'), role: 'cut' },
        { label: tr('menuCopy'), role: 'copy' },
        { label: tr('menuPaste'), role: 'paste' },
        { label: tr('menuSelectAll'), role: 'selectAll' },
      ],
    },
    {
      label: tr('menuView'),
      submenu: [
        {
          label: tr('menuLanguage'),
          submenu: [
            {
              label: 'English',
              type: 'radio',
              checked: curLang === 'en',
              click: () => switchLanguage('en'),
            },
            {
              label: 'Français',
              type: 'radio',
              checked: curLang === 'fr',
              click: () => switchLanguage('fr'),
            },
          ],
        },
        {
          label: tr('menuToggleTheme'),
          accelerator: 'CmdOrCtrl+Shift+T',
          click: () => sendToRenderer('menu:toggle-theme', {}),
        },
        { type: 'separator' },
        { label: tr('menuZoomIn'), role: 'zoomIn' },
        { label: tr('menuZoomOut'), role: 'zoomOut' },
        { label: tr('menuResetZoom'), role: 'resetZoom' },
        { type: 'separator' },
        {
          label: tr('menuDevTools'),
          accelerator: 'F12',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.toggleDevTools();
            }
          },
        },
      ],
    },
    {
      label: tr('menuHelp'),
      submenu: [
        {
          label: tr('menuCheckUpdates'),
          click: () => sendToRenderer('menu:check-updates', {}),
        },
        { type: 'separator' },
        {
          label: tr('menuBuyMeACoffee'),
          click: () => shell.openExternal(LINKS.buyMeACoffee),
        },
        {
          label: tr('menuGitHub'),
          click: () => shell.openExternal(LINKS.github),
        },
        { type: 'separator' },
        {
          label: tr('menuAbout'),
          click: () => {
            const current = configStore.getPublicConfig();
            const envText = current.activeProfile
              ? `${current.activeProfile.name} — ${current.env?.detail || current.activeProfile.mode}`
              : tr('aboutNotConfigured');
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: tr('menuAbout'),
              message: tr('appTitle'),
              detail: tr('aboutDetail', {
                version: app.getVersion(),
                env: envText,
                count: current.profiles.length,
                bmc: LINKS.buyMeACoffee,
              }),
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function registerIpcHandlers() {
  ipcMain.handle('m3:settings', () => {
    const pub = configStore.getPublicConfig();
    return {
      success: true,
      configured: pub.isConfigured,
      allow_execute: pub.allowExecute,
      language: pub.language,
      env: pub.env,
      config: pub,
    };
  });

  ipcMain.handle('config:get', () => ({
    success: true,
    config: configStore.getPublicConfig(),
  }));

  ipcMain.handle('config:set-language', (_event, { lang: nextLang }) => {
    const config = switchLanguage(nextLang);
    return { success: true, language: config.language, config };
  });

  ipcMain.handle('app:open-external', async (_event, { target }) => {
    const url = LINKS[target];
    if (!url) return { success: false };
    await shell.openExternal(url);
    return { success: true };
  });

  ipcMain.handle('config:save-profile', (_event, payload) => {
    try {
      const { profile, config } = configStore.saveProfile(payload);
      clearTokenCache();
      buildAppMenu();
      return { success: true, profile, config };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('config:delete-profile', (_event, { id }) => {
    try {
      const config = configStore.deleteProfile(id);
      clearTokenCache();
      buildAppMenu();
      return { success: true, config };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('config:select-profile', (_event, { id }) => {
    const res = configStore.setActiveProfile(id);
    if (!res.switched) {
      return { success: false, error: 'Profile not found.' };
    }
    clearTokenCache();
    buildAppMenu();
    return { success: true, config: res.config };
  });

  ipcMain.handle('config:pick-ionapi', async () => pickAndParseIonapi(mainWindow));

  ipcMain.handle('config:parse-ionapi', (_event, { filename, content }) => {
    try {
      const { summary } = parseIonapi(content);
      return {
        success: true,
        filename: filename || 'config.ionapi',
        content,
        summary,
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('config:test', async (_event, payload) => {
    const startedAt = Date.now();
    try {
      const runtimeCfg = configStore.getRuntimeConfig(payload || null);
      const res = await callM3(runtimeCfg, 'MRS001MI/LstPrograms;maxrecs=1');
      return {
        success: true,
        latencyMs: Date.now() - startedAt,
        count: res.count,
        message: res.message || '',
      };
    } catch (err) {
      return {
        success: false,
        latencyMs: Date.now() - startedAt,
        error: err.message,
      };
    }
  });

  async function runM3(endpoint, params = {}) {
    try {
      const runtimeCfg = configStore.getRuntimeConfig();
      if (!configStore.isConfigured()) {
        return {
          success: false,
          notConfigured: true,
          error: tr('bannerText'),
        };
      }
      return await callM3(runtimeCfg, endpoint, params);
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  ipcMain.handle('m3:programs', () => runM3('MRS001MI/LstPrograms;maxrecs=0'));

  ipcMain.handle('m3:transactions', (_event, { minm }) => {
    const validMinm = validateIdentifier(minm);
    if (!validMinm) return { success: false, error: 'Invalid MINM' };
    return runM3('MRS001MI/LstTransactions;maxrecs=0', { MINM: validMinm });
  });

  ipcMain.handle('m3:fields', (_event, { minm, trnm, trtp }) => {
    const validMinm = validateIdentifier(minm);
    const validTrnm = validateIdentifier(trnm);
    if (!validMinm || !validTrnm) {
      return { success: false, error: 'Invalid parameters' };
    }
    const type = trtp === 'O' ? 'O' : 'I';
    return runM3('MRS001MI/LstFields;maxrecs=0', {
      MINM: validMinm,
      TRNM: validTrnm,
      TRTP: type,
    });
  });

  ipcMain.handle('m3:execute', (_event, { minm, trnm, params, options }) => {
    const pub = configStore.getPublicConfig();
    if (!pub.allowExecute) {
      return {
        success: false,
        error:
          lang() === 'fr'
            ? "Exécution désactivée pour ce profil. Activez « Autoriser l'exécution des transactions » dans le menu Connexion."
            : 'Execution is disabled for this profile. Enable "Allow transaction execution" in the Connection menu.',
      };
    }
    const endpoint = buildExecuteEndpoint(minm, trnm, options);
    if (!endpoint) {
      return { success: false, error: 'Invalid parameters' };
    }
    const cleanParams = params && typeof params === 'object' && !Array.isArray(params) ? params : {};
    return runM3(endpoint, cleanParams);
  });

  ipcMain.handle('update:check', async () => {
    try {
      const info = await performUpdateCheck(10000);
      return { success: true, ...info };
    } catch (err) {
      return { success: false, currentVersion: app.getVersion(), error: err.message };
    }
  });

  ipcMain.handle('update:download-install', async () => {
    if (!cachedUpdate || !cachedUpdate.updateAvailable || !cachedUpdate.asset) {
      return { success: false, error: tr('updNoAsset') };
    }
    if (!canAutoInstallUpdate(cachedUpdate.asset)) {
      return { success: false, error: tr('updPortableHint') };
    }
    if (activeDownloadCtrl) {
      return { success: false, error: tr('updAlreadyDownloading') };
    }

    activeDownloadCtrl = new AbortController();
    const ctrl = activeDownloadCtrl;
    try {
      sendToRenderer('update:progress', {
        stage: 'downloading',
        percent: 0,
        receivedBytes: 0,
        totalBytes: cachedUpdate.asset.size || 0,
      });

      const res = await downloadUpdate(cachedUpdate.asset, {
        signal: ctrl.signal,
        userAgent: `M3-API-Explorer/${app.getVersion()}`,
        onProgress: (p) => {
          sendToRenderer('update:progress', { stage: 'downloading', ...p });
        },
      });

      sendToRenderer('update:progress', {
        stage: 'launching',
        percent: 100,
        receivedBytes: res.size,
        totalBytes: res.size,
      });

      const child = spawn(res.filePath, [], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();

      setTimeout(() => {
        app.quit();
      }, 400);

      return { success: true, launched: true };
    } catch (err) {
      if (err.code === 'ABORTED') {
        return { success: false, canceled: true };
      }
      return { success: false, error: err.message };
    } finally {
      if (activeDownloadCtrl === ctrl) {
        activeDownloadCtrl = null;
      }
    }
  });

  ipcMain.handle('update:cancel', () => {
    if (activeDownloadCtrl) {
      activeDownloadCtrl.abort();
      activeDownloadCtrl = null;
      return { success: true, canceled: true };
    }
    return { success: true, canceled: false };
  });

  ipcMain.handle('update:open-release', async () => {
    const url = cachedUpdate?.releaseUrl || `${LINKS.github}/releases`;
    if (!isAllowedDownloadUrl(url, false)) {
      return { success: false };
    }
    await shell.openExternal(url);
    return { success: true };
  });
}

function createWindow() {
  const iconPng = path.join(__dirname, '..', 'assets', 'icon.png');
  const winOptions = {
    width: 1180,
    height: 820,
    minWidth: 780,
    minHeight: 560,
    show: false,
    title: 'M3 API Explorer',
    backgroundColor: '#0f141b',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  };
  if (fs.existsSync(iconPng)) {
    const img = nativeImage.createFromPath(iconPng);
    if (!img.isEmpty()) {
      winOptions.icon = img;
    }
  }

  mainWindow = new BrowserWindow(winOptions);

  const revealWindow = () => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
    }
  };
  mainWindow.once('ready-to-show', revealWindow);
  setTimeout(revealWindow, 1500);

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  const consoleErrors = [];
  mainWindow.webContents.on('console-message', (_event, level, message) => {
    if (level >= 3) consoleErrors.push(message);
  });

  mainWindow.webContents.on('did-fail-load', (_event, code, desc) => {
    dialog.showErrorBox(
      'M3 API Explorer',
      `Failed to load interface (code ${code}: ${desc}).`
    );
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  if (process.env.M3_EXPLORER_SMOKE_TEST === '1') {
    mainWindow.webContents.on('did-finish-load', () => {
      revealWindow();
      setTimeout(() => {
        const diagFile = process.env.M3_EXPLORER_SMOKE_OUT;
        if (diagFile) {
          fs.writeFileSync(
            diagFile,
            JSON.stringify(
              {
                visible: mainWindow.isVisible(),
                title: mainWindow.getTitle(),
                language: lang(),
                bounds: mainWindow.getBounds(),
                consoleErrors,
              },
              null,
              2
            ),
            'utf8'
          );
        }
        app.quit();
      }, 400);
    });
  } else {
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const info = await performUpdateCheck(5000);
          if (info.updateAvailable) {
            sendToRenderer('update:available', info);
          }
        } catch {
          // Silent failure on startup (offline / corporate proxy)
        }
      }, 2500);
    });
  }
}

app
  .whenReady()
  .then(() => {
    const configPath = path.join(app.getPath('userData'), 'config.json');
    const defaultLang = process.env.M3_EXPLORER_LANG || app.getLocale();
    configStore = new ConfigStore(configPath, safeStorage, defaultLang);
    registerIpcHandlers();
    buildAppMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  })
  .catch((err) => {
    dialog.showErrorBox('M3 API Explorer', err?.stack || String(err));
    app.quit();
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
