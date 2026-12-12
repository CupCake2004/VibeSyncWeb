"use strict";

/* Panoul organizatorului: tot ce are nevoie echipa, pe o singură pagină, în ordinea în care se folosește.
   1. Aglomerație  2. SOS  3. Program și schimbări  4. Intrări  5. Bilete și mesaje.
   Fiecare bloc duce la unealta completă (harta live, programul, panoul SOS, biletele, mesajele). */
let orgSos = { loaded:false, list:[] };
let orgMoment = { loaded:false, moment:null, offset:0, posts:0 };

async function loadOrgMoment() {
  try {
    const [response, posts] = await Promise.all([vsApi("/api/moment", { cache:"no-store" }), vsApi("/api/memories", { cache:"no-store" })]);
    const data = await response.json();
    const list = posts.ok ? await posts.json() : [];
    orgMoment = { loaded:true, moment:data.moment, offset:new Date(data.serverNow).getTime()-Date.now(),
      posts: data.moment ? list.filter(post => post.momentId===data.moment.id).length : 0 };
  } catch { orgMoment = { loaded:true, moment:null, offset:0, posts:0, offline:true }; }
  if (state.role==="organizer" && state.page==="dashboard") renderOrgDashboard();
}

function momentBox() {
  const moment = orgMoment.moment;
  const left = moment?.active ? Math.max(0, Math.round((new Date(moment.deadline).getTime()-Date.now()-orgMoment.offset)/1000)) : 0;
  const when = moment ? new Date(moment.startedAt).toLocaleString("ro-RO", { weekday:"short", hour:"2-digit", minute:"2-digit" }) : "";
  return `<section class="od-box" id="od-moment">
      <div class="od-box-head"><h3>Momentul VibeSync</h3>
        <div class="od-buttons"><button type="button" class="primary-button" data-action="od-moment-start" ${moment?.active ? "disabled" : ""}>${moment?.active ? "Momentul e în desfășurare" : "Pornește momentul acum"}</button>
          <button type="button" class="secondary-button" data-nav="impact">Vezi impactul</button></div></div>
      <p class="od-empty"><span>${!orgMoment.loaded ? "Se încarcă…" : orgMoment.offline ? "Nu există legătură cu Firebase."
        : moment?.active ? `În desfășurare · mai sunt ${Math.floor(left/60)}:${String(left%60).padStart(2,"0")} · ${orgMoment.posts} poze până acum`
        : moment ? `Ultimul moment: ${when}${moment.source==="auto" ? " (automat)" : " (pornit de organizator)"} · ${orgMoment.posts} poze`
        : "Încă nu a avut loc niciun moment."}</span> Toți participanții cu aplicația deschisă primesc alerta și au 2 minute să posteze. Pornește și singur, o dată pe oră, la un minut surpriză.</p>
    </section>`;
}

/* Concertul-surpriză: organizatorul îl trimite de aici (api.js → Firestore). Toți participanții îl primesc ca notificare
   și îl văd în program. Unul singur e activ; „Retrage” îl scoate din program. */
const orgSurprise = { sending:false, error:"" };
function surpriseBox() {
  const current = typeof liveSurprise==="function" ? liveSurprise() : null;
  const preset = festivalModel.surprise;
  const genres = festivalModel.genres || [];
  return `<section class="od-box od-surprise" id="od-surprise" tabindex="-1">
      <div class="od-box-head"><h3>${icon("sparkle",17)} Concert-surpriză</h3>
        ${current ? `<button type="button" class="secondary-button" data-action="od-surprise-retract" data-value="${current.id}">Retrage concertul</button>` : ""}</div>
      ${current ? `<div class="od-surprise-now"><span class="od-live-dot" aria-hidden="true"></span><div><b>${esc(current.artist)}</b>
          <span>${stages[current.stage].name} · ${current.start}–${current.end}${current.genre ? " · "+esc(current.genre) : ""}</span>
          <small>Trimis participanților${current.sentAt ? " la "+new Date(current.sentAt).toLocaleTimeString("ro-RO",{hour:"2-digit",minute:"2-digit"}) : ""} · apare în program și ca notificare</small></div></div>`
        : `<p class="od-empty">Niciun concert-surpriză activ. Participanții văd: „Nu este niciun concert-surpriză disponibil momentan.”</p>`}
      <form id="od-surprise-form" class="od-form">
        <label>Artist<input name="artist" required maxlength="60" value="${esc(current ? "" : preset.artist)}" placeholder="Numele artistului"></label>
        <label>Scena<select name="stage">${Object.entries(stages).map(([id, stage]) => `<option value="${id}"${id===preset.stage ? " selected" : ""}>${stage.name}</option>`).join("")}</select></label>
        <label>Începe<input name="start" type="time" required value="${preset.start}"></label>
        <label>Se termină<input name="end" type="time" required value="${preset.end}"></label>
        <label>Gen<input name="genre" list="od-genres" maxlength="40" value="${esc(preset.genre)}"><datalist id="od-genres">${genres.map(genre => `<option value="${esc(genre)}">`).join("")}</datalist></label>
        <label class="od-wide">Mesaj pentru participanți (opțional)<input name="note" maxlength="200" placeholder="ex. Intrare liberă, vino din timp în fața scenei."></label>
        <p class="od-error" role="alert"${orgSurprise.error ? "" : " hidden"}>${esc(orgSurprise.error)}</p>
        <button type="submit" class="primary-button"${orgSurprise.sending ? " disabled" : ""}>${icon("send",15)}${current ? "Înlocuiește și trimite" : "Trimite participanților"}</button>
      </form>
    </section>`;
}

/* Cozile live (backend/cozi): toate locurile cu coadă, cu valoarea de acum și de unde vine. Organizatorul pune minutele
   (țin 20 de minute); altfel contează rapoartele participanților, apoi estimarea. */
let orgQueues = { loaded:false, places:[] };
async function loadOrgQueues() {
  if (typeof vsQueues==="undefined") return;
  try {
    const response = await vsApi("/api/queues", { body:{ demand:state.demand } });
    orgQueues = { loaded:true, places: response.ok ? (await response.json()).places : [] };
  } catch { orgQueues = { loaded:true, places:[], offline:true }; }
  if (state.role==="organizer" && state.page==="dashboard") renderOrgDashboard();
}
function queuesBox() {
  if (typeof vsQueues==="undefined") return "";
  const places = [...orgQueues.places].sort((a, b) => b.minutes-a.minutes);
  const long = places.filter(place => place.minutes>12);
  return `<section class="od-box" id="od-queues" tabindex="-1">
      <div class="od-box-head"><h3>${icon("clock",17)} Cozi live</h3><span class="od-empty">${long.length ? long.length+" "+(long.length===1 ? "coadă mare" : "cozi mari")+": "+long.slice(0, 3).map(place => esc(place.name)).join(", ") : "Nicio coadă peste 12 minute"}</span></div>
      ${!orgQueues.loaded ? '<p class="od-empty">Se încarcă…</p>' : `<table class="od-table"><thead><tr><th>Loc</th><th>Coadă</th><th>Nivel</th><th>Sursa</th><th>Pune acum</th></tr></thead>
        <tbody>${places.map(place => { const level = vsQueues.level(place.minutes); return `<tr><th scope="row">${esc(place.name)}</th>
          <td class="od-num">${place.minutes} min</td><td><span class="od-queue-level" style="--c:${level.color}">${level.label}</span></td>
          <td class="od-queue-src">${esc(vsQueues.sourceText(place))}</td>
          <td class="od-act"><label class="od-occ"><input type="number" min="0" max="120" step="1" value="${place.minutes}" data-queue="${place.id}" aria-label="Coada la ${esc(place.name)}, în minute"> min</label></td></tr>`; }).join("")}</tbody></table>`}
      <p class="od-empty">Participanții văd cozile pe telefon (Mai multe → Cozi acum și filtrul „Cozi” de pe hartă) și pot spune cât au stat. Valoarea pusă de aici ține 20 de minute. Numărătoarele de la baruri și toalete pot trimite direct, prin funcția occupancySensor.</p>
    </section>`;
}

async function loadOrgSos() {
  try {
    const response = await vsApi("/api/sos", { cache:"no-store" });
    if(!response.ok)throw new Error("SOS indisponibil");
    orgSos = { loaded:true, list:(await response.json()).filter(item=>!item.festival||item.festival===festivalModel.festival),offline:false };
  } catch {
    orgSos = { ...orgSos, loaded:true, offline:true };
  }
  if (state.role==="organizer" && state.page==="dashboard") renderOrgDashboard();
}

function intelligenceBox(venue,shows,activeSos){
  const model=typeof forecastSnapshot==="function"?forecastSnapshot(venue,shows):null;if(!model)return "";
  const rec=model.recommendation, suspended=orgSos.offline||!orgSos.loaded||activeSos.length>0;
  const rows=Object.entries(model.zones).sort((a,b)=>b[1].forecast-a[1].forecast);
  return `<section class="od-box" id="od-intelligence"><div class="od-box-head"><h3>Festival Intelligence</h3><span class="od-empty">Crowd Vibe Score ${model.score}/100 · peste 15 minute ${model.factors.soon}/100</span></div>
    <table class="od-table"><thead><tr><th>Zonă</th><th>Vibe</th><th>Acum</th><th>Peste 15 min</th><th>Oameni/m²</th><th>Risc</th><th>Coadă (Little)</th></tr></thead><tbody>${rows.map(([id,z])=>`<tr><th scope="row">${esc(venue[id].name)}</th><td class="od-num">${z.vibe}</td><td>${z.now}%</td><td>${z.forecast}%</td><td>${perSquare(z.densitySoon)}</td><td><span class="od-level" style="--c:${RISK_LABEL[z.riskSoon][1]}">${RISK_LABEL[z.riskSoon][0]}</span></td><td>${z.queueEstimate??"—"} min</td></tr>`).join("")}</tbody></table>
    ${suspended?'<p class="od-empty">Propunerile de redistribuire sunt suspendate: există un incident SOS activ sau conexiunea SOS nu este confirmată.</p>':rec?`<p class="od-empty"><b>Propunere simulată:</b> ${esc(venue[rec.from].name)} → ${esc(venue[rec.to].name)} · diferență ${rec.difference} p.p. · lot virtual limitat la ${rec.quota} persoane. Organizatorul trebuie să verifice situația reală; nimic nu se publică automat.</p>`:'<p class="od-empty">Modelul nu identifică o alternativă suficient de liberă.</p>'}
    <p class="od-empty">Prognoza, densitatea și cozile vin din ${model.agents} de oameni virtuali, pornind de la ocuparea de acum. Riscul: galben de la 2 oameni/m², roșu de la 4,5.</p></section>`;
}
function sosLabBox(){
  if(typeof vsSosLab==="undefined")return "";const r=vsSosLab.demo();if(!r.ok)return "";
  return `<details class="od-box"><summary><b>Laborator SOS · multilaterare 3D</b></summary><p class="od-empty">Simulare matematică cu ${r.anchors} repere virtuale și distanțe sintetice. Nu folosește senzori sau incidente reale.</p>
    <table class="od-table"><tbody><tr><th scope="row">Poziție estimată (x, y, z)</th><td>${r.position.x.toFixed(2)}, ${r.position.y.toFixed(2)}, ${r.position.z.toFixed(2)} m</td></tr><tr><th scope="row">Reziduu RMS al modelului</th><td>${r.residual.toFixed(3)} m</td></tr><tr><th scope="row">Eroare față de ținta virtuală</th><td>${r.error.toFixed(3)} m</td></tr></tbody></table><p class="od-empty">Valorile de mai sus sunt numai pentru laborator; nu reprezintă o precizie validată în festival.</p></details>`;
}

function renderOrgDashboard() {
  if (!orgSos.loaded) loadOrgSos();
  if (!orgMoment.loaded) loadOrgMoment();
  if (!orgQueues.loaded) loadOrgQueues();
  const venue = conditions();
  const zoneIds = Object.keys(zones);
  const sorted = [...zoneIds].sort((a, b) => venue[b].crowd-venue[a].crowd);
  const busy = sorted.filter(id => venue[id].crowd>75);
  const shows = allShows();
  const changes = latestChanges();
  const live = shows.filter(show => show.status==="live");
  const upcoming = shows.filter(show => !show.cancelled && minutes(show.start)>minutes(clock)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 5);
  const activeSos = orgSos.list.filter(item => item.status==="nou" || item.status==="echipa-trimisa");
  const newSos = activeSos.filter(item => item.status==="nou");
  const sold = ORG_TIERS.reduce((sum, tier) => sum+tier.sold, 0);
  const openMessages = ORG_MESSAGES.filter(message => !orgState.resolved.has(message.id));
  const urgent = openMessages.filter(message => message.priority==="urgent").length;
  const crowdRow = id => {
    const value = venue[id].crowd, level = crowdLevel(value);
    return `<tr><th scope="row">${zones[id].name}</th>
      <td><span class="od-bar" aria-hidden="true"><i style="width:${value}%;background:${level.color}"></i></span></td>
      <td class="od-num">${value}%</td><td><span class="od-level" style="--c:${level.color}">${level.label}</span></td>
      <td>${zones[id].entry}</td>
      <td class="od-act"><label class="od-occ" title="Valoarea live pe care o văd participanții"><input type="number" min="0" max="100" step="1" value="${value}" data-occ="${id}" aria-label="Ocupare ${zones[id].name}">%</label></td></tr>`;
  };

  nodes["standalone-content"].innerHTML = `<div class="od">
    <header class="od-head">
      <div><h2>Acum</h2><p>${festivalModel.dayName(festivalModel.today, true)} · ora ${clock}</p></div>
      <label class="select-label od-demand">Flux public (simulare)<select id="demand">${[["light","Redus"],["normal","Obișnuit"],["peak","De vârf"]].map(([id, label]) => `<option value="${id}" ${state.demand===id ? "selected" : ""}>${label}</option>`).join("")}</select></label>
    </header>

    <section class="od-kpis" aria-label="Pe scurt">
      <button type="button" class="od-kpi${busy.length ? " is-warn" : ""}" data-action="od-jump" data-value="od-crowd"><small>Zone aglomerate</small><b>${busy.length}</b><span>${busy.length ? busy.map(id => zones[id].name).join(", ") : "Nicio zonă peste 75%"}</span></button>
      <button type="button" class="od-kpi${newSos.length ? " is-alert" : ""}" data-action="od-jump" data-value="od-sos"><small>Alerte SOS active</small><b>${orgSos.offline?"—":orgSos.loaded?activeSos.length:"…"}</b><span>${orgSos.offline?"Conexiune SOS neconfirmată":newSos.length?newSos.length+" nepreluate":orgSos.loaded?"Toate preluate":"Se încarcă…"}</span></button>
      <button type="button" class="od-kpi" data-action="od-jump" data-value="od-program"><small>Pe scene acum</small><b>${live.length}</b><span>${changes.length} ${changes.length===1 ? "modificare publicată" : "modificări publicate"}</span></button>
      <button type="button" class="od-kpi" data-nav="tickets"><small>Bilete vândute</small><b>${orgNumber(sold)}</b><span>${openMessages.length} mesaje deschise${urgent ? " · "+urgent+" urgente" : ""}</span></button>
    </section>

    <section class="od-box" id="od-crowd" tabindex="-1">
      <div class="od-box-head"><h3>Aglomerație pe zone</h3><div class="od-buttons"><a class="secondary-button" href="harta-vie.html">Harta vie 3D</a><button type="button" class="secondary-button" data-action="od-crowd-map">Vezi harta aglomerației</button></div></div>
      <table class="od-table"><thead><tr><th>Zonă</th><th>Ocupare</th><th></th><th>Nivel</th><th>Intrare</th><th>Live</th></tr></thead>
        <tbody>${sorted.map(crowdRow).join("")}</tbody></table>
      <p class="od-empty">Coloana „Live” trimite ocuparea în Firebase: participanții o văd imediat în Pulsul festivalului. În festival, valorile vin automat de la scanările brățărilor la intrările în zone.</p>
      <h4>Cozi la intrări</h4>
      <table class="od-table"><thead><tr><th>Intrare</th><th>Coadă</th><th>Scanări / min</th><th>Benzi deschise</th></tr></thead>
        <tbody>${ORG_GATES.map(gate => `<tr><th scope="row">${gate.name}</th><td class="od-num${gate.queue>=8 ? " is-warn" : ""}">${gate.queue} min</td><td class="od-num">${gate.scans}</td><td class="od-num">${gate.open} din ${gate.lanes}</td></tr>`).join("")}</tbody></table>
    </section>

    ${intelligenceBox(venue,shows,activeSos)}
    ${sosLabBox()}

    <section class="od-box" id="od-sos" tabindex="-1">
      <div class="od-box-head"><h3>SOS</h3><a class="secondary-button" href="organizator.html">Deschide panoul SOS</a></div>
      ${!orgSos.loaded ? '<p class="od-empty">Se încarcă…</p>'
        : orgSos.offline ? '<p class="od-empty">Nu există legătură cu Firebase. Verifică internetul.</p>'
        : activeSos.length ? `<table class="od-table"><thead><tr><th>Loc</th><th>Tip</th><th>Persoane</th><th>Stare</th></tr></thead><tbody>${activeSos.map(item => `<tr><th scope="row">${esc(item.spotName)}</th><td>${esc(item.typeLabel)}${item.forOther ? " · "+Number(item.forOther)+" pentru altcineva" : ""}${item.discreet ? " · <b>discret</b>" : ""}</td><td class="od-num">${Number(item.count)}</td><td>${item.status==="nou" ? '<b class="od-new">Nepreluată</b>' : "Echipă trimisă"}</td></tr>`).join("")}</tbody></table>`
        : '<p class="od-empty">Nicio alertă activă.</p>'}
    </section>

    ${typeof weatherBox==="function" ? weatherBox() : ""}

    ${queuesBox()}

    ${typeof happyHourBox==="function" ? happyHourBox() : ""}

    ${surpriseBox()}

    ${momentBox()}

    <section class="od-box" id="od-program" tabindex="-1">
      <div class="od-box-head"><h3>Program și schimbări</h3>
        <div class="od-buttons"><button type="button" class="primary-button" data-action="od-edit">Modifică un concert</button><button type="button" class="secondary-button" data-nav="program">Programul complet</button></div></div>
      <div class="od-cols">
        <div><h4>Acum pe scene</h4><ul class="od-list">${live.map(show => `<li><b>${show.name}</b><span>${stages[show.stage].name} · până la ${show.end}</span></li>`).join("") || '<li class="od-empty">Nicio scenă activă.</li>'}</ul>
          <h4>Urmează</h4><ul class="od-list">${upcoming.map(show => `<li><b>${show.start} · ${show.name}</b><span>${stages[show.stage].name} · ${count(show.saves || 0)} salvări</span></li>`).join("")}</ul></div>
        <div><h4>Modificări publicate</h4><ul class="od-list">${changes.map(change => `<li><b>${change.after.name} · ${change.after.cancelled ? "Anulat" : change.before.start+" → "+change.after.start}</b><span>${stages[change.after.stage].name}${change.offer && change.offer!=="none" ? " · compensație: "+offers[change.offer].short : ""}</span></li>`).join("") || '<li class="od-empty">Nicio modificare încă.</li>'}</ul>
          <h4>Zilele festivalului</h4><ul class="od-list">${festivalModel.days.map(day => `<li><b>${day.label} · ${day.weekday}, ${day.date}</b><span>${Object.keys(stages).reduce((sum, stage) => sum+archiveSets(stage, day.id).length, 0)} concerte${day.id===festivalModel.today ? " · azi" : ""}</span></li>`).join("")}</ul></div>
      </div>
    </section>

    <section class="od-box">
      <div class="od-box-head"><h3>Bilete și mesaje</h3><div class="od-buttons"><button type="button" class="secondary-button" data-nav="tickets">Vânzări bilete</button><button type="button" class="secondary-button" data-nav="inbox">Mesaje (${openMessages.length})</button></div></div>
      <table class="od-table"><thead><tr><th>Categorie</th><th>Vândute</th><th>Din</th><th>Preț</th></tr></thead>
        <tbody>${ORG_TIERS.map(tier => `<tr><th scope="row">${tier.name}</th><td class="od-num">${orgNumber(tier.sold)}</td><td class="od-num">${orgNumber(tier.cap)}</td><td class="od-num">${orgNumber(tier.price)} lei</td></tr>`).join("")}</tbody></table>
    </section>
  </div>`;
}

/* Acțiunile panoului (data-action="od-…") au ascultătorul lor aici; restul acțiunilor sunt în comun/pornire.js. */
document.addEventListener("click", event => {
  const target = event.target.closest('[data-action^="od-"]');
  if (!target) return;
  const { action, value } = target.dataset;
  if (action==="od-jump") {
    const box = document.getElementById(value);
    box?.scrollIntoView({ block:"start" });
    box?.focus({ preventScroll:true });
  } else if (action==="od-crowd-map") {
    state.crowd = true;
    switchPage("map");
  } else if (action==="od-moment-start") {
    target.disabled = true;
    vsApi("/api/moment", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ role: window.vsAuth?.user?.role }) })
      .then(response => { if (!response.ok) throw new Error(); showToast("Momentul VibeSync a pornit. Telefoanele primesc alerta."); })
      .catch(() => showToast("Momentul nu a pornit. Doar contul de organizator îl poate porni."))
      .finally(loadOrgMoment);
  } else if (action==="od-edit") {
    switchPage("map");
  } else if (action==="od-surprise-retract") {
    target.disabled = true;
    vsApi("/api/surprise/"+encodeURIComponent(value)+"/retract", { method:"POST" })
      .then(async response => { if (!response.ok) throw new Error((await response.json()).error); showToast("Concertul-surpriză a fost retras din program."); })
      .catch(error => showToast(error.message || "Nu s-a putut retrage."))
      .finally(() => typeof refreshLive==="function" && refreshLive());
  }
});

document.addEventListener("submit", async event => {
  if (event.target.id!=="od-surprise-form") return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  orgSurprise.sending = true; orgSurprise.error = "";
  try {
    const response = await vsApi("/api/surprise", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(data) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    showToast("Concertul-surpriză cu "+result.surprise.artist+" a plecat la participanți.");
  } catch (error) {
    orgSurprise.error = error.message || "Nu s-a putut trimite.";
  }
  orgSurprise.sending = false;
  if (typeof refreshLive==="function") await refreshLive();
  if (state.page==="dashboard") renderOrgDashboard();
});

document.addEventListener("change", event => {
  const place = event.target.dataset?.queue;
  if (!place) return;
  const minutes = Math.max(0, Math.min(120, Math.round(Number(event.target.value))));
  vsApi("/api/queues/"+encodeURIComponent(place), { method:"POST", body:JSON.stringify({ minutes, demand:state.demand }) })
    .then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error); orgQueues = { loaded:true, places:result.places };
      showToast((orgQueues.places.find(item => item.id===place)?.name || "Coada")+": "+minutes+" min · trimis participanților."); })
    .catch(error => showToast(error.message || "Coada nu s-a salvat."))
    .finally(() => { if (state.page==="dashboard") renderOrgDashboard(); });
});

document.addEventListener("change", event => {
  const zone = event.target.dataset?.occ;
  if (!zone) return;
  const crowd = Math.max(0, Math.min(100, Math.round(Number(event.target.value))));
  vsApi("/api/occupancy/"+encodeURIComponent(zone), { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ crowd }) })
    .then(async response => { if (!response.ok) throw new Error((await response.json()).error); showToast(zones[zone].name+": "+crowd+"% · trimis participanților."); })
    .catch(error => showToast(error.message || "Ocuparea nu s-a salvat."))
    .finally(() => typeof refreshLive==="function" && refreshLive());
});

/* Alertele SOS se reîmprospătează la 5 secunde cât timp panoul e deschis. */
setInterval(() => { if (state.role==="organizer" && state.page==="dashboard" && !document.hidden) { loadOrgSos(); loadOrgMoment(); } }, 5000);
setInterval(() => { if (state.role==="organizer" && state.page==="dashboard" && !document.hidden && !document.activeElement?.matches?.("input, select, textarea")) loadOrgQueues(); }, 20000);
