"use strict";

/* Cumpărarea și upgrade-ul biletului din hartă și din Biletul meu, cu nivelurile de acces General → Golden Circle → VIP.
   Ambele se plătesc cu Stripe (backend/bilete/stripe-plata.js): „Cumpără” deschide panoul de cumpărare din pagina Bilete,
   iar upgrade-ul plătește pe pagina Stripe diferența dintre zone, pentru biletul tău cu cea mai bună zonă la festivalul
   ales. Fără bilet cumpărat nu ai ce face upgrade: te trimite să cumperi. „Biletul tău” (state.ticket) vine din contul
   de pe server (vs-account), nu din browser. */

/* Bilete în ordine crescătoare: VIP include Golden Circle, Golden Circle include accesul general. */
const tierRank = { general:0, gold:1, vip:2 };

const covers = (ticket,zone) => !(zone in tierRank) || tierRank[ticket]>=tierRank[zone];

/* Categoria din magazin pentru o zonă a hărții, la festivalul ales. */
const shopTierOf = zone => (ticketOffers.nibiru ? { general:"general", gold:"front", vip:"vip" } : { general:"general", gold:"gold", vip:"vip" })[zone];

/* Biletul tău cel mai bun la festivalul ales (din contul de pe server). */
const myBestTicket = () => window.vsPay?.bestTicket(pageFestival().id) || null;
let upgradeTicket = null;

/* Upgrade la zona `target` pentru biletul `ticketId` (din Contul meu) sau, fără el, pentru biletul tău cel mai bun. */
function openUpgrade(target = "gold", ticketId = "") {
  if (window.vsAuth && !vsAuth.user && window.vsNeedAccount)
    return vsNeedAccount("Upgrade-ul se face pe biletul din contul tău. Intră în cont sau fă-ți unul nou.", () => openUpgrade(target, ticketId));
  const mine = (ticketId && window.vsPay?.last?.tickets.find(item => item.id===ticketId)) || myBestTicket();
  upgradeTicket = mine;
  if (!mine) {
    showToast("Întâi ai nevoie de un bilet. Alege-l din pagina Bilete.");
    return openPurchase(target);
  }
  if (!(target in tierRank) || covers(mine.zone,target)) return;
  const current = tickets[mine.zone], next = tickets[target];
  openDialog("Bilet","Upgrade la "+next.name,`
    <p class="detail-copy">Plătești doar diferența, pe pagina securizată Stripe. Biletul ${pageEsc(mine.id)} își păstrează codul și primește noua zonă.</p>
    <dl class="detail-list"><div><dt>Biletul actual</dt><dd>${current.name} · ${money(current.price)}</dd></div>
      <div><dt>Categoria nouă</dt><dd>${next.name} · ${money(next.price)}</dd></div>
      <div><dt>Diferență de preț</dt><dd>${money(next.price-current.price)}</dd></div></dl>
    <p class="buy-error" id="upgrade-error" role="alert" hidden></p>
    ${dialogActions(button("close-dialog","Renunță","secondary-button"),button("confirm-upgrade","Plătește "+money(next.price-current.price)+" cu Stripe","primary-button","crown",target))}`);
}

async function confirmUpgrade(target = "gold") {
  const mine = upgradeTicket || myBestTicket();
  if (!mine || !(target in tierRank) || covers(mine.zone,target)) return;
  const action = nodes.dialog.querySelector('[data-action="confirm-upgrade"]');
  if (action) { action.disabled = true; action.textContent = "Te ducem la Stripe…"; }
  try { await vsPay.start({ kind:"upgrade", ticket:mine.id, to:target }); }
  catch (error) {
    const note = nodes.dialog.querySelector("#upgrade-error");
    if (note) { note.hidden = false; note.textContent = error.message || "Nu am putut porni plata."; }
    if (action) { action.disabled = false; action.textContent = "Încearcă din nou"; }
  }
}

/* „Cumpără bilet” de pe hartă: panoul de cumpărare al categoriei potrivite, în pagina Bilete. */
function openPurchase(selected = "general") {
  if (typeof switchPage==="function" && state.page!=="shop") switchPage("shop");
  const tier = ticketOffers.tiers.find(item => item.id===shopTierOf(selected));
  if (!tier || tier.soldOut) {
    if (tier?.soldOut) showToast(tier.name+" e sold out. Alege altă categorie.");
    return;
  }
  openCheckout(tier.id);
}

const confirmPurchase = openPurchase;

/* Zona ta pe hartă și în Biletul meu, după biletele plătite din cont. */
window.addEventListener("vs-account", () => {
  const mine = myBestTicket();
  if (mine && state.ticket!==mine.zone) { state.ticket = mine.zone; persistDemo(); }
  if (mine || state.page==="ticket") render();
});
