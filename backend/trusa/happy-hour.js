"use strict";

/* Happy Hour pentru organizator (panoul din index.html): când la un bar se stă peste 12 minute și altul e liber, panoul
   propune singur o ofertă pentru oamenii de lângă barul aglomerat. Pleacă abia când organizatorul apasă „Trimite”, pentru că
   reducerea costă bani. Cât e un SOS activ, propunerile sunt oprite.
   Tot aici: coada din Legea lui Little (T = N/λ): numeri oamenii din rând și câți sunt serviți pe minut.
   Datele: /api/vouchers (trusa-api.js) și /api/queues (cozi). organizer-dashboard.js cheamă happyHourBox(). */
const orgHappy = { loaded: false, list: [], counts: {}, sending: false, draft: { percent: 20, minutes: 30 }, little: { people: "", rate: "" } };
const HAPPY_LIMIT = 12;

async function loadOrgVouchers() {
  try {
    const response = await vsApi("/api/vouchers");
    orgHappy.list = response.ok ? await response.json() : [];
    for (const voucher of orgHappy.list) { const r = await vsApi(`/api/vouchers/${voucher.id}/count`, { method: "POST" }); if (r.ok) orgHappy.counts[voucher.id] = (await r.json()).count; }
    orgHappy.offline = !response.ok;
  } catch { orgHappy.offline = true; }
  orgHappy.loaded = true;
  if (state.role === "organizer" && state.page === "dashboard" && !document.activeElement?.closest?.("#od-happy")) renderOrgDashboard();
}
/* Cea mai mare coadă peste prag și cel mai bun loc liber de același fel: coadă mică și drum scurt. */
function happyProposal(places = orgQueues.places) {
  const drinks = places.filter(place => place.kind === "bar" || place.kind === "food");
  for (const busy of drinks.filter(place => place.minutes > HAPPY_LIMIT).sort((a, b) => b.minutes - a.minutes)) {
    const free = vsQueues.nearest(drinks.filter(place => place.id !== busy.id && place.minutes <= HAPPY_LIMIT / 2 && place.kind === busy.kind), busy, "")[0];
    if (free && busy.minutes - free.total >= 4) return { busy, free, saved: busy.minutes - free.total };
  }
  return null;
}
/* Zona de pe hartă cea mai apropiată de un bar: acolo sunt oamenii care primesc oferta. */
function happyZone(place) {
  const spots = typeof festivalSpots === "undefined" ? {} : festivalSpots.spots;
  return Object.keys(spots).sort((a, b) => vsKit.span(spots[a], place) - vsKit.span(spots[b], place))[0] || "main";
}
function happyHourBox() {
  if (typeof vsKit === "undefined" || typeof vsQueues === "undefined") return "";
  if (!orgHappy.loaded) { orgHappy.loaded = true; loadOrgVouchers(); }
  const unsure = orgSos.offline, sos = unsure || orgSos.list.some(item => item.status === "nou" || item.status === "echipa-trimisa");
  const tip = happyProposal(), places = orgQueues.places.filter(place => place.kind === "bar" || place.kind === "food"), { percent, minutes } = orgHappy.draft;
  const wait = vsKit.littleWait(Number(orgHappy.little.people), Number(orgHappy.little.rate));
  return `<section class="od-box" id="od-happy" tabindex="-1">
      <div class="od-box-head"><h3>${icon("ticket", 17)} Happy Hour · echilibrează cozile</h3><a class="secondary-button" href="harta-vie.html">Deschide Harta vie</a></div>
      ${orgHappy.list.length ? `<table class="od-table"><thead><tr><th>Ofertă activă</th><th>Cod</th><th>Luată de</th><th>Până la</th><th></th></tr></thead><tbody>${orgHappy.list.map(v => `<tr><th scope="row">${esc(v.title)}</th><td>${esc(v.code)}</td><td class="od-num">${orgHappy.counts[v.id] ?? "…"}</td><td>${new Date(v.until).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}</td><td class="od-act"><button type="button" class="secondary-button" data-action="od-happy-stop" data-value="${esc(v.id)}">Oprește</button></td></tr>`).join("")}</tbody></table>` : ""}
      ${sos ? `<p class="od-empty">${unsure ? "Propunerile sunt oprite: nu am putut verifica dacă există un SOS activ." : "Propunerile sunt oprite cât e un SOS activ: oamenii nu trebuie mutați acum."}</p>`
        : tip ? `<p class="od-empty"><b>Propunere:</b> la ${esc(tip.busy.name)} se stă ${tip.busy.minutes} min, iar la ${esc(tip.free.name)} doar ${tip.free.minutes} min (${tip.free.walk} min de mers). Cine se mută câștigă ${tip.saved} min.</p>
          <form id="od-happy-form" class="od-form"><input type="hidden" name="from" value="${esc(tip.busy.id)}"><input type="hidden" name="to" value="${esc(tip.free.id)}">
            <label>Reducere<select name="percent">${[10, 15, 20, 25, 30].map(v => `<option value="${v}" ${v === Number(percent) ? "selected" : ""}>${v}%</option>`).join("")}</select></label>
            <label>Cât ține<select name="minutes">${[15, 30, 45, 60].map(v => `<option value="${v}" ${v === Number(minutes) ? "selected" : ""}>${v} minute</option>`).join("")}</select></label>
            <button type="submit" class="primary-button" ${orgHappy.sending ? "disabled" : ""}>${icon("send", 15)}Trimite celor de lângă ${esc(tip.busy.name)}</button></form>`
        : `<p class="od-empty">Nicio propunere acum. Apare singură când la un bar se stă peste ${HAPPY_LIMIT} minute și altul e liber.</p>`}
      <h4>Coada din numărătoare (Legea lui Little)</h4>
      <form id="od-little-form" class="od-form">
        <label>Locul<select name="place">${places.map(place => `<option value="${place.id}" ${place.id === orgHappy.little.place ? "selected" : ""}>${esc(place.name)}</option>`).join("")}</select></label>
        <label>Oameni la rând<input name="people" type="number" min="0" max="2000" required value="${esc(orgHappy.little.people)}"></label>
        <label>Serviți pe minut<input name="rate" type="number" min="0.5" max="200" step="0.5" required value="${esc(orgHappy.little.rate)}"></label>
        <button type="submit" class="secondary-button">Calculează și trimite</button></form>
      <p class="od-empty">${wait === null ? "Așteptarea = oamenii din rând împărțiți la câți sunt serviți pe minut." : `Se așteaptă aproximativ ${Math.round(wait)} min. Valoarea a plecat la participanți.`}</p>
    </section>`;
}

document.addEventListener("click", event => {
  const target = event.target.closest('[data-action="od-happy-stop"]');
  if (!target) return;
  target.disabled = true;
  vsApi(`/api/vouchers/${encodeURIComponent(target.dataset.value)}/retract`, { method: "POST" })
    .then(async response => { if (!response.ok) throw new Error((await response.json()).error); showToast("Oferta a fost oprită."); })
    .catch(error => showToast(error.message || "Nu s-a putut opri.")).finally(loadOrgVouchers);
});
document.addEventListener("submit", async event => {
  if (event.target.id === "od-happy-form") {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target)), busy = orgQueues.places.find(place => place.id === data.from), free = orgQueues.places.find(place => place.id === data.to);
    if (!busy || !free || orgHappy.sending) return;
    orgHappy.sending = true; orgHappy.draft = { percent: data.percent, minutes: data.minutes };
    try {
      const response = await vsApi("/api/vouchers", { method: "POST", body: { from: happyZone(busy), to: free.id, toName: free.name, percent: data.percent, minutes: data.minutes } });
      if (!response.ok) throw new Error((await response.json()).error);
      showToast(`Oferta de ${data.percent}% la ${free.name} a plecat.`);
    } catch (error) { showToast(error.message || "Oferta nu s-a trimis."); }
    orgHappy.sending = false; document.activeElement?.blur?.();
    loadOrgVouchers();
  }
  if (event.target.id === "od-little-form") {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target)), wait = vsKit.littleWait(Number(data.people), Number(data.rate));
    orgHappy.little = data;
    if (wait === null) return;
    try {
      const response = await vsApi(`/api/queues/${encodeURIComponent(data.place)}`, { method: "POST", body: { minutes: Math.min(120, Math.round(wait)), demand: state.demand } });
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      orgQueues = { loaded: true, places: result.places };
    } catch (error) { orgHappy.little = { ...data, rate: "" }; showToast(error.message || "Coada nu s-a salvat."); }
    renderOrgDashboard();
  }
});
window.addEventListener("vs-live", event => { if (event.detail?.name === "vouchers" && state.role === "organizer" && state.page === "dashboard") loadOrgVouchers(); });
