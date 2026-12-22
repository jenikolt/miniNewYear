// miniNewYear · js/props/study.js
// Тихая комната: письменный стол с ноутбуком, выключенная настольная лампа, книжный шкаф,
// гитара, окно с ночным видом и мелочи. Свет: только два локальных источника — холодный от
// экрана и тёплый от лампы (по state.studyLampOn); изначально лампа погашена.
import * as THREE from 'three'; import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'; import { WORLD } from '../config.js';
import {
  TAU, PI, makeRng, rngRange, clamp, damp, smoothstep,
  instanced, canvasTexture, drawRoundRect, glowSprite, glowTexture, blobShadow, mergeGeometriesSafe,
} from '../core/kit.js';
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
function xform(geo, t = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); const p = t.pos || [0, 0, 0], r = t.rot || [0, 0, 0]; const sc = t.scale === undefined ? [1, 1, 1] : (typeof t.scale === 'number' ? [t.scale, t.scale, t.scale] : [t.scale[0], t.scale[1] ?? t.scale[0], t.scale[2] ?? t.scale[0]]);
  _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e); _m.compose(_v.set(p[0], p[1], p[2]), _q, _s.set(sc[0], sc[1], sc[2])); g.applyMatrix4(_m); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); return g;
}
function merged(parts, material, name, opts = {}) {
  const geos = parts.map((p) => xform(p.geo, p)); let mesh; const geo = mergeGeometriesSafe(geos); if (geo) mesh = new THREE.Mesh(geo, material);
  else { mesh = new THREE.Group(); for (const p of parts) mesh.add(new THREE.Mesh(xform(p.geo, p), material)); }
  mesh.name = name; mesh.castShadow = !!opts.cast; mesh.receiveShadow = opts.receive !== false; if (opts.parent) opts.parent.add(mesh); return mesh;
}
function single(geo, material, name, opts = {}) {
  const m = new THREE.Mesh(geo, material); m.name = name; if (opts.pos) m.position.set(opts.pos[0], opts.pos[1], opts.pos[2]); if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale) { if (typeof opts.scale === 'number') m.scale.setScalar(opts.scale); else m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]); }
  m.castShadow = !!opts.cast; m.receiveShadow = opts.receive !== false; if (opts.parent) opts.parent.add(m); return m;
}
const G = {
  rb: (w, h, d, r = 0.02, s = 1) => new RoundedBoxGeometry(w, h, d, s, r),
  sp: (r, ws = 18, hs = 12) => new THREE.SphereGeometry(r, ws, hs),
  cap: (r, len, cs = 5, rs = 12) => new THREE.CapsuleGeometry(r, len, cs, rs),
  tor: (R, r, rs = 7, ts = 22, arc = TAU) => new THREE.TorusGeometry(R, r, rs, ts, arc),
  cyl: (rt, rb, h, rs = 18, open = false) => new THREE.CylinderGeometry(rt, rb, h, rs, 1, open),
  lat: (profile, seg = 24) => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), seg),
  circ: (r, seg = 24) => new THREE.CircleGeometry(r, seg),
  plane: (w, h, ws = 1, hs = 1) => new THREE.PlaneGeometry(w, h, ws, hs),
  tube: (pts, rad, seg = 28, radSeg = 6, closed = false) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, 'catmullrom', 0.5), seg, rad, radSeg, closed),
};
function woodClone(base, rx = 1, ry = 1, color = null) {
  const m = base.clone();
  if (m.map) { m.map = m.map.clone(); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.repeat.set(rx, ry); m.map.offset.set(0.11, 0.07); m.map.needsUpdate = true; }
  if (color !== null) m.color.setHex(color); return m;
}
// ===========================================================================
// Текстуры (canvas, локально, без сети)
// ===========================================================================
function texNight() {
  return canvasTexture(512, 564, (g, W, H) => {
    const rng = makeRng(1212); const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#070f1e'); sky.addColorStop(0.42, '#12233c'); sky.addColorStop(0.68, '#29425f'); sky.addColorStop(1, '#4b617a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // звёзды
    for (let i = 0; i < 170; i += 1) { const x = rng() * W, y = rng() * H * 0.52, r = 0.4 + rng() * 1.35; g.fillStyle = 'rgba(212,228,250,' + (0.22 + rng() * 0.6) + ')'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    for (let i = 0; i < 7; i += 1) { const x = rng() * W, y = 30 + rng() * 190; g.strokeStyle = 'rgba(200,220,246,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x + 5, y); g.moveTo(x, y - 5); g.lineTo(x, y + 5); g.stroke(); }
    // луна и облака
    let mg = g.createRadialGradient(376, 104, 4, 376, 104, 108); mg.addColorStop(0, 'rgba(212,228,246,0.6)'); mg.addColorStop(0.36, 'rgba(160,190,226,0.24)'); mg.addColorStop(1, 'rgba(110,145,190,0)'); g.fillStyle = mg; g.fillRect(250, 0, 260, 240);
    g.fillStyle = 'rgba(226,236,248,0.9)'; g.beginPath(); g.arc(376, 104, 29, 0, TAU); g.fill(); g.fillStyle = 'rgba(154,180,212,0.55)'; g.beginPath(); g.arc(388, 97, 26, 0, TAU); g.fill();
    for (let i = 0; i < 7; i += 1) { const x = rng() * W, y = 150 + rng() * 150, w = 100 + rng() * 170, h = 12 + rng() * 16; g.save(); g.translate(x, y); g.scale(1, h / w); const cg = g.createRadialGradient(0, 0, 0, 0, 0, w); cg.addColorStop(0, 'rgba(150,174,204,0.20)'); cg.addColorStop(1, 'rgba(150,174,204,0)'); g.fillStyle = cg; g.beginPath(); g.arc(0, 0, w, 0, TAU); g.fill(); g.restore(); }
    // силуэты крыш с тёплыми окнами
    const blocks = [[-14, 398, 92, 80], [62, 366, 72, 118], [122, 412, 96, 70], [206, 380, 82, 104], [274, 404, 108, 82], [368, 358, 77, 130], [434, 394, 92, 92]];
    for (const [x, y, w, h] of blocks) {
      g.fillStyle = '#13243a'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(166,190,218,0.55)'; g.beginPath(); g.moveTo(x - 7, y + 2); g.lineTo(x + w * 0.5, y - 24 - ((x + 50) % 17)); g.lineTo(x + w + 7, y + 2); g.closePath(); g.fill();
      for (let k = 0; k < 3; k += 1) { if ((k + x) % 4 !== 1) { g.fillStyle = 'rgba(255,208,126,0.95)'; g.fillRect(x + 12 + k * (w - 34) / 2.6, y + 18 + (k % 2) * 25, 9, 13); g.fillStyle = 'rgba(255,196,110,0.28)'; g.fillRect(x + 8 + k * (w - 34) / 2.6, y + 14 + (k % 2) * 25, 17, 21); } }
    }
    // заснеженные ели и сугробы
    for (const [tx, ty, ts] of [[34, 506, 1.05], [110, 516, 0.85], [462, 500, 1.15], [414, 524, 0.75], [330, 534, 0.6]]) {
      g.fillStyle = '#0e1d2e';
      for (let k = 0; k < 4; k += 1) { g.beginPath(); g.moveTo(tx, ty - (62 + k * 20) * ts); g.lineTo(tx - (22 + k * 13) * ts, ty - k * 18 * ts + 20 * ts); g.lineTo(tx + (22 + k * 13) * ts, ty - k * 18 * ts + 20 * ts); g.closePath(); g.fill(); }
      g.fillStyle = 'rgba(186,206,228,0.42)';
      for (let k = 0; k < 4; k += 1) { g.beginPath(); g.moveTo(tx, ty - (62 + k * 20) * ts); g.lineTo(tx - (10 + k * 6) * ts, ty - k * 18 * ts + 8 * ts); g.lineTo(tx + (4 + k * 4) * ts, ty - k * 18 * ts + 10 * ts); g.closePath(); g.fill(); }
    }
    const sg = g.createLinearGradient(0, 470, 0, H); sg.addColorStop(0, '#556f8c'); sg.addColorStop(0.35, '#93aac3'); sg.addColorStop(1, '#c6d5e2');
    g.fillStyle = sg; g.beginPath(); g.moveTo(0, 492); g.bezierCurveTo(120, 462, 250, 486, 350, 474); g.bezierCurveTo(430, 464, 480, 480, W, 470); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
    g.fillStyle = 'rgba(240,246,252,0.55)'; g.beginPath(); g.ellipse(120, 520, 100, 18, -0.05, 0, TAU); g.fill(); g.beginPath(); g.ellipse(390, 532, 120, 16, 0.04, 0, TAU); g.fill();
    // падающий снег
    for (let i = 0; i < 95; i += 1) { const x = rng() * W, y = rng() * H, r = 0.7 + rng() * 2.1; g.fillStyle = 'rgba(226,238,250,' + (0.25 + rng() * 0.55) + ')'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    // иней по углам и лёгкие блики стекла
    for (const [fx, fy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      const fg = g.createRadialGradient(fx, fy, 0, fx, fy, 150); fg.addColorStop(0, 'rgba(204,224,244,0.5)'); fg.addColorStop(0.45, 'rgba(174,204,232,0.16)'); fg.addColorStop(1, 'rgba(174,204,232,0)'); g.fillStyle = fg; g.fillRect(fx - 150, fy - 150, 300, 300);
      for (let i = 0; i < 7; i += 1) { g.strokeStyle = 'rgba(216,234,250,' + (0.16 + rng() * 0.2) + ')'; g.lineWidth = 1 + rng() * 1.4; g.beginPath(); const dx = fx === 0 ? 1 : -1, dy = fy === 0 ? 1 : -1; g.moveTo(fx, fy); g.quadraticCurveTo(fx + dx * (30 + i * 9), fy + dy * (10 + i * 4), fx + dx * (58 + i * 17), fy + dy * (34 + i * 9)); g.stroke(); }
    }
    g.fillStyle = 'rgba(190,214,240,0.055)'; g.beginPath(); g.moveTo(40, 0); g.lineTo(150, 0); g.lineTo(60, H); g.lineTo(-20, H); g.closePath(); g.fill(); g.beginPath(); g.moveTo(260, 0); g.lineTo(305, 0); g.lineTo(205, H); g.lineTo(160, H); g.closePath(); g.fill();
  }, { name: 'study-window-night' });
}
function texKeys() {
  return canvasTexture(640, 400, (g, W, H) => {
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#242830'); bg.addColorStop(1, '#191c22'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(150,170,200,0.05)'; g.fillRect(0, 0, W, 4); const rows = ['QWERTYUIOPASD', 'ASDFGHJKLZXCV', 'ZXCVBNMASDFGH', '1234567890ЙЦУК', 'ФЫВАПРОЛДЖЭЯЧ'];
    for (let r = 0; r < 5; r += 1) {
      const y = 22 + r * 40; const n = r === 4 ? 6 : 12;
      if (r === 4) { // нижний ряд: модификаторы и пробел
        const xs = [[44, 66], [118, 66], [192, 250], [450, 88], [546, 52]];
        for (const [x, w] of xs) { g.save(); g.shadowColor = 'rgba(100,150,220,0.35)'; g.shadowBlur = 7; drawRoundRect(g, x, y, w, 32, 6); g.fillStyle = '#2b3038'; g.fill(); g.restore(); g.strokeStyle = 'rgba(130,150,180,0.24)'; g.lineWidth = 1; drawRoundRect(g, x + 0.5, y + 0.5, w - 1, 31, 6); g.stroke(); }
        g.fillStyle = 'rgba(160,180,205,0.5)'; g.font = '600 10px "Segoe UI", Arial'; g.textAlign = 'center'; g.fillText('alt', 77, y + 20); g.fillText('fn', 151, y + 20); g.fillText('ctrl', 494, y + 20);
      } else {
        for (let k = 0; k < n; k += 1) {
          const x = 44 + k * 46.5, w = 40 + (k === 11 ? 14 : 0); g.save(); g.shadowColor = 'rgba(100,150,220,0.32)'; g.shadowBlur = 7; drawRoundRect(g, x, y, w, 33, 6); g.fillStyle = '#2b3038'; g.fill(); g.restore();
          g.strokeStyle = 'rgba(132,152,182,0.24)'; g.lineWidth = 1; drawRoundRect(g, x + 0.5, y + 0.5, w - 1, 32, 6); g.stroke(); g.fillStyle = 'rgba(162,180,204,0.55)'; g.font = '600 11px "Segoe UI", Arial'; g.textAlign = 'center'; g.fillText(rows[r][k] || '', x + w / 2, y + 21);
        }
      }
    }
    // тачпад и ладони
    drawRoundRect(g, 232, 292, 176, 88, 12); g.fillStyle = '#20242b'; g.fill(); g.strokeStyle = 'rgba(140,160,190,0.35)'; g.lineWidth = 2; drawRoundRect(g, 233, 293, 174, 86, 11); g.stroke();
    g.fillStyle = 'rgba(160,180,205,0.3)'; g.font = '600 9px "Segoe UI", Arial'; g.textAlign = 'left'; g.fillText('PELMENBOOK', 34, 384);
    g.fillStyle = 'rgba(140,190,255,0.95)'; g.beginPath(); g.arc(604, 14, 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(140,190,255,0.18)'; g.beginPath(); g.arc(604, 14, 9, 0, TAU); g.fill();
  }, { name: 'study-laptop-keys' });
}
// Экран ноутбука: 640×400, письмо, печать и мерцающий курсор. Перерисовывается ≤ 5 раз/с.
function drawScreen(g, W, H, t) {
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0a1220'); bg.addColorStop(0.5, '#13233a'); bg.addColorStop(1, '#0b111d'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i += 1) { const x = 80 + i * 150, y = 70 + (i % 2) * 60; const rg = g.createRadialGradient(x, y, 0, x, y, 170); rg.addColorStop(0, 'rgba(86,132,198,0.17)'); rg.addColorStop(1, 'rgba(86,132,198,0)'); g.fillStyle = rg; g.fillRect(x - 170, y - 170, 340, 340); }
  g.save(); g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 22; g.shadowOffsetY = 8; drawRoundRect(g, 46, 40, W - 92, H - 80, 12); g.fillStyle = '#e6dbc2'; g.fill(); g.restore();
  const sh = g.createLinearGradient(46, 40, W - 46, H - 40); sh.addColorStop(0, 'rgba(255,250,236,0.55)'); sh.addColorStop(0.5, 'rgba(255,250,236,0)'); sh.addColorStop(1, 'rgba(100,74,46,0.20)');
  drawRoundRect(g, 46, 40, W - 92, H - 80, 12); g.fillStyle = sh; g.fill(); g.strokeStyle = 'rgba(150,118,84,0.20)'; g.lineWidth = 1;
  for (let y = 170; y <= 330; y += 32) { g.beginPath(); g.moveTo(96, y); g.lineTo(W - 72, y); g.stroke(); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#8c4c3a'; g.font = '700 30px Georgia, serif'; g.fillText('23:55', 100, 81);
  g.textAlign = 'right'; g.fillStyle = '#8a6a4c'; g.font = '600 13px "Segoe UI", Arial, sans-serif'; g.fillText('ЧЕРНОВИК  ·  31 ДЕКАБРЯ 2026', W - 76, 76); g.strokeStyle = 'rgba(140,76,58,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(98, 92); g.lineTo(W - 76, 92); g.stroke();
  g.textAlign = 'left'; g.fillStyle = '#35261d'; g.font = '700 44px Georgia, "Times New Roman", serif'; g.fillText('ПИСЬМО В 2027-Й', 100, 140); const cyc = (t + 11.5) % 21;
  const lines = [
    { text: 'Пусть новый год будет тёплым…', font: 'italic 26px Georgia, "Times New Roman", serif', x: 102, y: 194, s: 0.5, e: 1.7, c: '#3a2c23' },
    { text: 'Пусть все, кто дорог, — рядом,', font: 'italic 26px Georgia, "Times New Roman", serif', x: 102, y: 226, s: 1.9, e: 3.0, c: '#3a2c23' },
    { text: 'а дом — тёплым и полным.', font: 'italic 26px Georgia, "Times New Roman", serif', x: 102, y: 258, s: 3.2, e: 4.2, c: '#3a2c23' },
    { text: '— с любовью, я', font: 'italic 24px Georgia, "Times New Roman", serif', x: 376, y: 316, s: 4.6, e: 5.4, c: '#7d4136' },
  ];
  let cur = null;
  for (const ln of lines) {
    g.font = ln.font; g.fillStyle = ln.c; g.textAlign = 'left'; const p = clamp((cyc - ln.s) / (ln.e - ln.s), 0, 1); const txt = ln.text.slice(0, Math.round(p * ln.text.length));
    if (txt) g.fillText(txt, ln.x, ln.y); if (p > 0 && p < 1) cur = { x: ln.x + g.measureText(txt).width, y: ln.y }; if (ln === lines[lines.length - 1] && p >= 1) cur = { x: ln.x + g.measureText(ln.text).width, y: ln.y };
  }
  if (!cur) {
    if (cyc < lines[0].s) cur = { x: lines[0].x, y: lines[0].y };
    else for (let i = 1; i < lines.length; i += 1) if (cyc < lines[i].s) { cur = { x: lines[i].x, y: lines[i].y }; break; }
  }
  if (cur) {
    const blink = cyc > 5.6 ? (0.22 + 0.78 * (Math.sin(t * 5.0) > 0 ? 1 : 0)) : 1; g.globalAlpha = blink; g.fillStyle = '#8c3b2f'; g.fillRect(cur.x + 2, cur.y - 21, 2.6, 27); g.globalAlpha = 1;
  }
  g.save(); g.translate(550, 318); g.strokeStyle = 'rgba(140,74,60,0.7)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(-10, -3, -8, -11, -2, -9); g.bezierCurveTo(0, -8, 0, -6, 0, -5); g.bezierCurveTo(0, -6, 0, -8, 2, -9); g.bezierCurveTo(8, -11, 10, -3, 0, 6); g.stroke(); g.restore();
  g.textAlign = 'left'; g.fillStyle = 'rgba(120,94,66,0.8)'; g.font = '13px "Segoe UI", Arial, sans-serif'; g.fillText('черновик сохранён  ·  осталось 5 минут', 100, 342);
}
function texCork() {
  return canvasTexture(384, 384, (g, W, H) => {
    const rng = makeRng(777); g.fillStyle = '#a67c4d'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 5200; i += 1) { const x = rng() * W, y = rng() * H, r = 1 + rng() * 4.5; g.fillStyle = rng() < 0.5 ? 'rgba(214,176,120,0.28)' : 'rgba(86,56,26,0.28)'; g.beginPath(); g.ellipse(x, y, r, r * (0.5 + rng() * 0.6), rng() * PI, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(40,24,12,0.35)'; g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8); g.fillRect(0, 0, 8, H); g.fillRect(W - 8, 0, 8, H);
    for (let i = 0; i < 8; i += 1) { g.fillStyle = 'rgba(250,238,214,0.75)'; g.beginPath(); g.arc(40 + rng() * (W - 80), 40 + rng() * (H - 80), 2.5, 0, TAU); g.fill(); }
  }, { name: 'study-cork' });
}
function texNote(kind) {
  const sizes = { polaroid: [256, 300], calendar: [256, 240], scribble: [256, 200], photo: [256, 200], ticket: [256, 96] }; const [W, H] = sizes[kind] || [256, 200];
  return canvasTexture(W, H, (g) => {
    const rng = makeRng(kind.length * 97 + 5);
    if (kind === 'polaroid') {
      g.fillStyle = '#efe8d8'; g.fillRect(0, 0, W, H); g.fillStyle = '#1a2c44'; g.fillRect(18, 18, W - 36, 200); const sk = g.createLinearGradient(0, 18, 0, 218); sk.addColorStop(0, '#0d1a2e'); sk.addColorStop(1, '#43617d'); g.fillStyle = sk; g.fillRect(24, 24, W - 48, 188);
      g.fillStyle = '#e8dcc0'; g.beginPath(); g.arc(176, 74, 20, 0, TAU); g.fill(); g.fillStyle = '#132238'; g.beginPath(); g.moveTo(24, 212); g.lineTo(80, 120); g.lineTo(128, 176); g.lineTo(168, 128); g.lineTo(232, 212); g.closePath(); g.fill();
      g.fillStyle = 'rgba(214,226,238,0.8)'; g.beginPath(); g.moveTo(24, 212); g.lineTo(80, 134); g.lineTo(104, 160); g.lineTo(80, 150); g.lineTo(60, 184); g.closePath(); g.fill();
      g.fillStyle = 'rgba(214,226,238,0.75)'; g.beginPath(); g.moveTo(150, 160); g.lineTo(168, 140); g.lineTo(190, 164); g.closePath(); g.fill();
      for (let i = 0; i < 26; i += 1) { g.fillStyle = 'rgba(240,246,255,0.8)'; g.beginPath(); g.arc(24 + rng() * (W - 48), 28 + rng() * 170, 1 + rng(), 0, TAU); g.fill(); }
      g.fillStyle = '#6a5a48'; g.font = 'italic 20px Georgia, serif'; g.textAlign = 'center'; g.fillText('зима, которую помним', W / 2, 262);
    } else if (kind === 'calendar') {
      g.fillStyle = '#efe4cc'; g.fillRect(0, 0, W, H); g.fillStyle = '#7d2d2a'; g.fillRect(0, 0, W, 46); g.fillStyle = '#f0e1c2'; g.font = '600 20px "Segoe UI", Arial'; g.textAlign = 'center'; g.fillText('ДЕКАБРЬ', W / 2, 30);
      g.fillStyle = '#3a2a1f'; g.font = '700 112px Georgia, serif'; g.fillText('31', W / 2, 158); g.fillStyle = '#7d2d2a'; g.font = '600 16px "Segoe UI", Arial'; g.fillText('суббота · последний вечер года', W / 2, 196);
      g.strokeStyle = 'rgba(125,45,42,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(200, 80, 32, 0, TAU); g.stroke(); g.font = '13px Georgia, serif'; g.fillStyle = '#6a5a48'; g.fillText('до полуночи — 5 минут', W / 2, 224);
    } else if (kind === 'scribble') {
      g.fillStyle = '#e9dfc8'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(60,80,120,0.65)'; g.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) { g.beginPath(); const y = 34 + i * 25; g.moveTo(22, y); for (let x = 22; x < 150 + (i % 3) * 26; x += 12) g.quadraticCurveTo(x + 6, y - 4 - rng() * 3, x + 12, y + rng() * 3); g.stroke(); }
      g.strokeStyle = '#9a4a3a'; g.lineWidth = 2.4; g.beginPath(); g.arc(204, 118, 26, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(192, 130); g.lineTo(204, 112); g.lineTo(218, 126); g.stroke();
      g.fillStyle = '#6a5a48'; g.font = 'italic 16px Georgia, serif'; g.fillText('не забыть!', 166, 170);
    } else if (kind === 'photo') {
      g.fillStyle = '#e7dcc7'; g.fillRect(0, 0, W, H); g.fillStyle = '#7a6245'; g.fillRect(12, 12, W - 24, H - 24);
      const pg = g.createLinearGradient(0, 14, 0, H - 14); pg.addColorStop(0, '#c9b48c'); pg.addColorStop(0.55, '#8f7651'); pg.addColorStop(1, '#5a4630'); g.fillStyle = pg; g.fillRect(20, 20, W - 40, H - 40);
      g.fillStyle = '#3a2d21'; g.fillRect(160, 74, 58, 54); g.beginPath(); g.moveTo(152, 76); g.lineTo(189, 46); g.lineTo(228, 76); g.closePath(); g.fill(); g.fillStyle = '#f6d38a'; g.fillRect(174, 92, 12, 14); g.fillRect(196, 92, 10, 14);
      g.fillStyle = '#372c22'; g.beginPath(); g.moveTo(64, 160); g.lineTo(82, 92); g.lineTo(100, 160); g.closePath(); g.fill(); g.beginPath(); g.moveTo(44, 160); g.lineTo(82, 104); g.lineTo(120, 160); g.closePath(); g.fill();
      g.fillStyle = 'rgba(230,220,200,0.5)'; g.beginPath(); g.moveTo(84, 110); g.lineTo(112, 160); g.lineTo(52, 160); g.closePath(); g.fill();
      for (let i = 0; i < 22; i += 1) { g.fillStyle = 'rgba(245,238,220,0.7)'; g.beginPath(); g.arc(30 + rng() * (W - 60), 26 + rng() * 140, 1 + rng(), 0, TAU); g.fill(); }
      g.fillStyle = '#4a3a2a'; g.font = 'italic 15px Georgia, serif'; g.textAlign = 'center'; g.fillText('деревня · 1987', W / 2, 184);
    } else {
      g.fillStyle = '#dfe5cf'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(70,96,70,0.6)'; g.lineWidth = 2; g.setLineDash([8, 5]); g.strokeRect(8, 8, W - 16, H - 16); g.setLineDash([]); g.fillStyle = '#3f5a40'; g.font = '700 24px Georgia, serif'; g.fillText('КИНО', 22, 40);
      g.font = '12px "Segoe UI", Arial'; g.fillStyle = '#4d5a4a'; g.fillText('ДОМ КИНО  ·  ЗАЛ 2', 22, 62); g.fillText('31.12  ·  21:30', 22, 80); g.fillStyle = '#7d2d2a'; g.font = 'italic 18px Georgia, serif'; g.textAlign = 'right'; g.fillText('ряд 7', W - 22, 78);
    }
  }, { name: 'study-note-' + kind });
}
function texPosterSky() {
  return canvasTexture(384, 480, (g, W, H) => {
    const rng = makeRng(460); g.fillStyle = '#dac9a8'; g.fillRect(0, 0, W, H); const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b1628'); bg.addColorStop(0.6, '#1b2d47'); bg.addColorStop(1, '#273c55'); g.fillStyle = bg; g.fillRect(16, 16, W - 32, H - 32);
    for (let i = 0; i < 120; i += 1) { g.fillStyle = 'rgba(232,224,196,' + (0.2 + rng() * 0.6) + ')'; g.beginPath(); g.arc(30 + rng() * (W - 60), 30 + rng() * 300, 0.7 + rng() * 1.4, 0, TAU); g.fill(); }
    g.fillStyle = '#e9d8b2'; g.beginPath(); g.arc(288, 92, 30, 0, TAU); g.fill(); g.fillStyle = '#1b2d47'; g.beginPath(); g.arc(300, 84, 28, 0, TAU); g.fill();
    const stars = [[70, 92], [120, 156], [176, 70], [222, 190], [96, 240], [150, 292], [250, 250], [306, 186], [290, 300], [60, 310], [200, 128], [332, 252]];
    g.strokeStyle = 'rgba(218,201,168,0.55)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(stars[0][0], stars[0][1]); for (let i = 1; i < 7; i += 1) g.lineTo(stars[i][0], stars[i][1]); g.stroke();
    for (const [x, y] of stars) { g.fillStyle = '#f3e5c2'; g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fill(); g.strokeStyle = 'rgba(243,229,194,0.5)'; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.stroke(); }
    g.fillStyle = '#e9d8b2'; g.textAlign = 'center'; g.font = '600 27px Georgia, serif'; g.fillText('ЗВЁЗДНОЕ НЕБО', W / 2, 388); g.font = '13px "Segoe UI", Arial'; g.fillStyle = 'rgba(233,216,178,0.8)'; g.fillText('КАРТА ЗИМНЕГО НЕБА  ·  2027', W / 2, 414);
    g.strokeStyle = 'rgba(233,216,178,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(100, 428); g.lineTo(W - 100, 428); g.stroke(); g.strokeStyle = 'rgba(90,66,38,0.65)'; g.lineWidth = 3; g.strokeRect(8, 8, W - 16, H - 16);
  }, { name: 'study-poster-sky' });
}
function texPosterPrint() {
  return canvasTexture(256, 340, (g, W, H) => {
    const rng = makeRng(808); g.fillStyle = '#e2d6bd'; g.fillRect(0, 0, W, H); g.fillStyle = '#d3c4a4'; g.fillRect(12, 12, W - 24, 252);
    const sk = g.createLinearGradient(0, 16, 0, 240); sk.addColorStop(0, '#172a3f'); sk.addColorStop(0.65, '#3d5873'); sk.addColorStop(1, '#7f96a9'); g.fillStyle = sk; g.fillRect(20, 20, W - 40, 236);
    g.fillStyle = '#eee3c6'; g.beginPath(); g.arc(78, 72, 21, 0, TAU); g.fill(); for (let i = 0; i < 40; i += 1) { g.fillStyle = 'rgba(240,238,225,0.85)'; g.beginPath(); g.arc(20 + rng() * (W - 40), 22 + rng() * 150, 0.8 + rng() * 1.3, 0, TAU); g.fill(); }
    g.fillStyle = '#2a3c4d'; g.beginPath(); g.moveTo(20, 200); g.lineTo(80, 146); g.lineTo(128, 184); g.lineTo(180, 132); g.lineTo(236, 196); g.lineTo(236, 256); g.lineTo(20, 256); g.closePath(); g.fill();
    g.fillStyle = 'rgba(226,232,228,0.6)'; g.beginPath(); g.moveTo(20, 200); g.lineTo(80, 152); g.lineTo(102, 170); g.lineTo(80, 164); g.lineTo(56, 190); g.closePath(); g.fill(); g.beginPath(); g.moveTo(158, 154); g.lineTo(180, 140); g.lineTo(212, 178); g.closePath(); g.fill();
    g.fillStyle = '#152a3a'; g.fillRect(0, 224, W, 52); g.fillStyle = '#e9dcc0'; g.beginPath(); g.moveTo(0, 252); g.bezierCurveTo(60, 238, 120, 258, 180, 246); g.bezierCurveTo(220, 240, 240, 248, W, 242); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
    g.fillStyle = '#1c2c2d'; g.fillRect(154, 214, 34, 24); g.beginPath(); g.moveTo(148, 216); g.lineTo(171, 196); g.lineTo(194, 216); g.closePath(); g.fill(); g.fillStyle = '#ffd385'; g.fillRect(164, 222, 7, 9); g.fillRect(176, 222, 6, 9);
    g.fillStyle = '#182829'; for (const [tx, ty, ts] of [[44, 240, 0.7], [220, 244, 0.85], [90, 246, 0.5]]) { for (let k = 0; k < 3; k += 1) { g.beginPath(); g.moveTo(tx, ty - (44 + k * 14) * ts); g.lineTo(tx - (15 + k * 9) * ts, ty - k * 14 * ts + 14 * ts); g.lineTo(tx + (15 + k * 9) * ts, ty - k * 14 * ts + 14 * ts); g.closePath(); g.fill(); } }
    g.fillStyle = '#4a3b2a'; g.textAlign = 'center'; g.font = '600 18px Georgia, serif'; g.fillText('ЗИМА В ЛЕСУ', W / 2, 298); g.font = '11px "Segoe UI", Arial'; g.fillStyle = '#7a6a54'; g.fillText('фотоснимок · январь', W / 2, 318);
  }, { name: 'study-poster-print' });
}
function texPrintSmall() {
  return canvasTexture(220, 300, (g, W, H) => {
    g.fillStyle = '#e7dcc5'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(110,88,58,0.55)'; g.lineWidth = 2; g.strokeRect(8, 8, W - 16, H - 16); g.strokeStyle = '#3c5a45'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(W / 2, 168); g.lineTo(W / 2, 46); g.stroke();
    for (let i = 0; i < 9; i += 1) { const y = 62 + i * 11; const l = 48 - i * 4; g.strokeStyle = i % 2 ? '#3c5a45' : '#55705a'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, y); g.lineTo(W / 2 - l, y + 15); g.moveTo(W / 2, y); g.lineTo(W / 2 + l, y + 15); g.stroke(); }
    g.fillStyle = '#4a3a2a'; g.textAlign = 'center'; g.font = 'italic 21px Georgia, serif'; g.fillText('тишина —', W / 2, 206); g.fillText('тоже праздник', W / 2, 232); g.font = '11px "Segoe UI", Arial'; g.fillStyle = '#8a765c'; g.fillText('31 · 12 · 2026', W / 2, 268);
  }, { name: 'study-print-small' });
}
function texGlobe() {
  return canvasTexture(256, 128, (g, W, H) => {
    const rng = makeRng(404); const oc = g.createLinearGradient(0, 0, 0, H); oc.addColorStop(0, '#25435a'); oc.addColorStop(0.5, '#34586b'); oc.addColorStop(1, '#22435a'); g.fillStyle = oc; g.fillRect(0, 0, W, H); g.fillStyle = '#b9a274';
    const blobs = [[40, 48, 30, 20], [62, 70, 16, 20], [120, 42, 26, 15], [136, 62, 14, 22], [190, 50, 30, 22], [214, 82, 12, 14], [96, 92, 22, 10], [28, 92, 12, 16], [160, 100, 20, 9]];
    for (const [x, y, rw, rh] of blobs) { g.beginPath(); g.ellipse(x, y, rw, rh, rng() * 0.6 - 0.3, 0, TAU); g.fill(); g.fillStyle = 'rgba(130,120,76,0.45)'; g.beginPath(); g.ellipse(x + 4, y + 3, rw * 0.55, rh * 0.6, 0.2, 0, TAU); g.fill(); g.fillStyle = '#b9a274'; }
    g.strokeStyle = 'rgba(214,198,160,0.28)'; g.lineWidth = 1;
    for (let y = 20; y < H; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let x = 20; x < W; x += 32) { g.beginPath(); g.ellipse(x, H / 2, 10, H / 2, 0, 0, TAU); g.stroke(); }
    g.fillStyle = 'rgba(30,30,24,0.3)'; g.fillRect(0, 0, W, 10); g.fillRect(0, H - 10, W, 10);
  }, { wrap: true, name: 'study-globe' });
}
function texRadio() {
  return canvasTexture(512, 288, (g, W, H) => {
    const rng = makeRng(52); g.fillStyle = '#241c17'; g.fillRect(0, 0, W, H); g.strokeStyle = '#8a6a44'; g.lineWidth = 5; g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#3f2f21'; drawRoundRect(g, 24, 26, 268, 236, 16); g.fill(); g.save(); drawRoundRect(g, 24, 26, 268, 236, 16); g.clip(); g.fillStyle = '#a18559'; g.fillRect(24, 26, 268, 236);
    for (let x = 24; x < 300; x += 6) { g.fillStyle = (x / 6 | 0) % 2 ? 'rgba(48,32,18,0.42)' : 'rgba(236,210,160,0.22)'; g.fillRect(x, 26, 3, 236); }
    for (let y = 26; y < 270; y += 7) { g.fillStyle = 'rgba(40,26,14,0.28)'; g.fillRect(24, y, 276, 2); }
    g.fillStyle = 'rgba(20,12,8,0.4)'; g.fillRect(24, 26, 268, 20); g.restore(); g.strokeStyle = '#c9a25d'; g.lineWidth = 2; drawRoundRect(g, 24, 26, 268, 236, 16); g.stroke();
    g.fillStyle = '#d5c397'; drawRoundRect(g, 312, 40, 172, 98, 8); g.fill(); g.strokeStyle = 'rgba(60,44,26,0.8)'; g.lineWidth = 1.5; drawRoundRect(g, 318, 46, 160, 86, 6); g.stroke();
    for (let i = 0; i < 16; i += 1) { g.strokeStyle = 'rgba(54,40,24,0.75)'; g.beginPath(); g.moveTo(330 + i * 9.5, 56); g.lineTo(330 + i * 9.5, 56 + (i % 4 === 0 ? 12 : 7)); g.stroke(); }
    g.fillStyle = '#4b3a26'; g.font = '600 10px "Segoe UI", Arial'; g.textAlign = 'center'; g.fillText('ДВ', 342, 114); g.fillText('СВ', 372, 114); g.fillText('УКВ', 412, 114); g.fillText('FM', 462, 114);
    g.strokeStyle = '#a03328'; g.lineWidth = 3; g.beginPath(); g.moveTo(416, 58); g.lineTo(416, 126); g.stroke(); g.fillStyle = '#c9a25d'; g.font = '600 22px Georgia, serif'; g.textAlign = 'center'; g.fillText('ВОЛНА', 398, 176);
    g.font = '11px "Segoe UI", Arial'; g.fillStyle = 'rgba(220,200,160,0.75)'; g.fillText('радиоприёмник  ·  1979', 398, 194);
    for (let i = 0; i < 3; i += 1) { g.fillStyle = '#1a1410'; g.beginPath(); g.arc(342 + i * 58, 232, 19, 0, TAU); g.fill(); g.strokeStyle = '#c9a25d'; g.lineWidth = 3; g.beginPath(); g.arc(342 + i * 58, 232, 19, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(210,180,120,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(342 + i * 58, 232); g.lineTo(342 + i * 58 + 8, 220); g.stroke(); }
    for (let i = 0; i < 500; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,230,180,0.03)' : 'rgba(0,0,0,0.07)'; g.fillRect(rng() * W, rng() * H, rngRange(rng, 2, 7), 1); }
  }, { name: 'study-radio-front' });
}
function texWire() {
  return canvasTexture(128, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.strokeStyle = '#6c5a44'; g.lineWidth = 3.4;
    for (let i = 0; i < 5; i += 1) { const x = i * 28 + 8; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 5, H); g.stroke(); g.beginPath(); g.moveTo(0, 0); g.stroke(); }
    for (let i = 0; i < 4; i += 1) { const y = i * 34 + 12; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 4); g.stroke(); }
    g.strokeStyle = 'rgba(214,196,160,0.5)'; g.lineWidth = 1.2;
    for (let i = 0; i < 5; i += 1) { const x = i * 28 + 10; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 5, H); g.stroke(); }
  }, { wrap: true, repeat: [3, 2], name: 'study-wire' });
}
function texLabel() {
  return canvasTexture(256, 160, (g, W, H) => {
    g.fillStyle = '#dfd2b4'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(125,45,42,0.7)'; g.lineWidth = 3; g.strokeRect(8, 8, W - 16, H - 16); g.fillStyle = '#5a4733'; g.font = 'italic 24px Georgia, serif'; g.textAlign = 'center'; g.fillText('Ёлочные игрушки', W / 2, 62);
    g.font = '600 15px "Segoe UI", Arial'; g.fillStyle = '#7d2d2a'; g.fillText('ОСТОРОЖНО · СТЕКЛО', W / 2, 94); g.font = '13px "Segoe UI", Arial'; g.fillStyle = '#6a5a48'; g.fillText('2026 · в чердак', W / 2, 122);
    g.strokeStyle = 'rgba(125,45,42,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(58, 112, 24, 0, TAU); g.stroke(); g.font = '11px "Segoe UI", Arial'; g.fillStyle = '#7d2d2a'; g.fillText('ХРУП', 58, 116);
  }, { name: 'study-box-label' });
}
function texNotebook() {
  return canvasTexture(512, 320, (g, W, H) => {
    const rng = makeRng(311); g.fillStyle = '#e7dcc4'; g.fillRect(0, 0, W, H);
    const fold = g.createLinearGradient(W / 2 - 24, 0, W / 2 + 24, 0); fold.addColorStop(0, 'rgba(90,66,40,0.02)'); fold.addColorStop(0.45, 'rgba(70,50,30,0.35)'); fold.addColorStop(0.5, 'rgba(40,28,16,0.5)'); fold.addColorStop(0.55, 'rgba(70,50,30,0.3)'); fold.addColorStop(1, 'rgba(90,66,40,0.02)'); g.fillStyle = fold; g.fillRect(W / 2 - 24, 0, 48, H);
    g.strokeStyle = 'rgba(90,112,146,0.28)'; g.lineWidth = 1.2;
    for (let y = 46; y < H - 22; y += 28) { g.beginPath(); g.moveTo(24, y); g.lineTo(W / 2 - 22, y); g.moveTo(W / 2 + 22, y); g.lineTo(W - 24, y); g.stroke(); }
    g.strokeStyle = 'rgba(150,80,70,0.35)'; g.beginPath(); g.moveTo(48, 0); g.lineTo(48, H); g.moveTo(W / 2 + 34, 0); g.lineTo(W / 2 + 34, H); g.stroke(); g.fillStyle = '#3b3f55'; g.font = 'italic 15px Georgia, serif'; g.textAlign = 'left';
    g.fillText('Дорогие мои,', 54, 64); g.fillText('в этом году я желаю нам', 54, 96); g.fillText('тихих вечеров и тёплого чая,', 54, 128); g.fillText('чтобы все были рядом,', 54, 160); g.fillText('а дом — полной чашей.', 54, 192);
    g.fillStyle = '#7d4136'; g.font = 'italic 15px Georgia, serif'; g.fillText('— твоя бабушка', 54, 236); g.strokeStyle = '#4c5a68'; g.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) { g.beginPath(); g.moveTo(W / 2 + 36, 66 + i * 28); for (let x = W / 2 + 36; x < W - 40 - (i % 2) * 30; x += 14) g.quadraticCurveTo(x + 7, 66 + i * 28 - 4 - rng() * 3, x + 14, 66 + i * 28 + rng() * 3); g.stroke(); }
    g.strokeStyle = '#8a4a3a'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(W - 108, 236); g.lineTo(W - 72, 236); g.lineTo(W - 90, 208); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(W - 90, 236); g.lineTo(W - 90, 250); g.stroke();
  }, { name: 'study-notebook-spread' });
}
function texKnit() {
  return canvasTexture(128, 128, (g, W, H) => {
    const rng = makeRng(6); g.fillStyle = '#b9925a'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 9) {
      for (let x = 0; x < W; x += 9) {
        g.strokeStyle = 'rgba(255,236,190,0.34)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 7); g.lineTo(x + 4.5, y + 1); g.lineTo(x + 9, y + 7); g.stroke();
        g.strokeStyle = 'rgba(70,44,18,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 1, y + 8); g.lineTo(x + 4.5, y + 4); g.stroke();
      }
    }
    for (let i = 0; i < 260; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,240,200,0.08)' : 'rgba(40,22,8,0.10)'; g.fillRect(rng() * W, rng() * H, rngRange(rng, 2, 6), 1); }
  }, { wrap: true, repeat: [2.2, 2.2], name: 'study-knit' });
}
// ===========================================================================
// Окно: ночной вид, рама, шторы, тюль, подоконник с растением.
// ===========================================================================
function curtainPanel(w, h, folds, phase, zAmp, tieV, pinch) {
  const su = 12, sv = 18, pos = [], uv = [], idx = [];
  for (let i = 0; i <= sv; i += 1) {
    const v = i / sv; const edge = Math.max(tieV, 1 - tieV); const half = w * 0.5 * (pinch + (1 - pinch) * Math.min(1, Math.abs(v - tieV) / edge)); const tieK = 1 - 0.6 * Math.exp(-Math.pow((v - tieV) / 0.075, 2));
    for (let j = 0; j <= su; j += 1) {
      const u = j / su, s = u * 2 - 1; const x = s * half * (1 + 0.06 * Math.sin(v * 11 + phase)) + 0.012 * Math.sin(v * 9 + phase); const y = -v * h;
      const z = zAmp * tieK * Math.sin(u * TAU * folds + phase + v * 1.6) * (0.45 + 0.55 * Math.abs(s)) + 0.008 * Math.sin(v * 19 + phase); pos.push(x, y, z); uv.push(u, v);
    }
  }
  for (let i = 0; i < sv; i += 1) for (let j = 0; j < su; j += 1) { const a = i * (su + 1) + j, b = a + 1, c = a + su + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function buildWindow(ctx) {
  const g = new THREE.Group(); g.name = 'study-window'; single(G.plane(1.0, 1.10), new THREE.MeshBasicMaterial({ map: texNight(), toneMapped: false, fog: false }), 'window-night-glass', { parent: g, pos: [-5.22, 1.71, 0.209], receive: false });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xe4dccb, roughness: 0.62 });
  merged([
    { geo: G.rb(1.17, 0.075, 0.06, 0.012), pos: [-5.22, 2.2975, 0.238] },
    { geo: G.rb(1.20, 0.045, 0.15, 0.015), pos: [-5.22, 1.1375, 0.265] },
    { geo: G.rb(0.076, 1.18, 0.06, 0.012), pos: [-5.7575, 1.71, 0.238] },
    { geo: G.rb(0.076, 1.18, 0.06, 0.012), pos: [-4.6825, 1.71, 0.238] },
    { geo: G.rb(1.09, 0.058, 0.026, 0.008), pos: [-5.22, 1.082, 0.224] },
    { geo: G.rb(0.032, 1.086, 0.034, 0.006), pos: [-5.22, 1.71, 0.229] },
    { geo: G.rb(0.962, 0.032, 0.034, 0.006), pos: [-5.22, 1.80, 0.229] },
  ], frameMat, 'window-frame', { parent: g });
  // Карниз и кольца
  const brass = ctx.materials.brass;
  merged([
    { geo: G.cyl(0.014, 0.014, 1.66, 12), pos: [-5.135, 2.46, 0.362], rot: [0, 0, PI / 2] },
    { geo: G.sp(0.032, 12, 10), pos: [-5.97, 2.46, 0.362] }, { geo: G.sp(0.032, 12, 10), pos: [-4.30, 2.46, 0.362] },
    { geo: G.cyl(0.009, 0.009, 0.16, 8), pos: [-5.93, 2.44, 0.287], rot: [PI / 2, 0, 0] }, { geo: G.cyl(0.009, 0.009, 0.16, 8), pos: [-4.36, 2.44, 0.287], rot: [PI / 2, 0, 0] },
  ], brass, 'window-curtain-rod', { parent: g });
  const rings = []; for (const x of [-5.93, -5.855, -5.78, -5.705, -5.63, -4.60, -4.525, -4.45, -4.375, -4.30]) rings.push({ pos: [x, 2.46, 0.362], rot: [PI / 2, 0, 0] }); instanced(G.tor(0.024, 0.0045, 4, 10), brass, rings, { parent: g, name: 'window-curtain-rings', receive: false });
  // Плотные шторы (винная велюровая ткань) — две шторки на шарнирах у карниза.
  const velvet = ctx.materials.velvetWine.clone(); velvet.side = THREE.DoubleSide; const cL = single(curtainPanel(0.35, 2.36, 3.3, 0.4, 0.026, 0.62, 0.56), velvet, 'curtain-heavy-left', { parent: g, pos: [-5.80, 2.44, 0.356], cast: true });
  const cR = single(curtainPanel(0.36, 2.36, 3.6, 2.1, 0.026, 0.62, 0.56), velvet, 'curtain-heavy-right', { parent: g, pos: [-4.46, 2.44, 0.356], cast: true });
  // подхваты с кистями
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb58b4c, roughness: 0.55, metalness: 0.35 }); const ties = [];
  for (const cx of [-5.80, -4.46]) {
    ties.push({ geo: G.tor(0.058, 0.011, 4, 12), pos: [cx, 0.965, 0.352], rot: [PI / 2, 0, 0], scale: [1.2, 0.85, 1] });
    ties.push({ geo: G.cyl(0.005, 0.008, 0.07, 6), pos: [cx - 0.055, 0.895, 0.38] }); ties.push({ geo: G.sp(0.014, 6, 4), pos: [cx - 0.055, 0.865, 0.38], scale: [1, 1.25, 1] });
  }
  merged(ties, ropeMat, 'curtain-tiebacks', { parent: g });
  // Тюль (полупрозрачная, волнистая) по краям окна.
  const tulleMat = new THREE.MeshPhysicalMaterial({ color: 0xc8d8ea, roughness: 1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, sheen: 0.4, sheenColor: 0xffffff, sheenRoughness: 0.6 });
  const tulleL = single(curtainPanel(0.24, 1.24, 1.8, 1.1, 0.018, 0.5, 0.92), tulleMat, 'curtain-sheer-left', { parent: g, pos: [-5.64, 2.42, 0.25], receive: false });
  const tulleR = single(curtainPanel(0.24, 1.24, 2.0, 3.4, 0.018, 0.5, 0.92), tulleMat, 'curtain-sheer-right', { parent: g, pos: [-4.82, 2.42, 0.25], receive: false }); tulleL.renderOrder = 4; tulleR.renderOrder = 4;
  // Прохладное свечение окна (без источника света).
  const halo = glowSprite(0x8fb6e6, 1.75, 0.13, { pos: [-5.22, 1.72, 0.285], renderOrder: 5 }); halo.name = 'window-cold-halo'; g.add(halo);
  // Растение на подоконнике.
  const terracotta = new THREE.MeshStandardMaterial({ color: 0x9a5636, roughness: 0.82 });
  merged([{ geo: G.lat([[0, 0], [0.036, 0], [0.042, 0.008], [0.052, 0.075], [0.058, 0.085], [0.056, 0.09], [0.05, 0.088], [0.04, 0.016], [0, 0.012]], 14), pos: [-5.61, 1.16, 0.262] }], terracotta, 'sill-plant-pot', { parent: g }); const rngP = makeRng(41); const leaves = [];
  for (let i = 0; i < 14; i += 1) { const a = i * 2.399, rr = 0.028 + (i % 4) * 0.022, hh = 0.085 + (i % 5) * 0.022; leaves.push({ geo: G.sp(0.031, 7, 5), pos: [-5.61 + Math.cos(a) * rr * 1.45, 1.16 + hh, 0.30 + Math.sin(a) * rr * 0.35], rot: [0.55 + Math.sin(a) * 0.5, a, Math.cos(a) * 0.6], scale: [1, 0.32, 1.75] }); }
  for (const [dx, dy, dz] of [[-0.055, 1.075, 0.325], [-0.07, 1.02, 0.33], [-0.042, 0.99, 0.335], [-0.08, 1.10, 0.31]]) leaves.push({ geo: G.sp(0.028, 7, 5), pos: [-5.61 + dx, dy, dz], rot: [0.9, rngP() * 2, 0.4], scale: [1, 0.34, 1.7] });
  merged(leaves, new THREE.MeshStandardMaterial({ color: 0x3d5f41, roughness: 0.82 }), 'sill-plant-leaves', { parent: g }); const stems = [];
  for (let i = 0; i < 5; i += 1) { const a = i * 1.3 + 0.3; stems.push({ geo: G.tube([[-5.61, 1.225, 0.262], [-5.61 + Math.cos(a) * 0.03, 1.31 + (i % 2) * 0.04, 0.262 + Math.sin(a) * 0.018], [-5.61 + Math.cos(a) * 0.055, 1.39 + (i % 3) * 0.03, 0.262 + Math.sin(a) * 0.035]], 0.0032, 8, 4) }); }
  merged(stems, new THREE.MeshStandardMaterial({ color: 0x436246, roughness: 0.85 }), 'sill-plant-stems', { parent: g }); return { group: g, curtainL: cL, curtainR: cR, tulleL, tulleR, halo };
}
// ===========================================================================
// Письменный стол.
// ===========================================================================
function buildDesk(ctx) {
  const g = new THREE.Group(); g.name = 'study-desk'; const M = ctx.materials; const wood = woodClone(M.walnut, 2.2, 1.1); const front = woodClone(M.oakWarm, 1.2, 0.8, 0xd8c4a4); const brass = M.brass; const topY = 0.76, x0 = -5.45, x1 = -3.35, z0 = 0.385, z1 = 1.08;
  const parts = [
    { geo: G.rb(2.10, 0.052, 0.695, 0.024, 2), pos: [-4.40, 0.734, 0.7325] },
    { geo: G.rb(1.98, 0.105, 0.035, 0.012), pos: [-4.40, 0.655, 1.035] },
    { geo: G.rb(0.035, 0.105, 0.60, 0.010), pos: [-5.38, 0.655, 0.73] },
    { geo: G.rb(0.035, 0.105, 0.60, 0.010), pos: [-3.42, 0.655, 0.73] },
    { geo: G.rb(0.05, 0.62, 0.05, 0.012, 2), pos: [-5.37, 0.39, 0.44] },
    { geo: G.rb(0.05, 0.62, 0.05, 0.012, 2), pos: [-5.37, 0.39, 1.015] },
    { geo: G.rb(0.05, 0.62, 0.05, 0.012, 2), pos: [-3.43, 0.39, 0.44] },
    { geo: G.rb(0.05, 0.62, 0.05, 0.012, 2), pos: [-3.43, 0.39, 1.015] },
    { geo: G.rb(1.86, 0.04, 0.04, 0.01), pos: [-4.40, 0.11, 0.44] },
    { geo: G.rb(0.04, 0.04, 0.56, 0.01), pos: [-5.37, 0.11, 0.73] },
    { geo: G.rb(0.04, 0.04, 0.56, 0.01), pos: [-3.43, 0.11, 0.73] },
  ];
  merged(parts, wood, 'desk-wood', { parent: g, cast: true });
  // Три ящика с филёнками и латунными ручками.
  const drawerParts = [];
  for (const [cx, w] of [[-5.10, 0.50], [-4.40, 0.66], [-3.70, 0.50]]) {
    drawerParts.push({ geo: G.rb(w, 0.115, 0.024, 0.01, 1), pos: [cx, 0.65, 1.06] }); drawerParts.push({ geo: G.rb(w - 0.07, 0.075, 0.012, 0.008, 1), pos: [cx, 0.65, 1.073] });
  }
  merged(drawerParts, front, 'desk-drawers', { parent: g, cast: true }); const knobs = [];
  for (const cx of [-5.10, -4.40, -3.70]) { knobs.push({ pos: [cx, 0.65, 1.083], scale: [1, 1, 0.8] }); }
  instanced(G.sp(0.016, 8, 6), brass, knobs, { parent: g, name: 'desk-knobs', receive: false }); const ferrules = []; for (const x of [-5.37, -3.43]) for (const z of [0.44, 1.015]) ferrules.push({ geo: G.rb(0.056, 0.045, 0.056, 0.008, 1), pos: [x, 0.024, z] });
  merged(ferrules, brass, 'desk-ferrules', { parent: g });
  // Зелёный письменный прибор (кожзам) под ноутбуком.
  const pad = single(G.rb(0.98, 0.006, 0.46, 0.018, 1), new THREE.MeshStandardMaterial({ color: 0x2d4038, roughness: 0.82 }), 'desk-blotter', { parent: g, pos: [-4.10, 0.766, 0.80] }); pad.receiveShadow = true; return { group: g, topY };
}
// ===========================================================================
// Ноутбук: корпус, клавиатура, экран 640×400 и холодный свет.
// ===========================================================================
function buildLaptop(ctx) {
  const g = new THREE.Group(); g.name = 'study-laptop'; g.position.set(-4.20, 0.767, 0.655); g.rotation.y = 0.07; g.scale.setScalar(1.08); const shell = new THREE.MeshStandardMaterial({ color: 0x2b2e35, metalness: 0.62, roughness: 0.36, envMapIntensity: 1.0 });
  const silver = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.86, roughness: 0.28, envMapIntensity: 1.2 }); single(G.rb(0.365, 0.014, 0.245, 0.022, 3), shell, 'laptop-base', { parent: g, pos: [0, 0.009, 0], cast: true });
  merged([
    { geo: G.rb(0.348, 0.0045, 0.232, 0.012, 1), pos: [0, 0.0022, 0] },
    { geo: G.cyl(0.008, 0.008, 0.30, 10), pos: [0, 0.015, -0.112], rot: [0, 0, PI / 2] },
  ], silver, 'laptop-trim', { parent: g });
  const keysTex = texKeys(); const keysMat = new THREE.MeshStandardMaterial({ map: keysTex, roughness: 0.52, metalness: 0.25, emissive: 0x7fa3d4, emissiveMap: keysTex, emissiveIntensity: 0.42 });
  single(G.plane(0.33, 0.205), keysMat, 'laptop-keyboard-deck', { parent: g, pos: [0, 0.0168, -0.008], rot: [-PI / 2, 0, 0] });
  // Крышка с экраном (наклонена назад на ~14°).
  const lid = new THREE.Group(); lid.name = 'laptop-lid'; lid.position.set(0, 0.018, -0.110); lid.rotation.x = -0.24; g.add(lid); single(G.rb(0.36, 0.235, 0.009, 0.014, 3), shell, 'laptop-lid-shell', { parent: lid, pos: [0, 0.1175, 0], cast: true });
  const screenTex = canvasTexture(640, 400, (gg) => drawScreen(gg, 640, 400, 0), { name: 'study-laptop-screen' }); const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false, fog: false });
  single(G.plane(0.334, 0.209), screenMat, 'laptop-screen', { parent: lid, pos: [0, 0.118, 0.0057], receive: false });
  single(G.rb(0.338, 0.213, 0.002, 0.004, 1), new THREE.MeshStandardMaterial({ color: 0x0d0f13, roughness: 0.32, metalness: 0.3 }), 'laptop-bezel', { parent: lid, pos: [0, 0.118, 0.0044] });
  // Холодный свет от экрана (без теней) + мягкие ореолы.
  const light = new THREE.PointLight(0x9fc4ff, 3.0, 2.4, 2); light.name = 'study-screen-light'; light.position.set(-4.18, 1.30, 0.94); light.castShadow = false;
  const glowBack = glowSprite(0x93bbff, 1.05, 0.24, { pos: [-4.20, 0.95, 0.50], renderOrder: 5 }); glowBack.name = 'study-screen-halo'; const glowLow = glowSprite(0x8aaee8, 0.62, 0.10, { pos: [-4.19, 0.83, 0.74], renderOrder: 5 }); glowLow.name = 'study-screen-spill';
  return { group: g, screenTex, screenMat, keysMat, light, glowBack, glowLow };
}
// ===========================================================================
// Настольная лампа с зелёным стеклянным абажуром (выключена по умолчанию).
// ===========================================================================
function buildDeskLamp(ctx) {
  const g = new THREE.Group(); g.name = 'study-desk-lamp'; g.position.set(-3.68, 0.76, 0.535); const brass = ctx.materials.brass;
  merged([
    { geo: G.lat([[0, 0], [0.074, 0], [0.082, 0.006], [0.08, 0.016], [0.062, 0.024], [0.032, 0.03], [0.018, 0.038], [0.016, 0.06], [0, 0.062]], 16) },
    { geo: G.tube([[0, 0.06, 0], [0, 0.12, -0.01], [0, 0.22, -0.018], [0, 0.285, -0.004], [0, 0.318, 0.04], [0, 0.325, 0.085], [0, 0.312, 0.105]], 0.0115, 16, 6) },
    { geo: G.tor(0.013, 0.004, 5, 14), pos: [0, 0.10, 0], rot: [PI / 2, 0, 0] },
    { geo: G.tor(0.135, 0.008, 5, 20), pos: [0, 0.307, 0.105], rot: [PI / 2, 0, 0] },
    { geo: G.tor(0.038, 0.006, 4, 12), pos: [0, 0.478, 0.105], rot: [PI / 2, 0, 0] },
    { geo: G.sp(0.016, 10, 8), pos: [0, 0.498, 0.105] },
    { geo: G.tube([[0.014, 0.31, 0.12], [0.032, 0.268, 0.17], [0.042, 0.222, 0.187]], 0.0026, 8, 3) },
    { geo: G.sp(0.011, 8, 6), pos: [0.043, 0.212, 0.188] },
  ], brass, 'desk-lamp-brass', { parent: g, cast: true });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x201f1d, roughness: 0.5, metalness: 0.3 }); single(G.lat([[0, 0.0], [0.03, 0.0], [0.034, 0.01], [0.03, 0.015], [0, 0.015]], 10), capMat, 'desk-lamp-cap', { parent: g, pos: [0, 0.302, 0.104] });
  const shadeMat = new THREE.MeshPhysicalMaterial({ color: 0x1f4c39, roughness: 0.16, metalness: 0.0, transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5, emissive: 0xffb066, emissiveIntensity: 0.02 });
  const shade = single(G.lat([[0.128, 0], [0.136, 0.012], [0.131, 0.036], [0.106, 0.088], [0.074, 0.132], [0.048, 0.158], [0.036, 0.174], [0.030, 0.183], [0.024, 0.186]], 20), shadeMat, 'desk-lamp-shade', { parent: g, pos: [0, 0.305, 0.105], receive: false });
  shade.renderOrder = 3; const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe3b6, transparent: true, opacity: 0.14, depthWrite: false, toneMapped: false });
  const bulb = single(G.sp(0.034, 10, 7), bulbMat, 'desk-lamp-bulb', { parent: g, pos: [0, 0.378, 0.105], receive: false }); bulb.renderOrder = 2;
  const warmGlow = glowSprite(0xffc37a, 1.25, 0.0, { pos: [0.0, 0.375, 0.17], depthTest: false, renderOrder: 8 }); warmGlow.name = 'desk-lamp-warm-glow'; g.add(warmGlow);
  const coreGlow = glowSprite(0xffdca6, 0.55, 0.0, { pos: [0.0, 0.365, 0.11], renderOrder: 8 }); coreGlow.name = 'desk-lamp-core'; g.add(coreGlow);
  const light = new THREE.PointLight(0xffb066, 0, 3.5, 2); light.name = 'study-desk-lamp-light'; light.position.set(-3.66, 1.56, 0.63); light.castShadow = false; return { group: g, light, shadeMat, bulbMat, warmGlow, coreGlow, baseIntensity: 6.2 };
}
// ===========================================================================
// Деревянный стул, отодвинутый от стола, со свитером на спинке.
// ===========================================================================
function buildChair(ctx) {
  const g = new THREE.Group(); g.name = 'study-chair'; g.position.set(-3.62, 0, 1.63); g.rotation.y = PI + 0.22; const wood = woodClone(ctx.materials.walnut, 1.1, 1.1, 0xbfa486);
  const parts = [
    { geo: G.rb(0.43, 0.046, 0.43, 0.03, 1), pos: [0, 0.455, 0] },
    { geo: G.rb(0.048, 0.45, 0.048, 0.012, 1), pos: [-0.185, 0.225, 0.175], rot: [0, 0, 0.035] },
    { geo: G.rb(0.048, 0.45, 0.048, 0.012, 1), pos: [0.185, 0.225, 0.175], rot: [0, 0, -0.035] },
    { geo: G.rb(0.05, 0.93, 0.05, 0.012, 1), pos: [-0.175, 0.465, -0.20], rot: [-0.08, 0, 0] },
    { geo: G.rb(0.05, 0.93, 0.05, 0.012, 1), pos: [0.175, 0.465, -0.20], rot: [-0.08, 0, 0] },
    { geo: G.rb(0.445, 0.085, 0.048, 0.024, 1), pos: [0, 0.905, -0.244], rot: [-0.08, 0, 0] },
    { geo: G.rb(0.052, 0.30, 0.022, 0.008, 1), pos: [-0.108, 0.72, -0.219], rot: [-0.08, 0, 0] },
    { geo: G.rb(0.052, 0.30, 0.022, 0.008, 1), pos: [0, 0.72, -0.219], rot: [-0.08, 0, 0] },
    { geo: G.rb(0.052, 0.30, 0.022, 0.008, 1), pos: [0.108, 0.72, -0.219], rot: [-0.08, 0, 0] },
    { geo: G.rb(0.36, 0.026, 0.026, 0.008, 1), pos: [0, 0.17, 0.172] },
    { geo: G.rb(0.34, 0.026, 0.026, 0.008, 1), pos: [0, 0.19, -0.19] },
    { geo: G.rb(0.026, 0.026, 0.34, 0.008, 1), pos: [-0.182, 0.13, 0] },
    { geo: G.rb(0.026, 0.026, 0.34, 0.008, 1), pos: [0.182, 0.13, 0] },
  ];
  merged(parts, wood, 'chair-wood', { parent: g, cast: true }); single(G.rb(0.37, 0.034, 0.35, 0.036, 2), new THREE.MeshStandardMaterial({ color: 0x364f41, roughness: 0.96 }), 'chair-seat-pad', { parent: g, pos: [0, 0.496, 0.02], cast: true });
  // Свитер, перекинутый через спинку (вязка, рукава свисают).
  function ribbonGeo(ctrl, width, side, waveVec, wave, sv = 18, su = 6) {
    const curve = new THREE.CatmullRomCurve3(ctrl.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5); const pos = [], uv = [], idx = [];
    for (let i = 0; i <= sv; i += 1) {
      const v = i / sv, p = curve.getPointAt(v);
      for (let j = 0; j <= su; j += 1) {
        const u = j / su, w = (u - 0.5) * width, rip = wave * (0.3 + 0.7 * v) * Math.sin(u * TAU * 1.4 + v * 6.5); pos.push(p.x + side[0] * w + waveVec[0] * rip, p.y + side[1] * w + waveVec[1] * rip, p.z + side[2] * w + waveVec[2] * rip); uv.push(u, v);
      }
    }
    for (let i = 0; i < sv; i += 1) for (let j = 0; j < su; j += 1) { const a = i * (su + 1) + j, b = a + 1, c = a + su + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(idx); gg.computeVertexNormals(); return gg.index ? gg.toNonIndexed() : gg;
  }
  const knit = new THREE.MeshStandardMaterial({ map: texKnit(), roughness: 1, side: THREE.DoubleSide });
  const swBody = ribbonGeo([[0, 0.965, -0.165], [0, 0.98, -0.205], [0, 0.986, -0.255], [0, 0.962, -0.30], [0, 0.91, -0.334], [0, 0.82, -0.34], [0, 0.70, -0.336], [0, 0.60, -0.33], [0, 0.55, -0.336]], 0.34, [1, 0, 0], [0, 0, 1], 0.014);
  const swL = ribbonGeo([[-0.205, 0.95, -0.30], [-0.22, 0.88, -0.325], [-0.225, 0.78, -0.34], [-0.215, 0.67, -0.35], [-0.20, 0.58, -0.345], [-0.19, 0.535, -0.34]], 0.085, [1, 0, 0], [0, 0, 1], 0.010, 14, 4);
  const swR = ribbonGeo([[0.205, 0.95, -0.30], [0.22, 0.88, -0.325], [0.228, 0.79, -0.34], [0.22, 0.68, -0.35], [0.205, 0.60, -0.345], [0.195, 0.555, -0.34]], 0.085, [1, 0, 0], [0, 0, 1], 0.010, 14, 4);
  const swGeo = mergeGeometriesSafe([swBody, swL, swR]); if (swGeo) single(swGeo, knit, 'chair-sweater', { parent: g, cast: true });
  else { single(swBody, knit, 'chair-sweater-body', { parent: g, cast: true }); single(swL, knit, 'chair-sweater-l', { parent: g }); single(swR, knit, 'chair-sweater-r', { parent: g }); }
  return { group: g };
}
// ===========================================================================
// Книжный шкаф у левой стены: книги (instanced), радио, глобус, коробка, чемодан.
// ===========================================================================
function buildBookcase(ctx) {
  const g = new THREE.Group(); g.name = 'study-bookcase'; g.position.set(-5.815, 0, 1.94); const M = ctx.materials, brass = M.brass; const carcass = woodClone(M.walnut, 1.3, 1.6, 0xcbb59c);
  merged([
    { geo: G.rb(0.34, 1.79, 0.03, 0.012), pos: [0, 0.98, -0.726] },
    { geo: G.rb(0.34, 1.79, 0.03, 0.012), pos: [0, 0.98, 0.726] },
    { geo: G.rb(0.35, 0.04, 1.49, 0.012), pos: [0, 1.855, 0] },
    { geo: G.rb(0.35, 0.055, 1.56, 0.016), pos: [0.0, 1.895, 0] },
    { geo: G.rb(0.35, 0.085, 1.52, 0.01), pos: [0, 0.0425, 0] },
    { geo: G.rb(0.012, 1.76, 1.45, 0.002), pos: [-0.165, 0.96, 0] },
    { geo: G.rb(0.325, 0.028, 1.44, 0.008), pos: [0.008, 0.506, 0] },
    { geo: G.rb(0.325, 0.028, 1.44, 0.008), pos: [0.008, 0.936, 0] },
    { geo: G.rb(0.325, 0.028, 1.44, 0.008), pos: [0.008, 1.366, 0] },
  ], carcass, 'bookcase-carcass', { parent: g, cast: true });
  // --- книги: один InstancedMesh на все + золотые тиснения отдельным InstancedMesh ---
  const rngB = makeRng(808); const palette = [0x7a3b33, 0x2f4a3c, 0x2c3d55, 0x8a6a3a, 0xcab896, 0x53382a, 0x3d5a58, 0x6d2f2a, 0x272b31, 0x9a7a48, 0x42516b, 0x704a3a, 0x3e4b3e]; const bookItems = [], bandItems = [];
  const fillBooks = (shelfY, z0, z1, count, hMin, hMax) => {
    const slot = (z1 - z0) / count;
    for (let i = 0; i < count; i += 1) {
      const th = slot * rngRange(rngB, 0.66, 0.9), h = rngRange(rngB, hMin, hMax), dep = rngRange(rngB, 0.13, 0.19); const zc = z0 + (i + 0.5) * slot + rngRange(rngB, -0.003, 0.003), x = 0.138 - dep / 2;
      bookItems.push({ pos: [x, shelfY + h / 2, zc], scale: [dep, h, th], color: palette[Math.floor(rngB() * palette.length)] });
      if (rngB() < 0.52) {
        const col = rngB() < 0.5 ? 0xc9a35c : 0xd9caa8; bandItems.push({ pos: [x + dep / 2 + 0.001, shelfY + h * rngRange(rngB, 0.72, 0.86), zc], scale: [0.004, 0.011, th * 0.92], color: col });
        if (rngB() < 0.45) bandItems.push({ pos: [x + dep / 2 + 0.001, shelfY + h * rngRange(rngB, 0.18, 0.32), zc], scale: [0.004, 0.011, th * 0.92], color: col });
      }
    }
  };
  const flatStack = (shelfY, zc, count, width, depth) => {
    let y = shelfY;
    for (let k = 0; k < count; k += 1) {
      const th = rngRange(rngB, 0.024, 0.04);
      bookItems.push({ pos: [0.04 + rngRange(rngB, -0.008, 0.01), y + th / 2, zc + rngRange(rngB, -0.01, 0.01)], rot: [0, rngRange(rngB, -0.22, 0.22), 0], scale: [depth, th, width * rngRange(rngB, 0.85, 1)], color: palette[Math.floor(rngB() * palette.length)] }); y += th;
    }
  };
  fillBooks(0.085, -0.69, -0.21, 11, 0.24, 0.36); fillBooks(0.52, -0.69, -0.17, 13, 0.20, 0.31); flatStack(0.52, 0.04, 3, 0.24, 0.17); fillBooks(0.95, -0.22, 0.67, 13, 0.22, 0.32);
  fillBooks(1.38, -0.03, 0.68, 10, 0.24, 0.35); const bookMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }); instanced(new THREE.BoxGeometry(1, 1, 1), bookMat, bookItems, { parent: g, name: 'bookcase-books' });
  instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.55, roughness: 0.38 }), bandItems, { parent: g, name: 'bookcase-book-bands', receive: false });
  // --- архивная коробка в нижнем отделении ---
  const card = new THREE.MeshStandardMaterial({ color: 0xb08a5c, roughness: 0.94 }); single(G.rb(0.26, 0.29, 0.45, 0.012, 1), card, 'bookcase-archive-box', { parent: g, pos: [0.02, 0.23, 0.36], cast: true });
  single(G.rb(0.264, 0.006, 0.07, 0.002, 1), new THREE.MeshStandardMaterial({ color: 0xc8a878, roughness: 0.85 }), 'bookcase-box-tape', { parent: g, pos: [0.02, 0.378, 0.36] });
  single(G.plane(0.17, 0.105), new THREE.MeshStandardMaterial({ map: texLabel(), roughness: 0.9 }), 'bookcase-box-label', { parent: g, pos: [0.153, 0.25, 0.36], rot: [0, PI / 2, 0] });
  // --- старый радиоприёмник ---
  const radio = new THREE.Group(); radio.name = 'bookcase-radio'; radio.position.set(0.05, 0.95, -0.47); g.add(radio);
  single(G.rb(0.23, 0.21, 0.36, 0.02, 2), woodClone(M.darkWood, 0.8, 0.8, 0xc7ab8c), 'radio-body', { parent: radio, pos: [0, 0.105, 0], cast: true }); const radioTex = texRadio();
  single(G.plane(0.34, 0.19), new THREE.MeshStandardMaterial({ map: radioTex, roughness: 0.42, metalness: 0.12, emissive: 0x5a4a30, emissiveMap: radioTex, emissiveIntensity: 0.16 }), 'radio-front', { parent: radio, pos: [0.1175, 0.105, 0], rot: [0, PI / 2, 0] });
  merged([{ geo: G.tube([[0, 0.20, -0.12], [0, 0.24, -0.10], [0, 0.255, 0], [0, 0.24, 0.10], [0, 0.20, 0.12]], 0.007, 14, 5) }, { geo: G.sp(0.011, 8, 6), pos: [0, 0.20, -0.125] }, { geo: G.sp(0.011, 8, 6), pos: [0, 0.20, 0.125] }], new THREE.MeshStandardMaterial({ color: 0x3d2c1e, roughness: 0.8 }), 'radio-handle', { parent: radio });
  // --- глобус ---
  const glob = new THREE.Group(); glob.name = 'bookcase-globe'; glob.position.set(0.03, 1.395, -0.35); g.add(glob);
  single(G.sp(0.125, 18, 12), new THREE.MeshStandardMaterial({ map: texGlobe(), roughness: 0.5, metalness: 0.05, emissive: 0x0c1118, emissiveIntensity: 0.25 }), 'globe-sphere', { parent: glob, pos: [0, 0.205, 0], rot: [0, 0.7, 0.36], cast: true });
  merged([
    { geo: G.lat([[0, 0], [0.07, 0], [0.076, 0.008], [0.06, 0.02], [0.022, 0.028], [0.013, 0.065], [0.02, 0.075], [0, 0.078]], 12) },
    { geo: G.tor(0.142, 0.006, 5, 18, PI * 1.15), pos: [0, 0.205, 0], rot: [0, 0.7, -PI * 0.08] },
  ], brass, 'globe-stand', { parent: glob });
  // --- рамка с фотографией ---
  const ph = new THREE.Group(); ph.name = 'bookcase-photo'; ph.position.set(0.045, 0.60, 0.45); ph.rotation.y = PI / 2; g.add(ph); single(G.rb(0.175, 0.16, 0.014, 0.006, 2), woodClone(M.walnut, 0.5, 0.5, 0xd6be9c), 'photo-frame', { parent: ph, cast: true });
  single(G.plane(0.148, 0.115), new THREE.MeshStandardMaterial({ map: texNote('photo'), roughness: 0.82 }), 'photo-print', { parent: ph, pos: [0, 0, 0.0085] });
  // --- старый чемодан на шкафу ---
  const leather = new THREE.MeshStandardMaterial({ color: 0x6a4127, roughness: 0.68 }); const strap = new THREE.MeshStandardMaterial({ color: 0x3b2a1d, roughness: 0.8 }); single(G.rb(0.28, 0.15, 0.50, 0.035, 2), leather, 'suitcase-body', { parent: g, pos: [0, 1.997, 0.12], cast: true });
  merged([
    { geo: G.rb(0.286, 0.155, 0.03, 0.01, 1), pos: [0, 1.997, 0.25] },
    { geo: G.rb(0.286, 0.155, 0.03, 0.01, 1), pos: [0, 1.997, -0.01] },
    { geo: G.tube([[-0.02, 2.07, 0.06], [-0.02, 2.10, 0.045], [-0.02, 2.115, 0.12], [-0.02, 2.10, 0.195], [-0.02, 2.07, 0.18]], 0.009, 14, 5) },
  ], strap, 'suitcase-straps', { parent: g });
  merged([
    { geo: G.rb(0.012, 0.04, 0.03, 0.004, 1), pos: [0.143, 1.982, 0.21] },
    { geo: G.rb(0.012, 0.04, 0.03, 0.004, 1), pos: [0.143, 1.982, 0.03] },
    { geo: G.rb(0.014, 0.06, 0.024, 0.004, 1), pos: [-0.02, 2.075, 0.06] },
    { geo: G.rb(0.014, 0.06, 0.024, 0.004, 1), pos: [-0.02, 2.075, 0.18] },
  ], brass, 'suitcase-brass', { parent: g });
  return { group: g };
}
// ===========================================================================
// Акустическая гитара, прислонённая к левой стене у окна.
// ===========================================================================
function buildGuitar(ctx) {
  const rig = new THREE.Group(); rig.name = 'study-guitar-rig'; rig.position.set(-5.50, 0.02, 0.95); rig.rotation.z = 0.42; const g = new THREE.Group(); g.name = 'study-guitar'; g.rotation.y = PI / 2; rig.add(g); const shape = new THREE.Shape(); shape.moveTo(0, 0.0);
  shape.bezierCurveTo(0.12, 0.0, 0.185, 0.05, 0.19, 0.145); shape.bezierCurveTo(0.195, 0.235, 0.15, 0.285, 0.14, 0.315); shape.bezierCurveTo(0.135, 0.35, 0.16, 0.375, 0.165, 0.415);
  shape.bezierCurveTo(0.17, 0.465, 0.12, 0.495, 0.07, 0.505); shape.lineTo(-0.07, 0.505); shape.bezierCurveTo(-0.12, 0.495, -0.17, 0.465, -0.165, 0.415);
  shape.bezierCurveTo(-0.16, 0.375, -0.135, 0.35, -0.14, 0.315); shape.bezierCurveTo(-0.15, 0.285, -0.195, 0.235, -0.19, 0.145); shape.bezierCurveTo(-0.185, 0.05, -0.12, 0.0, 0, 0.0); shape.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, steps: 1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 6 }); bodyGeo.translate(0, 0.02, -0.04);
  const mahogany = new THREE.MeshPhysicalMaterial({ color: 0x63351f, roughness: 0.34, metalness: 0.05, clearcoat: 0.65, clearcoatRoughness: 0.2, envMapIntensity: 1.15 });
  merged([
    { geo: bodyGeo },
    { geo: G.rb(0.055, 0.47, 0.035, 0.008, 1), pos: [0, 0.715, 0.028] },
    { geo: G.rb(0.08, 0.17, 0.028, 0.012, 1), pos: [0, 1.0, 0.022], rot: [-0.24, 0, 0] },
  ], mahogany, 'guitar-body-neck', { parent: g, cast: true });
  const sb = new THREE.ShapeGeometry(shape, 12); sb.translate(0, -0.2525, 0); sb.scale(0.94, 0.94, 1); sb.translate(0, 0.2525 + 0.02, 0);
  single(sb, new THREE.MeshStandardMaterial({ color: 0xd2a86b, roughness: 0.5, metalness: 0.02, side: THREE.DoubleSide }), 'guitar-soundboard', { parent: g, pos: [0, 0, 0.0542] }); const darkRose = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.42 });
  merged([
    { geo: G.rb(0.06, 0.47, 0.008, 0.003, 1), pos: [0, 0.715, 0.051] },
    { geo: G.circ(0.042, 22), pos: [0, 0.32, 0.0562] },
    { geo: G.rb(0.10, 0.026, 0.012, 0.005, 1), pos: [0, 0.17, 0.060] },
    { geo: G.sp(0.06, 12, 8), pos: [0.085, 0.27, 0.0555], rot: [0, 0, -0.55], scale: [0.7, 1.5, 0.06] },
  ], darkRose, 'guitar-dark-rosewood', { parent: g });
  const pale = new THREE.MeshStandardMaterial({ color: 0xdcc9a2, roughness: 0.5 }); const frets = []; for (let i = 0; i < 8; i += 1) frets.push({ geo: new THREE.BoxGeometry(0.058, 0.0026, 0.0026), pos: [0, 0.535 + i * 0.052, 0.056] });
  merged([
    { geo: G.tor(0.051, 0.0032, 5, 20), pos: [0, 0.32, 0.0572] },
    { geo: G.rb(0.056, 0.007, 0.006, 0.002, 1), pos: [0, 0.948, 0.052] },
    { geo: G.rb(0.088, 0.004, 0.004, 0.001, 1), pos: [0, 0.185, 0.067] },
    ...frets,
  ], pale, 'guitar-trim-frets', { parent: g });
  const strings = []; for (let i = 0; i < 6; i += 1) strings.push({ geo: G.cyl(0.0012, 0.0012, 0.765, 5), pos: [-0.0275 + i * 0.011, 0.566, 0.0585], rot: [0.023, 0, 0] });
  merged(strings, new THREE.MeshStandardMaterial({ color: 0xd8d2c0, metalness: 0.8, roughness: 0.28, emissive: 0x2a261c, emissiveIntensity: 0.5 }), 'guitar-strings', { parent: g }); const tuners = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i += 1) tuners.push({ geo: G.cyl(0.010, 0.012, 0.024, 8), pos: [sx * 0.055, 0.955 + i * 0.04, 0.03], rot: [0, 0, PI / 2] }); merged(tuners, ctx.materials.brass, 'guitar-tuners', { parent: g }); return { group: rig };
}
// ===========================================================================
// Стена: пробковая доска с заметками, постеры, выключенная гирлянда.
// ===========================================================================
function buildWallDecor(ctx) {
  const g = new THREE.Group(); g.name = 'study-wall-decor'; const bcx = -4.23, bcy = 1.93, bz = 0.214; single(G.plane(0.78, 0.74), new THREE.MeshStandardMaterial({ map: texCork(), roughness: 0.95 }), 'cork-board', { parent: g, pos: [bcx, bcy, bz] });
  merged([
    { geo: G.rb(0.85, 0.036, 0.032, 0.008), pos: [bcx, bcy + 0.388, bz + 0.005] },
    { geo: G.rb(0.85, 0.036, 0.032, 0.008), pos: [bcx, bcy - 0.388, bz + 0.005] },
    { geo: G.rb(0.036, 0.81, 0.032, 0.008), pos: [bcx - 0.407, bcy, bz + 0.005] },
    { geo: G.rb(0.036, 0.81, 0.032, 0.008), pos: [bcx + 0.407, bcy, bz + 0.005] },
  ], woodClone(ctx.materials.walnut, 0.7, 0.7, 0xd2b795), 'cork-frame', { parent: g, cast: true });
  const notes = [['polaroid', 0.265, 0.155, 0.15, 0.176, 0.06], ['calendar', 0.075, 0.16, 0.145, 0.136, -0.05], ['scribble', 0.055, -0.10, 0.155, 0.121, 0.035], ['photo', 0.245, -0.075, 0.155, 0.121, -0.06], ['ticket', 0.15, -0.27, 0.13, 0.049, 0.05]]; const pins = [];
  notes.forEach(([kind, dx, dy, w, h, rot], i) => {
    single(G.plane(w, h), new THREE.MeshStandardMaterial({ map: texNote(kind), roughness: 0.9 }), 'cork-note-' + kind, { parent: g, pos: [bcx + dx, bcy + dy, 0.2265 + i * 0.0012], rot: [0, 0, rot] });
    pins.push({ pos: [bcx + dx - Math.sin(rot) * h * 0.36, bcy + dy + Math.cos(rot) * h * 0.36, 0.237 + i * 0.0012], color: [0xb88745, 0xa23a30, 0x4a6a50, 0xb88745, 0xa23a30][i] });
  });
  instanced(G.sp(0.0065, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.6 }), pins, { parent: g, name: 'cork-pins', receive: false });
  // Постеры и маленькая открытка
  single(G.plane(0.46, 0.58), new THREE.MeshStandardMaterial({ map: texPosterSky(), roughness: 0.86 }), 'poster-star-sky', { parent: g, pos: [-5.988, 2.245, 2.02], rot: [0, PI / 2, 0] });
  single(G.plane(0.22, 0.30), new THREE.MeshStandardMaterial({ map: texPrintSmall(), roughness: 0.9 }), 'print-quiet', { parent: g, pos: [-5.988, 2.20, 2.46], rot: [0, PI / 2, 0] });
  single(G.plane(0.30, 0.40), new THREE.MeshStandardMaterial({ map: texPosterPrint(), roughness: 0.86 }), 'poster-winter-forest', { parent: g, pos: [-3.59, 2.06, 0.212], rot: [0, 0, 0] });
  // Гирлянда-огоньки: выключена, тусклые стёклышки.
  const pts = [[-5.92, 2.63], [-5.6, 2.52], [-5.25, 2.50], [-4.95, 2.60], [-4.6, 2.64], [-4.25, 2.52], [-3.9, 2.50], [-3.55, 2.60], [-3.3, 2.63]]; const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], 0.226)));
  single(new THREE.TubeGeometry(curve, 30, 0.0032, 4, false), new THREE.MeshStandardMaterial({ color: 0x1d1c1a, roughness: 0.8 }), 'string-lights-wire', { parent: g }); const bulbGeo = G.sp(0.013, 7, 5); bulbGeo.scale(1, 1.25, 1); const bulbs = [];
  for (let i = 1; i <= 13; i += 1) { const p = curve.getPointAt(i / 14); bulbs.push({ pos: [p.x, p.y - 0.014, 0.232], color: i % 2 ? 0x4a4f58 : 0x565c66 }); }
  instanced(bulbGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.25, transparent: true, opacity: 0.88 }), bulbs, { parent: g, name: 'string-lights-bulbs-off', receive: false }); return { group: g };
}
// ===========================================================================
// Пол: коврик с бахромой, корзина для бумаг, коробка, тапочки.
// ===========================================================================
function buildFloorProps(ctx) {
  const g = new THREE.Group(); g.name = 'study-floor-props'; const M = ctx.materials; single(G.plane(2.2, 1.5), M.rugStudy, 'study-rug', { parent: g, pos: [-4.47, 0.0128, 1.89], rot: [-PI / 2, 0, 0] }); const rngF = makeRng(5), fringe = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 18; i += 1) fringe.push({ pos: [-4.47 + sx * 1.115, 0.0128, 1.18 + i * 0.083], rot: [0, 0, rngRange(rngF, -0.2, 0.2)], scale: [1, 1, rngRange(rngF, 0.7, 1.15)] });
  instanced(new THREE.BoxGeometry(0.07, 0.0025, 0.009), M.linen, fringe, { parent: g, name: 'study-rug-fringe', receive: true });
  // корзина для бумаг (сетка-плетёнка)
  const wb = new THREE.Group(); wb.name = 'study-wastebasket'; wb.position.set(-3.18, 0, 1.22); g.add(wb);
  merged([
    { geo: G.cyl(0.112, 0.085, 0.27, 24, true), pos: [0, 0.135, 0] },
    { geo: G.circ(0.085, 20), pos: [0, 0.012, 0], rot: [-PI / 2, 0, 0] },
    { geo: G.tor(0.112, 0.005, 6, 24), pos: [0, 0.27, 0], rot: [PI / 2, 0, 0] },
  ], new THREE.MeshStandardMaterial({ map: texWire(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.35, color: 0xbcae96 }), 'wastebasket-wire', { parent: wb });
  merged([
    { geo: new THREE.IcosahedronGeometry(0.05, 1), pos: [-0.018, 0.20, 0.012], rot: [0.4, 0.3, 0.5], scale: [1, 0.9, 1] },
    { geo: new THREE.IcosahedronGeometry(0.045, 1), pos: [0.036, 0.11, -0.028], rot: [0.9, 0.1, 0.2], scale: [1, 0.8, 1] },
  ], new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.95, flatShading: true }), 'wastebasket-paper', { parent: wb });
  // картонная коробка у правой стены (за дверным проёмом)
  const box = new THREE.Group(); box.name = 'study-cardboard-box'; box.position.set(-2.88, 0, 2.87); box.rotation.y = 0.10; g.add(box);
  merged([
    { geo: G.rb(0.46, 0.32, 0.38, 0.012, 2), pos: [0, 0.16, 0] },
    { geo: G.rb(0.21, 0.012, 0.38, 0.006, 1), pos: [-0.27, 0.355, -0.045], rot: [0, 0, 0.44] },
    { geo: G.rb(0.21, 0.012, 0.38, 0.006, 1), pos: [0.27, 0.355, -0.045], rot: [0, 0, -0.44] },
    { geo: G.rb(0.46, 0.012, 0.17, 0.006, 1), pos: [0, 0.345, 0.21], rot: [-0.66, 0, 0] },
  ], new THREE.MeshStandardMaterial({ color: 0xb08a5c, roughness: 0.94 }), 'cardboard-box-body', { parent: box, cast: true });
  single(G.rb(0.10, 0.005, 0.385, 0.002, 1), new THREE.MeshStandardMaterial({ color: 0xc8a878, roughness: 0.86 }), 'cardboard-box-tape', { parent: box, pos: [0, 0.323, 0] });
  single(G.plane(0.23, 0.144), new THREE.MeshStandardMaterial({ map: texLabel(), roughness: 0.9 }), 'cardboard-box-label', { parent: box, pos: [0, 0.19, 0.1925] });
  single(G.tube([[0.06, 0.33, 0.02], [0.13, 0.40, 0.13], [0.245, 0.38, 0.24], [0.30, 0.21, 0.31], [0.345, 0.03, 0.28], [0.25, 0.014, 0.33], [0.15, 0.014, 0.355]], 0.011, 28, 4), new THREE.MeshStandardMaterial({ color: 0xd8b05c, metalness: 0.82, roughness: 0.3, emissive: 0x3a2808, emissiveIntensity: 0.45 }), 'box-tinsel', { parent: box });
  // тапочки на коврике
  const felt = new THREE.MeshStandardMaterial({ color: 0x4f6672, roughness: 0.98 }); const trim = new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.95 }); const felts = [], trims = [];
  for (const s of [{ x: -4.08, z: 2.00, yaw: 2.42 }, { x: -3.88, z: 2.07, yaw: 2.62 }]) {
    const off = (lx, lz) => [s.x + lx * Math.cos(s.yaw) + lz * Math.sin(s.yaw), 0, s.z - lx * Math.sin(s.yaw) + lz * Math.cos(s.yaw)];
    const p0 = off(0, 0), p1 = off(0, -0.028), p2 = off(0, 0.072), p3 = off(0, 0.048); felts.push({ geo: G.rb(0.10, 0.032, 0.235, 0.04, 1), pos: [p0[0], 0.036, p0[2]], rot: [0, s.yaw, 0] });
    felts.push({ geo: G.sp(0.064, 12, 8), pos: [p1[0], 0.066, p1[2]], rot: [0, s.yaw, 0], scale: [0.82, 0.62, 1.45] }); felts.push({ geo: G.sp(0.055, 12, 8), pos: [p2[0], 0.054, p2[2]], rot: [0, s.yaw, 0], scale: [0.92, 0.64, 0.92] });
    trims.push({ geo: G.rb(0.104, 0.016, 0.03, 0.008, 1), pos: [p3[0], 0.077, p3[2]], rot: [0.1, s.yaw, 0] });
  }
  merged(felts, felt, 'study-slippers-felt', { parent: g }); merged(trims, trim, 'study-slippers-trim', { parent: g }); blobShadow(0.56, 0.5, 0.26, { x: -4.0, y: 0.015, z: 2.08, parent: g }); return { group: g };
}
// ===========================================================================
// Мелочи на столе: тетрадь с ручкой, наушники, зарядка, стикеры, книги, кактус, кружка.
// ===========================================================================
function buildDeskItems(ctx) {
  const g = new THREE.Group(); g.name = 'study-desk-items'; const M = ctx.materials;
  // --- раскрытая тетрадь с ручкой ---
  const nb = new THREE.Group(); nb.name = 'study-notebook'; nb.position.set(-4.95, 0.76, 0.87); nb.rotation.y = 0.12; g.add(nb);
  single(G.rb(0.40, 0.014, 0.29, 0.01, 2), new THREE.MeshStandardMaterial({ color: 0x483020, roughness: 0.62 }), 'notebook-cover', { parent: nb, pos: [0, 0.007, 0], cast: true });
  single(G.plane(0.38, 0.27), new THREE.MeshStandardMaterial({ map: texNotebook(), roughness: 0.92 }), 'notebook-pages', { parent: nb, pos: [0, 0.0168, 0], rot: [-PI / 2, 0, 0] });
  single(G.cyl(0.0045, 0.0045, 0.125, 8), new THREE.MeshStandardMaterial({ color: 0x2c4a45, metalness: 0.4, roughness: 0.28 }), 'pen-body', { parent: nb, pos: [0.08, 0.0225, 0.055], rot: [0, 0.35, PI / 2], cast: true });
  merged([
    { geo: G.cyl(0.0008, 0.0045, 0.022, 8), pos: [0.152, 0.0225, 0.029], rot: [0, 0.35, PI / 2] },
    { geo: G.cyl(0.0053, 0.0053, 0.018, 8), pos: [0.098, 0.0225, 0.062], rot: [0, 0.35, PI / 2] },
    { geo: G.rb(0.042, 0.003, 0.006, 0.001, 1), pos: [0.112, 0.028, 0.058], rot: [0, 0.35, 0] },
  ], M.brass, 'pen-brass', { parent: nb });
  // --- наушники на столе ---
  const hp = new THREE.Group(); hp.name = 'study-headphones'; hp.position.set(-3.93, 0.7695, 0.925); hp.rotation.y = 0.35; g.add(hp);
  merged([
    { geo: G.tube([[-0.088, 0.035, 0], [-0.086, 0.075, 0.022], [-0.06, 0.115, 0.038], [0, 0.132, 0.045], [0.06, 0.115, 0.038], [0.086, 0.075, 0.022], [0.088, 0.035, 0]], 0.011, 16, 5) },
    { geo: G.rb(0.013, 0.05, 0.03, 0.005, 1), pos: [-0.094, 0.052, 0] },
    { geo: G.rb(0.013, 0.05, 0.03, 0.005, 1), pos: [0.094, 0.052, 0] },
    { geo: G.cyl(0.05, 0.05, 0.03, 14), pos: [-0.101, 0.05, 0], rot: [0, 0, PI / 2] },
    { geo: G.cyl(0.05, 0.05, 0.03, 14), pos: [0.101, 0.05, 0], rot: [0, 0, PI / 2] },
  ], new THREE.MeshStandardMaterial({ color: 0x25282d, metalness: 0.55, roughness: 0.4 }), 'headphones-shell', { parent: hp, cast: true });
  merged([
    { geo: G.tor(0.04, 0.013, 5, 16), pos: [-0.078, 0.05, 0], rot: [0, PI / 2, 0] },
    { geo: G.tor(0.04, 0.013, 5, 16), pos: [0.078, 0.05, 0], rot: [0, PI / 2, 0] },
  ], new THREE.MeshStandardMaterial({ color: 0x6a4c38, roughness: 0.86 }), 'headphones-cushions', { parent: hp });
  // --- зарядка и провод к ноутбуку ---
  single(G.tube([[-4.03, 0.777, 0.675], [-3.96, 0.776, 0.66], [-3.93, 0.773, 0.58], [-3.93, 0.782, 0.50], [-3.95, 0.777, 0.44], [-3.94, 0.70, 0.41], [-3.95, 0.40, 0.40], [-3.96, 0.05, 0.44], [-3.98, 0.016, 0.52]], 0.0035, 46, 5), new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.72 }), 'charger-cable', { parent: g });
  single(G.rb(0.075, 0.028, 0.05, 0.01, 2), new THREE.MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.5 }), 'charger-brick', { parent: g, pos: [-3.93, 0.775, 0.47], rot: [0, -0.15, 0], cast: true });
  // --- стикеры ---
  const sticky = [
    { pos: [-5.36, 0.7625, 0.80], rot: [-PI / 2, 0, 0.22], color: 0xf0d57c },
    { pos: [-5.29, 0.7625, 0.87], rot: [-PI / 2, 0, -0.15], color: 0xe6b1a4 },
    { pos: [-5.37, 0.7625, 0.94], rot: [-PI / 2, 0, 0.35], color: 0xa8c8bd },
    { pos: [-3.55, 0.7625, 0.93], rot: [-PI / 2, 0, -0.25], color: 0xf1e8cf },
  ];
  instanced(G.plane(0.072, 0.072), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, side: THREE.DoubleSide }), sticky, { parent: g, name: 'sticky-notes', receive: false });
  // --- стопка книг у окна ---
  const covers = [
    { pos: [-5.14, 0.777, 0.52], rot: [0, 0.10, 0], scale: [0.19, 0.034, 0.25], color: 0x6b2f2c },
    { pos: [-5.15, 0.809, 0.515], rot: [0, -0.06, 0], scale: [0.17, 0.028, 0.23], color: 0x2e4a3e },
    { pos: [-5.13, 0.834, 0.525], rot: [0, 0.22, 0], scale: [0.155, 0.024, 0.21], color: 0x33455d },
  ];
  instanced(G.rb(1, 1, 1, 0.035, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }), covers, { parent: g, name: 'desk-book-covers', cast: true });
  const pageBlocks = covers.map((c) => ({ pos: [c.pos[0], c.pos[1] - 0.001, c.pos[2] + 0.006], rot: c.rot, scale: [c.scale[0] * 0.955, c.scale[1] * 0.72, c.scale[2] * 0.985] }));
  instanced(G.rb(1, 1, 1, 0.02, 1), new THREE.MeshStandardMaterial({ color: 0xe4d8bc, roughness: 0.95 }), pageBlocks, { parent: g, name: 'desk-book-pages' });
  // --- маленький кактус в горшочке ---
  const cac = new THREE.Group(); cac.name = 'study-cactus'; cac.position.set(-4.68, 0.76, 0.50); g.add(cac);
  single(G.lat([[0, 0], [0.036, 0], [0.044, 0.008], [0.05, 0.06], [0.056, 0.07], [0.053, 0.072], [0.046, 0.064], [0.04, 0.014], [0, 0.012]], 14), new THREE.MeshStandardMaterial({ color: 0x9b5a38, roughness: 0.84 }), 'cactus-pot', { parent: cac, cast: true });
  merged([
    { geo: G.cap(0.032, 0.065, 2, 8), pos: [0, 0.135, 0] },
    { geo: G.sp(0.02, 8, 6), pos: [0.047, 0.115, 0], scale: [0.9, 1.4, 0.9] },
    { geo: G.sp(0.017, 8, 6), pos: [-0.043, 0.10, 0.005], scale: [0.9, 1.3, 0.9] },
  ], new THREE.MeshStandardMaterial({ color: 0x3e6a4a, roughness: 0.8 }), 'cactus-body', { parent: cac, cast: true });
  single(G.sp(0.016, 8, 5), new THREE.MeshStandardMaterial({ color: 0xe6a071, roughness: 0.7, emissive: 0x402010, emissiveIntensity: 0.25 }), 'cactus-flower', { parent: cac, pos: [0, 0.208, 0], scale: [1, 0.65, 1] });
  // --- кружка с чаем (примерно под точкой пара effects.js: -3.5, 0.82, 0.62) ---
  const mug = new THREE.Group(); mug.name = 'study-mug'; mug.position.set(-3.48, 0.76, 0.63); mug.rotation.y = -0.25; g.add(mug);
  merged([
    { geo: G.lat([[0, 0.006], [0.030, 0.006], [0.038, 0.014], [0.040, 0.056], [0.043, 0.086], [0.040, 0.089], [0.036, 0.085], [0.033, 0.054], [0.027, 0.02], [0, 0.014]], 18) },
    { geo: G.tor(0.026, 0.006, 5, 14, PI * 1.3), pos: [0.049, 0.052, 0], rot: [0, 0, -PI * 0.32] },
  ], new THREE.MeshStandardMaterial({ color: 0xe8deca, roughness: 0.28, side: THREE.DoubleSide }), 'mug-body', { parent: mug, cast: true });
  single(G.tor(0.0415, 0.0032, 4, 16), new THREE.MeshStandardMaterial({ color: 0x4d6d8f, roughness: 0.3 }), 'mug-blue-band', { parent: mug, pos: [0, 0.074, 0], rot: [PI / 2, 0, 0] });
  single(G.circ(0.035, 20), new THREE.MeshStandardMaterial({ color: 0x6a3b16, roughness: 0.14, metalness: 0 }), 'mug-tea', { parent: mug, pos: [0, 0.0745, 0], rot: [-PI / 2, 0, 0] }); return { group: g };
}
// ===========================================================================
// Статистика и сборка.
// ===========================================================================
function countStats(root) {
  let meshes = 0, instancedMeshes = 0, sprites = 0, lights = 0, tris = 0, calls = 0;
  root.traverse((o) => {
    if (o.isLight) lights += 1;
    if (o.isSprite) { sprites += 1; calls += 1; tris += 2; return; }
    if (o.isMesh) {
      if (o.isInstancedMesh) instancedMeshes += 1; else meshes += 1; calls += 1; const g = o.geometry;
      if (g) { const n = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); tris += n * (o.isInstancedMesh ? o.count : 1); }
    }
  });
  return { objects: meshes + instancedMeshes + sprites, meshes, instancedMeshes, sprites, lights, drawCalls: calls, triangles: Math.round(tris) };
}
export function createStudy(ctx) {
  const root = new THREE.Group(); root.name = 'study-room'; const win = buildWindow(ctx); root.add(win.group); const desk = buildDesk(ctx); root.add(desk.group);
  const lap = buildLaptop(ctx); root.add(lap.group); const lamp = buildDeskLamp(ctx); root.add(lamp.group); const chair = buildChair(ctx); root.add(chair.group);
  const bookcase = buildBookcase(ctx); root.add(bookcase.group); const guitar = buildGuitar(ctx); root.add(guitar.group); const decor = buildWallDecor(ctx); root.add(decor.group);
  const floor = buildFloorProps(ctx); root.add(floor.group); const items = buildDeskItems(ctx); root.add(items.group);
  // Два локальных источника света (без теней): холодный от экрана и тёплый от лампы.
  root.add(lap.light); root.add(lamp.light); root.add(lap.glowBack); root.add(lap.glowLow); let lampLevel = 0; let lastScreen = -1;
  function update(t, dt, state) {
    const s = state || {}; const step = clamp(dt || 0, 0, 0.1);
    // --- Настольная лампа: плавное включение/выключение (damp, без скачков) ---
    lampLevel = damp(lampLevel, s.studyLampOn ? 1 : 0, 2.4, step); const k = lampLevel; lamp.light.intensity = lamp.baseIntensity * k; lamp.light.visible = k > 0.004;
    lamp.shadeMat.emissiveIntensity = 0.02 + 1.45 * k; lamp.shadeMat.opacity = 0.88 - 0.22 * k; lamp.bulbMat.opacity = 0.14 + 0.86 * k; lamp.warmGlow.material.opacity = 0.34 * k; lamp.coreGlow.material.opacity = 0.58 * k;
    // --- Экран: холодный свет всегда включён, лёгкое мерцание и перерисовка ≤ 5 Гц ---
    lap.light.intensity = 3.0 * (0.965 + 0.035 * Math.sin(t * 1.8)); lap.glowBack.material.opacity = 0.235 + 0.025 * Math.sin(t * 1.6); lap.glowLow.material.opacity = 0.10 + 0.018 * Math.sin(t * 2.3 + 1.2);
    if (lastScreen < 0 || t - lastScreen > 0.19) {
      lastScreen = t; const c = lap.screenTex.userData.ctx;
      if (c) { drawScreen(c, 640, 400, t); lap.screenTex.needsUpdate = true; }
    }
    // --- Шторы: едва заметное дыхание сквозняка ---
    win.curtainL.rotation.z = 0.005 * Math.sin(t * 0.45); win.curtainR.rotation.z = -0.0045 * Math.sin(t * 0.52 + 0.7); win.tulleL.rotation.z = 0.003 * Math.sin(t * 0.6 + 0.4); win.tulleR.rotation.z = -0.003 * Math.sin(t * 0.66 + 1.0);
  }
  update(0, 0, ctx.state || {}); const stats = countStats(root); root.userData.stats = stats; return { group: root, update, stats };
}
export default { createStudy };
