const CACHE_VERSION = "v1";
const APP_SHELL_CACHE = `semnuvem-app-${CACHE_VERSION}`;
const STATIC_ASSETS_CACHE = `semnuvem-static-${CACHE_VERSION}`;
const MEDIA_WASM_CACHE = `semnuvem-media-${CACHE_VERSION}`;
const OWNED_CACHES = new Set([APP_SHELL_CACHE, STATIC_ASSETS_CACHE, MEDIA_WASM_CACHE]);

const CORE_PRECACHE_URLS = [
  "/",
  "/offline/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

function isCacheableResponse(response) {
  return Boolean(response && response.ok && (response.type === "basic" || response.type === "cors"));
}

async function cachePutSafe(cacheName, request, response) {
  if (!isCacheableResponse(response)) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
  } catch {
    // Ignore quota or transient cache write errors
  }
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  await cachePutSafe(cacheName, request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName, event) {
  const cached = await caches.match(request);
  const fetchPromise = fetch(request)
    .then(async (response) => {
      await cachePutSafe(cacheName, request, response.clone());
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(fetchPromise);
    return cached;
  }

  const networkResponse = await fetchPromise;
  if (networkResponse) return networkResponse;
  return Response.error();
}

async function networkFirstNavigation(request, url) {
  try {
    const response = await fetch(request);
    await cachePutSafe(APP_SHELL_CACHE, request, response.clone());
    return response;
  } catch {
    const exactMatch = await caches.match(request, { ignoreSearch: true });
    if (exactMatch) return exactMatch;

    if (!url.pathname.endsWith("/")) {
      const slashMatch = await caches.match(`${url.pathname}/`, { ignoreSearch: true });
      if (slashMatch) return slashMatch;
    }

    const offlinePage = await caches.match("/offline/");
    if (offlinePage) return offlinePage;

    const homePage = await caches.match("/");
    if (homePage) return homePage;

    return new Response("Offline — conecte-se à internet para carregar esta página.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function networkFirstGeneric(request, cacheName) {
  try {
    const response = await fetch(request);
    await cachePutSafe(cacheName, request, response.clone());
    return response;
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    return Response.error();
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_SHELL_CACHE).then((cache) =>
      Promise.allSettled(
        CORE_PRECACHE_URLS.map(async (url) => {
          const response = await fetch(url, { cache: "no-cache" });
          if (response.ok) {
            await cache.put(url, response);
          }
        })
      )
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("semnuvem-") && !OWNED_CACHES.has(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.origin !== self.location.origin) return;
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (data.type === "WARM_ROUTES" && Array.isArray(data.routes)) {
    const targets = data.routes.filter(
      (route) => typeof route === "string" && route.startsWith("/") && !route.startsWith("/ffmpeg/")
    );
    event.waitUntil(
      (async () => {
        const appCache = await caches.open(APP_SHELL_CACHE);
        const staticCache = await caches.open(STATIC_ASSETS_CACHE);
        let cached = 0;

        await Promise.allSettled(
          targets.map(async (route) => {
            const response = await fetch(route);
            if (!response.ok) return;
            const targetCache =
              route.startsWith("/workers/") || route.startsWith("/icons/")
                ? staticCache
                : appCache;
            await targetCache.put(route, response);
            cached += 1;
          })
        );

        const workerResponse = await fetch("/workers/pdf.worker.min.mjs").catch(() => null);
        if (workerResponse && workerResponse.ok) {
          await staticCache.put("/workers/pdf.worker.min.mjs", workerResponse);
        }

        if (event.source && "postMessage" in event.source) {
          event.source.postMessage({
            type: "WARM_DONE",
            cached,
            total: targets.length,
          });
        }
      })()
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Allow cross-origin fonts to cache smoothly, while letting heavy AI CDNs use their own streaming cache
  if (url.origin !== self.location.origin) {
    if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
      event.respondWith(staleWhileRevalidate(request, STATIC_ASSETS_CACHE, event));
    }
    return;
  }

  if (url.pathname.startsWith("/_vercel/") || url.pathname === "/sw.js") {
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_ASSETS_CACHE));
    return;
  }

  if (url.pathname.startsWith("/ffmpeg/")) {
    event.respondWith(cacheFirst(request, MEDIA_WASM_CACHE));
    return;
  }

  if (
    url.pathname.startsWith("/workers/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/icon.svg"
  ) {
    event.respondWith(staleWhileRevalidate(request, STATIC_ASSETS_CACHE, event));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request, url));
    return;
  }

  if (url.pathname.endsWith(".txt") || request.headers.get("rsc") === "1") {
    event.respondWith(networkFirstGeneric(request, APP_SHELL_CACHE));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, APP_SHELL_CACHE, event));
});
