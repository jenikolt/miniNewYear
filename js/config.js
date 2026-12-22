// miniNewYear · js/config.js
// Единая геометрия сцены: план квартиры, стол, свет и палитра.
// Все размеры — в метрах. Оси: +X вправо, +Y вверх, +Z к зрителю.

export const WORLD = {
  seed: 2027,
  room: { minX: -2.2, maxX: 4.8, minZ: -3.2, maxZ: 3.3, wallH: 2.85, wallT: 0.16, floorY: 0 },
  study: { minX: -6.0, maxX: -2.2, minZ: 0.2, maxZ: 3.3, wallH: 2.85, wallT: 0.16, floorY: 0 },
  balcony: { minX: 2.3, maxX: 4.8, minZ: -5.55, maxZ: -3.2, wallH: 2.85, sillH: 0.86, glassTop: 2.42, roofY: 2.7 },
  doorway: { z0: 1.42, z1: 2.62, height: 2.22 },
  balconyDoor: { x0: 2.48, x1: 4.52, height: 2.36, top: 2.36 },
  studyWindow: { x0: -5.72, x1: -4.72, y0: 1.16, y1: 2.26, z: 0.2 },
};

// Стол на 6 персон. Центр — (cx, cz), столешница на высоте topY.
export const TABLE = {
  cx: 0.75, cz: 0.25, topY: 0.78, width: 2.8, depth: 1.45,
  // places: центры тарелок, стулья и имена на карточках.
  seats: [
    { id: 'frontL', name: 'Оля', plate: [0.08, 0.79], chair: [0.08, 1.26], yaw: Math.PI, side: 'front' },
    { id: 'frontR', name: 'Дима', plate: [1.42, 0.79], chair: [1.42, 1.26], yaw: Math.PI, side: 'front' },
    { id: 'backL',  name: 'Нина', plate: [0.08, -0.29], chair: [0.08, -0.77], yaw: 0, side: 'back' },
    { id: 'backR',  name: 'Сергей', plate: [1.42, -0.29], chair: [1.42, -0.77], yaw: 0, side: 'back' },
    { id: 'headL',  name: 'Бабушка', plate: [-0.35, 0.25], chair: [-1.08, 0.25], yaw: Math.PI / 2, side: 'left' },
    { id: 'headR',  name: 'Дедушка', plate: [1.85, 0.25], chair: [2.58, 0.25], yaw: -Math.PI / 2, side: 'right' },
  ],
  // Бокалы для шампанского (уже наполнены). Строит table.js, анимирует по state.toastAt.
  flutes: [
    { id: 'frontL', pos: [0.34, 0.71] }, { id: 'frontR', pos: [1.16, 0.71] },
    { id: 'backL',  pos: [0.34, -0.22] }, { id: 'backR',  pos: [1.16, -0.22] },
    { id: 'headL',  pos: [-0.13, 0.46] }, { id: 'headR',  pos: [1.63, 0.46] },
  ],
  // Размещение блюд (центры, мировые X/Z) — зона ответственности feast.js.
  dishes: {
    olivier: [0.28, 0.30],
    chicken: [0.82, 0.36],
    mash: [1.32, 0.30],
    juice: [[1.42, -0.07], [1.54, 0.01], [1.62, 0.12]],
    bread: [0.55, -0.01],
    tangerines: [0.75, 0.80],
    pickles: [0.51, 0.58],
    sweets: [0.02, 0.54],
    champagne: [1.61, 0.71],
  },
  // Свободные пятачки для свечей/мелочей в table.js.
  candles: [[-0.51, 0.46], [2.02, 0.52]],
};

export const TREE = { x: -1.38, z: -2.28, baseY: 0.03, height: 2.5, radius: 0.86 };
export const WALL_UNIT = { x0: -0.58, x1: 1.58, top: 2.72, depth: 0.46, backZ: -3.2, tvX: 0.5, tvY: 1.66, tvW: 1.0, tvH: 0.6 };
export const ARMCHAIR = { x: 3.96, z: 1.55, yaw: -0.46, seatY: 0.43 };
export const SIDE_TABLE = { x: 4.38, z: 0.46, r: 0.25, topY: 0.56 };
export const FLOOR_LAMP = { x: 4.34, z: -0.12 };
export const LEAP = { rim: 0.12 };

// Тёплая палитра. Числа — для Three.js; строки — для CSS и canvas.
export const COLORS = {
  ink: 0x0d0b0a, warm: 0xffb45c, warmHi: 0xffd79b, amber: 0xff9d45, candle: 0xffc16b,
  cream: 0xf1e2c6, paper: 0xe8d6b6, gold: 0xd1a45b, goldHi: 0xf6d48f, brass: 0xb88745,
  red: 0x9e2d25, redHi: 0xd14f39, wine: 0x6f2226, pine: 0x1d3b2a, pineHi: 0x3f6d4b,
  ice: 0xa9c6e3, night: 0x101a2c, white: 0xf6f2e8, black: 0x121211, steel: 0x9aa0a3,
  wall: 0xb98659, wood: 0x6d4428, woodLight: 0xa36e3e, woodDark: 0x3c2416,
};

export const PALETTE_CSS = {
  night: '#090b12', gold: '#d9ad6a', cream: '#f3e5cc', red: '#b94233', pine: '#365943', ice: '#9bb9da',
};

// Начальные ракурсы: сферические координаты вокруг target (theta — азимут, phi — от вертикали).
export const VIEW_PRESETS = {
  overview: { target: [-0.62, 0.55, -0.35], theta: 0.22, phi: 1.02, radius: 17.2, fov: 34 },
  table:    { target: [0.75, 0.86, 0.32], theta: 0.33, phi: 0.92, radius: 5.7, fov: 33 },
  tree:     { target: [0.2, 1.5, -2.12], theta: 0.17, phi: 1.10, radius: 7.4, fov: 34 },
  balcony:  { target: [3.4, 1.15, -4.4], theta: 0.10, phi: 1.20, radius: 4.6, fov: 36 },
  study:    { target: [-4.1, 1.02, 1.1], theta: -0.12, phi: 1.04, radius: 5.6, fov: 34 },
  cat:      { target: [3.88, 0.8, 1.45], theta: 0.16, phi: 1.08, radius: 4.0, fov: 32 },
};

// Ракурс, к которому камера подлетает при выборе конкретной метки.
// (Вкладка ракурса возвращает более общий VIEW_PRESETS.)
export const FOCUS_PRESETS = {
  tree:      { target: [-1.05, 1.4, -2.05], theta: 0.13, phi: 1.13, radius: 4.8, fov: 34,
               mobile: { target: [-1.0, 1.35, -2.0], theta: 0.12, phi: 1.12, radius: 6.6, fov: 36 } },
  tv:        { target: [0.55, 1.58, -2.45], theta: 0.1, phi: 1.2, radius: 3.3, fov: 34,
               mobile: { target: [0.55, 1.58, -2.45], theta: 0.08, phi: 1.19, radius: 4.6, fov: 36 } },
  shelf:     { target: [0.9, 1.4, -2.35], theta: 0.18, phi: 1.16, radius: 4.35, fov: 34,
               mobile: { target: [0.82, 1.38, -2.35], theta: 0.16, phi: 1.16, radius: 5.9, fov: 36 } },
  table:     { target: [0.68, 0.9, 0.38], theta: 0.3, phi: 0.98, radius: 4.7, fov: 34,
               mobile: { target: [0.72, 0.9, 0.36], theta: 0.26, phi: 0.96, radius: 5.8, fov: 36 } },
  champagne: { target: [1.18, 0.98, 0.55], theta: 0.28, phi: 1.0, radius: 3.15, fov: 34,
               mobile: { target: [1.2, 0.98, 0.55], theta: 0.24, phi: 1.0, radius: 4.2, fov: 35 } },
  cat:       { target: [3.88, 0.82, 1.46], theta: 0.18, phi: 1.07, radius: 3.9, fov: 32,
               mobile: { target: [3.88, 0.82, 1.46], theta: 0.16, phi: 1.07, radius: 4.8, fov: 34 } },
  balcony:   { target: [3.4, 1.15, -4.4], theta: 0.10, phi: 1.20, radius: 4.6, fov: 36,
               mobile: { target: [3.4, 1.15, -4.4], theta: 0.16, phi: 1.2, radius: 5.8, fov: 38 } },
  study:     { target: [-4.1, 1.02, 0.95], theta: -0.08, phi: 1.03, radius: 4.8, fov: 34,
               mobile: { target: [-4.1, 1.02, 0.95], theta: -0.06, phi: 1.03, radius: 6.2, fov: 36 } },
};

export const CAMERA_LIMITS = { thetaMin: -1.05, thetaMax: 1.15, phiMin: 0.42, phiMax: 1.42, radiusMin: 2.6, radiusMax: 22 };
