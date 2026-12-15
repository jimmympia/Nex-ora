/* NEXORA — service worker (installation de l'application + ouverture sans Internet)
   - Ne fait jamais échouer l'installation si un fichier de la liste manque.
   - Page d'accueil : réseau d'abord (toujours à jour), copie enregistrée si pas de connexion.
   - Images / styles / manifeste : copie enregistrée puis mise à jour en arrière-plan.
   - Ne touche jamais aux appels vers d'autres sites (serveur IA, Google, Firebase). */
const VERSION = 'nexora-shell-v22';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => Promise.all(SHELL.map((u) => cache.add(u).catch(() => null))))
  );
  // pas de skipWaiting automatique : l'application le demande avec le bouton « Mettre à jour »
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k.indexOf('nx-lib') !== 0).map((k) => caches.delete(k))))
      .then(() => (self.__takeOver ? self.clients.claim() : null))
  );
});

self.addEventListener('message', (event) => {
  const d = event.data;
  if (d === 'SKIP_WAITING' || (d && d.type === 'SKIP_WAITING')) { self.__takeOver = true; self.skipWaiting(); }
});

const OFFLINE_PAGE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NEXORA</title><body style="font-family:Arial,sans-serif;text-align:center;padding:40px 20px;color:#0f172a"><h2>📡 Pas de connexion</h2><p>Connecte-toi une première fois pour que NEXORA soit disponible sans Internet.</p>';

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;           // autres sites : on ne s'en mêle pas
  if (url.pathname.endsWith('/sw.js')) return;

  // La page elle-même : réseau d'abord
  if (req.mode === 'navigate' || /\.html$/.test(url.pathname) || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('index.html', copy)).catch(() => {}); }
          return res;
        })
        .catch(() => caches.match('index.html').then((r) => r || caches.match(req)).then((r) => r || new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })))
    );
    return;
  }

  // Fichiers de l'application : copie enregistrée, mise à jour en arrière-plan
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {}); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
