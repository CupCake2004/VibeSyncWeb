"use strict";

/* Pagina organizatorului: citește incidentele SOS din Firebase (api.js) la 2 secunde.
   Apăsările din același loc vin adunate într-un incident, cu numărul de persoane;
   cu cât au raportat mai mulți, cu atât incidentul e mai sus și punctul de pe hartă mai mare.
   Butoanele trimit echipa, cer pauză pe scenă și închid incidentul; telefoanele văd schimbarea. */
(() => {
  const {spots, aid, nearestAid, image} = festivalSpots;
  const $map = document.getElementById("map");
  $map.querySelector("img")?.setAttribute("src", image); /* macheta festivalului ales */
  const $alerts = document.getElementById("alerts");
  const $stats = document.getElementById("stats");
  const $connection = document.getElementById("connection");
  const $filter = document.getElementById("filter");
  const $sound = document.getElementById("sound");
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const statusLabels = {nou:"Nou", "echipa-trimisa":"Echipă trimisă", rezolvat:"Rezolvat", anulat:"Anulat"};
  const typeLabels = {aid:"prim ajutor", lost:"pierdut de grup", security:"securitate"};
  const active = item => item.status === "nou" || item.status === "echipa-trimisa";
  const MAJOR = 5; /* de la 5 persoane, incidentul e marcat „major” */

  let incidents = [];
  let selected = "";
  let onlyActive = true;
  let soundOn = false;
  let audio = null;
  const lastCount = new Map();
  const fresh = new Set();
  let firstLoad = true;
  const gpsCache = new Map();
  window.vsAuth?.onChange(() => { gpsCache.clear(); render(); });
  async function showGps(id) {
    const uid = window.vsAuth?.user?.uid;
    try {
      await vsApi.lib.start();
      const { collection, query, where, getDocs } = vsApi.lib.fb.store;
      const snap = await getDocs(query(collection(vsApi.lib.fb.db,"sosLocations"),where("incidentId","==",id)));
      if (!uid || window.vsAuth?.user?.uid !== uid || window.vsAuth?.user?.role !== "organizer") return;
      if (snap.metadata.fromCache) throw new Error("Date neconfirmate.");
      gpsCache.set(id, snap.docs.map(d=>d.data()).filter(g=>Number.isFinite(g.capturedAt) && Number.isFinite(new Date(g.capturedAt).getTime())).sort((a,b)=>b.capturedAt-a.capturedAt).slice(0,8));
    } catch { gpsCache.set(id, null); }
    render();
  }

  $map.insertAdjacentHTML("beforeend", aid.map(id => `<span class="aid" style="--x:${spots[id].x};--y:${spots[id].y}" title="${esc(spots[id].name)}">+</span>`).join(""));
  const $pins = document.createElement("div");
  $map.append($pins);

  const ago = iso => {
    const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (seconds < 60) return `acum ${seconds} s`;
    if (seconds < 3600) return `acum ${Math.round(seconds / 60)} min`;
    return new Date(iso).toLocaleTimeString("ro-RO", {hour:"2-digit", minute:"2-digit"});
  };
  const people = n => `${n} ${n === 1 ? "persoană" : "persoane"}`;

  function render() {
    const waiting = incidents.filter(item => item.status === "nou");
    const sent = incidents.filter(item => item.status === "echipa-trimisa");
    const reporting = incidents.filter(active).reduce((sum, item) => sum + item.count, 0);
    $stats.innerHTML = `
      <div class="stat is-red"><b>${waiting.length}</b><span>Așteaptă echipa</span></div>
      <div class="stat is-gold"><b>${sent.length}</b><span>Echipă pe drum</span></div>
      <div class="stat"><b>${reporting}</b><span>Persoane care au raportat</span></div>
      <div class="stat"><b>${incidents.filter(item => item.status === "rezolvat").length}</b><span>Rezolvate</span></div>`;
    document.title = (waiting.length ? `(${waiting.length}) SOS · ` : "") + "VibeSync · Organizator";

    $pins.innerHTML = incidents.filter(active).map(item => {
      const spot = spots[item.spot];
      if (!spot) return "";
      const size = Math.min(46, 22 + (item.count - 1) * 3);
      return `<button type="button" class="pin ${item.status === "echipa-trimisa" ? "is-sent" : ""} ${selected === item.id ? "is-selected" : ""}" style="--x:${spot.x};--y:${spot.y};--size:${size}px" data-select="${item.id}" aria-label="${people(item.count)} cer ${esc(item.typeLabel)} la ${esc(item.spotName)}"><i>${item.count > 1 ? item.count : ""}</i><span>${esc(item.spotName)}</span></button>`;
    }).join("");

    const list = onlyActive ? incidents.filter(active) : incidents;
    $alerts.innerHTML = list.length ? list.map(item => {
      const helper = spots[item.spot] ? spots[nearestAid(item.spot)].name : "";
      const isStage = spots[item.spot]?.kind === "stage";
      const css = item.status === "nou" ? "is-new" : item.status === "echipa-trimisa" ? "is-sent" : "is-closed";
      const mix = Object.entries(item.counts || {}).filter(([, n]) => n).map(([kind, n]) => `${n} ${typeLabels[kind]}`).join(" · ");
      return `
        <article class="alert ${css} ${fresh.has(item.id) ? "is-fresh" : ""} ${selected === item.id ? "is-selected" : ""}" data-select="${item.id}">
          <div class="row">
            <span class="kind">${esc(item.spotName)}</span>
            <span class="status ${item.status}">${statusLabels[item.status] || esc(item.status)}</span>
          </div>
          <div class="count-line">
            <b class="count">${people(item.count)}</b>
            ${item.count >= MAJOR && active(item) ? '<span class="major">Incident major</span>' : ""}
            ${item.stagePause ? '<span class="paused">Pauză pe scenă</span>' : ""}
            ${item.discreet ? `<span class="paused is-discreet" title="Apropiați-vă fără să atrageți atenția">Discret${item.discreet > 1 ? " · " + item.discreet : ""}</span>` : ""}
          </div>
          <div class="place">${esc(mix || item.typeLabel)}${item.forOther ? ` · ${item.forOther} pentru altcineva` : ""}${helper ? ` · cel mai aproape: ${esc(helper)}` : ""}</div>
          <div class="muted">Prima apăsare ${ago(item.createdAt)} · ultima ${ago(item.lastReportAt)}${item.festivalTime ? ` · ora festivalului ${esc(item.festivalTime)}` : ""}</div>
          ${active(item) ? `<button type="button" class="btn is-ghost" data-gps="${esc(item.id)}">Verifică pozițiile GPS autorizate</button>${gpsCache.has(item.id) ? (gpsCache.get(item.id) === null ? '<div class="muted">Pozițiile GPS nu pot fi verificate acum.</div>' : gpsCache.get(item.id).length ? gpsCache.get(item.id).map(g=>`<div class="muted">GPS: ${Number(g.lat).toFixed(5)}, ${Number(g.lon).toFixed(5)} · ±${Math.round(g.accuracy)} m · ${esc(ago(new Date(g.capturedAt).toISOString()))}</div>`).join("") : '<div class="muted">Nicio poziție GPS atașată.</div>') : ""}` : ""}
          ${active(item) ? `<div class="actions">
            ${item.status === "nou" ? `<button type="button" class="btn" data-status="echipa-trimisa" data-id="${item.id}">Trimite echipa</button>` : `<button type="button" class="btn" data-status="rezolvat" data-id="${item.id}">Marchează rezolvat</button>`}
            ${isStage ? `<button type="button" class="btn ${item.stagePause ? "is-ghost" : "is-gold"}" data-pause="${item.stagePause ? "0" : "1"}" data-id="${item.id}">${item.stagePause ? "Reia concertul" : "Cere pauză pe scenă"}</button>` : ""}
            ${item.status === "nou" ? `<button type="button" class="btn is-ghost" data-status="rezolvat" data-id="${item.id}">Închide fără echipă</button>` : ""}
          </div>` : ""}
        </article>`;
    }).join("") : `<div class="empty">${onlyActive ? "Niciun incident activ. Când cineva apasă SOS pe telefon, apare aici în câteva secunde. Apăsările din același loc se adună într-un singur incident." : "Încă nu a fost trimisă nicio alertă."}</div>`;
  }

  function beep() {
    if (!soundOn) return;
    try {
      audio = audio || new AudioContext();
      for (const [delay, frequency] of [[0, 880], [.22, 660], [.44, 880]]) {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001, audio.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(.25, audio.currentTime + delay + .02);
        gain.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + delay + .18);
        oscillator.connect(gain).connect(audio.destination);
        oscillator.start(audio.currentTime + delay);
        oscillator.stop(audio.currentTime + delay + .2);
      }
    } catch { /* fără sunet */ }
  }

  async function load() {
    try {
      const response = await vsApi("/api/sos", {cache:"no-store"});
      if (!response.ok) throw new Error(String(response.status));
      const selectedFestival = localStorage.getItem("vibesync-festival") === "nibiru" ? "nibiru" : "beach_please";
      const next = (await response.json()).filter(item => !item.festival || item.festival === selectedFestival);
      let alarm = false;
      fresh.clear();
      for (const item of next) {
        const before = lastCount.get(item.id) ?? 0;
        /* Incident nou sau oameni noi care raportează în același loc: sunet și evidențiere. */
        if (!firstLoad && active(item) && item.count > before) {
          fresh.add(item.id);
          alarm = true;
          if (before === 0) selected = item.id;
        }
        lastCount.set(item.id, item.count);
      }
      incidents = next;
      firstLoad = false;
      $connection.className = "live";
      $connection.textContent = "SOS LIVE";
      document.getElementById("server-help")?.remove();
      searched = false;
      render();
      if (alarm) beep();
    } catch {
      $connection.className = "live is-off";
      $connection.textContent = "FĂRĂ LEGĂTURĂ CU FIREBASE";
      findServer();
    }
  }

  /* Fără legătură cu Firebase: spune de ce, pe înțeles. */
  let searched = false;
  function findServer() {
    if (searched) return;
    searched = true;
    showHelp(location.protocol === "file:"
      ? "Ai deschis fișierul direct. Deschide site-ul prin adresa lui (de exemplu din VS Code cu F5), ca să se poată lega de Firebase."
      : "Nu există legătură cu Firebase. Verifică internetul și firebase-config.js.");
  }
  function showHelp(html, id = "server-help") {
    let box = document.getElementById(id);
    if (!box) {
      box = document.createElement("p");
      box.id = id;
      box.className = "server-help";
      document.querySelector("header").after(box);
    }
    box.innerHTML = html;
  }

  async function send(id, action, body) {
    try {
      const response = await vsApi(`/api/sos/${encodeURIComponent(id)}/${action}`, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)});
      if (!response.ok) {
        const {error} = await response.json().catch(() => ({}));
        throw Object.assign(new Error(error || ""), {status: response.status});
      }
    } catch (error) {
      $connection.className = "live is-off";
      $connection.textContent = "NU S-A SALVAT";
      /* Motivul, pe înțeles: fără cont Firebase (401) sau fără rol de organizator (403) nu ajută „încearcă din nou”. */
      showHelp(esc(error.status === 401 ? "Schimbarea nu s-a salvat: contul nu mai e conectat la Firebase. Ieși din cont și intră din nou cu contul de organizator."
        : error.message || "Schimbarea nu s-a salvat. Verifică internetul și încearcă din nou."), "save-help");
      return;
    }
    document.getElementById("save-help")?.remove();
    load();
  }

  document.addEventListener("click", event => {
    const gps = event.target.closest("[data-gps]");
    if (gps) return showGps(gps.dataset.gps);
    const status = event.target.closest("[data-status]");
    if (status) return send(status.dataset.id, "status", {status:status.dataset.status});
    const pause = event.target.closest("[data-pause]");
    if (pause) return send(pause.dataset.id, "pause", {pause:pause.dataset.pause === "1"});
    const pick = event.target.closest("[data-select]");
    if (pick) { selected = pick.dataset.select; render(); document.querySelector(`.alert[data-select="${selected}"]`)?.scrollIntoView({block:"nearest", behavior:"smooth"}); }
  });
  $filter.addEventListener("click", () => { onlyActive = !onlyActive; $filter.setAttribute("aria-pressed", String(onlyActive)); render(); });
  $sound.addEventListener("click", () => {
    soundOn = !soundOn;
    $sound.setAttribute("aria-pressed", String(soundOn));
    $sound.textContent = soundOn ? "Sunet pornit" : "Sunet la alertă nouă";
    if (soundOn) beep();
    /* Alertele SOS ca notificări push, și cu pagina închisă (contul de organizator e abonat la subiectul „organizers”). */
    if (soundOn) window.vsPush?.enable();
  });

  load();
  setInterval(load, 2000);
  setInterval(render, 15000); /* „acum x min” rămâne corect și fără alerte noi */
})();
