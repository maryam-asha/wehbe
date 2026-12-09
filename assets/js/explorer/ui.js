/* WEHBE AUTO SERVICES · 3D parts explorer · interface
   Builds and updates the DOM around the 3D canvas: heading, showcase caption, hover label,
   selection panel with store links, the category list (kept in sync with the 3D selection),
   loader, toast and the no-3D fallback.
   It knows nothing about three.js: explorer.js wires it to the scene through callbacks. */
(function () {
  'use strict';

  var ICONS = {
    arrow: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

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
    nav.appendChild(h('p', 'wbx-cats-h', '<span>Part categories</span><span>' + (cat.categories.length < 10 ? '0' : '') + cat.categories.length + '</span>'));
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
        '<svg viewBox="-2 -2 60 44" aria-hidden="true"><g transform="skewX(-10)"><polygon points="0,0 10,0 16,15 22,0 32,0 16,40" fill="#10233F"/>' +
        '<polygon points="24,0 34,0 40,15 46,0 56,0 40,40" fill="#D62836"/></g></svg>' +
        '<span><b>WEHBE</b><small>AUTO SERVICES</small></span></a>' +
      '<a class="wbx-back" href="products.html">Parts catalog' + ICONS.arrow + '</a>');

    var loader = h('div', 'wbx-loader', '<span class="wbx-loader-bar"><i></i></span><span class="wbx-loader-txt">Loading the 3D car…</span>');
    loader.setAttribute('role', 'status');
    var tip = h('div', 'wbx-tip'); tip.setAttribute('aria-hidden', 'true');
    var toast = h('div', 'wbx-toast'); toast.setAttribute('aria-live', 'polite');

    // showcase caption: what is on show, the parts inside it (lit one by one), progress, a scroll cue and skip
    var tourEl = h('div', 'wbx-tour',
      '<p class="wbx-tour-k"><span class="wbx-tour-kt"></span><span class="wbx-tour-n"></span></p>' +
      '<div class="wbx-tour-body"><h2 class="wbx-tour-t"></h2><p class="wbx-tour-s"></p></div>' +
      '<ol class="wbx-tour-parts" aria-label="Parts in this category"></ol>' +
      '<span class="wbx-tour-bar" aria-hidden="true"><i></i></span>' +
      '<button type="button" class="wbx-tour-skip">Skip the tour<span aria-hidden="true"> ×</span></button>');
    tourEl.hidden = true;
    tourEl.querySelector('.wbx-tour-skip').addEventListener('click', function () { cb.onSkipTour && cb.onSkipTour(); });
    var tourBar = tourEl.querySelector('.wbx-tour-bar i'), tourParts = tourEl.querySelector('.wbx-tour-parts'), tourHideT = 0, tourSlug = null, tourKey = '';

    // scroll cue: invites the scroll once the automatic pass is over
    var cue = h('p', 'wbx-cue', '<i aria-hidden="true"></i><span>Scroll to take it apart</span>'); cue.hidden = true;
    var panel = h('aside', 'wbx-panel'); panel.setAttribute('aria-live', 'polite'); panel.hidden = true;
    panel.setAttribute('aria-label', 'Selected part');

    stageEl.appendChild(gl); stageEl.appendChild(bar); stageEl.appendChild(side); stageEl.appendChild(loader); stageEl.appendChild(tip);
    stageEl.appendChild(toast); stageEl.appendChild(cue); stageEl.appendChild(tourEl); stageEl.appendChild(panel);
    var below = h('div', 'wbx-below');
    // scroll track: while the tour is on, it is taller than the stage and the stage sticks inside it
    var track = h('div', 'wbx-track'); track.appendChild(stageEl);
    root.appendChild(track); root.appendChild(below);
    host.appendChild(root);

    // phones: the category list becomes a chip rail at the bottom of the stage
    var mq = window.matchMedia('(max-width: 899px)');
    function placeNav() { (mq.matches ? stageEl : side).appendChild(nav); }
    placeNav();
    if (mq.addEventListener) mq.addEventListener('change', placeNav); else mq.addListener(placeNav);

    var toastT = 0;
    var ui = {
      root: root, gl: gl, stage: stageEl, isPhone: function () { return mq.matches; },
      // widths covered by the list (left) and the panel (right), margins included
      sideWidth: function () { return mq.matches ? 0 : side.getBoundingClientRect().right - stageEl.getBoundingClientRect().left + 24; },
      panelWidth: function () {
        if (mq.matches) return 0;
        // the open card, or else the tour caption, takes the right-hand side
        var el = !panel.hidden ? panel : (root.classList.contains('is-touring') && !tourEl.hidden ? tourEl : null);
        return el ? stageEl.getBoundingClientRect().right - el.getBoundingClientRect().left + 24 : 0;
      },
      /** space taken at the top (bar, or the heading on phones) and bottom (controls) of the stage */
      chrome: function () {
        var r = stageEl.getBoundingClientRect(), top = bar.offsetHeight;
        if (mq.matches) top = Math.max(top, side.getBoundingClientRect().bottom - r.top);
        var bottom = 24;
        if (mq.matches && nav.parentNode === stageEl) { var n = nav.getBoundingClientRect(); if (n.height) bottom = Math.max(bottom, r.bottom - n.top + 6); }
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
      /** tour caption: null hides it; { kicker, n, total, title, sub, parts: [names], cue } shows / updates it.
          Text and the parts list are only rebuilt (with their entrance animation) when the step changes. */
      tour: function (info) {
        clearTimeout(tourHideT);
        root.classList.toggle('is-touring', !!info);
        root.classList.toggle('has-caption', !!info);
        if (!info) { tourEl.classList.remove('is-on'); tourKey = ''; tourHideT = setTimeout(function () { tourEl.hidden = true; }, 400); return; }
        tourEl.hidden = false;
        var key = info.title + '|' + (info.sub || '') + '|' + (info.parts || []).join(',');
        if (key === tourKey) return;
        tourKey = key;
        tourEl.querySelector('.wbx-tour-kt').textContent = info.kicker || 'Now showing';
        tourEl.querySelector('.wbx-tour-n').textContent = info.n ? (info.n < 10 ? '0' : '') + info.n + ' / ' + (info.total < 10 ? '0' : '') + info.total : '';
        tourEl.querySelector('.wbx-tour-t').textContent = info.title;
        tourEl.querySelector('.wbx-tour-s').textContent = info.sub || '';
        tourParts.innerHTML = (info.parts || []).map(function (p, i) { return '<li style="--i:' + i + '"><span>' + esc(p) + '</span></li>'; }).join('');
        tourParts.hidden = !(info.parts && info.parts.length);
        var body = tourEl.querySelector('.wbx-tour-body');
        [body, tourParts].forEach(function (e) { e.classList.remove('is-swap'); void e.offsetWidth; e.classList.add('is-swap'); });
        requestAnimationFrame(function () { tourEl.classList.add('is-on'); });
      },
      /** shows / hides the scroll cue (fades both ways) */
      scrollCue: function (on) {
        if (on) { cue.hidden = false; requestAnimationFrame(function () { cue.classList.add('is-on'); }); }
        else if (!cue.hidden) { cue.classList.remove('is-on'); setTimeout(function () { if (!cue.classList.contains('is-on')) cue.hidden = true; }, 450); }
      },
      /** the tour runs without a caption (the automatic pass) */
      setTouring: function (on) { root.classList.toggle('is-touring', !!on); },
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
      /** marks the part chosen in the category card */
      markPart: function (id) {
        Array.prototype.forEach.call(panel.querySelectorAll('.wbx-chips button'), function (b) { b.setAttribute('aria-pressed', b.dataset.id === id ? 'true' : 'false'); });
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
            return '<li><button type="button" aria-pressed="false" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button></li>';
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
