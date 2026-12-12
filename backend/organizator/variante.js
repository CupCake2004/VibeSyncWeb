"use strict";

/* Organizatorul: comparația variantelor când mută sau anulează un concert, publicarea modificării și fluxul de public. */

function resetVariants() {
  const show = showById(state.organizerShow);
  const proposedTime = timeAt(minutes(show.start)+20);
  state.variants = [
    {stage:show.stage,start:show.id==="luna" && show.start==="20:00" ? "20:40" : proposedTime,cancelled:false},
    {stage:show.stage==="main" ? "orbit" : "main",start:proposedTime,cancelled:false},
  ];
  state.variant = 0;
}

function organizerPanel() {
  const show = showById(state.organizerShow);
  const editable = allShows().filter(item=>item.id!==surpriseShow.id && item.start>clock);
  const selected = describeVariant(state.variants[state.variant]);
  return `${panelHead("Organizator","Modifică programul","sliders")}
    <label class="select-label">Concert<select id="organizer-show">${editable.map(item=>`<option value="${item.id}" ${item.id===show.id ? "selected" : ""}>${item.start} · ${item.name}</option>`).join("")}</select></label>
    <h3 class="section-label">Variante propuse</h3>
    <div>${state.variants.map((proposal,index)=>`
      <button class="variant" type="button" data-action="variant" data-value="${index}" aria-pressed="${index===state.variant}"><b>${"AB"[index]}</b><span><strong>${proposal.cancelled ? "Anulare" : stages[proposal.stage].name}</strong><small>${describeVariant(proposal).collisions?.length ?? 0} suprapuneri pe scenă</small></span><b>${proposal.cancelled ? "—" : proposal.start || "—"}</b></button>`).join("")}</div>
    ${state.updates[show.id] ? `<p class="inline-note" style="margin-top:10px">${show.name} · ${show.cancelled ? "Anulat" : "Publicat la "+show.start}</p>` : ""}
    <div class="panel-footer">${button("compare","Compară impactul","secondary-button","sliders")}
    ${selected.valid ? button("publish-preview","Publică varianta "+"AB"[state.variant],"primary-button","bell") : `<p class="detail-copy">${selected.reason}</p>`}</div>`;
}

function organizerSchedule() {
  return `<div class="organizer-schedule">${Object.entries(stages).map(([id,stage])=>`
    <section class="stage-column"><h3 style="color:${festivalPlaces[id].color}">${stage.name}</h3>${festivalModel.showsWith(state.updates,liveSurprise()).filter(show=>show.stage===id).map(show=>showCard(show,true,true)).join("")}</section>`).join("")}</div>`;
}

function describeVariant(proposal) {
  const original = showById(state.organizerShow);
  return festivalModel.describeProposal(original,proposal,festivalModel.showsWith(state.updates,liveSurprise()),conditions(),state.saved.has(original.id));
}

function variantCard(proposal,index) {
  const result = describeVariant(proposal);
  return `<article class="compare-card ${index===state.variant ? "is-selected" : ""}"><h3>Varianta ${"AB"[index]} · ${showById(state.organizerShow).name}</h3>
    <div class="variant-fields"><label class="select-label">Modificare<select data-proposal="${index}" data-field="cancelled"><option value="false" ${!proposal.cancelled ? "selected" : ""}>Reprogramează</option><option value="true" ${proposal.cancelled ? "selected" : ""}>Anulează</option></select></label>
      ${proposal.cancelled ? "" : `<label class="select-label">Ora propusă<input type="time" min="${timeAt(minutes(clock)+1)}" value="${proposal.start}" data-proposal="${index}" data-field="start"></label>
      <label class="select-label">Scena propusă<select data-proposal="${index}" data-field="stage">${Object.entries(stages).map(([id,stage])=>`<option value="${id}" ${id===proposal.stage ? "selected" : ""}>${stage.name}</option>`).join("")}</select></label>`}</div>
    ${result.next ? `<div class="vr-metrics">
      <div class="vr-tile is-wide"><small>Program rezultat</small><strong>${result.next.cancelled ? "Concert anulat" : result.next.start+"–"+result.next.end}</strong><span>${result.next.cancelled ? "Nu mai apare în program" : stages[result.next.stage].name}</span></div>
      <div class="vr-tile ${result.collisions.length ? "is-bad" : "is-good"}"><small>Suprapuneri</small><strong>${result.collisions.length}</strong><span>${result.collisions.map(show=>show.name).join(", ") || "Scena e liberă"}</span></div>
      <div class="vr-tile ${result.addedConflicts.length ? "is-bad" : "is-good"}"><small>Conflicte noi</small><strong>${result.addedConflicts.length}</strong><span>${result.addedConflicts.map(show=>show.name).join(", ") || "Niciun traseu afectat"}</span></div>
      <div class="vr-tile ${result.affected ? "is-bad" : "is-good"}"><small>Programe afectate</small><strong>${count(result.affected)}</strong><span>din ${count(result.saved)} care l-au salvat</span></div>
    </div>
    <p class="vr-notice">${icon("bell",16)}<span><small>Ce primesc participanții</small>${result.notice}</span></p>` : ""}
    <div class="panel-footer">${result.valid ? button("publish-variant","Publică varianta "+"AB"[index],"primary-button","bell",String(index)) : `<p class="detail-copy">${result.reason}</p>`}</div></article>`;
}

function openPublish() {
  const chosen = state.variants[state.variant];
  const result = describeVariant(chosen);
  if (!result.valid) return;
  openDialog("Organizator","Publică varianta "+"AB"[state.variant],`
    <p class="detail-copy">Participanții vor vedea ora actualizată și notificarea în interfața demo.</p>
    <p class="inline-note">${result.notice}</p><dl class="detail-list"><div><dt>Program nou</dt><dd>${result.next.cancelled ? "Concert anulat" : result.next.start+"–"+result.next.end+" · "+stages[result.next.stage].name}</dd></div>
      <div><dt>Itinerarii afectate</dt><dd>${count(result.affected)} din ${count(result.saved)}</dd></div></dl>
    <label class="select-label">Ce oferi participanților cu bilet plătit<select id="publish-offer">${Object.entries(offers).map(([id,offer])=>`<option value="${id}" ${id===(result.next.cancelled ? "credit" : "none") ? "selected" : ""}>${offer.label}</option>`).join("")}</select></label>
    ${dialogActions(button("close-dialog","Renunță","secondary-button"),button("publish","Publică modificarea","primary-button","bell"))}`);
}

function publish() {
  const chosen = state.variants[state.variant];
  const result = describeVariant(chosen);
  if (!result.valid) return;
  const before = showById(state.organizerShow);
  state.updates[before.id] = result.next;
  const after = showById(before.id);
  const offer = document.getElementById("publish-offer")?.value;
  state.changes.push({key:"change-"+(state.changes.length+1),before,after,offer:offers[offer] ? offer : "none"});
  if (state.route?.source===before.id || state.route?.alternative===before.id) state.route = null;
  persistDemo();
  resetVariants();
  nodes.dialog.close();
  render();
  window.scrollTo(0,0);
  showToast(after.cancelled ? "Anularea a fost publicată în demo." : "Modificare publicată în programul demonstrativ.");
}

function editShow(id) {
  state.organizerShow = id;
  resetVariants();
  switchPage("map");
}

function changeDemand(demand) {
  state.demand = demand;
  state.crowd = true;
  if (state.route) {
    const route = festivalModel.routeBetween(state.route.from,state.route.to,conditions());
    state.route = {...state.route,...route,
      arrival:state.route.departure ? timeAt(minutes(state.route.departure)+route.minutes) : undefined};
  }
  persistDemo();
  refreshLive();
  if (state.page==="dashboard" && typeof renderOrgDashboard==="function") renderOrgDashboard();
  else { renderMap(); renderPanel(); renderSecondary(); }
  document.getElementById("demand")?.focus({preventScroll:true});
}
