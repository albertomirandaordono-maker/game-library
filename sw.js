// Service worker: la app funciona sin conexión; los datos se refrescan cuando hay red.
const V = 'ludoteca-v15';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'img' && k !== 'emu').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname === 'api.github.com') return;
  if (u.origin === location.origin && u.pathname.includes('/emu/')) {
    // emulador: no cambia entre versiones, primero la caché (funciona sin conexión)
    e.respondWith(caches.open('emu').then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
    return;
  }
  const isImg = /\.(webp|jpg|jpeg|png)$/i.test(u.pathname) || u.hostname.includes('nintendo.net');
  if (isImg) {
    // imágenes: primero la caché
    e.respondWith(caches.open('img').then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => { c.put(e.request, res.clone()); return res; }))));
    return;
  }
  // resto: primero la red, si falla la caché
  e.respondWith(fetch(e.request).then(res => { if (u.origin === location.origin) { const cl = res.clone(); caches.open(V).then(c => c.put(e.request, cl)); } return res; })
    .catch(() => caches.match(e.request, {ignoreSearch: true})));
});
