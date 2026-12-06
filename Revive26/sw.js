/*
 * Revive 26 service worker.
 * Kept intentionally cache-free: every request goes straight to the network so
 * reception check-in data is always live. It only exists to make the Reception
 * page installable on Android/Chrome, which requires an active service worker
 * with a fetch handler.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // No respondWith(): the browser performs its normal network request.
});
