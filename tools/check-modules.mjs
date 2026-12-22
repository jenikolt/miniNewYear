// miniNewYear · tools/check-modules.mjs
// Проверка бюджета исходников: строки, размер, оценка токенов, отсутствие сети.
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIMIT = 800;
const TOKEN_LIMIT = 30000;
const TOKEN_DIV = 3.6; // консервативная оценка для кода с русскими комментариями

const files = (await readdir(path.join(ROOT, 'js'), { recursive: true })).filter((p) => p.endsWith('.js')).map((p) => p.split(path.sep).join('/')).sort();
const rows = [];
let failed = 0;
for (const rel of files) {
  const full = path.join(ROOT, 'js', rel);
  const text = await readFile(full, 'utf8');
  const raw = text.split(/\r?\n/);
  if (raw.length && raw[raw.length - 1] === '') raw.pop();
  const total = raw.length;
  const nonEmpty = raw.filter((l) => l.trim().length > 0).length;
  const bytes = Buffer.byteLength(text);
  const tokens = Math.ceil(bytes / TOKEN_DIV);
  const isModule = rel.startsWith('props/') || rel.startsWith('app/') || rel.startsWith('world/');
  const over = total > LIMIT || tokens > TOKEN_LIMIT;
  if (over) failed += 1;
  rows.push({ rel: 'js/' + rel.replaceAll('\\', '/'), total, nonEmpty, bytes, tokens, isModule, over });
}
const pad = (s, n) => String(s).padEnd(n, ' ');
console.log(pad('файл', 30) + pad('строк', 7) + pad('непустых', 10) + pad('КБ', 8) + pad('~токенов', 10) + 'статус');
console.log('-'.repeat(80));
for (const r of rows) {
  const flag = r.over ? '> ЛИМИТ' : (r.total >= 600 ? 'ok (крупный блок)' : 'компактный helper');
  console.log(pad(r.rel, 30) + pad(r.total, 7) + pad(r.nonEmpty, 10) + pad((r.bytes / 1024).toFixed(1), 8) + pad(r.tokens, 10) + flag);
}
console.log('-'.repeat(80));
const totalLines = rows.reduce((a, r) => a + r.total, 0);
const large = rows.filter((r) => r.total >= 600);
const compact = rows.filter((r) => r.total < 600);
console.log('Файлов: ' + rows.length + ', строк всего: ' + totalLines + '.');
console.log('Крупных семантических блоков 600–800 строк: ' + large.length + ' (' + large.map((r) => r.rel.split('/').pop().replace('.js', '')).join(', ') + ').');
console.log('Компактных helper-модулей (<600 строк): ' + compact.length + '.');
console.log('Лимит: ≤ ' + LIMIT + ' строк и ≤ ' + TOKEN_LIMIT + ' токенов на файл; крупные содержательные блоки — 600–800 строк.');

// Дополнительные проверки гигиены.
const checks = [];
const allJs = (await Promise.all(files.map(async (rel) => ({ rel, text: await readFile(path.join(ROOT, 'js', rel), 'utf8') }))));
const randoms = allJs.filter((f) => /Math\.random\s*\(/.test(f.text)).map((f) => f.rel);
checks.push(['Math.random() в js/ (нужен детерминированный makeRng)', randoms.length === 0, randoms.join(', ')]);
const fetchy = allJs.filter((f) => /\b(fetch|XMLHttpRequest|importScripts)\s*\(/.test(f.text)).map((f) => f.rel);
checks.push(['сетевые загрузки в js/', fetchy.length === 0, fetchy.join(', ')]);
const html = await readFile(path.join(ROOT, 'index.html'), 'utf8');
const css = (await readFile(path.join(ROOT, 'css', 'style.css'), 'utf8')) + (await readFile(path.join(ROOT, 'css', 'fonts.css'), 'utf8'));
const extHtml = (html.match(/(?:src|href)="https?:\/\//g) || []).length;
const extCss = (css.match(/url\(["']?https?:\/\//g) || []).length;
checks.push(['внешние http(s)-ресурсы в HTML/CSS', extHtml + extCss === 0, 'html=' + extHtml + ', css=' + extCss]);
const reqFiles = ['index.html', 'js/main.js', 'js/world/room.js', 'js/world/lighting.js', 'js/props/table.js', 'js/props/feast.js', 'js/props/tree.js', 'js/props/wall.js', 'js/props/cat.js', 'js/props/study.js', 'js/props/balcony.js', 'js/app/ui.js', 'js/app/audio.js', 'js/world/effects.js'];
const missing = [];
for (const f of reqFiles) { try { await stat(path.join(ROOT, f)); } catch { missing.push(f); } }
checks.push(['все ключевые файлы на месте', missing.length === 0, missing.join(', ')]);
for (const [name, ok, detail] of checks) { console.log((ok ? '  ok    ' : '  FAIL  ') + name + (detail ? ' [' + detail + ']' : '')); if (!ok) failed += 1; }
if (failed) { console.log('Проверка не пройдена: ' + failed + ' замечаний.'); process.exit(1); }
console.log('Проверка пройдена.');
