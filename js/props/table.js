// miniNewYear · js/props/table.js
// Праздничный стол на шестерых: каркас, скатерть с орнаментом, шесть гнутых стульев,
// приборы, именные карточки, бокалы для шампанского (с тостом) и две свечи.
// Всё строится в мировых координатах из TABLE (config.js). Модуль детерминирован.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  TAU, PI, makeRng, rngRange, clamp, lerp, smooth, smoothstep, damp,
  canvasTexture, glowSprite, fitText, instanced,
} from '../core/kit.js';
import { TABLE, COLORS } from '../config.js';

const T = THREE;
const CX = TABLE.cx, CZ = TABLE.cz, TOP = TABLE.topY;
const HALF_W = TABLE.width / 2, HALF_D = TABLE.depth / 2;
const CLOTH_TOP = TOP + 0.006;      // плоскость скатерти на столешнице
const ITEM_Y = TOP + 0.0068;        // посуда/приборы/бокалы на скатерти
const RUNNER_Y = TOP + 0.010;       // кромка алого раннера
const RUNNER_BOX = { x0: 0.14, x1: 1.56, z0: 0.12, z1: 0.505 }; // под оливье, курицей и пюре; не заходит под приборы headR и сок
// Скатерть: дуга огибания кромки + вертикальный отвес. Развёрнутый свес = 0.3288 м.
const CLOTH_BEND = 0.04, CLOTH_DROP = 0.306, CLOTH_WAVE = 0.03;
const CLOTH_DEV = CLOTH_BEND * (Math.PI / 2) + (CLOTH_DROP - CLOTH_BEND);

// ===========================================================================
// Геометрические помощники (локальные, чтобы не трогать общий kit).
const _m4 = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p3 = new T.Vector3(), _s = new T.Vector3();
function placed(geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  _e.set(rot[0], rot[1], rot[2]); _q.setFromEuler(_e); _p3.set(pos[0], pos[1], pos[2]); _s.set(scale[0], scale[1], scale[2]);
  _m4.compose(_p3, _q, _s); geo.applyMatrix4(_m4); return geo;
}
function latheGeo(profile, seg = 22) { return new T.LatheGeometry(profile.map((p) => new T.Vector2(p[0], p[1])), seg); }
function tubeGeo(points, radius, radial = 6, seg = 14, closed = false) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(p[0], p[1], p[2])), closed, 'catmullrom', 0.5);
  return new T.TubeGeometry(curve, seg, radius, radial, closed);
}

// Слияние индексированных геометрий с position/normal/uv в одну (для InstancedMesh).
function mergeGeos(geos) {
  let vCount = 0, iCount = 0;
  for (const g of geos) { vCount += g.attributes.position.count; iCount += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2);
  const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
  let vo = 0, io = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, vo * 3); if (n) nor.set(n.array, vo * 3); if (u) uv.set(u.array, vo * 2);
    if (g.index) { const ia = g.index.array; for (let k = 0; k < ia.length; k += 1) idx[io + k] = ia[k] + vo; io += ia.length; }
    else { for (let k = 0; k < p.count; k += 1) idx[io + k] = vo + k; io += p.count; }
    vo += p.count;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nor, 3));
  out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  out.setIndex(new T.BufferAttribute(idx, 1));
  return out;
}
function mesh(geo, mat, name, cast = false, receive = true) {
  const m = new T.Mesh(geo, mat); m.name = name; m.castShadow = cast; m.receiveShadow = receive; return m;
}

// ===========================================================================
// Canvas-орнаменты: скатерть, раннер, именные карточки, тарелки.
function snowflake(g, cx, cy, r, color, lw, alpha) {
  g.save(); g.translate(cx, cy); g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = lw; g.lineCap = 'round';
  for (let k = 0; k < 6; k += 1) {
    g.rotate(Math.PI / 3);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r);
    g.moveTo(0, -r * 0.50); g.lineTo(r * 0.27, -r * 0.71);
    g.moveTo(0, -r * 0.50); g.lineTo(-r * 0.27, -r * 0.71);
    if (r > 12) { g.moveTo(0, -r * 0.80); g.lineTo(r * 0.17, -r * 0.93); g.moveTo(0, -r * 0.80); g.lineTo(-r * 0.17, -r * 0.93); }
    g.stroke();
  }
  g.globalAlpha = alpha * 0.85; g.fillStyle = color; g.beginPath(); g.arc(0, 0, Math.max(1.2, r * 0.12), 0, TAU); g.fill();
  g.restore();
}
function diamond(g, cx, cy, w, h, fill, stroke, lw = 1, alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.beginPath(); g.moveTo(cx, cy - h / 2); g.lineTo(cx + w / 2, cy); g.lineTo(cx, cy + h / 2); g.lineTo(cx - w / 2, cy); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } g.restore();
}
function spacedText(g, text, cx, y, spacing) {
  const chars = Array.from(text); let total = -spacing; const widths = chars.map((ch) => { const w = g.measureText(ch).width; total += w + spacing; return w; });
  let x = cx - total / 2; g.textAlign = 'left'; for (let i = 0; i < chars.length; i += 1) { g.fillText(chars[i], x, y); x += widths[i] + spacing; }
}
function frame(g, W, H, inset, color, lw, alpha) { g.save(); g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = lw; g.strokeRect(inset, inset, W - inset * 2, H - inset * 2); g.restore(); }
// Обход периметра прямоугольника с шагом step; fn(x, y, k) получает точку на контуре.
function alongPerimeter(W, H, inset, step, fn) {
  let k = 0;
  for (let x = inset + step * 0.55; x <= W - inset - step * 0.45; x += step) { fn(x, inset, k); fn(x, H - inset, k + 1); k += 1; }
  for (let y = inset + step * 0.55 + step * 0.5; y <= H - inset - step * 0.45 - step * 0.5; y += step) { fn(inset, y, k); fn(W - inset, y, k + 1); k += 2; }
}

function paintCloth(g, W, H) {
  const rng = makeRng(202701);
  const ix = (CLOTH_DEV / (TABLE.width + 2 * CLOTH_DEV)) * W;
  const iy = (CLOTH_DEV / (TABLE.depth + 2 * CLOTH_DEV)) * H;
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#efe4cd'); bg.addColorStop(0.5, '#f4ebd8'); bg.addColorStop(1, '#eadcc3');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // тканое переплетение и неоднородность льна
  for (let y = 0; y < H; y += 4) { g.fillStyle = y % 8 === 0 ? 'rgba(122,98,66,0.045)' : 'rgba(255,250,238,0.06)'; g.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 4) { g.fillStyle = x % 8 === 0 ? 'rgba(122,98,66,0.04)' : 'rgba(255,250,238,0.05)'; g.fillRect(x, 0, 1, H); }
  for (let i = 0; i < 1100; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(160,130,86,0.05)' : 'rgba(255,252,240,0.06)'; g.fillRect(rng() * W, rng() * H, 2 + rng() * 14, 1); }
  const gold = '#b5935a', wine = '#8c4c45', blue = '#8196a6';
  // ---- подол (свисающая часть): от края 0 до ix/iy
  frame(g, W, H, 10, gold, 2.2, 0.78); frame(g, W, H, 21, wine, 1.2, 0.46);
  frame(g, W, H, 72, gold, 1.6, 0.62); frame(g, W, H, 86, blue, 1.2, 0.42);
  alongPerimeter(W, H, 46, 46, (x, y, k) => {
    if (k % 3 === 0) snowflake(g, x, y, 10.5, blue, 1.3, 0.66);
    else if (k % 3 === 1) { diamond(g, x, y, 9, 13, gold, null, 0, 0.62); diamond(g, x - 13, y, 3.4, 4.6, wine, null, 0, 0.5); diamond(g, x + 13, y, 3.4, 4.6, wine, null, 0, 0.5); }
    else { g.save(); g.fillStyle = blue; g.globalAlpha = 0.56; g.beginPath(); g.arc(x, y, 2.3, 0, TAU); g.fill(); g.fillStyle = gold; g.globalAlpha = 0.66; g.beginPath(); g.arc(x - 11, y, 1.5, 0, TAU); g.fill(); g.beginPath(); g.arc(x + 11, y, 1.5, 0, TAU); g.fill(); g.restore(); }
  });
  // ---- бордюр на столешнице (чуть внутри от кромки ix/iy)
  frame(g, W, H, ix + 7, '#a98a55', 2.4, 0.82); frame(g, W, H, ix + 16, wine, 1.4, 0.55);
  frame(g, W, H, ix + 36, gold, 1.8, 0.7); frame(g, W, H, ix + 43, blue, 1.2, 0.45);
  alongPerimeter(W, H, ix + 25, 38, (x, y, k) => {
    if (k % 2 === 0) snowflake(g, x, y, 8.2, blue, 1.25, 0.62);
    else { diamond(g, x, y, 7, 10, gold, null, 0, 0.64); g.save(); g.fillStyle = wine; g.globalAlpha = 0.48; g.beginPath(); g.arc(x - 10, y, 1.6, 0, TAU); g.fill(); g.beginPath(); g.arc(x + 10, y, 1.6, 0, TAU); g.fill(); g.restore(); }
  });
  // ---- поле: тонкая диагональная сетка, снежинки в узлах, центральный медальон
  const f = ix + 58;
  g.save(); g.beginPath(); g.rect(f, f, W - 2 * f, H - 2 * f); g.clip();
  const st = 58; g.strokeStyle = 'rgba(168,138,92,0.17)'; g.lineWidth = 1;
  for (let d = -H; d < W + H; d += st) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d + H, H); g.stroke(); g.beginPath(); g.moveTo(d, 0); g.lineTo(d - H, H); g.stroke(); }
  let row = 0;
  for (let y = f + 16; y < H - f; y += st * 0.5) {
    row += 1; let col = 0;
    for (let x = f + (row % 2 ? st * 0.5 : 0) - st; x < W - f + st; x += st) {
      col += 1; if (x < f + 10 || x > W - f - 10) continue;
      if (row % 2 === 1 && col % 2 === 1) {
        if ((row + col) % 4 === 1) snowflake(g, x, y, 15, gold, 1.4, 0.48);
        else snowflake(g, x, y, 11, blue, 1.2, 0.5);
      } else diamond(g, x, y, 5, 7, (row + col) % 2 ? gold : blue, null, 0, 0.42);
    }
  }
  const mx = W / 2, my = H / 2;
  g.strokeStyle = 'rgba(176,145,92,0.45)'; g.lineWidth = 2;
  g.beginPath(); g.arc(mx, my, 106, 0, TAU); g.stroke(); g.beginPath(); g.arc(mx, my, 97, 0, TAU); g.stroke();
  for (let k = 0; k < 16; k += 1) {
    const a = (k * TAU) / 16, px = mx + Math.cos(a) * 101.5, py = my + Math.sin(a) * 101.5;
    if (k % 2) diamond(g, px, py, 7, 10, gold, null, 0, 0.56);
    else { g.save(); g.fillStyle = wine; g.globalAlpha = 0.5; g.beginPath(); g.arc(px, py, 2.4, 0, TAU); g.fill(); g.restore(); }
  }
  snowflake(g, mx, my, 46, blue, 2.0, 0.62); snowflake(g, mx, my, 25, gold, 2.6, 0.72);
  g.restore();
  // лёгкая тёплая вуаль по краям
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.68);
  vg.addColorStop(0, 'rgba(255,246,226,0)'); vg.addColorStop(1, 'rgba(150,112,64,0.10)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}

function paintRunner(g, W, H) {
  const rng = makeRng(318);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#742523'); bg.addColorStop(0.5, '#872e2b'); bg.addColorStop(1, '#732422');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) { g.fillStyle = y % 6 === 0 ? 'rgba(40,8,8,0.10)' : 'rgba(255,190,150,0.035)'; g.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 3) { g.fillStyle = x % 6 === 0 ? 'rgba(40,8,8,0.08)' : 'rgba(255,190,150,0.03)'; g.fillRect(x, 0, 1, H); }
  for (let i = 0; i < 700; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(30,6,6,0.07)' : 'rgba(255,200,150,0.045)'; g.fillRect(rng() * W, rng() * H, 2 + rng() * 10, 1); }
  const gold = '#d9b370', pale = '#ecc98f', deep = '#4c1516';
  // продольные полосы-бордюры
  for (const y of [9, 15, H - 9, H - 15]) { g.fillStyle = gold; g.globalAlpha = 0.78; g.fillRect(0, y - 0.8, W, 1.6); }
  g.globalAlpha = 0.42; g.fillStyle = pale; for (const y of [24, H - 24]) g.fillRect(0, y - 0.6, W, 1.2);
  g.globalAlpha = 1;
  // торцевые полосы
  for (const x of [10, 17, 26, W - 10, W - 17, W - 26]) { g.fillStyle = gold; g.globalAlpha = 0.72; g.fillRect(x - 0.8, 0, 1.6, H); }
  g.globalAlpha = 1;
  // орнамент: ромбы, розетки, снежинки
  for (let x = 64, k = 0; x <= W - 64; x += 62, k += 1) {
    const cy = H / 2;
    if (k % 3 === 0) { diamond(g, x, cy, 18, 26, null, gold, 1.8, 0.85); diamond(g, x, cy, 8, 12, pale, null, 0, 0.85); }
    else if (k % 3 === 1) { snowflake(g, x, cy, 11, pale, 1.5, 0.8); }
    else { g.save(); g.fillStyle = gold; g.globalAlpha = 0.85; g.beginPath(); g.arc(x, cy, 2.8, 0, TAU); g.fill(); g.restore(); for (const s of [-1, 1]) { diamond(g, x + s * 14, cy, 6, 9, null, gold, 1.3, 0.8); } }
    diamond(g, x + 31, 38, 5, 7, gold, null, 0, 0.62); diamond(g, x + 31, H - 38, 5, 7, gold, null, 0, 0.62);
  }
  // центральный медальон
  const cx = W / 2, cy = H / 2;
  diamond(g, cx, cy, 78, 108, deep, gold, 2.2, 0.92); diamond(g, cx, cy, 60, 86, null, pale, 1.3, 0.8);
  snowflake(g, cx, cy, 30, pale, 2.2, 0.92); snowflake(g, cx, cy, 14, gold, 2.4, 0.95);
  const vg = g.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(255,210,170,0.10)'); vg.addColorStop(0.5, 'rgba(255,210,170,0)'); vg.addColorStop(1, 'rgba(20,4,4,0.20)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}

function paintCard(g, W, H, name, idx) {
  const rng = makeRng(700 + idx * 13);
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#f6eedc'); bg.addColorStop(0.55, '#f2e7d1'); bg.addColorStop(1, '#e9dcc2');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(150,120,76,0.06)' : 'rgba(255,252,240,0.09)'; g.fillRect(rng() * W, rng() * H, 1 + rng() * 8, 1); }
  const gold = '#b08f57', wine = '#7a322f';
  frame(g, W, H, 9, gold, 2.4, 0.9); frame(g, W, H, 16, '#9b3c37', 1.2, 0.55);
  // угловые ромбики
  for (const [x, y] of [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]]) { diamond(g, x, y, 8, 11, gold, null, 0, 0.85); }
  snowflake(g, W / 2, 38, 11, '#8a5a3c', 1.6, 0.85);
  // имя — серифный курсив, с автоподбором размера
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#5f2423';
  const size = fitText(g, name, W - 86, 'italic 600 {s}px Georgia, "Times New Roman", serif', 94, 38);
  g.font = 'italic 600 ' + size + 'px Georgia, "Times New Roman", serif';
  g.fillText(name, W / 2, H * 0.50);
  // тонкая линия с ромбом
  const ly = Math.round(H * 0.745);
  g.strokeStyle = gold; g.globalAlpha = 0.85; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(W * 0.24, ly); g.lineTo(W * 0.46, ly); g.moveTo(W * 0.54, ly); g.lineTo(W * 0.76, ly); g.stroke(); g.globalAlpha = 1;
  diamond(g, W / 2, ly, 8, 11, wine, null, 0, 0.9);
  // подпись
  g.font = '600 19px "Palatino Linotype", Georgia, serif'; g.fillStyle = '#8a5a3c';
  spacedText(g, 'НОВЫЙ ГОД · 2027', W / 2, H - 36, 3.4);
  g.textBaseline = 'alphabetic';
}

function paintPlate(g, W, H) {
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#f3efe4'); bg.addColorStop(0.45, '#faf7ee'); bg.addColorStop(1, '#eae4d6');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const y = (v) => (1 - v) * H;
  // кобальтовая кайма по бортику (v 0.247..0.322), золотые линии
  g.fillStyle = '#39567a'; g.fillRect(0, y(0.322), W, y(0.247) - y(0.322));
  g.fillStyle = 'rgba(255,255,255,0.20)'; g.fillRect(0, y(0.318), W, 1.4);
  g.fillStyle = '#c5a05b'; g.fillRect(0, y(0.236), W, y(0.222) - y(0.236)); g.fillRect(0, y(0.376), W, y(0.363) - y(0.376));
  g.fillStyle = 'rgba(197,160,91,0.55)'; g.fillRect(0, y(0.200), W, 1.4);
  // золотые ромбики и точки по кобальту
  const n = 22;
  for (let k = 0; k < n; k += 1) {
    const cx = ((k + 0.5) / n) * W, cy = (y(0.322) + y(0.247)) / 2;
    g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4);
    g.fillStyle = k % 2 ? '#e6c37e' : '#d8b46a'; g.fillRect(-2.6, -2.6, 5.2, 5.2);
    g.restore();
    g.fillStyle = 'rgba(230,200,130,0.8)'; g.beginPath(); g.arc(cx + W / n / 2, cy, 1.4, 0, TAU); g.fill();
  }
  // едва заметные голубые тени у борта
  g.fillStyle = 'rgba(70,100,135,0.10)'; g.fillRect(0, y(0.354), W, 2);
}

// ===========================================================================
// Каркас стола: столешница, царга, точёные ножки, латунные башмачки.
function buildFrame(group, mats) {
  const g = new T.Group(); g.name = 'table-frame'; group.add(g);
  const slab = mesh(new RoundedBoxGeometry(TABLE.width, 0.045, TABLE.depth, 2, 0.012), mats.woodTop, 'table-top', true, true);
  slab.position.set(CX, TOP - 0.0225, CZ); g.add(slab);
  // царга: четыре бруска под столешницей
  const ry = TOP - 0.045 - 0.045;
  const rails = [
    placed(new T.BoxGeometry(TABLE.width - 0.22, 0.09, 0.03), [CX, ry, CZ - HALF_D + 0.085]),
    placed(new T.BoxGeometry(TABLE.width - 0.22, 0.09, 0.03), [CX, ry, CZ + HALF_D - 0.085]),
    placed(new T.BoxGeometry(0.03, 0.09, TABLE.depth - 0.16), [CX - HALF_W + 0.085, ry, CZ]),
    placed(new T.BoxGeometry(0.03, 0.09, TABLE.depth - 0.16), [CX + HALF_W - 0.085, ry, CZ]),
  ];
  g.add(mesh(mergeGeos(rails), mats.woodFrame, 'table-apron', true, true));
  // точеные ножки с поясками и балясинами
  const legProfile = [
    [0.036, 0.0], [0.046, 0.012], [0.044, 0.030], [0.030, 0.052], [0.023, 0.078], [0.022, 0.130],
    [0.031, 0.155], [0.026, 0.180], [0.022, 0.205], [0.022, 0.288], [0.031, 0.314], [0.026, 0.345],
    [0.024, 0.372], [0.026, 0.500], [0.036, 0.530], [0.045, 0.552], [0.034, 0.580], [0.028, 0.610],
    [0.028, 0.660], [0.038, 0.690], [0.042, 0.700],
  ];
  const lx = HALF_W - 0.11, lz = HALF_D - 0.105;
  const legGeo = latheGeo(legProfile, 10);
  const lgs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lgs.push(placed(legGeo.clone(), [CX + sx * lx, 0, CZ + sz * lz]));
  g.add(mesh(mergeGeos(lgs), mats.woodFrame, 'table-legs', true, true));
  // латунные башмачки на ножках
  const fits = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) fits.push({ pos: [CX + sx * lx, 0.016, CZ + sz * lz] });
  g.add(instanced(new T.CylinderGeometry(0.040, 0.045, 0.030, 10), mats.brass, fits, { name: 'table-ferrules' }));
}

// ===========================================================================
// Скатерть: единая сетка «столешница + дуга + отвес» со складками; UV — развёртка.
function makeClothGeometry() {
  const segX = 62, segZ = 36;
  const x0 = CX - HALF_W - CLOTH_DEV, x1 = CX + HALF_W + CLOTH_DEV;
  const z0 = CZ - HALF_D - CLOTH_DEV, z1 = CZ + HALF_D + CLOTH_DEV;
  const cols = segX + 1, rows = segZ + 1;
  const pos = new Float32Array(cols * rows * 3), uv = new Float32Array(cols * rows * 2);
  const index = [];
  const arc = CLOTH_BEND * (Math.PI / 2);
  for (let iz = 0; iz < rows; iz += 1) {
    const Z = lerp(z0, z1, iz / segZ);
    for (let ix = 0; ix < cols; ix += 1) {
      const X = lerp(x0, x1, ix / segX);
      const ox = Math.max(0, Math.abs(X - CX) - HALF_W), oz = Math.max(0, Math.abs(Z - CZ) - HALF_D);
      const d = Math.hypot(ox, oz);
      const bx = clamp(X, CX - HALF_W, CX + HALF_W), bz = clamp(Z, CZ - HALF_D, CZ + HALF_D);
      let px = bx, pz = bz, py = CLOTH_TOP;
      if (d > 1e-6) {
        const dirX = ox / d, dirZ = oz / d;
        let h, drop;
        if (d < arc) { const phi = d / CLOTH_BEND; h = CLOTH_BEND * Math.sin(phi); drop = CLOTH_BEND * (1 - Math.cos(phi)); }
        else { h = CLOTH_BEND; drop = CLOTH_BEND + (d - arc); }
        const s = bx + bz * 1.13;
        const swell = smooth(clamp((drop - CLOTH_BEND) / 0.10, 0, 1));
        const wave = 0.56 * Math.sin(s * 22.0 + 0.6) + 0.30 * Math.sin(s * 37.0 + 1.9) + 0.14 * Math.sin(s * 59.0 + 0.4);
        const ripple = Math.sin(s * 15.0 + 1.1);
        const corner = 1 - 0.38 * clamp((ox * oz) / 0.0006, 0, 1); // у углов складки мягче
        h += wave * CLOTH_WAVE * swell * corner;
        px = bx + dirX * h; pz = bz + dirZ * h;
        py = CLOTH_TOP - drop + 0.006 * ripple * swell;
      }
      const vi = iz * cols + ix;
      pos[vi * 3] = px; pos[vi * 3 + 1] = py; pos[vi * 3 + 2] = pz;
      uv[vi * 2] = (X - x0) / (x1 - x0); uv[vi * 2 + 1] = 1 - (Z - z0) / (z1 - z0);
    }
  }
  for (let iz = 0; iz < segZ; iz += 1) for (let ix = 0; ix < segX; ix += 1) {
    const a = iz * cols + ix, b = a + 1, c = a + cols, dd = c + 1;
    index.push(a, c, b, b, c, dd);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
function buildCloth(group, mats, aniso) {
  const tex = canvasTexture(1024, 624, paintCloth, { name: 'tablecloth', anisotropy: aniso });
  const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.35 });
  mats.cloth = mat;
  const m = mesh(makeClothGeometry(), mat, 'tablecloth', true, true);
  group.add(m);
  return m;
}
function buildRunner(group, mats, aniso) {
  const tex = canvasTexture(1024, 216, paintRunner, { name: 'table-runner', anisotropy: aniso });
  const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0, envMapIntensity: 0.3 });
  mats.runner = mat;
  const w = RUNNER_BOX.x1 - RUNNER_BOX.x0, d = RUNNER_BOX.z1 - RUNNER_BOX.z0;
  const geo = new T.PlaneGeometry(w, d, 1, 1); geo.rotateX(-Math.PI / 2);
  const m = mesh(geo, mat, 'table-runner', false, true);
  m.position.set((RUNNER_BOX.x0 + RUNNER_BOX.x1) / 2, RUNNER_Y, (RUNNER_BOX.z0 + RUNNER_BOX.z1) / 2);
  m.renderOrder = 1;
  group.add(m);
  return m;
}

// ===========================================================================
// Стулья: венская гнутая древесина (каркас слит в одну геометрию и инстансится).
function makeChairFrameGeo() {
  const parts = [];
  // сиденье-щит под подушкой
  parts.push(placed(new T.BoxGeometry(0.398, 0.024, 0.398), [0, 0.419, 0]));
  // передние точёные ножки
  const frontLeg = latheGeo([
    [0.013, 0.0], [0.020, 0.010], [0.017, 0.030], [0.011, 0.050], [0.011, 0.115], [0.016, 0.135],
    [0.011, 0.160], [0.011, 0.270], [0.016, 0.300], [0.012, 0.330], [0.017, 0.400], [0.020, 0.415],
  ], 8);
  parts.push(placed(frontLeg.clone(), [-0.176, 0, 0.176]));
  parts.push(placed(frontLeg.clone(), [0.176, 0, 0.176]));
  // задние ножки, переходящие в стойки спинки
  for (const sx of [-1, 1]) {
    parts.push(tubeGeo([
      [sx * 0.206, 0.0, -0.212], [sx * 0.198, 0.11, -0.212], [sx * 0.190, 0.26, -0.207],
      [sx * 0.184, 0.42, -0.202], [sx * 0.177, 0.57, -0.214], [sx * 0.170, 0.71, -0.236],
    ], 0.016, 6, 12));
  }
  // внешний овал спинки
  const oval = (rx, ry, cy, zc, n, bow) => {
    const pts = [];
    for (let k = 0; k < n; k += 1) { const a = (k / n) * TAU; pts.push([rx * Math.cos(a), cy + ry * Math.sin(a), zc - bow * Math.cos(a * 2)]); }
    return pts;
  };
  parts.push(tubeGeo(oval(0.168, 0.150, 0.755, -0.240, 22, 0.010), 0.014, 5, 22, true));
  // внутренний овал
  parts.push(tubeGeo(oval(0.112, 0.098, 0.755, -0.238, 18, 0.006), 0.0095, 4, 20, true));
  // резная розетка в центре спинки: диск, шесть лепестков, бусина
  parts.push(placed(new T.CylinderGeometry(0.050, 0.050, 0.012, 14), [0, 0.755, -0.239], [Math.PI / 2, 0, 0]));
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k += 1) {
      const a = (k * TAU) / 6 + 0.26;
      const petal = new T.SphereGeometry(1, 6, 4);
      placed(petal, [Math.cos(a) * 0.029, 0.755 + Math.sin(a) * 0.029, -0.239 + side * 0.007], [0, 0, a], [0.030, 0.015, 0.010]);
      parts.push(petal);
    }
    parts.push(placed(new T.SphereGeometry(0.019, 8, 5), [0, 0.755, -0.239 + side * 0.011], [0, 0, 0], [1, 1, 0.65]));
  }
  // нижняя фигурная перекладина
  parts.push(tubeGeo([[-0.184, 0.585, -0.212], [-0.11, 0.597, -0.232], [0, 0.601, -0.240], [0.11, 0.597, -0.232], [0.184, 0.585, -0.212]], 0.012, 5, 12));
  // кольцевая проножка, связывающая четыре ножки
  parts.push(tubeGeo([
    [0.180, 0.17, 0.180], [0.198, 0.17, 0.115], [0.200, 0.17, 0.0], [0.200, 0.17, -0.115], [0.198, 0.17, -0.203],
    [0.0, 0.17, -0.212], [-0.198, 0.17, -0.203], [-0.200, 0.17, -0.115], [-0.200, 0.17, 0.0], [-0.198, 0.17, 0.115],
    [-0.180, 0.17, 0.180], [-0.095, 0.17, 0.196], [0.095, 0.17, 0.196],
  ], 0.011, 5, 20, true));
  return mergeGeos(parts);
}
function buildChairs(group, mats) {
  const g = new T.Group(); g.name = 'chairs'; group.add(g);
  const frameGeo = makeChairFrameGeo();
  const items = TABLE.seats.map((s) => ({ pos: [s.chair[0], 0, s.chair[1]], rot: [0, s.yaw, 0] }));
  g.add(instanced(frameGeo, mats.chairWood, items, { cast: true, name: 'chair-frames' }));
  // мягкие подушки: бордовые у боковых мест, хвойные у торцов
  const cushionCol = { frontL: 0x8b3438, frontR: 0x8b3438, backL: 0x8b3438, backR: 0x8b3438, headL: 0x356050, headR: 0x356050 };
  const cushionGeo = new RoundedBoxGeometry(0.398, 0.040, 0.398, 2, 0.018);
  const citems = TABLE.seats.map((s) => ({ pos: [s.chair[0], 0.450, s.chair[1]], rot: [0, s.yaw, 0], color: cushionCol[s.id] || 0x8b3438 }));
  g.add(instanced(cushionGeo, mats.cushion, citems, { cast: true, name: 'chair-cushions' }));
  // латунные наконечники ножек
  const glideGeo = new T.CylinderGeometry(0.015, 0.017, 0.012, 8);
  const gitems = [];
  for (const s of TABLE.seats) {
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    for (const [lx, lz] of [[-0.176, 0.176], [0.176, 0.176], [-0.206, -0.212], [0.206, -0.212]]) {
      gitems.push({ pos: [s.chair[0] + lx * c + lz * sn, 0.006, s.chair[1] - lx * sn + lz * c], rot: [0, s.yaw, 0] });
    }
  }
  g.add(instanced(glideGeo, mats.brass, gitems, { name: 'chair-glides' }));
}

// ===========================================================================
// Приборы: тарелки с кобальтовой каймой, салфетки-треугольники, столовые приборы,
// именные карточки-домики. Всё позиционируется относительно seats[].plate и yaw.
const PLATE_PROFILE = [
  [0.000, 0.0130], [0.060, 0.0132], [0.092, 0.0160], [0.112, 0.0218], [0.128, 0.0258], [0.1345, 0.0240],
  [0.130, 0.0185], [0.112, 0.0115], [0.086, 0.0062], [0.074, 0.0018], [0.0715, 0.0000], [0.064, 0.0004],
  [0.058, 0.0048], [0.000, 0.0052],
];

function makeNapkinGeo() {
  const s = new T.Shape();
  s.moveTo(-0.074, 0.046); s.lineTo(0.074, 0.046);
  s.quadraticCurveTo(0.060, -0.010, 0.009, -0.058);
  s.quadraticCurveTo(0.0, -0.066, -0.009, -0.058);
  s.quadraticCurveTo(-0.060, -0.010, -0.074, 0.046);
  s.closePath();
  const geo = new T.ExtrudeGeometry(s, { depth: 0.008, steps: 1, bevelEnabled: true, bevelThickness: 0.0028, bevelSize: 0.0028, bevelSegments: 1, curveSegments: 4 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}
function makeForkGeo() {
  const parts = [];
  parts.push(placed(new T.CapsuleGeometry(0.0065, 0.092, 3, 6), [0, 0, -0.046], [Math.PI / 2, 0, 0], [1, 1, 0.55]));
  parts.push(placed(new T.BoxGeometry(0.011, 0.0046, 0.062), [0, 0, 0.033]));
  parts.push(placed(new T.BoxGeometry(0.031, 0.0050, 0.012), [0, 0, 0.066]));
  for (const k of [-1.5, -0.5, 0.5, 1.5]) parts.push(placed(new T.BoxGeometry(0.0036, 0.0048, 0.050), [k * 0.0075, 0, 0.088], [0, k * 0.022, 0]));
  return mergeGeos(parts);
}
function makeKnifeGeo() {
  const parts = [];
  parts.push(placed(new T.CapsuleGeometry(0.007, 0.086, 3, 6), [0, 0, -0.052], [Math.PI / 2, 0, 0], [1, 1, 0.58]));
  parts.push(placed(new T.BoxGeometry(0.021, 0.006, 0.014), [0, 0.001, -0.004]));
  const s = new T.Shape();
  s.moveTo(-0.011, 0.010); s.lineTo(0.011, 0.002); s.lineTo(0.011, 0.054);
  s.quadraticCurveTo(0.010, 0.088, 0.003, 0.112);
  s.quadraticCurveTo(-0.004, 0.083, -0.011, 0.060);
  s.closePath();
  const blade = new T.ExtrudeGeometry(s, { depth: 0.0032, steps: 1, bevelEnabled: false, curveSegments: 5 });
  parts.push(placed(blade, [0, 0.0016, -0.006], [Math.PI / 2, 0, 0]));
  return mergeGeos(parts);
}
function makeSpoonGeo() {
  const parts = [];
  parts.push(placed(new T.CapsuleGeometry(0.0062, 0.088, 3, 6), [0, 0, -0.047], [Math.PI / 2, 0, 0], [1, 1, 0.55]));
  parts.push(placed(new T.BoxGeometry(0.009, 0.0046, 0.046), [0, 0, 0.014]));
  parts.push(placed(new T.SphereGeometry(1, 10, 6), [0, 0.0005, 0.070], [0, 0, 0], [0.0185, 0.0072, 0.030]));
  return mergeGeos(parts);
}
function makeCardGeo(w = 0.104, h = 0.054, d = 0.017) {
  const hw = w / 2;
  const pos = [-hw, 0, d, hw, 0, d, hw, h, 0, -hw, h, 0, hw, 0, -d, -hw, 0, -d, -hw, h, 0, hw, h, 0];
  const uvs = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  geo.computeVertexNormals();
  return geo;
}

function buildPlaceSettings(group, mats, aniso) {
  const g = new T.Group(); g.name = 'place-settings'; group.add(g);
  // --- тарелки: фарфор с кобальтово-золотой каймой (текстура по v профиля)
  const plateTex = canvasTexture(1024, 128, paintPlate, { name: 'plate-rim', anisotropy: aniso });
  mats.plate = new T.MeshStandardMaterial({ map: plateTex, roughness: 0.2, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.75 });
  const plateGeo = latheGeo(PLATE_PROFILE, 26);
  const pitems = TABLE.seats.map((s) => ({ pos: [s.plate[0], ITEM_Y, s.plate[1]], rot: [0, s.yaw, 0] }));
  g.add(instanced(plateGeo, mats.plate, pitems, { cast: true, name: 'plates' }));
  // --- салфетки из хвойного льна с золотой тесьмой
  const napGeo = makeNapkinGeo();
  const nItems = TABLE.seats.map((s) => ({ pos: [s.plate[0], ITEM_Y + 0.0150, s.plate[1]], rot: [0, s.yaw, 0] }));
  g.add(instanced(napGeo, mats.napkin, nItems, { cast: false, name: 'napkins' }));
  const sItems = TABLE.seats.map((s) => {
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    return { pos: [s.plate[0] + (-0.028) * sn, ITEM_Y + 0.0243, s.plate[1] + (-0.028) * c], rot: [0, s.yaw, 0] };
  });
  g.add(instanced(new T.BoxGeometry(0.146, 0.0022, 0.0075), mats.goldTrim, sItems, { name: 'napkin-bands' }));
  // --- столовые приборы: вилка слева, нож и ложка справа (в локальных осях гостя)
  const forkItems = [], knifeItems = [], spoonItems = [];
  for (const s of TABLE.seats) {
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    const put = (arr, lx) => arr.push({ pos: [s.plate[0] + lx * c, ITEM_Y + 0.0062, s.plate[1] - lx * sn], rot: [0, s.yaw, 0] });
    put(forkItems, 0.166); put(knifeItems, -0.151); put(spoonItems, -0.196);
  }
  g.add(instanced(makeForkGeo(), mats.steel, forkItems, { name: 'forks' }));
  g.add(instanced(makeKnifeGeo(), mats.steel, knifeItems, { name: 'knives' }));
  g.add(instanced(makeSpoonGeo(), mats.steel, spoonItems, { name: 'spoons' }));
  // --- именные карточки-домики: имя с двух сторон, лицом к гостю
  const cardGeo = makeCardGeo();
  const side = { frontL: 1, frontR: -1, backL: 1, backR: -1, headL: 1, headR: -1 };
  const cards = new T.Group(); cards.name = 'name-cards'; g.add(cards);
  TABLE.seats.forEach((s, idx) => {
    const sgn = side[s.id] || 1;
    const lx = sgn * 0.238, lz = 0.118;
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    const tex = canvasTexture(384, 208, (gg, W, H, canvas) => paintCard(gg, W, H, s.name, idx), { name: 'card-' + s.id, anisotropy: aniso });
    const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.3 });
    const card = mesh(cardGeo, mat, 'name-card-' + s.id, false, true);
    card.position.set(s.plate[0] + lx * c + lz * sn, ITEM_Y + 0.0008, s.plate[1] - lx * sn + lz * c);
    card.rotation.y = s.yaw + Math.PI;
    cards.add(card);
  });
}

// ===========================================================================
// Бокалы для шампанского: тонконогие флейты, золотистое вино, пена и пузырьки.
const FLUTE_GLASS = [
  [0.000, 0.0025], [0.020, 0.0025], [0.035, 0.0040], [0.035, 0.0070], [0.030, 0.0095], [0.012, 0.0140], [0.0062, 0.0240], [0.0055, 0.0500], [0.0085, 0.0600],
  [0.0055, 0.0700], [0.0055, 0.0810], [0.0090, 0.0910], [0.0200, 0.1040], [0.0280, 0.1240], [0.0305, 0.1500], [0.0302, 0.1740], [0.0272, 0.1960], [0.0225, 0.2160],
];
const FLUTE_LIQUID = [
  [0.000, 0.0940], [0.0060, 0.0940], [0.0155, 0.0990], [0.0225, 0.1110], [0.0270, 0.1310],
  [0.0290, 0.1540], [0.0288, 0.1720], [0.0278, 0.1780], [0.000, 0.1780],
];
const FLUTE_FOAM = [[0.000, 0.0000], [0.0235, 0.0000], [0.0272, 0.0008], [0.0276, 0.0026], [0.0230, 0.0042], [0.0100, 0.0050], [0.000, 0.0052]];
const FLUTE_R = [[0.094, 0.006], [0.099, 0.0155], [0.111, 0.0225], [0.131, 0.0270], [0.154, 0.0290], [0.172, 0.0288], [0.178, 0.0278]];
function liquidRadius(y) {
  if (y <= FLUTE_R[0][0]) return FLUTE_R[0][1];
  for (let i = 1; i < FLUTE_R.length; i += 1) {
    if (y <= FLUTE_R[i][0]) { const a = FLUTE_R[i - 1], b = FLUTE_R[i]; return lerp(a[1], b[1], (y - a[0]) / (b[0] - a[0])); }
  }
  return FLUTE_R[FLUTE_R.length - 1][1];
}

function buildFlutes(group, mats) {
  const g = new T.Group(); g.name = 'flutes'; group.add(g);
  mats.fluteGlass = new T.MeshPhysicalMaterial({ color: 0xf1f8ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.7, clearcoat: 1, clearcoatRoughness: 0.04 });
  const liquidMat = new T.MeshPhysicalMaterial({ color: 0xf0c869, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.88, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.1, emissive: 0x3d2a05, emissiveIntensity: 0.28 });
  const foamMat = new T.MeshStandardMaterial({ color: 0xfff1d0, roughness: 0.66, metalness: 0, emissive: 0x6b4a1c, emissiveIntensity: 0.45 });
  const glassGeo = mergeGeos([latheGeo(FLUTE_GLASS, 18), placed(new T.TorusGeometry(0.0225, 0.0014, 4, 18), [0, 0.2160, 0], [Math.PI / 2, 0, 0])]);
  const liquidGeo = latheGeo(FLUTE_LIQUID, 16);
  const foamGeo = latheGeo(FLUTE_FOAM, 14);
  const list = [];
  const perFlute = 9;
  const rng = makeRng(909);
  const bubbleData = [];
  for (let i = 0; i < TABLE.flutes.length; i += 1) {
    const f = TABLE.flutes[i];
    const fg = new T.Group(); fg.name = 'flute-' + f.id; fg.position.set(f.pos[0], ITEM_Y, f.pos[1]); g.add(fg);
    const glass = mesh(glassGeo, mats.fluteGlass, 'flute-glass-' + f.id, true, false); glass.renderOrder = 6; fg.add(glass);
    const liquid = mesh(liquidGeo, liquidMat, 'flute-champagne-' + f.id, false, false); liquid.renderOrder = 3; fg.add(liquid);
    const foam = mesh(foamGeo, foamMat, 'flute-foam-' + f.id, false, false); foam.position.y = 0.1775; foam.renderOrder = 4; fg.add(foam);
    const glow = glowSprite(0xffc879, 0.32, 0.0, { name: 'flute-glow-' + f.id, renderOrder: 10 });
    glow.position.set(0, 0.132, 0.004); glow.visible = false; fg.add(glow);
    list.push({ id: f.id, x: f.pos[0], z: f.pos[1], group: fg, glow });
    for (let j = 0; j < perFlute; j += 1) bubbleData.push({ ang: rng() * TAU, rad: 0.16 + 0.64 * rng(), phase: rng(), speed: 0.15 + 0.11 * rng(), spin: (rng() - 0.5) * 2.4, size: 0.0021 + 0.0022 * rng() });
  }
  // пузырьки: один InstancedMesh на все бокалы (позиции считаются в update)
  const bubbleMat = new T.MeshBasicMaterial({ color: 0xfff1c2, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false });
  const bubbles = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), bubbleMat, list.length * perFlute);
  bubbles.name = 'champagne-bubbles'; bubbles.frustumCulled = false; bubbles.renderOrder = 5;
  bubbles.instanceMatrix.setUsage(T.DynamicDrawUsage);
  g.add(bubbles);
  return { list, bubbles, bubbleData, perFlute, liquidMat, foamMat, liquidRadius };
}

// ===========================================================================
// Свечи: латунное блюдце, стеклянный стаканчик, воск с оплывшим краем, пламя и ореол.
const CANDLE_SAUCER = [[0.000, 0.000], [0.045, 0.000], [0.056, 0.003], [0.060, 0.008], [0.058, 0.013], [0.048, 0.016], [0.036, 0.017], [0.030, 0.019], [0.028, 0.022], [0.000, 0.022]];
const CANDLE_CUP = [[0.031, 0.000], [0.035, 0.008], [0.036, 0.030], [0.036, 0.068], [0.038, 0.086], [0.0368, 0.087], [0.0345, 0.068], [0.034, 0.030], [0.032, 0.012], [0.025, 0.006], [0.000, 0.006]];
const CANDLE_FLAME = [[0.000, 0.000], [0.006, 0.004], [0.010, 0.012], [0.0105, 0.022], [0.008, 0.032], [0.004, 0.040], [0.000, 0.048]];

function makeWaxGeo() {
  const geo = latheGeo([[0.000, 0.000], [0.0245, 0.0000], [0.0262, 0.0050], [0.0262, 0.0500], [0.0250, 0.0600], [0.0235, 0.0640], [0.0200, 0.0630], [0.000, 0.0645]], 14);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > 0.048) { const a = Math.atan2(z, x); p.setY(i, y + 0.0032 * Math.sin(a * 3 + 0.5) + 0.0016 * Math.sin(a * 2 - 0.8)); }
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCandles(group, mats) {
  const g = new T.Group(); g.name = 'candles'; group.add(g);
  const spots = TABLE.candles;
  const glassMat = new T.MeshPhysicalMaterial({ color: 0xffe6bf, roughness: 0.07, metalness: 0, transparent: true, opacity: 0.26, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.06 });
  const waxMat = new T.MeshStandardMaterial({ color: 0xf3e6c8, roughness: 0.52, metalness: 0, emissive: 0x6a3c12, emissiveIntensity: 0.34 });
  const wickMat = new T.MeshStandardMaterial({ color: 0x2a1b11, roughness: 0.95 });
  const flameMat = new T.MeshBasicMaterial({ color: 0xffd88f, toneMapped: false, transparent: true, opacity: 0.96, depthWrite: false, side: T.DoubleSide });
  const saucerGeo = latheGeo(CANDLE_SAUCER, 16);
  const cupGeo = latheGeo(CANDLE_CUP, 16);
  const waxGeo = makeWaxGeo();
  const wickGeo = new T.CylinderGeometry(0.0016, 0.0022, 0.014, 5);
  const flameGeo = latheGeo(CANDLE_FLAME, 10);
  const sitems = [], citems = [], witems = [], kItems = [];
  const list = [];
  spots.forEach((p, i) => {
    sitems.push({ pos: [p[0], ITEM_Y, p[1]] });
    citems.push({ pos: [p[0], ITEM_Y + 0.020, p[1]] });
    witems.push({ pos: [p[0], ITEM_Y + 0.030, p[1]] });
    kItems.push({ pos: [p[0], ITEM_Y + 0.100, p[1]] });
    const flame = mesh(flameGeo, flameMat, 'candle-flame-' + i, false, false);
    flame.position.set(p[0], ITEM_Y + 0.101, p[1]); flame.renderOrder = 8; g.add(flame);
    const glow = glowSprite(0xffb35c, 0.32, 0.56, { name: 'candle-glow-' + i, pos: [p[0], ITEM_Y + 0.125, p[1]], renderOrder: 9 });
    g.add(glow);
    list.push({ flame, glow, phase: i * 2.17 + 0.4 });
  });
  g.add(instanced(saucerGeo, mats.brass, sitems, { name: 'candle-saucers', cast: true }));
  const cupMesh = instanced(cupGeo, glassMat, citems, { name: 'candle-cups' }); cupMesh.renderOrder = 6; g.add(cupMesh);
  g.add(instanced(waxGeo, waxMat, witems, { name: 'candle-wax', cast: true }));
  g.add(instanced(wickGeo, wickMat, kItems, { name: 'candle-wicks' }));
  // один тёплый локальный источник на модуль (без теней), мерцает вместе с пламенем
  const light = new T.PointLight(0xffb066, 1.66, 2.8, 2);
  light.name = 'candle-light'; light.position.set(CX, ITEM_Y + 0.60, 0.49); light.castShadow = false;
  g.add(light);
  return { list, light };
}

// ===========================================================================
// Декор: соль и перец, хрустальная вазочка с хвойной веточкой.
function buildDecor(group, mats) {
  const g = new T.Group(); g.name = 'table-decor'; group.add(g);
  // --- соль и перец (стеклянные солонки со стальными крышками)
  const spots = [[1.035, 0.585], [1.106, 0.553]];
  mats.shakerGlass = new T.MeshPhysicalMaterial({ color: 0xe9f3f4, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.30, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.5, clearcoat: 1 });
  const bodyGeo = latheGeo([[0.000, 0.002], [0.021, 0.002], [0.0235, 0.006], [0.0235, 0.050], [0.0205, 0.060], [0.0150, 0.065], [0.0138, 0.072]], 14);
  const capGeo = mergeGeos([
    placed(new T.CylinderGeometry(0.0158, 0.0168, 0.014, 12), [0, 0.076, 0]),
    placed(new T.SphereGeometry(0.0158, 12, 6), [0, 0.083, 0], [0, 0, 0], [1, 0.55, 1]),
  ]);
  const bits = spots.map((p) => ({ pos: [p[0], ITEM_Y, p[1]] }));
  const bodyMesh = instanced(bodyGeo, mats.shakerGlass, bits, { name: 'shakers-glass' }); bodyMesh.renderOrder = 5; g.add(bodyMesh);
  g.add(instanced(capGeo, mats.steel, spots.map((p) => ({ pos: [p[0], ITEM_Y, p[1]] })), { name: 'shakers-caps', cast: true }));
  const fillMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 });
  g.add(instanced(new T.CylinderGeometry(0.0192, 0.0192, 0.040, 12), fillMat, [
    { pos: [spots[0][0], ITEM_Y + 0.029, spots[0][1]], color: 0xf3eee1 },
    { pos: [spots[1][0], ITEM_Y + 0.029, spots[1][1]], color: 0x3a2e27 },
  ], { name: 'shakers-fill' }));
  // --- вазочка с хвойной веточкой у левого края
  const vx = -0.47, vz = 0.72;
  const vaseMat = new T.MeshPhysicalMaterial({ color: 0xeaf5f6, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.30, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.04 });
  const vase = mesh(latheGeo([[0.000, 0.000], [0.028, 0.000], [0.033, 0.004], [0.038, 0.018], [0.044, 0.040], [0.042, 0.058], [0.028, 0.074], [0.021, 0.086], [0.028, 0.100], [0.032, 0.105], [0.029, 0.106]], 16), vaseMat, 'vase-glass', false, false);
  vase.position.set(vx, ITEM_Y, vz); vase.renderOrder = 5; g.add(vase);
  // веточки: три изогнутых стебля + инстансированные иголки
  const curveDefs = [
    [[0.0, 0.070, 0.0], [0.008, 0.150, -0.004], [0.030, 0.225, 0.008], [0.056, 0.286, 0.024]],
    [[-0.004, 0.070, 0.0], [-0.016, 0.150, 0.002], [-0.042, 0.215, -0.008], [-0.066, 0.252, -0.022]],
    [[0.002, 0.070, 0.002], [0.018, 0.145, 0.014], [0.040, 0.196, 0.038], [0.072, 0.228, 0.066]],
  ];
  const stemParts = [], needleItems = [];
  const rng = makeRng(4411);
  const dummy = new T.Object3D();
  const yAxis = new T.Vector3(0, 1, 0);
  for (const def of curveDefs) {
    const curve = new T.CatmullRomCurve3(def.map((p) => new T.Vector3(p[0], p[1], p[2])));
    stemParts.push(new T.TubeGeometry(curve, 8, 0.0028, 4, false));
    for (let k = 0; k < 9; k += 1) {
      const tt = 0.26 + (k / 8) * 0.74;
      const p = curve.getPoint(tt), tan = curve.getTangent(tt).normalize();
      for (let n = 0; n < 4; n += 1) {
        const a = n * (TAU / 4) + k * 0.9 + rng() * 0.7;
        const dir = new T.Vector3(tan.x * 0.42 + Math.cos(a) * 0.85, 0.42 + tan.y * 0.3, tan.z * 0.42 + Math.sin(a) * 0.85).normalize();
        dummy.position.copy(p).addScaledVector(dir, 0.019 + rng() * 0.004);
        dummy.quaternion.setFromUnitVectors(yAxis, dir);
        dummy.scale.set(1, 0.80 + rng() * 0.45, 1);
        dummy.updateMatrix();
        const col = [0x2c563a, 0x386947, 0x24482f, 0x417451][Math.floor(rng() * 4) % 4];
        needleItems.push({ matrix: dummy.matrix.clone(), color: col });
      }
    }
  }
  const sprig = new T.Group(); sprig.name = 'pine-sprig'; sprig.position.set(vx, ITEM_Y, vz); g.add(sprig);
  sprig.add(mesh(mergeGeos(stemParts), new T.MeshStandardMaterial({ color: 0x5b4029, roughness: 0.9, metalness: 0 }), 'sprig-stems', false, true));
  const needleGeo = new T.ConeGeometry(0.0034, 0.044, 4, 1, false);
  const needles = instanced(needleGeo, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, side: T.DoubleSide }), needleItems, { name: 'sprig-needles' });
  sprig.add(needles);
}

// ===========================================================================
// Материалы модуля (на основе общих + локальные вариации).
function buildMaterials(M) {
  const std = (p) => new T.MeshStandardMaterial(p);
  const woodBase = M.walnut || std({ color: 0x4d2e1c, roughness: 0.56 });
  const oakBase = M.oak || std({ color: 0x8a5a34, roughness: 0.6 });
  const brassBase = M.brass || std({ color: 0xc39a55, metalness: 0.72, roughness: 0.3 });
  const goldBase = M.gold || std({ color: 0xd9ad6a, metalness: 0.7, roughness: 0.3 });
  const tint = (base, hex, extra = {}) => { const m = base.clone(); if (hex !== null && m.color) m.color.setHex(hex); Object.assign(m, extra); return m; };
  return {
    woodTop: tint(oakBase, 0xd9b488, { roughness: 0.48 }),
    woodFrame: tint(woodBase, 0xe6c39c, { roughness: 0.44, envMapIntensity: 0.7 }),
    chairWood: tint(woodBase, 0xf2d6b4, { roughness: 0.40, envMapIntensity: 0.8 }),
    brass: tint(brassBase, 0xe0b76a, { metalness: 0.72, roughness: 0.28, envMapIntensity: 1.1 }),
    goldTrim: tint(goldBase, 0xe8c07a, { metalness: 0.68, roughness: 0.30, envMapIntensity: 1.1 }),
    steel: std({ color: 0xd8dbd5, metalness: 0.62, roughness: 0.26, envMapIntensity: 1.2 }),
    cushion: std({ color: 0xffffff, roughness: 0.94, metalness: 0 }),
    napkin: std({ color: 0x2f5848, roughness: 0.95, metalness: 0 }),
  };
}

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

// ===========================================================================
// Сборка модуля и анимация (тост: бокалы приподнимаются и наклоняются к центру).
export function createTable(ctx = {}) {
  const M = ctx.materials || {};
  const aniso = ctx.textures?.anisotropy || 4;
  const group = new T.Group(); group.name = 'table';
  const mats = buildMaterials(M);
  buildFrame(group, mats);
  buildCloth(group, mats, aniso);
  buildRunner(group, mats, aniso);
  buildChairs(group, mats);
  buildPlaceSettings(group, mats, aniso);
  const flutes = buildFlutes(group, mats);
  const candles = buildCandles(group, mats);
  buildDecor(group, mats);

  let glowLevel = 0;
  const _bq = new T.Quaternion(), _bp = new T.Vector3(), _bv = new T.Vector3(), _bs = new T.Vector3(), _bm = new T.Matrix4(), _bAxis = new T.Vector3();

  function update(t, dt, state) {
    const d = Math.min(Math.max(dt || 0.016, 0.0001), 0.05);
    const st = state || {};
    const toastAt = typeof st.toastAt === 'number' ? st.toastAt : -1;
    const elapsed = toastAt < 0 ? -1 : t - toastAt;
    // 0.32–0.58 с — подъём, 1.42–1.78 с — возврат; пик удерживается между ними.
    const up = elapsed < 0 ? 0 : smoothstep(0.32, 0.58, elapsed) * (1 - smoothstep(1.42, 1.78, elapsed));
    const targetGlow = st.newYear ? 1 : (up > 0.02 ? 0.55 * up : 0);
    glowLevel = damp(glowLevel, targetGlow, 2.2, d);
    const energy = Math.max(up, glowLevel * 0.75);

    // ---- бокалы: подъём, лёгкий наклон к центру стола, золотое свечение после полуночи
    flutes.liquidMat.emissiveIntensity = 0.26 + up * 0.55 + glowLevel * 0.28;
    flutes.foamMat.emissiveIntensity = 0.42 + up * 0.85 + glowLevel * 0.40;
    for (let i = 0; i < flutes.list.length; i += 1) {
      const f = flutes.list[i];
      const lift = up * (0.112 + 0.012 * (0.5 + 0.5 * Math.sin(i * 1.9 + 0.7)));
      f.group.position.y = ITEM_Y + lift;
      const dx = CX - f.x, dz = CZ - f.z, len = Math.hypot(dx, dz) || 1;
      _bAxis.set(dz / len, 0, -dx / len);
      f.group.quaternion.setFromAxisAngle(_bAxis, up * (0.15 + 0.022 * Math.sin(i * 2.3 + 0.4)));
      const pulse = 0.86 + 0.14 * Math.sin(t * 2.4 + i * 1.31);
      const gm = f.glow.material;
      gm.opacity = damp(gm.opacity, glowLevel * 0.30 * pulse + up * 0.10, 5, d);
      f.glow.visible = gm.opacity > 0.006;
    }
    // ---- пузырьки: поднимаются в бокале; при тосте ускоряются и укрупняются
    const B = flutes.bubbles, speedK = 1 + up * 1.7 + glowLevel * 0.5;
    let bi = 0;
    for (let i = 0; i < flutes.list.length; i += 1) {
      const f = flutes.list[i];
      _bp.copy(f.group.position); _bq.copy(f.group.quaternion);
      for (let j = 0; j < flutes.perFlute; j += 1) {
        const b = flutes.bubbleData[bi];
        const ph = (b.phase + t * b.speed * speedK) % 1;
        const yy = 0.098 + Math.pow(ph, 0.82) * 0.072;
        const rr = liquidRadius(yy) * b.rad * (0.75 + 0.25 * (1 - ph));
        const a = b.ang + t * b.spin;
        _bv.set(Math.cos(a) * rr, yy, Math.sin(a) * rr).applyQuaternion(_bq).add(_bp);
        const sc = b.size * (0.72 + 0.55 * (1 - ph)) * (1 + energy * 0.32);
        _bs.set(sc, sc, sc);
        _bm.compose(_bv, _bq, _bs);
        B.setMatrixAt(bi, _bm);
        bi += 1;
      }
    }
    B.instanceMatrix.needsUpdate = true;

    // ---- свечи: мерцание пламени, ореола и общего тёплого света
    for (let i = 0; i < candles.list.length; i += 1) {
      const c = candles.list[i];
      const fl = 0.55 * Math.sin(t * 10.7 + c.phase) + 0.28 * Math.sin(t * 17.3 + c.phase * 1.7 + 1.1) + 0.12 * Math.sin(t * 27.9 + c.phase * 0.6);
      c.flame.scale.set(1 + 0.05 * fl, 1 + 0.16 * fl, 1 + 0.05 * fl);
      c.flame.rotation.z = 0.085 * Math.sin(t * 6.9 + c.phase * 2.1) + 0.03 * fl;
      c.flame.rotation.x = 0.05 * Math.sin(t * 4.7 + c.phase);
      c.glow.material.opacity = 0.56 + 0.09 * fl;
      const gs = 0.31 + 0.03 * fl; c.glow.scale.set(gs, gs, 1);
    }
    candles.light.intensity = 1.66 + 0.17 * (0.6 * Math.sin(t * 9.3) + 0.3 * Math.sin(t * 15.1 + 1.2) + 0.1 * Math.sin(t * 24.7 + 0.5));
  }

  const stats = measureStats(group);
  update(0, 0.016, ctx.state || {});
  return { group, update, stats };
}

export default { createTable };
