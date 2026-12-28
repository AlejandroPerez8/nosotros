// Guarda la app para abrirla sin conexión y recibe los recordatorios.
const CACHE = 'nosotros-6';
const BASE = ['./', 'index.html', 'estilos.css', 'app.js', 'comun.js', 'datos.js', 'iconos.js', 'buscador.js', 'manifest.webmanifest', 'fuentes/bodoni.woff2', 'fuentes/figtree.woff2', 'vendor/firebase-cuentas.js', 'vendor/firebase-base.js', 'vendor/firebase-comun-FGF47V6Q.js', 'iconos/ai-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE.map(x => new Request(x, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /\.(apk|json)$/.test(u.pathname) || u.pathname.includes('/descargas/')) return;
  const fijo = /\/(vendor|fuentes|iconos)\//.test(u.pathname);
  // Lo que no cambia sale de lo guardado; el resto, primero de la red para que los cambios lleguen.
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (fijo) { const g = await c.match(e.request); if (g) return g; }
    try {
      const r = await fetch(e.request, fijo ? {} : { cache: 'no-cache' });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const g = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html'));
      if (g) return g;
      throw err;
    }
  })());
});
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch { /* sin contenido */ }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Nosotros', { body: d.cuerpo || 'Tienen algo pendiente', icon: 'iconos/ai-192.png', badge: 'iconos/insignia-96.png', tag: d.id || 'nosotros', data: { ir: d.ir || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const v = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    return v ? v.focus() : self.clients.openWindow(new URL(e.notification.data.ir, self.registration.scope).href);
  })());
});
