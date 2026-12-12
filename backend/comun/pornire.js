"use strict";

/* Pornirea aplicației web, încărcată ultima: legătura cu contul, acțiunile butoanelor (data-action), ascultătorii
   de evenimente, primul render și abonarea la datele live. */

resetVariants();

window.vsAuth?.onChange(applyAccount);

window.vsAuth?.ready.then(() => {
  applyAccount(vsAuth.user);
  /* index.html?login=sos vine din panoul SOS: după intrarea ca organizator, te întoarce acolo. */
  const login = new URLSearchParams(location.search).get("login");
  if (!login) return;
  history.replaceState(null,"",location.pathname);
  if (login==="sos" && vsAuth.user?.role==="organizer") { location.href = "organizator.html"; return; }
  openLogin(login==="sos" ? "org" : "in");
  if (login==="sos") {
    const stop = vsAuth.onChange(user => { if (user?.role==="organizer") { stop(); location.href = "organizator.html"; } });
  }
});

const actions = {
  "alerts": openAlerts,
  "scroll-to-section": id => {
    const heading = document.getElementById(id);
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:"start",behavior:reducedMotion.matches ? "auto" : "smooth"});
  },
  "close-dialog": () => nodes.dialog.close(),
  "reset": () => {
    if (state.tour) closeTour(false);
    state.panel = state.role==="organizer" ? "organizer" : "overview";
    state.selected = "";
    state.sosPicking = false;
    state.previewRoute = null;
    map.reset();
    renderMap();
    renderPanel();
    nodes["map-tools"].querySelector(".reset-map").focus({preventScroll:true});
  },
  "zoom-in": () => map.zoom(1.18),
  "zoom-out": () => map.zoom(.84),
  "view": openView,
  "toggle-view-media": toggleViewMedia,
  "start-tour": startTour,
  "end-tour": closeTour,
  "tour-back": () => scrollToTourStop(state.tourIndex-1),
  "tour-next": () => scrollToTourStop(state.tourIndex+1),
  "close-panel": closePanel,
  "crowd": () => {
    if (state.forecast) { state.forecast = false; state.crowd = true; } else
    state.crowd = !state.crowd;
    persistDemo();
    renderMap();
    document.querySelector('[data-action="crowd"]')?.focus({ preventScroll: true });
  },
  "forecast": () => { state.forecast = !state.forecast; renderMap(); document.querySelector('[data-action="forecast"]')?.focus({ preventScroll:true }); },
  "program-stage": changeStageFilter,
  "locate-zone": id=>locate(id,true),
  "show-stage": id => {
    if (nodes.dialog.open) nodes.dialog.close();
    locate(id);
  },
  /* Pe site SOS-ul e o demonstrație care duce spre aplicația de telefon (sos/sos-demo.js); o alertă trimisă
     înainte de pe site se vede în continuare, până o închizi. */
  "sos": () => state.sosReport ? openSos() : openSosDemo(),
  "sos-new": () => openSosDemo(),
  "sos-field": sosField,
  "sos-locate": locateForSos,
  "sos-cancel": cancelSos,
  "sos-clear": clearSos,
  "pick-sos": startSosPicking,
  "send-sos": sendSos,
  "save": saveShow,
  "filter": id => {
    state.filter = id;
    renderStandalone();
    document.querySelector('[data-action="filter"][data-value="'+id+'"]')?.focus({ preventScroll: true });
  },
  "upgrade": openUpgrade,
  "confirm-upgrade": confirmUpgrade,
  "purchase": openPurchase,
  "confirm-purchase": confirmPurchase,
  "surprise": openSurprise,
  "plan": openPlan,
  "cancel-plan": openCancelPlan,
  "accept-plan": acceptPlan,
  "claim-offer": claimOffer,
  "go-route": () => goToRoute(),
  "preview-walk": () => goToRoute(true),
  "hide-preview-route": () => {
    state.previewRoute = null;
    renderMap();
    nodes["map-tools"].querySelector(".reset-map").focus({preventScroll:true});
  },
  "variant": index => {
    state.variant = Number(index);
    renderPanel();
    renderSecondary();
    document.querySelector('[data-action="variant"][data-value="'+index+'"]')?.focus({ preventScroll: true });
  },
  "compare": () => {
    const target = document.getElementById("compare-heading");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  },
  "publish-preview": openPublish,
  "publish-variant": index=>{state.variant=Number(index);openPublish();},
  "publish": publish,
  "edit-show": editShow,
  "photo": openPhoto,
  "open-login": () => openLogin("in"),
  "login-tab": tab => openLogin(tab),
  "sign-out": async () => { await vsAuth.signOut(); showToast("Ai ieșit din cont."); },
  "archive-open": openArchiveFile,
  "archive-day": day => {
    if (!(day in archiveDays)) return;
    state.archiveDay = day;
    if (state.page==="memories") renderStandalone();
    else { renderPanel(); renderSecondary(); }
    document.querySelector('.archive-days [data-value="'+day+'"]')?.focus({preventScroll:true});
  },
  "memory-clip": openMemoryClip,
};

document.addEventListener("click",event => {
  const target = event.target.closest("button");
  if (!target) return;
  const { nav, role, mode, place, action, value, zone } = target.dataset;
  if (nav==="sos" && state.role==="organizer") {
    location.href = "sos-live.html";
  } else if (nav) {
    if (nodes.dialog.open && nodes.dialog.contains(target)) nodes.dialog.close();
    if (nav==="program") state.filter = state.route ? "saved" : "all";
    const fromEntry = state.entry;
    switchPage(nav);
    if (fromEntry && nav!=="home") document.getElementById("page-title").focus({preventScroll:true});
  } else if (role && role!==state.role) {
    if (role==="organizer" && window.vsAuth?.user?.role!=="organizer") return openLogin("org");
    state.role = role;
    if (role==="organizer") state.crowd = true;
    /* Back to participant: the whole landing page (model film + all sections), not just the map page. */
    switchPage(role==="participant" ? "home" : "map");
  } else if (mode) {
    setMode(mode);
    renderMap();
    renderPanel();
  } else if (place) {
    locate(place,Boolean(zone));
  } else if (action) actions[action]?.(value);
});

nodes["festival-footer"].addEventListener("submit",event => {
  event.preventDefault();
  const stage = new FormData(event.target).get("stage");
  if (stages[stage]) locate(stage);
});

document.addEventListener("change",event => {
  const field = event.target;
  if (field.id==="demand") changeDemand(field.value);
  if (field.id==="purchase-zone") {
    openPurchase(field.value);
    document.getElementById("purchase-zone").focus();
  }
  if (field.id==="organizer-show") {
    state.organizerShow = field.value;
    resetVariants();
    renderPanel();
    renderSecondary();
    document.getElementById("organizer-show").focus({ preventScroll: true });
  }
  const { proposal, field: key } = field.dataset;
  if (proposal !== undefined && ["stage","start","cancelled"].includes(key)) {
    state.variants[Number(proposal)][key] = key==="cancelled" ? field.value==="true" : field.value;
    renderPanel();
    renderSecondary();
    document.querySelector('[data-proposal="'+proposal+'"][data-field="'+key+'"]')?.focus({ preventScroll: true });
  }
});

canvas.addEventListener("reset-view",actions.reset);

nodes.dialog.addEventListener("click",event => {
  if (event.target!==nodes.dialog) return;
  const bounds = nodes.dialog.getBoundingClientRect();
  if (event.clientX<bounds.left || event.clientX>bounds.right || event.clientY<bounds.top || event.clientY>bounds.bottom) nodes.dialog.close();
});

render();

addEventListener("vs-live",event => {
  if (!["surprises","occupancy"].includes(event.detail?.name)) return;
  clearTimeout(liveTimer);
  liveTimer = setTimeout(refreshLive,250);
});

window.vsAuth?.ready.then(refreshLive);

/* Programul și artiștii puși de organizator (backend/program/program-live.js): pagina deschisă se redesenează, iar un
   concert salvat care s-a mutat sau s-a anulat vine ca notificare. */
addEventListener("vs-program",event => {
  for (const change of event.detail?.changes || []) {
    if (!state.saved.has(change.id) && !change.id.startsWith("x-")) continue;
    showToast(change.text);
    window.vsPush?.notify({ title:"Programul s-a schimbat", body:change.text, tag:"program-"+change.id });
  }
  if (["program","artists","dashboard"].includes(state.page)) renderStandalone();
  else refreshLive();
});

/* O modificare de program publicată din alt tab (organizatorul) ajunge aici: starea se reîncarcă, apare punctul de
   notificare și o notificare de sistem (announceChanges, program/schimbari.js). */
announceChanges();
addEventListener("storage", event => {
  if (event.key!==storageKey) return;
  const fresh = loadDemo();
  for (const key of Object.keys(demoDefaults())) state[key] = fresh[key];
  announceChanges();
  renderHeader();
  if (state.page==="program") renderStandalone();
});
