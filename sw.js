"use strict";

/* Cache numai pentru interfață și resurse statice. Cererile SOS/Firestore nu sunt interceptate.
   Firebase Messaging are propriul service worker și propriul scope. */
/* Schimbă versiunea la fiecare lansare: telefoanele și browserele șterg atunci cache-ul vechi (hărți, pagini, scripturi). */
const VERSION = "vibesync-shell-v28";
const PAGES = ["/frontend/index.html", "/frontend/mobile.html", "/frontend/organizator.html", "/frontend/sos-live.html", "/frontend/staff.html"];
const MAPS = ["/frontend/assets/macheta-bp/img/master.webp", "/frontend/assets/macheta/img/master.webp",
  "/frontend/assets/festival-film.webp", "/frontend/assets/festival-film-nibiru.webp",
  "/frontend/assets/app/icon-192.png", "/frontend/assets/app/icon-512.png"];
const SDK = "https://www.gstatic.com/firebasejs/11.0.2/";
const MODULES = ["app", "auth", "firestore", "functions", "messaging", "storage"].map(name => SDK + "firebase-" + name + ".js");
const isSDK = u => u.href.startsWith(SDK) && u.pathname.endsWith(".js") && !u.search;
const isStatic = u => u.origin === self.location.origin && /^(\/frontend\/|\/backend\/)/.test(u.pathname)
  && !u.search && /\.(?:js|css|html|webmanifest|woff2?|svg|ico)$/i.test(u.pathname);

function references(html, base) {
  const out = new Set();
  for (const match of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const url = new URL(match[1], base);
    if (isStatic(url) || isSDK(url)) out.add(url.href);
  }
  return [...out];
}
async function install() {
  const cache = await caches.open(VERSION);
  const assets = new Set(MAPS);
  for (const page of PAGES) {
    const url = new URL(page, self.location.origin);
    const response = await fetch(url, { cache: "reload" });
    if (!response.ok) throw new Error("Lipsește " + page);
    for (const asset of references(await response.clone().text(), url)) assets.add(asset);
    await cache.put(url.href, response);
  }
  const results = await Promise.allSettled([...assets].map(async path => {
    const url = new URL(path, self.location.origin);
    const response = await fetch(url, { cache: "reload" });
    if (response.ok) await cache.put(url.href, response);
    else if (isStatic(url)) throw new Error("Lipsește " + url.pathname);
  }));
  const errors = results.filter(item => item.status === "rejected");
  if (errors.length) console.warn("VibeSync: resurse opționale indisponibile", errors.length);
  await Promise.allSettled(MODULES.map(async url => {
    const response = await fetch(url, { cache: "reload" });
    if (response.ok) await cache.put(url, response);
  }));
}
self.addEventListener("install", event => event.waitUntil(install().then(() => self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if ((name.startsWith("vibesync-shell-") && name !== VERSION) || name.startsWith("vibesync-media-")) await caches.delete(name);
  await self.clients.claim();
})()));

function pageFor(path) {
  if (path === "/" || path === "/index.html") return PAGES[0];
  if (path === "/mobile.html") return PAGES[1];
  if (path === "/organizator.html") return PAGES[2];
  if (path === "/sos-live.html") return PAGES[3];
  if (path === "/staff.html" || path === "/staff") return PAGES[4];
  return PAGES.includes(path) ? path : null;
}
async function networkFirst(request, key, timeout = 3500) {
  const cache = await caches.open(VERSION);
  const saved = await cache.match(key);
  /* Pe internet lent, după „timeout” răspunde copia salvată. Fără copie, așteptăm rețeaua oricât: altfel prima vizită
     la un semnal slab arăta mesajul de offline deși pagina încă se descărca. */
  const controller = new AbortController();
  const timer = saved ? setTimeout(() => controller.abort(), timeout) : 0;
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.ok && response.type !== "opaque") {
      await cache.put(key, response.clone()).catch(() => {});
      return response;
    }
    return saved || response;
  } catch {
    return saved || new Response("Resursa nu este disponibilă offline. Conectează-te și încearcă din nou.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } finally { clearTimeout(timer); }
}
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const page = url.origin === self.location.origin && request.mode === "navigate" && pageFor(url.pathname);
  if (page && page !== url.pathname) return event.respondWith(Response.redirect(new URL(page + url.search, url.origin).href, 302));
  if (page) return event.respondWith(networkFirst(request, new URL(page, url.origin).href));
  if (isStatic(url) || isSDK(url)) return event.respondWith(networkFirst(request, url.href));
  /* Hărțile: tot întâi din rețea (altfel o machetă înlocuită rămânea veche pentru totdeauna), din cache doar offline. */
  if (url.origin === self.location.origin && MAPS.includes(url.pathname)) return event.respondWith(networkFirst(request, url.href, 6000));
});
