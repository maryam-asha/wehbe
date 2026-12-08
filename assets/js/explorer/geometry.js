/* WEHBE AUTO SERVICES · 3D parts explorer · geometry helpers
   Small, reusable builders for mechanical shapes. All lengths in metres.
   Axis convention for the car: +x forward, +y up, +z to the car's right. */
(function () {
  'use strict';
  var THREE;

  function V(x, y, z) { return new THREE.Vector3(x, y, z); }

  /** Box with rounded edges (all 12 edges), centred on the origin. */
  function rbox(w, h, d, r, seg) {
    r = Math.min(r || 0.01, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    var iw = w - 2 * r, ih = h - 2 * r, rr = Math.min(r, iw / 2, ih / 2) * 0.999;
    var s = new THREE.Shape(), x = -iw / 2, y = -ih / 2;
    if (rr > 1e-4) {
      s.moveTo(x + rr, y); s.lineTo(x + iw - rr, y); s.quadraticCurveTo(x + iw, y, x + iw, y + rr);
      s.lineTo(x + iw, y + ih - rr); s.quadraticCurveTo(x + iw, y + ih, x + iw - rr, y + ih);
      s.lineTo(x + rr, y + ih); s.quadraticCurveTo(x, y + ih, x, y + ih - rr);
      s.lineTo(x, y + rr); s.quadraticCurveTo(x, y, x + rr, y);
    } else { s.moveTo(x, y); s.lineTo(x + iw, y); s.lineTo(x + iw, y + ih); s.lineTo(x, y + ih); s.lineTo(x, y); }
    var g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - 2 * r, 1e-4), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: seg || 3, curveSegments: 4 });
    g.translate(0, 0, -(d - 2 * r) / 2);
    g.computeVertexNormals();
    return g;
  }

  /** Cylinder along an axis ('x' | 'y' | 'z'). */
  function cyl(rTop, rBot, len, axis, seg, open) {
    var g = new THREE.CylinderGeometry(rTop, rBot, len, seg || 24, 1, !!open);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    else if (axis === 'z') g.rotateX(Math.PI / 2);
    return g;
  }

  /** Lathe from [[radius, axial], ...] revolved around an axis. */
  function lathe(profile, axis, seg) {
    var pts = profile.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var g = new THREE.LatheGeometry(pts, seg || 40);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    else if (axis === 'z') g.rotateX(Math.PI / 2);
    return g;
  }

  /** Tube along a smooth curve through points [[x,y,z], ...]. */
  function tube(points, radius, segs, radial, closed) {
    var curve = new THREE.CatmullRomCurve3(points.map(function (p) { return V(p[0], p[1], p[2]); }), !!closed, 'centripetal', 0.5);
    return new THREE.TubeGeometry(curve, segs || Math.max(16, points.length * 12), radius, radial || 10, !!closed);
  }

  /** Coil spring between y0 and y1 (along +y), centred on x=z=0. */
  function helix(radius, y0, y1, turns, wire) {
    var curve = new THREE.Curve();
    curve.getPoint = function (t, target) {
      var a = t * Math.PI * 2 * turns;
      return (target || new THREE.Vector3()).set(Math.cos(a) * radius, y0 + (y1 - y0) * t, Math.sin(a) * radius);
    };
    return new THREE.TubeGeometry(curve, Math.round(turns * 28), wire, 8, false);
  }

  /** Annular sector (r0..r1, angle a0..a1) extruded along z by depth, with soft edges. */
  function sector(r0, r1, a0, a1, depth, bevel) {
    var s = new THREE.Shape();
    s.absarc(0, 0, r1, a0, a1, false);
    s.absarc(0, 0, r0, a1, a0, true);
    s.closePath();
    var b = bevel || 0.004;
    var g = new THREE.ExtrudeGeometry(s, { depth: Math.max(depth - 2 * b, 1e-4), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 16 });
    g.translate(0, 0, -(depth - 2 * b) / 2);
    return g;
  }

  /** Alloy wheel face: a disc with `n` window cut-outs (spokes between them), facing +z. */
  function wheelFace(r, n, depth) {
    var s = new THREE.Shape();
    s.absarc(0, 0, r, 0, Math.PI * 2, false);
    var win = Math.PI * 2 / n, spoke = 0.17;            // radians kept as spoke at the rim
    for (var i = 0; i < n; i++) {
      var a0 = i * win + spoke, a1 = (i + 1) * win - spoke * 0.55;
      var h = new THREE.Path();
      var ro = r * 0.86, ri = r * 0.36;
      h.absarc(0, 0, ro, a0 + 0.03, a1 - 0.03, false);
      h.absarc(0, 0, ri, a1 - 0.2, a0 + 0.34, true);
      h.closePath();
      s.holes.push(h);
    }
    var g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3, curveSegments: 48 });
    g.translate(0, 0, -depth / 2);
    return g;
  }

  /** Merge geometries (indexed or not) into one indexed geometry with position, normal and uv. */
  function merge(list) {
    var vcount = 0, icount = 0;
    list.forEach(function (g) { vcount += g.attributes.position.count; icount += g.index ? g.index.count : g.attributes.position.count; });
    var pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), uv = new Float32Array(vcount * 2);
    var idx = vcount > 65535 ? new Uint32Array(icount) : new Uint16Array(icount);
    var vo = 0, io = 0;
    list.forEach(function (g) {
      var n = g.attributes.position.count;
      if (!g.attributes.normal) g.computeVertexNormals();
      pos.set(g.attributes.position.array.subarray(0, n * 3), vo * 3);
      nor.set(g.attributes.normal.array.subarray(0, n * 3), vo * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, n * 2), vo * 2);
      if (g.index) { var a = g.index.array; for (var i = 0; i < a.length; i++) idx[io++] = a[i] + vo; }
      else for (var j = 0; j < n; j++) idx[io++] = vo + j;
      vo += n;
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    return out;
  }

  /** Apply position + rotation to a geometry (bakes the transform). */
  function place(g, x, y, z, rx, ry, rz) {
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)));
    g.translate(x || 0, y || 0, z || 0);
    return g;
  }

  window.WBX = window.WBX || {};
  window.WBX.geometry = {
    init: function (three) { THREE = three; },
    rbox: rbox, cyl: cyl, lathe: lathe, tube: tube, helix: helix, sector: sector,
    wheelFace: wheelFace, merge: merge, place: place, V: function (x, y, z) { return V(x, y, z); }
  };
})();
