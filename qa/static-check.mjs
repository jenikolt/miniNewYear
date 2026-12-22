// miniNewYear · qa/static-check.mjs
// Статические проверки интерфейса: разметка, контракт, ресурсы, шрифты, классы.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const QA_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(QA_DIR, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const html = read('index.html');
const css = read('css/style.css');
const fonts = read('css/fonts.css');
const ui = read('js/app/ui.js');

let pass = 0;
const fails = [];
const warns = [];
const ok = (cond, name, detail) => {
  if (cond) pass += 1;
  else fails.push(name + (detail !== undefined ? ' :: ' + detail : ''));
};
const warn = (cond, name, detail) => {
  if (!cond) warns.push(name + (detail !== undefined ? ' :: ' + detail : ''));
};

// --- обязательные id из ARCH.md, раздел 7 ---
const REQUIRED = [
  'scene-canvas', 'loader', 'loader-step-label', 'topbar', 'brand', 'clock-label',
  'btn-sound', 'btn-markers', 'btn-help', 'hero', 'hero-toast', 'hotspot-layer',
  'view-rail', 'spot-panel', 'spot-kicker', 'spot-title', 'spot-subtitle', 'spot-body',
  'spot-facts', 'spot-note', 'spot-action', 'spot-status', 'spot-close', 'newyear-banner',
  'help-dialog', 'toast-stack', 'live-region',
];
for (const id of REQUIRED) {
  const re = new RegExp('id="' + id + '"', 'g');
  const count = (html.match(re) || []).length;
  ok(count === 1, 'id #' + id + ' ровно один', count);
}

// --- дубли id ---
const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
ok(dup.length === 0, 'нет дублирующихся id', dup.join(','));

// --- контракт разметки ---
ok(/<html lang="ru">/.test(html), 'html lang=ru');
ok(/<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/.test(html), 'viewport с viewport-fit');
ok(/<canvas id="scene-canvas"/.test(html), 'canvas#scene-canvas в разметке');
ok(/<dialog id="help-dialog"/.test(html), 'help-dialog — нативный <dialog>');
ok(/id="spot-panel"[^>]*role="dialog"/.test(html), 'spot-panel role=dialog');
ok(/id="spot-panel"[^>]*aria-hidden="true"/.test(html), 'spot-panel скрыта по умолчанию');
ok(/id="spot-panel"[^>]*aria-labelledby="spot-title"/.test(html), 'spot-panel aria-labelledby');
ok(/id="newyear-banner"[^>]*aria-hidden="true"/.test(html), 'баннер скрыт по умолчанию');
ok(/id="btn-sound"[^>]*aria-pressed="false"/.test(html), 'btn-sound aria-pressed=false');
ok(/id="btn-markers"[^>]*aria-pressed="true"/.test(html), 'btn-markers aria-pressed=true');
ok(/id="live-region"[^>]*aria-live="polite"/.test(html), 'live-region aria-live');
ok(/id="toast-stack"[^>]*aria-live="polite"/.test(html), 'toast-stack aria-live');
ok(/id="help-dialog"[^>]*aria-labelledby="help-title"/.test(html), 'help-dialog aria-labelledby');
ok(/id="help-scroll"[^>]*tabindex="0"/.test(html), 'help-scroll доступен с клавиатуры');
ok(/<link rel="stylesheet" href="\.\/css\/fonts\.css">/.test(html), 'подключён css/fonts.css');
ok(/<link rel="stylesheet" href="\.\/css\/style\.css">/.test(html), 'подключён css/style.css');
ok(/<script src="\.\/dist\/miniNewYear\.bundle\.js"><\/script>\s*<\/body>\s*<\/html>\s*$/.test(html), 'классический скрипт ./dist/miniNewYear.bundle.js в конце body');
ok(!/<script[^>]*type="module"/.test(html), 'нет module-скрипта');
ok((html.match(/<button\b/g) || []).length >= 7, 'статический интерактив — настоящие <button> (остальные создаёт ui.js)', (html.match(/<button\b/g) || []).length);
ok(!/<a\s[^>]*href=/.test(html), 'нет ссылок-пустышек');
ok(!/onclick=/.test(html), 'нет inline-обработчиков');
ok(/<noscript>/.test(html), 'есть noscript');

// --- русский текст в HTML: только loader/noscript/title/meta/комментарии ---
const bodyRaw = html.slice(html.indexOf('<body'));
const loaderStart = bodyRaw.indexOf('<!-- Загрузчик');
const afterLoader = bodyRaw.indexOf('<!-- Верхняя панель -->');
const loaderBlock = bodyRaw.slice(loaderStart, afterLoader);
let rest = bodyRaw.slice(0, loaderStart) + bodyRaw.slice(afterLoader);
rest = rest.replace(/<!--[\s\S]*?-->/g, '');
rest = rest.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
ok(loaderStart > 0 && afterLoader > loaderStart, 'маркеры блока загрузчика найдены');
ok(!/[А-Яа-яЁё]/.test(rest), 'вне loader/noscript нет захардкоженного русского текста', (rest.match(/[А-Яа-яЁё][^<>]{0,30}/) || [''])[0]);
ok(loaderBlock.includes('МИНИАТУРА № 07') && loaderBlock.includes('Двенадцать') && loaderBlock.includes('без пяти'), 'loader содержит статичный заголовок и kicker');
ok(loaderBlock.includes('id="loader-step-label"') && loaderBlock.includes('id="loader-dots"') && loaderBlock.includes('id="loader-bar"'), 'loader: шаг, точки, прогресс-бар');
ok(loaderBlock.includes('class="loader__emblem"'), 'loader: эмблема');
ok((loaderBlock.match(/loader__kicker-line/g) || []).length === 2, 'loader: линии kicker');
for (const sample of ['Квартира на шестерых', 'Ёлка-красавица', 'Погасить гирлянду', 'Как осмотреть квартиру', 'Памятка гостю', 'Нажимайте на огоньки']) {
  ok(!rest.includes(sample) && !loaderBlock.includes(sample), 'текст из content.js не захардкожен: ' + sample);
}

// --- внешние ресурсы и сеть ---
const ext = (html.match(/https?:\/\/[^\s"'<>]+/g) || []).filter((u) => u !== 'http://www.w3.org/2000/svg');
ok(ext.length === 0, 'index.html без внешних URL', ext.join(','));
ok((css.match(/https?:\/\/[^\s"'()]+/g) || []).length === 0, 'style.css без внешних URL');
ok((fonts.match(/https?:\/\/[^\s"'()]+/g) || []).length === 0, 'fonts.css без внешних URL');
ok((ui.match(/https?:\/\/[^\s"'\x60]+/g) || []).length === 0, 'ui.js без внешних URL');
ok(!/fetch\s*\(|XMLHttpRequest|WebSocket|EventSource/.test(ui), 'ui.js без сетевых запросов');
ok(!/from\s+['"]three['"]/.test(ui), 'ui.js не импортирует three');
ok(/from\s+['"]\.\/content\.js['"]/.test(ui), 'ui.js импортирует ./content.js');
ok(/export function createUI/.test(ui) && /export default createUI/.test(ui), 'ui.js экспортирует createUI и default');

// --- шрифты ---
const fontUrls = [...fonts.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
ok(fontUrls.length === 16, '16 @font-face (Manrope 5×2 + JetBrains 3×2)', fontUrls.length);
const missingFonts = fontUrls.filter((u) => !fs.existsSync(path.resolve(ROOT, 'css', u)));
ok(missingFonts.length === 0, 'все файлы шрифтов на месте', missingFonts.join(','));
ok((fonts.match(/font-display:\s*swap/g) || []).length === 16, 'font-display: swap у всех начертаний');
ok(fonts.includes('Manrope') && fonts.includes('JetBrains Mono'), 'подключены Manrope и JetBrains Mono');
ok(css.includes("'Palatino Linotype'"), 'Palatino в стеке заголовков');

// --- ui.js: id и классы ---
const byIdRefs = [...ui.matchAll(/byId\('([^']+)'\)/g)].map((m) => m[1]);
const missingIds = byIdRefs.filter((id) => !ids.includes(id));
ok(missingIds.length === 0, 'все byId(...) в ui.js есть в HTML', missingIds.join(','));
const uiLines = ui.split('\n').length;
ok(uiLines >= 500 && uiLines <= 800, 'ui.js: 500–800 строк', uiLines);

const jsClasses = new Set();
for (const m of ui.matchAll(/makeEl\([^,]+,\s*'([^']+)'/g)) jsClasses.add(m[1]);
for (const m of ui.matchAll(/className\s*=\s*'([^']+)'/g)) for (const c of m[1].split(/\s+/)) jsClasses.add(c);
for (const m of ui.matchAll(/classList\.(?:add|remove|toggle|contains)\('([^']+)'/g)) jsClasses.add(m[1]);
const stateClasses = ['is-ready', 'is-hidden', 'is-open', 'is-active', 'is-offscreen', 'is-flip', 'is-done', 'is-current', 'is-after', 'is-newyear', 'is-on', 'is-out', 'is-in', 'has-panel', 'is-help-open'];
const missingCssClasses = [];
for (const c of jsClasses) {
  const re = new RegExp('\\.' + c + '(?![a-zA-Z0-9_-])');
  if (!re.test(css)) missingCssClasses.push(c);
}
ok(missingCssClasses.length === 0, 'все классы из ui.js описаны в style.css', missingCssClasses.join(','));
const missingStateCss = stateClasses.filter((c) => !new RegExp('\\.' + c + '(?![a-zA-Z0-9_-])').test(css));
warn(missingStateCss.length === 0, 'state-классы без CSS (не критично): ' + missingStateCss.join(','));

// --- CSS: скобки, адаптив, доступность ---
let depth = 0;
let minDepth = 0;
for (const ch of css) { if (ch === '{') depth += 1; else if (ch === '}') { depth -= 1; minDepth = Math.min(minDepth, depth); } }
ok(depth === 0 && minDepth === 0, 'баланс фигурных скобок в style.css', 'depth=' + depth);
ok(/@media \(max-width: 820px\)/.test(css), 'мобильный брейкпоинт 820px');
ok(/@media \(max-width: 700px\)/.test(css), 'брейкпоинт памятки 700px');
ok(/@media \(prefers-reduced-motion: reduce\)/.test(css), 'prefers-reduced-motion');
ok(/100dvh/.test(css), 'используется 100dvh');
ok(/overflow-x: auto/.test(css) && /mask-image/.test(css), 'планка ракурсов: скролл + затухание у краёв');
ok(/backdrop-filter/.test(css), 'есть аккуратное стекло (backdrop-filter)');
ok((css.match(/backdrop-filter/g) || []).length <= 8, 'backdrop-filter не размазан по всему экрану', (css.match(/backdrop-filter/g) || []).length);
ok(/:focus-visible/.test(css), 'видимый focus-visible');
ok(/scrollbar-width: thin/.test(css), 'тонкие скроллбары панели/памятки');
ok(/\.spot-panel\.is-open/.test(css) && /\.hotspot\.is-active/.test(css) && /\.view-tab\.is-active/.test(css), 'ключевые состояния описаны в CSS');
ok(/\.help__paper/.test(css) && /\.help::backdrop/.test(css), 'стили памятки и подложки');
ok(/\.loader\.is-done/.test(css), 'плавное скрытие загрузчика');
ok(/\.newyear-banner\.is-on/.test(css), 'показ баннера');
ok(/\.hotspot:not\(\.is-active\) \.hotspot__label/.test(css), 'мобильные метки: номер без подписи, подпись в aria-label');
ok(/\.hero__title-b[\s\S]*font-style: italic/.test(css), 'вторая строка заголовка курсивом');
ok(/\.hero \{[\s\S]*?pointer-events: none/.test(css), 'hero pointer-events: none');
ok(/\.newyear-banner \{[\s\S]*?pointer-events: none/.test(css), 'баннер pointer-events: none');

// --- размеры ---
const sizes = {};
for (const rel of ['index.html', 'css/fonts.css', 'css/style.css', 'js/app/ui.js']) {
  const text = read(rel);
  sizes[rel] = { bytes: Buffer.byteLength(text, 'utf8'), lines: text.split('\n').length };
}
const report = { pass, fail: fails.length, failures: fails, warnings: warns, sizes };
fs.writeFileSync(path.join(QA_DIR, 'static-check-report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log('Static check: ' + pass + ' passed, ' + fails.length + ' failed, ' + warns.length + ' warnings');
for (const f of fails) console.log('  FAIL  ' + f);
for (const w of warns) console.log('  warn  ' + w);
console.log('Sizes: ' + JSON.stringify(sizes));
if (fails.length) process.exitCode = 1;
