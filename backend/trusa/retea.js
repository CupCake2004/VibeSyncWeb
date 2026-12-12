"use strict";

/* Rețeaua fără semnal (doar în aplicația Android): telefoanele VibeSync din jur se leagă direct, prin Bluetooth și Wi-Fi,
   iar un mesaj sare din telefon în telefon (android/…/MeshService.kt). Aici e partea din pagină:
     - mesajele și locurile gășcii, criptate cu codul gășcii (telefoanele prin care trec nu le pot citi);
     - SOS-ul fără internet: pleacă prin rețea, iar primul telefon cu semnal îl duce la server, cu același număr de
       cerere (requestId), deci nu se numără de două ori; confirmarea vine înapoi pe același drum;
     - locul celui care cere ajutor, calculat din telefoanele din jur, când GPS-ul lui nu merge.
   window.vsMesh: { on, state, start, stop, chat, sharePlace, relaySos, sendBill, nearby, estimatePlace }
   La fiecare schimbare pagina primește evenimentul "vs-mesh". */
window.vsMesh = (() => {
  const N = window.vsNative, K = vsKit;
  const state = { on: false, peers: 0, messages: [], friends: {}, near: {}, carried: 0, error: "", beacon: "" };
  const emit = () => window.dispatchEvent(new CustomEvent("vs-mesh"));
  const squad = () => { try { return window.vsSquad?.current?.() || null; } catch { return null; } };
  const myName = () => (window.vsAuth?.user?.name || "Cineva").split(" ")[0].slice(0, 30);
  const smooth = new Map(), answers = new Map(), waitingSos = new Map(), delivered = new Set();
  let lastFix = null;

  async function start() {
    if (!N.on) throw new Error("Rețeaua fără semnal merge doar în aplicația Android.");
    const reply = await N.ask("mesh.start", { name: myName() }, 120000);
    Object.assign(state, { on: true, error: "", beacon: reply.beacon || state.beacon });
    emit();
  }
  async function stop() {
    state.on = false; state.peers = 0; state.near = {};
    emit();
    if (N.on) await N.ask("mesh.stop").catch(() => {});
  }
  const send = (kind, data) => state.on ? N.ask("mesh.send", { k: kind, d: data }) : Promise.reject(new Error("Pornește întâi rețeaua."));
  async function sealed(kind, value) {
    const code = squad()?.code;
    if (!code) throw new Error("Intră într-o gașcă: mesajele se criptează cu codul ei.");
    return send(kind, { r: await K.roomTag(code), b: await K.seal(code, value) });
  }

  /* ---------- gașca ---------- */
  async function chat(text) {
    const message = { t: String(text).trim().slice(0, 200), n: myName(), at: Date.now(), s: "" };
    if (!message.t) return;
    await sealed("chat", message);
    state.messages = [...state.messages, { ...message, mine: true }].slice(-60);
    emit();
  }
  const fix = (maxAge = 60000, timeout = 8000) => new Promise(resolve => {
    if (lastFix && Date.now() - lastFix.at < maxAge) return resolve(lastFix);
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(p => { lastFix = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, at: p.timestamp }; resolve(lastFix); },
      () => resolve(null), { enableHighAccuracy: true, timeout, maximumAge: maxAge });
  });
  async function sharePlace() {
    const place = await fix(15000, 12000);
    if (!place) throw new Error("GPS-ul nu a răspuns. Ieși puțin de sub acoperiș și mai încearcă.");
    await sealed("pos", { n: myName(), u: window.vsAuth?.user?.uid || myName(), b: state.beacon, lat: place.lat, lon: place.lon, a: Math.round(place.accuracy), at: Date.now() });
  }
  const sendBill = entries => sealed("bill", entries);

  /* ---------- SOS prin alte telefoane ---------- */
  const SOS_FIELDS = { type: /^(aid|lost|security)$/, spot: /^[a-zA-Z]{2,20}$/, festival: /^(beach_please|nibiru)$/, requestId: /^[a-f0-9]{32}$/, cancelHash: /^[a-f0-9]{64}$/, festivalTime: /^\d\d:\d\d$/ };
  function cleanSos(d) {
    if (!d || !Object.entries(SOS_FIELDS).every(([key, rule]) => typeof d[key] === "string" && rule.test(d[key]))) return null;
    const p = d.location, place = p && [p.lat, p.lon, p.accuracy, p.capturedAt].every(Number.isFinite) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && p.accuracy > 0
      ? { lat: p.lat, lon: p.lon, accuracy: Math.min(p.accuracy, 100000), capturedAt: p.capturedAt } : undefined;
    return { ...Object.fromEntries(Object.keys(SOS_FIELDS).map(key => [key, d[key]])), spotName: String(d.spotName || "").slice(0, 80), discreet: d.discreet === true, method: place ? "gps" : "map", location: place };
  }
  /* Telefonul cu internet duce cererea altcuiva la server. Nu arată nimic pe ecran: cererea e a celui care a trimis-o. */
  async function deliver(request) {
    const id = request.requestId;
    if (delivered.has(id) || navigator.onLine === false) return;
    delivered.add(id);
    try {
      const response = await vsApi("/api/sos", { method: "POST", body: JSON.stringify(request) });
      if (!response.ok) throw new Error(String(response.status));
      const incident = await response.json();
      waitingSos.delete(id);
      state.carried++; emit();
      await send("ack", { q: id, i: String(incident.id || ""), r: String(incident.reportId || "") });
    } catch { delivered.delete(id); }
  }
  async function relaySos(payload) {
    if (!state.on) return false;
    const request = cleanSos(payload);
    if (!request) return false;
    await send("sos", request);
    return true;
  }
  /* Ancorele fixe (stâlpi de sunet, baruri) cu locul cunoscut: { id (Bluetooth) sau bssid (Wi-Fi), lat, lon }, din
     backend/comun/vibesync-settings.js (bleAnchors). Wi-Fi-ul cu măsurarea timpului (RTT) dă distanțe de ~1 m. */
  const anchors = () => Array.isArray(window.VIBESYNC_SETTINGS?.bleAnchors) ? window.VIBESYNC_SETTINGS.bleAnchors.filter(a => [a.lat, a.lon].every(Number.isFinite)) : [];
  async function anchorRound() {
    const fixed = anchors(), out = [];
    for (const a of fixed) { const heardNow = a.id && state.near[a.id]; if (heardNow && Date.now() - heardNow.at < 10000) out.push({ lat: a.lat, lon: a.lon, accuracy: 1, distance: heardNow.distance }); }
    if (fixed.some(a => a.bssid)) {
      const { list = [] } = await N.ask("rtt", {}, 4000).catch(() => ({}));
      for (const r of list) { const a = fixed.find(item => item.bssid === r.bssid); if (a && r.m > 0) out.push({ lat: a.lat, lon: a.lon, accuracy: .5, distance: r.m }); }
    }
    return out;
  }
  /* Locul din vecini: trei rânduri de întrebări către telefoanele din jur (unde sunt și cât de tare aud semnalul tău), apoi
     trilaterație ponderată și filtrul Kalman extins (K.locate). */
  async function estimatePlace(requestId) {
    if (!state.on || !state.beacon) return null;
    const rounds = [];
    for (let i = 0; i < 3; i++) {
      answers.set(requestId, []);
      await send("where", { q: requestId, b: state.beacon, n: i }).catch(() => {});
      const [fixed] = await Promise.all([anchorRound(), new Promise(resolve => setTimeout(resolve, 2200))]);
      rounds.push([...fixed, ...(answers.get(requestId) || [])]);
    }
    answers.delete(requestId);
    const place = K.locate(rounds.filter(round => round.length));
    return place && { lat: place.lat, lon: place.lon, accuracy: Math.max(1, Math.round(place.accuracy)), capturedAt: Date.now() };
  }

  /* ---------- ce vine din rețea ---------- */
  async function receive({ k, d }) {
    if (!d || typeof d !== "object") return;
    if (k === "chat" || k === "pos" || k === "bill") {
      const code = squad()?.code;
      if (!code || d.r !== await K.roomTag(code)) return;
      const value = await K.unseal(code, d.b || {});
      if (!value) return;
      if (k === "chat" && typeof value.t === "string") {
        state.messages = [...state.messages, { t: value.t.slice(0, 200), n: String(value.n || "").slice(0, 30), at: Number(value.at) || Date.now() }].slice(-60);
        window.dispatchEvent(new CustomEvent("vs-mesh-chat", { detail: state.messages.at(-1) }));
      }
      if (k === "pos" && [value.lat, value.lon].every(Number.isFinite)) state.friends[String(value.u).slice(0, 60)] = { name: String(value.n || "Prieten").slice(0, 30),
        beacon: String(value.b || ""), lat: value.lat, lon: value.lon, accuracy: Number(value.a) || 30, at: Math.min(Number(value.at) || 0, Date.now()) };
      if (k === "bill" && Array.isArray(value)) window.dispatchEvent(new CustomEvent("vs-mesh-bill", { detail: value }));
      return emit();
    }
    if (k === "sos") {
      const request = cleanSos(d);
      if (!request || delivered.has(request.requestId)) return;
      waitingSos.set(request.requestId, { request, at: Date.now() });
      /* Câteva telefoane cu semnal pot primi deodată aceeași cerere: pleacă pe rând, iar cine vede confirmarea se oprește. */
      setTimeout(() => waitingSos.has(request.requestId) && deliver(request), Math.random() * 2500);
    } else if (k === "ack" && SOS_FIELDS.requestId.test(d.q || "")) {
      waitingSos.delete(d.q); delivered.add(d.q);
      window.dispatchEvent(new CustomEvent("vs-mesh-ack", { detail: { requestId: d.q } }));
    } else if (k === "where" && typeof d.b === "string" && state.near[d.b]) {
      const place = await fix(60000, 3000);
      if (place) send("here", { q: d.q, lat: place.lat, lon: place.lon, a: Math.round(place.accuracy), m: +state.near[d.b].distance.toFixed(1) }).catch(() => {});
    } else if (k === "here" && answers.has(d.q) && [d.lat, d.lon, d.m].every(Number.isFinite)) {
      answers.get(d.q).push({ lat: d.lat, lon: d.lon, accuracy: Number(d.a) || 15, distance: Math.max(.3, d.m) });
    }
  }
  N.listen("packet", packet => receive(packet).catch(error => console.warn("VibeSync rețea:", error.message)));
  N.listen("mesh", info => { Object.assign(state, { on: Boolean(info.on), peers: Number(info.peers) || 0, error: info.error || "", beacon: info.beacon || state.beacon }); emit(); });
  N.listen("near", ({ id, rssi }) => {
    if (!/^[a-f0-9]{16}$/.test(id || "") || !Number.isFinite(rssi)) return;
    if (!smooth.has(id)) smooth.set(id, K.smoother());
    const level = smooth.get(id)(rssi);
    state.near[id] = { rssi: level, distance: K.rssiDistance(level), at: Date.now() };
    emit();
    heard(id);
  });
  /* Telefoanele din jur, cele auzite în ultimele 20 de secunde. */
  const nearby = () => Object.entries(state.near).filter(([, v]) => Date.now() - v.at < 20000).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.distance - b.distance);

  /* Pierdute și găsite: dacă aud un telefon declarat pierdut, scriu unde l-am auzit (îl vede doar proprietarul). */
  let lostCodes = new Set(), lostAt = 0;
  const reported = new Map();
  const unsent = [];
  const tell = async item => { const r = await vsApi(`/api/beacons/${item.id}/seen`, { method: "POST", body: item.place }); if (!r.ok && r.status === 503) throw new Error("offline"); };
  async function heard(id) {
    if (!window.vsAuth?.user || typeof vsApi !== "function") return;
    if (navigator.onLine !== false && Date.now() - lostAt > 5 * 60e3) {
      lostAt = Date.now();
      try { const r = await vsApi("/api/beacons/lost"); if (r.ok) lostCodes = new Set(await r.json()); } catch { /* altă dată */ }
    }
    if (!lostCodes.has(id) || id === state.beacon || Date.now() - (reported.get(id) || 0) < 2 * 60e3) return;
    reported.set(id, Date.now());
    const place = await fix(30000, 8000);
    if (!place) return;
    const item = { id, place: { lat: place.lat, lon: place.lon, accuracy: place.accuracy } };
    /* Fără semnal, locul se ține minte și pleacă la prima conexiune. */
    if (navigator.onLine === false) return void (unsent.length < 50 && unsent.push(item));
    tell(item).catch(() => unsent.push(item));
  }
  window.addEventListener("online", () => { for (const item of unsent.splice(0)) tell(item).catch(() => {}); });
  const retry = () => { for (const [id, item] of waitingSos) { if (Date.now() - item.at > 15 * 60e3) waitingSos.delete(id); else deliver(item.request); } };
  window.addEventListener("online", retry);
  setInterval(retry, 20000);
  if (N.on) N.ask("mesh.state").then(info => { Object.assign(state, { on: Boolean(info.on), peers: info.peers || 0, beacon: info.beacon || "" }); emit(); }).catch(() => {});

  return { get on() { return state.on; }, available: N.on, state, start, stop, chat, sharePlace, sendBill, relaySos, estimatePlace, nearby, squad };
})();
