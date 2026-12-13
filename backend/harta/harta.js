"use strict";

/* Harta 3D a festivalului (map.js) în pagină: panourile scenelor și zonelor, turul ghidat, traseele, localizarea. */

const perspectives = {
  gold: { label: "Golden Circle frontal", type: "gold", visibility: "Centrată, aproape de scenă", space: "Moderat", entry: "Intrarea A · 6 min" },
  front: { label: "Acces general frontal", type: "general", visibility: "Centrată, cu toată scena în cadru", space: "Generos", entry: "Intrarea A · 5 min" },
  side: { label: "Acces general lateral", type: "general", visibility: "Oblică, din lateralul scenei", space: "Generos", entry: "Intrarea A · 5 min" },
  vip: { label: "Terasa VIP", type: "vip", visibility: "Laterală, de la înălțime, peste public", space: "Larg, cu locuri la bar", entry: "Intrarea A · 4 min, culoar VIP" },
};

/* Punctul de vedere de pe terasa VIP, adăugat fără să modificăm map.js. */
if (window.audiencePlaces && !audiencePlaces.vip) audiencePlaces.vip = { position: [-45.5, 5.6, 9], target: [-27, 6.1, 29], zoom: .9 };

const tourStops = [
  { id:"gate", description:"Intrarea principală, în colțul de nord-vest. Aleea mare trece pe lângă satul brandurilor și food court, apoi coboară spre scene." },
  { id:"main", description:"Scena principală, cu aripi în trepte și ecran LED central. În fața ei se deschide câmpul mare, cu o alee neon până la turnul de sunet." },
  { id:"gold", description:"Zona delimitată imediat în fața scenei, de o parte și de alta a aleii neon. De aici vezi frontal pupitrul și ecranul LED." },
  { id:"orbit", description:"Scena secundară, în sudul festivalului. În fața ei se află piața cu spirala de nisip, încadrată de palmieri, iar mai sus este Poiana Luminilor." },
];

const canvas = document.getElementById("festival-map");

const map = createFestivalMap(canvas, nodes["map-markers"], icon, locate, (yaw,project,viewportWidth,viewportHeight) => {
  const needle = nodes["map-tools"].querySelector(".compass svg");
  if (needle) needle.style.transform = "rotate("+(-yaw*180/Math.PI)+"deg)";
  if (state.tour) positionTourStop(project(tourStops[state.tourIndex].id),viewportWidth,viewportHeight);
});

if (!map.supports3d) {
  state.mode = "2d";
  document.querySelector('[data-mode="3d"]').disabled = true;
}

let mapInView = false;

new IntersectionObserver(([entry]) => {
  mapInView = entry.isIntersecting;
  map.setVisible(mapInView && !nodes.workspace.hidden);
}).observe(nodes.workspace);

function panelHead(kicker,title,symbol,color="#bf98ff") {
  return `<div class="panel-head" style="--tone:${color}"><div class="panel-heading"><span class="panel-icon">${icon(symbol,20)}</span>
    <div><div class="panel-kicker">${kicker}</div><h2 class="panel-title">${title}</h2></div></div>
    <button type="button" class="icon-button panel-close" data-action="close-panel" aria-label="Închide detaliile">${icon("close",15)}</button></div>`;
}

function zoneRow(id) {
  const zone = zones[id], place = festivalPlaces[id];
  const included = covers(state.ticket,id);
  return `<button type="button" class="zone-row ${id==="gold" ? "gold" : ""}" data-place="${id}" data-zone="true" style="--tone:${place.color}">
    <span class="zone-icon">${icon(id==="gold" || id==="vip" ? "crown" : "users",15)}</span>
    <span class="zone-text"><strong>${zone.name}</strong><small>${zone.entry} · ${conditions()[id].crowd}% ocupare</small></span>
    <span class="zone-price">${included ? "Inclus" : zone.price===null ? "Invitație" : money(zone.price)}</span>${icon("chevron",13)}</button>`;
}

function stagePanel(id) {
  const stage = stages[id];
  const shows = allShows().filter(item=>item.stage===id);
  const active = shows.find(item=>item.status==="live");
  const next = shows.find(item=>item.start>clock && item.status!=="cancelled");
  const tone = festivalPlaces[id].color;
  const stageAction = id!=="main" ? button("program-stage","Vezi programul scenei","primary-button","calendar",id)
    : map.supports3d ? button("view","Cum se vede de aici?","primary-button","eye","gold")
    : `<button type="button" class="primary-button" data-stage-view="beach-please">${icon("eye",16)}Cum se vede de aici?</button>`;
  return `${panelHead(stage.description,stage.name,"music",festivalPlaces[id].color)}
    ${active ? `<div class="artist-card ${stage.image ? id : "artist-no-photo"}" style="--tone:${tone}">${stage.image ? `<img src="${stage.image}" alt="${stage.photo}">` : ""}
      ${statusPill("live","Acum pe scenă")}
      <div><h3 class="artist-name">${active.name}</h3><p class="artist-meta">${active.genre} <span>·</span> ${active.start}–${active.end}</p></div>
    </div>` : '<p class="detail-copy">Scena este în pauză la ora din simulare.</p>'}
    ${next ? `<div class="info-band"><span class="info-band-icon">${icon("clock",16)}</span><div><span class="mini-label">${next.status==="late" ? "URMEAZĂ · DECALAT" : "URMEAZĂ"}</span><strong>${next.name}</strong></div><span class="band-time">${next.start}–${next.end}</span></div>` : ""}
    <div class="stage-actions">${stageAction}</div>
    <h3 class="section-label">Zone de acces</h3><div class="zone-list">${stage.zones.map(zoneRow).join("")}</div>`;
}

function occupancy(id) {
  const {crowd} = conditions()[id], {label,color} = crowdLevel(crowd);
  return `<div class="occupancy" style="--tone:${color}"><div class="occupancy-head"><span>Ocupare estimată</span><strong>${crowd}%</strong></div>
    <span class="meter" role="meter" aria-label="Ocupare estimată" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${crowd}"><span style="width:${crowd}%"></span></span><small>${label}</small></div>`;
}

function zonePanel(id) {
  const zone = zones[id], place = festivalPlaces[id];
  const owned = covers(state.ticket,id);
  const perspectiveId = id in perspectives ? id : "front";
  return `${panelHead("Zonă de acces",zone.name,zone.price===null || id==="gold" ? "crown" : "users",place.color)}
    <p class="detail-copy">${zone.description}</p>
    <dl class="detail-list"><div><dt>Acces</dt><dd>${id in tierRank && id!=="general" ? zone.name : "Acces general"}</dd></div><div><dt>Preț bilet</dt><dd>${zone.price===null ? "—" : money(zone.price)}</dd></div><div><dt>Intrare recomandată</dt><dd>${zone.entry}</dd></div></dl>
    ${occupancy(id)}
    ${owned ? `<p class="panel-tag">${icon("check",15)} Inclus în biletul tău</p>` : ""}
    <div class="panel-footer">
      ${stages[id] ? button("program-stage","Vezi programul scenei","primary-button","calendar",id) : !map.supports3d ? "" : button("view","Cum se vede de aici?","primary-button","eye",perspectiveId)}
      ${id in tierRank && !owned ? button("upgrade","Upgrade la "+zone.name+" · +"+money(zone.price-tickets[state.ticket].price),"secondary-button","ticket",id) : ""}
    </div>`;
}

function landmarkPanel(id) {
  const place = festivalPlaces[id];
  const content = {
    gate: ["Intrare festival","Intrarea principală, în colțul de nord-vest. Aleea mare trece pe lângă satul brandurilor și coboară spre Beach, Please! Stage.","Beach, Please! Stage · 6 min"],
    east: ["Intrare festival","Intrarea fast lane din colțul de sud-est, dinspre stradă. Cea mai apropiată de Space Theatre și Hype Play.","Space Theatre · 4 min"],
    aid: ["Punct de asistență","Cabina de prim ajutor de pe aleea de est, între "+stages.arena.name+" și plajă.","Intrarea B · 3 min"],
    aidWest: ["Punct de asistență","Centrul medical din vestul festivalului, lângă Zona VIP.","Beach, Please! Stage · 3 min"],
    food: ["Mâncare și băuturi","Zeci de standuri cu mâncare și băuturi, mese comune sub ghirlande de lumini și un teren de sport, în nordul festivalului.","Intrarea A · 4 min"],
    rest: ["Zonă de relaxare","Parcul central, cu alei în X, o piațetă rotundă și copaci cu flori violet.","Space Theatre · 2 min"],
    water: ["Serviciu","Punct de reumplere a sticlelor pe aleea dintre food court și Beach, Please! Stage.","Beach, Please! Stage · 2 min"],
    village: ["Activări de brand","Aproximativ 15 chioșcuri și standuri pop-up între Intrarea A și Beach, Please! Stage.","Intrarea A · 3 min"],
  }[id];
  return `${panelHead(content[0],place.label,place.icon,place.color)}
    <p class="detail-copy">${content[1]}</p><div class="info-band"><span class="info-band-icon">${icon("route",17)}</span><div><span class="mini-label">Pe jos</span><strong>${content[2]}</strong></div></div>
    ${id===state.sosAid && state.sos ? `<p class="inline-note">Alerta ta SOS · ${festivalPlaces[state.sos].label}</p>` : ""}
    <p class="panel-tag">${icon("pin",15)} Cod reper: ${placeCodes[id]}</p>
    <div class="panel-footer">${place.icon==="cross" ? button("sos","Cere ajutor (SOS)","secondary-button","alert") : ""}</div>`;
}

function perspectivePanel() {
  const view = perspectives[state.perspective];
  const tier = view.type, owned = covers(state.ticket,tier);
  return `${panelHead("Beach, Please! Stage","Cum se vede de aici?","eye")}
    <p class="detail-copy">Compară concertul din General Access, Golden Circle și VIP. Camera se mută în locul ales.</p>
    <div class="perspective-list">${Object.entries(perspectives).map(([id,option])=>{
      const {position,target} = audiencePlaces[id];
      const distance = Math.round(Math.hypot(position[0]-target[0],position[2]-target[2]));
      return `<button type="button" class="view-row" data-action="view" data-value="${id}" aria-pressed="${id===state.perspective}" style="--tone:${festivalPlaces[option.type].color}"><span class="zone-icon">${icon(option.type==="general" ? "eye" : "crown",15)}</span><span class="zone-text"><strong>${option.label}</strong><small>${covers(state.ticket,option.type) ? "Inclus în biletul tău" : tickets[option.type].name+" · "+money(tickets[option.type].price)}</small></span><span class="zone-price">${distance} m</span></button>`;
    }).join("")}</div>
    <div class="stage-view-options">
      ${window.vsStageView?.hasAngle(state.perspective) ? button("toggle-view-media",vsStageView.mapViewIsRequested() ? "Arată modelul 3D" : "Redă simularea video","text-button","eye") : ""}
      <button type="button" class="text-button" data-stage-view="neversea">${icon("eye",15)} Compară cu Neversea</button>
    </div>
    <dl class="detail-list"><div><dt>Vizibilitate</dt><dd>${view.visibility}</dd></div><div><dt>Spațiu</dt><dd>${view.space}</dd></div><div><dt>Acces</dt><dd>${view.entry}</dd></div></dl>
    <div class="panel-footer">${owned ? `<p class="panel-tag">${icon("check",15)} Zona este inclusă în biletul tău</p>` : button("upgrade","Upgrade la "+tickets[tier].name+" · +"+money(tickets[tier].price-tickets[state.ticket].price),"primary-button","ticket",tier)}
      ${button("purchase","Cumpără bilet "+tickets[tier].name,"secondary-button","ticket",tier)}
      ${button("reset","Înapoi la ansamblu","text-button","panorama")}</div>`;
}

function featuredLiveShows() {
  return allShows().filter(show=>show.status==="live" && (show.stage==="main" || show.stage==="orbit"));
}

function liveShowRows(shows) {
  return shows.map(show=>`<button class="live-artist" type="button" data-place="${show.stage}" style="--stage-color:${festivalPlaces[show.stage].color}"><span class="live-stage-icon">${icon("music",16)}</span><span><strong>${show.name}</strong><small>${stages[show.stage].name}</small></span><time>${show.end}</time></button>`).join("");
}

function renderLivePanel() {
  const panel = nodes["live-panel"];
  panel.hidden = state.role!=="participant" || state.page!=="map" || state.entry || state.tour || state.panel!=="overview" || state.sosPicking || Boolean(state.previewRoute || state.route);
  if (panel.hidden) return;
  panel.innerHTML = `<div class="live-panel-head"><h2>Acum pe scene</h2><span class="live-signal" aria-hidden="true"></span></div>
    ${liveShowRows(featuredLiveShows())}
    ${button("program-stage","Vezi tot programul","text-button","calendar","all")}`;
}

function renderPanel() {
  const panel = nodes["detail-panel"];
  const open = state.panel!=="overview" && !state.tour;
  nodes.workspace.classList.toggle("has-inspector",open);
  panel.hidden = !open;
  panel.classList.toggle("sheet-open",open);
  renderLivePanel();
  if (!open) return;
  const id = state.selected;
  const content = state.role==="organizer" && state.panel!=="place" ? organizerPanel()
    : state.page==="memories" ? memoryPanel(id)
    : state.panel==="perspective" ? perspectivePanel()
    : state.panel==="zone" ? zonePanel(id)
    : id in stages ? stagePanel(id)
    : id in zones ? zonePanel(id)
    : landmarkPanel(id);
  panel.innerHTML = content;
}

nodes["map-tools"].innerHTML = `<span class="compass" aria-label="Nord">N${icon("compass",16)}</span>
  <div class="zoom-block"><button type="button" data-action="zoom-in" aria-label="Apropie harta">${icon("plus",17)}</button>
  <button type="button" data-action="zoom-out" aria-label="Depărtează harta">${icon("minus",17)}</button></div>
  <button class="reset-map" type="button" data-action="reset" title="Înapoi la ansamblu" aria-label="Înapoi la ansamblu">${icon("reset",17)}</button>`;

function renderMap() {
  const isMemory = state.page==="memories";
  nodes.workspace.classList.toggle("is-touring",state.tour);
  nodes.workspace.classList.toggle("has-perspective",state.panel==="perspective" && !state.tour);
  nodes["tour-scroll"].hidden = !state.tour;
  nodes["tour-stop"].hidden = !state.tour;
  if (!state.tour) nodes["map-tour"].innerHTML = isMemory || state.role==="organizer" || !map.supports3d ? "" :
    button("start-tour","Explorează festivalul","primary-button tour-launch","compass");
  nodes["map-title"].textContent = isMemory ? "Arhiva festivalului" : "Harta festivalului";
  document.querySelectorAll("[data-mode]").forEach(item=>item.setAttribute("aria-pressed",String(item.dataset.mode===state.mode)));
  canvas.setAttribute("aria-label",state.mode==="3d" ? "Modelul tridimensional al festivalului" : "Harta festivalului de sus");
  nodes["mobile-sos"].innerHTML = isMemory || state.role==="organizer" ? "" : button("sos","SOS","map-action sos","alert");
  const perspective = state.panel==="perspective";
  if (!perspective || state.tour || isMemory) window.vsStageView?.hideMapView();
  nodes["view-caption"].hidden = !perspective && !state.sosPicking && map.supports3d;
  nodes["view-caption"].innerHTML = state.sosPicking
    ? icon("pin",17)+" Alege un reper pentru SOS demo"
    : map.supports3d ? icon("eye",17)+" "+perspectives[state.perspective].label : icon("map",17)+" Hartă 2D · Mod compatibil";
  nodes["map-instruction"].innerHTML = icon("hand",15)+(perspective ? "Trage pentru a privi · Ctrl + scroll pentru zoom" : state.mode==="3d" ? "Trage pentru a roti · Shift pentru deplasare · Ctrl + scroll pentru zoom" : "Trage pentru a deplasa · Ctrl + scroll pentru zoom");
  const showUpdates = state.role==="participant" && state.page==="map" && !state.tour && !perspective && !state.sosPicking;
  const change = latestChanges().find(item=>!state.accepted.includes(item.key) && !state.read.has(item.key))
    || latestChanges().find(item=>!state.accepted.includes(item.key));
  const plan = change && festivalModel.alternativeFor(change,allShows(),conditions());
  const route = state.previewRoute ?? state.route;
  const isAlert = showUpdates && !state.previewRoute && change && (!route || !state.read.has(change.key));
  const showRoute = showUpdates && route && state.panel==="overview";
  nodes["map-alert"].hidden = !isAlert && !showRoute;
  nodes["map-alert"].classList.toggle("route-summary",Boolean(showRoute && !isAlert));
  if (isAlert) {
    nodes["map-alert"].innerHTML = `<span>${icon("bell",15)} ${change.after.name} · ${change.after.cancelled ? "anulat" : "program modificat"}</span>${button("plan",plan ? "Salvează-mi seara" : "Vezi modificarea","secondary-button compact","",change.key)}`;
  } else if (showRoute) {
    nodes["map-alert"].innerHTML = `<span>${icon("route",15)} ${routeLabel(route)} · ${route.minutes} min</span>${state.previewRoute
      ? button("hide-preview-route","Ascunde traseul","secondary-button compact","close")
      : button("program-stage","Programul meu","secondary-button compact","calendar","saved")}`;
  }
  const predicted = state.forecast && !isMemory && typeof forecastSnapshot === "function" ? forecastSnapshot(conditions(),allShows()) : null;
  const mapConditions = predicted ? Object.fromEntries(Object.entries(conditions()).map(([id,z])=>[id,{...z,crowd:predicted.zones[id]?.forecast ?? z.crowd}])) : conditions();
  const legend = isMemory ? [["#c396ff","Scene cu arhivă"],["#a29ac0","Alte repere"]] : state.crowd || predicted
    ? [["#83e6b7","Redusă"],["#f3bd78","Moderată"],["#f28a9c","Ridicată"]]
    : [["#bd91ff","Scene"],["#f3c47c","Golden Circle"],["#8c91eb","Acces general"],["#7bd9ab","Prim ajutor"]];
  if (route && !isMemory) legend.push(["#a0ffde","Traseu"]);
  nodes["map-legend"].innerHTML = `<div class="legend-items">${legend.map(([color,label])=>`<span class="legend-item"><i class="legend-dot" style="--legend:${color}"></i>${label}</span>`).join("")}</div>
    <div class="map-actions">${isMemory ? "" : `<button class="map-action" type="button" data-action="crowd" aria-pressed="${state.crowd && !state.forecast}">${icon("signal",14)} Aglomerație</button><button class="map-action" type="button" data-action="forecast" aria-pressed="${Boolean(state.forecast)}">${icon("signal",14)} Prognoză +15 min (model)</button>${state.role==="organizer" ? `<a class="map-action" href="harta-vie.html">${icon("layers",14)} Harta vie 3D</a>` : ""}`}
    ${isMemory || state.role==="organizer" ? "" : button("sos","SOS","map-action sos","alert")}</div>`;
  map.update({
    selected: state.selected,
    crowd: !isMemory && (state.crowd || Boolean(predicted)),
    conditions: mapConditions,
    memories: isMemory ? Object.keys(stages).filter(id=>id in festivalPlaces) : [],
    ticket: isMemory ? "general" : state.ticket,
    route: isMemory ? null : route,
    sos: isMemory ? "" : state.sos,
    aid: isMemory ? "" : state.sosAid,
    guided: state.tour,
    picking: state.sosPicking,
  });
  renderLivePanel();
}

function setMode(mode) {
  if (mode==="3d" && !map.supports3d) return;
  if (state.tour) closeTour(false);
  if (mode==="2d" && state.panel==="perspective") state.panel = "place";
  state.mode = mode;
  map.setMode(mode);
}

function revealMapAboveSheet() {
  if (nodes.workspace.getBoundingClientRect().top<0) window.scrollTo(0,0);
}

function locate(id, asZone = false) {
  if (state.sosPicking) {
    state.sosPicking = false;
    openSos(id);
    renderMap();
    return;
  }
  const fromEntry = state.entry;
  state.entry = false;
  if (state.page!=="map" && state.page!=="memories") {
    state.page = "map";
    window.scrollTo(0,0);
  }
  state.tour = false;
  state.selected = id;
  state.panel = asZone ? "zone" : "place";
  map.focus(id);
  render();
  if (fromEntry) {
    window.scrollTo(0,0);
    nodes["detail-panel"].querySelector(".panel-close")?.focus({preventScroll:true});
  } else revealMapAboveSheet();
}

function openView(id) {
  if (!map.supports3d || !perspectives[id]) return;
  if (state.entry || state.page!=="map") switchPage("map");
  state.selected = perspectives[id].type;
  state.perspective = id;
  state.mode = "3d";
  state.panel = "perspective";
  window.vsStageView?.prepareMapView(id);
  map.perspective(id,() => {
    if (state.page==="map" && state.panel==="perspective" && state.perspective===id && window.vsStageView?.mapViewIsRequested()) {
      vsStageView.revealMapView(id);
    }
  });
  renderMap();
  renderPanel();
  nodes["detail-panel"].querySelector('.view-row[aria-pressed="true"]').focus({preventScroll:true});
  revealMapAboveSheet();
}

function toggleViewMedia() {
  if (!window.vsStageView?.hasAngle(state.perspective)) return;
  if (vsStageView.mapViewIsRequested()) vsStageView.hideMapView();
  else vsStageView.revealMapView(state.perspective);
  renderPanel();
  nodes["detail-panel"].querySelector('[data-action="toggle-view-media"]')?.focus({preventScroll:true});
}

function positionTourStop(point,width,height) {
  const node = nodes["tour-stop"];
  if (width<=650) return;
  const cardWidth = 255;
  const x = Math.max(20,Math.min(width-20-cardWidth,point.x<width*.53 ? point.x+34 : point.x-cardWidth-34));
  const y = Math.max(112,Math.min(height-220,point.y-33));
  node.style.setProperty("--stop-x",x+"px");
  node.style.setProperty("--stop-y",y+"px");
  node.classList.toggle("card-left-of-point",x<point.x);
}

function renderTourStop() {
  const {id,description} = tourStops[state.tourIndex];
  const place = festivalPlaces[id];
  const node = nodes["tour-stop"];
  node.style.setProperty("--stop-color",place.color);
  node.innerHTML = `<span class="tour-stop-icon">${icon(place.icon,18)}</span><div><h2>${place.label}</h2><p>${description}</p></div>`;
  nodes["map-tour"].querySelector(".tour-current").textContent = (state.tourIndex+1)+" / "+tourStops.length;
  nodes["map-tour"].querySelector('[data-action="tour-back"]').disabled = state.tourIndex===0;
  nodes["map-tour"].querySelector('[data-action="tour-next"]').disabled = state.tourIndex===tourStops.length-1;
}

function startTour() {
  if (!map.supports3d) return;
  state.previewRoute = null;
  if (state.entry) {
    state.entry = false;
    renderHeader();
    renderEntry();
    renderIntro();
  }
  state.tour = true;
  state.tourIndex = 0;
  state.mode = "3d";
  state.panel = "overview";
  state.selected = tourStops[0].id;
  state.sosPicking = false;
  nodes["map-tour"].innerHTML = `<div class="tour-navigation" aria-label="Controalele turului"><span class="tour-current"></span>
    <button class="icon-button" type="button" data-action="tour-back" aria-label="Oprirea anterioară">${icon("back",17)}</button>
    <button class="icon-button" type="button" data-action="tour-next" aria-label="Oprirea următoare">${icon("chevron",17)}</button>
    ${button("end-tour","Ieși din tur","secondary-button","close")}</div><span class="tour-help">Derulează pentru a deplasa camera</span>`;
  renderMap();
  renderPanel();
  const scroller = nodes["tour-scroll"];
  scroller.scrollTop = 0;
  map.guide(0,true);
  renderTourStop();
  window.scrollTo(0,0);
  scroller.focus({preventScroll:true});
}

function closeTour(restoreFocus = true) {
  if (!state.tour) return;
  state.tour = false;
  state.panel = "overview";
  renderMap();
  renderPanel();
  if (restoreFocus) nodes["map-tour"].querySelector("button")?.focus({preventScroll:true});
}

function scrollToTourStop(index) {
  const scroller = nodes["tour-scroll"];
  const fraction = Math.max(0,Math.min(tourStops.length-1,index))/(tourStops.length-1);
  scroller.scrollTo({top:(scroller.scrollHeight-scroller.clientHeight)*fraction,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
}

nodes["tour-scroll"].addEventListener("scroll",event=>{
  if (!state.tour) return;
  const scroller = event.currentTarget;
  const span = scroller.scrollHeight-scroller.clientHeight;
  if (!span) return;
  const position = Math.max(0,Math.min(tourStops.length-1,scroller.scrollTop/span*(tourStops.length-1)));
  const index = Math.round(position);
  if (index!==state.tourIndex) {
    state.tourIndex = index;
    state.selected = tourStops[index].id;
    map.update({selected:state.selected});
    renderTourStop();
  }
  map.guide(position);
},{passive:true});

document.addEventListener("keydown",event=>{
  if (!state.tour || nodes.dialog.open) return;
  if (event.key==="Escape") closeTour();
  else if (event.target===nodes["tour-scroll"] && ["ArrowDown","ArrowUp","PageDown","PageUp"].includes(event.key)) {
    scrollToTourStop(state.tourIndex+(["ArrowDown","PageDown"].includes(event.key) ? 1 : -1));
  } else return;
  event.preventDefault();
});

function goToRoute(preview = false) {
  const route = preview ? festivalModel.routeBetween("main","orbit",conditions()) : state.route;
  if (!route) return;
  if (nodes.dialog.open) nodes.dialog.close();
  state.selected = "";
  state.tour = false;
  state.entry = false;
  state.previewRoute = preview ? route : null;
  state.page = "map";
  state.panel = "overview";
  map.frameRoute(route);
  render();
  window.scrollTo(0,0);
  if (preview) nodes["map-alert"].querySelector("button")?.focus({preventScroll:true});
}

function closePanel() {
  state.sosPicking = false;
  state.panel = state.role==="organizer" && state.panel!=="organizer" ? "organizer" : "overview";
  state.selected = "";
  map.reset();
  renderMap();
  renderPanel();
}

function changeStageFilter(id) {
  state.filter = id;
  switchPage("program");
  document.getElementById("page-title").focus({preventScroll:true});
}
