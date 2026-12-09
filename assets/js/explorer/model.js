/* WEHBE AUTO SERVICES · 3D parts explorer · photoreal model adapter
   Puts the detailed glTF car (assets/models/concept-car.glb.js, see assets/models/README.md)
   on top of the component system built by vehicle.js, without changing how the rest of the
   explorer works: every visible piece is still a component record with an id from catalog.js
   (hood, door_front_l, brake_disc_fr …), so picking, categories, modes and deep links work as before.

   What it does, in order:
   1. Parses the GLB (meshopt-compressed, WebP textures) and converts it to the explorer's axes
      (+x forward, +y up, +z to the right; the GLB is Z-up with the nose on -Y).
   2. Maps GLB nodes to component ids (MAP below). Clamshell panels are cut into the catalog's
      panels with clean plane cuts (front clamshell -> hood, fenders, front bumper; rear clamshell
      -> trunk lid, quarter panels, rear bumper); multi-part meshes are split into islands.
   3. Removes the procedural body, wheels, brakes, cabin and steering wheel, which the GLB replaces.
   4. Re-packages the procedural mechanicals to fit this body: the GLB is a cab-forward 2+2,
      so the drivetrain becomes mid-engine (engine + transaxle behind the front seats, radiators
      in the nose) and the corner modules move to the GLB's wheel centres. Pipes and harnesses
      that join the front and rear of the car are rebuilt along the tunnel.

   If anything here fails, explorer.js keeps the procedural car, which is complete on its own. */
(function () {
  'use strict';

  var THREE;

  /* ---------------- reference geometry (explorer axes, metres) ---------------- */
  var CC = { AF: 1.485, AR: -1.314, WY: 0.384, TR: 0.976 };        // GLB: axles, wheel centre height, half track
  var PR = { AF: 1.40, AR: -1.35, WY: 0.335, TR: 0.79 };           // procedural car (body.js dims)

  /* Paint: the GLB's two paint materials. Paint 1 = body colour, Paint 2 = accents (sills, splitter,
     hood vent, mirror caps). Deep navy metallic with a clear coat, in line with the site's navy. */
  var PAINT = {
    body: { color: 0x112342, metalness: 0.48, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.03, normalScale: 0.18 },
    accent: { color: 0x07090C, metalness: 0.35, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.08 }
  };

  /* GLB material name -> appearance key (modes.js GHOST table, dim/glow behaviour) */
  function keyOf(name) {
    name = name || '';
    if (/^Paint 1/.test(name)) return 'paint';
    if (/^Paint 2/.test(name)) return 'trimBlack';
    if (name === 'Glass') return 'glass';
    if (name === 'Mirror' || name === 'Hardware') return 'chrome';
    if (name === 'Headlight' || name === 'Signallight') return 'led';
    if (name === 'Brakelight') return 'ledRed';
    if (/^Rim/.test(name)) return 'rim';
    if (/^Tire/.test(name)) return 'rubber';
    if (name === 'Disc') return 'disc';
    if (name === 'Brake') return 'caliper';
    if (name === 'Mechanical') return 'underbody';
    if (/^Interior|Floormat|Panel Sides|Dashboard/.test(name)) return 'leather';
    return 'plasticBlack';
  }

  /* GLB node name -> component id. First rule that matches the mesh or one of its ancestors wins.
     A value of '@split:<name>' hands the mesh to a splitter below. */
  var MAP = [
    [/^BodyDoor([LR])Mirror/, function (m) { return 'mirror_' + m[1].toLowerCase(); }],
    [/^(?:BodyDoor|InteriorDoor)([LR])/, function (m) { return 'door_front_' + m[1].toLowerCase(); }],
    [/^BodyWindshield/, 'windshield'],
    [/^BodyRoofPanel/, 'roof'],
    [/^(?:BodyRearwindow|BodyWindowsRearSides|InteriorRearHatch)/, 'rear_glass'],
    [/^(?:BodyTaillights|BodyTaillightsPanels|BodyTurnsignalsRear)/, '@split:lr:taillight'],
    [/^BodyHeadlights/, '@split:lr:headlight'],
    [/^BodyHoodTopgrill/, 'grille'],
    [/^BodyHoodUnder/, 'bumper_front'],
    [/^BodyHoodInterior/, 'shell'],
    [/^BodyHood/, '@split:front'],
    [/^BodyRearPanelsColor1/, '@split:rear'],
    [/^BodyPillars/, '@split:pillars'],
    [/^BodyPanelsColor2/, '@split:lower'],
    [/^(?:BodyUnderside|InteriorFloor$)/, 'shell'],
    [/^InteriorSteering(?:Cylinder|Wheel|Emblem)/, 'steering_wheel'],
    [/^InteriorSteering(?:Base|DashColumn)/, 'steering_column'],
    [/^InteriorSteeringHandle/, 'shifter'],
    [/^Interior/, 'interior'],
    [/^Wheel(Front|Rear)([LR])BrakeDisc/, function (m) { return 'brake_disc_' + m[1][0].toLowerCase() + m[2].toLowerCase(); }],
    [/^Wheel(Front|Rear)([LR])BrakePad/, function (m) { return 'caliper_' + m[1][0].toLowerCase() + m[2].toLowerCase(); }],
    [/^Wheel(Front|Rear)([LR])/, function (m) { return 'wheel_' + m[1][0].toLowerCase() + m[2].toLowerCase(); }]
  ];

  /* layer + exploded-view offset (metres, explorer axes; z is mirrored for _l) + stagger delay */
  /* The exploded view is laid out in tiers, every move along one main axis, so the parts read as
     arranged rather than scattered and each one still points back to where it belongs:
       upper shell (hood, trunk lid, glass, roof)  -> straight up, as one canopy layer
       flanks (fenders, doors, mirrors, skirts)    -> straight out to the side, fenders lifted clear of the wheels
       ends (bumpers, lamps)                       -> straight forward / back
       mechanicals                                 -> small vertical stacks inside the footprint (INNER below)
       corners                                     -> along the axle: hub, pads, disc, caliper, wheel */
  var EXPLODE = {
    hood: [0.1, 1.22, 0, 0.02], grille: [0.1, 1.5, 0, 0.06], trunk: [-0.1, 1.22, 0, 0.02],
    windshield: [0.04, 1.42, 0, 0.05], roof: [0, 1.56, 0, 0.07], rear_glass: [-0.04, 1.42, 0, 0.05],
    fender: [0.08, 0.62, 0.78, 0.03], quarter: [-0.08, 0.62, 0.78, 0.03], door_front: [0, 0.08, 1.2, 0.04],
    mirror: [0, 0.2, 1.62, 0.08], side_skirt: [0, -0.02, 1.25, 0.03],
    bumper_front: [1.05, -0.02, 0, 0], bumper_rear: [-1.05, -0.02, 0, 0], headlight: [1.0, 0.42, 0, 0.08], taillight: [-1.0, 0.42, 0, 0.08],
    shell: [0, 0, 0, 0], interior: [0, 0.45, 0, 0.12],
    wheel: [0, 0, 1.55, 0.08], brake_disc: [0, 0, 0.92, 0.14], caliper: [0, 0, 1.18, 0.16],
    steering_wheel: [-0.1, 0.66, 0, 0.24], steering_column: [0, 0.32, 0, 0.22], shifter: [-0.2, 0.86, 0, 0.26]
  };
  /* mechanicals, re-aimed for the mid-engine layout (vehicle.js values were for a front engine) */
  var INNER = {
    engine_block: [0, 0.12, 0, 0.14], pistons: [0, 0.44, 0, 0.26], cylinder_head: [0, 0.72, 0, 0.18], valve_cover: [0, 0.9, 0, 0.2],
    ignition: [0, 1.06, 0, 0.24], timing: [0.36, 0.18, 0, 0.2], intake_manifold: [0, 0.3, -0.36, 0.2], oil_pan: [0, -0.14, 0, 0.2],
    exhaust_manifold: [0, 0.22, 0.42, 0.2], water_pump: [0.34, 0.1, 0.1, 0.22], thermostat: [0.3, 0.86, 0.15, 0.24],
    alternator: [0.3, 0.2, 0.42, 0.22], starter: [0, -0.05, -0.42, 0.24], oil_filter: [0, 0.08, -0.48, 0.24],
    fuel_rail: [0, 0.42, -0.26, 0.24], throttle: [0.3, 0.3, -0.34, 0.24], air_filter: [0.34, 0.46, -0.46, 0.22], coolant_tank: [0.2, 0.5, 0.42, 0.22],
    ecu: [0, 0.6, -0.26, 0.24], flywheel: [-0.12, 0.14, 0, 0.24], clutch: [-0.32, 0.14, 0, 0.24], gearbox: [-0.62, 0.05, 0, 0.18],
    differential: [0, -0.26, 0, 0.22], axle_l: [0, -0.06, -0.3, 0.22], axle_r: [0, -0.06, 0.3, 0.22], subframe: [0, -0.16, 0, 0.22],
    steering_rack: [0.28, -0.12, 0, 0.18],
    radiator: [0.42, 0.34, 0, 0.16], condenser: [0.66, 0.34, 0, 0.16], cooling_fan: [0.2, 0.34, 0, 0.18], hoses: [0, 0.14, 0, 0.2],
    ac_compressor: [-0.1, 0.18, 0.46, 0.22], washer_tank: [0.32, 0.1, 0.32, 0.24], battery: [0, 0.56, -0.2, 0.2],
    brake_booster: [-0.05, 0.46, 0, 0.22], brake_fluid: [-0.05, 0.76, 0, 0.26], cabin_filter: [0, 0.82, 0.2, 0.24], wiring: [0, 0.24, 0, 0.24],
    fuel_tank: [0, -0.16, 0, 0.2], fuel_pump: [0, 0.3, 0, 0.24], fuel_lines: [0, -0.06, 0, 0.22], fuel_filter: [0, -0.12, -0.3, 0.24], fuel_filler: [0, 0.2, -0.5, 0.24],
    catalytic: [0, -0.18, 0.46, 0.2], exhaust_pipe: [0, -0.2, 0.6, 0.2], muffler: [-0.36, -0.1, 0.3, 0.2], o2_sensor: [0, 0.06, 0.72, 0.24]
  };
  var CORNER = { hub: [0, 0, 0.42, 0.2], brake_pads: [0, 0, 0.66, 0.18], strut: [0, 0.36, 0.28, 0.18], spring: [0, 0.56, 0.34, 0.2], control_arm: [0, -0.1, 0.3, 0.2] };
  var LAYER = { interior: 'cabin', steering_wheel: 'inner', steering_column: 'inner', shifter: 'inner', wheel: 'wheel',
    brake_disc: 'inner', caliper: 'inner' };

  /* ---------------- geometry utilities ---------------- */
  /** dequantise every attribute to Float32 (meshopt / KHR_mesh_quantization data is int16 / int8) */
  function toFloat(g) {
    Object.keys(g.attributes).forEach(function (k) {
      var a = g.attributes[k];
      if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || a.normalized) {
        var n = a.count, s = a.itemSize, out = new Float32Array(n * s);
        for (var i = 0; i < n; i++) for (var j = 0; j < s; j++) out[i * s + j] = j === 0 ? a.getX(i) : j === 1 ? a.getY(i) : j === 2 ? a.getZ(i) : a.getW(i);
        g.setAttribute(k, new THREE.BufferAttribute(out, s));
      }
    });
    return g;
  }
  function attrNames(g) { return Object.keys(g.attributes); }

  /** split a (non-indexed) geometry by plane n·p = d into [below, above]; straddling triangles are clipped */
  function splitPlane(g, n, d) {
    var names = attrNames(g), A = names.map(function (k) { return g.attributes[k]; });
    var out = [names.map(function () { return []; }), names.map(function () { return []; })];
    var pos = g.attributes.position, cnt = pos.count;
    function vtx(i) { return A.map(function (a) { var v = []; for (var j = 0; j < a.itemSize; j++) v.push(a.array[i * a.itemSize + j]); return v; }); }
    function lerp(a, b, t) { return a.map(function (arr, k) { return arr.map(function (x, j) { return x + (b[k][j] - x) * t; }); }); }
    function dist(v) { return v[0][0] * n.x + v[0][1] * n.y + v[0][2] * n.z - d; }
    function emit(side, poly) {
      for (var i = 1; i + 1 < poly.length; i++) [poly[0], poly[i], poly[i + 1]].forEach(function (v) { v.forEach(function (arr, k) { Array.prototype.push.apply(out[side][k], arr); }); });
    }
    for (var t = 0; t < cnt; t += 3) {
      var V3 = [vtx(t), vtx(t + 1), vtx(t + 2)], D = V3.map(dist);
      if (D[0] <= 0 && D[1] <= 0 && D[2] <= 0) { emit(0, V3); continue; }
      if (D[0] >= 0 && D[1] >= 0 && D[2] >= 0) { emit(1, V3); continue; }
      var lo = [], hi = [];
      for (var i = 0; i < 3; i++) {
        var a = V3[i], b = V3[(i + 1) % 3], da = D[i], db = D[(i + 1) % 3];
        (da <= 0 ? lo : hi).push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) { var c = lerp(a, b, da / (da - db)); lo.push(c); hi.push(c); }
      }
      if (lo.length >= 3) emit(0, lo);
      if (hi.length >= 3) emit(1, hi);
    }
    return out.map(function (arrs) {
      if (!arrs[0].length) return null;
      var ng = new THREE.BufferGeometry();
      names.forEach(function (k, i) { ng.setAttribute(k, new THREE.BufferAttribute(new Float32Array(arrs[i]), A[i].itemSize)); });
      return ng;
    });
  }

  /** connected islands of a geometry (vertices welded by position), each as its own non-indexed geometry */
  function islands(g) {
    var ng = g.index ? g.toNonIndexed() : g, pos = ng.attributes.position, n = pos.count;
    var key = new Map(), id = new Int32Array(n);
    for (var i = 0; i < n; i++) {
      var k = Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4);
      if (!key.has(k)) key.set(k, key.size); id[i] = key.get(k);
    }
    var par = new Int32Array(key.size); for (i = 0; i < par.length; i++) par[i] = i;
    function find(a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }
    for (var t = 0; t < n; t += 3) { var r = find(id[t]); par[find(id[t + 1])] = r; par[find(id[t + 2])] = find(r); }
    var groups = new Map();
    for (t = 0; t < n; t += 3) { var root = find(id[t]); if (!groups.has(root)) groups.set(root, []); groups.get(root).push(t); }
    var names = attrNames(ng), res = [];
    groups.forEach(function (tris) {
      var g2 = new THREE.BufferGeometry();
      names.forEach(function (k) {
        var a = ng.attributes[k], s = a.itemSize, arr = new Float32Array(tris.length * 3 * s), o = 0;
        tris.forEach(function (t0) { for (var v = 0; v < 3; v++) for (var j = 0; j < s; j++) arr[o++] = a.array[(t0 + v) * s + j]; });
        g2.setAttribute(k, new THREE.BufferAttribute(arr, s));
      });
      g2.computeBoundingBox();
      res.push({ geo: g2, c: g2.boundingBox.getCenter(new THREE.Vector3()), s: g2.boundingBox.getSize(new THREE.Vector3()) });
    });
    return res;
  }
  /** merge geometries that share attribute layout (non-indexed) */
  function concat(list) {
    list = list.filter(Boolean);
    if (list.length === 1) return list[0];
    var names = attrNames(list[0]).filter(function (k) { return list.every(function (g) { return g.attributes[k]; }); });
    var g = new THREE.BufferGeometry();
    names.forEach(function (k) {
      var s = list[0].attributes[k].itemSize, len = 0;
      list.forEach(function (x) { len += x.attributes[k].array.length; });
      var arr = new Float32Array(len), o = 0;
      list.forEach(function (x) { arr.set(x.attributes[k].array, o); o += x.attributes[k].array.length; });
      g.setAttribute(k, new THREE.BufferAttribute(arr, s));
    });
    return g;
  }
  var NX = function () { return new THREE.Vector3(1, 0, 0); }, NY = function () { return new THREE.Vector3(0, 1, 0); }, NZ = function () { return new THREE.Vector3(0, 0, 1); };

  /* ---------------- splitters: geometry (non-indexed, explorer axes) -> { compId: geometry } ---------------- */
  var SPLIT = {
    // front clamshell: nose below the lamps -> bumper, the two sides -> fenders, the middle -> hood
    front: function (g) {
      var r = {}, a = splitPlane(g, NX(), 2.02), body = a[0], nose = a[1];
      if (nose) { var b = splitPlane(nose, NY(), 0.5); r.bumper_front = b[0]; body = concat([body, b[1]]); }
      var s1 = splitPlane(body, NZ(), -0.72), s2 = splitPlane(s1[1], NZ(), 0.72);
      r.fender_l = s1[0]; r.hood = s2[0]; r.fender_r = s2[1];
      return r;
    },
    // rear clamshell: tail below the lamps -> bumper, top deck -> trunk lid, sides -> quarter panels
    rear: function (g) {
      var r = {}, a = splitPlane(g, NX(), -1.66), tail = a[0], body = a[1];
      if (tail) { var b = splitPlane(tail, NY(), 0.9); r.bumper_rear = b[0]; body = concat([body, b[1]]); }
      var top = splitPlane(body, NY(), 0.9), deck = top[1], sides = top[0];
      var dk1 = deck ? splitPlane(deck, NZ(), -0.78) : [null, null], dk2 = dk1[1] ? splitPlane(dk1[1], NZ(), 0.78) : [null, null];
      r.trunk = dk2[0];
      var s1 = splitPlane(concat([sides, dk1[0], dk2[1]]), NZ(), 0);
      r.quarter_l = s1[0]; r.quarter_r = s1[1];
      return r;
    },
    // pillars mesh: low islands are the rear part of the front fenders, high islands the roof rails
    pillars: function (g) {
      var r = { fender_l: [], fender_r: [], roof: [] };
      islands(g).forEach(function (i) { (i.c.y < 0.8 ? r[i.c.z < 0 ? 'fender_l' : 'fender_r'] : r.roof).push(i.geo); });
      Object.keys(r).forEach(function (k) { r[k] = r[k].length ? concat(r[k]) : null; });
      return r;
    },
    // accent panels: splitter + corner intakes (front bumper), diffuser (rear bumper), sills, rear side intakes
    lower: function (g) {
      var r = {};
      function put(k, geo) { (r[k] = r[k] || []).push(geo); }
      islands(g).forEach(function (i) {
        var side = i.c.z < 0 ? 'l' : 'r';
        if (i.c.x > 1.6) put('bumper_front', i.geo);
        else if (i.c.x < -1.5) put('bumper_rear', i.geo);
        else if (i.s.x > 1.2) put('side_skirt_' + side, i.geo);
        else put('quarter_' + side, i.geo);
      });
      Object.keys(r).forEach(function (k) { r[k] = concat(r[k]); });
      return r;
    },
    lr: function (g, base) {
      var a = splitPlane(g, NZ(), 0), r = {};
      r[base + '_l'] = a[0]; r[base + '_r'] = a[1];
      return r;
    }
  };

  /* ---------------- build ---------------- */
  function decode(b64) {
    var bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }

  /** async: resolves with the GLB scene converted to explorer axes */
  function load(three, data) {
    THREE = three;
    var loader = new THREE.GLTFLoader();
    if (window.MeshoptDecoder) loader.setMeshoptDecoder(window.MeshoptDecoder);
    return (window.MeshoptDecoder ? MeshoptDecoder.ready : Promise.resolve()).then(function () {
      return new Promise(function (res, rej) { loader.parse(decode(data), '', res, rej); });
    }).then(function (gltf) {
      // the GLB shows the front wheels steered; straighten them (same orientation as the rears) so the
      // procedural hubs, pads and arms line up with the discs
      var nodes = {};
      gltf.scene.traverse(function (o) { nodes[o.name] = o; });
      [['WheelFrontL', 'WheelRearL'], ['WheelFrontR', 'WheelRearR']].forEach(function (p) {
        if (nodes[p[0]] && nodes[p[1]]) nodes[p[0]].quaternion.copy(nodes[p[1]].quaternion);
      });
      var holder = new THREE.Group(); holder.rotation.y = Math.PI / 2;     // nose on +x, left on -z
      holder.add(gltf.scene); holder.updateMatrixWorld(true);
      return holder;
    });
  }

  /**
   * Replace the procedural exterior with the GLB and re-package the mechanicals.
   * vehicle: result of WBX.vehicle.build; mats: WBX.materials.create(); scene: result of load()
   */
  function apply(three, vehicle, mats, glb) {
    THREE = three;
    var G = WBX.geometry, cat = WBX.catalog, lib = mats.lib;
    var comps = vehicle.components, byId = vehicle.byId, root = vehicle.root;

    /* 1. walk the GLB: bake each mesh into explorer axes, route it to its component (or splitter).
          Done first, before the procedural car is touched, so a failure here leaves it intact. */
    var routed = [], darkTrim = null;
    var pending = {};                                   // splitter name -> [{ geo, mat }]
    var meshes = [];
    glb.traverse(function (o) { if (o.isMesh) meshes.push(o); });
    meshes.forEach(function (o) {
      var id = null, rule = null, node = o;
      while (node && !id) {
        for (var i = 0; i < MAP.length && !id; i++) {
          var mm = MAP[i][0].exec(node.name || '');
          if (mm) { id = typeof MAP[i][1] === 'function' ? MAP[i][1](mm) : MAP[i][1]; rule = MAP[i]; }
        }
        node = node.parent;
      }
      if (!id) return;
      var geo = toFloat(o.geometry.clone()).applyMatrix4(o.matrixWorld);
      if (geo.index) geo = geo.toNonIndexed();
      // the dash side panels show through the front wheel arches: keep them dark, not the seat accent colour
      if (/^InteriorDashSides/.test(o.name)) { darkTrim = darkTrim || o.material.clone(); darkTrim.color.setHex(0x121519); o = { material: darkTrim, name: o.name }; }
      if (id.indexOf('@split:') === 0) {
        var k = id.slice(7); (pending[k] = pending[k] || []).push({ geo: geo, mat: o.material });
      } else routed.push({ id: id, geo: geo, mat: o.material });
    });
    Object.keys(pending).forEach(function (k) {
      pending[k].forEach(function (p) {
        var parts = k.indexOf('lr:') === 0 ? SPLIT.lr(p.geo, k.slice(3)) : SPLIT[k](p.geo);
        Object.keys(parts).forEach(function (id) { if (parts[id] && parts[id].attributes.position.count) routed.push({ id: id, geo: parts[id], mat: p.mat }); });
      });
    });

    /* 2. drop what the GLB replaces */
    var DROP = /^(bumper_front|bumper_rear|grille|hood|trunk|fender_[lr]|door_(front|rear)_[lr]|quarter_[lr]|roof|windshield|rear_glass|mirror_[lr]|headlight_[lr]|taillight_[lr]|shell|wheel_..|brake_disc_..|caliper_..|steering_wheel|steering_column|shifter|interior|propshaft)$/;
    comps.slice().forEach(function (c) {
      if (!DROP.test(c.id)) return;
      root.remove(c.group);
      c.meshes.forEach(function (m) { m.geometry.dispose(); });
      c.edges.forEach(function (e) { e.geometry.dispose(); });
      comps.splice(comps.indexOf(c), 1); delete byId[c.id];
    });

    /* 3. component helpers (same record shape as vehicle.js) */
    function typeOf(id) { var t = id.replace(/_(fl|fr|rl|rr|l|r)$/, ''); return EXPLODE[t] ? t : id; }
    function comp(id) {
      if (byId[id]) return byId[id];
      var t = typeOf(id), e = EXPLODE[t] || [0, 0, 0, 0], side = /_(l|fl|rl)$/.test(id) ? -1 : 1;
      var g = new THREE.Group(); g.name = id; root.add(g);
      var c = { id: id, type: t, layer: LAYER[t] || 'shell', group: g, explode: new THREE.Vector3(e[0], e[1], e[2] * side), delay: e[3],
        meshes: [], materials: [], edges: [], cache: {}, center: new THREE.Vector3(), selectable: cat.selectable(id), cats: cat.catsOf(id), fromModel: true };
      comps.push(c); byId[id] = c;
      return c;
    }
    // privacy-tinted glass: reads as glass from outside (strong reflections), hints at the cabin
    var glass = new THREE.MeshPhysicalMaterial({ color: 0x05080C, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.68,
      envMapIntensity: 1.9, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, side: THREE.DoubleSide });
    glass.name = 'Glass';
    function tune(m) {
      // car paint and glass are tuned here, the rest keeps the GLB's PBR values
      var key = keyOf(m.name);
      if (key === 'glass') return glass.clone();
      m = m.clone();
      var p = /^Paint 1/.test(m.name) ? PAINT.body : /^Paint 2/.test(m.name) ? PAINT.accent : null;
      if (p) {
        m.color.setHex(p.color); m.metalness = p.metalness; m.roughness = p.roughness;
        if (m.isMeshPhysicalMaterial) { m.clearcoat = p.clearcoat; m.clearcoatRoughness = p.clearcoatRoughness; }
        if (m.normalMap && p.normalScale != null) m.normalScale.setScalar(p.normalScale);
        m.envMapIntensity = 1.15;
      }
      if (key === 'rim') m.envMapIntensity = 1.3;
            return m;
    }
    function matFor(c, src) {
      var k = (src.uuid || src) + '';
      if (c.cache[k]) return c.cache[k];
      var m = typeof src === 'string' ? lib[src].clone() : tune(src);
      var key = typeof src === 'string' ? src : keyOf(src.name);
      m.userData.base = { color: m.color.clone(), emissive: m.emissive ? m.emissive.clone() : null, ei: m.emissiveIntensity || 0,
        opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite, env: m.envMapIntensity };
      m.userData.key = key;
      c.cache[k] = m; c.materials.push(m);
      return m;
    }
    function addGeo(c, geo, src, opts) {
      opts = opts || {};
      var m = new THREE.Mesh(geo, matFor(c, src));
      var key = m.material.userData.key;
      m.castShadow = !(key === 'glass' || key === 'led' || key === 'ledRed' || c.layer === 'cabin');
      m.receiveShadow = c.layer !== 'cabin';
      if (key === 'glass') m.renderOrder = 3;
      m.userData.comp = c;
      c.group.add(m); c.meshes.push(m);
      return m;
    }

    routed.forEach(function (r) { addGeo(comp(r.id), r.geo, r.mat); });

    /* 4. re-package the procedural mechanicals for this body */
    var M4 = THREE.Matrix4, V3 = THREE.Vector3;
    function bake(c) {
      c.meshes.forEach(function (m) { m.updateMatrix(); m.geometry.applyMatrix4(m.matrix); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); });
    }
    function xform(id, mat) { var c = byId[id]; if (!c) return; bake(c); c.meshes.forEach(function (m) { m.geometry.applyMatrix4(mat); }); }
    function warp(id, fn) {
      var c = byId[id]; if (!c) return; bake(c);
      var v = new V3();
      c.meshes.forEach(function (m) {
        var p = m.geometry.attributes.position;
        for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
        p.needsUpdate = true; m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
      });
    }
    function T(dx, dy, dz) { return new M4().makeTranslation(dx, dy, dz); }
    // lateral stretch from the procedural track (0.79) to the GLB track (0.976), keeping the centre narrow
    var ZT = [[0, 0], [0.3, 0.33], [0.6, 0.77], [0.79, CC.TR], [1.5, 1.7]];
    function zmap(z) {
      var a = Math.abs(z), s = z < 0 ? -1 : 1;
      for (var i = 1; i < ZT.length; i++) if (a <= ZT[i][0] || i === ZT.length - 1) {
        var p = ZT[i - 1], q = ZT[i]; return s * (p[1] + (a - p[0]) * (q[1] - p[1]) / (q[0] - p[0]));
      }
      return z;
    }
    var KC = 1.1;                                                   // corner modules: GLB wheels are 7% bigger, discs 20%
    function cornerMatrix(k) {
      var front = k[0] === 'f', s = k[1] === 'l' ? -1 : 1;
      var from = new V3(front ? PR.AF : PR.AR, PR.WY, s * PR.TR), to = new V3(front ? CC.AF : CC.AR, CC.WY, s * CC.TR);
      return T(to.x, to.y, to.z).multiply(new M4().makeScale(KC, KC, KC)).multiply(T(-from.x, -from.y, -from.z));
    }
    ['fl', 'fr', 'rl', 'rr'].forEach(function (k) {
      ['brake_pads_', 'hub_', 'strut_', 'spring_'].forEach(function (p) { xform(p + k, cornerMatrix(k)); });
      // struts sit a little lower in this lower car, so the top mounts stay under the bodywork
      var front = k[0] === 'f';
      warp('control_arm_' + k, function (v) { v.x += (front ? CC.AF - PR.AF : CC.AR - PR.AR); v.y = CC.WY + (v.y - PR.WY) * KC; v.z = zmap(v.z); });
    });
    ['strut_', 'spring_'].forEach(function (p) {
      ['fl', 'fr', 'rl', 'rr'].forEach(function (k) {
        var c = byId[p + k], top = CC.WY + 0.4; if (!c) return;
        warp(p + k, function (v) { if (v.y > CC.WY + 0.05) v.y = CC.WY + 0.05 + (v.y - CC.WY - 0.05) * 0.82; if (v.y > top) v.y = top; });
      });
    });
    // front axle line: rack, subframe
    var dAF = CC.AF - PR.AF;
    warp('steering_rack', function (v) { v.x += dAF; v.y = CC.WY + (v.y - PR.WY) * KC; v.z = zmap(v.z); });
    warp('subframe', function (v) { v.x += dAF; v.y += CC.WY - PR.WY - 0.02; v.z = zmap(v.z); });
    // rear axle line: differential, drive shafts
    var dAR = CC.AR - PR.AR;
    xform('differential', T(dAR, CC.WY - PR.WY, 0));
    ['axle_l', 'axle_r'].forEach(function (id) { warp(id, function (v) { v.x += dAR; v.y += CC.WY - PR.WY; v.z = zmap(v.z); }); });

    // mid-engine: the engine, its ancillaries and the transaxle move behind the front seats
    var XE = -0.52, dE = XE - 1.33, dyE = 0.035;
    ['engine_block', 'cylinder_head', 'valve_cover', 'ignition', 'pistons', 'timing', 'intake_manifold', 'oil_pan',
      'exhaust_manifold', 'water_pump', 'thermostat', 'alternator', 'starter', 'oil_filter', 'fuel_rail', 'throttle',
      'air_filter', 'flywheel', 'clutch', 'gearbox', 'coolant_tank'].forEach(function (id) { xform(id, T(dE, dyE, 0)); });
    xform('ecu', T(-1.04, -0.08, -0.34));
    xform('catalytic', T(-1.62, 0.09, 0.06));
    xform('o2_sensor', T(-1.7, 0.08, 0.04));
    // muffler: shorter, tucked behind the transaxle, tailpipe through the diffuser
    xform('muffler', T(0.12, 0.06, -0.06).multiply(T(-1.92, 0, 0)).multiply(new M4().makeScale(0.62, 1, 0.9)).multiply(T(1.92, 0, 0)));
    // nose: radiator pack, washer bottle, battery, brake servo, cabin filter (under the cowl)
    ['radiator', 'condenser', 'cooling_fan'].forEach(function (id) { xform(id, T(0.2, -0.08, 0)); });
    xform('washer_tank', T(0.2, -0.06, -0.1));
    xform('battery', T(0.88, -0.22, -0.94));
    xform('brake_booster', T(0.9, -0.14, 0.26));
    xform('brake_fluid', T(0.9, -0.14, 0.26));
    xform('cabin_filter', T(0.92, -0.17, 0.0));
    // fuel: the tank sits in the tunnel between the seats, low; filler neck to the left flank
    xform('fuel_tank', T(1.16, -0.03, 0.38));
    xform('fuel_pump', T(1.16, -0.03, 0.38));
    xform('fuel_filter', T(0.1, 0.01, 0.17));

    /* rebuilt runs: pipes and harnesses that now cross from the nose to the engine bay */
    function rebuild(id, fn) {
      var c = byId[id]; if (!c) return;
      c.meshes.forEach(function (m) { c.group.remove(m); m.geometry.dispose(); });
      c.meshes = [];
      fn(function (geo, key) { addGeo(c, geo, key); });
    }
    function tube(pts, r, key, add) { add(G.tube(pts, r, null, 10), key); }
    var WP = [-0.185 + 0.0, 0.59, 0.05], TH = [-0.23, 0.8, 0.12];        // water pump & thermostat after the move
    rebuild('hoses', function (add) {
      tube([[2.13, 0.33, -0.28], [1.95, 0.24, -0.2], [1.6, 0.2, -0.16], [0.6, 0.2, -0.16], [0.0, 0.22, -0.12], [-0.12, 0.45, 0.0], [WP[0] - 0.02, WP[1], WP[2]]], 0.016, 'hose', add);
      tube([[2.13, 0.56, 0.28], [1.95, 0.4, 0.2], [1.6, 0.22, 0.16], [0.6, 0.22, 0.16], [0.02, 0.24, 0.15], [-0.1, 0.6, 0.14], [TH[0], TH[1], TH[2]]], 0.016, 'hose', add);
    });
    rebuild('ac_compressor', function (add) {
      var x = 1.62 + dE, y = 0.38 + dyE, z = 0.25;
      add(G.cyl(0.058, 0.058, 0.15, 'x', 24).translate(x, y, z), 'alu');
      add(G.cyl(0.062, 0.062, 0.025, 'x', 28).translate(x + 0.085, y, z), 'steel');
      tube([[x - 0.04, y + 0.06, z], [x + 0.2, y + 0.02, 0.3], [x + 0.35, 0.24, 0.24], [1.2, 0.22, 0.24], [1.9, 0.3, 0.3], [2.2, 0.42, 0.33]], 0.008, 'alu', add);
    });
    rebuild('exhaust_pipe', function (add) {
      var c0 = [1.21 + dE, 0.42 + dyE, 0.285];
      tube([c0, [c0[0] - 0.08, 0.33, 0.3], [-0.82, 0.29, 0.29], [-0.9, 0.29, 0.29]], 0.026, 'exhaust', add);
      tube([[-1.31, 0.29, 0.29], [-1.45, 0.28, 0.28], [-1.62, 0.3, 0.24], [-1.7, 0.31, 0.2]], 0.026, 'exhaust', add);
    });
    rebuild('fuel_lines', function (add) {
      [0, 0.018].forEach(function (o) {
        tube([[0.33, 0.42, 0.02 - o], [0.15, 0.25, -0.2 - o], [-0.03, 0.225, -0.3 - o], [-0.17, 0.225, -0.3 - o], [-0.26, 0.5, -0.26 - o], [-0.25, 0.785, -0.215 - o]], 0.0055, o ? 'wire' : 'alu', add);
      });
    });
    rebuild('fuel_filler', function (add) {
      tube([[0.2, 0.3, -0.26], [0.0, 0.5, -0.52], [-0.28, 0.74, -0.84], [-0.46, 0.84, -1.0]], 0.022, 'tankBlack', add);
      add(G.cyl(0.04, 0.04, 0.025, 'z', 24).translate(-0.47, 0.845, -1.02), 'plasticBlack');
    });
    rebuild('wiring', function (add) {
      add(G.rbox(0.13, 0.08, 0.16, 0.012).translate(1.86, 0.44, -0.62), 'plasticBlack');           // fuse box beside the battery
      tube([[1.86, 0.5, -0.55], [1.7, 0.42, -0.3], [1.2, 0.26, -0.1], [0.4, 0.26, -0.08], [-0.1, 0.4, -0.2], [-0.15, 0.62, -0.32]], 0.011, 'wire', add);
      tube([[-0.15, 0.66, -0.3], [-0.3, 0.84, -0.12], [-0.52, 0.87, -0.11], [-0.76, 0.86, -0.11]], 0.009, 'wire', add);
      tube([[1.95, 0.55, -0.4], [1.75, 0.3, -0.2], [1.0, 0.21, -0.02], [-0.3, 0.22, 0.0], [-0.5, 0.33, -0.27]], 0.008, 'terminalRed', add);
    });
    rebuild('steering_column', function (add) {
      tube([[1.745, 0.37, -0.24], [1.7, 0.42, -0.16], [1.6, 0.5, -0.04], [1.5, 0.56, 0], [1.36, 0.6, 0]], 0.017, 'steel', add);
    });
    // the GLB parts of the steering column (shroud) were routed above; re-add them
    meshes.forEach(function (o) {
      if (!/^InteriorSteering(?:Base|DashColumn)/.test(o.name)) return;
      var geo = toFloat(o.geometry.clone()).applyMatrix4(o.matrixWorld);
      addGeo(byId.steering_column, geo.index ? geo.toNonIndexed() : geo, o.material);
    });

    /* explode vectors for the procedural parts in their new places */
    comps.forEach(function (c) {
      if (c.fromModel) return;
      var t = c.id.replace(/_(fl|fr|rl|rr)$/, ''), e = INNER[c.id] || CORNER[t];
      if (!e) return;
      var s = /_(fl|rl|l)$/.test(c.id) ? -1 : 1;
      c.explode.set(e[0], e[1], CORNER[t] ? e[2] * s : e[2]); c.delay = e[3];
    });
    // the structural tub (floor, inner wheel wells) is ghosted whenever the car opens up
    if (byId.shell) byId.shell.structure = true;

    /* 5. enclosed parts: hidden while the body is solid (complete view), so the cabin and
          engine bay never show through the glass in odd places */
    var OUTSIDE = /^(brake_pads|hub|strut|spring|control_arm)_/;
    comps.forEach(function (c) { if (c.layer === 'inner' && !c.fromModel && !OUTSIDE.test(c.id)) c.enclosed = true; });

    /* 6. base-pose centres, as vehicle.js computes them */
    root.updateMatrixWorld(true);
    var box = new THREE.Box3();
    comps.forEach(function (c) {
      box.makeEmpty();
      c.meshes.forEach(function (m) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); });
      box.getCenter(c.center); c.size = box.getSize(new V3()).length();
    });
    vehicle.model = { name: 'concept-car', dims: CC };
    return vehicle;
  }

  window.WBX = window.WBX || {};
  window.WBX.model = { load: load, apply: apply, PAINT: PAINT };
})();
