/* WEHBE AUTO SERVICES · 3D parts explorer · materials
   PBR material library, small procedural textures (tyre tread, radiator fins, grille mesh),
   and a studio environment map (soft boxes in a grey room) for paint and chrome reflections.
   The materials here are templates: vehicle.js clones them per component so each component
   can be highlighted, dimmed or ghosted on its own. */
(function () {
  'use strict';
  var THREE;

  function canvasTex(w, h, draw, repeatU, repeatV, color) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatU || 1, repeatV || 1);
    t.anisotropy = 4;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function textures() {
    return {
      // tyre tread: grooves around the circumference + sipes (bump map, u = around, v = across)
      tread: canvasTex(256, 128, function (g, w, h) {
        g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#1a1a1a';
        [0.36, 0.5, 0.64].forEach(function (v) { g.fillRect(0, v * h - 3, w, 6); });
        g.strokeStyle = '#303030'; g.lineWidth = 3;
        for (var x = 0; x < w; x += 16) {
          g.beginPath(); g.moveTo(x, h * 0.27); g.lineTo(x + 8, h * 0.35); g.stroke();
          g.beginPath(); g.moveTo(x + 8, h * 0.66); g.lineTo(x, h * 0.73); g.stroke();
        }
      }, 24, 1),
      // radiator / condenser fins
      fins: canvasTex(64, 64, function (g, w, h) {
        g.fillStyle = '#3a3f46'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#8d949c';
        for (var x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h);
        g.fillStyle = '#5b6168';
        for (var y = 0; y < h; y += 16) g.fillRect(0, y, w, 3);
      }, 14, 6, true),
      // honeycomb grille
      grille: canvasTex(128, 64, function (g, w, h) {
        g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#2b3139'; g.lineWidth = 3;
        var r = 8;
        for (var row = -1; row < 6; row++) for (var col = -1; col < 10; col++) {
          var cx = col * r * 1.75 + (row % 2 ? r * 0.875 : 0), cy = row * r * 1.5;
          g.beginPath();
          for (var k = 0; k < 6; k++) { var a = Math.PI / 3 * k + Math.PI / 6; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
          g.closePath(); g.stroke();
        }
      }, 6, 3, true),
      // brushed radial pattern for discs
      brushed: canvasTex(256, 16, function (g, w, h) {
        for (var x = 0; x < w; x++) { var v = 120 + Math.random() * 70 | 0; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(x, 0, 1, h); }
      }, 1, 1)
    };
  }

  function library(tex) {
    var P = THREE.MeshPhysicalMaterial, S = THREE.MeshStandardMaterial;
    return {
      paint: new P({ color: 0x1E3354, metalness: 0.55, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.25 }),
      glass: new P({ color: 0x0A121C, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.5, envMapIntensity: 1.6, depthWrite: false, clearcoat: 1 }),
      trimBlack: new S({ color: 0x0B0E12, metalness: 0.2, roughness: 0.35 }),
      plasticBlack: new S({ color: 0x15181D, metalness: 0, roughness: 0.62 }),
      plasticGrey: new S({ color: 0x3A4048, metalness: 0, roughness: 0.55 }),
      grille: new S({ color: 0xFFFFFF, map: tex.grille, metalness: 0.3, roughness: 0.45 }),
      chrome: new S({ color: 0xF2F4F7, metalness: 1, roughness: 0.08 }),
      rim: new S({ color: 0xB7BDC5, metalness: 1, roughness: 0.24 }),
      rubber: new S({ color: 0x17191C, metalness: 0, roughness: 0.92, bumpMap: tex.tread, bumpScale: 2.5 }),
      sidewall: new S({ color: 0x1B1D21, metalness: 0, roughness: 0.85 }),
      disc: new S({ color: 0x9EA4AB, metalness: 1, roughness: 0.32, roughnessMap: tex.brushed }),
      caliper: new P({ color: 0xC0202E, metalness: 0.2, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
      pad: new S({ color: 0x3B3631, metalness: 0.2, roughness: 0.9 }),
      castAlu: new S({ color: 0x8E949C, metalness: 0.75, roughness: 0.55 }),
      alu: new S({ color: 0xC3C8CF, metalness: 0.9, roughness: 0.3 }),
      steel: new S({ color: 0x6F757D, metalness: 0.85, roughness: 0.42 }),
      darkSteel: new S({ color: 0x2C3138, metalness: 0.7, roughness: 0.5 }),
      exhaust: new S({ color: 0x8A8681, metalness: 0.9, roughness: 0.38 }),
      heatShield: new S({ color: 0xBFC3C8, metalness: 0.95, roughness: 0.28 }),
      coverBlack: new S({ color: 0x1A1D22, metalness: 0.3, roughness: 0.48 }),
      spring: new P({ color: 0xA8232E, metalness: 0.3, roughness: 0.3, clearcoat: 0.6 }),
      shock: new S({ color: 0x23272D, metalness: 0.5, roughness: 0.4 }),
      reservoir: new P({ color: 0xE9E5DA, metalness: 0, roughness: 0.45, transmission: 0, sheen: 0.2 }),
      capYellow: new S({ color: 0xD9A419, metalness: 0, roughness: 0.5 }),
      capBlue: new S({ color: 0x2C5FA8, metalness: 0, roughness: 0.5 }),
      copper: new S({ color: 0xB0683C, metalness: 1, roughness: 0.35 }),
      fins: new S({ color: 0xFFFFFF, map: tex.fins, metalness: 0.6, roughness: 0.5 }),
      hose: new S({ color: 0x111317, metalness: 0, roughness: 0.75 }),
      wire: new S({ color: 0x0F1114, metalness: 0, roughness: 0.6 }),
      batteryTop: new S({ color: 0xDFE3E8, metalness: 0, roughness: 0.6 }),
      terminalRed: new S({ color: 0xC0202E, metalness: 0.1, roughness: 0.5 }),
      leather: new S({ color: 0x1E2228, metalness: 0, roughness: 0.78 }),
      leatherStitch: new S({ color: 0x3A2F2A, metalness: 0, roughness: 0.8 }),
      lensClear: new P({ color: 0xFFFFFF, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.28, clearcoat: 1, envMapIntensity: 2, depthWrite: false }),
      lensRed: new P({ color: 0x8E0F18, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.88, clearcoat: 1, emissive: 0x5A0008, emissiveIntensity: 0.6 }),
      reflector: new S({ color: 0xE8EBEF, metalness: 1, roughness: 0.12 }),
      led: new S({ color: 0xFFFFFF, emissive: 0xE9F2FF, emissiveIntensity: 1.6 }),
      ledRed: new S({ color: 0xFF2030, emissive: 0xFF1A2A, emissiveIntensity: 1.2 }),
      tankBlack: new S({ color: 0x1C1F24, metalness: 0, roughness: 0.82 }),
      underbody: new S({ color: 0x7A828C, metalness: 0.6, roughness: 0.48 }),
      archLiner: new S({ color: 0x0D0F12, metalness: 0, roughness: 0.95, side: THREE.DoubleSide })
    };
  }

  /* Studio environment: a light cyclorama with large soft boxes, prefiltered with PMREM.
     The room is bright above and darker below the horizon, which draws the clean horizon line
     along the flanks that reads as "car in a photo studio". Overhead strips give long highlight
     lines on the hood and roof, side panels shape the doors, a back panel rims the silhouette. */
  function studioEnvironment(renderer) {
    var scene = new THREE.Scene();
    // vertical gradient room: floor 0.06, horizon 0.32, ceiling 0.55 (linear values)
    var room = new THREE.SphereGeometry(30, 48, 24), col = [], p = room.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var y = p.getY(i) / 30, v = y < -0.02 ? 0.05 + 0.05 * (1 + y) : y < 0.12 ? 0.1 + (y + 0.02) / 0.14 * 0.24 : 0.34 + (y - 0.12) * 0.24;
      col.push(v, v * 1.01, v * 1.04);
    }
    room.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    scene.add(new THREE.Mesh(room, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })));

    function box(intensity, w, h, x, y, z, rx, ry, rz, tint) {
      var m = new THREE.MeshBasicMaterial({ color: tint || 0xFFFFFF, side: THREE.DoubleSide }); m.color.multiplyScalar(intensity);
      var b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      b.position.set(x, y, z); b.rotation.set(rx || 0, ry || 0, rz || 0, 'YXZ'); scene.add(b); return b;
    }
    // overhead: one wide diffuser + two long strips along the car (x is the car's length)
    box(2.6, 12, 5, 0, 13, 0, Math.PI / 2);
    box(7, 18, 0.7, 0, 12.6, -3.4, Math.PI / 2);
    box(7, 18, 0.7, 0, 12.6, 3.4, Math.PI / 2);
    // tall side panels: soft vertical gradients on the doors
    box(3.2, 16, 5.5, 0, 5.2, -15, 0, 0);
    box(3.6, 16, 5.5, 0, 5.2, 15, 0, Math.PI);
    // front and rear: a warm key from the front-right, a cool rim from behind
    box(3.2, 7, 6, 14, 6, 6, 0, -Math.PI / 2 - 0.4, 0, 0xFFF4E8);
    box(3.2, 9, 4, -15, 5, -3, 0, Math.PI / 2, 0, 0xE8F0FF);
    // a thin low strip, picked up by the lower body and the wheels
    box(2.2, 26, 0.5, 0, 1.4, -14.5, 0, 0);

    var pm = new THREE.PMREMGenerator(renderer);
    var rt = pm.fromScene(scene, 0.03);
    pm.dispose();
    scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return rt.texture;
  }

  window.WBX = window.WBX || {};
  window.WBX.materials = {
    create: function (three) {
      THREE = three;
      var tex = textures();
      return { lib: library(tex), tex: tex };
    },
    studioEnvironment: function (three, renderer) { THREE = three; return studioEnvironment(renderer); }
  };
})();
