/**
 * Service Worker for پریاسکەی عەبدی (PWA, Offline Fallback & Background Push Notifications)
 */

const CACHE_NAME = 'pryaska-cache-v31';
const STATIC_ASSETS = [
  '/',
  '/offline.html',
  '/privacy.html',
  '/terms.html',
  '/manifest.json',
  '/css/tailwind.built.css',
  '/css/style.min.css',
  '/css/landing-heritage-test.min.css',
  '/css/app-heritage.min.css',
  '/css/app-dark-theme.min.css',
  '/css/sage-pattern.css',
  '/css/dreams-heritage.min.css',
  '/images/pryaska-sage-pattern.svg?v=3',
  '/images/pryaska-sage-pattern.webp?v=3',
  '/exams.html',
  '/css/exams.css',
  '/js/exams.js',
  '/hezara.html',
  '/css/hezara.css',
  '/js/hezara.js',
  '/js/sacred-text.js',
  '/js/share-sheet.js',
  '/js/triple-calendar.min.js',
  '/js/site-stats.js',
  '/js/post-views.min.js',
  '/js/compliance.js',
  '/js/global-search.js',
  '/images/logo.webp?v=1796050000',
  '/images/logo.jpg?v=1796050000',
  '/images/pryaska_icon.webp?v=6',
  '/images/avatar_male.svg?v=3.0',
  '/images/avatar_female.svg?v=3.0',
  '/images/icon-192.png?v=6',
  '/images/icon-512.png?v=6',
  '/favicon.png?v=6'
];

// Install: pre-cache app shell + offline folio
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(STATIC_ASSETS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

// Activate: clean up stale cache versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Background Web Push Notifications (VAPID)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'پریاسکەی عەبدی',
    body: 'ئاگادارییەکی نوێت بۆ هاتووە',
    icon: '/images/logo.jpg?v=1796050000',
    badge: '/favicon.png?v=6',
    tag: 'pryaska-notif',
    data: { url: '/' }
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch (e) {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body || '',
    icon: payload.icon || '/images/logo.jpg?v=1796050000',
    badge: payload.badge || '/favicon.png?v=6',
    tag: payload.tag || 'pryaska-notif',
    dir: 'rtl',
    lang: 'ckb',
    renotify: true,
    vibrate: [140, 60, 140],
    data: payload.data || { url: '/' }
  };

  event.waitUntil(
    self.registration.showNotification(payload.title || 'پریاسکەی عەبدی', options)
  );
});

// Clicking a notification focuses or opens the exact target URL
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/';
  let targetUrl = '/';
  try {
    targetUrl = new URL(rawUrl, self.location.origin).href;
  } catch (e) {
    targetUrl = self.location.origin + '/';
  }

  event.waitUntil((async () => {
    const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientList) {
      if ('focus' in client) {
        try {
          await client.focus();
          if (rawUrl && rawUrl !== '/' && 'navigate' in client) {
            await client.navigate(targetUrl).catch(() => {});
          }
          return client;
        } catch (e) {}
      }
    }
    if (self.clients.openWindow) {
      return self.clients.openWindow(targetUrl);
    }
  })());
});

// Fetch: Cache-first for versioned static assets (?v=/t=), Stale-While-Revalidate for unversioned assets, Network-first for HTML navigations
self.addEventListener('fetch', (event) => {
  const req = event.request;

  if (
    req.method !== 'GET' ||
    req.headers.has('range') ||
    req.url.includes('/socket.io/') ||
    req.url.includes('/api/') ||
    req.url.includes('/uploads/')
  ) {
    return;
  }

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isStaticAsset = isSameOrigin && /\.(js|css|webp|png|jpg|jpeg|svg|gif|ico|woff|woff2|ttf)$/i.test(url.pathname);
  const isVersionedAsset = isStaticAsset && (url.searchParams.has('v') || url.searchParams.has('t'));

  if (isVersionedAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((networkRes) => {
          if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone).catch(() => {}));
          }
          return networkRes;
        });
      })
    );
    return;
  }

  if (isStaticAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req).then((networkRes) => {
          if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone).catch(() => {}));
          }
          return networkRes;
        }).catch(() => cached);
        return cached || netFetch;
      })
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
          const resClone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, resClone).catch(() => {});
          });
        }
        return networkRes;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (req.mode === 'navigate') {
          const offlinePage = await caches.match('/offline.html');
          if (offlinePage) return offlinePage;
          const home = await caches.match('/');
          if (home) return home;
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
  );
});
