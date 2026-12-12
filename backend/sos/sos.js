"use strict";

/* SOS pe site: cererea de ajutor (pentru cine, ce, unde), localizarea, trimiterea în Firebase (sos-api.js)
   și urmărirea răspunsului echipei. */

/* ---------- SOS cu localizare ----------
   Participantul cere ajutor pentru el sau pentru cineva din apropiere și indică locul prin poziția telefonului,
   printr-un punct pe hartă sau prin codul reperului (plăcuța de pe stâlpul cel mai apropiat).
   Alerta merge în Firebase (api.js) și apare în panoul echipei (organizator.html). */
const sosTypes = { aid:"Prim ajutor", lost:"M-am pierdut de grup", security:"Securitate" };

const placeCodes = Object.fromEntries(Object.keys(festivalPlaces).map((id,index)=>[id,"BP-"+String(index+1).padStart(2,"0")]));

/* Locurile hărții 3D, traduse în punctele de pe macheta din panoul echipei (spots.js). */
const sosSpotFor = id => stages[id] ? id : ({gold:"main",general:"main",vip:"aidWest",gate:"fun",east:"gate",aid:"aidEast",aidWest:"aidWest",food:"food",water:"food",village:"fashion",rest:"orbit"})[id] || "main";

const sosDraft = { who:"self", type:"aid", method:"map", spot:"", code:"", note:"" };

let sosTimer = 0;

function sosStep(done,label,time,current = false) {
  return `<li class="${done ? "is-done" : current ? "is-current" : ""}"><span>${icon(done ? "check" : "clock",14)}</span><strong>${label}</strong><time>${time || ""}</time></li>`;
}

function sosStatusView() {
  const report = state.sosReport;
  const place = festivalPlaces[report.place]?.label || report.place;
  const failed = report.status==="netrimis";
  const closed = report.status==="rezolvat" || report.status==="anulat";
  const taken = report.takenAt || report.status==="echipa-trimisa" || report.status==="rezolvat";
  return `<p class="detail-copy">${report.who==="other" ? "Ai cerut ajutor pentru cineva de lângă tine" : "Ai cerut ajutor pentru tine"} · <strong>${sosTypes[report.type]}</strong> · ${place}${report.method==="code" ? " (cod "+placeCodes[report.place]+")" : report.method==="gps" ? " (poziția telefonului)" : ""}.</p>
    ${failed ? `<p class="inline-note">Alerta nu a ajuns la echipă. Verifică rețeaua și încearcă din nou. Pentru urgențe sună la 112.</p>` : `
    <ol class="sos-timeline">
      ${sosStep(true,"Trimisă de pe telefon",report.sentAt)}
      ${sosStep(Boolean(report.id),"Transmisă în panoul echipei",report.receivedAt,!report.id)}
      ${sosStep(Boolean(taken),"Preluată de echipa festivalului",report.takenAt,report.id && !taken)}
      ${sosStep(report.status==="rezolvat","Rezolvată",report.closedAt,taken && !closed)}
    </ol>
    ${report.count>1 && !closed ? `<p class="inline-note">${report.count} persoane au raportat același loc. Echipa vine o singură dată.</p>` : ""}
    ${report.stagePause ? `<p class="inline-note">Concertul a fost oprit. Faceți loc echipei.</p>` : ""}`}
    <p class="detail-copy">Cel mai apropiat punct medical: <strong>${festivalPlaces[state.sosAid]?.label || "—"}</strong>.</p>
    ${dialogActions(
      failed || closed ? button("sos-clear","Închide alerta","secondary-button") : button("sos-cancel","Am apăsat din greșeală","secondary-button"),
      failed ? button("send-sos","Retrimite","primary-button sos-submit","alert") : button("show-stage","Vezi punctul medical","primary-button","map",state.sosAid))}`;
}

function openSos(initial = "") {
  if (state.sosReport && !initial) {
    openDialog("SOS","Alerta ta",sosStatusView());
    watchSos();
    return;
  }
  if (initial) { sosDraft.spot = initial; sosDraft.method = "map"; }
  if (!sosDraft.spot) sosDraft.spot = state.selected in festivalPlaces ? state.selected : "general";
  const segment = (field,options) => `<div class="segment sos-segment" role="group">${Object.entries(options).map(([id,label])=>
    `<button type="button" data-action="sos-field" data-value="${field}|${id}" aria-pressed="${sosDraft[field]===id}">${label}</button>`).join("")}</div>`;
  const where = sosDraft.method==="gps"
    ? `<p class="detail-copy" id="sos-gps-note">${sosDraft.gpsNote || "Apasă ca telefonul să-ți trimită poziția."}</p>${button("sos-locate","Folosește poziția telefonului","secondary-button","pin")}`
    : sosDraft.method==="code"
    ? `<label class="select-label">Codul de pe plăcuța celui mai apropiat stâlp<input id="sos-code" type="text" inputmode="text" autocomplete="off" placeholder="ex. BP-05" value="${sosDraft.code}" maxlength="6"></label>
       <p class="detail-copy sos-code-hint" id="sos-code-hint">${placeCodes[sosDraft.spot] && sosDraft.code ? festivalPlaces[sosDraft.spot].label : "Fiecare reper din incintă are un cod (îl vezi și în panoul reperului de pe hartă)."}</p>`
    : `<label class="select-label">Zonă sau reper<select id="sos-zone">${Object.entries(festivalPlaces).map(([id,place])=>`<option value="${id}" ${id===sosDraft.spot ? "selected" : ""}>${place.label} · ${placeCodes[id]}</option>`).join("")}</select></label>
       ${button("pick-sos","Alege punctul pe harta 3D","secondary-button","pin")}`;
  openDialog("SOS","Cere ajutor",`<p class="inline-note">Pentru o urgență care pune viața în pericol sună la 112.</p>
    <h3 class="section-label">Pentru cine?</h3>${segment("who",{self:"Pentru mine",other:"Pentru cineva de lângă mine"})}
    <h3 class="section-label">Ce s-a întâmplat?</h3>${segment("type",sosTypes)}
    <h3 class="section-label">Unde?</h3>${segment("method",{gps:"Poziția telefonului",map:"Punct pe hartă",code:"Codul reperului"})}
    <div class="sos-where">${where}</div>
    ${dialogActions(button("close-dialog","Renunță","secondary-button"),button("send-sos","Trimite alerta","primary-button sos-submit","alert"))}`);
}

function sosField(value) {
  const [field,id] = value.split("|");
  if (field==="method" && sosDraft.method!==id) sosDraft.code = "";
  sosDraft[field] = id;
  openSos();
}

/* Poziția telefonului: în prototip, coordonatele reale se proiectează pe incinta NIBIRU doar dacă ești acolo.
   Altfel folosim o poziție simulată și o spunem clar. */
const venueBounds = { south:43.9455, north:43.9525, west:28.6345, east:28.6435 };

function nearestPlace(x,z) {
  return Object.entries(festivalPlaces).filter(([,place])=>place.icon!=="cross")
    .sort(([,a],[,b])=>Math.hypot(a.hit[0]-x,a.hit[1]-z)-Math.hypot(b.hit[0]-x,b.hit[1]-z))[0][0];
}

function locateForSos() {
  const done = (spot,note) => { sosDraft.spot = spot; sosDraft.gpsNote = note; if (nodes.dialog.open) openSos(); };
  const simulated = () => done("general","Nu ești în incinta NIBIRU acum, așa că prototipul folosește o poziție simulată: <strong>"+festivalPlaces.general.label+"</strong> ("+placeCodes.general+"). Poți corecta din hartă sau cu codul reperului.");
  if (!navigator.geolocation) return simulated();
  document.getElementById("sos-gps-note").textContent = "Se caută poziția…";
  navigator.geolocation.getCurrentPosition(({coords}) => {
    const {latitude:lat,longitude:lon,accuracy} = coords;
    const b = venueBounds;
    if (lat<b.south || lat>b.north || lon<b.west || lon>b.east) return simulated();
    const x = -55+110*(lon-b.west)/(b.east-b.west), z = -40+80*(b.north-lat)/(b.north-b.south);
    const spot = nearestPlace(x,z);
    done(spot,"Poziția telefonului (±"+Math.round(accuracy)+" m): lângă <strong>"+festivalPlaces[spot].label+"</strong> ("+placeCodes[spot]+").");
  },simulated,{enableHighAccuracy:true,timeout:8000,maximumAge:30000});
}

function readSosSpot() {
  if (sosDraft.method==="code") {
    const code = (document.getElementById("sos-code")?.value || sosDraft.code).trim().toUpperCase().replace(/\s+/g,"");
    sosDraft.code = code;
    const normalized = /^BP-?\d{1,2}$/.test(code) ? "BP-"+code.replace(/\D/g,"").padStart(2,"0") : code;
    return Object.keys(placeCodes).find(id=>placeCodes[id]===normalized) || "";
  }
  if (sosDraft.method==="map") return document.getElementById("sos-zone")?.value || sosDraft.spot;
  return sosDraft.spot;
}

function startSosPicking() {
  nodes.dialog.close();
  state.tour = false;
  state.sosPicking = true;
  state.panel = "overview";
  map.reset();
  if (state.entry) {
    state.entry = false;
    render();
    window.scrollTo(0,0);
  } else {
    renderMap();
    renderPanel();
  }
}

async function sendSos() {
  const retry = state.sosReport?.status==="netrimis";
  const place = retry ? state.sosReport.place : readSosSpot();
  if (!place) {
    const hint = document.getElementById("sos-code-hint");
    if (hint) { hint.textContent = "Codul nu există. Verifică plăcuța (ex. BP-05) sau alege locul pe hartă."; hint.classList.add("is-error"); }
    return;
  }
  const [x,z] = festivalPlaces[place].hit;
  const distance = id => Math.hypot(x-festivalPlaces[id].hit[0],z-festivalPlaces[id].hit[1]);
  const now = () => new Date().toLocaleTimeString("ro-RO",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
  const draft = retry ? state.sosReport : {who:sosDraft.who,type:sosDraft.type,method:sosDraft.method};
  state.sos = place;
  state.sosAid = distance("aid")<=distance("aidWest") ? "aid" : "aidWest";
  state.sosReport = {...draft,place,sentAt:now(),status:"nou",count:1};
  state.selected = state.sosAid;
  state.panel = "place";
  state.sosPicking = false;
  persistDemo();
  map.focus(state.sosAid);
  renderMap();
  renderPanel();
  openSos();
  try {
    const response = await vsApi("/api/sos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      type:draft.type,spot:sosSpotFor(place),spotName:festivalPlaces[place].label+(draft.method==="code" ? " · "+placeCodes[place] : ""),
      festivalTime:clock,who:draft.who,method:draft.method})});
    if (!response.ok) throw new Error(String(response.status));
    const incident = await response.json();
    state.sosReport = {...state.sosReport,id:incident.id,reportId:incident.reportId,receivedAt:now(),status:incident.status,count:incident.count};
  } catch {
    state.sosReport = {...state.sosReport,status:"netrimis"};
  }
  persistDemo();
  if (nodes.dialog.open && nodes.dialog.querySelector(".sos-timeline, .inline-note")) openSos();
  watchSos();
}

/* Cât timp alerta e deschisă, telefonul verifică la 3 secunde dacă echipa a preluat-o. */
function watchSos() {
  clearInterval(sosTimer);
  const report = state.sosReport;
  if (!report?.id || report.status==="rezolvat" || report.status==="anulat") return;
  sosTimer = setInterval(async () => {
    try {
      const response = await vsApi("/api/sos/"+encodeURIComponent(report.id),{cache:"no-store"});
      if (!response.ok) return;
      const incident = await response.json();
      const current = state.sosReport;
      if (!current || current.id!==incident.id) return clearInterval(sosTimer);
      const time = new Date().toLocaleTimeString("ro-RO",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
      const changed = incident.status!==current.status || incident.count!==current.count || incident.stagePause!==current.stagePause;
      if (!changed) return;
      if (incident.status==="echipa-trimisa" && !current.takenAt) { current.takenAt = time; showToast("Alerta ta a fost preluată. Echipa e pe drum."); }
      if (incident.status==="rezolvat") { current.takenAt ||= time; current.closedAt = time; showToast("Alerta a fost rezolvată."); }
      Object.assign(current,{status:incident.status,count:incident.count,stagePause:incident.stagePause});
      persistDemo();
      if (nodes.dialog.open && nodes.dialog.querySelector(".sos-timeline")) openDialog("SOS","Alerta ta",sosStatusView());
      if (incident.status==="rezolvat" || incident.status==="anulat") clearInterval(sosTimer);
    } catch { /* fără rețea: încearcă din nou */ }
  },3000);
}

async function cancelSos() {
  const report = state.sosReport;
  if (report?.id) {
    try { await vsApi("/api/sos/"+encodeURIComponent(report.id)+"/cancel",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reportId:report.reportId})}); }
    catch { /* echipa vede în continuare alerta și o poate închide */ }
  }
  clearSos();
  showToast("Alerta a fost retrasă.");
}

function clearSos() {
  clearInterval(sosTimer);
  state.sosReport = null;
  state.sos = "";
  state.sosAid = "";
  Object.assign(sosDraft,{spot:"",code:"",gpsNote:""});
  persistDemo();
  if (nodes.dialog.open) nodes.dialog.close();
  renderMap();
  renderPanel();
}
