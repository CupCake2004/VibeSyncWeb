"use strict";

/* Pagina Biletul meu: biletul cu cod, ziua pas cu pas, intrarea recomandată, nivelurile de acces. */

/* ===================================================== Biletul meu ===================================================== */
function renderTicketPage() {
  const fest = pageFestival();
  const ticket = tickets[state.ticket];
  const gold = state.ticket!=="general";
  /* Biletul tău plătit (cel cu cea mai bună zonă la festivalul ales), din contul de pe server. */
  const mine = window.vsPay?.bestTicket(fest.id) || null;
  const number = mine ? mine.id : "Fără bilet încă";
  const saved = allShows().filter(show=>state.saved.has(show.id) && !show.cancelled).sort((a, b)=>a.start.localeCompare(b.start));
  const day = [
    ["16:00", "Se deschid porțile", "Coada e cea mai scurtă în prima oră."],
    ["18:40", "Intri pe "+ticket.entry, "Scanezi biletul, primești brățara."],
    ...saved.map(show=>[show.start, show.name, stages[show.stage].name+" · până la "+show.end]),
    ["23:00", "Ultimul set al serii", "Navete spre Costinești din 15 în 15 minute."],
  ];
  const tiers = [["general", ["Toate scenele", "Câmpul principal", "Food Corner și zonele de relaxare"]],
                 ["gold", ["Tot ce are Accesul general", "Zona din fața scenei principale", "Intrare separată, coadă mai scurtă"]],
                 ["vip", ["Tot ce are Golden Circle", "Terasa înălțată de lângă scena principală", "Bar și toalete separate"]]];
  nodes["standalone-content"].innerHTML = `<div class="tk">
    <section class="tk-hero">
      <div class="tk-card-wrap">
        <button type="button" class="tk-card${gold ? " is-gold" : ""}" data-pg="flip" aria-pressed="false" aria-label="Biletul tău. Apasă ca să-l întorci">
          <span class="tk-face tk-front">
            <span class="tk-top"><span class="tk-brand">${pageEsc(fest.name)}</span><span class="tk-tag">BILET</span></span>
            <span class="tk-zone">${pageEsc(zones[state.ticket].name)}</span>
            <span class="tk-meta"><span><small>Data</small>${pageEsc(mine?.when || "7–11 iulie 2027 · Day 0–Day 4")}</span><span><small>Locul</small>Costinești</span>
              <span><small>Intrare</small>${pageEsc(ticket.entry)}</span><span><small>Titular</small>${pageEsc(mine?.holder || (typeof accountState!=="undefined" ? accountState.name : "") || "—")}</span></span>
            <span class="tk-bottom"><span class="tk-qr">${mine ? ticketQr(number) : ""}</span><span class="tk-number"><small>Nr. bilet</small>${number}</span></span>
            <span class="tk-holo" aria-hidden="true"></span>
          </span>
          <span class="tk-face tk-back">
            <span class="tk-top"><span class="tk-brand">Pe scurt</span><span class="tk-tag">${pageEsc(ticket.name)}</span></span>
            <span class="tk-rules">
              <span>${icon("check",14)} Brățara rămâne pe mână toată seara</span>
              <span>${icon("check",14)} Poți ieși și reintra o dată, până la 22:00</span>
              <span>${icon("check",14)} Sticlă și obiecte ascuțite: nu</span>
              <span>${icon("check",14)} Punct de prim ajutor lângă fiecare intrare</span>
            </span>
            <span class="tk-barcode" aria-hidden="true"></span>
          </span>
        </button>
      </div>
      <p class="tk-hint">${icon("reset",14)} Apasă pe bilet ca să-l întorci</p>
    </section>
    <section class="tk-day" aria-labelledby="tk-day-title">
      <div class="pg-head"><h2 id="tk-day-title">Ziua <em>ta.</em></h2><p>Din momentul în care intri, până la ultimul set.</p></div>
      <ol class="tk-steps">${day.map(([time, title, text], index) => `<li${index===1 ? ' class="is-key"' : ""}><time>${time}</time><span><strong>${pageEsc(title)}</strong><small>${pageEsc(text)}</small></span></li>`).join("")}</ol>
    </section>
    <section class="tk-gate">
      <img src="${fest.base}img/entrance-front.webp" alt="Intrarea festivalului pe machetă" loading="lazy">
      <div class="tk-gate-text"><p class="pg-kicker">${icon("door",14)} Pe aici intri</p><h3>${pageEsc(ticket.entry)}</h3>
        <p>${pageEsc(fest.spots.gateWhere)} Aici îți scanezi biletul și primești brățara.</p>
        <button type="button" class="secondary-button" data-place="gate">${icon("pin",15)} Vezi intrarea pe machetă</button></div>
    </section>
    <section class="tk-compare" aria-labelledby="tk-compare-title">
      <div class="pg-head"><h2 id="tk-compare-title">Ce <em>include.</em></h2><p>Biletul tău, lângă celelalte categorii.</p></div>
      <div class="tk-tiers">${tiers.map(([id, list]) => `
        <article class="tk-tier${id===state.ticket ? " is-mine" : ""}${id!=="general" ? " is-gold" : ""}">
          ${id===state.ticket ? '<span class="tk-mine">Biletul tău</span>' : ""}
          <h3>${pageEsc(tickets[id].name)}</h3><p class="tk-price">${money(tickets[id].price)}</p>
          <ul>${list.map(item=>`<li>${icon("check",14)}${pageEsc(item)}</li>`).join("")}</ul>
          ${id===state.ticket ? button("purchase","Cumpără încă un bilet","secondary-button","ticket",id)
            : tierRank[id]>tierRank[state.ticket] ? button("upgrade","Upgrade · +"+money(tickets[id].price-tickets[state.ticket].price),"primary-button","crown",id)
            : button("purchase","Alege biletul","secondary-button","ticket",id)}
        </article>`).join("")}</div>
    </section>
  </div>`;
}

/* A QR-looking pattern made from the ticket number (the same number always gives the same picture). */
/* The ticket's QR code: a real code (backend/amintiri/qr.js) that reads as the ticket number at the gate. */
function ticketQr(number) {
  return typeof vsQR!=="undefined" ? vsQR.svg(number, { label:"Codul QR al biletului "+number }) : "";
}

/* The ticket tilts towards the pointer, like holding it in your hand. */
document.addEventListener("pointermove", event => {
  const card = event.target.closest?.(".tk-card");
  document.querySelectorAll(".tk-card").forEach(other => { if (other!==card) { other.style.removeProperty("--rx"); other.style.removeProperty("--ry"); } });
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty("--ry", (((event.clientX-box.left)/box.width-.5)*14).toFixed(2)+"deg");
  card.style.setProperty("--rx", ((.5-(event.clientY-box.top)/box.height)*10).toFixed(2)+"deg");
  card.style.setProperty("--shine", ((event.clientX-box.left)/box.width*100).toFixed(1)+"%");
}, { passive:true });

/* Biletul se întoarce pe spate la clic (codul de intrare, regulile). */
document.addEventListener("click", event => {
  const button = event.target.closest('[data-pg="flip"]');
  if (!button) return;
  const flipped = button.classList.toggle("is-flipped");
  button.setAttribute("aria-pressed", String(flipped));
});
