// miniNewYear · js/world/effects.js
// Атмосфера сцены: снег за балконным стеклом, снежная дымка в приоткрытой двери,
// пылинки в тёплом свете, пар над горячими блюдами, конфетти на тост и короткий
// золотой всплеск на Новый год. Всё детерминировано (makeRng), без DOM в кадре,
// без новых источников света и без создания материалов/геометрий в update().
//
// createEffects(ctx) -> { group, update(t, dt, state), stats, dispose() }
//   group НЕ добавляется в сцену — это делает main.js.
//   ctx = { THREE, scene, camera, renderer, state, materials, textures, quality, palette }
//
// Бюджет: 3 draw call в покое, максимум 6 (снег + дымка + пыль + пар + конфетти + искры).
// Позиции и тайминги привязаны к config.js (TABLE.dishes, TABLE.topY).

import * as THREE from 'three';
import { makeRng, rngRange, clamp, TAU, easeOutCubic, damp, canvasTexture } from '../core/kit.js';
import { TABLE, COLORS } from '../config.js';

// ----- Лимиты и области ------------------------------------------------------
const SNOW_COUNT = 220;          // снег за стеклом: 180–240
const SNOW_OPEN_COUNT = 28;      // снежная дымка в проёме: 20–35
const DUST_COUNT = 76;           // пылинки: 60–90
const CONFETTI_COUNT = 132;      // пластинки конфетти: <= 140
const SPARK_COUNT = 46;          // золотые искры на новый год
const CONFETTI_SETTLE_AT = 5.5;  // к этому моменту всё лежит (с
const SPARK_LIFE = 1.75;         // длительность вспышки, с

const SNOW_REGION = { x0: 1.92, x1: 5.28, y0: 0.65, y1: 3.1, z0: -6.4, z1: -5.75 };
const OPEN_REGION = { x0: 2.62, x1: 3.38, y0: 0.92, y1: 2.15 };
const TABLE_BOUNDS = {
  x0: TABLE.cx - TABLE.width / 2, x1: TABLE.cx + TABLE.width / 2,
  z0: TABLE.cz - TABLE.depth / 2, z1: TABLE.cz + TABLE.depth / 2,
};
const TABLE_TOP_Y = TABLE.topY;          // 0.78
const FLOOR_Y = 0.022;

// Блюда, над которыми поднимается пар: центры — из TABLE.dishes, высота — topY + 0.16…0.28.
const STEAM_DISHES = [
  { x: TABLE.dishes.olivier[0], y: TABLE.topY + 0.22, z: TABLE.dishes.olivier[1] },
  { x: TABLE.dishes.chicken[0], y: TABLE.topY + 0.27, z: TABLE.dishes.chicken[1] },
  { x: TABLE.dishes.mash[0], y: TABLE.topY + 0.20, z: TABLE.dishes.mash[1] },
];
const STEAM_PER_STREAM = 4;              // 3 струйки × 4 = 12 точек в одном Points
const STEAM_COUNT = STEAM_DISHES.length * STEAM_PER_STREAM;

// Конфетти: золото / алое / хвоя / крем (палитра из config.js).
const CONFETTI_WHEEL = [
  [COLORS.goldHi, 0.2], [COLORS.gold, 0.14], [COLORS.redHi, 0.2], [COLORS.red, 0.1],
  [COLORS.pineHi, 0.15], [COLORS.pine, 0.07], [COLORS.cream, 0.14],
];

// ---------------------------------------------------------------------------
// Шейдеры. Все частицы — gl.POINTS: один draw call на систему, анимация на GPU.
// В конце фрагментных шейдеров — те же tonemapping/colorspace, что у встроенных материалов.
const SNOW_VERT = `
uniform float uTime;
uniform float uPixelScale;
uniform float uOpacity;
uniform float uSway;
attribute float aSeed;
attribute float aSize;
attribute float aSpeed;
attribute float aAlpha;
attribute float aPhase;
varying float vAlpha;
varying float vTone;

void main() {
  float h = 2.45;
  float fall = mod(position.y - 0.65 - uTime * aSpeed + aPhase * h, h);
  float y = 0.65 + fall;
  float swayA = sin(uTime * (0.22 + aSeed * 0.30) + aPhase * 6.2831);
  float swayB = sin(uTime * 0.11 + aPhase * 19.0);
  float x = position.x + (swayA * 0.055 + swayB * 0.04) * uSway;
  float z = position.z + sin(uTime * 0.17 + aPhase * 8.0) * 0.04 * uSway;
  vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
  gl_Position = projectionMatrix * mv;
  float edge = smoothstep(0.0, 0.36, y - 0.65) * smoothstep(0.0, 0.36, 3.1 - y);
  float ps = aSize * uPixelScale / max(0.5, -mv.z);
  gl_PointSize = clamp(ps, 1.0, 26.0);
  vAlpha = aAlpha * edge * uOpacity * (0.45 + 0.55 * smoothstep(0.0, 1.6, ps));
  vTone = aSeed;
}
`;

const SNOW_FRAG = `
uniform vec3 uColorA;
uniform vec3 uColorB;
varying float vAlpha;
varying float vTone;

void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q);
  if (d > 0.5) discard;
  float core = smoothstep(0.5, 0.0, d);
  float a = core * core * (0.7 + 0.3 * core);
  vec3 col = mix(uColorA, uColorB, vTone);
  gl_FragColor = vec4(col, a * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Снежная дымка, влетающая в комнату через приоткрытую створку (z: -3.12 -> -1.55).
const SNOW_OPEN_VERT = `
uniform float uTime;
uniform float uPixelScale;
uniform float uOpacity;
uniform float uAmp;
attribute float aSeed;
attribute float aSize;
attribute float aAlpha;
attribute float aPhase;
attribute float aSpeed;
varying float vAlpha;
varying float vTone;

void main() {
  float life = fract(aPhase + uTime * aSpeed);
  float z = mix(-3.12, -1.55, life);
  float x = position.x + (sin(life * 5.2 + aSeed * 18.0) * 0.12 + sin(uTime * 0.5 + aSeed * 9.0) * 0.035) * uAmp;
  float y = position.y - life * (0.12 + aSeed * 0.2) + sin(life * 4.0 + aSeed * 11.0) * 0.07 * uAmp;
  vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
  gl_Position = projectionMatrix * mv;
  float env = smoothstep(0.0, 0.16, life) * (1.0 - smoothstep(0.68, 1.0, life));
  float ps = aSize * uPixelScale / max(0.5, -mv.z);
  gl_PointSize = clamp(ps, 1.0, 30.0);
  vAlpha = aAlpha * env * uOpacity * (0.45 + 0.55 * smoothstep(0.0, 1.6, ps));
  vTone = aSeed;
}
`;

// Пылинки: аддитивные тёплые точки, медленный дрейф и мерцание.
const DUST_VERT = `
uniform float uTime;
uniform float uPixelScale;
uniform float uOpacity;
uniform float uDrift;
attribute float aSeed;
attribute float aSize;
attribute float aAlpha;
attribute float aPhase;
varying float vAlpha;
varying vec3 vTint;

void main() {
  vec3 p = position;
  p.x += (sin(uTime * 0.09 + aPhase * 6.2831) * 0.07 + sin(uTime * 0.23 + aPhase * 15.0) * 0.022) * uDrift;
  p.y += sin(uTime * 0.07 + aPhase * 9.0) * 0.055 * uDrift;
  p.z += cos(uTime * 0.08 + aPhase * 11.0) * 0.055 * uDrift;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.58 + 0.42 * sin(uTime * (0.5 + aSeed * 0.9) + aPhase * 20.0);
  vAlpha = aAlpha * uOpacity * (0.4 + 0.6 * tw);
  vTint = mix(vec3(1.0, 0.62, 0.30), vec3(1.0, 0.84, 0.60), aSeed);
  gl_PointSize = clamp(aSize * uPixelScale / max(0.5, -mv.z), 1.0, 12.0);
}
`;

const DUST_FRAG = `
varying float vAlpha;
varying vec3 vTint;

void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q);
  if (d > 0.5) discard;
  float core = smoothstep(0.5, 0.0, d);
  float a = pow(core, 2.4);
  gl_FragColor = vec4(vTint * (0.6 + 0.6 * core), a * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Пар: мягкие точки-спрайты с canvas-текстурой; поднимаются, расширяются, тают.
const STEAM_VERT = `
uniform float uTime;
uniform float uPixelScale;
uniform float uOpacity;
uniform float uAmp;
attribute float aSeed;
attribute float aSize;
attribute float aLife;
attribute float aAlpha;
attribute float aPhase;
varying float vAlpha;

void main() {
  float rate = 0.15 + aSeed * 0.055;
  float life = fract(uTime * rate + aLife);
  vec3 p = position;
  p.y += life * (0.26 + aSeed * 0.10);
  p.x += (sin(life * 5.2 + aPhase * 6.2831 + aSeed * 8.0) * (0.014 + 0.045 * life) + sin(uTime * 0.55 + aPhase * 13.0) * 0.012) * uAmp;
  p.z += cos(life * 4.0 + aPhase * 5.0) * (0.008 + 0.03 * life) * uAmp;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float env = smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.42, 1.0, life));
  vAlpha = aAlpha * env * uOpacity;
  float ps = aSize * (0.6 + life * 0.95) * uPixelScale / max(0.5, -mv.z);
  gl_PointSize = clamp(ps, 2.0, 128.0);
}
`;

const STEAM_FRAG = `
uniform sampler2D uMap;
uniform vec3 uColor;
varying float vAlpha;

void main() {
  float a = texture2D(uMap, gl_PointCoord).a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Золотые искры после полуночи: короткий разлёт из-под потолка над столом.
const SPARK_VERT = `
uniform float uAge;
uniform float uPixelScale;
attribute vec3 aDir;
attribute float aSpeed;
attribute float aSeed;
attribute float aSize;
varying float vAlpha;

void main() {
  float age = max(0.0, uAge - aSeed * 0.14);
  float drag = 1.0 - 0.28 * age;
  vec3 p = vec3(0.75, 2.34, 0.35) + aDir * aSpeed * age * drag + vec3(0.0, -0.52 * age * age, 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float l = clamp(age / 1.6, 0.0, 1.0);
  float on = step(0.001, age) * (1.0 - smoothstep(0.6, 1.6, age));
  float tw = 0.5 + 0.5 * sin(age * 28.0 + aSeed * 40.0);
  vAlpha = on * (0.45 + 0.55 * tw);
  gl_PointSize = clamp(aSize * (1.0 - 0.3 * l) * uPixelScale / max(0.5, -mv.z), 1.0, 24.0);
}
`;

const SPARK_FRAG = `
uniform vec3 uColor;
varying float vAlpha;

void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q);
  if (d > 0.5) discard;
  float core = smoothstep(0.5, 0.0, d);
  float a = core * core * (0.55 + 0.45 * core);
  gl_FragColor = vec4(uColor * (0.85 + 0.5 * core), a * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const _dummy = new THREE.Object3D();
const _sizeV2 = new THREE.Vector2();
const PI = Math.PI;

// ---------------------------------------------------------------------------
export function createEffects(ctx = {}) {
  const { renderer, camera } = ctx;
  const palette = ctx.palette || COLORS;
  const rng = makeRng(20270101);
  // prefers-reduced-motion может прийти через quality; амплитуды дрейфа уменьшаем.
  const q = ctx.quality;
  const soft = !!(q && typeof q === 'object' && (q.reducedMotion || q.reduced || q.motion === 'reduced' || q.motion === 'low'));
  const motion = soft ? 0.6 : 1;

  const group = new THREE.Group();
  group.name = 'effects';

  function setAttr(geo, name, arr, size = 1) {
    geo.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }

  // ===== 1. Снег за балконным стеклом (220 точек, шейдер) ===================
  const snowGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(SNOW_COUNT * 3);
    const seed = new Float32Array(SNOW_COUNT), size = new Float32Array(SNOW_COUNT);
    const speed = new Float32Array(SNOW_COUNT), alpha = new Float32Array(SNOW_COUNT), phase = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i += 1) {
      pos[i * 3] = rngRange(rng, SNOW_REGION.x0, SNOW_REGION.x1);
      pos[i * 3 + 1] = rngRange(rng, SNOW_REGION.y0, SNOW_REGION.y1);
      pos[i * 3 + 2] = rngRange(rng, SNOW_REGION.z0, SNOW_REGION.z1);
      seed[i] = rng();
      size[i] = 0.011 + Math.pow(rng(), 1.6) * 0.029;        // 1–4 см в мировых единицах
      speed[i] = rngRange(rng, 0.085, 0.235);                  // медленное падение, м/с
      alpha[i] = rngRange(rng, 0.3, 0.86);
      phase[i] = rng();
    }
    setAttr(snowGeo, 'position', pos, 3); setAttr(snowGeo, 'aSeed', seed); setAttr(snowGeo, 'aSize', size);
    setAttr(snowGeo, 'aSpeed', speed); setAttr(snowGeo, 'aAlpha', alpha); setAttr(snowGeo, 'aPhase', phase);
  }
  const snowMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPixelScale: { value: 2200 }, uOpacity: { value: 0.88 }, uSway: { value: motion },
      uColorA: { value: new THREE.Color(palette.ice ?? COLORS.ice) },
      uColorB: { value: new THREE.Color(palette.white ?? COLORS.white) },
    },
    vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending,
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.name = 'fx-snow-outside'; snow.frustumCulled = false; snow.renderOrder = -1;
  group.add(snow);

  // ===== 2. Снежная дымка в приоткрытой балконной двери (28 точек) ==========
  const openGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(SNOW_OPEN_COUNT * 3);
    const seed = new Float32Array(SNOW_OPEN_COUNT), size = new Float32Array(SNOW_OPEN_COUNT);
    const speed = new Float32Array(SNOW_OPEN_COUNT), alpha = new Float32Array(SNOW_OPEN_COUNT), phase = new Float32Array(SNOW_OPEN_COUNT);
    for (let i = 0; i < SNOW_OPEN_COUNT; i += 1) {
      pos[i * 3] = rngRange(rng, OPEN_REGION.x0, OPEN_REGION.x1);
      pos[i * 3 + 1] = rngRange(rng, OPEN_REGION.y0, OPEN_REGION.y1);
      pos[i * 3 + 2] = -3.12;
      seed[i] = rng();
      size[i] = rngRange(rng, 0.018, 0.048);
      speed[i] = rngRange(rng, 0.085, 0.17);                   // цикл 6–12 с, очень плавно
      alpha[i] = rngRange(rng, 0.2, 0.5);
      phase[i] = rng();
    }
    setAttr(openGeo, 'position', pos, 3); setAttr(openGeo, 'aSeed', seed); setAttr(openGeo, 'aSize', size);
    setAttr(openGeo, 'aSpeed', speed); setAttr(openGeo, 'aAlpha', alpha); setAttr(openGeo, 'aPhase', phase);
  }
  const openMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPixelScale: { value: 2200 }, uOpacity: { value: 0 }, uAmp: { value: motion },
      uColorA: { value: new THREE.Color(palette.ice ?? COLORS.ice) },
      uColorB: { value: new THREE.Color(palette.white ?? COLORS.white) },
    },
    vertexShader: SNOW_OPEN_VERT, fragmentShader: SNOW_FRAG,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending,
  });
  const snowOpen = new THREE.Points(openGeo, openMat);
  snowOpen.name = 'fx-snow-open'; snowOpen.frustumCulled = false; snowOpen.renderOrder = 2; snowOpen.visible = false;
  group.add(snowOpen);

  // ===== 3. Пылинки в тёплом свете (76 аддитивных точек) =====================
  const dustGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(DUST_COUNT * 3);
    const seed = new Float32Array(DUST_COUNT), size = new Float32Array(DUST_COUNT);
    const alpha = new Float32Array(DUST_COUNT), phase = new Float32Array(DUST_COUNT);
    const zones = [
      { n: 30, x0: -0.58, x1: 2.16, y0: 0.88, y1: 1.95, z0: -0.42, z1: 1.05, w: 1.0 },   // над столом
      { n: 24, x0: -2.05, x1: -0.68, y0: 0.5, y1: 2.42, z0: -2.85, z1: -1.5, w: 0.92 }, // у ёлки
      { n: 22, x0: 3.82, x1: 4.68, y0: 0.56, y1: 2.08, z0: -0.48, z1: 0.5, w: 0.95 },  // у торшера
    ];
    let di = 0;
    for (const z of zones) {
      for (let k = 0; k < z.n && di < DUST_COUNT; k += 1, di += 1) {
        pos[di * 3] = rngRange(rng, z.x0, z.x1);
        pos[di * 3 + 1] = rngRange(rng, z.y0, z.y1);
        pos[di * 3 + 2] = rngRange(rng, z.z0, z.z1);
        seed[di] = rng();
        size[di] = rngRange(rng, 0.007, 0.016);
        alpha[di] = rngRange(rng, 0.16, 0.44) * z.w;
        phase[di] = rng();
      }
    }
    setAttr(dustGeo, 'position', pos, 3); setAttr(dustGeo, 'aSeed', seed); setAttr(dustGeo, 'aSize', size);
    setAttr(dustGeo, 'aAlpha', alpha); setAttr(dustGeo, 'aPhase', phase);
  }
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixelScale: { value: 2200 }, uOpacity: { value: 0.92 }, uDrift: { value: motion } },
    vertexShader: DUST_VERT, fragmentShader: DUST_FRAG,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: true,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.name = 'fx-dust'; dust.frustumCulled = false; dust.renderOrder = 8;
  group.add(dust);

  // ===== 4. Пар над блюдами: 3 струйки × 4 мягких облачка ====================
  // Текстура — облачко из нескольких радиальных градиентов (только альфа, без цвета).
  const steamTex = canvasTexture(64, 64, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const tr = makeRng(0x57ea);
    for (let i = 0; i < 6; i += 1) {
      const cx = 32 + (tr() - 0.5) * 24, cy = 32 + (tr() - 0.5) * 24, rad = 11 + tr() * 12;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.28)');
      gr.addColorStop(0.55, 'rgba(255,255,255,0.1)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.fill();
    }
    const core = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    core.addColorStop(0, 'rgba(255,255,255,0.34)');
    core.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = core; g.fillRect(0, 0, W, H);
  }, { srgb: false, name: 'fx-steam-wisp' });
  steamTex.wrapS = steamTex.wrapT = THREE.ClampToEdgeWrapping;

  const steamGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(STEAM_COUNT * 3);
    const seed = new Float32Array(STEAM_COUNT), size = new Float32Array(STEAM_COUNT);
    const life = new Float32Array(STEAM_COUNT), alpha = new Float32Array(STEAM_COUNT), phase = new Float32Array(STEAM_COUNT);
    let si = 0;
    for (const dish of STEAM_DISHES) {
      for (let k = 0; k < STEAM_PER_STREAM; k += 1, si += 1) {
        pos[si * 3] = dish.x + (rng() - 0.5) * 0.07;
        pos[si * 3 + 1] = dish.y + rng() * 0.025;
        pos[si * 3 + 2] = dish.z + (rng() - 0.5) * 0.05;
        seed[si] = rng();
        size[si] = rngRange(rng, 0.16, 0.26);                 // мировой диаметр облачка
        life[si] = (k / STEAM_PER_STREAM + rng() * 0.12) % 1; // струйки сдвинуты по фазе
        alpha[si] = rngRange(rng, 0.55, 1.0);
        phase[si] = rng();
      }
    }
    setAttr(steamGeo, 'position', pos, 3); setAttr(steamGeo, 'aSeed', seed); setAttr(steamGeo, 'aSize', size);
    setAttr(steamGeo, 'aLife', life); setAttr(steamGeo, 'aAlpha', alpha); setAttr(steamGeo, 'aPhase', phase);
  }
  const steamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPixelScale: { value: 2200 }, uOpacity: { value: 0.5 }, uAmp: { value: motion },
      uMap: { value: steamTex }, uColor: { value: new THREE.Color(palette.cream ?? COLORS.cream) },
    },
    vertexShader: STEAM_VERT, fragmentShader: STEAM_FRAG,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending,
  });
  const steam = new THREE.Points(steamGeo, steamMat);
  steam.name = 'fx-steam'; steam.frustumCulled = false; steam.renderOrder = 5;
  group.add(steam);

  // ===== 5. Конфетти на тост: 132 пластинки, InstancedMesh, аналитическая физика ======
  const confettiGeo = new THREE.PlaneGeometry(0.03, 0.048, 2, 2);
  {
    // Лёгкий изгиб, чтобы при вращении пластинки ловили блик, а не были плоскими.
    const p = confettiGeo.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      p.setZ(i, 0.0048 * Math.cos(p.getX(i) * 95) * Math.cos(p.getY(i) * 70));
    }
    confettiGeo.computeVertexNormals();
  }
  const confettiMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.42, metalness: 0.12, side: THREE.DoubleSide,
    envMapIntensity: 1.1, emissive: 0x1a1208, emissiveIntensity: 0.5,
  });
  const confetti = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
  confetti.name = 'fx-confetti';
  confetti.frustumCulled = false; confetti.castShadow = false; confetti.receiveShadow = false;
  confetti.visible = false;
  confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(confetti);

  // Статические параметры каждой пластинки (считаются один раз, без аллокаций в кадре).
  const CF = {
    x0: new Float32Array(CONFETTI_COUNT), y0: new Float32Array(CONFETTI_COUNT), z0: new Float32Array(CONFETTI_COUNT),
    delay: new Float32Array(CONFETTI_COUNT), vx: new Float32Array(CONFETTI_COUNT), vz: new Float32Array(CONFETTI_COUNT),
    vy: new Float32Array(CONFETTI_COUNT), g: new Float32Array(CONFETTI_COUNT),
    amp: new Float32Array(CONFETTI_COUNT), freq: new Float32Array(CONFETTI_COUNT),
    phase: new Float32Array(CONFETTI_COUNT), zphase: new Float32Array(CONFETTI_COUNT),
    rx: new Float32Array(CONFETTI_COUNT), ry: new Float32Array(CONFETTI_COUNT), rz: new Float32Array(CONFETTI_COUNT),
    sx: new Float32Array(CONFETTI_COUNT), sy: new Float32Array(CONFETTI_COUNT), sz: new Float32Array(CONFETTI_COUNT),
    scale: new Float32Array(CONFETTI_COUNT), tLand: new Float32Array(CONFETTI_COUNT),
    landX: new Float32Array(CONFETTI_COUNT), landY: new Float32Array(CONFETTI_COUNT), landZ: new Float32Array(CONFETTI_COUNT),
    yaw: new Float32Array(CONFETTI_COUNT), tilt: new Float32Array(CONFETTI_COUNT),
  };
  let confettiMaxLand = 0;
  {
    const col = new THREE.Color();
    for (let i = 0; i < CONFETTI_COUNT; i += 1) {
      const x0 = rngRange(rng, 0.1, 2.1), z0 = rngRange(rng, -0.2, 1.1), y0 = rngRange(rng, 2.55, 3.08);
      const delay = rng() * 0.26;
      const vx = (rng() - 0.5) * 0.5, vz = (rng() - 0.45) * 0.42;
      const vy = 0.12 + rng() * 0.72, g = 0.82 + rng() * 0.5;
      const amp = 0.035 + rng() * 0.055, freq = 2.0 + rng() * 2.4;
      const phase = rng() * TAU, zphase = rng() * TAU;
      CF.x0[i] = x0; CF.y0[i] = y0; CF.z0[i] = z0; CF.delay[i] = delay;
      CF.vx[i] = vx; CF.vz[i] = vz; CF.vy[i] = vy; CF.g[i] = g;
      CF.amp[i] = amp; CF.freq[i] = freq; CF.phase[i] = phase; CF.zphase[i] = zphase;
      CF.rx[i] = rng() * TAU; CF.ry[i] = rng() * TAU; CF.rz[i] = rng() * TAU;
      CF.sx[i] = (rng() - 0.5) * 10; CF.sy[i] = (rng() - 0.5) * 7; CF.sz[i] = (rng() - 0.5) * 6;
      CF.scale[i] = 0.72 + rng() * 0.56;
      CF.yaw[i] = rng() * TAU; CF.tilt[i] = (rng() - 0.5) * 0.5;

      // Горизонтальная траектория: снос + нарастающее покачивание (тот же расчёт, что в update).
      const drift = (tau) => (1 - Math.exp(-tau * 1.4));
      const fx = (tau) => x0 + vx * tau + Math.sin(tau * freq + phase) * amp * drift(tau);
      const fz = (tau) => z0 + vz * tau + Math.cos(tau * freq * 0.83 + zphase) * amp * 0.7 * drift(tau);
      // Куда упадёт: сначала пробуем столешницу, иначе — пол.
      const yTable = TABLE_TOP_Y + 0.02;
      let tLand = (vy + Math.sqrt(vy * vy + 2 * g * (y0 - yTable))) / g;
      let lx = clamp(fx(tLand), -0.5, 2.45), lz = clamp(fz(tLand), -0.5, 1.25);
      let ly;
      const onTable = lx > TABLE_BOUNDS.x0 + 0.02 && lx < TABLE_BOUNDS.x1 - 0.02 && lz > TABLE_BOUNDS.z0 + 0.02 && lz < TABLE_BOUNDS.z1 - 0.02;
      if (onTable) {
        ly = yTable;
      } else {
        tLand = (vy + Math.sqrt(vy * vy + 2 * g * (y0 - FLOOR_Y))) / g;
        lx = clamp(fx(tLand), -0.5, 2.45); lz = clamp(fz(tLand), -0.5, 1.25);
        // Если на полу пластинка оказалась под столом — кладём её у переднего края.
        if (lx > TABLE_BOUNDS.x0 + 0.02 && lx < TABLE_BOUNDS.x1 - 0.02 && lz > TABLE_BOUNDS.z0 + 0.02 && lz < TABLE_BOUNDS.z1 - 0.02) lz = TABLE_BOUNDS.z1 + 0.04;
        ly = FLOOR_Y + 0.001 + rng() * 0.003;
      }
      CF.tLand[i] = tLand; CF.landX[i] = lx; CF.landY[i] = ly; CF.landZ[i] = lz;
      confettiMaxLand = Math.max(confettiMaxLand, delay + tLand);

      // Цвет: колесо золото/алый/хвоя/крем по весам (детерминированно).
      let pick = rng() * 1.0, acc = 0, hex = CONFETTI_WHEEL[0][0];
      for (const [h, w] of CONFETTI_WHEEL) { acc += w; if (pick <= acc) { hex = h; break; } }
      col.set(hex);
      confetti.setColorAt(i, col);
    }
    confetti.instanceColor.needsUpdate = true;
  }
  _dummy.rotation.order = 'YXZ';

  function updateConfetti(elapsed) {
    for (let i = 0; i < CONFETTI_COUNT; i += 1) {
      const tau = elapsed - CF.delay[i];
      if (tau <= 0) {
        // Ещё не вылетела: нулевой масштаб в стартовой точке.
        _dummy.position.set(CF.x0[i], CF.y0[i], CF.z0[i]);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.0001);
      } else if (tau < CF.tLand[i]) {
        const drift = 1 - Math.exp(-tau * 1.4);
        const f = Math.sin(tau * CF.freq[i] + CF.phase[i]) * CF.amp[i] * drift;
        const f2 = Math.cos(tau * CF.freq[i] * 0.83 + CF.zphase[i]) * CF.amp[i] * 0.7 * drift;
        _dummy.position.set(
          CF.x0[i] + CF.vx[i] * tau + f,
          CF.y0[i] + CF.vy[i] * tau - 0.5 * CF.g[i] * tau * tau,
          CF.z0[i] + CF.vz[i] * tau + f2,
        );
        _dummy.rotation.set(
          CF.rx[i] + CF.sx[i] * tau + f * 5.0,
          CF.ry[i] + CF.sy[i] * tau,
          CF.rz[i] + CF.sz[i] * tau,
        );
        _dummy.scale.setScalar(CF.scale[i] * easeOutCubic(clamp(tau / 0.14, 0, 1)));
      } else {
        // Лежит на столе или на полу: плашмя, с маленьким наклоном и случайным поворотом.
        _dummy.position.set(CF.landX[i], CF.landY[i], CF.landZ[i]);
        _dummy.rotation.set(-PI / 2 + CF.tilt[i], CF.yaw[i], 0);
        _dummy.scale.setScalar(CF.scale[i]);
      }
      _dummy.updateMatrix();
      confetti.setMatrixAt(i, _dummy.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  }

  // ===== 6. Золотые искры после полуночи (46 аддитивных точек, шейдер) ========
  const sparkGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(SPARK_COUNT * 3), dir = new Float32Array(SPARK_COUNT * 3);
    const speed = new Float32Array(SPARK_COUNT), seed = new Float32Array(SPARK_COUNT), size = new Float32Array(SPARK_COUNT);
    for (let i = 0; i < SPARK_COUNT; i += 1) {
      pos[i * 3] = 0.75; pos[i * 3 + 1] = 2.34; pos[i * 3 + 2] = 0.35;
      const dx = (rng() * 2 - 1) * 0.85, dy = 0.12 + rng() * 0.8, dz = (rng() * 2 - 1) * 0.55;
      const inv = 1 / Math.max(0.001, Math.hypot(dx, dy, dz));
      dir[i * 3] = dx * inv; dir[i * 3 + 1] = dy * inv; dir[i * 3 + 2] = dz * inv;
      speed[i] = rngRange(rng, 0.55, 1.75);
      seed[i] = rng(); size[i] = rngRange(rng, 0.018, 0.046);
    }
    setAttr(sparkGeo, 'position', pos, 3); setAttr(sparkGeo, 'aDir', dir, 3);
    setAttr(sparkGeo, 'aSpeed', speed); setAttr(sparkGeo, 'aSeed', seed); setAttr(sparkGeo, 'aSize', size);
  }
  const sparkMat = new THREE.ShaderMaterial({
    uniforms: {
      uAge: { value: -1 }, uPixelScale: { value: 2200 },
      uColor: { value: new THREE.Color(palette.goldHi ?? COLORS.goldHi) },
    },
    vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: true,
  });
  const sparkles = new THREE.Points(sparkGeo, sparkMat);
  sparkles.name = 'fx-sparkles'; sparkles.frustumCulled = false; sparkles.renderOrder = 9; sparkles.visible = false;
  group.add(sparkles);

  // ===== Состояние, статистика, update =======================================
  const confettiTris = ((confettiGeo.index ? confettiGeo.index.count : confettiGeo.attributes.position.count) / 3) * CONFETTI_COUNT;
  const stats = {
    snow: SNOW_COUNT, snowOpen: SNOW_OPEN_COUNT, dust: DUST_COUNT, steam: STEAM_COUNT, steamStreams: STEAM_DISHES.length,
    sprites: 0, confetti: CONFETTI_COUNT, sparkles: SPARK_COUNT,
    drawCalls: 3, triangles: confettiTris, points: SNOW_COUNT + DUST_COUNT + STEAM_COUNT,
    confettiMaxLand: Math.round(confettiMaxLand * 100) / 100,
    open: 0, confettiActive: false, confettiSettled: false, sparkleAge: -1,
  };

  let openLevel = 0;
  let lastToastAt = -2;
  let confettiDone = false;
  let newYearAt = -1;

  // Масштаб перевода метров в пиксели для gl_PointSize: высота буфера * proj[1][1] / 2.
  function pixelScale() {
    let h = 900;
    try {
      if (renderer && typeof renderer.getDrawingBufferSize === 'function') { renderer.getDrawingBufferSize(_sizeV2); h = _sizeV2.y || 900; }
      else if (renderer && renderer.domElement) h = renderer.domElement.height || 900;
    } catch (e) { h = 900; }
    const p = camera && camera.projectionMatrix ? Math.abs(camera.projectionMatrix.elements[5]) : 3.2;
    return h * 0.5 * (p || 3.2);
  }

  function update(t, dt, state) {
    const time = Number.isFinite(t) ? t : 0;
    const step = Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0.016));
    const s = state || ctx.state || {};
    const px = pixelScale();

    // --- время и масштаб точек для всех шейдеров ---
    snowMat.uniforms.uTime.value = time; snowMat.uniforms.uPixelScale.value = px;
    openMat.uniforms.uTime.value = time; openMat.uniforms.uPixelScale.value = px;
    dustMat.uniforms.uTime.value = time; dustMat.uniforms.uPixelScale.value = px;
    steamMat.uniforms.uTime.value = time; steamMat.uniforms.uPixelScale.value = px;
    sparkMat.uniforms.uPixelScale.value = px;

    // --- балконная дверь: плавно усиливаем снежную дымку ---
    openLevel = damp(openLevel, s.balconyOpen ? 1 : 0, 2.4, step);
    if (openLevel < 0.002) openLevel = 0;
    openMat.uniforms.uOpacity.value = openLevel * 0.92;
    snowOpen.visible = openLevel > 0.004;
    stats.open = Math.round(openLevel * 1000) / 1000;

    // --- конфетти: стартует при state.toastAt >= 0; при смене toastAt — сброс ---
    const toastAt = Number.isFinite(s.toastAt) ? s.toastAt : -1;
    if (toastAt >= 0) {
      if (toastAt !== lastToastAt) { lastToastAt = toastAt; confettiDone = false; }
      const elapsed = time - toastAt;
      if (elapsed >= 0) {
        confetti.visible = true;
        if (!confettiDone) {
          updateConfetti(Math.min(elapsed, CONFETTI_SETTLE_AT));
          if (elapsed >= CONFETTI_SETTLE_AT) confettiDone = true;
        }
      } else {
        confetti.visible = false;
      }
    } else {
      lastToastAt = -1; confettiDone = false; confetti.visible = false;
    }
    stats.confettiActive = confetti.visible;
    stats.confettiSettled = confettiDone;

    // --- золотые искры: короткий всплеск в момент state.newYear === true ---
    if (s.newYear) {
      if (newYearAt < 0) newYearAt = time;
      const age = time - newYearAt;
      if (age >= 0 && age <= SPARK_LIFE) {
        sparkles.visible = true;
        sparkMat.uniforms.uAge.value = age;
        stats.sparkleAge = Math.round(age * 100) / 100;
      } else {
        sparkles.visible = false;
        stats.sparkleAge = -1;
      }
    } else {
      newYearAt = -1; sparkles.visible = false; stats.sparkleAge = -1;
    }

    // --- фактическое число draw call этой системы ---
    let calls = 1;                                  // снег за стеклом
    if (snowOpen.visible) calls += 1;
    calls += 1;                                     // пылинки
    calls += 1;                                     // пар
    if (confetti.visible) calls += 1;
    if (sparkles.visible) calls += 1;
    stats.drawCalls = calls;
  }

  function dispose() {
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (m.map) m.map.dispose();
        if (m.uniforms && m.uniforms.uMap && m.uniforms.uMap.value) m.uniforms.uMap.value.dispose();
        m.dispose();
      }
    });
    if (group.parent) group.parent.remove(group);
  }

  return { group, update, stats, dispose };
}

export default createEffects;
