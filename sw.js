// Hand in Pfote – Handy-App: Programmdateien für den Start ohne Netz zwischenspeichern.
// Kundendaten werden hier nicht gespeichert (die kommen direkt aus der Dropbox).
const VERSION = 'hip-handy-1.4.0';
const DATEIEN = ['./', './index.html', './app.css', './app.js', './lib.js', './dbx.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/held-hund.webp', './fonts/allura-latin-400-normal.woff2',
  './fonts/ibm-plex-sans-latin-400-normal.woff2', './fonts/ibm-plex-sans-latin-500-normal.woff2', './fonts/ibm-plex-sans-latin-600-normal.woff2',
  './fonts/ibm-plex-sans-latin-700-normal.woff2', './fonts/ibm-plex-sans-condensed-latin-600-normal.woff2', './fonts/ibm-plex-sans-condensed-latin-700-normal.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(DATEIEN)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'aktivieren') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Dropbox nie zwischenspeichern
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const treffer = await c.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
    if (treffer) return treffer;
    try {
      const r = await fetch(e.request);
      if (r.ok && /\/(vendor|fonts|icons)\//.test(url.pathname)) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      if (e.request.mode === 'navigate') return (await c.match('./index.html')) || Response.error();
      throw err;
    }
  })());
});
