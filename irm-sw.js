// Protocoles IRM — service worker
// Cache d'abord : l'app s'ouvre depuis le téléphone même sans réseau.
// Jamais de mise à jour silencieuse : une nouvelle version s'installe à côté et attend que l'utilisateur
// touche « Mettre à jour ». À chaque version : changer V (même numéro que APP.version et irm-version.json).
const V = 'protocoles-irm-1.1';
const FILES = ['./', 'index.html', 'protocoles-irm.json', 'irm-vocabulaire.json', 'irm-manifest.webmanifest',
  'irm-icon-192.png', 'irm-icon-512.png', 'irm-icon-180.png'];
const good = r => r && r.ok && r.type === 'basic' && !r.redirected;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(f =>
    fetch(f, {cache: 'reload'}).then(r => { if (!good(r)) throw new Error(f); return c.put(f, r); })))));
  // pas de skipWaiting ici : on attend l'accord de l'utilisateur (sauf première installation)
});
self.addEventListener('message', e => { if (e.data === 'maj') self.skipWaiting(); });
self.addEventListener('activate', e => {
  // anciennes versions supprimées du téléphone
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (new URL(req.url).pathname.endsWith('irm-version.json')) return;   // toujours le réseau (détection de mise à jour)
  e.respondWith((async () => {
    const c = await caches.open(V);
    const hit = req.mode === 'navigate' ? (await c.match('index.html')) || (await c.match('./')) : await c.match(req, {ignoreSearch: true});
    if (hit) return hit;
    try { return await fetch(req); } catch (err) {
      return new Response('<meta charset="utf-8"><p style="font:16px sans-serif;padding:2em">Application non encore enregistrée sur cet appareil. Ouvrez-la une fois avec Internet.</p>',
        {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8'}});
    }
  })());
});
