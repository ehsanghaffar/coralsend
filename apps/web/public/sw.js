/**
 * Service Worker for CoralSend PWA
 * 
 * Features:
 * - Share target support for receiving files from other apps
 * - Static asset caching (Stale-While-Revalidate)
 * - Offline page support
 * - Cache cleanup
 */

const CACHE_VERSION = 'v1';
const STATIC_CACHE = `coralsend-static-${CACHE_VERSION}`;
const SHARE_CACHE = 'coralsend-share-target';
const IMAGE_CACHE = `coralsend-images-${CACHE_VERSION}`;

// Assets to cache on install
const STATIC_ASSETS = [
  '/',
  '/app',
  '/guide',
  '/changelog',
  '/manifest.json',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/favicon-16.png',
  '/favicon-32.png',
];

/**
 * Install event - cache static assets
 */
self.addEventListener('install', (event) => {
  console.log('[CoralSend SW] Installing...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => {
        console.log('[CoralSend SW] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.error('[CoralSend SW] Install failed:', err);
      })
  );
});

/**
 * Activate event - cleanup old caches
 */
self.addEventListener('activate', (event) => {
  console.log('[CoralSend SW] Activating...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            // Delete old versioned caches
            if (
              cacheName.startsWith('coralsend-static-') && cacheName !== STATIC_CACHE ||
              cacheName.startsWith('coralsend-images-') && cacheName !== IMAGE_CACHE
            ) {
              console.log('[CoralSend SW] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

/**
 * Fetch event handler with caching strategies
 */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  // Handle share target POST requests
  if (isShareTargetRequest(request, url)) {
    event.respondWith(handleShareTarget(request, url));
    return;
  }
  
  // Skip non-GET requests
  if (request.method !== 'GET') return;
  
  // Handle different resource types with appropriate strategies
  if (isStaticAsset(url)) {
    event.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
  } else if (isImage(request)) {
    event.respondWith(cacheFirst(request, IMAGE_CACHE));
  } else if (isNavigationRequest(request)) {
    event.respondWith(networkFirst(request, STATIC_CACHE));
  }
});

/**
 * Check if request is for share target
 */
function isShareTargetRequest(request, url) {
  return (
    (url.pathname === '/' && url.searchParams.get('action') === 'share') ||
    url.search.includes('action=share')
  ) && request.method === 'POST';
}

/**
 * Handle share target - store files and redirect
 */
async function handleShareTarget(request, url) {
  try {
    const formData = await request.formData();
    const fileList = formData.getAll('files');
    const files = Array.isArray(fileList) ? fileList : [fileList].filter(Boolean);

    if (files.length === 0) {
      url.search = '?share-target=0';
      return Response.redirect(url.toString(), 303);
    }

    const cache = await caches.open(SHARE_CACHE);
    await cache.put('count', new Response(String(files.length), { 
      headers: { 'Content-Type': 'text/plain' } 
    }));

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file && typeof file.arrayBuffer === 'function') {
        const blob = file instanceof Blob ? file : await file.blob();
        const name = file.name || `shared-${i}`;
        const type = blob.type || 'application/octet-stream';
        const res = new Response(blob, {
          headers: {
            'Content-Type': type,
            'X-Shared-Filename': name,
          },
        });
        await cache.put(`file-${i}`, res);
      }
    }

    url.search = '?share-target=1';
    return Response.redirect(url.toString(), 303);
  } catch (err) {
    console.error('[CoralSend SW] share_target error:', err);
    url.search = '?share-target=0';
    return Response.redirect(url.toString(), 303);
  }
}

/**
 * Check if URL is for a static asset
 */
function isStaticAsset(url) {
  return STATIC_ASSETS.includes(url.pathname) ||
    url.pathname.match(/\.(js|css|json|svg|png|jpg|jpeg|webp|woff2?)$/);
}

/**
 * Check if request is for an image
 */
function isImage(request) {
  return request.destination === 'image';
}

/**
 * Check if request is a navigation request (HTML page)
 */
function isNavigationRequest(request) {
  return request.mode === 'navigate';
}

/**
 * Stale-While-Revalidate strategy
 * Serve from cache immediately, then update cache in background
 */
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  
  // Fetch in background to update cache
  const fetchPromise = fetch(request)
    .then((response) => {
      if (response.ok) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => cached);
  
  // Return cached response immediately, or wait for network
  return cached || fetchPromise;
}

/**
 * Cache-First strategy
 * Serve from cache if available, otherwise fetch and cache
 */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  
  if (cached) {
    return cached;
  }
  
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    // Return a placeholder for images if offline
    if (request.destination === 'image') {
      return new Response('Placeholder', { 
        status: 200,
        headers: { 'Content-Type': 'image/svg+xml' }
      });
    }
    throw err;
  }
}

/**
 * Network-First strategy
 * Try network first, fallback to cache if offline
 */
async function networkFirst(request, cacheName) {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (err) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    
    if (cached) {
      return cached;
    }
    
    // Return offline page for navigation requests
    if (request.mode === 'navigate') {
      return new Response(
        `<!DOCTYPE html>
        <html>
        <head>
          <title>Offline - CoralSend</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              margin: 0;
              background: #0f172a;
              color: #f1f5f9;
            }
            .container {
              text-align: center;
              padding: 2rem;
            }
            h1 { color: #14b8a6; }
            p { color: #94a3b8; }
            button {
              background: #14b8a6;
              color: white;
              border: none;
              padding: 0.75rem 1.5rem;
              border-radius: 0.5rem;
              cursor: pointer;
              margin-top: 1rem;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>You're Offline</h1>
            <p>Please check your internet connection and try again.</p>
            <button onclick="window.location.reload()">Retry</button>
          </div>
        </body>
        </html>`,
        {
          status: 200,
          headers: { 'Content-Type': 'text/html' }
        }
      );
    }
    
    throw err;
  }
}

/**
 * Periodic background sync for cleaning up old caches
 */
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'cleanup-cache') {
    event.waitUntil(cleanupOldCaches());
  }
});

/**
 * Clean up old cache entries
 */
async function cleanupOldCaches() {
  const shareCache = await caches.open(SHARE_CACHE);
  const keys = await shareCache.keys();
  const oneHourAgo = Date.now() - (60 * 60 * 1000);
  
  for (const request of keys) {
    const response = await shareCache.match(request);
    if (response) {
      const dateHeader = response.headers.get('date');
      if (dateHeader) {
        const date = new Date(dateHeader).getTime();
        if (date < oneHourAgo) {
          await shareCache.delete(request);
        }
      }
    }
  }
}

/**
 * Message handler for communication with main app
 */
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting();
  }
});

console.log('[CoralSend SW] Service Worker loaded');
