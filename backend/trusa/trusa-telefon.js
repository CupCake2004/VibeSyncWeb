"use strict";

/* Trusa de festival pe telefon (mobile.html): Mai multe → Trusa de festival. Aici sunt pagina cu lista, fereastra în care se
   deschide o unealtă și ajutoarele comune (senzori, microfon, GPS, lanternă, vibrații, cod QR, trimitere).
   Uneltele sunt în unelte-drum.js, unelte-muzica.js și unelte-prieteni.js: fiecare se înscrie în window.vsKitTools.
     vsKitTools.<id> = { title, icon, group, text, tone, open(h, param) }
   h.draw(html) desenează, h.act({nume: fn}) leagă butoanele data-k="nume", h.cleanup(fn) oprește ce a pornit unealta.
   mobile.js îl pornește: window.vsPhoneKit(phone) → { view, tile, click, open, onHere, hash, relaySos }. */
window.vsPhoneKit = phone => {
  const { esc, ico, toast } = phone;
  const TOOLS = window.vsKitTools || {}, N = window.vsNative;
  /* Scoase din Trusă (13 dec 2026): greu de explicat sau fără legătură cu festivalul. Codul lor rămâne, folosit de alte părți. */
  for (const id of ["show", "energie", "replay", "geaman"]) delete TOOLS[id];
  const GROUPS = [["drum", "Drum și orientare"], ["plan", "Planifică seara"], ["oficial", "De la organizator"], ["acces", "Accesibilitate și confort"], ["muzica", "Muzică și mulțime"], ["prieteni", "Prieteni și bani"], ["lab", "Poze"]];
  /* Cele 18 unelte, pe patru grupe după ce vrei să faci (4 + 4 + 5 + 5), nu după fișierul în care sunt scrise.
     O unealtă nouă, necunoscută aici, intră la grupa ei veche (GROUPS), la sfârșit. */
  const LAYOUT = [
    ["Siguranță", ["cadere", "drum", "retea", "baterie"]],
    ["Orientare și grijă", ["cort", "pierdute", "apa", "sunet"]],
    ["Muzică", ["bas", "setlist"]],
    ["Cu gașca", ["nota", "contact", "nisip", "secret"]],
  ];
  const layout = () => {
    const placed = new Set(LAYOUT.flatMap(([, ids]) => ids));
    const rest = GROUPS.map(([group, name]) => [name, Object.keys(TOOLS).filter(id => TOOLS[id].group === group && !placed.has(id))]);
    return [...LAYOUT, ...rest].map(([name, ids]) => [name, ids.filter(id => TOOLS[id] && !TOOLS[id].hidden)]).filter(([, ids]) => ids.length);
  };
  const badge = tool => tool.offline ? '<i>merge fără internet</i>' : tool.android && !N?.on ? "<i>doar pe Android</i>" : "";
  let current = null, vouchers = [], vouchersAt = 0;

  /* ---------- ținerea minte, doar pe telefon ---------- */
  const store = {
    get: (key, fallback) => { try { return JSON.parse(localStorage.getItem("vibesync-trusa-" + key)) ?? fallback; } catch { return fallback; } },
    set: (key, value) => { try { localStorage.setItem("vibesync-trusa-" + key, JSON.stringify(value)); } catch { toast("Telefonul nu mai are loc să salveze."); } },
  };
  /* Jurnalul serii: la ce concert ai fost și cu ce energie (pentru setlist și Geamănul muzical). */
  function logShow(stage, energy = 0, peak = false) {
    const show = phone.shows().find(item => item.stage === stage && item.status === "live");
    if (!show) return;
    const key = "seara-" + phone.festival, log = store.get(key, []), last = log.at(-1);
    if (last && last.show === show.id && !peak && Date.now() - last.t < 60000) { last.energy = Math.max(last.energy, energy); }
    else log.push({ show: show.id, t: Date.now(), energy, peak });
    store.set(key, log.slice(-600));
  }

  /* ---------- senzori ---------- */
  async function motion(fn) {
    if (N?.on) {
      const stop = N.listen("motion", d => fn({ full: d.f, move: d.m, at: Date.now() }));
      motion.users = (motion.users || 0) + 1;
      await N.ask("motion.start");
      return () => { stop(); if (--motion.users === 0) N.ask("motion.stop").catch(() => {}); };
    }
    if (typeof DeviceMotionEvent === "undefined") throw new Error("Telefonul nu are senzor de mișcare în browser.");
    if (typeof DeviceMotionEvent.requestPermission === "function" && await DeviceMotionEvent.requestPermission() !== "granted") throw new Error("Nu am voie la senzorul de mișcare.");
    const gravity = { x: 0, y: 0, z: 9.81 };
    const handler = event => {
      const total = event.accelerationIncludingGravity, pure = event.acceleration;
      if (!total || total.x === null) return;
      const full = Math.hypot(total.x, total.y, total.z);
      /* Fără accelerația „curată”, gravitația se scoate cu un filtru lent. */
      for (const axis of ["x", "y", "z"]) gravity[axis] += .04 * (total[axis] - gravity[axis]);
      const move = pure && pure.x !== null ? Math.hypot(pure.x, pure.y, pure.z) : Math.hypot(total.x - gravity.x, total.y - gravity.y, total.z - gravity.z);
      fn({ full, move, at: Date.now() });
    };
    window.addEventListener("devicemotion", handler);
    return () => window.removeEventListener("devicemotion", handler);
  }
  /* Încotro e îndreptat telefonul (grade față de nord). */
  async function heading(fn) {
    if (N?.on) {
      const stop = N.listen("heading", data => fn(Number(data.deg) || 0, Number(data.ut) || 0));
      N.ask("heading.start").catch(() => {});
      return () => { stop(); N.ask("heading.stop").catch(() => {}); };
    }
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") await DeviceOrientationEvent.requestPermission().catch(() => {});
    const handler = event => {
      if (typeof event.webkitCompassHeading === "number") return fn(event.webkitCompassHeading);
      if (!event.absolute || event.alpha === null) return;
      fn((360 - event.alpha + (screen.orientation?.angle || 0)) % 360);
    };
    window.addEventListener("deviceorientationabsolute", handler); window.addEventListener("deviceorientation", handler);
    return () => { window.removeEventListener("deviceorientationabsolute", handler); window.removeEventListener("deviceorientation", handler); };
  }
  function gps(fn, fail = () => {}) {
    if (!navigator.geolocation) { fail("Telefonul nu are GPS în browser."); return () => {}; }
    const id = navigator.geolocation.watchPosition(p => fn({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, at: p.timestamp }),
      error => fail(error.code === 1 ? "Nu am voie la locație. Pornește locația pentru VibeSync din setările telefonului." : "GPS-ul nu prinde încă. Ieși sub cerul liber."), { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
    return () => navigator.geolocation.clearWatch(id);
  }
  /* Microfonul, fără filtrele de apel (altfel basul e tăiat). Nimic nu se înregistrează. */
  async function mic(size = 2048) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Browserul nu dă acces la microfon.");
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch { throw new Error("Nu am voie la microfon. Dă-i voie din setările telefonului."); }
    const context = new (window.AudioContext || window.webkitAudioContext)(), analyser = context.createAnalyser();
    analyser.fftSize = size; analyser.smoothingTimeConstant = .5;
    context.createMediaStreamSource(stream).connect(analyser);
    await context.resume().catch(() => {});
    return { analyser, rate: context.sampleRate, size, stop: () => { stream.getTracks().forEach(track => track.stop()); context.close().catch(() => {}); } };
  }
  /* Lanterna: direct în aplicația Android, prin cameră în Chrome pe Android; în rest nu se poate. */
  async function torch() {
    if (N?.on) return { set: on => N.ask("torch", { on }).catch(() => {}), stop: () => N.ask("torch", { on: false }).catch(() => {}) };
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    const track = stream.getVideoTracks()[0];
    if (!track.getCapabilities?.().torch) { track.stop(); throw new Error("Lanterna nu se poate aprinde din acest browser."); }
    let busy = false;
    return { set: on => { if (busy) return; busy = true; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}).finally(() => { busy = false; }); }, stop: () => track.stop() };
  }
  /* strength 0–1: în aplicația Android chiar puterea vibrației; în browser doar durata. */
  function vibrate(ms, strength = 1) {
    if (N?.on) { N.ask("vibrate", { ms, strength }).catch(() => {}); return; }
    try { navigator.vibrate?.(Math.round(ms * (.35 + .65 * strength))); } catch { /* fără vibrație */ }
  }
  async function awake() {
    if (N?.on) { N.ask("awake", { on: true }).catch(() => {}); return () => N.ask("awake", { on: false }).catch(() => {}); }
    let lock = null;
    const take = async () => { try { if (document.visibilityState === "visible") lock = await navigator.wakeLock?.request("screen"); } catch { /* ecranul se poate stinge */ } };
    await take();
    document.addEventListener("visibilitychange", take);
    return () => { document.removeEventListener("visibilitychange", take); lock?.release?.().catch(() => {}); };
  }

  /* ---------- trimitere și cod QR ---------- */
  async function share(title, text, url = "") {
    try {
      if (N?.on) { await N.ask("share", { title, text, url }); return; }
      if (navigator.share) { await navigator.share({ title, text, ...(url ? { url } : {}) }); return; }
      await navigator.clipboard.writeText([text, url].filter(Boolean).join("\n")); toast("Copiat. Lipește-l într-un mesaj.");
    } catch (error) { if (error.name !== "AbortError") toast("Nu s-a putut trimite."); }
  }
  /* Codul QR; un text lung devine mai multe coduri care se schimbă singure. */
  function qr(h, box, text, label) {
    const single = new TextEncoder().encode(text).length <= 190, list = single ? [text] : vsKit.frames(text);
    let index = 0;
    const show = () => { if (!box.isConnected) return; box.innerHTML = `<div class="k-qr">${vsQR.svg(list[index % list.length], { label })}</div>${single ? "" : `<p class="m-meta">Ține telefonul celuilalt pe cod până strânge toate cele ${list.length} bucăți (${index % list.length + 1}/${list.length}).</p>`}`; index++; };
    show();
    if (!single) { const timer = setInterval(show, 450); h.cleanup(() => clearInterval(timer)); }
  }
  /* Citește un cod QR cu camera. Merge unde browserul are BarcodeDetector (Chrome și aplicația Android). */
  async function scan(h, box, done) {
    if (!N?.on && !("BarcodeDetector" in window)) { box.innerHTML = '<p class="m-meta">Browserul ăsta nu citește coduri QR. Folosește camera telefonului sau cere textul prin mesaj.</p>'; return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); }
    catch { box.innerHTML = '<p class="m-meta">Nu am voie la cameră.</p>'; return; }
    box.innerHTML = '<div class="k-scan"><video playsinline muted></video></div><p class="m-meta" role="status">Îndreaptă camera spre cod.</p>';
    const video = box.querySelector("video"), status = box.querySelector("p"), detector = N?.on ? null : new BarcodeDetector({ formats: ["qr_code"] }), add = vsKit.collector();
    /* În aplicația Android, codul îl citește telefonul (ZXing), dintr-un pătrat din mijlocul imaginii. */
    const pad = Object.assign(document.createElement("canvas"), { width: 520, height: 520 });
    const native = async () => {
      const side = Math.min(video.videoWidth, video.videoHeight); if (!side) return [];
      pad.getContext("2d").drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, 520, 520);
      const { text } = await N.ask("qr.read", { jpg: pad.toDataURL("image/jpeg", .8).split(",")[1] });
      return text ? [{ rawValue: text }] : [];
    };
    video.srcObject = stream; await video.play().catch(() => {});
    let on = true;
    const stop = () => { on = false; stream.getTracks().forEach(track => track.stop()); };
    h.cleanup(stop);
    const look = async () => {
      if (!on || !box.isConnected) return stop();
      try {
        for (const code of await (detector ? detector.detect(video) : native())) {
          const part = add(code.rawValue);
          if (part && !part.text) { status.textContent = `${part.got} din ${part.total} bucăți…`; continue; }
          stop(); vibrate(40); return done(part ? part.text : code.rawValue);
        }
      } catch { /* cadrul următor */ }
      setTimeout(look, detector ? 120 : 60);
    };
    look();
  }

  /* ---------- fereastra unei unelte ---------- */
  function close() {
    if (!current) return;
    const { element, stops, back } = current;
    current = null;
    for (const stop of stops.splice(0)) { try { stop(); } catch { /* deja oprit */ } }
    element.remove();
    document.documentElement.classList.remove("k-open");
    back?.focus?.({ preventScroll: true });
    phone.render();
  }
  function open(id, param) {
    const tool = TOOLS[id];
    if (!tool) return;
    close();
    const element = document.createElement("div");
    element.className = "k-tool is-" + id;
    element.style.setProperty("--tone", tool.tone);
    element.setAttribute("role", "dialog"); element.setAttribute("aria-modal", "true"); element.setAttribute("aria-label", tool.title);
    /* Sus, cardul uneltei (iconița, ce face, „fără semnal”), ca în listă; dedesubt ecranul ei. Modul 3% rămâne negru. */
    const hero = id === "baterie" ? "" : `<div class="k-hero"><span class="k-item-icon">${ico(tool.icon, 22)}</span><div><b>${esc(tool.title)}</b><small>${esc(tool.text)}</small></div>${badge(tool)}</div>`;
    element.innerHTML = `<header class="k-head"><button type="button" class="k-back" data-k="close" aria-label="Înapoi">${ico("back", 20)}</button><b>${esc(tool.title)}</b><span class="k-head-icon">${ico(tool.icon, 18)}</span></header><div class="k-scroll">${hero}<div class="k-body"></div></div>`;
    const entry = { element, stops: [], actions: { close }, back: document.activeElement };
    current = entry;
    phone.root.append(element);
    document.documentElement.classList.add("k-open");
    const body = element.querySelector(".k-body");
    const h = {
      phone, esc, ico, toast, store, body, element, motion, heading, gps, mic, torch, vibrate, awake, share, logShow, close,
      native: N, mesh: window.vsMesh, open,
      draw: html => { if (current === entry) body.innerHTML = html; },
      act: actions => Object.assign(entry.actions, actions),
      cleanup: fn => { if (current === entry) entry.stops.push(fn); else fn(); },
      alive: () => current === entry,
      $: selector => body.querySelector(selector),
      qr: (box, text, label) => qr(h, box, text, label), scan: (box, done) => scan(h, box, done),
      user: () => window.vsAuth?.user || null,
      login: why => { close(); window.vsNeedAccount ? window.vsNeedAccount(why, () => open(id, param)) : toast("Intră în cont."); },
      /* Cere ceva serverului; greșelile ajung pe ecran, nu în consolă. */
      api: async (path, init) => {
        if (navigator.onLine === false) throw new Error("Nu ai internet acum.");
        const response = await vsApi(path, init), data = await response.json();
        if (!response.ok) throw new Error(data.error || "Nu a mers. Încearcă din nou.");
        return data;
      },
    };
    element.addEventListener("click", async event => {
      const button = event.target.closest("[data-k]");
      event.stopPropagation();
      if (!button || button.disabled) return;
      const action = entry.actions[button.dataset.k];
      if (!action) return;
      try { await action(button); } catch (error) { if (current === entry) toast(error.message || "Nu a mers."); }
    });
    element.addEventListener("submit", async event => {
      event.preventDefault(); event.stopPropagation();
      const action = entry.actions[event.target.dataset.kForm];
      const send = event.target.querySelector("[type=submit]");
      if (!action || send?.disabled) return;
      if (send) send.disabled = true;
      try { await action(Object.fromEntries(new FormData(event.target)), event.target); } catch (error) { if (current === entry) toast(error.message || "Nu a mers."); }
      finally { if (send?.isConnected) send.disabled = false; }
    });
    element.addEventListener("keydown", event => { if (event.key === "Escape") { event.stopPropagation(); close(); } });
    element.querySelector(".k-back").focus({ preventScroll: true });
    Promise.resolve(tool.open(h, param)).catch(error => h.draw(`<p class="m-meta">${esc(error.message || "Nu a mers.")}</p>`));
  }

  /* ---------- pagina Trusa ---------- */
  async function loadVouchers() {
    if (Date.now() - vouchersAt < 30000 || typeof vsApi !== "function") return;
    vouchersAt = Date.now();
    try { const r = await vsApi("/api/vouchers"); if (r.ok) { vouchers = await r.json(); announce(); if (phone.showing()) phone.render(); } } catch { /* fără oferte */ }
  }
  /* Oferta apare celor care sunt în zona aglomerată de unde trimite organizatorul. */
  const near = v => { const here = phone.spots[phone.here()], from = phone.spots[v.from]; return Boolean(here && from) && vsKit.span(here, from) < 14; };
  const offers = () => vouchers.filter(v => near(v) && v.until > Date.now());
  /* O ofertă nouă pentru zona ta: o dată, cu notificare. */
  function announce() {
    const seen = new Set(store.get("oferte-vazute", [])), fresh = offers().filter(v => !seen.has(v.id));
    if (!fresh.length) return;
    store.set("oferte-vazute", [...seen, ...fresh.map(v => v.id)].slice(-60));
    const body = `${fresh[0].title}. E liber acum la ${fresh[0].toName}.`;
    toast(body); window.vsPush?.notify?.({ title: "Happy Hour lângă tine", body, tag: "oferta-" + fresh[0].id, link: "/frontend/mobile.html#trusa=oferte" });
  }
  const offerCard = v => `<button type="button" class="m-card is-invite k-offer" data-act="k-open" data-id="oferta" data-param="${esc(v.id)}">
      <span class="m-label">Happy Hour pentru tine</span><span class="m-big">${esc(v.title)}</span>
      <span class="m-meta">E liber la ${esc(v.toName)} · până la ${new Date(v.until).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}</span></button>`;
  function view() {
    loadVouchers();
    return `<div class="m-intro"><p class="m-eyebrow">${esc(typeof PAGE_EYEBROW === "string" ? PAGE_EYEBROW : "Costinești")}</p><h1 class="m-title">Trusa de <span>festival</span></h1>
        <p class="m-lead">Unelte care merg pe telefonul tău. Cele marcate „merge fără internet” funcționează și când nu ai semnal.</p></div>
      ${offers().map(offerCard).join("")}
      ${layout().map(([name, ids]) => `<section class="k-group"><h2 class="m-label">${name} <span>${ids.length}</span></h2><div class="k-list">${ids.map(id => [id, TOOLS[id]]).map(([id, tool]) => `
        <button type="button" class="k-item" style="--tone:${tool.tone}" data-act="k-open" data-id="${id}">
          <span class="k-item-icon">${ico(tool.icon, 20)}</span><span><b>${esc(tool.title)}</b><small>${esc(tool.text)}</small></span>${badge(tool)}
        </button>`).join("")}</div></section>`).join("")}`;
  }

  window.addEventListener("vs-live", event => { if (event.detail?.name === "vouchers") { vouchersAt = 0; loadVouchers(); } });
  /* SOS-ul confirmat de un telefon din rețea. */
  window.addEventListener("vs-mesh-ack", event => phone.sosRelayed?.(event.detail.requestId));
  window.addEventListener("vs-mesh-chat", event => { if (!current?.element.classList.contains("is-retea")) toast(`${event.detail.n}: ${event.detail.t}`); });

  /* Linkurile primite: #nisip=<mesaj>, #nota=<cheltuieli>, #trusa=<unealtă>. */
  function hash() {
    const match = /^#(nisip|nota|trusa)=([\w-]{2,12000})$/.exec(location.hash);
    if (!match) return false;
    history.replaceState(null, "", location.pathname + location.search);
    if (match[1] !== "trusa") open(match[1], match[2]);
    else if (TOOLS[match[2]]) open(match[2]); else phone.showKit();
    return true;
  }
  const api = {
    view, open, close, hash, store, logShow,
    tile: () => `${Object.values(TOOLS).filter(tool => !tool.hidden).length} unelte: busolă, show de lumini, nota comună`,
    click: (act, target) => { if (act === "k-open") open(target.dataset.id, target.dataset.param); },
    onHere: spot => { logShow(spot); announce(); },
    voucher: id => vouchers.find(v => v.id === id),
    /* Cheamă rețeaua dintre telefoane când serverul nu răspunde. */
    async relaySos(payload) {
      const mesh = window.vsMesh;
      if (!mesh?.on) return null;
      if (!payload.location) payload.location = await mesh.estimatePlace(payload.requestId) || undefined;
      return await mesh.relaySos(payload) ? { location: payload.location } : null;
    },
  };
  window.vsAuth?.ready?.then(() => setTimeout(loadVouchers, 4000));
  /* Butonul „înapoi” al telefonului (aplicația Android): unealta, apoi panoul, apoi harta. */
  window.vsAndroidBack = () => { if (current) { close(); return true; } return phone.back(); };
  for (const tool of Object.values(TOOLS)) tool.background?.(api, phone, { motion, vibrate, store, open });
  return api;
};
