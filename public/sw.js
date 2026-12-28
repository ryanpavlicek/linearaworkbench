// Offline support. Install precaches the app shell, all built JS/CSS chunks
// (including lazy-loaded module chunks injected at build time), the corpus
// JSON, the web manifest, core fonts, and icons so every module works offline
// from the first visit onward. The upstream image/commentary/PDF mirror (~500 MB)
// loads on demand.
//
// Both VERSION and BUILT_ASSETS are stamped at build time by vite.config.ts
// using package.json version + a content hash of dist/assets/.
const VERSION = "__WORKBENCH_VERSION__";
const CACHE = `workbench-${VERSION}`;
const BUILT_ASSETS = __PRECACHE_ASSETS__;

// The shell document. Relative URLs resolve against the worker's own URL.
const SHELL = "./";

const PRECACHE = [
  "manifest.webmanifest",
  "corpus/inscriptions.json",
  "corpus/signs.json",
  "corpus/manifest.json",
  "controls/linearb.json",
  "controls/cypriot.json",
  "corpus/commentary-index.json",
  "icons/favicon-32.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

function isCacheableBasic(res) {
  return Boolean(res && res.ok && (res.type === "basic" || res.type === "default"));
}

// Only Workbench app bundles use this name. Never touch research storage.
const appCache = /^workbench-\d+\.\d+\.\d+-[0-9a-f]{8}$/;
async function optionalCache(name) {
  try { return await caches.open(name); } catch { return null; }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);

      // Cache the shell document under SHELL so navigation offline fallback hits.
      const shellRes = await fetch(SHELL, { cache: "reload" });
      if (!isCacheableBasic(shellRes)) {
        throw new Error(`precache: shell ${shellRes.status}`);
      }
      const html = await shellRes.clone().text();
      await cache.put(SHELL, shellRes);

      // Combine build-time chunk list (all lazy modules) with any HTML-referenced assets.
      const htmlAssets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
        .map((m) => m[1])
        .filter((u) => u.includes("assets/"));
      const assets = Array.isArray(BUILT_ASSETS)
        ? [...BUILT_ASSETS, ...htmlAssets]
        : htmlAssets;

      // Precache fonts.css and its declared woff2 files (Latin + Linear A).
      const cssUrl = new URL("fonts/fonts.css", self.location.href);
      const cssRes = await fetch(cssUrl, { cache: "no-cache" });
      if (!isCacheableBasic(cssRes)) {
        throw new Error(`precache: fonts.css ${cssRes.status}`);
      }
      const css = await cssRes.clone().text();
      await cache.put(cssUrl, cssRes);
      const fonts = [...css.matchAll(/url\(([^)]+)\)/g)]
        .map((m) => m[1].replace(/["']/g, ""))
        .filter((u) => !/(?:greek-ext|cyrillic|vietnamese)/i.test(u))
        .map((u) => new URL(u, cssUrl).href);

      const urls = [
        ...new Set(
          [...PRECACHE, ...assets, ...fonts].map(
            (u) => new URL(u, self.location.href).href,
          ),
        ),
      ];
      const requests = urls.map((u) => new Request(u, { cache: "no-cache" }));
      try {
        await cache.addAll(requests);
      } catch (err) {
        // A single unavailable font or chunk rejects the whole atomic batch.
        // Keep working assets offline even when an optional file is missing.
        if (err.name !== "QuotaExceededError") {
          await Promise.allSettled(requests.map(req => cache.add(req)));
        }
      }
    })().catch(() => {
      // Even a browser without space for the shell must get the routing fix.
    }).then(() => self.skipWaiting()),
  );
});

// Also accept activation requests from the standalone recovery page.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Preserve one previous bundle so existing tabs can load their own
      // content-hashed chunks after an update. Never force a tab to reload.
      const names = await caches.keys().catch(() => []);
      const old = names.filter(key => appCache.test(key) && key !== CACHE);
      for (const key of old.slice(0, -1)) {
        await caches.delete(key).catch(() => {});
      }
      for (const key of names) {
        if (key.endsWith("-readings") && appCache.test(key.slice(0, -9)) && key !== CACHE + "-readings") {
          await caches.delete(key).catch(() => {});
        }
      }
    })().catch(() => {}).then(async () => {
      await self.clients.claim();
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const scopePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath)) return;
  const relPath = url.pathname.slice(scopePath.length);

  // Never intercept local pyaegean bridge API requests.
  if (relPath.startsWith("api/local/")) return;

  // Only public, same-origin readings and image files. Keep the mirror bounded.
  if (!url.search && /^upstream\/(?:images|commentary)\/.+\.(?:jpe?g|png|webp|html?)$/i.test(relPath)) {
    // A blocked/full CacheStorage must never prevent a network read. Return
    // the response immediately and keep the worker alive for optional writes.
    const reading = fetch(req, { cache: "no-cache" }).catch(() => null);
    const usable = res => isCacheableBasic(res) && !res.redirected &&
      (/\.html?$/i.test(relPath) ? /^text\/html/i : /^image\//i)
        .test(res.headers.get("content-type") || "");
    const store = optionalCache(CACHE + "-readings");
    event.respondWith(reading.then(async res => {
      if (usable(res)) return res;
      const cache = await store;
      const saved = await cache?.match(req).catch(() => null);
      if (usable(saved)) return saved;
      // An HTML fallback at an image URL must never boot the Workbench.
      return res && !res.ok ? res : Response.error();
    }));
    event.waitUntil(reading.then(async res => {
      if (!usable(res) || /no-store|private/i.test(res.headers.get("cache-control") || "")) return;
      const copy = res.clone();
      const cache = await store;
      if (!cache) return;
      await cache.put(req, copy);
      const keys = await cache.keys();
      for (const key of keys.slice(0, Math.max(0, keys.length - 60))) await cache.delete(key);
    }).catch(() => { /* Caching is optional, including when storage is full. */ }));
    return;
  }

  // Only app entry points can ever use the offline homepage. In particular
  // opening a JPEG, PDF, HTML reading or recovery page is also a navigation.
  if (req.mode === "navigate") {
    if (relPath !== "" && relPath !== "index.html") return;
    event.respondWith(
      (async () => {
        const cache = await optionalCache(CACHE);
        try {
          const res = await fetch(req, { cache: "reload" });
          const ct = res.headers.get("content-type") || "";
          if (isCacheableBasic(res) && ct.includes("text/html")) {
            // A failed write must never replace a fresh response with stale HTML.
            await cache?.put(SHELL, res.clone()).catch(() => {});
          }
          return res;
        } catch {
          const hit = await cache?.match(SHELL).catch(() => null);
          return hit ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Immutable content-hashed assets, fonts, icons, manifest: pure cache-first.
  const isImmutable =
    relPath.startsWith("assets/") ||
    relPath.startsWith("controls/") ||
    relPath.startsWith("fonts/") ||
    relPath.startsWith("icons/") ||
    relPath === "manifest.webmanifest";
  if (isImmutable) {
    const cleanKey = new Request(url.origin + url.pathname);
    event.respondWith(
      (async () => {
        const cache = await optionalCache(CACHE);
        const hit = await cache?.match(cleanKey).catch(() => null);
        if (hit) return hit;
        if (relPath.startsWith("assets/") && cache) {
          const previous = await caches.match(cleanKey).catch(() => null);
          if (previous) return previous;
        }
        try {
          const res = await fetch(req);
          if (isCacheableBasic(res)) {
            await cache?.put(cleanKey, res.clone()).catch(() => {});
          }
          return res;
        } catch {
          return Response.error();
        }
      })(),
    );
    return;
  }

  // Corpus JSON: stale-while-revalidate with event.waitUntil(refresh).
  if (relPath.startsWith("corpus/")) {
    const cleanKey = new Request(url.origin + url.pathname);
    event.respondWith(
      (async () => {
        const cache = await optionalCache(CACHE);
        const hit = await cache?.match(cleanKey).catch(() => null);
        const refresh = fetch(req)
          .then(async (res) => {
            if (isCacheableBasic(res)) {
              await cache?.put(cleanKey, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => null);
        if (hit) {
          event.waitUntil(refresh);
          return hit;
        }
        const fresh = await refresh;
        return fresh ?? Response.error();
      })(),
    );
  }
});
