/* WEHBE AUTO SERVICES · 3D parts explorer · camera controls
   Orbit camera around a target: drag to turn (with inertia), pinch or Ctrl/⌘ + wheel to zoom
   (a plain wheel keeps scrolling the page), arrow keys and +/- on the focused canvas,
   smooth animated moves (animateTo) and an idle auto-turn. Distinguishes a click from a drag
   so selecting a part never fights with turning the car. */
(function () {
  'use strict';

  function create(stage, opts) {
    var THREE = stage.THREE, camera = stage.camera, el = stage.canvas;
    opts = opts || {};
    var st = {
      theta: opts.theta != null ? opts.theta : 0.9, phi: opts.phi != null ? opts.phi : 0.3, dist: opts.dist || 8,
      target: new THREE.Vector3(0, 0.6, 0),
      minDist: 3.2, maxDist: 16, minPhi: 0.02, maxPhi: 1.35
    };
    var goal = { theta: st.theta, phi: st.phi, dist: st.dist, target: st.target.clone() };
    var vel = { theta: 0, phi: 0 };
    var tween = null, reduced = !!opts.reduced;
    var api = {
      state: st, autoRotate: !reduced, autoSpeed: 0.12, moving: false, dragging: false,
      lastInput: 0, onClick: null, onHover: null, onZoomHint: null, onInput: null
    };

    function place() {
      var cp = Math.cos(st.phi);
      camera.position.set(st.target.x + st.dist * cp * Math.sin(st.theta), st.target.y + st.dist * Math.sin(st.phi), st.target.z + st.dist * cp * Math.cos(st.theta));
      camera.lookAt(st.target);
    }
    place();

    // kind: down | up (a press alone, may become a page scroll on touch) or drag | zoom | key (a deliberate move)
    function touched(kind) { api.lastInput = performance.now(); tween = null; if (api.onInput) api.onInput(kind || 'drag'); }
    function clampAll() {
      goal.phi = Math.max(st.minPhi, Math.min(st.maxPhi, goal.phi));
      goal.dist = Math.max(st.minDist, Math.min(st.maxDist, goal.dist));
    }
    function zoomBy(f) { goal.dist *= f; clampAll(); touched('zoom'); stage.invalidate(); }

    // ---------- pointers ----------
    var pointers = new Map(), down = null, pinch0 = 0, dist0 = 0;
    function onDown(e) {
      el.focus({ preventScroll: true });
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) { down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, id: e.pointerId }; vel.theta = vel.phi = 0; }
      if (pointers.size === 2) { var p = Array.from(pointers.values()); pinch0 = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); dist0 = goal.dist; if (down) down.moved = true; }
      touched(pointers.size === 2 ? 'drag' : 'down');
    }
    function onMove(e) {
      var prev = pointers.get(e.pointerId);
      if (!prev) { if (e.pointerType === 'mouse' && api.onHover) api.onHover(e); return; }
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        var p = Array.from(pointers.values()), d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        if (pinch0 > 0) { goal.dist = dist0 * pinch0 / d; clampAll(); }
        touched(); stage.invalidate(); return;
      }
      if (!down) return;
      if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) {
        down.moved = true; api.dragging = true; el.classList.add('is-dragging');
        try { el.setPointerCapture(e.pointerId); } catch (_) { }
      }
      if (down.moved) {
        var k = 2.6 / Math.max(stage.height, 300);
        vel.theta = -dx * k; vel.phi = dy * k;
        goal.theta += vel.theta; goal.phi += vel.phi; clampAll();
        touched(); stage.invalidate();
      }
    }
    function onUp(e) {
      var wasClick = down && !down.moved && pointers.size === 1 && e.type === 'pointerup';
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch0 = 0;
      if (pointers.size === 0) { down = null; api.dragging = false; el.classList.remove('is-dragging'); }
      touched('up');
      if (wasClick && api.onClick) api.onClick(e);      // after touched(), so a camera move started by the click survives
    }
    function onLeave(e) { if (e.pointerType === 'mouse' && !pointers.size && api.onHover) api.onHover(null); }
    function onWheel(e) {
      if (!(e.ctrlKey || e.metaKey)) { if (api.onZoomHint) api.onZoomHint(); return; }   // let the page scroll
      e.preventDefault();
      zoomBy(Math.exp(e.deltaY * 0.0022));
    }
    function onKey(e) {
      var step = 0.12, used = true;
      if (e.key === 'ArrowLeft') goal.theta -= step; else if (e.key === 'ArrowRight') goal.theta += step;
      else if (e.key === 'ArrowUp') goal.phi += step * 0.6; else if (e.key === 'ArrowDown') goal.phi -= step * 0.6;
      else if (e.key === '+' || e.key === '=') zoomBy(0.88); else if (e.key === '-' || e.key === '_') zoomBy(1.14);
      else used = false;
      if (used) { e.preventDefault(); clampAll(); touched('key'); stage.invalidate(); }
    }
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('keydown', onKey);

    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function easeOut(t) { return 1 - Math.pow(1 - t, 4); }
    function shortAngle(from, to) { var d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return from + d; }

    /** Animate to a view: { theta, phi, dist, target: Vector3 }, duration in s, curve 'inout' (default) | 'out' */
    api.animateTo = function (v, dur, curve) {
      vel.theta = vel.phi = 0;
      var from = { theta: st.theta, phi: st.phi, dist: st.dist, target: st.target.clone() };
      var to = {
        theta: v.theta != null ? shortAngle(st.theta, v.theta) : st.theta,
        phi: v.phi != null ? v.phi : st.phi,
        dist: v.dist != null ? Math.max(st.minDist, Math.min(st.maxDist, v.dist)) : st.dist,
        target: v.target ? v.target.clone() : st.target.clone()
      };
      tween = { from: from, to: to, t: 0, dur: reduced ? 0.01 : (dur || 1.1), ease: curve === 'out' ? easeOut : ease };
      stage.invalidate();
    };
    /** follow a view with the normal damping (no tween): used to scrub the camera with the page scroll */
    api.follow = function (v) {
      tween = null; vel.theta = vel.phi = 0;
      if (v.theta != null) goal.theta = v.theta;
      if (v.phi != null) goal.phi = v.phi;
      if (v.dist != null) goal.dist = v.dist;
      if (v.target) goal.target.copy(v.target);
      clampAll(); stage.invalidate();
    };
    api.zoomIn = function () { zoomBy(0.85); };
    api.zoomOut = function () { zoomBy(1.18); };
    api.setLimits = function (minD, maxD) { st.minDist = minD; st.maxDist = maxD; clampAll(); };
    /** jump to a view at once (no easing), e.g. the start of the intro move */
    api.jumpTo = function (v) {
      tween = null; vel.theta = vel.phi = 0;
      ['theta', 'phi', 'dist'].forEach(function (k) { if (v[k] != null) st[k] = goal[k] = v[k]; });
      if (v.target) { st.target.copy(v.target); goal.target.copy(v.target); }
      place(); stage.invalidate();
    };
    api.isTweening = function () { return !!tween; };

    api.update = function (dt) {
      var moving = false;
      if (tween) {
        tween.t = Math.min(1, tween.t + dt / tween.dur);
        var k = tween.ease(tween.t), f = tween.from, t = tween.to;
        st.theta = goal.theta = f.theta + (t.theta - f.theta) * k;
        st.phi = goal.phi = f.phi + (t.phi - f.phi) * k;
        st.dist = goal.dist = f.dist + (t.dist - f.dist) * k;
        st.target.lerpVectors(f.target, t.target, k); goal.target.copy(st.target);
        if (tween.t >= 1) tween = null;
        moving = true;
      } else {
        // inertia after a fling
        if (!api.dragging && (Math.abs(vel.theta) > 1e-5 || Math.abs(vel.phi) > 1e-5)) {
          goal.theta += vel.theta; goal.phi += vel.phi; clampAll();
          vel.theta *= Math.pow(0.0025, dt); vel.phi *= Math.pow(0.0025, dt);
        }
        // idle auto-turn
        if (api.autoRotate && !api.dragging && performance.now() - api.lastInput > 4000) { goal.theta += dt * api.autoSpeed; moving = true; }
        var damp = 1 - Math.pow(0.0001, dt);
        var dT = goal.theta - st.theta, dP = goal.phi - st.phi, dD = goal.dist - st.dist;
        if (Math.abs(dT) > 1e-5 || Math.abs(dP) > 1e-5 || Math.abs(dD) > 1e-4) {
          st.theta += dT * damp; st.phi += dP * damp; st.dist += dD * damp; moving = true;
        }
        if (st.target.distanceToSquared(goal.target) > 1e-8) { st.target.lerp(goal.target, damp); moving = true; }
      }
      api.moving = moving;
      if (moving) place();
      return moving;
    };
    api.dispose = function () {
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('pointerleave', onLeave); el.removeEventListener('wheel', onWheel); el.removeEventListener('keydown', onKey);
    };
    return api;
  }

  window.WBX = window.WBX || {};
  window.WBX.controls = { create: create };
})();
