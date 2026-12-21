(function () {
  'use strict';

  const api = window.crewmateAPI || window.skeldAPI || {};
  const $ = (id) => document.getElementById(id);
  const KEY = 'skeld_settings_v1';
  const APPEARANCE_KEY = 'skeld_appearance_v1';

  const defaults = {
    engine: 'yandex',
    startup: 'newtab',
    homeUrl: 'skeld://newtab',
    showStars: false,
    showSidebar: true,
    showClock: true,
    showTiles: true,
    showNewYear: true,
    adblock: true
  };

  // Полный набор значений по умолчанию: чистить данные или получать патч
  // оформления можно только целым объектом, иначе настройки смешаются.
  const APPEARANCE_DEFAULTS = {
    mode: 'normal',
    theme: 'midnight',
    customColor1: '#3b82f6',
    customColor2: '#60a5fa',
    wallpaper: 'mountains',
    customWallpaper: '',
    customWallpaperName: '',
    effect: 'none',
    contour: 'rounded',
    contourIntensity: 'thin',
    showClock: true,
    showQuickLinks: true,
    showNotesWidget: false,
    showRamWidget: false,
    greeting: true,
    bgDensity: 82,
    tileSize: 76,
    font: 'system',
    searchPos: 'center',
    showLogo: true,
    showTileLabels: true,
    compact: false,
    showSidebar: true,
    animations: true,
    lite: false
  };

  const ENGINES = ['yandex', 'google', 'duckduckgo', 'bing', 'youtube'];
  const LEGACY_PREF_KEYS = ['engine', 'startup', 'homeUrl', 'showNewYear', 'showCrew', 'adblock'];

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return Object.assign({}, defaults, raw ? JSON.parse(raw) : {});
    } catch (e) { return Object.assign({}, defaults); }
  }

  function loadAppearance() {
    try {
      const raw = localStorage.getItem(APPEARANCE_KEY);
      return Object.assign({}, APPEARANCE_DEFAULTS, raw ? JSON.parse(raw) : null);
    } catch (e) { return Object.assign({}, APPEARANCE_DEFAULTS); }
  }

  function hasStoredSettings() {
    try { return !!localStorage.getItem(KEY); } catch (e) { return false; }
  }

  let prefs = load();
  let appearance = loadAppearance();
  let receivedLivePrefs = false;

  function persistPrefs() {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function persistAppearance() {
    try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch (e) {}
    prefs.showStars = appearance.effect === 'stars';
    prefs.showClock = appearance.showClock !== false;
    prefs.showTiles = appearance.showQuickLinks !== false;
    prefs.showSidebar = appearance.showSidebar !== false;
    persistPrefs();
  }

  // Рассылаем только изменённые ключи, а не весь объект настроек.
  function save(patch) {
    const changed = {};
    Object.keys(patch || {}).forEach((key) => {
      if (patch[key] !== undefined && prefs[key] !== patch[key]) {
        prefs[key] = patch[key];
        changed[key] = patch[key];
      }
    });
    persistPrefs();
    if (Object.keys(changed).length && api.broadcastPrefs) api.broadcastPrefs(changed);
  }

  function saveAppearance(patch) {
    appearance = Object.assign({}, appearance, patch || {});
    persistAppearance();
    if (api.broadcastPrefs) api.broadcastPrefs({ appearance: appearance });
  }

  function applyLegacyPrefs(next, includeMirrors) {
    const keys = includeMirrors
      ? LEGACY_PREF_KEYS.concat(['showStars', 'showClock', 'showTiles', 'showSidebar'])
      : LEGACY_PREF_KEYS;
    let changed = false;
    keys.forEach((key) => {
      if (next[key] !== undefined && prefs[key] !== next[key]) {
        prefs[key] = next[key];
        changed = true;
      }
    });
    if (changed) persistPrefs();
    return changed;
  }

  function applyAppearancePatch(raw) {
    appearance = Object.assign({}, appearance, raw || {});
    persistAppearance();
  }

  function legacyAppearancePatch(next) {
    const patch = {};
    if (typeof next.showClock === 'boolean') patch.showClock = next.showClock;
    if (typeof next.showTiles === 'boolean') patch.showQuickLinks = next.showTiles;
    if (typeof next.showSidebar === 'boolean') patch.showSidebar = next.showSidebar;
    if (typeof next.showStars === 'boolean') {
      if (next.showStars) patch.effect = 'stars';
      else if (appearance.effect === 'stars') patch.effect = 'none';
    }
    return patch;
  }

  function sync() {
    const engine = ENGINES.indexOf(prefs.engine) >= 0 ? prefs.engine : 'yandex';
    $('setSearchEngine').value = engine;
    $('setHomeEngine').value = engine;
    $('setStartup').value = prefs.startup || 'newtab';
    $('setHomeUrl').value = prefs.homeUrl || 'skeld://newtab';
    const stars = appearance.effect === 'stars';
    $('setSpaceAnim').checked = stars;
    $('setHomeStars').checked = stars;
    $('setShowClock').checked = appearance.showClock !== false;
    $('setShowTiles').checked = appearance.showQuickLinks !== false;
    $('setShowNewYear').checked = prefs.showNewYear !== false;
    $('setSidebar').checked = appearance.showSidebar !== false;
    $('setAdblock').checked = prefs.adblock !== false;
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

  function bindSelect(id, key) {
    $(id).addEventListener('change', () => {
      save({ [key]: $(id).value });
      sync();
    });
  }
  bindSelect('setSearchEngine', 'engine');
  bindSelect('setHomeEngine', 'engine');
  bindSelect('setStartup', 'startup');
  bindSelect('setHomeUrl', 'homeUrl');

  $('setSpaceAnim').addEventListener('change', () => {
    saveAppearance({ effect: $('setSpaceAnim').checked ? 'stars' : 'none' });
    sync();
  });
  $('setHomeStars').addEventListener('change', () => {
    saveAppearance({ effect: $('setHomeStars').checked ? 'stars' : 'none' });
    sync();
  });
  $('setShowClock').addEventListener('change', () => {
    saveAppearance({ showClock: $('setShowClock').checked });
    sync();
  });
  $('setShowTiles').addEventListener('change', () => {
    saveAppearance({ showQuickLinks: $('setShowTiles').checked });
    sync();
  });
  $('setShowNewYear').addEventListener('change', () => {
    save({ showNewYear: $('setShowNewYear').checked });
    sync();
  });
  $('setSidebar').addEventListener('change', () => {
    saveAppearance({ showSidebar: $('setSidebar').checked });
    sync();
  });

  $('openNewtabSettings').addEventListener('click', () => {
    // Внутри webview схема skeld:// не зарегистрирована — переходим к файлу.
    window.location.href = 'newtab.html';
  });

  $('resetHomeTiles').addEventListener('click', () => {
    localStorage.removeItem('skeld_hidden_tiles_v1');
    $('resetHomeTiles').textContent = 'Готово';
    setTimeout(() => { $('resetHomeTiles').textContent = 'Вернуть стандартные'; }, 1600);
  });

  $('setAdblock').addEventListener('change', () => {
    const on = $('setAdblock').checked;
    save({ adblock: on });
    if (api.toggleAdblock) api.toggleAdblock(on);
  });

  $('clearData').addEventListener('click', async () => {
    if (!confirm('Очистить кэш, cookies и локальные данные сайтов?')) return;
    $('clearData').disabled = true;
    $('clearData').textContent = 'Очистка...';
    try {
      if (api.clearBrowserData) await api.clearBrowserData();
      localStorage.removeItem(KEY);
      localStorage.removeItem(APPEARANCE_KEY);
      localStorage.removeItem('skeld_search_history_v1');
      localStorage.removeItem('skeld_hidden_tiles_v1');
      prefs = load();
      appearance = Object.assign({}, APPEARANCE_DEFAULTS);
      sync();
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

  // ── Встроенный VPN / прокси ─────────────────────────────────────────────
  const vpn = {
    enabled: $('vpnEnabled'),
    protocol: $('vpnProtocol'),
    host: $('vpnHost'),
    port: $('vpnPort'),
    username: $('vpnUsername'),
    password: $('vpnPassword'),
    status: $('vpnStatus'),
    note: $('vpnNote'),
    save: $('vpnSave'),
    test: $('vpnTest'),
    clear: $('vpnClearPassword')
  };
  let vpnSaved = null;

  function vpnNote(text, kind) {
    vpn.note.textContent = text;
    vpn.note.className = 'vpn-note' + (kind ? ' ' + kind : '');
  }

  function renderVpn(state) {
    if (!state) return;
    vpnSaved = state;
    vpn.enabled.checked = !!state.enabled;
    vpn.protocol.value = state.protocol === 'http' ? 'http' : 'socks5';
    vpn.host.value = state.host || '';
    vpn.port.value = state.port || '';
    vpn.username.value = state.username || '';
    vpn.password.value = '';
    vpn.password.placeholder = state.hasPassword ? 'сохранён, оставьте пустым, чтобы не менять' : 'если нужен';

    const active = !!(state.enabled && state.applied && !state.error);
    vpn.status.className = 'vpn-status ' + (active ? 'on' : 'off');
    vpn.status.textContent = state.error ? 'Ошибка' : (active ? 'Подключён' : 'Выключен');
    if (state.error) vpnNote(state.error, 'err');
  }

  function collectVpn(extra) {
    return Object.assign({
      enabled: vpn.enabled.checked,
      protocol: vpn.protocol.value,
      host: vpn.host.value,
      port: vpn.port.value,
      username: vpn.username.value,
      password: vpn.password.value
    }, extra || {});
  }

  if (vpn.save) {
    vpn.save.addEventListener('click', async () => {
      if (!api.setVpn) return;
      vpn.save.disabled = true;
      vpnNote('Применяем настройки...');
      try {
        const res = await api.setVpn(collectVpn());
        if (res && res.state) renderVpn(res.state);
        if (res && res.ok) vpnNote('Настройки сохранены и применены.', 'ok');
        else vpnNote((res && res.error) || 'Не удалось применить настройки.', 'err');
      } catch (e) {
        vpnNote(String(e && e.message ? e.message : e), 'err');
      }
      vpn.save.disabled = false;
    });
  }

  if (vpn.clear) {
    vpn.clear.addEventListener('click', async () => {
      if (!api.setVpn) return;
      vpn.password.value = '';
      const res = await api.setVpn(collectVpn({ clearPassword: true }));
      if (res && res.state) renderVpn(res.state);
      vpnNote(res && res.ok ? 'Пароль удалён.' : ((res && res.error) || 'Не удалось удалить пароль.'), res && res.ok ? 'ok' : 'err');
    });
  }

  if (vpn.test) {
    vpn.test.addEventListener('click', async () => {
      if (!api.testVpn) return;
      vpn.test.disabled = true;
      vpnNote('Проверяем текущий IP...');
      try {
        const res = await api.testVpn();
        if (res && res.ok) vpnNote('Текущий IP: ' + res.ip, 'ok');
        else vpnNote((res && res.error) || 'Не удалось получить IP.', 'err');
      } catch (e) {
        vpnNote(String(e && e.message ? e.message : e), 'err');
      }
      vpn.test.disabled = false;
    });
  }

  if (api.getVpn) api.getVpn().then(renderVpn).catch(() => {});
  if (api.on) api.on('vpn:changed', renderVpn);

  function handlePrefs(next) {
    if (!next || typeof next !== 'object') return;
    receivedLivePrefs = true;
    const hasAppearance = !!(next.appearance && typeof next.appearance === 'object');
    applyLegacyPrefs(next, !hasAppearance);
    if (hasAppearance) {
      applyAppearancePatch(next.appearance);
    } else if (next.showStars !== undefined || next.showClock !== undefined ||
               next.showTiles !== undefined || next.showSidebar !== undefined) {
      applyAppearancePatch(legacyAppearancePatch(next));
    }
    sync();
  }

  function applyStartupSnapshot(snap) {
    if (!snap || typeof snap !== 'object' || receivedLivePrefs) return;
    const hadStored = hasStoredSettings();
    const hasAppearance = !!(snap.appearance && typeof snap.appearance === 'object');
    if (hasAppearance) applyAppearancePatch(snap.appearance);
    if (hadStored) {
      if (api.broadcastPrefs) {
        api.broadcastPrefs({
          engine: prefs.engine,
          startup: prefs.startup,
          homeUrl: prefs.homeUrl,
          showNewYear: prefs.showNewYear !== false,
          showCrew: prefs.showCrew === true,
          adblock: prefs.adblock !== false
        });
      }
    } else if (applyLegacyPrefs(snap, false)) {
      persistAppearance();
    }
    if (api.toggleAdblock) api.toggleAdblock(prefs.adblock !== false);
    sync();
  }

  if (api.onPrefsChanged) api.onPrefsChanged(handlePrefs);
  else if (api.on) api.on('prefs:changed', handlePrefs);

  if (api.on) {
    api.on('prefs:reset', () => {
      receivedLivePrefs = true;
      prefs = load();
      appearance = Object.assign({}, APPEARANCE_DEFAULTS);
      sync();
    });
  }

  sync();
  if (api.toggleAdblock) api.toggleAdblock(prefs.adblock !== false);
  if (api.getPrefs) {
    api.getPrefs().then((snap) => { if (snap) applyStartupSnapshot(snap); }).catch(() => {});
  }
})();
