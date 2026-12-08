/* WEHBE AUTO SERVICES · 3D parts explorer · orchestrator
   WBX.explorer.mount(host, { base }) builds the interface at once, then lazy-loads three.js
   and the 3D modules with a progress bar, builds the car, and wires:
     controls -> picking -> selection state -> modes (look) + ui (panel, category list)
   The instance lives for the whole page: if the page re-renders (country switch, phone /
   desktop swap) mount() simply moves the same DOM into the new host.

   Deep links: explorer.html?cat=<slug> | ?part=<component id> | ?mode=transparent|exploded */
(function () {
  'use strict';

  var MODULES = ['materials', 'geometry', 'body', 'vehicle', 'stage', 'controls', 'modes', 'picking'];
  var instance = null;

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.async = false;
      s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function nextFrame() { return new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); }); }
  function webgl() {
    try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
    catch (e) { return false; }
  }

  function mount(host, opts) {
    if (instance) { host.appendChild(instance.ui.root); return instance; }
    opts = opts || {};
    var base = opts.base || 'assets/js/';
    var cat = WBX.catalog;
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var S = { exploring: false, mode: 'complete', sel: null, hover: null, listHover: null, userZoomed: false, tourSlug: null };
    var three = null;                                   // { THREE, stage, vehicle, controls, modes, picking }
    var tour = null;                                    // running guided tour: { steps, i, t }

    // any deliberate action takes over from the guided tour
    function act(fn) { return function () { stopTour(true); return fn.apply(null, arguments); }; }
    var ui = WBX.ui.create(host, {
      onExplore: act(function () { explore('transparent'); }),
      onMode: act(function (m) { explore(m); }),
      onZoom: act(function (d) { if (!three) return; S.userZoomed = true; d > 0 ? three.controls.zoomIn() : three.controls.zoomOut(); }),
      onReset: act(function () { reset(); }),
      onCategory: act(function (slug, force) { if (!S.exploring) explore(null); selectCategory(slug, force); }),
      onCategoryHover: function (slug) { S.listHover = slug; refreshLook(); },
      onPart: act(function (id) { selectPart(id, true); }),
      onPartHover: function (id) { S.hover = id && three ? three.vehicle.byId[id] : null; refreshLook(); },
      onClear: act(function () { clearSelection(); }),
      onTour: function () { startTour(); },
      onSkipTour: function () { stopTour(false); reset(); }
    });
    instance = { ui: ui };
    WBX.explorer.current = instance;      // handy for debugging and automated checks

    if (!webgl()) { ui.fallback(); return instance; }

    /* ---------- load & build ---------- */
    (async function () {
      try {
        ui.progress(0.05, 'Loading the 3D engine…');
        if (!window.THREE) await loadScript(base + 'three/three.min.js');
        for (var i = 0; i < MODULES.length; i++) {
          if (!WBX[MODULES[i]]) await loadScript(base + 'explorer/' + MODULES[i] + '.js');
          ui.progress(0.15 + 0.4 * (i + 1) / MODULES.length);
        }
        var THREE = window.THREE;
        ui.progress(0.6, 'Building the car…'); await nextFrame();
        WBX.geometry.init(THREE); WBX.body.init(THREE);
        var stage = WBX.stage.create(THREE, ui.gl);
        var mats = WBX.materials.create(THREE);
        ui.progress(0.72, 'Shaping the body…'); await nextFrame();
        var vehicle = WBX.vehicle.build(THREE, mats);
        stage.scene.add(vehicle.root);
        ui.progress(0.9, 'Lighting the studio…'); await nextFrame();
        var modes = WBX.modes.create(THREE, vehicle, stage, { reduced: reduced });
        var controls = WBX.controls.create(stage, { reduced: reduced, theta: 0.78 + (reduced ? 0 : 1.1), phi: 0.2, dist: 9 });
        var picking = WBX.picking.create(THREE, stage, vehicle, modes);
        three = { THREE: THREE, stage: stage, vehicle: vehicle, controls: controls, modes: modes, picking: picking };
        instance.three = three;
        wire();
        // first frame compiles every shader; then reveal with a turn-in
        modes.update(0); stage.renderer.compile(stage.scene, stage.camera);
        ui.progress(1, 'Ready');
        ui.ready();
        // opening showcase, unless the visitor came for something specific or prefers less motion
        if (!applyDeepLink()) startTour(true);
        else if (!S.exploring) frameCamera(reduced ? 0.01 : 2.4, { theta: 0.78 });
      } catch (err) {
        if (window.console) console.error('[WBX] 3D explorer failed', err);
        ui.fallback('The 3D car couldn’t load here.');
      }
    })();

    /* ---------- camera framing ---------- */
    var VIEW = {
      complete: { r: 2.3, ty: 0.6, phi: 0.18 },
      transparent: { r: 2.35, ty: 0.58, phi: 0.34 },
      exploded: { r: 3.9, ty: 0.85, phi: 0.42, theta: 0.95 }
    };
    function fitDistance(radius) {
      var st = three.stage, cam = st.camera;
      var ch = ui.chrome();
      var w = Math.max(200, st.width - ui.sideWidth() - ui.panelWidth());
      var h = Math.max(200, st.height - ch.top - ch.bottom - ui.panelHeight());
      // angles the free area covers (the bounding sphere is generous, so it may brush the edges)
      var t = Math.tan(cam.fov * Math.PI / 360), H = Math.max(1, st.height);
      var vf = 2 * Math.atan(t * h / H), hf = 2 * Math.atan(t * w / H);
      // the sphere is generous vertically (the car is long and low), not along its length
      return Math.max(radius / Math.sin(vf / 2) * 0.84, radius / Math.sin(hf / 2) * 1.04);   // + perspective: the near end looks bigger
    }
    function updateOffset() {
      if (!three) return;
      // centre the car in the free area between the list, the panel, the bar and the controls
      var ch = ui.chrome();
      three.stage.setViewOffset((ui.sideWidth() - ui.panelWidth()) / 2, (ch.bottom + ui.panelHeight() - ch.top) / 2);
    }
    function frameCamera(dur, extra) {
      if (!three) return;
      var v = VIEW[S.mode], T = three.THREE;
      var to = { dist: fitDistance(v.r), phi: v.phi, theta: v.theta, target: new T.Vector3(S.mode === 'exploded' ? -0.05 : 0, v.ty, 0) };
      if (extra) for (var k in extra) to[k] = extra[k];
      three.controls.setLimits(to.dist * 0.4, to.dist * 1.8);
      three.controls.animateTo(to, dur);
      S.userZoomed = false;
      updateOffset();
    }

    /* ---------- state changes ---------- */
    function explore(mode) {
      if (!S.exploring) { S.exploring = true; ui.setExploring(true); if (three) three.controls.autoRotate = false; }
      if (mode && mode !== S.mode) setMode(mode);
    }
    function setMode(m) {
      S.mode = m; ui.setMode(m);
      if (!three) return;
      three.modes.set(m);
      frameCamera(1.3);
      refreshLook();
    }
    function compsOf(slug) { return three ? three.vehicle.components.filter(function (c) { return c.selectable && c.cats.indexOf(slug) >= 0; }) : []; }
    function needsInside(list) { return list.some(function (c) { return c.layer !== 'shell'; }) && !list.every(function (c) { return c.layer === 'shell'; }); }
    function focusOn(list, keepDist) {
      if (!three || !list.length) return;
      var T = three.THREE, c = new T.Vector3(), tmp = new T.Vector3();
      list.forEach(function (k) { c.add(three.modes.centerOf(k, tmp)); });
      c.divideScalar(list.length);
      var v = VIEW[S.mode], base = new T.Vector3(0, v.ty, 0);
      // move the orbit point part of the way, so the part comes to the middle without losing context
      three.controls.animateTo({ target: base.lerp(c, 0.15), dist: (keepDist && S.userZoomed) ? undefined : fitDistance(v.r) }, 0.9);
    }
    function selectPart(id, fromList) {
      if (!three) return;
      var c = three.vehicle.byId[id]; if (!c || !c.selectable) return;
      explore(null);
      if (S.mode === 'complete' && c.layer !== 'shell') setMode('transparent');
      S.sel = { kind: 'part', id: id };
      ui.setSelection(S.sel);
      ui.showPart(id, compsOf(c.cats[0]).length);
      updateOffset();
      focusOn([c], !fromList);
      refreshLook();
    }
    function selectCategory(slug, force) {
      if (!force && S.sel && S.sel.kind === 'cat' && S.sel.slug === slug) { clearSelection(); return; }
      S.sel = { kind: 'cat', slug: slug };
      ui.setSelection(S.sel);
      if (!three) return;
      var list = compsOf(slug);
      if (S.mode === 'complete' && needsInside(list)) setMode('transparent');
      var seen = {}, parts = [];
      list.forEach(function (c) {
        var t = cat.part(c.id).en;                       // one chip per part type, not per corner
        if (seen[t]) return; seen[t] = 1; parts.push({ id: c.id, name: t });
      });
      ui.showCategory(slug, parts);
      updateOffset();
      focusOn(list);
      refreshLook();
    }
    function clearSelection() {
      S.sel = null; ui.setSelection(null); ui.closePanel(); updateOffset(); refreshLook();
      if (three) frameCamera(0.9, { theta: three.controls.state.theta });
    }
    function reset() {
      S.sel = null; S.hover = null; ui.setSelection(null); ui.closePanel(); ui.hideTip();
      if (S.mode !== 'complete') { S.mode = 'complete'; ui.setMode('complete'); if (three) three.modes.set('complete'); }
      if (three) frameCamera(1.2, { theta: 0.78 });
      refreshLook();
    }

    /* ---------- look: glow & dim per component ---------- */
    function refreshLook() {
      if (!three) return;
      var sel = S.sel, selComp = sel && sel.kind === 'part' ? three.vehicle.byId[sel.id] : null;
      var focusSlug = sel ? (sel.kind === 'cat' ? sel.slug : selComp.cats[0]) : null;
      var preview = S.listHover;
      three.modes.setLook(function (c) {
        var glow = 0, dim = 0, inCat = focusSlug && c.cats.indexOf(focusSlug) >= 0;
        if (selComp) { if (c === selComp) glow = 1; else if (!inCat) dim = 1; }
        else if (sel) { if (inCat) glow = 0.85; else dim = 1; }
        else if (S.tourSlug) { if (c.cats.indexOf(S.tourSlug) >= 0) glow = 0.9; else dim = 0.9; }
        if (preview && !sel) { if (c.cats.indexOf(preview) >= 0) glow = 0.7; else dim = 0.6; }
        if (S.hover === c && c !== selComp) glow = Math.max(glow, 0.5);
        return { glow: glow, dim: dim };
      });
    }

    /* ---------- pointer & frame wiring ---------- */
    function wire() {
      var st = three.stage, ctl = three.controls;
      var lastPtr = null, ptrDirty = false;
      ctl.onHover = function (e) { lastPtr = e; ptrDirty = true; };
      ctl.onClick = function (e) {
        if (tour) stopTour(true);
        var c = three.picking.at(e.clientX, e.clientY);
        if (c && c.selectable) { selectPart(c.id); }
        else if (c && !c.selectable) { ui.toast(cat.nameOf(c.id) + ' — not part of the parts categories.'); }
        else if (S.sel) clearSelection();
      };
      // a press alone may be the start of a page scroll on touch: only real moves end the tour
      ctl.onInput = function (kind) { if (tour && kind !== 'down' && kind !== 'up') stopTour(true); };
      var lastHint = 0;
      ctl.onZoomHint = function () {
        if (tour) return;                                  // during the tour the wheel scrolls the showcase
        var n = performance.now(); if (n - lastHint < 6000) return; lastHint = n;
        ui.toast(navigator.platform && /Mac/.test(navigator.platform) ? 'Hold ⌘ and scroll to zoom' : 'Hold Ctrl and scroll to zoom');
      };
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || !document.activeElement || !ui.root.contains(document.activeElement)) return;
        if (tour) { stopTour(false); reset(); } else if (S.sel) clearSelection();
      });

      st.onResize = function () {
        if (tour) { ui.setStickyTop(); ui.setScrolly(true, tourLength(tour)); tour.p = -1; return; }
        if (!S.userZoomed && three) frameCamera(0.01, { theta: ctl.state.theta, phi: ctl.state.phi, target: ctl.state.target }); };

      st.onFrame = function (dt) {
        var a = ctl.update(dt), b = three.modes.update(dt);
        // hover pick, at most once per frame, never while dragging
        if (ptrDirty && !ctl.dragging) {
          ptrDirty = false;
          var c = lastPtr ? three.picking.at(lastPtr.clientX, lastPtr.clientY) : null;
          var hov = c && c.selectable ? c : null;
          st.canvas.style.cursor = hov ? 'pointer' : '';
          if (hov !== S.hover) { S.hover = hov; refreshLook(); }
          if (hov) { var cs = hov.cats.map(function (s) { return cat.label(s); }).join(' · '); ui.showTip(lastPtr.clientX, lastPtr.clientY, cat.nameOf(hov.id), cs); }
          else ui.hideTip();
        }
        if (ctl.dragging) ui.hideTip();
        var c2 = tour ? tickTour() : false;
        st.animating = a || b || c2;
      };
    }

    function applyDeepLink() {
      var q = new URLSearchParams(location.search), m = q.get('mode'), slug = q.get('cat'), part = q.get('part');
      var used = false;
      if (m === 'transparent' || m === 'exploded') { explore(m); used = true; }
      if (part && three && three.vehicle.byId[part]) { selectPart(part, true); used = true; }
      else if (slug && cat.category(slug)) { explore(null); selectCategory(slug, true); used = true; }
      return used;
    }

    /* ---------- scroll tour: the opening showcase ----------
       The stage sticks under the site header while the page scrolls through a tall track, and
       the scroll position drives the car: complete -> see-through -> taken apart -> each
       category lit in turn -> back together. Scrolling up plays it backwards. Nothing moves on
       its own. Dragging the car, clicking a part or using any control ends the tour: the track
       folds away (the stage stays where it is on screen) and the explorer is fully interactive. */
    var START_KEY = ['complete', 0.3], VH_PER_UNIT = 0.45;
    function buildTour() {
      var steps = [
        { w: 1, key: ['complete', 0.78], title: 'The complete car', sub: 'Keep scrolling: the car turns, opens up and comes apart.' },
        { w: 1.3, key: ['transparent', 1.35], title: 'Look inside', sub: 'The body turns to glass: engine, gearbox, brakes and fuel lines stay solid.' },
        { w: 1.3, key: ['exploded', 0.95], title: 'Taken apart', sub: 'Each system separates, in the order a mechanic would take it down.' }
      ];
      cat.categories.forEach(function (c, j) {
        var n = compsOf(c.slug).length;
        steps.push({ w: 0.6, slug: c.slug, key: ['exploded', 0.95 + 0.13 * (j + 1)], title: c.en,
          sub: c.examples.slice(0, 3).join(' · ') + (n ? ' · ' + n + ' parts on the car' : '') });
      });
      steps.push({ w: 1.4, key: ['complete', 0.78], title: 'Your turn', sub: 'Click any part, or pick a category, to find it in our catalog.' });
      return steps;
    }
    function tourLength(t) { return t.W * VH_PER_UNIT * window.innerHeight; }
    function camOf(key) {
      var v = VIEW[key[0]];
      return { theta: key[1], phi: v.phi, dist: fitDistance(v.r), tx: key[0] === 'exploded' ? -0.05 : 0, ty: v.ty };
    }
    function clamp01(x) { return Math.max(0, Math.min(1, x)); }
    function smooth(x) { return x * x * (3 - 2 * x); }
    function showStep() {
      var st = tour.steps[tour.i];
      S.tourSlug = st.slug || null;
      ui.tourCat(S.tourSlug);
      refreshLook();
      ui.tour({ n: tour.i + 1, total: tour.steps.length, title: st.title, sub: st.sub });
    }
    function startTour(first) {
      if (!three) return;
      S.sel = null; S.hover = null; S.listHover = null;
      ui.setSelection(null); ui.closePanel(); ui.hideTip(); updateOffset();
      three.controls.autoRotate = false;
      var steps = buildTour();
      tour = { steps: steps, W: steps.reduce(function (a, s) { return a + s.w; }, 0), i: -1, p: -1 };
      ui.setStickyTop();
      ui.setScrolly(true, tourLength(tour));
      if (!first) ui.scrollToProgress(0, true);
      three.stage.invalidate();
    }
    /** called every frame while the tour is on; cheap when the scroll has not moved */
    function tickTour() {
      var p = ui.scrollProgress();
      if (p === tour.p) return false;
      tour.p = p;
      var steps = tour.steps, n = steps.length, T = p * tour.W, i = 0, acc = 0;
      while (i < n - 1 && acc + steps[i].w <= T) { acc += steps[i].w; i++; }
      var u = clamp01((T - acc) / steps[i].w);
      if (i !== tour.i) { tour.i = i; showStep(); }
      // see-through and take-apart amounts follow the scroll
      var x, e;
      if (i === 0) { x = 0; e = 0; }
      else if (i === 1) { x = u; e = 0; }
      else if (i === 2) { x = 1; e = u; }
      else if (i < n - 1) { x = 1; e = 1; }
      else { e = 1 - clamp01(u / 0.45); x = 1 - clamp01((u - 0.35) / 0.45); }
      three.modes.scrub(x, e);
      var m = three.modes.state.mode;
      if (m !== S.mode) { S.mode = m; ui.setMode(m); }
      // camera: eased between this step's start and end views
      var A = camOf(i === 0 ? START_KEY : steps[i - 1].key), B = camOf(steps[i].key);
      var k = smooth(clamp01(i === n - 1 ? u / 0.8 : u)), L = function (a, b) { return a + (b - a) * k; };
      three.controls.setLimits(Math.min(A.dist, B.dist) * 0.4, Math.max(A.dist, B.dist) * 1.8);
      three.controls.follow({ theta: L(A.theta, B.theta), phi: L(A.phi, B.phi), dist: L(A.dist, B.dist),
        target: new three.THREE.Vector3(L(A.tx, B.tx), L(A.ty, B.ty), 0) });
      ui.tourProgress(p);
      return false;
    }
    /** byUser: the visitor took over mid-tour, so the car stays as it is and the controls are theirs */
    function stopTour(byUser) {
      if (!tour) return;
      tour = null;
      S.tourSlug = null; ui.tourCat(null); ui.tour(null);
      ui.setScrolly(false);
      if (three) { three.modes.set(S.mode); three.controls.autoRotate = !S.exploring && !reduced; }
      if (byUser && S.mode !== 'complete') explore(null);
      refreshLook();
    }

    instance.select = function (slug) { selectCategory(slug, true); };
    instance.tour = { play: function () { startTour(); }, stop: function () { stopTour(false); }, state: function () { return tour; } };
    instance.dispose = function () { if (three) { three.controls.dispose(); three.stage.dispose(); } ui.dispose(); instance = null; WBX.explorer.current = null; };
    return instance;
  }

  window.WBX = window.WBX || {};
  window.WBX.explorer = { mount: mount };
})();
