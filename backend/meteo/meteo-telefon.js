"use strict";

/* Vremea și alertele meteo pe telefon (mobile.html).
   - Alerta trimisă de organizator: o bandă colorată sus, pe orice ecran (info / atenție / pericol), cu vibrație și
     notificare când vine; un tap deschide detaliile și drumul spre adăpost sau spre apă.
   - Vremea de acum și orele următoare: cardul din Acasă.
   Datele: backend/meteo/meteo-api.js. Textele și pragurile: backend/meteo/meteo.js. Stilul: frontend/meteo/meteo.css.
   mobile.js îl pornește: window.vsPhoneWeather(phone) → { banner, card, alerts, alertKey, click }. */
window.vsPhoneWeather = phone => {
  const { esc, ico, openSheet, closeSheet, sheetHead, toast } = phone;
  const W = vsWeather;
  const SEEN = "vibesync-weather-seen";
  let data = { forecast: null, alert: null };
  let loading = true;
  const seen = () => { try { return localStorage.getItem(SEEN) || ""; } catch { return ""; } };
  const buzz = pattern => { try { navigator.userActivation?.hasBeenActive && navigator.vibrate?.(pattern); } catch {} };
  const time = iso => iso ? new Date(iso).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }) : "";

  async function load() {
    if (typeof vsApi !== "function") return;
    try {
      const response = await vsApi("/api/weather");
      if (!response.ok) return;
      const next = await response.json();
      const fresh = next.alert && next.alert.id !== seen();
      data = { ...next, forecast: next.forecast || data.forecast };
      if (fresh) {
        try { localStorage.setItem(SEEN, next.alert.id); } catch {}
        const kind = W.KINDS[next.alert.kind] || W.KINDS.other;
        buzz(next.alert.level === "pericol" ? [300, 120, 300, 120, 500] : [180, 80, 180]);
        toast(`${kind.emoji} ${next.alert.title}`);
        if ("Notification" in window && Notification.permission === "granted") {
          try { new Notification(`${kind.emoji} ${next.alert.title}`, { body: next.alert.text, icon: "assets/app/icon-192.png", tag: "weather-" + next.alert.id }); } catch {}
        }
      }
    } catch { /* fără rețea: rămâne ce era */ }
  }

  async function loadForecast() {
    const forecast = await window.vsWeatherForecast?.().catch(() => null);
    if (forecast) data.forecast = forecast;
    loading = false;
    phone.refresh();
  }

  function refreshWeather() {
    loadForecast();
    load().then(() => phone.refresh());
  }

  const alert = () => data.alert;
  function banner() {
    const item = alert();
    if (!item) return "";
    const kind = W.KINDS[item.kind] || W.KINDS.other;
    return `<button type="button" class="wx-banner is-${esc(item.level)}" data-act="wx-open" role="alert">
      <span class="wx-emoji" aria-hidden="true">${kind.emoji}</span>
      <span class="wx-text"><b>${esc(W.LEVELS[item.level]?.label || "")} · ${esc(item.title)}</b>${item.text ? `<small>${esc(item.text)}</small>` : ""}</span>
      ${ico("chevron", 16)}</button>`;
  }
  /* Unde să mergi: la furtună, vânt sau ploaie spre zona acoperită; la caniculă spre apa gratuită. */
  const refuge = kind => ["heat", "uv"].includes(kind) ? { id: "water-center", label: "Drumul spre apa gratuită" }
    : ["storm", "wind", "rain"].includes(kind) ? { id: "food", label: "Drumul spre zona acoperită" } : null;
  function details() {
    const item = alert();
    if (!item) return;
    const kind = W.KINDS[item.kind] || W.KINDS.other;
    const go = refuge(item.kind);
    openSheet(`${sheetHead(item.title, `<span style="color:${W.LEVELS[item.level]?.color}">${kind.emoji} Alertă meteo · ${esc(W.LEVELS[item.level]?.label || "")}</span>`)}
      ${item.text ? `<p class="m-meta">${esc(item.text)}</p>` : ""}
      ${item.stages?.length ? `<div class="m-pause"><b>Pauză pe ${item.stages.length === 1 ? "scenă" : "scene"}</b><span>${item.stages.map(id => esc(phone.spotName(id))).join(", ")}. Concertele reîncep când trece pericolul.</span></div>` : ""}
      <p class="m-meta">Trimisă de organizator la ${esc(time(item.sentAt))}. Urgență gravă? Sună la 112.</p>
      ${go ? `<button type="button" class="m-btn" data-act="wx-go" data-id="${go.id}">${ico("route", 17)}${go.label}</button>` : ""}
      <button type="button" class="m-btn is-ghost" data-act="close">Am înțeles</button>`);
  }
  function alerts() {
    const item = alert();
    if (!item) return [];
    const kind = W.KINDS[item.kind] || W.KINDS.other;
    return [`<article class="m-card wx-card is-${esc(item.level)}">
      <span class="m-kicker">${kind.emoji} Alertă meteo · ${esc(W.LEVELS[item.level]?.label || "")} · ${esc(time(item.sentAt))}</span>
      <p class="m-name">${esc(item.title)}</p>
      ${item.text ? `<p class="m-meta">${esc(item.text)}</p>` : ""}
      <button type="button" class="m-link" data-act="wx-open">Ce fac acum ${ico("chevron", 14)}</button></article>`];
  }
  const alertKey = () => alert() ? "weather:" + alert().id : "";

  /* Cardul din Acasă: acum și următoarele 6 ore. */
  function card() {
    const forecast = data.forecast;
    if (!forecast?.now || forecast.now.temp === null) {
      const message = loading ? "Se încarcă prognoza…" : `Prognoza pentru ${esc(W.PLACE.name)} nu e disponibilă acum.`;
      return `<article class="m-card wx-now is-empty"><p class="m-meta" role="status">${ico("compass", 15)} ${message}</p></article>`;
    }
    const now = forecast.now;
    return `<article class="m-card wx-now">
      <div class="wx-now-top">
        <span class="wx-big" aria-hidden="true">${now.emoji}</span>
        <div><p class="wx-temp">${now.temp}°</p><p class="m-meta">${esc(now.label)} · ${esc(forecast.place)}</p></div>
      </div>
      <details class="wx-details">
      <summary>Prognoza pe ore ${ico("down", 16)}</summary>
      <dl class="m-facts wx-facts">
        <div><dt>Se simt</dt><dd>${now.feels ?? now.temp}°</dd></div>
        <div><dt>Vânt</dt><dd>${now.wind} km/h</dd></div>
        <div><dt>Rafale</dt><dd>${now.gusts} km/h</dd></div>
        <div><dt>UV</dt><dd>${now.uv}</dd></div>
      </dl>
      <ol class="wx-hours" aria-label="Orele următoare">${forecast.hours.slice(1, 7).map(hour => `
        <li><small>${hour.time}</small><span aria-hidden="true">${hour.emoji}</span><b>${hour.temp}°</b><i>${hour.rain ? hour.rain + "%" : ""}</i></li>`).join("")}</ol>
            </details>
      ${forecast.stale ? '<p class="m-meta">Ultima prognoză salvată: fără internet acum.</p>' : ""}
    </article>`;
  }
  function click(act, target) {
    if (act === "wx-open") return details();
    if (act === "wx-go") { closeSheet(); return phone.goToSpot(target.dataset.id); }
  }

  let timer = 0;
  window.addEventListener("vs-live", event => {
    if (event.detail?.name !== "weatherAlerts") return;
    clearTimeout(timer);
    timer = setTimeout(async () => { await load(); phone.refresh(); }, 250);
  });
  setInterval(() => { if (!document.hidden) refreshWeather(); }, 10 * 60 * 1000);
  refreshWeather();

  /* Câte grade se simt acum, sau null fără prognoză (Trusa: „Apă și odihnă”). */
  const heat = () => data.forecast?.now?.feels ?? data.forecast?.now?.temp ?? null;
  return { banner, card, alerts, alertKey, click, heat };
};
