/* WEHBE AUTO SERVICES · 3D parts explorer · interface
   Builds and updates the DOM around the 3D canvas: heading, "Explore the car" action,
   mode switch, zoom/reset tools, hover label, selection panel with store links, the
   category list (kept in sync with the 3D selection), loader, toast and the no-3D fallback.
   It knows nothing about three.js: explorer.js wires it to the scene through callbacks. */
(function () {
  'use strict';

  var ICONS = {
    complete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15.5h18M4.5 15.5l1.8-4.3c.4-.9 1.2-1.4 2.1-1.4h7.2c.9 0 1.7.5 2.1 1.3l2.2 4.4M5 15.5v2h3v-2M16 15.5v2h3v-2"/></svg>',
    transparent: '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke-dasharray="2 2" d="M3 15.5h18M4.5 15.5l1.8-4.3c.4-.9 1.2-1.4 2.1-1.4h7.2c.9 0 1.7.5 2.1 1.3l2.2 4.4"/><circle cx="12" cy="13" r="2.4"/></svg>',
    exploded: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6v4H9zM3 11h5v4H3zM16 11h5v4h-5zM9 18h6v3H9zM12 8v2M8 13h1M15 13h1M12 16v2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
    reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/></svg>',
    arrow: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  var MODE_LABEL = { complete: 'Complete', transparent: 'Transparent', exploded: 'Exploded' };

  function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function create(host, opts) {
    var cat = WBX.catalog, cb = opts || {};
    var root = h('div', 'wbx is-intro');
    var stageEl = h('div', 'wbx-stage');
    var gl = h('div', 'wbx-gl');
    var side = h('div', 'wbx-side');
    var head = h('header', 'wbx-head',
      '<p class="wbx-kicker">3D parts explorer</p>' +
      '<h1 class="wbx-title">Explore<br>the car</h1>' +
      '<p class="wbx-lede">Turn it, look inside, take it apart. Pick any part to find it in our catalog.</p>');
    var nav = h('nav', 'wbx-cats'); nav.setAttribute('aria-label', 'Part categories');
    nav.appendChild(h('p', 'wbx-cats-h', 'Categories'));
    var ul = h('ul'); nav.appendChild(ul);
    var catBtns = {};
    cat.categories.forEach(function (c) {
      var li = h('li'), b = h('button', 'wbx-cat', '<span>' + esc(c.en) + '</span><i aria-hidden="true"></i>');
      b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.dataset.slug = c.slug;
      b.addEventListener('click', function () { cb.onCategory && cb.onCategory(c.slug); });
      b.addEventListener('mouseenter', function () { cb.onCategoryHover && cb.onCategoryHover(c.slug); });
      b.addEventListener('mouseleave', function () { cb.onCategoryHover && cb.onCategoryHover(null); });
      li.appendChild(b); ul.appendChild(li); catBtns[c.slug] = b;
    });
    side.appendChild(head); side.appendChild(nav);

    // slim brand bar: the explorer runs full screen, without the site header
    var bar = h('div', 'wbx-bar',
      '<a class="wbx-brand" href="index.html" aria-label="WEHBE AUTO SERVICES — home">' +
        '<svg viewBox="-2 -2 60 44" aria-hidden="true"><g transform="skewX(-10)"><polygon points="0,0 10,0 16,15 22,0 32,0 16,40" fill="#FFFFFF"/>' +
        '<polygon points="24,0 34,0 40,15 46,0 56,0 40,40" fill="#D62836"/></g></svg>' +
        '<span><b>WEHBE</b><small>AUTO SERVICES</small></span></a>' +
      '<a class="wbx-back" href="products.html">Parts catalog' + ICONS.arrow + '</a>');

    var loader = h('div', 'wbx-loader', '<span class="wbx-loader-bar"><i></i></span><span class="wbx-loader-txt">Loading the 3D car…</span>');
    loader.setAttribute('role', 'status');
    var tip = h('div', 'wbx-tip'); tip.setAttribute('aria-hidden', 'true');
    var toast = h('div', 'wbx-toast'); toast.setAttribute('aria-live', 'polite');

    var dock = h('div', 'wbx-dock');
    var cta = h('button', 'wbx-cta', 'Explore the car' + ICONS.arrow); cta.type = 'button';
    cta.addEventListener('click', function () { cb.onExplore && cb.onExplore(); });
    var modesEl = h('div', 'wbx-modes'); modesEl.setAttribute('role', 'radiogroup'); modesEl.setAttribute('aria-label', 'View');
    var modeBtns = {};
    ['complete', 'transparent', 'exploded'].forEach(function (m) {
      var b = h('button', 'wbx-mode', ICONS[m] + '<span>' + MODE_LABEL[m] + '</span>');
      b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', m === 'complete' ? 'true' : 'false');
      b.addEventListener('click', function () { cb.onMode && cb.onMode(m); });
      modesEl.appendChild(b); modeBtns[m] = b;
    });
    modesEl.addEventListener('keydown', function (e) {
      var order = ['complete', 'transparent', 'exploded'], cur = order.indexOf(modesEl.dataset.mode || 'complete');
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        var n = order[(cur + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
        cb.onMode && cb.onMode(n); modeBtns[n].focus();
      }
    });
    var tools = h('div', 'wbx-tools');
    function tool(icon, label, fn) { var b = h('button', 'wbx-tool', icon); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.addEventListener('click', fn); tools.appendChild(b); return b; }
    tool(ICONS.minus, 'Zoom out', function () { cb.onZoom && cb.onZoom(-1); });
    tool(ICONS.plus, 'Zoom in', function () { cb.onZoom && cb.onZoom(1); });
    tool(ICONS.play, 'Play the guided tour', function () { cb.onTour && cb.onTour(); });
    tool(ICONS.reset, 'Reset view', function () { cb.onReset && cb.onReset(); });
    dock.appendChild(cta); dock.appendChild(modesEl); dock.appendChild(tools);

    var hint = h('p', 'wbx-hint', '<span>Drag to turn</span><span class="wbx-hint-zoom">Pinch or Ctrl + scroll to zoom</span><span>Click a part</span>');

    // guided tour caption (the opening showcase); skip is always one click away
    var tourEl = h('div', 'wbx-tour',
      '<p class="wbx-tour-k"><span>Scroll to explore</span><span class="wbx-tour-n"></span></p>' +
      '<div class="wbx-tour-body"><h2 class="wbx-tour-t"></h2><p class="wbx-tour-s"></p></div>' +
      '<span class="wbx-tour-bar" aria-hidden="true"><i></i></span>' +
      '<button type="button" class="wbx-tour-skip">Skip the tour<span aria-hidden="true"> ×</span></button>');
    tourEl.hidden = true;
    tourEl.querySelector('.wbx-tour-skip').addEventListener('click', function () { cb.onSkipTour && cb.onSkipTour(); });
    var tourBar = tourEl.querySelector('.wbx-tour-bar i'), tourHideT = 0, tourSlug = null;

    var panel = h('aside', 'wbx-panel'); panel.setAttribute('aria-live', 'polite'); panel.hidden = true;
    panel.setAttribute('aria-label', 'Selected part');

    stageEl.appendChild(gl); stageEl.appendChild(bar); stageEl.appendChild(side); stageEl.appendChild(loader); stageEl.appendChild(tip);
    stageEl.appendChild(dock); stageEl.appendChild(hint); stageEl.appendChild(toast); stageEl.appendChild(tourEl); stageEl.appendChild(panel);
    var below = h('div', 'wbx-below');
    // scroll track: while the tour is on, it is taller than the stage and the stage sticks inside it
    var track = h('div', 'wbx-track'); track.appendChild(stageEl);
    root.appendChild(track); root.appendChild(below);
    host.appendChild(root);

    // phones: the category list moves under the stage, so it never covers the car
    var mq = window.matchMedia('(max-width: 899px)');
    function placeNav() { (mq.matches ? below : side).appendChild(nav); }
    placeNav();
    if (mq.addEventListener) mq.addEventListener('change', placeNav); else mq.addListener(placeNav);

    var toastT = 0;
    var ui = {
      root: root, gl: gl, stage: stageEl, isPhone: function () { return mq.matches; },
      // widths covered by the list (left) and the panel (right), margins included
      sideWidth: function () { return mq.matches ? 0 : side.getBoundingClientRect().right - stageEl.getBoundingClientRect().left + 24; },
      panelWidth: function () { return (mq.matches || panel.hidden) ? 0 : stageEl.getBoundingClientRect().right - panel.getBoundingClientRect().left + 24; },
      /** space taken at the top (bar, or the heading on phones) and bottom (controls) of the stage */
      chrome: function () {
        var r = stageEl.getBoundingClientRect(), top = bar.offsetHeight;
        if (mq.matches) top = Math.max(top, side.getBoundingClientRect().bottom - r.top);
        var d = dock.getBoundingClientRect(), bottom = d.height ? r.bottom - d.top + 8 : 24;
        return { top: top, bottom: bottom };
      },
      panelHeight: function () { return (!mq.matches || panel.hidden) ? 0 : panel.getBoundingClientRect().height; },
      progress: function (p, text) {
        loader.querySelector('i').style.transform = 'scaleX(' + Math.max(0.02, Math.min(1, p)) + ')';
        if (text) loader.querySelector('.wbx-loader-txt').textContent = text;
      },
      ready: function () { root.classList.add('is-ready'); setTimeout(function () { loader.hidden = true; }, 500); },
      setExploring: function (on) { root.classList.toggle('is-intro', !on); root.classList.toggle('is-exploring', on); },
      setMode: function (m) {
        modesEl.dataset.mode = m;
        Object.keys(modeBtns).forEach(function (k) { modeBtns[k].setAttribute('aria-checked', k === m ? 'true' : 'false'); modeBtns[k].tabIndex = k === m ? 0 : -1; });
        root.dataset.mode = m;
      },
      /** sel: null | { kind: 'part', id } | { kind: 'cat', slug }, hoverSlug for list preview */
      setSelection: function (sel) {
        var prim = null, sec = [];
        if (sel && sel.kind === 'part') { var cs = cat.catsOf(sel.id); prim = cs[0]; sec = cs.slice(1); }
        if (sel && sel.kind === 'cat') prim = sel.slug;
        Object.keys(catBtns).forEach(function (s) {
          var b = catBtns[s];
          b.setAttribute('aria-pressed', s === prim ? 'true' : 'false');
          b.classList.toggle('is-also', sec.indexOf(s) >= 0);
        });
        root.classList.toggle('has-selection', !!sel);
      },
      showTip: function (x, y, title, sub) {
        tip.innerHTML = '<b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '');
        var r = stageEl.getBoundingClientRect();
        tip.style.transform = 'translate(' + Math.round(x - r.left + 16) + 'px,' + Math.round(y - r.top + 18) + 'px)';
        tip.classList.add('is-on');
      },
      hideTip: function () { tip.classList.remove('is-on'); },
      toast: function (msg) {
        toast.textContent = msg; toast.classList.add('is-on');
        clearTimeout(toastT); toastT = setTimeout(function () { toast.classList.remove('is-on'); }, 2200);
      },
      /** tour caption: null hides it; { n, total, title, sub } shows / updates it */
      tour: function (info) {
        clearTimeout(tourHideT);
        root.classList.toggle('is-touring', !!info);
        if (!info) { tourEl.classList.remove('is-on'); tourHideT = setTimeout(function () { tourEl.hidden = true; }, 400); return; }
        tourEl.hidden = false;
        tourEl.querySelector('.wbx-tour-n').textContent = (info.n < 10 ? '0' : '') + info.n + ' / ' + (info.total < 10 ? '0' : '') + info.total;
        tourEl.querySelector('.wbx-tour-t').textContent = info.title;
        tourEl.querySelector('.wbx-tour-s').textContent = info.sub || '';
        var body = tourEl.querySelector('.wbx-tour-body');
        body.classList.remove('is-swap'); void body.offsetWidth; body.classList.add('is-swap');
        requestAnimationFrame(function () { tourEl.classList.add('is-on'); });
      },
      /** turns the scroll track on/off. lenPx: extra scroll length. Keeps the stage where it is on screen */
      setScrolly: function (on, lenPx) {
        var before = stageEl.getBoundingClientRect().top;
        root.classList.toggle('is-scrolly', !!on);
        track.style.height = on ? (stageEl.offsetHeight + lenPx) + 'px' : '';
        var after = stageEl.getBoundingClientRect().top;
        if (Math.abs(after - before) > 1) window.scrollBy(0, after - before);
      },
      /** scroll progress through the track, 0..1 */
      scrollProgress: function () {
        var r = track.getBoundingClientRect(), top = parseFloat(getComputedStyle(stageEl).top) || 0;
        var len = r.height - stageEl.offsetHeight;
        return len > 0 ? Math.max(0, Math.min(1, (top - r.top) / len)) : 0;
      },
      /** scrolls the page so the track is at progress p (0..1) */
      scrollToProgress: function (p, smooth) {
        var r = track.getBoundingClientRect(), top = parseFloat(getComputedStyle(stageEl).top) || 0;
        var y = window.scrollY + r.top - top + p * (r.height - stageEl.offsetHeight);
        window.scrollTo({ top: Math.round(y), behavior: smooth ? 'smooth' : 'auto' });
      },
      /** height of a sticky site header, so the stage sticks just under it */
      setStickyTop: function () {
        var hdr = 0;
        Array.prototype.forEach.call(document.body.querySelectorAll('header, nav, div'), function (e) {
          var cs = getComputedStyle(e);
          if ((cs.position === 'sticky' || cs.position === 'fixed') && parseFloat(cs.top) === 0 && !root.contains(e)) hdr = Math.max(hdr, e.offsetHeight);
        });
        root.style.setProperty('--wbx-top', hdr + 'px');
      },
      tourProgress: function (p) { tourBar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, p)).toFixed(4) + ')'; },
      /** lights a category in the list while the tour spotlights it */
      tourCat: function (slug) {
        if (tourSlug && catBtns[tourSlug]) catBtns[tourSlug].classList.remove('is-tour');
        tourSlug = slug;
        var b = slug && catBtns[slug]; if (!b) return;
        b.classList.add('is-tour');
        var list = b.closest('ul');
        if (list && mq.matches) list.scrollTo({ left: Math.max(0, b.parentNode.offsetLeft - 20), behavior: 'smooth' });
        else if (list && list.scrollHeight > list.clientHeight) list.scrollTo({ top: Math.max(0, b.parentNode.offsetTop - list.clientHeight / 2), behavior: 'smooth' });
      },
      closePanel: function () { panel.hidden = true; panel.innerHTML = ''; },
      showPart: function (id, related) {
        var cs = cat.catsOf(id), multi = cs.length > 1;
        var html = '<button type="button" class="wbx-close" aria-label="Close">' + ICONS.close + '</button>' +
          '<p class="wbx-p-k">Selected part</p>' +
          '<h2 class="wbx-p-name">' + esc(cat.nameOf(id)) + '</h2>' +
          '<p class="wbx-p-sub">' + (multi ? 'Listed in ' + cs.length + ' categories. Pick where to look:' : 'Find it in our catalog under:') + '</p>' +
          '<ul class="wbx-p-go">' + cs.map(function (s, i) {
            var c = cat.category(s);
            return '<li><a class="wbx-go' + (i === 0 ? ' is-primary' : '') + '" href="' + esc(cat.route(s)) + '">' +
              '<span><b>' + esc(c.en) + '</b><small>' + esc(c.blurb) + '</small></span>' + ICONS.arrow + '</a></li>';
          }).join('') + '</ul>';
        if (related > 1) html += '<button type="button" class="wbx-more">Show every ' + esc(cat.label(cs[0])) + ' part on the car</button>';
        panel.innerHTML = html; panel.hidden = false;
        panel.querySelector('.wbx-close').addEventListener('click', function () { cb.onClear && cb.onClear(); });
        var more = panel.querySelector('.wbx-more');
        if (more) more.addEventListener('click', function () { cb.onCategory && cb.onCategory(cs[0], true); });
      },
      showCategory: function (slug, parts) {
        var c = cat.category(slug);
        var html = '<button type="button" class="wbx-close" aria-label="Close">' + ICONS.close + '</button>' +
          '<p class="wbx-p-k">Category</p>' +
          '<h2 class="wbx-p-name">' + esc(c.en) + '</h2>' +
          '<p class="wbx-p-sub">' + esc(c.blurb) + '</p>' +
          '<p class="wbx-p-k wbx-p-k2">Highlighted on the car</p>' +
          '<ul class="wbx-chips">' + parts.map(function (p) {
            return '<li><button type="button" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button></li>';
          }).join('') + '</ul>' +
          '<a class="wbx-go is-primary is-solid" href="' + esc(cat.route(slug)) + '"><span><b>View ' + esc(c.en) + ' products</b></span>' + ICONS.arrow + '</a>';
        panel.innerHTML = html; panel.hidden = false;
        panel.querySelector('.wbx-close').addEventListener('click', function () { cb.onClear && cb.onClear(); });
        Array.prototype.forEach.call(panel.querySelectorAll('.wbx-chips button'), function (b) {
          b.addEventListener('click', function () { cb.onPart && cb.onPart(b.dataset.id); });
          b.addEventListener('mouseenter', function () { cb.onPartHover && cb.onPartHover(b.dataset.id); });
          b.addEventListener('mouseleave', function () { cb.onPartHover && cb.onPartHover(null); });
        });
      },
      /** no WebGL / failed load: plain category links, same store routes */
      fallback: function (reason) {
        root.classList.add('is-fallback');
        loader.hidden = true;
        var box = h('div', 'wbx-fallback',
          '<p class="wbx-p-k">3D view unavailable</p>' +
          '<h2 class="wbx-p-name">' + esc(reason || 'This device can’t show the 3D car.') + '</h2>' +
          '<p class="wbx-p-sub">Browse the same parts by category:</p>' +
          '<ul class="wbx-p-go">' + cat.categories.map(function (c) {
            return '<li><a class="wbx-go" href="' + esc(cat.route(c.slug)) + '"><span><b>' + esc(c.en) + '</b><small>' + esc(c.blurb) + '</small></span>' + ICONS.arrow + '</a></li>';
          }).join('') + '</ul>');
        gl.appendChild(box);
        // the list buttons become plain links to the store
        Object.keys(catBtns).forEach(function (s) {
          var b = catBtns[s], a = h('a', 'wbx-cat', b.innerHTML); a.href = cat.route(s);
          b.parentNode.replaceChild(a, b);
        });
      },
      dispose: function () { if (mq.removeEventListener) mq.removeEventListener('change', placeNav); if (root.parentNode) root.parentNode.removeChild(root); }
    };
    return ui;
  }

  window.WBX = window.WBX || {};
  window.WBX.ui = { create: create };
})();
