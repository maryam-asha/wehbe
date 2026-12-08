/* WEHBE AUTO SERVICES · 3D parts explorer · body shell
   The car body is one smooth parametric surface P(x, s):
     x = position along the car (rear -2.30 .. front +2.32 m)
     s = position around the half cross-section: 0 = rocker (sill) bottom, SA = beltline,
         SB = top edge of the greenhouse, 1 = centre line of the roof / hood / trunk.
   Panels are rectangles in (x, s) cut from that one surface, so they fit together exactly,
   show real panel gaps, and the lights and glass follow the body's curvature.
   Wheel arches are cut by lifting side vertices onto the arch circle. */
(function () {
  'use strict';
  var THREE;

  var XF = 2.32, XR = -2.30;              // nose, tail
  var SA = 0.45, SB = 0.72;               // section breaks: beltline, greenhouse top
  var ARCH_R = 0.392, WHEEL_Y = 0.335;
  var AXLE_F = 1.40, AXLE_R = -1.35;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function pl(pts) {
    return function (x) {
      if (x <= pts[0][0]) return pts[0][1];
      for (var i = 1; i < pts.length; i++) if (x <= pts[i][0]) { var a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
      return pts[pts.length - 1][1];
    };
  }
  // piecewise-linear profile, rounded by averaging, then tabulated for speed
  function profile(pts, r) {
    var f = pl(pts), x0 = -2.6, step = 0.004, n = Math.round(5.2 / step), tab = new Float32Array(n + 1);
    for (var i = 0; i <= n; i++) { var x = x0 + i * step, s = 0; for (var k = -4; k <= 4; k++) s += f(x + r * k / 4); tab[i] = s / 9; }
    return function (x) { var u = clamp((x - x0) / step, 0, n - 1e-6), i = u | 0, t = u - i; return tab[i] + (tab[i + 1] - tab[i]) * t; };
  }

  var YB = profile([[-2.32, 0.40], [-2.2, 0.33], [-1.98, 0.255], [-1.72, 0.215], [1.74, 0.215], [2.02, 0.24], [2.22, 0.27], [2.36, 0.32]], 0.08);
  var YS = profile([[-2.32, 0.84], [-2.22, 0.94], [-2.02, 0.985], [-1.3, 0.972], [-0.3, 0.935], [0.8, 0.905], [1.5, 0.878], [2.0, 0.81], [2.36, 0.72]], 0.1);
  var H = profile([[-2.6, 0], [-1.77, 0], [-1.16, 0.4], [-0.85, 0.44], [-0.2, 0.445], [0.06, 0.415], [0.84, 0], [2.6, 0]], 0.11);
  var CR = profile([[-2.6, 0.034], [-1.75, 0.04], [-1.15, 0.068], [0.06, 0.068], [0.85, 0.052], [2.6, 0.046]], 0.1);
  var ZG = 0.69;

  function W(x) {
    var xc = (XF + XR) / 2, hl = (XF - XR) / 2, xn = clamp(Math.abs(x - xc) / hl, 0, 1);
    return 0.915 * Math.pow(1 - Math.pow(xn, 5), 0.2) * (1 - 0.05 * sstep(1.3, 2.3, x));
  }

  function bez(a, b, c, d, t) { var u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; }

  // right half cross-section at x, parameter s -> [z, y]
  function section(x, s) {
    var w = W(x), yb = YB(x), ys = YS(x), h = H(x), cr = CR(x);
    var zA = w * 0.985, zg = Math.min(ZG, zA), g = sstep(0, 0.18, h), zE = zA + (zg - zA) * g, yE = ys + h, t;
    if (s <= SA) {
      t = s / SA;
      return [bez(w * 0.93, w * 0.998, w * 1.012, zA, t), bez(yb, yb + 0.004, yb + (ys - yb) * 0.55, ys, t)];
    }
    if (s <= SB) {
      t = (s - SA) / (SB - SA);
      return [bez(zA, zA - (zA - zE) * 0.12, zE + (zA - zE) * 0.12, zE, t), bez(ys, ys + h * 0.33, ys + h * 0.72, yE, t)];
    }
    t = (s - SB) / (1 - SB);
    return [bez(zE, zE * 0.99, zE * 0.62, 0, t), bez(yE, yE + cr * 0.62, yE + cr, yE + cr, t)];
  }

  function archLift(x, y, s) {
    if (s > SA + 0.03) return y;
    var axles = [AXLE_F, AXLE_R];
    for (var i = 0; i < 2; i++) {
      var dx = x - axles[i];
      if (Math.abs(dx) < ARCH_R) { var top = WHEEL_Y + Math.sqrt(ARCH_R * ARCH_R - dx * dx); if (y < top) return top; }
    }
    return y;
  }

  /* Rake: pulls the upper part of the nose back (and the top of the tail forward), so the
     hood leading edge and boot lid curve down into the bumpers instead of a vertical wall. */
  function rake(x, y) {
    var tf = sstep(1.78, XF, x), tr = 1 - sstep(XR, -1.92, x);
    if (tf > 0) { var hf = clamp((y - 0.32) / 0.5, 0, 1); x -= tf * 0.26 * hf * hf; }
    if (tr > 0) { var hr = clamp((y - 0.4) / 0.6, 0, 1); x += tr * 0.12 * hr * hr; }
    return x;
  }

  /** point on the surface; side = +1 right, -1 left */
  function point(x, s, side, arch, out) {
    x = clamp(x, XR, XF);
    var zy = section(x, clamp(s, 0, 1));
    var y = arch ? archLift(x, zy[1], s) : zy[1];
    return out.set(rake(x, zy[1]), y, zy[0] * side);
  }

  var _a = null, _b = null, _c = null, _d = null;
  function normal(x, s, side, out) {
    var e = 1e-3;
    point(x + e, s, side, false, _a); point(x - e, s, side, false, _b);
    _a.sub(_b);                                               // d/dx
    point(x, Math.min(1, s + e), side, false, _c); point(x, Math.max(0, s - e), side, false, _d);
    _c.sub(_d);                                               // d/ds
    if (side > 0) out.crossVectors(_a, _c); else out.crossVectors(_c, _a);
    if (out.lengthSq() < 1e-14) out.set(x > 0 ? 1 : -1, 0, 0);
    return out.normalize();
  }

  /** one patch of the surface: x0..x1, s0..s1 on one side; `off` pushes it along the normal */
  function patch(x0, x1, s0, s1, side, opt) {
    opt = opt || {};
    var off = opt.off || 0, dx = opt.dx || 0.022, ds = opt.ds || 0.013;
    // x samples: uniform, then refined where the plan width changes fast (rounded nose / tail)
    var xs = [], n0 = Math.max(2, Math.ceil((x1 - x0) / dx));
    for (var u = 0; u <= n0; u++) xs.push(x0 + (x1 - x0) * u / n0);
    for (var pass = 0; pass < 7; pass++) {
      var nxt = [xs[0]], changed = false;
      for (var q2 = 1; q2 < xs.length; q2++) {
        var a0 = xs[q2 - 1], a1 = xs[q2];
        if (Math.abs(W(a1) - W(a0)) > 0.025 && a1 - a0 > 2e-4) { nxt.push((a0 + a1) / 2); changed = true; }
        nxt.push(a1);
      }
      xs = nxt; if (!changed) break;
    }
    var nx = xs.length - 1, ns = Math.max(2, Math.ceil((s1 - s0) / ds));
    var pos = new Float32Array((nx + 1) * (ns + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array((nx + 1) * (ns + 1) * 2);
    var p = new THREE.Vector3(), n = new THREE.Vector3(), k = 0, q = 0;
    for (var i = 0; i <= nx; i++) {
      var x = xs[i];
      for (var j = 0; j <= ns; j++) {
        var s = s0 + (s1 - s0) * j / ns;
        point(x, s, side, true, p); normal(x, s, side, n);
        if (off) p.addScaledVector(n, off);
        pos[k] = p.x; pos[k + 1] = p.y; pos[k + 2] = p.z;
        nor[k] = n.x; nor[k + 1] = n.y; nor[k + 2] = n.z; k += 3;
        uv[q++] = (x - XR) / (XF - XR); uv[q++] = s;
      }
    }
    var idx = [];
    for (i = 0; i < nx; i++) for (j = 0; j < ns; j++) {
      var a = i * (ns + 1) + j, b = a + ns + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    // winding: face normal = dP/dx x dP/ds, which points outward on the right side (+z);
    // the left side is mirrored, so its triangles are flipped
    if (side < 0) for (i = 0; i < idx.length; i += 3) { var t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  // rect helper with panel gaps on inner seams
  var GX = 0.0032, GS = 0.0034;
  function R(x0, x1, s0, s1) {
    return [x0 <= XR + 1e-3 ? XR : x0 + GX, x1 >= XF - 1e-3 ? XF : x1 - GX, s0 <= 0 ? 0 : s0 + GS, s1 >= 1 ? 1 : s1 - GS];
  }

  /*  Panel plan. Each entry: component id, rects, material key, sides ('both' | 'l' | 'r'), opts.
      Left = -z (driver side), right = +z.  */
  function plan() {
    var both = [1, -1];
    var P = [];
    function add(id, type, rects, mat, sides, opt) { P.push({ id: id, type: type, rects: rects, mat: mat, sides: sides, opt: opt || {} }); }
    var SG = SA + 0.02, ST = SB - 0.03, SR = SB + 0.015;

    // nose
    add('bumper_front', 'bumper_front', [R(1.985, XF, 0, 0.10), R(1.985, 2.20, 0.10, 0.27), R(1.985, XF, 0.27, 0.315), R(1.985, 2.215, 0.315, 0.33), R(2.215, XF, 0.315, SA), R(2.27, XF, SA, 1)], 'paint', both);
    add('grille', 'grille', [R(2.20, XF, 0.10, 0.27)], 'grille', both, { off: -0.012 });
    add('hood', 'hood', [R(0.825, 2.27, SA, 1)], 'paint', both);
    // sides
    [[1, 'r'], [-1, 'l']].forEach(function (sd) {
      var side = [sd[0]], k = sd[1];
      add('fender_' + k, 'fender', [R(0.825, 1.985, 0, SA)], 'paint', side);
      add('door_front_' + k, 'door_front', [R(-0.39, 0.815, 0, SG)], 'paint', side);
      add('door_front_' + k, 'door_front', [R(-0.355, 0.815, SG, ST)], 'glass', side);
      add('door_rear_' + k, 'door_rear', [R(-1.16, -0.395, 0, SG)], 'paint', side);
      add('door_rear_' + k, 'door_rear', [R(-1.16, -0.43, SG, ST)], 'glass', side);
      add('quarter_' + k, 'quarter', [R(-1.90, -1.16, 0, SA), R(-1.985, -1.90, 0, 0.36), R(-1.73, -1.16, SA, ST)], 'paint', side);
      add('roof', 'roof', [R(-0.43, -0.355, SG, ST)], 'trimBlack', side);
      add('roof', 'roof', [R(-1.73, 0.815, ST, SR)], 'paint', side);
      add('headlight_' + k, 'headlight', [R(1.985, 2.215, 0.33, SA)], 'lensClear', side, { off: 0.002, light: 'head' });
      add('taillight_' + k, 'taillight', [R(-2.27, -1.90, 0.36, SA)], 'lensRed', side, { off: 0.002, light: 'tail' });
    });
    add('windshield', 'windshield', [R(0.06, 0.815, SR, 1)], 'glass', both);
    add('roof', 'roof', [R(-1.16, 0.06, SR, 1)], 'paint', both);
    add('rear_glass', 'rear_glass', [R(-1.73, -1.16, SR, 1)], 'glass', both);
    add('trunk', 'trunk', [R(-2.27, -1.73, SA, 1)], 'paint', both);
    add('bumper_rear', 'bumper_rear', [R(XR, -1.985, 0, 0.36), R(XR, -2.27, 0.36, 1)], 'paint', both);
    return P;
  }

  window.WBX = window.WBX || {};
  window.WBX.body = {
    init: function (three) { THREE = three; _a = new THREE.Vector3(); _b = new THREE.Vector3(); _c = new THREE.Vector3(); _d = new THREE.Vector3(); },
    plan: plan, patch: patch, point: function (x, s, side) { return point(x, s, side, true, new THREE.Vector3()); },
    normal: function (x, s, side) { return normal(x, s, side, new THREE.Vector3()); },
    W: W, YS: YS, YB: YB, H: H,
    dims: { XF: XF, XR: XR, SA: SA, SB: SB, ARCH_R: ARCH_R, WHEEL_Y: WHEEL_Y, AXLE_F: AXLE_F, AXLE_R: AXLE_R }
  };
})();
