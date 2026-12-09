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
  // photoreal car: optional. If any of these fails to load or parse, the procedural car is used.
  var MODEL_FILES = ['three/GLTFLoader.js', 'three/meshopt_decoder.js', '../models/concept-car.glb.js', 'explorer/model.js'];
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
      // a category from the list: the car turns see-through with that category lit
      onCategory: act(function (slug, force) { explore('transparent'); selectCategory(slug, true); }),
      onCategoryHover: function (slug) { S.listHover = slug; refreshLook(); },
      // a part from the category card: the car comes apart and the camera closes in on that part
      onPart: act(function (id) { zoomToPart(id); }),
      onPartHover: function (id) { S.hover = id && three ? three.vehicle.byId[id] : null; refreshLook(); },
      onClear: act(function () { clearSelection(); }),
      onSkipTour: function () { stopTour(true); }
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
        ui.progress(0.66, 'Shaping the body…'); await nextFrame();
        var vehicle = WBX.vehicle.build(THREE, mats);
        try {
          for (var j = 0; j < MODEL_FILES.length; j++) {
            var f = MODEL_FILES[j];
            if (!(f === 'explorer/model.js' ? WBX.model : f.indexOf('GLTFLoader') >= 0 ? THREE.GLTFLoader : f.indexOf('meshopt') >= 0 ? window.MeshoptDecoder : WBX.carModelData)) await loadScript(base + f);
            ui.progress(0.68 + 0.12 * (j + 1) / MODEL_FILES.length, 'Loading the car…');
          }
          ui.progress(0.82, 'Fitting the parts…'); await nextFrame();
          var glb = await WBX.model.load(THREE, WBX.carModelData);
          WBX.model.apply(THREE, vehicle, mats, glb);
        } catch (e) {
          if (window.console) console.warn('[WBX] detailed car unavailable, using the built-in model', e);
        }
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
        else if (!S.exploring) frameCamera(reduced ? 0.01 : 2.4, { theta: HERO });
      } catch (err) {
        if (window.console) console.error('[WBX] 3D explorer failed', err);
        ui.fallback('The 3D car couldn’t load here.');
      }
    })();

    /* ---------- camera framing ---------- */
    // r: framing radius (m) around the target; phi: camera height angle. A low three-quarter view for the
    // car as a product, a higher one to look into it, and a raised wide one for the parts laid out.
    var VIEW = {
      complete: { r: 2.05, ty: 0.52, phi: 0.1 },
      transparent: { r: 2.1, ty: 0.5, phi: 0.3 },
      exploded: { r: 3.45, ty: 0.98, phi: 0.34, theta: 0.92 }
    };
    var HERO = 0.72;                                    // the three-quarter front angle used for the complete car
    function fitDistance(radius) {
      var st = three.stage, cam = st.camera;
      var ch = ui.chrome();
      var w = Math.max(200, st.width - ui.sideWidth() - ui.panelWidth());
      var h = Math.max(200, st.height - ch.top - ch.bottom - ui.panelHeight());
      // angles the free area covers (the bounding sphere is generous, so it may brush the edges)
      var t = Math.tan(cam.fov * Math.PI / 360), H = Math.max(1, st.height);
      var vf = 2 * Math.atan(t * h / H), hf = 2 * Math.atan(t * w / H);
      // the sphere is generous vertically (the car is long and low), not along its length
      return Math.max(radius / Math.sin(vf / 2) * 0.84, Math.max(radius * 1.12, 2.7) / Math.sin(hf / 2));   // the car is ~4.9 m long: never narrower than that, + perspective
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
    /** exploded view, framed on one part (from the category card); the card stays, with that part marked */
    function zoomToPart(id) {
      if (!three) return;
      var c = three.vehicle.byId[id]; if (!c || !c.selectable) return;
      var slug = S.sel && S.sel.kind === 'cat' ? S.sel.slug : (S.sel && S.sel.fromCat) || c.cats[0];
      explore(null);
      if (S.mode !== 'exploded') { S.mode = 'exploded'; ui.setMode('exploded'); three.modes.set('exploded'); }
      S.sel = { kind: 'part', id: id, fromCat: slug };
      ui.setSelection(S.sel);
      ui.markPart(id);
      updateOffset();
      // where the part ends up once the car is apart, and a distance that makes it about a fifth of the view (context stays)
      var T = three.THREE, end = new T.Vector3().copy(c.center).add(c.explode);
      var r = c.size && c.size.isVector3 ? c.size.length() / 2 : 0.3;
      var far = fitDistance(VIEW.exploded.r), d = Math.max(3.2, Math.min(far * 0.7, r * 24));
      three.controls.setLimits(d * 0.4, far * 1.8);
      three.controls.animateTo({ target: end, dist: d, phi: Math.max(0.22, Math.min(0.55, three.controls.state.phi)) }, reduced ? 0.01 : 1.5);
      refreshLook();
    }
    function clearSelection() {
      S.sel = null; ui.setSelection(null); ui.closePanel(); updateOffset(); refreshLook();
      if (three) frameCamera(0.9, { theta: three.controls.state.theta });
    }

    /* ---------- look: glow & dim per component ---------- */
    function refreshLook() {
      if (!three) return;
      var sel = S.sel, selComp = sel && sel.kind === 'part' ? three.vehicle.byId[sel.id] : null;
      var focusSlug = sel ? (sel.kind === 'cat' ? sel.slug : sel.fromCat || selComp.cats[0]) : null;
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
      // a press alone may be the start of a page scroll on touch: only real moves pause the showcase
      ctl.onInput = function (kind) { if (tour && kind !== 'down' && kind !== 'up') stopTour(true); };
      var lastHint = 0;
      ctl.onZoomHint = function () {
        if (tour) return;                                  // during the tour the wheel scrolls the showcase
        var n = performance.now(); if (n - lastHint < 6000) return; lastHint = n;
        ui.toast(navigator.platform && /Mac/.test(navigator.platform) ? 'Hold ⌘ and scroll to zoom' : 'Hold Ctrl and scroll to zoom');
      };
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || !document.activeElement || !ui.root.contains(document.activeElement)) return;
        if (tour) stopTour(true); else if (S.sel) clearSelection();
      });

      st.onResize = function () {
        if (tour) { ui.setStickyTop(); ui.setScrolly(true, tourLength()); tour.p = -1; tour.reframe = true; }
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
        var c2 = tour ? tickTour(dt) : false;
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

    /* ---------- the tour: an automatic pass, then a scroll-driven walk inside ----------
       1. On load the camera glides in, the body turns to glass and every category is lit once,
          one after another, while the camera eases round the car.
       2. Then the page scroll takes over (the stage sticks under the header inside a tall track):
          the car comes apart, each category opens in turn and the parts inside it light up one
          by one, then the car goes back together. The scroll is followed through a smoothed
          progress, so the car moves at the visitor's pace but never jumps. Scrolling up plays
          it backwards. Any deliberate action (drag, click, a category) ends the tour. */
    var AUTO = { dwell: 0.7, firstHold: 0.3 };
    var VH_PER_UNIT = 0.42;
    var REST_THETA = 1.6;
    function clamp01(x) { return Math.max(0, Math.min(1, x)); }
    function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
    function smoother(x) { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); }
    function V3(x, y, z) { return new three.THREE.Vector3(x, y, z); }
    function pose(mode, theta) {
      var v = VIEW[mode];
      return { theta: theta, phi: v.phi, dist: fitDistance(v.r), target: V3(mode === 'exploded' ? -0.05 : 0, v.ty, 0) };
    }
    function autoPose(i) { return pose('transparent', 0.5 + (REST_THETA - 0.5) * i / Math.max(1, cat.categories.length - 1)); }

    /* scroll walk: one category after another, on a single continuous camera path */
    function buildSteps() {
      var steps = [{ w: 1, kind: 'open', kicker: 'Taken apart', title: 'Every system, laid out',
        sub: 'Keep scrolling: each category opens with the parts inside it.' }];
      cat.categories.forEach(function (c, j) {
        var seen = {}, names = [];
        compsOf(c.slug).forEach(function (k) { var t = cat.part(k.id).en; if (!seen[t]) { seen[t] = 1; names.push(t); } });
        steps.push({ w: 0.8, kind: 'cat', slug: c.slug, n: j + 1, kicker: 'Inside', title: c.en, sub: c.blurb, parts: names });
      });
      steps.push({ w: 1.1, kind: 'close', kicker: 'Back together', title: 'Your turn',
        sub: 'Pick a category on the left, then a part, to see it up close.' });
      return steps;
    }
    function tourLength() { return tour.W * VH_PER_UNIT * window.innerHeight; }

    function startTour(first) {
      if (!three) return;
      S.sel = null; S.hover = null; S.listHover = null;
      ui.setSelection(null); ui.closePanel(); ui.hideTip(); updateOffset();
      three.controls.autoRotate = false;
      if (S.mode !== 'transparent') { S.mode = 'transparent'; ui.setMode('transparent'); }
      three.modes.scrub(1, 0);
      var steps = buildSteps();
      tour = { phase: 'auto', i: -1, t: AUTO.dwell - (first ? AUTO.firstHold : 0.6), steps: steps,
        W: steps.reduce(function (a, s) { return a + s.w; }, 0), p: 0, ps: 0, pv: 0, step: -1 };
      var A = autoPose(0);
      three.controls.setLimits(A.dist * 0.4, A.dist * 2.2);
      if (first && !reduced) {
        // opening move: the camera glides in from a low, wide view while the body turns to glass
        three.controls.jumpTo({ theta: A.theta + 0.95, phi: 0.02, dist: A.dist * 1.55, target: V3(0, A.target.y - 0.08, 0) });
        three.controls.animateTo(A, 1.6, 'out');
        tour.t = AUTO.dwell - 1.1;
      } else three.controls.animateTo(A, reduced ? 0.01 : 1.4);
      ui.tour(null); ui.setTouring(true);
      ui.tourProgress(0); updateOffset();
      ui.setStickyTop();
      ui.setScrolly(true, tourLength());
      if (!first) window.scrollTo({ top: window.scrollY + ui.stage.getBoundingClientRect().top - (parseFloat(getComputedStyle(ui.stage).top) || 0) });
      three.stage.invalidate();
    }

    /* phase 1: each category held for a moment, once */
    function tickAuto(dt) {
      var n = cat.categories.length;
      tour.t += dt;
      if (tour.t >= AUTO.dwell && tour.i < n) {
        tour.t = 0; tour.i++;
        if (tour.i < n) {
          var c = cat.categories[tour.i], k = compsOf(c.slug).length;
          S.tourSlug = c.slug; ui.tourCat(c.slug); refreshLook();
          var P = autoPose(tour.i);
          three.controls.setLimits(P.dist * 0.4, P.dist * 2.2);
          three.controls.animateTo(P, reduced ? 0.01 : 0.6);
        } else {
          // the pass is over: rest on the whole car and invite the scroll
          S.tourSlug = null; ui.tourCat(null); refreshLook();
          ui.scrollCue(true);
        }
      }
    }

    /* phase 2: the scroll position drives everything, through a two-stage smoothing (no steps, no kinks):
       every value below is a continuous function of the smoothed progress */
    function tickScroll(dt) {
      var steps = tour.steps, n = steps.length;
      var r = reduced ? 1 : 1 - Math.exp(-dt * 5.5);
      tour.pv += (tour.p - tour.pv) * r;                 // stage 1 follows the scroll
      tour.ps += (tour.pv - tour.ps) * r;                // stage 2 follows stage 1: eases in and out of every scroll
      if (Math.abs(tour.p - tour.ps) < 2e-5 && Math.abs(tour.p - tour.pv) < 2e-5) tour.ps = tour.pv = tour.p;
      var T = tour.ps * tour.W, i = 0, acc = 0;
      while (i < n - 1 && acc + steps[i].w <= T) { acc += steps[i].w; i++; }
      var st = steps[i], u = clamp01((T - acc) / st.w);
      var openEnd = steps[0].w / tour.W, closeStart = 1 - steps[n - 1].w / tour.W;

      // see-through and take-apart
      var e = smoother(tour.ps / openEnd) * (1 - smoother((tour.ps - closeStart) / (steps[n - 1].w / tour.W * 0.5)));
      var x = 1 - smoother((tour.ps - closeStart - 0.3 * (1 - closeStart)) / (0.4 * (1 - closeStart)));
      three.modes.scrub(x, e);
      var m = three.modes.state.mode;
      if (m !== S.mode) { S.mode = m; ui.setMode(m); }

      if (i !== tour.step) {
        tour.step = i;
        ui.tour({ kicker: st.kicker, n: st.n, total: st.n ? cat.categories.length : 0, title: st.title, sub: st.sub, parts: st.parts || null });
        S.tourSlug = st.slug || null; ui.tourCat(S.tourSlug); refreshLook();
        if (!tour.poses) updateOffset();          // the caption just appeared: frame around it
      }

      // the three anchor views measure the layout, so they are worked out once (and again on resize), never per frame
      if (!tour.poses || tour.reframe) { tour.reframe = false; tour.poses = [pose('transparent', REST_THETA), pose('exploded', 0), pose('complete', HERO)]; }
      // camera: one slow continuous orbit; height, distance and aim blend with the take-apart amount
      var P0 = tour.poses[0], PE = tour.poses[1], PC = tour.poses[2];
      var c = smoother((tour.ps - closeStart) / (1 - closeStart));               // 0 until the car goes back together
      var orbit = REST_THETA + (0.35 - REST_THETA) * smooth(tour.ps / closeStart);
      var theta = orbit + (HERO - orbit) * c;
      var mix = function (a, b, k) { return a + (b - a) * k; };
      var phi = mix(mix(P0.phi, PE.phi, e), PC.phi, c), dist = mix(mix(P0.dist, PE.dist, e), PC.dist, c);
      var target = P0.target.clone().lerp(PE.target, e).lerp(PC.target, c);
      three.controls.setLimits(Math.min(P0.dist, PE.dist, PC.dist) * 0.4, Math.max(P0.dist, PE.dist, PC.dist) * 1.8);
      // entering from the automatic pass: blend over from wherever the camera is, no jump
      if (tour.entry) {
        tour.entry.t += dt;
        var b = smoother(tour.entry.t / 0.9), E = tour.entry;
        theta = mix(E.theta, theta, b); phi = mix(E.phi, phi, b); dist = mix(E.dist, dist, b); target = E.target.clone().lerp(target, b);
        if (b >= 1) tour.entry = null;
      }
      three.controls.jumpTo({ theta: theta, phi: phi, dist: dist, target: target });
      if (Math.abs(tour.ps - (tour.barP || 0)) > 0.002 || tour.ps === tour.p) { tour.barP = tour.ps; ui.tourProgress(tour.ps); }
      return tour.ps !== tour.p || !!tour.entry;
    }
    /** called every frame while the tour is on */
    function tickTour(dt) {
      var p = ui.scrollProgress();
      if (tour.reframe && tour.phase === 'auto') { tour.reframe = false; three.controls.animateTo(autoPose(Math.max(0, Math.min(tour.i, cat.categories.length - 1))), 0.01); }
      if (tour.phase === 'auto') {
        // the visitor scrolls: the walk inside takes over from wherever the pass is
        if (p > 0.0015) {
          var cs = three.controls.state;
          ui.scrollCue(false);
          tour.phase = 'scroll'; tour.step = -1; tour.p = p; tour.ps = tour.pv = 0;
          tour.entry = { t: 0, theta: cs.theta, phi: cs.phi, dist: cs.dist, target: cs.target.clone() };
        }
        else { tickAuto(dt); return true; }
      }
      tour.p = p;
      return tickScroll(dt);
    }
    /** byUser: the visitor took over, so the car stays as it is and the controls are theirs */
    function stopTour(byUser) {
      if (!tour) return;
      tour = null;
      S.tourSlug = null; ui.tourCat(null); ui.tour(null); ui.scrollCue(false);
      ui.setScrolly(false);
      if (three) { three.modes.set(S.mode); updateOffset(); }
      if (byUser) explore(null);
      refreshLook();
    }

    instance.select = function (slug) { selectCategory(slug, true); };
    instance.tour = { play: function () { startTour(false); }, stop: function () { stopTour(true); }, state: function () { return tour; } };
    instance.dispose = function () { if (three) { three.controls.dispose(); three.stage.dispose(); } ui.dispose(); instance = null; WBX.explorer.current = null; };
    return instance;
  }

  window.WBX = window.WBX || {};
  window.WBX.explorer = { mount: mount };
})();
