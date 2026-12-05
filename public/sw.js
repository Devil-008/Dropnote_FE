// Minimal network-first Service Worker for DropNote PWA installability.
// Never intercepts API, Socket.IO, or direct Cloudflare R2 uploads/downloads.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/socket.io/')
  ) {
    return;
  }
  event.respondWith(fetch(event.request));
});
