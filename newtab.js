(function () {
  'use strict';

  const api = window.crewmateAPI || window.skeldAPI || {};
  const $ = (id) => document.getElementById(id);
  const SETTINGS_KEY = 'skeld_settings_v1';
  const TILES_KEY = 'skeld_quick_tiles_v1';
  const HIDDEN_TILES_KEY = 'skeld_hidden_tiles_v1';
  const SEARCH_HISTORY_KEY = 'skeld_search_history_v1';

  const defaults = {
    engine: 'yandex',
    accent: 'indigo',
    showStars: true,
    showCrew: true,
    showSidebar: true,
    showClock: true,
    showTiles: true,
    showNewYear: true,
    startup: 'newtab',
    homeUrl: 'skeld://newtab',
    adblock: true
  };

  const APPEARANCE_KEY = 'skeld_appearance_v1';
  const APPEARANCE_DEFAULTS = {
    mode: 'normal',
    theme: 'midnight',
    customColor1: '#7c6cff',
    customColor2: '#4aa8ff',
    wallpaper: 'mountains',
    customWallpaper: '',
    customWallpaperName: '',
    effect: 'none',
    contour: 'cut',
    contourIntensity: 'thin',
    showClock: true,
    showQuickLinks: true,
    showNotesWidget: false,
    showRamWidget: false,
    greeting: true,
    bgDensity: 60,
    tileSize: 56,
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
    midnight: { accent: '#7c6cff', accent2: '#4aa8ff', bg: '#0f1117', panel: '#161a24' },
    sunset:   { accent: '#ff8a5b', accent2: '#ff5f7a', bg: '#171018', panel: '#241824' },
    forest:   { accent: '#5ce6a8', accent2: '#3ecf8e', bg: '#0d1513', panel: '#162220' },
    ocean:    { accent: '#4aa8ff', accent2: '#5ce6ff', bg: '#0c141c', panel: '#15222e' },
    sakura:   { accent: '#f08ab0', accent2: '#ffb7d0', bg: '#181015', panel: '#261a22' },
    lighthouse:{accent: '#f7c86a', accent2: '#7cc8ff', bg: '#11141b', panel: '#1a1f2a' },
    glow:     { accent: '#a07cff', accent2: '#5ce6ff', bg: '#100f1a', panel: '#1a1830' }
  };
  const WALLPAPERS = {
    mountains: 'radial-gradient(ellipse at 50% 0%, #202d5a 0%, #0f1320 55%, #090b10 100%)',
    space: 'radial-gradient(ellipse at 30% 30%, #2a1855 0%, #100d22 45%, #070812 100%)',
    forestSunset: 'linear-gradient(180deg, #7a3a2a 0%, #c86a3a 35%, #2a1a14 70%, #120e0c 100%)',
    aurora: 'radial-gradient(ellipse 80% 40% at 50% 25%, rgba(78,242,176,0.16), transparent 70%), radial-gradient(ellipse 60% 35% at 60% 35%, rgba(90,200,255,0.12), transparent 70%), linear-gradient(180deg, #071a1e 0%, #0a1a22 45%, #050c12 100%)',
    minimal: 'linear-gradient(145deg, #1b1e26 0%, #0d0f14 100%)'
  };

  function loadAppearance() {
    try {
      const raw = localStorage.getItem(APPEARANCE_KEY);
      return Object.assign({}, APPEARANCE_DEFAULTS, raw ? JSON.parse(raw) : {});
    } catch (e) { return Object.assign({}, APPEARANCE_DEFAULTS); }
  }
  function saveAppearance(next) {
    try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(next)); } catch (e) {}
    if (api.broadcastPrefs) api.broadcastPrefs({ appearance: next });
  }
  let appearance = loadAppearance();

  const ENGINES = {
    yandex: 'https://yandex.ru/search/?text=',
    google: 'https://www.google.com/search?q=',
    duckduckgo: 'https://duckduckgo.com/?q=',
    bing: 'https://www.bing.com/search?q=',
    youtube: 'https://www.youtube.com/results?search_query='
  };

  const ACCENTS = {
    indigo: '#7c6cff',
    cyan: '#4aa8ff',
    red: '#ff6470',
    green: '#5ce6a8'
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return Object.assign({}, defaults, raw ? JSON.parse(raw) : {});
    } catch (e) { return Object.assign({}, defaults); }
  }

  function saveSettings(next) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch (e) {}
    if (api.broadcastPrefs) api.broadcastPrefs(next);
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
  let settingsOpen = false;
  let startVisible = window.__skeldStartVisible !== false;

  function getThemeAccent() {
    if (appearance.theme === 'custom') return appearance.customColor1 || '#7c6cff';
    return (THEMES[appearance.theme] && THEMES[appearance.theme].accent) || ACCENTS[settings.accent] || ACCENTS.indigo;
  }
  function getThemeAccent2() {
    if (appearance.theme === 'custom') return appearance.customColor2 || '#4aa8ff';
    return (THEMES[appearance.theme] && THEMES[appearance.theme].accent2) || '#4aa8ff';
  }

  function applyAccent() {
    const accent = getThemeAccent();
    const accent2 = getThemeAccent2();
    document.documentElement.style.setProperty('--accent', accent);
    document.documentElement.style.setProperty('--accent-2', accent2);
    document.querySelectorAll('.swatch').forEach((s) => {
      s.classList.toggle('active', s.dataset.accent === settings.accent);
    });
    $('searchGo').style.background = accent;
  }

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
    const target = new Date(now.getFullYear() + (now >= new Date(now.getFullYear(), 0, 1) ? 1 : 0), 0, 1);
    $('newyearDays').textContent = String(Math.max(0, Math.ceil((target - now) / 86400000)));
  }
  updateNewYear();
  setInterval(updateNewYear, 3600000);

  function renderStars() {
    const layer = $('starsLayer');
    layer.innerHTML = '';
    const effect = appearance.effect || (settings.showStars !== false ? 'stars' : 'none');
    const enabled = startVisible && effect !== 'none' && appearance.showStars !== false;
    layer.style.display = enabled ? 'block' : 'none';
    layer.className = 'stars effect-' + effect;
    if (!enabled) return;
    const density = Math.max(0, Math.min(100, Number(appearance.bgDensity ?? 60))) / 100;
    if (effect === 'stars') {
      const count = Math.round(18 + density * 50);
      for (let i = 0; i < count; i++) {
        const star = document.createElement('div');
        star.className = 'star';
        star.style.left = (Math.random() * 100).toFixed(2) + '%';
        star.style.top = (Math.random() * 100).toFixed(2) + '%';
        star.style.animationDelay = (Math.random() * 4).toFixed(2) + 's';
        star.style.opacity = (0.15 + Math.random() * 0.55).toFixed(2);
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

  function renderNotesWidget() {
    const w = $('notesWidget');
    if (!w) return;
    const show = startVisible && !settingsOpen && appearance.showNotesWidget === true;
    w.classList.toggle('hidden', !show);
    if (!show) return;
    const area = $('nwArea');
    const status = $('nwStatus');
    if (area && !area.dataset.bound) {
      area.dataset.bound = '1';
      const KEY = 'skeld_notes_v2';
      try { area.value = localStorage.getItem(KEY) || ''; } catch (e) { area.value = ''; }
      let t = null;
      area.addEventListener('input', () => {
        try { localStorage.setItem(KEY, area.value); } catch (e) {}
        if (status) status.textContent = 'сохранено';
        clearTimeout(t);
        t = setTimeout(() => { if (status) status.textContent = 'локально'; }, 1200);
      });
    } else if (area && !area.value) {
      // ensure loaded
      try { const v = localStorage.getItem('skeld_notes_v2'); if (v && !area.value) area.value = v; } catch(e) {}
    }
  }

  function renderRamWidget() {
    const w = $('ramWidget');
    if (!w) return;
    const show = startVisible && !settingsOpen && appearance.showRamWidget === true;
    w.classList.toggle('hidden', !show);
    if (!show) return;
    const val = $('ramSavedValue');
    // Estimate: base saved from game-mode sleeping + small baseline from lite/blocked features
    const base = appearance.mode === 'game' ? 180 : 40;
    const lite = appearance.lite ? 35 : 0;
    const effects = (appearance.effect && appearance.effect !== 'none') ? -10 : 15;
    const total = Math.max(12, base + lite + effects + (appearance.showQuickLinks === false ? 8 : 0) + (appearance.showNotesWidget === false ? 5 : 0));
    // Animate count up lightly
    const target = total;
    if (val) {
      const current = Number(val.textContent) || 0;
      if (current === target) return;
      const start = current;
      const diff = target - start;
      const steps = 18;
      let i = 0;
      clearInterval(w._ramTimer);
      w._ramTimer = setInterval(() => {
        i++;
        val.textContent = String(Math.round(start + diff * (i / steps)));
        if (i >= steps) { clearInterval(w._ramTimer); val.textContent = String(target); }
      }, 20);
    }
  }

  function applyAppearance() {
    const accent = getThemeAccent();
    const accent2 = getThemeAccent2();
    const t = (appearance.theme === 'custom')
      ? { bg: '#0f1117', panel: '#161a24' }
      : (THEMES[appearance.theme] || THEMES.midnight);
    const root = document.documentElement.style;
    root.setProperty('--accent', accent);
    root.setProperty('--accent-2', accent2);
    root.setProperty('--bg', t.bg || '#0f1117');
    root.setProperty('--panel', t.panel || '#161a24');

    // wallpaper
    const bgEl = document.querySelector('.bg');
    if (bgEl) {
      if (appearance.wallpaper === 'custom' && appearance.customWallpaper) {
        bgEl.style.background = `linear-gradient(rgba(0,0,0,0.32), rgba(0,0,0,0.42)), url("${appearance.customWallpaper}") center / cover no-repeat`;
      } else {
        const w = WALLPAPERS[appearance.wallpaper] || WALLPAPERS.mountains;
        bgEl.style.background = w;
      }
      // density dims the overlay
      const density = Math.max(0, Math.min(100, Number(appearance.bgDensity ?? 60)));
      bgEl.style.filter = `saturate(${0.7 + density/200}) brightness(${0.75 + density/400})`;
    }

    // contour shape on search and tiles
    document.body.dataset.contour = appearance.contour || 'cut';
    document.body.dataset.contourIntensity = appearance.contourIntensity || 'thin';

    // font
    const brand = document.querySelector('.brand');
    if (brand) {
      const fontMap = {
        system: "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif",
        inter: "'Inter', 'Segoe UI', Arial, sans-serif",
        manrope: "'Manrope', 'Segoe UI', Arial, sans-serif",
        mono: "'JetBrains Mono', Consolas, 'Courier New', monospace"
      };
      brand.style.fontFamily = fontMap[appearance.font] || fontMap.system;
    }

    // search position
    const content = document.querySelector('.content');
    if (content) {
      content.classList.toggle('search-top', appearance.searchPos === 'top');
    }

    // logo visibility
    const brandEl = document.querySelector('.brand');
    if (brandEl) brandEl.style.display = appearance.showLogo === false ? 'none' : '';

    // tile labels
    document.querySelectorAll('.tile-label').forEach((el) => { el.style.display = appearance.showTileLabels === false ? 'none' : ''; });

    // tile size
    const size = Math.max(40, Math.min(80, Number(appearance.tileSize || 56)));
    document.documentElement.style.setProperty('--tile-icon-size', size + 'px');

    // compact
    document.body.classList.toggle('compact-ui', !!appearance.compact);
    document.body.classList.toggle('lite-ui', !!appearance.lite);
    document.body.classList.toggle('no-animations', appearance.animations === false);

    // widgets
    const clock = $('clock');
    if (clock) clock.classList.toggle('hidden', !startVisible || appearance.showClock === false);
    const tiles = $('tilesRow');
    if (tiles) tiles.classList.toggle('hidden', !startVisible || appearance.showQuickLinks === false);

    renderNotesWidget();
    renderRamWidget();
    applyAccent();
  }

  function applyVisuals() {
    document.documentElement.classList.toggle('skeld-site-active', !startVisible);
    $('newtabShell').classList.toggle('hidden', !startVisible || settingsOpen);
    $('settingsShell').style.display = startVisible && settingsOpen ? 'flex' : 'none';
    $('newyearPanel').classList.toggle('hidden', !startVisible || settings.showNewYear === false);
    renderStars();
    $('crewFloat').style.display = (!startVisible || settings.showCrew === false) ? 'none' : 'block';
    applyAppearance();
    renderTiles();
  }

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

  function renderTiles() {
    const row = $('tilesRow');
    row.innerHTML = '';
    const hidden = loadHiddenTiles();
        const builtIn = [
      { label: 'YouTube', url: 'https://www.youtube.com' },
      { label: 'VK', url: 'https://vk.com' },
      { label: 'Telegram', url: 'https://web.telegram.org' },
      { label: 'GitHub', url: 'https://github.com' },
      { label: 'Яндекс', url: 'https://ya.ru' }
    ].filter((x) => hidden.indexOf(x.url) < 0);

    const items = builtIn.map((x) => Object.assign({ builtinUrl: x.url }, x));
    loadTiles().forEach((tile, index) => {
      items.push({
        label: tile.label || labelFrom(tile.url),
        url: tile.url,
        customIndex: index
      });
    });

    items.forEach((item) => {
      const link = document.createElement('a');
      link.className = 'tile';
      link.href = item.url;
      link.innerHTML =
        '<div class="tile-icon">' + abbr(item.label) + '</div>' +
        '<div class="tile-label"' + (appearance.showTileLabels === false ? ' style="display:none"' : '') + '>' + item.label + '</div>';
      link.addEventListener('click', (e) => { e.preventDefault(); window.location.href = item.url; });

      // Крестик удаления есть у всех плиток — и встроенных, и добавленных.
      const del = document.createElement('button');
      del.className = 'tile-del';
      del.type = 'button';
      del.title = 'Удалить ссылку с главной';
      del.textContent = '\u00D7';
      del.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (item.builtinUrl) {
          const list = loadHiddenTiles();
          if (list.indexOf(item.builtinUrl) < 0) list.push(item.builtinUrl);
          saveHiddenTiles(list);
        } else {
          const list = loadTiles();
          list.splice(item.customIndex, 1);
          saveTiles(list);
        }
        renderTiles();
      });
      link.appendChild(del);
      row.appendChild(link);
    });

    const add = document.createElement('div');
    add.className = 'tile tile-add';
    add.id = 'addTileBtn';
    add.title = 'Добавить сайт';
    add.innerHTML = '<div class="tile-icon">+</div><div class="tile-label">Добавить</div>';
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

  function doSearch() {
    const query = $('searchInput').value.trim();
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
    const box = $('searchHistory');
    box.innerHTML = '';
    const q = $('searchInput').value.trim().toLowerCase();
    const list = searchHistory.filter((h) => !q || h.toLowerCase().includes(q)).slice(0, q ? 6 : 8);
    list.forEach((h) => {
      const row = document.createElement('div');
      row.className = 'sh-item';

      const icon = document.createElement('span');
      icon.className = 'sh-icon';
      icon.textContent = '\uD83D\uDD52'; // 🕒

      const text = document.createElement('span');
      text.className = 'sh-text';
      text.textContent = h;

      const del = document.createElement('button');
      del.className = 'sh-del';
      del.type = 'button';
      del.title = 'Удалить из истории поиска';
      del.textContent = '\u00D7';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        removeSearchQuery(h);
        renderSearchHistory();
      });

      row.appendChild(icon);
      row.appendChild(text);
      row.appendChild(del);
      row.addEventListener('click', () => {
        $('searchInput').value = h;
        hideSearchHistory();
        doSearch();
      });
      box.appendChild(row);
    });
    box.classList.toggle('hidden', list.length === 0);
  }

  function hideSearchHistory() { $('searchHistory').classList.add('hidden'); }

  $('searchGo').addEventListener('click', doSearch);
  $('searchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSearch();
    if (e.key === 'Escape') hideSearchHistory();
  });
  $('searchInput').addEventListener('focus', renderSearchHistory);
  $('searchInput').addEventListener('input', renderSearchHistory);
  $('searchInput').addEventListener('blur', () => setTimeout(hideSearchHistory, 140));
  $('engineSelect').addEventListener('change', () => {
    settings.engine = $('engineSelect').value;
    saveSettings(settings);
    syncSettings();
  });

  // ── Настройки ───────────────────────────────────────────────────────────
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
    $('setSpaceAnim').checked = settings.showStars !== false;
    $('setHomeStars').checked = settings.showStars !== false;
    $('setShowClock').checked = settings.showClock !== false;
    $('setShowTiles').checked = settings.showTiles !== false;
    $('setShowNewYear').checked = settings.showNewYear !== false;
    $('setSidebar').checked = settings.showSidebar !== false;
    $('setAdblock').checked = settings.adblock !== false;
    applyAccent();
  }

  document.querySelectorAll('.swatch').forEach((swatch) => {
    swatch.addEventListener('click', () => {
      settings.accent = swatch.dataset.accent;
      saveSettings(settings);
      applyAccent();
    });
  });

  function bindSelect(id, key) {
    $(id).addEventListener('change', () => {
      settings[key] = $(id).value;
      saveSettings(settings);
      applyVisuals();
      syncSettings();
    });
  }
  function bindToggle(id, key) {
    $(id).addEventListener('change', () => {
      settings[key] = $(id).checked;
      saveSettings(settings);
      applyVisuals();
      syncSettings();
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
    settings.adblock = $('setAdblock').checked;
    saveSettings(settings);
    if (api.toggleAdblock) api.toggleAdblock(settings.adblock);
  });

  $('clearData').addEventListener('click', async () => {
    if (!confirm('Очистить кэш, cookies и данные сайтов?')) return;
    $('clearData').disabled = true;
    $('clearData').textContent = 'Очистка...';
    try {
      if (api.clearBrowserData) await api.clearBrowserData();
      localStorage.removeItem(SETTINGS_KEY);
      localStorage.removeItem(TILES_KEY);
      localStorage.removeItem(HIDDEN_TILES_KEY);
      localStorage.removeItem(SEARCH_HISTORY_KEY);
      searchHistory = [];
      renderTiles();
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

    // Синхронизация (если настройки меняются в браузере)
  if (api.onPrefsChanged) {
    api.onPrefsChanged((prefs) => {
      if (!prefs) return;
      if (prefs.appearance) {
        appearance = Object.assign({}, appearance, prefs.appearance);
        applyVisuals();
        renderTiles();
      }
      const keys = ['engine','accent','showStars','showCrew','showSidebar','showClock','showTiles','showNewYear','startup','homeUrl','adblock'];
      let changed = false;
      keys.forEach((k) => { if (prefs[k] !== undefined) { settings[k] = prefs[k]; changed = true; } });
      if (changed) { applyVisuals(); syncSettings(); }
    });
  }

  if (api.on) {
    api.on('skeld:page-state', (state) => {
      const next = !state || state.showStart !== false;
      if (next === startVisible) return;
      startVisible = next;
      applyVisuals();
    });
  }

  applyVisuals();
  syncSettings();
  renderTiles();
})();
