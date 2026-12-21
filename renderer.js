(function () {
  'use strict';

  const api = window.skeldAPI || window.crewmateAPI || {};
  const $ = (id) => document.getElementById(id);

  const appShell = $('appShell');
  const tabsList = $('tabsList');
  const views = $('views');
  const addressBar = $('addressBar');
  const suggestions = $('suggestions');
  const sidebar = $('sidebar');
  const sidePanel = $('sidePanel');
  const menuPopover = $('menuPopover');
  const downloadsPopover = $('downloadsPopover');
  const downloadsList = $('downloadsList');
  const downloadsEmpty = $('downloadsEmpty');
  const downloadBadge = $('downloadBadge');
  const template = $('webviewTemplate');

  const SETTINGS_KEY = 'skeld_settings_v1';
  const BOOKMARKS_KEY = 'skeld_bookmarks_v2';
  const HISTORY_KEY = 'skeld_history_v2';
  const NOTES_KEY = 'skeld_notes_v2';
  const SEARCH_HISTORY_KEY = 'skeld_search_history_v1';
  const ENGINES = {
    yandex: { label: 'Яндекс', url: 'https://yandex.ru/search/?text=' },
    google: { label: 'Google', url: 'https://www.google.com/search?q=' },
    duckduckgo: { label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
    bing: { label: 'Bing', url: 'https://www.bing.com/search?q=' },
    youtube: { label: 'YouTube', url: 'https://www.youtube.com/results?search_query=' }
  };

  const newTabUrl = new URL('newtab.html', location.href).href;
  const settingsUrl = new URL('settings.html', location.href).href;
  const easterUrl = new URL('d-master.html', location.href).href;
  const sitePreload = new URL('site-preload.js', location.href).href;
  const chromeUA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

  let tabs = [];
  let activeTabId = null;
  let counter = 0;
  let engine = 'yandex';
  let bookmarks = loadJSON(BOOKMARKS_KEY, []);
  let history = loadJSON(HISTORY_KEY, []);
  let searchHistory = loadJSON(SEARCH_HISTORY_KEY, []);
  let sugItems = [];
  let sugIndex = -1;
  let downloadItems = [];

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : fallback;
      return Array.isArray(fallback) ? (Array.isArray(parsed) ? parsed : fallback) : (parsed || fallback);
    } catch (e) { return fallback; }
  }

  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function readSettings() {
    try {
      return Object.assign({ engine: 'yandex', showSidebar: true }, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
    } catch (e) { return { engine: 'yandex', showSidebar: true }; }
  }

  function persistSettings(next) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch (e) {}
  }

  // Устаревшие ключи skeld_settings_v1 остаются зеркалом оформления
  // для совместимости, но источник истины — skeld_appearance_v1.
  function mirrorAppearanceToSettings(a) {
    const next = Object.assign(readSettings(), {
      showStars: a.effect === 'stars',
      showClock: a.showClock !== false,
      showTiles: a.showQuickLinks !== false,
      showSidebar: a.showSidebar !== false
    });
    persistSettings(next);
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isEasterHost(value) {
    const compact = String(value || '').replace(/\s+/g, '');
    return /^(?:https?:\/\/)?(?:www\.)?[дd]-мастер\.лес(?:[/?#].*)?$/i.test(compact);
  }

  function isEasterPage(url) {
    return /d-master\.html/i.test(String(url || ''));
  }

  function isInternal(url) {
    return String(url || '') === newTabUrl || String(url || '') === settingsUrl ||
      /newtab\.html/i.test(String(url || '')) || /settings\.html/i.test(String(url || '')) ||
      isEasterPage(url);
  }

  function isNewTabPage(url) {
    return /newtab\.html/i.test(String(url || '')) || /^skeld:\/\/newtab/i.test(String(url || ''));
  }

  // Стартовую страницу и звёзды показываем только в активной вкладке skeld://newtab.
  function sendPageState(tab) {
    if (!tab || !tab.webview) return;
    const active = tab.id === activeTabId;
    try {
      tab.webview.send('skeld:page-state', { active, showStart: active && isNewTabPage(tab.url) });
    } catch (e) {}
  }

  function syncPageState() {
    const active = activeTab();
    const showStart = !!active && isNewTabPage(active.url);
    document.documentElement.classList.toggle('skeld-site-active', !!active && !showStart);
    appShell.classList.toggle('site-active', !!active && !showStart);
    tabs.forEach(sendPageState);
  }

  function displayUrl(url) {
    if (!url) return 'skeld://newtab';
    if (/newtab\.html/i.test(String(url))) return 'skeld://newtab';
    if (/settings\.html/i.test(String(url))) return 'skeld://settings';
    if (isEasterPage(url)) return 'www.д-мастер.лес';
    return String(url);
  }

  function searchUrl(query) {
    return (ENGINES[engine] || ENGINES.yandex).url + encodeURIComponent(query);
  }

  function normalizeInput(raw) {
    const value = String(raw || '').trim();
    if (!value) return newTabUrl;
    if (/^skeld:\/\/settings/i.test(value)) return settingsUrl;
    if (/^skeld:\/\//i.test(value)) return newTabUrl;
    if (isEasterHost(value)) return easterUrl;
    if (/^https?:\/\//i.test(value) || /^file:\/\//i.test(value)) return value;
    if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/i.test(value)) return 'https://' + value;
    return searchUrl(value);
  }

  function updateEngineUI() {
    $('enginePill').textContent = 'Поиск: ' + ENGINES[engine].label;
    const addrEngine = $('addrEngine');
    if (addrEngine) addrEngine.textContent = ENGINES[engine].label;
  }

  function applyEngine() {
    const s = readSettings();
    engine = ENGINES[s.engine] ? s.engine : 'yandex';
    updateEngineUI();
  }

  // ── Вкладки ─────────────────────────────────────────────────────────────

  // === Оформление / Appearance ===
  const APPEARANCE_KEY = 'skeld_appearance_v1';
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

  const APPEARANCE_MIGRATION = {
    themes: { sunset: 'twilight', ocean: 'lagoon', glow: 'aurora' },
    wallpapers: { space: 'stars', forestSunset: 'mountains', aurora: 'fog', minimal: 'fog' },
    contours: { soft: 'rounded', facet: 'edge' }
  };

  const CONTOURS = ['rounded', 'cut', 'square', 'capsule', 'blade', 'leaf', 'arch', 'ticket', 'chip', 'orbit', 'shield', 'edge'];

  function normalizeAppearance(raw) {
    const a = Object.assign({}, APPEARANCE_DEFAULTS, raw || {});
    if (APPEARANCE_MIGRATION.themes[a.theme]) a.theme = APPEARANCE_MIGRATION.themes[a.theme];
    if (a.theme !== 'custom' && !THEMES[a.theme]) a.theme = 'midnight';
    if (APPEARANCE_MIGRATION.wallpapers[a.wallpaper]) a.wallpaper = APPEARANCE_MIGRATION.wallpapers[a.wallpaper];
    if (['mountains', 'stars', 'fog', 'custom'].indexOf(a.wallpaper) < 0) a.wallpaper = 'mountains';
    if (a.wallpaper === 'custom' && !a.customWallpaper) a.wallpaper = 'mountains';
    if (APPEARANCE_MIGRATION.contours[a.contour]) a.contour = APPEARANCE_MIGRATION.contours[a.contour];
    if (CONTOURS.indexOf(a.contour) < 0) a.contour = 'rounded';
    if (['none', 'thin', 'neon'].indexOf(a.contourIntensity) < 0) a.contourIntensity = 'thin';
    if (['none', 'stars', 'snow'].indexOf(a.effect) < 0) a.effect = 'none';
    const density = Number(a.bgDensity);
    a.bgDensity = Number.isFinite(density) ? Math.max(20, Math.min(100, Math.round(density))) : 82;
    const tile = Number(a.tileSize);
    a.tileSize = Number.isFinite(tile) && tile >= 64 ? Math.max(64, Math.min(112, Math.round(tile))) : 76;
    if (a.customColor1 && !/^#[0-9a-f]{6}$/i.test(a.customColor1)) a.customColor1 = '#3b82f6';
    if (a.customColor2 && !/^#[0-9a-f]{6}$/i.test(a.customColor2)) a.customColor2 = '#60a5fa';
    return a;
  }

  function loadAppearance() {
    try {
      const raw = localStorage.getItem(APPEARANCE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return normalizeAppearance(parsed);
    } catch (e) { return normalizeAppearance(null); }
  }

  let appearance = loadAppearance();

  // Совместимость с 2.3.1: переключатели часов, плиток и сайдбара хранились
  // только в skeld_settings_v1 и не попадали в оформление.
  (function migrateLegacyToggles() {
    const stored = readSettings();
    if (stored.showClock === false) appearance.showClock = false;
    if (stored.showTiles === false) appearance.showQuickLinks = false;
    if (stored.showSidebar === false) appearance.showSidebar = false;
    appearance = normalizeAppearance(appearance);
    try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch (e) {}
    mirrorAppearanceToSettings(appearance);
  })();

  function saveAppearance() {
    try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch (e) {}
    mirrorAppearanceToSettings(appearance);
    if (api.broadcastPrefs) api.broadcastPrefs({ appearance: appearance });
  }

  function getActiveTheme() {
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

  function hexToRgba(hex, alpha) {
    const m = String(hex || '').trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
    if (!m) return 'rgba(96, 165, 250, ' + alpha + ')';
    return 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + alpha + ')';
  }

  function applyAppearance() {
    const t = getActiveTheme();
    const root = document.documentElement.style;
    root.setProperty('--accent', t.accent);
    root.setProperty('--accent-2', t.accent2);
    root.setProperty('--accent-soft', hexToRgba(t.accent, 0.14));
    root.setProperty('--accent-line', hexToRgba(t.accent, 0.55));
    root.setProperty('--sky-1', t.sky1);
    root.setProperty('--sky-2', t.sky2);
    root.setProperty('--hill-1', t.hill1);
    root.setProperty('--hill-2', t.hill2);
    root.setProperty('--hill-3', t.hill3);
    root.setProperty('--orb', t.orb);
    root.setProperty('--overlay-opacity', (Math.max(20, Math.min(100, Number(appearance.bgDensity) || 82)) / 100).toFixed(2));

    appShell.classList.toggle('game-mode', appearance.mode === 'game');
    appShell.classList.toggle('lite-ui', !!appearance.lite);
    appShell.classList.toggle('compact-ui', !!appearance.compact);
    appShell.classList.toggle('no-animations', appearance.animations === false);
    appShell.classList.toggle('no-brand', appearance.showLogo === false);
    appShell.dataset.contour = appearance.contour || 'rounded';
    appShell.dataset.contourIntensity = appearance.contourIntensity || 'thin';

    // Sidebar visibility (источник истины — оформление)
    sidebar.classList.toggle('hidden', appearance.showSidebar === false);

    // Game mode tab sleeping
    applyTabSleeping();

    syncAppearanceUI();
  }

  function applyTabSleeping() {
    const game = appearance.mode === 'game';
    let sleepingCount = 0;
    tabs.forEach((tab) => {
      const isActive = tab.id === activeTabId;
      tab.sleeping = game && !isActive;
      if (tab.sleeping) sleepingCount++;
      if (tab.contentsId && api.setTabSleeping) {
        api.setTabSleeping(tab.contentsId, !!tab.sleeping);
      }
    });
    const base = game ? 120 : 24;
    const perTab = game ? 85 : 18;
    const lite = appearance.lite ? 35 : 0;
    const effects = (appearance.effect && appearance.effect !== 'none') ? 0 : 12;
    const saved = Math.max(10, base + lite + effects + sleepingCount * perTab);
    try { localStorage.setItem('skeld_ram_saved_v1', String(saved)); } catch (e) {}
  }

  function setAppearance(patch) {
    appearance = Object.assign({}, appearance, patch || {});
    saveAppearance();
    applyAppearance();
  }

  function resetAppearance() {
    appearance = Object.assign({}, APPEARANCE_DEFAULTS);
    saveAppearance();
    applyAppearance();
  }

  function syncAppearanceUI() {
    const qa = (sel) => Array.from(document.querySelectorAll(sel));

    qa('.ap-segment-btn[data-mode]').forEach((b) => {
      const on = b.dataset.mode === appearance.mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    qa('.ap-tab[data-ap-tab]').forEach((b) => {
      const on = b.dataset.apTab === (appearance._tab || 'themes');
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    qa('.ap-pane').forEach((p) => p.classList.toggle('active', p.id === 'ap-' + (appearance._tab || 'themes')));
    const panelMode = $('panelMode');
    if (panelMode) panelMode.textContent = 'Режим: ' + (appearance.mode === 'game' ? 'Game' : 'Обычный');

    qa('.theme-card[data-theme]').forEach((c) => c.classList.toggle('active', c.dataset.theme === appearance.theme));
    const customBox = $('customColorsBox');
    if (customBox) customBox.classList.toggle('hidden', appearance.theme !== 'custom');
    const c1 = $('customColor1'); const c2 = $('customColor2');
    const col1 = appearance.customColor1 || '#3b82f6';
    const col2 = appearance.customColor2 || '#60a5fa';
    if (c1) c1.value = col1;
    if (c2) c2.value = col2;
    const c1h = $('customColor1Hex'); const c2h = $('customColor2Hex');
    if (c1h) c1h.textContent = col1.toUpperCase();
    if (c2h) c2h.textContent = col2.toUpperCase();
    const customCard = $('customThemeCard');
    if (customCard) {
      customCard.style.setProperty('--sky1', '#09090b');
      customCard.style.setProperty('--sky2', col1);
      customCard.style.setProperty('--hill1', '#111827');
      customCard.style.setProperty('--hill2', '#0d1118');
      customCard.style.setProperty('--hill3', '#08090d');
      customCard.style.setProperty('--orb', hexToRgba(col2, 0.82));
    }

    qa('.wall-card[data-wall]').forEach((c) => c.classList.toggle('active', c.dataset.wall === appearance.wallpaper));
    const wName = $('wallCurrentName');
    if (wName) {
      if (appearance.wallpaper === 'custom' && appearance.customWallpaperName) wName.textContent = 'Файл: ' + appearance.customWallpaperName;
      else if (appearance.wallpaper === 'custom' && appearance.customWallpaper) wName.textContent = 'Свои обои применены';
      else wName.textContent = 'Свои обои не выбраны';
    }
    const wUrl = $('wallUrlInput');
    if (wUrl && document.activeElement !== wUrl) {
      const v = (appearance.wallpaper === 'custom' && /^https?:\/\//i.test(appearance.customWallpaper) && !String(appearance.customWallpaper).startsWith('data:')) ? appearance.customWallpaper : '';
      if (!wUrl.value || appearance.wallpaper !== 'custom') wUrl.value = v;
    }

    qa('.effect-btn[data-effect]').forEach((b) => b.classList.toggle('active', b.dataset.effect === appearance.effect));
    qa('.contour-card[data-contour]').forEach((c) => c.classList.toggle('active', c.dataset.contour === appearance.contour));
    qa('.effect-btn[data-intensity]').forEach((b) => b.classList.toggle('active', b.dataset.intensity === appearance.contourIntensity));

    const setCheck = (id, val) => { const el = $(id); if (el) el.checked = !!val; };
    setCheck('wClock', appearance.showClock);
    setCheck('wLinks', appearance.showQuickLinks);
    setCheck('wNotes', appearance.showNotesWidget);
    setCheck('wRam', appearance.showRamWidget);
    setCheck('dGreeting', appearance.greeting);
    setCheck('dLogo', appearance.showLogo);
    setCheck('dTileLabels', appearance.showTileLabels);
    setCheck('dCompact', appearance.compact);
    setCheck('dSidebar', appearance.showSidebar);
    setCheck('dAnimations', appearance.animations);
    setCheck('dLite', appearance.lite);

    const dens = $('bgDensity'); const densV = $('bgDensityVal');
    if (dens) { dens.value = String(appearance.bgDensity); dens.style.setProperty('--range-pct', appearance.bgDensity + '%'); }
    if (densV) densV.textContent = appearance.bgDensity + '%';
    const ts = $('tileSize'); const tsV = $('tileSizeVal');
    if (ts) { ts.value = String(appearance.tileSize); const pct = ((appearance.tileSize - 64) / 48 * 100); ts.style.setProperty('--range-pct', Math.max(0, Math.min(100, pct)) + '%'); }
    if (tsV) tsV.textContent = appearance.tileSize + 'px';

    const font = $('dFont'); if (font) font.value = appearance.font || 'system';
    const spos = $('dSearchPos'); if (spos) spos.value = appearance.searchPos || 'center';
  }

  function initAppearancePanel() {
    const panel = $('appearancePanel');
    const toggles = [$('btnAppearance'), $('btnAppearanceNav')].filter(Boolean);
    const close = $('appearanceClose');
    if (!panel) return;

    function openAppearance() {
      panel.classList.remove('hidden');
      panel.classList.add('open');
      toggles.forEach((b) => b.classList.add('active'));
      syncAppearanceUI();
    }
    function closeAppearance() {
      panel.classList.add('hidden');
      panel.classList.remove('open');
      toggles.forEach((b) => b.classList.remove('active'));
    }
    function toggleAppearance() {
      if (panel.classList.contains('hidden')) openAppearance(); else closeAppearance();
    }

    toggles.forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); toggleAppearance(); }));
    if (close) close.addEventListener('click', closeAppearance);

    document.addEventListener('click', (e) => {
      if (panel.classList.contains('hidden')) return;
      if (panel.contains(e.target)) return;
      if (toggles.some((b) => b.contains(e.target))) return;
      closeAppearance();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !panel.classList.contains('hidden')) closeAppearance();
    });

    document.querySelectorAll('.ap-tab[data-ap-tab]').forEach((tab) => {
      tab.addEventListener('click', () => { appearance._tab = tab.dataset.apTab; syncAppearanceUI(); });
    });

    document.querySelectorAll('.ap-segment-btn[data-mode]').forEach((b) => {
      b.addEventListener('click', () => setAppearance({ mode: b.dataset.mode }));
    });

    document.querySelectorAll('.theme-card[data-theme]').forEach((card) => {
      card.addEventListener('click', () => setAppearance({ theme: card.dataset.theme }));
    });
    const c1 = $('customColor1');
    const c2 = $('customColor2');
    if (c1) c1.addEventListener('input', () => setAppearance({ customColor1: c1.value, theme: 'custom' }));
    if (c2) c2.addEventListener('input', () => setAppearance({ customColor2: c2.value, theme: 'custom' }));

    document.querySelectorAll('.wall-card[data-wall]').forEach((card) => {
      card.addEventListener('click', () => setAppearance({ wallpaper: card.dataset.wall }));
    });
    const wallFile = $('wallFileInput');
    if (wallFile) wallFile.addEventListener('change', () => {
      const file = wallFile.files && wallFile.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (!dataUrl.startsWith('data:image/')) return;
        setAppearance({ wallpaper: 'custom', customWallpaper: dataUrl, customWallpaperName: file.name || 'image' });
      };
      reader.readAsDataURL(file);
      wallFile.value = '';
    });
    const wallApply = $('wallUrlApply');
    if (wallApply) wallApply.addEventListener('click', () => {
      const input = $('wallUrlInput');
      const val = String((input && input.value) || '').trim();
      if (!/^https?:\/\//i.test(val)) {
        if (input) { input.focus(); input.style.borderColor = '#ef4444'; setTimeout(() => { input.style.borderColor = ''; }, 800); }
        return;
      }
      setAppearance({ wallpaper: 'custom', customWallpaper: val, customWallpaperName: '' });
    });
    const wallClear = $('wallClear');
    if (wallClear) wallClear.addEventListener('click', () => {
      setAppearance({ wallpaper: 'mountains', customWallpaper: '', customWallpaperName: '' });
      const input = $('wallUrlInput');
      if (input) input.value = '';
    });

    document.querySelectorAll('.effect-btn[data-effect]').forEach((b) => {
      b.addEventListener('click', () => setAppearance({ effect: b.dataset.effect }));
    });

    document.querySelectorAll('.contour-card[data-contour]').forEach((c) => {
      c.addEventListener('click', () => setAppearance({ contour: c.dataset.contour }));
    });
    document.querySelectorAll('.effect-btn[data-intensity]').forEach((b) => {
      b.addEventListener('click', () => setAppearance({ contourIntensity: b.dataset.intensity }));
    });

    const bindCheck = (id, key) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('change', () => { const p = {}; p[key] = el.checked; setAppearance(p); });
    };
    bindCheck('wClock', 'showClock');
    bindCheck('wLinks', 'showQuickLinks');
    bindCheck('wNotes', 'showNotesWidget');
    bindCheck('wRam', 'showRamWidget');

    bindCheck('dGreeting', 'greeting');
    bindCheck('dLogo', 'showLogo');
    bindCheck('dTileLabels', 'showTileLabels');
    bindCheck('dCompact', 'compact');
    bindCheck('dSidebar', 'showSidebar');
    bindCheck('dAnimations', 'animations');
    bindCheck('dLite', 'lite');

    const dens = $('bgDensity');
    if (dens) dens.addEventListener('input', () => setAppearance({ bgDensity: Number(dens.value) }));
    const ts = $('tileSize');
    if (ts) ts.addEventListener('input', () => setAppearance({ tileSize: Number(ts.value) }));
    const font = $('dFont');
    if (font) font.addEventListener('change', () => setAppearance({ font: font.value }));
    const spos = $('dSearchPos');
    if (spos) spos.addEventListener('change', () => setAppearance({ searchPos: spos.value }));

    const resetBtn = $('resetAppearance');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      if (!confirm('Сбросить все настройки оформления')) return;
      resetAppearance();
      const input = $('wallUrlInput');
      if (input) input.value = '';
    });

    const previewGreeting = $('previewGreeting');
    if (previewGreeting) previewGreeting.addEventListener('click', showGreeting);

    syncAppearanceUI();
  }

  function showGreeting() {
    let overlay = document.getElementById('greetingOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'greetingOverlay';
      overlay.className = 'greeting-overlay';
      overlay.innerHTML =
        '<div class="greeting-card">' +
          '<div class="greeting-badge">Skeld Browser</div>' +
          '<h2 class="greeting-title">С возвращением</h2>' +
          '<p class="greeting-text">Ваш браузер готов к работе. Всё быстро, спокойно и под вашим контролем.</p>' +
          '<button class="greeting-btn" id="greetingClose">Начать</button>' +
        '</div>';
      document.body.appendChild(overlay);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) hideGreeting(); });
      const btn = overlay.querySelector('#greetingClose');
      if (btn) btn.addEventListener('click', hideGreeting);
    }
    overlay.classList.add('show');
    requestAnimationFrame(() => overlay.classList.add('visible'));
  }
  function hideGreeting() {
    const overlay = document.getElementById('greetingOverlay');
    if (!overlay) return;
    overlay.classList.remove('visible');
    setTimeout(() => overlay.classList.remove('show'), 220);
  }

  function renderTabs() {
    tabsList.innerHTML = '';
    const singleTab = tabs.length <= 1;
    tabsList.classList.toggle('single-tab', singleTab);
    tabs.forEach((tab) => {
      const chip = document.createElement('div');
      chip.className = 'tab' + (tab.id === activeTabId ? ' active' : '') + (tab.loading ? ' loading' : '');
      chip.title = tab.title || displayUrl(tab.url);
      chip.innerHTML =
        '<span class="tab-dot' + (isInternal(tab.url) ? ' internal' : '') + '"></span>' +
        '<span class="tab-title">' + esc(tab.title || 'Новая вкладка') + '</span>' +
        '<button class="tab-close" type="button" title="Закрыть" aria-label="Закрыть"' + (singleTab ? ' disabled' : '') + '><svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>';
      chip.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.tab-close')) return;
        switchTab(tab.id);
      });
      chip.querySelector('.tab-close').addEventListener('click', (e) => {
        e.stopPropagation();
        if (tabs.length <= 1) return;
        closeTab(tab.id);
      });
      tabsList.appendChild(chip);
    });

    const active = tabs.find((t) => t.id === activeTabId);
    addressBar.value = active ? displayUrl(active.url) : '';
    $('secureDot').classList.toggle('insecure', !(active && /^https:\/\//i.test(active.url)));
    updateStar();
    syncPageState();
  }

  // loadURL и friends возвращают Promise: ERR_ABORTED при быстром переходе
  // не должен становиться необработанным исключением в консоли.
  function safeWebviewCall(fn) {
    try {
      const res = fn();
      if (res && typeof res.catch === 'function') res.catch(() => {});
      return res;
    } catch (e) { return null; }
  }

  function loadWebview(webview, url) {
    const res = safeWebviewCall(() => webview.loadURL(url));
    if (res === null) { try { webview.src = url; } catch (e) {} }
  }

  function createTab(url, options) {
    const opts = options || {};
    const id = opts.id || ('tab_' + (++counter) + '_' + Date.now().toString(36));
    const target = normalizeInput(url);

    const webview = template.content.firstElementChild.cloneNode(true);
    webview.setAttribute('allowfullscreen', '');
    // Одна постоянная сессия для всех вкладок: куки и логин сохраняются между запусками.
    webview.setAttribute('partition', 'persist:skeld');
    webview.setAttribute('preload', sitePreload);
    webview.setAttribute('webpreferences', 'contextIsolation=yes,nodeIntegration=no,webSecurity=yes');
    webview.setAttribute('useragent', chromeUA);
    // Явная высота обязательна: без неё Electron сжимает <webview> до ~150px.
    webview.style.width = '100%';
    webview.style.height = '100%';
    webview.style.display = 'flex';
    webview.style.border = 'none';

    const tab = { id, url: target, title: 'Новая вкладка', loading: true, webview, contentsId: null };
    tabs.push(tab);
    views.appendChild(webview);
    bindWebview(tab);

    loadWebview(webview, target);
    if (opts.activate !== false) switchTab(id); else renderTabs();
    return tab;
  }

  function bindWebview(tab) {
    const wv = tab.webview;
    wv.addEventListener('did-attach', () => {
      try {
        tab.contentsId = wv.getWebContentsId();
        if (api.registerWebview) api.registerWebview(tab.id, tab.contentsId);
      } catch (e) {}
      sendPageState(tab);
      applyTabSleeping();
    });
    wv.addEventListener('did-navigate', (e) => { tab.url = e.url || tab.url; onNavigated(tab); sendPageState(tab); });
    wv.addEventListener('did-navigate-in-page', (e) => { tab.url = e.url || tab.url; onNavigated(tab); sendPageState(tab); });
    wv.addEventListener('page-title-updated', (e) => { tab.title = e.title || tab.title; renderTabs(); });
    wv.addEventListener('did-start-loading', () => { tab.loading = true; renderTabs(); });
    wv.addEventListener('did-stop-loading', () => { tab.loading = false; renderTabs(); });
    wv.addEventListener('new-window', (e) => { e.preventDefault(); if (e.url) createTab(e.url); });
    wv.addEventListener('enter-html-full-screen', () => setFullscreen(wv, true));
    wv.addEventListener('leave-html-full-screen', () => setFullscreen(wv, false));
  }

  function onNavigated(tab) {
    if (tab.id === activeTabId) addressBar.value = displayUrl(tab.url);
    if (!isInternal(tab.url)) {
      const item = { url: tab.url, title: tab.title || tab.url, at: Date.now() };
      history = [item].concat(history.filter((h) => h.url !== item.url)).slice(0, 100);
      saveJSON(HISTORY_KEY, history);
      renderHistory();
    }
    renderTabs();
    updateStar();
    hideSuggestions();
  }

  function switchTab(id) {
    const tab = tabs.find((t) => t.id === id);
    if (!tab) return;
    activeTabId = id;
    tabs.forEach((t) => t.webview.classList.toggle('active', t.id === id));
    renderTabs();
    hideSuggestions();
    applyTabSleeping();
    try { tab.webview.focus(); } catch (e) {}
  }

  function closeTab(id) {
    // Последнюю вкладку закрыть нельзя — она остаётся в окне.
    if (tabs.length <= 1) { renderTabs(); return; }
    const index = tabs.findIndex((t) => t.id === id);
    if (index < 0) return;
    const [tab] = tabs.splice(index, 1);
    tab.webview.classList.remove('fullscreen');
    try { tab.webview.remove(); } catch (e) {}
    if (activeTabId === id) {
      const next = tabs[Math.max(0, index - 1)] || tabs[0];
      if (next) switchTab(next.id);
    } else renderTabs();
  }

  function activeTab() { return tabs.find((t) => t.id === activeTabId) || null; }

  function loadUrlInTab(id, url) {
    const tab = tabs.find((t) => t.id === id);
    if (!tab) return;
    const target = normalizeInput(url);
    tab.url = target;
    tab.title = 'Загрузка...';
    loadWebview(tab.webview, target);
    renderTabs();
  }

  function setFullscreen(webview, active) {
    if (active) {
      tabs.forEach((t) => t.webview.classList.toggle('fullscreen', t.webview === webview));
    } else {
      tabs.forEach((t) => t.webview.classList.remove('fullscreen'));
    }
    appShell.classList.toggle('fs-mode', !!active);
  }

  // ── Умная адресная строка ───────────────────────────────────────────────
  function saveSearchQuery(value) {
    const query = String(value || '').trim();
    if (!query) return;
    // Адреса сайтов и внутренние страницы не считаем поисковыми запросами.
    if (/^(?:https?:\/\/|file:\/\/|skeld:\/\/)/i.test(query) || isEasterHost(query) ||
        /^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/i.test(query)) return;
    searchHistory = [query]
      .concat(searchHistory.filter((h) => h.toLowerCase() !== query.toLowerCase()))
      .slice(0, 15);
    saveJSON(SEARCH_HISTORY_KEY, searchHistory);
  }

  function removeSearchQuery(query) {
    searchHistory = searchHistory.filter((h) => h !== query);
    saveJSON(SEARCH_HISTORY_KEY, searchHistory);
  }

  function buildSuggestions() {
    const raw = addressBar.value.trim();
    const q = raw.toLowerCase();
    sugItems = [];
    const seen = new Set();
    const push = (item) => {
      const key = item.query ? 'q:' + item.query.toLowerCase() : item.url;
      if (!seen.has(key)) { seen.add(key); sugItems.push(item); }
    };

    // Прошлые поиски показываются даже при пустой строке — просто по клику в поле.
    searchHistory.filter((h) => !q || h.toLowerCase().includes(q)).slice(0, q ? 6 : 8)
      .forEach((h) => push({ url: searchUrl(h), label: h, kind: 'Поиск', icon: 'clock', query: h }));

    if (!q) { sugIndex = -1; renderSuggestions(); return; }

    history.filter((h) => (h.url + ' ' + h.title).toLowerCase().includes(q)).slice(0, 5)
      .forEach((h) => push({ url: h.url, label: h.title || h.url, kind: 'История', icon: 'history' }));
    bookmarks.filter((b) => (b.url + ' ' + b.title).toLowerCase().includes(q)).slice(0, 5)
      .forEach((b) => push({ url: b.url, label: b.title || b.url, kind: 'Закладка', icon: 'bookmark' }));
    if (!/^https?:\/\//i.test(q)) {
      push({ url: searchUrl(raw), label: 'Искать: ' + raw, kind: ENGINES[engine].label, icon: 'search' });
    }
    sugIndex = -1;
    renderSuggestions();
  }

  function renderSuggestions() {
    suggestions.innerHTML = '';
    sugItems.forEach((item, i) => {
      const row = document.createElement('div');
      row.className = 'sug-item' + (i === sugIndex ? ' sel' : '');

      const icon = document.createElement('span');
      icon.className = 'sug-icon';
      icon.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + item.icon + '"/></svg>';
      row.appendChild(icon);

      const text = document.createElement('span');
      text.className = 'sug-text';
      text.textContent = item.label;
      row.appendChild(text);

      if (item.query) {
        const del = document.createElement('button');
        del.className = 'sug-del';
        del.type = 'button';
        del.title = 'Удалить из истории поиска';
        del.setAttribute('aria-label', 'Удалить из истории поиска');
        del.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          removeSearchQuery(item.query);
          buildSuggestions();
        });
        row.appendChild(del);
      } else {
        const kind = document.createElement('span');
        kind.className = 'sug-kind';
        kind.textContent = item.kind;
        row.appendChild(kind);
      }

      row.addEventListener('click', () => {
        if (item.query) saveSearchQuery(item.query);
        addressBar.value = item.url;
        hideSuggestions();
        submitAddress();
      });
      suggestions.appendChild(row);
    });
    suggestions.classList.toggle('hidden', sugItems.length === 0);
  }

  function hideSuggestions() { suggestions.classList.add('hidden'); sugIndex = -1; }

  function submitAddress() {
    const value = addressBar.value.trim();
    if (!value) return;
    saveSearchQuery(value);
    if (activeTabId) loadUrlInTab(activeTabId, value); else createTab(value);
    addressBar.blur();
    hideSuggestions();
  }

  addressBar.addEventListener('input', buildSuggestions);
  addressBar.addEventListener('focus', buildSuggestions);
  addressBar.addEventListener('blur', () => setTimeout(hideSuggestions, 140));
  addressBar.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (sugIndex >= 0 && sugItems[sugIndex]) addressBar.value = sugItems[sugIndex].url;
      submitAddress();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault(); sugIndex = Math.min(sugItems.length - 1, sugIndex + 1); renderSuggestions();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault(); sugIndex = Math.max(-1, sugIndex - 1); renderSuggestions();
    } else if (e.key === 'Escape') hideSuggestions();
  });

  // ── Закладки, история, заметки ──────────────────────────────────────────
  function updateStar() {
    const tab = activeTab();
    const star = $('btnStar');
    const found = !!tab && bookmarks.some((b) => b.url === tab.url);
    star.classList.toggle('on', found);
    star.title = found ? 'В закладках (Ctrl+D)' : 'В закладки (Ctrl+D)';
  }

  function addBookmark() {
    const tab = activeTab();
    if (!tab || isInternal(tab.url)) return;
    if (!bookmarks.some((b) => b.url === tab.url)) {
      bookmarks = [{ url: tab.url, title: tab.title || tab.url }].concat(bookmarks).slice(0, 200);
      saveJSON(BOOKMARKS_KEY, bookmarks);
      renderBookmarks();
      updateStar();
    }
    openPanel('bookmarks');
  }

  function renderBookmarks() {
    const box = $('bookmarkList');
    box.innerHTML = '';
    if (!bookmarks.length) { box.innerHTML = '<div class="hint">Пока нет закладок.</div>'; return; }
    bookmarks.forEach((b, i) => {
      const row = document.createElement('div');
      row.className = 'item';
      row.innerHTML = '<span class="item-title">' + esc(b.title || b.url) + '</span>' +
        '<span class="item-url">' + esc(b.url) + '</span>' +
        '<button class="item-del" type="button" title="Удалить" aria-label="Удалить"><svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>';
      row.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('.item-del')) {
          bookmarks.splice(i, 1); saveJSON(BOOKMARKS_KEY, bookmarks); renderBookmarks(); updateStar(); return;
        }
        if (activeTabId) loadUrlInTab(activeTabId, b.url); else createTab(b.url);
      });
      box.appendChild(row);
    });
  }

  function renderHistory() {
    const box = $('historyList');
    box.innerHTML = '';
    if (!history.length) { box.innerHTML = '<div class="hint">История пуста.</div>'; return; }
    history.slice(0, 60).forEach((h, i) => {
      const row = document.createElement('div');
      row.className = 'item';
      row.innerHTML = '<span class="item-title">' + esc(h.title || h.url) + '</span>' +
        '<span class="item-url">' + esc(new Date(h.at || Date.now()).toLocaleString('ru-RU')) + '</span>' +
        '<button class="item-del" type="button" title="Удалить" aria-label="Удалить"><svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>';
      row.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('.item-del')) {
          history.splice(i, 1); saveJSON(HISTORY_KEY, history); renderHistory(); return;
        }
        if (activeTabId) loadUrlInTab(activeTabId, h.url); else createTab(h.url);
      });
      box.appendChild(row);
    });
  }

  function openPanel(which) {
    sidePanel.classList.remove('hidden');
    document.querySelectorAll('.panel-tab').forEach((b) => b.classList.toggle('active', b.dataset.view === which));
    document.querySelectorAll('.panel-view').forEach((v) => v.classList.toggle('active', v.id === 'view' + which.charAt(0).toUpperCase() + which.slice(1)));
    sidebar.querySelectorAll('.side-btn').forEach((b) => b.classList.toggle('active', b.dataset.panel === which));
    if (which === 'bookmarks') renderBookmarks();
    if (which === 'history') renderHistory();
  }

  function closePanel() {
    sidePanel.classList.add('hidden');
    sidebar.querySelectorAll('.side-btn').forEach((b) => b.classList.remove('active'));
  }

  sidebar.querySelectorAll('.side-btn[data-panel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.panel === 'newtab') { createTab(newTabUrl); closePanel(); return; }
      if (!sidePanel.classList.contains('hidden') && btn.classList.contains('active')) { closePanel(); return; }
      openPanel(btn.dataset.panel);
    });
  });
  $('panelClose').addEventListener('click', closePanel);
  document.querySelectorAll('.panel-tab').forEach((b) => b.addEventListener('click', () => openPanel(b.dataset.view)));

  $('notesArea').value = loadJSON(NOTES_KEY, '');
  $('saveNote').addEventListener('click', () => {
    saveJSON(NOTES_KEY, $('notesArea').value);
    $('noteStatus').textContent = 'Сохранено · ' + new Date().toLocaleTimeString('ru-RU');
  });
  $('addBookmark').addEventListener('click', addBookmark);
  $('clearHistory').addEventListener('click', () => { history = []; saveJSON(HISTORY_KEY, history); renderHistory(); });
  $('btnStar').addEventListener('click', addBookmark);

  // ── Кнопки и горячие клавиши ───────────────────────────────────────────
  $('btnNewTab').addEventListener('click', () => createTab(newTabUrl));
  $('btnBack').addEventListener('click', () => { const t = activeTab(); if (t) safeWebviewCall(() => t.webview.goBack()); });
  $('btnForward').addEventListener('click', () => { const t = activeTab(); if (t) safeWebviewCall(() => t.webview.goForward()); });
  $('btnReload').addEventListener('click', () => { const t = activeTab(); if (t) safeWebviewCall(() => t.webview.reload()); });
  $('btnHome').addEventListener('click', () => { if (activeTabId) loadUrlInTab(activeTabId, newTabUrl); else createTab(newTabUrl); });
  $('btnSettings').addEventListener('click', () => createTab(settingsUrl));
  $('vpnPill').addEventListener('click', () => createTab(settingsUrl));
  $('btnDownloads').addEventListener('click', () => { if (api.openDownloads) api.openDownloads(); });
  $('btnSideToggle').addEventListener('click', () => {
    setAppearance({ showSidebar: sidebar.classList.contains('hidden') });
  });
  $('winMin').addEventListener('click', () => api.minimize && api.minimize());
  $('winMax').addEventListener('click', () => api.maximize && api.maximize());
  $('winClose').addEventListener('click', () => api.closeWindow && api.closeWindow());

  $('btnMenu').addEventListener('click', (e) => { e.stopPropagation(); menuPopover.classList.toggle('hidden'); downloadsPopover.classList.add('hidden'); });
  menuPopover.addEventListener('click', (e) => e.stopPropagation());
  $('btnDownloadsBubble').addEventListener('click', (e) => {
    e.stopPropagation();
    downloadsPopover.classList.toggle('hidden');
    menuPopover.classList.add('hidden');
  });
  downloadsPopover.addEventListener('click', (e) => e.stopPropagation());
  $('dlOpenFolder').addEventListener('click', () => api.openDownloads && api.openDownloads());
  $('dlClear').addEventListener('click', () => api.clearFinishedDownloads && api.clearFinishedDownloads());
  document.addEventListener('click', () => { menuPopover.classList.add('hidden'); downloadsPopover.classList.add('hidden'); hideSuggestions(); });
  menuPopover.querySelectorAll('button[data-menu]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      menuPopover.classList.add('hidden');
      const action = btn.dataset.menu;
      if (action === 'settings') createTab(settingsUrl);
      else if (action === 'downloads' && api.openDownloads) api.openDownloads();
      else if (action === 'fullscreen' && api.toggleFullscreen) api.toggleFullscreen();
      else if (action === 'clear' && api.clearBrowserData) {
        await api.clearBrowserData();
        history = []; saveJSON(HISTORY_KEY, history); renderHistory();
        searchHistory = []; saveJSON(SEARCH_HISTORY_KEY, searchHistory);
        if (activeTabId) loadUrlInTab(activeTabId, newTabUrl);
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (ctrl && key === 't') { e.preventDefault(); createTab(newTabUrl); }
    else if (ctrl && key === 'w') { e.preventDefault(); if (activeTabId) closeTab(activeTabId); }
    else if (ctrl && key === 'l') { e.preventDefault(); addressBar.focus(); addressBar.select(); }
    else if (ctrl && key === 'r') { e.preventDefault(); const t = activeTab(); if (t) safeWebviewCall(() => t.webview.reload()); }
    else if (ctrl && key === 'd') { e.preventDefault(); addBookmark(); }
    else if (e.key === 'F11') { e.preventDefault(); if (api.toggleFullscreen) api.toggleFullscreen(); }
    else if (e.altKey && e.key === 'ArrowLeft') { const t = activeTab(); if (t) safeWebviewCall(() => t.webview.goBack()); }
    else if (e.altKey && e.key === 'ArrowRight') { const t = activeTab(); if (t) safeWebviewCall(() => t.webview.goForward()); }
  });

  // ── События из главного процесса ───────────────────────────────────────
  if (api.on) {
    api.on('tabs:create', (data) => createTab(data.url, { id: data.tabId, activate: data.activate !== false }));
    api.on('tabs:open-url', (data) => createTab(data.url));
    api.on('tabs:switch', (data) => switchTab(data.tabId));
    api.on('tabs:close', (data) => closeTab(data.tabId));
    api.on('nav:go', (data) => loadUrlInTab(data.tabId, data.url));
    api.on('nav:back', (data) => { const t = tabs.find((x) => x.id === data.tabId); if (t) safeWebviewCall(() => t.webview.goBack()); });
    api.on('nav:forward', (data) => { const t = tabs.find((x) => x.id === data.tabId); if (t) safeWebviewCall(() => t.webview.goForward()); });
    api.on('nav:reload', (data) => { const t = tabs.find((x) => x.id === data.tabId); if (t) safeWebviewCall(() => t.webview.reload()); });
    api.on('nav:home', (data) => loadUrlInTab(data.tabId, newTabUrl));
    api.on('webview:fullscreen', (data) => {
      if (data.active && data.contentsId) {
        const tab = tabs.find((t) => t.contentsId === data.contentsId);
        if (tab) setFullscreen(tab.webview, true);
      } else {
        tabs.forEach((t) => t.webview.classList.remove('fullscreen'));
        appShell.classList.toggle('fs-mode', !!data.active);
      }
    });
    api.on('window:fullscreen', (data) => {
      if (!data.active) tabs.forEach((t) => t.webview.classList.remove('fullscreen'));
      appShell.classList.toggle('fs-mode', !!data.active);
    });
    api.on('prefs:changed', (prefs) => {
      if (!prefs || typeof prefs !== 'object') return;
      const st = readSettings();
      let settingsDirty = false;
      let appearanceDirty = false;

      if (typeof prefs.engine === 'string' && ENGINES[prefs.engine]) {
        if (st.engine !== prefs.engine) { st.engine = prefs.engine; settingsDirty = true; }
        engine = prefs.engine;
        updateEngineUI();
      }
      ['startup', 'homeUrl', 'showNewYear', 'showCrew', 'showTiles', 'showClock', 'showSidebar'].forEach((key) => {
        if (prefs[key] !== undefined && st[key] !== prefs[key]) { st[key] = prefs[key]; settingsDirty = true; }
      });
      if (typeof prefs.showStars === 'boolean' && st.showStars !== prefs.showStars) {
        st.showStars = prefs.showStars; settingsDirty = true;
      }
      if (prefs.adblock !== undefined) {
        const adblock = prefs.adblock !== false;
        if (st.adblock !== adblock) { st.adblock = adblock; settingsDirty = true; }
        applyAdblockUI(adblock);
      }

      const hasAppearance = !!(prefs.appearance && typeof prefs.appearance === 'object');
      if (hasAppearance) {
        const next = normalizeAppearance(Object.assign({}, appearance, prefs.appearance));
        if (JSON.stringify(next) !== JSON.stringify(appearance)) appearanceDirty = true;
        appearance = next;
        try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch (e) {}
      } else if (prefs.showClock !== undefined || prefs.showTiles !== undefined ||
                 prefs.showSidebar !== undefined || prefs.showStars !== undefined) {
        // Старые ключи-переключатели без объекта оформления.
        const patch = {};
        if (typeof prefs.showClock === 'boolean') patch.showClock = prefs.showClock;
        if (typeof prefs.showTiles === 'boolean') patch.showQuickLinks = prefs.showTiles;
        if (typeof prefs.showSidebar === 'boolean') patch.showSidebar = prefs.showSidebar;
        if (typeof prefs.showStars === 'boolean') {
          if (prefs.showStars) patch.effect = 'stars';
          else if (appearance.effect === 'stars') patch.effect = 'none';
        }
        const next = normalizeAppearance(Object.assign({}, appearance, patch));
        if (JSON.stringify(next) !== JSON.stringify(appearance)) {
          appearance = next;
          try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch (e) {}
          appearanceDirty = true;
        }
      }

      if (hasAppearance || appearanceDirty) {
        const mirrors = {
          showStars: appearance.effect === 'stars',
          showClock: appearance.showClock !== false,
          showTiles: appearance.showQuickLinks !== false,
          showSidebar: appearance.showSidebar !== false
        };
        Object.keys(mirrors).forEach((key) => {
          if (st[key] !== mirrors[key]) { st[key] = mirrors[key]; settingsDirty = true; }
        });
      }
      if (settingsDirty) persistSettings(st);
      if (appearanceDirty) applyAppearance();
    });
    api.on('prefs:reset', () => {
      appearance = Object.assign({}, APPEARANCE_DEFAULTS);
      engine = 'yandex';
      applyEngine();
      applyAppearance();
      applyAdblockUI(true);
    });
    api.on('vpn:changed', updateVpnPill);
    api.on('downloads:changed', handleDownloadsChanged);
  }

  function updateVpnPill(state) {
    const pill = $('vpnPill');
    if (!pill || !state) return;
    const active = !!(state.enabled && state.applied && !state.error);
    pill.textContent = state.error ? 'VPN: ошибка' : (active ? 'VPN: вкл.' : 'VPN: выкл.');
    pill.className = 'pill pill-btn' + (state.error ? ' err' : (active ? ' on' : ''));
    pill.title = active
      ? 'VPN / прокси подключён: ' + state.protocol.toUpperCase() + ' ' + state.host + ':' + state.port
      : 'Настроить VPN / прокси';
  }

  function applyAdblockUI(enabled) {
    const on = enabled !== false;
    const pill = $('adblockPill');
    if (pill) pill.textContent = 'Блокировка рекламы: ' + (on ? 'вкл.' : 'выкл.');
    const navPill = $('adblockNavPill');
    if (navPill) {
      navPill.classList.toggle('off', !on);
      navPill.title = on ? 'Блокировка рекламы включена' : 'Блокировка рекламы выключена';
    }
  }

  // ── Всплывающий менеджер загрузок ──────────────────────────────────────
  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return value + ' Б';
    const units = ['КБ', 'МБ', 'ГБ'];
    let size = value / 1024;
    let unit = 0;
    while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++; }
    return size.toFixed(size >= 100 ? 0 : 1) + ' ' + units[unit];
  }

  function formatEta(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return 'почти готово';
    if (seconds < 60) return Math.ceil(seconds) + ' с';
    if (seconds < 3600) return Math.ceil(seconds / 60) + ' мин';
    return Math.ceil(seconds / 3600) + ' ч';
  }

  function downloadExt(name) {
    const match = /\.([\w]{1,5})$/.exec(String(name || ''));
    return match ? match[1] : 'file';
  }

  function downloadMeta(item) {
    const total = Number(item.total) > 0 ? formatBytes(item.total) : 'неизвестный размер';
    const received = formatBytes(item.received);
    if (item.state === 'completed') return received + ' · Завершено';
    if (item.state === 'cancelled') return 'Отменено';
    if (item.state === 'interrupted') return received + ' из ' + total + ' · Прервано';
    if (item.state === 'paused') return received + ' из ' + total + ' · Пауза';
    const percent = Number(item.total) > 0
      ? Math.min(100, Math.round((Number(item.received) / Number(item.total)) * 100)) : 0;
    const parts = [percent + '%', received + ' из ' + total];
    if (Number(item.speed) > 0) {
      parts.push(formatBytes(item.speed) + '/с');
      if (Number(item.total) > 0) {
        parts.push('осталось ' + formatEta((Number(item.total) - Number(item.received)) / Number(item.speed)));
      }
    }
    return parts.join(' · ');
  }

  function dlButton(icon, title, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + icon + '"/></svg>';
    btn.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return btn;
  }

  function handleDownloadsChanged(payload) {
    if (!payload) return;
    downloadItems = Array.isArray(payload.items) ? payload.items : [];
    renderDownloads();
    if (payload.event === 'started') {
      downloadsPopover.classList.remove('hidden');
      menuPopover.classList.add('hidden');
    }
  }

  function renderDownloads() {
    const activeItems = downloadItems.filter((d) => d.state === 'progressing' || d.state === 'paused');
    const active = activeItems.length;
    downloadBadge.textContent = active > 9 ? '9+' : String(active);
    downloadBadge.classList.toggle('hidden', active === 0);
    downloadsEmpty.classList.toggle('hidden', downloadItems.length > 0);
    downloadsList.textContent = '';

    // Кольцевой индикатор прогресса в кнопке загрузок.
    const ring = $('dlRing');
    const trigger = $('btnDownloadsBubble');
    if (ring) {
      let percent = 0;
      if (active > 0) {
        let received = 0;
        let total = 0;
        activeItems.forEach((d) => { received += Number(d.received) || 0; total += Number(d.total) || 0; });
        percent = total > 0 ? Math.min(100, (received / total) * 100) : 35;
      }
      const circumference = 2 * Math.PI * 15;
      ring.style.strokeDasharray = circumference.toFixed(2);
      ring.style.strokeDashoffset = (circumference * (1 - percent / 100)).toFixed(2);
    }
    if (trigger) trigger.classList.toggle('active', active > 0);

    downloadItems.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'dl-item';
      row.title = item.savePath || item.name;

      const icon = document.createElement('div');
      icon.className = 'dl-icon ' + item.state;
      icon.textContent = downloadExt(item.name);

      const body = document.createElement('div');
      body.className = 'dl-body';

      const top = document.createElement('div');
      top.className = 'dl-top';
      const name = document.createElement('div');
      name.className = 'dl-name';
      name.textContent = item.name;
      name.title = item.name;

      const actions = document.createElement('div');
      actions.className = 'dl-actions';
      if (item.state === 'progressing' || item.state === 'paused') {
        actions.appendChild(dlButton(
          item.paused ? 'play' : 'pause',
          item.paused ? 'Продолжить' : 'Пауза',
          () => {
            if (item.paused && api.resumeDownload) api.resumeDownload(item.id);
            else if (!item.paused && api.pauseDownload) api.pauseDownload(item.id);
          }
        ));
        actions.appendChild(dlButton('close', 'Отменить', () => api.cancelDownload && api.cancelDownload(item.id)));
      } else {
        if (item.state === 'completed') {
          actions.appendChild(dlButton('external', 'Открыть файл', () => api.openDownload && api.openDownload(item.id)));
          actions.appendChild(dlButton('folder', 'Показать в папке', () => api.showDownload && api.showDownload(item.id)));
        }
        actions.appendChild(dlButton('close', 'Убрать из списка', () => api.removeDownload && api.removeDownload(item.id)));
      }
      top.appendChild(name);
      top.appendChild(actions);

      const meta = document.createElement('div');
      meta.className = 'dl-meta';
      meta.textContent = downloadMeta(item);

      const track = document.createElement('div');
      track.className = 'dl-track'
        + (item.state === 'completed' ? ' done' : '')
        + ((item.state === 'cancelled' || item.state === 'interrupted') ? ' stopped' : '')
        + (Number(item.total) <= 0 && item.state === 'progressing' ? ' indeterminate' : '');
      const fill = document.createElement('div');
      fill.className = 'dl-fill';
      const percent = Number(item.total) > 0
        ? Math.min(100, Math.max(0, (Number(item.received) / Number(item.total)) * 100))
        : (item.state === 'completed' ? 100 : 0);
      fill.style.width = percent + '%';
      track.appendChild(fill);

      body.appendChild(top);
      body.appendChild(meta);
      body.appendChild(track);
      row.appendChild(icon);
      row.appendChild(body);
      if (item.state === 'completed') row.addEventListener('dblclick', () => api.openDownload && api.openDownload(item.id));
      downloadsList.appendChild(row);
    });
  }

  if (api.getDownloads) api.getDownloads().then((res) => handleDownloadsChanged(res)).catch(() => {});

  if (api.getVpn) api.getVpn().then(updateVpnPill).catch(() => {});

  if (api.getAdblock) {
    api.getAdblock().then((res) => {
      applyAdblockUI(!res || res.enabled !== false);
    }).catch(() => {});
  }

  function buildPrefsSnapshot() {
    const st = readSettings();
    return {
      appearance: appearance,
      engine: ENGINES[st.engine] ? st.engine : 'yandex',
      showStars: appearance.effect === 'stars',
      showClock: appearance.showClock !== false,
      showTiles: appearance.showQuickLinks !== false,
      showSidebar: appearance.showSidebar !== false,
      showNewYear: st.showNewYear !== false,
      showCrew: st.showCrew === true,
      startup: st.startup || 'newtab',
      homeUrl: st.homeUrl || 'skeld://newtab',
      adblock: st.adblock !== false
    };
  }

  applyEngine();
  applyAppearance();
  if (api.broadcastPrefs) api.broadcastPrefs(buildPrefsSnapshot());
  initAppearancePanel();
  renderBookmarks();
  renderHistory();
  renderTabs();

  const initial = new URLSearchParams(location.search).get('open');
  createTab(initial || newTabUrl);

  // greeting on launch
  if (appearance.greeting && !sessionStorage.getItem('skeld_greeted')) {
    sessionStorage.setItem('skeld_greeted', '1');
    setTimeout(showGreeting, 450);
  }
})();
