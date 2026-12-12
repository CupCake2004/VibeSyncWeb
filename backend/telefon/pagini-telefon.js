"use strict";

/* Paginile site-ului pe telefon. Programul, Biletele, Contul meu, Artiștii și Ghidul sunt desenate pe telefon de
   același cod ca pe site (program/, bilete/, cont/, artisti/, ghid/), în cutia #standalone-content pe care
   telefon/mobile.js o pune în pagină. Aici sunt doar piesele pe care pe site le dă interfața web (interfata.js,
   pornire.js, harta 3D): ferestrele de dialog, mesajele scurte, schimbarea paginii, acțiunile butoanelor
   (data-action, data-nav, data-place) și culorile locurilor. Ele trimit spre ecranele telefonului: harta, SOS-ul,
   biletul cu codul QR. Telefonul și site-ul țin aceeași stare a demo-ului (vibesync-festival-demo-v1). */

const phoneApp = () => window.vsPhoneApp || null;

/* Culoarea și numele fiecărui loc, luate de pe macheta telefonului (harta/spots.js); pe site vin din harta 3D. */
const festivalPlaces = (() => {
  const icons = { stage:"music", food:"food", place:"sparkle", useful:"door" };
  const places = {};
  for (const [id, spot] of Object.entries(festivalSpots.spots))
    places[id] = { label:spot.name, color:spot.color, icon:id.startsWith("aid") ? "cross" : icons[spot.kind] || "pin", stage:spot.kind==="stage" };
  for (const id of Object.keys(festivalModel.stages)) places[id] ||= { label:festivalModel.stages[id].name, color:"#b788ec", icon:"music", stage:true };
  /* Locurile hărții 3D care nu sunt pe machetă: zonele scenei principale, intrările, apa, poiana. */
  const alias = { gold:"main", general:"main", vip:"aidWest", east:"gate", aid:"aidEast", water:"food", village:"fashion", rest:"fun" };
  for (const [id, to] of Object.entries(alias)) places[id] ||= { ...places[to], alias:to };
  return places;
})();
const phoneSpot = id => festivalPlaces[id]?.alias || id;

/* Telefonul e mereu participantul; pagina de intrare (filmul machetei) e doar pe site. */
state.role = "participant";
state.entry = false;

/* Starea salvată se poate schimba din ecranele telefonului (inimioarele, „Aleg planul”): paginile citesc mereu
   ultima variantă, iar ce salvează ele ajunge imediat și în ecranele telefonului. */
function phoneReloadDemo() {
  const fresh = loadDemo();
  for (const key of Object.keys(demoDefaults())) state[key] = fresh[key];
}
{
  const write = persistDemo;
  persistDemo = function () { write(); phoneApp()?.syncShared(); };
}

/* ---------- schimbarea paginii ---------- */
function renderStandalone() {
  phoneReloadDemo();
  if (state.page==="program") return renderProgramPage();
  if (state.page==="artists") return renderArtistsPage();
  if (state.page==="guide") return renderGuidePage();
  if (state.page==="shop") return renderShopPage();
  if (state.page==="account") return renderAccountPage();
  if (state.page==="memories") { pageState.memView = "mine"; return renderMemoriesPage(); }
}
function render() { phoneApp()?.refresh(); }
function switchPage(page) { phoneApp()?.go(page); }
/* Pe site acestea redesenează antetul și panoul hărții; pe telefon le face mobile.js. renderSecondary (pe site în
   acasa/acasa.js) e înlocuită aici, fiindcă fișierul ăsta se încarcă după el. */
function renderHeader() { phoneApp()?.renderTabs(); }
function renderSecondary() { phoneApp()?.refresh(); }
function renderPanel() {}
function locate(id) { phoneApp()?.goToSpot(phoneSpot(id)); }
function goToRoute() { phoneApp()?.showRoute(); }

/* Amintiri · Ce ai făcut (amintiri/amintiri.js) pune pe machetă pozele tale: pe telefon ele vin din feed-ul telefonului
   (mobile-memories.js), nu din feed-ul site-ului. */
const feedState = { get posts() { return phoneApp()?.posts() || []; }, loaded: true, offline: false };
const loadFeed = () => Promise.resolve(false);
/* Taburile Amintirilor (Pozele festivalului / Ce ai făcut) le schimbă telefonul; o poză a ta deschide feed-ul. */
document.addEventListener("click", event => {
  const tab = event.target.closest('#m-site [data-pg="mem-view"]');
  const post = event.target.closest('#m-site [data-feed="open"]');
  if (!tab && !post) return;
  event.stopPropagation();
  phoneApp()?.memView(tab ? tab.dataset.id : "feed");
}, true);

/* Pagina principală a telefonului (tab-ul Hartă): sub hartă, secțiunile paginii principale de pe site, desenate de
   același cod (acasa/acasa.js, aglomeratie/puls.js) în cutiile pe care mobile.js le pune sub hartă. */
window.vsPhoneHome = () => {
  const box = document.getElementById("m-home");
  if (!box) return;
  for (const id of ["story-content", "festival-interlude", "pulse-content", "festival-footer"]) nodes[id] = document.getElementById(id);
  phoneReloadDemo();
  const venue = conditions(), shows = allShows();
  try {
    renderFestivalStory(venue, shows);
    renderInterlude(shows);
    renderFestivalPulse(venue, shows);
    renderFestivalFooter();
  } catch (error) { console.error(error); }
};

/* ---------- ferestre și mesaje ---------- */
function openDialog(kicker, title, html, gallery = false, drawer = false) {
  const dialog = nodes.dialog;
  dialog.classList.toggle("gallery", gallery);
  dialog.classList.remove("is-wide", "is-closing", "is-artist", "is-buy");
  dialog.classList.toggle("is-drawer", drawer);
  dialog.innerHTML = `<div class="dialog-head"><div><p class="eyebrow">${kicker}</p><h2 id="dialog-title">${title}</h2></div>
    <button type="button" class="icon-button panel-close" data-action="close-dialog" aria-label="Închide fereastra">${icon("close",16)}</button></div>${html}`;
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector("button").focus();
}
function dialogActions(...actions) { return '<div class="dialog-actions">'+actions.join("")+'</div>'; }
function showToast(message) {
  const text = String(message).replace(/<[^>]*>/g, "");
  if (phoneApp()) phoneApp().toast(text);
}
nodes.dialog.addEventListener("click", event => {
  if (event.target!==nodes.dialog) return;
  const box = nodes.dialog.getBoundingClientRect();
  if (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) nodes.dialog.close();
});

/* ---------- acțiunile butoanelor din pagini ---------- */
const phonePageActions = {
  "close-dialog": () => nodes.dialog.close(),
  /* Salvat din panoul unui concert (Program): panoul rămâne deschis, cu butonul la zi. */
  "save": id => {
    const inDetail = nodes.dialog.open && nodes.dialog.querySelector(".pg-detail");
    saveShow(id);
    if (inDetail) openProgramDetail(id);
  },
  "plan": openPlan,
  "accept-plan": acceptPlan,
  "cancel-plan": openCancelPlan,
  "claim-offer": claimOffer,
  "upgrade": openUpgrade,
  "confirm-upgrade": confirmUpgrade,
  "purchase": openPurchase,
  "confirm-purchase": confirmPurchase,
  "show-stage": id => { if (nodes.dialog.open) nodes.dialog.close(); locate(id); },
  /* SOS-ul adevărat e pe telefon: Ghid → Siguranță deschide același ecran ca butonul „Siguranță”. */
  "sos": () => { if (nodes.dialog.open) nodes.dialog.close(); phoneApp()?.openSos(); },
  "surprise": () => { if (nodes.dialog.open) nodes.dialog.close(); phoneApp()?.openInvite(); },
  "open-login": () => window.vsNeedAccount?.("Intră în cont sau fă-ți unul nou.", () => render()),
  "sign-out": async () => { await window.vsAuth?.signOut(); showToast("Ai ieșit din cont."); },
  /* „Înapoi sus” din footer. */
  "scroll-to-section": () => window.scrollTo({ top:0, behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }),
};
document.addEventListener("click", event => {
  const target = event.target.closest("button, a");
  if (!target || !target.closest("#standalone-content, #dialog, #m-home, .h-account-page")) return;
  const { nav, place, action, value } = target.dataset;
  if (nav) {
    if (nodes.dialog.open) nodes.dialog.close();
    return switchPage(nav);
  }
  if (place) {
    if (nodes.dialog.open) nodes.dialog.close();
    return locate(place);
  }
  if (action && phonePageActions[action]) phonePageActions[action](value);
});
document.addEventListener("change", event => {
  if (event.target.id!=="purchase-zone") return;
  openPurchase(event.target.value);
  document.getElementById("purchase-zone")?.focus();
});
