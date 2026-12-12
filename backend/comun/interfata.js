"use strict";

/* Scheletul interfeței: header-ul, titlul paginii, ruterul paginilor (render, switchPage, renderStandalone),
   ferestrele de dialog și mesajele scurte (toast). */

function renderHeader() {
  const navigation = state.role === "organizer"
    ? [["dashboard","Panou","layers"],["map","Harta live","map"],["program","Program și schimbări","calendar"],["tickets","Bilete","ticket"],["inbox","Mesaje","mail"],["memories","Amintiri","camera"],["impact","Impact","trend"],["sos","SOS","alert"]]
    : [["map","Hartă","map"],["program","Program","calendar"],["artists","Artiști","music"],["shop","Bilete","ticket"],["guide","Ghid","compass"],["memories","Amintiri","camera"],["account","Contul meu","user"]];
  nodes.navigation.innerHTML = navigation.map(([id,label,symbol])=>`
    <button type="button" class="nav-button" data-nav="${id}" ${state.page===id ? 'aria-current="page"' : ""}>${icon(symbol,16)}${label}</button>`).join("");   /* the landing page is the map (the model), so "Hartă" is marked there too */
  /* Fără comutator și fără clopoțel: rolul vine din contul conectat (Participant sau Organizator).
     SOS-ul participantului stă aici, ca să fie la un clic de pe orice pagină. */
  const account = window.vsAuth?.user;
  const isOrganizer = account?.role==="organizer";
  nodes["account-control"].innerHTML = account
    ? `${isOrganizer ? "" : button("sos","SOS","sos-header","alert")}
      <span class="account-chip" title="${esc(account.email)}">${icon(isOrganizer ? "sliders" : "user",14)}<span>${esc(account.name)}<small class="role-badge ${isOrganizer ? "is-organizer" : ""}">${isOrganizer ? "Organizator" : "Participant"}</small></span></span>
      ${button("sign-out",'<span class="hdr-label">Ieși</span>',"text-button account-out","logout")}`
    : button("open-login",'<span class="hdr-label">Intră în cont</span>',"secondary-button account-in","user");
}

/* Antetul încape mereu pe ecran, oricât de lungi ar fi meniul (organizatorul are 8 butoane), numele contului sau
   limba: dacă nu încape, întâi rămân doar iconițele contului și sigla fără cuvânt (html.header-tight), iar dacă tot
   nu încape, meniul trece pe al doilea rând (html.header-wrap). Stilul: comun/actualizari.css. Înălțimea antetului
   ajunge în --site-header-h, pentru ce se lipește sub el (comun/pagini.css). */
(() => {
  const header = document.querySelector(".site-header");
  const inner = header?.querySelector(".header-inner");
  if (!inner || !window.ResizeObserver) return;
  const root = document.documentElement;
  const over = () => inner.scrollWidth > inner.clientWidth + 1;
  let queued = false;
  function fit() {
    queued = false;
    root.classList.remove("header-tight", "header-wrap");
    if (over()) root.classList.add("header-tight");
    if (over()) root.classList.add("header-wrap");
    root.style.setProperty("--site-header-h", header.offsetHeight + "px");
  }
  const watch = new ResizeObserver(() => { if (!queued) { queued = true; requestAnimationFrame(fit); } });
  [inner, ...inner.children].forEach(node => watch.observe(node));
})();

function renderIntro() {
  const participant = state.role === "participant";
  const headings = {
    map: participant ? "Harta <em>festivalului</em>" : "Centrul de <span>control</span>",
    program: participant ? "Programul <span>festivalului</span>" : "Program <span>pe scene</span>",
    ticket: "Biletul <span>meu</span>",
    memories: "Harta <span>amintirilor</span>",
    dashboard: "Panou <span>organizator</span>",
    impact: "Impactul <span>VibeSync</span>",
    tickets: "Bilete <span>și porți</span>",
    inbox: "Mesaje <span>primite</span>",
    artists: typeof festivalWeek!=="undefined" ? festivalWeek.heading : "Artiștii <span>festivalului</span>",
    shop: "Alege-ți <span>biletul</span>",
    guide: "Ghidul <span>festivalului</span>",
    account: "Contul <span>meu</span>",
  };
  /* Ziua din antet, scoasă în evidență (Program și Artiști): „Day 4” ca etichetă, data cu litere italice. */
  const dayChip = `<span class="pg-day">${festivalModel.dayName().split(" · ").map((part, index)=>index ? `<em>${part}</em>` : `<b>${part}</b>`).join("")}</span>`;
  const subtitles = {
    map: participant ? "Alege o scenă sau pornește în tur." : "Ocuparea zonelor și modificările de program.",
    program: participant ? `${dayChip}<span class="pg-day-meta">${Object.keys(stages).length} scene</span>` : festivalModel.dayName()+" · Modificări de program",
    ticket: "Beach, Please! · 7–11 iulie 2027 · Day 0–Day 4",
    memories: "",
    dashboard: "Aglomerație, SOS, program și bilete, pe o singură pagină.",
    impact: "Implicarea publicului, scenele și rapoartele pentru artiști, din datele live.",
    tickets: "Vânzări pe tip de bilet, canale, porțile live și cashless · date demo",
    inbox: "Participanți, parteneri, presă, artiști, voluntari, vendori și echipe, într-un singur loc",
    artists: typeof festivalWeek!=="undefined" ? `<span class="pg-day"><b>${festivalWeek.kind}</b><em>${festivalWeek.range}</em></span><span class="pg-day-meta">${festivalWeek.count} de artiști · ${Object.keys(stages).length} scene</span>` : "",
    shop: typeof ticketOffers!=="undefined" ? `<span class="pg-day"><b>${ticketOffers.pass.label}</b><em>${ticketOffers.pass.when.split(" · ")[0]}</em></span><span class="pg-day-meta">sau ${ticketOffers.day.label.toLowerCase()} · plata în 8 rate fără dobândă</span>` : "",
    guide: "",
    account: "Biletele, brățara cashless, comenzile și notificările tale",
  };
  const headingTag = state.entry ? "h2" : "h1";
  nodes.intro.innerHTML = `
    <div><div class="eyebrow"><span class="eyebrow-line"></span>DEMO DE FESTIVAL <span aria-hidden="true">·</span> COSTINEȘTI</div>
      <${headingTag} id="page-title" tabindex="-1">${headings[state.page]}</${headingTag}><p class="intro-text">${subtitles[state.page]}</p></div>
    ${state.page==="map" ? `<div class="live-summary">${statusPill("live","LIVE")}<hr><div><div class="live-date">${festivalModel.dayName(festivalModel.today,true)}</div><div class="live-time">${clock}</div></div></div>` : ""}`;
}

function showCard(show, full = false, edit = false) {
  const saved = state.saved.has(show.id);
  const color = festivalPlaces[show.stage].color;
  return `<article class="show-card ${full ? "full" : ""}" style="--tone:${color}">
    <div class="show-time">${show.start}${full ? `<div class="show-stage">${show.end}</div>` : ""}</div>
    <div class="show-details"><h3 class="show-title">${show.name}</h3><p class="show-stage">${stages[show.stage].name}${full ? " · "+show.genre : ""}</p>
      ${full ? `<div class="show-location">${statusPill(show.status)}${button("show-stage","Vezi pe hartă","text-button","map",show.stage)}${show.status==="cancelled" && state.role==="participant" ? button("cancel-plan","Alternativă","text-button","route",show.id) : ""}</div>` : ""}</div>
    ${edit ? (show.id!==surpriseShow.id && show.start>clock ? button("edit-show","Compară","secondary-button compact","sliders",show.id) : "") : `<button type="button" class="icon-button bookmark" data-action="save" data-value="${show.id}" aria-label="${saved ? "Elimină din Programul meu" : "Salvează în Programul meu"}: ${show.name}" aria-pressed="${saved}">${icon("bookmark",15)}</button>`}
  </article>`;
}

function renderStandalone() {
  /* The participant's pages live in their feature folders: program/, bilete/, amintiri/, artisti/, ghid/, cont/. */
  if (state.role!=="organizer" && typeof renderProgramPage==="function") {
    if (state.page==="program") return renderProgramPage();
    if (state.page==="ticket") return renderTicketPage();
    if (state.page==="memories") return renderMemoriesPage();
    if (state.page==="artists" && typeof renderArtistsPage==="function") return renderArtistsPage();
    if (state.page==="guide" && typeof renderGuidePage==="function") return renderGuidePage();
    if (state.page==="shop" && typeof renderShopPage==="function") return renderShopPage();
    if (state.page==="account" && typeof renderAccountPage==="function") return renderAccountPage();
  }
  if (state.page==="ticket") {
    const zone = zones[state.ticket];
    nodes["standalone-content"].innerHTML = `<div class="ticket-layout">
      <section class="ticket ${state.ticket!=="general" ? "gold" : ""}"><span class="status">BILETUL TĂU</span><h2>${zone.name}</h2><p class="detail-copy">7–11 iulie 2027 · Costinești, județul Constanța</p><div class="ticket-stub"><div><span class="mini-label">Intrare recomandată</span><strong>${zone.entry}</strong></div><span class="barcode" aria-hidden="true"></span></div></section>
      <section class="ticket-options"><h2>Zone de acces</h2><div class="zone-list">${zoneRow("vip")}${zoneRow("gold")}${zoneRow("general")}</div><div class="panel-footer">${state.ticket==="vip" ? "" : button("upgrade","Upgrade la "+(state.ticket==="gold" ? "VIP" : "Golden Circle"),"primary-button","crown",state.ticket==="gold" ? "vip" : "gold")}${button("purchase","Cumpără încă un bilet","secondary-button","ticket")}</div></section></div>`;
    return;
  }
  if (state.role==="organizer") {
    if (state.page==="dashboard" && typeof renderOrgDashboard==="function") return renderOrgDashboard();
    if (state.page==="tickets" && typeof renderOrgTickets==="function") return renderOrgTickets();
    if (state.page==="inbox" && typeof renderOrgInbox==="function") return renderOrgInbox();
    if (state.page==="impact" && typeof renderImpactPage==="function") return renderImpactPage();
    if (state.page==="memories") return renderMemoriesPage();
    nodes["standalone-content"].innerHTML = changesPanel()+organizerSchedule();
    return;
  }
  const filters = [["all","Toate scenele"],...Object.entries(stages).map(([id,stage])=>[id,stage.name]),["saved","Programul meu"]];
  const shows = allShows().filter(item=>state.filter==="all" || (state.filter==="saved" ? state.saved.has(item.id) : item.stage===state.filter));
  const showRoute = state.filter==="saved" && state.route;
  nodes["standalone-content"].innerHTML = `
    <div class="filters" aria-label="Filtrează programul">${filters.map(([id,name])=>`<button class="filter" type="button" data-action="filter" data-value="${id}" aria-pressed="${state.filter===id}">${name}</button>`).join("")}</div>
    ${showRoute ? `<div class="schedule-invite route-invite"><div><h3>Traseul din planul tău</h3><p>${routeLabel(state.route)} · ${state.route.minutes} min</p></div>${button("go-route","Vezi pe hartă","secondary-button","route")}</div>` : ""}
    ${shows.length ? `<div class="schedule-list">${shows.map(show=>showCard(show,true)).join("")}</div>` : '<p class="empty">Adaugă artiști din program pentru a-i vedea aici.</p>'}
    <section class="schedule-invite"><div><h3>Concert-surpriză</h3><p>${liveSurprise() ? esc(liveSurprise().artist)+" · "+stages[liveSurprise().stage].name+" · "+liveSurprise().start+"–"+liveSurprise().end : "Nu este niciun concert-surpriză disponibil momentan."}</p></div>${liveSurprise() ? button("surprise","Detalii","secondary-button","sparkle") : ""}</section>`;
}

function render() {
  /* Memories has its own page now (amintiri/amintiri.js), drawn on the festival model instead of the old 3D map. */
  const mapPage = state.page==="map";
  nodes.workspace.closest("main").classList.toggle("festival-page",mapPage);
  document.documentElement.classList.toggle("is-organizer",state.role==="organizer");
  nodes.workspace.hidden = !mapPage;
  nodes["secondary-content"].hidden = !mapPage;
  nodes["standalone-content"].hidden = mapPage;
  map.setVisible(mapPage && mapInView);
  renderHeader();
  renderEntry();
  renderIntro();
  if (mapPage) {
    renderMap();
    renderPanel();
    renderSecondary();
  } else renderStandalone();
}

/* Paginile care arată ce e al tău cer cont; fără cont, poarta de login le explică și le deschide după intrare. */
const ACCOUNT_PAGES = { account:"Contul meu: biletele, comenzile și ratele, brățara cashless și notificările tale. Intră în cont sau fă-ți unul nou.",
  ticket:"Biletul tău, cu codul de intrare, apare aici după ce intri în cont." };
function switchPage(page) {
  if (ACCOUNT_PAGES[page] && window.vsAuth && !vsAuth.user && window.vsNeedAccount && state.role!=="organizer")
    return vsNeedAccount(ACCOUNT_PAGES[page], () => switchPage(page));
  state.entry = page==="home" && state.role==="participant";
  if (page==="home") page = "map";
  state.tour = false;
  state.previewRoute = null;
  state.page = page;
  state.sosPicking = false;
  if (page==="map") {
    state.selected = "";
    state.panel = state.role==="organizer" ? "organizer" : "overview";
    map.reset();
  }
  render();
  window.scrollTo(0,0);
}

function openDialog(kicker,title,html,gallery = false,drawer = false) {
  const dialog = nodes.dialog;
  dialog.classList.toggle("gallery",gallery);
  dialog.classList.remove("is-wide");
  dialog.classList.remove("is-closing");
  dialog.classList.toggle("is-drawer",drawer);
  dialog.classList.remove("is-artist","is-buy");
  dialog.innerHTML = `<div class="dialog-head"><div><p class="eyebrow">${kicker}</p><h2 id="dialog-title">${title}</h2></div>
    <button type="button" class="icon-button panel-close" data-action="close-dialog" aria-label="Închide fereastra">${icon("close",16)}</button></div>${html}`;
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector("button").focus();
}

function dialogActions(...actions) {
  return '<div class="dialog-actions">'+actions.join("")+'</div>';
}

let toastTimer;

function showToast(message) {
  const toast = nodes.toast;
  toast.innerHTML = icon("check",17)+"<span>"+message+"</span>";
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=> { toast.hidden = true; },3700);
}

/* The notifications drawer slides in from the right and slides back out when it closes, however it closes
   (the X, a button inside, a click outside or Escape). */
{
  const nativeClose = HTMLDialogElement.prototype.close;
  nodes.dialog.close = function(value) {
    if (!this.open) return;
    if (!this.classList.contains("is-drawer") || reducedMotion.matches) {
      this.classList.remove("is-drawer","is-closing");
      return nativeClose.call(this,value);
    }
    if (this.classList.contains("is-closing")) return;
    this.classList.add("is-closing");
    setTimeout(() => {
      this.classList.remove("is-closing","is-drawer");
      nativeClose.call(this,value);
    },300);
  };
  nodes.dialog.addEventListener("cancel",event => {
    if (!nodes.dialog.classList.contains("is-drawer")) return;
    event.preventDefault();
    nodes.dialog.close();
  });
}

function restartDemo() {
  Object.assign(state,demoDefaults(),{role:"participant",filter:"all",organizerShow:"luna",mode:map.supports3d ? "3d" : "2d"});
  persistDemo();
  nodes.dialog.close();
  map.setMode(state.mode);
  resetVariants();
  switchPage("home");
  showToast("Demonstrația a revenit la început.");
}
