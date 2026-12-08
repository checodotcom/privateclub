/* ===========================
   PRIVATE CLUB — Desktop window manager
   Each section opens in a draggable window (an iframe of the real page),
   with a button in the taskbar to minimize / restore it.
   =========================== */
(function () {
  'use strict';

  var SECTIONS = {
    home:        { title: 'Inicio',          url: '/home/' },
    posts:       { title: 'Todos los posts', url: '/posts/' },
    albumes:     { title: 'Álbumes',         url: '/albumes/' },
    selecciones: { title: 'Selecciones',     url: '/selecciones/' },
    about:       { title: 'Acerca de',       url: '/about/' },
    correo:      { title: 'Contactar',       url: '/contactar/', windowKey: 'correo' },
    mensajes:    { title: 'Mensajes',        url: '/mensajes/' },
    radio:       { title: 'Radio',           url: '/radio/', windowKey: 'radio' }
  };

  var embedded = window.top !== window.self;
  var shellRoot = document.getElementById('desktop-windows');

  // A page loaded inside a window must never render the desktop shell itself.
  if (embedded) {
    if (location.pathname === '/') location.replace('/home/');
    return;
  }

  // Standalone page (post opened from a direct link): icons hand off to the desktop.
  if (!shellRoot) {
    document.querySelectorAll('.desktop-icon[data-section]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (!isPlainClick(e)) return;
        e.preventDefault();
        location.href = '/#' + a.dataset.section;
      });
    });
    return;
  }

  /* ---------- Desktop shell ---------- */
  var taskbar = document.getElementById('taskbar-windows');
  var mobile = window.matchMedia('(max-width: 700px)');
  var iconNav = document.querySelector('.desktop-icons');
  var icons = document.querySelectorAll('.desktop-icon[data-section]');
  var wins = {};
  var zTop = 100;
  var opened = 0;

  function sectionForPath(path) {
    if (path === '/contactar/') return 'correo';
    if (path === '/radio/') return 'radio';
    if (path.indexOf('/albumes') === 0) return 'albumes';
    if (path.indexOf('/selecciones') === 0) return 'selecciones';
    if (path.indexOf('/about') === 0) return 'about';
    if (path.indexOf('/mensajes') === 0) return 'mensajes';
    if (path.indexOf('/home') === 0) return 'home';
    return 'posts';
  }

  function el(tag, cls, attrs) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    for (var k in (attrs || {})) n.setAttribute(k, attrs[k]);
    return n;
  }

  function iconImg(key, size) {
    return el('img', size === 16 ? 'titlebar-icon' : '', {
      src: '/img/icons/' + key + '.svg', alt: '', width: size, height: size
    });
  }

  function cleanTitle(t) { return (t || '').replace(/\s+—\s+privateclub\s*$/i, ''); }

  function create(key, path) {
    var sec = SECTIONS[key];
    // Contact and Radio keep their own windows so drafts and playback survive navigation.
    var w = { key: sec.windowKey || 'main', minimized: false, stack: [], goingBack: false };

    w.el = el('section', 'window app-window', { role: 'dialog', 'aria-label': sec.title, tabindex: '-1' });
    var bar = el('div', 'window-titlebar');
    var title = el('span', 'app-title');
    w.backBtn = el('button', 'titlebar-btn titlebar-back', { type: 'button', 'data-act': 'back', 'aria-label': 'Atrás', disabled: '' });
    w.backBtn.textContent = '◄';
    title.appendChild(w.backBtn);
    w.titleIcon = iconImg(key, 16);
    w.titleIcon.hidden = key === 'home';
    title.appendChild(w.titleIcon);
    w.titleText = el('span', 'app-title-text');
    w.titleText.textContent = sec.title;
    title.appendChild(w.titleText);

    var controls = el('div', 'titlebar-controls');
    [['min', '_', 'Minimizar'], ['max', '□', 'Maximizar'], ['close', '✕', 'Cerrar']].forEach(function (b) {
      var btn = el('button', 'titlebar-btn', { type: 'button', 'data-act': b[0], 'aria-label': b[2] });
      btn.textContent = b[1];
      controls.appendChild(btn);
    });
    bar.appendChild(title);
    bar.appendChild(controls);

    var body = el('div', 'app-body');
    // No allow-top-navigation: a page inside a window can never redirect the desktop itself
    w.iframe = el('iframe', '', {
      title: sec.title,
      src: path || sec.url,
      sandbox: 'allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms'
    });
    body.appendChild(w.iframe);
    w.el.appendChild(bar);
    w.el.appendChild(body);
    w.grip = el('button', 'window-resize-grip', {
      type: 'button',
      'aria-label': 'Cambiar tamaño de ventana',
      'aria-describedby': 'window-resize-instructions'
    });
    w.el.appendChild(w.grip);

    // Position: cascade from the top-left, sized to the viewport
    var vw = shellRoot.clientWidth, vh = shellRoot.clientHeight;
    var width = Math.min(880, vw - 150), height = Math.min(600, vh - 40);
    if (key === 'correo') {
      width = Math.min(620, vw - 32);
      height = Math.min(456, vh - 16);
      w.backBtn.hidden = true;
    }
    if (key === 'radio') {
      width = Math.min(332, vw - 32);
      w.el.classList.add('app-window--radio');
      w.backBtn.hidden = true;
    }
    var step = (opened++ % 8) * 28;
    w.el.style.width = width + 'px';
    w.el.style.height = height + 'px';
    w.baseHeight = height;
    w.el.style.left = Math.min(130 + step, Math.max(vw - width - 10, 0)) + 'px';
    w.el.style.top = Math.min(18 + step, Math.max(vh - height - 6, 0)) + 'px';

    // Taskbar button
    w.btn = el('button', 'taskbar-item', { type: 'button' });
    w.btnIcon = iconImg(key, 16);
    w.btn.appendChild(w.btnIcon);
    w.btnText = el('span');
    w.btnText.textContent = sec.title;
    w.btn.appendChild(w.btnText);
    taskbar.appendChild(w.btn);

    shellRoot.appendChild(w.el);
    wins[w.key] = w;
    bind(w);
    return w;
  }

  function setSection(w, key) {
    if (w.section === key) return;
    w.section = key;
    w.titleIcon.hidden = key === 'home';
    w.titleIcon.src = w.btnIcon.src = '/img/icons/' + key + '.svg';
  }

  function navigate(w, path) {
    if (w.stack[w.stack.length - 1] === path || w.iframe.getAttribute('src') === path && !w.stack.length) return;
    w.iframe.src = path;
  }

  function goBack(w) {
    if (w.stack.length < 2) return;
    w.stack.pop();
    w.goingBack = true;
    w.iframe.src = w.stack[w.stack.length - 1];
  }

  function syncBack(w) {
    if (w.stack.length > 1) w.backBtn.removeAttribute('disabled');
    else w.backBtn.setAttribute('disabled', '');
  }

  // Short sections get a window only as tall as their content.
  var FIT = { mensajes: true, radio: true };
  function fitHeight(w, doc) {
    var fit = !!FIT[w.section];
    w.el.classList.toggle('is-fit', fit);
    var h = w.baseHeight;
    if (fit) {
      var content = doc.querySelector('.desktop') || doc.body;
      var chrome = w.el.offsetHeight - w.iframe.offsetHeight;
      h = Math.min(content.offsetHeight + chrome + 4, w.baseHeight);
    }
    w.fitH = h;
    w.el.style.setProperty('--fit-h', h + 'px');
    if (!mobile.matches && !w.manualSize) {
      w.el.style.height = h + 'px';
      fitToDesktop(w);
    }
  }

  function setTitle(w, text) {
    if (!text) return;
    w.titleText.textContent = text;
    w.btnText.textContent = text;
    w.el.setAttribute('aria-label', text);
  }

  function bind(w) {
    // Keep the window title in sync with the page shown inside it
    w.iframe.addEventListener('load', function () {
      w.statusBar?.remove();
      w.statusBar = null;
      try {
        var doc = w.iframe.contentDocument;
        var frameLocation = w.iframe.contentWindow.location;
        var here = frameLocation.pathname + frameLocation.search + frameLocation.hash;
        if (w.goingBack) w.goingBack = false;
        else if (w.stack[w.stack.length - 1] !== here) w.stack.push(here);
        setSection(w, sectionForPath(frameLocation.pathname));
        w.statusBar = doc.querySelector('[data-desktop-status]');
        if (w.statusBar) w.grip.before(w.statusBar);
        doc.addEventListener('focusin', function () { activate(w); });
        var correo = doc.querySelector('[data-open-correo]');
        if (correo) correo.addEventListener('click', function (event) {
          if (!isPlainClick(event)) return;
          event.preventDefault();
          open('correo', null, correo);
        });
        syncBack(w);
        fitHeight(w, doc);
        setTitle(w, cleanTitle(doc.title));
        if (w.el.classList.contains('is-active')) rememberPath(here);
        doc.querySelectorAll('a[href]').forEach(function (a) {
          if (a.origin && a.origin !== location.origin && !a.target) {
            a.target = '_blank';
            a.rel = 'noopener';
          }
        });
      } catch (e) { /* cross-origin: keep the section title */ }
    });

    w.el.addEventListener('pointerdown', function () { activate(w); });
    w.el.addEventListener('focusin', function () { activate(w); });

    w.backBtn.addEventListener('click', function () { goBack(w); });

    w.el.querySelector('.titlebar-controls').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'min') minimize(w);
      else if (b.dataset.act === 'max') toggleMax(w);
      else closeWin(w);
    });

    var bar = w.el.querySelector('.window-titlebar');
    bar.addEventListener('dblclick', function (e) {
      if (!e.target.closest('.titlebar-btn')) toggleMax(w);
    });
    bar.addEventListener('pointerdown', function (e) { startDrag(w, e); });
    bindResize(w);

    w.btn.addEventListener('click', function () {
      if (w.minimized) restore(w, true);
      else if (w.el.classList.contains('is-active')) minimize(w);
      else { activate(w); w.el.focus(); }
    });
  }

  function activate(w) {
    if (w.minimized || w.el.classList.contains('is-active')) return;
    Object.keys(wins).forEach(function (k) {
      var on = wins[k] === w;
      wins[k].el.classList.toggle('is-active', on);
      wins[k].btn.classList.toggle('is-active', on);
    });
    w.el.style.zIndex = ++zTop;
    iconNav.inert = w.el.classList.contains('is-max');
    rememberPath(w.stack[w.stack.length - 1] || w.iframe.getAttribute('src'));
  }

  /* Windows 95 style zoom: a dotted outline steps from one rectangle to another */
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var STEPS = 9, STEP_MS = 18;

  function zoomOutline(from, to, done) {
    if (reduceMotion.matches || !from || !to) { done(); return; }
    var box = el('div', 'zoom-outline');
    document.body.appendChild(box);
    var i = 0;
    (function frame() {
      i++;
      var t = i / STEPS;
      box.style.left = (from.left + (to.left - from.left) * t) + 'px';
      box.style.top = (from.top + (to.top - from.top) * t) + 'px';
      box.style.width = (from.width + (to.width - from.width) * t) + 'px';
      box.style.height = (from.height + (to.height - from.height) * t) + 'px';
      if (i < STEPS) setTimeout(frame, STEP_MS);
      else { box.remove(); done(); }
    })();
  }

  function restore(w, moveFocus) {
    if (!w.minimized) return;
    w.minimized = false;
    w.el.hidden = false;
    fitToDesktop(w);
    activate(w);
    var previousFocus = document.activeElement;
    var to = w.el.getBoundingClientRect();
    w.el.style.visibility = 'hidden';
    zoomOutline(w.btn.getBoundingClientRect(), to, function () {
      w.el.style.visibility = '';
      if (moveFocus && w.el.classList.contains('is-active') && document.activeElement === previousFocus) w.el.focus();
    });
  }

  function minimize(w) {
    var from = w.el.getBoundingClientRect();
    w.minimized = true;
    w.el.hidden = true;
    w.el.classList.remove('is-active');
    w.btn.classList.remove('is-active');
    activateTopmost();
    w.btn.focus();
    zoomOutline(from, w.btn.getBoundingClientRect(), function () {});
  }

  function toggleMax(w) {
    if (w.zooming) return;
    var from = w.el.getBoundingClientRect();
    w.el.classList.toggle('is-max');
    var max = w.el.classList.contains('is-max');
    iconNav.inert = max;
    var btn = w.el.querySelector('[data-act="max"]');
    btn.textContent = max ? '❐' : '□';
    btn.setAttribute('aria-label', max ? 'Restaurar' : 'Maximizar');
    if (!max) fitToDesktop(w);
    if (mobile.matches) return;
    var to = w.el.getBoundingClientRect();
    w.zooming = true;
    zoomOutline(from, to, function () {
      w.zooming = false;
    });
  }

  function closeWin(w) {
    w.el.remove();
    w.btn.remove();
    delete wins[w.key];
    var next = activateTopmost();
    if (w.trigger && w.trigger.isConnected && !w.trigger.closest('[inert]')) w.trigger.focus();
    else if (next) next.el.focus();
    else document.getElementById('start-btn').focus();
  }

  function activateTopmost() {
    var best = null;
    Object.keys(wins).forEach(function (k) {
      var c = wins[k];
      if (!c.minimized && (!best || +c.el.style.zIndex > +best.el.style.zIndex)) best = c;
    });
    if (best) activate(best);
    else {
      iconNav.inert = false;
      rememberPath('');
    }
    return best;
  }

  function trackPointer(w, event, update) {
    var handle = event.currentTarget;
    var pointer = event.pointerId;
    var startX = event.clientX;
    var startY = event.clientY;
    handle.setPointerCapture(pointer);
    w.el.classList.add('is-dragging');

    function move(event) {
      if (event.pointerId === pointer) update(event.clientX - startX, event.clientY - startY);
    }
    function finish(event) {
      if (event.pointerId !== pointer) return;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('lostpointercapture', finish);
      w.el.classList.remove('is-dragging');
    }
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', finish);
  }

  function clamp(value, lower, upper) {
    return Math.min(Math.max(value, lower), upper);
  }

  function setPosition(w, x, y) {
    w.el.style.left = clamp(x, 0, Math.max(0, shellRoot.clientWidth - w.el.offsetWidth)) + 'px';
    w.el.style.top = clamp(y, 0, Math.max(0, shellRoot.clientHeight - w.el.offsetHeight)) + 'px';
  }

  function fitToDesktop(w) {
    if (mobile.matches || w.minimized || w.el.classList.contains('is-max')) return;
    setPosition(w, w.el.offsetLeft, w.el.offsetTop);
  }

  function startDrag(w, event) {
    if (event.button !== 0 || !event.isPrimary || event.target.closest('.titlebar-btn') ||
        w.el.classList.contains('is-max') || mobile.matches) return;
    var x = w.el.offsetLeft;
    var y = w.el.offsetTop;
    trackPointer(w, event, function (dx, dy) { setPosition(w, x + dx, y + dy); });
  }

  function setSize(w, width, height) {
    var bounds = getComputedStyle(w.el);
    w.manualSize = true;
    w.el.style.width = clamp(width, parseFloat(bounds.minWidth), shellRoot.clientWidth - w.el.offsetLeft) + 'px';
    w.el.style.height = clamp(height, parseFloat(bounds.minHeight), shellRoot.clientHeight - w.el.offsetTop) + 'px';
  }

  function bindResize(w) {
    w.grip.addEventListener('pointerdown', function (event) {
      if (event.button !== 0 || !event.isPrimary) return;
      var width = w.el.offsetWidth;
      var height = w.el.offsetHeight;
      trackPointer(w, event, function (dx, dy) { setSize(w, width + dx, height + dy); });
    });
    w.grip.addEventListener('keydown', function (event) {
      var step = event.shiftKey ? 32 : 8;
      var x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
      var y = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
      if (!x && !y) return;
      event.preventDefault();
      setSize(w, w.el.offsetWidth + step * x, w.el.offsetHeight + step * y);
    });
  }

  window.addEventListener('resize', function () {
    Object.values(wins).forEach(fitToDesktop);
  });

  function open(key, path, trigger) {
    var w = wins[SECTIONS[key].windowKey || 'main'];
    if (!w) w = create(key, path);
    else if (w.key === 'main') navigate(w, path || SECTIONS[key].url);
    w.trigger = trigger || Array.from(icons).find(function (icon) { return icon.dataset.section === key; });
    if (w.minimized) restore(w, true);
    else {
      activate(w);
      w.el.focus();
    }
  }

  function isPlainClick(event) {
    return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
  }

  icons.forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      open(a.dataset.section, null, a);
    });
  });

  // Deep link: /#posts  or  /#/posts/some-post/
  // Only same-origin paths of our own sections may be loaded into a window
  // (blocks hashes like "//evil.example" or "/\evil.example").
  function safePath(raw) {
    var u;
    try { u = new URL(raw, location.origin); } catch (e) { return null; }
    if (u.origin !== location.origin) return null;
    if (!/^\/(posts|albumes|selecciones|about|mensajes|home|tags)\//.test(u.pathname) &&
        u.pathname !== '/radio/' && u.pathname !== '/contactar/') return null;
    return u;
  }

  function openFromHash() {
    var hash;
    try { hash = decodeURIComponent(location.hash.slice(1)); } catch (error) { return; }
    if (!hash) return;
    if (hash.charAt(0) === '/') {
      var u = safePath(hash);
      if (u) open(sectionForPath(u.pathname), u.pathname + u.search + u.hash);
    } else if (Object.hasOwn(SECTIONS, hash)) open(hash);
  }

  function rememberPath(path) {
    var hash = path ? '#' + encodeURI(path) : '';
    if (location.hash !== hash) history.replaceState(history.state, '', location.pathname + location.search + hash);
  }
  window.addEventListener('hashchange', openFromHash);
  openFromHash();
})();
