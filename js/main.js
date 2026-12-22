// miniNewYear · js/main.js
// Точка входа: сборка сцены по шагам, состояние, интерактив, рендер-цикл, API для QA.
import * as THREE from 'three';
import { clamp } from './core/kit.js';
import { COLORS, VIEW_PRESETS } from './config.js';
import { createTextures } from './core/textures.js';
import { createMaterials } from './core/materials.js';
import { createRoom } from './world/room.js';
import { createLighting } from './world/lighting.js';
import { createEffects } from './world/effects.js';
import { createTable } from './props/table.js';
import { createFeast } from './props/feast.js';
import { createTree } from './props/tree.js';
import { createWallUnit } from './props/wall.js';
import { createCatCorner } from './props/cat.js';
import { createStudy } from './props/study.js';
import { createBalcony } from './props/balcony.js';
import { createAudioEngine } from './app/audio.js';
import { createUI } from './app/ui.js';
import { createCameraRig } from './app/camera.js';
import { FOCUS_PRESETS } from './config.js';
import {
  createHotspotPicker, getPanelData, getActionMeta, getStatus, getHeroToastState,
  TOAST_MIDNIGHT_DELAY, CAT_PURR_DURATION, TV_FRAME_NAMES,
} from './app/interactions.js';
import { HOTSPOTS, HOTSPOT_BY_ID, VIEWS, VIEW_BY_ID, SPOTS_BY_VIEW, TIMELINE } from './app/content.js';

const canvas = document.getElementById('scene-canvas');
const params = new URLSearchParams(location.search);
const PLAN = { totalSteps: 6 };

// Единственный источник изменяемого состояния. Модули только читают его.
const state = {
  treeLightsOn: true,
  tvFrame: 0,
  tvOn: true,
  toastAt: -1,
  newYear: false,
  catPettedAt: -1,
  catPetCount: 0,
  balconyOpen: false,
  studyLampOn: false,
  cabinetOpen: false,
  soundOn: false,
  markersOn: true,
  view: 'overview',
  selectedId: null,
};

const bootErrors = [];
const modules = {};
const updaters = [];
const failedUpdaters = new Set();
let renderer = null; let scene = null; let camera = null; let rig = null; let ui = null; let audio = null;
let picker = null; let lighting = null; let effects = null; let worldRoot = null;
let textures = null; let materials = null; let ctx = null;
let simTime = 0; let readyFlag = false; let autoQuality = !params.has('qa');
let adaptive = autoQuality; let dprCap = 1.5; let dprScale = 1; let viewW = 1280; let viewH = 720;
let running = false; let rafId = 0; let lastNow = 0;
let perfAcc = 0; let perfFrames = 0; let panelTimer = 0; let lastPanelKey = '';
let selectedId = null; let hoverId = null; let resizeRaf = 0; let bootStart = 0;
let reducedMotion = false;
let safeTop = 0; let safeBottom = 0; let safeSide = 0;
const pointer = { down: false, id: -1, x: 0, y: 0, time: 0, moved: false };
const projectV = new THREE.Vector3();
let lastFrameStats = { calls: 0, triangles: 0, points: 0, lines: 0 };

function delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
function nextFrame() { return new Promise((resolve) => requestAnimationFrame(() => resolve())); }

// ---------------------------------------------------------------------------
// Обработчики, которые вызывает UI.
const handlers = {
  onView(id) { handleView(id); },
  onHotspot(id) { selectHotspot(id); },
  onAction(id) { performAction(id); },
  onHeroToast() { onHeroToast(); },
  onClosePanel() { handleClosePanel(); },
  onToggleMarkers(next) { setMarkers(next); },
  onToggleSound(next) { setSound(next); },
};

// ---------------------------------------------------------------------------
// Инициализация рендерера и камеры.
function initRenderer() {
  viewW = Math.max(320, window.innerWidth || 1280);
  viewH = Math.max(320, window.innerHeight || 720);
  reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false });
  renderer.setClearColor(0x05070c, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, viewW / viewH, 0.08, 100);
  textures = createTextures(renderer);
  materials = createMaterials(textures);
  ctx = { THREE, scene, camera, renderer, state, materials, textures, palette: COLORS, quality: { adaptive, reducedMotion, mobile: viewW / viewH < 0.82 } };
  worldRoot = new THREE.Group(); worldRoot.name = 'apartment'; scene.add(worldRoot);
  rig = createCameraRig({ camera, canvas });
  applySize(false);
  rig.setView('overview', true);
}

function applySize(renderDirty = true) {
  if (!renderer || !camera) return;
  viewW = Math.max(320, window.innerWidth || viewW);
  viewH = Math.max(320, window.innerHeight || viewH);
  const topbar = getComputedStyle(document.getElementById('topbar'));
  const rail = getComputedStyle(document.getElementById('view-rail'));
  safeTop = parseFloat(topbar.top) + (viewW <= 820 ? 108 : 82);
  safeBottom = viewH - parseFloat(rail.bottom) - (viewW <= 820 ? 86 : 90);
  safeSide = parseFloat(topbar.left) + 2;
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap) * dprScale;
  renderer.setPixelRatio(dpr);
  renderer.setSize(viewW, viewH, false);
  camera.aspect = viewW / viewH;
  camera.updateProjectionMatrix();
  if (ctx) ctx.quality.mobile = viewW / viewH < 0.82;
  if (renderDirty && readyFlag && !running) renderFrame();
}

// ---------------------------------------------------------------------------
// Сборка модулей. Ошибка одного модуля не должна ронять всю миниатюру:
// она попадёт в bootErrors и в консоль, а остальные части останутся видны.
function addUpdater(name, fn) {
  if (typeof fn !== 'function') return;
  updaters.push({ name, fn });
}
function addModule(name, builder) {
  try {
    const mod = builder(ctx);
    if (mod && mod.group) worldRoot.add(mod.group);
    if (mod) {
      modules[name] = mod;
      if (typeof mod.update === 'function') addUpdater(name, mod.update);
      return mod;
    }
    bootErrors.push({ module: name, message: 'builder returned nothing' });
    return null;
  } catch (err) {
    bootErrors.push({ module: name, message: err && err.message ? err.message : String(err), stack: err && err.stack ? String(err.stack) : '' });
    console.error('[miniNewYear] Ошибка модуля ' + name + ':', err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Основной шаг симуляции.
function stepWorld(dt) {
  const t = simTime;
  if (rig) rig.update(dt);
  checkMidnight();
  for (let i = 0; i < updaters.length; i += 1) {
    const u = updaters[i];
    try { u.fn(t, dt, state, ctx); }
    catch (err) {
      if (!failedUpdaters.has(u.name)) { failedUpdaters.add(u.name); console.error('[miniNewYear] update ' + u.name + ':', err); bootErrors.push({ module: u.name, message: 'update: ' + (err && err.message ? err.message : String(err)) }); }
    }
  }
  if (audio && typeof audio.update === 'function') { try { audio.update(t); } catch (_) { /* звук не критичен */ } }
  panelTimer += dt;
  if (panelTimer > 0.12) { panelTimer = 0; refreshPanel(false); }
}

function checkMidnight() {
  if (state.newYear || state.toastAt < 0) return;
  if (simTime - state.toastAt < TOAST_MIDNIGHT_DELAY) return;
  state.newYear = true;
  state.tvFrame = 2;
  if (ui) { ui.setToastDone(true); ui.setTime(TIMELINE.afterLabel, true); ui.flashNewYear(); ui.announce('Полночь. С Новым, 2027 годом!'); }
  if (audio) audio.play('tree');
  lastPanelKey = '';
  refreshPanel(true);
}

function refreshPanel(force = false) {
  if (!ui || !selectedId) { lastPanelKey = ''; return; }
  const meta = getActionMeta(selectedId, state, simTime);
  const status = getStatus(selectedId, state, simTime);
  const key = meta.actionLabel + '|' + (meta.actionDisabled ? '1' : '0') + '|' + status;
  if (!force && key === lastPanelKey) return;
  lastPanelKey = key;
  ui.updatePanel({ actionLabel: meta.actionLabel, actionDisabled: meta.actionDisabled, status });
}

// ---------------------------------------------------------------------------
// Действия пользователя.
function selectHotspot(id) {
  const h = HOTSPOT_BY_ID[id];
  if (!h || !rig || !ui) return;
  selectedId = id; state.selectedId = id; state.view = h.view;
  ui.setView(h.view);
  ui.setHotspotList(SPOTS_BY_VIEW[h.view] || SPOTS_BY_VIEW.overview);
  ui.showPanel(getPanelData(id, state, simTime));
  ui.setActiveHotspot(id);
  rig.flyTo(FOCUS_PRESETS[id] || VIEW_PRESETS[h.view], h.view);
  lastPanelKey = '';
  refreshPanel(true);
  if (audio) audio.play('ui');
  updateHotspotsProjection();
}

function handleView(id) {
  if (!VIEW_BY_ID[id] || !rig || !ui) return;
  state.view = id; state.selectedId = null; selectedId = null; lastPanelKey = '';
  ui.hidePanel();
  ui.setView(id);
  ui.setHotspotList(SPOTS_BY_VIEW[id] || SPOTS_BY_VIEW.overview);
  ui.setActiveHotspot(null);
  rig.setView(id);
  if (audio) audio.play('ui');
  updateHotspotsProjection();
}

function handleClosePanel() {
  selectedId = null; state.selectedId = null; lastPanelKey = '';
  if (ui && ui.isPanelOpen()) ui.hidePanel();
}

function onHeroToast() {
  if (state.toastAt >= 0) return;
  if (state.view !== 'table') handleView('table');
  startToast();
}

function startToast() {
  if (state.toastAt >= 0) return;
  state.toastAt = simTime;
  if (audio) audio.play('toast');
  lastPanelKey = '';
  refreshPanel(true);
  if (ui) { ui.announce('Пробка хлопнула! Бокалы подняты. До полуночи — пять минут.'); ui.toast('Пробка хлопнула! До полуночи — пять минут.', 'info'); }
}

function performAction(id) {
  if (!HOTSPOT_BY_ID[id]) return;
  if (id === 'table' || id === 'champagne') { startToast(); return; }
  if (id === 'tree') {
    state.treeLightsOn = !state.treeLightsOn;
    if (audio) audio.play('tree');
    if (ui) ui.announce(state.treeLightsOn ? 'Гирлянда снова горит.' : 'Гирлянда погасла. В комнате стало тише.');
  } else if (id === 'tv') {
    state.tvFrame = (state.tvFrame + 1) % 3;
    if (audio) audio.play('tv');
    if (ui) ui.announce('В эфире: ' + TV_FRAME_NAMES[state.tvFrame]);
  } else if (id === 'cat') {
    state.catPettedAt = simTime; state.catPetCount += 1;
    if (audio) audio.play('purr');
    if (ui) ui.announce('Пельмень тихонько урчит, не открывая глаз.');
  } else if (id === 'balcony') {
    state.balconyOpen = !state.balconyOpen;
    if (audio) audio.play('door');
    if (ui) ui.announce(state.balconyOpen ? 'Балконная дверь открыта — в комнату тянет морозной свежестью.' : 'Балконная дверь закрыта.');
  } else if (id === 'study') {
    state.studyLampOn = !state.studyLampOn;
    if (audio) audio.play('lamp');
    if (ui) ui.announce(state.studyLampOn ? 'В тихой комнате загорается лампа.' : 'Лампа в тихой комнате погасла.');
  } else if (id === 'shelf') {
    state.cabinetOpen = !state.cabinetOpen;
    if (audio) audio.play('cabinet');
    if (ui) ui.announce(state.cabinetOpen ? 'Дверца серванта открывается — хрусталь ловит свет.' : 'Дверца серванта закрыта.');
  }
  if (lighting && typeof lighting.refreshShadow === 'function') lighting.refreshShadow();
  lastPanelKey = '';
  refreshPanel(true);
}

async function setSound(next) {
  const on = !!next;
  state.soundOn = on;
  if (!ui) return;
  if (!on) {
    if (audio) audio.disable();
    ui.setSound(false);
    ui.toast('Звук выключен', 'info');
    return;
  }
  ui.setSound(true);
  if (!audio) { state.soundOn = false; ui.setSound(false); ui.toast('Звук недоступен в этом браузере', 'warn'); return; }
  try {
    const ok = await audio.enable();
    if (ok === false) { state.soundOn = false; ui.setSound(false); ui.toast('Звук недоступен в этом браузере', 'warn'); return; }
    audio.play('ui');
    ui.toast('Звук включён · тихий эмбиент и отклики предметов', 'info');
  } catch (err) {
    state.soundOn = false; ui.setSound(false); ui.toast('Не удалось запустить звук', 'warn'); console.warn('[miniNewYear] audio', err);
  }
}

function setMarkers(next) {
  state.markersOn = !!next;
  if (ui) ui.setMarkersVisible(state.markersOn);
  updateHotspotsProjection();
  if (ui) ui.announce(state.markersOn ? 'Метки предметов показаны.' : 'Метки предметов скрыты.');
}

// ---------------------------------------------------------------------------
// Проекция меток в экранные координаты.
function updateHotspotsProjection() {
  if (!ui || !camera || !renderer) return;
  const w = viewW || window.innerWidth; const h = viewH || window.innerHeight;
  const list = [];
  camera.updateMatrixWorld(true);
  for (let i = 0; i < HOTSPOTS.length; i += 1) {
    const s = HOTSPOTS[i];
    projectV.set(s.anchor[0], s.anchor[1], s.anchor[2]).project(camera);
    const x = (projectV.x * 0.5 + 0.5) * w;
    const y = (-projectV.y * 0.5 + 0.5) * h;
    // Метки не прячем под топбаром/планкой ракурсов и не показываем за краем сцены.
    const onScreen = projectV.z > -1 && projectV.z < 1 && x >= safeSide && x <= w - safeSide && y >= safeTop && y <= safeBottom;
    list.push({ id: s.id, x, y, onScreen });
  }
  ui.updateHotspots(list);
}

// ---------------------------------------------------------------------------
// Прямое управление камерой и клик по сцене.
function updateHover(x, y) {
  if (!picker || !canvas) return;
  if (pointer.down) { canvas.style.cursor = 'grabbing'; return; }
  const id = picker.pickAt(x, y);
  hoverId = id;
  canvas.style.cursor = id ? 'pointer' : 'grab';
}
function onPointerDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (pointer.down) return;
  pointer.down = true; pointer.id = e.pointerId; pointer.x = e.clientX; pointer.y = e.clientY; pointer.time = performance.now(); pointer.moved = false;
  canvas.style.cursor = 'grabbing';
}
function onPointerMove(e) {
  if (pointer.down && e.pointerId === pointer.id) {
    if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 6) pointer.moved = true;
    return;
  }
  if (e.pointerType === 'mouse') updateHover(e.clientX, e.clientY);
}
function onPointerUp(e) {
  if (!pointer.down || e.pointerId !== pointer.id) return;
  const moved = pointer.moved || Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 6;
  const quick = performance.now() - pointer.time < 750;
  pointer.down = false; pointer.id = -1; pointer.moved = false;
  if (!moved && quick && picker) {
    const id = picker.pickAt(e.clientX, e.clientY);
    if (id) selectHotspot(id);
    else if (selectedId) { if (ui) ui.hidePanel(); handleClosePanel(); }
  }
  updateHover(e.clientX, e.clientY);
}
function onPointerCancel(e) {
  if (e.pointerId === pointer.id) { pointer.down = false; pointer.id = -1; pointer.moved = false; }
  if (canvas) canvas.style.cursor = 'grab';
}
function onPointerLeave() { if (!pointer.down && canvas) canvas.style.cursor = 'grab'; }

function onResize() {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    resizeRaf = 0;
    applySize(false);
    if (rig) { if (rig.getViewName() === 'overview') rig.setView('overview', true); else rig.update(0); }
    updateHotspotsProjection();
    if (!running) renderFrame();
  });
}

function bindSceneEvents() {
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('error', (e) => { if (e && e.message) bootErrors.push({ module: 'window', message: e.message }); });
}

// ---------------------------------------------------------------------------
// Рендер и цикл.
function renderFrame() {
  if (!renderer || !scene || !camera) return;
  camera.updateMatrixWorld(true);
  updateHotspotsProjection();
  renderer.render(scene, camera);
  const info = renderer.info.render;
  lastFrameStats = { calls: info.calls, triangles: info.triangles, points: info.points, lines: info.lines };
}
function frame(now) {
  if (!running) return;
  rafId = requestAnimationFrame(frame);
  if (document.hidden) { lastNow = now; return; }
  const raw = (now - lastNow) / 1000;
  lastNow = now;
  if (!Number.isFinite(raw) || raw > 0.25) return;
  const dt = clamp(raw, 0.001, 0.05);
  simTime += dt;
  stepWorld(dt);
  renderFrame();
  if (autoQuality && adaptive) perfTick(raw * 1000);
}
function startLoop() {
  if (running) return;
  running = true; lastNow = performance.now();
  rafId = requestAnimationFrame(frame);
}
function pauseLoop() {
  running = false;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
}
function resumeLoop() { startLoop(); }
function perfTick(ms) {
  if (ms > 220) return;
  perfAcc += ms; perfFrames += 1;
  if (perfFrames < 75) return;
  const avg = perfAcc / perfFrames; perfAcc = 0; perfFrames = 0;
  if (avg > 32 && dprScale > 0.65) { dprScale = Math.max(0.65, dprScale - 0.12); applySize(); }
  else if (avg < 17 && dprScale < 1) { dprScale = Math.min(1, dprScale + 0.06); applySize(); }
}

// ---------------------------------------------------------------------------
// Публичный API для QA и отладки.
function advanceSim(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  if (total <= 0) return;
  const steps = Math.max(1, Math.ceil(total / (1 / 30)));
  const step = total / steps;
  for (let i = 0; i < steps; i += 1) { simTime += step; stepWorld(step); }
  updateHotspotsProjection();
}
function renderNow() { renderFrame(); return lastFrameStats; }
function setQuality(mode) {
  if (mode === 'high') { adaptive = false; dprCap = Math.max(1.5, Math.min(2, window.devicePixelRatio || 1)); dprScale = 1; }
  else if (mode === 'low') { adaptive = false; dprCap = 1; dprScale = 0.7; }
  else { adaptive = true; dprCap = 1.5; dprScale = 1; }
  applySize(false);
  if (!running) renderFrame();
}
function getMetrics() {
  const out = { calls: lastFrameStats.calls, triangles: lastFrameStats.triangles, points: lastFrameStats.points, lines: lastFrameStats.lines };
  if (!scene || !renderer) return out;
  let meshes = 0, instancedMeshes = 0, instances = 0, lights = 0, casters = 0, sprites = 0, pointsObjects = 0, materialsUsed = new Set();
  scene.traverse((o) => {
    if (o.isInstancedMesh) { instancedMeshes += 1; instances += o.count; meshes += 1; if (o.castShadow) casters += 1; if (o.material) materialsUsed.add(o.material.uuid); }
    else if (o.isMesh) { meshes += 1; if (o.castShadow) casters += 1; if (o.material) materialsUsed.add(o.material.uuid); }
    if (o.isLight) lights += 1;
    if (o.isSprite) sprites += 1;
    if (o.isPoints) pointsObjects += 1;
  });
  return Object.assign(out, {
    meshes, instancedMeshes, instances, lights, casters, sprites, pointsObjects, materials: materialsUsed.size,
    textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries,
    programs: renderer.info.programs ? renderer.info.programs.length : null,
    dpr: renderer.getPixelRatio(), size: [viewW, viewH], view: state.view, selectedId, simTime: +simTime.toFixed(2),
    bootErrors: bootErrors.slice(),
    moduleStats: Object.fromEntries(Object.entries(modules).map(([k, v]) => [k, v.stats || null])),
  });
}

const api = {
  ready: () => readyFlag,
  state,
  get scene() { return scene; },
  get camera() { return camera; },
  get renderer() { return renderer; },
  get rig() { return rig; },
  get ui() { return ui; },
  get audio() { return audio; },
  get effects() { return effects; },
  get lighting() { return lighting; },
  get picker() { return picker; },
  get modules() { return modules; },
  get canvas() { return canvas; },
  errors: () => bootErrors.slice(),
  view: (id) => handleView(id),
  select: (id) => selectHotspot(id),
  act: (id) => performAction(id),
  heroToast: () => onHeroToast(),
  closePanel: () => handleClosePanel(),
  setMarkers: (on) => setMarkers(on),
  setSound: (on) => setSound(on),
  pauseLoop, resumeLoop, advanceSim, renderNow, setQuality, getMetrics,
  pickAt: (x, y) => (picker ? picker.pickAt(x, y) : null),
  getCameraState: () => (rig ? rig.getState() : null),
  getPanelData: () => (selectedId ? getPanelData(selectedId, state, simTime) : null),
  constants: { TOAST_MIDNIGHT_DELAY, CAT_PURR_DURATION, TV_FRAME_NAMES },
};
window.__MININEWYEAR__ = api;

// ---------------------------------------------------------------------------
// Загрузка по шагам.
function failBoot(err) {
  const message = err && err.message ? err.message : String(err);
  bootErrors.push({ module: 'boot', message, stack: err && err.stack ? String(err.stack) : '' });
  console.error('[miniNewYear] Не удалось собрать сцену:', err);
  const label = document.getElementById('loader-step-label');
  if (label) label.textContent = 'Не удалось собрать сцену: ' + message;
  document.body.classList.add('is-error');
}

async function boot() {
  bootStart = performance.now();
  ui = createUI(handlers);
  try {
    if (!canvas) throw new Error('Не найден canvas#scene-canvas');
    ui.setBootStep(1, 'Фундамент, стены и тёплый свет', PLAN.totalSteps);
    await delay(40);
    initRenderer();
    lighting = createLighting(ctx);
    ctx.lighting = lighting;
    worldRoot.add(lighting.group);
    addUpdater('lighting', lighting.update);
    addModule('room', createRoom);
    await nextFrame(); await delay(30);

    ui.setBootStep(2, 'Стол на шестерых и праздничные блюда', PLAN.totalSteps);
    await delay(35);
    addModule('table', createTable);
    addModule('feast', createFeast);
    await nextFrame(); await delay(30);

    ui.setBootStep(3, 'Ёлка и советская стенка с телевизором', PLAN.totalSteps);
    await delay(35);
    addModule('tree', createTree);
    addModule('wall', createWallUnit);
    await nextFrame(); await delay(30);

    ui.setBootStep(4, 'Кот, балкон и тихая комната', PLAN.totalSteps);
    await delay(35);
    addModule('cat', createCatCorner);
    addModule('study', createStudy);
    addModule('balcony', createBalcony);
    await nextFrame(); await delay(30);

    ui.setBootStep(5, 'Снег, звук и последние штрихи', PLAN.totalSteps);
    await delay(35);
    effects = createEffects(ctx);
    ctx.effects = effects;
    if (effects && effects.group) worldRoot.add(effects.group);
    if (effects) { modules.effects = effects; addUpdater('effects', effects.update); }
    audio = createAudioEngine();
    picker = createHotspotPicker({ camera, canvas });
    bindSceneEvents();
    ui.setView('overview');
    ui.setHotspotList(SPOTS_BY_VIEW.overview);
    ui.setActiveHotspot(null);
    ui.setMarkersVisible(state.markersOn);
    ui.setSound(false);
    ui.setToastDone(false);
    ui.setTime(TIMELINE.beforeLabel, false);
    updateHotspotsProjection();
    await nextFrame(); await delay(30);

    ui.setBootStep(6, 'Последние штрихи', PLAN.totalSteps);
    simTime = 0;
    for (let i = 0; i < 3; i += 1) { simTime += 1 / 60; stepWorld(1 / 60); }
    renderFrame();
    const elapsed = performance.now() - bootStart;
    if (elapsed < 850) await delay(850 - elapsed);
    ui.setBootStep(PLAN.totalSteps, 'Добро пожаловать в Новый год', PLAN.totalSteps);
    await delay(60);
    ui.finishBoot();
    readyFlag = true;
    if (bootErrors.length) console.warn('[miniNewYear] bootErrors:', bootErrors);
    if (params.get('loop') !== '0') startLoop(); else pauseLoop();
  } catch (err) {
    failBoot(err);
  }
}

boot();
