self.addEventListener("push", (e) => {
  e.waitUntil(self.registration.showNotification("Palabre", { body: e.data ? e.data.text() : "Nouveau message", icon: "/icon.svg", tag: "palabre" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then((l) => (l[0] ? l[0].focus() : clients.openWindow("/"))));
});

/* mode hors ligne : réseau d'abord pour la page, cache pour les fichiers fixes. Les /api ne sont jamais gardées. */
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open("palabre-v1").then((c) => c.add("/"))); });
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  const fixe = url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg";
  if (!fixe && url.pathname !== "/") return;
  const reseau = () => fetch(e.request).then((r) => {
    if (r.ok) { const copie = r.clone(); caches.open("palabre-v1").then((c) => c.put(e.request, copie)); }
    return r;
  });
  e.respondWith(fixe ? caches.match(e.request).then((r) => r || reseau()) : reseau().catch(() => caches.match(e.request)));
});
