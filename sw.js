// Service worker de la web de la boda.
// - Web (HTML, JS, CSS, imágenes propias): primero la red; si no hay cobertura, la copia guardada.
// - Fotos del álbum (nombres únicos, nunca cambian): primero la copia guardada → se ven al instante
//   y no se gastan datos ni el límite de descarga de Supabase en volver a bajarlas.
const VERSION = 'v24';
const APP = `boda-app-${VERSION}`;
const THUMBS = `boda-mini-${VERSION}`;
const FULL = `boda-fotos-${VERSION}`;
const LIMITS = { [THUMBS]: 1500, [FULL]: 120 }; // nº máximo de fotos guardadas en el móvil

// Al instalarse guarda ya toda la web (la lista sale del propio index.html), así funciona
// sin cobertura desde la primera visita.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP);
    try {
      const res = await fetch('./', { cache: 'no-cache' });
      const html = await res.clone().text();
      await cache.put('./', res);
      const assets = [...html.matchAll(/<link[^>]+href="([^"]+)"/g)]
        .map((m) => m[1])
        .filter((href) => !href.startsWith('http') && !href.startsWith('data:'));
      const images = ['assets/img/perro.webp', 'assets/img/perro-burbuja.webp'];
      await cache.addAll([...new Set([...assets, ...images])]);
    } catch { /* sin conexión durante la instalación: se irá guardando al navegar */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [APP, THUMBS, FULL];
    let updated = false;
    for (const key of await caches.keys()) if (!keep.includes(key)) { await caches.delete(key); updated = true; }
    await self.clients.claim();
    // Había una versión anterior: avisa a las pestañas abiertas para que se recarguen con la nueva
    // en cuanto puedan (la propia web espera si hay una subida a medias o la cámara abierta).
    if (updated) for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage({ type: 'boda-update' });
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.pathname.includes('/storage/v1/object/public/fotos/')) {
    if (url.searchParams.has('descarga')) return; // descargas del ZIP: no se guardan
    const cache = /_mini\.\w+$/.test(url.pathname) ? THUMBS : FULL;
    event.respondWith(cacheFirst(req, cache));
    return;
  }

  if (url.origin === location.origin) event.respondWith(networkFirst(req));
});

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    await cache.put(req, res.clone());
    trim(name);
  }
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(APP);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw e;
  }
}

// Borra las fotos más antiguas guardadas cuando se pasa del límite.
let trimming = false;
async function trim(name) {
  if (trimming) return;
  trimming = true;
  try {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    const extra = keys.length - LIMITS[name];
    for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
  } finally {
    trimming = false;
  }
}
