// miniNewYear · js/props/tree.js
// Ёлка в углу гостиной: живая хвоя, ровно 64 огонька, стеклянные шары,
// звезда на макушке, юбка и подарки. Всё детерминировано через makeRng.
import * as THREE from 'three';
import {
  TAU, makeRng, rngRange, clamp, damp, group, mesh, rbox, tube, instanced, starGeometry,
  canvasTexture, glowTexture, glowSprite, mergeGeometriesSafe,
} from '../core/kit.js';
import { TREE } from '../config.js';

// ============================================================================
// 1. Координаты и мелкие помощники
// ============================================================================
const CX = TREE.x, CZ = TREE.z, BASE = TREE.baseY;
const Y0 = BASE + 0.38;              // нижний ярус ветвей
const STAR_Y = BASE + 2.36;          // центр короны-звезды
const SX = 0.75;                     // сжатие по X: крона не касается левой стены
const TIER_N = 8, TIER_STEP = 0.24, TIER_H = 0.60, TOP_H = 0.30;
const WARM = 0xffb45c;

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// Матрица: наклон (pitch вокруг X), затем поворот (yaw вокруг Y), затем масштаб.
function xf(pos, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(pitch, yaw, roll, 'YXZ');
  _q.setFromEuler(_e);
  _p.set(pos[0], pos[1], pos[2]);
  _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}
function yawOf(a) { return Math.atan2(Math.cos(a) * SX, Math.sin(a)); }
function at(a, r, y) { return [CX + Math.cos(a) * r * SX, y, CZ + Math.sin(a) * r]; }

// Неиндексированная копия без UV — для слияния геометрий.
function prepMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

// Слияние геометрий с запечённым цветом вершин (ленты, банты, ткань и т. п.).
function mergeColored(parts) {
  const list = [];
  for (const p of parts) {
    const g = prepMerge(p.geo.clone());
    if (p.matrix) g.applyMatrix4(p.matrix);
    const c = new THREE.Color(p.color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    list.push(g);
  }
  return mergeGeometriesSafe(list);
}

// ============================================================================
// 2. Процедурные текстуры (canvas): бумага подарков, юбка, кора, леденцы, печенье
// ============================================================================
function flake2d(g, x, y, r, color, lw = 2) {
  g.save(); g.translate(x, y); g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round';
  for (let k = 0; k < 6; k += 1) {
    g.rotate(Math.PI / 3);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r);
    for (const d of [0.42, 0.7]) {
      g.moveTo(0, -r * d); g.lineTo(r * 0.28, -r * (d + 0.22));
      g.moveTo(0, -r * d); g.lineTo(-r * 0.28, -r * (d + 0.22));
    }
    g.stroke();
  }
  g.restore();
}

function giftPaper(kind, seed) {
  return canvasTexture(256, 256, (g, W, H) => {
    const rng = makeRng(seed);
    if (kind === 'kraft') {
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#c19460'); bg.addColorStop(0.5, '#b38552'); bg.addColorStop(1, '#a97b49');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 320; i += 1) {
        g.strokeStyle = rng() < 0.5 ? 'rgba(243,220,176,0.25)' : 'rgba(70,42,18,0.28)';
        g.lineWidth = 0.6 + rng(); const x = rng() * W, y = rng() * H, l = 5 + rng() * 22;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (rng() - 0.5) * 3); g.stroke();
      }
      for (let i = 0; i < 4; i += 1) flake2d(g, 34 + i * 62, 52 + (i % 2) * 118, 12, 'rgba(140,34,28,0.72)', 2);
      g.fillStyle = 'rgba(244,225,185,0.6)';
      for (let i = 0; i < 24; i += 1) { g.beginPath(); g.arc(rng() * W, rng() * H, 1 + rng() * 1.5, 0, TAU); g.fill(); }
    } else if (kind === 'red') {
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#a92a26'); bg.addColorStop(0.5, '#8e1f1e'); bg.addColorStop(1, '#a02522');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) {
        flake2d(g, 32 + i * 64 + (j % 2 ? 32 : 0), 32 + j * 64, 15, 'rgba(233,197,128,0.78)', 1.8);
      }
      g.fillStyle = 'rgba(245,215,155,0.7)';
      for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) { g.beginPath(); g.arc(64 + i * 64 + (j % 2 ? 0 : 32), 64 + j * 64, 2.2, 0, TAU); g.fill(); }
      for (let i = 0; i < 900; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,220,180,0.045)' : 'rgba(0,0,0,0.07)'; g.fillRect(rng() * W, rng() * H, 2, 1); }
    } else if (kind === 'green') {
      g.fillStyle = '#2b5640'; g.fillRect(0, 0, W, H);
      g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 4);
      for (let x = -280; x < 280; x += 44) {
        g.fillStyle = '#e6d2a8'; g.fillRect(x, -280, 9, 560);
        g.fillStyle = 'rgba(206,170,96,0.55)'; g.fillRect(x + 15, -280, 2, 560);
      }
      g.restore();
      g.fillStyle = 'rgba(240,210,150,0.75)';
      for (let i = 0; i < 26; i += 1) flake2d(g, rng() * W, rng() * H, 5 + rng() * 4, 'rgba(240,214,160,0.7)', 1.2);
      for (let i = 0; i < 900; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,240,210,0.035)' : 'rgba(0,0,0,0.06)'; g.fillRect(rng() * W, rng() * H, 2, 1); }
    } else if (kind === 'cream') {
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#f2e5ca'); bg.addColorStop(1, '#e3d0ab');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (let j = 0; j < 6; j += 1) for (let i = 0; i < 6; i += 1) {
        const cx = 21 + i * 43 + (j % 2 ? 21 : 0), cy = 21 + j * 43;
        g.fillStyle = (i + j) % 3 === 0 ? 'rgba(167,42,38,0.8)' : 'rgba(190,140,62,0.85)';
        g.beginPath(); g.arc(cx, cy, (i + j) % 3 === 0 ? 4.2 : 2.6, 0, TAU); g.fill();
      }
      for (let i = 0; i < 900; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,250,235,0.06)' : 'rgba(86,58,24,0.045)'; g.fillRect(rng() * W, rng() * H, 2, 1); }
    } else if (kind === 'blue') {
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#2b587f'); bg.addColorStop(0.55, '#1e4668'); bg.addColorStop(1, '#183b59');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (let j = 0; j < 5; j += 1) for (let i = 0; i < 5; i += 1) {
        flake2d(g, 26 + i * 52 + (j % 2 ? 26 : 0), 26 + j * 52, 11, 'rgba(218,228,236,0.8)', 1.6);
      }
      g.fillStyle = 'rgba(232,240,246,0.65)';
      for (let i = 0; i < 28; i += 1) { g.beginPath(); g.arc(rng() * W, rng() * H, 1 + rng() * 1.6, 0, TAU); g.fill(); }
    } else {
      g.fillStyle = '#571a2b'; g.fillRect(0, 0, W, H);
      const bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#6d2235'); bg.addColorStop(0.5, '#55182a'); bg.addColorStop(1, '#672034');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(222,180,110,0.62)'; g.lineWidth = 2;
      for (let d = -256; d < 512; d += 42) {
        g.beginPath(); g.moveTo(d, 0); g.lineTo(d + 256, 256); g.stroke();
        g.beginPath(); g.moveTo(d, 256); g.lineTo(d + 256, 0); g.stroke();
      }
      g.fillStyle = 'rgba(240,208,150,0.85)';
      for (let j = 0; j < 6; j += 1) for (let i = 0; i < 6; i += 1) { g.beginPath(); g.arc(21 + i * 42, 21 + j * 42, 2.4, 0, TAU); g.fill(); }
      for (let i = 0; i < 700; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,225,190,0.03)' : 'rgba(0,0,0,0.06)'; g.fillRect(rng() * W, rng() * H, 2, 1); }
    }
  }, { wrap: true, name: 'gift-paper-' + kind, anisotropy: 4 });
}

function bagTexture() {
  return canvasTexture(256, 384, (g, W, H) => {
    const rng = makeRng(99);
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#17405a'); bg.addColorStop(0.55, '#123349'); bg.addColorStop(1, '#0d2838');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 16; i += 1) flake2d(g, rng() * W, rng() * H, 8 + rng() * 14, 'rgba(214,178,108,0.5)', 1.6);
    g.fillStyle = '#d9b16a'; g.fillRect(0, 16, W, 10); g.fillRect(0, H - 30, W, 6);
    g.strokeStyle = '#d9b16a'; g.lineWidth = 2; g.strokeRect(14, 36, W - 28, H - 78);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#f3dfb2'; g.font = '700 26px Georgia, "Times New Roman", serif'; g.fillText('С НОВЫМ ГОДОМ!', W / 2, 92);
    g.fillStyle = '#e8c47c'; g.font = '700 112px Georgia, "Times New Roman", serif'; g.fillText('2027', W / 2, 214);
    g.fillStyle = '#e9d7b3'; g.font = '700 20px Arial, sans-serif'; g.fillText('СЧАСТЬЯ И МИРА', W / 2, 262);
    flake2d(g, 44, 300, 18, 'rgba(232,196,124,0.8)', 2.2); flake2d(g, 212, 300, 18, 'rgba(232,196,124,0.8)', 2.2);
    g.fillStyle = '#b3231e'; g.fillRect(74, 312, 108, 26);
    g.fillStyle = '#f7ead0'; g.font = '700 16px Arial, sans-serif'; g.fillText('31 · 12 · 2026', W / 2, 331);
    for (let i = 0; i < 1400; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,240,210,0.04)' : 'rgba(0,0,0,0.07)'; g.fillRect(rng() * W, rng() * H, 2, 1); }
  }, { name: 'gift-bag', anisotropy: 4 });
}

function skirtTexture() {
  return canvasTexture(512, 512, (g, W, H) => {
    const rng = makeRng(8181);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#4f161d'); bg.addColorStop(0.42, '#74242b'); bg.addColorStop(0.8, '#6b1f27'); bg.addColorStop(1, '#48131a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i += 1) {
      const x = rng() * W, w = 4 + rng() * 16;
      const sh = g.createLinearGradient(x - w, 0, x + w, 0);
      sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.5, rng() < 0.5 ? 'rgba(0,0,0,0.24)' : 'rgba(255,190,150,0.08)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.fillRect(x - w, 0, w * 2, H);
    }
    g.strokeStyle = 'rgba(231,196,130,0.5)'; g.lineWidth = 2; g.setLineDash([4, 8]);
    for (const yy of [176, 196]) { g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); }
    g.setLineDash([]);
    for (let i = 0; i < 12; i += 1) flake2d(g, 20 + i * 43, 280 + (i % 2 ? 22 : -14), 12, 'rgba(240,205,140,0.72)', 1.8);
    g.fillStyle = 'rgba(238,203,140,0.7)';
    for (let i = 0; i < 36; i += 1) { g.beginPath(); g.arc(14 + i * 14.3, 328 + (i % 3) * 11, 2, 0, TAU); g.fill(); }
    // кремовая кайма с фестонами (низ изображения = внешний край юбки)
    g.fillStyle = '#e9d7b3'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H - 64);
    for (let x = 0; x < W; x += 32) { g.quadraticCurveTo(x + 8, H - 92, x + 16, H - 64); g.quadraticCurveTo(x + 24, H - 92, x + 32, H - 64); }
    g.lineTo(W, H); g.closePath(); g.fill();
    g.strokeStyle = '#b8863f'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, H - 42); g.lineTo(W, H - 42); g.stroke();
    g.strokeStyle = 'rgba(120,32,34,0.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, H - 34); g.lineTo(W, H - 34); g.stroke();
    g.fillStyle = '#9d2a2c';
    for (let x = 16; x < W; x += 32) { g.beginPath(); g.moveTo(x, H - 24); g.lineTo(x + 9, H - 14); g.lineTo(x, H - 4); g.lineTo(x - 9, H - 14); g.closePath(); g.fill(); }
    for (let i = 0; i < 5000; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,224,180,0.035)' : 'rgba(0,0,0,0.05)'; g.fillRect(rng() * W, rng() * H, 1 + rng() * 2, 1); }
  }, { wrap: true, name: 'skirt-fabric', anisotropy: 4 });
}

function barkTexture() {
  return canvasTexture(128, 256, (g, W, H) => {
    const rng = makeRng(404);
    g.fillStyle = '#3a2718'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i += 1) {
      const x = rng() * W;
      g.strokeStyle = rng() < 0.45 ? 'rgba(112,78,48,0.6)' : 'rgba(14,8,4,0.6)';
      g.lineWidth = 1 + rng() * 3; g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= H; y += 16) g.lineTo(x + Math.sin(y * 0.05 + i) * 4, y);
      g.stroke();
    }
    for (let i = 0; i < 26; i += 1) {
      g.strokeStyle = 'rgba(12,7,3,0.5)'; g.lineWidth = 1.5;
      const x = rng() * W, y = rng() * H;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 + rng() * 12, y + 3); g.stroke();
    }
  }, { wrap: true, repeat: [2, 1], name: 'bark', anisotropy: 4 });
}

function caneTexture() {
  return canvasTexture(128, 64, (g, W, H) => {
    g.fillStyle = '#f2e9d6'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#b3231e';
    for (let x = -64; x < W + 32; x += 32) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 14, 0); g.lineTo(x + 28, H); g.lineTo(x + 14, H); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(0, 4, W, 3);
  }, { wrap: true, name: 'candy-cane', anisotropy: 4 });
}

function cookieTexture() {
  return canvasTexture(128, 128, (g, W, H) => {
    g.fillStyle = '#b47a3c'; g.fillRect(0, 0, W, H);
    const bg = g.createRadialGradient(64, 56, 6, 64, 64, 68);
    bg.addColorStop(0, '#d39a54'); bg.addColorStop(0.75, '#b47a3c'); bg.addColorStop(1, '#8a5628');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f7efdd'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 45, 0, TAU); g.stroke();
    g.lineWidth = 3;
    for (let k = 0; k < 8; k += 1) {
      g.save(); g.translate(64, 64); g.rotate(k * Math.PI / 4);
      g.beginPath(); g.moveTo(0, -12); g.lineTo(0, -38); g.moveTo(0, -24); g.lineTo(8, -32); g.moveTo(0, -24); g.lineTo(-8, -32); g.stroke();
      g.restore();
    }
    g.fillStyle = '#e8483c';
    for (let k = 0; k < 8; k += 1) { g.save(); g.translate(64, 64); g.rotate(k * Math.PI / 4 + 0.39); g.beginPath(); g.arc(0, -50, 3.5, 0, TAU); g.fill(); g.restore(); }
    const rng = makeRng(17);
    for (let i = 0; i < 90; i += 1) { g.fillStyle = 'rgba(70,40,14,0.18)'; g.fillRect(rng() * W, rng() * H, 2, 2); }
  }, { name: 'gingerbread', anisotropy: 4 });
}

// ============================================================================
// 3. Геометрия кроны: ярусы-«юбки», лапы, иголки, ствол, юбка, бант
// ============================================================================
function tierGeometry(t) {
  const SEG = 20, ROWS = 5, pos = [], col = [], idx = [];
  const cD = new THREE.Color(0x0a1f16), cM = new THREE.Color(0x163a28), cL = new THREE.Color(0x2a5438);
  const tc = new THREE.Color();
  for (let r = 0; r <= ROWS; r += 1) {
    const f = r / ROWS;
    for (let s = 0; s < SEG; s += 1) {
      const a = (s / SEG) * TAU;
      const rr = t.r * f * (1 + 0.075 * Math.sin(5 * a + t.phase) * f + 0.035 * Math.sin(9 * a - t.phase * 2) * f);
      const yy = t.yb + t.h * (1 - f) - 0.035 * Math.sin(4 * a + t.phase) * f * f;
      pos.push(CX + Math.cos(a) * rr * SX, yy, CZ + Math.sin(a) * rr);
      tc.copy(cD).lerp(cM, Math.min(1, f * 0.9)).lerp(cL, clamp(0.12 + 0.32 * f * (0.5 + 0.5 * Math.sin(7 * a + t.phase)), 0, 1));
      col.push(tc.r, tc.g, tc.b);
    }
  }
  for (let r = 0; r < ROWS; r += 1) for (let s = 0; s < SEG; s += 1) {
    const a = r * SEG + s, b = r * SEG + ((s + 1) % SEG), c = (r + 1) * SEG + s, d = (r + 1) * SEG + ((s + 1) % SEG);
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function coreGeometry() {
  const g = new THREE.ConeGeometry(0.31, 1.85, 12, 4, true);
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const c = new THREE.Color(0x0b2118);
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.translate(CX, BASE + 1.22, CZ);
  return g;
}

// Ветка-«лапа»: центральный побег и три пары боковых, все смотрят в +Z.
function coneSprig(len, rad, yaw, lift, z, dy) {
  const g = new THREE.ConeGeometry(rad, len, 5, 1, true).toNonIndexed();
  g.translate(0, len / 2, 0);
  g.rotateX(Math.PI / 2);
  if (lift) g.rotateX(-lift);
  if (yaw) g.rotateY(yaw);
  g.translate(0, dy, z);
  g.deleteAttribute('uv');
  return g;
}

function boughGeometry() {
  const l = [coneSprig(0.92, 0.074, 0, 0.04, 0.03, 0)];
  for (const s of [-1, 1]) {
    l.push(coneSprig(0.56, 0.060, s * 0.66, 0.16, 0.15, 0.01));
    l.push(coneSprig(0.52, 0.058, s * 0.82, 0.17, 0.36, 0));
    l.push(coneSprig(0.44, 0.050, s * 0.62, 0.20, 0.56, -0.01));
  }
  return mergeGeometriesSafe(l);
}

function needleGeometry() {
  const l = [];
  const defs = [[0, 0.06, 0.108], [0.85, 0.14, 0.095], [-0.85, 0.10, 0.095], [0.5, -0.16, 0.082]];
  for (const [yaw, lift, len] of defs) {
    const g = new THREE.ConeGeometry(0.0075, len, 3, 1, true).toNonIndexed();
    g.translate(0, len / 2, 0); g.rotateX(Math.PI / 2); g.rotateX(-lift); g.rotateY(yaw);
    g.deleteAttribute('uv'); l.push(g);
  }
  return mergeGeometriesSafe(l);
}

function trunkGeometry() {
  const g = new THREE.CylinderGeometry(0.045, 0.115, 0.8, 12, 6, false);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.085 * Math.sin(a * 7 + y * 8) + 0.05 * Math.sin(a * 11 - y * 5);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  g.translate(CX, BASE + 0.40, CZ);
  return g;
}

function skirtGeometry() {
  const SEG = 72, ROWS = 8, R = 0.83, RIN = 0.11;
  const pos = [], uv = [], idx = [];
  for (let r = 0; r <= ROWS; r += 1) {
    const f = r / ROWS;
    for (let s = 0; s < SEG; s += 1) {
      const a = (s / SEG) * TAU;
      const rr = RIN + (R - RIN) * f * (1 + 0.04 * Math.sin(9 * a + 0.6) * f);
      const yy = 0.012 + 0.024 * (1 - f) + 0.028 * f * f * (0.5 + 0.5 * Math.sin(9 * a + 0.6 + 1.3)) + 0.012 * f * Math.sin(13 * a);
      pos.push(CX + Math.cos(a) * rr * SX, yy, CZ + Math.sin(a) * rr);
      uv.push(s / SEG, 1 - f);
    }
  }
  for (let r = 0; r < ROWS; r += 1) for (let s = 0; s < SEG; s += 1) {
    const a = r * SEG + s, b = r * SEG + ((s + 1) % SEG), c = (r + 1) * SEG + s, d = (r + 1) * SEG + ((s + 1) % SEG);
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Бант: два лепестка-петли, узел и два хвостика; плоскость XY, «лицом» к +Z.
function bowGeometry() {
  const parts = [];
  const right = new THREE.TorusGeometry(0.034, 0.0085, 4, 10, Math.PI * 1.62);
  right.rotateZ(-Math.PI * 0.81); right.translate(0.012, 0, 0); right.rotateZ(-0.2);
  const left = right.clone(); left.rotateY(Math.PI);
  parts.push(prepMerge(right), prepMerge(left));
  const knot = new THREE.SphereGeometry(0.016, 6, 4); knot.scale(1, 1.15, 0.85); parts.push(prepMerge(knot));
  for (const s of [-1, 1]) {
    const tail = new THREE.ConeGeometry(0.014, 0.075, 4);
    tail.rotateZ(s * 0.5); tail.rotateX(0.28); tail.translate(s * 0.035, -0.048, -0.004); parts.push(prepMerge(tail));
  }
  return mergeGeometriesSafe(parts);
}

// ============================================================================
// 4. createTree
// ============================================================================
export function createTree(ctx) {
  const rng = makeRng(20271231);
  const root = group('tree');
  root.userData.about = 'Ёлка: 64 огонька, 56 стеклянных шаров, звезда, подарки';

  // --- ярусы и функция радиуса кроны --------------------------------------
  const tiers = [];
  for (let i = 0; i < TIER_N; i += 1) {
    tiers.push({
      i, yb: Y0 + i * TIER_STEP, h: i === TIER_N - 1 ? TOP_H : TIER_H,
      r: 0.835 * (1 - i * 0.123) * (0.97 + rng() * 0.06), phase: rng() * TAU,
    });
  }
  const envAt = (y) => {
    let rr = 0.08;
    for (const t of tiers) if (y >= t.yb - 0.03 && y <= t.yb + t.h) rr = Math.max(rr, t.r * (1 - (y - t.yb) / t.h));
    return rr;
  };

  // --- хвоя: ярусы-оболочки + лапы + иголки --------------------------------
  const crown = group('tree-crown', { parent: root });
  const shells = mergeGeometriesSafe([...tiers.map(tierGeometry), coreGeometry()]);
  mesh(shells, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }), {
    parent: crown, name: 'tree-shells', cast: true, receive: true,
  });

  const boughItems = [];
  const boughCols = [0x0f2f21, 0x163a28, 0x1a422e, 0x214d35, 0x123324, 0x285739];
  for (const t of tiers) {
    const outer = [15, 15, 14, 14, 12, 12, 10, 9][t.i];
    for (let j = 0; j < outer; j += 1) {
      const a = t.phase + j * (TAU / outer) + rngRange(rng, -0.12, 0.12);
      const len = t.r * rngRange(rng, 0.92, 1.04);
      const droop = 0.17 + 0.085 * t.r + rngRange(rng, -0.03, 0.04);
      boughItems.push({
        matrix: xf(at(a, 0.035, t.yb + 0.065 + rngRange(rng, -0.015, 0.02)), yawOf(a), droop, rngRange(rng, -0.25, 0.25), rngRange(rng, 0.95, 1.25), rngRange(rng, 0.8, 1.05), len),
        color: boughCols[(j + t.i * 2 + Math.floor(rng() * 3)) % boughCols.length],
      });
    }
    const inner = [8, 8, 8, 8, 7, 7, 6, 5][t.i];
    for (let j = 0; j < inner; j += 1) {
      const a = t.phase + 0.45 + (j + 0.5) * (TAU / inner);
      boughItems.push({
        matrix: xf(at(a, 0.03, t.yb + 0.18), yawOf(a), rngRange(rng, 0.04, 0.12), rngRange(rng, -0.3, 0.3), rngRange(rng, 0.8, 1.05), rngRange(rng, 0.7, 0.95), t.r * rngRange(rng, 0.58, 0.7)),
        color: boughCols[Math.floor(rng() * 4)],
      });
    }
  }
  instanced(boughGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.02, flatShading: true }), boughItems, {
    parent: crown, name: 'tree-boughs', cast: true,
  });

  const needleItems = [];
  const needleCols = [0x123424, 0x18402c, 0x214c36, 0x2d5f40, 0x1b4530, 0x285a3d];
  const tuftCounts = [76, 74, 70, 66, 60, 54, 46, 38];
  for (const t of tiers) {
    const n = tuftCounts[t.i];
    for (let j = 0; j < n; j += 1) {
      const a = rng() * TAU;
      const y = t.yb + 0.01 + rng() * Math.min(0.28, t.h * 0.75);
      const rr = Math.max(0.04, t.r * (1 - (y - t.yb) / t.h)) + 0.015;
      needleItems.push({
        matrix: xf(at(a, rr, y), yawOf(a), rngRange(rng, 0.15, 0.75), rngRange(rng, 0, TAU), rngRange(rng, 0.8, 1.35)),
        color: needleCols[Math.floor(rng() * needleCols.length)],
      });
    }
  }
  instanced(needleGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.01, flatShading: true }), needleItems, {
    parent: crown, name: 'tree-needles', receive: false,
  });

  // --- ствол ---------------------------------------------------------------
  const trunkGroup = group('tree-trunk', { parent: root });
  mesh(trunkGeometry(), new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.93, metalness: 0 }), {
    parent: trunkGroup, name: 'tree-trunk-mesh', cast: true, receive: true,
  });

  // --- гирлянда: 64 огонька по спирали -------------------------------------
  const lightsGroup = group('tree-lights', { parent: root });
  const bulbCount = 64;
  const spiral = [];
  for (let k = 0; k < bulbCount; k += 1) {
    const f = (k + 0.5) / bulbCount;
    const y = BASE + 0.45 + f * 1.73;
    const a = 0.75 + f * 4.15 * TAU + 0.22 * Math.sin(f * 11.0);
    const rr = envAt(y) * 1.01 + 0.045 + rngRange(rng, 0, 0.025);
    spiral.push({ a, y, r: rr });
  }
  const wirePts = [];
  for (let i = 0; i <= 150; i += 1) {
    const f = i / 150, y = BASE + 0.45 + f * 1.73;
    const a = 0.75 + f * 4.15 * TAU + 0.22 * Math.sin(f * 11.0);
    wirePts.push(at(a, envAt(y) * 1.01 + 0.045, y));
  }
  tube(wirePts, 0.0045, new THREE.MeshStandardMaterial({ color: 0x3d3320, roughness: 0.6, metalness: 0.25 }), {
    parent: lightsGroup, name: 'tree-wire', seg: 210, radial: 3,
  });

  const bulbGeo = new THREE.SphereGeometry(0.032, 7, 5);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
  const bulbs = instanced(bulbGeo, bulbMat, spiral.map((p) => ({ pos: at(p.a, p.r, p.y), color: 0xffc47a })), {
    parent: lightsGroup, name: 'tree-bulbs', receive: false,
  });
  const warmPalette = [0xffc36c, 0xffab48, 0xffd187, 0xffb452, 0xffdf9e, 0xffb65a];
  const bulbPh = new Float32Array(bulbCount), bulbF = new Float32Array(bulbCount), bulbC = new Float32Array(bulbCount * 3);
  for (let i = 0; i < bulbCount; i += 1) {
    const c = new THREE.Color(warmPalette[i % warmPalette.length]);
    bulbC[i * 3] = c.r; bulbC[i * 3 + 1] = c.g; bulbC[i * 3 + 2] = c.b;
    bulbPh[i] = rng() * TAU; bulbF[i] = rngRange(rng, 1.05, 2.15);
  }

  const glowGeo = new THREE.BufferGeometry();
  const gPos = new Float32Array(bulbCount * 3), gCol = new Float32Array(bulbCount * 3);
  spiral.forEach((p, i) => {
    const q = at(p.a, p.r, p.y);
    gPos[i * 3] = q[0]; gPos[i * 3 + 1] = q[1]; gPos[i * 3 + 2] = q[2];
    gCol[i * 3] = 1; gCol[i * 3 + 1] = 0.8; gCol[i * 3 + 2] = 0.5;
  });
  glowGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
  glowGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
  const glowMat = new THREE.PointsMaterial({
    size: 0.34, map: glowTexture(), transparent: true, opacity: 0.92, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false, alphaTest: 0.005, fog: false,
  });
  const glowPoints = new THREE.Points(glowGeo, glowMat);
  glowPoints.name = 'tree-glow'; glowPoints.frustumCulled = false; glowPoints.renderOrder = 6;
  lightsGroup.add(glowPoints);

  const halo = glowSprite(0xffb15e, 1.9, 0.14, { pos: [CX, BASE + 1.32, CZ + 0.5], renderOrder: 5, name: 'tree-halo' });
  root.add(halo);

  // --- звезда на макушке ---------------------------------------------------
  const starGroup = group('tree-star', { parent: root });
  starGroup.position.set(CX, STAR_Y, CZ + 0.02);
  starGroup.rotation.set(0, 0.16, 0.05);
  const backMat = new THREE.MeshStandardMaterial({ color: 0xb3241e, metalness: 0.65, roughness: 0.28, emissive: 0x7a130d, emissiveIntensity: 0.5, envMapIntensity: 1.2 });
  const frontMat = new THREE.MeshStandardMaterial({ color: 0xffc247, metalness: 0.55, roughness: 0.28, emissive: 0xff9d2c, emissiveIntensity: 1.5, envMapIntensity: 1.2 });
  const gemMat = new THREE.MeshStandardMaterial({ color: 0xc41f1f, metalness: 0.5, roughness: 0.12, emissive: 0x8a1410, emissiveIntensity: 0.7, envMapIntensity: 1.6 });
  mesh(starGeometry(0.205, 0.09, 0.035, { bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), backMat, { parent: starGroup, name: 'tree-star-back' });
  mesh(starGeometry(0.168, 0.073, 0.05, { bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), frontMat, { parent: starGroup, name: 'tree-star-front', pos: [0, 0, 0.018] });
  mesh(new THREE.SphereGeometry(0.034, 12, 8), gemMat, { parent: starGroup, name: 'tree-star-gem', pos: [0, 0, 0.055] });
  const starHalo = glowSprite(0xffc46a, 1.2, 0.6, { pos: [0, 0, -0.02], renderOrder: 8, name: 'tree-star-halo' });
  const starCore = glowSprite(0xffe4b0, 0.5, 0.8, { pos: [0, 0, 0.07], renderOrder: 9, name: 'tree-star-core' });
  starGroup.add(starHalo, starCore);

  // --- украшения: 54 шара на ветвях + 2 на юбке ----------------------------
  const ornGroup = group('tree-ornaments', { parent: root });
  const ballPalette = [0xb4201f, 0xd9a23c, 0x1d4e86, 0x1c6b4c, 0xc4261f, 0xe3b03f, 0xcfd6d8, 0x2b5f96, 0x1f7a55, 0x8c1f30, 0xd9a23c, 0x234f8f, 0x1c6b4c, 0xe6c46a];
  const ballItems = [], fitItems = [];
  const ballCounts = [8, 8, 8, 7, 7, 7, 5, 4];
  let ai = 0;
  for (const t of tiers) {
    const n = ballCounts[t.i];
    for (let j = 0; j < n; j += 1) {
      const hero = j === 0 && t.i < 4;
      const a = hero ? 0.35 + t.i * 0.3 + rngRange(rng, -0.1, 0.1) : t.phase + 0.9 + (j + 0.35) * (TAU / n) + rngRange(rng, -0.15, 0.15);
      const y = t.yb + (hero ? 0.13 + (t.i % 2) * 0.03 : rngRange(rng, 0.1, 0.25));
      const surf = t.r * (1 - (y - t.yb) / t.h);
      const rad = hero ? rngRange(rng, 0.098, 0.112) : rngRange(rng, 0.045, 0.068) * (0.9 + 0.25 * (t.r / 0.835));
      const dist = surf + rad * 0.52 + 0.018;
      const cy = y - rad * 0.985 - 0.075;
      const p = at(a, dist, cy);
      ballItems.push({ pos: p, scale: rad, color: ballPalette[ai % ballPalette.length] });
      fitItems.push({ pos: [p[0], cy + rad * 0.985, p[2]] });
      ai += 1;
    }
  }
  // два шара, скатившихся на юбку
  ballItems.push({ pos: [-1.61, 0.07, -1.31], scale: 0.062, color: 0xb4201f });
  ballItems.push({ pos: [-1.12, 0.06, -1.56], scale: 0.05, color: 0xd9a23c });
  const balls = instanced(new THREE.SphereGeometry(1, 11, 7), new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0.72, roughness: 0.055, clearcoat: 1, clearcoatRoughness: 0.03,
    envMapIntensity: 2.0, emissive: 0x0b0604, emissiveIntensity: 0.3,
  }), ballItems, { parent: ornGroup, name: 'tree-ornaments-glass', receive: false });

  // колпачки, петельки и нити — одна инстанс-геометрия на все шары
  const capG = new THREE.CylinderGeometry(0.0115, 0.0145, 0.024, 5, 1, false); capG.translate(0, 0.012, 0);
  const ringG = new THREE.TorusGeometry(0.0115, 0.0025, 3, 7); ringG.translate(0, 0.032, 0);
  const strG = new THREE.CylinderGeometry(0.0014, 0.0014, 0.075, 3, 1, true); strG.translate(0, 0.074, 0);
  const fitGeo = mergeGeometriesSafe([prepMerge(capG), prepMerge(ringG), prepMerge(strG)]);
  instanced(fitGeo, new THREE.MeshStandardMaterial({ color: 0xd6b06a, metalness: 0.9, roughness: 0.28, envMapIntensity: 1.2 }), fitItems, {
    parent: ornGroup, name: 'ornament-fittings', receive: false,
  });

  // шишки: 5 на ветвях + 3 у подарков
  const pinePts = [[0, 0], [0.022, 0.012], [0.042, 0.04], [0.05, 0.075], [0.042, 0.108], [0.024, 0.135], [0.006, 0.15]];
  const pineGeo = new THREE.LatheGeometry(pinePts.map((p) => new THREE.Vector2(p[0], p[1])), 10);
  const pineItems = [];
  const pineTree = [[1, 1.9], [2, 0.6], [3, 2.6], [4, 1.15], [5, 3.35]];
  for (const [ti, a] of pineTree) {
    const t = tiers[ti], y = t.yb + 0.14;
    const rr = t.r * (1 - (y - t.yb) / t.h) + 0.055;
    pineItems.push({ pos: at(a, rr, y), rot: [Math.PI + rngRange(rng, -0.3, 0.3), rngRange(rng, 0, TAU), rngRange(rng, -0.3, 0.3)], scale: rngRange(rng, 0.9, 1.2), color: [0x6b4527, 0x7a5230, 0x5e3c21][ti % 3] });
  }
  for (const [px, pz, yaw, sc] of [[-1.72, -1.63, 0.4, 1.05], [-1.24, -1.72, 1.8, 0.95], [-1.88, -1.28, 2.6, 0.9]]) {
    pineItems.push({ pos: [px, 0.062, pz], rot: [Math.PI / 2, yaw, 0], scale: sc, color: 0x6b4527 });
  }
  instanced(pineGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02, flatShading: true }), pineItems, {
    parent: ornGroup, name: 'tree-pinecones',
  });

  // леденцы-трости: 4 штуки, трубка по J-образной кривой, полосатая canvas-текстура
  const caneCurve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.07, 0], [0, 0.14, 0], [0.004, 0.185, 0], [0.022, 0.215, 0], [0.05, 0.226, 0], [0.078, 0.212, 0], [0.092, 0.182, 0], [0.09, 0.15, 0]].map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.35);
  const caneGeo = new THREE.TubeGeometry(caneCurve, 22, 0.011, 6, false);
  const caneItems = [];
  [[0, 0.9], [2, 2.1], [3, 1.4], [5, 3.0]].forEach(([ti, a], i) => {
    const t = tiers[ti], y = t.yb + 0.13;
    const rr = t.r * (1 - (y - t.yb) / t.h) + 0.055;
    caneItems.push({ matrix: xf(at(a, rr, y), yawOf(a), 0.24, rngRange(rng, -0.4, 0.4), 0.85 + i * 0.05), color: 0xffffff });
  });
  instanced(caneGeo, new THREE.MeshStandardMaterial({ map: caneTexture(), roughness: 0.3, metalness: 0.04 }), caneItems, {
    parent: ornGroup, name: 'tree-candy-canes', receive: false,
  });

  // печенье-пряники: 6 штук
  const cookieGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.014, 14, 1);
  const cookieItems = [];
  [[0, 2.5], [1, 1.3], [2, 2.9], [3, 0.85], [4, 2.3], [5, 4.1]].forEach(([ti, a]) => {
    const t = tiers[ti], y = t.yb + 0.16;
    const rr = t.r * (1 - (y - t.yb) / t.h) + 0.06;
    cookieItems.push({ matrix: xf(at(a, rr, y), yawOf(a), Math.PI / 2 + rngRange(rng, -0.18, 0.18), rngRange(rng, -0.2, 0.2)), color: 0xffffff });
  });
  instanced(cookieGeo, new THREE.MeshStandardMaterial({ map: cookieTexture(), roughness: 0.62, metalness: 0.02 }), cookieItems, {
    parent: ornGroup, name: 'tree-gingerbread', receive: false,
  });

  // бисерная нить: 34 бусины
  const beadItems = [];
  for (let i = 0; i < 34; i += 1) {
    const f = i / 33, y = BASE + 0.8 + f * 1.1;
    const a = 3.25 + f * 2.15 * TAU + 0.2 * Math.sin(f * 7);
    beadItems.push({ pos: at(a, envAt(y) * 1.03 + 0.055, y), scale: 0.85 + 0.35 * Math.abs(Math.sin(i * 1.7)), color: [0xc02722, 0xe2b75c, 0xeee6d2][i % 3] });
  }
  instanced(new THREE.SphereGeometry(0.022, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.55, envMapIntensity: 1.4 }), beadItems, {
    parent: ornGroup, name: 'tree-beads', receive: false,
  });

  // золотая мишура-спираль
  const tinPts = [];
  for (let i = 0; i <= 120; i += 1) {
    const f = i / 120, y = BASE + 0.52 + f * 1.56;
    const a = 2.05 + f * 3.05 * TAU + 0.3 * Math.sin(f * 8);
    tinPts.push(at(a, envAt(y) * 1.035 + 0.06, y));
  }
  const tinselMat = new THREE.MeshStandardMaterial({ color: 0xe6bb68, metalness: 0.72, roughness: 0.3, envMapIntensity: 1.3, emissive: 0x3a2608, emissiveIntensity: 0.3 });
  tube(tinPts, 0.011, tinselMat, { parent: ornGroup, name: 'tree-tinsel', seg: 210, radial: 4 });

  // --- банты: 6 на ветвях + по одному на подарках --------------------------
  const bowItems = [];
  const treeBowA = [0.8, 2.35, 1.55, 3.3, 0.45, 2.8], treeBowT = [0, 1, 2, 3, 4, 5];
  for (let i = 0; i < 6; i += 1) {
    const t = tiers[treeBowT[i]], y = t.yb + 0.17;
    bowItems.push({ matrix: xf(at(treeBowA[i], envAt(y) + 0.07, y), yawOf(treeBowA[i]), -0.12, rngRange(rng, -0.25, 0.25), 0.78 + 0.12 * rng()), color: i % 2 ? 0xe4bb6a : 0xb9221f });
  }

  // --- подарки: 6 коробок + пакет ------------------------------------------
  const giftGroup = group('tree-gifts', { parent: root });
  const gifts = [
    { x: -1.86, z: -1.48, w: 0.36, h: 0.28, d: 0.30, yaw: 0.22, paper: 'kraft', ribbon: 0xb3231f, bow: 0xb3231f },
    { x: -0.89, z: -1.45, w: 0.30, h: 0.25, d: 0.28, yaw: -0.32, paper: 'red', ribbon: 0xe2bb6b, bow: 0xe2bb6b },
    { x: -1.43, z: -1.22, w: 0.32, h: 0.17, d: 0.25, yaw: 0.10, paper: 'green', ribbon: 0xf0dfbb, bow: 0xb3231f },
    { x: -1.85, z: -1.49, w: 0.24, h: 0.15, d: 0.20, yaw: -0.22, base: 0.28, paper: 'cream', ribbon: 0xb3231f, bow: 0xb3231f },
    { x: -0.80, z: -1.86, w: 0.22, h: 0.20, d: 0.22, yaw: 0.35, paper: 'blue', ribbon: 0xd9e0e4, bow: 0xd9e0e4 },
    { x: -1.95, z: -1.96, w: 0.20, h: 0.17, d: 0.25, yaw: -0.12, paper: 'wine', ribbon: 0xe2bb6b, bow: 0xe2bb6b },
  ];
  const paperKinds = ['kraft', 'red', 'green', 'cream', 'blue', 'wine'];
  const paperMats = {};
  paperKinds.forEach((k, i) => { paperMats[k] = new THREE.MeshStandardMaterial({ map: giftPaper(k, 301 + i), roughness: 0.52, metalness: 0.04 }); });
  const ribbonParts = [];
  for (let gi = 0; gi < gifts.length; gi += 1) {
    const g = gifts[gi], base = g.base || 0, cy = base + g.h / 2 + 0.004;
    rbox(g.w, g.h, g.d, 0.012, paperMats[g.paper], { pos: [g.x, cy, g.z], rot: [0, g.yaw, 0], parent: giftGroup, cast: true, receive: true, name: 'gift-box-' + (gi + 1), segments: 2 });
    const bw = Math.min(0.042, g.w * 0.17), tg = 0.0045;
    const locals = [
      [bw, tg, g.d + 0.012, 0, g.h / 2 + 0.004, 0],
      [bw, g.h + 0.008, tg, 0, 0, g.d / 2 + 0.004],
      [bw, g.h + 0.008, tg, 0, 0, -g.d / 2 - 0.004],
      [g.w + 0.012, tg, bw, 0, g.h / 2 + 0.005, 0],
      [tg, g.h + 0.008, bw, g.w / 2 + 0.004, 0, 0],
      [tg, g.h + 0.008, bw, -g.w / 2 - 0.004, 0, 0],
    ];
    for (const [w, h, d, lx, ly, lz] of locals) {
      const gg = new THREE.BoxGeometry(w, h, d);
      gg.translate(lx, ly, lz); gg.rotateY(g.yaw); gg.translate(g.x, cy, g.z);
      ribbonParts.push({ geo: gg, color: g.ribbon });
    }
    bowItems.push({ matrix: xf([g.x, cy + g.h / 2 + 0.017, g.z], g.yaw, -1.18, 0, 1.1 + (gi % 2 ? 0.12 : 0)), color: g.bow });
  }

  // подарочный пакет с ручками и бумагой
  const bag = { x: -1.10, z: -1.14, yaw: 0.12, w: 0.225, h: 0.28, d: 0.09 };
  rbox(bag.w, bag.h, bag.d, 0.012, new THREE.MeshStandardMaterial({ map: bagTexture(), roughness: 0.5, metalness: 0.03 }), {
    pos: [bag.x, 0.004 + bag.h / 2, bag.z], rot: [0, bag.yaw, 0], parent: giftGroup, cast: true, name: 'gift-bag', segments: 2,
  });
  {
    const trim = new THREE.BoxGeometry(bag.w + 0.008, 0.016, bag.d + 0.008);
    trim.translate(0, bag.h + 0.002, 0); trim.rotateY(bag.yaw); trim.translate(bag.x, 0.004, bag.z);
    ribbonParts.push({ geo: trim, color: 0xe4bb6a });
    for (let i = 0; i < 3; i += 1) {
      const cone = new THREE.ConeGeometry(0.045, 0.13 + i * 0.02, 4, 1, true);
      cone.rotateZ((i - 1) * 0.3); cone.rotateX(-0.2 + i * 0.15);
      cone.translate((i - 1) * 0.055, bag.h + 0.045 + (i === 1 ? 0.02 : 0), (i - 1) * 0.018);
      cone.rotateY(bag.yaw); cone.translate(bag.x, 0.004, bag.z);
      ribbonParts.push({ geo: cone, color: [0xf0e3c6, 0xb9261f, 0xe4bb6a][i] });
    }
  }
  mesh(mergeColored(ribbonParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.22, envMapIntensity: 1.0 }), {
    parent: giftGroup, name: 'gift-ribbons',
  });
  {
    const handleParts = [];
    for (const s of [-1, 1]) {
      const hg = new THREE.TorusGeometry(0.05, 0.0055, 5, 14, Math.PI);
      hg.translate(s * 0.06, bag.h + 0.002, 0); hg.rotateY(bag.yaw); hg.translate(bag.x, 0.004, bag.z);
      handleParts.push(hg);
    }
    mesh(mergeGeometriesSafe(handleParts.map(prepMerge)), new THREE.MeshStandardMaterial({ color: 0xe2bb6b, metalness: 0.62, roughness: 0.32, envMapIntensity: 1.2 }), {
      parent: giftGroup, name: 'gift-bag-handles',
    });
  }

  // --- юбка под ёлкой ------------------------------------------------------
  const skirtGroup = group('tree-skirt', { parent: root });
  mesh(skirtGeometry(), new THREE.MeshStandardMaterial({ map: skirtTexture(), roughness: 0.93, metalness: 0, side: THREE.DoubleSide }), {
    parent: skirtGroup, name: 'tree-skirt-fabric', receive: true,
  });

  // --- банты (единый инстанс-меш) ------------------------------------------
  instanced(bowGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.25, envMapIntensity: 1.1 }), bowItems, {
    parent: root, name: 'tree-bows', receive: false,
  });

  // --- тёплый локальный свет ------------------------------------------------
  const treeLight = new THREE.PointLight(WARM, 10.5, 4.8, 2);
  treeLight.position.set(CX + 0.22, BASE + 1.45, CZ + 0.62);
  treeLight.castShadow = false; treeLight.name = 'tree-point-light';
  root.add(treeLight);

  // ==========================================================================
  // 5. Анимация и статистика
  // ==========================================================================
  let lit = ctx.state && ctx.state.treeLightsOn === false ? 0 : 1;

  function update(t, dt, state) {
    const st = state || ctx.state || {};
    const sdt = Math.min(Math.max(dt || 0.016, 0), 0.1);
    lit = damp(lit, st.treeLightsOn === false ? 0 : 1, 3.1, sdt);
    const bc = bulbs.instanceColor.array, gc = glowGeo.attributes.color.array;
    for (let i = 0; i < bulbCount; i += 1) {
      const f = bulbF[i], ph = bulbPh[i];
      const wave = 0.82 + 0.15 * Math.sin(t * f + ph) + 0.05 * Math.sin(t * f * 2.37 + ph * 1.9 + 1.1);
      const twinkle = Math.pow(Math.max(0, Math.sin(t * f * 0.63 + ph * 2.1)), 9);
      const k = clamp(wave + 0.22 * twinkle, 0.5, 1.04) * lit;
      bc[i * 3] = bulbC[i * 3] * k; bc[i * 3 + 1] = bulbC[i * 3 + 1] * k; bc[i * 3 + 2] = bulbC[i * 3 + 2] * k;
      gc[i * 3] = bulbC[i * 3] * k; gc[i * 3 + 1] = bulbC[i * 3 + 1] * k; gc[i * 3 + 2] = bulbC[i * 3 + 2] * k;
    }
    bulbs.instanceColor.needsUpdate = true;
    glowGeo.attributes.color.needsUpdate = true;
    glowMat.opacity = 0.93 * lit;
    glowPoints.visible = lit > 0.012;

    const pulse = 0.5 + 0.5 * Math.sin(t * 1.7);
    starGroup.scale.setScalar(1 + (0.018 + 0.022 * lit) * Math.sin(t * 1.7));
    starGroup.rotation.y = 0.16 + 0.045 * Math.sin(t * 0.55);
    starGroup.rotation.z = 0.05 + 0.02 * Math.sin(t * 0.9 + 1.0);
    frontMat.emissiveIntensity = 0.07 + lit * (1.25 + 0.35 * pulse);
    backMat.emissiveIntensity = 0.04 + lit * (0.45 + 0.2 * pulse);
    gemMat.emissiveIntensity = 0.05 + lit * (0.6 + 0.3 * pulse);
    starHalo.material.opacity = lit * (0.42 + 0.14 * pulse);
    starCore.material.opacity = lit * (0.66 + 0.18 * pulse);
    starHalo.visible = lit > 0.012; starCore.visible = lit > 0.012;
    halo.material.opacity = 0.015 + lit * (0.115 + 0.02 * Math.sin(t * 1.25));
    treeLight.intensity = 0.25 + lit * (10.5 + 0.45 * Math.sin(t * 2.1) + 0.25 * Math.sin(t * 5.3 + 0.7));
    tinselMat.emissiveIntensity = 0.06 + lit * (0.26 + 0.05 * Math.sin(t * 1.9));
  }

  const stats = {
    lights: bulbCount, ornaments: ballItems.length, ornamentsOnTree: ballItems.length - 2,
    pinecones: pineItems.length, candyCanes: caneItems.length, cookies: cookieItems.length,
    bows: bowItems.length, gifts: gifts.length, giftBags: 1, tiers: TIER_N,
    height: +(STAR_Y - BASE + 0.205).toFixed(2),
  };
  let drawCalls = 0, tris = 0;
  root.traverse((o) => {
    if (o.isInstancedMesh) {
      drawCalls += 1;
      const g = o.geometry;
      tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * o.count;
      stats.objects = (stats.objects || 0) + o.count;
    } else if (o.isMesh) {
      drawCalls += 1;
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      stats.objects = (stats.objects || 0) + 1;
    } else if (o.isSprite || o.isPoints) drawCalls += 1;
  });
  stats.drawCalls = drawCalls; stats.triangles = Math.round(tris);
  root.userData.qa = { bulbs, glowPoints, starGroup, balls, treeLight, tiers, envAt };

  return { group: root, update, stats };
}