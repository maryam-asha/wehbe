/* WEHBE AUTO SERVICES · 3D parts explorer · stage
   Renderer, scene, studio lighting, environment reflections, ground shadow, camera,
   quality tiers, resize/visibility handling and an on-demand render loop
   (renders only while something moves, so an idle page costs nothing). */
(function () {
  'use strict';

  var TIERS = {
    high: { dpr: 2, shadow: 2048, shadows: true },
    medium: { dpr: 1.5, shadow: 1024, shadows: true },
    low: { dpr: 1, shadow: 512, shadows: false }
  };

  function pickTier() {
    var mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
    var small = Math.min(screen.width, screen.height) < 600;
    if (mem <= 2 || cores <= 2) return 'low';
    if (small || mem <= 4) return 'medium';
    return 'high';
  }

  function create(THREE, host, opts) {
    opts = opts || {};
    var tierName = opts.tier || pickTier(), tier = TIERS[tierName];

    var renderer = new THREE.WebGLRenderer({ antialias: tierName !== 'low', alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.dpr));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = tier.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    var canvas = renderer.domElement;
    canvas.className = 'wbx-canvas';
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', '3D car. Drag or use the arrow keys to turn it, plus and minus to zoom.');
    host.appendChild(canvas);

    var scene = new THREE.Scene();
    scene.environment = WBX.materials.studioEnvironment(THREE, renderer);

    var camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);

    // key light with soft shadow, plus a cool fill and a rim
    var key = new THREE.DirectionalLight(0xFFFFFF, 2.2);
    key.position.set(4.5, 9, 3.5);
    key.castShadow = tier.shadows;
    key.shadow.mapSize.set(tier.shadow, tier.shadow);
    var sc = key.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 25;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
    scene.add(key);
    var fill = new THREE.DirectionalLight(0xCFDCF0, 0.6); fill.position.set(-6, 4, -4); scene.add(fill);
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0x2A3442, 0.35));

    // ground: shadow catcher + soft contact shadow under the car
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.28 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.renderOrder = -2;
    scene.add(ground);
    var cv = document.createElement('canvas'); cv.width = cv.height = 256;
    var cx = cv.getContext('2d'), gr = cx.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(8,16,30,0.55)'); gr.addColorStop(0.55, 'rgba(8,16,30,0.22)'); gr.addColorStop(1, 'rgba(8,16,30,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 256, 256);
    var contact = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2; contact.position.y = 0.002; contact.renderOrder = -1;
    scene.add(contact);

    var stage = {
      THREE: THREE, renderer: renderer, scene: scene, camera: camera, canvas: canvas, host: host,
      tier: tierName, contact: contact, ground: ground, keyLight: key,
      width: 1, height: 1, viewOffsetX: 0, viewOffsetY: 0, _viewOffsetGoal: 0, _viewOffsetGoalY: 0,
      dirty: true, animating: 0, visible: true, onFrame: null, onResize: null,
      invalidate: function () { stage.dirty = true; },
      /** shift the framing: px right, py up (CSS pixels) */
      setViewOffset: function (px, py) { stage._viewOffsetGoal = px; stage._viewOffsetGoalY = py || 0; stage.dirty = true; },
      setTier: function (name) {
        if (!TIERS[name] || name === stage.tier) return;
        stage.tier = name; var t = TIERS[name];
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, t.dpr));
        renderer.shadowMap.enabled = t.shadows; key.castShadow = t.shadows;
        if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
        key.shadow.mapSize.set(t.shadow, t.shadow);
        scene.traverse(function (o) { if (o.material && o.material.needsUpdate !== undefined) o.material.needsUpdate = true; });
        resize();
      }
    };

    function applyOffset() {
      var w = stage.width, h = stage.height, o = stage.viewOffsetX, oy = stage.viewOffsetY;
      if (Math.abs(o) > 0.5 || Math.abs(oy) > 0.5) camera.setViewOffset(w, h, -o, oy, w, h); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    function resize() {
      var w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      stage.width = w; stage.height = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      applyOffset();
      if (stage.onResize) stage.onResize(w, h);
      stage.dirty = true;
    }
    var ro = new ResizeObserver(resize); ro.observe(host); resize();
    var io = new IntersectionObserver(function (es) { stage.visible = es[0].isIntersecting; if (stage.visible) stage.dirty = true; }, { threshold: 0 });
    io.observe(host);
    function onVis() { if (!document.hidden) { stage.dirty = true; clock.getDelta(); } }
    document.addEventListener('visibilitychange', onVis);

    // adaptive quality: step down a tier if frames are slow while animating
    var slow = 0, samples = 0;
    function watchFps(dt) {
      if (!stage.animating) return;
      samples++; if (dt > 1 / 26) slow++;
      if (samples >= 90) {
        if (slow / samples > 0.6) stage.setTier(stage.tier === 'high' ? 'medium' : 'low');
        slow = 0; samples = 0;
      }
    }

    var clock = new THREE.Clock(), raf = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      var dt = Math.min(clock.getDelta(), 0.12);
      if (!stage.visible || document.hidden) return;
      // ease the horizontal framing offset (side panels open/close)
      var d = stage._viewOffsetGoal - stage.viewOffsetX, dy = stage._viewOffsetGoalY - stage.viewOffsetY;
      if (Math.abs(d) > 0.5 || Math.abs(dy) > 0.5) {
        var k = Math.min(1, dt * 7);
        stage.viewOffsetX = Math.abs(d) > 0.5 ? stage.viewOffsetX + d * k : stage._viewOffsetGoal;
        stage.viewOffsetY = Math.abs(dy) > 0.5 ? stage.viewOffsetY + dy * k : stage._viewOffsetGoalY;
        applyOffset(); stage.dirty = true;
      }
      if (stage.onFrame) stage.onFrame(dt);
      if (stage.dirty || stage.animating) {
        renderer.render(scene, camera);
        stage.dirty = false;
        watchFps(dt);
      }
    }
    frame();

    stage.dispose = function () {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) [].concat(o.material).forEach(function (m) { for (var k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); });
      });
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
    return stage;
  }

  window.WBX = window.WBX || {};
  window.WBX.stage = { create: create };
})();
