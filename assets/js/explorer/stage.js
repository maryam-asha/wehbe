/* WEHBE AUTO SERVICES · 3D parts explorer · stage
   Renderer, scene, studio lighting, environment reflections, camera, quality tiers,
   resize/visibility handling and an on-demand render loop (renders only while something
   moves, so an idle page costs nothing).

   Grounding: a soft light pool on the studio floor, a key-light shadow (subtle, mostly for
   self-shadowing of the mechanicals) and a blurred contact shadow rendered from below the car
   (the technique of three.js' "contact shadows" example). The contact shadow is re-rendered only
   when the car changes shape (explode / x-ray), via stage.contactDirty. */
(function () {
  'use strict';

  var TIERS = {
    high: { dpr: 2, shadow: 2048, shadows: true, contact: 512 },
    medium: { dpr: 1.5, shadow: 1024, shadows: true, contact: 384 },
    low: { dpr: 1, shadow: 512, shadows: false, contact: 256 }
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
    renderer.toneMappingExposure = 1.08;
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

    // a longer lens than a typical 3D view: less distortion, a product-photography perspective
    var camera = new THREE.PerspectiveCamera(24, 1, 0.1, 120);

    // key light (warm, high front-right) with a soft shadow; cool fill and sky/ground bounce.
    // The environment map does most of the work on paint and metal; these add shape and shadow.
    var key = new THREE.DirectionalLight(0xFFF6EC, 1.5);
    key.position.set(4, 10, 5);
    key.castShadow = tier.shadows;
    key.shadow.mapSize.set(tier.shadow, tier.shadow);
    var sc = key.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 2; sc.far = 22;
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.025; key.shadow.radius = 5;
    scene.add(key);
    var fill = new THREE.DirectionalLight(0xDCE6F5, 0.45); fill.position.set(-6, 3, -5); scene.add(fill);
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xB9C0CA, 0.3));

    // studio floor: a soft light pool (no hard edge, fades into the CSS backdrop) + key-light shadow catcher
    function radial(stops, size) {
      var c = document.createElement('canvas'); c.width = c.height = size || 256;
      var x = c.getContext('2d'), h = c.width / 2, gr = x.createRadialGradient(h, h, 0, h, h, h);
      stops.forEach(function (st) { gr.addColorStop(st[0], st[1]); });
      x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height);
      var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    var pool = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshBasicMaterial({
      map: radial([[0, 'rgba(255,255,255,0.95)'], [0.35, 'rgba(250,251,252,0.6)'], [1, 'rgba(244,246,248,0)']]), transparent: true, depthWrite: false, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2; pool.scale.set(1, 0.62, 1); pool.position.y = -0.002; pool.renderOrder = -3;
    scene.add(pool);
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.16, color: 0x0B1424 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.renderOrder = -2;
    scene.add(ground);

    /* contact shadow: depth from below -> darkness, blurred twice, shown on a plane at the floor */
    var CW = 6.4, CD = 3.6, CH = 1.35;                       // footprint (m) and how high it "sees"
    var cRes = tier.contact, cRT = new THREE.WebGLRenderTarget(cRes, Math.round(cRes * CD / CW)), cBlur = cRT.clone();
    cRT.texture.generateMipmaps = cBlur.texture.generateMipmaps = false;
    var contact = new THREE.Mesh(new THREE.PlaneGeometry(CW, CD).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: cRT.texture, transparent: true, opacity: 1, depthWrite: false, toneMapped: false }));
    contact.position.y = 0.003; contact.scale.y = -1; contact.renderOrder = -1;
    scene.add(contact);
    var cCam = new THREE.OrthographicCamera(-CW / 2, CW / 2, CD / 2, -CD / 2, 0, CH);
    cCam.rotation.x = Math.PI / 2; scene.add(cCam);
    var depthMat = new THREE.MeshDepthMaterial();
    depthMat.userData.darkness = { value: 2.1 };
    depthMat.onBeforeCompile = function (sh) {
      sh.uniforms.darkness = depthMat.userData.darkness;
      sh.fragmentShader = 'uniform float darkness;\n' + sh.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        'gl_FragColor = vec4( vec3( 0.02, 0.05, 0.1 ), pow( 1.0 - fragCoordZ, 1.6 ) * darkness );');
    };
    depthMat.depthTest = false; depthMat.depthWrite = false;
    function blurMat(horizontal) {
      return new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, d: { value: 1 / 256 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tDiffuse; uniform float d; varying vec2 vUv; void main(){ vec4 s = vec4(0.0);' +
          [[-4, 0.051], [-3, 0.0918], [-2, 0.12245], [-1, 0.1531], [0, 0.1633], [1, 0.1531], [2, 0.12245], [3, 0.0918], [4, 0.051]].map(function (k) {
            return 's += texture2D(tDiffuse, vec2(vUv.x' + (horizontal ? ' + ' + k[0].toFixed(1) + ' * d' : '') + ', vUv.y' + (horizontal ? '' : ' + ' + k[0].toFixed(1) + ' * d') + ')) * ' + k[1] + ';';
          }).join('') + ' gl_FragColor = s; }',
        depthTest: false, depthWrite: false
      });
    }
    var hBlur = blurMat(true), vBlur = blurMat(false);
    var blurPlane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), blurCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    function blurPass(amount) {
      blurPlane.material = hBlur; hBlur.uniforms.tDiffuse.value = cRT.texture; hBlur.uniforms.d.value = amount / cRT.width;
      renderer.setRenderTarget(cBlur); renderer.render(blurPlane, blurCam);
      blurPlane.material = vBlur; vBlur.uniforms.tDiffuse.value = cBlur.texture; vBlur.uniforms.d.value = amount / cRT.height;
      renderer.setRenderTarget(cRT); renderer.render(blurPlane, blurCam);
    }
    function renderContact() {
      var bg = scene.background, vis = [pool.visible, ground.visible, contact.visible];
      pool.visible = ground.visible = contact.visible = false;
      scene.background = null; scene.overrideMaterial = depthMat;
      var clear = renderer.getClearAlpha(); renderer.setClearAlpha(0);
      renderer.setRenderTarget(cRT); renderer.clear(); renderer.render(scene, cCam);
      scene.overrideMaterial = null;
      blurPass(2.2); blurPass(1.2);
      renderer.setRenderTarget(null); renderer.setClearAlpha(clear);
      scene.background = bg; pool.visible = vis[0]; ground.visible = vis[1]; contact.visible = vis[2];
    }

    var stage = {
      THREE: THREE, renderer: renderer, scene: scene, camera: camera, canvas: canvas, host: host,
      tier: tierName, contact: contact, ground: ground, pool: pool, keyLight: key, contactDirty: true,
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
        if (stage.contactDirty) { renderContact(); stage.contactDirty = false; }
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
