"use strict";

/* Service worker-ul notificărilor push (Firebase Cloud Messaging). Stă în rădăcină pentru că așa îl caută Firebase;
   îl înregistrează backend/comun/push.js. Când pagina e închisă, primește notificarea de la server și o arată; un tap
   deschide linkul ei (de exemplu mobile.html#moment, direct în cameră). */
/* Tap pe alerta gășcii (link mobile.html#harta=<loc>): dacă aplicația e deja deschisă, o aducem în față și îi spunem
   unde să sară (backend/comun/push.js ascultă), în loc să deschidem încă o fereastră. Altfel o deschidem la link.
   Stă înaintea SDK-ului, ca să prindă tapul primul; restul notificărilor le deschide SDK-ul, ca înainte. */
self.addEventListener("notificationclick", event => {
  const data = event.notification?.data || {};
  const fcm = data.FCM_MSG || {};
  const link = fcm.fcmOptions?.link || fcm.data?.link || data.link || "";
  if (!/\/mobile\.html#harta=[\w-]{1,20}$/.test(link)) return;
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL(link, self.location.origin);
    if (url.origin !== self.location.origin) return;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = windows.find(client => new URL(client.url).pathname === url.pathname);
    if (app) {
      app.postMessage({ vibesync: "open", link: url.href });
      return app.focus().catch(() => {});
    }
    return self.clients.openWindow(url.href);
  })());
});

/* Tap pe o notificare arătată din pagină (vsPush.notify, backend/comun/push.js): aducem aplicația în față la linkul ei
   sau o deschidem acolo. Notificările de la server (FCM) și alerta gășcii merg ca înainte. */
self.addEventListener("notificationclick", event => {
  const data = event.notification?.data || {};
  if (data.vibesync !== "local" || typeof data.link !== "string") return;
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL(data.link, self.location.origin);
    if (url.origin !== self.location.origin) return;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = windows.find(client => new URL(client.url).pathname === url.pathname);
    if (app) {
      if (url.hash) app.postMessage({ vibesync: "open", link: url.href });
      return app.focus().catch(() => {});
    }
    return self.clients.openWindow(url.href);
  })());
});

self.window = self;   /* firebase-config.js scrie în window.VIBESYNC_FIREBASE */
importScripts(
  "https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js",
  "/backend/comun/firebase-config.js",
);

if (self.VIBESYNC_FIREBASE?.apiKey) {
  firebase.initializeApp(self.VIBESYNC_FIREBASE);
  firebase.messaging();   /* notificările cu titlu și text le afișează SDK-ul singur */
}
