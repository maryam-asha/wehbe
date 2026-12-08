/* WEHBE AUTO SERVICES · 3D parts explorer · vehicle
   Builds one coherent front-engine, rear-wheel-drive saloon (4.62 m) out of independently
   addressable components. Each component is a THREE.Group named with its component id
   (see catalog.js); its meshes carry userData.comp so picking can find it.

   Component record:
     { id, type, layer: 'shell' | 'cabin' | 'inner' | 'wheel', group, explode: Vector3,
       delay, meshes: [], materials: [], center: Vector3 (base pose), selectable, cats }

   Layers drive the visualisation modes: 'shell' (panels, glass, lights) is ghosted in the
   transparent view, 'cabin' (seats, dash) fades out, 'inner' and 'wheel' stay solid.
   `explode` is the offset of the component in the exploded view (metres, car axes). */
(function () {
  'use strict';

  function build(THREE, mats) {
    var G = WBX.geometry, B = WBX.body, cat = WBX.catalog, lib = mats.lib;
    var D = B.dims, AF = D.AXLE_F, AR = D.AXLE_R, WY = D.WHEEL_Y, TR = 0.79;
    var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };

    var root = new THREE.Group(); root.name = 'vehicle';
    var comps = [], byId = {};
    var edgeMat = new THREE.LineBasicMaterial({ color: 0xD6E4F5, transparent: true, opacity: 0, depthWrite: false });

    function comp(id, layer, ex, delay) {
      if (byId[id]) return byId[id];
      var g = new THREE.Group(); g.name = id; root.add(g);
      var c = { id: id, type: id, layer: layer, group: g, explode: V(ex[0], ex[1], ex[2]), delay: delay || 0,
        meshes: [], materials: [], edges: [], cache: {}, center: new THREE.Vector3(),
        selectable: cat.selectable(id), cats: cat.catsOf(id) };
      comps.push(c); byId[id] = c;
      return c;
    }
    function matFor(c, key) {
      if (c.cache[key]) return c.cache[key];
      var m = lib[key].clone();
      m.userData.base = { color: m.color.clone(), emissive: m.emissive ? m.emissive.clone() : null, ei: m.emissiveIntensity || 0,
        opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite, env: m.envMapIntensity };
      m.userData.key = key;
      c.cache[key] = m; c.materials.push(m);
      return m;
    }
    /** add geometry to component; o = { p:[x,y,z], r:[x,y,z], order, shadow } */
    function add(c, geo, key, o) {
      o = o || {};
      var m = new THREE.Mesh(geo, matFor(c, key));
      if (o.p) m.position.set(o.p[0], o.p[1], o.p[2]);
      if (o.r) m.rotation.set(o.r[0], o.r[1], o.r[2], o.order || 'XYZ');
      if (o.s) m.scale.set(o.s[0], o.s[1], o.s[2]);
      var seeThrough = key === 'glass' || key === 'lensClear' || key === 'lensRed';
      m.castShadow = o.shadow !== false && !seeThrough;
      m.userData.comp = c;
      c.group.add(m); c.meshes.push(m);
      return m;
    }
    function rod(c, a, b, r, key, seg) {
      var A = V(a[0], a[1], a[2]), Bv = V(b[0], b[1], b[2]), d = Bv.clone().sub(A), len = d.length();
      var g = new THREE.CylinderGeometry(r, r, len, seg || 14);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())));
      g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2);
      return add(c, g, key);
    }
    function tube(c, pts, r, key, closed) { return add(c, G.tube(pts, r, null, 10, closed), key); }

    var SIDES = [[1, 'r'], [-1, 'l']];

    /* ---------------- body shell (panels from the parametric surface) ---------------- */
    var EX = {
      bumper_front: [0.95, 0.05, 0], grille: [1.15, 0.08, 0], hood: [1.3, 0.95, 0], windshield: [0.45, 1.05, 0],
      roof: [0, 1.15, 0], rear_glass: [-0.45, 1.0, 0], trunk: [-0.45, 0.95, 0], bumper_rear: [-0.9, 0.05, 0]
    };
    var EXS = { fender: [0.25, 0.55, 1.25], door_front: [0.05, 0.22, 1.1], door_rear: [-0.1, 0.22, 1.1], quarter: [-0.25, 0.55, 1.2],
      headlight: [0.8, 0.3, 0.35], taillight: [-0.78, 0.3, 0.35], mirror: [0.1, 0.4, 1.45] };
    function exFor(id) {
      if (EX[id]) return EX[id];
      var i = id.lastIndexOf('_'), t = id.slice(0, i), s = id.slice(i + 1) === 'l' ? -1 : 1, e = EXS[t];
      return e ? [e[0], e[1], e[2] * s] : [0, 0, 0];
    }
    function projectUV(g, scale) {
      var p = g.attributes.position, uv = g.attributes.uv;
      for (var i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) * scale, p.getY(i) * scale);
      uv.needsUpdate = true;
    }

    B.plan().forEach(function (pn) {
      var c = comp(pn.id, 'shell', exFor(pn.id), /light/.test(pn.id) ? 0.04 : 0);
      c.type = pn.type;
      pn.rects.forEach(function (r) {
        pn.sides.forEach(function (side) {
          var g = B.patch(r[0], r[1], r[2], r[3], side, { off: pn.opt.off || 0 });
          if (pn.mat === 'grille') projectUV(g, 2.2);
          var m = add(c, g, pn.mat);
          if (pn.opt.light) m.renderOrder = 2;
          if (pn.mat === 'paint' || pn.mat === 'trimBlack') {
            var e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 40), edgeMat);
            e.userData.isEdge = true; e.visible = false; c.group.add(e); c.edges.push(e);
          }
          // light internals: housing + LED strip, set back behind the lens
          if (pn.opt.light === 'head') {
            add(c, B.patch(r[0], r[1], r[2], r[3], side, { off: -0.016 }), 'reflector', { shadow: false });
            add(c, B.patch(r[0] + 0.03, r[1] - 0.01, r[3] - 0.03, r[3] - 0.012, side, { off: -0.006 }), 'led', { shadow: false });
          } else if (pn.opt.light === 'tail') {
            add(c, B.patch(r[0], r[1], r[2], r[3], side, { off: -0.014 }), 'plasticBlack', { shadow: false });
            add(c, B.patch(r[0] + 0.02, r[1] - 0.02, r[3] - 0.035, r[3] - 0.02, side, { off: -0.005 }), 'ledRed', { shadow: false });
          }
        });
      });
    });

    // headlight projectors
    SIDES.forEach(function (sd) {
      var c = byId['headlight_' + sd[1]];
      [2.07, 2.16].forEach(function (x) {
        var p = B.point(x, 0.39, sd[0]), n = B.normal(x, 0.39, sd[0]);
        p.addScaledVector(n, -0.012);
        add(c, new THREE.SphereGeometry(0.024, 20, 14), 'chrome', { p: [p.x, p.y, p.z], shadow: false });
      });
    });

    // door handles
    SIDES.forEach(function (sd) {
      [['door_front_', -0.24], ['door_rear_', -1.02]].forEach(function (h) {
        var p = B.point(h[1], D.SA * 0.86, sd[0]), n = B.normal(h[1], D.SA * 0.86, sd[0]);
        p.addScaledVector(n, 0.01);
        add(byId[h[0] + sd[1]], G.rbox(0.13, 0.024, 0.03, 0.011), 'chrome', { p: [p.x, p.y, p.z] });
      });
    });

    // mirrors
    SIDES.forEach(function (sd) {
      var s = sd[0], c = comp('mirror_' + sd[1], 'shell', exFor('mirror_' + sd[1]), 0.04);
      c.type = 'mirror';
      var x = 0.66, base = B.point(x, D.SA + 0.03, s), y = base.y + 0.07, z = base.z + s * 0.12;
      add(c, G.rbox(0.19, 0.11, 0.17, 0.045), 'paint', { p: [x, y, z] });
      add(c, G.rbox(0.012, 0.092, 0.15, 0.004), 'reflector', { p: [x - 0.098, y, z] });
      add(c, G.rbox(0.07, 0.03, 0.09, 0.01), 'trimBlack', { p: [x + 0.01, y - 0.045, base.z + s * 0.035] });
    });

    // structure: floor pan, tunnel, firewall, wheel-arch liners
    var sh = comp('shell', 'shell', [0, 0, 0], 0);
    add(sh, G.rbox(1.62, 0.025, 0.64, 0.01), 'underbody', { p: [0.04, 0.225, 0.495] });
    add(sh, G.rbox(1.62, 0.025, 0.64, 0.01), 'underbody', { p: [0.04, 0.225, -0.495] });
    add(sh, G.rbox(1.0, 0.025, 1.62, 0.01), 'underbody', { p: [-1.25, 0.39, 0] });
    add(sh, G.rbox(0.025, 0.17, 1.62, 0.01), 'underbody', { p: [-0.76, 0.31, 0] });
    add(sh, G.rbox(1.62, 0.02, 0.36, 0.01), 'underbody', { p: [0.04, 0.6, 0] });
    SIDES.forEach(function (sd) { add(sh, G.rbox(1.62, 0.38, 0.02, 0.008), 'underbody', { p: [0.04, 0.41, sd[0] * 0.18] }); });
    add(sh, G.rbox(0.02, 0.32, 1.58, 0.008), 'underbody', { p: [0.86, 0.76, 0] });
    SIDES.forEach(function (sd) { add(sh, G.rbox(0.02, 0.36, 0.62, 0.008), 'underbody', { p: [0.86, 0.42, sd[0] * 0.49] }); });
    // wheel-arch liners travel with their fender / quarter panel
    [[AF, 'fender_'], [AR, 'quarter_']].forEach(function (ax) {
      SIDES.forEach(function (sd) {
        var g = new THREE.CylinderGeometry(D.ARCH_R - 0.004, D.ARCH_R - 0.004, 0.3, 40, 1, true, Math.PI / 2 - 0.42, Math.PI + 0.84);
        g.rotateX(Math.PI / 2);
        add(byId[ax[1] + sd[1]], g, 'archLiner', { p: [ax[0], WY, sd[0] * 0.755], shadow: false });
      });
    });

    /* ---------------- wheels, brakes, suspension ---------------- */
    var tyreA = [[0.232, -0.1], [0.26, -0.108], [0.29, -0.112], [0.312, -0.11], [0.322, -0.104]];
    var tread = [[0.322, -0.104], [0.331, -0.095], [0.335, -0.08], [0.335, 0.08], [0.331, 0.095], [0.322, 0.104]];
    var tyreB = [[0.322, 0.104], [0.312, 0.11], [0.29, 0.112], [0.26, 0.108], [0.232, 0.1]];
    [['f', AF], ['r', AR]].forEach(function (ax) {
      SIDES.forEach(function (sd) {
        var s = sd[0], k = ax[0] + sd[1], x = ax[1], front = ax[0] === 'f';
        // wheel & tyre (shown, not sold in the ten categories)
        var w = comp('wheel_' + k, 'wheel', [0, 0, s * 1.0], 0.08); w.type = 'wheel';
        add(w, G.lathe(tyreA, 'z', 72), 'sidewall', { p: [x, WY, s * TR] });
        add(w, G.lathe(tread, 'z', 96), 'rubber', { p: [x, WY, s * TR] });
        add(w, G.lathe(tyreB, 'z', 72), 'sidewall', { p: [x, WY, s * TR] });
        add(w, G.cyl(0.229, 0.229, 0.2, 'z', 48, true), 'darkSteel', { p: [x, WY, s * (TR - 0.005)] });
        var face = add(w, G.wheelFace(0.226, 5, 0.022), 'rim', { p: [x, WY, s * (TR + 0.085)] });
        if (s < 0) face.rotation.y = Math.PI;
        add(w, G.cyl(0.042, 0.048, 0.03, 'z', 24), 'chrome', { p: [x, WY, s * (TR + 0.1)] });
        for (var i = 0; i < 5; i++) {
          var a = i * Math.PI * 2 / 5 + 0.3;
          add(w, G.cyl(0.011, 0.011, 0.02, 'z', 8), 'chrome', { p: [x + Math.cos(a) * 0.062, WY + Math.sin(a) * 0.062, s * (TR + 0.095)] });
        }
        // brake disc
        var d = comp('brake_disc_' + k, 'inner', [0, 0, s * 0.55], 0.14);
        add(d, G.cyl(front ? 0.165 : 0.152, front ? 0.165 : 0.152, front ? 0.028 : 0.02, 'z', 56), 'disc', { p: [x, WY, s * 0.7] });
        add(d, G.cyl(0.085, 0.085, 0.05, 'z', 32), 'darkSteel', { p: [x, WY, s * 0.725] });
        // caliper (sits behind and above the axle) + pads
        var ca = Math.PI * 0.62, span = 0.95, r0 = front ? 0.118 : 0.112, r1 = front ? 0.188 : 0.172;
        var cp = comp('caliper_' + k, 'inner', [0, 0.06, s * 0.72], 0.16);
        add(cp, G.sector(r0, r1, ca - span / 2, ca + span / 2, front ? 0.085 : 0.07, 0.012), 'caliper', { p: [x, WY, s * 0.7] });
        add(cp, G.cyl(0.012, 0.012, 0.02, 'z', 10), 'alu', { p: [x + Math.cos(ca) * 0.17, WY + Math.sin(ca) * 0.17, s * 0.748] });
        var pd = comp('brake_pads_' + k, 'inner', [0, 0.03, s * 0.64], 0.18);
        [-1, 1].forEach(function (f) {
          add(pd, G.sector(r0 + 0.006, (front ? 0.165 : 0.152) - 0.004, ca - span * 0.38, ca + span * 0.38, 0.012, 0.002), 'pad', { p: [x, WY, s * (0.7 + f * 0.024)] });
        });
        // hub & knuckle
        var hb = comp('hub_' + k, 'inner', [0, 0, s * 0.38], 0.2);
        add(hb, G.cyl(0.062, 0.07, 0.07, 'z', 28), 'steel', { p: [x, WY, s * 0.655] });
        add(hb, G.rbox(0.09, 0.24, 0.06, 0.02), 'castAlu', { p: [x, WY + 0.02, s * 0.62] });
        if (front) add(hb, G.rbox(0.16, 0.03, 0.04, 0.01), 'castAlu', { p: [x + 0.1, WY - 0.05, s * 0.62] });

        // suspension
        if (front) {
          var st = comp('strut_' + k, 'inner', [0, 0.3, s * 0.25], 0.18);
          add(st, G.cyl(0.032, 0.032, 0.24, 'y', 20), 'shock', { p: [x, 0.55, s * 0.6] });
          add(st, G.cyl(0.011, 0.011, 0.14, 'y', 12), 'chrome', { p: [x, 0.72, s * 0.6] });
          add(st, G.cyl(0.07, 0.07, 0.02, 'y', 28), 'darkSteel', { p: [x, 0.79, s * 0.6] });
          add(st, G.cyl(0.075, 0.075, 0.012, 'y', 28), 'darkSteel', { p: [x, 0.52, s * 0.6] });
          var sp = comp('spring_' + k, 'inner', [0, 0.42, s * 0.36], 0.2);
          add(sp, G.helix(0.068, 0.53, 0.775, 5.2, 0.011), 'spring', { p: [x, 0, s * 0.6] });
          var ca1 = comp('control_arm_' + k, 'inner', [0, -0.1, s * 0.28], 0.2);
          rod(ca1, [x, 0.235, s * 0.63], [x + 0.2, 0.25, s * 0.3], 0.017, 'darkSteel');
          rod(ca1, [x, 0.235, s * 0.63], [x - 0.24, 0.25, s * 0.3], 0.017, 'darkSteel');
          add(ca1, G.cyl(0.028, 0.028, 0.05, 'x', 16), 'rubber', { p: [x + 0.2, 0.25, s * 0.3] });
          add(ca1, G.cyl(0.028, 0.028, 0.05, 'x', 16), 'rubber', { p: [x - 0.24, 0.25, s * 0.3] });
          add(ca1, new THREE.SphereGeometry(0.026, 14, 10), 'steel', { p: [x, 0.235, s * 0.63] });
        } else {
          var sk = comp('strut_' + k, 'inner', [0, 0.3, s * 0.25], 0.18);
          add(sk, G.cyl(0.03, 0.03, 0.26, 'y', 20), 'shock', { p: [x - 0.13, 0.43, s * 0.58] });
          add(sk, G.cyl(0.01, 0.01, 0.14, 'y', 12), 'chrome', { p: [x - 0.13, 0.62, s * 0.58] });
          add(sk, G.cyl(0.045, 0.045, 0.02, 'y', 20), 'darkSteel', { p: [x - 0.13, 0.69, s * 0.58] });
          var rs = comp('spring_' + k, 'inner', [0, 0.32, s * 0.36], 0.2);
          add(rs, G.helix(0.062, 0.27, 0.47, 4.2, 0.011), 'spring', { p: [x + 0.12, 0, s * 0.55] });
          var ra = comp('control_arm_' + k, 'inner', [0, -0.08, s * 0.28], 0.2);
          rod(ra, [x + 0.12, 0.25, s * 0.55], [x + 0.28, 0.26, s * 0.27], 0.016, 'darkSteel');
          rod(ra, [x, 0.235, s * 0.63], [x + 0.12, 0.25, s * 0.55], 0.016, 'darkSteel');
          rod(ra, [x, 0.235, s * 0.63], [x - 0.22, 0.25, s * 0.28], 0.016, 'darkSteel');
          rod(ra, [x, 0.46, s * 0.61], [x - 0.04, 0.5, s * 0.3], 0.013, 'darkSteel');
          add(ra, G.rbox(0.18, 0.05, 0.08, 0.015), 'darkSteel', { p: [x + 0.12, 0.255, s * 0.55] });
        }
      });
    });

    // front subframe / crossmember
    var sf = comp('subframe', 'inner', [0, -0.12, 0], 0.22);
    add(sf, G.rbox(0.12, 0.05, 0.72, 0.012), 'darkSteel', { p: [AF, 0.215, 0] });
    SIDES.forEach(function (sd) { add(sf, G.rbox(0.62, 0.05, 0.06, 0.012), 'darkSteel', { p: [AF - 0.02, 0.24, sd[0] * 0.33] }); });

    /* ---------------- steering & drivetrain ---------------- */
    var rk = comp('steering_rack', 'inner', [0.45, -0.1, 0], 0.18);
    add(rk, G.cyl(0.032, 0.032, 0.62, 'z', 20), 'castAlu', { p: [1.66, 0.27, 0] });
    add(rk, G.cyl(0.045, 0.045, 0.1, 'y', 20), 'castAlu', { p: [1.66, 0.31, -0.24] });
    SIDES.forEach(function (sd) {
      var s = sd[0];
      add(rk, G.lathe([[0.02, 0], [0.04, 0.02], [0.028, 0.035], [0.04, 0.05], [0.028, 0.065], [0.04, 0.08], [0.015, 0.1]], 'z', 18), 'rubber', { p: [1.66, 0.27, s * 0.31], r: s < 0 ? [0, Math.PI, 0] : null });
      rod(rk, [1.66, 0.27, s * 0.4], [AF + 0.17, 0.285, s * 0.62], 0.012, 'steel');
    });
    var col = comp('steering_column', 'inner', [0, 0.28, 0], 0.2);
    tube(col, [[1.66, 0.34, -0.24], [1.32, 0.45, -0.31], [0.98, 0.61, -0.36], [0.62, 0.77, -0.38], [0.4, 0.84, -0.38]], 0.017, 'steel');
    add(col, G.cyl(0.04, 0.04, 0.24, 'x', 18), 'plasticBlack', { p: [0.5, 0.81, -0.38], r: [0, 0, -0.38] });
    var swh = comp('steering_wheel', 'inner', [-0.05, 0.62, 0], 0.26);
    var ring = new THREE.TorusGeometry(0.182, 0.017, 14, 56); ring.rotateY(-Math.PI / 2); ring.rotateZ(-0.38); ring.translate(0.32, 0.87, -0.38);
    add(swh, ring, 'leather');
    var hubG = G.cyl(0.06, 0.07, 0.05, 'x', 28); hubG.rotateZ(-0.38); hubG.translate(0.33, 0.87, -0.38);
    add(swh, hubG, 'leather');
    [0, 2.2, -2.2].forEach(function (a) {
      var sg = G.rbox(0.02, 0.14, 0.032, 0.008); sg.translate(0, 0.1, 0);
      sg.rotateX(a); sg.rotateZ(-0.38); sg.translate(0.325, 0.87, -0.38);
      add(swh, sg, 'leather');
    });

    var pr = comp('propshaft', 'inner', [-0.2, -0.16, 0], 0.22);
    rod(pr, [0.1, 0.41, 0], [-0.52, 0.37, 0], 0.034, 'steel', 18);
    rod(pr, [-0.56, 0.368, 0], [-1.2, 0.338, 0], 0.034, 'steel', 18);
    add(pr, G.rbox(0.06, 0.07, 0.12, 0.02), 'rubber', { p: [-0.54, 0.37, 0] });
    [0.1, -1.2].forEach(function (x) { add(pr, G.cyl(0.05, 0.05, 0.04, 'x', 18), 'darkSteel', { p: [x, x > 0 ? 0.41 : 0.338, 0] }); });

    var df = comp('differential', 'inner', [0, -0.12, 0], 0.22);
    add(df, G.lathe([[0.001, -0.26], [0.045, -0.26], [0.05, -0.16], [0.075, -0.12], [0.12, -0.05], [0.13, 0.02], [0.115, 0.08], [0.07, 0.11], [0.001, 0.11]], 'x', 36), 'castAlu', { p: [AR, WY, 0], r: [0, Math.PI, 0] });
    add(df, G.cyl(0.07, 0.07, 0.28, 'z', 24), 'castAlu', { p: [AR - 0.01, WY, 0] });
    for (var fi = 0; fi < 5; fi++) add(df, G.rbox(0.012, 0.012, 0.2, 0.004), 'castAlu', { p: [AR - 0.13, WY - 0.08 + fi * 0.04, 0] });

    SIDES.forEach(function (sd) {
      var s = sd[0], ax = comp('axle_' + sd[1], 'inner', [0, -0.05, s * 0.22], 0.22);
      rod(ax, [AR, WY, s * 0.15], [AR, WY, s * 0.6], 0.02, 'steel');
      [0.18, 0.57].forEach(function (z) {
        add(ax, G.lathe([[0.02, -0.05], [0.045, -0.035], [0.03, -0.02], [0.048, -0.005], [0.032, 0.01], [0.05, 0.025], [0.03, 0.05]], 'z', 20), 'rubber', { p: [AR, WY, s * z] });
      });
    });

    /* ---------------- engine (inline-4, longitudinal) ---------------- */
    var CX = [1.12, 1.26, 1.4, 1.54];
    var eb = comp('engine_block', 'inner', [0.12, 0.15, 0], 0.14);
    add(eb, G.rbox(0.56, 0.33, 0.4, 0.03), 'castAlu', { p: [1.33, 0.495, 0] });
    add(eb, G.rbox(0.58, 0.04, 0.42, 0.012), 'castAlu', { p: [1.33, 0.645, 0] });
    for (var bi = 0; bi < 5; bi++) {
      SIDES.forEach(function (sd) { add(eb, G.rbox(0.018, 0.26, 0.018, 0.006), 'castAlu', { p: [1.08 + bi * 0.125, 0.48, sd[0] * 0.205] }); });
    }
    SIDES.forEach(function (sd) { add(eb, G.rbox(0.08, 0.06, 0.08, 0.02), 'rubber', { p: [1.36, 0.38, sd[0] * 0.25] }); });

    var hd = comp('cylinder_head', 'inner', [0.12, 0.72, 0], 0.18);
    add(hd, G.rbox(0.55, 0.105, 0.36, 0.02), 'alu', { p: [1.33, 0.715, 0] });
    CX.forEach(function (x) {
      add(hd, G.cyl(0.016, 0.016, 0.1, 'y', 10), 'steel', { p: [x - 0.03, 0.73, 0.06] });
      add(hd, G.cyl(0.016, 0.016, 0.1, 'y', 10), 'steel', { p: [x + 0.03, 0.73, -0.06] });
    });
    var vc = comp('valve_cover', 'inner', [0.12, 0.9, 0], 0.2);
    add(vc, G.rbox(0.5, 0.07, 0.3, 0.03), 'coverBlack', { p: [1.33, 0.8, 0] });
    [-0.075, 0.075].forEach(function (z) { add(vc, G.rbox(0.46, 0.012, 0.022, 0.005), 'alu', { p: [1.33, 0.838, z] }); });
    add(vc, G.cyl(0.03, 0.03, 0.02, 'y', 22), 'alu', { p: [1.16, 0.842, 0.09] });

    var ig = comp('ignition', 'inner', [0.12, 1.06, 0], 0.24);
    CX.forEach(function (x) {
      add(ig, G.cyl(0.021, 0.021, 0.06, 'y', 16), 'plasticBlack', { p: [x, 0.86, 0] });
      add(ig, G.rbox(0.04, 0.02, 0.05, 0.006), 'plasticGrey', { p: [x, 0.88, 0.03] });
      add(ig, G.cyl(0.008, 0.008, 0.08, 'y', 8), 'chrome', { p: [x, 0.79, 0] });
    });

    var ps = comp('pistons', 'inner', [0.12, 0.45, 0], 0.26);
    CX.forEach(function (x, i) {
      var up = i === 0 || i === 3 ? 0.03 : -0.02;
      add(ps, G.cyl(0.042, 0.042, 0.055, 'y', 24), 'alu', { p: [x, 0.6 + up, 0] });
      add(ps, G.rbox(0.022, 0.13, 0.03, 0.008), 'steel', { p: [x, 0.51 + up, 0] });
    });
    add(ps, G.cyl(0.026, 0.026, 0.56, 'x', 18), 'steel', { p: [1.33, 0.42, 0] });

    var tm = comp('timing', 'inner', [0.42, 0.2, 0], 0.2);
    [[0.72, 0.085], [0.72, -0.085]].forEach(function (p) { add(tm, G.cyl(0.056, 0.056, 0.024, 'x', 36), 'steel', { p: [1.635, p[0], p[1]] }); });
    add(tm, G.cyl(0.04, 0.04, 0.024, 'x', 30), 'steel', { p: [1.635, 0.42, 0] });
    add(tm, G.cyl(0.026, 0.026, 0.024, 'x', 20), 'alu', { p: [1.635, 0.58, 0.11] });
    tube(tm, [[1.635, 0.785, -0.085], [1.635, 0.77, -0.135], [1.635, 0.7, -0.142], [1.635, 0.45, -0.042], [1.635, 0.38, 0], [1.635, 0.45, 0.042], [1.635, 0.575, 0.14], [1.635, 0.7, 0.142], [1.635, 0.77, 0.135], [1.635, 0.785, 0.085]], 0.009, 'hose', true);
    add(tm, G.cyl(0.075, 0.075, 0.03, 'x', 36), 'darkSteel', { p: [1.68, 0.42, 0] });

    var im = comp('intake_manifold', 'inner', [0.12, 0.3, -0.32], 0.2);
    CX.forEach(function (x) { tube(im, [[x, 0.7, -0.18], [x, 0.765, -0.25], [x, 0.735, -0.33], [x, 0.63, -0.37]], 0.022, 'castAlu'); });
    add(im, G.cyl(0.062, 0.062, 0.5, 'x', 28), 'castAlu', { p: [1.34, 0.6, -0.375] });

    var op = comp('oil_pan', 'inner', [0.12, -0.06, 0], 0.2);
    add(op, G.rbox(0.48, 0.095, 0.34, 0.025), 'darkSteel', { p: [1.34, 0.2875, 0] });
    add(op, G.cyl(0.012, 0.012, 0.02, 'y', 6), 'steel', { p: [1.5, 0.235, 0] });

    /* ---------------- transmission & clutch ---------------- */
    var gb = comp('gearbox', 'inner', [-0.55, 0.05, 0], 0.18);
    add(gb, G.lathe([[0.001, 0], [0.05, 0], [0.055, 0.08], [0.1, 0.12], [0.115, 0.4], [0.14, 0.62], [0.155, 0.72], [0.2, 0.8], [0.212, 0.92], [0.212, 0.93], [0.001, 0.93]], 'x', 44), 'castAlu', { p: [0.12, 0.42, 0] });
    [0.45, 0.62, 0.79].forEach(function (x) {
      var t = new THREE.TorusGeometry(x > 0.7 ? 0.118 : 0.112, 0.008, 8, 40); t.rotateY(Math.PI / 2);
      add(gb, t, 'castAlu', { p: [x, 0.42, 0] });
    });
    var cl = comp('clutch', 'inner', [-0.22, 0.15, 0], 0.24);
    add(cl, G.cyl(0.13, 0.13, 0.03, 'x', 40), 'steel', { p: [0.955, 0.42, 0] });
    add(cl, G.cyl(0.115, 0.115, 0.012, 'x', 40), 'pad', { p: [0.98, 0.42, 0] });
    for (var ci = 0; ci < 12; ci++) {
      var a = ci * Math.PI / 6, fg = G.rbox(0.006, 0.07, 0.016, 0.002); fg.translate(0, 0.065, 0); fg.rotateX(a); fg.translate(0.936, 0.42, 0);
      add(cl, fg, 'alu');
    }
    var fw = comp('flywheel', 'inner', [-0.05, 0.15, 0], 0.24);
    add(fw, G.cyl(0.15, 0.15, 0.025, 'x', 48), 'steel', { p: [1.03, 0.42, 0] });
    var rg = new THREE.TorusGeometry(0.152, 0.008, 6, 64); rg.rotateY(Math.PI / 2);
    add(fw, rg, 'darkSteel', { p: [1.03, 0.42, 0] });

    /* ---------------- exhaust ---------------- */
    var xm = comp('exhaust_manifold', 'inner', [0.12, 0.25, 0.45], 0.2);
    CX.forEach(function (x) { tube(xm, [[x, 0.69, 0.18], [x, 0.66, 0.255], [x * 0.6 + 1.2 * 0.4, 0.54, 0.295], [1.21, 0.42, 0.285]], 0.019, 'exhaust'); });
    add(xm, G.rbox(0.5, 0.2, 0.012, 0.006), 'heatShield', { p: [1.33, 0.6, 0.315], r: [0.18, 0, 0] });
    var xc = comp('catalytic', 'inner', [0, -0.1, 0.4], 0.2);
    add(xc, G.lathe([[0.001, -0.22], [0.03, -0.22], [0.045, -0.19], [0.072, -0.12], [0.075, 0], [0.072, 0.12], [0.045, 0.19], [0.03, 0.22], [0.001, 0.22]], 'x', 32), 'heatShield', { p: [0.58, 0.215, 0.22], s: [1, 0.8, 1] });
    var xp = comp('exhaust_pipe', 'inner', [0, -0.12, 0.55], 0.2);
    tube(xp, [[1.21, 0.42, 0.285], [1.1, 0.29, 0.27], [0.95, 0.22, 0.24], [0.8, 0.215, 0.22]], 0.026, 'exhaust');
    tube(xp, [[0.36, 0.215, 0.22], [0.0, 0.215, 0.21], [-0.42, 0.22, 0.2]], 0.026, 'exhaust');
    add(xp, G.lathe([[0.001, -0.16], [0.03, -0.16], [0.055, -0.12], [0.058, 0], [0.055, 0.12], [0.03, 0.16], [0.001, 0.16]], 'x', 28), 'exhaust', { p: [-0.58, 0.22, 0.2] });
    tube(xp, [[-0.74, 0.22, 0.2], [-1.1, 0.225, 0.2], [-1.5, 0.225, 0.2], [-1.78, 0.235, 0.16]], 0.026, 'exhaust');
    var mf = comp('muffler', 'inner', [-0.45, -0.1, 0.35], 0.2);
    add(mf, G.cyl(0.11, 0.11, 0.5, 'z', 36), 'exhaust', { p: [-1.92, 0.27, 0.27], s: [1, 0.7, 1] });
    tube(mf, [[-1.92, 0.25, 0.5], [-2.05, 0.245, 0.47], [-2.24, 0.245, 0.45]], 0.026, 'exhaust');
    add(mf, G.cyl(0.036, 0.036, 0.1, 'x', 24, true), 'chrome', { p: [-2.27, 0.245, 0.45] });
    var o2 = comp('o2_sensor', 'inner', [0, -0.05, 0.6], 0.24);
    add(o2, G.cyl(0.012, 0.012, 0.07, 'y', 12), 'steel', { p: [0.92, 0.26, 0.24] });
    add(o2, G.cyl(0.018, 0.018, 0.02, 'y', 6), 'alu', { p: [0.92, 0.235, 0.24] });
    tube(o2, [[0.92, 0.295, 0.24], [0.9, 0.34, 0.2], [0.94, 0.4, 0.15]], 0.005, 'wire');

    /* ---------------- cooling & A/C ---------------- */
    var rd = comp('radiator', 'inner', [0.55, 0.08, 0], 0.16);
    add(rd, G.rbox(0.035, 0.32, 0.66, 0.006), 'fins', { p: [1.98, 0.47, 0] });
    SIDES.forEach(function (sd) { add(rd, G.rbox(0.055, 0.35, 0.05, 0.012), 'plasticBlack', { p: [1.98, 0.47, sd[0] * 0.355] }); });
    add(rd, G.cyl(0.018, 0.018, 0.04, 'y', 12), 'plasticBlack', { p: [1.98, 0.66, 0.33] });
    var cd = comp('condenser', 'inner', [0.85, 0.08, 0], 0.16);
    add(cd, G.rbox(0.018, 0.29, 0.6, 0.004), 'fins', { p: [2.03, 0.46, 0] });
    SIDES.forEach(function (sd) { add(cd, G.rbox(0.025, 0.3, 0.025, 0.006), 'alu', { p: [2.03, 0.46, sd[0] * 0.31] }); });
    var fan = comp('cooling_fan', 'inner', [0.28, 0.08, 0], 0.18);
    var shroud = new THREE.Shape(); shroud.moveTo(-0.31, -0.17); shroud.lineTo(0.31, -0.17); shroud.lineTo(0.31, 0.17); shroud.lineTo(-0.31, 0.17); shroud.lineTo(-0.31, -0.17);
    var hole = new THREE.Path(); hole.absarc(0, 0, 0.158, 0, Math.PI * 2, true); shroud.holes.push(hole);
    var shG = new THREE.ExtrudeGeometry(shroud, { depth: 0.03, bevelEnabled: false, curveSegments: 40 }); shG.rotateY(Math.PI / 2);
    add(fan, shG, 'plasticBlack', { p: [1.91, 0.47, 0] });
    add(fan, G.cyl(0.045, 0.045, 0.05, 'x', 24), 'plasticGrey', { p: [1.905, 0.47, 0] });
    for (var bl = 0; bl < 7; bl++) {
      var ba = bl * Math.PI * 2 / 7;
      add(fan, G.rbox(0.008, 0.11, 0.06, 0.003), 'plasticBlack', { p: [1.915, 0.47 + Math.cos(ba) * 0.09, Math.sin(ba) * 0.09], r: [ba, 0.55, 0] });
    }
    var wp = comp('water_pump', 'inner', [0.5, 0.12, 0.1], 0.22);
    add(wp, G.cyl(0.048, 0.048, 0.06, 'x', 24), 'castAlu', { p: [1.645, 0.555, 0.05] });
    add(wp, G.cyl(0.056, 0.056, 0.02, 'x', 28), 'steel', { p: [1.69, 0.555, 0.05] });
    var th = comp('thermostat', 'inner', [0.32, 0.88, 0.15], 0.24);
    add(th, G.cyl(0.03, 0.035, 0.05, 'y', 18), 'castAlu', { p: [1.6, 0.765, 0.12] });
    var ho = comp('hoses', 'inner', [0.4, 0.35, 0], 0.2);
    tube(ho, [[1.6, 0.79, 0.12], [1.72, 0.8, 0.16], [1.84, 0.73, 0.22], [1.96, 0.62, 0.26]], 0.018, 'hose');
    tube(ho, [[1.96, 0.32, -0.26], [1.86, 0.33, -0.2], [1.78, 0.44, -0.08], [1.66, 0.52, 0.0]], 0.018, 'hose');
    var ac = comp('ac_compressor', 'inner', [0.35, 0.05, 0.42], 0.22);
    add(ac, G.cyl(0.058, 0.058, 0.15, 'x', 24), 'alu', { p: [1.62, 0.38, 0.25] });
    add(ac, G.cyl(0.062, 0.062, 0.025, 'x', 28), 'steel', { p: [1.705, 0.38, 0.25] });
    tube(ac, [[1.58, 0.44, 0.25], [1.75, 0.5, 0.33], [2.0, 0.52, 0.33]], 0.008, 'alu');
    var ct = comp('coolant_tank', 'inner', [0.35, 0.5, 0.4], 0.22);
    add(ct, G.rbox(0.13, 0.13, 0.17, 0.03), 'reservoir', { p: [1.8, 0.66, 0.56] });
    add(ct, G.cyl(0.028, 0.028, 0.025, 'y', 18), 'plasticBlack', { p: [1.79, 0.735, 0.55] });

    /* ---------------- electrical ---------------- */
    var bt = comp('battery', 'inner', [0.05, 0.5, 0.55], 0.2);
    add(bt, G.rbox(0.26, 0.18, 0.17, 0.012), 'plasticBlack', { p: [1.03, 0.64, 0.55] });
    add(bt, G.rbox(0.25, 0.012, 0.16, 0.004), 'batteryTop', { p: [1.03, 0.733, 0.55] });
    add(bt, G.cyl(0.012, 0.014, 0.02, 'y', 12), 'terminalRed', { p: [0.93, 0.748, 0.6] });
    add(bt, G.cyl(0.012, 0.014, 0.02, 'y', 12), 'plasticBlack', { p: [1.13, 0.748, 0.6] });
    var al = comp('alternator', 'inner', [0.35, 0.22, 0.42], 0.22);
    add(al, G.cyl(0.066, 0.066, 0.12, 'x', 28), 'alu', { p: [1.64, 0.58, 0.25] });
    add(al, G.cyl(0.03, 0.03, 0.03, 'x', 18), 'steel', { p: [1.715, 0.58, 0.25] });
    for (var ai = 0; ai < 8; ai++) add(al, G.rbox(0.1, 0.014, 0.004, 0.001), 'darkSteel', { p: [1.64, 0.58 + Math.cos(ai * 0.785) * 0.066, 0.25 + Math.sin(ai * 0.785) * 0.066], r: [ai * 0.785, 0, 0] });
    var stt = comp('starter', 'inner', [0.12, -0.05, -0.4], 0.24);
    add(stt, G.cyl(0.045, 0.045, 0.16, 'x', 24), 'darkSteel', { p: [1.13, 0.31, -0.27] });
    add(stt, G.cyl(0.028, 0.028, 0.1, 'x', 18), 'alu', { p: [1.14, 0.37, -0.27] });
    var ec = comp('ecu', 'inner', [-0.05, 0.75, -0.2], 0.24);
    add(ec, G.rbox(0.04, 0.15, 0.2, 0.008), 'alu', { p: [0.89, 0.75, -0.13] });
    for (var ei = 0; ei < 6; ei++) add(ec, G.rbox(0.012, 0.13, 0.006, 0.002), 'alu', { p: [0.905, 0.75, -0.21 + ei * 0.032] });
    add(ec, G.rbox(0.03, 0.04, 0.08, 0.006), 'plasticBlack', { p: [0.9, 0.67, -0.13] });
    var wr = comp('wiring', 'inner', [0, 0.52, 0], 0.24);
    tube(wr, [[0.98, 0.75, 0.47], [0.92, 0.8, 0.3], [0.92, 0.82, 0.05], [0.92, 0.79, -0.1]], 0.011, 'wire');
    tube(wr, [[0.93, 0.81, 0.0], [1.08, 0.82, -0.03], [1.33, 0.835, -0.11], [1.58, 0.83, -0.11]], 0.009, 'wire');
    tube(wr, [[0.95, 0.74, 0.6], [1.0, 0.5, 0.4], [1.1, 0.34, 0.05], [1.13, 0.33, -0.2]], 0.008, 'terminalRed');
    add(wr, G.rbox(0.13, 0.08, 0.16, 0.012), 'plasticBlack', { p: [0.97, 0.7, 0.32] });

    /* ---------------- fuel ---------------- */
    var ft = comp('fuel_tank', 'inner', [0, -0.12, -0.45], 0.2);
    add(ft, G.rbox(0.58, 0.2, 0.56, 0.05), 'tankBlack', { p: [-0.91, 0.27, -0.38] });
    add(ft, G.rbox(0.5, 0.012, 0.5, 0.006), 'darkSteel', { p: [-0.91, 0.165, -0.38] });
    var fp = comp('fuel_pump', 'inner', [0, 0.3, -0.45], 0.24);
    add(fp, G.cyl(0.07, 0.07, 0.03, 'y', 28), 'plasticGrey', { p: [-0.84, 0.385, -0.36] });
    add(fp, G.cyl(0.015, 0.015, 0.04, 'y', 10), 'alu', { p: [-0.82, 0.41, -0.33] });
    add(fp, G.rbox(0.04, 0.025, 0.03, 0.006), 'plasticBlack', { p: [-0.87, 0.41, -0.39] });
    var fl = comp('fuel_lines', 'inner', [0, -0.08, -0.6], 0.22);
    [0, 0.018].forEach(function (o) {
      tube(fl, [[-0.82, 0.43, -0.33 - o], [-0.66, 0.2, -0.46 - o], [0.2, 0.198, -0.48 - o], [0.78, 0.24, -0.48 - o], [1.0, 0.44, -0.4 - o], [1.06, 0.7, -0.26 - o], [1.09, 0.745, -0.215]], 0.0055, o ? 'wire' : 'alu');
    });
    var ff = comp('fuel_filter', 'inner', [0, -0.12, -0.68], 0.24);
    add(ff, G.cyl(0.032, 0.032, 0.13, 'x', 20), 'alu', { p: [-0.2, 0.2, -0.47] });
    var fr = comp('fuel_rail', 'inner', [0.12, 0.42, -0.24], 0.24);
    add(fr, G.rbox(0.5, 0.026, 0.026, 0.006), 'alu', { p: [1.33, 0.75, -0.215] });
    CX.forEach(function (x) {
      add(fr, G.cyl(0.011, 0.011, 0.05, 'y', 12), 'plasticBlack', { p: [x, 0.72, -0.215] });
      add(fr, G.cyl(0.006, 0.006, 0.025, 'y', 8), 'steel', { p: [x, 0.69, -0.215] });
    });
    var tb = comp('throttle', 'inner', [0.3, 0.3, -0.32], 0.24);
    add(tb, G.cyl(0.046, 0.046, 0.07, 'x', 26), 'alu', { p: [1.625, 0.6, -0.375] });
    add(tb, G.rbox(0.05, 0.06, 0.035, 0.01), 'plasticBlack', { p: [1.62, 0.6, -0.44] });
    var fn = comp('fuel_filler', 'inner', [-0.25, 0.45, -1.1], 0.24);
    tube(fn, [[-1.18, 0.34, -0.52], [-1.28, 0.62, -0.56], [-1.45, 0.78, -0.66], [-1.6, 0.82, -0.8]], 0.022, 'tankBlack');
    add(fn, G.cyl(0.04, 0.04, 0.025, 'z', 24), 'plasticBlack', { p: [-1.62, 0.825, -0.83] });

    /* ---------------- filters, oils & fluids ---------------- */
    var af = comp('air_filter', 'inner', [0.55, 0.45, -0.45], 0.22);
    add(af, G.rbox(0.24, 0.15, 0.22, 0.03), 'plasticBlack', { p: [1.84, 0.6, -0.58] });
    add(af, G.rbox(0.22, 0.015, 0.2, 0.006), 'plasticGrey', { p: [1.84, 0.6, -0.58] });
    tube(af, [[1.72, 0.64, -0.55], [1.7, 0.62, -0.42], [1.66, 0.6, -0.375]], 0.04, 'hose');
    tube(af, [[1.96, 0.63, -0.58], [2.02, 0.6, -0.5], [2.06, 0.58, -0.44]], 0.035, 'plasticBlack');
    var of = comp('oil_filter', 'inner', [0.12, 0.1, -0.42], 0.24);
    add(of, G.cyl(0.045, 0.045, 0.1, 'z', 24), 'capBlue', { p: [1.46, 0.43, -0.25] });
    add(of, G.cyl(0.03, 0.03, 0.015, 'z', 6), 'steel', { p: [1.46, 0.43, -0.305] });
    var cf = comp('cabin_filter', 'inner', [0, 1.0, 0.35], 0.24);
    add(cf, G.rbox(0.16, 0.03, 0.24, 0.008), 'plasticGrey', { p: [0.92, 0.86, 0.3] });
    for (var pi = 0; pi < 9; pi++) add(cf, G.rbox(0.004, 0.026, 0.22, 0.001), 'batteryTop', { p: [0.86 + pi * 0.015, 0.866, 0.3] });
    var wt = comp('washer_tank', 'inner', [0.7, 0.15, 0.5], 0.24);
    add(wt, G.rbox(0.16, 0.18, 0.12, 0.03), 'reservoir', { p: [1.88, 0.38, 0.62] });
    add(wt, G.cyl(0.022, 0.022, 0.03, 'y', 16), 'capBlue', { p: [1.86, 0.485, 0.6] });
    var bb = comp('brake_booster', 'inner', [-0.1, 0.45, -0.55], 0.22);
    add(bb, G.cyl(0.12, 0.12, 0.12, 'x', 36), 'darkSteel', { p: [0.94, 0.64, -0.52] });
    add(bb, G.cyl(0.028, 0.032, 0.16, 'x', 20), 'castAlu', { p: [1.08, 0.64, -0.52] });
    var bf = comp('brake_fluid', 'inner', [-0.1, 0.72, -0.6], 0.26);
    add(bf, G.rbox(0.09, 0.05, 0.07, 0.015), 'reservoir', { p: [1.08, 0.695, -0.52] });
    add(bf, G.cyl(0.02, 0.02, 0.02, 'y', 16), 'capYellow', { p: [1.08, 0.73, -0.52] });

    /* ---------------- cabin (shown, not sold here) ---------------- */
    var cab = comp('interior', 'cabin', [0, 0.45, 0], 0.12);
    SIDES.forEach(function (sd) {
      var z = sd[0] * 0.38;
      add(cab, G.rbox(0.5, 0.12, 0.5, 0.05), 'leather', { p: [-0.12, 0.42, z] });
      add(cab, G.rbox(0.12, 0.62, 0.48, 0.05), 'leather', { p: [-0.42, 0.76, z], r: [0, 0, 0.18] });
      add(cab, G.rbox(0.08, 0.15, 0.26, 0.035), 'leather', { p: [-0.52, 1.13, z], r: [0, 0, 0.18] });
    });
    add(cab, G.rbox(0.5, 0.12, 1.3, 0.05), 'leather', { p: [-1.05, 0.5, 0] });
    add(cab, G.rbox(0.12, 0.52, 1.3, 0.05), 'leather', { p: [-1.36, 0.8, 0], r: [0, 0, 0.26] });
    add(cab, G.rbox(0.4, 0.2, 1.5, 0.06), 'leather', { p: [0.64, 0.8, 0] });
    add(cab, G.rbox(0.02, 0.12, 0.26, 0.006), 'trimBlack', { p: [0.47, 0.95, 0.02], r: [0, 0, 0.25] });
    add(cab, G.rbox(0.7, 0.16, 0.22, 0.04), 'leather', { p: [0.04, 0.45, 0] });
    var sft = comp('shifter', 'inner', [0, 0.6, 0], 0.26);
    add(sft, G.cyl(0.008, 0.008, 0.12, 'y', 10), 'chrome', { p: [0.22, 0.6, 0] });
    add(sft, new THREE.SphereGeometry(0.028, 20, 14), 'leather', { p: [0.22, 0.67, 0] });
    add(sft, G.cyl(0.03, 0.05, 0.05, 'y', 18), 'leather', { p: [0.22, 0.55, 0] });

    /* Fewer draw calls: inside each component, merge meshes that share a material (transforms
       baked in). The component stays its own group, so selection and explosion are unchanged. */
    comps.forEach(function (c) {
      var buckets = {}, order = [];
      c.meshes.forEach(function (m) {
        m.updateMatrix();
        var k = m.material.uuid + '|' + m.castShadow + '|' + m.renderOrder;
        if (!buckets[k]) { buckets[k] = []; order.push(k); }
        buckets[k].push(m);
      });
      var out = [];
      order.forEach(function (k) {
        var list = buckets[k];
        if (list.length === 1) { out.push(list[0]); return; }
        var geos = list.map(function (m) { return m.geometry.clone().applyMatrix4(m.matrix); });
        var mesh = new THREE.Mesh(G.merge(geos), list[0].material);
        mesh.castShadow = list[0].castShadow; mesh.renderOrder = list[0].renderOrder; mesh.userData.comp = c;
        list.forEach(function (m) { c.group.remove(m); m.geometry.dispose(); });
        geos.forEach(function (g) { g.dispose(); });
        c.group.add(mesh); out.push(mesh);
      });
      c.meshes = out;
      if (c.edges.length > 1) {
        var n = 0; c.edges.forEach(function (e) { n += e.geometry.attributes.position.array.length; });
        var arr = new Float32Array(n), o = 0;
        c.edges.forEach(function (e) { arr.set(e.geometry.attributes.position.array, o); o += e.geometry.attributes.position.array.length; c.group.remove(e); e.geometry.dispose(); });
        var eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        var line = new THREE.LineSegments(eg, edgeMat); line.userData.isEdge = true; line.visible = false;
        c.group.add(line); c.edges = [line];
      }
    });

    // base-pose centres (for focus, labels, sorting)
    root.updateMatrixWorld(true);
    var box = new THREE.Box3();
    comps.forEach(function (c) {
      box.makeEmpty();
      c.meshes.forEach(function (m) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); });
      box.getCenter(c.center);
      c.size = box.getSize(new THREE.Vector3()).length();
    });

    return { root: root, components: comps, byId: byId, edgeMaterial: edgeMat };
  }

  window.WBX = window.WBX || {};
  window.WBX.vehicle = { build: build };
})();
