// Cache de l'application (pas des données) pour l'ouvrir hors ligne. Réseau d'abord : une mise à jour du dépôt est prise dès qu'on est en ligne.
const C = 'lifttrack-simple-1', FILES = ['./', 'index.html', 'style.css', 'manifest.json', 'js/vault.js', 'js/exercises.js', 'js/core.js', 'js/builder.js', 'js/workout.js', 'js/app.js', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('data.enc.json')) return;   // les données ne passent jamais par le cache
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
