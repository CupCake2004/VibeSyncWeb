"use strict";

/* Retired. A browser that installed the old media service worker fetches this version on its next visit: it deletes the
   stored frames, steps aside and unregisters itself, so the site loads straight from the server again. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("vibesync-media-")) await caches.delete(name);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: "window" })) client.navigate(client.url);
  })());
});
