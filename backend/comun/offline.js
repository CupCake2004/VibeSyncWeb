"use strict";

/* Coada SOS locală: IndexedDB cu rezervă localStorage. Un ID stabil este refolosit la fiecare încercare.
   O cerere locală NU înseamnă că echipa a fost anunțată. Workerul FCM rămâne independent. */
window.vsOffline = (() => {
  const STORE = "requests", FALLBACK = "vibesync-sos-outbox-v1";
  const MAX_AGE = 15 * 60 * 1000;
  let database;
  function db() {
    if (!database) database = new Promise((resolve, reject) => {
      const open = indexedDB.open("vibesync-offline-v1", 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "requestId" });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(new Error("Stocarea este blocată."));
    }).catch(() => null);
    return database;
  }
  const read = () => { try { return JSON.parse(localStorage.getItem(FALLBACK)) || {}; } catch { return {}; } };
  function mirror(update) {
    try { const all = read(); update(all); localStorage.setItem(FALLBACK, JSON.stringify(all)); return true; } catch { return false; }
  }
  async function transact(mode, work) {
    const conn = await db();
    if (!conn) throw new Error("IndexedDB indisponibil.");
    return new Promise((resolve, reject) => {
      const tx = conn.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error || request.error);
    });
  }
  const id = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
  const cancelToken = () => id()+id();
  async function cancelHash(token) {
    try { const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)); return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,"0")).join(""); }
    catch { return ""; } /* dacă browserul nu oferă WebCrypto, cererea SOS încă pleacă */
  }
  async function save(record) {
    const backup = mirror(all => { all[record.requestId] = record; });
    try { await transact("readwrite", store => store.put(record)); return true; } catch { return backup; }
  }
  async function remove(requestId) {
    mirror(all => { all[requestId] = { requestId, removed: true, createdAt: Date.now() }; });
    try { await transact("readwrite", store => store.delete(requestId)); } catch { /* rezerva a fost curățată */ }
  }
  async function latest(festival) {
    const records = read();
    let values = Object.values(records);
    try { values = [...values, ...await transact("readonly", store => store.getAll())]; } catch {}
    return values.filter(item => item.festival === festival && !records[item.requestId]?.removed).sort((a, b) => b.createdAt - a.createdAt)[0] || null;
  }
  function register() {
    if (!window.isSecureContext || !("serviceWorker" in navigator) || window.vsNative?.on) return;   /* aplicația Android are paginile în ea */
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(error => console.warn("VibeSync offline:", error.message));
  }
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
  return { id, cancelToken, cancelHash, save, remove, latest, MAX_AGE };
})();
