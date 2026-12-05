const C = 'prisma-v1';
const F = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'js/main.js', 'js/game.js', 'js/data.js', 'js/audio.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // réseau d'abord (mises à jour rapides), cache en secours hors ligne
  e.respondWith(fetch(e.request).then(res => { if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return res; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
