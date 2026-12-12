"use strict";

/* Cozile live pe telefon (mobile.html): Mai multe → Cozi acum, plus filtrul „Cozi” de pe hartă.
   - Cea mai bună alegere de lângă tine, pentru fiecare fel de loc (bar, mâncare, toalete, apă, cashless, merch, intrări):
     drumul de unde ești + coada.
   - Lista completă, cu nivelul (mică / medie / mare) și de unde vine valoarea (organizator, senzori, participanți, estimare).
   - „Cât ai stat?”: un raport din două atingeri, care ajută pe toată lumea.
   Calculul: backend/cozi/cozi.js. Datele: backend/cozi/cozi-api.js. Stilul: frontend/cozi/cozi.css.
   mobile.js îl pornește: window.vsPhoneQueues(phone) → { view, click, mapMarkers, point, name, tile }. */
window.vsPhoneQueues = phone => {
  const { esc, ico, openSheet, closeSheet, sheetHead, toast } = phone;
  const Q = vsQueues;
  const ui = { kind: "all", sending: false };
  let list = Q.estimate({ festival: phone.festival });
  let loaded = false;

  async function load() {
    if (typeof vsApi !== "function") return;
    try {
      const response = await vsApi("/api/queues", { body: { demand: phone.demand() } });
      if (response.ok) { list = (await response.json()).places; loaded = true; }
    } catch { /* rămâne estimarea */ }
  }
  const from = () => phone.spots[phone.here()];
  const byId = id => list.find(place => place.id === id);
  const minutesText = n => n === 0 ? "fără coadă" : `${n} min`;
  const pill = place => { const level = Q.level(place.minutes); return `<span class="q-pill" style="--c:${level.color}">${minutesText(place.minutes)}</span>`; };

  function row(place) {
    return `<li class="q-row">
      <span class="q-icon" style="--c:${Q.level(place.minutes).color}">${ico(Q.KINDS[place.kind].icon, 17)}</span>
      <span class="q-who"><b>${esc(place.name)}</b><small>${place.walk} min de mers · ${esc(Q.sourceText(place))}</small></span>
      ${pill(place)}
      <span class="q-actions">
        <button type="button" class="m-btn is-ghost is-small" data-act="q-go" data-id="${place.id}" aria-label="Drumul spre ${esc(place.name)}">${ico("route", 15)}</button>
        <button type="button" class="m-btn is-ghost is-small" data-act="q-report" data-id="${place.id}">Cât ai stat?</button>
      </span></li>`;
  }
  function view() {
    const sorted = Q.nearest(list, from(), "");
    const kinds = Object.keys(Q.KINDS);
    const best = kinds.map(kind => Q.nearest(list, from(), kind)[0]).filter(Boolean);
    const shown = ui.kind === "all" ? sorted : Q.nearest(list, from(), ui.kind);
    const liveCount = list.filter(place => place.source !== "estimare").length;
    return `<div><h1 class="m-title">Cozile <em>acum</em></h1>
        <p class="m-lead">Cea mai scurtă coadă de lângă ${esc(phone.spotName(phone.here()))}, cu tot cu drum.</p></div>
      <div class="m-chips" role="group" aria-label="Ce cauți">
        <button type="button" class="m-chip" data-act="q-kind" data-id="all" aria-pressed="${ui.kind === "all"}">Toate</button>
        ${kinds.map(kind => `<button type="button" class="m-chip" data-act="q-kind" data-id="${kind}" aria-pressed="${ui.kind === kind}">${esc(Q.KINDS[kind].name)}</button>`).join("")}
      </div>
      ${ui.kind === "all" ? `<div class="q-best m-stagger">${best.map(place => `
        <button type="button" class="q-best-card" data-act="q-kind" data-id="${place.kind}" style="--c:${Q.level(place.minutes).color}">
          <span class="q-best-top">${ico(Q.KINDS[place.kind].icon, 15)} ${esc(Q.KINDS[place.kind].plural)}</span>
          <b>${minutesText(place.minutes)}</b>
          <small>${esc(place.name)} · ${place.walk} min de mers</small>
        </button>`).join("")}</div>` : ""}
      <ul class="q-list">${shown.map(row).join("")}</ul>
      <p class="m-meta">${liveCount ? `${liveCount} ${liveCount === 1 ? "loc are" : "locuri au"} valori live. ` : "Valorile sunt estimări până vin rapoartele. "}Ai stat la o coadă? Spune cât: ajuți pe toată lumea.</p>`;
  }
  function openReport(id) {
    const place = byId(id);
    if (!place) return;
    openSheet(`${sheetHead(place.name, "Cât ai stat la coadă?")}
      <p class="m-meta">Acum: ${minutesText(place.minutes)} (${esc(Q.sourceText(place))}). Raportul tău contează 20 de minute.</p>
      <div class="q-choices">${Q.CHOICES.map(([minutes, label]) => `<button type="button" class="m-btn is-ghost" data-act="q-send" data-id="${place.id}" data-min="${minutes}" ${ui.sending ? "disabled" : ""}>${label}</button>`).join("")}</div>
      <button type="button" class="m-btn" data-act="q-go" data-id="${place.id}">${ico("route", 17)}Arată drumul</button>`);
  }
  async function send(id, minutes) {
    if (ui.sending) return;
    if (!window.vsAuth?.user) { closeSheet(); return toast("Intră în cont ca să trimiți coada."); }
    ui.sending = true;
    try {
      const response = await vsApi(`/api/queues/${encodeURIComponent(id)}/report`, { method: "POST", body: JSON.stringify({ minutes, demand: phone.demand() }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error);
      list = result.places || list;
      closeSheet();
      toast("Mulțumim! Coada e actualizată pentru toți.");
    } catch (error) { toast(error.message || "Raportul nu s-a trimis."); }
    ui.sending = false;
    phone.render();
  }
  /* Pe hartă (filtrul „Cozi”): fiecare loc cu minutele lui, în culoarea nivelului. */
  function mapMarkers() {
    return list.map(place => `<button type="button" class="m-spot q-spot" style="--x:${place.x};--y:${place.y};--c:${Q.level(place.minutes).color}"
      data-act="q-open" data-id="${place.id}" aria-label="${esc(place.name)}: coadă ${minutesText(place.minutes)}"><i></i><span>${place.minutes}′ · ${esc(Q.KINDS[place.kind].name)}</span></button>`).join("");
  }
  function click(act, target) {
    const id = target.dataset.id;
    switch (act) {
      case "q-kind": ui.kind = id === "all" || Q.KINDS[id] ? id : "all"; return phone.render();
      case "q-report": return openReport(id);
      case "q-open": return openReport(id);
      case "q-send": return send(id, Number(target.dataset.min));
      case "q-go": closeSheet(); return phone.goToSpot(id);
    }
  }
  /* Textul de pe dala din Mai multe: cea mai liberă toaletă de lângă tine. */
  function tile() {
    const wc = Q.nearest(list, from(), "toilet")[0];
    return wc ? `Toalete: ${minutesText(wc.minutes)} · ${wc.walk} min` : "Baruri, mâncare, toalete";
  }

  let timer = 0;
  window.addEventListener("vs-live", event => {
    if (!["queues", "queueReports"].includes(event.detail?.name)) return;
    clearTimeout(timer);
    timer = setTimeout(async () => { await load(); if (phone.showing()) phone.render(); }, 300);
  });
  setInterval(async () => { if (!document.hidden) { await load(); if (phone.showing()) phone.render(); } }, 60000);
  window.vsAuth?.ready.then(load).then(() => { if (phone.showing()) phone.render(); });

  /* Cel mai bun loc de un anumit fel, cu drum și coadă (Trusa: „Apă și odihnă”). */
  const nearest = kind => Q.nearest(list, from(), kind)[0] || null;
  return { view, click, mapMarkers, tile, nearest, point: id => byId(id), name: id => byId(id)?.name || "" };
};
