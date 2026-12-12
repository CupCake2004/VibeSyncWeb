"use strict";

/* Pagina Program: acum pe scenă, concertul-surpriză, modificările, orarul serii și planul tău. */

/* Pe telefon (mobile.html) aceeași pagină are structura telefonului: listele merg de sus în jos, fără derulare laterală. */
const programOnPhone = () => document.documentElement.classList.contains("is-phone");

/* The concert picked on the timeline. A changed or cancelled one gets "Vezi opțiunile" (the same plan as on the home page). */
function programDetail(picked) {
  const now = minutes(clock);
  const changeFor = id => (typeof notificationItems==="function" ? notificationItems() : []).find(item=>!item.invite && item.after.id===id);
  const pickedChange = changeFor(picked.id);
  const tone = festivalPlaces[picked.stage].color;
  const isSaved = state.saved.has(picked.id);
  const doneShare = picked.status==="live" ? Math.round((now-minutes(picked.start))*100/(minutes(picked.end)-minutes(picked.start))) : 0;
  return `<aside class="pg-detail" style="--tone:${tone}" aria-live="polite">
      <p class="pg-kicker"><span class="pg-dot"></span>${pageEsc(stages[picked.stage].name)} · ${picked.start}–${picked.end}</p>
      <h3>${pageEsc(picked.name)}</h3>
      <p class="pg-genre"><span class="genre-tag">${picked.surprise ? "Concert-surpriză" : pageEsc(picked.genre)}</span>${picked.saves ? " "+picked.saves.toLocaleString("ro-RO")+" oameni l-au salvat" : ""}</p>
      <div class="pg-detail-status">${statusPill(picked.status)}${picked.status==="live" ? `<span class="pg-progress small"><span style="--done:${doneShare}%"></span></span>` : ""}</div>
      <div class="pg-detail-actions">
        <button type="button" class="${isSaved ? "secondary-button" : "primary-button"}" data-action="save" data-value="${picked.id}" aria-pressed="${isSaved}">${icon("bookmark",15)}${isSaved ? "Salvat în planul tău" : "Adaugă în planul tău"}</button>
        ${pickedChange ? `<button type="button" class="primary-button" data-action="plan" data-value="${pickedChange.key}">${icon("route",15)}Vezi opțiunile</button>` : ""}
        <button type="button" class="text-button" data-place="${picked.stage}">${icon("pin",15)} Vezi scena pe machetă</button>
      </div>
    </aside>`;
}

/* Pe telefon, un concert atins în orar se deschide în panoul de jos, cu aceleași detalii ca în dreapta orarului de pe site. */
function openProgramDetail(id) {
  const show = allShows().find(item=>item.id===id);
  if (!show) return;
  pageState.show = id;
  openDialog("Programul serii", pageEsc(show.name), programDetail(show));
  nodes.dialog.querySelector(".pg-detail h3")?.remove();
}

/* ===================================================== Program ===================================================== */
function renderProgramPage() {
  const shows = allShows();
  const venue = conditions();
  const now = minutes(clock);
  const visible = shows.filter(show=>!show.cancelled);
  const first = Math.floor(Math.min(...visible.map(show=>minutes(show.start)))/60)*60;
  const last = Math.ceil(Math.max(...visible.map(show=>minutes(show.end)))/60)*60;
  const span = last-first;
  const at = value => ((value-first)*100/span).toFixed(3)+"%";
  const saved = shows.filter(show=>state.saved.has(show.id)).sort((a, b)=>a.start.localeCompare(b.start));
  if (!pageState.show || !shows.some(show=>show.id===pageState.show))
    pageState.show = (saved.find(show=>minutes(show.end)>now) || shows.find(show=>show.status==="live") || shows[0]).id;
  const picked = shows.find(show=>show.id===pageState.show);

  /* 1. Acum pe scenă: every stage, what plays now (with how far it is) or what comes next. */
  const liveCards = Object.entries(stages).map(([id, stage]) => {
    const list = shows.filter(show=>show.stage===id && !show.cancelled);
    const live = list.find(show=>show.status==="live");
    const next = list.find(show=>minutes(show.start)>now);
    const tone = festivalPlaces[id].color;
    const done = live ? Math.round((now-minutes(live.start))*100/(minutes(live.end)-minutes(live.start))) : 0;
    const show = live || next;
    return `<article class="pg-live-card${live ? " is-live" : ""}" style="--tone:${tone}">
      <header><span class="pg-dot"></span><span>${pageEsc(stage.name)}</span>${live ? '<b class="pg-on">LIVE</b>' : ""}</header>
      ${show ? `<button type="button" class="pg-live-show" data-pg="show" data-id="${show.id}">
          <strong>${pageEsc(show.name)}</strong><small>${live ? "până la "+live.end : "de la "+show.start} · ${pageEsc(show.genre)}</small></button>`
        : '<p class="pg-live-empty">Pauză până la final</p>'}
      ${live ? `<div class="pg-progress" role="meter" aria-label="Cât a trecut din concert" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${done}"><span style="--done:${done}%"></span></div>
        <p class="pg-live-next">${next ? "Urmează: "+pageEsc(next.name)+" · "+next.start : "Ultimul concert al serii"}</p>` : ""}
      <button type="button" class="pg-to-map" data-place="${id}">${icon("pin",14)} Pe machetă</button>
    </article>`;
  }).join("");

  /* Pe telefon: scenele una sub alta, compacte, cu ce cântă acum sau ce urmează. */
  const liveRows = Object.entries(stages).map(([id, stage]) => {
    const list = shows.filter(show=>show.stage===id && !show.cancelled);
    const live = list.find(show=>show.status==="live");
    const next = list.find(show=>minutes(show.start)>now);
    const done = live ? Math.round((now-minutes(live.start))*100/(minutes(live.end)-minutes(live.start))) : 0;
    const show = live || next;
    return `<li class="pg-now-row${live ? " is-live" : ""}" style="--tone:${festivalPlaces[id].color}">
      ${show ? `<button type="button" class="pg-now-main" data-pg="show" data-id="${show.id}">
          <small><span class="pg-dot"></span>${pageEsc(stage.name)}${live ? '<b class="pg-on">LIVE</b>' : ""}</small>
          <strong>${pageEsc(show.name)}</strong>
          <span>${live ? "până la "+live.end : "de la "+show.start} · ${pageEsc(show.genre)}${live && next ? " · Urmează: "+pageEsc(next.name)+" · "+next.start : ""}</span>
          ${live ? `<i class="pg-progress" aria-hidden="true"><span style="--done:${done}%"></span></i>` : ""}</button>`
        : `<div class="pg-now-main"><small><span class="pg-dot"></span>${pageEsc(stage.name)}</small><span>Pauză până la final</span></div>`}
      <button type="button" class="pg-now-map" data-place="${id}" aria-label="${pageEsc(stage.name)} pe machetă">${icon("pin",16)}</button>
    </li>`;
  }).join("");

  /* 2. Orarul serii: one row per stage, the sets placed on the hours, a line where the night is now. */
  const hours = Array.from({ length: span/60+1 }, (_, index) => first+index*60);
  const rows = Object.entries(stages).map(([id, stage]) => {
    const tone = festivalPlaces[id].color;
    const blocks = shows.filter(show=>show.stage===id).map(show => `
      <button type="button" class="pg-set${show.id===pageState.show ? " is-picked" : ""}${state.saved.has(show.id) ? " is-saved" : ""} is-${show.status}"
        data-pg="show" data-id="${show.id}" style="--left:${at(minutes(show.start))};--width:${((minutes(show.end)-minutes(show.start))*100/span).toFixed(3)}%"
        title="${pageEsc(show.name)} · ${show.start}–${show.end}">
        <span>${pageEsc(show.name)}</span><small>${show.start}</small>${state.saved.has(show.id) ? icon("bookmark",11) : ""}</button>`).join("");
    return `<div class="pg-row${state.filter===id ? " is-focus" : ""}" style="--tone:${tone}">
      <div class="pg-row-name"><span class="pg-dot"></span>${pageEsc(stage.name)}</div>
      <div class="pg-track">${hours.map(hour=>`<i class="pg-hour-line" style="left:${at(hour)}"></i>`).join("")}${blocks}</div></div>`;
  }).join("");
  /* Pe telefon orarul e o listă pe ore, cu scena aleasă deasupra (aceleași concerte, aceleași acțiuni). */
  if (!pageState.stage || !(pageState.stage==="all" || stages[pageState.stage])) pageState.stage = "all";
  let hourLabel = "";
  const phoneList = shows.filter(show=>pageState.stage==="all" || show.stage===pageState.stage)
    .sort((a, b)=>minutes(a.start)-minutes(b.start)).map(show => {
      const hour = timeAt(Math.floor(minutes(show.start)/60)*60);
      const head = hour!==hourLabel ? `<li class="pg-hour">${hour}</li>` : "";
      hourLabel = hour;
      const saved = state.saved.has(show.id);
      return `${head}<li class="pg-item is-${show.status}${saved ? " is-saved" : ""}" style="--tone:${festivalPlaces[show.stage].color}">
        <time>${show.start}</time>
        <button type="button" class="pg-item-main" data-pg="show" data-id="${show.id}"><strong>${pageEsc(show.name)}</strong>
          <small><span class="pg-dot"></span>${pageEsc(stages[show.stage].name)} · ${show.surprise ? "Concert-surpriză" : pageEsc(show.genre)}</small>
          ${show.status!=="upcoming" ? statusPill(show.status) : ""}</button>
        <button type="button" class="pg-item-save" data-action="save" data-value="${show.id}" aria-pressed="${saved}" aria-label="${saved ? "Scoate din planul tău" : "Adaugă în planul tău"}: ${pageEsc(show.name)}" ${show.status==="finished" || show.cancelled ? "disabled" : ""}>${icon("bookmark",16)}</button>
      </li>`;
    }).join("");
  const phoneGrid = `<label class="pg-stage-pick">${icon("music",15)}<span>Scena</span>
      <select id="pg-stage" aria-label="Scena">${[["all","Toate scenele"],...Object.entries(stages).map(([id, stage])=>[id, stage.name])].map(([id, name]) =>
        `<option value="${id}"${pageState.stage===id ? " selected" : ""}>${pageEsc(name)}</option>`).join("")}</select></label>
    <ol class="pg-list">${phoneList}</ol>`;
  const timeline = `<div class="pg-timeline" style="--now-k:${((now-first)/span).toFixed(4)}">
      <div class="pg-hours"><span></span><div>${hours.map(hour=>`<time style="left:${at(hour)}">${timeAt(hour)}</time>`).join("")}</div></div>
      <div class="pg-rows">${rows}<div class="pg-now" aria-hidden="true"><b>ACUM ${clock}</b></div></div>
    </div>`;

  const detail = programDetail(picked);

  /* Modificările de program, fiecare cu butonul ei „Vezi opțiunile”. */
  const changes = (typeof notificationItems==="function" ? notificationItems() : []).filter(item=>!item.invite);
  const changesBlock = changes.length ? `<section class="pg-changes" aria-labelledby="pg-changes-title">
      <div class="pg-changes-head"><h3 id="pg-changes-title">${icon("bell",16)} Modificări de program</h3><span>${changes.length} ${changes.length===1 ? "modificare" : "modificări"}</span></div>
      <ul>${changes.map(change=>`<li style="--tone:${festivalPlaces[change.before.stage].color}">
        <span class="pg-dot"></span>
        <div><strong>${pageEsc(change.after.name)}</strong><small>${change.after.cancelled ? "Anulat · era la "+change.before.start+", "+pageEsc(stages[change.before.stage].name)
          : change.before.start+" → "+change.after.start+" · "+pageEsc(stages[change.after.stage].name)}</small></div>
        <button type="button" class="chg-btn" data-action="plan" data-value="${change.key}">Vezi opțiunile</button></li>`).join("")}</ul>
    </section>` : "";

  /* Concertul-surpriză: apare în program doar când îl trimite organizatorul. */
  const surprise = typeof liveSurprise==="function" ? liveSurprise() : null;
  const surpriseBlock = `<section class="pg-surprise${surprise ? "" : " is-empty"}" aria-labelledby="pg-surprise-title"${surprise ? ` style="--tone:${festivalPlaces[surprise.stage].color}"` : ""}>
      <span class="pg-surprise-icon" aria-hidden="true">${icon("sparkle",20)}</span>
      <div><p class="pg-kicker">Concert-surpriză${surprise ? " · anunțat de organizator" : ""}</p>
        <h3 id="pg-surprise-title">${surprise ? pageEsc(surprise.artist) : "Nu este niciun concert-surpriză disponibil momentan."}</h3>
        <p>${surprise ? `<span class="pg-dot"></span>${pageEsc(stages[surprise.stage].name)} · ${surprise.start}–${surprise.end}${surprise.genre ? " · "+pageEsc(surprise.genre) : ""}`
          : "Când organizatorul anunță unul, primești o notificare și apare aici, cu scena și ora."}</p></div>
      ${surprise ? `<div class="pg-surprise-actions"><button type="button" class="${state.saved.has("surprise") ? "secondary-button" : "primary-button"}" data-action="save" data-value="surprise">${icon("bookmark",15)}${state.saved.has("surprise") ? "Salvat" : "Salvează"}</button>
        <button type="button" class="text-button" data-place="${surprise.stage}">${icon("pin",15)} Scena</button></div>` : ""}
    </section>`;

  /* 3. Planul tău: the saved sets in order, with the walk between stages and whether it fits in the gap. Where you
     have actually been (your saved concerts and your photos, on the model) is in Amintiri · Seara mea. */
  let route = "";
  saved.forEach((show, index) => {
    const stageTone = festivalPlaces[show.stage].color;
    route += `<li class="pg-step" style="--tone:${stageTone}">
        <time>${show.start}</time>
        <button type="button" class="pg-step-card" data-pg="show" data-id="${show.id}"><strong>${pageEsc(show.name)}</strong><small>${pageEsc(stages[show.stage].name)} · până la ${show.end}</small></button>
        ${statusPill(show.status)}
      </li>`;
    const next = saved[index+1];
    if (!next) return;
    const walk = show.stage===next.stage ? null : festivalModel.routeBetween(show.stage, next.stage, venue);
    const gap = minutes(next.start)-minutes(show.end);
    const need = walk ? walk.minutes : 0;
    const fits = gap>=need;
    route += `<li class="pg-walk${fits ? "" : " is-tight"}">${icon(walk ? "route" : "clock",15)}
        <span>${walk ? need+" min pe jos până la "+pageEsc(stages[next.stage].name) : "Rămâi la aceeași scenă"}</span>
        <b>${gap<0 ? "se suprapun cu "+(-gap)+" min" : fits ? "ai "+gap+" min pauză" : "pleacă cu "+(need-gap)+" min mai devreme"}</b></li>`;
  });
  const plan = `<section class="pg-plan" aria-labelledby="pg-plan-title">
      <div class="pg-head"><h2 id="pg-plan-title">Planul <em>tău.</em></h2>
        <button type="button" class="secondary-button pg-been" data-nav="memories" data-mem="mine">${icon("pin",15)}Pe unde ai fost</button></div>
      ${saved.length ? `<ol class="pg-steps">${route}</ol>` : `<p class="pg-empty">Salvează concertele la care vrei să ajungi (din orar, cu „Adaugă în planul tău”): le pui aici în ordine, cu cât mergi pe jos între scene și dacă ai timp.</p>`}
    </section>`;

  nodes["standalone-content"].innerHTML = `<div class="pg">
    <section class="pg-now-section" aria-labelledby="pg-now-title">
      <div class="pg-head"><h2 id="pg-now-title">Acum pe <em>scenă.</em></h2></div>
      ${programOnPhone() ? `<ul class="pg-now-list">${liveRows}</ul>` : `<div class="pg-live">${liveCards}</div>`}
    </section>
    <div class="pg-notices">${surpriseBlock}${changesBlock}</div>
    <section class="pg-grid-section" aria-labelledby="pg-grid-title">
      <div class="pg-head"><h2 id="pg-grid-title">Orarul <em>serii.</em></h2></div>
      ${programOnPhone() ? phoneGrid : `<div class="pg-board">${timeline}${detail}</div>`}
    </section>
    ${plan}
  </div>`;
  if (state.filter==="saved") document.getElementById("pg-plan-title")?.scrollIntoView({ block:"start" });
}

/* Un clic pe un concert din orar îl alege în panoul din dreapta. */
document.addEventListener("click", event => {
  const button = event.target.closest('[data-pg="show"]');
  if (!button) return;
  if (programOnPhone()) return openProgramDetail(button.dataset.id);
  pageState.show = button.dataset.id;
  renderStandalone();
  document.querySelector(`.pg-set[data-id="${button.dataset.id}"]`)?.focus({ preventScroll:true });
});

/* Pe telefon: scena aleasă deasupra orarului. */
document.addEventListener("change", event => {
  if (event.target.id!=="pg-stage") return;
  pageState.stage = event.target.value;
  renderStandalone();
  document.getElementById("pg-stage")?.focus({ preventScroll:true });
});

/* „Pe unde ai fost” (din Planul tău) deschide Amintiri direct la Seara mea; rulează înaintea navigării (capture). */
document.addEventListener("click", event => {
  const button = event.target.closest("[data-mem]");
  if (button) pageState.memView = button.dataset.mem;
}, true);
