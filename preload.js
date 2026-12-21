const { contextBridge, ipcRenderer } = require('electron');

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
  registerWebview: (tabId, contentsId) => invoke('webview:register', { tabId, contentsId }),

  emergencyClear: () => invoke('emergency:clear'),
  toggleAdblock: (value) => invoke('emergency:toggleAdblock', !!value),
  getAdblock: () => invoke('emergency:getAdblock'),
  openDownloads: () => invoke('downloads:openFolder'),
  getDownloads: () => invoke('downloads:get'),
  cancelDownload: (id) => invoke('downloads:cancel', id),
  pauseDownload: (id) => invoke('downloads:pause', id),
  resumeDownload: (id) => invoke('downloads:resume', id),
  openDownload: (id) => invoke('downloads:open', id),
  showDownload: (id) => invoke('downloads:show', id),
  removeDownload: (id) => invoke('downloads:remove', id),
  clearFinishedDownloads: () => invoke('downloads:clear'),
  clearBrowserData: () => invoke('settings:clearData'),
  getDownloadsPath: () => invoke('settings:getDownloadsPath'),
  setDownloadsPath: () => invoke('settings:setDownloadsPath'),
  getVersions: () => invoke('settings:getVersions'),
  getBlockedCount: () => invoke('settings:getBlockedCount'),
  getVpn: () => invoke('vpn:get'),
  setVpn: (payload) => invoke('vpn:set', payload || {}),
  testVpn: () => invoke('vpn:test'),
  broadcastPrefs: (prefs) => send('prefs:changed', prefs),
  setSidebarVisible: (visible) => send('ui:sidebar-state', !!visible),
  setTabSleeping: (contentsId, sleeping) => invoke('tabs:setSleeping', { contentsId, sleeping }),

  minimize: () => send('window:minimize'),
  maximize: () => send('window:maximize'),
  closeWindow: () => send('window:close'),
  toggleFullscreen: () => send('window:fullscreen'),

  on: (channel, handler) => {
    if (typeof handler !== 'function') return () => {};
    const listener = (_event, payload) => handler(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  }
};

contextBridge.exposeInMainWorld('skeldAPI', api);
contextBridge.exposeInMainWorld('crewmateAPI', api);
contextBridge.exposeInMainWorld('skeldVersions', {
  chrome: process.versions.chrome || '',
  electron: process.versions.electron || '',
  node: process.versions.node || '',
  app: ''
});
