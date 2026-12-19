(function () {
  'use strict';

  const api = window.crewmateAPI || window.skeldAPI || {};
  const $ = (id) => document.getElementById(id);
  const KEY = 'skeld_settings_v1';

  const defaults = {
    engine: 'yandex',
    startup: 'newtab',
    homeUrl: 'skeld://newtab',
    accent: 'indigo',
    showStars: true,
    showSidebar: true,
    showClock: true,
    showTiles: true,
    showNewYear: true,
    adblock: true
  };

  const ACCENTS = {
    indigo: '#7c6cff',
    cyan: '#4aa8ff',
    red: '#ff6470',
    green: '#5ce6a8'
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return Object.assign({}, defaults, raw ? JSON.parse(raw) : {});
    } catch (e) { return Object.assign({}, defaults); }
  }

  function save(next) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) {}
    if (api.broadcastPrefs) api.broadcastPrefs(next);
  }

  let prefs = load();

  function applyAccent() {
    const color = ACCENTS[prefs.accent] || ACCENTS.indigo;
    document.documentElement.style.setProperty('--accent', color);
    document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.accent === prefs.accent));
  }

  document.querySelectorAll('.nav button[data-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
      const section = $('sec-' + btn.dataset.sec);
      if (section) section.classList.add('active');
    });
  });

  function sync() {
    const engine = ['yandex', 'google', 'duckduckgo', 'bing', 'youtube'].indexOf(prefs.engine) >= 0
      ? prefs.engine : 'yandex';
    $('setSearchEngine').value = engine;
    $('setHomeEngine').value = engine;
    $('setStartup').value = prefs.startup || 'newtab';
    $('setHomeUrl').value = prefs.homeUrl || 'skeld://newtab';
    $('setSpaceAnim').checked = prefs.showStars !== false;
    $('setHomeStars').checked = prefs.showStars !== false;
    $('setShowClock').checked = prefs.showClock !== false;
    $('setShowTiles').checked = prefs.showTiles !== false;
    $('setShowNewYear').checked = prefs.showNewYear !== false;
    $('setSidebar').checked = prefs.showSidebar !== false;
    $('setAdblock').checked = prefs.adblock !== false;
    applyAccent();
  }

  document.querySelectorAll('.swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      prefs.accent = sw.dataset.accent;
      save(prefs);
      applyAccent();
    });
  });

  function bindSelect(id, key) {
    $(id).addEventListener('change', () => {
      prefs[key] = $(id).value;
      save(prefs);
      sync();
    });
  }
  function bindToggle(id, key) {
    $(id).addEventListener('change', () => {
      prefs[key] = $(id).checked;
      save(prefs);
      sync();
    });
  }

  bindSelect('setSearchEngine', 'engine');
  bindSelect('setHomeEngine', 'engine');
  bindSelect('setStartup', 'startup');
  bindSelect('setHomeUrl', 'homeUrl');
  bindToggle('setSpaceAnim', 'showStars');
  bindToggle('setHomeStars', 'showStars');
  bindToggle('setShowClock', 'showClock');
  bindToggle('setShowTiles', 'showTiles');
  bindToggle('setShowNewYear', 'showNewYear');
  bindToggle('setSidebar', 'showSidebar');

  $('openNewtabSettings').addEventListener('click', () => {
    window.location.href = 'skeld://newtab';
  });

  $('resetHomeTiles').addEventListener('click', () => {
    localStorage.removeItem('skeld_hidden_tiles_v1');
    $('resetHomeTiles').textContent = 'Готово';
    setTimeout(() => { $('resetHomeTiles').textContent = 'Вернуть стандартные'; }, 1600);
  });

  $('setAdblock').addEventListener('change', () => {
    prefs.adblock = $('setAdblock').checked;
    save(prefs);
    if (api.toggleAdblock) api.toggleAdblock(prefs.adblock);
  });

  $('clearData').addEventListener('click', async () => {
    if (!confirm('Очистить кэш, cookies и локальные данные сайтов?')) return;
    $('clearData').disabled = true;
    $('clearData').textContent = 'Очистка...';
    try {
      if (api.clearBrowserData) await api.clearBrowserData();
      localStorage.removeItem('skeld_search_history_v1');
      localStorage.removeItem('skeld_hidden_tiles_v1');
    } catch (e) {}
    $('clearData').disabled = false;
    $('clearData').textContent = 'Готово';
    setTimeout(() => { $('clearData').textContent = 'Очистить кэш и cookies'; }, 1600);
  });

  if (api.getBlockedCount) api.getBlockedCount().then((n) => { $('blockedCount').textContent = String(n || 0); }).catch(() => {});
  if (api.getDownloadsPath) api.getDownloadsPath().then((p) => { $('downloadsPath').textContent = p || ''; }).catch(() => {});
  $('changeDownloads').addEventListener('click', async () => {
    if (!api.setDownloadsPath) return;
    const result = await api.setDownloadsPath();
    if (result && result.ok && result.path) $('downloadsPath').textContent = result.path;
  });
  if (api.getVersions) {
    api.getVersions().then((v) => {
      $('aboutApp').textContent = 'Skeld Browser';
      $('aboutChrome').textContent = v.chrome || '';
      $('aboutElectron').textContent = v.electron || '';
    }).catch(() => {});
  }

  if (api.onPrefsChanged) {
    api.onPrefsChanged((next) => { if (next) { prefs = Object.assign({}, prefs, next); sync(); } });
  }

  sync();
})();
