"use strict";

/* SOS pe site: doar o demonstrație. Cererea de ajutor adevărată pleacă din aplicația de telefon (mobile.html, instalată
   din Chrome pe Android): știe unde ești pe macheta festivalului, se trimite ținând apăsat un singur buton și îți arată
   când echipa e pe drum. Fereastra de aici arată pașii, nu trimite nimic, și duce spre aplicație cu un cod QR. */

function sosDemoSteps() {
  return [
    ["alert", "Ții apăsat 2 secunde", "Butonul roșu „Siguranță” e jos pe orice ecran al aplicației. Apăsat din greșeală, nu pleacă nimic."],
    ["pin", "Locul tău merge singur", "Aplicația știe unde ești pe hartă. Poți alege altă problemă: prim ajutor, te-ai pierdut de grup sau securitate."],
    ["users", "Echipa pornește spre tine", "Organizatorul vede alerta pe macheta lui, în timp real, și trimite cel mai apropiat echipaj."],
    ["bell", "Vezi pe telefon ce se întâmplă", "„Echipa e pe drum”, apoi „Rezolvat”. Varianta discretă vine fără sunet și vibrație."],
  ];
}

function openSosDemo() {
  const app = new URL("mobile.html", document.baseURI).href;
  const qr = typeof vsQR!=="undefined" ? vsQR.svg(app, { label:"Cod QR spre aplicația VibeSync de telefon" }) : "";
  openDialog("SOS · demonstrație", "SOS-ul e în aplicația de telefon", `
    <div class="sosd">
      <p class="sosd-urgent">${icon("alert",16)}<span><b>Urgență gravă? Sună la 112.</b> SOS-ul anunță echipa festivalului, nu înlocuiește 112.</span></p>
      <p class="sosd-lead">Pe site vezi doar cum funcționează. Cererea de ajutor o trimiți din aplicația VibeSync de pe telefon, acolo unde ești, în mulțime.</p>
      <div class="sosd-body">
        <div class="sosd-phone" aria-hidden="true">
          <span class="sosd-notch"></span>
          <small>Cere ajutor</small>
          <b>SOS</b>
          <span class="sosd-big">Cineva e rănit aici<em>Ține apăsat 2 secunde</em></span>
          <span class="sosd-chips"><i>Prim ajutor</i><i>M-am pierdut</i><i>Securitate</i></span>
          <span class="sosd-tag">Demonstrație</span>
        </div>
        <ol class="sosd-steps">${sosDemoSteps().map(([symbol, title, text]) => `<li><span>${icon(symbol,16)}</span><div><strong>${title}</strong><small>${text}</small></div></li>`).join("")}</ol>
      </div>
      <div class="sosd-get">
        ${qr ? `<div class="sosd-qr">${qr}</div>` : ""}
        <div><strong>Ia aplicația pe telefon</strong>
          <small>Scanează codul cu telefonul. Pe Android, în Chrome: meniul cu trei puncte → <b>Instalează aplicația</b> (sau <b>Adaugă pe ecranul de pornire</b>). Apoi SOS-ul e la o atingere, pe orice ecran.</small></div>
      </div>
    </div>
    ${dialogActions(button("close-dialog","Am înțeles","primary-button","check"))}`);
  nodes.dialog.classList.add("is-wide");
}
