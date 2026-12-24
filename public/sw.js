self.addEventListener("push", (e) => {
  e.waitUntil(self.registration.showNotification("Palabre", { body: e.data ? e.data.text() : "Nouveau message", icon: "/icon.svg", tag: "palabre" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then((l) => (l[0] ? l[0].focus() : clients.openWindow("/"))));
});
