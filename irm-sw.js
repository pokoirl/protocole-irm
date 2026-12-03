// Protocoles IRM — service worker
// Cache d'abord : l'app s'ouvre depuis le téléphone même sans réseau.
// Jamais de mise à jour silencieuse : rien ne change tant que l'utilisateur ne touche pas « Mettre à jour ».
// Mise à jour des données seules (protocoles-irm.json, irm-vocabulaire.json, irm-version.json) :
//   ce fichier ne change pas ; le bouton demande « rafraichir » et les fichiers sont retéléchargés.
// Modification de index.html ou de ce fichier : changer V pour que le téléphone installe la nouvelle version.
const V = 'protocoles-irm-1.11';
const FILES = ['./', 'index.html', 'protocoles-irm.json', 'irm-vocabulaire.json', 'irm-manifest.webmanifest',
  'irm-icon-192.png', 'irm-icon-512.png', 'irm-icon-180.png'];
const good = r => r && r.ok && r.type === 'basic' && !r.redirected;

// tout télécharger d'abord, puis remplacer dans le cache : jamais de mélange ancienne / nouvelle version
async function fillCache() {
  const got = await Promise.all(FILES.map(f =>
    fetch(f, {cache: 'reload'}).then(r => { if (!good(r)) throw new Error(f); return [f, r]; })));
  const c = await caches.open(V);
  await Promise.all(got.map(([f, r]) => c.put(f, r)));
}

self.addEventListener('install', e => {
  e.waitUntil(fillCache());
  // pas de skipWaiting ici : on attend l'accord de l'utilisateur (sauf première installation)
});
self.addEventListener('message', e => {
  if (e.data === 'maj') self.skipWaiting();
  if (e.data === 'rafraichir' && e.ports[0]) {
    const port = e.ports[0];
    e.waitUntil(fillCache().then(() => port.postMessage('ok'), err => port.postMessage('erreur ' + err.message)));
  }
});
self.addEventListener('activate', e => {
  // anciennes versions supprimées du téléphone
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('irm-version.json')) return;   // toujours le réseau (détection de mise à jour)
  if (url.searchParams.has('maj')) return;                   // vérification après mise à jour : réseau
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
