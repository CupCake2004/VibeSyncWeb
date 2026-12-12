"use strict";

/* Service worker-ul notificărilor push (Firebase Cloud Messaging). Stă în rădăcină pentru că așa îl caută Firebase;
   îl înregistrează backend/comun/push.js. Când pagina e închisă, primește notificarea de la server și o arată; un tap
   deschide linkul ei (de exemplu mobile.html#moment, direct în cameră). */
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
