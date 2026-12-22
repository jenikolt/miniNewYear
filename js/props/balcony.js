// miniNewYear · js/props/balcony.js
// Остеклённый зимний балкон за задней стеной гостиной:
// рамы и остекление, раздвижная дверь, ночной двор, снег и иней,
// 11 банок солений на подоконнике, полке и ящике, гирлянда и локальный свет.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TAU, makeRng, rngRange, clamp, lerp, damp, canvasTexture,
  drawRoundRect, fitText, glowTexture, instanced,
} from '../core/kit.js';
import { WORLD } from '../config.js';

const PI = Math.PI;
const B = WORLD.balcony;
const DOOR = WORLD.balconyDoor;

// Ключевые отметки. Стена гостиной занимает z -3.36..-3.20; её внешняя грань — WALL_Z.
// Балкон: x 2.30..4.80, z -5.55..-3.36, стекло 0.86..2.42, карниз 2.64..2.72.
const X0 = 2.3, X1 = 4.8, Z0 = -5.55, WALL_Z = -3.36;
const FLOOR = 0.045;            // верх пола балкона
const PAR_TOP = 0.845;          // верх тумбы
const SILL_Y = 0.87;            // верх подоконника (на нём стоят банки)
const GLASS0 = 0.915, GLASS1 = 2.39;
const DOOR_L = 2.498, DOOR_R = 4.502;   // створки в закрытом виде
const SLIDE = 0.95;             // ход левой створки вправо
const SASH_Y0 = 0.066, SASH_Y1 = 2.338;
const SHELF_TOPS = [0.545, 1.016, 1.49];
const CRATE_TOP = 0.345;
const SILL_JAR_Y = 0.872;

// Банки. Ровно 11: 4 на подоконнике, 3 на средней полке, 2 на верхней, 2 на ящике.
// s — место, rot — поворот этикетки к зрителю, r/h — радиус и высота.
const JARS = [
  { name: 'ОГУРЦЫ', sub: '2026', kind: 'pickle', s: 'sill', x: 2.93, z: -5.385, h: 0.3, r: 0.083, lid: 'gold', rot: 0.14 },
  { name: 'ТОМАТЫ', sub: '2026', kind: 'tomato', s: 'sill', x: 3.44, z: -5.385, h: 0.268, r: 0.08, lid: 'gold', rot: 0.2 },
  { name: 'ГРИБЫ', sub: '2026', kind: 'mushroom', s: 'sill', x: 3.94, z: -5.385, h: 0.244, r: 0.079, lid: 'white', rot: 0.12 },
  { name: 'КОМПОТ', sub: '2026', kind: 'compote', s: 'sill', x: 4.56, z: -5.385, h: 0.312, r: 0.081, lid: 'gold', rot: 0.16 },
  { name: 'ОГУРЦЫ', sub: '2026', kind: 'pickle', s: 'mid', x: 2.6, z: -4.56, h: 0.286, r: 0.081, lid: 'gold', rot: 1.22 },
  { name: 'ЛЕЧО', sub: '2026', kind: 'lecho', s: 'mid', x: 2.6, z: -4.86, h: 0.266, r: 0.082, lid: 'gold', rot: 1.3 },
  { name: 'АССОРТИ', sub: '2026', kind: 'assorted', s: 'mid', x: 2.6, z: -5.14, h: 0.29, r: 0.08, lid: 'gold', rot: 1.26 },
  { name: 'ВАРЕНЬЕ', sub: 'малина', kind: 'jam', s: 'top', x: 2.6, z: -4.64, h: 0.246, r: 0.073, lid: 'cloth', rot: 1.24 },
  { name: 'СЛИВА', sub: '2026', kind: 'plum', s: 'top', x: 2.6, z: -5.02, h: 0.262, r: 0.077, lid: 'white', rot: 1.3 },
  { name: 'КАБАЧКИ', sub: '2026', kind: 'squash', s: 'crate', x: 3.17, z: -4.36, h: 0.272, r: 0.079, lid: 'gold', rot: 0.04 },
  { name: 'ВАРЕНЬЕ', sub: 'смородина', kind: 'jam2', s: 'crate', x: 3.53, z: -4.39, h: 0.238, r: 0.072, lid: 'cloth', rot: 0.12 },
];
const JAR_BASE = { sill: SILL_JAR_Y, mid: SHELF_TOPS[1] + 0.001, top: SHELF_TOPS[2] + 0.001, crate: CRATE_TOP + 0.006 };

// ---------------------------------------------------------------------------
// Мелкие помощники для склейки геометрии: меньше draw calls, больше деталей.
function boxGeo(w, h, d, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}
function addBox(list, w, h, d, x, y, z) { list.push(boxGeo(w, h, d, x, y, z)); }
function addBar(list, x0, x1, y0, y1, z0, z1) {
  addBox(list, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
function merged(parent, list, material, name, cast = false) {
  if (!list.length) return null;
  const geo = mergeGeometries(list, false) || list[0];
  if (geo !== list[0]) list.forEach((g) => g.dispose());
  const m = new THREE.Mesh(geo, material);
  m.name = name; m.castShadow = cast; m.receiveShadow = true;
  parent.add(m);
  return m;
}
// Плоскость с переназначенными UV (атлас инея: две ячейки 512×512).
function paneGeo(w, h, x, y, z, yaw, u0 = 0, v0 = 0, u1 = 1, v1 = 1, mirror = false, flipV = false) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    const u = mirror ? 1 - uv.getX(i) : uv.getX(i);
    const v = flipV ? 1 - uv.getY(i) : uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
  if (yaw) g.rotateY(yaw);
  g.translate(x, y, z);
  return g;
}
function vcol(geo, hex) { // вершинный цвет для общего меша жидкостей
  const c = new THREE.Color(hex); const n = geo.attributes.position.count; const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// ---------------------------------------------------------------------------
// Текстуры: дерево, крашеные панели, иней, ночной двор, этикетки.
function grainTexture(seed, base, light, dark, planks = 0, name = 'wood') {
  return canvasTexture(256, 256, (g, W, H) => {
    const rng = makeRng(seed);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 80; i += 1) {
      const x = rng() * W, amp = 1.5 + rng() * 6, ph = rng() * TAU;
      g.beginPath();
      for (let y = -8; y <= H + 8; y += 14) g.lineTo(x + Math.sin(y * 0.024 + ph) * amp + Math.sin(y * 0.007 + ph) * amp * 0.5, y);
      g.strokeStyle = i % 3 === 0 ? light : dark; g.globalAlpha = 0.06 + rng() * 0.22; g.lineWidth = 0.6 + rng() * 2.4; g.stroke();
    }
    g.globalAlpha = 1;
    if (planks) {
      for (let k = 0; k <= planks; k += 1) {
        const x = (k / planks) * W;
        g.fillStyle = 'rgba(34,20,10,.62)'; g.fillRect(x - 1.2, 0, 2.4, H);
        g.fillStyle = 'rgba(255,238,210,.22)'; g.fillRect(x + 1.5, 0, 1.1, H);
      }
      for (let k = 0; k < planks; k += 1) { g.fillStyle = k % 2 ? 'rgba(255,240,215,.035)' : 'rgba(30,16,8,.045)'; g.fillRect((k / planks) * W, 0, W / planks, H); }
    }
    for (let t = 0; t < 3; t += 1) {
      const kx = rng() * W, ky = rng() * H;
      for (let r = 5; r > 0; r -= 1) { g.beginPath(); g.ellipse(kx, ky, r * 6, r * 2.6, .3, 0, TAU); g.strokeStyle = dark; g.globalAlpha = 0.12; g.lineWidth = 1.3; g.stroke(); }
      g.globalAlpha = 1;
    }
    for (let i = 0; i < 300; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,245,225,.03)' : 'rgba(20,10,4,.04)'; g.fillRect(rng() * W, rng() * H, 1 + rng() * 8, 1); }
  }, { wrap: true, anisotropy: 4, name });
}

// Иней: атлас 2×512×512. Веточки-перья, кристаллы, крупа по краям; центр прозрачный.
function makeFrostAtlas() {
  return canvasTexture(1024, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    for (let v = 0; v < 2; v += 1) {
      const rng = makeRng(911 + v * 137);
      g.save(); g.beginPath(); g.rect(v * 512, 0, 512, 512); g.clip(); g.translate(v * 512, 0);
      const edge = (x0, y0, x1, y1, rx, ry, rw, rh, a) => {
        const gr = g.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, 'rgba(226,243,255,' + a + ')'); gr.addColorStop(1, 'rgba(226,243,255,0)');
        g.fillStyle = gr; g.fillRect(rx, ry, rw, rh);
      };
      edge(0, 0, 0, 96, 0, 0, 512, 96, 0.62); edge(0, 512, 0, 414, 0, 404, 512, 108, 0.7);
      edge(0, 0, 62, 0, 0, 0, 62, 512, 0.52); edge(512, 0, 450, 0, 450, 0, 62, 512, 0.52);
      for (const [cx, cy] of [[0, 0], [512, 0], [0, 512], [512, 512]]) {
        const rg = g.createRadialGradient(cx, cy, 0, cx, cy, 118);
        rg.addColorStop(0, 'rgba(240,250,255,.62)'); rg.addColorStop(.5, 'rgba(214,238,255,.24)'); rg.addColorStop(1, 'rgba(210,235,255,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, 118, 0, TAU); g.fill();
      }
      g.lineCap = 'round'; g.shadowColor = 'rgba(180,220,255,.35)'; g.shadowBlur = 3;
      const branch = (x, y, a, len, w, depth) => {
        const bend = (rng() - .5) * .55;
        const x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len;
        const mx = x + Math.cos(a + bend * .5) * len * .55, my = y + Math.sin(a + bend * .5) * len * .55;
        g.strokeStyle = 'rgba(230,246,255,' + (0.2 + depth * 0.075) + ')'; g.lineWidth = w;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
        if (depth > 0) {
          const n = 2 + Math.floor(rng() * 2);
          for (let k = 1; k <= n; k += 1) {
            const t = k / (n + 1);
            const px = x + Math.cos(a + bend * t) * len * t, py = y + Math.sin(a + bend * t) * len * t;
            for (const side of [-1, 1]) branch(px, py, a + side * (0.55 + rng() * 0.42), len * (0.3 + rng() * 0.16), w * .62, depth - 1);
          }
        }
      };
      branch(0, 512, -0.74, 104, 4.6, 2); branch(34, 512, -1.2, 66, 3.4, 1);
      branch(512, 0, 2.42, 96, 4.2, 2); branch(512, 150, 2.9, 60, 3.2, 1);
      branch(0, 215, 0.42, 64, 3.2, 1); branch(512, 512, 3.92, 78, 3.8, 1);
      branch(120, 0, 1.48, 56, 3.0, 1);
      const crystal = (cx, cy, rad, rot) => {
        g.save(); g.translate(cx, cy); g.rotate(rot);
        g.strokeStyle = 'rgba(236,249,255,.56)'; g.lineWidth = 1.5;
        for (let k = 0; k < 6; k += 1) {
          g.rotate(TAU / 6);
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -rad); g.stroke();
          for (const t of [.44, .7]) { g.beginPath(); g.moveTo(0, -rad * t); g.lineTo(rad * .2, -rad * (t + .17)); g.moveTo(0, -rad * t); g.lineTo(-rad * .2, -rad * (t + .17)); g.stroke(); }
        }
        g.fillStyle = 'rgba(245,252,255,.6)'; g.beginPath(); g.arc(0, 0, rad * .14, 0, TAU); g.fill();
        g.restore();
      };
      for (const [cx, cy, rr] of [[44, 62, 19], [452, 54, 23], [36, 408, 22], [466, 432, 25], [112, 30, 12], [408, 488, 15], [486, 246, 13], [12, 250, 14], [252, 490, 11], [300, 24, 10], [200, 54, 8], [468, 158, 10], [40, 158, 9]]) crystal(cx, cy, rr, rng() * TAU);
      for (let i = 0; i < 170; i += 1) {
        const side = rng(); let x, y;
        if (side < .25) { x = rng() * 512; y = rng() * 56; } else if (side < .5) { x = rng() * 512; y = 454 + rng() * 58; } else if (side < .75) { x = rng() * 54; y = rng() * 512; } else { x = 456 + rng() * 56; y = rng() * 512; }
        g.fillStyle = 'rgba(235,248,255,' + (0.18 + rng() * .42) + ')'; g.beginPath(); g.arc(x, y, .5 + rng() * 1.4, 0, TAU); g.fill();
      }
      g.shadowBlur = 0;
      // очищаем середину: центр стекла остаётся почти прозрачным
      g.globalCompositeOperation = 'destination-out';
      const clear = g.createRadialGradient(256, 256, 30, 256, 256, 255);
      clear.addColorStop(0, 'rgba(0,0,0,1)'); clear.addColorStop(.56, 'rgba(0,0,0,.92)'); clear.addColorStop(.82, 'rgba(0,0,0,.45)'); clear.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = clear; g.fillRect(0, 0, 512, 512);
      g.globalCompositeOperation = 'source-over';
      g.restore();
    }
  }, { wrap: false, anisotropy: 4, name: 'frost-atlas' });
}

// Этикетки банок + трафарет ящика: атлас 4×3 ячейки по 256 px.
const INK = { pickle: '#38401f', tomato: '#5a2618', mushroom: '#3e3324', compote: '#5c3a17', lecho: '#5a2414', assorted: '#3f3a20', jam: '#4c1b22', jam2: '#3b1d30', plum: '#3d2233', squash: '#3e4220' };
function drawLabelCell(g, ox, oy, jar, idx, rng) {
  const ink = INK[jar.kind] || '#3e2c1c';
  const bg = g.createLinearGradient(ox, oy, ox + 256, oy + 256);
  bg.addColorStop(0, '#f6ebd0'); bg.addColorStop(.5, '#eddfc2'); bg.addColorStop(1, '#dcc9a4');
  drawRoundRect(g, ox + 7, oy + 7, 242, 242, 18); g.fillStyle = bg; g.fill();
  g.save(); drawRoundRect(g, ox + 7, oy + 7, 242, 242, 18); g.clip();
  for (let i = 0; i < 70; i += 1) { g.fillStyle = rng() < .5 ? 'rgba(90,60,30,.06)' : 'rgba(255,252,236,.12)'; g.fillRect(ox + rng() * 256, oy + rng() * 256, 1 + rng() * 24, 1 + rng() * 2); }
  g.strokeStyle = 'rgba(86,56,28,.3)'; g.lineWidth = 5; drawRoundRect(g, ox + 10, oy + 10, 236, 236, 16); g.stroke();
  g.restore();
  g.strokeStyle = ink; g.globalAlpha = .72; g.lineWidth = 3.2; drawRoundRect(g, ox + 21, oy + 21, 214, 214, 12); g.stroke();
  g.lineWidth = 1.1; g.globalAlpha = .45; drawRoundRect(g, ox + 28, oy + 28, 200, 200, 8); g.stroke(); g.globalAlpha = 1;
  // верхняя веточка с листиками
  g.strokeStyle = ink; g.lineWidth = 2.2; g.globalAlpha = .72;
  g.beginPath(); g.moveTo(ox + 86, oy + 58); g.quadraticCurveTo(ox + 128, oy + 43, ox + 170, oy + 58); g.stroke();
  g.beginPath(); g.arc(ox + 128, oy + 48, 3.8, 0, TAU); g.fillStyle = ink; g.fill();
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(ox + 128 + s * 25, oy + 53, 8, 3.2, s * .55, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  // название (подбираем кегль) и лёгкий рукописный наклон
  const size = fitText(g, jar.name, 202, 'italic 700 {s}px Georgia, "Palatino Linotype", serif', 68, 30);
  g.font = 'italic 700 ' + size + 'px Georgia, "Palatino Linotype", serif';
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(ox + 128, oy + 124 + (idx % 2 ? 1 : -1)); g.rotate(((idx % 3) - 1) * 0.016); g.fillText(jar.name, 0, 0); g.restore();
  g.strokeStyle = ink; g.globalAlpha = .55; g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(ox + 56, oy + 158); g.quadraticCurveTo(ox + 128, oy + 167, ox + 200, oy + 158); g.stroke(); g.globalAlpha = 1;
  g.font = 'italic 500 34px Georgia, "Palatino Linotype", serif'; g.fillStyle = ink; g.globalAlpha = .88;
  g.fillText(jar.sub, ox + 128, oy + 190); g.globalAlpha = 1;
  for (const s of [-1, 1]) { g.beginPath(); g.arc(ox + 128 + s * 64, oy + 190, 2.6, 0, TAU); g.fillStyle = ink; g.fill(); }
  // маленькая звёздочка-печать в уголке
  g.save(); g.translate(ox + 212, oy + 50); g.rotate(.3); g.strokeStyle = ink; g.globalAlpha = .55; g.lineWidth = 1.6;
  for (let k = 0; k < 4; k += 1) { g.rotate(PI / 4); g.beginPath(); g.moveTo(0, -8); g.lineTo(0, 8); g.stroke(); }
  g.restore(); g.globalAlpha = 1;
}
function drawCrateSign(g, ox, oy) {
  const bg = g.createLinearGradient(ox, oy, ox + 256, oy + 256);
  bg.addColorStop(0, '#ecdfc1'); bg.addColorStop(1, '#d4bf99');
  drawRoundRect(g, ox + 7, oy + 32, 242, 192, 12); g.fillStyle = bg; g.fill();
  g.strokeStyle = '#4a2d16'; g.globalAlpha = .7; g.lineWidth = 5; drawRoundRect(g, ox + 14, oy + 39, 228, 178, 9); g.stroke();
  g.lineWidth = 1.4; g.globalAlpha = .45; drawRoundRect(g, ox + 23, oy + 48, 210, 160, 6); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = '#462a14'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 55px Georgia, "Palatino Linotype", serif';
  g.fillText('СОЛЕНЬЯ', ox + 128, oy + 108);
  g.font = '700 38px Georgia, "Palatino Linotype", serif';
  g.fillText('· 2026 ·', ox + 128, oy + 158);
  // пара веточек-огуречных завитков
  g.strokeStyle = '#5c3d20'; g.lineWidth = 2.4; g.globalAlpha = .6;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(ox + 128 + s * 78, oy + 83); g.quadraticCurveTo(ox + 128 + s * 96, oy + 70, ox + 128 + s * 100, oy + 86); g.stroke(); }
  g.globalAlpha = 1;
}
function makeLabelAtlas() {
  return canvasTexture(1024, 768, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const rng = makeRng(777);
    JARS.forEach((jar, i) => drawLabelCell(g, (i % 4) * 256, Math.floor(i / 4) * 256, jar, i, rng));
    drawCrateSign(g, 3 * 256, 2 * 256);
  }, { wrap: false, anisotropy: 4, name: 'jar-labels-atlas' });
}

// ---------------------------------------------------------------------------
// Ночной двор за стеклом: небо, луна, заснеженные крыши, ёлки, фонарь и поле.
function drawNight(g, W, H) {
  const rng = makeRng(20271231);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#030612'); sky.addColorStop(.3, '#071324'); sky.addColorStop(.52, '#10243c');
  sky.addColorStop(.64, '#2b405c'); sky.addColorStop(.71, '#43536c'); sky.addColorStop(.755, '#243349');
  sky.addColorStop(.82, '#132033'); sky.addColorStop(1, '#070c15');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);

  // звёзды
  for (let i = 0; i < 470; i += 1) {
    const x = rng() * W, y = Math.pow(rng(), 1.25) * H * .6;
    const rad = Math.pow(rng(), 3) * 2 + .35;
    g.globalAlpha = .22 + rng() * .7; g.fillStyle = rng() < .16 ? '#ffe6bd' : '#dce9ff';
    g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    if (rad > 1.5) { g.globalAlpha = .22; g.fillRect(x - 6, y - .5, 12, 1); g.fillRect(x - .5, y - 6, 1, 12); }
  }
  g.globalAlpha = 1;
  // млечная дымка
  g.save(); g.translate(W * .34, H * .25); g.rotate(-.52);
  const mw = g.createRadialGradient(0, 0, 10, 0, 0, W * .4);
  mw.addColorStop(0, 'rgba(140,170,220,.14)'); mw.addColorStop(1, 'rgba(80,110,170,0)');
  g.fillStyle = mw; g.beginPath(); g.ellipse(0, 0, W * .46, H * .085, 0, 0, TAU); g.fill(); g.restore();
  // зарево над посёлком
  const hz = g.createRadialGradient(W * .4, H * .74, 20, W * .4, H * .74, W * .48);
  hz.addColorStop(0, 'rgba(255,197,120,.25)'); hz.addColorStop(.45, 'rgba(220,150,90,.10)'); hz.addColorStop(1, 'rgba(120,120,160,0)');
  g.fillStyle = hz; g.fillRect(0, H * .42, W, H * .42);

  // луна
  const mx = W * .335, my = H * .615, mr = 46;
  let rg = g.createRadialGradient(mx, my, mr * .5, mx, my, 300);
  rg.addColorStop(0, 'rgba(255,238,196,.6)'); rg.addColorStop(.16, 'rgba(246,228,186,.28)'); rg.addColorStop(.45, 'rgba(178,203,236,.1)'); rg.addColorStop(1, 'rgba(110,150,210,0)');
  g.fillStyle = rg; g.beginPath(); g.arc(mx, my, 300, 0, TAU); g.fill();
  const moon = g.createRadialGradient(mx - 16, my - 16, 4, mx, my, mr);
  moon.addColorStop(0, '#fffaea'); moon.addColorStop(.7, '#f4e9c8'); moon.addColorStop(1, '#d9c89d');
  g.fillStyle = moon; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
  g.fillStyle = 'rgba(180,166,128,.3)';
  for (const [dx, dy, rr] of [[-18, -8, 8], [10, 12, 11], [18, -16, 5], [-9, 20, 6], [2, -24, 4]]) { g.beginPath(); g.arc(mx + dx, my + dy, rr, 0, TAU); g.fill(); }
  for (let i = 0; i < 7; i += 1) {
    const cy = H * .53 + i * 9 + rng() * 8, cx = W * .12 + rng() * W * .5, rw = 90 + rng() * 180;
    const cg = g.createRadialGradient(cx, cy, 0, cx, cy, rw);
    cg.addColorStop(0, 'rgba(130,158,196,.14)'); cg.addColorStop(1, 'rgba(130,158,196,0)');
    g.fillStyle = cg; g.beginPath(); g.ellipse(cx, cy, rw, 9 + rng() * 9, 0, 0, TAU); g.fill();
  }

  // силуэт ели с заснеженными лапами
  const fir = (x, base, h, w, col, snowA = .42) => {
    g.fillStyle = col; g.fillRect(x - w * .035, base - h * .2, w * .07, h * .2);
    for (let k = 0; k < 4; k += 1) {
      const yt = base - h + k * h * .17, yb = yt + h * .4, ww = w * (.32 + k * .2);
      g.fillStyle = col; g.beginPath(); g.moveTo(x, yt); g.lineTo(x + ww, yb); g.lineTo(x - ww, yb); g.closePath(); g.fill();
      if (snowA > 0) { g.fillStyle = 'rgba(178,207,232,' + snowA + ')'; g.beginPath(); g.moveTo(x, yt + 2); g.lineTo(x - ww, yb); g.lineTo(x - ww * .62, yb); g.lineTo(x - 2, yt + h * .11); g.closePath(); g.fill(); }
    }
  };
  // изба: брёвна, двускатная крыша со снегом, труба и тёплые окна
  const izba = (cx, base, bw, bh, rh, wins, dim = 1) => {
    const top = base - bh;
    g.fillStyle = '#111a29'; g.fillRect(cx - bw / 2, top, bw, bh);
    g.strokeStyle = 'rgba(92,112,138,.22)'; g.lineWidth = 1;
    for (let y = top + 9; y < base; y += 10) { g.beginPath(); g.moveTo(cx - bw / 2 + 2, y); g.lineTo(cx + bw / 2 - 2, y); g.stroke(); }
    g.fillStyle = '#0a121e';
    g.beginPath(); g.moveTo(cx - bw / 2 - 12, top + 3); g.lineTo(cx, top - rh); g.lineTo(cx + bw / 2 + 12, top + 3); g.closePath(); g.fill();
    g.fillStyle = dim < 1 ? '#7f9bb9' : '#b3cce2';
    g.beginPath(); g.moveTo(cx - bw / 2 - 15, top + 1); g.lineTo(cx, top - rh - 4); g.lineTo(cx + bw / 2 + 15, top + 1); g.lineTo(cx + bw / 2 + 7, top + 8); g.lineTo(cx, top - rh + 9); g.lineTo(cx - bw / 2 - 7, top + 8); g.closePath(); g.fill();
    g.fillStyle = 'rgba(82,110,144,.55)';
    g.beginPath(); g.moveTo(cx, top - rh - 4); g.lineTo(cx + bw / 2 + 15, top + 1); g.lineTo(cx + bw / 2 + 7, top + 8); g.lineTo(cx, top - rh + 9); g.closePath(); g.fill();
    g.fillStyle = '#1d2738'; g.fillRect(cx + bw * .2, top - rh * .85, bw * .09, rh * .55);
    g.fillStyle = '#c7d9e8'; g.fillRect(cx + bw * .185, top - rh * .92, bw * .12, rh * .14);
    const ww = Math.max(11, bw * .085), wh = Math.max(14, bh * .34);
    for (let i = 0; i < wins; i += 1) {
      const wx = cx - bw / 2 + bw * (.14 + i * (.72 / (wins - 1 || 1))) - ww / 2, wy = top + bh * .22;
      const lit = rng() < .72;
      if (lit) { g.shadowColor = 'rgba(255,170,74,.95)'; g.shadowBlur = 18; g.fillStyle = '#ffc56b'; g.fillRect(wx, wy, ww, wh); g.shadowBlur = 0; }
      else { g.fillStyle = '#263a55'; g.fillRect(wx, wy, ww, wh); }
      g.strokeStyle = '#0a111c'; g.lineWidth = 2; g.strokeRect(wx, wy, ww, wh);
      g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh * .48); g.lineTo(wx + ww, wy + wh * .48); g.stroke();
      g.fillStyle = '#c3d8e9'; g.fillRect(wx - 2, wy + wh + 1, ww + 4, 2.4);
      if (lit) { g.fillStyle = 'rgba(255,190,110,.12)'; g.beginPath(); g.ellipse(wx + ww / 2, wy + wh / 2, ww * 1.9, wh * 1.7, 0, 0, TAU); g.fill(); }
    }
  };

  // дальний план: лес и маленькие избы в дымке
  for (let x = -20; x < W + 30; x += 34) fir(x + rng() * 20, 700 + rng() * 12, 48 + rng() * 56, 15 + rng() * 12, '#0b1727', .16);
  izba(228, 698, 90, 34, 20, 2, .4); izba(452, 694, 78, 30, 19, 2, .4); izba(688, 698, 94, 36, 22, 2, .4);
  izba(928, 696, 84, 32, 20, 2, .4); izba(1160, 696, 88, 34, 20, 2, .4); izba(1378, 698, 84, 32, 19, 2, .4);
  // основные избы
  izba(118, 706, 152, 62, 40, 2); izba(334, 712, 176, 70, 46, 3); izba(566, 714, 138, 58, 40, 2);
  izba(800, 710, 196, 72, 50, 3); izba(1036, 706, 172, 64, 44, 2); izba(1272, 712, 152, 58, 38, 2);
  // ели перед домами
  fir(18, 712, 200, 56, '#0a1522', .5); fir(258, 710, 140, 42, '#0b1624', .45);
  fir(438, 712, 172, 50, '#0a1522', .5); fir(622, 712, 190, 54, '#0a1522', .5);
  fir(742, 710, 138, 42, '#0b1624', .42); fir(908, 710, 200, 56, '#0a1522', .5);
  fir(1128, 710, 160, 48, '#0a1624', .45); fir(1212, 712, 212, 60, '#0a1522', .5); fir(1388, 712, 170, 50, '#0a1522', .48);

  // фонарь
  const lx = 712, lby = 722, lty = 590;
  g.fillStyle = '#0c131e'; g.fillRect(lx - 3, lty, 6, lby - lty);
  g.fillRect(lx - 10, lby - 4, 20, 5); g.fillRect(lx - 7, lty + 14, 14, 4);
  g.fillStyle = '#0b111b'; g.beginPath(); g.moveTo(lx - 13, lty + 2); g.lineTo(lx, lty - 14); g.lineTo(lx + 13, lty + 2); g.closePath(); g.fill();
  let lg = g.createRadialGradient(lx, lty + 10, 2, lx, lty + 10, 78);
  lg.addColorStop(0, 'rgba(255,214,140,.85)'); lg.addColorStop(.22, 'rgba(255,180,90,.42)'); lg.addColorStop(1, 'rgba(255,160,70,0)');
  g.fillStyle = lg; g.beginPath(); g.arc(lx, lty + 10, 78, 0, TAU); g.fill();
  g.fillStyle = '#ffe6b0'; g.beginPath(); g.arc(lx, lty + 10, 7, 0, TAU); g.fill();
  g.strokeStyle = '#0c131e'; g.lineWidth = 2; g.strokeRect(lx - 8, lty + 1, 16, 18);

  // снежное поле, тропинка, забор
  const fld = g.createLinearGradient(0, 690, 0, H);
  fld.addColorStop(0, '#314965'); fld.addColorStop(.22, '#243952'); fld.addColorStop(.6, '#142236'); fld.addColorStop(1, '#080f1a');
  g.fillStyle = fld; g.beginPath(); g.moveTo(0, H); g.lineTo(0, 716);
  g.bezierCurveTo(W * .18, 694, W * .3, 722, W * .46, 708);
  g.bezierCurveTo(W * .62, 694, W * .75, 716, W * .88, 702);
  g.bezierCurveTo(W * .95, 696, W * .99, 700, W, 700);
  g.lineTo(W, H); g.closePath(); g.fill();
  g.save(); g.beginPath(); g.moveTo(W * .385, 722); g.bezierCurveTo(W * .42, 770, W * .36, 800, W * .29, H); g.lineTo(W * .48, H); g.bezierCurveTo(W * .5, 800, W * .475, 770, W * .445, 722); g.closePath(); g.fillStyle = 'rgba(190,212,234,.16)'; g.fill(); g.restore();
  for (let i = 0; i < 7; i += 1) { // тёплые блики окон на снегу
    const rx = [110, 330, 560, 800, 1030, 1270, 716][i], ry = [752, 760, 764, 760, 756, 760, 768][i];
    const wg = g.createRadialGradient(rx, ry, 2, rx, ry, 70);
    wg.addColorStop(0, 'rgba(255,188,104,.2)'); wg.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = wg; g.beginPath(); g.ellipse(rx, ry, 80, 20, 0, 0, TAU); g.fill();
  }
  const fence = (x0, x1, y, a) => {
    g.strokeStyle = 'rgba(8,14,24,' + a + ')'; g.fillStyle = 'rgba(8,14,24,' + a + ')';
    g.fillRect(x0, y - 4, x1 - x0, 4); g.fillRect(x0, y - 18, x1 - x0, 3);
    for (let x = x0; x <= x1; x += 27) {
      g.fillRect(x - 3.2, y - 34, 6.4, 36);
      g.fillStyle = 'rgba(178,204,228,' + (a + .25) + ')'; g.beginPath(); g.ellipse(x, y - 35, 5.4, 2.6, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(8,14,24,' + a + ')';
    }
  };
  fence(34, 372, 770, .72); fence(986, 1378, 774, .72); fence(468, 650, 746, .42);
  for (const [sx, sy, sw, sh] of [[60, 810, 110, 18], [300, 836, 150, 22], [560, 802, 90, 14], [830, 828, 140, 20], [1100, 810, 120, 18], [1310, 836, 110, 16]]) {
    g.fillStyle = 'rgba(142,170,200,.12)'; g.beginPath(); g.ellipse(sx, sy, sw, sh, 0, 0, TAU); g.fill();
  }
  for (const [bx, by, bh2] of [[404, 800, 34], [654, 800, 28], [950, 806, 40], [1332, 800, 32]]) fir(bx, by, bh2, 22, '#09131f', .34);
  for (let i = 0; i < 160; i += 1) { g.fillStyle = 'rgba(214,232,250,' + (.2 + rng() * .5) + ')'; g.fillRect(rng() * W, 760 + rng() * 110, .8 + rng() * 1.8, .8 + rng() * 1.8); }

  // маска будущего кадра в окне балкона (UV-кроп 399..1001 × 186..832): мягкие края
  g.globalCompositeOperation = 'destination-out';
  let gg = g.createLinearGradient(399, 0, 426, 0); gg.addColorStop(0, 'rgba(0,0,0,1)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gg; g.fillRect(399, 186, 27, 646);
  gg = g.createLinearGradient(1001, 0, 968, 0); gg.addColorStop(0, 'rgba(0,0,0,1)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gg; g.fillRect(968, 186, 33, 646);
  gg = g.createLinearGradient(0, 280, 0, 302); gg.addColorStop(0, 'rgba(0,0,0,1)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gg; g.fillRect(399, 280, 602, 24);
  gg = g.createLinearGradient(0, 832, 0, 778); gg.addColorStop(0, 'rgba(0,0,0,1)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gg; g.fillRect(399, 778, 602, 54);
  g.globalCompositeOperation = 'source-over';
  // мягко растворяем края полотна в фоне сцены
  g.globalCompositeOperation = 'destination-out';
  let eg = g.createLinearGradient(0, 0, 0, 64); eg.addColorStop(0, 'rgba(0,0,0,1)'); eg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = eg; g.fillRect(0, 0, W, 64);
  eg = g.createLinearGradient(0, H, 0, H - 70); eg.addColorStop(0, 'rgba(0,0,0,1)'); eg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = eg; g.fillRect(0, H - 70, W, 70);
  eg = g.createLinearGradient(0, 0, 72, 0); eg.addColorStop(0, 'rgba(0,0,0,1)'); eg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = eg; g.fillRect(0, 0, 72, H);
  eg = g.createLinearGradient(W, 0, W - 72, 0); eg.addColorStop(0, 'rgba(0,0,0,1)'); eg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = eg; g.fillRect(W - 72, 0, 72, H);
  g.globalCompositeOperation = 'source-over';
}

// ===========================================================================
// createBalcony(ctx) — собирает весь балкон в мировых координатах.
// ===========================================================================
export function createBalcony(ctx) {
  const M = ctx.materials || {};
  const rng = makeRng(WORLD.seed + 606);
  const root = new THREE.Group(); root.name = 'balcony';
  const gArch = new THREE.Group(); gArch.name = 'balcony-architecture'; root.add(gArch);
  const gDoor = new THREE.Group(); gDoor.name = 'balcony-door'; root.add(gDoor);
  const gNight = new THREE.Group(); gNight.name = 'balcony-night'; root.add(gNight);
  const gSnow = new THREE.Group(); gSnow.name = 'balcony-snow'; root.add(gSnow);
  const gJars = new THREE.Group(); gJars.name = 'balcony-jars'; root.add(gJars);
  const gGarland = new THREE.Group(); gGarland.name = 'balcony-garland'; root.add(gGarland);
  const gLights = new THREE.Group(); gLights.name = 'balcony-lights'; root.add(gLights);

  const std = (p) => new THREE.MeshStandardMaterial(p);
  // ----- локальные материалы и текстуры ------------------------------------
  const frameTex = grainTexture(606, '#d8c6a5', '#efe2c8', '#b29a76', 0, 'balcony-frame-wood');
  const parapetTex = grainTexture(607, '#c8b28e', '#dcc8a7', '#9a8262', 7, 'balcony-parapet-paint');
  const woodTex = grainTexture(608, '#9c7044', '#bd905d', '#5d3c1e', 0, 'balcony-shelf-wood');
  const floorTex = grainTexture(609, '#8a6039', '#a97b4f', '#4a2d17', 9, 'balcony-floor-wood');
  const matFrame = std({ map: frameTex, roughness: 0.5, metalness: 0, envMapIntensity: 0.5 });
  const matParapet = std({ map: parapetTex, roughness: 0.7, metalness: 0 });
  const matWood = std({ map: woodTex, roughness: 0.62, metalness: 0 });
  const matTrim = std({ map: woodTex, color: 0xd9bf99, roughness: 0.55, metalness: 0 });
  const matFloor = std({ map: floorTex, roughness: 0.58, metalness: 0 });
  const matGlass = new THREE.MeshPhysicalMaterial({ color: 0xd6e8f2, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.0, clearcoat: 1, clearcoatRoughness: 0.05 });
  const frostTex = makeFrostAtlas();
  const matFrost = new THREE.MeshBasicMaterial({ map: frostTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const nightTex = canvasTexture(1400, 880, drawNight, { wrap: false, anisotropy: 4, name: 'balcony-night-yard' });
  const matNight = new THREE.MeshBasicMaterial({ map: nightTex, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const matSnow = (M.snow || std({ color: 0xe9f1f6, roughness: 0.92 })).clone();
  matSnow.color.setHex(0xeaf2f8); matSnow.roughness = 0.95; matSnow.emissive = new THREE.Color(0x14283d); matSnow.emissiveIntensity = 0.12;
  const matSnowBlue = (M.snowBlue || std({ color: 0xc3d6e4, roughness: 0.94 })).clone();
  matSnowBlue.emissive = new THREE.Color(0x10253b); matSnowBlue.emissiveIntensity = 0.12;
  const matIce = new THREE.MeshPhysicalMaterial({ color: 0xbcdcf0, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6, clearcoat: 1 });
    const matGold = (M.gold || std({ color: 0xe2b75e, metalness: 0.94, roughness: 0.2 })).clone();
  const matLidWhite = (M.paintWhite || std({ color: 0xece3d2, roughness: 0.72 })).clone(); matLidWhite.roughness = 0.34;
  const matBrass = (M.brass || std({ color: 0xc39a55, metalness: 0.88, roughness: 0.25 })).clone();
  const matSteel = (M.steel || std({ color: 0x8f9699, metalness: 0.86, roughness: 0.34 })).clone();
  const matRubber = (M.rubber || std({ color: 0x17181a, roughness: 0.88 })).clone();
  const matHat = std({ color: 0x6b5034, roughness: 0.9, metalness: 0 });
  const matStraw = std({ color: 0xc2a05e, roughness: 0.95, metalness: 0 });
  const matEnamel = std({ color: 0x9fb6bc, roughness: 0.32, metalness: 0.25, envMapIntensity: 0.8 });
  const labelTex = makeLabelAtlas();
  const matLabel = new THREE.MeshStandardMaterial({ map: labelTex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.86, metalness: 0, emissive: 0x8a7350, emissiveMap: labelTex, emissiveIntensity: 0.42 });
  const matJarGlass = new THREE.MeshPhysicalMaterial({ color: 0xdfeef3, roughness: 0.07, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: 0.06 });
  const matLiquid = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.8, clearcoat: 0.5 });
  const matFood = std({ color: 0xffffff, roughness: 0.52, metalness: 0.02 });
  const matGlint = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });

  // списки геометрии, которые склеиваются в единые меши (1 материал = 1 draw call)
  const L = { frame: [], trim: [], parapet: [], wood: [], metal: [], dark: [], glass: [], frost: [], fins: [], silk: [] };

  L.linen = [];

  // ===== 1. Пол, тумбы, подоконники, фриз, карниз ========================
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.05, 2.36), matFloor);
  floorMesh.position.set(3.55, 0.02, -4.385); floorMesh.name = 'balcony-floor'; floorMesh.receiveShadow = true; gArch.add(floorMesh);
  addBox(L.parapet, 2.5, PAR_TOP - FLOOR, 0.12, 3.55, (FLOOR + PAR_TOP) / 2, -5.49);
  addBox(L.parapet, 0.12, PAR_TOP - FLOOR, 2.19, 2.36, (FLOOR + PAR_TOP) / 2, -4.455);
  addBox(L.parapet, 0.12, PAR_TOP - FLOOR, 2.19, 4.74, (FLOOR + PAR_TOP) / 2, -4.455);
  addBar(L.trim, 2.29, 4.818, PAR_TOP, SILL_Y, -5.585, -5.30);        // задний подоконник
  addBar(L.trim, 2.275, 2.47, PAR_TOP, SILL_Y, -5.30, WALL_Z);
  addBar(L.trim, 4.63, 4.818, PAR_TOP, SILL_Y, -5.30, WALL_Z);
  addBar(L.trim, 2.36, 4.74, PAR_TOP - .045, PAR_TOP, -5.44, -5.405); // профиль под подоконником
  addBar(L.trim, 2.42, 2.448, PAR_TOP - .045, PAR_TOP, -5.30, WALL_Z + .01);
  addBar(L.trim, 4.652, 4.68, PAR_TOP - .045, PAR_TOP, -5.30, WALL_Z + .01);
  for (let i = 0; i < 6; i += 1) addBox(L.trim, 0.026, 0.69, 0.02, 2.56 + i * 0.38, 0.45, -5.42);
  for (let i = 0; i < 4; i += 1) { const zz = -5.2 + i * 0.44; addBox(L.trim, 0.02, 0.69, 0.026, 2.43, 0.45, zz); addBox(L.trim, 0.02, 0.69, 0.026, 4.67, 0.45, zz); }
  addBox(L.trim, 2.24, 0.07, 0.022, 3.55, FLOOR + .035, -5.419);      // плинтус-пенёк
  addBox(L.trim, 0.022, 0.07, 1.96, 2.429, FLOOR + .035, -4.38);
  addBox(L.trim, 0.022, 0.07, 1.96, 4.671, FLOOR + .035, -4.38);

  // ===== 2. Остекление: задняя стена (4 секции), бока (по 3 секции) ======
  const backB = [[2.36, 2.925], [2.985, 3.52], [3.58, 4.115], [4.175, 4.74]];
  const sideB = [[-5.4625, -4.85], [-4.79, -4.08], [-4.02, -3.42]];
  const glassGeo = [], frostGeo = [];
  for (const px of [2.33, 2.955, 3.55, 4.145, 4.77]) addBar(L.frame, px - .03, px + .03, PAR_TOP, 2.44, -5.5375, -5.4625);
  addBar(L.frame, 2.36, 4.74, PAR_TOP, GLASS0, -5.5375, -5.4625);
  addBar(L.frame, 2.36, 4.74, GLASS1, 2.44, -5.5375, -5.4625);
  addBar(L.frame, 2.36, 4.74, 1.73, 1.76, -5.525, -5.475);
  for (let i = 0; i < 4; i += 1) {
    const [xa, xb] = backB[i];
    for (let j = 0; j < 2; j += 1) {
      const ya = j ? 1.76 : GLASS0, yb = j ? GLASS1 : 1.73, v = (i + j) % 2;
      glassGeo.push(paneGeo(xb - xa, yb - ya, (xa + xb) / 2, (ya + yb) / 2, -5.49, 0));
      frostGeo.push(paneGeo(xb - xa, yb - ya, (xa + xb) / 2, (ya + yb) / 2, -5.476, 0, v * .5, 0, v * .5 + .5, 1, (i + j * 2) % 3 === 0, i % 2 === 0));
    }
  }
  for (const [sx, yaw, isRight] of [[4.77, -PI / 2, 1], [2.34, PI / 2, 0]]) {
    for (const pz of [-4.82, -4.05, -3.39]) addBar(L.frame, sx - .04, sx + .04, PAR_TOP, 2.44, pz - .03, pz + .03);
    addBar(L.frame, sx - .04, sx + .04, PAR_TOP, GLASS0, -5.4625, -3.42);
    addBar(L.frame, sx - .04, sx + .04, GLASS1, 2.44, -5.4625, -3.42);
    addBar(L.frame, sx - .03, sx + .03, 1.73, 1.76, -5.49, -3.42);
    for (let i = 0; i < 3; i += 1) {
      const [za, zb] = sideB[i];
      for (let j = 0; j < 2; j += 1) {
        const ya = j ? 1.76 : GLASS0, yb = j ? GLASS1 : 1.73, v = (i + j + isRight) % 2;
        glassGeo.push(paneGeo(zb - za, yb - ya, isRight ? 4.77 : 2.34, (ya + yb) / 2, (za + zb) / 2, yaw));
        frostGeo.push(paneGeo(zb - za, yb - ya, isRight ? 4.756 : 2.358, (ya + yb) / 2, (za + zb) / 2, yaw, v * .5, 0, v * .5 + .5, 1, i % 2 === 0, j === 0));
      }
    }
  }
  // фриз и карниз-козырёк по периметру (сплошной крыши нет — балкон виден сверху)
  addBar(L.frame, 2.30, 4.80, 2.44, 2.64, -5.535, -5.465);
  addBar(L.frame, 4.73, 4.81, 2.44, 2.64, -5.55, WALL_Z);
  addBar(L.frame, 2.30, 2.38, 2.44, 2.64, -5.55, WALL_Z);
  addBar(L.trim, 2.265, 4.82, 2.64, 2.72, -5.60, -5.435);
  addBar(L.trim, 4.62, 4.82, 2.64, 2.72, -5.60, WALL_Z + .015);
  addBar(L.trim, 2.265, 2.405, 2.64, 2.72, -5.60, WALL_Z + .015);
  addBar(L.trim, 2.30, 4.80, 2.50, 2.528, -5.55, -5.447);
  addBar(L.trim, 4.735, 4.82, 2.50, 2.528, -5.55, WALL_Z + .03);
  for (let i = 0; i < 16; i += 1) addBox(L.frame, 0.048, 0.06, 0.028, 2.43 + i * 0.147, 2.585, -5.448);

  // ===== 3. Проём: откосы, наличники, порог, направляющие ===============
  addBox(L.frame, 0.018, DOOR.height, 0.165, DOOR.x0 + 0.009, DOOR.height / 2, -3.28);
  addBox(L.frame, 0.018, DOOR.height, 0.165, DOOR.x1 - 0.009, DOOR.height / 2, -3.28);
  addBox(L.frame, 2.04, 0.018, 0.165, 3.5, DOOR.height - 0.009, -3.28);
  addBox(L.frame, 0.085, 2.44, 0.024, 2.438, 1.22, -3.188);           // наличники со стороны комнаты
  addBox(L.frame, 0.085, 2.44, 0.024, 4.562, 1.22, -3.188);
  addBox(L.trim, 2.21, 0.085, 0.03, 3.5, 2.405, -3.186);
  addBox(L.frame, 0.09, 2.42, 0.024, 2.43, 1.22, -3.372);             // наличники со стороны балкона
  addBox(L.frame, 0.09, 2.42, 0.024, 4.57, 1.22, -3.372);
  addBox(L.trim, 2.24, 0.08, 0.03, 3.5, 2.40, -3.374);
  addBox(L.trim, 2.19, 0.05, 0.28, 3.5, 0.025, -3.25);                // порог
  addBar(L.metal, 2.505, 4.495, 0.05, 0.058, -3.318, -3.288);
  addBar(L.metal, 2.505, 4.495, 0.05, 0.058, -3.252, -3.222);
  addBar(L.metal, 2.492, 4.508, 2.344, 2.372, -3.335, -3.205);

  // ===== 4. Стеллаж слева и ящик «СОЛЕНЬЯ · 2026» ========================
  for (const zz of [-5.29, -4.37]) addBox(L.wood, 0.35, 1.56, 0.028, 2.595, 0.825, zz);
  for (const yt of SHELF_TOPS) addBox(L.wood, 0.34, 0.032, 0.88, 2.595, yt - 0.016, -4.83);
  for (const yt of SHELF_TOPS) addBox(L.trim, 0.016, 0.024, 0.86, 2.762, yt - 0.05, -4.83);
  addBox(L.wood, 0.022, 0.09, 0.86, 2.435, 1.535, -4.83);           // задний бортик верхней полки
  for (const zz of [-4.56, -4.16]) for (let k = 0; k < 3; k += 1) addBox(L.wood, 0.62, 0.075, 0.022, 3.35, 0.085 + k * 0.09, zz);
  for (const xx of [3.03, 3.67]) for (let k = 0; k < 3; k += 1) addBox(L.wood, 0.022, 0.075, 0.40, xx, 0.085 + k * 0.09, -4.36);
  for (const xx of [3.035, 3.665]) for (const zz of [-4.555, -4.165]) addBox(L.wood, 0.04, 0.30, 0.04, xx, 0.195, zz);
  addBox(L.wood, 0.62, 0.03, 0.40, 3.35, 0.33, -4.36);                // крышка ящика
  addBox(L.wood, 0.60, 0.022, 0.38, 3.35, 0.055, -4.36);
  addBox(L.linen, 0.56, 0.004, 0.34, 3.35, 0.347, -4.36);             // льняная дорожка

  // ===== 5. Ночной фон, ели за перилами ==================================
  // фон ограничен габаритом балкона и вырезан из полотна по UV: x 2.28..4.82, y 0.10..2.42, z -6.42.
  // Верх = 2.42 (верх остекления): из overview небо полностью скрыто карнизом (2.64..2.72) и стеной.
  const nightPlane = new THREE.Mesh(paneGeo(2.54, 2.32, 3.55, 1.26, -6.42, 0, 0.2847, 0.0541, 0.7153, 0.6811), matNight);
  nightPlane.name = 'night-backdrop'; nightPlane.renderOrder = 0; gNight.add(nightPlane);
  // ===== 6. Снег: шапки на рамах, подоконнике, карнизе, сугробы в углах =
  const snowW = [], snowB = [];
  const snow = (x, y, z, sx, sy, sz, blue = false, ry = null) => (blue ? snowB : snowW).push({ pos: [x, y, z], scale: [sx, sy, sz], rot: [0, ry === null ? rngRange(rng, -.5, .5) : ry, 0] });
  for (let i = 0; i < 12; i += 1) snow(2.42 + i * 0.195 + rngRange(rng, -.03, .03), SILL_Y + .005, -5.452 + rngRange(rng, -.012, .012), rngRange(rng, .055, .1), rngRange(rng, .02, .032), rngRange(rng, .022, .036), i % 3 === 0);
  snow(2.39, SILL_Y + .022, -5.43, .075, .04, .075); snow(2.49, SILL_Y + .014, -5.36, .06, .028, .06, true);
  snow(4.71, SILL_Y + .024, -5.415, .055, .035, .075); snow(4.67, SILL_Y + .018, -5.34, .04, .026, .05, true);
  for (const xx of [3.185, 3.69, 4.25, 2.72]) snow(xx, SILL_Y + .008, -5.305, .05, .012, .022, true);
  for (let i = 0; i < 4; i += 1) { const [xa, xb] = backB[i], w = xb - xa; for (const k of [-.24, .02, .25]) snow((xa + xb) / 2 + w * k, 1.772, -5.505, w * (.13 + rng() * .05), .018 + rng() * .008, .03 + rng() * .008); }
  for (let i = 0; i < 3; i += 1) { const [za, zb] = sideB[i]; snow(4.74, 1.772, (za + zb) / 2, .026, .02, (zb - za) * .28, false, 0); snow(2.35, 1.772, (za + zb) / 2, .024, .018, (zb - za) * .26, true, 0); }
  for (let i = 0; i < 15; i += 1) snow(2.345 + i * 0.16, 2.726, -5.535, rngRange(rng, .06, .085), rngRange(rng, .018, .036), .05, i % 4 === 0, 0);
  for (let i = 0; i < 13; i += 1) snow(4.73, 2.726, -5.46 + i * 0.16, rngRange(rng, .032, .046), rngRange(rng, .018, .034), rngRange(rng, .05, .08), i % 4 === 0, 0);
  for (let i = 0; i < 9; i += 1) snow(2.335, 2.726, -5.42 + i * 0.19, rngRange(rng, .024, .038), rngRange(rng, .016, .028), rngRange(rng, .05, .075), true, 0);
  for (let i = 0; i < 12; i += 1) snow(4.735 + rngRange(rng, -.02, .015), SILL_Y + .01, -5.32 + i * 0.165, rngRange(rng, .02, .032), rngRange(rng, .016, .03), rngRange(rng, .045, .07), i % 3 === 0, 0);
  for (let i = 0; i < 7; i += 1) snow(2.47, SILL_Y + .01, -5.28 + i * 0.19, rngRange(rng, .025, .05), rngRange(rng, .016, .03), rngRange(rng, .055, .085), i % 2 === 0);
  for (let i = 0; i < 6; i += 1) snow(2.43 + i * 0.41, SILL_Y + .014, -5.575, rngRange(rng, .06, .11), rngRange(rng, .018, .03), .045, i % 2 === 0, 0);
  snow(2.5, .075, -5.24, .11, .045, .1); snow(2.68, .062, -5.33, .08, .028, .07, true);
  snow(4.62, .07, -5.24, .1, .04, .1); snow(4.56, .056, -5.04, .07, .022, .07, true);
  for (let i = 0; i < 7; i += 1) snow(4.605 + rngRange(rng, -.02, .02), .057, -4.9 + i * 0.19, rngRange(rng, .025, .048), rngRange(rng, .016, .026), rngRange(rng, .06, .09), i % 3 === 0);
  snow(2.51, .065, -3.5, .08, .032, .08); snow(4.58, .06, -3.46, .08, .03, .07, true);
  const snowGeoAll = new THREE.SphereGeometry(1, 10, 6);
  instanced(snowGeoAll, matSnow, snowW, { name: 'snow-caps', parent: gSnow, receive: true });
  instanced(snowGeoAll, matSnowBlue, snowB, { name: 'snow-shade', parent: gSnow, receive: true });

  // сосульки и ледяные искры
  const iceItems = [];
  const ice = (x, y, z, len, w = .012) => iceItems.push({ pos: [x, y - len / 2, z], rot: [PI, 0, 0], scale: [w, len, w] });
  for (let i = 0; i < 6; i += 1) ice(rngRange(rng, 2.42, 3.9), 2.39, -5.47, rngRange(rng, .07, .22), rngRange(rng, .008, .016));
  for (let i = 0; i < 5; i += 1) ice(rngRange(rng, 2.9, 4.6), 1.73, -5.48, rngRange(rng, .05, .13), rngRange(rng, .007, .012));
  for (let i = 0; i < 5; i += 1) ice(4.755, 2.39, rngRange(rng, -4.9, -3.5), rngRange(rng, .07, .2), rngRange(rng, .008, .015));
  for (let i = 0; i < 4; i += 1) ice(4.75, 1.73, rngRange(rng, -4.8, -3.6), rngRange(rng, .05, .12), rngRange(rng, .007, .012));
  for (let i = 0; i < 8; i += 1) ice(rngRange(rng, 2.4, 4.75), 2.64, -5.585, rngRange(rng, .1, .26), rngRange(rng, .009, .018));
  for (let i = 0; i < 4; i += 1) ice(4.8, 2.64, rngRange(rng, -5.4, -3.6), rngRange(rng, .1, .22), rngRange(rng, .009, .016));
  const iceMesh = instanced(new THREE.ConeGeometry(1, 1, 5), matIce, iceItems, { name: 'icicles', parent: gSnow, receive: true });
  iceMesh.renderOrder = 33;

  // ===== 7. Раздвижная дверь: две створки на параллельных направляющих =====
  const sashL = new THREE.Group(); sashL.name = 'door-sash-left'; gDoor.add(sashL);
  const sashR = new THREE.Group(); sashR.name = 'door-sash-right'; gDoor.add(sashR);
  function buildSash(parent, x0, x1, zc, handleSide) {
    const fs = [], gs = [], frs = [], mts = [], rbs = [];
    const st = 0.052, z0 = zc - .02, z1 = zc + .02, y0 = SASH_Y0, y1 = SASH_Y1;
    addBar(fs, x0, x0 + st, y0, y1, z0, z1); addBar(fs, x1 - st, x1, y0, y1, z0, z1);
    addBar(fs, x0 + st, x1 - st, y0, y0 + .075, z0, z1); addBar(fs, x0 + st, x1 - st, y1 - .055, y1, z0, z1);
    addBar(fs, x0 + st, x1 - st, 1.86, 1.89, z0 + .008, z1 - .008);
    const ax0 = x0 + st, ax1 = x1 - st;
    for (const [ya, yb, v] of [[y0 + .075, 1.86, 0], [1.89, y1 - .055, 1]]) {
      gs.push(paneGeo(ax1 - ax0, yb - ya, (ax0 + ax1) / 2, (ya + yb) / 2, zc, 0));
      frs.push(paneGeo(ax1 - ax0, yb - ya, (ax0 + ax1) / 2, (ya + yb) / 2, zc + .016, 0, v * .5, 0, v * .5 + .5, 1, v === 0, v === 1));
    }
    const hx = handleSide === 'right' ? x1 - st / 2 : x0 + st / 2;
    addBox(mts, .036, .3, .006, hx, 1.06, zc + .024);
    addBox(mts, .02, .24, .022, hx, 1.06, zc + .047);
    addBox(mts, .016, .022, .03, hx, .97, zc + .036); addBox(mts, .016, .022, .03, hx, 1.15, zc + .036);
    addBar(rbs, ax0, ax1, y0 - .014, y0, zc - .012, zc + .012);
    if (handleSide === 'right') addBar(rbs, x1, x1 + .006, y0 + .01, y1 - .01, zc - .006, zc + .006);
    else addBar(rbs, x0 - .006, x0, y0 + .01, y1 - .01, zc - .006, zc + .006);
    merged(parent, fs, matFrame, 'sash-frame', true);
    const gm = merged(parent, gs, matGlass, 'sash-glass', false); if (gm) gm.renderOrder = 30;
    const fm = merged(parent, frs, matFrost, 'sash-frost', false); if (fm) fm.renderOrder = 31;
    merged(parent, mts, matBrass, 'sash-handle', false);
    merged(parent, rbs, matRubber, 'sash-seal', false);
  }
  buildSash(sashL, DOOR_L, 3.507, -3.232, 'right');
  buildSash(sashR, 3.493, DOOR_R, -3.302, 'left');

  // ===== 8. Банки: стекло, содержимое, крышки, этикетки, рассол ===========
  const glassJar = [], labelGeo = [], liqGeo = [];
  const capItems = [], sphItems = [], mushCapItems = [], stemItems = [];
  const lidGold = [], lidWhite = [], clothItems = [], twineItems = [];
  const PICK = {
    green: [0x4c772c, 0x5b8a34, 0x3e6a26, 0x6b913f], red: [0xb42f23, 0xc23a26, 0x9c2a20, 0xd24a2c],
    orange: [0xd07a28, 0xe1962f, 0xc45a1f, 0xdfaa3e], berry: [0x6d1626, 0x842032, 0x561222, 0x7b1b2b],
    plum: [0x3a1b3c, 0x4a2548, 0x2c1430, 0x55294c], shroom: [0xcdb894, 0xb79a70, 0x9c8258, 0xd8c8a8],
    squash: [0x8fa25a, 0xb1bd75, 0x6f8a48, 0xc3c98a],
  };
  const LIQ = { pickle: [.86, 0x97923f], tomato: [.84, 0x9c3f26], mushroom: [.85, 0x8a7c5c], compote: [.83, 0xc07a2c], lecho: [.86, 0xa8441f], assorted: [.86, 0x94854a], squash: [.85, 0x9c9a52], jam: [.8, 0x6a1620], jam2: [.8, 0x3c1636], plum: [.84, 0x4a1c30] };
  JARS.forEach((jar, idx) => {
    const base = JAR_BASE[jar.s], x = jar.x, z = jar.z, r = jar.r, h = jar.h, rr = r * .8, kind = jar.kind;
    // стеклянный корпус (латэ с плечиками)
    const prof = [[.001, 0], [r * .86, 0], [r, .012], [r, h * .72], [r * .96, h * .83], [r * .72, h * .91], [r * .72, h], [r * .8, h + .004]];
    const gl = new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0], p[1])), 18);
    gl.translate(x, base, z); glassJar.push(gl);
    // крышка (золотая / белая эмаль / ткань с бечёвкой)
    if (jar.lid === 'gold' || jar.lid === 'white') {
      (jar.lid === 'gold' ? lidGold : lidWhite).push(
        { pos: [x, base + h + .012, z], scale: [r * .8, .024, r * .8] },
        { pos: [x, base + h + .003, z], scale: [r * .86, .012, r * .86] },
      );
    } else {
      clothItems.push({ pos: [x, base + h + .026, z], scale: [r * 1.07, .052, r * 1.07], rot: [0, jar.rot, 0] }, { pos: [x, base + h + .058, z], scale: [r * .74, .024, r * .74], rot: [0, jar.rot, 0] });
      twineItems.push({ pos: [x, base + h + .012, z], rot: [PI / 2, 0, 0], scale: [r * .86, r * .86, r * .86] });
    }
    // этикетка: сегмент цилиндра с UV из ячейки атласа
    const arc = 1.62, lh = Math.min(.108, h * .43);
    const lg = new THREE.CylinderGeometry(r * 1.036, r * 1.036, lh, 12, 1, true, -arc / 2, arc);
    const u0 = (idx % 4) * .25, v0 = 1 - (Math.floor(idx / 4) + 1) / 3, uv = lg.attributes.uv;
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, u0 + .004 + uv.getX(i) * .242, v0 + .004 + uv.getY(i) * .325);
    lg.rotateY(jar.rot); lg.translate(x, base + h * .48, z); labelGeo.push(lg);
    // рассол с вершинным цветом
    const lvl = LIQ[kind][0], lh2 = h * lvl, lr = r * .9;
    const lq = new THREE.CylinderGeometry(lr, lr, lh2, 16, 1, true); lq.translate(x, base + lh2 / 2, z); liqGeo.push(vcol(lq, LIQ[kind][1]));
    const lcap = new THREE.CircleGeometry(lr, 16); lcap.rotateX(-PI / 2); lcap.translate(x, base + lh2 + .0005, z); liqGeo.push(vcol(lcap, LIQ[kind][1]));
    // содержимое
    const addCap = (dx, dy, dz, R, L, rx, rz, color) => capItems.push({ pos: [x + dx, base + dy, z + dz], rot: [rx, rng() * TAU, rz], scale: [R, L / 5, R], color });
    const addSph = (dx, dy, dz, R, color, sy = 1) => sphItems.push({ pos: [x + dx, base + dy, z + dz], rot: [0, rng() * TAU, 0], scale: [R, R * sy, R], color });
    const addMush = (dx, dy, dz, R, color) => {
      mushCapItems.push({ pos: [x + dx, base + dy + .008, z + dz], rot: [0, rng() * TAU, 0], scale: [R, R * .7, R], color });
      stemItems.push({ pos: [x + dx, base + dy - .022, z + dz], scale: [R * .3, .055, R * .3], color: 0xe2d5b8 });
    };
    if (kind === 'pickle' || kind === 'assorted') {
      const n = kind === 'pickle' ? 7 : 4;
      for (let i = 0; i < n; i += 1) { const a = i / n * TAU + rng() * .5, rd = rr * (i % 2 ? .36 : .58), L = h * rngRange(rng, .48, .66); addCap(Math.cos(a) * rd, .03 + L * .42 + rng() * .02, Math.sin(a) * rd, r * rngRange(rng, .19, .24), L, rngRange(rng, -.32, .32), rngRange(rng, -.26, .26), PICK.green[i % 4]); }
      if (kind === 'pickle') addCap(rngRange(rng, -.02, .02), h * .62, rngRange(rng, -.01, .01), r * .2, h * .28, 0, PI / 2 - .25, PICK.green[1]);
      for (let i = 0; i < 3; i += 1) addSph((rng() - .5) * rr * .8, h * .72 + i * .01, (rng() - .5) * rr * .8, .017, PICK.green[i % 4], .5);
    }
    if (kind === 'tomato' || kind === 'assorted') {
      const n = kind === 'tomato' ? 5 : 2;
      for (let i = 0; i < n; i += 1) { const a = i * 2.39 + rng(), rd = rr * (i % 2 ? .4 : .56); addSph(Math.cos(a) * rd, .045 + (i > 2 ? .055 : 0) + rng() * .01, Math.sin(a) * rd, r * rngRange(rng, .3, .4), PICK.red[i % 4], .94); }
      addSph(.01, h * .7, -.01, .022, 0x4c6a2e, .32);
    }
    if (kind === 'mushroom') {
      for (let i = 0; i < 7; i += 1) { const a = i * 2.4 + rng(), rd = rr * (i % 2 ? .42 : .55); addMush(Math.cos(a) * rd, .04 + (i % 3) * .04 + rng() * .01, Math.sin(a) * rd, r * rngRange(rng, .3, .38), PICK.shroom[i % 4]); }
      addSph(0, h * .68, 0, .02, 0x4c6a2e, .3);
    }
    if (kind === 'compote') {
      for (let i = 0; i < 12; i += 1) { const a = i * 2.1 + rng(), rd = rr * rngRange(rng, .15, .7); addSph(Math.cos(a) * rd, .04 + (i % 4) * .065 + rng() * .01, Math.sin(a) * rd, r * rngRange(rng, .25, .36), i % 5 === 0 ? PICK.red[i % 4] : PICK.orange[i % 4], .93); }
    }
    if (kind === 'lecho') {
      for (let i = 0; i < 13; i += 1) { const a = i * 1.7 + rng(), rd = rr * rngRange(rng, .2, .72), L = rngRange(rng, .055, .1); addCap(Math.cos(a) * rd, .035 + (i % 3) * .065 + rng() * .012, Math.sin(a) * rd, r * rngRange(rng, .13, .19), L, rngRange(rng, -.5, .5), rngRange(rng, -.5, .5), PICK.orange[i % 4]); }
      addSph(.01, .08, .02, r * .34, PICK.red[0]); addSph(-.02, .16, -.01, r * .3, PICK.red[2]);
    }
    if (kind === 'squash') {
      for (let i = 0; i < 7; i += 1) { const a = i * 1.6 + rng() * .4, rd = rr * (i % 2 ? .34 : .58); addSph(Math.cos(a) * rd, .045 + (i % 3) * .055, Math.sin(a) * rd, r * rngRange(rng, .36, .46), PICK.squash[i % 4], .42); }
      for (let i = 0; i < 2; i += 1) addSph(rngRange(rng, -.03, .03), .19 + i * .02, rngRange(rng, -.03, .03), .016, 0xd9cba0, .8);
    }
    if (kind === 'jam' || kind === 'jam2' || kind === 'plum') {
      const n = kind === 'jam' ? 26 : kind === 'jam2' ? 22 : 9, set = kind === 'plum' ? PICK.plum : PICK.berry;
      for (let i = 0; i < n; i += 1) { const a = rng() * TAU, rd = rr * Math.sqrt(rng()) * .82; addSph(Math.cos(a) * rd, .035 + rng() * h * (kind === 'plum' ? .5 : .62), Math.sin(a) * rd, r * rngRange(rng, .13, .19), set[i % 4], kind === 'plum' ? 1 : .95); }
      if (kind === 'plum') for (let i = 0; i < 5; i += 1) addSph((rng() - .5) * rr, .11 + i * .03, (rng() - .5) * rr, r * rngRange(rng, .22, .28), PICK.plum[(i + 1) % 4], 1.05);
    }
    if (kind !== 'jam' && kind !== 'jam2' && kind !== 'plum' && kind !== 'compote') for (let i = 0; i < 5; i += 1) addSph((rng() - .5) * rr * 1.2, .04 + rng() * h * .55, (rng() - .5) * rr * 1.2, .006, 0x241f14, 1);
  });
  labelGeo.push(paneGeo(.36, .26, 3.35, .205, -4.138, 0, .752, .004, .996, .329)); // трафарет ящика
  const jarGlassMesh = merged(gJars, glassJar, matJarGlass, 'jar-glass', true); jarGlassMesh.renderOrder = 26;
  const labelMesh = merged(gJars, labelGeo, matLabel, 'jar-labels', false);
  const liqMesh = merged(gJars, liqGeo, matLiquid, 'jar-brine', false); liqMesh.renderOrder = 22;
  const lidGeo = new THREE.CylinderGeometry(1, 1, 1, 20);
  instanced(lidGeo, matGold, lidGold, { name: 'jar-lids-gold', parent: gJars, cast: true });
  instanced(lidGeo, matLidWhite, lidWhite, { name: 'jar-lids-white', parent: gJars, cast: true });
  const clothTex = canvasTexture(64, 64, (g, W, H) => {
    g.fillStyle = '#e8dcc2'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(150,56,40,.55)';
    for (let i = 0; i < 4; i += 1) { g.fillRect(i * 16, 0, 7, H); g.fillRect(0, i * 16, W, 7); }
    g.fillStyle = 'rgba(255,244,222,.28)'; for (let i = 0; i < 4; i += 1) { g.fillRect(i * 16 + 7, 0, 2, H); g.fillRect(0, i * 16 + 7, W, 2); }
  }, { wrap: true, repeat: [2, 1], name: 'balcony-gingham' });
  const matCloth = std({ map: clothTex, roughness: .92 });
  instanced(new THREE.CylinderGeometry(1, 1, 1, 16), matCloth, clothItems, { name: 'jar-cloth-caps', parent: gJars });
  instanced(new THREE.TorusGeometry(1, .08, 5, 18), matStraw, twineItems, { name: 'jar-twine', parent: gJars, receive: false });
  instanced(new THREE.CapsuleGeometry(1, 3, 4, 8), matFood, capItems, { name: 'jar-veg-sticks', parent: gJars, receive: false });
  instanced(new THREE.SphereGeometry(1, 8, 6), matFood, sphItems, { name: 'jar-veg-round', parent: gJars, receive: false });
  instanced(new THREE.SphereGeometry(1, 9, 4, 0, TAU, 0, PI * .55), matFood, mushCapItems, { name: 'jar-mushroom-caps', parent: gJars, receive: false });
  instanced(new THREE.CylinderGeometry(1, .8, 1, 7), matFood, stemItems, { name: 'jar-mushroom-stems', parent: gJars, receive: false });

  // ===== 9. Гирлянда (18 лампочек) и локальный свет ========================
  const matBulb = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const bulbPalette = [0xffdca4, 0xffc67a, 0xffb35a, 0xfff0cc, 0xffd28e];
  const bulbs = [];
  const addBulb = (x, y, z) => { const c = new THREE.Color(bulbPalette[bulbs.length % 5]); bulbs.push({ x, y, z, r: c.r, g: c.g, b: c.b, speed: rngRange(rng, 1.1, 2.1), phase: rng() * TAU }); };
  const wireA = [], wireB = [];
  for (let i = 0; i < 12; i += 1) { const u = i / 11, x = lerp(2.57, 4.43, u), y = 2.305 - .15 * Math.sin(PI * u) - .01 * Math.sin(u * 6.3), z = -3.425 - .02 * Math.sin(PI * u); wireA.push([x, y, z]); addBulb(x, y - .033, z); }
  for (let i = 0; i < 6; i += 1) { const u = i / 5, z = lerp(-4.88, -3.76, u), y = 2.3 - .065 * Math.sin(PI * u), x = 4.665; wireB.push([x, y, z]); addBulb(x, y - .033, z); }
  for (const pts of [wireA, wireB]) {
    const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const wm = new THREE.Mesh(new THREE.TubeGeometry(cv, 30, .0045, 5, false), std({ color: 0x2c2218, roughness: .8 }));
    wm.name = 'garland-wire'; gGarland.add(wm);
  }
  const bulbMesh = instanced(new THREE.SphereGeometry(1, 9, 7), matBulb, bulbs.map((b) => ({ pos: [b.x, b.y, b.z], scale: [.021, .025, .021], color: 0xffffff })), { name: 'garland-bulbs', parent: gGarland, receive: false });
  bulbMesh.renderOrder = 9;
  const glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(bulbs.flatMap((b) => [b.x, b.y, b.z]), 3));
  glowGeo.setAttribute('color', new THREE.Float32BufferAttribute(bulbs.flatMap((b) => [b.r, b.g, b.b]), 3));
  const glowMat = new THREE.PointsMaterial({ map: glowTexture(), size: .34, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
  const glow = new THREE.Points(glowGeo, glowMat); glow.name = 'garland-glow'; glow.renderOrder = 8; gGarland.add(glow);
  const coldLight = new THREE.PointLight(0x9dbfe8, 4.8, 5.6, 2); coldLight.position.set(3.55, 1.92, -4.45); coldLight.name = 'balcony-cold-light'; gLights.add(coldLight);
  const warmLight = new THREE.PointLight(0xffbf7a, 1.8, 2.4, 2); warmLight.position.set(4.5, 2.02, -4.15); warmLight.name = 'balcony-warm-light'; gLights.add(warmLight);

  // ===== 10. Склейка статики в единые меши =================================
  const matLinen = (M.linen || std({ color: 0xcbb897, roughness: .96 })).clone();
  merged(gArch, L.parapet, matParapet, 'parapet-walls', true);
  merged(gArch, L.frame, matFrame, 'glazing-frames', true);
  merged(gArch, L.trim, matTrim, 'trim-wood', true);
  merged(gArch, L.wood, matWood, 'shelf-and-crate', true);
  merged(gArch, L.metal, matSteel, 'tracks-and-stiles', true);
  merged(gArch, L.linen, matLinen, 'crate-linen', false);
  const glassAll = merged(gArch, glassGeo, matGlass, 'balcony-glass', false); glassAll.renderOrder = 30;
  const frostAll = merged(gArch, frostGeo, matFrost, 'balcony-frost', false); frostAll.renderOrder = 31;

  // ===== 11. Анимация: створка, мерцание гирлянды, свет =====================
  let slide = 0;
  const tmpC = new THREE.Color();
  function update(t, dt, state) {
    const d = clamp(dt || 0.016, 0, 0.05);
    const goal = state && state.balconyOpen ? 1 : 0;
    slide = damp(slide, goal, 5.2, d);
    if (Math.abs(slide - goal) < 0.0004) slide = goal;
    sashL.position.x = slide * SLIDE;
    coldLight.intensity = lerp(4.8, 6.4, slide);
    warmLight.intensity = 1.7 + .12 * Math.sin(t * 2.1) + .15 * slide;
    for (let i = 0; i < bulbs.length; i += 1) {
      const b = bulbs[i], k = .6 + .4 * (.5 + .5 * Math.sin(t * b.speed + b.phase));
      tmpC.setRGB(b.r * k, b.g * k, b.b * k);
      bulbMesh.setColorAt(i, tmpC); glowGeo.attributes.color.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
    }
    bulbMesh.instanceColor.needsUpdate = true; glowGeo.attributes.color.needsUpdate = true;
    glowMat.size = .34 + .018 * Math.sin(t * 1.7);
  }
  update(0, 0.016, ctx.state || {});

  let meshCount = 0, triCount = 0, instCount = 0;
  root.traverse((o) => {
    if (o.isInstancedMesh) { meshCount += 1; instCount += o.count; const g = o.geometry; triCount += ((g.index ? g.index.count : g.attributes.position.count) / 3) * o.count; }
    else if (o.isMesh) { meshCount += 1; const g = o.geometry; triCount += (g.index ? g.index.count : g.attributes.position.count) / 3; }
  });
  const stats = { objects: meshCount, jars: JARS.length, bulbs: bulbs.length, lights: 2, instances: instCount, triangles: Math.round(triCount) };
  const jarPositions = JARS.map((j) => ({ name: j.name, sub: j.sub, kind: j.kind, pos: [j.x, JAR_BASE[j.s], j.z], r: j.r, h: j.h }));
  return { group: root, update, stats, jarPositions, door: { left: sashL, right: sashR, slide: () => slide, travel: SLIDE }, lights: { cold: coldLight, warm: warmLight } };
}
export default createBalcony;
