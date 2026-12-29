// Offline service worker of the phone app. vite.phone.config.ts fills in the two placeholders at build time.
// The app is stored whole at install and served from that copy, so it is never half of one version and half of
// another; a new version takes over the next time the app is opened from closed. Trips are not here: IndexedDB.
const PREFIX = 'tripcode-phone-';
const CACHE = PREFIX + '63cff3370a0e';
const TILE_CACHE = PREFIX + 'tiles';
const TILE_LIMIT = 300;
const FILES = ["./","./assets/index-CMQoNpUX.css","./assets/index-hKIVHW-4.js","./index.html","./icon-180.png","./icon-192.png","./icon-512.png","./manifest.webmanifest"];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Only our own: on a shared host (user.github.io) other apps keep caches under the same origin.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== TILE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isTile = (req, url) => req.destination === 'image' && url.origin !== self.location.origin && /\/\d{1,2}\/\d+\/\d+(@2x)?\.(png|jpe?g|webp)$/.test(url.pathname);

/** Map tiles seen while online stay viewable offline, up to TILE_LIMIT. */
async function tile(req) {
  const cache = await caches.open(TILE_CACHE);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  try {
    const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
    if (res.status === 200) {
      await cache.put(req, res.clone());
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - TILE_LIMIT)).map((k) => cache.delete(k)));
    }
    return res;
  } catch {
    return fetch(req);
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isTile(req, url)) return event.respondWith(tile(req));
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      // Any navigation inside the app opens the stored page, with or without network.
      if (req.mode === 'navigate') {
        const page = await cache.match('./index.html');
        if (page) return page;
      }
      return fetch(req);
    }),
  );
});
