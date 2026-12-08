/* WEHBE AUTO SERVICES · 3D car for "Find parts on the car".
   An X-ray car built from the site's own side profile: a clear body shell with its edges drawn,
   and each spare-parts category as a solid part in its place. Turns 360° on its own, drag to turn,
   hover a part to light it, click to pick it. Needs three.min.js (r159) loaded first.

   WBCar3D.mount(el, { names: {key: label}, onHover(key|null), onPick(key), reduced })
     -> { set({ sel, hover }), dispose() }
*/
(function () {
  'use strict';
  var NAVY = 0x10233F, RED = 0xD62836, PART = 0xC5CEDA;

  // Side-profile coordinates (the 1000 x 400 drawing) -> metres-ish scene units.
  function X(x) { return (x - 500) / 100; }
  function Y(y) { return (330 - y) / 100; }

  function profile(THREE, pts) {
    var s = new THREE.Shape();
    pts(s);
    return s;
  }

  function mount(el, opts) {
    var THREE = window.THREE;
    opts = opts || {};
    var names = opts.names || {};
    var W = 3.4;                                   // body width
    var reduced = !!opts.reduced;

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(30, 2, 0.1, 100);

    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xB8C2D0, 1.6));
    var key = new THREE.DirectionalLight(0xFFFFFF, 1.6); key.position.set(-6, 9, 7); scene.add(key);
    var rim = new THREE.DirectionalLight(0xDDE6F2, 0.8); rim.position.set(7, 4, -8); scene.add(rim);

    var car = new THREE.Group(); scene.add(car);

    // ---------- body shell ----------
    function lowerShape() {
      return profile(THREE, function (s) {
        s.moveTo(X(62), Y(292));
        s.bezierCurveTo(X(60), Y(268), X(78), Y(254), X(112), Y(248));
        s.lineTo(X(262), Y(228));
        s.lineTo(X(842), Y(232));
        s.bezierCurveTo(X(890), Y(238), X(926), Y(250), X(934), Y(272));
        s.lineTo(X(938), Y(300));
        s.bezierCurveTo(X(938), Y(312), X(930), Y(318), X(918), Y(318));
        s.lineTo(X(821), Y(318));
        s.absarc(X(765), Y(318), 0.56, 0, Math.PI, false);
        s.lineTo(X(291), Y(318));
        s.absarc(X(235), Y(318), 0.56, 0, Math.PI, false);
        s.lineTo(X(84), Y(318));
        s.bezierCurveTo(X(70), Y(318), X(62), Y(308), X(62), Y(292));
      });
    }
    function cabinShape() {
      return profile(THREE, function (s) {
        s.moveTo(X(262), Y(228));
        s.bezierCurveTo(X(300), Y(222), X(334), Y(196), X(372), Y(172));
        s.bezierCurveTo(X(400), Y(156), X(432), Y(148), X(472), Y(147));
        s.lineTo(X(640), Y(147));
        s.bezierCurveTo(X(690), Y(149), X(726), Y(166), X(768), Y(196));
        s.lineTo(X(842), Y(232));
        s.lineTo(X(262), Y(228));
      });
    }
    var shellMat = new THREE.MeshPhysicalMaterial({ color: 0xE9EEF5, transparent: true, opacity: 0.16, roughness: 0.15, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    var edgeMat = new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.55 });
    function shell(shape, depth, bevel) {
      var g = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 28 });
      g.translate(0, 0, -depth / 2);
      var m = new THREE.Mesh(g, shellMat); m.renderOrder = 2; car.add(m);
      var e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edgeMat); e.renderOrder = 3; car.add(e);
      return m;
    }
    shell(lowerShape(), W - 0.36, 0.18);
    shell(cabinShape(), W * 0.8 - 0.24, 0.12);

    // side windows, tinted
    var glassMat = new THREE.MeshBasicMaterial({ color: NAVY, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
    function windowShape(fn) { return new THREE.ShapeGeometry(profile(THREE, fn), 24); }
    var winF = windowShape(function (s) { s.moveTo(X(382), Y(176)); s.bezierCurveTo(X(408), Y(162), X(436), Y(156), X(470), Y(156)); s.lineTo(X(548), Y(156)); s.lineTo(X(548), Y(226)); s.lineTo(X(338), Y(226)); s.bezierCurveTo(X(352), Y(206), X(366), Y(188), X(382), Y(176)); });
    var winR = windowShape(function (s) { s.moveTo(X(562), Y(156)); s.lineTo(X(636), Y(156)); s.bezierCurveTo(X(676), Y(158), X(708), Y(172), X(740), Y(196)); s.lineTo(X(756), Y(226)); s.lineTo(X(562), Y(226)); });
    [1, -1].forEach(function (side) {
      [winF, winR].forEach(function (g) {
        var m = new THREE.Mesh(g, glassMat); m.position.z = side * (W * 0.4 + 0.005); m.renderOrder = 4; car.add(m);
        var e = new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat); e.position.z = m.position.z; car.add(e);
      });
    });

    // ---------- wheels ----------
    var tireMat = new THREE.MeshStandardMaterial({ color: 0x2A3443, roughness: 0.85 });
    var rimMat = new THREE.MeshStandardMaterial({ color: 0xE4E9F0, roughness: 0.35, metalness: 0.6 });
    var wheels = [];
    [[X(235), 1], [X(235), -1], [X(765), 1], [X(765), -1]].forEach(function (p) {
      var w = new THREE.Group();
      var tire = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.12, 16, 40), tireMat);
      var rimG = new THREE.CylinderGeometry(0.3, 0.3, 0.18, 32); rimG.rotateX(Math.PI / 2);
      var rimM = new THREE.Mesh(rimG, rimMat);
      w.add(tire); w.add(rimM);
      for (var i = 0; i < 5; i++) {                // spokes, so the turning shows
        var sp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.04), tireMat);
        sp.rotation.z = i * Math.PI * 2 / 5; sp.position.z = p[1] * 0.1; w.add(sp);
      }
      w.position.set(p[0], Y(318), p[1] * (W / 2 - 0.22));
      car.add(w); wheels.push(w);
    });

    // ---------- parts, one group per category ----------
    var zones = {};
    function mat() { return new THREE.MeshStandardMaterial({ color: PART, roughness: 0.55, metalness: 0.35, transparent: true, opacity: 1 }); }
    function zone(k) { var g = new THREE.Group(); g.userData.k = k; car.add(g); zones[k] = { g: g, mats: [], anchor: new THREE.Vector3() }; return zones[k]; }
    function add(z, geo, x, y, zz, rx, ry, rz) {
      var m = mat(); var mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, zz || 0);
      if (rx) mesh.rotation.x = rx; if (ry) mesh.rotation.y = ry; if (rz) mesh.rotation.z = rz;
      mesh.userData.k = z.g.userData.k; z.g.add(mesh); z.mats.push(m);
      var e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 35), new THREE.LineBasicMaterial({ color: NAVY, transparent: true, opacity: 0.5 }));
      e.position.copy(mesh.position); e.rotation.copy(mesh.rotation); z.g.add(e); z.mats.push(e.material);
      return mesh;
    }
    var B = function (w, h, d) { return new THREE.BoxGeometry(w, h, d); };
    var C = function (r, h, seg) { return new THREE.CylinderGeometry(r, r, h, seg || 24); };

    var z;
    z = zone('engine');
    add(z, B(0.96, 0.4, 1.3), X(194), Y(266));
    add(z, B(0.8, 0.12, 1.1), X(194), Y(240));
    for (var i = 0; i < 4; i++) add(z, C(0.07, 0.08), X(166) + i * 0.19, Y(232), 0);
    z.anchor.set(X(194), Y(236), 0);

    z = zone('cooling');
    add(z, B(0.08, 0.36, 2.2), X(90), Y(290));
    add(z, C(0.16, 0.05), X(104), Y(290), 0.55, 0, 0, Math.PI / 2);
    add(z, C(0.16, 0.05), X(104), Y(290), -0.55, 0, 0, Math.PI / 2);
    z.anchor.set(X(90), Y(272), 0);

    z = zone('electrical');
    add(z, B(0.36, 0.28, 0.5), X(270), Y(264), 0.95);
    add(z, C(0.04, 0.06), X(260), Y(247), 0.85); add(z, C(0.04, 0.06), X(280), Y(247), 1.05);
    z.anchor.set(X(270), Y(250), 0.95);

    z = zone('filters');
    add(z, C(0.1, 0.24), X(196), Y(302), 0.45);
    add(z, B(0.6, 0.08, 0.9), X(194), Y(292), 0);           // oil pan
    z.anchor.set(X(196), Y(290), 0.45);

    z = zone('transmission');
    add(z, B(0.56, 0.36, 0.62), X(322), Y(284));
    add(z, C(0.2, 0.12), X(296), Y(284), 0, 0, 0, Math.PI / 2);
    z.anchor.set(X(322), Y(266), 0);

    z = zone('steering');
    var wheel = add(z, new THREE.TorusGeometry(0.17, 0.028, 12, 32), X(400), Y(204), 0.72, 0, Math.PI / 2, 0);
    wheel.rotation.x = -0.35;
    add(z, C(0.025, 0.6), X(372), Y(226), 0.72, 0, 0, -0.9);
    add(z, C(0.04, W - 0.7), X(235), Y(318), 0, Math.PI / 2, 0, 0);   // front axle / rack
    add(z, C(0.04, 5.0), 0, Y(326), 0, 0, 0, Math.PI / 2);             // drive shaft
    z.anchor.set(X(400), Y(186), 0.72);

    z = zone('accessories');
    add(z, B(0.03, 0.18, 0.32), X(440), Y(210), 0, 0, 0, -0.25);
    z.anchor.set(X(440), Y(198), 0);

    z = zone('interior');
    [0.72, -0.72].forEach(function (s) {
      add(z, B(0.62, 0.12, 0.58), X(470), Y(296), s);
      add(z, B(0.12, 0.86, 0.56), X(506), Y(246), s, 0, 0, -0.12);
      add(z, B(0.16, 0.14, 0.3), X(512), Y(196), s, 0, 0, -0.12);
    });
    add(z, B(0.7, 0.12, 2.0), X(640), Y(298), 0);
    add(z, B(0.12, 0.84, 2.0), X(674), Y(250), 0, 0, 0, -0.14);
    z.anchor.set(X(506), Y(204), 0.72);

    z = zone('fuel');
    add(z, B(0.9, 0.16, 1.4), X(642), Y(311), 0);
    add(z, C(0.08, 0.05), X(800), Y(248), W / 2 - 0.12, Math.PI / 2, 0, 0);
    z.anchor.set(X(642), Y(300), 0);

    z = zone('exhaust');
    add(z, C(0.045, 5.4), X(566), Y(330), -0.55, 0, 0, Math.PI / 2);
    add(z, B(0.44, 0.14, 0.32), X(462), Y(330), -0.55);
    add(z, C(0.13, 0.56, 24), X(862), Y(330), -0.55, 0, 0, Math.PI / 2);
    add(z, C(0.05, 0.3), X(905), Y(330), -0.55, 0, 0, Math.PI / 2);
    z.anchor.set(X(862), Y(316), -0.55);

    z = zone('body');
    [1, -1].forEach(function (s) {
      add(z, B(0.16, 0.14, 0.62), X(90), Y(262), s * 1.1);
      add(z, B(0.1, 0.18, 0.5), X(926), Y(266), s * 1.2);
      add(z, B(0.2, 0.1, 0.16), X(338), Y(212), s * (W * 0.4 + 0.12));   // mirrors
    });
    z.anchor.set(X(90), Y(248), 1.1);

    z = zone('brakes');
    wheels.forEach(function (w) {
      var side = w.position.z > 0 ? 1 : -1;
      var d = C(0.24, 0.04, 32); d.rotateX(Math.PI / 2);
      add(z, d, w.position.x, w.position.y, w.position.z - side * 0.2);
      add(z, B(0.14, 0.2, 0.1), w.position.x - 0.18, w.position.y + 0.14, w.position.z - side * 0.2);
    });
    z.anchor.set(X(235), Y(296), W / 2 - 0.4);

    // soft ground shadow
    var cv = document.createElement('canvas'); cv.width = cv.height = 128;
    var cx = cv.getContext('2d'); var gr = cx.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(16,35,63,0.32)'); gr.addColorStop(1, 'rgba(16,35,63,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128);
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(11, 5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = Y(368) + 0.01; scene.add(shadow);

    car.position.y = -0.5;
    shadow.position.y += car.position.y;

    // ---------- labels (HTML over the canvas) ----------
    var tip = document.createElement('span'); tip.className = 'wb-cm3-tip'; tip.setAttribute('aria-hidden', 'true'); el.appendChild(tip);
    var dot = document.createElement('span'); dot.className = 'wb-cm3-dot'; dot.setAttribute('aria-hidden', 'true'); el.appendChild(dot);

    // ---------- state ----------
    var sel = opts.sel || 'engine', hover = null;
    function paint() {
      var show = hover || sel;
      Object.keys(zones).forEach(function (k) {
        var on = k === show, dim = !!hover && !on;
        zones[k].mats.forEach(function (m) {
          if (m.isLineBasicMaterial) { m.color.setHex(on ? RED : NAVY); m.opacity = dim ? 0.15 : (on ? 0.9 : 0.5); }
          else { m.color.setHex(on ? RED : PART); m.emissive && m.emissive.setHex(on ? 0x5A0A12 : 0x000000); m.opacity = dim ? 0.3 : 1; }
        });
      });
      tip.textContent = names[show] || '';
    }
    paint();

    // ---------- camera orbit ----------
    var theta = -2.4, phi = 0.3, dist = 11.8, target = new THREE.Vector3(0, 0.25, 0);
    var goalTheta = -0.62, auto = !reduced, lastTouch = 0, intro = reduced ? 1 : 0;
    var vel = 0;
    function placeCamera() {
      camera.position.set(target.x + dist * Math.cos(phi) * Math.sin(theta), target.y + dist * Math.sin(phi), target.z + dist * Math.cos(phi) * Math.cos(theta));
      camera.lookAt(target);
    }

    var ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), down = null, moved = false;
    var canvas = renderer.domElement;
    function pick(ev) {
      var r = canvas.getBoundingClientRect();
      ptr.x = ((ev.clientX - r.left) / r.width) * 2 - 1; ptr.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      var meshes = []; Object.keys(zones).forEach(function (k) { zones[k].g.children.forEach(function (c) { if (c.isMesh) meshes.push(c); }); });
      var hit = ray.intersectObjects(meshes, false)[0];
      return hit ? hit.object.userData.k : null;
    }
    function onDown(ev) { down = { x: ev.clientX, y: ev.clientY, t: theta, p: phi }; moved = false; vel = 0; lastTouch = performance.now(); }
    function onMove(ev) {
      if (down) {
        var dx = ev.clientX - down.x, dy = ev.clientY - down.y;
        if (!moved && Math.abs(dx) + Math.abs(dy) > 6) { moved = true; try { canvas.setPointerCapture(ev.pointerId); } catch (e) {} el.classList.add('is-drag'); }
        if (moved) {
          var nt = down.t - dx * 0.008; vel = nt - theta; theta = nt;
          phi = Math.max(0.04, Math.min(1.1, down.p + dy * 0.005));
          lastTouch = performance.now();
        }
        return;
      }
      if (ev.pointerType !== 'mouse') return;
      lastTouch = performance.now();               // hold still while the mouse is over the car
      var k = pick(ev);
      canvas.style.cursor = k ? 'pointer' : 'grab';
      if (k !== hover) { hover = k; paint(); opts.onHover && opts.onHover(k); }
    }
    function onUp(ev) {
      if (down && !moved) { var k = pick(ev); if (k) { sel = k; hover = null; paint(); opts.onPick && opts.onPick(k); } }
      down = null; el.classList.remove('is-drag'); lastTouch = performance.now();
    }
    function onLeave() { if (!down && hover) { hover = null; paint(); opts.onHover && opts.onHover(null); } }
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);

    // ---------- size, visibility, loop ----------
    function resize() {
      var w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h;
      dist = w / h < 1.5 ? 17 : 11.8;                       // narrow screens: step back
      camera.updateProjectionMatrix();
    }
    var ro = new ResizeObserver(resize); ro.observe(el); resize();
    var visible = true;
    var io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0 }); io.observe(el);

    var v = new THREE.Vector3(), clock = new THREE.Clock(), raf = 0;
    function project(p, node, dy) {
      v.copy(p).applyMatrix4(car.matrixWorld);
      v.project(camera);
      node.style.left = ((v.x + 1) / 2 * 100) + '%';
      node.style.top = ((1 - v.y) / 2 * 100) + '%';
      node.style.opacity = v.z < 1 ? '1' : '0';
    }
    function frame() {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      var dt = Math.min(clock.getDelta(), 0.05), now = performance.now();
      if (intro < 1) { intro = Math.min(1, intro + dt / 1.8); var e = 1 - Math.pow(1 - intro, 3); theta = -2.4 + (goalTheta + 2.4) * e; }
      else if (!down) {
        if (Math.abs(vel) > 0.0005) { theta += vel; vel *= 0.92; }        // fling
        else if (auto && now - lastTouch > 2500) theta += dt * 0.28;        // turn on its own
      }
      var spin = (down && moved) ? vel * 6 : (auto ? dt * 1.6 : 0);
      wheels.forEach(function (w) { w.rotation.z -= spin; });
      placeCamera();
      renderer.render(scene, camera);
      var show = hover || sel;
      project(zones[show].anchor, tip); project(zones[show].anchor, dot);
    }
    frame();

    return {
      set: function (s) { var ch = false; if (s.sel && s.sel !== sel) { sel = s.sel; ch = true; } if ('hover' in s && s.hover !== hover) { hover = s.hover; ch = true; } if (ch) paint(); },
      dispose: function () { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); renderer.dispose(); el.innerHTML = ''; }
    };
  }

  window.WBCar3D = { mount: mount };
})();
