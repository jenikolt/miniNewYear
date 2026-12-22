// miniNewYear · js/app/interactions.js
// Прямое попадание по предметам (raycast по лёгким прокси-объёмам),
// подписи действий и статусы карточек. Вся логика состояния — в main.js.
import * as THREE from 'three';
import { HOTSPOT_BY_ID } from './content.js';

export const TOAST_MIDNIGHT_DELAY = 2.1;
export const CAT_PURR_DURATION = 2.5;
export const TV_FRAME_NAMES = ['Обращение Президента', 'Кремль · куранты', 'С Новым 2027 годом!'];

// ---------------------------------------------------------------------------
// Прокси-объёмы для прямого клика по сцене. Порядок = приоритет:
// маленькие/ближние предметы проверяются раньше больших зон.
const PROXIES = [
  { id: 'champagne', type: 'sphere', center: [1.61, 0.97, 0.71], radius: 0.25 },
  { id: 'cat', type: 'sphere', center: [3.9, 0.82, 1.55], radius: 0.62 },
  { id: 'study', type: 'box', center: [-4.18, 0.9, 0.82], size: [1.45, 0.95, 0.95] },
  { id: 'tv', type: 'box', center: [0.5, 1.68, -2.76], size: [1.22, 0.78, 0.24] },
  { id: 'shelf', type: 'box', center: [0.5, 1.55, -2.91], size: [2.25, 2.2, 0.44] },
  { id: 'tree', type: 'sphere', center: [-1.4, 1.42, -2.28], radius: 0.9 },
  { id: 'table', type: 'box', center: [0.75, 0.92, 0.25], size: [2.84, 0.56, 1.48] },
  { id: 'balcony', type: 'box', center: [3.5, 1.42, -3.95], size: [2.2, 2.05, 1.6] },
];

export function createHotspotPicker({ camera, canvas }) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitPoint = new THREE.Vector3();
  const shapes = PROXIES.map((p) => {
    if (p.type === 'sphere') return { id: p.id, shape: new THREE.Sphere(new THREE.Vector3(...p.center), p.radius), type: 'sphere' };
    const [cx, cy, cz] = p.center; const [sx, sy, sz] = p.size;
    const box = new THREE.Box3(new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2), new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2));
    return { id: p.id, shape: box, type: 'box' };
  });

  function pickAt(clientX, clientY) {
    if (!camera || !canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(ndc, camera);
    const ray = raycaster.ray;
    for (const s of shapes) {
      const hit = s.type === 'sphere' ? ray.intersectSphere(s.shape, hitPoint) : ray.intersectBox(s.shape, hitPoint);
      if (hit) return s.id;
    }
    return null;
  }
  return { pickAt, proxies: PROXIES.map((p) => ({ id: p.id, type: p.type, center: p.center })) };
}

// ---------------------------------------------------------------------------
// Тексты и доступность действий для карточки.
export function getStatus(id, state, t) {
  switch (id) {
    case 'tree':
      return state.treeLightsOn ? 'Гирлянда горит · 64 огонька' : 'Гирлянда погашена · звезда приглушена';
    case 'tv':
      return 'В эфире: ' + (TV_FRAME_NAMES[state.tvFrame] || TV_FRAME_NAMES[0]);
    case 'table':
      return state.toastAt >= 0 ? 'Бокалы подняты. С Новым, 2027 годом!' : 'До полуночи — пять минут. Все в сборе';
    case 'champagne':
      return state.toastAt >= 0 ? 'Пробка хлопнула — пузырьки играют' : 'Бутылка открыта, бокалы уже наполнены';
    case 'cat': {
      const since = t - state.catPettedAt;
      if (state.catPettedAt >= 0 && since >= 0 && since < CAT_PURR_DURATION) return 'Пельмень тихонько мурчит…';
      return state.catPetCount > 0 ? 'Пельмень довольно сопит, не открывая глаз' : 'Пельмень спит, свернувшись калачиком';
    }
    case 'balcony':
      return state.balconyOpen ? 'Дверь открыта — слышен морозный воздух' : 'Дверь закрыта — в комнате тепло';
    case 'study':
      return state.studyLampOn ? 'Лампа включена · ноутбук светится' : 'Свет выключен · ноутбук включён';
    case 'shelf':
      return state.cabinetOpen ? 'Сервант открыт — хрусталь ловит свет' : 'Сервант закрыт — хрусталь ждёт гостей';
    default:
      return '';
  }
}

export function getActionMeta(id, state, t) {
  switch (id) {
    case 'tree':
      return { actionLabel: state.treeLightsOn ? 'Погасить гирлянду' : 'Зажечь гирлянду', actionDisabled: false };
    case 'tv':
      return { actionLabel: 'Сменить кадр', actionDisabled: false };
    case 'table':
    case 'champagne':
      return { actionLabel: state.toastAt >= 0 ? 'Бокалы подняты' : 'Поднять бокалы', actionDisabled: state.toastAt >= 0 };
    case 'cat':
      return { actionLabel: state.catPetCount > 0 ? 'Погладить ещё раз' : 'Погладить Пельменя', actionDisabled: false };
    case 'balcony':
      return { actionLabel: state.balconyOpen ? 'Закрыть балконную дверь' : 'Приоткрыть балконную дверь', actionDisabled: false };
    case 'study':
      return { actionLabel: state.studyLampOn ? 'Выключить лампу' : 'Включить лампу', actionDisabled: false };
    case 'shelf':
      return { actionLabel: state.cabinetOpen ? 'Закрыть сервант' : 'Открыть сервант', actionDisabled: false };
    default:
      return { actionLabel: 'Осмотреть', actionDisabled: false };
  }
}

export function getPanelData(id, state, t) {
  const base = HOTSPOT_BY_ID[id];
  if (!base) return null;
  const meta = getActionMeta(id, state, t);
  return Object.assign({}, base, meta, { status: getStatus(id, state, t) });
}

export function getHeroToastState(state) {
  return { done: state.toastAt >= 0, label: state.toastAt >= 0 ? HOTSPOT_BY_ID.champagne.doneLabel : 'Поднять бокалы' };
}

export default { createHotspotPicker, getStatus, getActionMeta, getPanelData, getHeroToastState };
