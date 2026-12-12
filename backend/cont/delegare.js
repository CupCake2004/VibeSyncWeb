"use strict";

/* Delegarea din Contul meu: o persoană de încredere poate intra cu biletul tău, folosi brățara sau primi alertele SOS. */

/* Delegarea: dai unei persoane de încredere (prieten, părinte, însoțitorul unui minor) dreptul să facă anumite lucruri în
   numele tău, până la o dată. Persoana primește o invitație pe e-mail și o acceptă din contul ei. Demo: se salvează local. */
const DELEGATE_RIGHTS = [
  ["entry","Intră cu biletul meu","Biletul trece pe numele ei; tu nu mai poți intra cu el cât e delegat."],
  ["wallet","Folosește brățara cashless","Poate plăti și încărca din soldul tău."],
  ["program","Vede programul și traseul meu","Primește și modificările de program care te privesc."],
  ["sos","Primește alertele mele SOS","Vede unde ești când ceri ajutor."],
];

const DELEGATE_UNTIL = [["today","Doar azi (Day 4)"],["festival","Tot festivalul (până pe 11 iulie)"],["revoke","Până o revoc eu"]];

function openDelegate(ticketId = "") {
  const tickets = accountState.tickets;
  openDialog("Contul meu","Deleagă accesul",`
    <p class="detail-copy">Alege o persoană de încredere și ce poate face în numele tău. Primește o invitație pe e-mail și o acceptă din contul ei VibeSync. Poți revoca oricând.</p>
    <form id="acc-delegate" class="acc-delegate-form" novalidate>
      <div class="acc-delegate-row">
        <label class="select-label">Numele persoanei<input name="name" required autocomplete="off" placeholder="ex. Andrei Popescu"></label>
        <label class="select-label">E-mail<input name="email" type="email" required autocomplete="off" placeholder="nume@exemplu.ro"></label>
      </div>
      <label class="select-label">Biletul<select name="ticket">${tickets.map(ticket => `<option value="${ticket.id}"${ticket.id===ticketId ? " selected" : ""}>${TICKET_NAMES[ticket.type] || accEsc(ticket.type)} · ${ticket.id}</option>`).join("")}</select></label>
      <fieldset class="acc-rights"><legend>Ce poate face</legend>${DELEGATE_RIGHTS.map(([id, title, text], index) => `
        <label class="acc-right"><input type="checkbox" name="rights" value="${id}"${index===0 || index===2 ? " checked" : ""}><span><b>${title}</b><small>${text}</small></span></label>`).join("")}</fieldset>
      <label class="select-label">Valabil<select name="until">${DELEGATE_UNTIL.map(([id, label]) => `<option value="${id}"${id==="festival" ? " selected" : ""}>${label}</option>`).join("")}</select></label>
      <p class="login-error" role="alert" hidden></p>
      <div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">Renunță</button><button type="submit" class="primary-button">${icon("send",15)}Trimite invitația</button></div>
    </form>`);
  nodes.dialog.querySelector("input")?.focus();
}

function delegatesPanel() {
  const list = accountState.delegates;
  const rightName = id => (DELEGATE_RIGHTS.find(right => right[0]===id) || [id, id])[1];
  return `<section class="acc-panel">
    <div class="acc-delegate-hero">
      <span class="acc-delegate-icon">${icon("handoff",26)}</span>
      <div><h2>Delegare</h2><p>Lasă o persoană de încredere să intre cu biletul tău, să folosească brățara sau să-ți vadă alertele SOS. De exemplu: un părinte pentru un minor, sau un prieten care ajunge înaintea ta.</p></div>
      <button type="button" class="primary-button" data-acc="delegate">${icon("handoff",16)}Deleagă accesul</button>
    </div>
    ${list.length ? `<ul class="acc-delegates">${list.map((item, index) => `<li>
        <span class="acc-avatar is-small">${accEsc(item.name.split(/\s+/).map(word => word[0]).slice(0,2).join("").toUpperCase())}</span>
        <div><b>${accEsc(item.name)}</b><small>${accEsc(item.email)} · ${accEsc(item.ticket)}</small>
          <p>${item.rights.map(right => `<span class="acc-chip">${rightName(right)}</span>`).join("")}</p></div>
        <div class="acc-delegate-side"><span class="acc-status ${item.status==="activ" ? "is-on" : ""}">${item.status==="activ" ? "Activ" : "Invitație trimisă"}</span>
          <small>${(DELEGATE_UNTIL.find(until => until[0]===item.until) || ["", ""])[1]}</small>
          <button type="button" class="text-button" data-acc="revoke" data-id="${index}">${icon("close",13)}Revocă</button></div>
      </li>`).join("")}</ul>` : `<p class="acc-empty">Nu ai delegat nimic încă. Apasă pe <b>Deleagă accesul</b> ca să trimiți o invitație.</p>`}
  </section>`;
}

/* Butonul „Deleagă accesul” (din profil, din tabul Delegare și de pe fiecare bilet), revocarea și formularul. */
document.addEventListener("click", event => {
  const target = event.target.closest('[data-acc="delegate"], [data-acc="revoke"]');
  if (!target || target.disabled) return;
  if (target.dataset.acc==="delegate") return openDelegate(target.dataset.id || "");
  const [removed] = accountState.delegates.splice(Number(target.dataset.id), 1);
  if (removed) showToast("Ai revocat delegarea pentru "+removed.name+".");
  saveAccount();
  renderAccountPage();
});
document.addEventListener("submit", event => {
  const form = event.target;
  if (form.id!=="acc-delegate") return;
  event.preventDefault();
  const data = new FormData(form);
  const name = String(data.get("name") || "").trim(), email = String(data.get("email") || "").trim().toLowerCase();
  const rights = data.getAll("rights").map(String);
  const error = form.querySelector(".login-error");
  const problem = !name ? "Scrie numele persoanei." : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? "Adresa de e-mail nu e validă."
    : !rights.length ? "Alege cel puțin un drept." : "";
  if (problem) { error.textContent = problem; error.hidden = false; return; }
  accountState.delegates.push({ name, email, ticket:String(data.get("ticket") || ""), rights, until:String(data.get("until") || "festival"), status:"invitat", at:clock });
  accountState.tab = "delegate";
  saveAccount();
  nodes.dialog.close();
  renderAccountPage();
  showToast("Invitația de delegare a plecat către "+name+" (demo).");
});
