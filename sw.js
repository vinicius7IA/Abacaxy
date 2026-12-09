/* Abacaxy · service worker só para avisos no celular (Web Push).
   Não guarda cache de páginas: o app continua carregando direto do servidor. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { corpo: e.data ? e.data.text() : '' }; }
  var titulo = d.titulo || 'Abacaxy';
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.corpo || '',
    icon: '/assets/img/icon-192.png',
    badge: '/assets/img/icon-192.png',
    tag: d.tag || d.tipo || 'abacaxy',
    renotify: true,
    data: { url: d.url || '/#/visao-geral' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var alvo = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin);
  if (alvo.protocol !== 'https:' && alvo.origin !== self.location.origin) alvo = new URL('/', self.location.origin);
  if (alvo.origin !== self.location.origin) return e.waitUntil(self.clients.openWindow(alvo.href)); // ex.: link do vídeo publicado
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
    for (var i = 0; i < lista.length; i++) {
      var c = lista[i];
      if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
        return c.focus().then(function (cl) { return cl && cl.navigate ? cl.navigate(alvo.href).catch(function () { return cl; }) : cl; });
      }
    }
    return self.clients.openWindow(alvo.href);
  }));
});
