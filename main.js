const { app, BrowserWindow, Menu, clipboard, session, ipcMain, shell, dialog, webContents, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let customDownloadsPath = null;
let adBlockEnabled = true;
let blockedCount = 0;
let skeldSession = null;
let lastPrefs = null;

// ── Встроенный VPN / прокси ──────────────────────────────────────────────
const VPN_DEFAULTS = {
  enabled: false,
  protocol: 'socks5',
  host: '',
  port: '',
  username: '',
  password: ''
};
let vpnConfig = Object.assign({}, VPN_DEFAULTS);
let vpnApplied = false;
let vpnError = null;

const chromeUA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const chromeHints = '"Chromium";v="131", "Not:A-Brand";v="24", "Google Chrome";v="131"';

const headerSessions = new WeakSet();
const blockedSessions = new WeakSet();
const downloadSessions = new WeakSet();
const downloadHooks = new WeakSet();
const downloadItems = new Map();
let downloads = [];

function applyHeaders(ses) {
  if (!ses || headerSessions.has(ses)) return;
  headerSessions.add(ses);
  ses.webRequest.onBeforeSendHeaders(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, callback) => {
      const h = Object.assign({}, details.requestHeaders);
      Object.keys(h).forEach((key) => {
        const k = key.toLowerCase();
        if (k === 'user-agent' || k === 'sec-ch-ua' || k === 'sec-ch-ua-mobile' || k === 'sec-ch-ua-platform') delete h[key];
      });
      h['User-Agent'] = chromeUA;
      h['Sec-CH-UA'] = chromeHints;
      h['Sec-CH-UA-Mobile'] = '?0';
      h['Sec-CH-UA-Platform'] = '"Windows"';
      callback({ requestHeaders: h });
    }
  );
}

function setUA(ses) {
  if (!ses) return;
  try { ses.setUserAgent(chromeUA); } catch (e) {}
  applyHeaders(ses);
}

function applyAdBlock(ses) {
  if (!ses || blockedSessions.has(ses)) return;
  blockedSessions.add(ses);
  const filter = {
    urls: [
      '*://*.doubleclick.net/*', '*://*.googlesyndication.com/*', '*://*.googleadservices.com/*',
      '*://*.adservice.google.com/*', '*://*.googletagservices.com/*', '*://*.googletagmanager.com/gtag/js*',
      '*://*.facebook.net/*/fbevents.js*', '*://*.scorecardresearch.com/*', '*://*.taboola.com/*',
      '*://*.outbrain.com/*', '*://*.ads.twitter.com/*', '*://*.ads.yahoo.com/*', '*://*.adnxs.com/*',
      '*://*.rubiconproject.com/*', '*://*.pubmatic.com/*', '*://*.moatads.com/*', '*://*.adsrvr.org/*',
      '*://*.criteo.com/*', '*://*.amazon-adsystem.com/*', '*://*.zedo.com/*', '*://*.mgid.com/*'
    ]
  };
  ses.webRequest.onBeforeRequest(filter, (_details, callback) => {
    if (!adBlockEnabled) return callback({ cancel: false });
    blockedCount += 1;
    return callback({ cancel: true });
  });
}

function applyDownloads(ses) {
  if (!ses) return;
  if (!downloadSessions.has(ses)) {
    downloadSessions.add(ses);
    try { ses.setDownloadPath(customDownloadsPath || app.getPath('downloads')); } catch (e) {}
  }
  trackDownloads(ses);
}

// ── Менеджер загрузок (аналог всплывающего окна Chrome) ──────────────────
function uniqueSavePath(directory, filename) {
  const name = path.basename(String(filename || 'download')) || 'download';
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length);
  let candidate = path.join(directory, name);
  for (let i = 1; fs.existsSync(candidate) && i < 1000; i++) {
    candidate = path.join(directory, base + ' (' + i + ')' + ext);
  }
  return candidate;
}

function downloadSnapshot() {
  return downloads.map((d) => Object.assign({}, d));
}

function broadcastDownloads(event, id) {
  const payload = { items: downloadSnapshot(), event: event || null, id: id || null };
  webContents.getAllWebContents().forEach((wc) => {
    if (!wc || wc.isDestroyed() || wc.getType() === 'devtools') return;
    try { wc.send('downloads:changed', payload); } catch (e) {}
  });
}

function trackDownloads(ses) {
  if (!ses || downloadHooks.has(ses)) return;
  downloadHooks.add(ses);

  ses.on('will-download', (event, item) => {
    const directory = customDownloadsPath || app.getPath('downloads');
    try { fs.mkdirSync(directory, { recursive: true }); } catch (e) {}

    const name = path.basename(item.getFilename() || 'download') || 'download';
    const savePath = uniqueSavePath(directory, name);
    try { item.setSavePath(savePath); } catch (e) {}

    const id = 'dl_' + Date.now().toString(36) + '_' + Math.random().toString(16).slice(2, 7);
    const now = Date.now();
    const record = {
      id,
      name: path.basename(savePath),
      savePath,
      url: item.getURL() || '',
      total: item.getTotalBytes() || 0,
      received: item.getReceivedBytes() || 0,
      state: 'progressing',
      paused: false,
      speed: 0,
      startedAt: now,
      updatedAt: now
    };
    let lastReceived = record.received;
    downloads.unshift(record);
    downloadItems.set(id, item);
    if (downloads.length > 60) {
      const removed = downloads.splice(60);
      removed.forEach((d) => downloadItems.delete(d.id));
    }
    broadcastDownloads('started', id);

    item.on('updated', () => {
      const current = downloads.find((d) => d.id === id);
      if (!current) return;
      const time = Date.now();
      current.received = item.getReceivedBytes() || 0;
      current.total = item.getTotalBytes() || 0;
      current.paused = item.isPaused();
      current.state = current.paused ? 'paused' : 'progressing';
      const elapsed = (time - current.updatedAt) / 1000;
      if (elapsed > 0) {
        current.speed = Math.max(0, (current.received - lastReceived) / elapsed);
        current.updatedAt = time;
        lastReceived = current.received;
      }
      broadcastDownloads('updated', id);
    });

    item.once('done', (_e, state) => {
      const current = downloads.find((d) => d.id === id);
      if (!current) return;
      current.received = item.getReceivedBytes() || current.received;
      current.total = item.getTotalBytes() || current.total;
      current.state = state;
      current.paused = false;
      current.speed = 0;
      broadcastDownloads('done', id);
    });
  });
}

function vpnFile() {
  return path.join(app.getPath('userData'), 'skeld_vpn_v1.json');
}

function adblockFile() {
  return path.join(app.getPath('userData'), 'skeld_adblock_v1.json');
}

function loadAdblockConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(adblockFile(), 'utf8'));
    if (raw && typeof raw.enabled === 'boolean') adBlockEnabled = raw.enabled;
  } catch (e) {}
}

function saveAdblockConfig() {
  try { fs.writeFileSync(adblockFile(), JSON.stringify({ enabled: !!adBlockEnabled }), 'utf8'); } catch (e) {}
}

function encodeSecret(value) {
  const text = String(value || '');
  if (!text) return '';
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return 'enc:' + safeStorage.encryptString(text).toString('base64');
    }
  } catch (e) {}
  return text;
}

function decodeSecret(value) {
  const text = String(value || '');
  if (text.indexOf('enc:') === 0) {
    try { return safeStorage.decryptString(Buffer.from(text.slice(4), 'base64')); }
    catch (e) { return ''; }
  }
  return text;
}

function normalizeVpn(raw) {
  const src = raw || {};
  const protocol = ['socks5', 'http'].indexOf(String(src.protocol || '').toLowerCase()) >= 0
    ? String(src.protocol).toLowerCase() : 'socks5';

  let host = String(src.host || '').trim().replace(/^[a-z0-9+.-]+:\/\//i, '');
  const at = host.lastIndexOf('@');
  if (at >= 0) host = host.slice(at + 1);
  host = host.split('/')[0].split('?')[0].split('#')[0].replace(/:\d+$/, '');

  const port = String(src.port || '').trim();
  const validPort = /^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65535;

  return {
    enabled: !!src.enabled,
    protocol,
    host,
    port: validPort ? String(Number(port)) : '',
    username: String(src.username || ''),
    password: String(src.password || '')
  };
}

function loadVpnConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(vpnFile(), 'utf8'));
    const cfg = normalizeVpn(raw);
    cfg.password = decodeSecret(raw.password);
    return cfg;
  } catch (e) { return Object.assign({}, VPN_DEFAULTS); }
}

function saveVpnConfig(next) {
  const cfg = normalizeVpn(next);
  const stored = Object.assign({}, cfg, { password: encodeSecret(cfg.password) });
  try { fs.writeFileSync(vpnFile(), JSON.stringify(stored, null, 2), 'utf8'); } catch (e) {}
  vpnConfig = cfg;
}

function vpnState() {
  return Object.assign({}, vpnConfig, {
    password: '',
    hasPassword: !!vpnConfig.password,
    applied: vpnApplied,
    error: vpnError
  });
}

function vpnProxyRules(cfg) {
  const auth = cfg.username
    ? encodeURIComponent(cfg.username) + ':' + encodeURIComponent(cfg.password) + '@'
    : '';
  const endpoint = auth + cfg.host + ':' + cfg.port;
  if (cfg.protocol === 'socks5') return 'socks5=' + endpoint;
  return 'http=' + endpoint + ';https=' + endpoint + ';ftp=' + endpoint;
}

async function applyVpn() {
  let config;
  if (!vpnConfig.enabled || !vpnConfig.host || !vpnConfig.port) {
    config = { mode: 'direct' };
  } else {
    config = {
      mode: 'fixed_servers',
      proxyRules: vpnProxyRules(vpnConfig),
      proxyBypassRules: 'localhost,127.0.0.1,::1,*.local'
    };
  }
  const sessions = new Set([session.defaultSession]);
  if (skeldSession) sessions.add(skeldSession);
  try { session.getAllSessions().forEach((s) => sessions.add(s)); } catch (e) {}
  vpnError = null;
  for (const ses of sessions) {
    try { await ses.setProxy(config); }
    catch (e) { vpnError = String(e && e.message ? e.message : e); }
  }
  vpnApplied = !vpnError && vpnConfig.enabled && !!vpnConfig.host && !!vpnConfig.port;
  broadcastVpn();
  return vpnState();
}

// Единая постоянная сессия для всех вкладок: куки, логин YouTube/Google,
// история просмотров и рекомендации хранятся на диске в
// app.getPath('userData')/Partitions/skeld и не сбрасываются при закрытии вкладок.
function initSkeldSession() {
  skeldSession = session.fromPartition('persist:skeld', { cache: true });
  setUA(skeldSession);
  applyAdBlock(skeldSession);
  applyDownloads(skeldSession);
}

function applyCDP(contents) {
  if (!contents || contents.isDestroyed() || contents.getType() !== 'webview') return;
  try {
    const dbg = contents.debugger;
    if (!dbg.isAttached()) dbg.attach('1.3');
    dbg.sendCommand('Emulation.setUserAgentOverride', {
      userAgent: chromeUA,
      acceptLanguage: 'ru-RU,ru;q=0.9,en;q=0.8',
      platform: 'Windows',
      userAgentMetadata: {
        brands: [
          { brand: 'Chromium', version: '131' },
          { brand: 'Not:A-Brand', version: '24' },
          { brand: 'Google Chrome', version: '131' }
        ],
        fullVersion: '131.0.0.0', platform: 'Windows', platformVersion: '10.0.0',
        architecture: 'x86', model: '', mobile: false
      }
    });
  } catch (e) {}
}

function send(channel, payload) {
  if (mainWindow && mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function broadcastVpn() {
  const state = vpnState();
  webContents.getAllWebContents().forEach((wc) => {
    if (!wc || wc.isDestroyed() || wc.getType() === 'devtools') return;
    try { wc.send('vpn:changed', state); } catch (e) {}
  });
}

function localUrl(name) {
  return 'file:///' + path.join(__dirname, name).replace(/\\/g, '/');
}

function resolveUrl(raw) {
  const value = String(raw || '').trim();
  if (!value || /^skeld:\/\/newtab/i.test(value)) return localUrl('newtab.html');
  if (/^skeld:\/\/settings/i.test(value)) return localUrl('settings.html');
  if (/^skeld:\/\//i.test(value)) return localUrl('newtab.html');
  if (/^(?:https?:\/\/)?(?:www\.)?[дd]-мастер\.лес(?:[/?#].*)?$/i.test(value.replace(/\s+/g, ''))) return localUrl('d-master.html');
  if (/^https?:\/\//i.test(value) || /^file:\/\//i.test(value)) return value;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/i.test(value)) return 'https://' + value;
  return 'https://yandex.ru/search/?text=' + encodeURIComponent(value);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#09090b',
    title: 'Skeld Browser',
    icon: path.join(__dirname, 'build', 'uninstallerIcon.ico'),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      webSecurity: true
    }
  });

  const initial = process.argv.find((a) => /^https?:\/\//i.test(a));
  mainWindow.loadFile('index.html', initial ? { query: { open: initial } } : {});

  mainWindow.on('enter-full-screen', () => send('window:fullscreen', { active: true }));
  mainWindow.on('leave-full-screen', () => {
    send('window:fullscreen', { active: false });
    send('webview:fullscreen', { active: false });
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

// Глобальные хуки: применяются к главной странице и к КАЖДОМУ <webview>.
app.on('web-contents-created', (_event, contents) => {
  if (!contents || contents.isDestroyed()) return;

  setUA(contents.session);
  applyAdBlock(contents.session);
  applyDownloads(contents.session);
  applyCDP(contents);

  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(String(url || ''))) send('tabs:open-url', { url });
    return { action: 'deny' };
  });

  // ── Полный экран видео (YouTube и другие плееры) ──────────────────────
  contents.on('enter-html-full-screen', () => {
    const win = BrowserWindow.fromWebContents(contents) || mainWindow;
    if (win && !win.isDestroyed() && !win.isFullScreen()) {
      try { win.setFullScreen(true); } catch (e) {}
    }
    send('webview:fullscreen', { active: true, contentsId: contents.id });
  });

  contents.on('leave-html-full-screen', () => {
    const win = BrowserWindow.fromWebContents(contents) || mainWindow;
    if (win && !win.isDestroyed() && win.isFullScreen()) {
      try { win.setFullScreen(false); } catch (e) {}
    }
    send('webview:fullscreen', { active: false, contentsId: contents.id });
  });

  if (contents.getType() === 'devtools') return;

  // ── Нативное контекстное меню по ПКМ ──────────────────────────────────
  contents.on('context-menu', (event, params) => {
    event.preventDefault();
    const win = BrowserWindow.fromWebContents(contents) || mainWindow;
    const flags = params.editFlags || {};
    const template = [
      { label: 'Назад', enabled: contents.canGoBack(), click: () => contents.goBack() },
      { label: 'Вперёд', enabled: contents.canGoForward(), click: () => contents.goForward() },
      { label: 'Перезагрузить', click: () => contents.reload() },
      { type: 'separator' }
    ];

    if (params.linkURL) {
      template.push(
        {
          label: 'Открыть ссылку в новой вкладке',
          click: () => send('tabs:open-url', { url: params.linkURL })
        },
        { label: 'Копировать ссылку', click: () => clipboard.writeText(params.linkURL) },
        { type: 'separator' }
      );
    }

    if (params.isEditable || (params.selectionText && String(params.selectionText).trim())) {
      template.push(
        { label: 'Вырезать', enabled: !!flags.canCut && !!params.isEditable, click: () => contents.cut() },
        { label: 'Копировать', enabled: !!flags.canCopy, click: () => contents.copy() },
        { label: 'Вставить', enabled: !!flags.canPaste && !!params.isEditable, click: () => contents.paste() },
        { label: 'Выделить всё', enabled: !!flags.canSelectAll && !!params.isEditable, click: () => contents.selectAll() },
        { type: 'separator' }
      );
    }

    template.push({
      label: 'Просмотреть код (Inspect Element)',
      click: () => {
        try {
          if (!contents.isDevToolsOpened()) contents.openDevTools({ mode: 'undocked' });
          setTimeout(() => { try { contents.inspectElement(params.x, params.y); } catch (e) {} }, 120);
        } catch (e) {}
      }
    });

    Menu.buildFromTemplate(template).popup(win ? { window: win } : {});
  });
});

// ── IPC ───────────────────────────────────────────────────────────────────
ipcMain.handle('tabs:create', async (_e, payload) => {
  const tabId = (payload && payload.tabId) || ('tab_' + Date.now() + '_' + Math.random().toString(16).slice(2));
  const url = resolveUrl(payload && payload.url);
  send('tabs:create', { tabId, url, activate: !payload || payload.activate !== false });
  return { tabId, url };
});
ipcMain.handle('tabs:switch', async (_e, tabId) => { send('tabs:switch', { tabId }); return { ok: true }; });
ipcMain.handle('tabs:close', async (_e, tabId) => { send('tabs:close', { tabId }); return { ok: true }; });
ipcMain.handle('nav:go', async (_e, payload) => {
  const url = resolveUrl(payload && payload.url);
  send('nav:go', { tabId: payload && payload.tabId, url });
  return { ok: true, url };
});
['back', 'forward', 'reload', 'home'].forEach((action) => {
  ipcMain.handle('nav:' + action, async (_e, tabId) => {
    send('nav:' + action, { tabId });
    return { ok: true };
  });
});
ipcMain.handle('webview:register', async (_e, payload) => ({ ok: true }));
ipcMain.handle('emergency:toggleAdblock', async (_e, value) => {
  adBlockEnabled = !!value;
  saveAdblockConfig();
  return { ok: true, enabled: adBlockEnabled };
});
ipcMain.handle('emergency:getAdblock', async () => ({ enabled: adBlockEnabled }));

function broadcastPrefsReset() {
  webContents.getAllWebContents().forEach((wc) => {
    if (!wc || wc.isDestroyed() || wc.getType() === 'devtools') return;
    try { wc.send('prefs:reset'); } catch (e) {}
  });
}

async function clearAll() {
  try {
    const sessions = new Set([session.defaultSession].concat(session.getAllSessions()));
    if (skeldSession) sessions.add(skeldSession);
    for (const ses of sessions) {
      await ses.clearCache();
      await ses.clearStorageData({ storages: ['cookies', 'localstorage', 'cachestorage', 'serviceworkers', 'indexdb'] });
    }
    blockedCount = 0;
    adBlockEnabled = true;
    saveAdblockConfig();
    lastPrefs = null;
    broadcastPrefsReset();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}
ipcMain.handle('emergency:clear', clearAll);
ipcMain.handle('settings:clearData', clearAll);
ipcMain.handle('settings:getBlockedCount', async () => blockedCount);
ipcMain.handle('settings:getVersions', async () => ({
  chrome: process.versions.chrome || '',
  electron: process.versions.electron || '',
  app: app.getVersion()
}));
ipcMain.handle('settings:getDownloadsPath', async () => customDownloadsPath || app.getPath('downloads'));
ipcMain.handle('settings:setDownloadsPath', async () => {
  if (!mainWindow) return { ok: false };
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: customDownloadsPath || app.getPath('downloads')
  });
  if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
  customDownloadsPath = res.filePaths[0];
  downloadSessions = new WeakSet();
  applyDownloads(session.defaultSession);
  session.getAllSessions().forEach(applyDownloads);
  if (skeldSession) applyDownloads(skeldSession);
  return { ok: true, path: customDownloadsPath };
});
ipcMain.handle('downloads:openFolder', async () => {
  const target = customDownloadsPath || app.getPath('downloads');
  try { await shell.openPath(target); return { ok: true, path: target }; }
  catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
});
ipcMain.handle('downloads:get', async () => ({ items: downloadSnapshot() }));
ipcMain.handle('downloads:cancel', async (_e, id) => {
  const item = downloadItems.get(id);
  if (!item) return { ok: false };
  try { item.cancel(); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
});
ipcMain.handle('downloads:pause', async (_e, id) => {
  const item = downloadItems.get(id);
  if (!item) return { ok: false };
  try { item.pause(); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
});
ipcMain.handle('downloads:resume', async (_e, id) => {
  const item = downloadItems.get(id);
  if (!item) return { ok: false };
  try { item.resume(); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
});
ipcMain.handle('downloads:open', async (_e, id) => {
  const rec = downloads.find((d) => d.id === id);
  if (!rec) return { ok: false };
  try {
    const error = await shell.openPath(rec.savePath);
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
});
ipcMain.handle('downloads:show', async (_e, id) => {
  const rec = id ? downloads.find((d) => d.id === id) : null;
  const target = rec ? rec.savePath : (customDownloadsPath || app.getPath('downloads'));
  try { shell.showItemInFolder(target); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
});
ipcMain.handle('downloads:remove', async (_e, id) => {
  downloads = downloads.filter((d) => d.id !== id);
  downloadItems.delete(id);
  broadcastDownloads('removed', id);
  return { ok: true };
});
ipcMain.handle('downloads:clear', async () => {
  const finished = downloads.filter((d) => d.state !== 'progressing' && d.state !== 'paused');
  finished.forEach((d) => downloadItems.delete(d.id));
  downloads = downloads.filter((d) => d.state === 'progressing' || d.state === 'paused');
  broadcastDownloads('cleared');
  return { ok: true };
});

// Настройки между оболочкой (defaultSession) и вкладками (persist:skeld)
// передаются ТОЛЬКО патчами: получатель применяет и сохраняет их у себя,
// но не рассылает обратно. Иначе ui:sidebar / appearance зацикливаются.
function mergePrefsPatch(base, patch) {
  const next = Object.assign({}, base || {});
  Object.keys(patch).forEach((key) => {
    if (patch[key] === undefined) return;
    if (key === 'appearance' && patch.appearance && typeof patch.appearance === 'object') {
      next.appearance = Object.assign({}, next.appearance || {}, patch.appearance);
    } else {
      next[key] = patch[key];
    }
  });
  return next;
}

function broadcastPrefs(prefs, sender) {
  if (!prefs || typeof prefs !== 'object') return;
  const patch = {};
  Object.keys(prefs).forEach((key) => { if (prefs[key] !== undefined) patch[key] = prefs[key]; });
  if (!Object.keys(patch).length) return;
  lastPrefs = mergePrefsPatch(lastPrefs, patch);
  webContents.getAllWebContents().forEach((wc) => {
    if (!wc || wc.isDestroyed() || wc.getType() === 'devtools') return;
    if (sender && wc === sender) return;
    try { wc.send('prefs:changed', patch); } catch (e) {}
  });
}
ipcMain.on('prefs:changed', (e, prefs) => broadcastPrefs(prefs, e && e.sender));
ipcMain.handle('prefs:get', () => (lastPrefs ? JSON.parse(JSON.stringify(lastPrefs)) : null));

ipcMain.handle('vpn:get', () => vpnState());
ipcMain.handle('vpn:set', async (_e, payload) => {
  const next = normalizeVpn(payload);
  if (payload && payload.clearPassword) next.password = '';
  else if (payload && payload.password === '' && vpnConfig.password) next.password = vpnConfig.password;
  if (next.enabled && (!next.host || !next.port)) {
    return { ok: false, error: 'Укажите адрес сервера и порт', state: vpnState() };
  }
  saveVpnConfig(next);
  const state = await applyVpn();
  return { ok: !state.error, error: state.error, state: state };
});
ipcMain.handle('vpn:test', async () => {
  try {
    const res = await session.defaultSession.fetch('https://api.ipify.org?format=json', { timeout: 15000 });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    return { ok: true, ip: String(data.ip || '') };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
});

ipcMain.handle('tabs:setSleeping', (_e, payload) => {
  const id = Number(payload && payload.contentsId);
  if (!Number.isFinite(id)) return { ok: false };
  const wc = webContents.fromId(id);
  if (!wc || wc.isDestroyed()) return { ok: false };
  const sleeping = !!(payload && payload.sleeping);
  try {
    if (typeof wc.setBackgroundThrottling === 'function') wc.setBackgroundThrottling(true);
    if (typeof wc.setFrameRate === 'function') wc.setFrameRate(sleeping ? 1 : 60);
    if (sleeping) { if (typeof wc.setAudioMuted === 'function') wc.setAudioMuted(true); }
    else { if (typeof wc.setAudioMuted === 'function') wc.setAudioMuted(false); }
  } catch (e) {}
  return { ok: true };
});
ipcMain.on('window:minimize', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.on('window:maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize(); else mainWindow.maximize();
});
ipcMain.on('window:close', () => { if (mainWindow) mainWindow.close(); });
ipcMain.on('window:fullscreen', () => {
  if (!mainWindow) return;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
});

app.whenReady().then(async () => {
  app.userAgentFallback = chromeUA;
  loadAdblockConfig();
  setUA(session.defaultSession);
  applyAdBlock(session.defaultSession);
  applyDownloads(session.defaultSession);
  initSkeldSession();
  vpnConfig = loadVpnConfig();
  createWindow();
  await applyVpn();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
