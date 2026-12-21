    (function () {
      'use strict';

      var $ = function (id) { return document.getElementById(id); };
      var SVG_NS = 'http://www.w3.org/2000/svg';
      var hiddenClass = 'hidden';

      // ── Мастера ─────────────────────────────────────────────────────────
      var masters = [
        {
          name: 'Б. Г. Мотыч',
          image: 'assets/master-motych.png',
          hint: 'Мастер на все руки. Вызовите его, чтобы услышать мнение медведя.',
          enter: '',
          call: 'Фу, какая противная рожа!'
        },
        {
          name: 'Кроко Диллер',
          image: 'assets/master-diller.png',
          hint: 'Крокодил-подрядчик. Берётся за любой ремонт, особенно за чужой.',
          enter: '',
          call: 'А этот вообще на крокодила похож!'
        },
        {
          name: 'Пингвин Кука',
          image: 'assets/master-kuka.png',
          hint: 'Земляк из Антарктиды. Нажмите «ВЫЗВАТЬ», чтобы запустить доставку.',
          enter: 'О, нашёл! Земляк! Ну, почти земляк...',
          call: ''
        }
      ];

      var index = 0;

      function showSpeech(text) {
        $('bearText').textContent = text;
        $('speech').classList.remove(hiddenClass);
      }

      function renderMaster() {
        var m = masters[index];
        $('masterImage').src = m.image;
        $('masterImage').alt = m.name;
        $('masterName').textContent = m.name;
        $('masterHint').textContent = m.hint;
        if (m.enter) showSpeech(m.enter);
        else $('speech').classList.add(hiddenClass);
      }

      function nextMaster() {
        index = (index + 1) % masters.length;
        renderMaster();
      }

      // ── Украшения карты ─────────────────────────────────────────────────
      function svgNode(tag, attrs, text) {
        var node = document.createElementNS(SVG_NS, tag);
        Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
        if (text != null) node.textContent = text;
        return node;
      }

      function decorate() {
        var forest = $('forestDecor');
        var trees = [
          [46, 118], [104, 100], [168, 126], [236, 96], [300, 122], [368, 98],
          [434, 126], [500, 100], [566, 128], [700, 118], [760, 96], [30, 66],
          [212, 62], [402, 64], [744, 54]
        ];
        trees.forEach(function (p, i) {
          forest.appendChild(svgNode('text', {
            x: p[0], y: p[1], 'text-anchor': 'middle', 'font-size': i % 3 === 0 ? 34 : 27,
            'font-family': 'Segoe UI Emoji, Apple Color Emoji, sans-serif', opacity: '.95'
          }, i % 4 === 0 ? '🌳' : '🌲'));
        });

        var ocean = $('oceanDecor');
        for (var row = 0; row < 4; row++) {
          for (var col = 0; col < 9; col++) {
            ocean.appendChild(svgNode('path', {
              d: 'M ' + (24 + col * 88) + ' ' + (196 + row * 42) + ' q 12 -8 24 0 t 24 0',
              fill: 'none', stroke: '#cbe9ff', 'stroke-width': 3, 'stroke-linecap': 'round',
              opacity: row % 2 ? '.45' : '.65'
            }));
          }
        }

        var ice = $('iceDecor');
        [[70, 410], [270, 428], [470, 406], [690, 424]].forEach(function (p, i) {
          ice.appendChild(svgNode('text', {
            x: p[0], y: p[1], 'text-anchor': 'middle', 'font-size': i % 2 ? 30 : 24,
            'font-family': 'Segoe UI Emoji, Apple Color Emoji, sans-serif'
          }, '🧊'));
        });
        ice.appendChild(svgNode('text', {
          x: 150, y: 452, 'text-anchor': 'middle', 'font-size': 22,
          'font-family': 'Segoe UI Emoji, Apple Color Emoji, sans-serif'
        }, '🐧🐧'));
      }

      // ── Анимация маршрута ───────────────────────────────────────────────
      var SEA_MS = 2800;
      var LAND_MS = 1700;
      var SEA_SHARE = 0.62;
      var marker = $('marker');
      var markerIcon = $('markerIcon');
      var suitcase = $('suitcase');
      var seaPath = $('routeSea');
      var landPath = $('routeLand');
      var seaProgress = $('seaProgress');
      var landProgress = $('landProgress');
      var statusText = $('statusText');
      var statusDot = $('statusDot');
      var progressFill = $('progressFill');
      var finale = $('finale');
      var raf = 0;
      var runToken = 0;

      function prepareProgress(path, progress) {
        var len = path.getTotalLength();
        progress.style.strokeDasharray = len + ' ' + len;
        progress.style.strokeDashoffset = String(len);
      }

      function ease(t) {
        return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      }

      function setProgress(value) {
        progressFill.style.width = (Math.max(0, Math.min(1, value)) * 100).toFixed(1) + '%';
      }

      function moveMarker(path, progress, len, p, now, bob) {
        var pt = path.getPointAtLength(len * p);
        var y = pt.y + (bob ? Math.sin(now / 110) * 2.2 : -Math.abs(Math.sin(now / 65)) * 2.8);
        marker.setAttribute('transform', 'translate(' + pt.x.toFixed(2) + ',' + y.toFixed(2) + ')');
        progress.style.strokeDashoffset = String(len * (1 - p));
      }

      function animateLeg(token, path, progress, duration, sharedFrom, sharedTo, bob, done) {
        var len = path.getTotalLength();
        var start = performance.now();

        function frame(now) {
          if (token !== runToken) return;
          var t = Math.min(1, (now - start) / duration);
          var p = ease(t);
          moveMarker(path, progress, len, p, now, bob);
          setProgress(sharedFrom + (sharedTo - sharedFrom) * p);
          if (t < 1) raf = requestAnimationFrame(frame);
          else done();
        }

        raf = requestAnimationFrame(frame);
      }

      function showSea(token) {
        markerIcon.textContent = '🚢';
        markerIcon.setAttribute('font-size', '34');
        suitcase.classList.add(hiddenClass);
        statusText.textContent = '🚢 Кука плывёт на корабле из Антарктики...';
        statusDot.style.background = '#e8b93b';
        animateLeg(token, seaPath, seaProgress, SEA_MS, 0, SEA_SHARE, true, function () {
          if (token !== runToken) return;
          showLand(token);
        });
      }

      function showLand(token) {
        markerIcon.textContent = '🐧🏍️';
        markerIcon.setAttribute('font-size', '29');
        suitcase.classList.remove(hiddenClass);
        statusText.textContent = '🏍️ Кука мчит на квадроцикле с инструментами...';
        statusDot.style.background = '#5f8f42';
        animateLeg(token, landPath, landProgress, LAND_MS, SEA_SHARE, 1, false, function () {
          if (token !== runToken) return;
          statusText.textContent = '✅ Кука у Домика Медведя!';
          statusDot.style.background = '#4c8f2f';
          statusDot.style.animation = 'none';
          finale.classList.remove(hiddenClass);
        });
      }

      function startTracking() {
        runToken++;
        var token = runToken;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        $('catalog').classList.add(hiddenClass);
        $('tracking').classList.remove(hiddenClass);
        finale.classList.add(hiddenClass);
        statusDot.style.animation = '';
        statusDot.style.background = '#e8b93b';
        prepareProgress(seaPath, seaProgress);
        prepareProgress(landPath, landProgress);
        setProgress(0);
        showSea(token);
      }

      function backToMasters() {
        runToken++;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        $('tracking').classList.add(hiddenClass);
        finale.classList.add(hiddenClass);
        $('catalog').classList.remove(hiddenClass);
      }

      // ── События ─────────────────────────────────────────────────────────
      $('callBtn').addEventListener('click', function () {
        var m = masters[index];
        if (m.call) showSpeech(m.call);
        else if (index === 2) startTracking();
      });

      $('nextBtn').addEventListener('click', nextMaster);
      $('backToCatalog').addEventListener('click', backToMasters);
      $('backFromFinale').addEventListener('click', backToMasters);
      $('replay').addEventListener('click', startTracking);

      decorate();
      prepareProgress(seaPath, seaProgress);
      prepareProgress(landPath, landProgress);
      marker.setAttribute('transform', 'translate(150,410)');
      renderMaster();
    })();
  
