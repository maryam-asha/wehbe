/* WEHBE AUTO SERVICES · 3D parts explorer · picking
   Finds the actual 3D component under the pointer with a raycaster.
   In the transparent view the ghosted shell does not block the parts inside it:
   solid parts are tested first, the shell only if nothing solid was hit.
   Returns the component record (vehicle.js) or null. Non-selectable parts (tyres, seats)
   still block what is behind them, so a click never selects something hidden. */
(function () {
  'use strict';

  function create(THREE, stage, vehicle, modes) {
    var ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    var solid = [], shell = [];
    vehicle.components.forEach(function (c) {
      c.meshes.forEach(function (m) { (c.layer === 'shell' ? shell : solid).push(m); });
    });

    function firstHit(list) {
      var hits = ray.intersectObjects(list, false);
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object;
        if (!o.visible) continue;
        if (o.material.opacity < 0.02) continue;               // faded cabin
        return o.userData.comp;
      }
      return null;
    }

    return {
      at: function (clientX, clientY) {
        var r = stage.canvas.getBoundingClientRect();
        ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
        stage.camera.updateMatrixWorld();
        ray.setFromCamera(ndc, stage.camera);
        if (modes.state.xrayGoal > 0.5) return firstHit(solid) || firstHit(shell);
        return firstHit(solid.concat(shell));
      }
    };
  }

  window.WBX = window.WBX || {};
  window.WBX.picking = { create: create };
})();
