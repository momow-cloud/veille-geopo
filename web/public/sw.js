/*
 * Service worker de la PWA.
 * - Coquille de l'app (HTML, JS, CSS, polices) : servie depuis le cache, mise à jour en arrière-plan.
 * - Lectures de l'API (fil, briefing, dossiers, atelier) : réseau d'abord, cache en secours hors ligne.
 * - Écritures et connexion : jamais mises en cache.
 */
const VERSION = 'v1';
const COQUILLE = `coquille-${VERSION}`;
const DONNEES = `donnees-${VERSION}`;
const API_EN_CACHE = /^\/api\/(articles|briefings|dossiers|pieces|notes|sources)(\/|\?|$)/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(COQUILLE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icone.svg'])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((cles) => Promise.all(cles.filter((c) => c !== COQUILLE && c !== DONNEES).map((c) => caches.delete(c)))),
  );
  self.clients.claim();
});

async function reseauDabord(requete, cache) {
  try {
    const reponse = await fetch(requete);
    if (reponse.ok) (await caches.open(cache)).put(requete, reponse.clone());
    return reponse;
  } catch {
    const enCache = await caches.match(requete);
    if (enCache) return enCache;
    throw new Error('hors ligne');
  }
}

async function cacheDabord(requete) {
  const enCache = await caches.match(requete);
  const maj = fetch(requete)
    .then(async (r) => {
      if (r.ok) (await caches.open(COQUILLE)).put(requete, r.clone());
      return r;
    })
    .catch(() => undefined);
  return enCache ?? (await maj) ?? Response.error();
}

self.addEventListener('fetch', (e) => {
  const requete = e.request;
  const url = new URL(requete.url);
  if (requete.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/mcp')) return;
  // Demandes explicitement « sans cache » (ex. détection d'une nouvelle version) : réseau direct.
  if (requete.cache === 'no-store') return;

  if (url.pathname.startsWith('/api/')) {
    if (API_EN_CACHE.test(url.pathname + url.search)) e.respondWith(reseauDabord(requete, DONNEES));
    return;
  }
  // Navigation : toujours la dernière version si possible, sinon la coquille en cache.
  if (requete.mode === 'navigate') {
    e.respondWith(fetch(requete).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(cacheDabord(requete));
});

// Vider le cache des données à la déconnexion.
self.addEventListener('message', (e) => {
  if (e.data === 'vider-donnees') caches.delete(DONNEES);
});
