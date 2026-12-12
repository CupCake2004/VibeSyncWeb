"use strict";

/* Pagina Impact a organizatorului: ce produce VibeSync pentru public, artiști și parteneri, măsurat din datele live.
   1. Implicarea: pozele din public, oamenii activi, interacțiunile, cât la sută postează la timp (Firebase, /api/memories);
   2. Testul pe loc: codul QR care deschide camera pe telefon și butonul care pornește Momentul VibeSync;
   3. Momentele: fiecare moment cu câte poze, câți oameni, cât la sută la timp, câte interacțiuni;
   4. Scenele: unde se postează cel mai mult (pentru partenerii și sponsorii scenelor);
   5. Artiștii: cererea (salvări), ocuparea și pozele din fața scenei, cu raportul gata de trimis artistului.
   Calculul e în impact-calcul.js (vsImpact); aici e doar pagina. comun/interfata.js cheamă renderImpactPage. */
const impactState = { loaded:false, loading:false, offline:false, posts:[], moment:null, offset:0, report:"" };

async function loadImpact() {
  if (impactState.loading) return;
  impactState.loading = true;
  try {
    const [response, moment] = await Promise.all([vsApi("/api/memories", { cache:"no-store" }), vsApi("/api/moment", { cache:"no-store" })]);
    impactState.posts = response.ok ? await response.json() : [];
    impactState.offline = !response.ok;
    if (moment.ok) {
      const data = await moment.json();
      impactState.moment = data.moment;
      impactState.offset = new Date(data.serverNow).getTime()-Date.now();
    }
  } catch {
    impactState.offline = true;
  }
  impactState.loaded = true;
  impactState.loading = false;
  if (state.role==="organizer" && state.page==="impact") renderImpactPage();
}

/* Ocuparea cea mai mare dintre zonele de public ale unei scene (live din Panou sau estimarea demo). */
const impactCrowd = (stage, venue) => Math.max(0, ...(stages[stage]?.zones || []).map(zone => venue[zone]?.crowd || 0));

const impactStageName = id => stages[id]?.name || "Alt loc din festival";

function impactReports() {
  const venue = conditions();
  return allShows().filter(show => !show.cancelled)
    .map(show => vsImpact.artistReport(show, impactState.posts, { crowd:impactCrowd(show.stage, venue), day:festivalModel.today }))
    .sort((a, b) => b.saves-a.saves || a.start.localeCompare(b.start));
}

function renderImpactPage() {
  if (!impactState.loaded) loadImpact();
  const posts = impactState.posts;
  const total = vsImpact.summary(posts);
  const perStage = vsImpact.byStage(posts, Object.keys(stages));
  const topStage = Math.max(1, ...perStage.map(row => row.posts));
  const moments = vsImpact.byMoment(posts).slice(0, 6);
  const reports = impactReports();
  const saves = reports.reduce((sum, report) => sum+report.saves, 0);
  const phone = new URL("mobile.html#moment", location.href).href;
  const waiting = !impactState.loaded ? "…" : null;
  const tag = live => `<span class="im-tag${live ? " is-live" : ""}">${live ? "live" : "date demo"}</span>`;
  const moment = impactState.moment;
  const left = moment?.active ? Math.max(0, Math.round((new Date(moment.deadline).getTime()-Date.now()-impactState.offset)/1000)) : 0;
  const kpi = (label, value, sub) => `<div class="od-kpi im-kpi"><small>${label}</small><b>${waiting || value}</b><span>${sub}</span></div>`;

  nodes["standalone-content"].innerHTML = `<div class="od im">
    <header class="od-head">
      <div><h2>Implicarea publicului</h2><p>Se actualizează singură la fiecare poză, reacție sau comentariu nou.</p></div>
      <button type="button" class="secondary-button" data-action="im-refresh">${icon("reset",15)}Reîmprospătează</button>
    </header>

    ${impactState.offline ? '<p class="od-empty">Nu există legătură cu Firebase: cifrele live nu se pot citi acum. Verifică internetul.</p>' : ""}
    <section class="od-kpis" aria-label="Implicarea publicului">
      ${kpi("Poze din public", count(total.posts), `${count(total.atMoment)} la Momentul VibeSync · ${total.moments} ${total.moments===1 ? "moment" : "momente"}`)}
      ${kpi("Oameni implicați", count(total.engaged), `${count(total.people)} au postat, restul au reacționat sau comentat`)}
      ${kpi("Interacțiuni", count(total.interactions), `${String(total.perPost).replace(".", ",")} pe poză · reacții FaceMoji, comentarii, like-uri`)}
      ${kpi("Postate la timp", total.atMoment ? total.onTime+"%" : "–", "în cele 2 minute ale momentului")}
    </section>

    <section class="od-box im-live">
      <div>
        <div class="od-box-head"><h3>Testează pe loc ${tag(true)}</h3></div>
        <p class="od-empty">Scanează codul cu telefonul: VibeSync se deschide direct la cameră. Pornește Momentul VibeSync, postează în cele 2 minute și cifrele de pe pagina asta se schimbă în câteva secunde, fără reîncărcare.</p>
        <div class="od-buttons">
          <button type="button" class="primary-button" data-action="im-moment"${left ? " disabled" : ""}>${icon("camera",15)}${left ? `Momentul e în desfășurare · ${Math.floor(left/60)}:${String(left%60).padStart(2,"0")}` : "Pornește momentul acum"}</button>
          <button type="button" class="secondary-button" data-nav="memories">Vezi pozele</button>
        </div>
      </div>
      <figure class="im-qr">${vsQR.svg(phone, { label:"Cod QR: deschide camera VibeSync pe telefon" })}<figcaption>${esc(new URL(phone).host)}</figcaption></figure>
    </section>

    <section class="od-box">
      <div class="od-box-head"><h3>Momentele VibeSync ${tag(true)}</h3></div>
      ${moments.length ? `<table class="od-table"><thead><tr><th>Momentul</th><th>Poze</th><th>Oameni</th><th>La timp</th><th>Interacțiuni</th></tr></thead>
        <tbody>${moments.map(row => `<tr><th scope="row">${esc(vsMoments.day(row.at, { weekday:"short", day:"numeric", month:"short" }))} · ${esc(vsMoments.time(row.at))}</th>
          <td class="od-num">${count(row.posts)}</td><td class="od-num">${count(row.people)}</td><td class="od-num">${row.onTime}%</td><td class="od-num">${count(row.interactions)}</td></tr>`).join("")}</tbody></table>`
        : `<p class="od-empty">${impactState.loaded ? "Încă nu s-a postat la niciun moment. Pornește unul de mai sus și scanează codul." : "Se încarcă…"}</p>`}
      <p class="im-note">O dată pe oră, la un minut surpriză, tot festivalul postează în același timp: așa se adună conținut din public de la fiecare scenă, fără ca cineva să-l ceară.</p>
    </section>

    <section class="od-box">
      <div class="od-box-head"><h3>Implicarea pe scene ${tag(true)}</h3></div>
      <table class="od-table"><thead><tr><th>Scena</th><th>Partea din poze</th><th></th><th>Poze</th><th>Oameni</th><th>Interacțiuni</th></tr></thead>
        <tbody>${perStage.map(row => `<tr><th scope="row">${esc(impactStageName(row.stage))}</th>
          <td><span class="od-bar" aria-hidden="true"><i style="width:${Math.round(row.posts*100/topStage)}%;background:${festivalPlaces[row.stage]?.color || "#8f879b"}"></i></span></td>
          <td class="od-num">${row.share}%</td><td class="od-num">${count(row.posts)}</td><td class="od-num">${count(row.people)}</td><td class="od-num">${count(row.interactions)}</td></tr>`).join("")}</tbody></table>
      <p class="im-note">Pentru partenerii care au numele pe o scenă sau o activare lângă ea: câtă activitate a fost în fața ei, nu doar câți oameni au trecut pe acolo.</p>
    </section>

    <section class="od-box">
      <div class="od-box-head"><h3>Raport pentru artiști</h3><span class="od-empty">${count(saves)} salvări în program ${tag(false)} · poze și interacțiuni ${tag(true)}</span></div>
      <table class="od-table"><thead><tr><th>Artist</th><th>Salvări</th><th>Ocupare max.</th><th>Poze din fața scenei</th><th>Interacțiuni</th><th></th></tr></thead>
        <tbody>${reports.map(report => `<tr><th scope="row" class="im-artist">${esc(report.name)}<small>${esc(impactStageName(report.stage))} · ${report.start}–${report.end}</small></th>
          <td class="od-num">${count(report.saves)}</td><td class="od-num">${report.crowd}%</td><td class="od-num">${count(report.posts)}</td><td class="od-num">${count(report.interactions)}</td>
          <td class="od-act"><button type="button" class="secondary-button compact" data-action="im-report" data-value="${esc(report.id)}">Raport</button></td></tr>`).join("")}</tbody></table>
      <p class="im-note">Artistul primește, după concert, cât l-a cerut publicul, cât de plină a fost zona și pozele făcute de fani din fața scenei: conținut pe care îl poate distribui, cu acordul autorilor. Pozele se leagă de scena și ziua concertului; în festival, și de ora setului.</p>
    </section>
  </div>`;
}

/* Raportul unui artist, într-o fereastră: cifrele, cele mai apreciate 3 poze și textul gata de copiat. */
function openImpactReport(id) {
  const report = impactReports().find(item => item.id===id);
  if (!report) return;
  impactState.report = vsImpact.reportText(report, { stageName:impactStageName(report.stage), festival:pageFestival().name, dayLabel:festivalModel.dayName() });
  const stat = (value, label) => `<div><b>${value}</b><span>${label}</span></div>`;
  openDialog("Raport pentru artist", esc(report.name), `
    <p class="detail-copy">${esc(impactStageName(report.stage))} · ${report.start}–${report.end}${report.genre ? " · "+esc(report.genre) : ""}</p>
    <div class="im-report-stats">
      ${stat(count(report.saves), "salvări în program")}
      ${stat(report.crowd+"%", "ocupare maximă")}
      ${stat(count(report.posts), "poze din public")}
      ${stat(count(report.interactions), "interacțiuni")}
    </div>
    ${report.top.length ? `<div class="im-photos">${report.top.map(post => `<img src="${esc(post.photo)}" alt="Poza lui ${esc(post.author || "un participant")} din fața scenei" loading="lazy">`).join("")}</div>`
      : '<p class="od-empty im-empty">Încă nu sunt poze din fața acestei scene. Apar aici cele mai apreciate trei.</p>'}
    <label class="im-label" for="im-text">Textul raportului</label>
    <textarea id="im-text" class="im-text" readonly>${esc(impactState.report)}</textarea>
    ${dialogActions(button("im-copy","Copiază raportul","primary-button","check"), button("close-dialog","Închide","secondary-button"))}`);
  nodes.dialog.classList.add("is-wide");
}

document.addEventListener("click", event => {
  const target = event.target.closest('[data-action^="im-"]');
  if (!target) return;
  const { action, value } = target.dataset;
  if (action==="im-refresh") {
    impactState.loaded = false;
    renderImpactPage();
  } else if (action==="im-moment") {
    target.disabled = true;
    vsApi("/api/moment", { method:"POST", headers:{ "Content-Type":"application/json" }, body:"{}" })
      .then(response => { if (!response.ok) throw new Error(); showToast("Momentul VibeSync a pornit. Telefoanele primesc alerta."); })
      .catch(() => showToast("Momentul nu a pornit. Doar contul de organizator îl poate porni."))
      .finally(() => { impactState.loaded = false; renderImpactPage(); });
  } else if (action==="im-report") {
    openImpactReport(value);
  } else if (action==="im-copy") {
    const text = document.getElementById("im-text");
    const copied = navigator.clipboard ? navigator.clipboard.writeText(impactState.report) : Promise.reject();
    copied.then(() => showToast("Raportul e copiat. Îl poți lipi într-un e-mail către artist."))
      .catch(() => { text?.select(); showToast("Selectat: apasă Cmd/Ctrl+C ca să-l copiezi."); });
  }
});

/* Pozele noi, reacțiile și comentariile ajung live din Firestore ("vs-live"): pagina se redesenează singură. */
let impactLiveTimer = 0;
window.addEventListener("vs-live", event => {
  if (!["memories","moments"].includes(event.detail?.name) || state.role!=="organizer" || state.page!=="impact") return;
  clearTimeout(impactLiveTimer);
  impactLiveTimer = setTimeout(loadImpact, 400);
});
/* Cât timp merge un moment, ceasul de pe buton scade secundă cu secundă; la final butonul revine. */
setInterval(() => {
  if (document.hidden || state.role!=="organizer" || state.page!=="impact" || !impactState.moment?.active) return;
  if (new Date(impactState.moment.deadline).getTime()-Date.now()-impactState.offset<=0) impactState.moment.active = false;
  const button = document.querySelector('[data-action="im-moment"]');
  if (!button) return;
  const left = impactState.moment.active ? Math.max(0, Math.round((new Date(impactState.moment.deadline).getTime()-Date.now()-impactState.offset)/1000)) : 0;
  button.disabled = left>0;
  button.lastChild.textContent = left ? `Momentul e în desfășurare · ${Math.floor(left/60)}:${String(left%60).padStart(2,"0")}` : "Pornește momentul acum";
}, 1000);
