/* Scope-isolated, bounded caches for the public archive. */
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'leo-blog:' + SCOPE.pathname + ':';
const VERSION = 'v3';
const OFFLINE = new URL('offline/', SCOPE).href;
const LIMITS = { pages: 24, assets: 32, indexes: 2, images: 96 };
const NAMES = Object.fromEntries(['offline', ...Object.keys(LIMITS)].map(kind => [kind, PREFIX + VERSION + ':' + kind]));
const writes = new Map();

function route(request) {
  if (request.method !== 'GET' || request.headers.has('range') || request.headers.has('authorization')) return null;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return null;
  const path = url.pathname.slice(SCOPE.pathname.length);
  if (request.mode === 'navigate') return 'pages';
  if (url.search) return null;
  if (path === 'search-index.json' || path === 'reading-catalog.json') return 'indexes';
  if (/^assets\/images\/(?:book-covers|display)\/[a-f0-9]{32}\.webp$/.test(path)) return 'images';
  if (/^assets\/(?:main\.css|js\/[^/]+\.js|pwa\/[^/]+\.png)$/.test(path)) return 'assets';
  // Original full-resolution photos, third-party requests and other resources
  // use normal browser networking instead of the offline cache.
  return null;
}

function cacheable(response, kind) {
  if (!response.ok || response.status !== 200 || response.redirected ||
      !['basic', 'default'].includes(response.type)) return false;
  if (/\b(?:no-store|private)\b/i.test(response.headers.get('cache-control') || '')) return false;
  const type = response.headers.get('content-type') || '';
  if (kind === 'pages') return /^text\/html\b/i.test(type);
  if (kind === 'indexes') return /^(?:application|text)\/(?:json|x-json)\b/i.test(type);
  if (kind === 'images') return /^image\/webp\b/i.test(type);
  return /^(?:text\/css|(?:text|application)\/(?:javascript|x-javascript|ecmascript)|image\/png)\b/i.test(type);
}

async function lookup(kind, request) {
  try { return await (await caches.open(NAMES[kind])).match(request); }
  catch (_) { return undefined; }
}

function remember(kind, request, response) {
  if (!cacheable(response, kind)) return Promise.resolve();
  const copy = response.clone();
  // Serialize writes and pruning per cache, including concurrent requests.
  const prior = writes.get(kind) || Promise.resolve();
  const next = prior.catch(() => {}).then(async () => {
    const cache = await caches.open(NAMES[kind]);
    await cache.delete(request);
    await cache.put(request, copy);
    const keys = await cache.keys();
    for (const key of keys.slice(0, Math.max(0, keys.length - LIMITS[kind]))) await cache.delete(key);
  }).catch(() => {});
  writes.set(kind, next);
  return next;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(OFFLINE, { cache: 'reload' });
    if (!cacheable(response, 'pages')) throw new Error('Offline fallback unavailable');
    await (await caches.open(NAMES.offline)).put(OFFLINE, response);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set(Object.values(NAMES));
    for (const name of await caches.keys()) {
      if ((name.startsWith(PREFIX) && !keep.has(name)) ||
          (SCOPE.pathname === '/wordpress/' && name === 'leo-blog-cache-v2')) {
        await caches.delete(name);
      }
    }
    await self.clients.claim();
  })());
});

async function resolve(request, kind) {
  // Only content-addressed generated images are cache-first. Mutable HTML,
  // JavaScript, styles and indexes remain network-first to avoid stale releases.
  if (kind === 'images') {
    const cached = await lookup(kind, request);
    if (cached) return { response: cached };
  }
  try {
    const response = await fetch(request);
    return { response, done: remember(kind, request, response) };
  } catch (_) {
    const cached = await lookup(kind, request);
    if (cached) return { response: cached };
    if (kind === 'pages') {
      const offline = await lookup('offline', OFFLINE);
      if (offline) return { response: offline };
    }
    // Never return HTML to a missing stylesheet, script, image or JSON fetch.
    return { response: Response.error() };
  }
}

self.addEventListener('fetch', event => {
  const kind = route(event.request);
  if (!kind) return;
  const result = resolve(event.request, kind);
  event.respondWith(result.then(value => value.response));
  event.waitUntil(result.then(value => value.done).catch(() => {}));
});
