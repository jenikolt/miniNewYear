const noopCtx = () => new Proxy({}, { get(_, k) { if (k === 'measureText') return () => ({ width: 120 }); if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} }); return () => {}; }, set() { return true; } });
globalThis.document = { createElement: (tag) => ({ width: 0, height: 0, tagName: tag, getContext: () => noopCtx() }) };
const THREE = await import('three');
const { createBalcony } = await import('../js/props/balcony.js');
const matCache = new Map();
const materials = new Proxy({}, { get(_, name) { if (!matCache.has(name)) matCache.set(name, new THREE.MeshStandardMaterial({ color: 0xccbbaa })); return matCache.get(name); } });
const api = createBalcony({ THREE, scene: new THREE.Scene(), state: {}, materials, textures: { anisotropy: 4 } });
const root = api.group; root.updateMatrixWorld(true);
root.traverse((o) => {
  if (!o.isMesh) return;
  const b = new THREE.Box3().setFromObject(o);
  if (b.max.x > 4.825 || b.min.x < 2.25 || b.max.y > 2.74 || b.min.y < -0.02 || b.min.z < -5.62 || b.max.z > -3.1) {
    console.log('OUT', o.name, o.type, o.isInstancedMesh ? 'x' + o.count : '', 'min', b.min.toArray().map((v) => +v.toFixed(2)), 'max', b.max.toArray().map((v) => +v.toFixed(2)));
  }
});
// shelf overlap check: any jar overlapping shelf boards? jars top, x range 2.52..2.68, z... top shelf at 1.49; ledge was at 1.59..1.64
console.log('done');
