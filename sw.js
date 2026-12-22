/* Cache hors ligne : l'app fonctionne sans réseau sur le parcours. */
var CACHE = 'statsgolf-v3';
var FILES = ['./', 'index.html', 'style.css', 'analyse.js', 'app.js', 'courses.js', 'xlsx.js', 'bilan-image.js', 'logo-brigode.jpg', 'manifest.webmanifest', 'icons/brigode-192.png', 'icons/brigode-512.png', 'icons/brigode-180.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
/* Réseau d'abord (pour recevoir les mises à jour), cache si pas de réseau. */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (res) {
    var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); return res;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || caches.match('index.html'); }); }));
});
