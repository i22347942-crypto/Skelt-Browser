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

  function applyAccent() {
    document.documentElement.style.setProperty('--accent', ACCENTS[settings.accent] || ACCENTS.indigo);
    document.querySelectorAll('.swatch').forEach((s) => {
      s.classList.toggle('active', s.dataset.accent === settings.accent);
    });
    $('searchGo').style.background = ACCENTS[settings.accent] || ACCENTS.indigo;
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
    const enabled = startVisible && settings.showStars !== false;
    layer.style.display = enabled ? 'block' : 'none';
    if (!enabled) return;
    for (let i = 0; i < 42; i++) {
      const star = document.createElement('div');
      star.className = 'star';
      star.style.left = (Math.random() * 100).toFixed(2) + '%';
      star.style.top = (Math.random() * 100).toFixed(2) + '%';
      star.style.animationDelay = (Math.random() * 4).toFixed(2) + 's';
      star.style.opacity = (0.2 + Math.random() * 0.5).toFixed(2);
      layer.appendChild(star);
    }
  }

  function applyVisuals() {
    document.documentElement.classList.toggle('skeld-site-active', !startVisible);
    $('newtabShell').classList.toggle('hidden', !startVisible || settingsOpen);
    $('settingsShell').style.display = startVisible && settingsOpen ? 'flex' : 'none';
    $('clock').classList.toggle('hidden', !startVisible || settings.showClock === false);
    $('tilesRow').classList.toggle('hidden', !startVisible || settings.showTiles === false);
    $('newyearPanel').classList.toggle('hidden', !startVisible || settings.showNewYear === false);
    renderStars();
    $('crewFloat').style.display = (!startVisible || settings.showCrew === false) ? 'none' : 'block';
    applyAccent();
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
        '<div class="tile-label">' + item.label + '</div>';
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

  if (api.onPrefsChanged) {
    api.onPrefsChanged((prefs) => {
      if (!prefs) return;
      settings = Object.assign({}, settings, prefs);
      applyVisuals();
      syncSettings();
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
