// miniNewYear · js/props/cat.js
// Уголок у правой стены: советское кресло с котом Пельменем, тумбочка с чаем и торшер.
// Локальные оси кресла: +Z — «лицо», yaw = ARMCHAIR.yaw. Все размеры — в метрах.
import * as THREE from 'three'; import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'; import { ARMCHAIR, SIDE_TABLE, FLOOR_LAMP } from '../config.js';
import {
  TAU, PI, makeRng, rngRange, clamp, smoothstep,
  circle, torus, instanced, canvasTexture, drawRoundRect,
  glowSprite, glowTexture, blobShadow, mergeGeometriesSafe,
} from '../core/kit.js';
// ---------------------------------------------------------------------------
// Мелкие помощники: сборка геометрий в один mesh (экономия draw calls).
const _v = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _e = new THREE.Euler(); const _s = new THREE.Vector3(); const _m = new THREE.Matrix4();
function xform(geo, t = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); const p = t.pos || [0, 0, 0]; const r = t.rot || [0, 0, 0];
  const sc = t.scale === undefined ? [1, 1, 1] : (typeof t.scale === 'number' ? [t.scale, t.scale, t.scale] : [t.scale[0], t.scale[1] ?? t.scale[0], t.scale[2] ?? t.scale[0]]);
  _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e); _m.compose(_v.set(p[0], p[1], p[2]), _q, _s.set(sc[0], sc[1], sc[2])); g.applyMatrix4(_m);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); return g;
}
function merged(parts, material, name, opts = {}) {
  const geos = []; for (const part of parts) geos.push(xform(part.geo, part)); let mesh; const geo = mergeGeometriesSafe(geos);
  if (geo) {
    mesh = new THREE.Mesh(geo, material);
  } else {
    // запасной путь: если склейка не удалась, кладём части отдельными мешами
    mesh = new THREE.Group(); for (const part of parts) mesh.add(new THREE.Mesh(xform(part.geo, part), material));
  }
  mesh.name = name; mesh.castShadow = !!opts.cast; mesh.receiveShadow = opts.receive !== false; if (opts.parent) opts.parent.add(mesh); return mesh;
}
// Геометрии-заготовки (без материалов — они нужны только для склейки).
const G = {
  rb: (w, h, d, r = 0.04, s = 1) => new RoundedBoxGeometry(w, h, d, s, r),
  sp: (r, ws = 18, hs = 12) => new THREE.SphereGeometry(r, ws, hs),
  cap: (r, len, cs = 5, rs = 12) => new THREE.CapsuleGeometry(r, len, cs, rs),
  tor: (R, r, rs = 8, ts = 24, arc = TAU) => new THREE.TorusGeometry(R, r, rs, ts, arc),
  cyl: (rt, rb, h, rs = 18, open = false) => new THREE.CylinderGeometry(rt, rb, h, rs, 1, open),
  lat: (profile, seg = 24) => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), seg),
  circ: (r, seg = 24) => new THREE.CircleGeometry(r, seg),
  tube: (pts, rad, seg = 24, radSeg = 6, closed = false) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, 'catmullrom', 0.5), seg, rad, radSeg, closed),
};
// ===========================================================================
// Текстуры (всё процедурно, canvas, без сети)
// ===========================================================================
function texPlush() {
  return canvasTexture(256, 256, (g, W, H) => {
    const rng = makeRng(4107); const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#3c5a43'); bg.addColorStop(0.45, '#4a6c50'); bg.addColorStop(1, '#34503c');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 24; i += 1) {
      const x = rng() * W, y = rng() * H, r = rngRange(rng, 18, 58); const rg = g.createRadialGradient(x, y, 0, x, y, r); const c = rng() < 0.5 ? '140,168,132' : '26,44,32';
      rg.addColorStop(0, 'rgba(' + c + ',0.16)'); rg.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1500; i += 1) {
      const x = rng() * W, y = rng() * H, len = rngRange(rng, 3, 11), a = rngRange(rng, -0.35, 0.35); g.strokeStyle = rng() < 0.5 ? 'rgba(160,186,142,0.22)' : 'rgba(18,34,24,0.24)';
      g.lineWidth = rngRange(rng, 0.6, 1.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * len, y + Math.cos(a) * len); g.stroke();
    }
    for (let i = 0; i < 14; i += 1) { g.fillStyle = 'rgba(186,204,158,0.05)'; g.beginPath(); g.ellipse(rng() * W, rng() * H, rngRange(rng, 8, 26), rngRange(rng, 3, 9), rng() * PI, 0, TAU); g.fill(); }
  }, { wrap: true, repeat: [2, 2], name: 'cat-corner-velvet' });
}
function texPlaid() {
  return canvasTexture(512, 512, (g, W, H) => {
    const rng = makeRng(991); g.fillStyle = '#e3d3b4'; g.fillRect(0, 0, W, H); const band = (p, w, c, h) => { g.fillStyle = c; if (h) g.fillRect(0, p, W, w); else g.fillRect(p, 0, w, H); };
    for (let i = 0; i < 4; i += 1) {
      const o = i * 128;
      for (const h of [true, false]) {
        band(o + 10, 46, 'rgba(124,43,42,0.86)', h); band(o + 68, 12, 'rgba(45,72,54,0.82)', h); band(o + 90, 4, 'rgba(190,150,80,0.9)', h);
      }
    }
    for (let y = 0; y < H; y += 3) { g.fillStyle = y % 6 === 0 ? 'rgba(255,246,224,0.07)' : 'rgba(40,20,12,0.08)'; g.fillRect(0, y, W, 1.4); }
    for (let x = 0; x < W; x += 4) { g.fillStyle = 'rgba(255,240,210,0.035)'; g.fillRect(x, 0, 1.2, H); }
    for (let i = 0; i < 1400; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,244,220,0.06)' : 'rgba(30,15,10,0.07)'; g.fillRect(rng() * W, rng() * H, rngRange(rng, 2, 8), 1); }
  }, { wrap: true, repeat: [2.2, 2.2], name: 'cat-corner-plaid' });
}
function texPillow() {
  return canvasTexture(256, 256, (g, W, H) => {
    const rng = makeRng(313); g.fillStyle = '#d9c6a2'; g.fillRect(0, 0, W, H); g.strokeStyle = '#7c2b2b'; g.lineWidth = 5; g.strokeRect(14, 14, W - 28, H - 28);
    g.strokeStyle = '#3e5a45'; g.lineWidth = 2; g.strokeRect(24, 24, W - 48, H - 48); g.save(); g.translate(128, 128);
    for (let k = 3; k >= 1; k -= 1) {
      g.beginPath(); g.moveTo(0, -k * 25); g.lineTo(k * 25, 0); g.lineTo(0, k * 25); g.lineTo(-k * 25, 0); g.closePath();
      g.fillStyle = k === 2 ? '#7c2b2b' : (k === 1 ? '#e6d6b5' : '#3e5a45'); g.fill(); g.strokeStyle = '#d2aa5f'; g.lineWidth = 3; g.stroke();
    }
    for (let i = 0; i < 8; i += 1) {
      g.save(); g.rotate((i * TAU) / 8); g.beginPath(); g.ellipse(0, -76, 8, 20, 0, 0, TAU); g.fillStyle = i % 2 ? '#7c2b2b' : '#3e5a45'; g.fill();
      g.beginPath(); g.arc(0, -104, 5, 0, TAU); g.fillStyle = '#d2aa5f'; g.fill(); g.restore();
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      g.save(); g.translate(sx * 86, sy * 86);
      for (let k = 0; k < 4; k += 1) { g.rotate(PI / 2); g.beginPath(); g.ellipse(0, -10, 4, 10, 0, 0, TAU); g.fillStyle = k % 2 ? '#7c2b2b' : '#3e5a45'; g.fill(); }
      g.restore();
    }
    g.restore();
    for (let i = 0; i < 1300; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,245,222,0.10)' : 'rgba(50,30,16,0.06)'; g.fillRect(rng() * W, rng() * H, rngRange(rng, 2, 7), 1.2); }
  }, { name: 'cat-corner-pillow' });
}
function texDoily() {
  return canvasTexture(512, 512, (g, W) => {
    const c = W / 2; g.clearRect(0, 0, W, W); g.strokeStyle = 'rgba(246,238,220,0.97)'; g.fillStyle = 'rgba(243,234,214,0.96)';
    for (let i = 0; i < 28; i += 1) {
      const a = (i / 28) * TAU; g.beginPath(); g.arc(c + Math.cos(a) * 224, c + Math.sin(a) * 224, 21, 0, TAU); g.fill(); g.save(); g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.arc(c + Math.cos(a) * 214, c + Math.sin(a) * 214, 4.6, 0, TAU); g.fill(); g.restore();
    }
    for (const [r, lw] of [[215, 7], [204, 2.2], [150, 4], [92, 3], [38, 2]]) { g.beginPath(); g.arc(c, c, r, 0, TAU); g.lineWidth = lw; g.stroke(); }
    for (let i = 0; i < 20; i += 1) {
      g.save(); g.translate(c, c); g.rotate((i / 20) * TAU); g.beginPath(); g.ellipse(0, -177, 12, 26, 0, 0, TAU); g.lineWidth = 3; g.stroke();
      g.beginPath(); g.ellipse(0, -121, 8, 16, 0, 0, TAU); g.lineWidth = 2.4; g.stroke(); g.beginPath(); g.arc(0, -68, 7.5, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(0, -206); g.lineTo(0, -194); g.lineWidth = 3; g.stroke(); g.restore();
    }
    for (let i = 0; i < 8; i += 1) { g.save(); g.translate(c, c); g.rotate((i / 8) * TAU); g.beginPath(); g.ellipse(0, -38, 7, 22, 0, 0, TAU); g.fill(); g.restore(); }
    g.beginPath(); g.arc(c, c, 15, 0, TAU); g.fill();
  }, { name: 'cat-corner-doily' });
}
function texShade() {
  return canvasTexture(512, 256, (g, W, H) => {
    const rng = makeRng(812); g.fillStyle = '#e6c68f'; g.fillRect(0, 0, W, H);
    // вертикальные складки ткани
    for (let x = 0; x < W; x += 2) {
      const s = Math.sin((x / W) * TAU * 16); g.fillStyle = s > 0 ? 'rgba(255,243,215,' + (0.20 * s) + ')' : 'rgba(122,78,34,' + (-0.22 * s) + ')'; g.fillRect(x, 0, 2, H);
    }
    const topSh = g.createLinearGradient(0, 0, 0, H); topSh.addColorStop(0, 'rgba(80,42,18,0.34)'); topSh.addColorStop(0.22, 'rgba(80,42,18,0)');
    topSh.addColorStop(0.72, 'rgba(255,236,188,0.10)'); topSh.addColorStop(1, 'rgba(92,48,20,0.32)'); g.fillStyle = topSh; g.fillRect(0, 0, W, H);
    // бордюр с бахромой и орнаментом
    g.fillStyle = '#7a3a2a'; g.fillRect(0, H - 44, W, 44); g.fillStyle = '#c6934d'; g.fillRect(0, H - 48, W, 5); g.fillRect(0, H - 8, W, 4);
    for (let x = 8; x < W; x += 28) {
      g.fillStyle = 'rgba(240,214,160,0.85)'; g.beginPath(); g.moveTo(x, H - 30); g.lineTo(x + 9, H - 38); g.lineTo(x + 18, H - 30); g.lineTo(x + 9, H - 20); g.closePath(); g.fill();
      g.fillStyle = '#9b4c33'; g.beginPath(); g.arc(x + 9, H - 30, 3.2, 0, TAU); g.fill();
    }
    for (let i = 0; i < 1300; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,244,214,0.05)' : 'rgba(70,36,16,0.06)'; g.fillRect(rng() * W, rng() * H, rngRange(rng, 2, 6), 1); }
  }, { wrap: true, name: 'cat-corner-shade' });
}
function texCup() {
  return canvasTexture(256, 128, (g, W, H) => {
    g.fillStyle = '#f2ecdf'; g.fillRect(0, 0, W, H); g.fillStyle = '#5a7fa6'; g.fillRect(0, 0, W, 9); g.fillRect(0, H - 10, W, 10);
    g.fillStyle = '#c9a55b'; g.fillRect(0, 11, W, 2); g.fillRect(0, H - 14, W, 2);
    for (const cx of [58, 180]) {
      g.save(); g.translate(cx, 62);
      for (let k = 0; k < 6; k += 1) { g.save(); g.rotate((k * TAU) / 6); g.beginPath(); g.ellipse(0, -15, 6, 14, 0, 0, TAU); g.fillStyle = 'rgba(74,112,155,0.88)'; g.fill(); g.restore(); }
      g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fillStyle = '#d6b15d'; g.fill(); g.strokeStyle = 'rgba(74,112,155,0.6)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-18, 24); g.quadraticCurveTo(0, 36, 20, 20); g.stroke(); g.restore();
    }
  }, { wrap: true, name: 'cat-corner-cup' });
}
function texBookCover() {
  return canvasTexture(256, 340, (g, W, H) => {
    const rng = makeRng(21); g.fillStyle = '#58262a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1600; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,215,170,0.035)' : 'rgba(20,6,5,0.08)'; g.fillRect(rng() * W, rng() * H, rngRange(rng, 2, 9), 1.4); }
    g.strokeStyle = '#c8a05a'; g.lineWidth = 3; g.strokeRect(20, 20, W - 40, H - 40); g.lineWidth = 1.2; g.strokeRect(29, 29, W - 58, H - 58); g.save(); g.translate(W / 2, 128);
    for (let k = 3; k >= 1; k -= 1) { g.beginPath(); g.moveTo(0, -k * 18); g.lineTo(k * 18, 0); g.lineTo(0, k * 18); g.lineTo(-k * 18, 0); g.closePath(); g.strokeStyle = '#c8a05a'; g.lineWidth = 2; g.stroke(); }
    g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fillStyle = '#c8a05a'; g.fill(); g.restore(); g.fillStyle = '#dcb873'; g.font = '600 46px Georgia, serif'; g.textAlign = 'center';
    g.fillText('2027', W / 2, 240); g.font = 'italic 20px Georgia, serif'; g.fillStyle = 'rgba(220,184,115,0.85)'; g.fillText('зимние заметки', W / 2, 276);
  }, { name: 'cat-corner-book' });
}
function texWicker() {
  return canvasTexture(256, 256, (g, W, H) => {
    const rng = makeRng(64); g.fillStyle = '#9a7446'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 22) {
      for (let x = 0; x < W; x += 44) {
        const alt = ((x / 44 + y / 22) | 0) % 2 === 0; g.fillStyle = alt ? '#b88e59' : '#87633c'; drawRoundRect(g, x + 2, y + 2, 40, 18, 8); g.fill();
        g.fillStyle = alt ? 'rgba(246,220,164,0.24)' : 'rgba(40,24,10,0.22)'; g.fillRect(x + 8, y + 4, 28, 3);
      }
    }
    for (let i = 0; i < 700; i += 1) { g.fillStyle = rng() < 0.5 ? 'rgba(255,230,180,0.07)' : 'rgba(30,16,6,0.09)'; g.fillRect(rng() * W, rng() * H, rngRange(rng, 2, 8), 1); }
  }, { wrap: true, repeat: [2.4, 1.2], name: 'cat-corner-wicker' });
}
function texYarn() {
  return canvasTexture(128, 128, (g, W) => {
    g.fillStyle = '#d8d2c8'; g.fillRect(0, 0, W, W); g.lineWidth = 3;
    for (let i = -W; i < W * 2; i += 11) {
      g.strokeStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + W, W); g.stroke();
      g.strokeStyle = 'rgba(40,30,22,0.30)'; g.beginPath(); g.moveTo(i + 5, 0); g.lineTo(i + 5 + W, W); g.stroke();
    }
    for (let i = -W; i < W * 2; i += 23) { g.strokeStyle = 'rgba(30,22,16,0.18)'; g.lineWidth = 2; g.beginPath(); g.moveTo(i, W); g.lineTo(i + W, 0); g.stroke(); }
  }, { wrap: true, repeat: [2, 1], name: 'cat-corner-yarn' });
}
function texHeart() {
  return canvasTexture(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128); g.save(); g.translate(64, 62); g.scale(2.1, 2.1); g.shadowColor = 'rgba(255,160,150,0.95)'; g.shadowBlur = 10; g.beginPath(); g.moveTo(0, 18);
    g.bezierCurveTo(-28, -2, -24, -26, -8, -24); g.bezierCurveTo(-2, -23.5, 0, -19, 0, -15);
    g.bezierCurveTo(0, -19, 2, -23.5, 8, -24); g.bezierCurveTo(24, -26, 28, -2, 0, 18); g.closePath(); g.fillStyle = '#ff9d98'; g.fill();
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,236,218,0.95)'; g.lineWidth = 1.6; g.stroke();
    g.beginPath(); g.ellipse(-9, -13, 4.4, 3, -0.5, 0, TAU); g.fillStyle = 'rgba(255,245,235,0.8)'; g.fill(); g.restore();
  }, { wrap: false, name: 'cat-corner-heart' });
}
function texPurr() {
  return canvasTexture(256, 128, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.font = 'italic 600 58px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(255,170,130,0.9)'; g.shadowBlur = 12; g.fillStyle = 'rgba(255,234,213,0.96)'; g.fillText('мур-р-р', W / 2, H / 2 + 2);
    g.shadowBlur = 0; g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,196,170,0.7)'; g.strokeText('мур-р-р', W / 2, H / 2 + 2);
  }, { wrap: false, name: 'cat-corner-purr' });
}
// ===========================================================================
// Кресло: оливковый велюр, каретная стяжка, плед, подушка.
// ===========================================================================
function buildArmchair(ctx) {
  const chair = new THREE.Group(); chair.name = 'armchair'; chair.position.set(ARMCHAIR.x, 0, ARMCHAIR.z); chair.rotation.y = ARMCHAIR.yaw; const plush = texPlush();
  const velvetMat = new THREE.MeshPhysicalMaterial({ map: plush, bumpMap: plush, bumpScale: 0.012, roughness: 0.94, metalness: 0, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xa9b997) });
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x2b3a2d, roughness: 0.97 }); const buttonMat = new THREE.MeshStandardMaterial({ color: 0x273528, roughness: 0.86 });
  const walnut = ctx.materials.walnut; const plaidTex = texPlaid();
  const plaidMat = new THREE.MeshStandardMaterial({ map: plaidTex, bumpMap: plaidTex, bumpScale: 0.01, roughness: 0.98, side: THREE.DoubleSide });
  const pillowMat = new THREE.MeshStandardMaterial({ map: texPillow(), roughness: 0.96 }); const fringeMat = new THREE.MeshStandardMaterial({ color: 0xe8d7b4, roughness: 1 });
  const brass = ctx.materials.brass;
  // Мягкое тело кресла: основание, подушка сиденья, валики, подлокотники, «ушки».
  const velvetParts = [
    { geo: G.rb(0.98, 0.17, 0.86, 0.055), pos: [0, 0.205, -0.01] },
    { geo: G.rb(0.80, 0.15, 0.70, 0.068), pos: [0, 0.365, 0.045] },
    { geo: G.cap(0.062, 0.66, 2, 10), pos: [0, 0.378, 0.385], rot: [0, 0, PI / 2] },
    { geo: G.rb(0.15, 0.32, 0.72, 0.058), pos: [-0.44, 0.40, 0.02] },
    { geo: G.rb(0.15, 0.32, 0.72, 0.058), pos: [0.44, 0.40, 0.02] },
    { geo: G.cap(0.085, 0.58, 2, 10), pos: [-0.445, 0.582, 0.035], rot: [PI / 2, 0, 0] },
    { geo: G.cap(0.085, 0.58, 2, 10), pos: [0.445, 0.582, 0.035], rot: [PI / 2, 0, 0] },
    { geo: G.rb(0.155, 0.26, 0.15, 0.065), pos: [-0.445, 0.435, 0.365] },
    { geo: G.rb(0.155, 0.26, 0.15, 0.065), pos: [0.445, 0.435, 0.365] },
    { geo: G.rb(0.13, 0.36, 0.27, 0.06), pos: [-0.405, 0.84, -0.285], rot: [-0.10, 0, 0.07] },
    { geo: G.rb(0.13, 0.36, 0.27, 0.06), pos: [0.405, 0.84, -0.285], rot: [-0.10, 0, -0.07] },
  ];
  merged(velvetParts, velvetMat, 'armchair-velvet', { parent: chair, cast: true });
  // Спинка с каретной стяжкой — отдельная группа, наклонённая назад.
  const back = new THREE.Group(); back.name = 'armchair-back'; back.position.set(0, 0.70, -0.35); back.rotation.x = -0.10; chair.add(back);
  merged([
    { geo: G.rb(0.84, 0.64, 0.16, 0.06), pos: [0, 0.01, 0] },
    { geo: G.cap(0.078, 0.68, 2, 10), pos: [0, 0.345, -0.005], rot: [0, 0, PI / 2] },
  ], velvetMat, 'armchair-back-velvet', { parent: back, cast: true });
  // Пуговицы и ромбические швы на спинке.
  const rows = [
    { y: -0.215, xs: [-0.27, -0.09, 0.09, 0.27] },
    { y: -0.07, xs: [-0.18, 0, 0.18] },
    { y: 0.08, xs: [-0.27, -0.09, 0.09, 0.27] },
    { y: 0.23, xs: [-0.18, 0, 0.18] },
  ];
  const btnParts = []; for (const row of rows) for (const x of row.xs) btnParts.push({ geo: G.sp(0.024, 8, 5), pos: [x, row.y, 0.081], scale: [1, 1, 0.42] });
  merged(btnParts, buttonMat, 'armchair-tufts', { parent: back }); const seamTubes = [];
  for (let r = 0; r < rows.length - 1; r += 1) {
    for (const x of rows[r].xs) {
      for (const x2 of rows[r + 1].xs) {
        if (Math.abs(x2 - x) > 0.115) continue; const y = rows[r].y, y2 = rows[r + 1].y;
        seamTubes.push({
          geo: G.tube([[x, y, 0.079], [(x + x2) / 2, (y + y2) / 2, 0.070], [x2, y2, 0.079]], 0.0046, 5, 3),
        });
      }
    }
  }
  merged(seamTubes, seamMat, 'armchair-seams', { parent: back });
  // Ножки: точёные, тёмный орех.
  const legs = []; const legProf = [[0.016, 0], [0.027, 0.006], [0.035, 0.025], [0.030, 0.050], [0.021, 0.066], [0.022, 0.088], [0.031, 0.108], [0.038, 0.126], [0.040, 0.155]];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push({ geo: G.lat(legProf, 10), pos: [sx * 0.385, 0, sz * 0.345 + 0.0] });
  merged(legs, walnut, 'armchair-legs', { parent: chair, cast: true });
  // Латунные гвоздики по передним «щёчкам» подлокотников.
  const studs = []; for (const sx of [-1, 1]) for (const xo of [0.39, 0.50]) for (const y of [0.335, 0.39, 0.445, 0.50, 0.545]) studs.push({ pos: [sx * xo, y, 0.442] });
  instanced(G.sp(0.0075, 6, 4), brass, studs, { parent: chair, name: 'armchair-nailheads', receive: false });
  // -------------------------------------------------------------------------
  // Плед (кремово-бордовая клетка): перекинут через спинку и правый подлокотник.
  function ribbon(ctrl, width, side, waveVec, wave) {
    const curve = new THREE.CatmullRomCurve3(ctrl.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5); const sv = 30, su = 8, pos = [], uv = [], idx = [];
    const sideV = new THREE.Vector3(side[0], side[1], side[2]); const wv = new THREE.Vector3(waveVec[0], waveVec[1], waveVec[2]);
    for (let i = 0; i <= sv; i += 1) {
      const v = i / sv; const p = curve.getPointAt(v);
      for (let j = 0; j <= su; j += 1) {
        const u = j / su; const w = (u - 0.5) * width * (0.92 + 0.08 * Math.sin(v * PI)); const rip = wave * (0.25 + 0.75 * v) * Math.sin(u * TAU * 1.6 + v * 7.0);
        pos.push(p.x + sideV.x * w + wv.x * rip, p.y + sideV.y * w + wv.y * rip, p.z + sideV.z * w + wv.z * rip); uv.push(u, v);
      }
    }
    for (let i = 0; i < sv; i += 1) for (let j = 0; j < su; j += 1) { const a = i * (su + 1) + j, b = a + 1, c = a + su + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g.index ? g.toNonIndexed() : g;
  }
  const backPlaid = ribbon([
    [0.235, 0.755, -0.252], [0.235, 0.82, -0.262], [0.235, 0.90, -0.276], [0.235, 0.97, -0.286],
    [0.235, 1.025, -0.294], [0.235, 1.065, -0.307], [0.235, 1.105, -0.333], [0.235, 1.132, -0.382],
    [0.235, 1.126, -0.432], [0.235, 1.088, -0.470], [0.235, 1.025, -0.490], [0.235, 0.955, -0.492],
  ], 0.31, [1, 0, 0], [0, 0, 1], 0.011);
  const armPlaid = ribbon([
    [0.345, 0.664, 0.225], [0.395, 0.682, 0.225], [0.445, 0.686, 0.225], [0.492, 0.670, 0.225],
    [0.526, 0.630, 0.225], [0.541, 0.560, 0.225], [0.548, 0.470, 0.225], [0.551, 0.380, 0.225],
    [0.551, 0.310, 0.225], [0.552, 0.270, 0.225],
  ], 0.27, [0, 0, 1], [1, 0, 0], 0.010);
  const plaidGeo = mergeGeometriesSafe([backPlaid, armPlaid]);
  if (plaidGeo) {
    const mesh = new THREE.Mesh(plaidGeo, plaidMat); mesh.name = 'armchair-plaid'; mesh.castShadow = true; mesh.receiveShadow = true; chair.add(mesh);
  } else {
    for (const [g, n] of [[backPlaid, 'armchair-plaid-back'], [armPlaid, 'armchair-plaid-arm']]) { const mm = new THREE.Mesh(g, plaidMat); mm.name = n; mm.castShadow = true; chair.add(mm); }
  }
  // Бахрома пледа: передний край спинки + нижний край на подлокотнике.
  const tassels = []; for (let i = 0; i < 9; i += 1) tassels.push({ geo: G.cap(0.0045, 0.028, 3, 5), pos: [0.095 + i * 0.035, 0.722, -0.251] });
  for (let i = 0; i < 7; i += 1) tassels.push({ geo: G.cap(0.0045, 0.028, 3, 5), pos: [0.5515, 0.248, 0.12 + i * 0.035] });
  merged(tassels, fringeMat, 'armchair-plaid-fringe', { parent: chair });
  // Подушка с народным орнаментом в левом углу сиденья.
  const pillow = new THREE.Mesh(G.rb(0.32, 0.30, 0.115, 0.075, 2), pillowMat); pillow.name = 'armchair-pillow'; pillow.position.set(-0.285, 0.60, -0.15);
  pillow.rotation.set(-0.40, 0.42, 0.08); pillow.castShadow = true; pillow.receiveShadow = true; chair.add(pillow);
  // Мягкая тень под креслом.
  return { group: chair, velvetMat, plaidMat };
}
// ===========================================================================
// Кот Пельмень: спящий рыжий полосатый кот, свернувшийся на сиденье.
// ===========================================================================
function buildCat(ctx) {
  const furTex = canvasTexture(256, 256, (g, W, H) => {
    const rng = makeRng(555); g.fillStyle = '#d18a46'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 22; i += 1) {
      const x = rng() * W, y = rng() * H, r = rngRange(rng, 18, 52); const rg = g.createRadialGradient(x, y, 0, x, y, r); const c = rng() < 0.5 ? '244,196,126' : '150,88,36';
      rg.addColorStop(0, 'rgba(' + c + ',0.20)'); rg.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1700; i += 1) {
      const x = rng() * W, y = rng() * H, len = rngRange(rng, 3, 10), a = rngRange(rng, -0.5, 0.5); g.strokeStyle = rng() < 0.55 ? 'rgba(250,206,144,0.26)' : 'rgba(120,66,24,0.26)';
      g.lineWidth = rngRange(rng, 0.6, 1.7); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * len, y + Math.cos(a) * len); g.stroke();
    }
  }, { wrap: true, name: 'cat-pelmen-fur' });
  const fur = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.92, metalness: 0 });
  const furDark = new THREE.MeshStandardMaterial({ map: furTex, color: 0xa9622c, roughness: 0.92 }); const cream = new THREE.MeshStandardMaterial({ color: 0xf4e5ca, roughness: 0.94 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x34221a, roughness: 0.58 });
  const pink = new THREE.MeshStandardMaterial({ color: 0xd38b88, roughness: 0.62, emissive: 0x2b1212, emissiveIntensity: 0.4 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0x9e2f27, roughness: 0.72, emissive: 0x260808, emissiveIntensity: 0.35 });
  const goldMat = ctx.materials.gold.clone(); goldMat.emissive = new THREE.Color(0x4a2c08); goldMat.emissiveIntensity = 0.35;
  const whiskerMat = new THREE.MeshStandardMaterial({ color: 0xf3e7cf, roughness: 0.85, emissive: 0x4d3e2c, emissiveIntensity: 0.35 });
  const cat = new THREE.Group(); cat.name = 'cat-pelmen'; cat.position.set(-0.02, 0.44, 0.075); cat.rotation.y = 0.10; const baseX = cat.position.x, baseY = cat.position.y;
  // ---------- Тело (дышит) ----------
  const body = new THREE.Group(); body.name = 'cat-body'; cat.add(body);
  merged([
    { geo: G.sp(0.19, 16, 11), pos: [-0.03, 0.155, -0.09], scale: [1.22, 0.82, 1.0] },
    { geo: G.sp(0.16, 14, 10), pos: [-0.09, 0.16, -0.15], scale: [1.12, 0.97, 1.02] },
    { geo: G.sp(0.145, 14, 10), pos: [0.03, 0.17, 0.055], scale: [1.08, 0.9, 0.92] },
    { geo: G.sp(0.15, 14, 10), pos: [-0.05, 0.245, -0.10], scale: [1.15, 0.72, 1.0] },
    { geo: G.sp(0.12, 12, 8), pos: [0.10, 0.115, -0.16], scale: [0.95, 0.9, 1.05] },
  ], fur, 'cat-body-fur', { parent: body, cast: true });
  const toes = []; for (const sx of [-1, 1]) for (const dx of [-0.022, 0, 0.022]) toes.push({ geo: G.sp(0.017, 8, 6), pos: [sx * 0.066 + dx, 0.043, 0.291] });
  merged([
    { geo: G.sp(0.085, 14, 9), pos: [0.025, 0.115, 0.135], scale: [0.95, 1.15, 0.62] },
    { geo: G.cap(0.04, 0.055, 2, 8), pos: [-0.066, 0.042, 0.225], rot: [PI / 2, -0.12, 0] },
    { geo: G.cap(0.04, 0.055, 2, 8), pos: [0.066, 0.042, 0.225], rot: [PI / 2, 0.12, 0] },
    ...toes,
  ], cream, 'cat-body-cream', { parent: body });
  // Рыжие полосы на спине и боках.
  merged([
    { geo: G.cap(0.015, 0.075, 2, 8), pos: [-0.05, 0.341, -0.165], rot: [0, 0, PI / 2], scale: [0.55, 1, 0.72] },
    { geo: G.cap(0.015, 0.085, 2, 8), pos: [-0.045, 0.348, -0.10], rot: [0, 0, PI / 2], scale: [0.55, 1, 0.72] },
    { geo: G.cap(0.015, 0.08, 2, 8), pos: [-0.04, 0.345, -0.035], rot: [0, 0, PI / 2], scale: [0.55, 1, 0.72] },
    { geo: G.cap(0.014, 0.06, 2, 8), pos: [0.183, 0.205, -0.06], rot: [0, 0, 0.22], scale: [0.6, 1, 0.75] },
    { geo: G.cap(0.014, 0.06, 2, 8), pos: [0.177, 0.20, 0.02], rot: [0, 0, 0.34], scale: [0.6, 1, 0.75] },
    { geo: G.cap(0.013, 0.055, 2, 8), pos: [0.155, 0.18, 0.085], rot: [0, 0, 0.5], scale: [0.6, 1, 0.75] },
    { geo: G.cap(0.014, 0.06, 2, 8), pos: [-0.243, 0.20, -0.06], rot: [0, 0, -0.22], scale: [0.6, 1, 0.75] },
  ], furDark, 'cat-body-stripes', { parent: body });
  // ---------- Хвост (обвивает тело спереди, полосатая текстура) ----------
  const tailTex = canvasTexture(512, 64, (g, W, H) => {
    g.fillStyle = '#d68e48'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 180; i += 1) { g.fillStyle = 'rgba(255,220,160,0.12)'; g.fillRect((i * 41) % W, (i * 13) % H, 22, 1.5); }
    for (const [a, b] of [[0.1, 0.17], [0.27, 0.34], [0.44, 0.51], [0.61, 0.68], [0.77, 0.84], [0.9, 0.96]]) {
      g.fillStyle = 'rgba(154,86,34,0.92)'; g.beginPath(); g.moveTo(a * W, 0); g.lineTo(b * W, 0); g.lineTo((b - 0.012) * W, H); g.lineTo((a + 0.012) * W, H); g.closePath(); g.fill();
    }
  }, { wrap: true, name: 'cat-pelmen-tail' });
  const tailMat = new THREE.MeshStandardMaterial({ map: tailTex, roughness: 0.92 }); const tailPivot = new THREE.Vector3(-0.19, 0.07, -0.21);
  const tail = new THREE.Group(); tail.name = 'cat-tail'; tail.position.copy(tailPivot); body.add(tail);
  const tailPts = [
    [-0.19, 0.060, -0.21], [-0.275, 0.054, -0.16], [-0.325, 0.050, -0.04], [-0.30, 0.047, 0.09],
    [-0.21, 0.047, 0.20], [-0.06, 0.048, 0.308], [0.10, 0.050, 0.320], [0.215, 0.064, 0.262], [0.262, 0.078, 0.14],
  ].map((p) => [p[0] - tailPivot.x, p[1] - tailPivot.y, p[2] - tailPivot.z]);
  const tailMesh = new THREE.Mesh(G.tube(tailPts, 0.034, 36, 7), tailMat); tailMesh.name = 'cat-tail-mesh'; tailMesh.castShadow = true; tailMesh.receiveShadow = true; tail.add(tailMesh);
  const tailTip = new THREE.Mesh(G.sp(0.032, 12, 8), cream); tailTip.position.set(tailPts[tailPts.length - 1][0], tailPts[tailPts.length - 1][1], tailPts[tailPts.length - 1][2]);
  tailTip.name = 'cat-tail-tip'; tailTip.castShadow = true; tail.add(tailTip);
  // ---------- Голова на шейном шарнире ----------
  const headPivot = new THREE.Group(); headPivot.name = 'cat-head-pivot'; headPivot.position.set(0.025, 0.10, 0.075); headPivot.rotation.y = 0.18; cat.add(headPivot);
  const head = new THREE.Group(); head.name = 'cat-head'; head.position.set(0, 0.095, 0.10); headPivot.add(head);
  merged([{ geo: G.sp(0.125, 18, 12), scale: [1.12, 0.94, 0.98] }], fur, 'cat-head-fur', { parent: head, cast: true });
  // Светлая мордочка, щёчки, грудка и «бровки».
  merged([
    { geo: G.sp(0.062, 12, 8), pos: [-0.075, -0.036, 0.080], scale: [1.0, 0.84, 0.78] },
    { geo: G.sp(0.062, 12, 8), pos: [0.075, -0.036, 0.080], scale: [1.0, 0.84, 0.78] },
    { geo: G.sp(0.050, 12, 8), pos: [0, -0.046, 0.108], scale: [1.18, 0.76, 0.82] },
    { geo: G.sp(0.034, 10, 7), pos: [0, -0.078, 0.098], scale: [1.0, 0.8, 0.9] },
    { geo: G.sp(0.019, 9, 6), pos: [-0.055, 0.047, 0.108], scale: [1.15, 0.55, 0.42] },
    { geo: G.sp(0.019, 9, 6), pos: [0.055, 0.047, 0.108], scale: [1.15, 0.55, 0.42] },
  ], cream, 'cat-head-cream', { parent: head });
  // Полосы на лбу и висках.
  merged([
    { geo: G.cap(0.013, 0.04, 2, 8), pos: [0, 0.092, 0.072], rot: [-0.62, 0, 0], scale: [0.65, 1, 0.8] },
    { geo: G.cap(0.012, 0.032, 2, 8), pos: [-0.048, 0.085, 0.068], rot: [-0.62, 0, 0.28], scale: [0.65, 1, 0.8] },
    { geo: G.cap(0.012, 0.032, 2, 8), pos: [0.048, 0.085, 0.068], rot: [-0.62, 0, -0.28], scale: [0.65, 1, 0.8] },
    { geo: G.cap(0.012, 0.04, 2, 8), pos: [-0.118, 0.038, 0.052], rot: [-0.2, 0, 0.9], scale: [0.6, 1, 0.8] },
    { geo: G.cap(0.012, 0.04, 2, 8), pos: [0.118, 0.038, 0.052], rot: [-0.2, 0, -0.9], scale: [0.6, 1, 0.8] },
  ], furDark, 'cat-head-stripes', { parent: head });
  // Закрытые глаза и «улыбка» (тёмные дуги).
  const faceTubes = [];
  for (const sx of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 8; i += 1) { const u = i / 4 - 1; pts.push([sx * (0.056 + u * 0.033), 0.026 + 0.008 * u * u, 0.109 - 0.023 * u * u]); }
    faceTubes.push({ geo: G.tube(pts, 0.0046, 8, 4) });
  }
  faceTubes.push({ geo: G.tube([[0, -0.038, 0.150], [0, -0.049, 0.149], [0, -0.057, 0.145]], 0.0026, 6, 3) });
  for (const sx of [-1, 1]) faceTubes.push({ geo: G.tube([[0, -0.057, 0.145], [sx * 0.012, -0.061, 0.142], [sx * 0.027, -0.058, 0.135]], 0.0026, 6, 3) });
  merged(faceTubes, dark, 'cat-face-lines', { parent: head });
  // Розовый нос.
  merged([{ geo: G.sp(0.017, 12, 9), pos: [0, -0.027, 0.148], scale: [1.0, 0.72, 0.62] }], pink, 'cat-nose', { parent: head });
  // Усы: по три с каждой стороны.
  const whiskers = [];
  for (const sx of [-1, 1]) {
    for (const [dx, dy, dz] of [[0.10, -0.006, 0.012], [0.13, -0.030, -0.012], [0.115, -0.055, -0.035]]) {
      whiskers.push({ geo: G.tube([[sx * 0.085, -0.042, 0.105], [sx * 0.155, -0.042 + dy * 0.6, 0.112 + dz * 0.4], [sx * (0.225 + dx * 0.25), -0.042 + dy, 0.095 + dz]], 0.0022, 6, 3) });
    }
  }
  merged(whiskers, whiskerMat, 'cat-whiskers', { parent: head });
  // Уши: наружное рыжее + розовая серединка.
  function earGeo(k = 1, yo = 0) {
    const s = new THREE.Shape(); s.moveTo(-0.052 * k, 0 + yo); s.quadraticCurveTo(-0.062 * k, 0.045 * k + yo, -0.038 * k, 0.082 * k + yo);
    s.quadraticCurveTo(-0.020 * k, 0.108 * k + yo, 0.000, 0.120 * k + yo); s.quadraticCurveTo(0.024 * k, 0.104 * k + yo, 0.044 * k, 0.072 * k + yo);
    s.quadraticCurveTo(0.060 * k, 0.040 * k + yo, 0.052 * k, 0 + yo); s.closePath(); return s;
  }
  const earOuterGeo = new THREE.ExtrudeGeometry(earGeo(1), { depth: 0.024, steps: 1, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.005, bevelSegments: 2, curveSegments: 8 });
  earOuterGeo.translate(0, 0, -0.012); const earInnerGeo = new THREE.ShapeGeometry(earGeo(0.66, 0.012), 8);
  const earL = new THREE.Group(); earL.name = 'cat-ear-left'; earL.position.set(-0.076, 0.066, 0.004); earL.rotation.set(-0.04, -0.35, 0.26); head.add(earL);
  const earR = new THREE.Group(); earR.name = 'cat-ear-right'; earR.position.set(0.076, 0.066, 0.004); earR.rotation.set(-0.04, 0.35, -0.26); head.add(earR);
  for (const ear of [earL, earR]) {
    const o = new THREE.Mesh(earOuterGeo, fur); o.castShadow = true; o.receiveShadow = true; ear.add(o);
    const inn = new THREE.Mesh(earInnerGeo, new THREE.MeshStandardMaterial({ color: 0xcf8683, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x2a1112, emissiveIntensity: 0.35 }));
    inn.position.z = 0.0245; ear.add(inn);
  }
  // Красный ошейник с золотым бубенчиком.
  const collar = new THREE.Mesh(G.tor(0.10, 0.015, 6, 20), redMat);
  collar.name = 'cat-collar'; collar.position.set(0.025, 0.098, 0.132); collar.rotation.set(PI / 2 - 0.26, 0, 0.05); collar.castShadow = true; cat.add(collar);
  merged([
    { geo: G.sp(0.024, 10, 7), pos: [0.100, 0.082, 0.207] },
    { geo: G.tor(0.007, 0.0032, 4, 10), pos: [0.100, 0.105, 0.200], rot: [0.2, 0, 0.3] },
  ], goldMat, 'cat-bell', { parent: cat, cast: false });
  // ---------- Сердечки и «мур» при поглаживании ----------
  const heartTex = texHeart(), purrTex = texPurr();
  const fxDefs = [
    { tex: heartTex, size: 0.115, aspect: 1, bx: -0.10, by: 0.42, bz: 0.16, delay: 0.0, life: 1.15, alpha: 0.95 },
    { tex: heartTex, size: 0.092, aspect: 1, bx: 0.13, by: 0.45, bz: 0.20, delay: 0.34, life: 1.2, alpha: 0.9 },
    { tex: purrTex, size: 0.085, aspect: 2, bx: 0.01, by: 0.43, bz: 0.26, delay: 0.62, life: 1.25, alpha: 0.92 },
    { tex: heartTex, size: 0.105, aspect: 1, bx: -0.17, by: 0.47, bz: 0.08, delay: 0.98, life: 1.12, alpha: 0.9 },
  ];
  const fx = fxDefs.map((d) => {
    const mat = new THREE.SpriteMaterial({ map: d.tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const sp = new THREE.Sprite(mat); sp.name = 'cat-purr-fx'; sp.visible = false; sp.renderOrder = 9; sp.scale.set(d.size * d.aspect, d.size, 1); cat.add(sp); return { ...d, sprite: sp };
  });
  return { group: cat, body, headPivot, head, earL, earR, tail, fx, baseX, baseY, hearts: fx.length };
}
// ===========================================================================
// Тумбочка с чаем, книжкой, очками и мандарином.
// ===========================================================================
function buildSideTable(ctx) {
  const tbl = new THREE.Group(); tbl.name = 'side-table'; tbl.position.set(SIDE_TABLE.x, 0, SIDE_TABLE.z); tbl.rotation.y = 0.16;
  const walnut = ctx.materials.walnut.clone(); walnut.map = ctx.materials.walnut.map.clone(); walnut.map.repeat.set(1.2, 1.2); walnut.map.needsUpdate = true;
  const brass = ctx.materials.brass; const topY = SIDE_TABLE.topY;
  // Столешница, обечайка, ножки, нижняя полка.
  const legProf = [[0.013, 0], [0.019, 0.004], [0.023, 0.022], [0.019, 0.06], [0.016, 0.16], [0.018, 0.28], [0.024, 0.42], [0.028, 0.47], [0.030, 0.48]];
  const parts = [
    { geo: G.rb(0.46, 0.03, 0.46, 0.035, 2), pos: [0, topY - 0.015, 0] },
    { geo: G.tor(0.222, 0.014, 6, 22), pos: [0, topY - 0.018, 0], rot: [PI / 2, 0, 0] },
    { geo: G.cyl(0.185, 0.195, 0.075, 16), pos: [0, topY - 0.075, 0] },
    { geo: G.cyl(0.15, 0.15, 0.022, 14), pos: [0, 0.21, 0] },
    { geo: G.tor(0.15, 0.010, 5, 16), pos: [0, 0.21, 0], rot: [PI / 2, 0, 0] },
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geo: G.lat(legProf, 8), pos: [sx * 0.152, 0, sz * 0.152] });
  parts.push({ geo: G.rb(0.175, 0.062, 0.022, 0.012, 2), pos: [0, topY - 0.082, 0.185] }); merged(parts, walnut, 'side-table-wood', { parent: tbl, cast: true });
  // Латунные ручка ящичка и фельзунги ножек.
  const brassParts = [
    { geo: G.sp(0.013, 10, 8), pos: [0, topY - 0.082, 0.202] },
    { geo: G.tor(0.011, 0.003, 5, 12), pos: [0, topY - 0.082, 0.199], rot: [0, 0, 0] },
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) brassParts.push({ geo: G.cyl(0.018, 0.022, 0.028, 10), pos: [sx * 0.152, 0.014, sz * 0.152] });
  merged(brassParts, brass, 'side-table-brass', { parent: tbl });
  // Кружевная салфетка.
  const doilyTex = texDoily();
  const doily = new THREE.Mesh(new THREE.CircleGeometry(0.213, 40), new THREE.MeshStandardMaterial({ map: doilyTex, transparent: true, alphaTest: 0.28, depthWrite: false, roughness: 0.95, side: THREE.DoubleSide }));
  doily.name = 'side-table-doily'; doily.rotation.x = -PI / 2; doily.position.y = topY + 0.004; doily.receiveShadow = true; tbl.add(doily);
  // ---------- Чайная пара ----------
  const cupTex = texCup(); const porcelain = new THREE.MeshStandardMaterial({ map: cupTex, roughness: 0.22, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1.0 });
  const cupX = -0.108, cupZ = 0.03;
  merged([
    { geo: G.lat([[0, 0.004], [0.028, 0.004], [0.049, 0.010], [0.075, 0.020], [0.078, 0.024], [0.074, 0.025], [0.047, 0.016], [0.025, 0.009], [0, 0.009]], 18), pos: [cupX, 0.563, cupZ] },
    { geo: G.lat([[0.0, 0.0], [0.030, 0.0], [0.039, 0.010], [0.045, 0.036], [0.048, 0.060], [0.050, 0.064], [0.0475, 0.064], [0.044, 0.060], [0.040, 0.040], [0.032, 0.016], [0.0, 0.011]], 28), pos: [cupX, 0.576, cupZ] },
    { geo: G.tor(0.026, 0.0062, 5, 14, PI * 1.35), pos: [cupX + 0.052, 0.610, cupZ], rot: [0, 0, -PI * 0.36] },
  ], porcelain, 'side-table-cup', { parent: tbl });
  const tea = new THREE.Mesh(G.circ(0.0435, 24), new THREE.MeshStandardMaterial({ color: 0x7a4218, roughness: 0.16, metalness: 0.0, emissive: 0x2a1405, emissiveIntensity: 0.35 }));
  tea.name = 'side-table-tea'; tea.rotation.x = -PI / 2; tea.position.set(cupX, 0.6305, cupZ); tbl.add(tea);
  // ---------- Книга «Зимние заметки» ----------
  const bookCover = new THREE.MeshStandardMaterial({ map: texBookCover(), roughness: 0.82 });
  const bookG = new THREE.Group(); bookG.name = 'side-table-book'; bookG.position.set(0.012, topY + 0.005, -0.105); bookG.rotation.y = 0.28; tbl.add(bookG);
  merged([
    { geo: G.rb(0.154, 0.004, 0.208, 0.006, 1), pos: [0, 0.0195, 0] },
    { geo: G.rb(0.154, 0.004, 0.208, 0.006, 1), pos: [0, 0.002, 0] },
    { geo: G.rb(0.012, 0.021, 0.208, 0.005, 1), pos: [-0.076, 0.0105, 0] },
  ], bookCover, 'side-table-book-cover', { parent: bookG, cast: true });
  merged([{ geo: G.rb(0.144, 0.016, 0.198, 0.004, 1), pos: [0.002, 0.0105, 0] }], new THREE.MeshStandardMaterial({ color: 0xe8dcc2, roughness: 0.92 }), 'side-table-book-pages', { parent: bookG });
  const ribbon = new THREE.Mesh(G.rb(0.012, 0.002, 0.13, 0.001, 1), new THREE.MeshStandardMaterial({ color: 0xb3402f, roughness: 0.8 }));
  ribbon.name = 'side-table-bookmark'; ribbon.position.set(0.028, 0.0225, 0.045); ribbon.rotation.y = 0.1; bookG.add(ribbon);
  // ---------- Очки ----------
  const specs = [];
  for (const sx of [-1, 1]) {
    specs.push({ geo: G.tor(0.019, 0.0024, 5, 14), pos: [sx * 0.022, 0.003, 0] });
    specs.push({ geo: G.tube([[sx * 0.04, 0.003, -0.016], [sx * 0.046, 0.003, -0.05], [sx * 0.05, 0.002, -0.088]], 0.0022, 6, 3) });
  }
  specs.push({ geo: G.tube([[-0.004, 0.004, 0], [0, 0.006, 0.002], [0.004, 0.004, 0]], 0.0022, 5, 4) });
  const specsG = new THREE.Group(); specsG.name = 'side-table-glasses'; specsG.position.set(0.0, topY + 0.0075, 0.085); specsG.rotation.y = -0.38; tbl.add(specsG);
  for (const s of specs) { const g = s.geo; s.geo = g.index ? g.toNonIndexed() : g; }
  // очки лежат стёклами вверх: кольца поворачиваем в плоскость стола
  for (const s of specs) s.rot = [PI / 2, 0, 0]; merged(specs.map((s) => ({ ...s, pos: s.pos })), ctx.materials.brassDark, 'side-table-glasses-mesh', { parent: specsG });
  // ---------- Мандарин с листиком ----------
  const mandarin = new THREE.Mesh(G.sp(0.043, 14, 10), new THREE.MeshStandardMaterial({ color: 0xe27a24, roughness: 0.52, emissive: 0x351604, emissiveIntensity: 0.3 }));
  mandarin.name = 'side-table-mandarin'; mandarin.position.set(0.138, topY + 0.043, 0.072); mandarin.scale.set(1, 0.93, 1); mandarin.castShadow = true; tbl.add(mandarin);
  merged([
    { geo: G.cyl(0.003, 0.0035, 0.014, 6), pos: [0.138, topY + 0.084, 0.072] },
    { geo: G.sp(0.024, 10, 6), pos: [0.163, topY + 0.092, 0.062], rot: [0.3, 0.2, -0.6], scale: [0.55, 1.5, 0.22] },
  ], ctx.materials.leaf, 'side-table-mandarin-leaf', { parent: tbl });
  return { group: tbl };
}
// ===========================================================================
// Торшер: высокий, латунно-деревянный, с тканевым абажуром и бахромой.
// ===========================================================================
function buildFloorLamp(ctx) {
  const lamp = new THREE.Group(); lamp.name = 'floor-lamp'; lamp.position.set(FLOOR_LAMP.x, 0, FLOOR_LAMP.z);
  const walnut = ctx.materials.walnut.clone(); walnut.map = ctx.materials.walnut.map.clone(); walnut.map.repeat.set(1.3, 1.3); walnut.map.needsUpdate = true;
  const brass = ctx.materials.brass;
  // Точёное деревянное основание и деревянная муфта на стойке.
  merged([
    { geo: G.lat([[0.0, 0.0], [0.128, 0.0], [0.142, 0.012], [0.140, 0.030], [0.100, 0.044], [0.060, 0.054], [0.036, 0.064], [0.030, 0.086], [0.0, 0.086]], 20) },
    { geo: G.lat([[0.022, 0], [0.032, 0.030], [0.027, 0.10], [0.034, 0.20], [0.025, 0.29], [0.022, 0.32], [0.0, 0.32]], 12), pos: [0, 0.63, 0] },
  ], walnut, 'floor-lamp-wood', { parent: lamp, cast: true });
  // Латунная стойка с декоративными кольцами и шишечкой.
  merged([
    { geo: G.lat([[0.017, 0.07], [0.021, 0.09], [0.021, 0.34], [0.027, 0.36], [0.021, 0.38], [0.018, 0.60], [0.018, 0.96], [0.025, 0.99], [0.025, 1.03], [0.018, 1.06], [0.018, 1.30], [0.027, 1.33], [0.023, 1.36], [0.020, 1.40], [0.028, 1.44], [0.030, 1.46], [0.0, 1.47]], 12) },
    { geo: G.tor(0.040, 0.010, 5, 16), pos: [0, 0.066, 0], rot: [PI / 2, 0, 0] },
    { geo: G.tor(0.022, 0.008, 4, 12), pos: [0, 0.61, 0], rot: [PI / 2, 0, 0] },
    { geo: G.tor(0.022, 0.008, 4, 12), pos: [0, 0.955, 0], rot: [PI / 2, 0, 0] },
    { geo: G.tor(0.26, 0.009, 5, 26), pos: [0, 1.462, 0], rot: [PI / 2, 0, 0] },
    { geo: G.tor(0.150, 0.008, 5, 20), pos: [0, 1.818, 0], rot: [PI / 2, 0, 0] },
    { geo: G.sp(0.024, 12, 10), pos: [0, 1.862, 0] },
    { geo: G.cyl(0.020, 0.024, 0.035, 12), pos: [0, 1.835, 0] },
  ], brass, 'floor-lamp-brass', { parent: lamp, cast: true });
  // Тканевый абажур (усечённый конус с рисунком-складками и бордюром).
  const shadeTex = texShade();
  const shadeMat = new THREE.MeshStandardMaterial({ map: shadeTex, emissive: 0xffb066, emissiveMap: shadeTex, emissiveIntensity: 0.72, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  const shade = new THREE.Mesh(G.cyl(0.152, 0.26, 0.36, 32, true), shadeMat);
  shade.name = 'floor-lamp-shade'; shade.position.y = 1.64; shade.castShadow = true; shade.receiveShadow = false; lamp.add(shade);
  // Бахрома по нижнему краю абажура.
  const tassels = [];
  for (let i = 0; i < 38; i += 1) {
    const a = (i / 38) * TAU; tassels.push({ geo: G.cap(0.0045, 0.036, 3, 5), pos: [Math.cos(a) * 0.259, 1.431, Math.sin(a) * 0.259] });
  }
  merged(tassels, new THREE.MeshStandardMaterial({ color: 0xd8b47a, roughness: 0.95, emissive: 0x3a260d, emissiveIntensity: 0.3 }), 'floor-lamp-fringe', { parent: lamp });
  // Лампа внутри абажура.
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe0b0, toneMapped: false }); const bulb = new THREE.Mesh(G.sp(0.048, 12, 8), bulbMat);
  bulb.name = 'floor-lamp-bulb'; bulb.position.set(0, 1.60, 0.01); lamp.add(bulb);
  // Тёплое дыхание света: PointLight + два glow-спрайта + отсвет на стене и полу.
  const light = new THREE.PointLight(0xffb066, 10.8, 4.5, 2); light.name = 'floor-lamp-light'; light.position.set(0.02, 1.64, 0.10); light.castShadow = false; lamp.add(light);
  const halo = glowSprite(0xffbf7a, 1.35, 0.42, { pos: [0, 1.64, 0.02], depthTest: false, renderOrder: 7 }); halo.name = 'floor-lamp-halo'; lamp.add(halo);
  const core = glowSprite(0xffd9a0, 0.58, 0.65, { pos: [0, 1.60, 0.03], renderOrder: 7 }); core.name = 'floor-lamp-core'; lamp.add(core); const glowTex = glowTexture();
  const washMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffa860, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), washMat);
  wash.name = 'floor-lamp-wall-wash'; wash.position.set(4.782 - FLOOR_LAMP.x, 1.52, -0.05 - FLOOR_LAMP.z); wash.rotation.y = -PI / 2; wash.renderOrder = 3; lamp.add(wash);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff9d55, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), poolMat);
  pool.name = 'floor-lamp-floor-glow'; pool.rotation.x = -PI / 2; pool.position.set(-0.08, 0.014, 0.42); pool.renderOrder = 2; lamp.add(pool);
  return { group: lamp, light, shadeMat, bulbMat, halo, core, washMat, poolMat, baseIntensity: 10.8 };
}
// ===========================================================================
// Мелочи на полу: тапочки, корзина с пряжей, еловая веточка, мишура.
// ===========================================================================
function buildFloorBits(ctx) {
  const bits = new THREE.Group(); bits.name = 'cat-corner-floor-bits'; const feltMat = new THREE.MeshStandardMaterial({ color: 0xcbbda2, roughness: 0.98 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8f3530, roughness: 0.92 }); const wickerTex = texWicker();
  const wickerMat = new THREE.MeshStandardMaterial({ map: wickerTex, roughness: 0.95, side: THREE.DoubleSide, color: 0xffffff });
  // --- Тапочки: пара мягких тапочек у левого переднего угла кресла ---
  const slippers = [
    { x: 3.52, z: 2.17, yaw: 2.42 },
    { x: 3.73, z: 2.22, yaw: 2.62 },
  ];
  const feltParts = [], trimParts = []; const off = (s, lx, lz) => [s.x + lx * Math.cos(s.yaw) + lz * Math.sin(s.yaw), 0, s.z - lx * Math.sin(s.yaw) + lz * Math.cos(s.yaw)];
  for (const s of slippers) {
    const p0 = off(s, 0, 0), p1 = off(s, 0, -0.028), p2 = off(s, 0, 0.072), p3 = off(s, 0, 0.048);
    feltParts.push({ geo: G.rb(0.10, 0.032, 0.235, 0.04, 1), pos: [p0[0], 0.022, p0[2]], rot: [0, s.yaw, 0] });
    feltParts.push({ geo: G.sp(0.064, 12, 8), pos: [p1[0], 0.052, p1[2]], rot: [0, s.yaw, 0], scale: [0.82, 0.62, 1.45] });
    feltParts.push({ geo: G.sp(0.055, 12, 8), pos: [p2[0], 0.040, p2[2]], rot: [0, s.yaw, 0], scale: [0.92, 0.64, 0.92] });
    trimParts.push({ geo: G.rb(0.104, 0.016, 0.03, 0.008, 1), pos: [p3[0], 0.063, p3[2]], rot: [0.1, s.yaw, 0] });
  }
  merged(feltParts, feltMat, 'floor-slippers-felt', { parent: bits }); merged(trimParts, trimMat, 'floor-slippers-trim', { parent: bits });
  // --- Корзина с пряжей ---
  const basket = new THREE.Group(); basket.name = 'yarn-basket'; basket.position.set(3.285, 0, 2.17); basket.rotation.y = 0.28; bits.add(basket);
  merged([
    { geo: G.cyl(0.118, 0.092, 0.17, 18, true), pos: [0, 0.085, 0] },
    { geo: G.cyl(0.092, 0.092, 0.012, 14), pos: [0, 0.008, 0] },
    { geo: G.tor(0.118, 0.011, 5, 18), pos: [0, 0.174, 0], rot: [PI / 2, 0, 0] },
  ], wickerMat, 'yarn-basket-wicker', { parent: basket });
  const yarnMat = new THREE.MeshStandardMaterial({ map: texYarn(), roughness: 0.97 });
  instanced(G.sp(0.052, 12, 8), yarnMat, [
    { pos: [-0.028, 0.135, 0.018], color: 0x8c3a34 },
    { pos: [0.052, 0.118, -0.025], color: 0xd8b46a },
    { pos: [-0.025, 0.105, -0.048], color: 0x5d7a58 },
  ], { parent: basket, name: 'yarn-balls', cast: false });
  merged([
    { geo: G.cyl(0.0035, 0.0035, 0.34, 6), pos: [0.008, 0.234, -0.012], rot: [0.18, 0, 0.30] },
    { geo: G.cyl(0.0035, 0.0035, 0.33, 6), pos: [0.013, 0.236, -0.012], rot: [-0.12, 0, -0.24] },
  ], ctx.materials.oakWarm, 'yarn-needles', { parent: basket });
  const thread = new THREE.Mesh(G.tube([[0.03, 0.155, 0.055], [0.085, 0.172, 0.075], [0.135, 0.105, 0.10], [0.19, 0.025, 0.12], [0.27, 0.007, 0.10], [0.34, 0.007, 0.13], [0.40, 0.007, 0.09]], 0.0038, 26, 4), trimMat);
  thread.name = 'yarn-thread'; thread.castShadow = false; basket.add(thread);
  // --- Еловая веточка на полу ---
  const fir = new THREE.Group(); fir.name = 'fir-sprig'; fir.position.set(3.89, 0, 2.27); fir.rotation.y = 1.50; bits.add(fir);
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x4d3524, roughness: 0.95 });
  merged([
    { geo: G.tube([[0, 0.012, 0.0], [0.004, 0.014, 0.09], [-0.004, 0.014, 0.18], [0.006, 0.012, 0.27]], 0.0055, 12, 4) },
    { geo: G.tube([[0.002, 0.013, 0.09], [0.045, 0.016, 0.125], [0.075, 0.014, 0.185]], 0.004, 9, 4) },
    { geo: G.tube([[-0.002, 0.013, 0.13], [-0.04, 0.014, 0.165], [-0.06, 0.012, 0.215]], 0.0036, 9, 4) },
  ], twigMat, 'fir-twig', { parent: fir });
  const needleGeo = new THREE.ConeGeometry(0.0042, 0.052, 4, 1); needleGeo.translate(0, 0.026, 0); const rngN = makeRng(2027); const needles = [];
  const stems = [
    { ax: 0, ay: 0, az: 0.015, bx: 0.004, by: 0.014, bz: 0.265, n: 22 },
    { ax: 0.002, ay: 0.013, az: 0.09, bx: 0.075, by: 0.014, bz: 0.185, n: 10 },
    { ax: -0.002, ay: 0.013, az: 0.13, bx: -0.06, by: 0.012, bz: 0.215, n: 8 },
  ];
  for (const st of stems) {
    for (let i = 0; i < st.n; i += 1) {
      const u = (i + 0.5) / st.n; const px = st.ax + (st.bx - st.ax) * u, py = st.ay + (st.by - st.ay) * u, pz = st.az + (st.bz - st.az) * u; const side = i % 2 === 0 ? 1 : -1;
      const ang = Math.atan2(st.bx - st.ax, st.bz - st.az) + side * (0.72 + rngN() * 0.28);
      needles.push({ pos: [px, py, pz], rot: [side * 0.42 - 0.15, ang, side * 0.22], scale: [1, 0.72 + u * 0.4, 1], color: i % 3 === 0 ? 0x31533a : (i % 3 === 1 ? 0x3e6345 : 0x27452f) });
    }
  }
  instanced(needleGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }), needles, { parent: fir, name: 'fir-needles' });
  // --- Упавшая мишура ---
  const tinselMat = new THREE.MeshStandardMaterial({ color: 0xd9b25f, metalness: 0.85, roughness: 0.28, emissive: 0x3a2809, emissiveIntensity: 0.5 });
  merged([
    { geo: G.tube([[3.84, 0.012, 2.325], [3.92, 0.013, 2.29], [4.03, 0.011, 2.33], [4.13, 0.013, 2.31], [4.22, 0.012, 2.31], [4.31, 0.012, 2.275], [4.40, 0.011, 2.26], [4.49, 0.012, 2.275]], 0.007, 30, 4) },
    { geo: G.tube([[3.31, 0.011, 2.30], [3.38, 0.013, 2.255], [3.45, 0.011, 2.28], [3.53, 0.012, 2.265], [3.59, 0.011, 2.28]], 0.0065, 18, 4) },
  ], tinselMat, 'floor-tinsel', { parent: bits });
  return { group: bits };
}
// ---------------------------------------------------------------------------
// Подсчёт статистики (для QA и отчёта).
function countStats(root) {
  let meshes = 0, instancedMeshes = 0, sprites = 0, lights = 0, tris = 0, calls = 0;
  root.traverse((o) => {
    if (o.isLight) lights += 1;
    if (o.isSprite) { sprites += 1; calls += 1; tris += 2; return; }
    if (o.isMesh) {
      if (o.isInstancedMesh) { instancedMeshes += 1; calls += 1; } else { meshes += 1; calls += 1; }
      const g = o.geometry;
      if (g) {
        const n = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); tris += n * (o.isInstancedMesh ? o.count : 1);
      }
    }
  });
  return { objects: meshes + instancedMeshes + sprites, meshes, instancedMeshes, sprites, lights, drawCalls: calls, triangles: Math.round(tris) };
}
// ===========================================================================
// Сборка уголка и анимация.
// ===========================================================================
export function createCatCorner(ctx) {
  const root = new THREE.Group(); root.name = 'cat-corner'; const armchair = buildArmchair(ctx); root.add(armchair.group); const cat = buildCat(ctx); armchair.group.add(cat.group);
  const table = buildSideTable(ctx); root.add(table.group); const lamp = buildFloorLamp(ctx); root.add(lamp.group); const bits = buildFloorBits(ctx); root.add(bits.group);
  // Поэтому создадим их отдельно здесь, в локальных координатах корня.
  blobShadow(1.55, 1.35, 0.30, { x: ARMCHAIR.x + 0.03, y: 0.0105, z: ARMCHAIR.z, parent: root });
  blobShadow(0.62, 0.62, 0.30, { x: SIDE_TABLE.x + 0.02, y: 0.0115, z: SIDE_TABLE.z + 0.01, parent: root });
  blobShadow(0.62, 0.62, 0.32, { x: FLOOR_LAMP.x, y: 0.0125, z: FLOOR_LAMP.z, parent: root });
  // Круг мягкого света у торшера чуть покачивается вместе с пламенем.
  const haloBase = 0.42, coreBase = 0.65; let petSmooth = 0;
  function update(t, dt, state) {
    const s = state || {}; const step = clamp(dt || 0, 0, 0.1);
    // --- Кот: медленное дыхание (≈0.31 Гц) ---
    const breath = Math.sin(t * TAU * 0.31); cat.body.scale.set(1 + 0.006 * breath, 1 + 0.020 * breath, 1 + 0.008 * breath); cat.headPivot.position.y = 0.10 + 0.004 * breath;
    // Поглаживание: 2.4 с мягкого «урчания», повторный клик перезапускает.
    const since = (typeof s.catPettedAt === 'number' && s.catPettedAt >= 0) ? t - s.catPettedAt : -1; const active = since >= 0 && since < 2.4;
    const env = active ? smoothstep(0, 0.18, since) * (1 - smoothstep(2.02, 2.4, since)) : 0; petSmooth = env;
    // Голова чуть приподнимается и склоняется набок; корпус мягко «урчит».
    const lift = env * (0.55 + 0.45 * smoothstep(0, 0.5, since)); cat.headPivot.rotation.x = -0.10 * lift + 0.008 * Math.sin(t * 0.7 + 0.4);
    cat.headPivot.rotation.z = 0.055 * env * Math.sin(since * 2.3) + 0.012 * Math.sin(t * 0.41); cat.headPivot.rotation.y = 0.18 + 0.035 * env * Math.sin(since * 1.7);
    cat.headPivot.position.x = 0.025 + 0.005 * env * Math.sin(since * 2.0); const purr = env * Math.sin(since * TAU * 11.5); cat.group.position.x = cat.baseX + 0.0016 * purr;
    cat.group.position.y = cat.baseY + 0.0008 * env * Math.sin(since * TAU * 13.0); cat.body.scale.y *= 1 + 0.005 * env * Math.sin(since * TAU * 12.0);
    // Уши: лёгкое подрагивание при поглаживании + редкие сонные подёргивания.
    const tw = (at) => Math.exp(-Math.pow((since - at) / 0.075, 2)); const idleR = Math.exp(-Math.pow((((t + 0.9) % 7.2) - 0.35) / 0.075, 2));
    const idleL = Math.exp(-Math.pow((((t + 3.4) % 9.1) - 0.4) / 0.07, 2)); cat.earL.rotation.z = 0.26 + 0.085 * idleL + env * (0.22 * tw(0.30) - 0.08 * tw(0.9));
    cat.earR.rotation.z = -0.26 - 0.075 * idleR - env * (0.24 * tw(0.58) + 0.10 * tw(1.28)); cat.earL.rotation.x = -0.04 + env * 0.06 * tw(0.3);
    cat.earR.rotation.x = -0.04 - env * 0.05 * tw(0.58);
    // Хвост: сонное покачивание кончика.
    cat.tail.rotation.y = 0.10 * env * Math.sin(since * 2.5) + 0.018 * Math.sin(t * 0.55); cat.tail.rotation.x = 0.05 * env * Math.sin(since * 3.0 + 0.6);
    // Сердечки и «мур».
    for (let i = 0; i < cat.fx.length; i += 1) {
      const f = cat.fx[i]; const local = since - f.delay; const live = active && local >= 0 && local <= f.life; f.sprite.visible = live;
      if (live) {
        const p = clamp(local / f.life, 0, 1); const a = Math.pow(Math.sin(Math.PI * p), 0.7); f.sprite.material.opacity = a * f.alpha;
        f.sprite.position.set(f.bx + Math.sin(p * 4.2 + i * 1.7) * 0.022, f.by + p * 0.24, f.bz + Math.cos(p * 3.2 + i) * 0.012); const sz = f.size * (0.72 + 0.38 * Math.sin(Math.PI * p));
        f.sprite.scale.set(sz * f.aspect, sz, 1);
      }
    }
    // --- Торшер: тёплое «дыхание» лампы (без резких скачков) ---
    const breathe = 0.55 * Math.sin(t * 1.05) + 0.24 * Math.sin(t * 2.55 + 1.2) + 0.12 * Math.sin(t * 4.1 + 0.4); const lum = lamp.baseIntensity + breathe; lamp.light.intensity = lum;
    const k = lum / lamp.baseIntensity; lamp.shadeMat.emissiveIntensity = 0.72 * k; lamp.halo.material.opacity = haloBase * (0.94 + 0.06 * breathe);
    lamp.core.material.opacity = coreBase * (0.93 + 0.07 * breathe); lamp.washMat.opacity = 0.20 * (0.92 + 0.08 * breathe); lamp.poolMat.opacity = 0.15 * (0.92 + 0.08 * breathe);
  }
  update(0, 0, ctx.state || {}); const stats = countStats(root); root.userData.stats = stats; return { group: root, update, stats };
}
export default { createCatCorner };
