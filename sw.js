// sw.js — AgriTrust PWA v4 (NetworkFirst pour pages dynamiques)
const CACHE_STATIC = 'agritrust-static-v4';
const ASSETS = [
  '/', '/index.html',
  '/harvest.html',
  '/balance.html',
  '/sell.html',
  '/profile.html',
  '/admin.html',
  '/settings.html',
  '/offline.html',
  '/css/style.css',
  '/manifest.json',
  '/assets/icons/icon-192.svg',
  '/assets/icons/icon-512.svg',
  '/assets/icons/icon-maskable.svg',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap'
];

// === INSTALLATION ===
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_STATIC).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

// === ACTIVATION ===
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.map(k => k !== CACHE_STATIC && caches.delete(k)))
    )
  );
  self.clients.claim();
});

// === FETCH HANDLER ===
self.addEventListener('fetch', event => {
  const req = event.request;

  // ignorer POST, PUT, etc.
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isLocal = url.origin === location.origin;

  // NetworkFirst pour les pages HTML et scripts dynamiques
  if (
    req.mode === 'navigate' ||
    req.destination === 'document' ||
    req.destination === 'script'
  ) {
    event.respondWith(networkFirst(req));
    return;
  }

  // CacheFirst pour les assets statiques (images, css, fonts)
  if (
    req.destination === 'style' ||
    req.destination === 'image' ||
    req.destination === 'font'
  ) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // Fallback général : NetworkFirst
  event.respondWith(networkFirst(req));
});

// === STRATÉGIES ===
async function networkFirst(req) {
  try {
    const res = await fetch(req);
    const cache = await caches.open(CACHE_STATIC);
    cache.put(req, res.clone());
    return res;
  } catch (err) {
    const cached = await caches.match(req);
    return cached || caches.match('/offline.html');
  }
}

async function cacheFirst(req) {
  const cached = await caches.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  const cache = await caches.open(CACHE_STATIC);
  cache.put(req, res.clone());
  return res;
}

// === MESSAGE HANDLER ===
self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});
