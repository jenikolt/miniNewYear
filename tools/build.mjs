// miniNewYear · tools/build.mjs
// Собирает ES-модули в один классический IIFE-бандл (работает по file://),
// затем делает автономный miniNewYear-standalone.html со встроенными CSS, шрифтами и JS.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(path.join(ROOT, p), 'utf8');
const kb = (n) => (n / 1024).toFixed(1) + ' КБ';
const MINIFY = !process.argv.includes('--no-minify');

await mkdir(path.join(ROOT, 'dist'), { recursive: true });
console.log('Сборка miniNewYear' + (MINIFY ? ' (минифицированная)' : ' (отладочная)') + '…');

const result = await build({
  absWorkingDir: ROOT,
  entryPoints: ['js/main.js'],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: MINIFY,
  keepNames: true,
  legalComments: 'none',
  sourcemap: false,
  metafile: true,
  outfile: 'dist/miniNewYear.bundle.js',
  logLevel: 'warning',
  banner: { js: '/* miniNewYear · Двенадцать без пяти · Three.js-миниатюра · 2027. Собрано из ES-модулей; работает без сервера. */' },
});
if (result.errors && result.errors.length) { console.error(result.errors); process.exit(1); }
const bundle = await read('dist/miniNewYear.bundle.js');

// ---- Автономный HTML -------------------------------------------------------
const html = await read('index.html');
let index = html.replace(/  <!-- PWA -->[\s\S]*?<!-- \/PWA -->\r?\n/, '');
const worker = await read('tools/sw.js');
const hash = createHash('sha256').update(worker);
const assets = [];
function addAsset(file, content) {
  assets.push(file);
  hash.update(file).update(content);
}
addAsset('index.html', html);
addAsset('dist/miniNewYear.bundle.js', bundle);
const manifest = await read('manifest.webmanifest');
addAsset('manifest.webmanifest', manifest);
for (const { src } of JSON.parse(manifest).icons) addAsset(src, await readFile(path.join(ROOT, src)));
let css = '';
for (const file of ['fonts.css', 'style.css']) {
  let text = await read('css/' + file);
  addAsset('css/' + file, text);
  if (file === 'fonts.css') {
    const fontDir = path.join(ROOT, 'assets', 'fonts');
    const fontUrl = /url\(["']?\.\.\/assets\/fonts\/([^"')]+)["']?\)/g;
    const cache = new Map();
    for (const [, name] of text.matchAll(fontUrl)) {
      if (cache.has(name)) continue;
      const data = await readFile(path.join(fontDir, name));
      addAsset('assets/fonts/' + name, data);
      cache.set(name, 'data:font/woff2;base64,' + data.toString('base64'));
    }
    text = text.replace(fontUrl, (_, name) => `url('${cache.get(name)}')`);
  }
  css += '\n/* ===== ' + file + ' ===== */\n' + text;
}
css = css.replace(/<\/style/gi, '<\\/style');

const linkRe = /^[ \t]*<link rel="stylesheet"[^>]*\/?>\r?\n?/gm;
const links = index.match(linkRe) || [];
if (links.length !== 2) throw new Error('В index.html ожидались 2 подключения CSS, найдено ' + links.length);
index = index.replace(linkRe, '');
index = index.replace('</head>', () => '  <!-- Единый стиль: fonts.css + style.css; шрифты встроены как data URI -->\n  <style>\n' + css + '\n  </style>\n</head>');

const scriptRe = /^[ \t]*<script src="\.\/dist\/miniNewYear\.bundle\.js"[^>]*><\/script>\r?\n?/m;
if (!scriptRe.test(index)) throw new Error('В index.html не найдена ссылка на dist/miniNewYear.bundle.js');
const inlineBundle = bundle.replace(/<\/script/gi, '<\\/script');
index = index.replace(scriptRe, () => '<script>\n' + inlineBundle + '\n</script>\n');

const leftovers = index.match(/(?:src|href)="\.\/(?:css|js|dist|assets)\/[^"]*"/g);
if (leftovers) throw new Error('Standalone всё ещё ссылается на локальные файлы: ' + leftovers.join(', '));
if (/url\(["']?\.\.\/assets\//.test(index)) throw new Error('Standalone всё ещё содержит относительный url() шрифта');

const standalonePath = path.join(ROOT, 'miniNewYear-standalone.html');
await writeFile(standalonePath, index, 'utf8');

// Версия кэша меняется только при изменении файлов приложения.
const version = hash.digest('hex').slice(0, 16);
await writeFile(path.join(ROOT, 'sw.js'),
  `// Собрано tools/build.mjs\nconst VERSION = '${version}';\nconst ASSETS = ${JSON.stringify(assets, null, 2)};\n${worker}`);

// ---- Отчёт ----------------------------------------------------------------
const inputs = Object.entries(result.metafile?.outputs || {}).map(([k, v]) => ({ name: path.basename(k), bytes: v.bytes, inputs: Object.keys(v.inputs || {}).length }));
const info = {
  builtAt: new Date().toISOString(), minified: MINIFY,
  bundleBytes: Buffer.byteLength(bundle), standaloneBytes: Buffer.byteLength(index),
  indexBytes: Buffer.byteLength(html), cssBytes: Buffer.byteLength(css),
};
const jsFiles = (await readdir(path.join(ROOT, 'js'), { recursive: true })).filter((p) => p.endsWith('.js'));
info.sourceModules = jsFiles.length;
await writeFile(path.join(ROOT, 'dist', 'build-info.json'), JSON.stringify(info, null, 2) + '\n', 'utf8');

console.log('  dist/miniNewYear.bundle.js      ' + kb(info.bundleBytes));
console.log('  miniNewYear-standalone.html     ' + kb(info.standaloneBytes) + '  (один файл, без сети и сервера)');
console.log('  index.html + css/ + dist/       ' + kb(info.indexBytes) + ' + CSS ' + kb(info.cssBytes));
console.log('  исходных JS-модулей: ' + info.sourceModules + '; собрано: ' + inputs.length + ' артефакт(ов)');
console.log('Готово. Открывайте index.html или miniNewYear-standalone.html двойным щелчком.');
