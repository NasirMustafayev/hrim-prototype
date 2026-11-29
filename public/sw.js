// Service Worker for HRim PWA
//
// v3 changes the caching strategy, and the new cache name makes the activate
// handler below delete the v2 cache. v2 served every GET from the cache first,
// including the HTML pages. The HTML names the hashed JS and CSS bundles, so an
// installed clock app kept loading the version it was installed with, and a
// deploy never reached it until someone cleared the site's data.
const CACHE_NAME = 'hrim-attendance-v3';
const urlsToCache = [
  '/',
  '/clock',
  '/hrimlogo1.svg',
  '/favicon.ico'
];

// Install event - cache resources for offline use
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Service Worker: Caching files');
        return cache.addAll(urlsToCache);
      })
      .catch((err) => {
        console.error('Service Worker: Cache failed', err);
      })
  );
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('Service Worker: Deleting old cache', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  return self.clients.claim();
});

function cacheCopy(request, response) {
  // Only same-origin, successful responses; opaque or error responses would
  // otherwise be replayed as if they were the real thing.
  if (response && response.ok && response.type === 'basic') {
    const copy = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Skip non-GET requests and API calls: attendance must never be answered
  // from a cache.
  if (request.method !== 'GET' || request.url.includes('/api/')) {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // Pages: network first, so a deploy is picked up on the next open. The
  // cached copy is only for when the device is offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => cacheCopy(request, response))
        .catch(async () =>
          (await caches.match(request)) ||
          (await caches.match('/clock')) ||
          (await caches.match('/'))
        )
    );
    return;
  }

  // Build output under /assets/ has a content hash in its filename, so a file
  // cached under a given name can never go stale. Cache first is safe here.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) => cached || fetch(request).then((response) => cacheCopy(request, response))
      )
    );
    return;
  }

  // Everything else (icons, manifest) keeps its name when it changes: network
  // first, cache as the offline fallback.
  event.respondWith(
    fetch(request)
      .then((response) => cacheCopy(request, response))
      .catch(() => caches.match(request))
  );
});

// Background sync for offline attendance submissions
self.addEventListener('sync', (event) => {
  if (event.tag === 'attendance-sync') {
    event.waitUntil(syncAttendance());
  }
});

async function syncAttendance() {
  // Get pending attendance records from IndexedDB
  // This would be implemented with IndexedDB for offline storage
  console.log('Background sync: Syncing attendance records');
}
