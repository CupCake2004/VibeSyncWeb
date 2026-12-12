"use strict";

/* Notificările push (Firebase Cloud Messaging): „E momentul VibeSync!”, concertul-surpriză, reacțiile și comentariile la
   poza ta, iar pentru organizatori alertele SOS. Le trimite serverul (backend/functions/src/push.js).
   Pornesc doar dacă firebase-config.js are messagingVapidKey (Firebase Console → Project settings → Cloud Messaging →
   Web Push certificates → Generate key pair) și dacă omul dă voie. Fără ele, aplicația arată alertele ei, ca înainte.
     vsPush.supported()   browserul poate primi push și cheia e pusă
     vsPush.enable()      cere voie (chemat dintr-un tap), ia tokenul și îl trimite la funcția registerPush
     vsPush.disable()     scoate tokenul de pe server
   O notificare primită cu pagina deschisă nu apare ca notificare de sistem: pagina primește evenimentul "vs-push". */
window.vsPush = (() => {
  const KEY = "vibesync-push-token";
  const config = () => window.VIBESYNC_FIREBASE || {};
  const supported = () => Boolean(config().messagingVapidKey) && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
  let ready = null;

  function start() {
    if (ready) return ready;
    ready = (async () => {
      const lib = window.vsApi.lib;
      await lib.start();
      const module = await import(lib.fb.SDK + "firebase-messaging.js");
      if (!(await module.isSupported())) throw new Error("Browserul nu primește notificări push.");
      const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/firebase-cloud-messaging-push-scope" });
      const messaging = module.getMessaging(lib.fb.app);
      module.onMessage(messaging, payload => window.dispatchEvent(new CustomEvent("vs-push", { detail: payload })));
      return { ...module, messaging, registration };
    })();
    ready.catch(() => { ready = null; });
    return ready;
  }

  async function enable() {
    if (!supported() || !window.vsAuth?.user || window.vsAuth.mode !== "firebase") return false;
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (permission !== "granted") return false;
    try {
      const { getToken, messaging, registration } = await start();
      const token = await getToken(messaging, { vapidKey: config().messagingVapidKey, serviceWorkerRegistration: registration });
      if (!token) return false;
      await window.vsApi.lib.call("registerPush", { token, platform: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "mobile" : "desktop" });
      try { localStorage.setItem(KEY, token); } catch {}
      return true;
    } catch (error) {
      console.warn("Notificările push nu au pornit:", error.message);
      return false;
    }
  }

  async function disable() {
    let token = "";
    try { token = localStorage.getItem(KEY) || ""; localStorage.removeItem(KEY); } catch {}
    if (!token) return;
    try {
      await window.vsApi.lib.call("registerPush", { token, enabled: false });
      const { deleteToken, messaging } = await start();
      await deleteToken(messaging);
    } catch { /* tokenul rămas se șterge singur pe server (cleanup) */ }
  }

  /* Cine a dat deja voie: la fiecare intrare în cont tokenul se trimite din nou (se poate schimba, iar rolul decide
     dacă primește și alertele SOS). Nu cere voie fără tap: asta face doar enable() chemat de un buton. */
  window.vsAuth?.ready.then(() => {
    const again = user => { if (user && supported() && Notification.permission === "granted") enable(); };
    again(window.vsAuth.user);
    window.vsAuth.onChange(again);
  });

  return { supported, enable, disable };
})();
