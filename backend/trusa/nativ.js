"use strict";

/* Legătura cu aplicația Android (folderul android/). În aplicație, pagina primește obiectul `vsAndroid`, dat doar site-ului
   VibeSync; în browser el lipsește și `vsNative.on` rămâne false, iar Trusa folosește ce știe browserul.
     vsNative.ask("comandă", {…})  → răspunsul comenzii (Promise)
     vsNative.listen("eveniment", fn) → funcția care oprește ascultarea
   Comenzile și evenimentele sunt descrise în android/README.md. */
window.vsNative = (() => {
  const port = window.vsAndroid;
  const on = Boolean(port && typeof port.postMessage === "function");
  const waiting = new Map(), listeners = new Map();
  let next = 1;
  const emit = (name, data) => { for (const fn of [...(listeners.get(name) || [])]) { try { fn(data); } catch (error) { console.error("VibeSync Android:", name, error); } } };
  if (on) port.onmessage = event => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.re) {
      const wait = waiting.get(message.re);
      if (!wait) return;
      waiting.delete(message.re); clearTimeout(wait.timer);
      const problem = message.error || message.data?.failed;
      if (problem) wait.reject(new Error(problem)); else wait.resolve(message.data || {});
    } else if (message.ev) emit(message.ev, message.data || {});
  };
  function ask(command, data = {}, timeout = 60000) {
    if (!on) return Promise.reject(new Error("Merge doar în aplicația Android VibeSync."));
    return new Promise((resolve, reject) => {
      const id = next++;
      waiting.set(id, { resolve, reject, timer: setTimeout(() => { waiting.delete(id); reject(new Error("Telefonul nu a răspuns.")); }, timeout) });
      port.postMessage(JSON.stringify({ id, do: command, data }));
    });
  }
  function listen(name, fn) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    return () => listeners.get(name).delete(fn);
  }
  /* Un fișier făcut în pagină (montajul video) ajunge la telefon pe bucăți, apoi se deschide fereastra de trimitere. */
  async function shareFile(file) {
    await ask("file.open", { name: file.name });
    for (let at = 0; at < file.size; at += 384 * 1024) {
      const bytes = new Uint8Array(await file.slice(at, at + 384 * 1024).arrayBuffer());
      let text = ""; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      await ask("file.part", { b64: btoa(text) });
    }
    await ask("file.share", { type: file.type });
  }
  if (on) document.documentElement.classList.add("is-android-app");
  return { on, ask, listen, shareFile };
})();
