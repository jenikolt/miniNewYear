// miniNewYear · js/world/lighting.js
// Свет и отражения: тёплый ключевой прожектор с тенями, мягкая заливка,
// холодный контровой свет со стороны балкона и карта окружения для стекла/металла.
import * as THREE from 'three';

const T = THREE;

// Маленькая процедурная «комната» для отражений: тёплый низ, холодный верх,
// гирлянды-блики. PMREM превращает её в карту окружения.
function createEnvironment(renderer) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#0c121d');
  sky.addColorStop(0.34, '#1e2b3b');
  sky.addColorStop(0.52, '#5e4a36');
  sky.addColorStop(0.68, '#b47a43');
  sky.addColorStop(0.84, '#6f4528');
  sky.addColorStop(1, '#1a0f09');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
  const glow = (x, y, r, inner, mid) => {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, inner); rg.addColorStop(0.42, mid); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  // холодное окно справа
  glow(430, 88, 100, 'rgba(168,198,231,0.92)', 'rgba(120,150,190,0.34)');
  // тёплые источники: люстра над столом, ёлка, торшер, ТВ
  glow(90, 102, 82, 'rgba(255,208,144,0.95)', 'rgba(255,170,88,0.35)');
  glow(188, 122, 56, 'rgba(255,196,116,0.9)', 'rgba(255,160,80,0.28)');
  glow(310, 96, 74, 'rgba(255,206,140,0.9)', 'rgba(255,168,92,0.3)');
  glow(382, 132, 46, 'rgba(255,226,180,0.78)', 'rgba(255,180,100,0.2)');
  // гирлянды-искры
  for (let i = 0; i < 16; i += 1) {
    const x = 40 + ((i * 137) % 460), y = 140 + ((i * 53) % 70);
    glow(x, y, 12 + (i % 3) * 5, 'rgba(255,225,170,0.9)', 'rgba(255,190,110,0.25)');
  }
  const tex = new T.CanvasTexture(c);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  const pmrem = new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose(); pmrem.dispose();
  return rt;
}

export function createLighting(ctx) {
  const { scene, renderer } = ctx;
  const group = new T.Group(); group.name = 'lighting';
  const envRT = createEnvironment(renderer);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.48;
  scene.fog = new T.FogExp2(0x070a10, 0.0125);

  // 1. Мягкий рассеянный свет (не слишком яркий: тихая комната должна остаться тёмной)
  const hemi = new T.HemisphereLight(0xc8bba7, 0x1d1712, 0.36);
  hemi.name = 'hemi-fill'; group.add(hemi);

  // 2. Главный тёплый свет — прожектор от верхнего фронтального угла. Один источник с тенями.
  const key = new T.SpotLight(0xffc48a, 105, 24, 0.63, 0.92, 1.7);
  key.name = 'key-spot';
  key.position.set(2.2, 6.4, 5.4);
  key.target.position.set(0.55, 0.5, 0.0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.6; key.shadow.camera.far = 22;
  key.shadow.bias = -0.0007; key.shadow.normalBias = 0.028; key.shadow.radius = 4;
  group.add(key); group.add(key.target);

  // 3. Тёплый заполняющий свет над столом — без теней, мягко «поднимает» яства.
  const tableFill = new T.PointLight(0xffc07c, 13, 7.5, 2.0);
  tableFill.name = 'table-fill';
  tableFill.position.set(0.7, 2.55, 0.55);
  group.add(tableFill);

  // 4. Холодный контровой свет со стороны балкона: синий рефлекс на шторах и полу,
  //    рифма тёплому янтарю. Без теней.
  const rim = new T.DirectionalLight(0x8fb4df, 1.35);
  rim.name = 'cool-rim';
  rim.position.set(6.2, 5.5, -7.2);
  rim.target.position.set(2.6, 0.7, -1.0);
  group.add(rim); group.add(rim.target);

  // 5. Едва заметная подсветка дальней стены, чтобы стенка и ёлка не проваливались.
  const backGlow = new T.PointLight(0xffb06e, 5.5, 5.8, 2.0);
  backGlow.name = 'back-warm-fill';
  backGlow.position.set(-0.6, 2.45, -1.9);
  group.add(backGlow);

  let shadowsDirty = true;
  let darkFactor = 1; // зарезервировано под общий диммер (не используется по умолчанию)

  function refreshShadow() { shadowsDirty = true; }
  function update(t, dt, state) {
    // Очень деликатное «дыхание» заполняющего света: комната живая, но не мигает.
    const b = 1 + Math.sin(t * 0.55) * 0.025;
    tableFill.intensity = 13 * b * darkFactor;
    rim.intensity = 1.35 * (state.balconyOpen ? 1.25 : 1);
    if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }
  }

  return {
    group, update, refreshShadow,
    key, tableFill, rim, hemi, backGlow,
    environment: envRT,
    getStats: () => ({ lights: 5, shadowCasters: 1, shadowMap: '1024×1024', environment: 'PMREM 512' }),
  };
}

export default createLighting;
