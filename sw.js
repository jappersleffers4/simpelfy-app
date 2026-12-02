// Simpelfy web app service worker: keeps the app shell (HTML, JS, CSS, WebAssembly, icons) available
// so the home-screen app opens instantly and still starts without a connection. Pages come from the
// network when it answers within NAV_WAIT_MS, otherwise from the cache right away (the network copy
// still updates the cache for the next start); hashed build files are cache-first.
//
// Every build gets its own cache (BUILD and ASSETS are filled in by the build, see vite.config.ts):
// the new version's files are downloaded up front, so everything (also the QR scanner and the HEIC
// converter) works offline, and the previous version's cache is deleted, so old files don't pile up.
const BUILD = "9b4564175a70";
const ASSETS = ["assets/Scanner-DqsHZR6o.js","assets/heic-CFZ7XHwI.js","assets/index-BJpJG7Ib.js","assets/index-C6Qf77fZ.css","assets/inter-cyrillic-ext-wght-normal-BOeWTOD4.woff2","assets/inter-cyrillic-wght-normal-DqGufNeO.woff2","assets/inter-greek-ext-wght-normal-DlzME5K_.woff2","assets/inter-greek-wght-normal-CkhJZR-_.woff2","assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2","assets/inter-latin-wght-normal-Dx4kXJAl.woff2","assets/inter-vietnamese-wght-normal-CBcvBZtf.woff2","assets/simpelfy_web_bg-C3DL5afX.wasm"];
const CACHE = "simpelfy-web-" + BUILD;
const NAV_WAIT_MS = 1500;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(ASSETS.map((a) => "./" + a)))
      .catch(() => undefined) // offline or a file missing: files are cached on first use instead
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    const network = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)));
      }
      return res;
    });
    const cached = () => caches.match(req).then((r) => r || caches.match("./"));
    event.respondWith(
      new Promise((resolve) => {
        let done = false;
        const finish = (res) => {
          if (!done && res) {
            done = true;
            resolve(res);
          }
        };
        // Slow or no network: open from the cache instead of waiting.
        const timer = setTimeout(() => cached().then(finish), NAV_WAIT_MS);
        network
          .then((res) => {
            clearTimeout(timer);
            finish(res);
          })
          .catch(() => {
            clearTimeout(timer);
            cached().then((r) => finish(r || Response.error()));
          });
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
