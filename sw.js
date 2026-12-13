const CACHE_STATIC = 'bgs-scorehub-static-v1';
const CACHE_IMAGES = 'bgs-scorehub-images-v1';

const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/api-cache.js',
  './js/perf-guard.js',
  './js/feed-worker.js',
  './js/modals.js'
];

// Install: simpan kerangka utama aplikasi
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_STATIC)
      .then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

// Activate: bersihkan cache versi lama
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_STATIC && key !== CACHE_IMAGES)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// Fetch Strategy
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1. Jangan cache request API live di Service Worker (ditangani oleh js/api-cache.js)
  const isLiveApi =
    url.hostname.includes('site.api.espn.com') ||
    url.hostname.includes('replit.app') ||
    url.hostname.includes('vercel.app') ||
    url.pathname.includes('/api/');
  if (isLiveApi) return;

  // 2. Cache-First untuk Logo Klub, Foto Pemain, & Font/Icon CDN
  const isImageOrFont =
    req.destination === 'image' ||
    req.destination === 'font' ||
    url.hostname.includes('espncdn.com') ||
    url.hostname.includes('wikimedia.org') ||
    url.hostname.includes('cdnjs.cloudflare.com');

  if (isImageOrFont) {
    event.respondWith(
      caches.open(CACHE_IMAGES).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch (e) {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // 3. Stale-While-Revalidate untuk file HTML/CSS/JS lokal
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_STATIC).then(async (cache) => {
        const cached = await cache.match(req);
        const fetchPromise = fetch(req)
          .then((networkRes) => {
            if (networkRes && networkRes.ok) {
              cache.put(req, networkRes.clone());
            }
            return networkRes;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      })
    );
  }
});
