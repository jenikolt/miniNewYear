// miniNewYear · js/core/kit.js
// Небольшой набор геометрических и графических помощников для всей сцены.
// Здесь нет состояния сцены: только чистые функции и кэшированные ресурсы.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const T = THREE;
export const TAU = Math.PI * 2;
export const PI = Math.PI;

// ---------------------------------------------------------------------------
// Детерминированный случай: сцена должна собираться одинаково при каждом запуске.
export function makeRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function rngRange(rng, a, b) { return a + (b - a) * rng(); }
export function rngPick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
export function rngInt(rng, a, b) { return Math.floor(rngRange(rng, a, b + 1)); }

// ---------------------------------------------------------------------------
// Математика и плавные переходы.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (v - a) / (b - a);
export const saturate = (v) => clamp(v, 0, 1);
export const smooth = (t) => { const x = saturate(t); return x * x * (3 - 2 * x); };
export const smoothstep = (a, b, v) => smooth((v - a) / (b - a));
export const fract = (v) => v - Math.floor(v);
export const easeOutCubic = (t) => 1 - Math.pow(1 - saturate(t), 3);
export const easeInCubic = (t) => Math.pow(saturate(t), 3);
export const easeInOutCubic = (t) => { const x = saturate(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const easeOutBack = (t) => { const x = saturate(t); const c1 = 1.70158; const c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
export function damp(current, target, lambda, dt) { return lerp(current, target, 1 - Math.exp(-lambda * dt)); }
export function dampAngle(current, target, lambda, dt) {
  let d = ((target - current + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return current + d * (1 - Math.exp(-lambda * dt));
}
export function pulse(t, speed = 1, phase = 0) { return 0.5 + 0.5 * Math.sin(t * speed + phase); }
export const hash01 = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);

// ---------------------------------------------------------------------------
// Базовые операции с объектами.
export function v3(x = 0, y = 0, z = 0) { return new THREE.Vector3(x, y, z); }
export function add(parent, child) { if (parent && child) parent.add(child); return child; }
export function group(name = 'group', opts = {}) {
  const g = new THREE.Group();
  g.name = name;
  return applyOpts(g, opts);
}
export function applyOpts(object, opts = {}) {
  if (!object || !opts) return object;
  if (opts.pos !== undefined) setVec(object.position, opts.pos);
  if (opts.rot !== undefined) {
    if (Array.isArray(opts.rot)) object.rotation.set(opts.rot[0] || 0, opts.rot[1] || 0, opts.rot[2] || 0);
    else if (opts.rot.isEuler) object.rotation.copy(opts.rot);
    else if (opts.rot.x !== undefined) object.rotation.set(opts.rot.x, opts.rot.y || 0, opts.rot.z || 0);
  }
  if (opts.quat) object.quaternion.copy(opts.quat);
  if (opts.scale !== undefined) {
    if (typeof opts.scale === 'number') object.scale.setScalar(opts.scale);
    else if (Array.isArray(opts.scale)) object.scale.set(opts.scale[0], opts.scale[1] ?? opts.scale[0], opts.scale[2] ?? opts.scale[0]);
    else if (opts.scale.isVector3) object.scale.copy(opts.scale);
    else object.scale.set(opts.scale.x ?? 1, opts.scale.y ?? 1, opts.scale.z ?? 1);
  }
  if (opts.name) object.name = opts.name;
  if (opts.visible !== undefined) object.visible = !!opts.visible;
  if (opts.renderOrder !== undefined) object.renderOrder = opts.renderOrder;
  if (opts.cast !== undefined) object.castShadow = !!opts.cast;
  if (opts.receive !== undefined) object.receiveShadow = !!opts.receive;
  if (opts.frustumCulled !== undefined) object.frustumCulled = !!opts.frustumCulled;
  if (opts.userData) Object.assign(object.userData, opts.userData);
  if (opts.parent) opts.parent.add(object);
  return object;
}
export function setVec(target, value) {
  if (Array.isArray(value)) target.set(value[0] || 0, value[1] || 0, value[2] || 0);
  else if (value && value.isVector3) target.copy(value);
  else if (value && typeof value === 'object') target.set(value.x || 0, value.y || 0, value.z || 0);
  return target;
}
export function setShadow(root, cast = false, receive = true) {
  if (!root) return root;
  root.traverse((o) => { if (o.isMesh || o.isInstancedMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
  return root;
}
export function noRaycast(root) {
  if (!root) return root;
  root.traverse((o) => { o.raycast = () => {}; });
  return root;
}
export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
}

// ---------------------------------------------------------------------------
// Примитивы. Все возвращают Mesh, уже оформленный через applyOpts.
// По умолчанию тени не отбрасываются (decor); крупным предметам задавайте cast: true.
export function mesh(geometry, material, opts = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = false; m.receiveShadow = true;
  return applyOpts(m, opts);
}
export function box(w, h, d, material, opts = {}) { return mesh(new THREE.BoxGeometry(w, h, d), material, opts); }
export function rbox(w, h, d, r, material, opts = {}) {
  const rr = Math.max(0.001, Math.min(r, Math.min(w, h, d) * 0.48));
  return mesh(new RoundedBoxGeometry(w, h, d, opts.segments ?? 3, rr), material, opts);
}
export function cyl(rTop, rBottom, h, material, opts = {}) {
  const radial = opts.radial ?? 20;
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, radial, opts.heightSeg ?? 1, !!opts.openEnded);
  return mesh(geo, material, opts);
}
export function sphere(r, material, opts = {}) {
  const geo = new THREE.SphereGeometry(r, opts.ws ?? 22, opts.hs ?? 16, opts.phiStart ?? 0, opts.phiLength ?? TAU, opts.thetaStart ?? 0, opts.thetaLength ?? Math.PI);
  return mesh(geo, material, opts);
}
export function plane(w, h, material, opts = {}) {
  const geo = new THREE.PlaneGeometry(w, h, opts.ws ?? 1, opts.hs ?? 1);
  return mesh(geo, material, opts);
}
export function circle(r, material, opts = {}) {
  return mesh(new THREE.CircleGeometry(r, opts.seg ?? 24), material, opts);
}
export function torus(R, r, material, opts = {}) {
  const geo = new THREE.TorusGeometry(R, r, opts.radial ?? 8, opts.tubular ?? 24, opts.arc ?? TAU);
  return mesh(geo, material, opts);
}
export function capsule(r, length, material, opts = {}) {
  return mesh(new THREE.CapsuleGeometry(r, length, opts.capSeg ?? 6, opts.radial ?? 16), material, opts);
}
export function lathe(profile, material, opts = {}) {
  const pts = profile.map((p) => (p.isVector2 ? p : new THREE.Vector2(p[0], p[1])));
  const geo = new THREE.LatheGeometry(pts, opts.seg ?? 28, opts.phiStart ?? 0, opts.phiLength ?? TAU);
  return mesh(geo, material, opts);
}
export function tube(points, radius, material, opts = {}) {
  const pts = points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2])));
  const closed = !!opts.closed;
  const curve = opts.curve || new THREE.CatmullRomCurve3(pts, closed, opts.curveType || 'catmullrom', opts.tension ?? 0.5);
  const geo = new THREE.TubeGeometry(curve, opts.seg ?? 36, radius, opts.radial ?? 7, closed);
  return mesh(geo, material, opts);
}
export function extrude(shape, depth, material, opts = {}) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, curveSegments: opts.curveSegments ?? 12,
    bevelEnabled: opts.bevel !== false,
    bevelThickness: opts.bevelThickness ?? 0.006,
    bevelSize: opts.bevelSize ?? 0.006, bevelSegments: opts.bevelSegments ?? 2,
  });
  if (opts.centerZ !== false) geo.translate(0, 0, -depth / 2);
  return mesh(geo, material, opts);
}
export function starShape(outer = 0.5, inner = 0.22, points = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i += 1) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}
export function starGeometry(outer = 0.5, inner = 0.22, depth = 0.08, opts = {}) {
  return extrude(starShape(outer, inner, opts.points ?? 5), depth, null, { bevelSize: opts.bevelSize ?? 0.012, bevelThickness: opts.bevelThickness ?? 0.012, bevelSegments: 2, curveSegments: 4, centerZ: true, ...opts }).geometry;
}
export function polyline(points, material, opts = {}) {
  const geo = new THREE.BufferGeometry().setFromPoints(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))));
  const mat = opts.lineMaterial || new THREE.LineBasicMaterial({ color: opts.color ?? 0xffffff, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1 });
  const line = new THREE.Line(geo, mat);
  return applyOpts(line, opts);
}

// ---------------------------------------------------------------------------
// InstancedMesh: шары, книги, снежинки, иголки — всё, что повторяется.
export function instanced(geometry, material, items, opts = {}) {
  const im = new THREE.InstancedMesh(geometry, material, items.length);
  const dummy = new THREE.Object3D();
  let hasColor = false;
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i] || {};
    if (it.matrix) { im.setMatrixAt(i, it.matrix); }
    else {
      setVec(dummy.position, it.pos || [0, 0, 0]);
      if (it.rot) { if (Array.isArray(it.rot)) dummy.rotation.set(it.rot[0] || 0, it.rot[1] || 0, it.rot[2] || 0); else dummy.rotation.set(it.rot.x || 0, it.rot.y || 0, it.rot.z || 0); } else dummy.rotation.set(0, 0, 0);
      if (it.scale !== undefined) { if (typeof it.scale === 'number') dummy.scale.setScalar(it.scale); else dummy.scale.set(it.scale[0], it.scale[1] ?? it.scale[0], it.scale[2] ?? it.scale[0]); } else dummy.scale.set(1, 1, 1);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    }
    if (it.color !== undefined) { im.setColorAt(i, new THREE.Color(it.color)); hasColor = true; }
  }
  im.instanceMatrix.needsUpdate = true;
  if (hasColor) { im.instanceColor.needsUpdate = true; im.userData.hasInstanceColor = true; }
  im.castShadow = !!opts.cast; im.receiveShadow = opts.receive !== false;
  if (opts.name) im.name = opts.name;
  if (opts.parent) opts.parent.add(im);
  im.frustumCulled = false;
  return im;
}
export function mergeGeometriesSafe(geos) {
  try { return mergeGeometries(geos, false); } catch (e) { return null; }
}

// ---------------------------------------------------------------------------
// Canvas-текстуры. Рисуем всё процедурно: ни одного внешнего файла.
export function configureTexture(tex, opts = {}) {
  const wrap = opts.wrap ?? (opts.repeat ? true : false);
  if (wrap) { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; }
  if (opts.repeat) { if (Array.isArray(opts.repeat)) tex.repeat.set(opts.repeat[0], opts.repeat[1]); else tex.repeat.set(opts.repeat, opts.repeat); }
  if (opts.offset) tex.offset.set(opts.offset[0], opts.offset[1]);
  if (opts.rotation) tex.rotation = opts.rotation;
  if (opts.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.anisotropy !== undefined) tex.anisotropy = opts.anisotropy;
  if (opts.minFilter) tex.minFilter = opts.minFilter;
  if (opts.magFilter) tex.magFilter = opts.magFilter;
  if (opts.generateMipmaps !== undefined) tex.generateMipmaps = opts.generateMipmaps;
  tex.needsUpdate = true;
  return tex;
}
export function canvasTexture(width, height, draw, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d');
  if (opts.background) { g.fillStyle = opts.background; g.fillRect(0, 0, width, height); }
  draw(g, width, height, canvas);
  const tex = new THREE.CanvasTexture(canvas);
  tex.name = opts.name || 'canvas-' + width + 'x' + height;
  configureTexture(tex, opts);
  tex.userData.canvas = canvas;
  tex.userData.ctx = g;
  return tex;
}
export function drawRoundRect(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y); g.lineTo(x + w - rr, y); g.quadraticCurveTo(x + w, y, x + w, y + rr);
  g.lineTo(x + w, y + h - rr); g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  g.lineTo(x + rr, y + h); g.quadraticCurveTo(x, y + h, x, y + h - rr);
  g.lineTo(x, y + rr); g.quadraticCurveTo(x, y, x + rr, y);
  g.closePath();
}
export function fitText(g, text, maxWidth, fontTemplate, maxSize, minSize = 10) {
  let size = maxSize;
  while (size > minSize) {
    g.font = fontTemplate.replace('{s}', String(size));
    if (g.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}

// ---------------------------------------------------------------------------
// Мягкие световые пятна, блики и тени.
let _glowTexture = null;
export function glowTexture() {
  if (_glowTexture) return _glowTexture;
  _glowTexture = canvasTexture(128, 128, (g) => {
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.18, 'rgba(255,247,222,0.95)');
    rg.addColorStop(0.42, 'rgba(255,214,150,0.48)');
    rg.addColorStop(0.72, 'rgba(255,180,90,0.12)');
    rg.addColorStop(1, 'rgba(255,160,70,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  }, { wrap: false, srgb: true });
  return _glowTexture;
}
export function glowSprite(color = 0xffc47a, size = 1, opacity = 0.6, opts = {}) {
  const mat = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: opts.depthTest !== false, toneMapped: false, fog: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  s.renderOrder = opts.renderOrder ?? 7;
  s.userData.baseOpacity = opacity; s.userData.baseScale = size;
  if (opts.pos) setVec(s.position, opts.pos);
  if (opts.name) s.name = opts.name;
  return s;
}
let _blobTexture = null;
export function blobTexture() {
  if (_blobTexture) return _blobTexture;
  _blobTexture = canvasTexture(128, 128, (g) => {
    const rg = g.createRadialGradient(64, 64, 2, 64, 64, 63);
    rg.addColorStop(0, 'rgba(0,0,0,0.9)');
    rg.addColorStop(0.42, 'rgba(0,0,0,0.55)');
    rg.addColorStop(0.78, 'rgba(0,0,0,0.16)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  }, { wrap: false, srgb: false });
  return _blobTexture;
}
export function blobShadow(w = 1, d = 1, opacity = 0.38, opts = {}) {
  const mat = new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x000000, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(opts.x ?? 0, opts.y ?? 0.012, opts.z ?? 0);
  m.renderOrder = opts.renderOrder ?? 2;
  m.name = opts.name || 'blob-shadow';
  if (opts.rotation) m.rotation.z = opts.rotation;
  if (opts.parent) opts.parent.add(m);
  return m;
}

// ---------------------------------------------------------------------------
// Цветовые помощники для canvas и материалов.
export function hexToCss(hex) { return '#' + (hex >>> 0).toString(16).padStart(6, '0'); }
export function shadeHex(hex, f) {
  const r = Math.round(clamp(((hex >> 16) & 255) * f, 0, 255));
  const g = Math.round(clamp(((hex >> 8) & 255) * f, 0, 255));
  const b = Math.round(clamp((hex & 255) * f, 0, 255));
  return (r << 16) | (g << 8) | b;
}
export function mixHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
}
export function cssRgba(hex, a = 1) {
  return 'rgba(' + ((hex >> 16) & 255) + ',' + ((hex >> 8) & 255) + ',' + (hex & 255) + ',' + a + ')';
}

export default {
  T, TAU, PI, makeRng, rngRange, rngPick, rngInt, clamp, lerp, invLerp, saturate, smooth, smoothstep,
  fract, easeOutCubic, easeInCubic, easeInOutCubic, easeOutBack, damp, dampAngle, pulse, hash01,
  v3, add, group, applyOpts, setVec, setShadow, noRaycast, disposeObject, mesh, box, rbox, cyl, sphere,
  plane, circle, torus, capsule, lathe, tube, extrude, starShape, starGeometry, polyline, instanced,
  mergeGeometriesSafe, configureTexture, canvasTexture, drawRoundRect, fitText, glowTexture, glowSprite,
  blobTexture, blobShadow, hexToCss, shadeHex, mixHex, cssRgba,
};
