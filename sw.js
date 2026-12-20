/* Offline-Speicher: App-Gerüst und alle fertigen Inhalte werden beim Installieren geladen.
 * Gerüst (HTML, JS, CSS, Icons): zuerst aus dem Speicher, im Hintergrund nach Neuem schauen.
 * Module (content/*.json): zuerst online holen, damit neue Module sofort erscheinen; offline aus dem Speicher.
 * Bei Änderungen am Gerüst CACHE hochzählen, dazu ?v= in index.html und APP_STAND in app.js. */
const CACHE = 'robolernen-v31';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'kommentare.js', 'markieren.js', 'hilfreich.js', 'formeln.js', 'gesetze.js', 'formelsatz.js', 'glossar.js', 'lexikon.js', 'wochenplan.js', 'dgl.js', 'labor.js', 'quest.js', 'hardware-raum.js', 'anschauung.js', 'baum.js', 'term.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'content/topics.json', 'content/terminal/szenarien.json', 'content/formeln.json', 'content/gesetze.json', 'content/begriffe.json', 'content/begriffe-daten.json', 'content/wochenplan.json', 'content/labor.json', 'content/quest.json', 'content/rechner.json'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' umgeht den Browser-Cache (GitHub Pages erlaubt 10 Minuten), sonst landen alte Dateien im neuen Speicher.
    await cache.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    try {
      const { topics } = await (await fetch('content/topics.json')).json();
      const files = topics.flatMap(t => Object.entries(t.levels || {})
        .filter(([, s]) => s === 'fertig').map(([l]) => `content/${t.id}/${l}.json`)
        .concat(t.baum ? [`content/${t.id}/tree.json`] : []));
      await cache.addAll(files.map(u => new Request(u, { cache: 'reload' })));
    } catch (e) { /* Inhalte werden dann beim ersten Öffnen nachgeladen */ }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request, { ignoreSearch: true });
    if (new URL(event.request.url).pathname.includes('/content/')) {
      try {
        const res = await fetch(event.request, { cache: 'no-cache' });
        if (res.ok) cache.put(event.request, res.clone());
        return res;
      } catch (e) {
        if (cached) return cached;
        throw e;
      }
    }
    const network = fetch(event.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) cache.put(event.request, res.clone());
      return res;
    }).catch(() => cached);
    return cached || network;
  })());
});
