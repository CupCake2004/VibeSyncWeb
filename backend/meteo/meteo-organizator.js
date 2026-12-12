"use strict";

/* Vremea în panoul organizatorului (site, rolul organizator): prognoza pentru Costinești, alertele propuse din prognoză
   („Folosește” completează formularul) și trimiterea alertei meteo către toți participanții, cu pauză pe scene dacă e
   nevoie. Participanții o văd ca bandă sus pe telefon, cu push. Datele: backend/meteo/meteo-api.js.
   organizer-dashboard.js cheamă weatherBox() când desenează panoul. */
const orgWeather = { loaded:false, forecast:null, alert:null, risks:[], sending:false, error:"",
  draft:{ kind:"storm", level:"pericol", title:"", text:"", stages:[] } };

async function loadOrgWeather() {
  try {
    const response = await vsApi("/api/weather");
    const data = response.ok ? await response.json() : {};
    Object.assign(orgWeather, { loaded:true, forecast:data.forecast || null, alert:data.alert || null, risks:data.risks || [] });
  } catch { Object.assign(orgWeather, { loaded:true }); }
  if (state.role==="organizer" && state.page==="dashboard" && !document.activeElement?.closest?.("#od-weather-form")) renderOrgDashboard();
}

function weatherBox() {
  if (typeof vsWeather==="undefined") return "";
  if (!orgWeather.loaded) loadOrgWeather();
  const W = vsWeather, f = orgWeather.forecast, alert = orgWeather.alert, draft = orgWeather.draft;
  const kind = W.KINDS[draft.kind] || W.KINDS.other;
  const now = f?.now;
  return `<section class="od-box" id="od-weather" tabindex="-1">
      <div class="od-box-head"><h3>${icon("compass",17)} Vremea și alerte meteo</h3>
        ${alert ? `<button type="button" class="secondary-button" data-action="od-weather-retract" data-value="${esc(alert.id)}">Retrage alerta</button>` : ""}</div>
      ${alert ? `<div class="od-weather-active" style="--c:${W.LEVELS[alert.level]?.color}"><span style="font-size:26px">${(W.KINDS[alert.kind] || W.KINDS.other).emoji}</span>
          <div><b>${esc(alert.title)}</b> · ${esc(W.LEVELS[alert.level]?.label || "")}<br><small>${esc(alert.text)}${alert.stages?.length ? " · pauză pe "+alert.stages.map(id => stages[id]?.name || id).join(", ") : ""}
          · trimisă la ${new Date(alert.sentAt).toLocaleTimeString("ro-RO",{hour:"2-digit",minute:"2-digit"})}</small></div></div>` : ""}
      ${!orgWeather.loaded ? '<p class="od-empty">Se încarcă prognoza…</p>' : now && now.temp!==null ? `
        <div class="od-weather-now"><span style="font-size:30px">${now.emoji}</span><b>${now.temp}°</b>
          <span>${esc(now.label)} · se simt ${now.feels ?? now.temp}° · vânt ${now.wind} km/h, rafale ${now.gusts} km/h · UV ${now.uv}</span></div>
        <div class="od-weather-hours">${f.hours.slice(1, 10).map(hour => `<span><small>${hour.time}</small>${hour.emoji}<b>${hour.temp}°</b><small>${hour.rain}% · ${hour.gusts} km/h</small></span>`).join("")}</div>`
        : '<p class="od-empty">Prognoza nu e disponibilă acum (Open-Meteo nu răspunde).</p>'}
      ${orgWeather.risks.length ? `<h4>Propuse din prognoză</h4><div class="od-risks">${orgWeather.risks.map((risk, index) => `
        <div class="od-risk" style="--c:${W.LEVELS[risk.level].color}"><span><b>${W.KINDS[risk.kind].emoji} ${esc(risk.title)} · ${W.LEVELS[risk.level].label}</b><small>${esc(risk.why)}</small></span>
          <button type="button" class="secondary-button" data-action="od-weather-use" data-value="${index}">Folosește</button></div>`).join("")}</div>`
        : orgWeather.loaded && now ? '<p class="od-empty">Prognoza nu cere nicio alertă în următoarele 3 ore.</p>' : ""}
      <form id="od-weather-form" class="od-form">
        <label>Ce e<select name="kind">${Object.entries(W.KINDS).map(([id, item]) => `<option value="${id}"${id===draft.kind ? " selected" : ""}>${item.emoji} ${item.name}</option>`).join("")}</select></label>
        <label>Nivel<select name="level">${Object.entries(W.LEVELS).map(([id, item]) => `<option value="${id}"${id===draft.level ? " selected" : ""}>${item.label}</option>`).join("")}</select></label>
        <label class="od-wide">Titlu<input name="title" maxlength="60" value="${esc(draft.title || kind.title)}" required></label>
        <label class="od-wide">Ce trebuie să facă oamenii<input name="text" maxlength="240" value="${esc(draft.text || kind.text)}"></label>
        <fieldset class="od-wide od-stage-picks"><legend>Pauză pe scene (opțional)</legend>${Object.entries(stages).map(([id, stage]) =>
          `<label><input type="checkbox" name="stages" value="${id}"${draft.stages.includes(id) ? " checked" : ""}> ${stage.name}</label>`).join("")}</fieldset>
        <p class="od-error" role="alert"${orgWeather.error ? "" : " hidden"}>${esc(orgWeather.error)}</p>
        <button type="submit" class="primary-button"${orgWeather.sending ? " disabled" : ""}>${icon("send",15)}${alert ? "Înlocuiește și trimite" : "Trimite alerta tuturor"}</button>
      </form>
      <p class="od-empty">Participanții o văd sus pe telefon, pe orice ecran, cu vibrație și notificare. Prognoza vine de la Open-Meteo, pentru ${esc(W.PLACE.name)}.</p>
    </section>`;
}

document.addEventListener("click", event => {
  const target = event.target.closest('[data-action^="od-weather-"]');
  if (!target) return;
  const { action, value } = target.dataset;
  if (action==="od-weather-use") {
    const risk = orgWeather.risks[Number(value)];
    if (!risk) return;
    orgWeather.draft = { kind:risk.kind, level:risk.level, title:risk.title, text:risk.text, stages:risk.level==="pericol" && ["storm","wind"].includes(risk.kind) ? Object.keys(stages) : [] };
    renderOrgDashboard();
    document.querySelector('#od-weather-form [name="title"]')?.focus();
  } else if (action==="od-weather-retract") {
    target.disabled = true;
    vsApi("/api/weather/"+encodeURIComponent(value)+"/retract", { method:"POST" })
      .then(async response => { if (!response.ok) throw new Error((await response.json()).error); showToast("Alerta meteo a fost retrasă."); })
      .catch(error => showToast(error.message || "Nu s-a putut retrage."))
      .finally(loadOrgWeather);
  }
});

/* Felul ales schimbă textul propus (dacă nu l-ai scris tu). */
document.addEventListener("change", event => {
  const form = event.target.closest?.("#od-weather-form");
  if (!form || event.target.name!=="kind") return;
  const kind = vsWeather.KINDS[event.target.value];
  orgWeather.draft.kind = event.target.value;
  form.elements.title.value = kind.title;
  form.elements.text.value = kind.text;
});

document.addEventListener("submit", async event => {
  if (event.target.id!=="od-weather-form") return;
  event.preventDefault();
  const form = new FormData(event.target);
  const body = { kind:form.get("kind"), level:form.get("level"), title:form.get("title"), text:form.get("text"), stages:form.getAll("stages") };
  orgWeather.draft = { ...body };
  orgWeather.sending = true; orgWeather.error = "";
  renderOrgDashboard();
  try {
    const response = await vsApi("/api/weather", { method:"POST", body:JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    showToast("Alerta meteo a plecat la toți participanții.");
    orgWeather.draft = { kind:"storm", level:"pericol", title:"", text:"", stages:[] };
  } catch (error) { orgWeather.error = error.message || "Alerta nu s-a trimis."; }
  orgWeather.sending = false;
  await loadOrgWeather();
});

addEventListener("vs-live", event => { if (event.detail?.name==="weatherAlerts") loadOrgWeather(); });
setInterval(() => { if (state.role==="organizer" && state.page==="dashboard" && !document.hidden) loadOrgWeather(); }, 5 * 60 * 1000);
