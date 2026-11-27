const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const zlib = require('node:zlib');
const { createOnboardingServer } = require('./onboardingServer.cjs');
const { createMediaProxy } = require('./mediaProxy.cjs');

// Ensure Electron allows unmuted autoplay and hardware/platform media decoders
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport,PlatformAudioDecoder');

let mainWindow = null;
let onboardingServerHandle = null;
let mediaProxyHandle = null;

function appendCrashLog(kind, detail) {
  try {
    const logPath = path.join(app.getPath('userData'), 'lumina-crash.log');
    fsSync.mkdirSync(path.dirname(logPath), { recursive: true });
    const entry = `[${new Date().toISOString()}] [${kind}] ${String(detail)}\n`;
    fsSync.appendFileSync(logPath, entry, 'utf8');
  } catch {
    // Ignore disk logging failure during teardown
  }
}

process.on('uncaughtException', (err) => {
  appendCrashLog('uncaughtException', err && err.stack ? err.stack : err);
});

process.on('unhandledRejection', (reason) => {
  appendCrashLog('unhandledRejection', reason && reason.stack ? reason.stack : reason);
});

function getPrefsPath() {
  return path.join(app.getPath('userData'), 'lumina-prefs.json');
}

function getCatalogPath() {
  return path.join(app.getPath('userData'), 'lumina-catalog.json');
}

function getLegacyStorePath() {
  return path.join(app.getPath('userData'), 'lumina-store.json');
}

function prunePrograms(programs, nowMs = Date.now()) {
  if (!Array.isArray(programs)) return [];
  const minEnd = nowMs - 2 * 3_600_000;
  const maxStart = nowMs + 24 * 3_600_000;
  return programs.filter((p) => p && p.endTimeEpochMs > minEnd && p.startTimeEpochMs < maxStart);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 780,
    minWidth: 1024,
    minHeight: 620,
    title: 'FluxTV',
    icon: path.join(__dirname, 'icon.ico'),
    show: true,
    backgroundColor: '#0B0D12',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.LUMINA_DEV_URL;
    if (devUrl && url.startsWith(devUrl)) return;
    if (url.startsWith('file://')) return;
    event.preventDefault();
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // Restrict CORS header injection strictly to remote HTTP/HTTPS stream URLs
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: ['http://*/*', 'https://*/*'] },
    (details, callback) => {
      const headers = { ...details.responseHeaders };
      delete headers['access-control-allow-origin'];
      delete headers['Access-Control-Allow-Origin'];
      headers['Access-Control-Allow-Origin'] = ['*'];
      headers['Access-Control-Allow-Headers'] = ['*'];
      callback({ responseHeaders: headers });
    }
  );

  const devUrl = process.env.LUMINA_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    appendCrashLog('render-process-gone', `${details.reason} (exitCode=${details.exitCode})`);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('fetch-remote-text', async (_event, url) => {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'LuminaTV/1.0 (Windows Desktop)'
    }
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }
  const arrayBuf = await response.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    return zlib.gunzipSync(buf).toString('utf8');
  }
  return buf.toString('utf8');
});

async function readJsonSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

ipcMain.handle('load-store', async () => {
  const [prefs, catalog] = await Promise.all([
    readJsonSafe(getPrefsPath()),
    readJsonSafe(getCatalogPath())
  ]);

  if (prefs || catalog) {
    return {
      playlists: catalog?.playlists || [],
      channels: catalog?.channels || [],
      programs: prunePrograms(catalog?.programs),
      vodItems: catalog?.vodItems || [],
      favoriteIds: prefs?.favoriteIds || [],
      hiddenIds: prefs?.hiddenIds || [],
      vodResumeMap: prefs?.vodResumeMap || {},
      recentChannelIds: prefs?.recentChannelIds || [],
      settings: prefs?.settings || null
    };
  }

  // Seamless one-time migration from legacy monolithic lumina-store.json
  const legacy = await readJsonSafe(getLegacyStorePath());
  if (!legacy) return null;

  const channels = Array.isArray(legacy.channels) ? legacy.channels : [];
  const vodItems = Array.isArray(legacy.vodItems) ? legacy.vodItems : [];
  const favoriteIds = channels.filter((c) => c.isFavorite).map((c) => c.id);
  const hiddenIds = channels.filter((c) => c.isHidden).map((c) => c.id);
  const vodResumeMap = {};
  for (const v of vodItems) {
    if (v && v.resumePositionMs > 0) vodResumeMap[v.id] = v.resumePositionMs;
  }
  const prunedPrograms = prunePrograms(legacy.programs);

  const migratedPrefs = {
    favoriteIds,
    hiddenIds,
    vodResumeMap,
    recentChannelIds: legacy.recentChannelIds || [],
    settings: legacy.settings || null
  };
  const migratedCatalog = {
    playlists: legacy.playlists || [],
    channels,
    programs: prunedPrograms,
    vodItems
  };

  await Promise.all([
    fs.writeFile(getPrefsPath(), JSON.stringify(migratedPrefs), 'utf8'),
    fs.writeFile(getCatalogPath(), JSON.stringify(migratedCatalog), 'utf8')
  ]);
  await fs.unlink(getLegacyStorePath()).catch(() => {});

  return {
    ...migratedCatalog,
    ...migratedPrefs
  };
});

ipcMain.handle('save-prefs', async (_event, prefs) => {
  const prefsPath = getPrefsPath();
  await fs.mkdir(path.dirname(prefsPath), { recursive: true });
  await fs.writeFile(prefsPath, JSON.stringify(prefs), 'utf8');
  return true;
});

ipcMain.handle('save-catalog', async (_event, catalog) => {
  const catalogPath = getCatalogPath();
  await fs.mkdir(path.dirname(catalogPath), { recursive: true });
  await fs.writeFile(catalogPath, JSON.stringify(catalog), 'utf8');
  return true;
});

ipcMain.handle('save-store', async (_event, data) => {
  await fs.mkdir(path.dirname(getPrefsPath()), { recursive: true });
  const prefs = {
    favoriteIds: data.favoriteIds || [],
    hiddenIds: data.hiddenIds || [],
    vodResumeMap: data.vodResumeMap || {},
    recentChannelIds: data.recentChannelIds || [],
    settings: data.settings || null
  };
  const catalog = {
    playlists: data.playlists || [],
    channels: data.channels || [],
    programs: prunePrograms(data.programs),
    vodItems: data.vodItems || []
  };
  await Promise.all([
    fs.writeFile(getPrefsPath(), JSON.stringify(prefs), 'utf8'),
    fs.writeFile(getCatalogPath(), JSON.stringify(catalog), 'utf8')
  ]);
  return true;
});

ipcMain.handle('start-onboarding-server', async () => {
  if (onboardingServerHandle) {
    return {
      url: onboardingServerHandle.url,
      qrDataUrl: onboardingServerHandle.qrDataUrl,
      port: onboardingServerHandle.port
    };
  }
  onboardingServerHandle = await createOnboardingServer(8787, (submission) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('onboarding-submission', submission);
    }
  });
  return {
    url: onboardingServerHandle.url,
    qrDataUrl: onboardingServerHandle.qrDataUrl,
    port: onboardingServerHandle.port
  };
});

ipcMain.handle('stop-onboarding-server', async () => {
  if (onboardingServerHandle) {
    const handle = onboardingServerHandle;
    onboardingServerHandle = null;
    await handle.close();
  }
  return true;
});

ipcMain.handle('get-media-proxy-url', () => {
  return mediaProxyHandle && mediaProxyHandle.isAvailable ? mediaProxyHandle.baseUrl : null;
});

ipcMain.handle('stop-media-proxy', () => {
  mediaProxyHandle?.stopAll();
  return true;
});

ipcMain.handle('toggle-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('exit-app', () => {
  app.quit();
});

app.whenReady().then(async () => {
  mediaProxyHandle = await createMediaProxy().catch(() => null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', async () => {
  if (mediaProxyHandle) {
    await mediaProxyHandle.close().catch(() => {});
    mediaProxyHandle = null;
  }
});

app.on('window-all-closed', async () => {
  if (onboardingServerHandle) {
    await onboardingServerHandle.close().catch(() => {});
    onboardingServerHandle = null;
  }
  if (mediaProxyHandle) {
    await mediaProxyHandle.close().catch(() => {});
    mediaProxyHandle = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
