"use strict";

/* Concertul-surpriză pe site: panoul de pe pagina principală, dialogul cu detalii și notificarea când
   organizatorul trimite unul nou (datele vin din surpriza-api.js). */

/* Concertul-surpriză, așa cum l-a trimis organizatorul: artistul, scena, ora. Fără rezervări: cine e în zonă vine.
   Când nu e niciunul trimis, panoul o spune simplu. */
function surprisePanel() {
  const show = liveSurprise();
  if (!show) return `<section class="feature-panel guide-surprise sp-panel is-empty" aria-labelledby="sp-title">
      <div class="sp-glow" aria-hidden="true"></div>
      <div class="guide-label">${icon("sparkle",17)} Concert-surpriză</div>
      <h2 id="sp-title">Concert-<em>surpriză.</em></h2>
      <p class="sp-empty">${live.loaded || live.offline ? "Nu este niciun concert-surpriză disponibil momentan." : "Se verifică dacă organizatorul a anunțat un concert-surpriză…"}</p>
      <p class="sp-hint">${icon("bell",14)} Când organizatorul anunță unul, primești o notificare și îl vezi aici și în program.</p>
    </section>`;
  const left = minutes(show.start)-minutes(clock);
  const playing = left<=0 && minutes(show.end)>minutes(clock);
  return `<section class="feature-panel guide-surprise sp-panel" aria-labelledby="sp-title">
      <div class="sp-glow" aria-hidden="true"></div>
      <div class="guide-label">${icon("sparkle",17)} Anunțat de organizator</div>
      <h2 id="sp-title">Concert-<em>surpriză.</em></h2>
      <p class="sp-artist"><strong>${esc(show.artist)}</strong>${show.genre ? `<span class="genre-tag">${esc(show.genre)}</span>` : ""}</p>
      ${show.note ? `<p>${esc(show.note)}</p>` : ""}
      <div class="sp-stats">
        <div class="sp-count"><strong${left>0 ? ` data-countdown="${left}"` : ""}>${playing ? "LIVE" : left>0 ? left : "—"}</strong><small>${playing ? "cântă acum" : left>0 ? "min până începe" : "s-a încheiat"}</small></div>
        <div class="sp-where"><small>Scena</small><b><i style="--tone:${festivalPlaces[show.stage].color}" aria-hidden="true"></i>${stages[show.stage].name}</b><span>${show.start}–${show.end}</span></div>
      </div>
      <div class="sp-actions">${button("show-stage","Vezi scena","primary-button sp-button","pin",show.stage)}${button("save",state.saved.has("surprise") ? "Salvat în program" : "Salvează în program","secondary-button","bookmark","surprise")}</div>
    </section>`;
}

function openSurprise() {
  const show = liveSurprise();
  if (!show) {
    openDialog("Concert-surpriză","Niciun concert momentan",`<p class="detail-copy">Nu este niciun concert-surpriză disponibil momentan. Când organizatorul anunță unul, primești o notificare și apare în program.</p>
      ${dialogActions(button("close-dialog","Închide","secondary-button"))}`);
    return;
  }
  state.read.add("surprise-"+show.id);
  persistDemo();
  openDialog("Concert-surpriză · anunțat de organizator",esc(show.artist),`
    ${show.note ? `<p class="detail-copy">${esc(show.note)}</p>` : ""}
    <dl class="detail-list"><div><dt>Scena</dt><dd>${stages[show.stage].name}</dd></div><div><dt>Ora</dt><dd>${show.start}–${show.end}</dd></div>
      ${show.genre ? `<div><dt>Gen</dt><dd>${esc(show.genre)}</dd></div>` : ""}<div><dt>Acces</dt><dd>Liber, cu orice bilet</dd></div></dl>
    ${dialogActions(button("close-dialog","Închide","secondary-button"),button("show-stage","Vezi scena","primary-button","pin",show.stage))}`);
}

/* ---------- Date live: concertul-surpriză și Pulsul festivalului ----------
   api.js ascultă Firestore și anunță fiecare schimbare cu "vs-live". Pagina cere atunci /api/surprise și /api/pulse și
   redesenează doar ce s-a schimbat. Un concert-surpriză nou ajunge la participant ca notificare (în pagină și, dacă
   browserul are voie, ca notificare de sistem). */
const SURPRISE_SEEN = "vibesync-surprise-seen";

function announceSurprise(first) {
  const show = live.surprise;
  let seen = "";
  try { seen = localStorage.getItem(SURPRISE_SEEN) || ""; } catch {}
  if (!show || show.id===seen) return;
  try { localStorage.setItem(SURPRISE_SEEN,show.id); } catch {}
  if (state.role==="organizer") return;
  const wants = typeof accountState==="undefined" || accountState.prefs?.surprise!==false;
  if (!wants) return;
  const text = "Concert-surpriză: "+show.artist+" · "+stages[show.stage].name+" · "+show.start;
  showToast(text);
  /* Notificare de sistem, cu același titlu și tag ca push-ul de la server (unul o înlocuiește pe celălalt). */
  window.vsPush?.notify({ title:"🎤 Concert-surpriză!", body:show.artist+" cântă la "+stages[show.stage].name+", "+show.start+"–"+show.end+".",
    tag:"surprise-"+show.id, link:"/frontend/index.html" });
}
