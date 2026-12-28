// Quién Puso: guarda la app para que abra sin conexión.
// Los datos de las juntadas los guarda Firebase en el celular; acá solo se guarda la app.
const CACHE = 'cc-app-v10';
const APP = ['./', 'index.html', 'privacidad.html', 'app.js?v=4', 'estilo.js?v=1', 'estilos.css?v=2', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(APP)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  // Firebase (datos e inicio de sesión) va siempre directo.
  if (/firestore\.googleapis|identitytoolkit|securetoken|googleapis\.com\/(?!css)/.test(url.href)) return;
  const fixed = url.hostname === 'www.gstatic.com' || url.hostname === 'fonts.gstatic.com';
  if (fixed) {
    // Librerías y fuentes con versión fija: primero lo guardado.
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })));
    return;
  }
  if (url.origin === location.origin || url.hostname === 'fonts.googleapis.com') {
    // La app: primero la versión nueva; si no hay señal, la guardada.
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined))));
  }
});
