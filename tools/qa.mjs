// miniNewYear · tools/qa.mjs
// Полный QA по file://: обзор, ракурсы, все интерактивы, полночь, помощь, звук,
// мышь, клавиатура, мобильная вёрстка, standalone-сборка, нагрузка.
// Запуск: node tools/qa.mjs   (нужен установленный Chrome/Chromium)
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'screenshots');
const QA = path.join(ROOT, 'qa');
await mkdir(SHOTS, { recursive: true }); await mkdir(QA, { recursive: true });
const LOG = path.join(QA, 'qa-log.txt'); writeFileSync(LOG, '');
const origLog = console.log;
console.log = (...args) => { const s = new Date().toISOString().slice(11, 19) + ' ' + args.map((a) => typeof a === 'string' ? a : JSON.stringify(a)).join(' '); appendFileSync(LOG, s + '\n'); origLog(s); };

const CANDIDATES = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Users/admin/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe'].filter(Boolean);
const CHROME = CANDIDATES.find((p) => existsSync(p));
if (!CHROME) { console.error('Chrome не найден. Задайте CHROME_PATH.'); process.exit(2); }
const ARGS = ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'];

const report = { startedAt: new Date().toISOString(), browser: CHROME, checks: [], failures: [], consoleErrors: [], pageErrors: [], warnings: [], externalRequests: [], requestFailures: [], screenshots: [], metrics: {}, mobile: {}, standalone: {}, perf: {} };
function check(name, ok, detail = '') { report.checks.push({ name, ok: !!ok, detail: String(detail) }); if (!ok) report.failures.push(name + (detail ? ' — ' + detail : '')); console.log((ok ? '  ok   ' : '  FAIL ') + name + (detail ? '  [' + detail + ']' : '')); }
function wire(page, tag) {
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error') { report.consoleErrors.push(tag + ': ' + t.slice(0, 600)); console.log('[console.error ' + tag + ']', t.slice(0, 400)); }
    else if (m.type() === 'warning' && !/GPU stall|GL Driver Message/.test(t)) report.warnings.push(tag + ': ' + t.slice(0, 400));
  });
  page.on('pageerror', (e) => { report.pageErrors.push(tag + ': ' + e.message.slice(0, 600)); console.log('[pageerror ' + tag + ']', e.message.slice(0, 600)); });
  page.on('requestfailed', (r) => report.requestFailures.push(tag + ': ' + r.url() + ' ' + ((r.failure() && r.failure().errorText) || '')));
  page.on('request', (r) => { const u = r.url(); if (!(u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:'))) report.externalRequests.push(tag + ': ' + u); });
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ARGS });
async function shot(page, name, wait = 100) { if (wait) await page.waitForTimeout(wait); await page.screenshot({ path: path.join(SHOTS, name) }); report.screenshots.push(name); console.log('  shot', name); }
async function sim(page, s) { await page.evaluate((sec) => { const A = window.__MININEWYEAR__; A.advanceSim(sec); A.renderNow(); }, s); await page.waitForTimeout(80); }
async function S(page) { return page.evaluate(() => JSON.parse(JSON.stringify(window.__MININEWYEAR__.state))); }
async function P(page) { return page.evaluate(() => ({ open: document.getElementById('spot-panel').classList.contains('is-open'), title: document.getElementById('spot-title').textContent, action: document.getElementById('spot-action-label').textContent, disabled: document.getElementById('spot-action').disabled, status: document.getElementById('spot-status').textContent })); }
async function ready(page) {
  await page.waitForFunction(() => !!(window.__MININEWYEAR__ && window.__MININEWYEAR__.ready()), null, { timeout: 180000 });
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 });
  await page.waitForFunction(() => { const l = document.getElementById('loader'); return l && l.hidden; }, null, { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => { const A = window.__MININEWYEAR__; A.pauseLoop(); A.setQuality('high'); });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(750);
  await page.evaluate(() => window.__MININEWYEAR__.renderNow());
}

let fatal = null;
try {
  // ===== 1. DESKTOP 1440×900 =================================================
  console.log('=== Desktop 1440×900 · index.html по file:// ===');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); wire(page, 'desktop');
  const url = pathToFileURL(path.join(ROOT, 'index.html')).href;
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(350);
  const loaderVisible = await page.evaluate(() => { const l = document.getElementById('loader'); return !!l && !l.hidden && !l.classList.contains('is-done'); });
  await shot(page, '00-loader.png', 0);
  check('загрузчик показан до готовности сцены', loaderVisible);
  await ready(page);
  const loadMs = Date.now() - t0;
  report.metrics.loadMs = loadMs;
  await page.waitForTimeout(600); await page.evaluate(() => window.__MININEWYEAR__.renderNow());
  check('страница открылась по file:// и сцена готова', await page.evaluate(() => window.__MININEWYEAR__.ready()));
  check('ошибок сборки нет', (await page.evaluate(() => window.__MININEWYEAR__.errors().length)) === 0, JSON.stringify(await page.evaluate(() => window.__MININEWYEAR__.errors().map((e) => e.message))));
  check('8 меток в обзоре', (await page.locator('.hotspot:not([hidden])').count()) === 8, String(await page.locator('.hotspot:not([hidden])').count()));
  check('6 вкладок ракурсов', (await page.locator('.view-tab').count()) === 6);
  check('стартовые состояния верны', JSON.stringify(await S(page)) === JSON.stringify({ treeLightsOn: true, tvFrame: 0, tvOn: true, toastAt: -1, newYear: false, catPettedAt: -1, catPetCount: 0, balconyOpen: false, studyLampOn: false, cabinetOpen: false, soundOn: false, markersOn: true, view: 'overview', selectedId: null }), JSON.stringify(await S(page)));
  const m0 = await page.evaluate(() => window.__MININEWYEAR__.getMetrics());
  report.metrics.overview = { calls: m0.calls, triangles: m0.triangles, meshes: m0.meshes, instances: m0.instances, lights: m0.lights, casters: m0.casters, textures: m0.textures, geometries: m0.geometries, programs: m0.programs, materials: m0.materials, points: m0.points };
  console.log('  metrics:', JSON.stringify(report.metrics.overview));
  check('бюджет сцены: ≤ 700 draw calls', m0.calls <= 700, String(m0.calls));
  check('бюджет сцены: ≤ 320k треугольников', m0.triangles <= 320000, String(m0.triangles));
  check('бюджет сцены: ≤ 16 источников света', m0.lights <= 16, String(m0.lights));
  check('нет горизонтального скролла на 1440×900', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot(page, '01-overview.png');

  // Прямое попадание по предметам (raycast по прокси-объёмам).
  const picks = await page.evaluate(() => {
    const A = window.__MININEWYEAR__; const c = A.camera; const V = c.position.constructor; const W = innerWidth, H = innerHeight;
    const pick = (p) => { const v = new V(p[0], p[1], p[2]).project(c); const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H; return { id: A.pickAt(x, y), x: Math.round(x), y: Math.round(y) }; };
    return { table: pick([0.75, 0.95, 0.25]), champagne: pick([1.61, 0.96, 0.71]), cat: pick([3.86, 0.82, 1.55]), study: pick([-4.2, 0.95, 0.75]), tree: pick([-1.4, 1.4, -2.28]), shelf: pick([0.5, 2.45, -2.9]) };
  });
  check('pick: стол', picks.table.id === 'table', JSON.stringify(picks.table));
  check('pick: шампанское', picks.champagne.id === 'champagne', JSON.stringify(picks.champagne));
  check('pick: кот', picks.cat.id === 'cat', JSON.stringify(picks.cat));
  check('pick: тихая комната', picks.study.id === 'study', JSON.stringify(picks.study));
  check('pick: ёлка', picks.tree.id === 'tree', JSON.stringify(picks.tree));
  check('pick: стенка', picks.shelf.id === 'shelf', JSON.stringify(picks.shelf));

  // Прямой клик по коту мышью (не по DOM-метке).
  await page.mouse.move(picks.cat.x, picks.cat.y); await page.mouse.click(picks.cat.x, picks.cat.y);
  await sim(page, 2.2); let p = await P(page); let s = await S(page);
  check('клик по коту в сцене открывает его карточку', p.open && p.title.includes('Пельмень') && s.selectedId === 'cat', JSON.stringify({ title: p.title, id: s.selectedId }));
  await page.locator('#spot-close').click(); await page.waitForTimeout(150);
  await page.evaluate(() => window.__MININEWYEAR__.view('overview')); await sim(page, 2.2); await page.waitForTimeout(650);
  await page.locator('.view-tab[data-view="table"]').click(); await sim(page, 2.2); await page.waitForTimeout(650);
  check('вкладка «Стол»: 2 метки и активная вкладка', (await page.locator('.hotspot:not([hidden])').count()) === 2 && (await page.locator('.view-tab[data-view="table"]').getAttribute('aria-current')) === 'true', String(await page.locator('.hotspot:not([hidden])').count()));
  await shot(page, '02-table-view.png');
  await page.locator('.view-tab[data-view="overview"]').click(); await sim(page, 2.2); await page.waitForTimeout(700);
  await shot(page, '03-overview-after-return.png');

  // ==== ЁЛКА ====
  await page.locator('button.hotspot[data-id="tree"] .hotspot__tag').click(); await sim(page, 2.2);
  p = await P(page); s = await S(page);
  check('клик по метке ёлки открывает карточку и ракурс', p.open && p.title.includes('Ёлка') && s.selectedId === 'tree' && (await page.evaluate(() => document.body.dataset.view)) === 'tree', JSON.stringify({ title: p.title }));
  await shot(page, '04-tree-panel.png', 250);
  await page.locator('#spot-action').click(); await sim(page, 0.9); s = await S(page); p = await P(page);
  check('гирлянда гаснет', s.treeLightsOn === false && p.action.includes('Зажечь'), JSON.stringify({ action: p.action, status: p.status }));
  await shot(page, '05-tree-lights-off.png');
  await page.locator('#spot-action').click(); await sim(page, 0.9);
  check('гирлянда зажигается снова', (await S(page)).treeLightsOn === true);

  // ==== ТЕЛЕВИЗОР ====
  await page.evaluate(() => window.__MININEWYEAR__.select('tv')); await sim(page, 2.2);
  p = await P(page); check('карточка ТВ открыта', p.open && p.title.includes('Поздравление'), JSON.stringify({ title: p.title, status: p.status }));
  await shot(page, '06-tv-address.png', 250);
  await page.locator('#spot-action').click(); await sim(page, 0.6); s = await S(page); p = await P(page);
  check('ТВ: кадр 1 — Кремль и куранты', s.tvFrame === 1 && p.status.includes('Кремль'), JSON.stringify({ frame: s.tvFrame, status: p.status }));
  await shot(page, '07-tv-kremlin.png');
  await page.locator('#spot-action').click(); await sim(page, 0.6); s = await S(page); p = await P(page);
  check('ТВ: кадр 2 — поздравление с 2027 годом', s.tvFrame === 2 && p.status.includes('2027'), JSON.stringify({ frame: s.tvFrame, status: p.status }));
  await shot(page, '08-tv-newyear-frame.png');

  // ==== СТЕНКА ====
  await page.evaluate(() => window.__MININEWYEAR__.select('shelf')); await sim(page, 2.2);
  p = await P(page); check('карточка стенки открыта', p.open && p.title.includes('стенка'), JSON.stringify({ title: p.title }));
  await shot(page, '09-shelf-panel.png', 250);
  await page.locator('#spot-action').click(); await sim(page, 1.5); s = await S(page); p = await P(page);
  check('сервант открылся', s.cabinetOpen === true && p.action.includes('Закрыть'), JSON.stringify({ action: p.action, status: p.status }));
  await shot(page, '10-shelf-open.png');
  await page.locator('#spot-close').click(); await page.waitForTimeout(250);
  await shot(page, '11-shelf-open-no-panel.png');
  await sim(page, 0.4);
  check('крестик закрывает карточку', !(await P(page)).open && (await S(page)).selectedId === null);
  await page.evaluate(() => window.__MININEWYEAR__.select('shelf')); await sim(page, 1.2);
  await page.locator('#spot-action').click(); await sim(page, 1.2);
  check('сервант закрылся', (await S(page)).cabinetOpen === false);
  await page.locator('#spot-close').click(); await page.waitForTimeout(150);

  // ==== ОБЗОР → ТОСТ → ПОЛНОЧЬ ====
  await page.evaluate(() => window.__MININEWYEAR__.view('overview')); await sim(page, 2.2); await page.waitForTimeout(800);
  await page.locator('#hero-toast').click(); await page.waitForTimeout(120); s = await S(page);
  check('CTA «Поднять бокалы» запускает тост и ракурс стола', s.toastAt >= 0 && s.view === 'table' && s.newYear === false, JSON.stringify({ toastAt: Math.round(s.toastAt), view: s.view }));
  await sim(page, 0.9);
  const fx = await page.evaluate(() => JSON.parse(JSON.stringify(window.__MININEWYEAR__.effects.stats)));
  check('конфетти пошли', fx.confettiActive === true, JSON.stringify({ active: fx.confettiActive, settled: fx.confettiSettled }));
  await shot(page, '12-toast-confetti.png', 150);
  await page.evaluate(() => { const A = window.__MININEWYEAR__; A.advanceSim(1.3); A.renderNow(); });
  await page.waitForTimeout(50); s = await S(page);
  const ny = await page.evaluate(() => ({ clock: document.getElementById('clock-text').textContent, banner: document.getElementById('newyear-banner').classList.contains('is-on'), ctaDone: document.getElementById('hero-toast').classList.contains('is-done'), ctaLabel: document.getElementById('hero-toast-label').textContent, bodyNY: document.body.classList.contains('is-newyear') }));
  check('полночь: newYear, ТВ кадр 2, часы 00:00', s.newYear === true && s.tvFrame === 2 && ny.clock.includes('2027') && ny.clock.includes('00:00'), JSON.stringify({ s: { newYear: s.newYear, tvFrame: s.tvFrame }, clock: ny.clock }));
  check('баннер Нового года показан', ny.banner === true && ny.bodyNY === true, JSON.stringify(ny));
  await shot(page, '13-newyear-banner.png', 100);
  await page.waitForTimeout(3700);
  check('баннер скрылся через 3.2 с', await page.evaluate(() => !document.getElementById('newyear-banner').classList.contains('is-on')));
  await shot(page, '14-after-midnight.png', 200);
  await page.locator('.view-tab[data-view="tree"]').click(); await sim(page, 2.2); await page.waitForTimeout(700);
  await shot(page, '15-tv-after-midnight.png');
  check('после полуночи ТВ показывает кадр 2', (await S(page)).tvFrame === 2);

  // ==== БАЛКОН ====
  await page.locator('.view-tab[data-view="balcony"]').click(); await sim(page, 2.2); await page.waitForTimeout(650);
  check('вкладка «Балкон» активна', (await page.locator('.view-tab[data-view="balcony"]').getAttribute('aria-current')) === 'true');
  await page.locator('button.hotspot[data-id="balcony"] .hotspot__tag').click({ timeout: 8000 }).catch(async (e) => { console.log('  (fallback) balcony marker:', e.message.slice(0, 110)); await page.evaluate(() => window.__MININEWYEAR__.select('balcony')); });
  await sim(page, 2.2); p = await P(page);
  check('карточка балкона открыта', p.open && p.title.includes('балкон'), JSON.stringify({ title: p.title, status: p.status }));
  await shot(page, '16-balcony-closed.png', 250);
  await page.locator('#spot-action').click(); await sim(page, 1.9); s = await S(page); p = await P(page);
  const slide = await page.evaluate(() => window.__MININEWYEAR__.modules.balcony.door.slide());
  check('балконная дверь открылась', s.balconyOpen === true && slide > 0.8, JSON.stringify({ slide: +slide.toFixed(2), action: p.action }));
  await shot(page, '17-balcony-open.png');
  const fx2 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__MININEWYEAR__.effects.stats)));
  check('снег в проёме усилился', (fx2.snowOpen || 0) > 0, JSON.stringify({ open: fx2.open }));
  await page.locator('#spot-action').click(); await sim(page, 1.9);
  check('балконная дверь закрылась', (await S(page)).balconyOpen === false);
  await page.locator('#spot-close').click(); await page.waitForTimeout(150);

  // ==== ТИХАЯ КОМНАТА ====
  await page.locator('.view-tab[data-view="study"]').click(); await sim(page, 2.2); await page.waitForTimeout(650);
  check('вкладка «Тихая комната»: 1 метка', (await page.locator('.hotspot:not([hidden])').count()) === 1, String(await page.locator('.hotspot:not([hidden])').count()));
  await shot(page, '18-study-off.png');
  await page.locator('button.hotspot[data-id="study"] .hotspot__tag').click({ timeout: 8000 }).catch(async (e) => { console.log('  (fallback) study marker:', e.message.slice(0, 110)); await page.evaluate(() => window.__MININEWYEAR__.select('study')); });
  await sim(page, 2.2); p = await P(page);
  check('карточка тихой комнаты открыта', p.open && p.title.includes('Кабинет'), JSON.stringify({ title: p.title, status: p.status }));
  await shot(page, '19-study-panel-off.png', 250);
  await page.locator('#spot-action').click(); await sim(page, 2.0); s = await S(page); p = await P(page);
  check('лампа в тихой комнате включилась', s.studyLampOn === true && p.action.includes('Выключить'), JSON.stringify({ action: p.action, status: p.status }));
  await shot(page, '20-study-lamp-on.png');
  await page.locator('#spot-action').click(); await sim(page, 1.8);
  check('лампа выключилась', (await S(page)).studyLampOn === false);
  await page.locator('#spot-close').click(); await page.waitForTimeout(120);

  // ==== КОТ ====
  await page.locator('.view-tab[data-view="cat"]').click(); await sim(page, 2.2); await page.waitForTimeout(650);
  await shot(page, '21-cat-view.png');
  await page.locator('button.hotspot[data-id="cat"] .hotspot__tag').click({ timeout: 8000 }).catch(async (e) => { console.log('  (fallback) cat marker:', e.message.slice(0, 110)); await page.evaluate(() => window.__MININEWYEAR__.select('cat')); });
  await sim(page, 2.2); p = await P(page);
  check('карточка кота открыта', p.open && p.title.includes('Пельмень'), JSON.stringify({ title: p.title, status: p.status }));
  await page.locator('#spot-action').click(); await sim(page, 0.85); s = await S(page); p = await P(page);
  check('кот поглажен и мурчит', s.catPetCount === 1 && p.status.includes('мурчит'), JSON.stringify({ count: s.catPetCount, status: p.status }));
  await shot(page, '22-cat-petted.png');
  await sim(page, 2.2); p = await P(page);
  check('через 2.5 с кот снова сопит', p.status.includes('сопит') || p.status.includes('спит'), p.status);
  await page.locator('#spot-close').click(); await page.waitForTimeout(150);

  // ==== UI: метки, звук, помощь, мышь, клавиатура ====
  await page.evaluate(() => window.__MININEWYEAR__.view('overview')); await sim(page, 2.2); await page.waitForTimeout(850);
  await page.locator('#btn-markers').click(); await page.waitForTimeout(200);
  let ui = await page.evaluate(() => ({ pressed: document.getElementById('btn-markers').getAttribute('aria-pressed'), hidden: document.getElementById('hotspot-layer').classList.contains('is-hidden'), state: window.__MININEWYEAR__.state.markersOn }));
  check('M: метки скрываются', ui.pressed === 'false' && ui.hidden && ui.state === false, JSON.stringify(ui));
  await page.locator('#btn-markers').click(); await page.waitForTimeout(200);
  check('M: метки возвращаются', (await page.evaluate(() => ({ hidden: document.getElementById('hotspot-layer').classList.contains('is-hidden'), off: document.getElementById('btn-markers').getAttribute('aria-pressed') }))).hidden === false);
  await page.locator('#btn-sound').click(); await page.waitForTimeout(800);
  ui = await page.evaluate(() => ({ pressed: document.getElementById('btn-sound').getAttribute('aria-pressed'), state: window.__MININEWYEAR__.state.soundOn, audio: window.__MININEWYEAR__.audio.getStats() }));
  check('звук включён (WebAudio)', ui.pressed === 'true' && ui.state === true && ui.audio.enabled === true, JSON.stringify({ pressed: ui.pressed, ctx: ui.audio.contextState }));
  check('аудио без ошибок и клипов', ui.audio.errors === 0, JSON.stringify({ errors: ui.audio.errors, voices: ui.audio.voices }));
  await page.locator('#btn-sound').click(); await page.waitForTimeout(500);
  check('звук выключен', (await page.evaluate(() => window.__MININEWYEAR__.state.soundOn)) === false);
  await page.locator('#btn-help').click(); await page.waitForTimeout(450);
  check('памятка открыта', await page.evaluate(() => document.getElementById('help-dialog').open));
  await shot(page, '23-help.png', 0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(350);
  check('Escape закрывает памятку', !(await page.evaluate(() => document.getElementById('help-dialog').open)));
  const camBefore = await page.evaluate(() => window.__MININEWYEAR__.getCameraState());
  await page.mouse.move(760, 500); await page.mouse.down(); await page.mouse.move(860, 520, { steps: 8 }); await page.mouse.up(); await sim(page, 0.8);
  const camAfter = await page.evaluate(() => window.__MININEWYEAR__.getCameraState());
  check('перетаскивание вращает камеру', Math.abs(camAfter.theta - camBefore.theta) > 0.05, camBefore.theta.toFixed(3) + ' → ' + camAfter.theta.toFixed(3));
  await page.evaluate(() => { const A = window.__MININEWYEAR__; A.view('overview'); A.advanceSim(2.2); A.renderNow(); }); await page.waitForTimeout(500);
  const cam2 = await page.evaluate(() => window.__MININEWYEAR__.getCameraState());
  await page.mouse.move(900, 500); await page.mouse.wheel(0, -300); await sim(page, 0.8);
  const cam3 = await page.evaluate(() => window.__MININEWYEAR__.getCameraState());
  check('колесо приближает', cam3.radius < cam2.radius - 0.5, cam2.radius.toFixed(2) + ' → ' + cam3.radius.toFixed(2));
  await page.keyboard.press('2'); await sim(page, 1.8); await page.waitForTimeout(350);
  check('клавиша 2 включает ракурс «Стол»', (await page.evaluate(() => document.body.dataset.view)) === 'table');
  await page.keyboard.press('1'); await sim(page, 1.8); await page.waitForTimeout(550);

  // ==== НАГРУЗКА / CPU ======================================================
  report.perf = await page.evaluate(() => {
    const A = window.__MININEWYEAR__; A.pauseLoop(); A.view('overview'); A.advanceSim(2.2); A.renderNow();
    let t = performance.now(); A.advanceSim(1.0); const simMs = performance.now() - t;
    A.renderNow(); const times = []; for (let i = 0; i < 3; i += 1) { const q = performance.now(); A.renderNow(); times.push(performance.now() - q); }
    return { simCpuMsPerSimSecond: +simMs.toFixed(1), renderMs: times.map((v) => +v.toFixed(1)), avgRenderMs: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1), dpr: A.renderer.getPixelRatio() };
  });
  console.log('  perf:', JSON.stringify(report.perf));
  const mf = await page.evaluate(() => window.__MININEWYEAR__.getMetrics());
  report.metrics.final = { calls: mf.calls, triangles: mf.triangles, lights: mf.lights, textures: mf.textures, programs: mf.programs };
  await shot(page, '24-overview-return.png', 400);
  check('рендер в headless не зависает (≤ 4 с/кадр, программный SwiftShader)', report.perf.avgRenderMs < 4000, String(report.perf.avgRenderMs) + ' мс');
  check('обновление логики за 1 с симуляции < 150 мс CPU', report.perf.simCpuMsPerSimSecond < 150, String(report.perf.simCpuMsPerSimSecond) + ' мс');
  await ctx.close();

  // ===== 2. MOBILE 390×844 ===================================================
  console.log('=== Mobile 390×844 ===');
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const mpage = await mctx.newPage(); wire(mpage, 'mobile');
  await mpage.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'load', timeout: 60000 });
  await ready(mpage);
  await mpage.waitForTimeout(700); await mpage.evaluate(() => window.__MININEWYEAR__.renderNow());
  report.mobile.overview = await mpage.evaluate(() => { const r = (s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; }; const layer = document.getElementById('hotspot-layer'); return { inner: [innerWidth, innerHeight], scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, hero: r('#hero'), cta: r('#hero-toast'), rail: r('#view-rail'), topbar: r('#topbar'), layerVisibility: getComputedStyle(layer).visibility, innerW: innerWidth }; });
  check('мобильная вёрстка без горизонтального скролла', report.mobile.overview.scrollW <= report.mobile.overview.innerW, JSON.stringify(report.mobile.overview));
  check('на мобильном обзор: метки уступают место герою', report.mobile.overview.layerVisibility === 'hidden', report.mobile.overview.layerVisibility);
  await shot(mpage, '25-mobile-overview.png');
  await mpage.locator('.view-tab[data-view="table"]').click(); await sim(mpage, 2.2); await mpage.waitForTimeout(600);
  await shot(mpage, '26-mobile-table.png');
  check('на мобильном ракурс «Стол»: 2 метки', (await mpage.locator('.hotspot:not([hidden])').count()) === 2, String(await mpage.locator('.hotspot:not([hidden])').count()));
  await mpage.locator('button.hotspot[data-id="table"] .hotspot__tag').click({ timeout: 8000 }).catch(async (e) => { console.log('  (fallback) mobile marker:', e.message.slice(0, 120)); await mpage.evaluate(() => window.__MININEWYEAR__.select('table')); });
  await sim(mpage, 2.2); await mpage.waitForTimeout(500);
  report.mobile.panel = await mpage.evaluate(() => { const b = document.getElementById('spot-panel').getBoundingClientRect(); const r = document.getElementById('view-rail').getBoundingClientRect(); return { panel: { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), h: Math.round(b.height) }, railTop: Math.round(r.top), open: document.getElementById('spot-panel').classList.contains('is-open'), heroVis: getComputedStyle(document.getElementById('hero')).visibility, scrollW: document.documentElement.scrollWidth }; });
  check('на мобильном карточка открыта как нижний лист', report.mobile.panel.open && report.mobile.panel.panel.r <= 390 && report.mobile.panel.panel.l >= 0, JSON.stringify(report.mobile.panel));
  check('нижний лист не перекрывает планку ракурсов', report.mobile.panel.panel.b <= report.mobile.panel.railTop + 1, JSON.stringify({ bottom: report.mobile.panel.panel.b, railTop: report.mobile.panel.railTop }));
  await shot(mpage, '27-mobile-panel.png');
  await mpage.locator('#spot-close').click(); await mpage.waitForTimeout(250);
  await mpage.locator('.view-tab[data-view="overview"]').click(); await sim(mpage, 2.2); await mpage.waitForTimeout(800);
  await mpage.locator('#btn-help').click(); await mpage.waitForTimeout(450);
  const mh = await mpage.evaluate(() => { const b = document.getElementById('help-dialog').getBoundingClientRect(); return { open: document.getElementById('help-dialog').open, l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), sw: document.documentElement.scrollWidth }; });
  check('на мобильном памятка открыта и помещается по ширине', mh.open && mh.l >= 0 && mh.r <= 390 && mh.sw <= 390, JSON.stringify(mh));
  await shot(mpage, '28-mobile-help.png', 100);
  await mpage.locator('#help-close').click(); await mpage.waitForTimeout(250);
  await mctx.close();

  // ===== 3. STANDALONE =======================================================
  console.log('=== Standalone HTML ===');
  const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const spage = await sctx.newPage(); wire(spage, 'standalone');
  await spage.goto(pathToFileURL(path.join(ROOT, 'miniNewYear-standalone.html')).href, { waitUntil: 'load', timeout: 60000 });
  await ready(spage);
  await spage.waitForTimeout(600); await spage.evaluate(() => window.__MININEWYEAR__.renderNow());
  check('standalone-файл открылся по file://', await spage.evaluate(() => window.__MININEWYEAR__.ready()));
  check('standalone: нет ошибок сборки', (await spage.evaluate(() => window.__MININEWYEAR__.errors().length)) === 0);
  await shot(spage, '29-standalone-overview.png', 300);
  check('standalone: все метки на месте', (await spage.locator('.hotspot:not([hidden])').count()) === 8, String(await spage.locator('.hotspot:not([hidden])').count()));
  await sctx.close();

  // ===== ИТОГИ ===============================================================
  check('нет ошибок в консоли', report.consoleErrors.length === 0, report.consoleErrors.join(' | ').slice(0, 300));
  check('нет необработанных ошибок страницы', report.pageErrors.length === 0, report.pageErrors.join(' | ').slice(0, 300));
  check('нет внешних сетевых запросов', report.externalRequests.length === 0, report.externalRequests.join(' | ').slice(0, 300));
  check('нет неудачных запросов', report.requestFailures.length === 0, report.requestFailures.join(' | ').slice(0, 300));
  check('нет предупреждений WebGL/ шейдеров', !report.warnings.some((w) => /THREE|Shader|WebGL|GLSL|nominal range/i.test(w)), report.warnings.filter((w) => /THREE|Shader|WebGL|GLSL|nominal range/i.test(w)).join(' | ').slice(0, 300));
  report.finishedAt = new Date().toISOString();
  report.passed = report.failures.length === 0;
  await writeFile(path.join(QA, 'qa-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('--- ИТОГ ---');
  console.log('проверок: ' + report.checks.length + ', пройдено: ' + report.checks.filter((c) => c.ok).length + ', провалено: ' + report.failures.length);
  console.log('скриншотов: ' + report.screenshots.length + ', время загрузки: ' + loadMs + ' мс, предупреждений (не WebGL): ' + report.warnings.length);
  if (report.failures.length) { console.log('ПРОВАЛЫ:', JSON.stringify(report.failures, null, 2)); process.exitCode = 1; }
  else console.log('QA ПРОЙДЕН. Отчёт: qa/qa-report.json, скриншоты: screenshots/');
} catch (err) {
  fatal = err; report.fatal = { message: err && err.message ? err.message : String(err), stack: err && err.stack ? String(err.stack) : '' }; console.log('FATAL', report.fatal);
  try { await writeFile(path.join(QA, 'qa-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8'); } catch (_) {}
  process.exitCode = 1;
} finally {
  await browser.close().catch(() => {});
}
