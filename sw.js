// Sieć najpierw, pamięć jako zapas: odświeżenie zawsze bierze nową bazę, a bez sieci działa ostatnia pobrana.
// Obsługuję tylko pliki aplikacji i biblioteki Firebase — samego ruchu bazy (firestore.googleapis.com) nie dotykam.
const CACHE = 'plan-v249';
const PLIKI = ['./', 'index.html', 'style.css', 'marka.css', 'foto/lista.json', 'foto/podpisy.json', 'foto/autorzy.json', 'icons/maskable-512.png', 'app.js', 'ilustracje.js', 'obrazki.js', 'sync.js', 'manifest.json',
  'data/dania.json', 'data/dania-dodane.json', 'data/shake.json', 'data/opakowania.json', 'data/jedzenie.json', 'data/ceny.json', 'data/firebase.json',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const SKANER = 'lib/zxing/index.min.js';   // ma działać bez sieci już za pierwszym razem
const FOTO = 'foto-2';   // zdjęcia dań: zapisywane dopiero po pierwszym obejrzeniu; przy podmianie plików zdjęć podbić numer

self.addEventListener('install', e => {
  const skaner = caches.open('biblioteki').then(async c => { if (!await c.match(SKANER)) await c.add(SKANER); }).catch(() => {});   // brak skanera nie blokuje instalacji
  e.waitUntil(Promise.all([caches.open(CACHE).then(c => c.addAll(PLIKI)), skaner]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== FOTO && k !== 'biblioteki').map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin && u.hostname !== 'www.gstatic.com') return;
  // duże biblioteki (skaner) z lib/: pamięć najpierw, pobieram raz i trzymam między wersjami aplikacji
  if (u.origin === self.location.origin && /\/lib\//.test(u.pathname)) {
    e.respondWith(caches.open('biblioteki').then(async c => { const t = await c.match(e.request); if (t) return t; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
    return;
  }
  // zdjęcia dań: pamięć najpierw (nie zmieniają się), pobierane dopiero wtedy, gdy są potrzebne na ekranie
  if (u.origin === self.location.origin && /\/foto\/[^/]+\.webp$/.test(u.pathname)) {
    e.respondWith(caches.open(FOTO).then(async c => { const t = await c.match(e.request); if (t) return t; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
    return;
  }
  e.respondWith(
    Promise.race([fetch(e.request, { cache: 'no-store' }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 6000))])
      .then(r => {
        if (r.ok) { const kopia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, kopia)); return r; }
        return caches.match(e.request, { ignoreSearch: true }).then(z => z || r);   // błąd serwera (404/500): lepsza kopia z pamięci
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
