// EG Custom Woodworking — Service Worker
// Strategy: network-first for the app HTML, cache-first for fonts/static assets.
// Bump CACHE_VERSION with every deploy to invalidate old caches immediately.
// v11 — app v2.0 (Nov 26, 2026): sign-in, logo image files
// v12 — app v2.1 (Nov 28, 2026): review batch 1 (data-loss fixes, save/sync reliability)
// v13 — app v2.2 (Nov 28, 2026): review batch 2 (safe text display, smaller fixes)
// v14 — app v2.3 (Nov 28, 2026): review batch 3 (FAQ removed → Account tab, cleanup, UI polish)
// v15 — app v3.0 (Dec 3, 2026): Phase 2a, AI through named Worker jobs (Worker Session 10)
// v16 — app v3.1 (Dec 3, 2026): Phase 2b, Sell tab (shop listings)
// v17 — app v3.2 (Dec 3, 2026): Phase 2c, AI listing helper (Worker Session 11)
// v18 — app v3.3 (Dec 3, 2026): Phase 2d, quotes & orders
// v19 — app v3.4 (Dec 3, 2026): Phase 2e, computer layout + unused-photo cleanup (Worker Session 12)
// v20 — app v3.5 (Dec 4, 2026): Phase 2f, store model: availability, versions, collections (Worker Session 13)
// v21 — app v3.5.1 (Dec 4, 2026): iPhone offers to save the sign-in password
// v22 — app v3.5.2 (Dec 4, 2026): AI intro for collections; an open collection form refreshes its listings

const CACHE_VERSION = 'egcw-v22';
const IMAGE_CACHE = 'egcw-images-v1';
const APP_SHELL = [
  '/GrasseWoodshop/woodworking-app.html',
];

// ── Install: pre-cache the app shell ──────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache => cache.addAll(APP_SHELL))
  );
  // Take over immediately — don't wait for old SW to finish
  self.skipWaiting();
});

// ── Activate: delete all old caches ───────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== CACHE_VERSION && k !== IMAGE_CACHE).map(k => caches.delete(k))
      )
    )
  );
  // Claim all open tabs immediately
  self.clients.claim();
});

// ── Fetch: network-first for HTML, cache-first for everything else ─
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Cache Supabase Storage images (cache-first, long-lived)
  const isSupabaseStorage = url.hostname.endsWith('supabase.co') && url.pathname.includes('/storage/v1/object/public/');
  if (isSupabaseStorage) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(cache =>
        cache.match(event.request).then(cached => {
          if (cached) return cached;
          return fetch(event.request).then(response => {
            if (response.ok) cache.put(event.request, response.clone());
            return response;
          });
        })
      )
    );
    return;
  }

  // Only handle same-origin requests and Google Fonts
  const isSameOrigin = url.origin === self.location.origin;
  const isFonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!isSameOrigin && !isFonts) return;

  // Network-first for the main HTML file
  if (url.pathname.endsWith('woodworking-app.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then(response => {
          // Cache the fresh response
          const clone = response.clone();
          caches.open(CACHE_VERSION).then(cache => cache.put(event.request, clone));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first for fonts and other static assets
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        const clone = response.clone();
        caches.open(CACHE_VERSION).then(cache => cache.put(event.request, clone));
        return response;
      });
    })
  );
});
