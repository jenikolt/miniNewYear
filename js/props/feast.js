// miniNewYear · js/props/feast.js
// Праздничные блюда на столе: оливье, запечённая курица, пюре, три пачки сока,
// хлебная корзинка, мандарины, соленья, конфеты и открытая бутылка «Советского»
// шампанского с пробкой. Основания блюд — на скатерти/раннере (topY ≈ 0.78).
// Модуль детерминирован; анимация — только у бутылки и искр (state.toastAt/newYear).
// Рисованные этикетки соков и шампанского, плетение и лён — в соседнем feast-labels.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  TAU, PI, makeRng, clamp, lerp, smooth, smoothstep, damp,
  canvasTexture, glowSprite, instanced,
} from '../core/kit.js';
import { TABLE, COLORS } from '../config.js';
import { JUICE, paintJuiceFront, paintJuiceSide, paintWicker, paintLinen, paintChampagneLabel } from './feast-labels.js';

const T = THREE;
const CX = TABLE.cx, CZ = TABLE.cz, TOP = TABLE.topY;
const D = TABLE.dishes;
const ON = TOP + 0.0105;   // блюда на алом раннере
const OFF = TOP + 0.0072;  // блюда на скатерти

// ===========================================================================
// Помощники: трансформация геометрии, слияние, вершинные цвета.
const _m4 = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
function placed(geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  _e.set(rot[0], rot[1], rot[2]); _q.setFromEuler(_e); _p.set(pos[0], pos[1], pos[2]); _s.set(scale[0], scale[1], scale[2]);
  _m4.compose(_p, _q, _s); geo.applyMatrix4(_m4); return geo;
}
function latheGeo(profile, seg = 22) { return new T.LatheGeometry(profile.map((p) => new T.Vector2(p[0], p[1])), seg); }
function sphereGeo(ws = 12, hs = 8) { return new T.SphereGeometry(1, ws, hs); }
function tubeGeo(points, radius, radial = 5, seg = 14, closed = false) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(p[0], p[1], p[2])), closed, 'catmullrom', 0.5);
  return new T.TubeGeometry(curve, seg, radius, radial, closed);
}
// Слияние индексированных геометрий (position/normal/uv[/color]) в одну.
function mergeGeos(geos) {
  let vCount = 0, iCount = 0, hasColor = false;
  for (const g of geos) { vCount += g.attributes.position.count; iCount += g.index ? g.index.count : g.attributes.position.count; if (g.attributes.color) hasColor = true; }
  const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2), col = hasColor ? new Float32Array(vCount * 3) : null;
  const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
  let vo = 0, io = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
    pos.set(p.array, vo * 3); if (n) nor.set(n.array, vo * 3); if (u) uv.set(u.array, vo * 2);
    if (col) { if (c) col.set(c.array, vo * 3); else col.fill(1, vo * 3, (vo + p.count) * 3); }
    if (g.index) { const ia = g.index.array; for (let k = 0; k < ia.length; k += 1) idx[io + k] = ia[k] + vo; io += ia.length; }
    else { for (let k = 0; k < p.count; k += 1) idx[io + k] = vo + k; io += p.count; }
    vo += p.count;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nor, 3));
  out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new T.BufferAttribute(col, 3));
  out.setIndex(new T.BufferAttribute(idx, 1));
  return out;
}
// Закрасить вершины геометрии (sRGB-цвета через THREE.Color) для слитых деталей.
function tintGeo(geo, fn) {
  const p = geo.attributes.position; const arr = new Float32Array(p.count * 3); const c = new T.Color();
  for (let i = 0; i < p.count; i += 1) { fn(c, p.getX(i), p.getY(i), p.getZ(i), i); arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new T.BufferAttribute(arr, 3)); return geo;
}
function mesh(geo, mat, name, cast = false, receive = true) {
  const m = new T.Mesh(geo, mat); m.name = name; m.castShadow = cast; m.receiveShadow = receive; return m;
}
function sub(name) { const g = new T.Group(); g.name = name; return g; }

// ===========================================================================
// Canvas-текстуры: кайма посуды, кожура, кожа курицы, корка, этикетки.
function paintRimCfg(cfg) {
  return function (g, W, H) {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#f2eee3'); bg.addColorStop(0.5, '#fcf9f1'); bg.addColorStop(1, '#e9e3d5');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const y = (v) => (1 - v) * H;
    for (const [a, b] of cfg.gold || []) { g.fillStyle = '#c6a15c'; g.fillRect(0, y(b), W, Math.max(1.2, y(a) - y(b))); }
    const [v0, v1] = cfg.band;
    g.fillStyle = cfg.cobalt || '#35557a'; g.fillRect(0, y(v1), W, y(v0) - y(v1));
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(0, y(v1) + 1.2, W, 1.4);
    const n = cfg.dots || 24, cy = (y(v0) + y(v1)) / 2, hgt = y(v0) - y(v1);
    for (let k = 0; k < n; k += 1) {
      const cx = ((k + 0.5) / n) * W;
      g.save(); g.translate(cx, cy); g.rotate(PI / 4); g.fillStyle = k % 2 ? '#e8c684' : '#d6b168'; const s = Math.min(3.4, hgt * 0.34); g.fillRect(-s, -s, s * 2, s * 2); g.restore();
      g.fillStyle = 'rgba(232,202,134,0.85)'; g.beginPath(); g.arc(cx + W / n / 2, cy, 1.3, 0, TAU); g.fill();
    }
  };
}
function rimTexture(name, cfg, aniso) { return canvasTexture(512, 64, paintRimCfg(cfg), { name, anisotropy: aniso }); }

function paintPeel(g, W, H) {
  const rng = makeRng(551);
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#ffe4ba'); bg.addColorStop(0.5, '#ffd9a2'); bg.addColorStop(1, '#ffe0b2');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 760; i += 1) {
    const x = rng() * W, y = rng() * H;
    g.fillStyle = rng() < 0.55 ? 'rgba(170,92,20,0.40)' : 'rgba(255,250,235,0.55)';
    g.beginPath(); g.arc(x, y, 0.6 + rng() * 1.3, 0, TAU); g.fill();
  }
  for (let i = 0; i < 64; i += 1) { g.fillStyle = 'rgba(178,96,22,0.46)'; g.beginPath(); g.ellipse(rng() * W, rng() * H, 1.4 + rng() * 1.3, 1.0 + rng() * 0.9, rng() * 3, 0, TAU); g.fill(); }
}
function paintGherkin(g, W, H) {
  const rng = makeRng(661);
  g.fillStyle = '#dbe4b6'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i += 1) {
    const x = rng() * W, y = rng() * H, r = 2 + rng() * 3.2;
    g.fillStyle = rng() < 0.5 ? 'rgba(70,92,36,0.55)' : 'rgba(255,252,232,0.6)';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  for (let i = 0; i < 16; i += 1) { g.strokeStyle = 'rgba(60,82,30,0.30)'; g.lineWidth = 1; g.beginPath(); g.moveTo(rng() * W, rng() * H); g.lineTo(rng() * W, rng() * H); g.stroke(); }
}
function paintWrapper(g, W, H) {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  for (let k = -H; k < W + H; k += 14) {
    g.fillStyle = 'rgba(120,90,40,0.20)'; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 6, 0); g.lineTo(k + 6 + H, H); g.lineTo(k + H, H); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(k + 7, 0); g.lineTo(k + 9, 0); g.lineTo(k + 9 + H, H); g.lineTo(k + 7 + H, H); g.closePath(); g.fill();
  }
  for (let i = 0; i < 260; i += 1) { g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect((i * 37) % W, (i * 53) % H, 1, 1); }
}
function paintChickenSkin(g, W, H) {
  const rng = makeRng(778);
  g.fillStyle = '#e8b36b'; g.fillRect(0, 0, W, H);
  // румяные пятна и подпалины
  for (let i = 0; i < 46; i += 1) {
    const x = rng() * W, y = rng() * H, r = 10 + rng() * 34;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = rng() < 0.55;
    rg.addColorStop(0, dark ? 'rgba(126,62,18,0.55)' : 'rgba(255,206,130,0.5)');
    rg.addColorStop(0.55, dark ? 'rgba(160,86,30,0.28)' : 'rgba(246,190,112,0.22)');
    rg.addColorStop(1, 'rgba(232,179,107,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // золотистый глянец
  for (let i = 0; i < 26; i += 1) {
    const x = rng() * W, y = rng() * H, r = 6 + rng() * 16;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(255,228,172,0.55)'); rg.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // перчинки и поджаренные точки
  for (let i = 0; i < 420; i += 1) { g.fillStyle = rng() < 0.6 ? 'rgba(92,44,12,0.5)' : 'rgba(255,226,170,0.55)'; g.beginPath(); g.arc(rng() * W, rng() * H, 0.5 + rng() * 1.3, 0, TAU); g.fill(); }
  // лёгкие горизонтальные волокна
  for (let i = 0; i < 40; i += 1) { g.strokeStyle = 'rgba(120,62,20,0.13)'; g.lineWidth = 1 + rng() * 1.5; const y = rng() * H; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + 8, W * 0.6, y - 8, W, y + 3); g.stroke(); }
}
function paintCrust(g, W, H) {
  const rng = makeRng(881);
  g.fillStyle = '#cf9348'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 38; i += 1) { const x = rng() * W, y = rng() * H, r = 14 + rng() * 36; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, rng() < 0.6 ? 'rgba(150,86,30,0.5)' : 'rgba(248,206,140,0.5)'); rg.addColorStop(1, 'rgba(205,145,72,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }
  // мучная пудра
  for (let i = 0; i < 18; i += 1) { const x = rng() * W, y = rng() * H, r = 8 + rng() * 18; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(250,236,208,0.48)'); rg.addColorStop(1, 'rgba(250,236,208,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 160; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(92,48,16,0.5)' : 'rgba(255,224,170,0.5)'; g.beginPath(); g.arc(rng() * W, rng() * H, 0.6 + rng() * 1.4, 0, TAU); g.fill(); }
}
function paintCrumb(g, W, H) {
  const rng = makeRng(991);
  g.fillStyle = '#f1e1b9'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i += 1) {
    const x = rng() * W, y = rng() * H, rx = 1.5 + rng() * 5.5, ry = 1.2 + rng() * 4;
    g.fillStyle = 'rgba(196,166,110,0.85)'; g.beginPath(); g.ellipse(x, y, rx, ry, rng() * 3, 0, TAU); g.fill();
    g.fillStyle = 'rgba(118,86,44,0.5)'; g.beginPath(); g.ellipse(x + rx * 0.25, y + ry * 0.3, rx * 0.55, ry * 0.5, rng() * 3, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,248,225,0.6)'; g.beginPath(); g.ellipse(x - rx * 0.6, y - ry * 0.5, rx * 0.5, ry * 0.4, 0, 0, TAU); g.fill();
  }
  for (let i = 0; i < 300; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(180,146,88,0.35)' : 'rgba(255,248,228,0.5)'; g.fillRect(rng() * W, rng() * H, 1 + rng() * 2, 1); }
}


// ===========================================================================
// Общие материалы и большая сервировочная ложка (нужна оливье и пюре).
function buildMats() {
  const std = (p) => new T.MeshStandardMaterial(p);
  return {
    steel: std({ color: 0xd8dbd5, metalness: 0.62, roughness: 0.26, envMapIntensity: 1.2 }),
    gold: std({ color: 0xe2b75e, metalness: 0.72, roughness: 0.26, envMapIntensity: 1.2 }),
    garlic: std({ color: 0xf0e2c0, roughness: 0.52, metalness: 0 }),
    herb: std({ color: 0x3f6b3a, roughness: 0.82, metalness: 0 }),
  };
}
function makeServingSpoonGeo() {
  return mergeGeos([
    placed(new T.CapsuleGeometry(0.0075, 0.165, 3, 7), [0, 0, -0.030], [PI / 2, 0, 0], [1, 1, 0.60]),
    placed(new T.BoxGeometry(0.011, 0.005, 0.050), [0, 0, 0.070]),
    placed(new T.SphereGeometry(1, 12, 7), [0, 0.001, 0.135], [0, 0, 0], [0.030, 0.010, 0.044]),
  ]);
}
// Взвешенный выбор цвета из палитры [[hex, вес], ...].
function weightedPick(rng, list) {
  let total = 0; for (const e of list) total += e[1];
  let x = rng() * total;
  for (const e of list) { x -= e[1]; if (x <= 0) return e[0]; }
  return list[0][0];
}

// ===========================================================================
// 1. ОЛИВЬЕ: фарфоровая миска с кобальтовой каймой, горка кубиков, горошек, майонез, укроп, ложка.
function buildOlivier(group, mats, aniso) {
  const g = sub('dish-olivier'); group.add(g);
  g.position.set(D.olivier[0], ON, D.olivier[1]);
  const BOWL = [
    [0.000, 0.0000], [0.068, 0.0000], [0.086, 0.0040], [0.104, 0.0140], [0.150, 0.0450], [0.190, 0.0820],
    [0.212, 0.1140], [0.222, 0.1340], [0.226, 0.1400], [0.217, 0.1410], [0.205, 0.1280], [0.182, 0.0940],
    [0.145, 0.0600], [0.100, 0.0340], [0.060, 0.0250], [0.000, 0.0230],
  ];
  const bowlTex = rimTexture('olivier-bowl-rim', { band: [0.408, 0.492], gold: [[0.378, 0.392], [0.502, 0.516], [0.565, 0.585]], dots: 24 }, aniso);
  const bowlMat = new T.MeshStandardMaterial({ map: bowlTex, roughness: 0.2, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.8 });
  g.add(mesh(latheGeo(BOWL, 30), bowlMat, 'olivier-bowl', true, true));

  const rng = makeRng(3101);
  const domeY = (r) => 0.130 + 0.110 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, r / 0.205), 2)));
  // кубики салата: картофель, морковь, колбаса, курица, огурец, яйцо, лук
  const PALETTE = [
    [0xe9d38c, 22], [0xf2e3aa, 14], [0xdfc69c, 9], [0xe07a2c, 15], [0xcf6a24, 8], [0xc26a60, 13], [0xb45752, 8],
    [0xf3ecd8, 7], [0xf2c53d, 6], [0x7f9f44, 9], [0x5f8035, 7], [0xe8b98a, 5], [0xd9c9a2, 5], [0xf6f0e2, 6],
  ];
  const cubes = [];
  for (let i = 0; i < 196; i += 1) {
    const r = 0.190 * Math.sqrt(rng()), a = rng() * TAU;
    const size = 0.016 + rng() * 0.013;
    cubes.push({
      pos: [Math.cos(a) * r, domeY(r) - 0.015 - rng() * 0.022, Math.sin(a) * r],
      rot: [rng() * TAU, rng() * TAU, rng() * TAU],
      scale: [size, size * (0.72 + rng() * 0.42), size * (0.82 + rng() * 0.30)],
      color: weightedPick(rng, PALETTE),
    });
  }
  for (let i = 0; i < 26; i += 1) { // заполняем кольцо у стенки миски под краем горки
    const a = (i / 26) * TAU + rng() * 0.3, r = 0.162 + 0.032 * rng(), s = 0.018 + rng() * 0.009;
    cubes.push({ pos: [Math.cos(a) * r, 0.118 + 0.034 * rng(), Math.sin(a) * r], rot: [rng() * TAU, rng() * TAU, rng() * TAU], scale: [s, s * 0.85, s], color: weightedPick(rng, PALETTE) });
  }
  const cubeMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0 });
  g.add(instanced(new T.BoxGeometry(1, 1, 1), cubeMat, cubes, { name: 'olivier-cubes', cast: true }));
  // зелёный горошек
  const peas = [];
  const peaCols = [0x7db04b, 0x8cbd58, 0x6f9f3f, 0x94c25e];
  for (let i = 0; i < 64; i += 1) {
    const r = 0.060 + 0.132 * Math.sqrt(rng()), a = rng() * TAU, s = 0.0072 + rng() * 0.0032;
    peas.push({ pos: [Math.cos(a) * r, domeY(r) + 0.003 + rng() * 0.010, Math.sin(a) * r], rot: [rng() * 3, rng() * 3, rng() * 3], scale: [s, s * 0.92, s], color: peaCols[Math.floor(rng() * 4) % 4] });
  }
  const peaMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0, envMapIntensity: 0.6 });
  g.add(instanced(new T.IcosahedronGeometry(1, 0), peaMat, peas, { name: 'olivier-peas' }));
  // майонез: несколько глянцевых клякс и потёков на вершине
  const mayoPos = [[-0.060, 0.030, 0.052, 0.034], [-0.022, 0.014, 0.058, 0.040], [0.022, 0.004, 0.060, 0.042], [0.064, 0.016, 0.048, 0.034], [0.010, -0.030, 0.056, 0.038], [-0.034, -0.032, 0.046, 0.034], [0.070, -0.018, 0.036, 0.028], [-0.004, 0.046, 0.032, 0.024]];
  const mayoItems = mayoPos.map((p, i) => {
    const r = Math.hypot(p[0], p[1]);
    return { pos: [p[0], domeY(r) + 0.004 + (i % 3) * 0.004, p[1]], rot: [0, i * 0.9, 0.12 * Math.sin(i * 2.1)], scale: [p[2], p[3] * 0.46, p[2] * 0.78], color: i % 2 ? 0xfff8e8 : 0xfbf0d8 };
  });
  const mayoMat = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.28, sheen: 0.4, sheenColor: new T.Color(0xfff4d8), envMapIntensity: 0.8 });
  g.add(instanced(sphereGeo(10, 6), mayoMat, mayoItems, { name: 'olivier-mayonnaise' }));
  // укроп: мелкие «иголочки»-листочки
  const dill = [];
  const dillCols = [0x4a7a37, 0x5d8a41, 0x3f6a30, 0x6a9648];
  for (let i = 0; i < 42; i += 1) {
    const r = 0.030 + 0.150 * Math.sqrt(rng()), a = rng() * TAU;
    dill.push({ pos: [Math.cos(a) * r, domeY(r) + 0.010 + rng() * 0.012, Math.sin(a) * r], rot: [rng() * 3, rng() * 3, rng() * 3], scale: [0.0034, 0.0022, 0.012 + rng() * 0.006], color: dillCols[Math.floor(rng() * 4) % 4] });
  }
  g.add(instanced(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }), dill, { name: 'olivier-dill' }));
  // ложка воткнута в горку
  const spoon = mesh(mats.servingSpoonGeo || (mats.servingSpoonGeo = makeServingSpoonGeo()), mats.steel, 'olivier-spoon', true, true);
  spoon.position.set(0.078, 0.196, 0.038); spoon.rotation.set(1.02, 0.62, -0.30); g.add(spoon);
}

// ===========================================================================
// 2. КУРИЦА: овальное блюдо с ручками, запечённая тушка (инстансы-эллипсоиды
//    с румяной кожей), косточки, розмарин, чеснок и лимон.
const CHICKEN_HI = [
  { pos: [0.000, 0.086, 0.000], rot: [0, 0, 0.03], scale: [0.156, 0.086, 0.109], color: 0xffffff },
  { pos: [-0.038, 0.108, 0.043], rot: [0.16, 0.10, 0.04], scale: [0.100, 0.070, 0.060], color: 0xfff0d6 },
  { pos: [-0.038, 0.108, -0.043], rot: [-0.16, -0.10, 0.04], scale: [0.100, 0.070, 0.060], color: 0xfff0d6 },
  { pos: [0.094, 0.098, 0.000], rot: [0, 0, -0.10], scale: [0.086, 0.072, 0.090], color: 0xf3d9b4 },
  { pos: [-0.148, 0.070, 0.000], rot: [0, 0.2, 0.30], scale: [0.052, 0.046, 0.050], color: 0xefcfa2 },
  { pos: [0.088, 0.088, 0.069], rot: [0.20, -0.18, -0.30], scale: [0.072, 0.057, 0.054], color: 0xf7d7a8 },
  { pos: [0.088, 0.088, -0.069], rot: [-0.20, 0.18, -0.30], scale: [0.072, 0.057, 0.054], color: 0xf7d7a8 },
];
const CHICKEN_LO = [
  { pos: [0.158, 0.074, 0.089], rot: [0, -0.50, 0.04], scale: [0.072, 0.034, 0.034], color: 0xf1cc95 },
  { pos: [0.158, 0.074, -0.089], rot: [0, 0.50, 0.04], scale: [0.072, 0.034, 0.034], color: 0xf1cc95 },
  { pos: [-0.030, 0.112, 0.103], rot: [0.32, -0.22, -0.10], scale: [0.088, 0.030, 0.034], color: 0xd9b27c },
  { pos: [-0.030, 0.112, -0.103], rot: [-0.32, 0.22, -0.10], scale: [0.088, 0.030, 0.034], color: 0xd9b27c },
  { pos: [-0.092, 0.104, 0.112], rot: [0.30, -0.55, -0.20], scale: [0.046, 0.022, 0.026], color: 0xc99a60 },
  { pos: [-0.092, 0.104, -0.112], rot: [-0.30, 0.55, -0.20], scale: [0.046, 0.022, 0.026], color: 0xc99a60 },
  { pos: [-0.176, 0.084, 0.004], rot: [0, 0.3, 0.55], scale: [0.040, 0.032, 0.036], color: 0xe6c08c },
  { pos: [-0.044, 0.170, 0.030], rot: [0.10, 0.2, 0.0], scale: [0.050, 0.012, 0.034], color: 0xb9783f },
  { pos: [-0.044, 0.170, -0.030], rot: [-0.10, -0.2, 0.0], scale: [0.050, 0.012, 0.034], color: 0xb9783f },
  { pos: [0.074, 0.138, 0.074], rot: [0.22, 0, -0.25], scale: [0.040, 0.012, 0.030], color: 0xb9783f },
  { pos: [0.074, 0.138, -0.074], rot: [-0.22, 0, -0.25], scale: [0.040, 0.012, 0.030], color: 0xb9783f },
  { pos: [0.020, 0.158, 0.000], rot: [0, 0, -0.2], scale: [0.040, 0.014, 0.030], color: 0xc08850 },
];
function buildChicken(group, mats, aniso) {
  const g = sub('dish-chicken'); group.add(g);
  g.position.set(D.chicken[0], ON, D.chicken[1]);
  // овальное блюдо (латекс по кругу + сжатие по Z) с кобальтовой каймой и золотыми ручками
  const PLATTER = [
    [0.000, 0.020], [0.090, 0.020], [0.165, 0.021], [0.210, 0.024], [0.240, 0.028], [0.258, 0.033], [0.266, 0.031],
    [0.270, 0.024], [0.260, 0.018], [0.235, 0.012], [0.200, 0.006], [0.192, 0.000], [0.184, 0.000], [0.150, 0.004],
    [0.100, 0.010], [0.000, 0.010],
  ];
  const ptex = rimTexture('chicken-platter-rim', { band: [0.245, 0.335], gold: [[0.205, 0.220], [0.348, 0.362], [0.402, 0.417]], dots: 36 }, aniso);
  const pmat = new T.MeshStandardMaterial({ map: ptex, roughness: 0.2, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.8 });
  const platter = mesh(latheGeo(PLATTER, 32), pmat, 'chicken-platter', true, true);
  platter.scale.set(1, 1, 0.72); g.add(platter);
  const handles = mergeGeos([
    placed(new T.TorusGeometry(0.027, 0.0062, 6, 16), [-0.288, 0.026, 0], [PI / 2, 0, 0], [1, 1, 0.85]),
    placed(new T.TorusGeometry(0.027, 0.0062, 6, 16), [0.288, 0.026, 0], [PI / 2, 0, 0], [1, 1, 0.85]),
    placed(new T.SphereGeometry(0.011, 8, 5), [-0.266, 0.027, 0]),
    placed(new T.SphereGeometry(0.011, 8, 5), [0.266, 0.027, 0]),
  ]);
  g.add(mesh(handles, mats.gold, 'chicken-platter-handles', true, true));

  // тушка
  const roast = sub('chicken-roast'); roast.position.set(0.0, 0.022, 0.0); roast.rotation.y = -0.13; g.add(roast);
  const skinTex = canvasTexture(256, 256, paintChickenSkin, { name: 'chicken-skin', anisotropy: aniso });
  const skinMat = new T.MeshPhysicalMaterial({ map: skinTex, roughness: 0.34, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.28, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new T.Color(0xffb060), envMapIntensity: 0.9 });
  roast.add(instanced(sphereGeo(14, 9), skinMat, CHICKEN_HI, { cast: true, name: 'chicken-body' }));
  roast.add(instanced(sphereGeo(10, 7), skinMat, CHICKEN_LO, { cast: true, name: 'chicken-limbs' }));
  // косточки голеней
  const boneMat = new T.MeshStandardMaterial({ color: 0xf1e3c8, roughness: 0.6, metalness: 0 });
  const boneGeo = mergeGeos([
    placed(new T.SphereGeometry(1, 8, 5), [0, 0, 0], [0, 0, 0], [0.027, 0.013, 0.014]),
    placed(new T.SphereGeometry(0.011, 7, 5), [-0.019, 0.004, 0.008]),
    placed(new T.SphereGeometry(0.010, 7, 5), [-0.019, -0.004, -0.008]),
  ]);
  roast.add(instanced(boneGeo, boneMat, [
    { pos: [0.232, 0.080, 0.126], rot: [0.2, -0.55, 0.30] },
    { pos: [0.232, 0.080, -0.126], rot: [-0.2, 0.55, 0.30] },
  ], { name: 'chicken-bones', cast: true }));

  // гарнир на блюде: розмарин, чеснок, лимон
  const rng = makeRng(5207);
  const sprigDefs = [
    [[-0.212, 0.035, 0.150], [-0.178, 0.040, 0.126], [-0.140, 0.042, 0.114], [-0.104, 0.038, 0.118]],
    [[0.212, 0.035, -0.150], [0.178, 0.040, -0.126], [0.140, 0.042, -0.116], [0.104, 0.038, -0.118]],
    [[-0.226, 0.035, -0.100], [-0.192, 0.040, -0.094], [-0.154, 0.042, -0.092], [-0.118, 0.038, -0.100]],
  ];
  const stemParts = [], needleItems = [];
  const dummy = new T.Object3D(), yAxis = new T.Vector3(0, 1, 0);
  const rcol = [0x3d6b3f, 0x2f5634, 0x4c7a48, 0x56864f];
  for (const def of sprigDefs) {
    const curve = new T.CatmullRomCurve3(def.map((p) => new T.Vector3(p[0], p[1], p[2])));
    stemParts.push(new T.TubeGeometry(curve, 10, 0.0024, 4, false));
    for (let k = 0; k < 9; k += 1) {
      const tt = 0.10 + (k / 8) * 0.86, p = curve.getPoint(tt), tan = curve.getTangent(tt).normalize();
      for (let n = 0; n < 5; n += 1) {
        const a = n * (TAU / 5) + k * 0.8 + rng() * 0.6;
        const dir = new T.Vector3(tan.x * 0.45 + Math.cos(a) * 0.80, 0.50 + Math.abs(Math.sin(a)) * 0.55, tan.z * 0.45 + Math.sin(a) * 0.80).normalize();
        dummy.position.copy(p).addScaledVector(dir, 0.014 + rng() * 0.004);
        dummy.quaternion.setFromUnitVectors(yAxis, dir);
        dummy.scale.set(1, 0.8 + rng() * 0.5, 1); dummy.updateMatrix();
        needleItems.push({ matrix: dummy.matrix.clone(), color: rcol[Math.floor(rng() * 4) % 4] });
      }
    }
  }
  g.add(mesh(mergeGeos(stemParts), new T.MeshStandardMaterial({ color: 0x4e3b26, roughness: 0.9, metalness: 0 }), 'rosemary-stems', false, true));
  g.add(instanced(new T.ConeGeometry(0.0024, 0.032, 3, 1, false), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, side: T.DoubleSide }), needleItems, { name: 'rosemary-needles' }));
  // дольки чеснока
  const garlicItems = [[-0.036, 0.037, 0.160, 0.4], [0.048, 0.038, -0.152, -0.3], [-0.132, 0.036, -0.138, 0.9], [0.172, 0.036, 0.062, 0.2]].map((p) => ({ pos: [p[0], p[1], p[2]], rot: [0.2, p[3], 0.3], scale: [0.021, 0.014, 0.013], color: 0xf0e2c0 }));
  g.add(instanced(sphereGeo(9, 6), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 }), garlicItems, { name: 'chicken-garlic', cast: true }));
  // половинка лимона
  const lemonMat = new T.MeshStandardMaterial({ color: 0xf0cc42, roughness: 0.55, metalness: 0, emissive: 0x2a2004, emissiveIntensity: 0.12 });
  const lemon = mesh(sphereGeo(14, 9), lemonMat, 'chicken-lemon', true, true);
  lemon.scale.set(0.034, 0.027, 0.031); lemon.position.set(-0.020, 0.052, 0.158); lemon.rotation.set(0.12, 0.5, -0.22); g.add(lemon);
}

// ===========================================================================
// 3. КАРТОФЕЛЬНОЕ ПЮРЕ: миска с каймой, кремовая горка со спиральными завитками,
//    тающий кусочек масла, зелень, ложка.
function buildMash(group, mats, aniso) {
  const g = sub('dish-mash'); group.add(g);
  g.position.set(D.mash[0], ON, D.mash[1]);
  const BOWL = [
    [0.000, 0.000], [0.050, 0.000], [0.064, 0.004], [0.082, 0.014], [0.112, 0.040], [0.136, 0.066], [0.148, 0.084],
    [0.154, 0.092], [0.150, 0.093], [0.143, 0.086], [0.120, 0.060], [0.086, 0.032], [0.050, 0.021], [0.000, 0.019],
  ];
  const btex = rimTexture('mash-bowl-rim', { band: [0.47, 0.57], gold: [[0.43, 0.445], [0.58, 0.60], [0.67, 0.69]], dots: 24 }, aniso);
  const bmat = new T.MeshStandardMaterial({ map: btex, roughness: 0.2, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.8 });
  g.add(mesh(latheGeo(BOWL, 28), bmat, 'mash-bowl', true, true));
  // горка пюре с «завитками» (смещение вершин лате)
  const SURF = [[0.000, 0.177], [0.012, 0.176], [0.032, 0.172], [0.062, 0.162], [0.096, 0.146], [0.124, 0.126], [0.136, 0.104]];
  const surfY = (r) => { for (let i = 1; i < SURF.length; i += 1) if (r <= SURF[i][0]) { const a = SURF[i - 1], b = SURF[i]; return lerp(a[1], b[1], (r - a[0]) / (b[0] - a[0])); } return SURF[SURF.length - 1][1]; };
  const moundGeo = latheGeo([[0.000, 0.058], [0.070, 0.058], [0.104, 0.068], [0.128, 0.086], [0.136, 0.104], [0.124, 0.126], [0.096, 0.146], [0.062, 0.162], [0.032, 0.172], [0.012, 0.176], [0.000, 0.177]], 36);
  const mp = moundGeo.attributes.position;
  for (let i = 0; i < mp.count; i += 1) {
    let x = mp.getX(i), y = mp.getY(i), z = mp.getZ(i);
    const r = Math.hypot(x, z); const k = smooth(clamp((y - 0.084) / 0.06, 0, 1));
    if (k > 0 && r > 0.001) {
      const ang = Math.atan2(z, x);
      const sc = 1 + k * (0.055 * Math.sin(ang * 5 + y * 62) + 0.030 * Math.sin(ang * 3 - y * 38 + 1.1));
      x *= sc; z *= sc; y += k * 0.004 * Math.sin(ang * 6 + r * 50);
      mp.setXYZ(i, x, y, z);
    }
  }
  moundGeo.computeVertexNormals();
  const creamMat = new T.MeshPhysicalMaterial({ color: 0xf7e9c6, roughness: 0.56, metalness: 0, sheen: 0.45, sheenRoughness: 0.5, sheenColor: new T.Color(0xfff6dc), emissive: 0x2a1e0a, emissiveIntensity: 0.10, envMapIntensity: 0.6 });
  g.add(mesh(moundGeo, creamMat, 'mash-mound', true, true));
  // кондитерские завитки (трубочки крема) поверх горки
  const swirlParts = [];
  for (let k = 0; k < 3; k += 1) {
    const pts = [];
    for (let s = 0; s <= 8; s += 1) {
      const t = s / 8, ang = k * (TAU / 3) + 0.35 + t * 2.15, rr = 0.104 - 0.074 * t;
      pts.push([Math.cos(ang) * rr, surfY(rr) + 0.005 + 0.006 * Math.sin(t * PI), Math.sin(ang) * rr]);
    }
    swirlParts.push(tubeGeo(pts, 0.0092, 6, 14));
  }
  swirlParts.push(placed(new T.TorusGeometry(0.021, 0.0085, 6, 16), [0.004, surfY(0.021) + 0.006, 0.004], [PI / 2, 0, 0]));
  const swirlMat = new T.MeshPhysicalMaterial({ color: 0xfcf2d6, roughness: 0.46, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4, sheen: 0.4, sheenColor: new T.Color(0xfffbe8), envMapIntensity: 0.6 });
  g.add(mesh(mergeGeos(swirlParts), swirlMat, 'mash-swirls', true, true));
  // тающее масло: брусок + лужица
  const butterGeo = mergeGeos([
    placed(new RoundedBoxGeometry(0.044, 0.015, 0.030, 2, 0.0045), [0, 0, 0], [0.0, 0.28, 0.09]),
    placed(new T.SphereGeometry(1, 12, 6), [0.006, -0.008, 0.006], [0, 0.3, 0], [0.041, 0.0042, 0.031]),
  ]);
  const butterMat = new T.MeshPhysicalMaterial({ color: 0xf8d76a, roughness: 0.28, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.25, emissive: 0x3a2a06, emissiveIntensity: 0.18, envMapIntensity: 0.8 });
  const butter = mesh(butterGeo, butterMat, 'mash-butter', true, true);
  butter.position.set(0.006, 0.184, 0.006); g.add(butter);
  // зелень
  const rng = makeRng(6121);
  const herbs = [];
  for (let i = 0; i < 20; i += 1) {
    const r = 0.028 + 0.062 * Math.sqrt(rng()), a = rng() * TAU;
    herbs.push({ pos: [Math.cos(a) * r + 0.004, surfY(r) + 0.012 + rng() * 0.006, Math.sin(a) * r + 0.004], rot: [rng() * 3, rng() * 3, rng() * 3], scale: [0.0036, 0.0022, 0.011 + rng() * 0.005], color: [0x4f7d3b, 0x63904a, 0x3f6b33][Math.floor(rng() * 3) % 3] });
  }
  g.add(instanced(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 }), herbs, { name: 'mash-herbs' }));
  // ложка у края горки
  const spoon = mesh(mats.servingSpoonGeo || (mats.servingSpoonGeo = makeServingSpoonGeo()), mats.steel, 'mash-spoon', true, true);
  spoon.position.set(0.088, 0.212, 0.030); spoon.rotation.set(1.12, -0.48, 0.52); g.add(spoon);
}

// ===========================================================================
// 4. ПАЧКИ СОКА: три тетрапака с крышками, трубочками и этикетками «ЯБЛОКО»,
//    «АПЕЛЬСИН», «ТОМАТ» (этикетки смотрят к зрителю и чуть к центру стола).
const JUICE_SPEC = [
  { kind: 'apple', x: 1.42, z: -0.07, yaw: -0.10 },
  { kind: 'orange', x: 1.54, z: 0.01, yaw: -0.05 },
  { kind: 'tomato', x: 1.62, z: 0.12, yaw: 0.00 },
];
function buildJuice(group, mats, aniso) {
  const g = sub('juice-packs'); group.add(g);
  const bodyGeo = mergeGeos([
    placed(new RoundedBoxGeometry(0.086, 0.182, 0.086, 1, 0.008), [0, 0.095, 0]),
    placed(new RoundedBoxGeometry(0.080, 0.038, 0.058, 1, 0.010), [0, 0.198, 0]),
    placed(new RoundedBoxGeometry(0.088, 0.010, 0.014, 1, 0.003), [0, 0.224, 0]),
  ]);
  const frontGeo = new T.PlaneGeometry(0.083, 0.176);
  const sideGeo = new T.PlaneGeometry(0.062, 0.174); sideGeo.rotateY(PI / 2);
  const transforms = [];
  for (const sp of JUICE_SPEC) {
    const c = JUICE[sp.kind];
    const pg = sub('juice-' + sp.kind); pg.position.set(sp.x, OFF, sp.z); pg.rotation.y = sp.yaw; g.add(pg);
    const bodyMat = new T.MeshStandardMaterial({ color: c.carton, roughness: 0.5, metalness: 0, envMapIntensity: 0.5 });
    pg.add(mesh(bodyGeo, bodyMat, 'juice-carton-' + sp.kind, true, true));
    const ftex = canvasTexture(384, 768, paintJuiceFront(sp.kind), { name: 'juice-front-' + sp.kind, anisotropy: aniso });
    const fl = mesh(frontGeo, new T.MeshStandardMaterial({ map: ftex, roughness: 0.44, metalness: 0, envMapIntensity: 0.45 }), 'juice-label-' + sp.kind, false, true);
    fl.position.set(0, 0.097, 0.0438); pg.add(fl);
    const stex = canvasTexture(192, 520, paintJuiceSide(sp.kind), { name: 'juice-side-' + sp.kind, anisotropy: aniso });
    const sl = mesh(sideGeo, new T.MeshStandardMaterial({ map: stex, roughness: 0.44, metalness: 0, envMapIntensity: 0.45 }), 'juice-side-label-' + sp.kind, false, true);
    sl.position.set(0.0438, 0.097, 0.0); pg.add(sl);
    transforms.push({ pos: [sp.x, OFF, sp.z], rot: [0, sp.yaw, 0] });
  }
  // белые крышки и трубочки — инстансами по всем трём пачкам
  const capGeo = mergeGeos([
    placed(new T.CylinderGeometry(0.0125, 0.0136, 0.012, 14), [0, 0.2245, 0.0195]),
    placed(new T.CylinderGeometry(0.0108, 0.0125, 0.004, 14), [0, 0.2310, 0.0195]),
  ]);
  g.add(instanced(capGeo, new T.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.42, metalness: 0, envMapIntensity: 0.5 }), transforms, { name: 'juice-caps', cast: true }));
  const strawGeo = tubeGeo([[0.008, 0.196, -0.018], [0.008, 0.246, -0.018], [0.009, 0.283, -0.016], [0.020, 0.300, 0.000], [0.040, 0.302, 0.024], [0.058, 0.294, 0.044]], 0.0034, 6, 18);
  g.add(instanced(strawGeo, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, envMapIntensity: 0.4 }), transforms.map((tr, i) => ({ ...tr, color: i === 1 ? 0xfbf2e2 : 0xf0e8d8 })), { name: 'juice-straws' }));
}

// ===========================================================================
// 5. ХЛЕБ: плетёная корзинка, льняная салфетка, румяный каравай с надрезами и ломти.
function buildBread(group, mats, aniso) {
  const g = sub('bread-basket'); group.add(g);
  g.position.set(D.bread[0], OFF, D.bread[1]);
  const wickerTex = canvasTexture(256, 128, paintWicker, { name: 'bread-wicker', anisotropy: aniso });
  const wickerMat = new T.MeshStandardMaterial({ map: wickerTex, roughness: 0.82, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.4 });
  const basketGeo = latheGeo([[0.000, 0.004], [0.085, 0.002], [0.104, 0.004], [0.128, 0.014], [0.152, 0.036], [0.168, 0.066], [0.176, 0.092], [0.180, 0.104], [0.174, 0.108], [0.166, 0.104], [0.158, 0.086], [0.146, 0.058], [0.120, 0.026], [0.090, 0.012], [0.000, 0.010]], 30);
  const basket = mesh(basketGeo, wickerMat, 'bread-basket-wicker', true, true); basket.scale.set(1, 1, 0.72); g.add(basket);
  // плетёный ободок корзинки
  const rimGeo = new T.TorusGeometry(0.178, 0.0095, 6, 30); rimGeo.rotateX(PI / 2); placed(rimGeo, [0, 0.105, 0], [0, 0, 0], [1, 1, 0.72]);
  g.add(mesh(rimGeo, new T.MeshStandardMaterial({ color: 0xc59a5e, roughness: 0.8, metalness: 0, envMapIntensity: 0.4 }), 'bread-basket-rim', true, true));

  // льняная салфетка: полярная сетка, края свисают волнами
  const rings = 9, sec = 32, pos = [], uv = [], idx = [];
  for (let r = 0; r <= rings; r += 1) {
    const tr = r / rings;
    for (let s = 0; s <= sec; s += 1) {
      const a = (s / sec) * TAU;
      const rr = tr <= 0.78 ? (tr / 0.78) : 1.0 + ((tr - 0.78) / 0.22) * 0.26;
      const edge = smooth(clamp((rr - 0.88) / 0.36, 0, 1));
      const wave = 1 + edge * (0.062 * Math.sin(a * 6 + 0.6) + 0.024 * Math.sin(a * 11 + 1.2));
      const x = Math.cos(a) * 0.172 * rr * wave, z = Math.sin(a) * 0.120 * rr * wave;
      const y = rr <= 1.0 ? 0.074 + 0.046 * smooth(rr) + 0.003 * Math.sin(a * 3 + rr * 5)
        : 0.120 - 0.060 * smooth((rr - 1.0) / 0.26) + 0.008 * Math.sin(a * 6 + 0.6) * edge;
      pos.push(x, y, z); uv.push((s / sec) * 2.5, (r / rings) * 2.5);
    }
  }
  for (let r = 0; r < rings; r += 1) for (let s = 0; s < sec; s += 1) { const a = r * (sec + 1) + s, b = a + 1, c = a + sec + 1, d2 = c + 1; idx.push(a, b, c, b, d2, c); }
  const clothGeo = new T.BufferGeometry(); clothGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); clothGeo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); clothGeo.setIndex(idx); clothGeo.computeVertexNormals();
  const linenTex = canvasTexture(128, 128, paintLinen, { name: 'bread-linen', anisotropy: aniso });
  const cloth = mesh(clothGeo, new T.MeshStandardMaterial({ map: linenTex, roughness: 0.95, metalness: 0, side: T.DoubleSide }), 'bread-linen-cloth', false, true); g.add(cloth);

  // каравай: подрумяненная половина с надрезами
  const crustTex = canvasTexture(256, 128, paintCrust, { name: 'bread-crust', anisotropy: aniso });
  const crustMat = new T.MeshStandardMaterial({ map: crustTex, roughness: 0.46, metalness: 0, envMapIntensity: 0.65 });
  const loafGeo = new T.SphereGeometry(1, 24, 13, 0, TAU, 0, Math.PI * 0.58);
  loafGeo.scale(0.114, 0.082, 0.104);
  const loaf = mesh(loafGeo, crustMat, 'bread-loaf', true, true); loaf.position.set(0.0, 0.096, -0.018); g.add(loaf);
  const scoreParts = [];
  for (const k of [-1, 0, 1]) {
    const pts = [];
    for (let s = 0; s <= 6; s += 1) {
      const t = s / 6, x = lerp(-0.074, 0.074, t), zz = -0.018 + k * 0.046 + 0.010 * Math.sin(t * PI);
      const rn = Math.sqrt(Math.pow(x / 0.114, 2) + Math.pow((zz + 0.018) / 0.104, 2));
      pts.push([x, 0.096 + 0.082 * Math.sqrt(Math.max(0.03, 1 - rn * rn)) + 0.0022, zz]);
    }
    scoreParts.push(tubeGeo(pts, 0.0046, 5, 10));
  }
  g.add(mesh(mergeGeos(scoreParts), new T.MeshStandardMaterial({ color: 0xf1d29c, roughness: 0.48, metalness: 0, envMapIntensity: 0.5 }), 'bread-scores', false, true));

  // ломти: румяная корочка-кольцо и ноздреватый мякиш (два слитых меша)
  const crumbTex = canvasTexture(128, 128, paintCrumb, { name: 'bread-crumb', anisotropy: aniso });
  const crumbBase = new T.CylinderGeometry(0.062, 0.062, 0.011, 20); crumbBase.scale(1, 1, 0.84);
  const crustBase = new T.TorusGeometry(0.0625, 0.0078, 5, 20); crustBase.rotateX(PI / 2); crustBase.scale(1, 1, 0.84);
  const slices = [
    { pos: [-0.056, 0.145, 0.078], rot: [1.03, 0.24, -0.10] }, { pos: [-0.020, 0.150, 0.088], rot: [1.10, 0.06, 0.04] },
    { pos: [0.018, 0.148, 0.080], rot: [1.06, -0.08, 0.12] }, { pos: [0.054, 0.140, 0.064], rot: [0.98, -0.26, 0.18] },
  ];
  const crumbParts = slices.map((s) => placed(crumbBase.clone(), s.pos, s.rot));
  const crustParts = slices.map((s) => placed(crustBase.clone(), s.pos, s.rot));
  g.add(mesh(mergeGeos(crumbParts), new T.MeshStandardMaterial({ map: crumbTex, roughness: 0.82, metalness: 0 }), 'bread-slices-crumb', false, true));
  g.add(mesh(mergeGeos(crustParts), new T.MeshStandardMaterial({ color: 0xb1702f, roughness: 0.5, metalness: 0, envMapIntensity: 0.5 }), 'bread-slices-crust', false, true));
}

// ===========================================================================
// 6. МАНДАРИНЫ: блюдце с каймой, горка ароматных плодов с фактурной кожурой,
//    звёздочки-чашелистики, листья и веточка.
function buildTangerines(group, mats, aniso) {
  const g = sub('tangerines'); group.add(g);
  g.position.set(D.tangerines[0], OFF, D.tangerines[1]);
  const PLATE = [[0.000, 0.010], [0.050, 0.010], [0.085, 0.012], [0.105, 0.016], [0.118, 0.020], [0.125, 0.021], [0.128, 0.024], [0.130, 0.020], [0.124, 0.014], [0.105, 0.009], [0.085, 0.005], [0.076, 0.001], [0.073, 0.000], [0.068, 0.000], [0.064, 0.004], [0.000, 0.005]];
  const ptex = rimTexture('tangerine-plate-rim', { band: [0.272, 0.362], gold: [[0.235, 0.25], [0.375, 0.39], [0.425, 0.44]], dots: 22 }, aniso);
  const pmat = new T.MeshStandardMaterial({ map: ptex, roughness: 0.2, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.8 });
  const plate = mesh(latheGeo(PLATE, 26), pmat, 'tangerine-plate', true, true); plate.scale.set(1, 1, 0.96); g.add(plate);

  const peelTex = canvasTexture(128, 128, paintPeel, { name: 'tangerine-peel', anisotropy: aniso });
  const peelMat = new T.MeshStandardMaterial({ map: peelTex, roughness: 0.52, metalness: 0, envMapIntensity: 0.45 });
  const MAND = [
    { pos: [-0.048, 0.049, 0.020], sy: 0.0365, rot: [0.1, 0.4, 0.18], color: 0xf6a233 },
    { pos: [0.048, 0.049, 0.020], sy: 0.0365, rot: [-0.12, 1.9, -0.22], color: 0xf09024 },
    { pos: [0.000, 0.049, -0.048], sy: 0.0365, rot: [0.16, 3.1, 0.08], color: 0xf8ae45 },
    { pos: [-0.020, 0.112, -0.006], sy: 0.0360, rot: [0.25, 2.4, 0.42], color: 0xea8a22 },
    { pos: [0.046, 0.109, -0.016], sy: 0.0345, rot: [-0.2, 4.2, -0.38], color: 0xf59a2e },
    { pos: [0.152, 0.041, 0.040], sy: 0.0380, rot: [0.3, 0.9, 0.62], color: 0xf29428 },
  ];
  const mitems = MAND.map((m) => ({ pos: m.pos, rot: m.rot, scale: [0.043, m.sy, 0.042], color: m.color }));
  g.add(instanced(sphereGeo(16, 10), peelMat, mitems, { name: 'tangerines-fruit', cast: true }));
  // звёздочки-чашелистики на макушках
  const calyxItems = MAND.slice(0, 5).map((m, i) => ({ pos: [m.pos[0] + 0.004 * Math.sin(i * 2.1), m.pos[1] + m.sy * 0.94, m.pos[2] + 0.004 * Math.cos(i * 1.7)], rot: [m.rot[0] * 0.6, i * 1.3, m.rot[2] * 0.6] }));
  g.add(instanced(new T.ConeGeometry(0.0115, 0.0075, 5, 1, false), new T.MeshStandardMaterial({ color: 0x5d6b2c, roughness: 0.8, metalness: 0 }), calyxItems, { name: 'tangerines-calyx' }));
  // листья и веточка
  const leafItems = [
    { pos: [0.012, 0.148, -0.030], rot: [-0.35, 0.45, 0.55], scale: [0.031, 0.0048, 0.013], color: 0x3f6a35 },
    { pos: [-0.044, 0.132, 0.024], rot: [0.25, -0.55, -0.38], scale: [0.029, 0.0046, 0.012], color: 0x4f7a3d },
    { pos: [0.064, 0.112, 0.008], rot: [0.15, 0.95, 0.28], scale: [0.028, 0.0044, 0.012], color: 0x456f39 },
    { pos: [0.034, 0.104, -0.060], rot: [-0.42, 2.2, -0.5], scale: [0.026, 0.0042, 0.011], color: 0x3b6332 },
    { pos: [-0.014, 0.106, 0.060], rot: [0.42, 0.2, 0.22], scale: [0.025, 0.0042, 0.011], color: 0x4f7a3d },
  ];
  g.add(instanced(sphereGeo(8, 5), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, envMapIntensity: 0.5 }), leafItems, { name: 'tangerines-leaves' }));
  const twig = mesh(tubeGeo([[-0.028, 0.100, -0.030], [-0.008, 0.128, -0.012], [0.020, 0.146, -0.012], [0.046, 0.150, 0.002]], 0.0030, 4, 10), new T.MeshStandardMaterial({ color: 0x5b4327, roughness: 0.9, metalness: 0 }), 'tangerines-twig', false, true); g.add(twig);
}

// ===========================================================================
// 7. СОЛЕНЬЯ: миска с каймой, корнишоны, маринованные грибочки, чеснок и укроп.
function buildPickles(group, mats, aniso) {
  const g = sub('pickles-bowl'); group.add(g);
  g.position.set(D.pickles[0], OFF, D.pickles[1]);
  const BOWL = [[0.000, 0.000], [0.048, 0.000], [0.060, 0.004], [0.080, 0.016], [0.098, 0.038], [0.105, 0.058], [0.108, 0.066], [0.102, 0.066], [0.096, 0.056], [0.082, 0.036], [0.060, 0.020], [0.040, 0.014], [0.000, 0.012]];
  const btex = rimTexture('pickles-bowl-rim', { band: [0.43, 0.58], gold: [[0.39, 0.405], [0.60, 0.62], [0.66, 0.675]], dots: 20 }, aniso);
  const bmat = new T.MeshStandardMaterial({ map: btex, roughness: 0.2, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.8 });
  g.add(mesh(latheGeo(BOWL, 26), bmat, 'pickles-bowl-ceramic', true, true));
  const brine = mesh(new T.CylinderGeometry(0.088, 0.074, 0.012, 22), new T.MeshPhysicalMaterial({ color: 0x8a7a3c, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.74, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 0.9 }), 'pickles-brine', false, false);
  brine.position.y = 0.050; brine.renderOrder = 2; g.add(brine);
  // корнишоны (эллипсоиды с пупырчатой кожурой)
  const gherTex = canvasTexture(64, 64, paintGherkin, { name: 'gherkin-peel' });
  const gherMat = new T.MeshPhysicalMaterial({ map: gherTex, roughness: 0.4, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.6 });
  const gherGeo = sphereGeo(12, 8); gherGeo.scale(0.0155, 0.0155, 0.046);
  const GH = [
    { pos: [-0.028, 0.086, 0.020], rot: [0.35, 0.60, 0.20], scale: [1.05, 1.0, 0.95], color: 0x5d7f33 },
    { pos: [0.030, 0.088, 0.002], rot: [0.50, -0.70, -0.25], scale: [1.0, 0.95, 0.95], color: 0x4c6f2a },
    { pos: [0.004, 0.104, -0.014], rot: [0.15, -0.25, 0.75], scale: [0.95, 0.95, 0.90], color: 0x6b8a37 },
    { pos: [-0.042, 0.082, -0.030], rot: [0.85, 0.25, 0.55], scale: [0.95, 0.95, 0.90], color: 0x55772e },
    { pos: [0.046, 0.080, -0.022], rot: [0.65, 1.05, -0.35], scale: [0.95, 0.95, 0.88], color: 0x5d7f33 },
    { pos: [-0.006, 0.090, 0.046], rot: [0.95, 0.35, 0.10], scale: [0.95, 0.92, 0.88], color: 0x4c6f2a },
    { pos: [0.022, 0.094, 0.040], rot: [0.25, -0.95, 0.65], scale: [0.90, 0.90, 0.86], color: 0x6b8a37 },
  ];
  g.add(instanced(gherGeo, gherMat, GH, { name: 'pickles-gherkins', cast: true }));
  // маринованные грибочки: шляпка + ножка (вершинные цвета, один инстанс-меш)
  const cap = tintGeo(sphereGeo(8, 5), (c) => c.setHex(0xa97e4d)); cap.scale(0.024, 0.016, 0.024); cap.translate(0, 0.012, 0);
  const stem = tintGeo(new T.CylinderGeometry(0.0078, 0.0100, 0.030, 8), (c) => c.setHex(0xe9d8b4)); stem.translate(0, -0.010, 0);
  const mushGeo = mergeGeos([cap, stem]);
  const mushMat = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.38, metalness: 0, envMapIntensity: 0.6 });
  const MUSH = [
    { pos: [-0.030, 0.100, -0.018], rot: [0.9, 0.4, 0.5], scale: 1.0 }, { pos: [0.040, 0.094, 0.020], rot: [1.2, -0.6, -0.3], scale: 0.95 },
    { pos: [-0.050, 0.092, 0.030], rot: [0.6, 1.1, 0.8], scale: 0.92 }, { pos: [0.014, 0.090, -0.052], rot: [1.4, 0.2, -0.6], scale: 0.98 },
  ];
  g.add(instanced(mushGeo, mushMat, MUSH, { name: 'pickles-mushrooms', cast: true }));
  // дольки чеснока
  const garlicItems = [[-0.012, 0.116, 0.006], [0.058, 0.088, -0.012], [-0.064, 0.086, -0.008], [0.006, 0.086, 0.058], [-0.030, 0.094, 0.050]].map((p, i) => ({ pos: p, rot: [i * 0.7, i * 1.1, i * 0.5], scale: [0.016, 0.011, 0.012], color: i % 2 ? 0xf2e8ce : 0xeadcbb }));
  g.add(instanced(sphereGeo(8, 6), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0, envMapIntensity: 0.5 }), garlicItems, { name: 'pickles-garlic' }));
  // укроп: стебельки-зонтики и «иголочки»
  const dillStems = mergeGeos([
    tubeGeo([[0.010, 0.082, 0.000], [0.000, 0.112, -0.010], [-0.018, 0.136, -0.026], [-0.040, 0.148, -0.052]], 0.0022, 4, 8),
    tubeGeo([[0.020, 0.082, 0.010], [0.036, 0.110, 0.020], [0.060, 0.128, 0.026], [0.082, 0.132, 0.038]], 0.0022, 4, 8),
    tubeGeo([[-0.010, 0.084, 0.010], [-0.026, 0.112, 0.030], [-0.052, 0.122, 0.044], [-0.078, 0.120, 0.052]], 0.0022, 4, 8),
  ]);
  g.add(mesh(dillStems, new T.MeshStandardMaterial({ color: 0x5a7a3a, roughness: 0.85, metalness: 0 }), 'pickles-dill-stems', false, true));
  const rng = makeRng(7717);
  const needles = [];
  for (let i = 0; i < 30; i += 1) {
    const a = rng() * TAU, r = 0.020 + 0.078 * Math.sqrt(rng());
    needles.push({ pos: [Math.cos(a) * r, 0.104 + rng() * 0.030, Math.sin(a) * r], rot: [rng() * 3, rng() * 3, rng() * 3], scale: [0.0030, 0.0020, 0.011 + rng() * 0.006], color: [0x3f6a35, 0x4f7a3d, 0x5d8a45][Math.floor(rng() * 3) % 3] });
  }
  g.add(instanced(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 }), needles, { name: 'pickles-dill-needles' }));
}

// ===========================================================================
// 8. КОНФЕТЫ: вазочка-блюдце с каймой, горка конфет в фантиках с «хвостиками»
//    и пара шоколадных трюфелей.
function buildSweets(group, mats, aniso) {
  const g = sub('sweets-dish'); group.add(g);
  g.position.set(D.sweets[0], OFF, D.sweets[1]);
  const DISH = [[0.000, 0.000], [0.034, 0.000], [0.040, 0.004], [0.030, 0.010], [0.020, 0.018], [0.022, 0.026], [0.048, 0.032], [0.078, 0.046], [0.092, 0.062], [0.096, 0.070], [0.092, 0.073], [0.084, 0.066], [0.070, 0.048], [0.044, 0.036], [0.000, 0.032]];
  const dtex = rimTexture('sweets-dish-rim', { band: [0.46, 0.63], gold: [[0.42, 0.44], [0.65, 0.67], [0.70, 0.72]], dots: 20 }, aniso);
  const dmat = new T.MeshStandardMaterial({ map: dtex, roughness: 0.2, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.8 });
  g.add(mesh(latheGeo(DISH, 26), dmat, 'sweets-dish-ceramic', true, true));
  // конфета: эллипсоид-серединка + два «хвостика»-раструба
  const body = sphereGeo(10, 7); body.scale(0.030, 0.021, 0.021);
  const tailL = new T.ConeGeometry(0.021, 0.034, 8, 1, true); tailL.scale(1, 1, 0.55); placed(tailL, [-0.054, 0, 0], [0, 0, -PI / 2]);
  const tailR = new T.ConeGeometry(0.021, 0.034, 8, 1, true); tailR.scale(1, 1, 0.55); placed(tailR, [0.054, 0, 0], [0, 0, PI / 2]);
  const candyGeo = mergeGeos([body, tailL, tailR]);
  const wrapTex = canvasTexture(64, 64, paintWrapper, { name: 'candy-wrapper' });
  const candyMat = new T.MeshStandardMaterial({ map: wrapTex, color: 0xffffff, roughness: 0.3, metalness: 0.28, envMapIntensity: 1.0, side: T.DoubleSide });
  const CANDY = [
    { pos: [-0.036, 0.073, 0.026], rot: [0.30, 1.10, 0.25], color: 0xc0392b }, { pos: [0.012, 0.076, 0.034], rot: [-0.25, 0.50, -0.20], color: 0xd9a441 },
    { pos: [0.050, 0.074, 0.006], rot: [0.35, -0.70, 0.40], color: 0x2f6a4b }, { pos: [-0.012, 0.074, -0.032], rot: [-0.30, 2.10, 0.15], color: 0x3f6a9a },
    { pos: [-0.054, 0.070, -0.012], rot: [0.20, 0.20, -0.35], color: 0xe3c98f }, { pos: [0.030, 0.090, -0.010], rot: [0.60, -0.20, 0.30], color: 0x8a2f3a },
    { pos: [-0.014, 0.094, 0.008], rot: [-0.45, 0.90, 0.55], color: 0xd97a2e }, { pos: [0.016, 0.108, 0.004], rot: [0.25, 0.30, -0.45], color: 0xcf6a72 },
    { pos: [-0.034, 0.088, 0.046], rot: [0.50, 1.60, 0.20], color: 0xb8302a },
  ];
  g.add(instanced(candyGeo, candyMat, CANDY, { name: 'sweets-candies', cast: true }));
  const truffleMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.56, metalness: 0, envMapIntensity: 0.5 });
  g.add(instanced(sphereGeo(10, 7), truffleMat, [
    { pos: [-0.026, 0.065, 0.042], rot: [0.3, 0.5, 0.2], scale: [0.016, 0.015, 0.016], color: 0x4a2a1c },
    { pos: [0.024, 0.065, 0.046], rot: [0.1, 1.2, 0.4], scale: [0.015, 0.014, 0.015], color: 0x3d2216 },
    { pos: [0.058, 0.066, 0.030], rot: [0.4, 0.2, 0.1], scale: [0.014, 0.014, 0.014], color: 0x53301f },
  ], { name: 'sweets-truffles', cast: true }));
}
// ===========================================================================
// 9. ШАМПАНСКОЕ: тёмно-зелёная бутылка с рельефом, золотой фольгой и этикеткой
//    «СОВЕТСКОЕ ШАМПАНСКОЕ · ПОЛУСЛАДКОЕ · НОВЫЙ 2027 ГОД»; рядом — пробка.
function buildChampagne(group, mats, aniso) {
  const g = sub('champagne'); group.add(g);
  const bx = D.champagne[0], bz = D.champagne[1];
  const bottle = sub('champagne-bottle'); bottle.position.set(bx, OFF, bz); bottle.rotation.y = 0.16; g.add(bottle);
  // стекло: лате + рельефные пояски на плечиках и у донышка
  const BOTTLE = [
    [0.000, 0.0040], [0.028, 0.0005], [0.039, 0.0025], [0.0445, 0.0100], [0.0460, 0.0220], [0.0462, 0.0600],
    [0.0462, 0.1050], [0.0458, 0.1380], [0.0445, 0.1560], [0.0415, 0.1720], [0.0365, 0.1880], [0.0295, 0.2040],
    [0.0235, 0.2180], [0.0195, 0.2320], [0.0176, 0.2460], [0.0168, 0.2620], [0.0168, 0.2820], [0.0176, 0.2930],
    [0.0196, 0.3000], [0.0206, 0.3070], [0.0200, 0.3130], [0.0172, 0.3180], [0.0128, 0.3205], [0.000, 0.3210],
  ];
  const glassParts = [latheGeo(BOTTLE, 24)];
  glassParts.push(placed(new T.TorusGeometry(0.0450, 0.0020, 3, 18), [0, 0.026, 0], [PI / 2, 0, 0]));
  glassParts.push(placed(new T.TorusGeometry(0.0402, 0.0022, 3, 16), [0, 0.180, 0], [PI / 2, 0, 0]));
  glassParts.push(placed(new T.TorusGeometry(0.0372, 0.0019, 3, 16), [0, 0.190, 0], [PI / 2, 0, 0]));
  const glassMat = new T.MeshPhysicalMaterial({ color: 0x0d3621, roughness: 0.08, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6, emissive: 0x04170d, emissiveIntensity: 0.5 });
  mats.bottleGlass = glassMat;
  bottle.add(mesh(mergeGeos(glassParts), glassMat, 'bottle-green-glass', true, true));
  // этикетка (выгнутая по цилиндру, 156°)
  const labelTex = canvasTexture(512, 512, paintChampagneLabel, { name: 'champagne-label', anisotropy: aniso });
  const labelGeo = new T.CylinderGeometry(0.0469, 0.0469, 0.118, 30, 1, true, -1.36, 2.72);
  const labelMat = new T.MeshStandardMaterial({ map: labelTex, roughness: 0.62, metalness: 0, envMapIntensity: 0.4, emissive: 0x1a0f06, emissiveIntensity: 0.12 });
  const label = mesh(labelGeo, labelMat, 'bottle-label', false, true); label.position.y = 0.112; label.renderOrder = 2; bottle.add(label);
  // золотая фольга на горлышке с рельефными поясками
  const foilParts = [
    latheGeo([[0.0188, 0.2280], [0.0194, 0.2380], [0.0184, 0.2460], [0.0180, 0.2600], [0.0179, 0.2820], [0.0188, 0.2920], [0.0209, 0.2990], [0.0222, 0.3060], [0.0214, 0.3125], [0.0184, 0.3178], [0.0134, 0.3212], [0.000, 0.3222]], 22),
    placed(new T.TorusGeometry(0.0186, 0.0016, 4, 18), [0, 0.2500, 0], [PI / 2, 0, 0]),
    placed(new T.TorusGeometry(0.0198, 0.0018, 4, 18), [0, 0.2965, 0], [PI / 2, 0, 0]),
    placed(new T.TorusGeometry(0.0230, 0.0022, 4, 18), [0, 0.2335, 0], [PI / 2, 0, 0]),
  ];
  const foilMat = new T.MeshStandardMaterial({ color: 0xe8b95a, metalness: 0.76, roughness: 0.24, envMapIntensity: 1.35, emissive: 0x3a2408, emissiveIntensity: 0.28 });
  bottle.add(mesh(mergeGeos(foilParts), foilMat, 'bottle-gold-foil', true, true));

  // пробка с проволочной уздечкой — лежит на скатерти слева-впереди от бутылки
  const corkG = sub('champagne-cork'); g.add(corkG); corkG.position.set(1.385, OFF, 0.585); corkG.rotation.y = -0.48;
  const corkMat = new T.MeshStandardMaterial({ color: 0xc79c63, roughness: 0.92, metalness: 0, envMapIntensity: 0.3 });
  const corkMesh = mesh(latheGeo([[0.000, 0.000], [0.0135, 0.000], [0.0148, 0.004], [0.0160, 0.020], [0.0190, 0.036], [0.0200, 0.044], [0.0186, 0.050], [0.000, 0.050]], 14), corkMat, 'cork', true, true);
  corkMesh.rotation.z = -PI / 2; corkMesh.position.set(0.0, 0.0235, 0); corkG.add(corkMesh);
  const wireMat = new T.MeshStandardMaterial({ color: 0xd9b25e, metalness: 0.78, roughness: 0.28, envMapIntensity: 1.3 });
  const wireGeo = mergeGeos([
    placed(new T.TorusGeometry(0.0150, 0.0017, 4, 16), [0.010, 0.0235, 0], [0, PI / 2, 0]),
    placed(new T.TorusGeometry(0.0182, 0.0017, 4, 16), [-0.002, 0.0235, 0], [0, PI / 2, 0]),
    placed(new T.TorusGeometry(0.0085, 0.0016, 4, 12), [0.033, 0.0295, 0], [0.5, PI / 2, 0]),
  ]);
  corkG.add(mesh(wireGeo, wireMat, 'cork-wire', false, true));

  // искры и пузырьки над горлышком (спрайты; видны во время тоста и мягко после полуночи)
  const sparkTex = canvasTexture(64, 64, (c) => {
    const rg = c.createRadialGradient(32, 32, 0, 32, 32, 31);
    rg.addColorStop(0, 'rgba(255,250,226,1)'); rg.addColorStop(0.2, 'rgba(255,226,168,0.8)'); rg.addColorStop(0.58, 'rgba(255,196,118,0.16)'); rg.addColorStop(1, 'rgba(255,180,100,0)');
    c.fillStyle = rg; c.fillRect(0, 0, 64, 64);
    c.strokeStyle = 'rgba(255,246,220,0.95)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(32, 2); c.lineTo(32, 62); c.moveTo(2, 32); c.lineTo(62, 32); c.stroke();
  }, { name: 'spark-star', wrap: false });
  const sparks = [];
  const SCFG = [
    { star: true, size: 0.10, a0: 0.3, spin: 2.0, rad: 0.045, h0: 0.315, rise: 0.10, rate: 0.55, phase: 0.05, twinkle: 9.0 },
    { star: true, size: 0.085, a0: 2.5, spin: -1.7, rad: 0.055, h0: 0.30, rise: 0.14, rate: 0.42, phase: 0.45, twinkle: 11.0 },
    { star: false, size: 0.045, a0: 0.9, spin: 2.6, rad: 0.030, h0: 0.318, rise: 0.17, rate: 0.78, phase: 0.30, twinkle: 6.0 },
    { star: false, size: 0.036, a0: 3.6, spin: -2.2, rad: 0.040, h0: 0.322, rise: 0.14, rate: 0.92, phase: 0.72, twinkle: 7.0 },
    { star: false, size: 0.040, a0: 5.0, spin: 1.8, rad: 0.025, h0: 0.32, rise: 0.19, rate: 0.66, phase: 0.55, twinkle: 6.5 },
  ];
  for (const cfg of SCFG) {
    let sp;
    if (cfg.star) {
      const mat = new T.SpriteMaterial({ map: sparkTex, color: 0xffe0a0, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
      sp = new T.Sprite(mat); sp.name = 'champagne-spark'; sp.renderOrder = 11; sp.visible = false; sp.userData = cfg; g.add(sp);
    } else {
      sp = glowSprite(0xffd487, cfg.size, 0.0, { name: 'champagne-bubble', renderOrder: 11 }); sp.visible = false; sp.userData = cfg; g.add(sp);
    }
    sparks.push(sp);
  }
  return { bottle, sparks, x: bx, z: bz, baseY: OFF };
}

// ===========================================================================
// Сборка и анимация модуля.
function measureStats(group) {
  let objects = 0, triangles = 0, calls = 0, sprites = 0;
  group.traverse((o) => {
    if (o.isSprite) { sprites += 1; return; }
    if (!o.isMesh) return;
    objects += 1; calls += 1;
    const ge = o.geometry; if (!ge) return;
    const tri = ge.index ? ge.index.count / 3 : (ge.attributes.position ? ge.attributes.position.count / 3 : 0);
    triangles += tri * (o.isInstancedMesh ? o.count : 1);
  });
  return { objects, drawCalls: calls, sprites, triangles: Math.round(triangles) };
}

export function createFeast(ctx = {}) {
  const aniso = ctx.textures?.anisotropy || 4;
  const group = new T.Group(); group.name = 'feast';
  const mats = buildMats();
  buildOlivier(group, mats, aniso);
  buildChicken(group, mats, aniso);
  buildMash(group, mats, aniso);
  buildJuice(group, mats, aniso);
  buildBread(group, mats, aniso);
  buildTangerines(group, mats, aniso);
  buildPickles(group, mats, aniso);
  buildSweets(group, mats, aniso);
  const champ = buildChampagne(group, mats, aniso);

  let energy = 0;
  function update(t, dt, state) {
    const d = Math.min(Math.max(dt || 0.016, 0.0001), 0.05);
    const st = state || {};
    const toastAt = typeof st.toastAt === 'number' ? st.toastAt : -1;
    const e = toastAt < 0 ? -1 : t - toastAt;
    // окно тоста: лёгкое покачивание бутылки и искры над горлышком
    const up = e < 0 ? 0 : smoothstep(0.30, 0.62, e) * (1 - smoothstep(1.40, 1.82, e));
    const target = st.newYear ? 0.42 : (up > 0.02 ? 1 : 0);
    energy = damp(energy, target, 3.2, d);
    const rock = up * Math.sin(e * 7.4 - 0.5);
    champ.bottle.rotation.z = 0.030 * rock + 0.003 * Math.sin(t * 1.1);
    champ.bottle.rotation.x = 0.014 * up * Math.sin(e * 7.4 + 0.9) + 0.002 * Math.sin(t * 0.9 + 0.6);
    for (let k = 0; k < champ.sparks.length; k += 1) {
      const s = champ.sparks[k], cfg = s.userData;
      const ph = (((t * cfg.rate + cfg.phase) % 1) + 1) % 1;
      const ang = cfg.a0 + (t - (toastAt < 0 ? 0 : toastAt)) * cfg.spin + ph * 1.1;
      const rad = cfg.rad * (0.5 + 0.8 * ph) * (0.85 + 0.3 * energy);
      s.position.set(champ.x + Math.cos(ang) * rad + rock * 0.03, champ.baseY + cfg.h0 + ph * cfg.rise, champ.z + Math.sin(ang) * rad + 0.01);
      const tw = 0.55 + 0.45 * Math.sin(t * cfg.twinkle + cfg.phase * 6.28);
      const op = Math.max(0, Math.min(1, (up * 0.95 + energy * 0.45) * tw));
      s.material.opacity = op;
      const sc = cfg.size * (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + ph * 0.92)));
      s.scale.set(sc, sc, 1);
      s.visible = op > 0.015;
    }
  }
  update(0, 0.016, ctx.state || {});
  const stats = measureStats(group);
  return { group, update, stats };
}

export default { createFeast };
