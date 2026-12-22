// Собрано tools/build.mjs
const VERSION = 'a42be5b7171d812a';
const ASSETS = [
  "index.html",
  "dist/miniNewYear.bundle.js",
  "manifest.webmanifest",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "css/fonts.css",
  "assets/fonts/manrope-cyrillic-400.woff2",
  "assets/fonts/manrope-latin-400.woff2",
  "assets/fonts/manrope-cyrillic-500.woff2",
  "assets/fonts/manrope-latin-500.woff2",
  "assets/fonts/manrope-cyrillic-600.woff2",
  "assets/fonts/manrope-latin-600.woff2",
  "assets/fonts/manrope-cyrillic-700.woff2",
  "assets/fonts/manrope-latin-700.woff2",
  "assets/fonts/manrope-cyrillic-800.woff2",
  "assets/fonts/manrope-latin-800.woff2",
  "assets/fonts/jetbrains-mono-cyrillic-400.woff2",
  "assets/fonts/jetbrains-mono-latin-400.woff2",
  "assets/fonts/jetbrains-mono-cyrillic-500.woff2",
  "assets/fonts/jetbrains-mono-latin-500.woff2",
  "assets/fonts/jetbrains-mono-cyrillic-600.woff2",
  "assets/fonts/jetbrains-mono-latin-600.woff2",
  "css/style.css"
];

const PREFIX = `miniNewYear:${self.registration.scope}:`;
const CACHE = PREFIX + VERSION;
const urls = new Set(ASSETS.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  if (url.href === self.registration.scope) url.pathname += 'index.html';
  if (!urls.has(url.href)) return;
  event.respondWith(caches.match(url.href, { cacheName: CACHE }).then(hit => hit || fetch(request)));
});
