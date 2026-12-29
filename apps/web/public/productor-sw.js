// Terra Link instalada como aplicación del PRODUCTOR (D-59, corregida 2026-12-29). Es la misma plataforma: este service worker
// no agrega pantallas ni datos propios. Solo guarda las páginas y los archivos de la web que el productor ya abrió, para que la
// aplicación instalada abra rápido y, sin señal, muestre la última versión de la página en lugar del error del navegador.
// No intercepta la API ni otros orígenes: los datos siguen viniendo del servidor y su autorización no cambia.
const CACHE = 'tl-productor-v1';
const SHELL = ['/', '/productor.webmanifest', '/android-chrome-192x192.png', '/android-chrome-512x512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tl-productor-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API, mapas y demás: sin tocar
  if (url.pathname.startsWith('/_next/static/')) {
    // Archivos con huella en el nombre: no cambian, se sirven desde el equipo si ya están.
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      if (res.ok) { const copy = res.clone(); void caches.open(CACHE).then((c) => c.put(request, copy)); }
      return res;
    })));
    return;
  }
  if (request.mode === 'navigate') {
    // Páginas: primero la red (siempre la versión vigente); sin señal, la última guardada de esa página o el inicio.
    event.respondWith(fetch(request).then((res) => {
      if (res.ok) { const copy = res.clone(); void caches.open(CACHE).then((c) => c.put(url.pathname, copy)); }
      return res;
    }).catch(() => caches.match(url.pathname).then((hit) => hit || caches.match('/'))));
  }
});
