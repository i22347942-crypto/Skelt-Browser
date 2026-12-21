(function () {
  'use strict';

  var $ = function (selector, root) { return (root || document).querySelector(selector); };
  var $$ = function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); };

  // ── Мобильное меню ──────────────────────────────────────────────────────
  var menuToggle = $('#menuToggle');
  var mobileNav = $('#mobileNav');

  function closeMobileNav() {
    if (!mobileNav || !menuToggle) return;
    mobileNav.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Открыть меню');
  }

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', function (event) {
      event.stopPropagation();
      var open = mobileNav.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    });
    $$('a', mobileNav).forEach(function (link) {
      link.addEventListener('click', closeMobileNav);
    });
  }

  // ── Появление блоков при прокрутке ──────────────────────────────────────
  var revealNodes = $$('.reveal');
  if ('IntersectionObserver' in window) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });
    revealNodes.forEach(function (node) { revealObserver.observe(node); });
  } else {
    revealNodes.forEach(function (node) { node.classList.add('visible'); });
  }

  // ── Окно выбора версии для скачивания ──────────────────────────────────
  var downloadDialog = $('#downloadDialog');
  var downloadTriggers = $$('[data-download-open]');
  var downloadClose = $('#downloadClose');

  if (downloadDialog) {
    downloadTriggers.forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeMobileNav();
        if (downloadDialog.open) return;
        if (typeof downloadDialog.showModal === 'function') downloadDialog.showModal();
        else downloadDialog.setAttribute('open', '');
      });
    });

    if (downloadClose) {
      downloadClose.addEventListener('click', function () {
        if (typeof downloadDialog.close === 'function') downloadDialog.close();
        else downloadDialog.removeAttribute('open');
      });
    }

    // Клик по затемнённой подложке закрывает окно
    downloadDialog.addEventListener('click', function (event) {
      if (event.target === downloadDialog && typeof downloadDialog.close === 'function') {
        downloadDialog.close();
      }
    });
  }

  // ── Интерактивное превью ────────────────────────────────────────────────
  var previewWindow = $('#previewWindow');
  if (!previewWindow) return;

  var modeButtons = $$('.seg-btn');
  var panel = $('#pwPanel');
  var appearanceBtn = $('#pwAppearanceBtn');
  var panelMode = $('#pwPanelMode');

  function setMode(mode) {
    var next = mode === 'game' ? 'game' : 'normal';
    previewWindow.dataset.mode = next;
    modeButtons.forEach(function (btn) {
      var active = btn.dataset.mode === next;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (panelMode) panelMode.textContent = 'Режим: ' + (next === 'game' ? 'Game' : 'Обычный');
  }

  modeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () { setMode(btn.dataset.mode); });
  });

  function setPanel(open) {
    if (!panel || !appearanceBtn) return;
    panel.classList.toggle('hidden', !open);
    appearanceBtn.classList.toggle('active', open);
    appearanceBtn.setAttribute('aria-expanded', String(open));
  }

  if (panel && appearanceBtn) {
    $('#pwPanelClose').addEventListener('click', function () { setPanel(false); });
    appearanceBtn.addEventListener('click', function () { setPanel(panel.classList.contains('hidden')); });
  }

  // Вкладки панели «Оформление»
  var panelTabButtons = $$('.pw-tab-btn');
  var panelPanes = $$('.pw-pane');

  function setPanelTab(name) {
    panelTabButtons.forEach(function (btn) {
      var active = btn.dataset.ptab === name;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    panelPanes.forEach(function (pane) {
      pane.classList.toggle('active', pane.dataset.ppane === name);
    });
  }

  panelTabButtons.forEach(function (btn) {
    btn.addEventListener('click', function () { setPanelTab(btn.dataset.ptab); });
  });

  // Темы
  var themeButtons = $$('.pw-theme');
  function setTheme(theme) {
    previewWindow.dataset.theme = theme;
    themeButtons.forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.theme === theme);
    });
  }
  themeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () { setTheme(btn.dataset.theme); });
  });

  // Обои
  var wallButtons = $$('.pw-wall');
  function setWallpaper(wallpaper) {
    previewWindow.dataset.wallpaper = wallpaper;
    wallButtons.forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.wallpaper === wallpaper);
    });
  }
  wallButtons.forEach(function (btn) {
    btn.addEventListener('click', function () { setWallpaper(btn.dataset.wallpaper); });
  });

  // Контур
  var contourButtons = $$('.pw-contour');
  function setContour(contour) {
    previewWindow.dataset.contour = contour;
    contourButtons.forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.contour === contour);
    });
  }
  contourButtons.forEach(function (btn) {
    btn.addEventListener('click', function () { setContour(btn.dataset.contour); });
  });

  // Виджеты
  var toggleClock = $('#toggleClock');
  var toggleTiles = $('#toggleTiles');
  var toggleNotes = $('#toggleNotes');
  var toggleRam = $('#toggleRam');
  var clockWidget = $('#pwClockWidget');
  var tilesWidget = $('#pwTiles');
  var notesWidget = $('#pwNotes');
  var ramWidget = $('#pwRam');

  function syncWidgets() {
    clockWidget.classList.toggle('hidden', !toggleClock.checked);
    tilesWidget.classList.toggle('hidden', !toggleTiles.checked);
    notesWidget.classList.toggle('hidden', !toggleNotes.checked);
    ramWidget.classList.toggle('hidden', !toggleRam.checked);
  }
  [toggleClock, toggleTiles, toggleNotes, toggleRam].forEach(function (input) {
    input.addEventListener('change', syncWidgets);
  });

  // Детали
  var density = $('#pwDensity');
  var densityValue = $('#pwDensityVal');
  var compactToggle = $('#toggleCompact');

  function applyDensity() {
    var value = Number(density.value) || 82;
    previewWindow.style.setProperty('--overlay-opacity', (value / 100).toFixed(2));
    densityValue.textContent = value + '%';
  }
  density.addEventListener('input', applyDensity);

  compactToggle.addEventListener('change', function () {
    previewWindow.classList.toggle('compact', compactToggle.checked);
  });

  // Сброс оформления
  var resetButton = $('#pwReset');
  resetButton.addEventListener('click', function () {
    setMode('normal');
    setTheme('midnight');
    setWallpaper('mountains');
    setContour('rounded');
    toggleClock.checked = true;
    toggleTiles.checked = true;
    toggleNotes.checked = false;
    toggleRam.checked = false;
    syncWidgets();
    density.value = '82';
    applyDensity();
    compactToggle.checked = false;
    previewWindow.classList.remove('compact');
    setPanelTab('themes');
    showStart();
  });

  // Часы и дата
  var clockTime = $('#pwClockTime');
  var clockDate = $('#pwClockDate');
  function updateClock() {
    var now = new Date();
    clockTime.textContent = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    clockDate.textContent = now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  updateClock();
  window.setInterval(updateClock, 30000);

  // Поиск в адресной строке
  var searchInput = $('#pwSearch');
  var suggestionsBox = $('#pwSuggestions');
  var startView = $('#pwStart');
  var resultsView = $('#pwResults');
  var resultsQuery = $('#pwResultsQuery');
  var tabTitle = $('#pwTabTitle');

  var suggestions = [
    'skeld browser',
    'настройки оформления',
    'менеджер загрузок',
    'youtube полноэкранный режим'
  ];

  function hideSuggestions() {
    suggestionsBox.classList.remove('open');
  }

  function renderSuggestions(list) {
    suggestionsBox.textContent = '';
    list.forEach(function (text) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pw-sug';
      btn.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg><span></span>';
      $('span', btn).textContent = text;
      btn.addEventListener('mousedown', function (event) { event.preventDefault(); });
      btn.addEventListener('click', function () {
        renderSearch(text);
        hideSuggestions();
      });
      suggestionsBox.appendChild(btn);
    });
  }

  function renderSearch(query) {
    var value = String(query || '').trim() || 'skeld browser';
    searchInput.value = value;
    resultsQuery.textContent = 'Результаты по запросу «' + value + '»';
    startView.classList.add('hidden');
    resultsView.classList.remove('hidden');
    tabTitle.textContent = value;
    hideSuggestions();
  }

  function showStart() {
    resultsView.classList.add('hidden');
    startView.classList.remove('hidden');
    tabTitle.textContent = 'Новая вкладка';
    searchInput.value = '';
    hideSuggestions();
  }

  searchInput.addEventListener('focus', function () {
    renderSuggestions(suggestions);
    suggestionsBox.classList.add('open');
  });

  searchInput.addEventListener('input', function () {
    var query = searchInput.value.trim().toLowerCase();
    var list = query
      ? suggestions.filter(function (item) { return item.indexOf(query) !== -1; })
      : suggestions;
    renderSuggestions(list);
    suggestionsBox.classList.toggle('open', list.length > 0);
  });

  searchInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      renderSearch(searchInput.value);
    } else if (event.key === 'Escape') {
      hideSuggestions();
      searchInput.blur();
    }
  });

  $('#pwResultsBack').addEventListener('click', showStart);
  $('.pw-tab-add').addEventListener('click', function () {
    showStart();
    searchInput.focus();
  });

  $$('.pw-tile').forEach(function (tile) {
    tile.addEventListener('click', function () { renderSearch(tile.dataset.fill); });
  });

  // Кольцевой индикатор загрузки
  var downloadButton = $('#pwDownloadBtn');
  var downloadRing = $('#pwDlRing');
  var ringLength = 2 * Math.PI * 15;
  var downloadTimer = null;

  function setRing(percent) {
    downloadRing.style.strokeDashoffset = String(ringLength * (1 - percent / 100));
  }
  setRing(68);

  downloadButton.addEventListener('click', function () {
    if (downloadTimer) return;
    var percent = 0;
    downloadButton.title = 'Загрузка…';
    downloadTimer = window.setInterval(function () {
      percent = Math.min(100, percent + 4 + Math.random() * 6);
      setRing(percent);
      if (percent >= 100) {
        window.clearInterval(downloadTimer);
        downloadTimer = null;
        downloadButton.title = 'Загрузка завершена';
        window.setTimeout(function () {
          setRing(68);
          downloadButton.title = 'Загрузки';
        }, 1600);
      }
    }, 140);
  });

  // Клик вне интерактивных зон
  document.addEventListener('click', function (event) {
    if (!event.target.closest('.site-header')) closeMobileNav();
    if (!event.target.closest('.pw-address')) hideSuggestions();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      closeMobileNav();
      hideSuggestions();
    }
  });
})();
