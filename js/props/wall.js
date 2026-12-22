// miniNewYear · js/props/wall.js
// Советская стенка 1984 года, хрусталь, книги и телевизор «Горизонт»
// с тремя кадрами новогоднего эфира и открывающейся правой витриной.
import * as THREE from 'three';
import { TAU, makeRng, clamp, damp, group, mesh, rbox, canvasTexture, glowTexture, glowSprite, mergeGeometriesSafe, drawRoundRect, instanced, tube } from '../core/kit.js';
import { WALL_UNIT } from '../config.js';
const TV_W = 960, TV_H = 540;
const F_SERIF = 'Georgia, "Palatino Linotype", "Times New Roman", serif';
const F_SANS = 'Arial, "Segoe UI", sans-serif';
const TICKERS = [
  'ДО НОВОГО, 2027 ГОДА ОСТАЛОСЬ 5 МИНУТ   •   В МОСКВЕ ИДЁТ СНЕГ   •   НОВОГОДНЕЕ ОБРАЩЕНИЕ ПРЕЗИДЕНТА РОССИИ   •   ', 'КУРАНТЫ УДАРЯТ В ПОЛНОЧЬ   •   ДО НОВОГО, 2027 ГОДА — 5 МИНУТ   •   С НАСТУПАЮЩИМ НОВЫМ ГОДОМ!   •   ', 'С НОВЫМ, 2027 ГОДОМ!   •   СЧАСТЬЯ, ЗДОРОВЬЯ И МИРА   •   РОССИЯ · 2027   •   ',,
];
// ============================================================================
// 1. Canvas-помощники для телевизионной картинки
// ============================================================================
function cText(g, text, x, y, gap = 0, align = 'left') {
  const chars = Array.from(text);
  let total = 0;
  for (const ch of chars) total += g.measureText(ch).width + gap;
  total -= gap;
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const prev = g.textAlign; g.textAlign = 'left';
  for (const ch of chars) { g.fillText(ch, cx, y); cx += g.measureText(ch).width + gap; }
  g.textAlign = prev;
  return total;
}
function cFlake(g, x, y, r, color, lw = 2) {
  g.save(); g.translate(x, y); g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round';
  for (let k = 0; k < 6; k += 1) {
    g.rotate(Math.PI / 3);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r);
    for (const d of [0.45, 0.72]) {
      g.moveTo(0, -r * d); g.lineTo(r * 0.3, -r * (d + 0.22));
      g.moveTo(0, -r * d); g.lineTo(-r * 0.3, -r * (d + 0.22));
    }
    g.stroke();
  }
  g.restore();
}
function cStar(g, x, y, r, fill, stroke) {
  g.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = Math.max(1, r * 0.14); g.stroke(); }
}
function cSnow(g, W, H, t, n, seed, alpha = 0.8) {
  const rng = makeRng(seed);
  for (let i = 0; i < n; i += 1) {
    const x0 = rng() * W, y0 = rng() * H, r = 0.9 + rng() * 2.8, sp = 14 + rng() * 42, ph = rng() * TAU, drift = 6 + rng() * 20;
    const y = (y0 + t * sp) % H;
    const x = x0 + Math.sin(t * 0.9 + ph) * drift + (y / H - 0.5) * drift;
    g.globalAlpha = alpha * (0.3 + 0.65 * rng());
    g.fillStyle = i % 7 === 0 ? '#ffe7b8' : '#e9f2ff';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}
function cStars(g, W, H, n, seed, alpha = 0.8, maxR = 1.8) {
  const rng = makeRng(seed);
  for (let i = 0; i < n; i += 1) {
    const x = rng() * W, y = rng() * H, r = 0.5 + rng() * maxR;
    g.globalAlpha = alpha * (0.25 + 0.7 * rng()) * (0.72 + 0.28 * Math.sin(2 + i * 1.3));
    g.fillStyle = i % 5 === 0 ? '#ffd998' : '#eef3ff'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}
function cFlag(g, x, y, w, h, t, alpha = 1) {
  g.save(); g.globalAlpha *= alpha;
  const cols = ['#f5f5f2', '#2c4fa3', '#c42a2a'];
  for (let band = 0; band < 3; band += 1) {
    g.beginPath();
    for (let i = 0; i <= w; i += 5) { const wv = Math.sin(i * 0.058 + t * 2.1 + band * 0.3) * h * 0.045 + Math.sin(i * 0.021 - t * 1.4) * h * 0.022; if (i === 0) g.moveTo(x, y + band * h / 3 + wv); else g.lineTo(x + i, y + band * h / 3 + wv); }
    for (let i = w; i >= 0; i -= 5) { const wv = Math.sin(i * 0.058 + t * 2.1 + band * 0.3) * h * 0.045 + Math.sin(i * 0.021 - t * 1.4) * h * 0.022; g.lineTo(x + i, y + (band + 1) * h / 3 + wv); }
    g.closePath(); g.fillStyle = cols[band]; g.fill();
  }
  g.restore();
}
function cFir(g, x, base, h, w, lights = true) {
  g.fillStyle = '#5a3d22'; g.fillRect(x - w * 0.045, base - h * 0.12, w * 0.09, h * 0.12);
  for (let i = 0; i < 3; i += 1) {
    const yy = base - h * 0.1 - i * h * 0.26, ww = w * (1 - i * 0.24);
    g.fillStyle = ['#113829', '#174534', '#1d4e3a'][i];
    g.beginPath(); g.moveTo(x, yy - h * 0.46); g.lineTo(x + ww / 2, yy); g.lineTo(x - ww / 2, yy); g.closePath(); g.fill();
  }
  if (lights) {
    for (let i = 0; i < 10; i += 1) {
      const yy = base - h * 0.14 - (i % 5) * h * 0.13, xx = x + Math.sin(i * 2.39 + 0.4) * w * 0.27 * (1 - (i % 5) * 0.1);
      g.fillStyle = ['#ffd27a', '#ffb45c', '#ec5a4c'][i % 3];
      g.beginPath(); g.arc(xx, yy, 2.3 + (i % 2), 0, TAU); g.fill();
    }
  }
}
// Спасская башня: стены с зубцами, ярус звона, шатёр, часы (23:55) и рубиновая звезда.
function cTower(g, x, base, s, t) {
  const brick = '#7d2e28', brickD = '#55201c', brickL = '#9c3d32';
  g.fillStyle = brick; g.fillRect(x - 178 * s, base - 58 * s, 356 * s, 58 * s);
  for (let i = 0; i < 11; i += 1) g.fillRect(x - 178 * s + i * 33.5 * s, base - 76 * s, 19 * s, 20 * s);
  g.fillStyle = brick; g.beginPath(); g.moveTo(x - 54 * s, base - 50 * s); g.lineTo(x - 46 * s, base - 148 * s); g.lineTo(x + 46 * s, base - 148 * s); g.lineTo(x + 54 * s, base - 50 * s); g.closePath(); g.fill();
  g.fillStyle = brickL; g.fillRect(x - 46 * s, base - 148 * s, 15 * s, 98 * s);
  g.fillStyle = brickD; g.fillRect(x + 31 * s, base - 148 * s, 15 * s, 98 * s);
  g.fillStyle = brick; g.fillRect(x - 40 * s, base - 214 * s, 80 * s, 66 * s);
  g.fillStyle = brickD; g.fillRect(x - 40 * s, base - 214 * s, 80 * s, 7 * s);
  g.fillStyle = '#1a1115';
  for (const dx of [-23, 0, 23]) { g.beginPath(); g.arc(x + dx * s, base - 184 * s, 10 * s, Math.PI, 0); g.lineTo(x + (dx + 10) * s, base - 150 * s); g.lineTo(x + (dx - 10) * s, base - 150 * s); g.closePath(); g.fill(); }
  g.fillStyle = '#2a5a44'; g.beginPath(); g.moveTo(x - 48 * s, base - 214 * s); g.lineTo(x - 27 * s, base - 255 * s); g.lineTo(x - 18 * s, base - 278 * s); g.lineTo(x + 18 * s, base - 278 * s); g.lineTo(x + 27 * s, base - 255 * s); g.lineTo(x + 48 * s, base - 214 * s); g.closePath(); g.fill();
  g.fillStyle = '#3d7057'; g.beginPath(); g.moveTo(x - 48 * s, base - 214 * s); g.lineTo(x - 27 * s, base - 255 * s); g.lineTo(x - 18 * s, base - 278 * s); g.lineTo(x - 6 * s, base - 278 * s); g.lineTo(x - 20 * s, base - 214 * s); g.closePath(); g.fill();
  g.strokeStyle = '#c9a45a'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x, base - 278 * s); g.lineTo(x, base - 292 * s); g.stroke();
  const starY = base - 302 * s, glowR = (34 + 5 * Math.sin(t * 2.2)) * s;
  const sg = g.createRadialGradient(x, starY, 2 * s, x, starY, glowR);
  sg.addColorStop(0, 'rgba(255,120,90,.75)'); sg.addColorStop(1, 'rgba(255,80,60,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(x, starY, glowR, 0, TAU); g.fill();
  cStar(g, x, starY, 13 * s, '#e33a2e', '#ffcf78');
  // часы
  const cy = base - 106 * s, cr = 25 * s;
  g.fillStyle = '#f2e3bd'; g.beginPath(); g.arc(x, cy, cr, 0, TAU); g.fill();
  g.strokeStyle = '#c08b3d'; g.lineWidth = 3 * s; g.beginPath(); g.arc(x, cy, cr, 0, TAU); g.stroke();
  g.strokeStyle = '#3a2a1c';
  for (let k = 0; k < 12; k += 1) {
    const a = (k * Math.PI) / 6; g.lineWidth = (k % 3 === 0 ? 2.4 : 1.3) * s;
    g.beginPath(); g.moveTo(x + Math.sin(a) * cr * 0.82, cy - Math.cos(a) * cr * 0.82); g.lineTo(x + Math.sin(a) * cr * 0.94, cy - Math.cos(a) * cr * 0.94); g.stroke();
  }
  g.strokeStyle = '#24160e'; g.lineCap = 'round';
  const ah = -Math.PI / 2 + (11.92 / 12) * TAU, am = -Math.PI / 2 + (55 / 60) * TAU;
  g.lineWidth = 4.6 * s; g.beginPath(); g.moveTo(x, cy); g.lineTo(x + Math.cos(ah) * cr * 0.48, cy + Math.sin(ah) * cr * 0.48); g.stroke();
  g.lineWidth = 2.8 * s; g.beginPath(); g.moveTo(x, cy); g.lineTo(x + Math.cos(am) * cr * 0.76, cy + Math.sin(am) * cr * 0.76); g.stroke();
  g.fillStyle = '#c9a45a'; g.beginPath(); g.arc(x, cy, 3.2 * s, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,196,110,.95)';
  for (const w of [[-31, -88], [18, -74], [-14, -62], [34, -134], [-31, -128]]) g.fillRect(x + w[0] * s, base + w[1] * s, 6 * s, 10 * s);
}
function cGlassFX(g, W, H, t) {
  g.fillStyle = 'rgba(0,0,0,0.055)';
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 2);
  const gx = (((t * 0.08) % 1.6) - 0.3) * W;
  const gr = g.createLinearGradient(gx - 140, 0, gx + 140, H);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 1.02);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.4)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
}
function cChrome(g, W, H, t, frame, newYear) {
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = 'rgba(150,20,24,.95)'; drawRoundRect(g, 24, 18, 248, 42, 9); g.fill();
  g.fillStyle = 'rgba(255,255,255,' + (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 3.1))).toFixed(3) + ')';
  g.beginPath(); g.arc(46, 39, 6.5, 0, TAU); g.fill();
  g.fillStyle = '#fff4e2'; g.font = '700 23px ' + F_SANS; cText(g, 'ПРЯМОЙ ЭФИР', 62, 40, 1.8);
  const live = newYear ? '00:00' : frame === 2 ? '23:59' : '23:55', date = newYear ? '1 ЯНВАРЯ 2027' : '31 ДЕКАБРЯ 2026';
  g.fillStyle = 'rgba(5,9,17,.58)'; drawRoundRect(g, W - 176, 14, 160, 86, 10); g.fill();
  g.strokeStyle = 'rgba(222,183,110,.55)'; g.lineWidth = 1.5; drawRoundRect(g, W - 176, 14, 160, 86, 10); g.stroke();
  g.fillStyle = '#e6c891'; g.font = '700 14px ' + F_SANS; cText(g, date, W - 96, 32, 1.0, 'center');
  g.fillStyle = '#fff8ea'; g.font = '700 42px ' + F_SANS; g.textAlign = 'center'; g.fillText(live, W - 96, 68);
  g.fillStyle = '#f0dfbd'; g.font = '700 16px ' + F_SANS; cText(g, 'РОССИЯ', W - 96, 113, 3.0, 'center');
  g.fillStyle = '#f5f4f0'; g.fillRect(W - 130, 125, 22, 4); g.fillStyle = '#2c4fa3'; g.fillRect(W - 107, 125, 22, 4); g.fillStyle = '#c42a2a'; g.fillRect(W - 84, 125, 22, 4);
  g.textAlign = 'left';
}
function cTicker(g, W, H, t, text) {
  const y0 = H - 32;
  g.save();
  g.fillStyle = 'rgba(5,8,15,.93)'; g.fillRect(0, y0, W, 32);
  g.fillStyle = '#c8a25b'; g.fillRect(0, y0, W, 2);
  g.beginPath(); g.rect(0, y0 + 2, W, 30); g.clip();
  g.font = '700 20px ' + F_SANS; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#f1e2c4';
  const tw = g.measureText(text).width + 64;
  let x = -((t * 76) % tw);
  while (x < W) { g.fillText(text, x, y0 + 18); x += tw; }
  g.restore();
}
// ============================================================================
// 2. Три кадра эфира
// ============================================================================
function drawAddress(g, W, H, t) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#060f22'); sky.addColorStop(0.5, '#12284a'); sky.addColorStop(1, '#263650');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  cStars(g, W, H, 46, 71, 0.9);
  cTower(g, 120, 430, 0.62, t); cTower(g, 844, 430, 0.54, t);
  cFir(g, 48, 438, 250, 150); cFir(g, 214, 438, 215, 130); cFir(g, 916, 438, 260, 150);
  cSnow(g, W, H, t, 40, 77, 0.55);
  const warm = g.createRadialGradient(480, 250, 30, 480, 250, 330);
  warm.addColorStop(0, 'rgba(255,206,136,.36)'); warm.addColorStop(0.55, 'rgba(190,122,62,.16)'); warm.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = warm; g.fillRect(130, 0, 700, 470);
  // флаг
  g.strokeStyle = '#d7bf8f'; g.lineWidth = 3; g.beginPath(); g.moveTo(640, 100); g.lineTo(640, 236); g.stroke();
  cFlag(g, 642, 112, 108, 70, t);
  // кресло и пиджак
  g.fillStyle = '#2a1c17'; drawRoundRect(g, 374, 150, 212, 264, 42); g.fill();
  const suit = g.createLinearGradient(344, 250, 616, 410);
  suit.addColorStop(0, '#272832'); suit.addColorStop(0.5, '#181920'); suit.addColorStop(1, '#0d0e13');
  g.fillStyle = suit; g.beginPath(); g.moveTo(350, 420); g.quadraticCurveTo(346, 316, 405, 287); g.quadraticCurveTo(445, 272, 462, 250); g.lineTo(498, 250); g.quadraticCurveTo(515, 272, 555, 287); g.quadraticCurveTo(614, 316, 610, 420); g.closePath(); g.fill();
  g.fillStyle = '#eeebe2'; g.beginPath(); g.moveTo(461, 250); g.lineTo(499, 250); g.lineTo(487, 346); g.closePath(); g.fill();
  g.fillStyle = '#ad1d25'; g.beginPath(); g.moveTo(474, 270); g.lineTo(486, 270); g.lineTo(493, 330); g.lineTo(480, 362); g.lineTo(467, 330); g.closePath(); g.fill();
  g.fillStyle = '#8a151c'; g.beginPath(); g.moveTo(474, 270); g.lineTo(480, 290); g.lineTo(467, 330); g.closePath(); g.fill();
  g.strokeStyle = '#343541'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(461, 252); g.lineTo(438, 306); g.lineTo(462, 356); g.moveTo(499, 252); g.lineTo(522, 306); g.lineTo(498, 356); g.stroke();
  // шея, голова, волосы
  g.fillStyle = '#c99878'; g.fillRect(464, 228, 32, 32);
  g.fillStyle = '#e2b292'; g.beginPath(); g.ellipse(480, 186, 45, 57, 0, 0, TAU); g.fill();
  g.fillStyle = '#d3a180'; g.beginPath(); g.ellipse(480, 206, 45, 38, 0, 0, Math.PI); g.fill();
  g.fillStyle = '#d8a887'; g.beginPath(); g.ellipse(434, 190, 8, 13, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(526, 190, 8, 13, 0, 0, TAU); g.fill();
  g.fillStyle = '#98938d'; g.beginPath(); g.ellipse(480, 152, 47, 36, 0, Math.PI, TAU); g.fill();
  g.beginPath(); g.moveTo(434, 160); g.quadraticCurveTo(424, 190, 437, 212); g.lineTo(444, 184); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(526, 160); g.quadraticCurveTo(536, 190, 523, 212); g.lineTo(516, 184); g.closePath(); g.fill();
  g.fillStyle = 'rgba(228,222,214,.45)'; g.beginPath(); g.ellipse(456, 136, 22, 8, -0.25, 0, TAU); g.fill();
  // черты лица
  g.fillStyle = '#58463a'; g.beginPath(); g.ellipse(461, 179, 11, 3.4, -0.1, 0, TAU); g.fill(); g.beginPath(); g.ellipse(499, 179, 11, 3.4, 0.1, 0, TAU); g.fill();
  g.fillStyle = '#2c2520'; g.beginPath(); g.ellipse(462, 191, 5.2, 3.6, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(498, 191, 5.2, 3.6, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(464, 190, 1.4, 0, TAU); g.fill(); g.beginPath(); g.arc(500, 190, 1.4, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(150,96,72,.9)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(480, 193); g.lineTo(477, 212); g.lineTo(485, 217); g.stroke();
  g.strokeStyle = '#8a4a40'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(465, 228); g.quadraticCurveTo(480, 238, 496, 228); g.stroke();
  g.strokeStyle = 'rgba(135,88,66,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(462, 210); g.quadraticCurveTo(451, 220, 457, 232); g.moveTo(498, 210); g.quadraticCurveTo(509, 220, 503, 232); g.stroke();
  // стол
  const desk = g.createLinearGradient(0, 350, 0, 430);
  desk.addColorStop(0, '#8a562c'); desk.addColorStop(1, '#3b2211');
  g.fillStyle = desk; g.beginPath(); g.moveTo(0, 374); g.lineTo(W, 356); g.lineTo(W, 430); g.lineTo(0, 430); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,226,178,.24)'; g.beginPath(); g.moveTo(0, 374); g.lineTo(W, 356); g.lineTo(W, 362); g.lineTo(0, 380); g.closePath(); g.fill();
  // микрофон
  g.strokeStyle = '#17181b'; g.lineWidth = 5; g.beginPath(); g.moveTo(352, 390); g.lineTo(360, 286); g.stroke();
  g.fillStyle = '#24252a'; g.beginPath(); g.ellipse(362, 280, 10, 16, 0.2, 0, TAU); g.fill();
  // бумаги
  g.fillStyle = '#eee6d2'; g.beginPath(); g.moveTo(600, 380); g.lineTo(682, 366); g.lineTo(696, 390); g.lineTo(612, 404); g.closePath(); g.fill();
  g.fillStyle = 'rgba(92,80,58,.45)'; for (let i = 0; i < 4; i += 1) g.fillRect(616 + i * 4, 383 - i * 1.9, 48, 2);
  // лампа
  g.save(); g.globalAlpha = 0.62 + 0.14 * Math.sin(t * 1.7);
  const lg = g.createRadialGradient(756, 306, 6, 756, 306, 140);
  lg.addColorStop(0, 'rgba(255,226,170,.62)'); lg.addColorStop(0.45, 'rgba(255,186,100,.24)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lg; g.fillRect(610, 160, 320, 260); g.restore();
  g.strokeStyle = '#c6a566'; g.lineWidth = 5; g.beginPath(); g.moveTo(756, 318); g.lineTo(756, 384); g.stroke();
  g.fillStyle = '#c8a35f'; g.beginPath(); g.ellipse(756, 386, 36, 7, 0, 0, TAU); g.fill();
  g.fillStyle = '#e4bc77'; g.beginPath(); g.moveTo(726, 268); g.lineTo(786, 268); g.lineTo(804, 320); g.lineTo(708, 320); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,244,210,.5)'; g.beginPath(); g.moveTo(736, 272); g.lineTo(768, 272); g.lineTo(780, 316); g.lineTo(722, 316); g.closePath(); g.fill();
  // маленькая ёлочка на столе
  cFir(g, 152, 384, 138, 86);
  // нижняя треть
  const band = g.createLinearGradient(0, 398, 0, 508);
  band.addColorStop(0, '#611118'); band.addColorStop(1, '#2b070b');
  g.fillStyle = band; g.fillRect(0, 398, W, 110);
  g.fillStyle = '#d8ad62'; g.fillRect(0, 398, W, 3); g.fillStyle = 'rgba(216,173,98,.35)'; g.fillRect(0, 405, W, 1);
  g.fillStyle = '#f1d6a2'; g.font = '700 27px ' + F_SANS; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  cText(g, 'НОВОГОДНЕЕ ОБРАЩЕНИЕ ПРЕЗИДЕНТА РОССИИ', 42, 433, 1.2);
  g.save(); g.font = '700 54px ' + F_SERIF; g.fillStyle = '#ffe8b6'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 12; g.shadowOffsetY = 3;
  g.fillText('С Новым, 2027 годом!', 40, 490); g.restore();
}
function drawKremlinFrame(g, W, H, t) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#050e20'); sky.addColorStop(0.45, '#102847'); sky.addColorStop(0.82, '#2c4568'); sky.addColorStop(1, '#566781');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  cStars(g, W, H, 64, 313, 0.9, 1.7);
  g.save(); g.globalAlpha = 0.75 + 0.1 * Math.sin(t * 1.1);
  const mg = g.createRadialGradient(656, 94, 10, 656, 94, 110); mg.addColorStop(0, 'rgba(255,238,200,.5)'); mg.addColorStop(1, 'rgba(255,238,200,0)');
  g.fillStyle = mg; g.fillRect(530, 0, 250, 220); g.restore();
  g.fillStyle = '#f4e6c4'; g.beginPath(); g.arc(656, 94, 32, 0, TAU); g.fill();
  g.fillStyle = 'rgba(205,185,150,.5)'; g.beginPath(); g.arc(644, 84, 7, 0, TAU); g.fill(); g.beginPath(); g.arc(668, 106, 5, 0, TAU); g.fill();
  cFir(g, 36, 474, 290, 170); cFir(g, 925, 474, 270, 155); cFir(g, 606, 470, 190, 108);
  cTower(g, 80, 462, 0.56, t); cTower(g, 766, 462, 0.7, t); cTower(g, 356, 462, 1.07, t);
  // золотые кольца «курантов» вокруг часов
  const cx = 356, cy = 462 - 106 * 1.07;
  g.save(); g.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const p = (t * 0.42 + i / 3) % 1;
    g.strokeStyle = 'rgba(255,210,130,' + (0.62 * (1 - p)).toFixed(3) + ')'; g.lineWidth = 3;
    g.beginPath(); g.arc(cx, cy, 32 + p * 72, 0, TAU); g.stroke();
  }
  g.restore();
  cSnow(g, W, H, t, 60, 711, 0.85);
  const band = g.createLinearGradient(0, 372, 0, 508);
  band.addColorStop(0, 'rgba(5,11,22,0)'); band.addColorStop(0.34, 'rgba(5,11,22,.82)'); band.addColorStop(1, 'rgba(5,11,22,.97)');
  g.fillStyle = band; g.fillRect(0, 356, W, 152);
  g.fillStyle = '#d8ad62'; g.fillRect(0, 400, W, 2);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#e5c690'; g.font = '700 20px ' + F_SANS; cText(g, 'МОСКВА · КРАСНАЯ ПЛОЩАДЬ · КУРАНТЫ', W / 2, 428, 3.2, 'center');
  g.save(); g.font = '700 48px ' + F_SERIF; g.fillStyle = '#fff1d2'; g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
  g.fillText('До Нового, 2027 года — 5 минут', W / 2, 482); g.restore();
  g.textAlign = 'left';
}
function drawGreeting(g, W, H, t, newYear) {
  const bg = g.createRadialGradient(W / 2, H * 0.46, 30, W / 2, H * 0.5, W * 0.74);
  bg.addColorStop(0, '#841726'); bg.addColorStop(0.42, '#4e0c17'); bg.addColorStop(1, '#130307');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, H * 0.46); g.rotate(t * 0.035);
  for (let i = 0; i < 30; i += 1) {
    g.rotate(TAU / 30);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(W, -24); g.lineTo(W, 24); g.closePath();
    g.fillStyle = 'rgba(255,214,140,' + (0.028 + 0.028 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.7))).toFixed(3) + ')'; g.fill();
  }
  g.restore();
  const rng = makeRng(909);
  for (let i = 0; i < 38; i += 1) {
    const x = rng() * W, y = rng() * H * 0.8, r = 5 + rng() * 17;
    g.fillStyle = 'rgba(255,215,150,' + (0.05 + 0.12 * rng() * (0.6 + 0.4 * Math.sin(t * 1.4 + i))).toFixed(3) + ')';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  cStars(g, W, H, 58, 203, 0.95, 1.6);
  for (let i = 0; i < 9; i += 1) cFlake(g, 70 + i * 103, 84 + (i % 3) * 118 + Math.sin(t * 0.8 + i) * 12, 7 + (i % 3) * 3, 'rgba(255,238,200,' + (0.16 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.8 + i))).toFixed(3) + ')', 1.6);
  cSnow(g, W, H, t, 70, 811, 0.8);
  cTower(g, 64, 536, 0.5, t); cTower(g, 892, 536, 0.48, t);
  cFir(g, 46, 532, 190, 115); cFir(g, 918, 532, 180, 108);
  g.strokeStyle = '#d7bf8f'; g.lineWidth = 3; g.beginPath(); g.moveTo(40, 300); g.lineTo(40, 330); g.moveTo(838, 300); g.lineTo(838, 330); g.stroke();
  cFlag(g, 42, 300, 88, 58, t, 0.95); cFlag(g, 840, 300, 88, 58, t, 0.95);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#f2d08c'; g.font = '700 23px ' + F_SANS; cText(g, 'НОВОГОДНИЙ ЭФИР · 2027', W / 2, 112, 4.5, 'center');
  const gold = g.createLinearGradient(0, 140, 0, 380);
  gold.addColorStop(0, '#fff7dc'); gold.addColorStop(0.45, '#f7d58f'); gold.addColorStop(0.64, '#e3b05a'); gold.addColorStop(1, '#ffe5a9');
  g.save(); g.shadowColor = 'rgba(36,3,5,.9)'; g.shadowBlur = 18; g.shadowOffsetY = 6; g.fillStyle = gold;
  g.font = '700 108px ' + F_SERIF; g.fillText('С НОВЫМ', W / 2, 226);
  g.fillText('2027 ГОДОМ!', W / 2, 352);
  g.restore();
  g.strokeStyle = 'rgba(240,203,133,.82)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(226, 398); g.lineTo(432, 398); g.moveTo(528, 398); g.lineTo(734, 398); g.stroke();
  cStar(g, 480, 398, 14, '#ffe2a4', null);
  g.fillStyle = '#f8e2b8'; g.font = '700 30px ' + F_SANS; cText(g, 'РОССИЯ · 2027', W / 2, 446, 5.5, 'center');
  for (const [sx, sy, sr, sp] of [[54, 210, 9, 0.2], [906, 186, 8, 1.4], [68, 428, 7, 2.2], [896, 438, 9, 0.8], [182, 78, 6, 1.9], [778, 72, 7, 2.7], [912, 286, 7, 0.5], [46, 250, 6, 1.1]]) {
    g.save(); g.globalAlpha = 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4 + sp * 3)); cStar(g, sx, sy, sr, '#ffe9bc', null); g.restore();
  }
  g.textAlign = 'left';
}
function drawTvFrame(g, W, H, frame, t, newYear) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0; g.lineCap = 'butt'; g.setLineDash([]);
  if (frame === 0) drawAddress(g, W, H, t); else if (frame === 1) drawKremlinFrame(g, W, H, t); else drawGreeting(g, W, H, t, newYear);
  cGlassFX(g, W, H, t); cChrome(g, W, H, t, frame, newYear); cTicker(g, W, H, t, TICKERS[frame]);
  g.restore();
}
// ============================================================================
// 3. Служебные помощники геометрии и прочие canvas-текстуры
// ============================================================================
function boxUV(g, s = 2.0) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i += 1) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    let u, v;
    if (ny > nx && ny > nz) { u = p.getX(i); v = p.getZ(i); }
    else if (nx > nz) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u * s, v * s);
  }
  uv.needsUpdate = true;
}
function prepMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}
function mergeColored(parts) {
  const list = [];
  for (const p of parts) {
    const g = prepMerge(p.geo.clone());
    if (p.matrix) g.applyMatrix4(p.matrix);
    const c = new THREE.Color(p.color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    list.push(g);
  }
  return mergeGeometriesSafe(list);
}
// Старое семейное фото и портрет — атлас 512×384 (две половины).
function photoAtlas() {
  return canvasTexture(512, 384, (g, W, H) => {
    g.save(); g.beginPath(); g.rect(0, 0, 256, 384); g.clip();
    let bg = g.createLinearGradient(0, 0, 0, 384); bg.addColorStop(0, '#d6c09a'); bg.addColorStop(1, '#9b8460'); g.fillStyle = bg; g.fillRect(0, 0, 256, 384);
    g.fillStyle = 'rgba(236,226,205,.5)'; g.fillRect(150, 40, 84, 100); g.strokeStyle = 'rgba(90,70,48,.55)'; g.lineWidth = 4; g.strokeRect(150, 40, 84, 100); g.beginPath(); g.moveTo(192, 40); g.lineTo(192, 140); g.moveTo(150, 90); g.lineTo(234, 90); g.stroke();
    cFir(g, 42, 256, 150, 86);
    g.fillStyle = '#6f4a2d'; g.fillRect(20, 278, 216, 18); g.fillStyle = '#5a3a22'; g.fillRect(36, 296, 12, 60); g.fillRect(208, 296, 12, 60);
    g.fillStyle = '#c9ae82'; g.fillRect(86, 262, 40, 16); g.fillStyle = '#8e2a26'; g.beginPath(); g.arc(106, 262, 14, Math.PI, 0); g.fill();
    const person = (x, hy, r, coat, face, hair) => {
      g.fillStyle = coat; g.beginPath(); g.moveTo(x - r * 2.1, 286); g.quadraticCurveTo(x - r * 2.2, hy + r * 1.2, x - r * 0.8, hy + r * 0.6); g.lineTo(x + r * 0.8, hy + r * 0.6); g.quadraticCurveTo(x + r * 2.2, hy + r * 1.2, x + r * 2.1, 286); g.closePath(); g.fill();
      g.fillStyle = face; g.beginPath(); g.ellipse(x, hy, r * 0.84, r, 0, 0, TAU); g.fill();
      g.fillStyle = hair; g.beginPath(); g.ellipse(x, hy - r * 0.55, r * 0.88, r * 0.6, 0, Math.PI, TAU); g.fill();
      g.fillStyle = '#3a2c20'; g.beginPath(); g.arc(x - r * 0.32, hy - r * 0.05, 1.8, 0, TAU); g.arc(x + r * 0.32, hy - r * 0.05, 1.8, 0, TAU); g.fill();
      g.strokeStyle = '#7a4436'; g.lineWidth = 2; g.beginPath(); g.arc(x, hy + r * 0.22, r * 0.32, 0.15, Math.PI - 0.15); g.stroke();
    };
    person(78, 168, 27, '#3d352b', '#c8a17a', '#2e241a'); person(178, 174, 25, '#6e3e33', '#d3ac85', '#4b3020'); person(128, 208, 20, '#7e4b2b', '#d7b28b', '#5b3d24');
    const rng = makeRng(31);
    for (let i = 0; i < 1800; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,244,220,.08)' : 'rgba(40,28,16,.09)'; g.fillRect(rng() * 256, rng() * 384, 1 + rng() * 2, 1 + rng() * 2); }
    const vg = g.createRadialGradient(128, 192, 80, 128, 192, 240); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(35,22,10,.62)'); g.fillStyle = vg; g.fillRect(0, 0, 256, 384);
    g.fillStyle = '#f3e8d0'; g.font = 'italic 18px Georgia, "Times New Roman", serif'; g.textAlign = 'right'; g.fillText('1978', 238, 356);
    g.restore();
    g.save(); g.beginPath(); g.rect(256, 0, 256, 384); g.clip();
    bg = g.createLinearGradient(256, 0, 512, 384); bg.addColorStop(0, '#b7ae9d'); bg.addColorStop(1, '#756c5e'); g.fillStyle = bg; g.fillRect(256, 0, 256, 384);
    g.fillStyle = '#4a4137'; g.beginPath(); g.moveTo(262, 384); g.quadraticCurveTo(280, 300, 356, 286); g.lineTo(412, 286); g.quadraticCurveTo(490, 300, 508, 384); g.closePath(); g.fill();
    g.fillStyle = '#7c3a32'; g.beginPath(); g.ellipse(384, 196, 82, 104, 0, 0, TAU); g.fill();
    g.fillStyle = '#d8c1a2'; g.beginPath(); g.ellipse(384, 202, 55, 72, 0, 0, TAU); g.fill();
    g.fillStyle = '#7c3a32'; g.beginPath(); g.ellipse(384, 148, 75, 42, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(50,30,24,.5)'; g.beginPath(); g.moveTo(318, 150); g.quadraticCurveTo(384, 116, 450, 150); g.lineTo(448, 168); g.quadraticCurveTo(384, 136, 320, 168); g.closePath(); g.fill();
    g.fillStyle = '#3a2d28'; g.beginPath(); g.arc(364, 200, 4, 0, TAU); g.arc(404, 200, 4, 0, TAU); g.fill();
    g.strokeStyle = '#5b3a30'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(364, 190); g.quadraticCurveTo(356, 186, 352, 192); g.moveTo(404, 190); g.quadraticCurveTo(412, 186, 416, 192); g.stroke();
    g.strokeStyle = '#8a5145'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(384, 204); g.lineTo(380, 224); g.lineTo(388, 228); g.stroke();
    g.strokeStyle = '#8a4a40'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(368, 240); g.quadraticCurveTo(384, 252, 400, 240); g.stroke();
    g.strokeStyle = 'rgba(110,75,55,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(350, 220); g.quadraticCurveTo(342, 234, 350, 246); g.moveTo(418, 220); g.quadraticCurveTo(426, 234, 418, 246); g.stroke();
    const rng2 = makeRng(32);
    for (let i = 0; i < 1800; i += 1) { g.fillStyle = rng2() < 0.5 ? 'rgba(255,250,238,.06)' : 'rgba(30,24,18,.09)'; g.fillRect(256 + rng2() * 256, rng2() * 384, 1 + rng2() * 2, 1 + rng2() * 2); }
    const vg2 = g.createRadialGradient(384, 192, 80, 384, 192, 240); vg2.addColorStop(0, 'rgba(0,0,0,0)'); vg2.addColorStop(1, 'rgba(25,18,12,.62)'); g.fillStyle = vg2; g.fillRect(256, 0, 256, 384);
    g.fillStyle = '#f3e8d0'; g.font = 'italic 18px Georgia, "Times New Roman", serif'; g.textAlign = 'right'; g.fillText('мама, 1962', 496, 356);
    g.restore(); g.textAlign = 'left';
  }, { name: 'family-photos', anisotropy: 4 });
}
// Два журнала на полке: «Огонёк» и «Советский экран» (атлас 768×384).
function magazineAtlas() {
  return canvasTexture(768, 384, (g, W, H) => {
    g.fillStyle = '#efe3c8'; g.fillRect(0, 0, 384, 384);
    g.fillStyle = '#b32422'; g.fillRect(0, 0, 384, 96);
    g.fillStyle = '#f8ecd2'; g.font = '700 66px ' + F_SERIF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ОГОНЁК', 192, 52);
    const bg = g.createLinearGradient(0, 114, 0, 366); bg.addColorStop(0, '#16324e'); bg.addColorStop(1, '#2d4c65'); g.fillStyle = bg; g.fillRect(16, 112, 352, 256);
    cFir(g, 192, 362, 240, 158);
    cSnow(g, 384, 384, 0.8, 30, 22, 0.8);
    g.fillStyle = '#f8ecd2'; g.font = '700 34px ' + F_SERIF; g.fillText('НОВЫЙ ГОД', 192, 144);
    g.fillStyle = '#f8ecd2'; g.fillRect(24, 338, 336, 36); g.fillStyle = '#b32422'; g.font = '700 21px ' + F_SANS; g.fillText('№ 52 · ДЕКАБРЬ 1984', 192, 357);
    g.strokeStyle = '#b32422'; g.lineWidth = 5; g.strokeRect(11, 100, 362, 280);
    g.fillStyle = '#142a44'; g.fillRect(384, 0, 384, 384);
    g.fillStyle = '#e9ddc2'; g.font = '700 46px ' + F_SANS; g.fillText('СОВЕТСКИЙ', 576, 54); g.fillText('ЭКРАН', 576, 108);
    g.fillStyle = '#0c1b2c'; g.fillRect(400, 140, 352, 152);
    g.fillStyle = '#e9ddc2'; for (let i = 0; i < 8; i += 1) { g.fillRect(408 + i * 44, 150, 20, 12); g.fillRect(408 + i * 44, 272, 20, 12); }
    for (let i = 0; i < 3; i += 1) { g.fillStyle = ['#3b6a8a', '#6a4c3e', '#4a6a52'][i]; g.fillRect(416 + i * 110, 176, 96, 82); g.fillStyle = 'rgba(240,225,190,.8)'; g.beginPath(); g.arc(464 + i * 110, 208, 17, 0, TAU); g.fill(); g.fillRect(446 + i * 110, 228, 36, 22); }
    g.fillStyle = '#e0b568'; g.font = '700 28px ' + F_SERIF; g.fillText('«ИРОНИЯ СУДЬБЫ»', 576, 326);
    g.fillStyle = '#cfd9e4'; g.font = '700 20px ' + F_SANS; g.fillText('№ 12 · 1984', 576, 360);
    g.textAlign = 'left';
  }, { name: 'magazines', anisotropy: 4 });
}
// Передняя панель радиолы «Вега-202».
function radioPanel() {
  return canvasTexture(512, 224, (g, W, H) => {
    const rng = makeRng(555);
    g.fillStyle = '#1b1c1f'; g.fillRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#3b3d42'); bg.addColorStop(0.45, '#232528'); bg.addColorStop(1, '#141517'); g.fillStyle = bg; g.fillRect(6, 6, W - 12, H - 12);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#e8d9b5'; g.font = '700 21px ' + F_SANS; g.fillText('ВЕГА-202', 24, 28);
    g.fillStyle = '#c7b894'; g.font = '700 10px ' + F_SANS; g.fillText('СТЕРЕО', 24, 46);
    for (const sx of [80, 180]) {
      g.fillStyle = '#0e0f11'; g.beginPath(); g.arc(sx, 122, 54, 0, TAU); g.fill();
      g.strokeStyle = '#5c5f63'; g.lineWidth = 3; g.beginPath(); g.arc(sx, 122, 54, 0, TAU); g.stroke();
      for (let r = 10; r < 50; r += 9) { g.strokeStyle = 'rgba(150,152,154,.36)'; g.lineWidth = 1.5; g.beginPath(); g.arc(sx, 122, r, 0, TAU); g.stroke(); }
      g.fillStyle = '#24262a'; g.beginPath(); g.arc(sx, 122, 14, 0, TAU); g.fill();
    }
    g.fillStyle = '#0b0c0e'; drawRoundRect(g, 252, 20, 228, 98, 8); g.fill();
    g.strokeStyle = '#66696d'; g.lineWidth = 2.5; drawRoundRect(g, 252, 20, 228, 98, 8); g.stroke();
    g.fillStyle = 'rgba(80,68,54,.95)'; g.fillRect(264, 32, 204, 44);
    g.fillStyle = '#17181a'; g.beginPath(); g.arc(318, 54, 13, 0, TAU); g.fill(); g.beginPath(); g.arc(404, 54, 13, 0, TAU); g.fill();
    g.fillStyle = '#d9d4c4'; g.beginPath(); g.arc(318, 54, 5, 0, TAU); g.fill(); g.beginPath(); g.arc(404, 54, 5, 0, TAU); g.fill();
    g.fillStyle = 'rgba(180,160,130,.4)'; g.fillRect(284, 82, 172, 26);
    for (let i = 0; i < 7; i += 1) { g.fillStyle = ['#d8d4c8', '#b32420', '#d8d4c8', '#384a5c'][i % 4]; g.fillRect(256 + i * 31, 126, 24, 16); }
    g.fillStyle = '#d8c9a2'; drawRoundRect(g, 252, 152, 228, 38, 4); g.fill();
    g.strokeStyle = '#2a241b'; for (let i = 0; i < 22; i += 1) { const xx = 260 + i * 10; g.lineWidth = i % 4 === 0 ? 2 : 1; g.beginPath(); g.moveTo(xx, 156); g.lineTo(xx, 168); g.stroke(); }
    g.fillStyle = '#2a241b'; g.font = '700 10px ' + F_SANS; g.textAlign = 'center'; g.fillText('88', 268, 184); g.fillText('100', 362, 184); g.fillText('108', 456, 184);
    g.strokeStyle = '#b1231e'; g.lineWidth = 3; g.beginPath(); g.moveTo(338, 156); g.lineTo(338, 186); g.stroke();
    g.fillStyle = '#d5533a'; g.beginPath(); g.arc(488, 142, 4, 0, TAU); g.fill();
    for (let i = 0; i < 500; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.05)'; g.fillRect(rng() * W, rng() * H, 2, 1); }
    g.textAlign = 'left';
  }, { name: 'vega-202', anisotropy: 4 });
}
function tvBadge() {
  return canvasTexture(384, 64, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#e9c583'; g.font = '700 36px ' + F_SANS; cText(g, 'ГОРИЗОНТ', 56, 33, 4.2);
    cStar(g, 32, 32, 12, '#e9c583', null);
  }, { name: 'tv-badge', anisotropy: 4 });
}
function boxLabel() {
  return canvasTexture(256, 64, (g, W, H) => {
    g.fillStyle = '#dcc79e'; g.fillRect(0, 0, W, H); g.strokeStyle = '#7e2a24'; g.lineWidth = 3; g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#7e2a24'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 20px ' + F_SANS; g.fillText('ЁЛОЧНЫЕ УКРАШЕНИЯ', W / 2, 25);
    g.font = '700 14px ' + F_SANS; g.fillText('1984', W / 2, 47);
  }, { name: 'box-label', anisotropy: 4 });
}
function flakeDecal() {
  return canvasTexture(128, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.shadowColor = 'rgba(200,225,255,.9)'; g.shadowBlur = 6;
    cFlake(g, 64, 64, 54, '#eaf2ff', 5.5); cFlake(g, 64, 64, 28, 'rgba(214,232,255,.85)', 3);
    g.beginPath(); g.arc(64, 64, 6, 0, TAU); g.fillStyle = '#eef5ff'; g.fill();
  }, { name: 'snowflake-decal', anisotropy: 4 });
}
function glintTex() {
  return canvasTexture(64, 64, (g) => {
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.25, 'rgba(255,240,210,.8)'); rg.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(255,248,230,.95)'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 2); g.lineTo(32, 62); g.moveTo(2, 32); g.lineTo(62, 32); g.stroke();
  }, { name: 'glint', anisotropy: 4 });
}
function postcardTex() {
  return canvasTexture(512, 320, (g, W, H) => {
    const rng = makeRng(77);
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#f5ead2'); bg.addColorStop(1, '#e6d3b0'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#b3452f'; g.lineWidth = 6; g.strokeRect(14, 14, W - 28, H - 28);
    g.strokeStyle = '#c79a4c'; g.lineWidth = 2; g.strokeRect(24, 24, W - 48, H - 48);
    g.lineCap = 'round';
    for (let i = 0; i < 8; i += 1) {
      const yy = 120 + i * 16;
      g.strokeStyle = '#31543b'; g.lineWidth = 5; g.beginPath(); g.moveTo(58, yy + 18); g.quadraticCurveTo(96, yy - 6, 132 + i * 3, yy - 28); g.stroke();
      g.strokeStyle = '#3f6a4b'; g.lineWidth = 3;
      for (let k = 0; k < 5; k += 1) { const px = 70 + k * 13, py = yy + 6 - k * 4; g.beginPath(); g.moveTo(px, py); g.lineTo(px - 14, py - 8); g.moveTo(px, py); g.lineTo(px - 9, py + 13); g.stroke(); }
    }
    for (const [bx, by, bc] of [[88, 116, '#b5322a'], [124, 176, '#d0a24a'], [77, 214, '#284f74']]) { g.fillStyle = bc; g.beginPath(); g.arc(bx, by, 12, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(bx - 4, by - 4, 3, 0, TAU); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#9c2b26'; g.font = '700 62px ' + F_SERIF; g.fillText('С Новым', 332, 128); g.fillText('годом!', 332, 190);
    g.fillStyle = '#b8863f'; g.font = '700 42px ' + F_SERIF; g.fillText('2027', 332, 246);
    g.fillStyle = '#6b5b46'; g.font = 'italic 17px Georgia, "Times New Roman", serif'; g.fillText('счастья, мира и тепла', 332, 278);
    for (let i = 0; i < 1200; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(100,70,30,.045)'; g.fillRect(rng() * W, rng() * H, 1 + rng() * 2, 1); }
    g.textAlign = 'left';
  }, { name: 'postcard', anisotropy: 4 });
}
// ============================================================================
// 4. createWallUnit
// ============================================================================
export function createWallUnit(ctx) {
  const rng = makeRng(19841231), T = ctx.textures || {}, S0 = ctx.state || {};
  const root = group('wall-unit');
  root.userData.about = 'Советская стенка 1984 года, хрусталь и телевизор «Горизонт»';
  // --- материалы ---
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const woodMain = std({ map: T.woodOak || null, color: 0xe9c79b, roughness: 0.42, metalness: 0.02, envMapIntensity: 0.9 });
  const woodLight = std({ map: T.woodOak || null, color: 0xffe1b8, roughness: 0.38, metalness: 0.02, envMapIntensity: 0.9 });
  const woodDark = std({ map: T.woodWalnut || null, color: 0xc19f79, roughness: 0.5, metalness: 0.02, envMapIntensity: 0.8 });
  const woodDeep = std({ map: T.woodDark || null, color: 0x8a7057, roughness: 0.62, metalness: 0.02 });
  const woodTrim = std({ map: T.woodWalnut || null, color: 0x7a5a3e, roughness: 0.48, metalness: 0.03 });
  const brassMat = std({ color: 0xc8a15a, metalness: 0.9, roughness: 0.26, envMapIntensity: 1.3 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdfeeea, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.05 });
  const crystalMat = new THREE.MeshPhysicalMaterial({ color: 0xf0f8ff, roughness: 0.035, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.1, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0xffcf9a, emissiveIntensity: 0.06 });
  const wb = { main: [], light: [], dark: [], deep: [], trim: [], brass: [], glass: [], crystal: [] }, col = [];
  const addBox = (b, w, h, d, x, y, z, us = 2.0) => { const g = new THREE.BoxGeometry(w, h, d); if (us) boxUV(g, us); g.translate(x, y, z); wb[b].push(g); return g; };
  const addGeo = (b, geo, x = 0, y = 0, z = 0) => { if (x || y || z) geo.translate(x, y, z); wb[b].push(geo); return geo; };
  const addCol = (geo, color, x = 0, y = 0, z = 0) => { if (x || y || z) geo.translate(x, y, z); col.push({ geo, color }); return geo; };
  // --- каркас, цоколь, карниз ---
  addBox('deep', 2.10, .09, .34, .50, .045, -3.01);
  addBox('trim', 2.10, .022, .02, .50, .078, -2.838);
  addBox('dark', 2.15, .675, .38, .50, .4275, -2.99);
  addBox('light', 2.16, .035, .48, .50, .7825, -2.95);
  addBox('main', 2.16, .02, .016, .50, .774, -2.702);
  addBox('dark', .035, 2.57, .465, -.5625, 1.375, -2.9675);
  addBox('dark', .035, 2.57, .465, 1.5625, 1.375, -2.9675);
  addBox('main', .04, 1.415, .44, -.085, 1.5075, -2.96);
  addBox('main', .04, 1.415, .44, 1.085, 1.5075, -2.96);
  addBox('light', .016, 1.38, .014, -.085, 1.50, -2.731);
  addBox('light', .016, 1.38, .014, 1.085, 1.50, -2.731);
  addBox('main', 2.16, .04, .475, .50, 2.232, -2.9625);
  addBox('brass', 2.02, .006, .006, .50, 2.238, -2.722, 0);
  for (let i = 0; i < 14; i += 1) addBox('light', .05, .026, .022, -.53 + i * .156, 2.207, -2.728);
  addBox('dark', 2.15, .40, .395, .50, 2.452, -2.9925);
  addBox('main', 2.16, .036, .455, .50, 2.671, -2.955);
  addBox('light', 2.16, .02, .475, .50, 2.696, -2.947);
  addBox('main', 2.16, .014, .45, .50, 2.713, -2.955);
  addBox('light', 1.12, .032, .41, .50, 1.244, -2.925);       // полка под ТВ
  addBox('main', 1.12, .022, .012, .50, 1.244, -2.714);
  addBox('deep', 2.10, 2.55, .014, .50, 1.385, -3.155, 3.2);  // задняя стенка
  addBox('dark', 1.10, 1.40, .012, .50, 1.51, -3.142);
  for (const cx of [-.325, 1.325]) { addBox('dark', .408, 1.395, .012, cx, 1.505, -3.145); for (const ox of [-.12, 0, .12]) addBox('light', .012, 1.30, .008, cx + ox, 1.50, -3.135); }
  // --- фасады нижнего серванта ---
  const panelFront = (x, y, w, h, zf, border = .056) => {
    addBox('main', w, h, .022, x, y, zf - .011);
    addBox('trim', w - border, h - border, .010, x, y, zf + .001);
    addBox('light', w - border - .018, h - border - .018, .014, x, y, zf + .007);
  };
  const knob = (x, y, faceZ, s = 1) => {
    addGeo('brass', new THREE.SphereGeometry(.016 * s, 12, 8), x, y, faceZ + .026);
    const neck = new THREE.CylinderGeometry(.0075 * s, .0105 * s, .022, 8); neck.rotateX(Math.PI / 2); addGeo('brass', neck, x, y, faceZ + .013);
    const ros = new THREE.CylinderGeometry(.025 * s, .025 * s, .006, 14); ros.rotateX(Math.PI / 2); addGeo('brass', ros, x, y, faceZ + .003);
  };
  const pull = (x, y, faceZ) => {
    const bar = new THREE.CylinderGeometry(.0075, .0075, .135, 8); bar.rotateZ(Math.PI / 2); addGeo('brass', bar, x, y, faceZ + .030);
    for (const s of [-1, 1]) { const p = new THREE.CylinderGeometry(.006, .006, .028, 6); p.rotateX(Math.PI / 2); addGeo('brass', p, x + s * .052, y, faceZ + .014); }
  };
  const LZ = -2.731, UZ = -2.746;
  panelFront(-.3225, .35, .445, .45, LZ); panelFront(1.3225, .35, .445, .45, LZ);
  panelFront(.215, .35, .54, .45, LZ); panelFront(.785, .35, .54, .45, LZ);
  panelFront(-.3225, .6705, .435, .13, LZ, .032); panelFront(1.3225, .6705, .435, .13, LZ, .032);
  panelFront(.215, .6705, .53, .13, LZ, .032); panelFront(.785, .6705, .53, .13, LZ, .032);
  for (const [kx, ky] of [[-.14, .50], [.44, .50], [.56, .50], [1.12, .50]]) knob(kx, ky, LZ + .014, .92);
  for (const px of [-.3225, .215, .785, 1.3225]) pull(px, .668, LZ + .014);
  // --- антресоли ---
  for (const [cx, w] of [[-.31, .47], [.215, .54], [.785, .54], [1.31, .47]]) panelFront(cx, 2.455, w, .34, UZ);
  for (const kx of [-.12, .44, .56, 1.12]) knob(kx, 2.345, UZ + .014, .78);
  // --- левая стеклянная дверца ---
  for (const sx of [-.517, -.133]) addBox('main', .036, 1.355, .022, sx, 1.5075, -2.733);
  addBox('main', .358, .05, .022, -.325, 2.16, -2.733); addBox('main', .358, .05, .022, -.325, .855, -2.733); addBox('main', .358, .032, .022, -.325, 1.52, -2.733);
  addBox('glass', .358, .624, .006, -.325, 1.192, -2.7335, 0); addBox('glass', .358, .599, .006, -.325, 1.8355, -2.7335, 0);
  knob(-.148, 1.28, -2.722, .85);
  // --- правая витрина: отпускная дверца на петле ---
  const doorPivot = group('wall-right-door', { parent: root });
  doorPivot.position.set(1.535, 0, -2.733);
  const dWood = [], dGlass = [], dBrass = [];
  const dBox = (list, w, h, d, x, y, z, uv = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (uv) boxUV(g, uv); g.translate(x, y, z); list.push(g); };
  for (const lx of [-.018, -.412]) dBox(dWood, .036, 1.355, .022, lx, 1.5075, 0, 2.0);
  dBox(dWood, .358, .05, .022, -.215, 2.16, 0, 2.0); dBox(dWood, .358, .05, .022, -.215, .855, 0, 2.0); dBox(dWood, .358, .032, .022, -.215, 1.52, 0, 2.0);
  dBox(dGlass, .358, .624, .006, -.215, 1.192, -.001); dBox(dGlass, .358, .599, .006, -.215, 1.8355, -.001);
  const kSph = new THREE.SphereGeometry(.014, 12, 8); kSph.translate(-.395, 1.28, .034); dBrass.push(kSph);
  const kNeck = new THREE.CylinderGeometry(.0065, .009, .022, 8); kNeck.rotateX(Math.PI / 2); kNeck.translate(-.395, 1.28, .022); dBrass.push(kNeck);
  const kRos = new THREE.CylinderGeometry(.022, .022, .006, 14); kRos.rotateX(Math.PI / 2); kRos.translate(-.395, 1.28, .012); dBrass.push(kRos);
  const toNI = (list) => list.map((g) => (g.index ? g.toNonIndexed() : g));
  doorPivot.add(
    mesh(mergeGeometriesSafe(toNI(dWood)), woodMain, { name: 'right-door-frame', cast: true }),
    mesh(mergeGeometriesSafe(toNI(dGlass)), glassMat, { name: 'right-door-glass', renderOrder: 1 }),
    mesh(mergeGeometriesSafe(toNI(dBrass)), brassMat, { name: 'right-door-brass' }),
  );
  for (const hy of [1.02, 1.52, 2.02]) addGeo('brass', new THREE.CylinderGeometry(.008, .008, .08, 8), 1.541, hy, -2.733);
  // --- стеклянные полки ---
  const Y0 = .801, Y1 = 1.306, Y2 = 1.751;
  for (const cx of [-.325, 1.325]) for (const gy of [1.30, 1.745]) { addBox('glass', .41, .01, .33, cx, gy, -2.955, 0); addBox('brass', .34, .004, .004, cx, gy - .008, -2.786, 0); }
  // --- хрусталь: 12 предметов, одна слитая геометрия ---
  const CR = {
    goblet: [[0, 0], [.034, 0], [.036, .006], [.016, .012], [.009, .014], [.008, .07], [.017, .08], [.034, .1], [.043, .13], [.042, .158], [.034, .188], [.025, .21]], bowl: [[0, 0], [.048, 0], [.058, .01], [.05, .022], [.075, .04], [.108, .072], [.125, .105], [.13, .125], [.124, .132]],
    vase: [[0, 0], [.038, 0], [.05, .008], [.066, .05], [.072, .105], [.062, .17], [.044, .22], [.036, .255], [.046, .275], [.05, .288]], flute: [[0, 0], [.028, 0], [.03, .005], [.013, .01], [.007, .012], [.006, .07], [.012, .078], [.026, .098], [.034, .135], [.036, .18], [.03, .215], [.023, .232]],
    decanter: [[0, 0], [.046, 0], [.062, .012], [.08, .06], [.084, .12], [.072, .18], [.045, .215], [.026, .228], [.024, .262], [.032, .27], [.03, .28]], stopper: [[0, 0], [.018, .008], [.026, .026], [.02, .044], [.008, .056], [0, .06]], candy: [[0, 0], [.04, 0], [.052, .008], [.044, .018], [.066, .032], [.08, .055], [.082, .07]],
  };
  const latheAdd = (b, pts, x, y, z, seg = 16, sc = 1) => { const g = new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0] * sc, q[1] * sc)), seg); g.translate(x, y, z); wb[b].push(g); return g; };
  for (let i = 0; i < 4; i += 1) latheAdd('crystal', CR.goblet, -.468 + i * .083, Y1, -2.875, 12, .95);
  latheAdd('crystal', CR.candy, -.33, Y1, -3.04, 14, .95);
  latheAdd('crystal', CR.vase, 1.235, Y1, -2.95, 16, .95); latheAdd('crystal', CR.flute, 1.385, Y1, -2.865, 12, .95); latheAdd('crystal', CR.flute, 1.468, Y1, -2.885, 12, .95);
  latheAdd('crystal', CR.decanter, 1.19, Y0, -2.82, 16, .9); latheAdd('crystal', CR.stopper, 1.19, Y0 + .252, -2.82, 12, .8);
  latheAdd('crystal', CR.bowl, 1.33, Y0, -3.02, 18, .85); latheAdd('crystal', CR.goblet, 1.39, Y0, -2.80, 12, .9); latheAdd('crystal', CR.goblet, 1.475, Y0, -2.80, 12, .9);
  // --- чайный сервиз (белый с кобальтовой росписью, цветной меш) ---
  const porc = [];
  const P = (geo, color) => { porc.push({ geo, color }); return geo; };
  const tpX = -.36, tpZ = -2.985;
  const tpBody = new THREE.LatheGeometry([[0, 0], [.052, 0], [.07, .008], [.086, .04], [.09, .085], [.078, .13], [.058, .158], [.04, .17], [0, .173]].map((p) => new THREE.Vector2(p[0], p[1])), 18); tpBody.translate(tpX, Y0, tpZ); P(tpBody, 0xf2ebdc);
  const tpLid = new THREE.LatheGeometry([[.04, .17], [.047, .181], [.035, .192], [.018, .2], [0, .202]].map((p) => new THREE.Vector2(p[0], p[1])), 18); tpLid.translate(tpX, Y0, tpZ); P(tpLid, 0xf2ebdc);
  P(new THREE.SphereGeometry(.014, 10, 7).translate(tpX, Y0 + .213, tpZ), 0x2e5c8a);
  const tpSpout = new THREE.ConeGeometry(.023, .125, 8); tpSpout.rotateZ(-1.05); tpSpout.translate(tpX + .067, Y0 + .112, tpZ); P(tpSpout, 0xf2ebdc);
  P(new THREE.TorusGeometry(.047, .0085, 6, 16).translate(tpX - .085, Y0 + .11, tpZ), 0xf2ebdc);
  let band = new THREE.TorusGeometry(.0905, .0055, 5, 20); band.rotateX(Math.PI / 2); band.translate(tpX, Y0 + .088, tpZ); P(band, 0x2e5c8a);
  band = new THREE.TorusGeometry(.046, .004, 4, 16); band.rotateX(Math.PI / 2); band.translate(tpX, Y0 + .183, tpZ); P(band, 0x2e5c8a);
  for (const [cx, cz] of [[-.468, -2.845], [-.19, -2.845]]) {
    P(new THREE.CylinderGeometry(.058, .05, .008, 18).translate(cx, Y0 + .004, cz), 0xf2ebdc);
    let ring = new THREE.TorusGeometry(.046, .003, 4, 18); ring.rotateX(Math.PI / 2); ring.translate(cx, Y0 + .01, cz); P(ring, 0x2e5c8a);
    const cup = new THREE.LatheGeometry([[0, 0], [.02, 0], [.03, .008], [.038, .045], [.043, .062], [.04, .067]].map((p) => new THREE.Vector2(p[0], p[1])), 16); cup.translate(cx, Y0 + .008, cz); P(cup, 0xf2ebdc);
    ring = new THREE.TorusGeometry(.041, .004, 4, 16); ring.rotateX(Math.PI / 2); ring.translate(cx, Y0 + .073, cz); P(ring, 0x2e5c8a);
    P(new THREE.TorusGeometry(.022, .006, 5, 12).translate(cx + .048, Y0 + .042, cz), 0xf2ebdc);
  }
  const sug = new THREE.LatheGeometry([[0, 0], [.028, 0], [.04, .012], [.045, .04], [.04, .066], [.032, .075], [.014, .082], [.012, .09], [0, .092]].map((p) => new THREE.Vector2(p[0], p[1])), 16); sug.translate(-.19, Y0, -3.06); P(sug, 0xf2ebdc);
  band = new THREE.TorusGeometry(.045, .004, 4, 16); band.rotateX(Math.PI / 2); band.translate(-.19, Y0 + .055, -3.06); P(band, 0x2e5c8a);
  // --- книги на верхней полке слева ---
  const addBook = (cx, by, cz, th, h, d, color, tilt = 0) => {
    const m = new THREE.Matrix4().makeTranslation(cx, by, cz).multiply(new THREE.Matrix4().makeRotationZ(tilt));
    const B = (w, hh, dd, x, y, z, c) => col.push({ geo: new THREE.BoxGeometry(w, hh, dd).translate(x, y, z), color: c, matrix: m });
    B(th * .76, h * .94, d * .9, 0, h * .47, 0, 0xe7dcc2); B(th, h, .016, 0, h * .5, d * .5 - .002, color); B(th, h, .008, 0, h * .5, -d * .5 + .004, color);
    B(th, .012, d, 0, h - .006, 0, color); B(th * .96, .007, .007, 0, h * .8, d * .5 + .005, 0xd4ad6a); B(th * .96, .007, .007, 0, h * .22, d * .5 + .005, 0xd4ad6a);
    B(th * .55, h * .16, .004, 0, h * .58, d * .5 + .006, 0xe9dcc0);
  };
  addBook(-.487, Y2, -2.945, .036, .235, .145, 0x6f2230, -.03); addBook(-.442, Y2, -2.945, .028, .205, .14, 0x253d5a, -.015);
  addBook(-.4, Y2, -2.945, .036, .22, .145, 0x2f4c3a, 0); addBook(-.356, Y2, -2.94, .03, .19, .135, 0xc7a766, .07);
  // --- коробка ёлочных украшений ---
  const bx = -.21, bz = -2.945, by = Y2;
  for (const [w, h, d, ox, oy, oz, c] of [[.19, .008, .155, 0, .004, 0, 0x8a643c], [.19, .115, .008, 0, .0575, .0775, 0xa87c4c], [.19, .115, .008, 0, .0575, -.0775, 0x9a7044], [.008, .115, .155, -.091, .0575, 0, 0xa87c4c], [.008, .115, .155, .091, .0575, 0, 0x8f683f]]) addCol(new THREE.BoxGeometry(w, h, d), c, bx + ox, by + oy, bz + oz);
  mesh(new THREE.PlaneGeometry(.16, .04), std({ map: boxLabel(), roughness: .8 }), { parent: root, name: 'toybox-label', pos: [bx, by + .062, bz + .0815] });
  instanced(new THREE.SphereGeometry(.029, 12, 9), new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: .75, roughness: .07, clearcoat: 1, envMapIntensity: 1.9 }), [
    { pos: [bx - .045, by + .11, bz - .015], color: 0xb4201f }, { pos: [bx + .015, by + .13, bz + .005], color: 0xd9a23c }, { pos: [bx + .06, by + .112, bz - .025], color: 0xcfd6d8 },
  ], { parent: root, name: 'toybox-balls', receive: false });
  // --- семейные фото и статуэтка Деда Мороза справа ---
  const photoGeos = [];
  const atlasPlane = (w, h, u0, u1, cx, cy, cz) => { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i += 1) uv.setX(i, u0 + uv.getX(i) * (u1 - u0)); g.translate(cx, cy, cz); photoGeos.push(g); };
  const addPhoto = (cx, cy, cz, w, h, border, u0, u1) => {
    col.push({ geo: new THREE.BoxGeometry(w + border * 2, h + border * 2, .012).translate(cx, cy, cz - .008), color: 0x2c1e13 });
    for (const [bw, bh, ox, oy] of [[w + border * 2, border, 0, h / 2 + border / 2], [w + border * 2, border, 0, -h / 2 - border / 2], [border, h, -w / 2 - border / 2, 0], [border, h, w / 2 + border / 2, 0]]) col.push({ geo: new THREE.BoxGeometry(bw, bh, .016).translate(cx + ox, cy + oy, cz), color: 0xb08a52 });
    atlasPlane(w, h, u0, u1, cx, cy, cz + .006);
  };
  addPhoto(1.245, 1.851, -3.085, .12, .16, .022, 0, .5); addPhoto(1.40, 1.8285, -3.065, .10, .135, .02, .5, 1);
  mesh(mergeGeometriesSafe(photoGeos), std({ map: photoAtlas(), roughness: .62, metalness: .02 }), { parent: root, name: 'wall-photos' });
  const fx = 1.466, fz = -2.90, fb = Y2;
  addCol(new THREE.CylinderGeometry(.042, .048, .014, 14), 0x2d3d33, fx, fb + .007, fz);
  let tor = new THREE.TorusGeometry(.04, .009, 5, 14); tor.rotateX(Math.PI / 2); addCol(tor, 0xf1ead9, fx, fb + .026, fz);
  addCol(new THREE.LatheGeometry([[0, 0], [.036, 0], [.047, .03], [.042, .095], [.034, .145], [.02, .166], [0, .168]].map((p) => new THREE.Vector2(p[0], p[1])), 16), 0xb1261f, fx, fb + .014, fz);
  tor = new THREE.TorusGeometry(.041, .005, 5, 14); tor.rotateX(Math.PI / 2); addCol(tor, 0x33251a, fx, fb + .092, fz);
  addCol(new THREE.SphereGeometry(.03, 12, 9), 0xe6b895, fx, fb + .199, fz);
  addCol(new THREE.SphereGeometry(.028, 10, 8).scale(1, 1.3, .7), 0xf1ead9, fx, fb + .178, fz + .018);
  addCol(new THREE.ConeGeometry(.04, .085, 10), 0xb1261f, fx, fb + .247, fz + .003);
  tor = new THREE.TorusGeometry(.034, .008, 5, 14); tor.rotateX(Math.PI / 2); addCol(tor, 0xf1ead9, fx, fb + .216, fz + .003);
  addCol(new THREE.SphereGeometry(.012, 8, 6), 0xf1ead9, fx, fb + .294, fz + .003);
  addCol(new THREE.CylinderGeometry(.004, .004, .18, 5), 0xd9b16a, fx + .068, fb + .105, fz + .02);
  addCol(new THREE.OctahedronGeometry(.018, 0), 0xffd27a, fx + .068, fb + .2, fz + .02);
  // --- центр: радиола «Вега-202», кассеты, кассеты VHS, журналы, пульт ---
  addCol(new THREE.BoxGeometry(.40, .178, .14), 0x232220, .21, Y0 + .089, -2.957);
  addCol(new THREE.BoxGeometry(.016, .184, .146), 0x6a4628, .014, Y0 + .089, -2.957); addCol(new THREE.BoxGeometry(.016, .184, .146), 0x6a4628, .406, Y0 + .089, -2.957);
  mesh(new THREE.PlaneGeometry(.386, .17), std({ map: radioPanel(), roughness: .42, metalness: .28, envMapIntensity: .85 }), { parent: root, name: 'vega-panel', pos: [.21, Y0 + .089, -2.885] });
  for (let i = 0; i < 3; i += 1) {
    addCol(new THREE.BoxGeometry(.19, .028, .105), 0x2a2927, .595, .815 + i * .029, -2.955 - i * .004);
    addCol(new THREE.BoxGeometry(.105, .003, .062), 0xe7dfcc, .595, .830 + i * .029, -2.955 - i * .004);
    addCol(new THREE.BoxGeometry(.11, .017, .004), 0xe4dbc6, .595, .815 + i * .029, -2.9 - i * .004);
    addCol(new THREE.BoxGeometry(.022, .018, .005), 0xb42a26, .648, .815 + i * .029, -2.899 - i * .004);
  }
  for (let i = 0; i < 2; i += 1) {
    addCol(new THREE.BoxGeometry(.10, .013, .064), 0x282826, .468, .808 + i * .0145, -2.835 - i * .012);
    addCol(new THREE.BoxGeometry(.07, .003, .04), 0xeee6d4, .468, .817 + i * .0145, -2.835 - i * .012);
  }
  const magGeos = [];
  const lyingMag = (w, h, u0, u1, cx, y, cz, rot) => { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i += 1) uv.setX(i, u0 + uv.getX(i) * (u1 - u0)); g.rotateZ(rot); g.rotateX(-Math.PI / 2); g.translate(cx, y, cz); magGeos.push(g); };
  for (let i = 0; i < 3; i += 1) addCol(new THREE.BoxGeometry(.22, .011, .27), [0x59645d, 0x6e3a33, 0x2e4a63][i], .862, .8065 + i * .0115, -2.955);
  lyingMag(.214, .266, 0, .5, .862, .838, -2.955, .05);
  addCol(new THREE.BoxGeometry(.186, .006, .23), 0x5d4430, .905, .845, -3.01); lyingMag(.18, .224, .5, 1, .905, .849, -3.01, -.22);
  mesh(mergeGeometriesSafe(magGeos), std({ map: magazineAtlas(), roughness: .58, metalness: .02 }), { parent: root, name: 'wall-magazines' });
  addCol(new THREE.BoxGeometry(.155, .016, .045), 0x1c1c1f, .94, 1.268, -2.745);
  for (let r = 0; r < 4; r += 1) for (let c = 0; c < 3; c += 1) addCol(new THREE.BoxGeometry(.015, .005, .009), (r === 0 && c === 2) ? 0xb22a24 : ((r === 2 && c === 0) ? 0x3d7a50 : 0x8d8d88), .94 + (c - 1) * .036, 1.2785, -2.745 + (r - 1.5) * .0095);
  addCol(new THREE.BoxGeometry(.50, .016, .20), 0x151516, .5, 1.268, -2.80); addCol(new THREE.BoxGeometry(.26, .034, .12), 0x1b1b1e, .5, 1.293, -2.80);
  addCol(new THREE.BoxGeometry(1.03, .63, .006), 0x070708, .5, 1.66, -2.713);
  // --- ТВ «Горизонт»: корпус, выпуклый экран 960×540, шильдик, индикатор ---
  const tvGroup = group('wall-tv', { parent: root });
  rbox(1.065, .705, .088, .024, std({ color: 0x151518, roughness: .38, metalness: .3, envMapIntensity: .7 }), { pos: [.5, 1.66, -2.76], parent: tvGroup, name: 'tv-body', cast: true, receive: true, segments: 3 });
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = TV_W; screenCanvas.height = TV_H;
  const tvCtx = screenCanvas.getContext('2d'); const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 4; screenTex.minFilter = THREE.LinearFilter; screenTex.magFilter = THREE.LinearFilter; screenTex.generateMipmaps = false; screenTex.name = 'tv-screen';
  let drawnFrame = clamp(S0.tvFrame | 0, 0, 2), drawnYear = !!S0.newYear, tvAcc = 0;
  drawTvFrame(tvCtx, TV_W, TV_H, drawnFrame, 0, drawnYear); screenTex.needsUpdate = true;
  const screenGeo = new THREE.PlaneGeometry(1.0, .6, 18, 10);
  { const p = screenGeo.attributes.position; for (let i = 0; i < p.count; i += 1) { const nx = p.getX(i) / .5, ny = p.getY(i) / .3; p.setZ(i, .016 * (1 - nx * nx) * (1 - .45 * ny * ny)); } p.needsUpdate = true; }
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false, fog: false }); mesh(screenGeo, screenMat, { parent: tvGroup, name: 'tv-screen', pos: [.5, 1.66, -2.71], receive: false });
  mesh(new THREE.PlaneGeometry(.235, .036), new THREE.MeshBasicMaterial({ map: tvBadge(), transparent: true, depthWrite: false, toneMapped: false, opacity: .95 }), { parent: tvGroup, name: 'tv-badge', pos: [.5, 1.3275, -2.709], renderOrder: 3 });
  const ledIndMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c, toneMapped: false });
  mesh(new THREE.SphereGeometry(.0065, 8, 6), ledIndMat, { parent: tvGroup, name: 'tv-led-indicator', pos: [.986, 1.326, -2.710] });
  const tvHalo = glowSprite(0x9db9ee, 1.75, .13, { pos: [.5, 1.68, -2.725], renderOrder: 4, name: 'tv-halo' }); root.add(tvHalo);
  const tvWarmS = glowSprite(0xffc27a, .95, .09, { pos: [.5, 1.26, -2.66], renderOrder: 5, name: 'tv-warm' }); root.add(tvWarmS);
  const tvLight = new THREE.PointLight(0xaec6ff, 1.9, 2.6, 2); tvLight.position.set(.5, 1.72, -2.42); tvLight.name = 'tv-light'; root.add(tvLight);
  // --- мишура с огоньками по верху, снежинки, открытка ---
  const tinselPts = [];
  for (let i = 0; i <= 160; i += 1) { const q = i / 160, sw = Math.sin(((q * 6) % 1) * Math.PI); tinselPts.push([-.56 + q * 2.12, 2.672 - .075 * sw, -2.714 - .012 * sw]); }
  tube(tinselPts, .011, std({ color: 0xd9b26a, metalness: .65, roughness: .32, envMapIntensity: 1.2, emissive: 0x2a1c08, emissiveIntensity: .25 }), { parent: root, name: 'wall-tinsel', seg: 260, radial: 4 });
  const glPts = new Float32Array(90), glCol = new Float32Array(90);
  for (let i = 0; i < 30; i += 1) {
    const q = (i + .5) / 30, sw = Math.sin(((q * 6) % 1) * Math.PI), c = new THREE.Color([0xffcf82, 0xffb85c, 0xffe1a6][i % 3]);
    glPts[i * 3] = -.56 + q * 2.12; glPts[i * 3 + 1] = 2.672 - .075 * sw - .012; glPts[i * 3 + 2] = -2.69 - .012 * sw; glCol[i * 3] = c.r; glCol[i * 3 + 1] = c.g; glCol[i * 3 + 2] = c.b;
  }
  const glGeo = new THREE.BufferGeometry(); glGeo.setAttribute('position', new THREE.BufferAttribute(glPts, 3)); glGeo.setAttribute('color', new THREE.BufferAttribute(glCol, 3));
  const glMat = new THREE.PointsMaterial({ size: .075, map: glowTexture(), transparent: true, opacity: .8, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false, alphaTest: .005, fog: false });
  const garlandGlow = new THREE.Points(glGeo, glMat); garlandGlow.name = 'wall-garland-glow'; garlandGlow.frustumCulled = false; garlandGlow.renderOrder = 6; root.add(garlandGlow);
  const snowGeos = [];
  for (const [sx, sy, ss] of [[-.365, 2.50, .09], [-.225, 2.39, .062], [.17, 2.495, .085], [.72, 2.495, .085], [1.28, 2.49, .085], [1.44, 2.385, .062]]) { const g = new THREE.PlaneGeometry(ss, ss); g.translate(sx, sy, -2.727); snowGeos.push(g); }
  mesh(mergeGeometriesSafe(snowGeos), new THREE.MeshBasicMaterial({ map: flakeDecal(), transparent: true, depthWrite: false, opacity: .82, toneMapped: false, color: 0xdfe8ff, alphaTest: .03 }), { parent: root, name: 'wall-snowflakes', renderOrder: 3 });
  mesh(new THREE.PlaneGeometry(.27, .17), std({ map: postcardTex(), roughness: .78, metalness: 0, side: THREE.DoubleSide }), { parent: root, name: 'wall-postcard', pos: [.79, .40, -2.7105], rot: [0, 0, -.035] });
  // --- подсветка витрины и блики хрусталя ---
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x2a1c10, toneMapped: false, fog: false });
  mesh(new THREE.BoxGeometry(.34, .014, .02), ledMat, { parent: root, name: 'wall-led', pos: [1.325, 2.204, -2.80], renderOrder: 5 });
  const shelfGlow = glowSprite(0xffc27a, 1.3, 0, { pos: [1.325, 1.6, -2.80], renderOrder: 4, name: 'shelf-glow' }); root.add(shelfGlow);
  const shelfLight = new THREE.PointLight(0xffbe7a, 0, 2.0, 2); shelfLight.position.set(1.325, 1.84, -2.88); shelfLight.name = 'shelf-light'; root.add(shelfLight);
  const glintPos = [[-.468, 1.48, -2.875], [-.385, 1.48, -2.875], [-.302, 1.48, -2.875], [-.219, 1.48, -2.875], [-.33, 1.392, -3.04], [1.235, 1.555, -2.95], [1.385, 1.482, -2.865], [1.468, 1.482, -2.885], [1.19, 1.09, -2.82], [1.33, .925, -3.02], [1.39, .972, -2.80], [1.475, .972, -2.80]];
  const glintGeo = new THREE.BufferGeometry(); const gArr = new Float32Array(glintPos.length * 3); glintPos.forEach((p, i) => { gArr[i * 3] = p[0]; gArr[i * 3 + 1] = p[1]; gArr[i * 3 + 2] = p[2]; }); glintGeo.setAttribute('position', new THREE.BufferAttribute(gArr, 3));
  const glintMat = new THREE.PointsMaterial({ size: .12, map: glintTex(), transparent: true, opacity: .55, color: 0xfff2d0, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false, alphaTest: .005, fog: false });
  const glints = new THREE.Points(glintGeo, glintMat); glints.name = 'wall-crystal-glints'; glints.frustumCulled = false; glints.renderOrder = 6; root.add(glints);
  // --- сливаем корпус и декор ---
  const bake = (b) => mergeGeometriesSafe(wb[b].map((g) => (g.index ? g.toNonIndexed() : g)));
  mesh(bake('main'), woodMain, { parent: root, name: 'wall-wood-main', cast: true, receive: true });
  mesh(bake('light'), woodLight, { parent: root, name: 'wall-wood-light', cast: true });
  mesh(bake('dark'), woodDark, { parent: root, name: 'wall-wood-dark', cast: true });
  mesh(bake('deep'), woodDeep, { parent: root, name: 'wall-wood-deep', cast: true });
  mesh(bake('trim'), woodTrim, { parent: root, name: 'wall-wood-trim', cast: true });
  mesh(bake('brass'), brassMat, { parent: root, name: 'wall-brass' });
  mesh(bake('glass'), glassMat, { parent: root, name: 'wall-glass', renderOrder: 1 });
  mesh(bake('crystal'), crystalMat, { parent: root, name: 'wall-crystal', renderOrder: 2 });
  mesh(mergeColored(porc), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .16, metalness: 0, clearcoat: .9, clearcoatRoughness: .08, envMapIntensity: 1.1 }), { parent: root, name: 'tea-service' });
  mesh(mergeColored(col), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .56, metalness: .07, envMapIntensity: .7 }), { parent: root, name: 'wall-decor', receive: true });
  // --- анимация ---
  let openLevel = S0.cabinetOpen ? 1 : 0, tvLevel = S0.tvOn === false ? 0 : 1;
  let lastFrame = drawnFrame, lastYear = drawnYear, lastOn = S0.tvOn !== false;
  const haloCol = new THREE.Color(0xbcc9e6), tgtCol = new THREE.Color();
  const FRAME_COL = [[.74, .81, 1.0], [.63, .74, 1.0], [1.0, .8, .52]];
  function update(t, dt, state) {
    const st = state || S0, sdt = Math.min(Math.max(dt || .016, 0), .1);
    openLevel = damp(openLevel, st.cabinetOpen ? 1 : 0, 3.6, sdt);
    doorPivot.rotation.y = openLevel * 1.222;
    ledMat.color.setRGB(.10 + .90 * openLevel, .07 + .66 * openLevel, .035 + .34 * openLevel);
    shelfGlow.material.opacity = .26 * openLevel; shelfLight.intensity = 2.9 * openLevel;
    crystalMat.emissiveIntensity = .05 + .42 * openLevel; crystalMat.opacity = .42 + .14 * openLevel; crystalMat.envMapIntensity = 2.0 + .9 * openLevel;
    glintMat.opacity = .38 + .28 * openLevel + .12 * Math.sin(t * 2.3);
    glMat.opacity = .68 + .16 * Math.sin(t * 2.1 + .4);
    const on = st.tvOn !== false, frame = clamp(st.tvFrame | 0, 0, 2), ny = !!st.newYear;
    if (frame !== lastFrame || ny !== lastYear || on !== lastOn) {
      lastFrame = frame; lastYear = ny; lastOn = on;
      if (on) { drawTvFrame(tvCtx, TV_W, TV_H, frame, t, ny); screenTex.needsUpdate = true; }
      tvAcc = 0;
    } else if (on) {
      tvAcc += sdt;
      if (tvAcc >= .1) { tvAcc %= .1; drawTvFrame(tvCtx, TV_W, TV_H, frame, t, ny); screenTex.needsUpdate = true; }
    }
    tvLevel = damp(tvLevel, on ? 1 : 0, 7, sdt);
    const pulse = .5 + .5 * Math.sin(t * 1.15);
    screenMat.color.setScalar(.05 + tvLevel * (.955 + .045 * pulse));
    tgtCol.setRGB(FRAME_COL[frame][0], FRAME_COL[frame][1], FRAME_COL[frame][2]);
    haloCol.lerp(tgtCol, 1 - Math.exp(-3 * sdt));
    tvHalo.material.color.copy(haloCol); tvLight.color.copy(haloCol);
    tvHalo.material.opacity = tvLevel * ((frame === 2 ? .2 : .14) + .035 * Math.sin(t * 2.1));
    tvWarmS.material.opacity = tvLevel * ((frame === 2 ? .16 : .075) + .025 * Math.sin(t * 1.7 + .7));
    tvLight.intensity = tvLevel * ((frame === 2 ? 2.7 : 1.9) * (.93 + .07 * Math.sin(t * 1.9)));
    ledIndMat.color.setRGB(.1 + .9 * tvLevel, .05 + .22 * tvLevel * (.7 + .3 * pulse), .04 + .14 * tvLevel);
  }
  // --- статистика ---
  const stats = { tvFrames: 3, tvCanvas: TV_W + 'x' + TV_H, tvScreen: [1.0, 0.6], tvCenter: [0.5, 1.66], crystalItems: 12, books: 4, photos: 2, magazines: 2, cabinetSide: 'right', doorAngleDeg: 70, doorHingeX: 1.535 };
  let drawCalls = 0, tris = 0;
  root.traverse((o) => {
    if (o.isInstancedMesh || o.isMesh) { drawCalls += 1; const g = o.geometry; const n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += n * (o.isInstancedMesh ? o.count : 1); }
    else if (o.isSprite || o.isPoints) drawCalls += 1;
  });
  stats.drawCalls = drawCalls; stats.triangles = Math.round(tris); stats.pointLights = 2;
  root.userData.qa = { screenCanvas, doorPivot, tvLight, shelfLight, screenMat };
  return { group: root, update, stats };
}