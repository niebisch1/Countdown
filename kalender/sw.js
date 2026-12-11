// Service Worker: Offline-Start + Anzeige der Push-Benachrichtigungen.
const CACHE = "uk-v1";
const SHELL = ["./", "index.html", "style.css", "app.js", "store.js", "config.js", "manifest.webmanifest", "icons/icon-192.png", "icons/badge-72.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Firebase-Bibliotheken (versioniert) → aus dem Cache, sonst laden und merken
  if (url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    })));
    return;
  }
  // Eigene Dateien → zuerst Netz (damit Updates ankommen), offline aus dem Cache
  if (url.origin === self.location.origin) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html"))));
  }
});

// Push von Firebase Cloud Messaging (Daten-Nachricht, siehe firebase/functions/index.js)
self.addEventListener("push", (e) => {
  let payload = {};
  try { payload = e.data ? e.data.json() : {}; } catch { payload = { data: { body: e.data?.text() } }; }
  const d = payload.data || {};
  const n = payload.notification || {};
  const title = d.title || n.title || "Unser Kalender";
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || n.body || "Neuer Eintrag",
    icon: "icons/icon-192.png",
    badge: "icons/badge-72.png",
    tag: d.tag || "uk",
    renotify: true,
    data: { url: d.url || "./" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && "focus" in c) { c.navigate?.(target); return c.focus(); }
    }
    return self.clients.openWindow(target);
  }));
});
