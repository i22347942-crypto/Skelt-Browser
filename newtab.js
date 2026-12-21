(function () {
  'use strict';

  const api = window.crewmateAPI || window.skeldAPI || {};
  const $ = (id) => document.getElementById(id);
  const SETTINGS_KEY = 'skeld_settings_v1';
  const TILES_KEY = 'skeld_quick_tiles_v1';
  const HIDDEN_TILES_KEY = 'skeld_hidden_tiles_v1';
  const SEARCH_HISTORY_KEY = 'skeld_search_history_v1';
  const NOTES_KEY = 'skeld_notes_v2';
  const APPEARANCE_KEY = 'skeld_appearance_v1';

  const defaults = {
    engine: 'yandex',
    accent: 'indigo',
    showStars: false,
    showCrew: false,
    showSidebar: true,
    showClock: true,
    showTiles: true,
    showNewYear: true,
    startup: 'newtab',
    homeUrl: 'skeld://newtab',
    adblock: true
  };

  // ── Оформление (те же значения по умолчанию, что и в renderer.js) ───────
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

  const THEMES = {
    midnight:   { accent: '#3b82f6', accent2: '#60a5fa', sky1: '#0b1220', sky2: '#1e293b', hill1: '#0f172a', hill2: '#0c1322', hill3: '#090b11', orb: 'rgba(226, 232, 240, 0.82)' },
    twilight:   { accent: '#a78bfa', accent2: '#f0abfc', sky1: '#1a1026', sky2: '#3b2438', hill1: '#21172b', hill2: '#150f1d', hill3: '#0b0810', orb: 'rgba(244, 214, 255, 0.75)' },
    forest:     { accent: '#34d399', accent2: '#6ee7b7', sky1: '#07120f', sky2: '#16352a', hill1: '#0d241d', hill2: '#091713', hill3: '#050b09', orb: 'rgba(220, 252, 231, 0.72)' },
    lagoon:     { accent: '#22d3ee', accent2: '#67e8f9', sky1: '#06141a', sky2: '#123740', hill1: '#0b252d', hill2: '#07181d', hill3: '#040c0f', orb: 'rgba(207, 250, 254, 0.78)' },
    sakura:     { accent: '#f472b6', accent2: '#fbcfe8', sky1: '#1d1218', sky2: '#3d2130', hill1: '#2b1924', hill2: '#1b1018', hill3: '#0d090c', orb: 'rgba(251, 207, 232, 0.76)' },
    lighthouse: { accent: '#fbbf24', accent2: '#fde68a', sky1: '#0a1324', sky2: '#3d2c21', hill1: '#131c2b', hill2: '#0c121c', hill3: '#070a10', orb: 'rgba(253, 230, 138, 0.86)' },
    aurora:     { accent: '#2dd4bf', accent2: '#5eead4', sky1: '#051316', sky2: '#0e2f31', hill1: '#0a2124', hill2: '#071619', hill3: '#040b0d', orb: 'rgba(209, 250, 229, 0.7)' }
  };

  const MIGRATION = {
    themes: { sunset: 'twilight', ocean: 'lagoon', glow: 'aurora' },
    wallpapers: { space: 'stars', forestSunset: 'mountains', aurora: 'fog', minimal: 'fog' },
    contours: { soft: 'rounded', facet: 'edge' }
  };

  const CONTOURS = ['rounded', 'cut', 'square', 'capsule', 'blade', 'leaf', 'arch', 'ticket', 'chip', 'orbit', 'shield', 'edge'];

  function normalizeAppearance(raw) {
    const a = Object.assign({}, APPEARANCE_DEFAULTS, raw || {});
    if (MIGRATION.themes[a.theme]) a.theme = MIGRATION.themes[a.theme];
    if (a.theme !== 'custom' && !THEMES[a.theme]) a.theme = 'midnight';
    if (MIGRATION.wallpapers[a.wallpaper]) a.wallpaper = MIGRATION.wallpapers[a.wallpaper];
    if (['mountains', 'stars', 'fog', 'custom'].indexOf(a.wallpaper) < 0) a.wallpaper = 'mountains';
    if (a.wallpaper === 'custom' && !a.customWallpaper) a.wallpaper = 'mountains';
    if (MIGRATION.contours[a.contour]) a.contour = MIGRATION.contours[a.contour];
    if (CONTOURS.indexOf(a.contour) < 0) a.contour = 'rounded';
    if (['none', 'thin', 'neon'].indexOf(a.contourIntensity) < 0) a.contourIntensity = 'thin';
    if (['none', 'stars', 'snow'].indexOf(a.effect) < 0) a.effect = 'none';
    const density = Number(a.bgDensity);
    a.bgDensity = Number.isFinite(density) ? Math.max(20, Math.min(100, Math.round(density))) : 82;
    const tile = Number(a.tileSize);
    a.tileSize = Number.isFinite(tile) && tile >= 64 ? Math.max(64, Math.min(112, Math.round(tile))) : 76;
    if (!a.customColor1 || !/^#[0-9a-f]{6}$/i.test(a.customColor1)) a.customColor1 = '#3b82f6';
    if (!a.customColor2 || !/^#[0-9a-f]{6}$/i.test(a.customColor2)) a.customColor2 = '#60a5fa';
    return a;
  }

  function loadAppearance() {
    try {
      const raw = localStorage.getItem(APPEARANCE_KEY);
      return normalizeAppearance(raw ? JSON.parse(raw) : null);
    } catch (e) { return normalizeAppearance(null); }
  }

  function hexToRgba(hex, alpha) {
    const m = String(hex || '').trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
    if (!m) return 'rgba(96, 165, 250, ' + alpha + ')';
    return 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + alpha + ')';
  }

  function getTheme() {
    if (appearance.theme === 'custom') {
      const col1 = appearance.customColor1 || '#3b82f6';
      const col2 = appearance.customColor2 || '#60a5fa';
      return {
        accent: col1,
        accent2: col2,
        sky1: '#09090b',
        sky2: col1,
        hill1: '#111827',
        hill2: '#0d1118',
        hill3: '#08090d',
        orb: hexToRgba(col2, 0.82)
      };
    }
    return THEMES[appearance.theme] || THEMES.midnight;
  }

  let appearance = loadAppearance();
  let settingsOpen = false;
  let startVisible = window.__skeldStartVisible !== false;

  const ENGINES = {
    yandex: 'https://yandex.ru/search/?text=',
    google: 'https://www.google.com/search?q=',
    duckduckgo: 'https://duckduckgo.com/?q=',
    bing: 'https://www.bing.com/search?q=',
    youtube: 'https://www.youtube.com/results?search_query='
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return Object.assign({}, defaults, raw ? JSON.parse(raw) : {});
    } catch (e) { return Object.assign({}, defaults); }
  }

  function hasStoredSettings() {
    try { return !!localStorage.getItem(SETTINGS_KEY); } catch (e) { return false; }
  }

  function persistSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
  }

  // Изменения рассылаются только патчем: получатель сохраняет его у себя
  // и не шлёт обратно, поэтому лавины prefs:changed больше нет.
  function updateSettings(patch) {
    const changed = {};
    Object.keys(patch || {}).forEach((key) => {
      if (patch[key] !== undefined && settings[key] !== patch[key]) {
        settings[key] = patch[key];
        changed[key] = patch[key];
      }
    });
    persistSettings();
    if (Object.keys(changed).length && api.broadcastPrefs) api.broadcastPrefs(changed);
    return changed;
  }

  function mirrorAppearanceToSettings() {
    settings.showStars = appearance.effect === 'stars';
    settings.showClock = appearance.showClock !== false;
    settings.showTiles = appearance.showQuickLinks !== false;
    settings.showSidebar = appearance.showSidebar !== false;
    persistSettings();
  }

  function persistAppearance() {
    try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch (e) {}
    mirrorAppearanceToSettings();
  }

  function setAppearance(patch) {
    appearance = normalizeAppearance(Object.assign({}, appearance, patch || {}));
    persistAppearance();
    if (api.broadcastPrefs) api.broadcastPrefs({ appearance: appearance });
    applyVisuals();
    syncSettings();
  }

  // ── История поиска (общая с адресной строкой) ───────────────────────────
  function loadSearchHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 15) : [];
    } catch (e) { return []; }
  }

  function saveSearchHistory(list) {
    try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list.slice(0, 15))); } catch (e) {}
  }

  function isEasterAddress(value) {
    return /^(?:https?:\/\/)?(?:www\.)?[дd]-мастер\.лес(?:[\/?#].*)?$/i
      .test(String(value || '').replace(/\s+/g, ''));
  }

  function saveSearchQuery(value) {
    const query = String(value || '').trim();
    if (!query) return;
    // Адреса сайтов и пасхалка — не поисковые запросы.
    if (/^(?:https?:\/\/|file:\/\/|skeld:\/\/)/i.test(query) ||
        /^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/i.test(query) ||
        isEasterAddress(query)) return;
    searchHistory = [query]
      .concat(searchHistory.filter((h) => h.toLowerCase() !== query.toLowerCase()))
      .slice(0, 15);
    saveSearchHistory(searchHistory);
  }

  function removeSearchQuery(query) {
    searchHistory = searchHistory.filter((h) => h !== query);
    saveSearchHistory(searchHistory);
  }

  let settings = loadSettings();
  let searchHistory = loadSearchHistory();

  function pad(n) { return String(n).padStart(2, '0'); }

  function updateClock() {
    const now = new Date();
    $('clockTime').textContent = pad(now.getHours()) + ':' + pad(now.getMinutes());
    $('clockDate').textContent = now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  updateClock();
  setInterval(updateClock, 10000);

  function updateNewYear() {
    const now = new Date();
    const target = new Date(now.getFullYear() + 1, 0, 1);
    $('newyearDays').textContent = String(Math.max(0, Math.ceil((target - now) / 86400000)));
  }
  updateNewYear();
  setInterval(updateNewYear, 3600000);

  // ── Звёзды / снег ───────────────────────────────────────────────────────
  function renderStars() {
    const layer = $('starsLayer');
    if (!layer) return;
    layer.textContent = '';
    const effect = appearance.effect || 'none';
    document.body.dataset.effect = effect;
    if (!startVisible || settingsOpen) return;
    const density = Math.max(0, Math.min(100, Number(appearance.bgDensity) || 82)) / 100;
    if (effect === 'stars') {
      const count = Math.round(18 + density * 50);
      for (let i = 0; i < count; i++) {
        const star = document.createElement('div');
        star.className = 'star';
        star.style.left = (Math.random() * 100).toFixed(2) + '%';
        star.style.top = (Math.random() * 70).toFixed(2) + '%';
        star.style.animationDelay = (Math.random() * 4).toFixed(2) + 's';
        star.style.opacity = (0.25 + Math.random() * 0.55).toFixed(2);
        const size = (1.5 + Math.random() * 2.2).toFixed(1);
        star.style.width = size + 'px';
        star.style.height = size + 'px';
        layer.appendChild(star);
      }
    } else if (effect === 'snow') {
      const count = Math.round(16 + density * 44);
      for (let i = 0; i < count; i++) {
        const flake = document.createElement('div');
        flake.className = 'snowflake';
        const size = (2 + Math.random() * 4).toFixed(1);
        flake.style.left = (Math.random() * 100).toFixed(2) + '%';
        flake.style.width = size + 'px';
        flake.style.height = size + 'px';
        flake.style.opacity = (0.25 + Math.random() * 0.55).toFixed(2);
        flake.style.animationDuration = (7 + Math.random() * 10).toFixed(2) + 's';
        flake.style.animationDelay = (Math.random() * 10).toFixed(2) + 's';
        layer.appendChild(flake);
      }
    }
  }

  function notesVisible() {
    return startVisible && !settingsOpen && appearance.showNotesWidget === true;
  }
  function ramVisible() {
    return startVisible && !settingsOpen && appearance.showRamWidget === true;
  }

  function renderNotesWidget() {
    const w = $('notesWidget');
    if (!w) return;
    w.classList.toggle('hidden', !notesVisible());
    const area = $('nwArea');
    const status = $('nwStatus');
    if (!area) return;
    if (!area.dataset.bound) {
      area.dataset.bound = '1';
      try { area.value = localStorage.getItem(NOTES_KEY) || ''; } catch (e) { area.value = ''; }
      let t = null;
      area.addEventListener('input', () => {
        try { localStorage.setItem(NOTES_KEY, area.value); } catch (e) {}
        if (status) status.textContent = 'сохранено';
        clearTimeout(t);
        t = setTimeout(() => { if (status) status.textContent = 'локально'; }, 1200);
      });
    }
  }

  function renderRamWidget() {
    const w = $('ramWidget');
    if (!w) return;
    w.classList.toggle('hidden', !ramVisible());
    const modeLabel = $('ramModeLabel');
    if (modeLabel) modeLabel.textContent = appearance.mode === 'game' ? 'Game' : 'Стандарт';
    if (!ramVisible()) return;
    const val = $('ramSavedValue');
    const bar = $('ramBar');
    const base = appearance.mode === 'game' ? 184 : 42;
    const lite = appearance.lite ? 35 : 0;
    const sleeping = appearance.mode === 'game' ? 85 : 0;
    const total = Math.max(12, base + lite + sleeping + (appearance.showQuickLinks === false ? 8 : 0));
    if (bar) bar.style.width = Math.max(14, Math.min(88, Math.round(total / 3.2))) + '%';
    if (!val) return;
    const current = Number(val.textContent) || 0;
    if (current === total) return;
    const start = current;
    const diff = total - start;
    const steps = 18;
    let i = 0;
    clearInterval(w._ramTimer);
    w._ramTimer = setInterval(() => {
      i++;
      val.textContent = String(Math.round(start + diff * (i / steps)));
      if (i >= steps) { clearInterval(w._ramTimer); val.textContent = String(total); }
    }, 20);
  }

  // ── Применение оформления ───────────────────────────────────────────────
  function applyAppearance() {
    const t = getTheme();
    const root = document.documentElement.style;
    root.setProperty('--accent', t.accent);
    root.setProperty('--accent-2', t.accent2);
    root.setProperty('--sky-1', t.sky1);
    root.setProperty('--sky-2', t.sky2);
    root.setProperty('--hill-1', t.hill1);
    root.setProperty('--hill-2', t.hill2);
    root.setProperty('--hill-3', t.hill3);
    root.setProperty('--orb', t.orb);

    const density = Math.max(20, Math.min(100, Number(appearance.bgDensity) || 82));
    root.setProperty('--overlay-opacity', (density / 100).toFixed(2));
    root.setProperty('--tile-w', Math.max(64, Math.min(112, Number(appearance.tileSize) || 76)) + 'px');

    const hasCustomWall = appearance.wallpaper === 'custom' && !!appearance.customWallpaper;
    document.body.dataset.theme = appearance.theme || 'midnight';
    document.body.dataset.wallpaper = hasCustomWall ? 'custom' : (appearance.wallpaper || 'mountains');
    document.body.dataset.contour = appearance.contour || 'rounded';
    document.body.dataset.contourIntensity = appearance.contourIntensity || 'thin';
    document.body.classList.toggle('custom-wall', hasCustomWall);
    document.body.classList.toggle('search-top', appearance.searchPos === 'top');
    document.body.classList.toggle('no-tile-labels', appearance.showTileLabels === false);
    document.body.classList.toggle('compact-ui', !!appearance.compact);
    document.body.classList.toggle('lite-ui', !!appearance.lite);
    document.body.classList.toggle('no-animations', appearance.animations === false);
    document.body.classList.toggle('corner-widgets', notesVisible() || ramVisible());

    const sky = document.querySelector('.scene-sky');
    if (sky) {
      if (hasCustomWall) {
        const url = String(appearance.customWallpaper).replace(/[\r\n]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        sky.style.backgroundImage = 'linear-gradient(180deg, rgba(9, 9, 11, 0.3), rgba(9, 9, 11, 0.52)), url("' + url + '")';
        sky.style.backgroundSize = 'cover';
        sky.style.backgroundPosition = 'center';
        sky.style.backgroundRepeat = 'no-repeat';
      } else {
        sky.style.backgroundImage = '';
        sky.style.backgroundSize = '';
        sky.style.backgroundPosition = '';
        sky.style.backgroundRepeat = '';
      }
    }

    const clockEl = $('clock');
    if (clockEl) clockEl.classList.toggle('hidden', appearance.showClock === false);
    const tiles = $('tilesRow');
    if (tiles) tiles.classList.toggle('hidden', appearance.showQuickLinks === false);

    renderNotesWidget();
    renderRamWidget();
    renderStars();
  }

  function applyVisuals() {
    document.documentElement.classList.toggle('skeld-site-active', !startVisible);
    $('newtabShell').classList.toggle('hidden', !startVisible || settingsOpen);
    $('settingsShell').style.display = startVisible && settingsOpen ? 'flex' : 'none';
    $('newyearPanel').classList.toggle('hidden', !startVisible || settingsOpen || settings.showNewYear === false);
    const crew = $('crewFloat');
    if (crew) crew.style.display = (!startVisible || settingsOpen || settings.showCrew === false) ? 'none' : 'block';
    if (!startVisible || settingsOpen) closeSearchBar(true);
    applyAppearance();
    renderTiles();
  }

  // ── Плитки быстрых ссылок ───────────────────────────────────────────────
  const BUILTIN_TILES = [
    { label: 'YouTube', url: 'https://www.youtube.com', color: '#fca5a5' },
    { label: 'VK', url: 'https://vk.com', color: '#93c5fd' },
    { label: 'Telegram', url: 'https://web.telegram.org', color: '#67e8f9' },
    { label: 'GitHub', url: 'https://github.com', color: '#e4e4e7' },
    { label: 'Яндекс', url: 'https://ya.ru', color: '#fcd34d' }
  ];
  const TILE_COLORS = ['#c4b5fd', '#86efac', '#f9a8d4', '#fcd34d', '#93c5fd', '#fca5a5', '#67e8f9'];

  function loadTiles() {
    try {
      const raw = localStorage.getItem(TILES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function saveTiles(list) {
    try { localStorage.setItem(TILES_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function loadHiddenTiles() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HIDDEN_TILES_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function saveHiddenTiles(list) {
    try { localStorage.setItem(HIDDEN_TILES_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function normalizeSite(raw) {
    let value = String(raw || '').trim();
    if (!value) return '';
    if (!/^https?:\/\//i.test(value)) value = 'https://' + value;
    try { return new URL(value).toString(); } catch (e) { return ''; }
  }

  function labelFrom(url) {
    try { return new URL(url).hostname.replace(/^www\./, '').slice(0, 30); }
    catch (e) { return String(url).slice(0, 30); }
  }

  function abbr(label) {
    const parts = String(label || '').trim().split(/[\s.\-]+/).filter(Boolean);
    if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
    return String(label || '?').slice(0, 2).toUpperCase();
  }

  function makeTile(item, color, onDelete) {
    const link = document.createElement('a');
    link.className = 'tile';
    link.href = item.url;
    link.style.setProperty('--tile-color', color);
    link.title = item.url;

    const icon = document.createElement('span');
    icon.className = 'tile-icon';
    icon.textContent = abbr(item.label);

    const label = document.createElement('span');
    label.className = 'tile-label';
    label.textContent = item.label;

    link.appendChild(icon);
    link.appendChild(label);
    link.addEventListener('click', (e) => { e.preventDefault(); window.location.href = item.url; });

    // Крестик удаления есть у всех плиток — и встроенных, и добавленных.
    const del = document.createElement('button');
    del.className = 'tile-del';
    del.type = 'button';
    del.title = 'Удалить ссылку с главной';
    del.setAttribute('aria-label', 'Удалить ссылку с главной');
    del.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
    del.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onDelete();
    });
    link.appendChild(del);
    return link;
  }

  function renderTiles() {
    const row = $('tilesRow');
    if (!row) return;
    row.textContent = '';
    const hidden = loadHiddenTiles();
    const builtIn = BUILTIN_TILES.filter((x) => hidden.indexOf(x.url) < 0);

    builtIn.forEach((item) => {
      row.appendChild(makeTile(item, item.color, () => {
        const list = loadHiddenTiles();
        if (list.indexOf(item.url) < 0) list.push(item.url);
        saveHiddenTiles(list);
        renderTiles();
      }));
    });

    loadTiles().forEach((tile, index) => {
      const item = { label: tile.label || labelFrom(tile.url), url: tile.url };
      const color = TILE_COLORS[builtIn.length + index % TILE_COLORS.length] || '#93c5fd';
      row.appendChild(makeTile(item, color, () => {
        const list = loadTiles();
        list.splice(index, 1);
        saveTiles(list);
        renderTiles();
      }));
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'tile tile-add';
    add.id = 'addTileBtn';
    add.title = 'Добавить сайт';
    add.innerHTML =
      '<span class="tile-icon"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg></span>' +
      '<span class="tile-label">Добавить</span>';
    add.addEventListener('click', openModal);
    row.appendChild(add);
  }

  function openModal() {
    $('tileErr').textContent = '';
    $('tileUrl').value = '';
    $('tileLabel').value = '';
    $('modal').classList.remove('hidden');
    setTimeout(() => $('tileUrl').focus(), 30);
  }

  function closeModal() { $('modal').classList.add('hidden'); }

  $('tileCancel').addEventListener('click', closeModal);
  $('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });
  [$('tileUrl'), $('tileLabel')].forEach((input) => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
      if (e.key === 'Enter') $('tileSave').click();
    });
  });
  $('tileSave').addEventListener('click', () => {
    const url = normalizeSite($('tileUrl').value);
    if (!url) { $('tileErr').textContent = 'Введите корректный адрес сайта.'; $('tileUrl').focus(); return; }
    const label = String($('tileLabel').value || '').trim().slice(0, 30) || labelFrom(url);
    const list = loadTiles();
    list.push({ label: label, url: url });
    saveTiles(list);
    renderTiles();
    closeModal();
  });

  // ── Поиск на стартовой ──────────────────────────────────────────────────
  const searchInput = $('searchInput');
  const searchHistoryBox = $('searchHistory');

  function openSearchBar(initial) {
    if (!startVisible || settingsOpen) return;
    document.body.classList.add('search-open');
    if (typeof initial === 'string' && initial) searchInput.value = initial;
    renderSearchHistory();
    searchInput.focus();
  }

  function closeSearchBar(force) {
    if (!force && searchInput.value.trim()) return;
    document.body.classList.remove('search-open');
    hideSearchHistory();
    if (force) searchInput.value = '';
  }

  function doSearch() {
    const query = searchInput.value.trim();
    if (!query) return;
    hideSearchHistory();
    saveSearchQuery(query);
    let url;
    if (/^https?:\/\//i.test(query) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/i.test(query)) {
      url = normalizeSite(query);
    } else {
      const engine = $('engineSelect').value || settings.engine || 'yandex';
      url = (ENGINES[engine] || ENGINES.yandex) + encodeURIComponent(query);
    }
    if (url) window.location.href = url;
  }

  function renderSearchHistory() {
    searchHistoryBox.textContent = '';
    const q = searchInput.value.trim().toLowerCase();
    const list = searchHistory.filter((h) => !q || h.toLowerCase().includes(q)).slice(0, q ? 6 : 8);
    list.forEach((h) => {
      const row = document.createElement('div');
      row.className = 'sh-item';

      const icon = document.createElement('span');
      icon.className = 'sh-icon';
      icon.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg>';

      const text = document.createElement('span');
      text.className = 'sh-text';
      text.textContent = h;

      const del = document.createElement('button');
      del.className = 'sh-del';
      del.type = 'button';
      del.title = 'Удалить из истории поиска';
      del.setAttribute('aria-label', 'Удалить из истории поиска');
      del.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        removeSearchQuery(h);
        renderSearchHistory();
      });

      row.appendChild(icon);
      row.appendChild(text);
      row.appendChild(del);
      row.addEventListener('click', () => {
        searchInput.value = h;
        hideSearchHistory();
        doSearch();
      });
      searchHistoryBox.appendChild(row);
    });
    searchHistoryBox.classList.toggle('hidden', list.length === 0);
  }

  function hideSearchHistory() { searchHistoryBox.classList.add('hidden'); }

  $('openSearch').addEventListener('click', () => openSearchBar(''));
  $('searchGo').addEventListener('click', doSearch);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSearch();
    if (e.key === 'Escape') { searchInput.value = ''; closeSearchBar(true); searchInput.blur(); }
  });
  searchInput.addEventListener('focus', renderSearchHistory);
  searchInput.addEventListener('input', renderSearchHistory);
  searchInput.addEventListener('blur', () => setTimeout(() => {
    hideSearchHistory();
    if (!searchInput.value.trim()) closeSearchBar(false);
  }, 140));
  $('engineSelect').addEventListener('change', () => {
    updateSettings({ engine: $('engineSelect').value });
    syncSettings();
  });

  // Печать на стартовой сразу открывает поиск.
  document.addEventListener('keydown', (e) => {
    if (!startVisible || settingsOpen) return;
    const tag = String((e.target && e.target.tagName) || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/' && !document.body.classList.contains('search-open')) {
      e.preventDefault();
      openSearchBar('');
      return;
    }
    if (e.key.length === 1 && e.key !== ' ' && !document.body.classList.contains('search-open')) {
      e.preventDefault();
      openSearchBar(e.key);
    }
  });

  // ── Настройки стартовой ─────────────────────────────────────────────────
  function showSettings(show) {
    settingsOpen = !!show;
    if (settingsOpen) syncSettings();
    applyVisuals();
  }

  $('openSettings').addEventListener('click', () => showSettings(true));
  $('backToNewtab').addEventListener('click', () => showSettings(false));

  document.querySelectorAll('.settings-nav button[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.settings-nav button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
      const section = $('sec-' + btn.dataset.section);
      if (section) section.classList.add('active');
    });
  });

  function syncSettings() {
    const engine = ENGINES[settings.engine] ? settings.engine : 'yandex';
    $('engineSelect').value = engine;
    $('setSearchEngine').value = engine;
    $('setHomeEngine').value = engine;
    $('setStartup').value = settings.startup || 'newtab';
    $('setHomeUrl').value = settings.homeUrl || 'skeld://newtab';
    const stars = appearance.effect === 'stars';
    $('setSpaceAnim').checked = stars;
    $('setHomeStars').checked = stars;
    $('setShowClock').checked = appearance.showClock !== false;
    $('setShowTiles').checked = appearance.showQuickLinks !== false;
    $('setShowNewYear').checked = settings.showNewYear !== false;
    $('setSidebar').checked = appearance.showSidebar !== false;
    $('setAdblock').checked = settings.adblock !== false;
  }

  function bindSelect(id, key) {
    $(id).addEventListener('change', () => {
      updateSettings({ [key]: $(id).value });
      applyVisuals();
      syncSettings();
    });
  }

  bindSelect('setSearchEngine', 'engine');
  bindSelect('setHomeEngine', 'engine');
  bindSelect('setStartup', 'startup');
  bindSelect('setHomeUrl', 'homeUrl');

  $('setSpaceAnim').addEventListener('change', () => {
    setAppearance({ effect: $('setSpaceAnim').checked ? 'stars' : 'none' });
  });
  $('setHomeStars').addEventListener('change', () => {
    setAppearance({ effect: $('setHomeStars').checked ? 'stars' : 'none' });
  });
  $('setShowClock').addEventListener('change', () => {
    setAppearance({ showClock: $('setShowClock').checked });
  });
  $('setShowTiles').addEventListener('change', () => {
    setAppearance({ showQuickLinks: $('setShowTiles').checked });
  });
  $('setShowNewYear').addEventListener('change', () => {
    updateSettings({ showNewYear: $('setShowNewYear').checked });
    applyVisuals();
    syncSettings();
  });
  $('setSidebar').addEventListener('change', () => {
    setAppearance({ showSidebar: $('setSidebar').checked });
  });

  $('goToTiles').addEventListener('click', () => {
    showSettings(false);
    setTimeout(() => { $('tilesRow').scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 30);
  });

  $('resetTiles').addEventListener('click', () => {
    saveHiddenTiles([]);
    renderTiles();
    $('resetTiles').textContent = 'Готово';
    setTimeout(() => { $('resetTiles').textContent = 'Вернуть стандартные'; }, 1600);
  });

  $('setAdblock').addEventListener('change', () => {
    const on = $('setAdblock').checked;
    updateSettings({ adblock: on });
    if (api.toggleAdblock) api.toggleAdblock(on);
  });

  $('clearData').addEventListener('click', async () => {
    if (!confirm('Очистить кэш, cookies и данные сайтов?')) return;
    $('clearData').disabled = true;
    $('clearData').textContent = 'Очистка...';
    try {
      if (api.clearBrowserData) await api.clearBrowserData();
      localStorage.removeItem(SETTINGS_KEY);
      localStorage.removeItem(APPEARANCE_KEY);
      localStorage.removeItem(TILES_KEY);
      localStorage.removeItem(HIDDEN_TILES_KEY);
      localStorage.removeItem(SEARCH_HISTORY_KEY);
      settings = loadSettings();
      appearance = normalizeAppearance(null);
      searchHistory = [];
      renderTiles();
      applyVisuals();
      syncSettings();
    } catch (e) {}
    $('clearData').disabled = false;
    $('clearData').textContent = 'Готово';
    setTimeout(() => { $('clearData').textContent = 'Очистить данные'; }, 1600);
  });

  if (api.getBlockedCount) api.getBlockedCount().then((n) => { $('blockedCount').textContent = String(n || 0); }).catch(() => {});
  if (api.getDownloadsPath) api.getDownloadsPath().then((p) => { $('downloadsPath').textContent = p || ''; }).catch(() => {});
  $('changeDownloads').addEventListener('click', async () => {
    if (!api.setDownloadsPath) return;
    const res = await api.setDownloadsPath();
    if (res && res.ok && res.path) $('downloadsPath').textContent = res.path;
  });
  if (api.getVersions) {
    api.getVersions().then((v) => {
      $('aboutApp').textContent = 'Skeld Browser';
      $('aboutChrome').textContent = v.chrome || '';
      $('aboutElectron').textContent = v.electron || '';
    }).catch(() => {});
  }

  // ── Синхронизация с браузером ───────────────────────────────────────────
  const LEGACY_PREF_KEYS = ['engine', 'startup', 'homeUrl', 'showNewYear', 'showCrew', 'adblock'];
  let receivedLivePrefs = false;

  function buildPrefsSnapshot() {
    return {
      appearance: appearance,
      engine: ENGINES[settings.engine] ? settings.engine : 'yandex',
      showStars: appearance.effect === 'stars',
      showClock: appearance.showClock !== false,
      showTiles: appearance.showQuickLinks !== false,
      showSidebar: appearance.showSidebar !== false,
      showNewYear: settings.showNewYear !== false,
      showCrew: settings.showCrew === true,
      startup: settings.startup || 'newtab',
      homeUrl: settings.homeUrl || 'skeld://newtab',
      adblock: settings.adblock !== false
    };
  }

  function applyLegacyPrefs(prefs, includeMirrors) {
    const keys = includeMirrors
      ? LEGACY_PREF_KEYS.concat(['showStars', 'showClock', 'showTiles', 'showSidebar'])
      : LEGACY_PREF_KEYS;
    let changed = false;
    keys.forEach((key) => {
      if (prefs[key] !== undefined && settings[key] !== prefs[key]) {
        settings[key] = prefs[key];
        changed = true;
      }
    });
    if (changed) persistSettings();
    return changed;
  }

  function applyAppearancePatch(raw) {
    appearance = normalizeAppearance(Object.assign({}, appearance, raw || {}));
    persistAppearance();
  }

  function legacyAppearancePatch(prefs) {
    const patch = {};
    if (typeof prefs.showClock === 'boolean') patch.showClock = prefs.showClock;
    if (typeof prefs.showTiles === 'boolean') patch.showQuickLinks = prefs.showTiles;
    if (typeof prefs.showSidebar === 'boolean') patch.showSidebar = prefs.showSidebar;
    if (typeof prefs.showStars === 'boolean') {
      if (prefs.showStars) patch.effect = 'stars';
      else if (appearance.effect === 'stars') patch.effect = 'none';
    }
    return patch;
  }

  function handlePrefs(prefs) {
    if (!prefs || typeof prefs !== 'object') return;
    receivedLivePrefs = true;
    const hasAppearance = !!(prefs.appearance && typeof prefs.appearance === 'object');
    applyLegacyPrefs(prefs, !hasAppearance);
    if (hasAppearance) {
      applyAppearancePatch(prefs.appearance);
    } else if (prefs.showStars !== undefined || prefs.showClock !== undefined ||
               prefs.showTiles !== undefined || prefs.showSidebar !== undefined) {
      applyAppearancePatch(legacyAppearancePatch(prefs));
    }
    applyVisuals();
    syncSettings();
  }

  function applyStartupSnapshot(snap) {
    if (!snap || typeof snap !== 'object' || receivedLivePrefs) return;
    const hadStored = hasStoredSettings();
    const hasAppearance = !!(snap.appearance && typeof snap.appearance === 'object');
    if (hasAppearance) applyAppearancePatch(snap.appearance);
    if (hadStored) {
      // В хранилище вкладок уже есть настройки — отдаём их оболочке,
      // чтобы обе стороны сошлись на одном состоянии (важно при обновлении с 2.3.1).
      if (api.broadcastPrefs) api.broadcastPrefs(buildPrefsSnapshot());
    } else if (applyLegacyPrefs(snap, false)) {
      persistAppearance();
    }
    if (api.toggleAdblock) api.toggleAdblock(settings.adblock !== false);
    applyVisuals();
    syncSettings();
  }

  if (api.onPrefsChanged) api.onPrefsChanged(handlePrefs);
  else if (api.on) api.on('prefs:changed', handlePrefs);

  if (api.on) {
    api.on('prefs:reset', () => {
      receivedLivePrefs = true;
      settings = loadSettings();
      appearance = normalizeAppearance(null);
      searchHistory = [];
      renderTiles();
      applyVisuals();
      syncSettings();
    });
    api.on('skeld:page-state', (state) => {
      const next = !state || state.showStart !== false;
      if (next === startVisible) return;
      startVisible = next;
      applyVisuals();
    });
  }

  applyVisuals();
  syncSettings();
  if (api.toggleAdblock) api.toggleAdblock(settings.adblock !== false);
  if (api.getPrefs) {
    api.getPrefs().then((snap) => { if (snap) applyStartupSnapshot(snap); }).catch(() => {});
  }
})();
