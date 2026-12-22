// Проверка: верх ночного фона (y 2.42) не виден из overview-камер (скрыт карнизом/стеной).
const cams = {
  overview: [2.58, 9.55, 13.95],
  mobileOverview: (() => { const t=[0.62,0.72,-0.45], th=0.2, ph=1.03, r=16.6; const sp=Math.sin(ph); return [t[0]+r*sp*Math.sin(th), t[1]+r*Math.cos(ph), t[2]+r*sp*Math.cos(th)]; })(),
  balcony: [3.828, 2.817, -0.135],
};
const occ = [
  // стены
  [-2.2, 2.48, 0, 2.85, -3.36, -3.2], [2.48, 4.52, 2.36, 2.85, -3.36, -3.2], [4.52, 4.8, 0, 2.85, -3.36, -3.2], [4.8, 4.96, 0, 2.85, -3.2, 3.3],
  // карниз (trim) + снег на нём
  [2.265, 4.82, 2.64, 2.72, -5.60, -5.435], [4.62, 4.82, 2.64, 2.72, -5.60, -3.36], [2.265, 2.405, 2.64, 2.72, -5.60, -3.36],
  [2.28, 4.82, 2.72, 2.78, -5.60, -5.46],
  // фриз + стёкла/рамы (на случай лучей через окно)
  [2.30, 4.80, 2.44, 2.64, -5.535, -5.465],
];
function hits(c, p, b) {
  let tmin = 0, tmax = 1;
  for (let i = 0; i < 3; i++) { const ci=c[i], pi=p[i], lo=b[i*2], hi=b[i*2+1], d=pi-ci; if (Math.abs(d)<1e-9) { if (ci<lo||ci>hi) return false; } else { let a=(lo-ci)/d, bb=(hi-ci)/d; if (a>bb)[a,bb]=[bb,a]; tmin=Math.max(tmin,a); tmax=Math.min(tmax,bb); if (tmin>tmax) return false; } }
  return tmax>0.001 && tmin<0.999;
}
for (const [name, c] of Object.entries(cams)) {
  let visTop = 0, visCount = 0, maxY = 0;
  let bands = {};
  for (let y = 0.1; y <= 2.421; y += 0.02) for (let x = 2.281; x <= 4.82; x += 0.04) {
    const p = [x, y, -6.42];
    if (occ.some((b) => hits(c, p, b))) continue;
    if (name === 'balcony') { /* видимость через дверь не считаем строго — только габарит */ }
    visCount++; maxY = Math.max(maxY, y);
  }
  console.log(name, 'camera', c.map((v) => +v.toFixed(2)), 'видимых точек фона:', visCount, 'max y:', maxY.toFixed(2));
  // отдельно: верхняя кромка фона
  let edgeVisible = 0; for (let x = 2.281; x <= 4.82; x += 0.02) if (!occ.some((b) => hits(c, [x, 2.42, -6.42], b))) edgeVisible++;
  console.log('  верхняя кромка y=2.42 видна в', edgeVisible, 'из 128 точек');
}
