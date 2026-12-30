// Terra Link instalada como aplicación del PRODUCTOR (D-59, corregida 2026-12-29). Es la misma plataforma: este service worker
// no agrega pantallas. Guarda en el equipo lo que el productor ya abrió con señal, para usarlo en la parcela sin señal:
//   · páginas y archivos de la web (las páginas, primero la red; los archivos con huella, desde el equipo);
//   · lecturas de la API (GET) de su sesión: primero la red; sin señal, la última respuesta guardada, marcada con su fecha
//     (cabecera x-terra-link-guardado) para que la pantalla diga que son datos guardados;
//   · el estilo y las teselas satelitales del mapa.
// No guarda escrituras: las capturas sin señal van a la cola de sincronización P0-024 (lib/field-outbox.ts) y el servidor las
// revalida al enviarlas. Al cerrar sesión, o si entra otro rol, la web borra estas cachés (lib/producer-app.tsx).
const VERSION = 'v4';
const PAGES = `tl-productor-paginas-${VERSION}`;
const DATA = `tl-productor-datos-${VERSION}`;
const MAPS = `tl-productor-mapa-${VERSION}`;
const params = new URL(self.location.href).searchParams;
const API = params.get('api') || '';
const MAPS_ORIGIN = params.get('maps') || '';
const SHELL = ['/', '/productor.webmanifest', '/android-chrome-192x192.png', '/android-chrome-512x512.png'];
// Lecturas que no se sirven desde el equipo: la sesión y la sincronización. El borrador de polígono abierto SÍ se guarda: sin señal
// se le pueden seguir añadiendo vértices (se envían con su identificador y el servidor los acepta solo si sigue abierto).
const NO_CACHE = [/^\/api\/v1\/auth\//, /\/sync\//, /\/devices$/];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tl-productor-') && ![PAGES, DATA, MAPS].includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const save = (cache, key, res) => { if (res.ok) { const copy = res.clone(); void caches.open(cache).then((c) => c.put(key, copy)); } return res; };

async function staticAsset(request) {
  const hit = await caches.match(request);
  return hit || save(PAGES, request, await fetch(request));
}

async function page(request, path) {
  try { return save(PAGES, path, await fetch(request)); } catch {
    return (await caches.match(path)) || (await caches.match('/'));
  }
}

async function storeApi(url, res) {
  const body = await res.arrayBuffer();
  const headers = new Headers(res.headers);
  headers.set('x-terra-link-guardado', new Date().toISOString());
  await (await caches.open(DATA)).put(url, new Response(body, { status: 200, headers }));
}
const cacheableApi = (url) => API && url.origin === API && url.pathname.startsWith('/api/v1/') && !NO_CACHE.some((r) => r.test(url.pathname));

async function apiRead(event, request) {
  try {
    const res = await fetch(request);
    if (res.ok) {
      const copy = res.clone();
      // El guardado termina aunque la página ya tenga su respuesta (si no, el navegador puede cortarlo).
      event.waitUntil(storeApi(request.url, copy));
    }
    return res;
  } catch (e) {
    const hit = await caches.match(request.url, { cacheName: DATA });
    if (hit) return hit;
    throw e;
  }
}

async function mapRead(request, url) {
  if (url.pathname.startsWith('/satelite/')) { // teselas: no cambian, primero el equipo
    const hit = await caches.match(request.url, { cacheName: MAPS });
    if (hit) return hit;
    const res = await fetch(request);
    if (res.status === 200) { const copy = res.clone(); void caches.open(MAPS).then((c) => c.put(request.url, copy)); }
    return res;
  }
  try { return save(MAPS, request.url, await fetch(request)); } catch {
    const hit = await caches.match(request.url, { cacheName: MAPS });
    if (hit) return hit;
    throw new Error('sin mapa guardado');
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/_next/static/')) event.respondWith(staticAsset(request));
    else if (request.mode === 'navigate') event.respondWith(page(request, url.pathname));
    return;
  }
  if (cacheableApi(url)) {
    event.respondWith(apiRead(event, request));
    return;
  }
  if (MAPS_ORIGIN && url.origin === MAPS_ORIGIN && (url.pathname === '/estilo.json' || url.pathname.startsWith('/satelite/'))) {
    event.respondWith(mapRead(request, url));
  }
});

// La web pide guardar de antemano las páginas del productor y las teselas alrededor de sus parcelas mientras hay señal.
self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'precache-pages' && Array.isArray(msg.paths)) {
    event.waitUntil((async () => {
      const cache = await caches.open(PAGES);
      for (const path of msg.paths) {
        try {
          const res = await fetch(path, { credentials: 'same-origin' });
          if (!res.ok) continue;
          const html = await res.clone().text();
          await cache.put(path, res);
          // Los archivos que esa página necesita para funcionar (scripts y estilos con huella).
          const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]);
          for (const a of new Set(assets)) if (!(await cache.match(a))) await cache.add(a).catch(() => undefined);
        } catch { /* sin señal: se intentará la próxima vez */ }
      }
    })());
  }
  // Lecturas que la web pide guardar con la sesión del productor: no dependen de que el navegador haya pasado cada petición de la
  // página por este service worker (al recargar o instalar, algunas pueden ir directo a la red). El token solo se usa para pedirlas.
  if (msg.type === 'cache-api' && Array.isArray(msg.urls) && typeof msg.token === 'string') {
    event.waitUntil((async () => {
      for (const u of msg.urls) {
        let url; try { url = new URL(u); } catch { continue; }
        if (!cacheableApi(url)) continue;
        try {
          const res = await fetch(url.href, { headers: { authorization: `Bearer ${msg.token}` } });
          if (res.ok) await storeApi(url.href, res);
        } catch { return; } // sin señal: se intentará la próxima vez
      }
    })());
  }
  if (msg.type === 'precache-tiles' && Array.isArray(msg.urls)) {
    event.waitUntil((async () => {
      const cache = await caches.open(MAPS);
      for (const u of msg.urls) {
        if (await cache.match(u)) continue;
        try { const res = await fetch(u); if (res.status === 200) await cache.put(u, res); } catch { return; }
      }
    })());
  }
});
