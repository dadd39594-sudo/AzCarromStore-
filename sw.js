// AZ Carrom Store v13.6 — Zero-Cache Network-Only Service Worker
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Always bypass HTTP/WebView cache for HTML, CSS, JS, and JSON updates
  if (req.mode === 'navigate' || /\.(html|css|js|json)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(req.url, {
        cache: 'no-store',
        credentials: 'same-origin',
        redirect: 'follow'
      }).catch(() => fetch(req))
    );
  }
});
