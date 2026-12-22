// miniNewYear · js/core/textures.js
// Процедурные текстуры: паркет, обои, ковры и дерево. Всё рисуется на canvas.
// Никаких сетевых запросов и внешних изображений; результат детерминирован.
import * as THREE from 'three';
import { TAU, makeRng, canvasTexture, configureTexture, cssRgba, hexToCss, rngRange } from './kit.js';

const T = THREE;

function grainLines(g, x, y, w, h, rng, dark, light, density = 22) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = 0; i < density; i += 1) {
    const yy = y + rng() * h;
    const amp = 1 + rng() * 3;
    const ph = rng() * TAU;
    g.beginPath();
    for (let xx = x; xx <= x + w + 10; xx += 18) {
      const yv = yy + Math.sin(xx * 0.035 + ph) * amp + Math.sin(xx * 0.011 + ph * 2) * amp * 0.6;
      if (xx === x) g.moveTo(xx, yv); else g.lineTo(xx, yv);
    }
    g.strokeStyle = i % 3 === 0 ? light : dark;
    g.globalAlpha = 0.1 + rng() * 0.22;
    g.lineWidth = 0.7 + rng() * 1.5;
    g.stroke();
  }
  g.restore();
}

// --------------------------------------------------------------------------
// Паркет: тёплые дубовые доски со смещёнными торцами и лёгким блеском лака.
function drawParquet(g, W, H, palette, rows, seed) {
  const rng = makeRng(seed);
  g.fillStyle = palette.base; g.fillRect(0, 0, W, H);
  const rh = H / rows;
  for (let r = 0; r < rows; r += 1) {
    const y = r * rh;
    let x = -rngRange(rng, 30, 260);
    while (x < W) {
      const pw = rngRange(rng, 190, 370);
      const x0 = Math.max(0, x), x1 = Math.min(W, x + pw);
      const tone = palette.planks[Math.floor(rng() * palette.planks.length)];
      g.save(); g.beginPath(); g.rect(x0, y + 1, x1 - x0, rh - 2); g.clip();
      g.fillStyle = tone; g.fillRect(x0, y + 1, x1 - x0, rh - 2);
      // мягкие полосы-волокна и продольные блики
      grainLines(g, x0, y + 2, x1 - x0, rh - 4, rng, palette.grainDark, palette.grainLight, 14);
      const sheen = g.createLinearGradient(x0, y, x1, y + rh);
      sheen.addColorStop(0, 'rgba(255,225,180,0.08)'); sheen.addColorStop(0.52, 'rgba(255,235,200,0.02)'); sheen.addColorStop(1, 'rgba(20,8,2,0.12)');
      g.fillStyle = sheen; g.fillRect(x0, y, x1 - x0, rh);
      if (rng() < 0.28) {
        const kx = x0 + (x1 - x0) * rngRange(rng, 0.25, 0.8), ky = y + rh * rngRange(rng, 0.3, 0.7);
        for (let k = 4; k > 0; k -= 1) { g.beginPath(); g.ellipse(kx, ky, k * 5, k * 2.2, 0.12, 0, TAU); g.strokeStyle = 'rgba(42,20,7,0.18)'; g.lineWidth = 1.1; g.stroke(); }
      }
      g.restore();
      // торцевой шов
      g.fillStyle = 'rgba(24,11,4,0.5)'; g.fillRect(x1 - 1.2, y + 2, 1.8, rh - 4);
      g.fillStyle = 'rgba(255,222,170,0.13)'; g.fillRect(x1 + 0.9, y + 3, 1.1, rh - 6);
      x += pw;
    }
    // горизонтальный шов между рядами
    g.fillStyle = 'rgba(20,9,3,0.62)'; g.fillRect(0, y - 1, W, 2.6);
    g.fillStyle = 'rgba(255,224,178,0.14)'; g.fillRect(0, y + 1.8, W, 1.1);
  }
  // лёгкое общее зерно лака
  for (let i = 0; i < 1600; i += 1) {
    g.fillStyle = rng() < 0.5 ? 'rgba(255,230,190,0.028)' : 'rgba(20,8,2,0.04)';
    g.fillRect(rng() * W, rng() * H, rngRange(rng, 2, 18), 1);
  }
  return g;
}

// --------------------------------------------------------------------------
// Обои: тёплый фон с вертикальными полосами и повторяющимся растительным орнаментом.
function motifFlower(g, cx, cy, s, light, dark) {
  g.save(); g.translate(cx, cy);
  for (let k = 0; k < 8; k += 1) {
    g.save(); g.rotate((k * TAU) / 8);
    g.beginPath(); g.ellipse(0, -s * 0.52, s * 0.15, s * 0.38, 0, 0, TAU);
    g.fillStyle = light; g.fill();
    g.strokeStyle = dark; g.lineWidth = 0.9; g.stroke();
    g.restore();
  }
  g.beginPath(); g.arc(0, 0, s * 0.23, 0, TAU); g.fillStyle = dark; g.globalAlpha = 0.5; g.fill();
  g.globalAlpha = 1;
  g.beginPath(); g.arc(0, 0, s * 0.1, 0, TAU); g.fillStyle = light; g.fill();
  // тонкие завитки-усики между лепестками
  for (let k = 0; k < 4; k += 1) {
    g.save(); g.rotate((k * TAU) / 4 + TAU / 8);
    g.beginPath(); g.moveTo(0, -s * 0.72); g.quadraticCurveTo(s * 0.34, -s * 0.98, s * 0.1, -s * 1.18);
    g.strokeStyle = dark; g.lineWidth = Math.max(1, s * 0.035); g.globalAlpha = 0.65; g.stroke(); g.restore();
  }
  g.restore();
}
function drawWallpaperLiving(g, W, H) {
  const rng = makeRng(707);
  const bg = g.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0, '#b18357'); bg.addColorStop(0.45, '#bc8f61'); bg.addColorStop(1, '#ad7e52');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 64) {
    g.fillStyle = x % 128 === 0 ? 'rgba(255,228,185,0.055)' : 'rgba(66,36,16,0.045)';
    g.fillRect(x, 0, 32, H);
    g.fillStyle = 'rgba(64,33,15,0.11)'; g.fillRect(x + 32, 0, 1.3, H);
  }
  // вертикальные побеги
  for (let x = 32; x < W; x += 128) {
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= H; y += 16) g.lineTo(x + Math.sin(y * 0.055) * 11, y);
    g.strokeStyle = 'rgba(241,207,158,0.22)'; g.lineWidth = 2.4; g.stroke();
    g.strokeStyle = 'rgba(78,43,19,0.22)'; g.lineWidth = 1; g.stroke();
    for (let y = 34; y < H; y += 64) {
      const sx = x + Math.sin(y * 0.055) * 11;
      g.beginPath(); g.ellipse(sx + 10, y, 12, 4.6, 0.65, 0, TAU); g.fillStyle = 'rgba(236,202,153,0.22)'; g.fill();
      g.beginPath(); g.ellipse(sx - 9, y + 22, 9, 3.8, -0.65, 0, TAU); g.fillStyle = 'rgba(66,35,16,0.2)'; g.fill();
    }
  }
  // цветочные розетки в шахматном порядке
  for (let j = 0; j < 4; j += 1) {
    for (let i = 0; i < 4; i += 1) {
      const cx = 64 + i * 128 + (j % 2 ? 64 : 0), cy = 64 + j * 128;
      motifFlower(g, cx, cy, 35, 'rgba(246,216,171,0.33)', 'rgba(85,48,22,0.35)');
      g.beginPath(); g.arc(cx + 64, cy + 64, 3.2, 0, TAU); g.fillStyle = 'rgba(251,222,173,0.32)'; g.fill();
      g.beginPath(); g.arc(cx, cy + 64, 2.1, 0, TAU); g.fillStyle = 'rgba(70,39,18,0.32)'; g.fill();
    }
  }
  // лёгкая патина, чтобы обои не выглядели векторно
  for (let i = 0; i < 2600; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,235,200,0.022)' : 'rgba(45,25,10,0.03)'; g.fillRect(rng() * W, rng() * H, 2 + rng() * 4, 1 + rng() * 2); }
  g.fillStyle = 'rgba(38,20,8,0.16)'; g.fillRect(0, H - 42, W, 42);
  return g;
}
function drawWallpaperStudy(g, W, H) {
  const rng = makeRng(1107);
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#41544b'); bg.addColorStop(0.5, '#4c5f54'); bg.addColorStop(1, '#36473f');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 64) { g.fillStyle = 'rgba(210,220,190,0.035)'; g.fillRect(x, 0, 30, H); g.fillStyle = 'rgba(8,16,12,0.12)'; g.fillRect(x + 34, 0, 1.4, H); }
  for (let j = 0; j < 4; j += 1) {
    for (let i = 0; i < 4; i += 1) {
      const cx = 96 + i * 128 + (j % 2 ? 64 : 0), cy = 80 + j * 128;
      g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4);
      g.strokeStyle = 'rgba(210,205,168,0.2)'; g.lineWidth = 2.2; g.strokeRect(-16, -16, 32, 32);
      g.fillStyle = 'rgba(190,191,152,0.14)'; g.fillRect(-8, -8, 16, 16);
      g.restore();
      for (let k = 0; k < 4; k += 1) { const a = k * TAU / 4 + Math.PI / 4; g.beginPath(); g.arc(cx + Math.cos(a) * 27, cy + Math.sin(a) * 27, 2.2, 0, TAU); g.fillStyle = 'rgba(221,205,156,0.26)'; g.fill(); }
      g.beginPath(); g.arc(cx, cy, 3.1, 0, TAU); g.fillStyle = 'rgba(227,203,145,0.35)'; g.fill();
    }
  }
  for (let i = 0; i < 1600; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(230,230,200,0.025)' : 'rgba(0,0,0,0.05)'; g.fillRect(rng() * W, rng() * H, 2 + rng() * 4, 1 + rng() * 2); }
  return g;
}

// --------------------------------------------------------------------------
// Ковры: симметричный орнамент, бордюры, медальоны и мелкая шерстяная зернистость.
function diamond(g, cx, cy, w, h, fill, stroke, lw = 2) {
  g.beginPath(); g.moveTo(cx, cy - h / 2); g.lineTo(cx + w / 2, cy); g.lineTo(cx, cy + h / 2); g.lineTo(cx - w / 2, cy); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function miniStar(g, cx, cy, r, fill, rot = 0) {
  g.save(); g.translate(cx, cy); g.rotate(rot);
  g.beginPath();
  for (let i = 0; i < 16; i += 1) { const a = (i * Math.PI) / 8; const rr = i % 2 === 0 ? r : r * 0.43; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  g.closePath(); g.fillStyle = fill; g.fill(); g.restore();
}
function drawRugLiving(g, W, H) {
  const rng = makeRng(2027);
  const st = { field: '#5a1f1f', deep: '#351417', dark: '#262b24', teal: '#1d3f3d', cream: '#e3cba0', gold: '#c59b57', rust: '#a94732' };
  g.fillStyle = st.deep; g.fillRect(0, 0, W, H);
  const bands = [[0, 26, st.dark], [26, 18, st.rust], [44, 7, st.gold], [51, 34, st.teal], [85, 7, st.cream], [92, 16, st.rust], [108, 8, st.gold], [116, 14, st.field]];
  for (const [inset, width, color] of bands) {
    g.fillStyle = color;
    g.fillRect(inset, inset, W - inset * 2, width); g.fillRect(inset, H - inset - width, W - inset * 2, width);
    g.fillRect(inset, inset, width, H - inset * 2); g.fillRect(W - inset - width, inset, width, H - inset * 2);
  }
  // зубцы по внутреннему краю
  g.fillStyle = st.cream;
  const step = 34;
  for (let x = 130; x < W - 130; x += step) {
    diamond(g, x, 122, 17, 23, st.cream); diamond(g, x, H - 122, 17, 23, st.cream);
  }
  for (let y = 130; y < H - 130; y += step) {
    diamond(g, 122, y, 23, 17, st.cream); diamond(g, W - 122, y, 23, 17, st.cream);
  }
  // поле
  g.fillStyle = st.field; g.fillRect(128, 128, W - 256, H - 256);
  // мелкая сетка ромбов
  g.save(); g.beginPath(); g.rect(128, 128, W - 256, H - 256); g.clip();
  for (let j = 0; j < 11; j += 1) {
    for (let i = 0; i < 17; i += 1) {
      const cx = 90 + i * 55 + (j % 2 ? 27 : 0), cy = 120 + j * 54;
      diamond(g, cx, cy, 19, 29, null, 'rgba(234,209,167,0.4)', 1.8);
      if ((i + j) % 3 === 0) diamond(g, cx, cy, 7, 11, st.gold);
    }
  }
  // центральный медальон
  const cx = W / 2, cy = H / 2;
  for (let k = 8; k >= 1; k -= 1) {
    const rr = k * 37;
    diamond(g, cx, cy, rr * 1.72, rr, k % 2 ? st.deep : (k === 6 ? st.teal : st.field), k % 2 ? st.gold : st.cream, k % 2 ? 3 : 2);
  }
  miniStar(g, cx, cy, 98, st.cream, 0); miniStar(g, cx, cy, 78, st.rust, 0); miniStar(g, cx, cy, 52, st.gold, Math.PI / 8);
  g.beginPath(); g.arc(cx, cy, 20, 0, TAU); g.fillStyle = st.deep; g.fill(); miniStar(g, cx, cy, 16, st.cream, Math.PI / 8);
  // угловые веера
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    g.save(); g.translate(sx > 0 ? W - 190 : 190, sy > 0 ? H - 188 : 188); g.scale(sx, sy);
    for (let k = 0; k < 5; k += 1) {
      g.beginPath(); g.arc(0, 0, 42 + k * 26, Math.PI * 0.06, Math.PI * 0.44); g.strokeStyle = k % 2 ? st.cream : st.gold; g.lineWidth = k % 2 ? 5 : 2.5; g.stroke();
    }
    for (let k = 0; k < 4; k += 1) { const a = 0.35 + k * 0.38; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 170, Math.sin(a) * 170); g.strokeStyle = st.teal; g.lineWidth = 11; g.stroke(); g.strokeStyle = st.cream; g.lineWidth = 2; g.stroke(); }
    g.restore();
  }
  g.restore();
  // шерстяная зернистость
  for (let i = 0; i < 9000; i += 1) {
    g.fillStyle = rng() < 0.5 ? 'rgba(255,235,200,0.035)' : 'rgba(0,0,0,0.055)';
    g.fillRect(rng() * W, rng() * H, rngRange(rng, 1, 3), rngRange(rng, 1, 2));
  }
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'rgba(255,220,170,0.06)'); vg.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return g;
}
function drawRugWall(g, W, H) {
  const rng = makeRng(1984);
  const st = { field: '#6b2422', cream: '#e6cfa4', dark: '#2b2a22', teal: '#214443', gold: '#c8a15a', rust: '#b04a36', wine: '#45191a' };
  g.fillStyle = st.dark; g.fillRect(0, 0, W, H);
  const bands = [[0, 28, st.dark], [28, 26, st.teal], [54, 7, st.gold], [61, 16, st.cream], [77, 9, st.rust], [86, 14, st.wine]];
  for (const [inset, width, color] of bands) { g.fillStyle = color; g.fillRect(inset, inset, W - inset * 2, width); g.fillRect(inset, H - inset - width, W - inset * 2, width); g.fillRect(inset, inset, width, H - inset * 2); g.fillRect(W - inset - width, inset, width, H - inset * 2); }
  g.fillStyle = st.field; g.fillRect(100, 100, W - 200, H - 200);
  g.save(); g.beginPath(); g.rect(100, 100, W - 200, H - 200); g.clip();
  // вертикальные бордюры-полосы
  for (const x of [128, W - 140]) { g.fillStyle = st.teal; g.fillRect(x, 100, 12, H - 200); g.fillStyle = st.cream; g.fillRect(x + 22, 100, 3, H - 200); }
  for (let y = 150; y < H - 130; y += 84) {
    for (const x of [182, W - 182]) { diamond(g, x, y, 42, 66, st.teal, st.gold, 2.5); diamond(g, x, y, 22, 34, st.cream); miniStar(g, x, y, 12, st.rust, 0); }
  }
  // центральная цветочная композиция
  const cx = W / 2, cy = H / 2;
  for (let k = 4; k >= 1; k -= 1) diamond(g, cx, cy, 270 - k * 30, 380 - k * 38, k % 2 ? st.teal : st.wine, st.gold, 2.5);
  for (let k = 0; k < 8; k += 1) {
    const a = (k * TAU) / 8; const rr = k % 2 ? 105 : 132;
    const fx = cx + Math.cos(a) * rr, fy = cy + Math.sin(a) * rr * 1.2;
    for (let p = 0; p < 6; p += 1) {
      g.save(); g.translate(fx, fy); g.rotate(a + p * TAU / 6); g.beginPath(); g.ellipse(0, -17, 8, 19, 0, 0, TAU); g.fillStyle = p % 2 ? st.cream : st.gold; g.fill(); g.restore();
    }
    g.beginPath(); g.arc(fx, fy, 11, 0, TAU); g.fillStyle = st.rust; g.fill();
    g.beginPath(); g.arc(fx, fy, 4.5, 0, TAU); g.fillStyle = st.cream; g.fill();
  }
  miniStar(g, cx, cy, 62, st.cream, 0); miniStar(g, cx, cy, 44, st.rust, Math.PI / 8); miniStar(g, cx, cy, 25, st.gold, 0);
  // верхние и нижние вазоны
  for (const yy of [188, H - 188]) {
    for (let k = 0; k < 7; k += 1) {
      const xx = cx + (k - 3) * 46; g.save(); g.translate(xx, yy); g.rotate((k - 3) * 0.09);
      g.beginPath(); g.ellipse(0, 0, 14, 34, 0, 0, TAU); g.fillStyle = k % 2 ? st.teal : st.gold; g.globalAlpha = 0.9; g.fill(); g.globalAlpha = 1;
      g.beginPath(); g.arc(0, -36, 9, 0, TAU); g.fillStyle = st.cream; g.fill(); g.restore();
    }
  }
  g.restore();
  for (let i = 0; i < 8000; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,230,190,0.035)' : 'rgba(0,0,0,0.06)'; g.fillRect(rng() * W, rng() * H, 1 + rng() * 3, 1 + rng() * 2); }
  return g;
}
function drawRugStudy(g, W, H) {
  const rng = makeRng(316);
  g.fillStyle = '#2a3637'; g.fillRect(0, 0, W, H);
  for (let b = 0; b < 4; b += 1) { g.strokeStyle = ['#7b6747', '#b39a6d', '#334340', '#b39a6d'][b]; g.lineWidth = [10, 4, 26, 3][b]; g.strokeRect(14 + b * 14, 14 + b * 14, W - 28 - b * 28, H - 28 - b * 28); }
  g.fillStyle = '#3d4a47'; g.fillRect(78, 78, W - 156, H - 156);
  g.save(); g.beginPath(); g.rect(78, 78, W - 156, H - 156); g.clip();
  for (let j = 0; j < 6; j += 1) for (let i = 0; i < 9; i += 1) { const cx = 90 + i * 82 + (j % 2 ? 41 : 0), cy = 100 + j * 66; diamond(g, cx, cy, 34, 46, j % 2 ? '#59605a' : '#2c3b3c', '#b39a6d', 1.6); diamond(g, cx, cy, 12, 18, '#af9563'); }
  g.restore();
  for (let i = 0; i < 3500; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(250,235,200,0.03)' : 'rgba(0,0,0,0.07)'; g.fillRect(rng() * W, rng() * H, 1 + rng() * 3, 1 + rng() * 2); }
  return g;
}

// --------------------------------------------------------------------------
// Текстуры дерева: тонкие волокна, сучки, лёгкая неоднородность тона.
function makeWoodTexture(seed, base, light, dark, streak = 1) {
  return canvasTexture(512, 512, (g, W, H) => {
    const rng = makeRng(seed);
    const bg = g.createLinearGradient(0, 0, W, 0); bg.addColorStop(0, base); bg.addColorStop(0.5, light); bg.addColorStop(1, base); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 160 * streak; i += 1) {
      const x = rng() * W; const amp = 2 + rng() * 11; const ph = rng() * TAU;
      g.beginPath();
      for (let y = -20; y <= H + 20; y += 12) g.lineTo(x + Math.sin(y * 0.021 + ph) * amp + Math.sin(y * 0.006 + ph) * amp * 0.5, y);
      g.strokeStyle = i % 3 === 0 ? light : dark; g.globalAlpha = 0.05 + rng() * 0.18; g.lineWidth = 0.7 + rng() * 2.6; g.stroke();
    }
    g.globalAlpha = 1;
    for (let k = 0; k < 2; k += 1) {
      const kx = rngRange(rng, 80, W - 80), ky = rngRange(rng, 80, H - 80);
      for (let q = 9; q >= 1; q -= 1) { g.beginPath(); g.ellipse(kx, ky, q * 7.5, q * 3.6, 0.3, 0, TAU); g.strokeStyle = dark; g.globalAlpha = 0.12 + (9 - q) * 0.015; g.lineWidth = 1.6; g.stroke(); }
      g.beginPath(); g.ellipse(kx, ky, 7, 3.4, 0.3, 0, TAU); g.fillStyle = dark; g.globalAlpha = 0.5; g.fill();
    }
    g.globalAlpha = 1;
  }, { wrap: true, repeat: [1, 1], name: 'wood-' + seed });
}

// --------------------------------------------------------------------------
// Экспорт библиотеки. Текстуры-тайлы можно клонировать через withRepeat().
export function createTextures(renderer) {
  const aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const texOpts = { anisotropy: aniso };
  const parquet = canvasTexture(1024, 1024, (g, W, H) => drawParquet(g, W, H, {
    base: '#8c5d36',
    planks: ['#9a693e', '#8f6038', '#a57245', '#93623a', '#875833', '#9d6b40'],
    grainDark: '#4c2b13', grainLight: '#e4bb7e',
  }, 11, 202701), { ...texOpts, wrap: true, name: 'parquet' });
  const parquetStudy = canvasTexture(768, 768, (g, W, H) => drawParquet(g, W, H, {
    base: '#5d422d',
    planks: ['#674a32', '#5d402b', '#705038', '#62462f', '#573b27'],
    grainDark: '#2f1b0d', grainLight: '#b08758',
  }, 9, 316), { ...texOpts, wrap: true, name: 'parquet-study' });
  const wallpaperLiving = canvasTexture(512, 512, drawWallpaperLiving, { ...texOpts, wrap: true, name: 'wallpaper-living' });
  const wallpaperStudy = canvasTexture(512, 512, drawWallpaperStudy, { ...texOpts, wrap: true, name: 'wallpaper-study' });
  const rugLiving = canvasTexture(1024, 768, drawRugLiving, { ...texOpts, name: 'rug-living' });
  const rugWall = canvasTexture(768, 1024, drawRugWall, { ...texOpts, name: 'rug-wall' });
  const rugStudy = canvasTexture(768, 512, drawRugStudy, { ...texOpts, name: 'rug-study' });
  const woodOak = makeWoodTexture(11, '#9a6a3e', '#b07b49', '#4d2d17', 1.15);
  const woodWalnut = makeWoodTexture(22, '#4d2e1c', '#5f3b24', '#24130a', 1.2);
  const woodPine = makeWoodTexture(33, '#c1935c', '#d3a873', '#7a4e2a', 0.9);
  const woodDark = makeWoodTexture(44, '#2f1c11', '#3d2516', '#120905', 1.1);
  for (const t of [woodOak, woodWalnut, woodPine, woodDark]) { t.wrapS = T.RepeatWrapping; t.wrapT = T.RepeatWrapping; if (aniso) t.anisotropy = aniso; t.needsUpdate = true; }
  return { parquet, parquetStudy, wallpaperLiving, wallpaperStudy, rugLiving, rugWall, rugStudy, woodOak, woodWalnut, woodPine, woodDark, anisotropy: aniso };
}

// Клон тайловой текстуры с нужным масштабом (общий canvas, разные repeat).
export function repeated(texture, rx = 1, ry = rx) {
  const t = texture.clone();
  t.wrapS = T.RepeatWrapping; t.wrapT = T.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export default { createTextures, repeated };
