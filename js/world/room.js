// miniNewYear · js/world/room.js
// Оболочка квартиры: подиум, полы, стены с проёмами, обои, плинтусы, карнизы,
// ковры, шторы, часы, календарь, картинки, радиатор и мелкий декор.
// Всё, что здесь есть, строит лид; мебель и предметы приходят из js/props/*.
import * as THREE from 'three';
import {
  T, TAU, makeRng, rngRange, dampAngle, drawRoundRect,
  box, rbox, cyl, sphere, plane, circle, torus, tube, instanced, group, blobShadow, lathe,
  starShape, extrude,
  canvasTexture as makeTex,
} from '../core/kit.js';
import { repeated } from '../core/textures.js';
import { WORLD, TABLE, TREE, ARMCHAIR, SIDE_TABLE, FLOOR_LAMP } from '../config.js';

const WALL_TILE = 1.8;
const PI = Math.PI;

// ===========================================================================
// 1. Текстуры, нарисованные специально для комнаты.
// ===========================================================================
function drawMainPlaque(g, W, H) {
  g.clearRect(0, 0, W, H);
  const gold = '#e4bd7b';
  g.strokeStyle = 'rgba(228,189,123,0.75)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(26, H - 16); g.lineTo(W - 26, H - 16); g.stroke();
  g.beginPath(); g.moveTo(70, 22); g.lineTo(250, 22); g.moveTo(W - 250, 22); g.lineTo(W - 70, 22); g.stroke();
  g.fillStyle = gold; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 46px Georgia, "Palatino Linotype", serif';
  g.fillText('ДВЕНАДЦАТЬ БЕЗ ПЯТИ', W / 2, 45);
  g.font = '500 18px Consolas, monospace'; g.fillStyle = 'rgba(228,189,123,0.8)';
  g.fillText('Н О В О Г О Д Н Я Я   М И Н И А Т Ю Р А   ·   2 0 2 7', W / 2, 82);
  g.fillStyle = gold; g.font = '26px Georgia, serif';
  g.fillText('✦', 46, 48); g.fillText('✦', W - 46, 48);
}
function drawSmallPlate(g, W, H, text) {
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(230,195,132,0.65)'; g.lineWidth = 2; g.strokeRect(8, 8, W - 16, H - 16);
  g.fillStyle = '#ecd19c'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 30px "Palatino Linotype", Georgia, serif';
  g.fillText(text, W / 2, H / 2 + 1);
}
function drawDoorPlate(g, W, H) {
  g.fillStyle = 'rgba(25,19,14,0.86)'; drawRoundRect(g, 2, 2, W - 4, H - 4, 22); g.fill();
  g.strokeStyle = 'rgba(216,177,107,0.85)'; g.lineWidth = 4; drawRoundRect(g, 9, 9, W - 18, H - 18, 18); g.stroke();
  g.fillStyle = '#e8c487'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 47px "Palatino Linotype", Georgia, serif';
  g.fillText('ТИХАЯ КОМНАТА', W / 2, H / 2 + 2);
  g.fillStyle = '#c9a56b'; g.font = '22px Georgia, serif';
  g.fillText('✦', 52, H / 2); g.fillText('✦', W - 52, H / 2);
}
function drawClockFace(g, W, H) {
  const c = W / 2, R = W / 2 - 8;
  const rg = g.createRadialGradient(c, c, 8, c, c, R);
  rg.addColorStop(0, '#f6ecd7'); rg.addColorStop(0.72, '#e8d9b9'); rg.addColorStop(1, '#bfa87e');
  g.fillStyle = rg; g.beginPath(); g.arc(c, c, R, 0, TAU); g.fill();
  g.strokeStyle = '#6d4b28'; g.lineWidth = 6; g.beginPath(); g.arc(c, c, R - 12, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(128,96,52,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(c, c, R - 36, 0, TAU); g.stroke();
  for (let i = 0; i < 60; i += 1) {
    const a = (i * TAU) / 60 - PI / 2; const major = i % 5 === 0;
    const r0 = R - (major ? 46 : 28), r1 = R - (major ? 24 : 20);
    g.strokeStyle = major ? '#3e2c18' : 'rgba(70,50,28,0.55)'; g.lineWidth = major ? 5 : 2;
    g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.stroke();
  }
  g.fillStyle = '#302112'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 58px Georgia, "Palatino Linotype", serif';
  g.fillText('12', c, c - R * 0.61 + 2); g.fillText('3', c + R * 0.61, c + 2);
  g.fillText('6', c, c + R * 0.62 + 2); g.fillText('9', c - R * 0.61, c + 2);
  g.font = '600 17px Georgia, serif'; g.fillStyle = 'rgba(55,37,18,0.8)';
  g.fillText('З А Р Я', c, c + 52);
  g.font = '14px Georgia, serif'; g.fillText('СССР', c, c - 58);
  g.fillStyle = 'rgba(90,60,28,0.2)';
  for (let i = 0; i < 16; i += 1) { g.beginPath(); g.arc(18 + (i * 71) % (W - 36), 22 + (i * 53) % (H - 44), 7 + (i % 3) * 4, 0, TAU); g.fill(); }
}
function drawCalendar(g, W, H) {
  g.fillStyle = '#f3ead8'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#8e2b23'; g.fillRect(0, 0, W, 188);
  g.fillStyle = '#f7e9cc'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 32px Georgia, serif'; g.fillText('Я Н В А Р Ь', W / 2, 58);
  g.font = '700 104px Georgia, serif'; g.fillText('2027', W / 2, 130);
  g.fillStyle = '#8e2b23'; g.font = '600 17px Arial, sans-serif';
  const days = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'];
  const colW = (W - 44) / 7;
  for (let i = 0; i < 7; i += 1) g.fillText(days[i], 22 + colW * (i + 0.5), 216);
  g.font = '600 28px Georgia, serif';
  const first = (new Date(2027, 0, 1).getDay() + 6) % 7;
  for (let d = 1; d <= 31; d += 1) {
    const idx = first + d - 1; const col = idx % 7; const row = Math.floor(idx / 7);
    const cx = 22 + colW * (col + 0.5); const cy = 262 + row * 54;
    g.fillStyle = col >= 5 ? '#a23a2c' : '#493724';
    if (d === 1) { g.beginPath(); g.arc(cx, cy - 2, 23, 0, TAU); g.fillStyle = '#b13b2e'; g.fill(); g.fillStyle = '#fff2d6'; g.fillText(String(d), cx, cy); }
    else g.fillText(String(d), cx, cy - 2);
  }
  g.fillStyle = '#8e2b23'; g.font = 'italic 22px Georgia, serif'; g.fillText('Пусть год будет тёплым', W / 2, H - 38);
  g.strokeStyle = '#b6986e'; g.lineWidth = 3; g.beginPath(); g.moveTo(50, 188); g.lineTo(W - 50, 188); g.stroke();
}
function drawWinterScene(g, W, H) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#18283f'); sky.addColorStop(0.5, '#4e5d79'); sky.addColorStop(0.78, '#b58d72'); sky.addColorStop(1, '#e7c69f');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const mx = W * 0.72, my = H * 0.26; const mg = g.createRadialGradient(mx, my, 4, mx, my, 110);
  mg.addColorStop(0, 'rgba(255,241,200,0.95)'); mg.addColorStop(0.22, 'rgba(255,230,175,0.6)'); mg.addColorStop(1, 'rgba(255,220,160,0)');
  g.fillStyle = mg; g.fillRect(mx - 120, my - 120, 240, 240);
  g.fillStyle = '#fff2cf'; g.beginPath(); g.arc(mx, my, 32, 0, TAU); g.fill();
  g.fillStyle = '#24364e'; g.beginPath(); g.moveTo(0, H * 0.74); g.quadraticCurveTo(W * 0.2, H * 0.62, W * 0.42, H * 0.75); g.quadraticCurveTo(W * 0.68, H * 0.66, W, H * 0.76); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  g.fillStyle = '#dce7f2'; g.beginPath(); g.moveTo(0, H * 0.78); g.quadraticCurveTo(W * 0.25, H * 0.69, W * 0.45, H * 0.79); g.quadraticCurveTo(W * 0.7, H * 0.72, W, H * 0.80); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  const houses = [[0.08, 0.74, 0.22], [0.38, 0.72, 0.16], [0.64, 0.75, 0.25], [0.84, 0.73, 0.13]];
  for (let k = 0; k < houses.length; k += 1) {
    const [hx, hy, hw] = houses[k]; const x = hx * W, y = hy * H, w = hw * W, h = w * 0.78;
    g.fillStyle = k % 2 ? '#5b3d32' : '#4d372e'; g.fillRect(x, y, w, h);
    g.fillStyle = '#e9eef5'; g.beginPath(); g.moveTo(x - 10, y + 4); g.lineTo(x + w * 0.5, y - h * 0.55); g.lineTo(x + w + 10, y + 4); g.closePath(); g.fill();
    g.fillStyle = '#efc27b'; for (let q = 0; q < 2; q += 1) g.fillRect(x + w * (0.22 + q * 0.38), y + h * 0.34, w * 0.17, h * 0.26);
    g.fillStyle = '#c9d6e4'; g.fillRect(x + w * 0.68, y - h * 0.38, w * 0.09, h * 0.3);
  }
  g.fillStyle = '#394452'; g.beginPath(); g.moveTo(W * 0.5, H * 0.38); g.lineTo(W * 0.535, H * 0.7); g.lineTo(W * 0.465, H * 0.7); g.closePath(); g.fill();
  g.fillStyle = '#d9c188'; g.beginPath(); g.arc(W * 0.5, H * 0.345, 12, 0, TAU); g.fill(); g.fillRect(W * 0.493, H * 0.36, 10, 36);
  for (const [tx, ty, s] of [[0.16, 0.86, 1], [0.3, 0.9, 0.75], [0.72, 0.87, 0.9], [0.9, 0.9, 0.7]]) {
    g.fillStyle = '#233a34'; for (let l = 0; l < 3; l += 1) { const yy = ty * H - l * 34 * s; g.beginPath(); g.moveTo(tx * W, yy - 70 * s); g.lineTo(tx * W + (48 - l * 8) * s, yy + 16); g.lineTo(tx * W - (48 - l * 8) * s, yy + 16); g.closePath(); g.fill(); }
    g.fillStyle = '#dbe7ef'; g.beginPath(); g.moveTo(tx * W, ty * H - 70 * s); g.lineTo(tx * W + 20 * s, ty * H - 40 * s); g.lineTo(tx * W - 20 * s, ty * H - 40 * s); g.closePath(); g.fill();
  }
  for (let i = 0; i < 90; i += 1) { g.fillStyle = 'rgba(245,250,255,' + (0.25 + (i % 5) * 0.13) + ')'; g.beginPath(); g.arc((i * 97 + 13) % W, (i * 53 + 9) % (H * 0.8), 1.5 + (i % 4), 0, TAU); g.fill(); }
  const vg = g.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, 'rgba(6,10,18,0.25)'); vg.addColorStop(0.5, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,8,6,0.35)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
}
function drawBullfinch(g, W, H) {
  g.fillStyle = '#e8dec6'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i += 1) { g.fillStyle = 'rgba(150,125,90,0.06)'; g.fillRect((i * 43) % W, (i * 71) % H, 50 + (i % 4) * 20, 1); g.fillRect((i * 37) % W, (i * 59) % H, 1, 40 + (i % 5) * 20); }
  g.strokeStyle = '#5e4533'; g.lineWidth = 14; g.lineCap = 'round';
  g.beginPath(); g.moveTo(W * 0.05, H * 0.76); g.bezierCurveTo(W * 0.3, H * 0.62, W * 0.55, H * 0.68, W * 0.95, H * 0.45); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.moveTo(W * 0.42, H * 0.68); g.quadraticCurveTo(W * 0.5, H * 0.58, W * 0.63, H * 0.55); g.stroke();
  for (const [bx, by] of [[0.63, 0.56], [0.7, 0.51], [0.8, 0.48], [0.89, 0.47], [0.55, 0.66], [0.74, 0.6], [0.86, 0.58]]) {
    for (let k = 0; k < 5; k += 1) { const a = k * TAU / 5 + bx * 4; g.fillStyle = k % 2 ? '#bb3526' : '#d24a2c'; g.beginPath(); g.arc(bx * W + Math.cos(a) * 12, by * H + Math.sin(a) * 12, 11, 0, TAU); g.fill(); }
    g.fillStyle = '#f2d7b2'; g.beginPath(); g.arc(bx * W, by * H, 3, 0, TAU); g.fill();
  }
  g.save(); g.translate(W * 0.42, H * 0.4); g.rotate(-0.1);
  g.fillStyle = '#8d9299'; g.beginPath(); g.ellipse(30, 92, 95, 60, 0.4, 0, TAU); g.fill();
  g.fillStyle = '#343c48'; g.beginPath(); g.ellipse(80, 66, 70, 52, -0.25, 0, TAU); g.fill();
  g.fillStyle = '#b93b2a'; g.beginPath(); g.ellipse(4, 82, 88, 67, 0.1, 0, TAU); g.fill();
  g.fillStyle = '#20242c'; g.beginPath(); g.arc(112, 24, 46, 0, TAU); g.fill();
  g.fillStyle = '#e8c07d'; g.beginPath(); g.moveTo(150, 20); g.lineTo(196, 34); g.lineTo(152, 44); g.closePath(); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(126, 18, 7, 0, TAU); g.fill(); g.fillStyle = '#15171b'; g.beginPath(); g.arc(128, 18, 3.5, 0, TAU); g.fill();
  g.fillStyle = '#d6dbe1'; g.beginPath(); g.ellipse(26, 125, 58, 22, 0.1, 0, TAU); g.fill();
  g.strokeStyle = '#51463c'; g.lineWidth = 5; g.beginPath(); g.moveTo(-30, 130); g.lineTo(-52, 175); g.moveTo(-15, 134); g.lineTo(-22, 180); g.stroke();
  g.restore();
  for (let i = 0; i < 34; i += 1) { g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc((i * 89 + 30) % W, (i * 61 + 17) % H, 2 + (i % 3) * 1.5, 0, TAU); g.fill(); }
}

// ===========================================================================
// 2. Сборка комнаты.
// ===========================================================================
export function createRoom(ctx) {
  const M = ctx.materials;
  const TX = ctx.textures;
  const root = new T.Group(); root.name = 'room';
  const rng = makeRng(WORLD.seed + 7);

  function add(m) { root.add(m); return m; }
  function wallpaper({ w, h, x, y, z, rotY = 0, u0 = 0, v0 = 0, tex = TX.wallpaperLiving, rough = 0.95, name = 'wallpaper' }) {
    const map = tex.clone(); map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(w / WALL_TILE, h / WALL_TILE); map.offset.set(u0 / WALL_TILE, v0 / WALL_TILE);
    map.anisotropy = TX.anisotropy || 4; map.needsUpdate = true;
    const mat = new T.MeshStandardMaterial({ map, roughness: rough, metalness: 0 });
    return add(plane(w, h, mat, { pos: [x, y, z], rot: [0, rotY, 0], name, receive: true }));
  }
  function stripX(x0, x1, y, z, h = 0.11, t = 0.028, mat = M.skirting, name = 'trim') {
    return add(box(Math.abs(x1 - x0), h, t, mat, { pos: [(x0 + x1) / 2, y, z], name }));
  }
  function stripZ(z0, z1, y, x, h = 0.11, t = 0.028, mat = M.skirting, name = 'trim') {
    return add(box(t, h, Math.abs(z1 - z0), mat, { pos: [x, y, (z0 + z1) / 2], name }));
  }

  // ----- 2.1. Подиум -------------------------------------------------------
  const woodPlinth = M.walnut.clone();
  woodPlinth.map = repeated(TX.woodWalnut, 4.2, 3.4); woodPlinth.map.anisotropy = TX.anisotropy; woodPlinth.roughness = 0.48;
  add(rbox(11.35, 0.15, 9.35, 0.04, woodPlinth, { pos: [-0.625, -0.095, -1.125], cast: true, name: 'plinth-deck', segments: 3 }));
  add(rbox(11.42, 0.045, 9.42, 0.025, M.trimLight, { pos: [-0.625, -0.1925, -1.125], cast: true, name: 'plinth-lip' }));
  const bodyWood = M.darkWood.clone();
  bodyWood.map = repeated(TX.woodDark, 4.5, 3.5); bodyWood.map.anisotropy = TX.anisotropy; bodyWood.roughness = 0.55;
  add(rbox(10.95, 0.28, 8.95, 0.03, bodyWood, { pos: [-0.625, -0.36, -1.125], cast: true, name: 'plinth-body' }));
  for (const [fx, fz] of [[-5.7, -5.25], [4.45, -5.25], [-5.7, 2.95], [4.45, 2.95]]) {
    add(cyl(0.18, 0.15, 0.06, M.trim, { pos: [fx, -0.53, fz], radial: 16, name: 'plinth-foot' }));
  }
  add(box(10.4, 0.008, 0.008, M.brass, { pos: [-0.625, -0.078, 3.557], name: 'plinth-inlay' }));
  const plaqueTex = makeTex(1600, 100, drawMainPlaque, { wrap: false, name: 'plaque-main' });
  add(plane(2.7, 0.169, new T.MeshBasicMaterial({ map: plaqueTex, transparent: true, toneMapped: false, depthWrite: false }), { pos: [-0.625, -0.105, 3.587], name: 'plaque-main', receive: false }));
  for (const sx of [-2.08, 0.83]) add(sphere(0.011, M.brass, { pos: [sx, -0.105, 3.59], ws: 10, hs: 8, name: 'plaque-rivet' }));
  function deckLabel(text, x, z) {
    const tex = makeTex(640, 76, (g, W, H) => drawSmallPlate(g, W, H, text), { wrap: false, name: 'plate-' + text });
    add(plane(0.56, 0.066, new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }), { pos: [x, -0.0115, z], rot: [-PI / 2, 0, 0], name: 'deck-label' }));
  }
  deckLabel('ГОСТИНАЯ', 1.35, 3.445);
  deckLabel('ТИХАЯ КОМНАТА', -4.18, 3.445);
  // тонкая латунная окантовка углов
  for (const [bx, bz] of [[-3.4, 3.42], [4.05, 3.42]]) add(sphere(0.026, M.brassDark, { pos: [bx, -0.018, bz], ws: 12, hs: 8, name: 'deck-stud' }));

  // ----- 2.2. Полы ---------------------------------------------------------
  add(box(7.0, 0.04, 6.5, M.floorLiving, { pos: [1.3, -0.02, 0.05], receive: true, name: 'floor-living' }));
  add(box(3.8, 0.04, 3.1, M.floorStudy, { pos: [-4.26, -0.02, 1.75], receive: true, name: 'floor-study' }));
  add(box(0.17, 0.014, 1.24, M.trimLight, { pos: [-2.28, 0.007, 2.02], name: 'threshold' }));

  // ----- 2.3. Корпуса стен -------------------------------------------------
  const wallCore = new T.MeshStandardMaterial({ color: 0x8e765d, roughness: 0.94 });
  const wallCaps = [];
  function wallBody(x, y, z, w, h, d, name) {
    const m = add(box(w, h, d, wallCore, { pos: [x, y, z], receive: true, cast: false, name }));
    wallCaps.push({ x, z, w, d, y: y + h / 2 });
    return m;
  }
  wallBody(0.14, 1.425, -3.28, 4.68, 2.85, 0.16, 'wall-back-left');
  wallBody(3.5, 2.605, -3.28, 2.04, 0.49, 0.16, 'wall-back-header');
  wallBody(4.66, 1.425, -3.28, 0.28, 2.85, 0.16, 'wall-back-right');
  wallBody(4.88, 1.425, 0.05, 0.16, 2.85, 6.5, 'wall-right');
  wallBody(-2.28, 1.425, -0.89, 0.16, 2.85, 4.62, 'wall-left-back');
  wallBody(-2.28, 1.425, 2.96, 0.16, 2.85, 0.68, 'wall-left-front');
  wallBody(-2.28, 2.535, 2.02, 0.16, 0.63, 1.2, 'wall-left-header');
  wallBody(-4.26, 1.425, 0.12, 3.8, 2.85, 0.16, 'wall-study-back');
  wallBody(-6.08, 1.425, 1.67, 0.16, 2.85, 3.26, 'wall-study-left');
  for (const c of wallCaps) add(box(c.w + 0.02, 0.035, c.d + 0.02, M.trim, { pos: [c.x, c.y + 0.0175, c.z], name: 'wall-cap' }));

  // ----- 2.4. Обои ---------------------------------------------------------
  wallpaper({ w: 4.68, h: 2.85, x: 0.14, y: 1.425, z: -3.195, u0: 0, v0: 0 });
  wallpaper({ w: 2.04, h: 0.49, x: 3.5, y: 2.605, z: -3.195, u0: 4.68, v0: 2.36 });
  wallpaper({ w: 0.28, h: 2.85, x: 4.66, y: 1.425, z: -3.195, u0: 6.72, v0: 0 });
  wallpaper({ w: 6.5, h: 2.85, x: 4.795, y: 1.425, z: 0.05, rotY: -PI / 2, u0: 0, v0: 0 });
  wallpaper({ w: 4.62, h: 2.85, x: -2.195, y: 1.425, z: -0.89, rotY: PI / 2, u0: 0, v0: 0 });
  wallpaper({ w: 0.68, h: 2.85, x: -2.195, y: 1.425, z: 2.96, rotY: PI / 2, u0: 0, v0: 0 });
  wallpaper({ w: 1.2, h: 0.63, x: -2.195, y: 2.535, z: 2.02, rotY: PI / 2, u0: 0, v0: 2.22 });
  wallpaper({ w: 3.634, h: 2.85, x: -4.183, y: 1.425, z: 0.205, u0: 0, v0: 0, tex: TX.wallpaperStudy, rough: 0.97 });
  wallpaper({ w: 3.1, h: 2.85, x: -5.995, y: 1.425, z: 1.75, rotY: PI / 2, u0: 0, v0: 0, tex: TX.wallpaperStudy, rough: 0.97 });
  wallpaper({ w: 1.22, h: 2.85, x: -2.365, y: 1.425, z: 0.81, rotY: -PI / 2, u0: 0, v0: 0, tex: TX.wallpaperStudy, rough: 0.97 });
  wallpaper({ w: 0.68, h: 2.85, x: -2.365, y: 1.425, z: 2.96, rotY: -PI / 2, u0: 0, v0: 0, tex: TX.wallpaperStudy, rough: 0.97 });
  wallpaper({ w: 1.2, h: 0.63, x: -2.365, y: 2.535, z: 2.02, rotY: -PI / 2, u0: 0, v0: 2.22, tex: TX.wallpaperStudy, rough: 0.97 });

  // ----- 2.5. Плинтусы, карнизы, наличники --------------------------------
  stripX(-2.2, 2.48, 0.058, -3.177, 0.105, 0.032, M.skirting, 'skirting-back');
  stripX(4.52, 4.8, 0.058, -3.177, 0.105, 0.032, M.skirting, 'skirting-back');
  stripZ(-3.2, 3.3, 0.058, 4.786, 0.105, 0.032, M.skirting, 'skirting-right');
  stripZ(-3.2, 1.35, 0.058, -2.182, 0.105, 0.032, M.skirting, 'skirting-left');
  stripZ(2.7, 3.3, 0.058, -2.182, 0.105, 0.032, M.skirting, 'skirting-left');
  stripX(-6.0, -2.37, 0.058, 0.217, 0.105, 0.028, M.skirting, 'skirting-study-back');
  stripZ(0.2, 3.3, 0.058, -5.979, 0.105, 0.028, M.skirting, 'skirting-study-left');
  stripZ(0.2, 1.35, 0.058, -2.379, 0.105, 0.028, M.skirting, 'skirting-study-shared');
  stripZ(2.7, 3.3, 0.058, -2.379, 0.105, 0.028, M.skirting, 'skirting-study-shared');
  stripX(-2.2, 4.8, 2.77, -3.179, 0.075, 0.038, M.trimLight, 'crown-back');
  stripZ(-3.2, 3.3, 2.77, 4.784, 0.075, 0.038, M.trimLight, 'crown-right');
  stripZ(-3.2, 1.35, 2.77, -2.18, 0.075, 0.038, M.trimLight, 'crown-left');
  stripZ(2.7, 3.3, 2.77, -2.18, 0.075, 0.038, M.trimLight, 'crown-left');
  stripX(-6.0, -2.37, 2.77, 0.219, 0.075, 0.028, M.trimLight, 'crown-study-back');
  stripZ(0.2, 3.3, 2.77, -5.981, 0.075, 0.028, M.trimLight, 'crown-study-left');
  // дверной проём: откосы, наличники, порог
  add(box(0.15, 2.22, 0.042, M.trim, { pos: [-2.28, 1.11, 1.438], name: 'jamb-l' }));
  add(box(0.15, 2.22, 0.042, M.trim, { pos: [-2.28, 1.11, 2.602], name: 'jamb-r' }));
  add(box(0.15, 0.042, 1.206, M.trim, { pos: [-2.28, 2.204, 2.02], name: 'jamb-top' }));
  for (const side of [1, -1]) {
    const cx = side < 0 ? -2.166 : -2.394;
    add(box(0.036, 2.33, 0.085, M.trim, { pos: [cx, 1.165, 1.38], name: 'casing-v' }));
    add(box(0.036, 2.33, 0.085, M.trim, { pos: [cx, 1.165, 2.66], name: 'casing-v' }));
    add(box(0.036, 0.085, 1.37, M.trim, { pos: [cx, 2.275, 2.02], name: 'casing-top' }));
  }
  const doorPlateTex = makeTex(768, 128, drawDoorPlate, { wrap: false, name: 'plate-quiet-room' });
  add(plane(0.56, 0.094, new T.MeshBasicMaterial({ map: doorPlateTex, transparent: true, toneMapped: false }), { pos: [-2.162, 2.48, 2.02], rot: [0, PI / 2, 0], name: 'door-plate' }));
  for (const dz of [1.79, 2.25]) add(sphere(0.008, M.brass, { pos: [-2.155, 2.48, dz], ws: 8, hs: 6, name: 'door-plate-rivet' }));

  // ----- 2.6. Ковры --------------------------------------------------------
  add(plane(3.9, 2.925, M.rugLiving, { pos: [0.75, 0.011, 0.30], rot: [-PI / 2, 0, 0], name: 'rug-living', receive: true }));
  const fringeItems = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 38; i += 1) {
      const zz = -1.115 + (i / 37) * 2.83;
      fringeItems.push({ pos: [0.75 + side * (1.95 + 0.035 + (i % 3) * 0.007), 0.012, zz], rot: [0, 0, rngRange(rng, -0.12, 0.12)], scale: [1, 1, rngRange(rng, 0.8, 1.2)] });
    }
  }
  add(instanced(new T.BoxGeometry(0.075, 0.0025, 0.012), M.linen, fringeItems, { name: 'rug-fringe', receive: true }));
  add(plane(1.12, 1.49, M.rugWall, { pos: [4.787, 1.78, -1.12], rot: [0, -PI / 2, 0], name: 'rug-wall', receive: true }));
  const wallFringe = [];
  for (let i = 0; i < 34; i += 1) wallFringe.push({ pos: [4.782, 1.015 - (i % 2) * 0.012, -1.67 + (i / 33) * 1.1], scale: [1, rngRange(rng, 0.75, 1.25), 1] });
  add(instanced(new T.BoxGeometry(0.006, 0.075, 0.012), M.linen, wallFringe, { name: 'rug-wall-fringe', receive: true }));
  add(cyl(0.018, 0.018, 1.26, M.brass, { pos: [4.775, 2.545, -1.12], rot: [PI / 2, 0, 0], radial: 12, name: 'rug-rod' }));
  add(sphere(0.034, M.brass, { pos: [4.775, 2.545, -1.76], ws: 14, hs: 10, name: 'rug-rod-finial' }));
  add(sphere(0.034, M.brass, { pos: [4.775, 2.545, -0.48], ws: 14, hs: 10, name: 'rug-rod-finial' }));
  // небольшой коврик перед дверью в тихую комнату
  add(plane(0.46, 0.94, M.rugStudy, { pos: [-1.93, 0.0125, 2.02], rot: [-PI / 2, 0, 0], name: 'mat-study-door', receive: true }));

  // ----- 2.7. Шторы у балконной двери -------------------------------------
  add(cyl(0.018, 0.018, 2.7, M.brass, { pos: [3.44, 2.56, -3.065], rot: [0, 0, PI / 2], radial: 14, name: 'curtain-rod' }));
  add(sphere(0.045, M.brass, { pos: [2.065, 2.56, -3.065], ws: 16, hs: 12, name: 'curtain-finial' }));
  add(sphere(0.045, M.brass, { pos: [4.815, 2.56, -3.065], ws: 16, hs: 12, name: 'curtain-finial' }));
  for (const bx of [2.14, 4.77]) add(cyl(0.012, 0.012, 0.16, M.brass, { pos: [bx, 2.56, -3.13], rot: [PI / 2, 0, 0], radial: 10, name: 'curtain-bracket' }));
  const drapeY = [2.55, 2.22, 1.82, 1.32, 0.94, 0.55, 0.14];
  const drapeHalf = [0.165, 0.175, 0.15, 0.06, 0.135, 0.185, 0.2];
  const drapeZ = [-3.055, -3.05, -3.075, -3.045, -3.01, -2.985, -2.96];
  function makeDrape(cx, sideSign) {
    const d = group('drape-' + (sideSign < 0 ? 'left' : 'right'));
    for (let f = 0; f < 7; f += 1) {
      const ff = (f / 6) * 2 - 1;
      const pts = drapeY.map((y, k) => [
        cx + ff * drapeHalf[k] + Math.sin(k * 0.7 + f * 1.4) * 0.012 * (1 - Math.abs(ff) * 0.3),
        y,
        drapeZ[k] + Math.cos(f * 2.1 + k * 0.5) * 0.026 * (0.5 + Math.abs(ff) * 0.5),
      ]);
      d.add(tube(pts, 0.028 + (f % 2) * 0.003, M.velvetWine, { seg: 25, radial: 7, cast: true, receive: true, name: 'drape-fold' }));
    }
    d.add(torus(0.078, 0.014, M.brass, { pos: [cx, 1.3, -3.02], rot: [PI / 2, 0, 0], radial: 8, tubular: 22, cast: true, name: 'drape-tie' }));
    d.add(cyl(0.013, 0.018, 0.1, M.brass, { pos: [cx + sideSign * 0.095, 1.245, -3.0], rot: [0, 0, 0.16 * sideSign], name: 'tassel-cord' }));
    d.add(lathe([[0.0, 0], [0.034, -0.035], [0.045, -0.085], [0.03, -0.13], [0.0, -0.15]], M.brass, { pos: [cx + sideSign * 0.105, 1.19, -3.0], seg: 14, cast: false, name: 'tassel' }));
    for (let r = 0; r < 5; r += 1) {
      d.add(torus(0.038, 0.0065, M.brassDark, { pos: [cx - 0.15 + r * 0.075, 2.565, -3.065], rot: [0, PI / 2, 0], radial: 6, tubular: 14, name: 'curtain-ring' }));
    }
    root.add(d); return d;
  }
  makeDrape(2.35, -1);
  makeDrape(4.56, 1);

  // бумажные снежинки на ниточках у карниза
  const flakeXs = [2.86, 3.5, 4.14];
  const flakeDrops = [0.26, 0.34, 0.22];
  flakeXs.forEach((x, i) => {
    const drop = flakeDrops[i];
    add(cyl(0.0022, 0.0022, drop + 0.04, M.twine, { pos: [x, 2.56 - (drop + 0.04) / 2, -2.99], radial: 5, name: 'flake-string' }));
    const fl = extrude(starShape(0.105, 0.058, 6), 0.006, M.paperWhite, { pos: [x, 2.56 - drop - 0.06, -2.99], rot: [0, 0, i * 0.45], bevel: false, name: 'paper-snowflake' });
    add(fl);
    add(sphere(0.014, M.gold, { pos: [x, 2.56 - drop - 0.06, -2.978], ws: 12, hs: 8, name: 'flake-center' }));
  });

  // ----- 2.8. Часы и календарь ---------------------------------------------
  const clock = group('wall-clock');
  clock.position.set(1.88, 2.25, -3.16); root.add(clock);
  const faceTex = makeTex(512, 512, drawClockFace, { wrap: false, name: 'clock-face' });
  clock.add(circle(0.132, new T.MeshBasicMaterial({ map: faceTex, toneMapped: true }), { pos: [0, 0, 0.008], name: 'clock-face' }));
  clock.add(torus(0.142, 0.016, M.brass, { pos: [0, 0, 0.018], radial: 10, tubular: 36, name: 'clock-rim' }));
  clock.add(cyl(0.021, 0.021, 0.022, M.brass, { pos: [0, 0, 0.048], rot: [PI / 2, 0, 0], radial: 14, name: 'clock-hub' }));
  const hourHand = group('clock-hour'); hourHand.position.z = 0.03; clock.add(hourHand);
  hourHand.add(box(0.016, 0.072, 0.006, M.blackPlastic, { pos: [0, 0.029, 0], name: 'hour-hand' }));
  hourHand.add(sphere(0.011, M.blackPlastic, { pos: [0, 0, 0], ws: 10, hs: 8, name: 'hour-hand-pin' }));
  const minuteHand = group('clock-minute'); minuteHand.position.z = 0.038; clock.add(minuteHand);
  minuteHand.add(box(0.011, 0.108, 0.005, M.blackPlastic, { pos: [0, 0.048, 0], name: 'minute-hand' }));
  const secondHand = group('clock-second'); secondHand.position.z = 0.045; clock.add(secondHand);
  secondHand.add(box(0.004, 0.122, 0.004, M.redPlastic, { pos: [0, 0.05, 0], name: 'second-hand' }));
  secondHand.add(torus(0.008, 0.003, M.redPlastic, { pos: [0, 0, 0], radial: 5, tubular: 12, name: 'second-ring' }));
  let minuteAngle = -(55 / 60) * TAU;
  let hourAngle = -((11 + 55 / 60) / 12) * TAU;
  minuteHand.rotation.z = minuteAngle; hourHand.rotation.z = hourAngle;
  const calTex = makeTex(512, 680, drawCalendar, { wrap: false, name: 'calendar-2027', anisotropy: 4 });
  add(plane(0.25, 0.332, new T.MeshBasicMaterial({ map: calTex, toneMapped: true }), { pos: [1.88, 1.72, -3.177], name: 'calendar-2027' }));
  add(box(0.27, 0.018, 0.012, M.brass, { pos: [1.88, 1.894, -3.176], name: 'calendar-bar' }));
  for (let i = 0; i < 7; i += 1) add(torus(0.008, 0.0026, M.brass, { pos: [1.79 + i * 0.029, 1.909, -3.17], rot: [PI / 2, 0, 0], radial: 5, tubular: 10, name: 'calendar-ring' }));
  add(sphere(0.012, M.brass, { pos: [1.88, 1.925, -3.17], ws: 10, hs: 8, name: 'calendar-pin' }));

  // ----- 2.9. Картины на правой стене -------------------------------------
  function framedPicture({ z, y, w, h, draw, title, frameMat = M.trim }) {
    const tex = makeTex(512, Math.round(512 * h / w), draw, { wrap: false, name: 'art-' + title });
    add(plane(w, h, new T.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0 }), { pos: [4.788, y, z], rot: [0, -PI / 2, 0], name: 'art-' + title, receive: true }));
    const fw = 0.036, t = 0.028;
    add(box(t, h + 0.07, fw, frameMat, { pos: [4.771, y, z - w / 2 - 0.018], cast: true, name: 'frame-v' }));
    add(box(t, h + 0.07, fw, frameMat, { pos: [4.771, y, z + w / 2 + 0.018], cast: true, name: 'frame-v' }));
    add(box(t, fw, w + 0.07, frameMat, { pos: [4.771, y + h / 2 + 0.018, z], cast: true, name: 'frame-h' }));
    add(box(t, fw, w + 0.07, frameMat, { pos: [4.771, y - h / 2 - 0.018, z], cast: true, name: 'frame-h' }));
    add(box(0.012, 0.012, 0.03, M.brass, { pos: [4.79, y + h / 2 + 0.075, z], name: 'frame-hook' }));
    add(cyl(0.003, 0.003, 0.065, M.brassDark, { pos: [4.796, y + h / 2 + 0.06, z], radial: 5, name: 'frame-string' }));
  }
  framedPicture({ z: 1.44, y: 2.1, w: 0.36, h: 0.46, draw: drawWinterScene, title: 'winter', frameMat: M.brassDark });
  framedPicture({ z: 2.05, y: 2.07, w: 0.29, h: 0.34, draw: drawBullfinch, title: 'bullfinch', frameMat: M.oak });

  // ----- 2.10. Радиатор у правой стены -------------------------------------
  const radiator = group('radiator');
  radiator.position.set(4.69, 0, 2.82); root.add(radiator);
  for (let i = 0; i < 8; i += 1) {
    radiator.add(rbox(0.105, 0.5, 0.075, 0.03, M.paintCream, { pos: [0, 0.4, -0.34 + i * 0.097], cast: true, name: 'radiator-fin' }));
  }
  radiator.add(cyl(0.022, 0.022, 0.82, M.paintCream, { pos: [-0.045, 0.63, 0], rot: [PI / 2, 0, 0], radial: 14, name: 'radiator-top-pipe' }));
  radiator.add(cyl(0.022, 0.022, 0.82, M.paintCream, { pos: [-0.045, 0.16, 0], rot: [PI / 2, 0, 0], radial: 14, name: 'radiator-bottom-pipe' }));
  radiator.add(cyl(0.02, 0.02, 0.3, M.paintCream, { pos: [-0.04, 0.22, -0.44], radial: 12, name: 'radiator-riser' }));
  radiator.add(cyl(0.022, 0.022, 0.12, M.brass, { pos: [-0.04, 0.47, 0.43], rot: [PI / 2, 0, 0], radial: 12, name: 'radiator-valve' }));
  radiator.add(torus(0.038, 0.012, M.redPlastic, { pos: [-0.04, 0.47, 0.51], rot: [0, 0, 0], radial: 8, tubular: 18, name: 'radiator-knob' }));
  radiator.add(box(0.1, 0.035, 0.06, M.paintCream, { pos: [0, 0.05, -0.34], name: 'radiator-foot' }));
  radiator.add(box(0.1, 0.035, 0.06, M.paintCream, { pos: [0, 0.05, 0.34], name: 'radiator-foot' }));
  add(blobShadow(0.44, 0.95, 0.3, { x: 4.68, z: 2.82, y: 0.0132, name: 'blob-radiator' }));

  // ----- 2.11. Кабель, удлинитель и мелочи --------------------------------
  const stripGroup = group('power-strip'); stripGroup.position.set(1.38, 0.018, -2.91); root.add(stripGroup);
  stripGroup.add(rbox(0.28, 0.036, 0.072, 0.012, M.whitePlastic, { pos: [0, 0.018, 0], cast: true, name: 'strip-body' }));
  for (let i = 0; i < 3; i += 1) {
    stripGroup.add(cyl(0.014, 0.014, 0.004, M.blackPlastic, { pos: [-0.082 + i * 0.062, 0.038, 0], radial: 16, name: 'strip-socket' }));
  }
  stripGroup.add(box(0.026, 0.012, 0.028, M.redPlastic, { pos: [0.1, 0.04, 0], name: 'strip-switch' }));
  add(tube([[1.5, 0.018, -2.94], [1.72, 0.016, -3.07], [2.1, 0.015, -3.12], [2.9, 0.014, -3.13], [3.7, 0.014, -3.12], [4.25, 0.014, -3.05], [4.55, 0.014, -2.8], [4.66, 0.014, -2.3], [4.7, 0.014, -1.6], [4.69, 0.014, -0.7], [4.55, 0.014, -0.22]], 0.0065, M.rubber, { seg: 46, radial: 6, name: 'floor-cable', receive: true }));
  add(tube([[1.76, 0.5, -2.86], [1.77, 0.28, -2.9], [1.74, 0.06, -2.96], [1.61, 0.02, -2.93]], 0.0075, M.rubber, { seg: 16, radial: 6, name: 'strip-cable', receive: true }));
  // запасной клубок гирлянды у стенки
  add(torus(0.095, 0.017, M.pineMid, { pos: [1.38, 0.032, -2.72], rot: [PI / 2, 0, 0.25], radial: 6, tubular: 28, name: 'spare-tinsel' }));
  add(torus(0.07, 0.014, M.pineLight, { pos: [1.42, 0.045, -2.73], rot: [PI / 2, 0, -0.15], radial: 6, tubular: 24, name: 'spare-tinsel' }));

  // ----- 2.12. Мягкие тени под мебелью -------------------------------------
  const shadowSpots = [
    [TABLE.cx, TABLE.cz, 2.15, 1.05, 0.4],
    [0.5, -2.95, 2.2, 0.6, 0.42],
    [TREE.x, TREE.z, 1.7, 1.5, 0.46],
    [ARMCHAIR.x, ARMCHAIR.z, 1.35, 1.2, 0.42],
    [SIDE_TABLE.x, SIDE_TABLE.z, 0.62, 0.62, 0.32],
    [FLOOR_LAMP.x, FLOOR_LAMP.z, 0.46, 0.46, 0.3],
  ];
  shadowSpots.forEach(([x, z, w, d, o], i) => add(blobShadow(w, d, o, { x, z, y: 0.0135, name: 'blob-floor-' + i })));
  for (const s of TABLE.seats) add(blobShadow(0.46, 0.46, 0.26, { x: s.chair[0], z: s.chair[1], y: 0.0138, name: 'blob-seat-' + s.id }));

  // ----- 2.13. Осыпавшиеся иголки -----------------------------------------
  const needles = [];
  for (let i = 0; i < 26; i += 1) {
    const a = rngRange(rng, -0.7, 0.9); const rr = rngRange(rng, 0.35, 1.45);
    needles.push({ pos: [TREE.x + Math.cos(a) * rr, 0.014 + (i % 3) * 0.001, TREE.z + 0.55 + Math.sin(a) * rr * 0.55], rot: [0, rngRange(rng, 0, TAU), 0], scale: [rngRange(rng, 0.6, 1.2), 1, 1], color: i % 3 === 0 ? 0x5a7a44 : (i % 3 === 1 ? 0x264b32 : 0x7d6c3c) });
  }
  add(instanced(new T.BoxGeometry(0.055, 0.003, 0.006), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), needles, { name: 'pine-needles', receive: true }));

  // ----- 2.14. Часы идут: 23:55 → 00:00 ------------------------------------
  function update(t, dt, state) {
    const targetMinute = state.newYear ? 0 : -(55 / 60) * TAU;
    const targetHour = state.newYear ? 0 : -((11 + 55 / 60) / 12) * TAU;
    minuteAngle = dampAngle(minuteAngle, targetMinute, state.newYear ? 2.4 : 10, dt);
    hourAngle = dampAngle(hourAngle, targetHour, state.newYear ? 2.4 : 10, dt);
    minuteHand.rotation.z = minuteAngle; hourHand.rotation.z = hourAngle;
    secondHand.rotation.z = -(t * TAU) / 60;
  }

  return { group: root, update };
}

export default createRoom;
