"use strict";

/* Pagina Contul meu: profil, biletele mele, brățara cashless, comenzi și rate, notificări.
   Biletele, comenzile (cu ratele încasate de Stripe) și soldul brățării vin de pe server (vsPay.account, evenimentul
   "vs-account"): sunt doar ce s-a plătit cu adevărat prin Stripe (sandbox). Încărcarea brățării se plătește pe pagina
   Stripe, rambursarea soldului se întoarce pe card ca rambursare Stripe, numele de pe bilet se salvează pe server.
   În browser rămân doar profilul, delegările și preferințele de notificări. */

const ACCOUNT_KEY = "vibesync-account";

const accountState = (() => {
  const base = {
    tab:"profile", name:"", email:"", phone:"",
    balance:0, history:[], tickets:[], orders:[], loaded:false,
    prefs:{ changes:true, surprise:true, sos:true, news:false },
    delegates:[],
  };
  try {
    /* Ce e plătit vine mereu de pe server; din browser se iau doar profilul, delegările și preferințele. */
    const saved = { ...base, ...JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "{}"), tab:"profile",
      balance:0, history:[], tickets:[], orders:[], loaded:false };
    if (!Array.isArray(saved.delegates)) saved.delegates = [];
    return saved;
  } catch { return base; }
})();

const saveAccount = () => { try { localStorage.setItem(ACCOUNT_KEY, JSON.stringify(accountState)); } catch {} };

/* Profilul arată contul cu care e conectat vizitatorul (vsAuth), nu persoana demo: la un cont nou, numele și emailul
   se iau din cont; ce schimbă vizitatorul apoi în formular rămâne. */
function syncAccountUser(user) {
  if (!user || accountState.uid === user.uid) return;
  accountState.uid = user.uid;
  accountState.name = user.name || (user.email || "").split("@")[0] || accountState.name;
  accountState.email = user.email || accountState.email;
  saveAccount();
  if (document.getElementById("h-account-content") || (typeof state !== "undefined" && state.page === "account")) renderAccountPage();
}
/* Contul de pe server: biletele, comenzile și brățara, în forma pe care o desenează pagina. */
const accDate = (ms, withTime = false) => ms ? new Intl.DateTimeFormat("ro-RO", withTime
  ? { day:"numeric", month:"short", hour:"2-digit", minute:"2-digit" } : { day:"numeric", month:"long" }).format(new Date(ms)) : "";
function applyServerAccount(data) {
  if (!Array.isArray(data?.tickets) || !Array.isArray(data.orders) || !Array.isArray(data.wallet?.history)) return;
  const a = accountState;
  a.tickets = data.tickets.map(ticket => ({ id:ticket.id, type:ticket.tier, name:ticket.tierName, festival:ticket.festival,
    festivalName:ticket.festivalName, validity:ticket.when, holder:ticket.holder, bought:accDate(ticket.bought), order:ticket.order, zone:ticket.zone }));
  a.orders = data.orders.map(order => ({ id:order.number, kind:order.kind, what:order.what, total:order.total, paid:order.ratesPaid || 1,
    rate:order.rate || 1, card:order.card, next:order.next, test:order.test, refunded:order.refunded, at:order.at }));
  a.balance = data.wallet.balance;
  a.refundPending = data.wallet.pending || 0;
  a.history = data.wallet.history.map(item => [accDate(item.at, true), item.what, item.amount]);
  a.loaded = true;
  saveAccount();
  if (document.getElementById("h-account-content") || (typeof state !== "undefined" && state.page === "account")) renderAccountPage();
}
const ACCOUNT_TABS = [["profile","Profil","user"],["tickets","Biletele mele","ticket"],["delegate","Delegare","handoff"],["wallet","Brățara cashless","wallet"],["orders","Comenzi și rate","layers"],["settings","Notificări","bell"]];

const TICKET_NAMES = { general:"General Access", gaplus:"General Access Plus", gold:"Golden Circle", vip:"VIP", ultra:"Ultra VIP", camp:"Camping" };

function renderAccountPage() {
  const box = document.getElementById("h-account-content") || nodes["standalone-content"];
  const phone = box.classList.contains("m-pages");
  const a = accountState;
  const initials = a.name.split(/\s+/).map(word => word[0]).slice(0,2).join("").toUpperCase();
  const steps = [Boolean(a.name), Boolean(a.email), Boolean(a.phone), a.tickets.every(ticket => ticket.holder)];
  const percent = steps.filter(Boolean).length*25;
  let body = "";
  if (a.tab==="profile") {
    /* The festival's model behind the profile, and the four things you check most, each a door to its page. */
    const fest = typeof pageFestival==="function" ? pageFestival() : { name:"Festival", base:"assets/macheta-bp/" };
    const savedSets = typeof state!=="undefined" ? state.saved.size : 0;
    const stats = [
      ["ticket", a.tickets.length, a.tickets.length===1 ? "bilet" : "bilete", 'data-acc="tab" data-id="tickets"'],
      ["wallet", a.balance+" lei", "pe brățară", 'data-acc="tab" data-id="wallet"'],
      ["bookmark", savedSets, savedSets===1 ? "concert salvat" : "concerte salvate", 'data-nav="program"'],
      ["handoff", a.delegates.length, a.delegates.length === 1 ? "delegare" : "delegări", 'data-acc="tab" data-id="delegate"'],
    ];
    body = `<section class="acc-panel">
      <div class="acc-hero" style="--img:${cssUrl(`${fest.base}img/master.webp`)}">
        <div class="acc-profile"><span class="acc-avatar">${accEsc(initials)}</span><div><p class="acc-kicker">${accEsc(fest.name)}</p><h2>${accEsc(a.name)}</h2><p>${accEsc(a.email)}</p>
          ${phone ? "" : `<div class="acc-progress" style="--p:${percent}"><i></i></div><small>Profil completat ${percent}%${percent<100 ? " · " + (!a.phone ? "adaugă telefonul" : "pune numele pe bilete") : ""}</small>`}</div></div>
      </div>
      <div class="acc-stats">${stats.map(([symbol, value, label, link]) => `<button type="button" class="acc-stat" ${link}>${icon(symbol,18)}<b>${value}</b><small>${label}</small></button>`).join("")}</div>
      <form class="acc-form" id="acc-profile">
        <label>Nume<input name="name" value="${accEsc(a.name)}" autocomplete="name"></label>
        <label>E-mail<input name="email" type="email" value="${accEsc(a.email)}" autocomplete="email"></label>
        <label>Telefon<input name="phone" value="${accEsc(a.phone)}" autocomplete="tel" placeholder="Pentru SMS-uri de la echipă"></label>
        <button type="submit" class="primary-button">${icon("check",15)}Salvează</button>
      </form>
    </section>`;
  } else if (a.tab==="tickets") {
    const nextZone = { general:"gold", gold:"vip" };
    body = `<section class="acc-panel">${a.tickets.length ? "" : `<p class="acc-empty">${a.loaded ? "Nu ai încă bilete. Le cumperi din pagina Bilete și plătești cu Stripe." : "Se încarcă biletele tale…"}</p>`}<div class="acc-tickets">${a.tickets.map((ticket, index) => `
      <article class="acc-ticket" style="--i:${index}">
        <header><b>${accEsc(ticket.name || TICKET_NAMES[ticket.type] || ticket.type)}</b><span>${ticket.id}</span></header>
        ${ticket.festivalName ? `<p class="acc-ticket-when">${icon("calendar",13)}${accEsc(ticket.festivalName)} · ${accEsc(ticket.validity || "")}</p>` : ""}
        <p>Cumpărat pe ${ticket.bought}${ticket.holder ? ` · pe numele <b>${accEsc(ticket.holder)}</b>` : ""}</p>
        ${ticket.holder ? `<p class="acc-ok">${icon("check",14)} Bilet nominal, gata de intrare</p>`
          : `<form class="acc-inline" data-acc-name="${index}"><input placeholder="Numele de pe bilet" aria-label="Numele de pe bilet" required><button type="submit" class="secondary-button">Adaugă numele</button></form>
             <p class="acc-warn">${icon("alert",14)} Gratuit încă 5 zile. Biletele fără nume nu intră.</p>`}
        <div class="acc-actions"><button type="button" class="text-button" data-nav="ticket">${icon("ticket",14)}Vezi biletul</button>
          <button type="button" class="text-button" data-acc="transfer">${icon("send",14)}Transferă</button>
          <button type="button" class="text-button" data-acc="delegate" data-id="${ticket.id}">${icon("handoff",14)}Deleagă</button>
          ${nextZone[ticket.zone] ? `<button type="button" class="text-button" data-acc="upgrade" data-id="${ticket.id}" data-zone="${nextZone[ticket.zone]}">${icon("crown",14)}Upgrade</button>` : ""}</div>
      </article>`).join("")}</div>
      <button type="button" class="up-more" data-nav="shop"><span>Cumpără încă un bilet</span><small>${typeof ticketOffers!=="undefined" ? accEsc([ticketOffers.tiers[0].name, "VIP", ticketOffers.tiers[ticketOffers.tiers.length-1].name].join(", "))+"…" : "General Access, VIP, Camping…"}</small>${icon("chevron",16)}</button>
    </section>`;
  } else if (a.tab==="delegate") {
    body = delegatesPanel();
  } else if (a.tab==="wallet") {
    body = `<section class="acc-panel">
      <div class="acc-wallet"><div class="acc-card"><small>Sold brățară</small><strong>${count(a.balance)} lei</strong><i aria-hidden="true"></i></div>
        <div class="acc-topup"><p>Încarcă rapid</p><div>${[50,100,200].map(value => `<button type="button" class="secondary-button" data-acc="topup" data-id="${value}">+${value} lei</button>`).join("")}</div>
          <button type="button" class="text-button" data-acc="refund"${a.balance>0 && !a.refundPending ? "" : " disabled"}>${icon("reset",14)}Rambursează soldul pe card</button>
          ${a.refundPending ? `<p class="acc-note">${icon("clock",13)}${count(a.refundPending)} lei așteaptă aprobarea rambursării în Stripe Dashboard. Soldul scade când Stripe întoarce banii.</p>` : ""}
          <p class="acc-note">${icon("shield",13)}Plătești pe pagina Stripe (sandbox, card de test).</p></div></div>
      <h3 class="acc-h3">Istoric</h3>
      ${a.history.length ? "" : `<p class="acc-empty">${a.loaded ? "Nicio mișcare încă." : "Se încarcă…"}</p>`}
      <ul class="acc-history">${a.history.map(([time, where, value]) => `<li><time>${time}</time><span>${accEsc(where)}</span><b class="${value>0 ? "is-in" : ""}">${value>0 ? "+" : ""}${value} lei</b></li>`).join("")}</ul>
    </section>`;
  } else if (a.tab==="orders") {
    body = `<section class="acc-panel">${a.orders.length ? "" : `<p class="acc-empty">${a.loaded ? "Nicio comandă încă." : "Se încarcă comenzile…"}</p>`}<div class="acc-orders">${a.orders.map(order => `
      <article class="acc-order"><header><b>Comanda ${accEsc(order.id)}${order.test ? " · Stripe sandbox" : ""}</b><span>${count(order.total)} lei</span></header><p>${accEsc(order.what)}</p>
        ${order.rate>1 ? `<div class="acc-rates">${Array.from({ length:order.rate }, (_, index) => `<i class="${index<order.paid ? "is-paid" : ""}"></i>`).join("")}</div>
          <small>${order.paid} din ${order.rate} rate plătite${order.paid<order.rate && order.next ? ` · următoarea: ${count(Math.ceil(order.total/order.rate))} lei pe ${accDate(order.next)}` : ""}${order.card ? " · "+accEsc(order.card) : ""}</small>`
          : `<small>Plătit integral${order.at ? " pe "+accDate(order.at) : ""}${order.card ? " · "+accEsc(order.card) : ""}${order.refunded ? ` · ${count(order.refunded)} lei rambursați` : ""}</small>`}
      </article>`).join("")}</div></section>`;
  } else {
    body = `<section class="acc-panel"><div class="acc-prefs">${[
      ["changes","Schimbări în programul meu","Alertă când un concert salvat se mută sau se anulează"],
      ["surprise","Concerte-surpriză","Notificare când organizatorul anunță un concert-surpriză"],
      ["sos","Răspunsuri la SOS","Când echipa e pe drum și când incidentul e rezolvat"],
      ["news","Știri și oferte","Line-up nou, reduceri, campanii"],
    ].map(([id, title, text]) => `<label class="acc-pref"><span><b>${title}</b><small>${text}</small></span><input type="checkbox" data-acc-pref="${id}"${a.prefs[id] ? " checked" : ""}><i aria-hidden="true"></i></label>`).join("")}</div></section>`;
  }
  box.innerHTML = `<div class="acc">
    <nav class="acc-nav" aria-label="Contul meu">${ACCOUNT_TABS.map(([id, label, symbol]) => `<button type="button" data-acc="tab" data-id="${id}" aria-current="${a.tab===id}">${icon(symbol,16)}${phone && id === "settings" ? "Preferințe" : label}</button>`).join("")}</nav>
    ${body}
    <div class="acc-end">${window.vsAuth?.user?.staff ? `<a class="secondary-button" href="staff.html">${icon("shield",16)}Pagina Staff</a>` : ""}
      <button type="button" class="secondary-button acc-logout" data-action="sign-out">${icon("logout",16)}Ieși din cont (log out)</button></div>
  </div>`;
}

/* A server action from a button: the button waits, and a failure shows its reason. */
async function accountPay(button, work, busyText) {
  const label = button?.innerHTML;
  if (button) { button.disabled = true; button.textContent = busyText; }
  try { await work(); }
  catch (error) { showToast(error.message || "Nu a mers. Încearcă din nou."); }
  finally { if (button?.isConnected) { button.disabled = false; button.innerHTML = label; } }
}

/* Taburile contului, brățara cashless, transferul biletului, numele de pe bilet, profilul și notificările. */
document.addEventListener("click", event => {
  const target = event.target.closest("[data-acc]");
  if (!target || target.disabled) return;
  const { acc, id } = target.dataset;
  if (acc==="tab") accountState.tab = id;
  else if (acc==="topup") return accountPay(target, () => vsPay.start({ kind:"topup", amount:Number(id) }), "Te ducem la Stripe…");
  else if (acc==="refund") return accountPay(target, async () => {
    const done = await vsPay.call("refundWallet");
    showToast(done.refunded ? `Ți-am rambursat ${done.refunded} lei pe card (Stripe sandbox).`
      : `Rambursarea de ${done.pending} lei așteaptă aprobarea în Stripe Dashboard.`);
    await vsPay.account();
  }, "Se rambursează…");
  else if (acc==="upgrade") return openUpgrade(target.dataset.zone, id);
  else if (acc==="transfer") return showToast("Ți-am trimis pe e-mail linkul de transfer (demo).");
  else return;
  saveAccount();
  renderAccountPage();
});
document.addEventListener("change", event => {
  if (event.target.dataset?.accPref) {
    accountState.prefs[event.target.dataset.accPref] = event.target.checked; saveAccount(); showToast("Preferința a fost salvată.");
    /* Notificările de sistem pentru concertul-surpriză: browserul cere voie o singură dată. */
    /* Notificările: push de la server dacă se poate (backend/comun/push.js), altfel doar voia pentru alertele din pagină. */
    if (["surprise","sos","changes"].includes(event.target.dataset.accPref) && event.target.checked) {
      if (window.vsPush?.supported()) window.vsPush.enable();
      else if ("Notification" in window && Notification.permission==="default") Notification.requestPermission().catch(() => {});
    }
  }
});
document.addEventListener("submit", event => {
  const form = event.target;
  if (form.id==="acc-profile") {
    event.preventDefault();
    const data = new FormData(form);
    accountState.name = String(data.get("name") || accountState.name).trim();
    accountState.email = String(data.get("email") || accountState.email).trim();
    accountState.phone = String(data.get("phone") || "").trim();
    saveAccount(); renderAccountPage(); showToast("Profilul a fost salvat.");
  } else if (form.dataset.accName!==undefined) {
    event.preventDefault();
    const value = form.querySelector("input").value.trim();
    if (!value) return;
    const ticket = accountState.tickets[Number(form.dataset.accName)];
    const submit = form.querySelector("button");
    accountPay(submit, async () => {
      await vsPay.call("setTicketHolder", { ticket:ticket.id, holder:value });
      ticket.holder = value;
      saveAccount(); renderAccountPage(); showToast("Numele a fost adăugat pe bilet.");
    }, "Se salvează…");
  }
});

window.vsAuth?.onChange?.(syncAccountUser);
if (window.vsAuth?.user) syncAccountUser(window.vsAuth.user);
window.addEventListener("vs-account", event => applyServerAccount(event.detail));
if (window.vsPay?.last) applyServerAccount(window.vsPay.last);
