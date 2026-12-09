/* WEHBE AUTO SERVICES · 3D parts explorer · visualisation modes & appearance
   Three modes on the SAME geometry:
     complete    : xray 0, explode 0
     transparent : xray 1, explode 0   shell ghosted (fresnel rim + panel edges), cabin faded out
     exploded    : xray 0, explode 1   components slide out along their explode vectors, staged
   Also owns the per-component look (hover / selection glow, dimming of the rest), so all
   material changes happen in one place and never fight each other. */
(function () {
  'use strict';

  var MODES = {
    complete: { xray: 0, explode: 0 },
    transparent: { xray: 1, explode: 0 },
    exploded: { xray: 0, explode: 1 }
  };
  // opacity of each material type when ghosted
  var GHOST = { paint: 0.06, trimBlack: 0.08, underbody: 0.05, archLiner: 0.04, glass: 0.035, lensClear: 0.1, lensRed: 0.2,
    grille: 0.1, chrome: 0.15, reflector: 0.12, led: 0.3, ledRed: 0.3, plasticBlack: 0.08 };

  function create(THREE, vehicle, stage, opts) {
    opts = opts || {};
    var reduced = !!opts.reduced;
    var comps = vehicle.components;
    var xrayU = { value: 0 };
    var RED = new THREE.Color(0xD62836), REDE = new THREE.Color(0xD62836).multiplyScalar(0.55), DIM = new THREE.Color(0x8E98A5);
    var tmp = new THREE.Color();

    var st = { mode: 'complete', xray: 0, explode: 0, xrayGoal: 0, explodeGoal: 0, moving: false };

    // shared look shader:
    //  - shell: fresnel ghost (see-through in the middle, a soft rim at the silhouette)
    //  - every part: a thin brand-red fresnel rim for hover / selection, instead of flooding it red
    var NO_XRAY = { value: 0 };
    comps.forEach(function (c) {
      c.glow = 0; c.glowGoal = 0; c.dim = 0; c.dimGoal = 0; c.prog = 0; c._sig = '';
      var xu = c.layer === 'shell' ? xrayU : NO_XRAY;
      c.materials.forEach(function (m) {
        if (!m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial) return;
        var gu = m.userData.glowU = { value: 0 };
        m.onBeforeCompile = function (sh) {
          sh.uniforms.uXray = xu;
          sh.uniforms.uGlow = gu;
          sh.fragmentShader = 'uniform float uXray;\nuniform float uGlow;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
            '#include <opaque_fragment>\n' +
            '  float wbxFr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));\n' +
            '  if (uXray > 0.001) {\n' +
            '    float fr = pow(wbxFr, 2.4);\n' +
            '    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.80, 0.87, 0.96), uXray * fr * 0.65);\n' +
            '    gl_FragColor.a = mix(gl_FragColor.a, clamp(gl_FragColor.a + fr * 0.42, 0.0, 1.0), uXray);\n' +
            '  }\n' +
            '  if (uGlow > 0.001) {\n' +
            // a restrained wine wash over the part, plus a thin brand-red line only at the silhouette
            '    float rim = smoothstep(0.80, 0.97, wbxFr);\n' +
            '    gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.6 + vec3(0.30, 0.018, 0.03), 0.6 * uGlow);\n' +
            '    gl_FragColor.rgb += vec3(0.85, 0.03, 0.05) * rim * uGlow;\n' +
            '    gl_FragColor.a = max(gl_FragColor.a, rim * uGlow * 0.85);\n' +
            '  }');
        };
        m.customProgramCacheKey = function () { return 'wbx-look'; };
      });
    });

    function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function approach(cur, goal, rate, dt) { var d = goal - cur; return Math.abs(d) < 1e-3 ? goal : cur + d * Math.min(1, rate * dt); }
    function step(cur, goal, speed, dt) { return cur < goal ? Math.min(goal, cur + speed * dt) : Math.max(goal, cur - speed * dt); }

    function setTransparent(m, on) {
      if (m.transparent !== on) { m.transparent = on; m.needsUpdate = true; }
    }

    function applyLook(c) {
      var x = st.xray, xc = Math.max(x, st.explodeEase || 0), sig = xc.toFixed(3) + x.toFixed(3) + '|' + c.glow.toFixed(3) + '|' + c.dim.toFixed(3);
      if (sig === c._sig) return;
      c._sig = sig;
      var shell = c.layer === 'shell', cabin = c.layer === 'cabin';
      c.materials.forEach(function (m) {
        var b = m.userData.base, key = m.userData.key;
        // colour: dim towards grey, then tint towards brand red for glow
        tmp.copy(b.color).lerp(DIM, c.dim * (shell ? 0.35 : 0.72));
        m.color.copy(tmp).lerp(RED, c.glow * 0.025);
        if (m.userData.glowU) m.userData.glowU.value = c.glow;
        if (m.emissive) {
          m.emissive.copy(b.emissive).multiplyScalar(b.ei).lerp(REDE, c.glow * 0.035);
          m.emissiveIntensity = 1;
        }
        if (b.env != null) m.envMapIntensity = b.env * (1 - 0.45 * c.dim);
        // opacity: ghost the shell, fade the cabin
        var op = b.opacity, ghosted = false;
        var gx = c.structure ? xc : x;                       // structure ghosts in exploded view too
        if (shell && gx > 0) {
          var g = GHOST[key] != null ? GHOST[key] : 0.08;
          op = b.opacity + (g - b.opacity) * gx;
          op = op + (Math.min(0.62, b.opacity) - op) * c.glow;        // selected panel shows through
          op *= 1 - 0.5 * c.dim;
          ghosted = true;
        } else if (cabin && xc > 0) {
          op = b.opacity * (1 - xc) * (1 - 0.6 * c.dim);
          ghosted = true;
        }
        m.opacity = op;
        setTransparent(m, b.transparent || ghosted);
        m.depthWrite = ghosted ? op > 0.6 : b.depthWrite;   // a mostly solid panel still hides what is behind it
      });
      // enclosed mechanicals (engine bay, tunnel) only show once the body opens up
      if (c.enclosed) { var show = xc > 0.004; c.meshes.forEach(function (me) { me.visible = show; }); }
      if (shell || cabin) {
        var solid = (cabin || c.structure ? xc : x) < 0.5;
        c.meshes.forEach(function (me) { me.castShadow = solid && me.userData.castBase !== false; me.visible = !(cabin && xc > 0.985); });
      }
    }

    comps.forEach(function (c) { c.meshes.forEach(function (m) { m.userData.castBase = m.castShadow; }); });

    var lastContact = 0, wasMoving = false;
    var maxDelay = comps.reduce(function (a, c) { return Math.max(a, c.delay); }, 0);

    var api = {
      state: st,
      set: function (mode) {
        if (!MODES[mode]) return;
        st.mode = mode; st.xrayGoal = MODES[mode].xray; st.explodeGoal = MODES[mode].explode; st.scrub = false;
        stage.invalidate();
      },
      /** scroll-driven: in-between goals (0..1) for see-through and take-apart, followed a little faster */
      scrub: function (xray, explode) {
        st.xrayGoal = xray; st.explodeGoal = explode; st.scrub = true;
        st.mode = explode > 0.5 ? 'exploded' : xray > 0.5 ? 'transparent' : 'complete';
        stage.invalidate();
      },
      /** set the look goals: fn(comp) -> { glow: 0..1, dim: 0..1 } */
      setLook: function (fn) {
        comps.forEach(function (c) { var l = fn(c) || {}; c.glowGoal = l.glow || 0; c.dimGoal = l.dim || 0; });
        stage.invalidate();
      },
      /** world-space centre of a component in its current pose */
      centerOf: function (c, out) { return (out || new THREE.Vector3()).copy(c.center).add(c.group.position); },
      update: function (dt) {
        var moving = false;
        var k = st.scrub ? 2.2 : 1, xs = reduced ? 50 : 1.15 * k, es = reduced ? 50 : 0.62 * k;
        // while scrubbed by the (already smoothed) scroll, follow it exactly: a speed limit here made it lag, then lurch
        var nx = st.scrub ? st.xrayGoal : step(st.xray, st.xrayGoal, xs, dt), ne = st.scrub ? st.explodeGoal : step(st.explode, st.explodeGoal, es, dt);
        if (nx !== st.xray) { st.xray = nx; moving = true; }
        if (ne !== st.explode) { st.explode = ne; moving = true; }
        var xe = easeInOut(st.xray);
        xrayU.value = xe;
        vehicle.edgeMaterial.opacity = 0.38 * xe;
        // explosion: staged by component delay, reverses in the opposite order
        var span = 1 + maxDelay;
        comps.forEach(function (c) {
          var p = easeInOut(Math.max(0, Math.min(1, st.explode * span - c.delay)));
          if (p !== c.prog) { c.prog = p; c.group.position.copy(c.explode).multiplyScalar(p); moving = true; }
          var g = approach(c.glow, c.glowGoal, 10, dt), d = approach(c.dim, c.dimGoal, 7, dt);
          if (g !== c.glow || d !== c.dim) { c.glow = g; c.dim = d; moving = true; }
          c.edges.forEach(function (e) { e.visible = xe > 0.01; });
        });
        var saved = st.xray; st.xray = xe; st.explodeEase = easeInOut(st.explode);
        comps.forEach(applyLook);
        st.xray = saved;
        // contact shadow: re-rendered while parts move; lighter when the car is see-through or apart
        // (it costs a depth pass and a blur, so at most ~8 times a second while moving, and once when it stops)
        var now = performance.now();
        if (moving && now - lastContact > 120) { stage.contactDirty = true; lastContact = now; }
        if (!moving && wasMoving) stage.contactDirty = true;
        wasMoving = moving;
        stage.contact.material.opacity = (1 - 0.3 * xe) * (1 - 0.35 * easeInOut(st.explode));
        st.moving = moving;
        return moving;
      }
    };
    return api;
  }

  window.WBX = window.WBX || {};
  window.WBX.modes = { create: create, list: Object.keys(MODES) };
})();
