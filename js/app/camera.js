// miniNewYear · js/app/camera.js
// Лёгкая орбитальная камера: плавные ракурсы, перетаскивание, колесо и pinch.
import * as THREE from 'three';
import { VIEW_PRESETS, CAMERA_LIMITS } from '../config.js';
import { clamp, damp, dampAngle } from '../core/kit.js';

const T = THREE;
const MOBILE_BREAKPOINT = 0.82;

// На узком экране «Обзор» показывает сердце квартиры, а не всю диораму целиком.
const MOBILE_PRESETS = {
  overview: { target: [0.62, 0.72, -0.45], theta: 0.2, phi: 1.03, radius: 16.6, fov: 44 },
  table:    { target: [0.75, 0.88, 0.32], theta: 0.3, phi: 0.92, radius: 7.4, fov: 36 },
  tree:     { target: [0.15, 1.52, -2.1], theta: 0.16, phi: 1.08, radius: 10.4, fov: 38 },
  balcony:  { target: [3.45, 1.12, -4.4], theta: 0.22, phi: 1.22, radius: 5.6, fov: 40 },
  study:    { target: [-4.1, 1.0, 1.1], theta: -0.1, phi: 1.04, radius: 7.2, fov: 37 },
  cat:      { target: [3.88, 0.8, 1.45], theta: 0.18, phi: 1.08, radius: 4.7, fov: 34 },
};

export function createCameraRig({ camera, canvas, presets = VIEW_PRESETS, limits = CAMERA_LIMITS }) {
  if (!camera) throw new Error('createCameraRig: нужна камера');
  const home = makePreset(presets.overview);
  const cur = { target: new T.Vector3(...home.target), theta: home.theta, phi: home.phi, radius: home.radius, fov: home.fov };
  const goal = { target: cur.target.clone(), theta: cur.theta, phi: cur.phi, radius: cur.radius, fov: cur.fov };
  let viewName = 'overview';
  let started = false;

  const pointers = new Map();
  let dragStart = null;
  let pinchStart = null;
  let moved = false;
  let downAt = 0;
  let wheelNotify = 0;

  function isMobileAspect() { return (camera.aspect || 1.6) < MOBILE_BREAKPOINT; }
  function makePreset(p = {}) {
    return { target: [...(p.target || [0, 1, 0])], theta: p.theta ?? 0.2, phi: p.phi ?? 1.05, radius: p.radius ?? 15, fov: p.fov ?? 34 };
  }
  function presetFor(name) {
    const base = presets[name] || presets.overview;
    if (isMobileAspect() && MOBILE_PRESETS[name]) return makePreset(MOBILE_PRESETS[name]);
    return makePreset(base);
  }
  function setGoal(preset) {
    goal.target.set(preset.target[0], preset.target[1], preset.target[2]);
    goal.theta = clamp(preset.theta, limits.thetaMin, limits.thetaMax);
    goal.phi = clamp(preset.phi, limits.phiMin, limits.phiMax);
    goal.radius = clamp(preset.radius, limits.radiusMin, limits.radiusMax);
    goal.fov = preset.fov;
  }
  function copyGoalToCur() {
    cur.target.copy(goal.target); cur.theta = goal.theta; cur.phi = goal.phi; cur.radius = goal.radius; cur.fov = goal.fov;
  }
  function applyCamera() {
    const sp = Math.sin(cur.phi);
    camera.position.set(
      cur.target.x + cur.radius * sp * Math.sin(cur.theta),
      cur.target.y + cur.radius * Math.cos(cur.phi),
      cur.target.z + cur.radius * sp * Math.cos(cur.theta),
    );
    camera.lookAt(cur.target);
    const fovChanged = Math.abs(camera.fov - cur.fov) > 0.005;
    if (fovChanged) { camera.fov = cur.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(true);
  }
  applyCamera();

  function setView(name, immediate = false) {
    const preset = presetFor(name);
    viewName = presets[name] ? name : 'overview';
    setGoal(preset);
    if (immediate) copyGoalToCur();
    started = true;
    applyCamera();
    return viewName;
  }
  // Произвольный «полёт» к точке (например, к конкретному предмету).
  function flyTo(preset, name = 'focus', immediate = false) {
    viewName = name;
    const base = makePreset(preset);
    if (isMobileAspect() && preset.mobile) Object.assign(base, preset.mobile);
    setGoal(base);
    if (immediate) copyGoalToCur();
    started = true;
  }
  function reset(immediate = false) { viewName = 'overview'; setView('overview', immediate); }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { canvas.setPointerCapture?.(e.pointerId); } catch (_) { /* не критично */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragStart = { x: e.clientX, y: e.clientY, theta: goal.theta, phi: goal.phi };
      moved = false; downAt = performance.now(); canvas.classList.add('is-pressed');
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinchStart = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), radius: goal.radius };
      dragStart = null; moved = true; canvas.classList.add('is-dragging');
    }
  }
  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinchStart) {
      const pts = [...pointers.values()];
      const dist = Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      const ratio = pinchStart.dist / dist;
      goal.radius = clamp(pinchStart.radius * ratio, limits.radiusMin, limits.radiusMax);
      moved = true;
      return;
    }
    if (!dragStart) return;
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    if (!moved) { moved = true; canvas.classList.add('is-dragging'); }
    const k = 0.0052;
    goal.theta = clamp(dragStart.theta - dx * k, limits.thetaMin, limits.thetaMax);
    goal.phi = clamp(dragStart.phi - dy * k * 0.85, limits.phiMin, limits.phiMax);
  }
  function endPointer(e) {
    pointers.delete(e.pointerId);
    try { canvas.releasePointerCapture?.(e.pointerId); } catch (_) { /* */ }
    if (pointers.size < 2) pinchStart = null;
    if (pointers.size === 0) {
      dragStart = null; moved = false; canvas.classList.remove('is-pressed', 'is-dragging');
    } else if (pointers.size === 1) {
      const p = [...pointers.values()][0];
      dragStart = { x: p.x, y: p.y, theta: goal.theta, phi: goal.phi };
      moved = true;
    }
  }
  function onWheel(e) {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 24 : e.deltaY;
    goal.radius = clamp(goal.radius * Math.exp(dy * 0.00082), limits.radiusMin, limits.radiusMax);
    wheelNotify = performance.now();
  }
  function onContextMenu(e) { e.preventDefault(); }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);

  function update(dt) {
    const d = Math.min(0.06, Math.max(0, dt));
    const dragBoost = canvas.classList.contains('is-pressed') ? 1.75 : 1;
    cur.theta = dampAngle(cur.theta, goal.theta, 8.5 * dragBoost, d);
    cur.phi = damp(cur.phi, goal.phi, 8.5 * dragBoost, d);
    cur.radius = damp(cur.radius, goal.radius, 6.5, d);
    cur.fov = damp(cur.fov, goal.fov, 5.2, d);
    cur.target.x = damp(cur.target.x, goal.target.x, 5.5, d);
    cur.target.y = damp(cur.target.y, goal.target.y, 5.5, d);
    cur.target.z = damp(cur.target.z, goal.target.z, 5.5, d);
    applyCamera();
    started = true;
  }

  function dispose() {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', endPointer);
    canvas.removeEventListener('pointercancel', endPointer);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('contextmenu', onContextMenu);
    pointers.clear();
  }

  return {
    setView, flyTo, reset, update, dispose,
    isDragging: () => moved && pointers.size > 0,
    isPointerDown: () => pointers.size > 0,
    getViewName: () => viewName,
    getState: () => ({ view: viewName, theta: cur.theta, phi: cur.phi, radius: cur.radius, target: cur.target.toArray(), fov: cur.fov }),
    getGoal: () => ({ theta: goal.theta, phi: goal.phi, radius: goal.radius, target: goal.target.toArray() }),
    snap: () => { copyGoalToCur(); cur.target.copy(goal.target); applyCamera(); },
    presetFor,
    started: () => started,
  };
}

export default { createCameraRig };
