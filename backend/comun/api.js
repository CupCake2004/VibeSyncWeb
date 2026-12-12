"use strict";

/* Nucleul backend-ului VibeSync, pe Firebase (Firestore + Storage), fără niciun server de pornit.
   Restul aplicației cheamă vsApi(cale, {method, body}) exact cum ar chema fetch("/api/..."), și primește același răspuns:
   { ok, status, json() }. Fiecare funcție a aplicației își înregistrează căile din folderul ei:
     backend/sos/sos-api.js               /api/sos …
     backend/amintiri/amintiri-api.js     /api/memories …, /api/moment
     backend/surpriza/surpriza-api.js     /api/surprise …
     backend/aglomeratie/ocupare-api.js   /api/occupancy …, /api/pulse
   Citirile nu costă la fiecare întrebare: fiecare colecție are un ascultător live (watch), iar modulele răspund din ce a
   primit. La fiecare schimbare din Firestore pagina primește evenimentul "vs-live" (detail.name = colecția).
   Regulile din backend/firebase/firestore.rules și storage.rules verifică tot ce se scrie. */
window.vsApi = (() => {
  let fb = null, storage = null;
  /* festival.js declară festivalModel ca const global (nu e pe window). */
  const model = () => (typeof festivalModel !== "undefined" ? festivalModel : null);
  const live = {};

  const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
  const failure = (status, message) => reply(status, { error: message });
  const iso = value => value?.toDate ? value.toDate().toISOString() : value instanceof Date ? value.toISOString() : value || new Date().toISOString();
  const ms = value => value?.toMillis ? value.toMillis() : new Date(value || 0).getTime();
  const clean = (value, limit) => String(value ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, limit);
  const randomId = (length = 10) => [...crypto.getRandomValues(new Uint8Array(length))].map(byte => "abcdefghijklmnopqrstuvwxyz0123456789"[byte % 36]).join("");

  async function start() {
    if (fb) return fb;
    await window.vsAuth?.ready;
    const base = window.vsAuth?.firebase;
    if (!base) throw new Error("Firebase nu e configurat (firebase-config.js).");
    fb = base;
    return fb;
  }
  async function getStorage() {
    if (storage) return storage;
    const module = await import(fb.SDK + "firebase-storage.js");
    storage = { ...module, s: module.getStorage(fb.app) };
    return storage;
  }

  /* Un ascultător live pe o colecție; prima întrebare așteaptă primele date, apoi totul vine din memorie. */
  function watch(name, buildQuery) {
    if (live[name]) return live[name].ready;
    const entry = live[name] = { docs: [], ready: null, error: null, offline: true };
    entry.ready = new Promise((resolve, reject) => {
      const { onSnapshot } = fb.store;
      /* Așteaptă datele de la Firebase; dacă nu vin în 6 secunde, merge mai departe cu ce e în memoria telefonului. */
      setTimeout(resolve, 6000);
      entry.stop = onSnapshot(buildQuery(), { includeMetadataChanges: true }, snapshot => {
        entry.docs = snapshot.docs.map(item => ({ id: item.id, ...item.data({ serverTimestamps: "estimate" }) }));
        entry.offline = snapshot.metadata.fromCache;
        entry.error = null;
        if (!entry.offline) resolve();
        window.dispatchEvent(new CustomEvent("vs-live", { detail: { name } }));
      }, error => {
        console.error("Firestore:", name, error);
        entry.error = error;
        delete live[name];
        reject(error);
      });
    });
    return entry.ready;
  }

  /* Oprește ascultătorul unei colecții (de exemplu când se schimbă cine poate citi feed-ul): următorul watch() pornește altul. */
  function unwatch(name) {
    try { live[name]?.stop?.(); } catch {}
    delete live[name];
  }

  /* ---------------- Cloud Functions ----------------
     Ce trebuie făcut de încredere (SOS, momentul pornit de organizator, concertul-surpriză, ocuparea, rolurile,
     notificările push) trece prin funcțiile din backend/functions, chemate cu httpsCallable.
     Cât timp funcțiile nu sunt publicate (sau nu răspund), modulele scriu direct în Firestore, ca înainte, cu regulile
     din firestore.rules: aplicația merge oricum. */
  const REGION = "europe-west1";
  const STATUS = { "invalid-argument": 400, unauthenticated: 401, "permission-denied": 403, "not-found": 404,
    "failed-precondition": 409, "already-exists": 409, "resource-exhausted": 429 };
  let functions = null, downUntil = 0;
  /* Pe calculatorul de test, funcțiile rulează în emulator (firebase emulators:start --only functions,hosting):
     pagina servită de emulator (portul 5180 din firebase.json) îl folosește singură; pe alt port local,
     ?functii=emulator îl pornește și ?functii=server revine la funcțiile publicate. Pe site-ul public, niciodată. */
  const EMULATOR = (() => {
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return null;
    const KEY = "vibesync-functions-emulator";
    try {
      const pick = new URLSearchParams(location.search).get("functii");
      if (pick === "emulator") localStorage.setItem(KEY, "127.0.0.1:5001");
      if (pick === "server") { localStorage.setItem(KEY, "off"); return null; }
      const saved = localStorage.getItem(KEY);
      if (saved === "off") return null;
      const [host, port] = (saved || (location.port === "5180" ? "127.0.0.1:5001" : "")).split(":");
      return host ? { host, port: Number(port) || 5001 } : null;
    } catch { return null; }
  })();
  /* timeout: cât așteaptă pagina; mai mult doar la ce durează firesc (verificarea pozelor, backend/functions/src/moderare.js). */
  async function call(name, data = {}, { timeout = 20000 } = {}) {
    if (Date.now() < downUntil) throw Object.assign(new Error("Funcțiile nu răspund."), { fallback: true });
    if (!functions) {
      const module = await import(fb.SDK + "firebase-functions.js");
      functions = { ...module, f: module.getFunctions(fb.app, REGION) };
      if (EMULATOR) module.connectFunctionsEmulator(functions.f, EMULATOR.host, EMULATOR.port);
    }
    try {
      return (await functions.httpsCallable(functions.f, name, { timeout })(data)).data;
    } catch (error) {
      const code = String(error.code || "").replace("functions/", "");
      /* Funcție nepublicată: browserul vede o eroare CORS, pe care Firebase o raportează ca „internal” goală.
         Erorile de server au mesajul lor („Serverul nu a putut…”), deci nu se confundă. */
      const missing = code === "not-found" || code === "unavailable" || code === "deadline-exceeded"
        || (code === "internal" && /^internal$/i.test(error.message));
      if (missing) downUntil = Date.now() + 60_000;
      throw Object.assign(new Error(error.message), { code, fallback: missing });
    }
  }
  /* Cheamă funcția `name`; dacă nu e disponibilă, merge pe calea directă (direct() întoarce deja un răspuns). */
  async function server(name, data, { direct, status = 200, map = value => value } = {}) {
    try { return reply(status, map(await call(name, data))); }
    catch (error) {
      if (error.fallback && direct) return direct();
      if (error.fallback) return failure(503, "Serverul VibeSync nu răspunde acum. Încearcă din nou.");
      return failure(STATUS[error.code] || 500, error.message || "Nu a mers. Încearcă din nou.");
    }
  }

  /* Ce primesc modulele: conexiunea Firebase (după start), ascultătorii live și ajutoarele de răspuns. */
  const routes = {};
  const lib = { get fb() { return fb; }, get storage() { return storage; }, start, getStorage, watch, unwatch, live, model,
    reply, failure, iso, ms, clean, randomId, call, server };

  /* ---------------- Rutare ---------------- */
  async function vsApi(path, init = {}) {
    const method = (init.method || "GET").toUpperCase();
    const body = typeof init.body === "string" ? (() => { try { return JSON.parse(init.body); } catch { return {}; } })() : init.body || {};
    const parts = String(path).split("?")[0].replace(/^\/+|\/+$/g, "").split("/");
    if (parts[0] !== "api") return failure(404, "Nu există.");
    await start();
    const [, area, id, action] = parts;
    const handler = routes[area];
    return handler ? handler({ method, id, action, body }) : failure(404, "Nu există.");
  }
  vsApi.lib = lib;
  vsApi.route = (area, handler) => { routes[area] = handler; };
  return vsApi;
})();
