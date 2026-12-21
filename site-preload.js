// Preload для всех вкладок: маскировка Chrome и безопасный API для локальных страниц Skeld.
(function () {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const brands = [
    { brand: 'Chromium', version: '131' },
    { brand: 'Not:A-Brand', version: '24' },
    { brand: 'Google Chrome', version: '131' }
  ];

  try {
    Object.defineProperty(navigator, 'userAgent', { get: () => ua, configurable: true });
    Object.defineProperty(navigator, 'userAgentData', {
      get: () => ({
        brands,
        mobile: false,
        platform: 'Windows',
        getHighEntropyValues: async () => ({
          architecture: 'x86', bitness: '64', brands, mobile: false,
          model: '', platform: 'Windows', platformVersion: '10.0.0', uaFullVersion: '131.0.0.0'
        })
      }),
      configurable: true
    });
  } catch (e) {}

  let ipcRenderer = null;
  let contextBridge = null;
  try {
    const electron = require('electron');
    ipcRenderer = electron.ipcRenderer;
    contextBridge = electron.contextBridge;
  } catch (e) {}

  if (ipcRenderer) {
    ipcRenderer.on('skeld:page-state', (_event, state) => {
      const showStart = !state || state.showStart !== false;
      window.__skeldStartVisible = showStart;
      try { document.documentElement.classList.toggle('skeld-site-active', !showStart); } catch (e) {}
    });
  }

  const pathname = String((typeof location !== 'undefined' && location.pathname) || '').toLowerCase();
  const isSkeldPage = /(?:newtab|settings|d-master)\.html$/.test(pathname);
  if (!isSkeldPage || !contextBridge || !ipcRenderer) return;

  try {
    const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);
    const send = (channel, payload) => ipcRenderer.send(channel, payload);

    const api = {
      createTab: (payload) => invoke('tabs:create', payload || {}),
      switchTab: (tabId) => invoke('tabs:switch', tabId),
      closeTab: (tabId) => invoke('tabs:close', tabId),
      go: (tabId, url) => invoke('nav:go', { tabId, url }),
      back: (tabId) => invoke('nav:back', tabId),
      forward: (tabId) => invoke('nav:forward', tabId),
      reload: (tabId) => invoke('nav:reload', tabId),
      home: (tabId) => invoke('nav:home', tabId),
      emergencyClear: () => invoke('emergency:clear'),
      toggleAdblock: (value) => invoke('emergency:toggleAdblock', !!value),
      getAdblock: () => invoke('emergency:getAdblock'),
      openDownloads: () => invoke('downloads:openFolder'),
      clearBrowserData: () => invoke('settings:clearData'),
      getDownloadsPath: () => invoke('settings:getDownloadsPath'),
      setDownloadsPath: () => invoke('settings:setDownloadsPath'),
      getVersions: () => invoke('settings:getVersions'),
      getBlockedCount: () => invoke('settings:getBlockedCount'),
      getVpn: () => invoke('vpn:get'),
      setVpn: (payload) => invoke('vpn:set', payload || {}),
      testVpn: () => invoke('vpn:test'),
      broadcastPrefs: (prefs) => send('prefs:changed', prefs),
      getPrefs: () => invoke('prefs:get'),
      onPrefsChanged: (callback) => {
        const listener = (_event, prefs) => { if (typeof callback === 'function') callback(prefs); };
        ipcRenderer.on('prefs:changed', listener);
        return () => ipcRenderer.removeListener('prefs:changed', listener);
      },
      on: (channel, handler) => {
        const listener = (_event, payload) => { if (typeof handler === 'function') handler(payload); };
        ipcRenderer.on(channel, listener);
        return () => ipcRenderer.removeListener(channel, listener);
      }
    };

    contextBridge.exposeInMainWorld('crewmateAPI', api);
    contextBridge.exposeInMainWorld('skeldAPI', api);
    contextBridge.exposeInMainWorld('skeldVersions', {
      chrome: (process.versions && process.versions.chrome) || '',
      electron: (process.versions && process.versions.electron) || '',
      node: (process.versions && process.versions.node) || ''
    });
  } catch (e) {}
})();
