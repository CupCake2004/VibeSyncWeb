"use strict";

/* Pagina Bilete (magazinul): abonament sau bilet de o zi (de o seară la NIBIRU), cu ziua aleasă, plata în rate și
   comparația categoriilor. Ofertele vin din backend/bilete/oferte.js, separate pe festival; „Cumpără” deschide panoul
   de cumpărare din dreapta (backend/bilete/plata.js). Demo, fără bani reali. */

const shopState = { mode:"pass", day:"", installments:false };

/* A real photo of the festival's model for each offer (the zone that offer is about), after the festival picked in
   the header; camping uses the camping close-up of the access map. The panel of the organizer uses it too. */
const SHOP_PHOTOS = {
  beach_please: { general:"img/master", gaplus:"img/entrance-front", gold:"img/main_stage-front", vip:"img/vip_zone-front", ultra:"assets/extra/ultra_vip_bp" },
  nibiru: { general:"img/master", fast:"img/entrance-front", gaplus:"img/entrance-front", front:"img/arena-front", gold:"img/arena-front", vip:"assets/extra/vip_nibiru", ultra:"assets/extra/ultra_vip_nibiru" },
};

const shopPhoto = (fest, id) => {
  if (id==="camp") return "assets/extra/camp_own.webp";
  const path = (SHOP_PHOTOS[fest.id] || SHOP_PHOTOS.beach_please)[id] || "img/master";
  return (path.startsWith("assets/") ? path : fest.base+path)+".webp";
};

const shopFestival = () => typeof pageFestival==="function" ? pageFestival() : { id:"beach_please", name:"Beach, Please!", base:"assets/macheta-bp/" };

/* Ziua aleasă pentru biletul de o zi: prima care nu e azi (la Beach, Please! azi e ultima zi), dacă nu s-a ales alta. */
function shopDay() {
  const days = ticketOffers.days;
  if (!days.some(day => day.id===shopState.day)) shopState.day = (days.find(day => !day.today) || days[0])?.id || "";
  return days.find(day => day.id===shopState.day);
}

function renderShopPage() {
  const offers = ticketOffers;
  const fest = shopFestival();
  const dayMode = shopState.mode==="day";
  const day = shopDay();
  const tiers = offers.tiers.filter(tier => !(dayMode && tier.passOnly));
  const compared = offers.tiers.filter(tier => !tier.passOnly);
  const priceOf = tier => offers.price(tier, shopState.mode, shopState.day);
  const unitOf = tier => tier.passOnly ? tier.unit : dayMode ? offers.day.unit : offers.pass.unit;
  const rates = shopState.installments && !dayMode;
  nodes["standalone-content"].innerHTML = `<div class="inf shop">
    <div class="shop-bar">
      <div class="inf-chips" role="group" aria-label="Tipul biletului">${[["pass", offers.pass.label], ["day", offers.day.label]].map(([id, label]) =>
        `<button type="button" class="inf-chip" data-shop="mode" data-id="${id}" aria-pressed="${shopState.mode===id}">${label}</button>`).join("")}</div>
      ${dayMode ? "" : `<label class="shop-toggle"><input type="checkbox" id="shop-rate"${shopState.installments ? " checked" : ""}><span aria-hidden="true"></span>Plătesc în 8 rate fără dobândă</label>`}
      <p class="shop-timer">${icon("clock",15)} Prețurile cresc în <b>2 zile 14 h</b></p>
    </div>
    ${dayMode ? `<nav class="wk-days shop-days" role="tablist" aria-label="Ziua">${offers.days.map(item => `<button type="button" role="tab" class="wk-tab${item.today ? " is-today" : ""}"
        data-shop="day" data-id="${item.id}" aria-selected="${item.id===shopState.day}"><b>${accEsc(item.label)}</b><span>${accEsc(item.date)}</span>
        <small>${accEsc(item.headliner)}</small>${item.today ? "<i>Azi</i>" : ""}</button>`).join("")}</nav>` : ""}
    <div class="shop-grid">${tiers.map((tier, index) => {
      const price = priceOf(tier);
      return `<article class="shop-card${tier.soldOut ? " is-sold" : ""}${tier.hot ? " is-hot" : ""}" style="--c:${tier.color};--i:${index}">
        <figure class="shop-photo"><img src="${shopPhoto(fest, tier.id)}" alt="${accEsc(tier.name)} · ${accEsc(fest.name)}, pe machetă" loading="lazy">
          ${tier.soldOut ? '<span class="shop-badge">Sold out</span>' : tier.hot ? '<span class="shop-badge is-hot">Cel mai ales</span>' : ""}
          <figcaption><h3>${accEsc(tier.name)}</h3></figcaption></figure>
        <p class="shop-price">${rates
          ? `<b>${count(Math.ceil(price/8))} lei</b><small>/ lună × 8</small>`
          : `<b>${count(price)} lei</b><small>/ ${unitOf(tier)}</small>`}</p>
        ${dayMode && day ? `<p class="shop-when">${icon("calendar",13)}${accEsc(day.weekday)}, ${accEsc(day.date)}${day.headliner ? ` · <b>${accEsc(day.headliner)}</b>` : ""}</p>` : ""}
        <ul>${tier.perks.map(perk => `<li>${icon("check",14)}${accEsc(offers.text(perk, shopState.mode))}</li>`).join("")}</ul>
        <button type="button" class="${tier.soldOut ? "secondary-button" : "primary-button"}" data-shop="buy" data-id="${tier.id}"${tier.soldOut ? " disabled" : ""}>${tier.soldOut ? "Epuizat" : icon("ticket",15)+"Cumpără"}</button>
      </article>`;
    }).join("")}</div>
    <header class="inf-now-head"><h2 class="inf-h2">Compară <em>biletele.</em></h2></header>
    <div class="shop-compare" role="table" aria-label="Comparația biletelor">
      <div class="shop-compare-row is-head" role="row"><span role="columnheader"></span>${compared.map(tier => `<span role="columnheader" class="${tier.hot ? "is-hot" : ""}" style="--c:${tier.color}">
        <i style="background-image:url('${shopPhoto(fest, tier.id)}')"></i><b>${accEsc(tier.name)}</b><small>${count(priceOf(tier))} lei</small></span>`).join("")}</div>
      ${offers.compare.map(([label, has]) => `<div class="shop-compare-row" role="row"><span role="rowheader">${accEsc(offers.text(label, shopState.mode))}</span>${compared.map(tier => `<span role="cell" class="${has.includes(tier.id) ? "is-yes" : "is-no"}${tier.hot ? " is-hot" : ""}" style="--c:${tier.color}">${has.includes(tier.id) ? icon("check",17) : "—"}</span>`).join("")}</div>`).join("")}
      <div class="shop-compare-row is-foot" role="row"><span role="rowheader">Diferența față de ${accEsc(compared[0].name)}</span>${compared.map(tier => `<span role="cell" class="${tier.hot ? "is-hot" : ""}" style="--c:${tier.color}">${tier.id===compared[0].id ? "—" : "+"+count(priceOf(tier)-priceOf(compared[0]))+" lei"}</span>`).join("")}</div>
    </div>
    <div class="inf-strip is-short">
      <div>${icon("user",18)}<b>Bilete cu nume</b></div>
      <div>${icon("reset",18)}<b>Upgrade oricând</b></div>
      <div>${icon("wallet",18)}<b>Cashless pe brățară</b></div>
    </div>
  </div>`;
}

/* Abonament / bilet de o zi, ziua, plata în rate; „Cumpără” deschide panoul de cumpărare. */
document.addEventListener("click", event => {
  const target = event.target.closest("[data-shop]");
  if (!target || target.disabled) return;
  const { shop, id } = target.dataset;
  if (shop==="mode") { shopState.mode = id; return renderShopPage(); }
  if (shop==="day") { shopState.day = id; return renderShopPage(); }
  if (shop==="buy" && typeof openCheckout==="function") return openCheckout(id);
});
document.addEventListener("change", event => {
  if (event.target.id==="shop-rate") { shopState.installments = event.target.checked; renderShopPage(); }
});
