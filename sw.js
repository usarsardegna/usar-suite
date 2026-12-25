// USAR-SAR01 SUITE - permette di aprire la suite anche senza rete
const CACHE = 'usar-suite-v30';
const FILES = ['./', 'index.html', 'manifest.json', 'icon-v27-192.png', 'icon-v27-512.png', 'logo-vvf.png', 'logo-usar.png',
  'app-attivazioni.png', 'app-logistica.png', 'app-accessi.png', 'app-usartac.png', 'app-posizione.png', 'app-quadro.png', 'app-controlli.png', 'app-consumabili.png', 'logo-scritta.png', 'icon-splash-512.png', 'notif-badge.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))));
  self.clients.claim();
});
// Prima la rete (aggiornamenti subito), poi la copia salvata
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    // la pagina e i file della suite: chiedo sempre la versione nuova (niente copia vecchia del browser)
    fetch(e.request, { cache: 'no-cache' })
      .then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});

/* ===== v2.14 NOTIFICHE SUL TELEFONO =====
   Il postino manda {titolo, testo, url, tag, urgente}: la mostro e aggiorno il numerino sull'icona. */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { titolo: 'USAR Suite', testo: e.data ? e.data.text() : '' }; }
  const titolo = String(d.titolo || 'USAR Suite').slice(0, 80);
  const opz = {
    body: String(d.testo || 'Nuovo avviso nella USAR Suite').slice(0, 240),
    icon: 'icon-v27-192.png',
    badge: 'notif-badge.png',
    tag: String(d.tag || 'usar-avviso'),
    renotify: true,
    requireInteraction: !!d.urgente,
    vibrate: d.urgente ? [300, 120, 300, 120, 300] : [150, 80, 150],
    data: { url: String(d.url || './') }
  };
  e.waitUntil((async () => {
    // prima avviso la Suite se è aperta (serve anche a capire se il telefono riceve)
    try {
      const tutte = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      tutte.forEach(c => c.postMessage({ tipo: 'nuovo-avviso' }));
    } catch (err) {}
    // poi la notifica: se il browser rifiuta qualche opzione, riprovo con quelle essenziali
    try { await self.registration.showNotification(titolo, opz); }
    catch (err) {
      try { await self.registration.showNotification(titolo, { body: opz.body, icon: opz.icon, tag: opz.tag, data: opz.data }); }
      catch (err2) { await self.registration.showNotification(titolo, { body: opz.body }); }
    }
    try {
      const n = (await self.registration.getNotifications()).length;
      if (self.navigator && self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
    } catch (err) {}
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const dest = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope);
  if (dest.origin !== location.origin) dest.href = self.registration.scope;
  e.waitUntil((async () => {
    const tutte = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of tutte) {
      if (c.url.indexOf(self.registration.scope) === 0) { try { await c.focus(); c.postMessage({ tipo: 'apri-avvisi' }); return; } catch (err) {} }
    }
    await self.clients.openWindow(dest.href);
  })());
});
