// miniNewYear · qa/effects-node-test.mjs — структурная проверка effects.js без браузера.
// Подменяет только canvas 2D для canvasTexture; THREE работает по-настоящему (без рендера).
const ctx2d = {
  fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1, font: '',
  createRadialGradient() { return { addColorStop() {} }; },
  createLinearGradient() { return { addColorStop() {} }; },
  fillRect() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {},
  save() {}, restore() {}, translate() {}, rotate() {}, clip() {}, rect() {}, moveTo() {}, lineTo() {}, closePath() {},
};
globalThis.document = {
  createElement(tag) { return { tagName: String(tag).toUpperCase(), width: 0, height: 0, getContext() { return ctx2d; } }; },
  createElementNS() { return globalThis.document.createElement('canvas'); },
};
import * as THREE from 'three';
import { COLORS, TABLE } from '../js/config.js';
import { createEffects } from '../js/world/effects.js';

let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok  ' : '  FAIL ') + msg); if (!cond) failures += 1; };
const near = (v, a, b) => v >= a && v <= b;
const renderer = { getDrawingBufferSize(t) { t.set(2160, 1350); return t; }, domElement: { height: 1350 } };
const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 120);
camera.updateProjectionMatrix();
const makeState = () => ({ toastAt: -1, balconyOpen: false, newYear: false, treeLightsOn: true, tvOn: true });
const makeCtx = (state) => ({ THREE, scene: null, camera, renderer, state, materials: {}, textures: {}, quality: {}, palette: COLORS });

const state = makeState();
const fx = createEffects(makeCtx(state));
const g = fx.group;
console.log('1. Структура');
ok(g.name === 'effects', 'group.name = effects');
ok(g.parent === null, 'group НЕ добавлен в сцену');
const byName = Object.fromEntries(g.children.map((o) => [o.name, o]));
ok(g.children.length === 6, 'детей группы: ' + g.children.length);
ok(!!byName['fx-snow-outside'] && byName['fx-snow-outside'].isPoints, 'снег — Points');
ok(!!byName['fx-snow-open'] && byName['fx-snow-open'].isPoints, 'снег в проёме — Points');
ok(!!byName['fx-dust'] && byName['fx-dust'].isPoints, 'пыль — Points');
ok(!!byName['fx-steam'] && byName['fx-steam'].isPoints, 'пар — Points');
ok(!!byName['fx-sparkles'] && byName['fx-sparkles'].isPoints, 'искры — Points');
ok(!!byName['fx-confetti'] && byName['fx-confetti'].isInstancedMesh, 'конфетти — InstancedMesh');
const snow = byName['fx-snow-outside'], snowOpen = byName['fx-snow-open'], dust = byName['fx-dust'], steam = byName['fx-steam'], confetti = byName['fx-confetti'], sparkles = byName['fx-sparkles'];
ok(snow.geometry.attributes.position.count === 220, 'снег: 220 частиц');
ok(snowOpen.geometry.attributes.position.count === 28, 'снег в проёме: 28');
ok(dust.geometry.attributes.position.count === 76, 'пыль: 76');
ok(steam.geometry.attributes.position.count === 12, 'пар: 12 (3 струйки × 4)');
ok(confetti.count === 132, 'конфетти: 132');
ok(sparkles.geometry.attributes.position.count === 46, 'искры: 46');
ok(confetti.material.side === THREE.DoubleSide, 'конфетти двустороннее');
ok(confetti.material.transparent === false, 'конфетти — непрозрачный материал (без сортировки)');
ok(snow.material.transparent && snow.material.depthWrite === false, 'снег: transparent, depthWrite=false');
ok(dust.material.blending === THREE.AdditiveBlending && sparkles.material.blending === THREE.AdditiveBlending, 'пыль и искры — AdditiveBlending');
ok(steam.material.depthWrite === false && steam.material.transparent, 'пар: transparent, depthWrite=false');
ok(!!steam.material.uniforms.uMap.value.image, 'пар использует canvas-текстуру');

console.log('2. Области частиц');
{
  const p = snow.geometry.attributes.position;
  let okX = true, okY = true, okZ = true;
  for (let i = 0; i < p.count; i += 1) {
    if (!near(p.getX(i), 1.9, 5.3)) okX = false; if (!near(p.getY(i), 0.65, 3.1)) okY = false; if (!near(p.getZ(i), -6.4, -5.75)) okZ = false;
  }
  ok(okX && okY && okZ, 'снег в области x[1.9..5.3] y[0.65..3.1] z[-6.4..-5.75]');
  const po = snowOpen.geometry.attributes.position;
  let okO = true; for (let i = 0; i < po.count; i += 1) if (!near(po.getX(i), 2.5, 3.5) || !near(po.getY(i), 0.8, 2.3)) okO = false;
  ok(okO, 'дымка проёма в x[2.5..3.5], y в проёме');
  const ps = steam.geometry.attributes.position;
  const dishes = [TABLE.dishes.olivier, TABLE.dishes.chicken, TABLE.dishes.mash];
  let okS = true;
  for (let i = 0; i < ps.count; i += 1) {
    const d = dishes[Math.floor(i / 4)];
    if (Math.abs(ps.getX(i) - d[0]) > 0.06 || Math.abs(ps.getZ(i) - d[1]) > 0.05 || !near(ps.getY(i), 0.9, 1.08)) okS = false;
  }
  ok(okS, 'пар над оливье/курицей/пюре, y ≈ 0.96–1.05');
}

console.log('3. Шейдеры и uniforms');
function checkMaterial(mat, geo, label) {
  const src = mat.vertexShader + '\n' + mat.fragmentShader;
  const used = [...src.matchAll(/uniform\s+(?:float|vec2|vec3|vec4|mat4|sampler2D)\s+(\w+)/g)].map((m) => m[1]);
  const missingU = [...new Set(used)].filter((u) => !(u in mat.uniforms));
  ok(missingU.length === 0, label + ': все uniforms объявлены (' + missingU.join(',') + ')');
  const attrs = [...src.matchAll(/attribute\s+\w+\s+(\w+)/g)].map((m) => m[1]);
  const missingA = [...new Set(attrs)].filter((a) => !(a in geo.attributes));
  ok(missingA.length === 0, label + ': все attributes есть в геометрии (' + missingA.join(',') + ')');
  ok(src.includes('tonemapping_fragment') && src.includes('colorspace_fragment'), label + ': tonemapping/colorspace');
  return used;
}
checkMaterial(snow.material, snow.geometry, 'snow');
checkMaterial(snowOpen.material, snowOpen.geometry, 'snowOpen');
checkMaterial(dust.material, dust.geometry, 'dust');
checkMaterial(steam.material, steam.geometry, 'steam');
checkMaterial(sparkles.material, sparkles.geometry, 'sparkles');

console.log('4. update: покой, балкон, тост, Новый год');
const m = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
const finiteAll = () => {
  let bad = 0;
  for (let i = 0; i < confetti.count; i += 1) { confetti.getMatrixAt(i, m); for (const v of m.elements) if (!Number.isFinite(v)) bad += 1; }
  return bad === 0;
};
let t = 0; const dt = 1 / 30;
for (; t < 2; t += dt) fx.update(t, dt, state);
ok(byName['fx-snow-outside'].visible === true, 'снег виден');
ok(confetti.visible === false && snowOpen.visible === false && sparkles.visible === false, 'конфетти/дымка/искры скрыты в покое');
ok(fx.stats.drawCalls === 3, 'draw calls в покое = 3 (' + fx.stats.drawCalls + ')');
ok(snow.material.uniforms.uPixelScale.value > 1000, 'uPixelScale посчитан: ' + snow.material.uniforms.uPixelScale.value.toFixed(0));

state.balconyOpen = true;
for (let k = 0; k < 90; k += 1) { t += dt; fx.update(t, dt, state); }
ok(snowOpen.visible === true, 'балкон открыт — дымка видна');
ok(snowOpen.material.uniforms.uOpacity.value > 0.85, 'opacity дымки ~0.9: ' + snowOpen.material.uniforms.uOpacity.value.toFixed(2));
ok(fx.stats.open > 0.95, 'stats.open ~1: ' + fx.stats.open);
ok(fx.stats.drawCalls === 4, 'draw calls с дымкой = 4');
state.balconyOpen = false;
for (let k = 0; k < 120; k += 1) { t += dt; fx.update(t, dt, state); }
ok(snowOpen.visible === false, 'балкон закрыт — дымка скрыта');
ok(fx.stats.open === 0, 'stats.open = 0');

state.toastAt = 10;
const toastAt = 10;
for (; t < 10.35; t += dt) fx.update(t, dt, state);
ok(confetti.visible === true, 'тост: конфетти появилось');
ok(finiteAll(), 'матрицы конфетти конечны на старте');
for (; t < 11.2; t += dt) fx.update(t, dt, state);
let moved = 0, high = 0;
for (let i = 0; i < confetti.count; i += 1) { confetti.getMatrixAt(i, m); m.decompose(pos, quat, scl); if (scl.x > 0.3) moved += 1; if (pos.y < 2.4) high += 1; }
ok(moved > 70, 'в воздухе пластинок: ' + moved);
ok(high > 10, 'часть конфетти уже опустилась ниже 2.4: ' + high);
ok(finiteAll(), 'матрицы конечны в полёте');
for (; t < 15.6; t += dt) fx.update(t, dt, state);
let onTable = 0, onFloor = 0, other = 0, flat = 0;
for (let i = 0; i < confetti.count; i += 1) {
  confetti.getMatrixAt(i, m); m.decompose(pos, quat, scl);
  if (Math.abs(pos.y - (TABLE.topY + 0.02)) < 0.005) onTable += 1;
  else if (pos.y > 0.02 && pos.y < 0.032) onFloor += 1; else other += 1;
  const up = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
  if (up.y > 0.75) flat += 1;
}
ok(other === 0, 'все пластинки лежат на столе/полу (other=' + other + ')');
ok(onTable > 50 && onFloor > 5, 'на столе: ' + onTable + ', на полу: ' + onFloor);
ok(flat === 132, 'все лежат плашмя: ' + flat);
ok(fx.stats.confettiSettled === true, 'confettiSettled = true после 5.5 с');
ok(fx.stats.confettiMaxLand <= 5.5, 'все приземляются до 5.5 с (max=' + fx.stats.confettiMaxLand + ')');
const settledMatrix0 = new Float32Array(16); confetti.getMatrixAt(0, m); settledMatrix0.set(m.elements);
for (let k = 0; k < 30; k += 1) { t += dt; fx.update(t, dt, state); }
confetti.getMatrixAt(0, m);
ok(m.elements.every((v, i) => v === settledMatrix0[i]), 'лежащие пластинки не двигаются после 5.5 с');

console.log('5. Повторный тост — сброс');
state.toastAt = 20; t = 20;
fx.update(t, dt, state);
ok(fx.stats.confettiSettled === false, 'при новом toastAt сброс');
let tiny = 0; for (let i = 0; i < confetti.count; i += 1) { confetti.getMatrixAt(i, m); m.decompose(pos, quat, scl); if (scl.x < 0.01) tiny += 1; }
ok(tiny > 100, 'в начале полёта большинство ещё не раскрылось: ' + tiny);
for (t = 20; t < 20.9; t += dt) fx.update(t, dt, state);
let inAir = 0; for (let i = 0; i < confetti.count; i += 1) { confetti.getMatrixAt(i, m); m.decompose(pos, quat, scl); if (scl.x > 0.3 && pos.y > 0.85) inAir += 1; }
ok(inAir > 3, 'после сброса конфетти снова в воздухе: ' + inAir);

console.log('6. Новый год — искры');
state.newYear = true; const nyT = t;
for (; t < nyT + 0.5; t += dt) fx.update(t, dt, state);
ok(sparkles.visible === true, 'искры видны после newYear');
ok(sparkles.material.uniforms.uAge.value > 0.2 && sparkles.material.uniforms.uAge.value < 0.6, 'uAge растёт: ' + sparkles.material.uniforms.uAge.value.toFixed(2));
ok(fx.stats.drawCalls >= 4, 'draw calls с искрами: ' + fx.stats.drawCalls);
for (; t < nyT + 2.2; t += dt) fx.update(t, dt, state);
ok(sparkles.visible === false, 'искры погасли через ~1.75 с');
state.newYear = false;

console.log('7. Детерминизм');
const fx2 = createEffects(makeCtx(makeState()));
const g2 = Object.fromEntries(fx2.group.children.map((o) => [o.name, o]));
function sameAttr(a, b) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false; return true; }
ok(sameAttr(snow.geometry.attributes.position.array, g2['fx-snow-outside'].geometry.attributes.position.array), 'снег детерминирован');
ok(sameAttr(steam.geometry.attributes.position.array, g2['fx-steam'].geometry.attributes.position.array), 'пар детерминирован');
ok(sameAttr(confetti.instanceColor.array, g2['fx-confetti'].instanceColor.array), 'цвета конфетти детерминированы');
const st2 = makeState(); st2.toastAt = 3;
for (let tt = 3; tt < 7; tt += 1 / 30) fx2.update(tt, 1 / 30, st2);
const fx3 = createEffects(makeCtx(Object.assign(makeState(), { toastAt: 3 })));
for (let tt = 3; tt < 7; tt += 1 / 30) fx3.update(tt, 1 / 30, st2);
let sameConf = true; const mx = new THREE.Matrix4(), my = new THREE.Matrix4();
for (let i = 0; i < 132; i += 1) { g2['fx-confetti'].getMatrixAt(i, mx); fx3.group.getObjectByName('fx-confetti').getMatrixAt(i, my); if (!sameAttr(mx.elements, my.elements)) sameConf = false; }
ok(sameConf, 'траектории конфетти детерминированы');

console.log('8. stats / dispose');
console.log('  stats = ' + JSON.stringify({ snow: fx.stats.snow, snowOpen: fx.stats.snowOpen, dust: fx.stats.dust, steam: fx.stats.steam, confetti: fx.stats.confetti, sparkles: fx.stats.sparkles, confettiMaxLand: fx.stats.confettiMaxLand, tris: fx.stats.triangles }));
ok(fx.stats.sprites === 0, 'спрайтов (THREE.Sprite) не создаём — пар через Points');
fx.dispose(); fx.dispose();
ok(true, 'dispose() идемпотентен, без исключений');
fx2.dispose(); fx3.dispose();
console.log('\nИтог: failures=' + failures);
process.exit(failures ? 1 : 0);
