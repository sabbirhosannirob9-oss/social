
const CACHE_VERSION = 'connect-v2';

const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png'
];

// Install
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch((error) => {
        console.error('App cache installation failed:', error);
      })
  );
});

// Activate
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter(
              (name) =>
                name.startsWith('connect-') &&
                name !== CACHE_VERSION
            )
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Network-first strategy for app navigation
async function handleNavigation(request) {
  try {
    const response = await fetch(request);

    if (response && response.ok) {
      const cache = await caches.open(CACHE_VERSION);

      await cache.put('/index.html', response.clone());
    }

    return response;
  } catch (error) {
    const cached = await caches.match('/index.html');

    if (cached) return cached;

    return new Response(
      'Connect. is currently unavailable offline. Please reconnect to the internet.',
      {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8'
        }
      }
    );
  }
}

// Cache-first strategy for static files
async function handleStaticAsset(request) {
  const cached = await caches.match(request);

  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(request);

    if (response && response.ok) {
      const cache = await caches.open(CACHE_VERSION);

      await cache.put(request, response.clone());
    }

    return response;
  } catch (error) {
    return new Response('', {
      status: 503,
      statusText: 'Asset unavailable offline'
    });
  }
}

// Fetch
self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Only handle requests from this website
  if (url.origin !== self.location.origin) return;

  // Never cache Supabase or other API requests
  if (
    url.pathname.includes('/rest/') ||
    url.pathname.includes('/auth/') ||
    url.pathname.includes('/realtime/') ||
    url.pathname.includes('/functions/')
  ) {
    return;
  }

  // App navigation
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  // Static application files
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icon-') ||
    url.pathname === '/manifest.json' ||
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'font' ||
    request.destination === 'image';

  if (isStaticAsset) {
    event.respondWith(handleStaticAsset(request));
  }
});
