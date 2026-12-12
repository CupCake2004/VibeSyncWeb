"use strict";

/* Notificările push (Firebase Cloud Messaging): „E momentul VibeSync!”, concertul-surpriză, reacțiile și comentariile la
   poza ta, iar pentru organizatori alertele SOS. Le trimite serverul (backend/functions/src/push.js).
   Pornesc doar dacă firebase-config.js are messagingVapidKey (Firebase Console → Project settings → Cloud Messaging →
   Web Push certificates → Generate key pair) și dacă omul dă voie. Fără ele, aplicația arată alertele ei, ca înainte.
     vsPush.supported()   browserul poate primi push și cheia e pusă
     vsPush.enable()      cere voie (chemat dintr-un tap), ia tokenul și îl trimite la funcția registerPush
     vsPush.registered()  telefonul ăsta e deja înregistrat pe server (fereastra care cere voia: cere-notificari.js)
     vsPush.disable()     scoate tokenul de pe server
     vsPush.lastError()   de ce n-a mers ultimul enable() (text pentru om; "" dacă a mers)
     vsPush.blocked()     de ce nu merge push pe telefonul ăsta ("" = merge): "local" (cont doar în browser), "key" (lipsește
                          messagingVapidKey), "ios-home" (iPhone în Safari: merge doar din aplicația de pe ecranul principal),
                          "ios-old" (iOS mai vechi de 16.4), "browser" (browserul nu știe push), "denied" (voia a fost refuzată)
     vsPush.notify(note)  arată o notificare de sistem ({ title, body, tag, link, image, silent }), pe telefon și pe calculator,
                          dacă omul a dat voie; o folosesc reminderele, schimbările de program, concertul-surpriză, SOS-ul.
   O notificare primită cu pagina deschisă apare și ea ca notificare de sistem (ca o notificare obișnuită de pe telefon),
   iar pagina primește evenimentul "vs-push".
   Un tap pe o notificare cu aplicația deschisă (firebase-messaging-sw.js) trimite paginii linkul: pagina sare la el
   (de exemplu mobile.html#harta=<loc>), fără să deschidă încă o fereastră. */
window.vsPush = (() => {
  const KEY = "vibesync-push-token";
  const config = () => window.VIBESYNC_FIREBASE || {};
  const supported = () => Boolean(config().messagingVapidKey) && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
  let ready = null, lastError = "";
  const iOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = () => navigator.standalone === true || Boolean(window.matchMedia?.("(display-mode: standalone)").matches);
  function blocked() {
    if (window.vsAuth && window.vsAuth.mode !== "firebase") return "local";
    const browser = "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
    if (!browser) return iOS() ? (standalone() ? "ios-old" : "ios-home") : "browser";
    if (!config().messagingVapidKey) return "key";
    return Notification.permission === "denied" ? "denied" : "";
  }

  /* Firebase 11.0.2 cere abonamentul push imediat, iar la prima pornire service worker-ul abia se instalează: Chrome și
     Safari refuză atunci („no active Service Worker”). Așteptăm întâi să fie activ. */
  function activated(registration) {
    if (registration.active) return Promise.resolve(registration);
    const worker = registration.installing || registration.waiting;
    if (!worker) return Promise.resolve(registration);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("service worker-ul notificărilor nu a pornit la timp")), 20000);
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated") { clearTimeout(timer); resolve(registration); }
        else if (worker.state === "redundant") { clearTimeout(timer); reject(new Error("service worker-ul notificărilor nu s-a putut instala")); }
      });
    });
  }

  function start() {
    if (ready) return ready;
    ready = (async () => {
      const lib = window.vsApi.lib;
      await lib.start();
      const module = await import(lib.fb.SDK + "firebase-messaging.js");
      if (!(await module.isSupported())) throw new Error("Browserul nu primește notificări push.");
      const registration = await activated(await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/firebase-cloud-messaging-push-scope" }));
      const messaging = module.getMessaging(lib.fb.app);
      module.onMessage(messaging, payload => {
        window.dispatchEvent(new CustomEvent("vs-push", { detail: payload }));
        const note = payload?.notification || {}, data = payload?.data || {};
        if (note.title) notify({ title: note.title, body: note.body || "", tag: data.tag || "", link: data.link || "", image: data.image || note.image || "" });
      });
      return { ...module, messaging, registration };
    })();
    ready.catch(() => { ready = null; });
    return ready;
  }

  /* Notificările de sistem: pe Android, Chrome le arată doar prin service worker (new Notification nu merge acolo), așa că
     folosim același service worker ca push-ul (/firebase-messaging-sw.js), înregistrat la nevoie. Un tag nou înlocuiește
     notificarea veche cu același tag (de exemplu push-ul de la server și cea din pagină, pentru același concert-surpriză). */
  const SCOPE = "/firebase-cloud-messaging-push-scope";
  async function worker() {
    if (!("serviceWorker" in navigator)) return null;
    const found = await navigator.serviceWorker.getRegistration(SCOPE).catch(() => null);
    return activated(found || await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: SCOPE }));
  }
  async function notify({ title, body = "", tag = "", link = "", image = "", silent = false } = {}) {
    /* În aplicația Android, notificarea o arată telefonul. */
    if (window.vsNative?.on) return window.vsNative.ask("notify", { title, body }).then(() => true, () => false);
    if (!title || !("Notification" in window) || Notification.permission !== "granted") return false;
    const options = { body, icon: new URL("/frontend/assets/app/icon-192.png", location.origin).href,
      badge: new URL("/frontend/assets/mark.svg", location.origin).href,
      data: { vibesync: "local", link: new URL(link || location.pathname, location.href).href } };
    if (tag) Object.assign(options, { tag, renotify: true });
    if (image) options.image = new URL(image, location.href).href;
    if (silent) options.silent = true;
    try {
      const registration = await worker();
      if (registration) { await registration.showNotification(title, options); return true; }
    } catch { /* fără service worker: încercăm notificarea simplă */ }
    try { new Notification(title, options); return true; } catch { return false; }
  }

  /* Telefonul ăsta e deja pe server (tokenul a fost primit) și voia e încă dată. */
  const registered = () => { try { return "Notification" in window && Notification.permission === "granted" && Boolean(localStorage.getItem(KEY)); } catch { return false; } };
  const fail = reason => { lastError = reason; console.warn("Notificările push nu au pornit:", reason); return false; };
  /* Două chemări deodată (la intrarea în cont și din buton) fac o singură înregistrare. */
  let running = null;
  const enable = () => running ||= turnOn().finally(() => { running = null; });
  async function turnOn() {
    lastError = "";
    if (!supported()) return fail("telefonul sau browserul nu primește notificări push");
    if (!window.vsAuth?.user || window.vsAuth.mode !== "firebase") return fail("intră în cont mai întâi");
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (permission !== "granted") return fail(permission === "denied" ? "ai refuzat notificările" : "nu ai dat voie la notificări");
    let step = "pornirea notificărilor";
    try {
      const { getToken, messaging, registration } = await start();
      step = "tokenul de la Firebase";
      /* Pe iPhone, prima cerere de token pică des („AbortError: push service error”) cât abonamentul se face: încă o dată. */
      const ask = () => getToken(messaging, { vapidKey: config().messagingVapidKey, serviceWorkerRegistration: registration });
      const token = await ask().catch(async error => { await new Promise(resolve => setTimeout(resolve, 1500)); return ask().catch(() => { throw error; }); });
      if (!token) return fail("Firebase nu a dat niciun token");
      step = "trimiterea tokenului la server";
      await window.vsApi.lib.call("registerPush", { token, platform: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "mobile" : "desktop" });
      try { localStorage.setItem(KEY, token); } catch {}
      return true;
    } catch (error) {
      return fail(`${step}: ${error?.message || error}`);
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

  /* Tapul pe o notificare cu aplicația deja deschisă: service worker-ul ne trimite linkul. */
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", event => {
      if (event.data?.vibesync !== "open" || typeof event.data.link !== "string") return;
      let url;
      try { url = new URL(event.data.link, location.href); } catch { return; }
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) { if (location.hash === url.hash) window.dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = url.hash; }
      else location.href = url.href;
    });
    try { navigator.serviceWorker.startMessages(); } catch {}
  }

  return { supported, enable, disable, blocked, registered, notify, lastError: () => lastError, iOS, standalone };
})();

/* Alerta din pagină, pentru când notificarea de sistem nu se poate arăta (iPhone în Safari, fără aplicația de pe ecranul
   principal; voie refuzată): un banner mare sus, cu vibrație și sunet scurt, care stă până îl închizi. */
window.vsInAppAlert = ({ title, body = "", action = "", go = null } = {}) => {
  if (!title || typeof document === "undefined") return;
  document.querySelector(".vs-inapp")?.remove();
  const box = document.createElement("div");
  box.className = "vs-inapp"; box.setAttribute("role", "alert");
  box.innerHTML = `<b></b><span></span><div>${action ? '<button type="button" data-go></button>' : ""}<button type="button" data-close>Închide</button></div>`;
  box.querySelector("b").textContent = title; box.querySelector("span").textContent = body;
  if (action) box.querySelector("[data-go]").textContent = action;
  box.addEventListener("click", event => {
    if (event.target.closest("[data-go]")) { go?.(); box.remove(); }
    if (event.target.closest("[data-close]")) box.remove();
  });
  Object.assign(box.style, { position: "fixed", left: "12px", right: "12px", top: "calc(env(safe-area-inset-top, 0px) + 10px)", zIndex: "9999",
    background: "#ff3b4e", color: "#fff", borderRadius: "18px", padding: "14px 16px", display: "grid", gap: "4px", boxShadow: "0 12px 40px #000b",
    font: "15px/1.35 system-ui, -apple-system, sans-serif" });
  box.querySelectorAll("button").forEach(button => Object.assign(button.style, { marginTop: "8px", marginRight: "8px", border: "0", borderRadius: "10px",
    padding: "8px 12px", fontWeight: "700", background: button.hasAttribute("data-go") ? "#fff" : "#ffffff33", color: button.hasAttribute("data-go") ? "#b0001a" : "#fff" }));
  document.body.append(box);
  try { navigator.vibrate?.([250, 120, 250]); } catch {}
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)(), osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = 988; gain.gain.value = .15; osc.connect(gain).connect(audio.destination); osc.start(); osc.stop(audio.currentTime + .25);
  } catch {}
};
