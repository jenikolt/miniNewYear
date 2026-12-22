// miniNewYear · js/props/feast-labels.js
// Canvas-живопись для feast.js: рисованные фрукты и этикетки соков («ЯБЛОКО», «АПЕЛЬСИН»,
// «ТОМАТ»), этикетка «Советского» шампанского, плетение корзинки и лён. Всё процедурно,
// без сети и внешних картинок; вынесено из feast.js, чтобы модуль блюд уложился в 800 строк.
import { TAU, PI, makeRng, fitText } from '../core/kit.js';

// ---- вспомогательные рисовалки для этикеток и подписей
function diamond(g, cx, cy, w, h, fill, stroke, lw = 1, alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.beginPath();
  g.moveTo(cx, cy - h / 2); g.lineTo(cx + w / 2, cy); g.lineTo(cx, cy + h / 2); g.lineTo(cx - w / 2, cy); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } g.restore();
}
function spacedText(g, text, cx, y, spacing) {
  const chars = Array.from(text); let total = -spacing;
  const widths = chars.map((ch) => { const w = g.measureText(ch).width; total += w + spacing; return w; });
  let x = cx - total / 2; g.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) { g.fillText(chars[i], x, y); x += widths[i] + spacing; }
}

// ---- Этикетки соков: рисованные фрукты, крупные названия, «СОК», «100%», «1 л».
export const JUICE = {
  apple: { name: 'ЯБЛОКО', sub: 'СОК ЯБЛОЧНЫЙ ОСВЕТЛЁННЫЙ', bgA: '#f4f4da', bgB: '#d9e6ab', ribbon: '#3d6f3f', main: '#2c5126', accent: '#7fa64a', f0: '#ff9676', f1: '#d8452f', f2: '#a92e22', carton: 0xdfe9b4 },
  orange: { name: 'АПЕЛЬСИН', sub: 'СОК АПЕЛЬСИНОВЫЙ', bgA: '#fff5da', bgB: '#ffd28f', ribbon: '#e07f1f', main: '#8a4a12', accent: '#f6b13c', f0: '#ffd98a', f1: '#f39a1e', f2: '#d97212', carton: 0xffd08a },
  tomato: { name: 'ТОМАТ', sub: 'СОК ТОМАТНЫЙ С МЯКОТЬЮ', bgA: '#fbeedd', bgB: '#f3c3a6', ribbon: '#b9372b', main: '#7e241c', accent: '#e2604a', f0: '#ff9c7e', f1: '#d1432f', f2: '#9e2a20', carton: 0xf2b79b },
};
function drawFruit(g, kind, cx, cy, R) {
  g.save();
  g.fillStyle = 'rgba(70,36,12,0.22)'; g.beginPath(); g.ellipse(cx + 6, cy + R * 1.02, R * 0.92, R * 0.2, 0, 0, TAU); g.fill();
  const rg = g.createRadialGradient(cx - R * 0.36, cy - R * 0.4, R * 0.08, cx, cy, R * 1.12);
  if (kind === 'apple') {
    rg.addColorStop(0, '#ff9a7a'); rg.addColorStop(0.32, '#e3543a'); rg.addColorStop(0.75, '#c53a28'); rg.addColorStop(1, '#8f261c');
    g.fillStyle = rg; g.beginPath(); g.moveTo(cx, cy - R * 0.78);
    g.bezierCurveTo(cx - R * 0.42, cy - R * 1.06, cx - R * 1.02, cy - R * 0.74, cx - R * 0.98, cy - R * 0.08);
    g.bezierCurveTo(cx - R * 0.95, cy + R * 0.58, cx - R * 0.48, cy + R * 1.05, cx, cy + R * 1.0);
    g.bezierCurveTo(cx + R * 0.48, cy + R * 1.05, cx + R * 0.95, cy + R * 0.58, cx + R * 0.98, cy - R * 0.08);
    g.bezierCurveTo(cx + R * 1.02, cy - R * 0.74, cx + R * 0.42, cy - R * 1.06, cx, cy - R * 0.78);
    g.closePath(); g.fill();
    // блик и впадинка
    g.fillStyle = 'rgba(255,236,214,0.5)'; g.beginPath(); g.ellipse(cx - R * 0.5, cy - R * 0.28, R * 0.15, R * 0.32, 0.5, 0, TAU); g.fill();
    g.fillStyle = 'rgba(110,30,20,0.35)'; g.beginPath(); g.ellipse(cx, cy - R * 0.74, R * 0.24, R * 0.08, 0, 0, TAU); g.fill();
    // черенок и лист
    g.strokeStyle = '#6b4526'; g.lineWidth = R * 0.085; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy - R * 0.76); g.quadraticCurveTo(cx + R * 0.06, cy - R * 1.0, cx + R * 0.14, cy - R * 1.12); g.stroke();
    g.save(); g.translate(cx + R * 0.36, cy - R * 1.0); g.rotate(-0.42);
    const lg = g.createLinearGradient(-R * 0.3, 0, R * 0.36, 0); lg.addColorStop(0, '#5f9c47'); lg.addColorStop(1, '#3d7534');
    g.fillStyle = lg; g.beginPath(); g.moveTo(-R * 0.28, 0); g.quadraticCurveTo(0, -R * 0.26, R * 0.36, 0); g.quadraticCurveTo(0, R * 0.24, -R * 0.28, 0); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(30,70,24,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-R * 0.24, 0); g.lineTo(R * 0.3, 0); g.stroke(); g.restore();
  } else if (kind === 'orange') {
    rg.addColorStop(0, '#ffd98a'); rg.addColorStop(0.3, '#f9a72a'); rg.addColorStop(0.78, '#ee8617'); rg.addColorStop(1, '#c6650e');
    g.fillStyle = rg; g.beginPath(); g.arc(cx, cy + R * 0.04, R * 0.98, 0, TAU); g.fill();
    const rng = makeRng(313);
    for (let i = 0; i < 150; i += 1) { const a = rng() * TAU, rr = Math.sqrt(rng()) * R * 0.92; g.fillStyle = rng() < 0.5 ? 'rgba(186,96,14,0.30)' : 'rgba(255,226,160,0.34)'; g.beginPath(); g.arc(cx + Math.cos(a) * rr, cy + R * 0.04 + Math.sin(a) * rr, 1 + rng() * 1.6, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,244,214,0.55)'; g.beginPath(); g.ellipse(cx - R * 0.44, cy - R * 0.24, R * 0.17, R * 0.30, 0.55, 0, TAU); g.fill();
    g.fillStyle = 'rgba(170,80,10,0.55)'; g.beginPath(); g.ellipse(cx, cy - R * 0.88, R * 0.16, R * 0.07, 0, 0, TAU); g.fill();
    g.fillStyle = '#5a3a1e'; g.beginPath(); g.ellipse(cx + 2, cy - R * 0.95, R * 0.075, R * 0.06, 0.3, 0, TAU); g.fill();
    g.save(); g.translate(cx + R * 0.38, cy - R * 0.84); g.rotate(-0.5);
    g.fillStyle = '#4b8839'; g.beginPath(); g.moveTo(-R * 0.24, 0); g.quadraticCurveTo(0, -R * 0.26, R * 0.4, 0); g.quadraticCurveTo(0, R * 0.24, -R * 0.24, 0); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(28,68,22,0.65)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-R * 0.2, 0); g.lineTo(R * 0.33, 0); g.stroke(); g.restore();
  } else {
    rg.addColorStop(0, '#ffb090'); rg.addColorStop(0.3, '#ea5c42'); rg.addColorStop(0.75, '#c93a2a'); rg.addColorStop(1, '#94251c');
    g.fillStyle = rg; g.beginPath(); g.ellipse(cx, cy + R * 0.06, R * 1.04, R * 0.9, 0, 0, TAU); g.fill();
    // дольки-ложбинки
    g.strokeStyle = 'rgba(130,36,24,0.42)'; g.lineWidth = R * 0.055; g.lineCap = 'round';
    for (const sx of [-0.46, 0.46]) { g.beginPath(); g.moveTo(cx + sx * R * 0.5, cy - R * 0.62); g.quadraticCurveTo(cx + sx * R * 1.1, cy + R * 0.05, cx + sx * R * 0.52, cy + R * 0.78); g.stroke(); }
    g.fillStyle = 'rgba(255,230,206,0.52)'; g.beginPath(); g.ellipse(cx - R * 0.52, cy - R * 0.05, R * 0.14, R * 0.34, 0.42, 0, TAU); g.fill();
    // зелёная звёздочка-чашелистик
    g.save(); g.translate(cx, cy - R * 0.78);
    for (let k = 0; k < 5; k += 1) { g.save(); g.rotate(-PI / 2 + (k - 2) * 0.72); g.fillStyle = k % 2 ? '#4f8a3c' : '#3f7531'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(R * 0.16, -R * 0.16, R * 0.58, 0); g.quadraticCurveTo(R * 0.16, R * 0.15, 0, 0); g.closePath(); g.fill(); g.restore(); }
    g.strokeStyle = '#3f6a2e'; g.lineWidth = R * 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 2); g.lineTo(R * 0.04, -R * 0.24); g.stroke();
    g.restore();
  }
  g.restore();
}
export function paintJuiceFront(kind) {
  return function (g, W, H) {
    const c = JUICE[kind];
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, c.bgA); bg.addColorStop(0.6, c.bgB); bg.addColorStop(1, c.bgA);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // декоративные дуги и горошек
    g.save(); g.globalAlpha = 0.16; g.strokeStyle = c.main; g.lineWidth = 10;
    for (let k = 0; k < 5; k += 1) { g.beginPath(); g.arc(W * 0.5, H * 1.02, 150 + k * 46, PI * 1.12, PI * 1.88); g.stroke(); }
    g.restore();
    for (let i = 0; i < 34; i += 1) { const x = 26 + ((i * 97) % 332), y = 132 + ((i * 61) % 500); g.fillStyle = c.accent; g.globalAlpha = 0.22; g.beginPath(); g.arc(x, y, 2.2 + (i % 3), 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    // рамка
    g.strokeStyle = c.main; g.lineWidth = 5; g.strokeRect(14, 14, W - 28, H - 28);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.strokeRect(22, 22, W - 44, H - 44);
    // верхняя плашка «СОК» + кружок «100%»
    g.fillStyle = c.ribbon; g.beginPath(); g.moveTo(28, 40); g.lineTo(W - 28, 40); g.lineTo(W - 28, 112); g.quadraticCurveTo(W * 0.5, 134, 28, 112); g.closePath(); g.fill();
    g.fillStyle = '#fff6e2'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '800 62px Arial, Helvetica, sans-serif';
    g.fillText('СОК', 50, 82);
    g.save(); g.translate(W - 86, 80); g.fillStyle = '#fff2cf'; g.beginPath(); g.arc(0, 0, 37, 0, TAU); g.fill(); g.strokeStyle = c.ribbon; g.lineWidth = 4; g.stroke();
    g.fillStyle = c.ribbon; g.textAlign = 'center'; g.font = '800 23px Arial, sans-serif'; g.fillText('100%', 0, 2); g.restore();
    // фрукт
    drawFruit(g, kind, W * 0.5, 292, 96);
    // название
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = c.main;
    const ns = fitText(g, c.name, W - 76, '800 {s}px Arial, Helvetica, sans-serif', 76, 40);
    g.font = '800 ' + ns + 'px Arial, Helvetica, sans-serif';
    g.fillText(c.name, W * 0.5, 492);
    g.fillStyle = c.ribbon; g.fillRect(W * 0.5 - 78, 510, 156, 5);
    g.fillStyle = c.main; g.font = '700 19px Arial, Helvetica, sans-serif';
    let sub = c.sub; if (g.measureText(sub).width > W - 64) { g.font = '700 16px Arial, Helvetica, sans-serif'; }
    g.fillText(sub, W * 0.5, 548);
    // нижняя плашка: «1 л» и «100% СОК»
    g.fillStyle = 'rgba(255,255,255,0.62)'; g.beginPath(); g.roundRect(28, 620, W - 56, 104, 18); g.fill();
    g.strokeStyle = c.ribbon; g.lineWidth = 3; g.beginPath(); g.roundRect(28, 620, W - 56, 104, 18); g.stroke();
    g.textAlign = 'left'; g.fillStyle = c.main; g.font = '800 52px Arial, sans-serif'; g.fillText('1 л', 52, 692);
    g.textAlign = 'right'; g.fillStyle = c.ribbon; g.font = '800 30px Arial, sans-serif'; g.fillText('100% СОК', W - 52, 674);
    g.fillStyle = c.main; g.font = '700 18px Arial, sans-serif'; g.fillText('БЕЗ САХАРА', W - 52, 704);
    // мини-фрукты у нижнего края
    drawFruit(g, kind, 84, 750, 15);
  };
}
export function paintJuiceSide(kind) {
  return function (g, W, H) {
    const c = JUICE[kind];
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, c.ribbon); bg.addColorStop(1, c.main);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,240,210,0.75)'; g.lineWidth = 3; g.strokeRect(10, 10, W - 20, H - 20);
    drawFruit(g, kind, W * 0.5, 100, 44);
    g.save(); g.translate(W * 0.5, H * 0.56); g.rotate(-PI / 2);
    g.fillStyle = '#fff4dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 56px Arial, sans-serif';
    g.fillText('СОК · 100%', 0, 2); g.restore();
    g.fillStyle = '#fff4dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 24px Georgia, serif'; g.fillText('1 л', W * 0.5, H - 48);
  };
}

// ---- Плетение корзинки, лён и этикетка шампанского
export function paintWicker(g, W, H) {
  const rng = makeRng(4242);
  g.fillStyle = '#6f4a24'; g.fillRect(0, 0, W, H);
  const rows = 8, rh = H / rows;
  for (let r = 0; r < rows; r += 1) {
    const y = r * rh, off = (r % 2) * 16;
    for (let x = -32; x < W + 32; x += 32) {
      const px = x + off;
      const gr = g.createLinearGradient(0, y + 1, 0, y + rh - 1);
      gr.addColorStop(0, '#d9b177'); gr.addColorStop(0.45, '#bd8f55'); gr.addColorStop(1, '#8a5f34');
      g.fillStyle = gr; g.beginPath(); g.roundRect(px + 2, y + 1.5, 28, rh - 3, 5); g.fill();
      g.fillStyle = 'rgba(255,230,180,0.35)'; g.beginPath(); g.roundRect(px + 5, y + 3, 20, 2.2, 1); g.fill();
      g.fillStyle = 'rgba(52,30,10,0.45)'; g.beginPath(); g.roundRect(px + 3, y + rh - 4, 26, 2.4, 1); g.fill();
    }
  }
  for (let i = 0; i < 300; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(60,34,12,0.14)' : 'rgba(255,226,176,0.12)'; g.fillRect(rng() * W, rng() * H, 2 + rng() * 8, 1); }
}
export function paintLinen(g, W, H) {
  const rng = makeRng(5151);
  g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) { g.fillStyle = y % 6 === 0 ? 'rgba(140,112,74,0.12)' : 'rgba(255,250,238,0.14)'; g.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 3) { g.fillStyle = x % 6 === 0 ? 'rgba(140,112,74,0.10)' : 'rgba(255,250,238,0.10)'; g.fillRect(x, 0, 1, H); }
  for (let i = 0; i < 60; i += 1) { g.fillStyle = 'rgba(120,94,60,0.10)'; g.fillRect(rng() * W, rng() * H, 2 + rng() * 10, 1); }
  g.fillStyle = 'rgba(150,60,50,0.5)'; g.fillRect(0, 14, W, 3); g.fillRect(0, H - 17, W, 3);
  g.fillStyle = 'rgba(178,140,80,0.7)'; g.fillRect(0, 20, W, 1.5); g.fillRect(0, H - 21.5, W, 1.5);
}

export function paintChampagneLabel(g, W, H) {
  const rng = makeRng(1913);
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#e6d4ae'); bg.addColorStop(0.5, '#f7eed9'); bg.addColorStop(1, '#e2cda3');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 520; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(120,88,44,0.06)' : 'rgba(255,250,235,0.10)'; g.fillRect(rng() * W, rng() * H, 1 + rng() * 6, 1); }
  g.save(); g.translate(W / 2, 150); g.globalAlpha = 0.09; g.strokeStyle = '#b08a44'; g.lineWidth = 3;
  for (let k = 0; k < 24; k += 1) { g.rotate(TAU / 24); g.beginPath(); g.moveTo(0, 52); g.lineTo(0, 190); g.stroke(); }
  g.restore();
  const burg = '#571a1c', gold = '#a97f3c';
  g.strokeStyle = burg; g.lineWidth = 5; g.strokeRect(18, 16, W - 36, H - 32);
  g.strokeStyle = gold; g.lineWidth = 2; g.strokeRect(27, 25, W - 54, H - 50);
  const star = (cx, cy, R, r, n, fill) => { g.beginPath(); for (let i = 0; i < n * 2; i += 1) { const a = -PI / 2 + (i * PI) / n, rr = i % 2 ? r : R, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.closePath(); g.fillStyle = fill; g.fill(); };
  star(W / 2, 70, 27, 11, 5, '#b58a3e'); star(W / 2, 70, 18, 7.5, 5, burg);
  // лавровые веточки по бокам звезды
  g.strokeStyle = gold; g.lineWidth = 2.4; g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(W / 2 + s * 42, 96); g.quadraticCurveTo(W / 2 + s * 96, 80, W / 2 + s * 140, 44); g.stroke();
    for (let k = 0; k < 5; k += 1) { const t = k / 4, bx = W / 2 + s * (54 + 82 * t), by = 94 - 46 * t - 6 * Math.sin(t * PI); g.save(); g.translate(bx, by); g.rotate(s * (-0.65 + t * 0.45)); g.beginPath(); g.ellipse(0, -8, 4.6, 9, 0, 0, TAU); g.fillStyle = k % 2 ? '#b58a3e' : '#9a7030'; g.fill(); g.restore(); }
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = burg; g.font = '700 54px Georgia, "Times New Roman", serif'; spacedText(g, 'СОВЕТСКОЕ', W / 2, 154, 3.5);
  g.strokeStyle = gold; g.lineWidth = 2; g.beginPath(); g.moveTo(92, 186); g.lineTo(248, 186); g.moveTo(264, 186); g.lineTo(420, 186); g.stroke(); diamond(g, W / 2, 186, 10, 14, burg);
  g.fillStyle = burg; const s2 = fitText(g, 'ШАМПАНСКОЕ', W - 84, '700 {s}px Georgia, "Times New Roman", serif', 68, 40);
  g.font = '700 ' + s2 + 'px Georgia, "Times New Roman", serif'; g.fillText('ШАМПАНСКОЕ', W / 2, 232);
  g.fillStyle = gold; g.font = 'italic 700 23px Georgia, serif'; g.fillText('· русское игристое ·', W / 2, 274);
  // лента «ПОЛУСЛАДКОЕ»
  g.fillStyle = burg; g.beginPath(); g.moveTo(62, 306); g.lineTo(W - 62, 306); g.lineTo(W - 78, 334); g.lineTo(W - 62, 362); g.lineTo(62, 362); g.lineTo(78, 334); g.closePath(); g.fill();
  g.strokeStyle = gold; g.lineWidth = 2; g.beginPath(); g.moveTo(70, 312); g.lineTo(W - 70, 312); g.moveTo(70, 356); g.lineTo(W - 70, 356); g.stroke();
  g.fillStyle = '#f1e2c2'; g.font = '700 37px Georgia, "Times New Roman", serif'; spacedText(g, 'ПОЛУСЛАДКОЕ', W / 2, 335, 4.5);
  g.fillStyle = burg; g.font = '700 38px Georgia, "Times New Roman", serif'; spacedText(g, 'НОВЫЙ 2027 ГОД', W / 2, 412, 2.0);
  star(W / 2 - 170, 412, 9, 4, 5, gold); star(W / 2 + 170, 412, 9, 4, 5, gold);
  g.fillStyle = '#7a5a2e'; g.font = '600 21px "Palatino Linotype", Georgia, serif';
  g.textAlign = 'left'; g.fillText('0,75 л', 62, 466); g.textAlign = 'right'; g.fillText('ГОСТ 13918-88', W - 62, 466); g.textAlign = 'center';
  g.fillStyle = gold; g.font = '700 18px Georgia, serif'; g.fillText('★', W / 2, 465);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}

