"use strict";

/* Secțiunile paginii Organizator care erau înainte în alte pagini (harta SOS separată și panoul vechi):
     SOS       incidentele pe macheta festivalului: trimiți echipa, ceri pauză pe scenă, vezi pozițiile GPS, sunet la alertă
     Moment    pornești Momentul VibeSync și trimiți concertul-surpriză
     Public    implicarea pe momente și pe scene, raportul pentru fiecare artist
     Cozile și Happy Hour (în Aglomerație), Harta vie (în pagină)
   organizator-hub.js îl pornește cu vsOrgSections(ctx) și îi dă datele, desenarea și mesajele lui. */
window.vsOrgSections = ctx => {
  const { M, esc, ico, toast, data, ui, head, ago, ms, logAction, render, zoneName } = ctx;
  const { spots, aid, nearestAid, image } = festivalSpots;
  const TYPES = { aid: "prim ajutor", lost: "pierdut de grup", security: "securitate" };
  const STATUS = { nou: ["Nou", "is-red"], "echipa-trimisa": ["Echipă trimisă", "is-gold"], rezolvat: ["Rezolvat", "is-ok"], anulat: ["Anulat", "is-muted"] };
  const active = item => item.status === "nou" || item.status === "echipa-trimisa";
  const people = n => `${n} ${n === 1 ? "persoană" : "persoane"}`;
  const more = { filter: true, sound: false, pick: "", gps: new Map(), counts: null, fresh: new Set(), error: "", moment: null, offset: 0, surprise: null, sending: false,
    queues: [], vouchers: [], claims: {}, wait: null, report: "", loaded: {} };
  const post = async (path, body = {}) => {
    const response = await vsApi(path, { method: "POST", body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Nu s-a salvat. Verifică internetul și încearcă din nou.");
    return result;
  };
  const get = async (path, options = {}) => { try { const response = await vsApi(path, { cache: "no-store", ...options }); return response.ok ? await response.json() : null; } catch { return null; } };

  /* ============================ SOS ============================ */
  let audio = null;
  function beep() {
    if (!more.sound) return;
    try {
      audio ||= new AudioContext();
      for (const [delay, tone] of [[0, 880], [.22, 660], [.44, 880]]) {
        const osc = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + delay;
        osc.frequency.value = tone;
        gain.gain.setValueAtTime(.0001, at); gain.gain.exponentialRampToValueAtTime(.25, at + .02); gain.gain.exponentialRampToValueAtTime(.0001, at + .18);
        osc.connect(gain).connect(audio.destination); osc.start(at); osc.stop(at + .2);
      }
    } catch { /* fără sunet */ }
  }
  /* Chemată după fiecare citire a incidentelor: cine e nou se evidențiază și sună, în orice secțiune ai fi. */
  function sosArrived() {
    const before = more.counts, now = new Map(data.sos.map(item => [item.id, item.count]));
    more.fresh = new Set(before ? data.sos.filter(item => active(item) && item.count > (before.get(item.id) || 0)).map(item => item.id) : []);
    const first = data.sos.find(item => more.fresh.has(item.id) && !before.has(item.id));
    if (first) more.pick = first.id;
    more.counts = now;
    if (more.fresh.size) beep();
  }
  function gpsList(item) {
    if (!more.gps.has(item.id)) return "";
    const list = more.gps.get(item.id);
    if (!list) return '<p class="muted">Pozițiile GPS nu s-au putut citi.</p>';
    if (!list.length) return '<p class="muted">Nimeni de aici nu și-a trimis poziția GPS.</p>';
    return `<ul class="gps">${list.map(g => `<li><a href="https://www.google.com/maps?q=${Number(g.lat)},${Number(g.lng ?? g.lon)}" target="_blank" rel="noopener">Deschide pe hartă</a> · ${ago(g.capturedAt)}${Number.isFinite(g.accuracy) ? ` · ± ${Math.round(g.accuracy)} m` : ""}</li>`).join("")}</ul>`;
  }
  function sosCard(item) {
    const [label, tone] = STATUS[item.status] || STATUS.nou, spot = spots[item.spot], helper = spot ? spots[nearestAid(item.spot)]?.name : "";
    const mix = Object.entries(item.counts || {}).filter(([, n]) => n).map(([kind, n]) => `${n} ${TYPES[kind]}`).join(" · ");
    return `<article class="report sos-item is-${item.status === "nou" ? "new" : active(item) ? "sent" : "done"}${more.pick === item.id ? " is-picked" : ""}${more.fresh.has(item.id) ? " is-fresh" : ""}" data-key="sos-${esc(item.id)}">
      <div class="report-top"><b>${esc(item.spotName)}</b><span class="pill ${tone}">${label}</span>${item.count >= 5 && active(item) ? '<span class="pill is-red">Major</span>' : ""}${item.stagePause ? '<span class="pill is-gold">Pauză pe scenă</span>' : ""}${item.discreet ? '<span class="pill is-blue">Discret</span>' : ""}<time>${ago(ms(item.lastReportAt))}</time></div>
      <p><b>${people(item.count)}</b> · ${esc(mix || item.typeLabel)}${item.forOther ? ` · ${item.forOther} pentru altcineva` : ""}</p>
      ${helper ? `<p class="muted">Cel mai apropiat prim ajutor: ${esc(helper)}</p>` : ""}${gpsList(item)}
      ${active(item) ? `<div class="row">
        ${item.status === "nou" ? `<button type="button" class="btn is-small is-primary" data-org="sos" data-id="${esc(item.id)}" data-status="echipa-trimisa">Trimite echipa</button>`
          : `<button type="button" class="btn is-small is-primary" data-org="sos" data-id="${esc(item.id)}" data-status="rezolvat">Rezolvat</button>`}
        ${spot?.kind === "stage" ? `<button type="button" class="btn is-small" data-org="pause" data-id="${esc(item.id)}" data-on="${item.stagePause ? 0 : 1}">${item.stagePause ? "Reia concertul" : "Pauză pe scenă"}</button>` : ""}
        <button type="button" class="btn is-small" data-org="gps" data-id="${esc(item.id)}">Poziția GPS</button>
        ${item.status === "nou" ? `<button type="button" class="btn is-small is-ghost" data-org="sos" data-id="${esc(item.id)}" data-status="rezolvat">Închide fără echipă</button>` : ""}</div>` : ""}
    </article>`;
  }
  function viewSos() {
    const open = data.sos.filter(active), waiting = open.filter(item => item.status === "nou"), list = (more.filter ? open : data.sos).slice().sort((a, b) => Number(active(b)) - Number(active(a)) || b.count - a.count);
    return `${head("SOS", "Harta SOS", "", `<div class="row"><button type="button" class="btn${more.sound ? " is-primary" : ""}" data-org="sound" aria-pressed="${more.sound}">${ico("bell")}${more.sound ? "Sunet pornit" : "Pornește sunetul"}</button>
        <button type="button" class="btn" data-org="filter" aria-pressed="${!more.filter}">${more.filter ? "Arată și rezolvate" : "Doar active"}</button></div>`)}
      ${more.error ? `<p class="card is-red" role="alert">${esc(more.error)}</p>` : ""}
      <section class="grid sos-stats">
        <div class="tile ${waiting.length ? "is-red" : "is-ok"}"><small>Așteaptă echipa</small><b>${data.loaded.sos ? waiting.length : "…"}</b></div>
        <div class="tile ${open.length - waiting.length ? "is-gold" : ""}"><small>Echipă pe drum</small><b>${open.length - waiting.length}</b></div>
        <div class="tile"><small>Oameni care cer ajutor</small><b>${open.reduce((sum, item) => sum + item.count, 0)}</b></div>
        <div class="tile"><small>Rezolvate</small><b>${data.sos.filter(item => item.status === "rezolvat").length}</b></div>
      </section>
      <section class="sos-grid">
        <div class="card"><div class="sos-map"><img src="${esc(image)}" alt="Macheta festivalului, văzută de sus" width="1920" height="1086">
          ${aid.map(id => `<span class="sos-aid" style="--x:${spots[id].x};--y:${spots[id].y}" title="${esc(spots[id].name)}">+</span>`).join("")}
          ${open.map(item => spots[item.spot] ? `<button type="button" class="sos-pin${item.status === "nou" ? "" : " is-sent"}${more.pick === item.id ? " is-picked" : ""}" data-key="pin-${esc(item.id)}" style="--x:${spots[item.spot].x};--y:${spots[item.spot].y};--size:${Math.min(46, 24 + (item.count - 1) * 3)}px" data-org="pick" data-id="${esc(item.id)}" aria-label="${esc(item.spotName)}: ${people(item.count)}"><i>${item.count}</i><span>${esc(item.spotName)}</span></button>` : "").join("")}</div>
          <p class="sos-legend"><span><i class="is-red"></i>Așteaptă echipa</span><span><i class="is-gold"></i>Echipă trimisă</span><span><i class="is-aid"></i>Prim ajutor</span></p></div>
        <div class="list">${list.length ? list.map(sosCard).join("") : `<div class="card"><h3>${ico("check")} ${data.loaded.sos ? "Nimeni nu cere ajutor acum" : "Se încarcă…"}</h3><p class="sub">Când cineva apasă SOS pe telefon, apare aici și pe hartă în câteva secunde.</p></div>`}</div>
      </section>`;
  }
  async function showGps(id) {
    try {
      await vsApi.lib.start();
      const { collection, query, where, getDocs } = vsApi.lib.fb.store;
      const snap = await getDocs(query(collection(vsApi.lib.fb.db, "sosLocations"), where("incidentId", "==", id)));
      more.gps.set(id, snap.docs.map(item => item.data()).filter(g => Number.isFinite(g.capturedAt)).sort((a, b) => b.capturedAt - a.capturedAt).slice(0, 8));
    } catch { more.gps.set(id, null); }
    render();
  }

  /* ============================ Momentul și surpriza ============================ */
  const left = () => more.moment?.active ? Math.max(0, Math.round((Date.parse(more.moment.deadline) - Date.now() - more.offset) / 1000)) : 0;
  const minutesLeft = () => `${Math.floor(left() / 60)}:${String(left() % 60).padStart(2, "0")}`;
  async function loadMoment() {
    const value = await get("/api/moment");
    if (value) { more.moment = value.moment; more.offset = Date.parse(value.serverNow) - Date.now() || 0; }
    more.loaded.moment = true;
  }
  async function loadSurprise() { const value = await get("/api/surprise"); if (value) more.surprise = value.surprise; }
  function viewMoment() {
    const moment = more.moment, running = left() > 0, taken = moment ? data.posts.filter(item => item.momentId === moment.id).length : 0, show = more.surprise, preset = M.surprise;
    const phone = new URL("mobile.html#moment", location.href).href;
    return `${head("Moment", "Momentul și surpriza")}
      <section class="grid is-2">
        <div class="card"><h3>${ico("bolt")} Momentul VibeSync</h3>
          <p>${running ? `<b>În desfășurare · <span data-org-left>${minutesLeft()}</span></b> · ${taken} ${taken === 1 ? "poză" : "poze"} până acum` : moment ? `Ultimul: ${new Date(moment.startedAt).toLocaleString("ro-RO", { weekday: "long", hour: "2-digit", minute: "2-digit" })} · ${taken} ${taken === 1 ? "poză" : "poze"}` : more.loaded.moment ? "Niciun moment până acum." : "Se încarcă…"}</p>
          <p class="sub">Toate telefoanele primesc alerta în aceeași secundă, iar oamenii au 2 minute să posteze. Pornește și singur, o dată pe oră.</p>
          <div class="row"><button type="button" class="btn is-primary" data-org="moment" ${running || more.sending ? "disabled" : ""}>${ico("bolt")}${running ? "Momentul e pornit" : "Pornește momentul acum"}</button></div></div>
        <div class="card org-qr"><div><h3>${ico("camera")} Camera, pe telefon</h3><p class="sub">Scanează codul și postezi direct la moment. Bun de pus pe ecranele de lângă scene.</p></div>${typeof vsQR === "undefined" ? "" : vsQR.svg(phone, { label: "Cod QR: deschide camera VibeSync pe telefon" })}</div>
      </section>
      <section class="card"><h3>${ico("sparkle")} Concertul-surpriză</h3>
        ${show ? `<div class="active-alert" style="--c:var(--accent)"><span>🎤</span><div><b>${esc(show.artist)}</b><span class="sub">${esc(M.stages[show.stage]?.name || "")} · ${esc(show.start)}–${esc(show.end)}</span><span class="muted">Trimis ${ago(ms(show.sentAt))}. Se vede în programul tuturor.</span></div><button type="button" class="btn" data-org="surprise-stop" data-id="${esc(show.id)}">Retrage</button></div>` : ""}
        <form class="org-form" id="org-surprise" novalidate>
          <label>Artist<input name="artist" maxlength="60" value="${esc(show ? "" : preset.artist)}" required></label>
          <label>Scena<select name="stage">${Object.entries(M.stages).map(([id, stage]) => `<option value="${id}"${id === preset.stage ? " selected" : ""}>${esc(stage.name)}</option>`).join("")}</select></label>
          <label>Începe<input name="start" type="time" value="${preset.start}" required></label><label>Se termină<input name="end" type="time" value="${preset.end}" required></label>
          <label>Gen<input name="genre" maxlength="40" value="${esc(preset.genre)}"></label><label>Mesaj (opțional)<input name="note" maxlength="200"></label>
          <button type="submit" class="btn is-primary">${ico("send")}${show ? "Înlocuiește surpriza" : "Trimite tuturor"}</button></form>
      </section>`;
  }

  /* ============================ Publicul: momente, scene, rapoarte ============================ */
  const festivalPosts = () => data.posts.filter(item => vsPeriods.shows(item, vsMoments.hourOf(item).date, M.festival));
  const number = value => Number(value || 0).toLocaleString("ro-RO");
  function reports() {
    const posts = festivalPosts();
    return M.showsWith({}).filter(show => !show.cancelled && show.id !== "surprise")
      .map(show => vsImpact.artistReport(show, posts, { crowd: data.occupancy[M.audienceZone(show.stage)]?.crowd || 0, day: M.today })).sort((a, b) => b.saves - a.saves);
  }
  const reportText = item => vsImpact.reportText(item, { stageName: M.stages[item.stage]?.name || "", festival: ctx.FEST_NAME, dayLabel: M.dayName() });
  function impactCards() {
    const posts = festivalPosts(), moments = vsImpact.byMoment(posts).slice(0, 6), stages = vsImpact.byStage(posts, [...Object.keys(M.stages), "other"]).filter(row => row.posts), top = Math.max(1, ...stages.map(row => row.posts));
    return `<section class="grid is-2">
        <div class="card"><h3>${ico("bolt")} Ultimele momente</h3>${moments.length ? moments.map(row => `<div class="line"><span>${esc(vsMoments.day(row.at, { weekday: "short", day: "numeric", month: "short" }))}, ${esc(vsMoments.time(row.at))}</span><b>${number(row.posts)} ${row.posts === 1 ? "poză" : "poze"}</b><span class="muted">${row.onTime}% la timp</span></div>`).join("") : '<p class="sub">Nimeni n-a postat încă la un moment.</p>'}</div>
        <div class="card"><h3>${ico("pin")} Pozele pe scene</h3>${stages.length ? stages.map(row => `<div class="line"><span>${esc(M.stages[row.stage]?.name || "Alt loc")}</span><span class="bar"><i style="--p:${Math.round(row.posts * 100 / top)}%;--c:var(--accent)"></i></span><b>${number(row.posts)}</b></div>`).join("") : '<p class="sub">Nicio poză încă.</p>'}</div>
      </section>
      <section class="card"><h3>${ico("music")} Raportul pentru artist</h3>
        <div class="table-wrap"><table><thead><tr><th>Artist</th><th>Salvat de</th><th>Zona lui, acum</th><th>Poze</th><th>Interacțiuni</th><th></th></tr></thead>
          <tbody>${reports().map(item => `<tr><td><b>${esc(item.name)}</b><br><small class="muted">${esc(M.stages[item.stage]?.name || "")} · ${item.start}–${item.end}</small></td><td>${number(item.saves)}</td><td>${item.crowd}%</td><td>${number(item.posts)}</td><td>${number(item.interactions)}</td>
            <td><button type="button" class="btn is-small" data-org="report" data-id="${esc(item.id)}" aria-expanded="${more.report === item.id}">${more.report === item.id ? "Închide" : "Raport"}</button></td></tr>
            ${more.report === item.id ? `<tr><td colspan="6"><div class="org-report"><pre>${esc(reportText(item))}</pre><button type="button" class="btn is-small is-primary" data-org="copy-report" data-id="${esc(item.id)}">${ico("check", 14)}Copiază</button></div></td></tr>` : ""}`).join("")}</tbody></table></div>
        <p class="muted">Numărul de salvări e demonstrativ; pozele și interacțiunile sunt reale.</p></section>`;
  }

  /* ============================ Cozile și Happy Hour (în Aglomerație) ============================ */
  async function loadQueues() { const value = await get("/api/queues", { body: { demand: "normal" } }); if (value) more.queues = value.places || []; more.loaded.queues = true; }
  async function loadVouchers() {
    more.vouchers = (await get("/api/vouchers")) || [];
    for (const item of more.vouchers) { try { more.claims[item.id] = (await post(`/api/vouchers/${item.id}/count`)).count; } catch { /* rămâne fără număr */ } }
  }
  function proposal() {
    const places = more.queues.filter(place => place.kind === "bar" || place.kind === "food");
    for (const busy of places.filter(place => place.minutes > 12).sort((a, b) => b.minutes - a.minutes)) {
      const free = vsQueues.nearest(places.filter(place => place.id !== busy.id && place.minutes <= 6 && place.kind === busy.kind), busy, "")[0];
      if (free && busy.minutes - free.total >= 4) return { busy, free };
    }
    return null;
  }
  const zoneNear = place => Object.keys(spots).sort((a, b) => vsKit.span(spots[a], place) - vsKit.span(spots[b], place))[0] || "main";
  function crowdCards() {
    const list = [...more.queues].sort((a, b) => b.minutes - a.minutes), tip = proposal(), sos = data.sos.some(active);
    const forecast = typeof vsIntelligence === "undefined" ? null : vsIntelligence.simulate({ festival: M.festival, stages: M.stages, spots, shows: M.showsWith({}), clock: M.clock,
      zones: Object.fromEntries(Object.entries(M.zones).map(([id, zone]) => [id, { ...zone, crowd: data.occupancy[id]?.crowd ?? zone.crowd }])) });
    return `<section class="grid is-2">
        <div class="card" id="org-queues"><h3>${ico("clock")} Cozile</h3>
          ${list.length ? list.map(place => { const level = vsQueues.level(place.minutes); return `<div class="line"><span>${esc(place.name)}<br><small class="muted">${esc(vsQueues.sourceText(place))}</small></span><span class="pill" style="color:${level.color}">${esc(level.label)}</span><label class="mini"><input type="number" min="0" max="120" value="${place.minutes}" data-org-queue="${esc(place.id)}" aria-label="Coada la ${esc(place.name)}, în minute"> min</label></div>`; }).join("") : `<p class="sub">${more.loaded.queues ? "Cozile nu s-au putut citi." : "Se încarcă…"}</p>`}
          <p class="muted">Schimbă minutele și ajung pe telefoane. Valoarea ta ține 20 de minute.</p></div>
        <div class="list">
          ${forecast ? `<div class="card"><h3>${ico("trend")} Peste 15 minute</h3>${Object.entries(forecast.zones).sort((a, b) => b[1].forecast - a[1].forecast).slice(0, 5).map(([id, zone]) => `<div class="line"><span>${esc(zoneName(id))}</span><span class="muted">acum ${zone.now}%</span><b>${zone.forecast}%</b></div>`).join("")}<p class="muted">Estimare din program și din ocuparea de acum.</p></div>` : ""}
          <div class="card"><h3>${ico("ticket")} Happy Hour</h3>
            ${more.vouchers.map(item => `<div class="line"><span><b>${esc(item.title)}</b><br><small class="muted">cod ${esc(item.code)} · luată de ${more.claims[item.id] ?? "…"}</small></span><button type="button" class="btn is-small" data-org="voucher-stop" data-id="${esc(item.id)}">Oprește</button></div>`).join("")}
            ${sos ? '<p class="sub">Propunerile sunt oprite cât e un SOS activ.</p>' : tip ? `<p>La <b>${esc(tip.busy.name)}</b> se stă ${tip.busy.minutes} min, iar la <b>${esc(tip.free.name)}</b> doar ${tip.free.minutes} min.</p>
              <form class="org-form" id="org-happy"><label>Reducere<select name="percent">${[10, 15, 20, 25, 30].map(n => `<option value="${n}"${n === 20 ? " selected" : ""}>${n}%</option>`).join("")}</select></label><label>Ține<select name="minutes">${[15, 30, 45, 60].map(n => `<option value="${n}"${n === 30 ? " selected" : ""}>${n} minute</option>`).join("")}</select></label><button type="submit" class="btn is-primary">${ico("send")}Trimite oferta</button></form>`
              : '<p class="sub">Când la un bar se stă peste 12 minute și altul e liber, apare aici o ofertă de trimis.</p>'}</div>
          <div class="card"><h3>${ico("users")} Calculează o coadă</h3>
            <form class="org-form" id="org-little"><label>Locul<select name="place">${list.map(place => `<option value="${esc(place.id)}">${esc(place.name)}</option>`).join("")}</select></label><label>Oameni la rând<input name="people" type="number" min="0" max="2000" required></label><label>Serviți pe minut<input name="rate" type="number" min="0.5" max="200" step="0.5" required></label><button type="submit" class="btn">Calculează și trimite</button></form>
            ${more.wait === null ? "" : `<p role="status">Se așteaptă circa <b>${more.wait} min</b>. Valoarea a ajuns pe telefoane.</p>`}</div>
        </div></section>`;
  }
  const viewLive = () => `${head("Harta vie", "Mulțimea, pe machetă", "", `<a class="btn" href="harta-vie.html" target="_blank" rel="noopener">${ico("expand")}Pe alt ecran</a>`)}
    <iframe class="org-live" src="harta-vie.html?incadrat=1" title="Harta vie 3D" allow="fullscreen; microphone"></iframe>`;

  /* ============================ acțiuni ============================ */
  const guard = async (work, done) => { try { await work(); if (done) toast(done); } catch (error) { toast(error.message); } };
  document.addEventListener("click", async event => {
    const button = event.target.closest("[data-org]");
    if (!button) return;
    const { org, id, status, on } = button.dataset;
    if (org === "pick") { more.pick = id; render(); document.querySelector(`[data-key="sos-${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    if (org === "filter") { more.filter = !more.filter; return render(); }
    if (org === "sound") { more.sound = !more.sound; if (more.sound) { beep(); window.vsPush?.enable(); } return render(); }
    if (org === "gps") return showGps(id);
    if (org === "report") { more.report = more.report === id ? "" : id; return render(); }
    if (org === "copy-report") { const item = reports().find(entry => entry.id === id); return guard(() => navigator.clipboard.writeText(reportText(item)), "Raportul e copiat."); }
    button.disabled = true;
    if (org === "sos" || org === "pause") {
      try { await post(`/api/sos/${encodeURIComponent(id)}/${org === "sos" ? "status" : "pause"}`, org === "sos" ? { status } : { pause: on === "1" }); more.error = ""; logAction(org === "pause" ? "Pauză pe scenă: " + (on === "1" ? "cerută" : "oprită") : "SOS: " + STATUS[status][0].toLowerCase()); }
      catch (error) { more.error = error.message; }
      await ctx.loadSos();
    }
    if (org === "moment") { more.sending = true; await guard(async () => { await post("/api/moment"); logAction("Momentul VibeSync pornit"); }, "Momentul a pornit. Telefoanele primesc alerta."); more.sending = false; await loadMoment(); }
    if (org === "surprise-stop") { await guard(async () => { await post(`/api/surprise/${encodeURIComponent(id)}/retract`); logAction("Concert-surpriză retras"); }, "Surpriza a fost retrasă."); await loadSurprise(); }
    if (org === "voucher-stop") { await guard(() => post(`/api/vouchers/${encodeURIComponent(id)}/retract`), "Oferta a fost oprită."); await loadVouchers(); }
    button.disabled = false;
    render();
  });
  document.addEventListener("submit", async event => {
    const form = event.target;
    if (!["org-surprise", "org-happy", "org-little"].includes(form.id)) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form)), button = form.querySelector("[type=submit]");
    button.disabled = true;
    if (form.id === "org-surprise") { await guard(async () => { await post("/api/surprise", values); logAction("Concert-surpriză: " + values.artist); }, "Surpriza a plecat la toți participanții."); await loadSurprise(); }
    if (form.id === "org-happy") {
      const tip = proposal();
      if (tip) await guard(async () => { await post("/api/vouchers", { from: zoneNear(tip.busy), to: tip.free.id, toName: tip.free.name, ...values }); logAction(`Happy Hour: -${values.percent}% la ${tip.free.name}`); }, "Oferta a plecat.");
      await loadVouchers();
    }
    if (form.id === "org-little") {
      const wait = vsKit.littleWait(Number(values.people), Number(values.rate));
      if (wait === null) toast("Scrie câți oameni sunt la rând și câți sunt serviți pe minut.");
      else await guard(async () => { more.queues = (await post(`/api/queues/${encodeURIComponent(values.place)}`, { minutes: Math.min(120, Math.round(wait)), demand: "normal" })).places || more.queues; more.wait = Math.round(wait); });
    }
    button.disabled = false;
    document.activeElement?.blur?.();
    render();
  });
  document.addEventListener("change", async event => {
    const id = event.target.dataset?.orgQueue;
    if (!id) return;
    const minutes = Math.max(0, Math.min(120, Math.round(Number(event.target.value) || 0)));
    await guard(async () => { more.queues = (await post(`/api/queues/${encodeURIComponent(id)}`, { minutes, demand: "normal" })).places || more.queues; }, "Coada a ajuns pe telefoane.");
    event.target.blur(); render();
  });
  setInterval(() => {
    const box = document.querySelector("[data-org-left]");
    if (!box) return;
    if (left()) box.textContent = minutesLeft(); else { more.moment.active = false; render(); }
  }, 1000);
  addEventListener("vs-live", async event => {
    const name = event.detail?.name;
    if (name === "moments") await loadMoment(); else if (name === "surprises") await loadSurprise(); else if (name === "vouchers") await loadVouchers(); else if (["queues", "queueReports"].includes(name)) await loadQueues(); else return;
    ctx.refresh({ moments: "moment", surprises: "moment" }[name] || "queues");
  });
  async function start() { await Promise.all([loadMoment(), loadSurprise(), loadQueues(), loadVouchers()]); ctx.refresh("moment"); ctx.refresh("queues"); }

  return { viewSos, viewMoment, viewLive, impactCards, crowdCards, sosArrived, start };
};
