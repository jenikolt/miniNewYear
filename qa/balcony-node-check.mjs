// Структурная проверка balcony.js без браузера: заглушка 2D-canvas, подсчёт геометрии,
// габариты, банки, створка, свет. Запуск: node qa/balcony-node-check.mjs
const noopCtx = () => new Proxy({}, {
  get(_, k) {
    if (k === 'measureText') return () => ({ width: 120 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
    return () => {};
  },
  set() { return true; },
});
globalThis.document = { createElement: (tag) => ({ width: 0, height: 0, tagName: tag, getContext: () => noopCtx() }) };
const THREE = await import('three');
const { createBalcony } = await import('../js/props/balcony.js');

const matCache = new Map();
const materials = new Proxy({}, { get(_, name) { if (!matCache.has(name)) matCache.set(name, new THREE.MeshStandardMaterial({ color: 0xccbbaa })); return matCache.get(name); } });
const state = { balconyOpen: false };
const scene = new THREE.Scene();
const ctx = { THREE, scene, camera: null, renderer: null, state, materials, textures: { anisotropy: 4 }, quality: 'high', palette: {} };
const t0 = performance.now();
const api = createBalcony(ctx);
console.log('build ms', Math.round(performance.now() - t0));
const root = api.group;
scene.add(root);
scene.updateMatrixWorld(true);

const box = new THREE.Box3().setFromObject(root);
console.log('AABB min', box.min.toArray().map((v) => +v.toFixed(3)), 'max', box.max.toArray().map((v) => +v.toFixed(3)));
console.log('stats', JSON.stringify(api.stats));
let meshes = 0, inst = 0, points = 0, tris = 0, trisInst = 0;
const names = [];
root.traverse((o) => {
  if (o.isInstancedMesh) { inst++; const g = o.geometry; trisInst += ((g.index ? g.index.count : g.attributes.position.count) / 3) * o.count; names.push('I ' + o.name + ' x' + o.count); }
  else if (o.isMesh) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; names.push('M ' + o.name); }
  else if (o.isPoints) { points++; names.push('P ' + o.name); }
});
console.log('meshes', meshes, 'instanced', inst, 'points', points, 'drawCalls~', meshes + inst + points, 'staticTris', Math.round(tris), 'instTris', Math.round(trisInst), 'total', Math.round(tris + trisInst));
console.log('groups:', root.children.map((c) => c.name + '(' + c.children.length + ')').join(', '));
const find = (n) => { let r = null; root.traverse((o) => { if (o.name === n) r = o; }); return r; };
const sl = find('door-sash-left');
console.log('left sash x (closed)', sl.position.x.toFixed(3), 'children', sl.children.map((c) => c.name + ':' + c.type).join(', '));
// створка: закрыто → открыто
for (let i = 0; i < 200; i++) api.update(i * 0.016, 0.016, state);
console.log('closed slide', api.door.slide().toFixed(4), 'left sash world x', sl.position.x.toFixed(4), 'cold', api.lights.cold.intensity.toFixed(2));
state.balconyOpen = true;
for (let i = 0; i < 300; i++) api.update(4 + i * 0.016, 0.016, state);
console.log('open slide', api.door.slide().toFixed(4), 'left sash x', sl.position.x.toFixed(4), 'cold', api.lights.cold.intensity.toFixed(2), 'warm', api.lights.warm.intensity.toFixed(2));
const leftEdgeOpen = 2.498 + sl.position.x, rightEdgeOpen = 3.507 + sl.position.x;
console.log('open sash spans x', leftEdgeOpen.toFixed(3), rightEdgeOpen.toFixed(3), 'passage width', (leftEdgeOpen - 2.498).toFixed(3), 'clear of right jamb', rightEdgeOpen < 4.502);
state.balconyOpen = false;
for (let i = 0; i < 400; i++) api.update(10 + i * 0.016, 0.016, state);
console.log('closed again slide', api.door.slide().toFixed(4), 'left sash x', sl.position.x.toFixed(4));
// php: поиск банок по именам групп/сеток
const jarGlass = find('jar-glass'); const labels = find('jar-labels');
console.log('jarGlass bbox', new THREE.Box3().setFromObject(jarGlass).min.toArray().map((v) => +v.toFixed(2)), new THREE.Box3().setFromObject(jarGlass).max.toArray().map((v) => +v.toFixed(2)));
console.log('bulbs', find('garland-bulbs')?.count, 'crystal', find('ice-crystals')?.count, 'snow', find('snow-caps')?.count + '+' + find('snow-shade')?.count, 'icicles', find('icicles')?.count);
console.log('lights', root.getObjectsByProperty('isLight', true).map((l) => l.name + ' ' + l.intensity + ' d' + l.distance + ' ' + l.color.getHexString()).join(' | '));
