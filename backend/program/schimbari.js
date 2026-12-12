"use strict";

/* Modificările de program: cardul schimbării, notificările, „Vezi opțiunile” (planul recomandat, ce înseamnă
   pentru bilet, compensațiile) și salvarea concertelor în programul tău. */

/* One schedule change, drawn as before → after, with the alternative for the visitor. A cancelled one says "Anulat"
   only once (the badge): one line with what it was, then the alternative, big, as the thing to do next.
   The organizer sees the same card, with what was sent to the participants instead of the plan button. */
function changeCard(change, organizer = false) {
  const {before,after} = change;
  const cancelled = Boolean(after.cancelled);
  const alt = organizer ? null : festivalModel.alternativeFor(change,allShows(),conditions());
  const saves = before.saves || after.saves || 0;
  return `<article class="chg-card ${cancelled ? "is-cancelled" : "is-moved"}" style="--tone:${festivalPlaces[before.stage].color};--tone-2:${cancelled ? "#ff6b7d" : festivalPlaces[after.stage].color}">
    <header class="chg-head"><span class="chg-badge"><i aria-hidden="true"></i>${cancelled ? "Anulat" : "Reprogramat"}</span>
      <span class="chg-saves">${icon("bookmark",13)} ${count(saves)} salvări</span></header>
    <h3>${after.name}</h3>
    <p class="chg-genre">${before.genre || ""}</p>
    ${cancelled
      ? `<p class="chg-was"><small>Trebuia la</small><s>${before.start}</s><span>${stages[before.stage].name}</span></p>`
      : `<div class="chg-flow">
      <div class="chg-slot is-before"><small>Inițial</small><strong>${before.start}</strong><span>${stages[before.stage].name}</span></div>
      <div class="chg-arrow" aria-hidden="true"><span></span></div>
      <div class="chg-slot is-after"><small>Nou</small><strong>${after.start}</strong><span>${stages[after.stage].name}</span></div>
    </div>`}
    ${alt ? `<div class="chg-alt${cancelled ? " is-lead" : ""}">${icon("route",cancelled ? 18 : 16)}<div><small>${cancelled ? "Mergi în schimb la" : "Alternativa ta"}</small><strong>${alt.show.name}</strong>
      <span>${stages[alt.show.stage].name} · ${alt.show.start}${alt.route ? " · "+alt.route.minutes+" min pe jos" : ""}</span></div></div>` : ""}
    <footer class="chg-actions">${organizer
      ? `<span class="chg-note">${icon("bell",14)} Participanții au primit notificarea</span>`
      : button("plan","Vezi opțiunile","chg-btn","",change.key)}</footer>
  </article>`;
}

function alertItem(action,name,description,symbol,value="") {
  return `<button class="alert-item" type="button" data-action="${action}" data-value="${value}">${icon(symbol,17)}<span><strong>${name}</strong><small>${description}</small></span>${icon("chevron",15)}</button>`;
}

function latestChanges() {
  const seen = new Set();
  return [...state.changes].reverse().filter(change=>{
    if (seen.has(change.after.id)) return false;
    seen.add(change.after.id);
    return true;
  });
}

function cancellationChange(id) {
  const after = showById(id);
  if (!after?.cancelled) return null;
  return latestChanges().find(change=>change.after.id===id) || {key:"initial-"+id,before:{...after,cancelled:false},after};
}

function notificationItems() {
  const changes = latestChanges();
  const cancellation = cancellationChange("noir");
  if (cancellation && !changes.some(change=>change.key===cancellation.key)) changes.push(cancellation);
  const show = liveSurprise();
  return show ? [...changes,{key:"surprise-"+show.id,invite:true}] : changes;
}

function routeLabel(route) {
  return [route.departure,stages[route.from].name].filter(Boolean).join(" ")+" → "+[route.arrival,stages[route.to].name].filter(Boolean).join(" ");
}

function changesPanel() {
  const changes = notificationItems().filter(item=>!item.invite);
  return `<section class="secondary-section change-log"><div class="section-head"><h2>${icon("bell")}Modificări de program</h2>
      <span class="change-count">${changes.length} ${changes.length===1 ? "modificare publicată" : "modificări publicate"}</span></div>
    <div class="chg-grid">${changes.length ? changes.map(change=>changeCard(change,true)).join("") : '<p class="empty">Încă nu sunt modificări publicate.</p>'}</div></section>`;
}

function openAlerts() {
  const items = notificationItems();
  items.forEach(item=>state.read.add(item.key));
  persistDemo();
  renderHeader();
  openDialog("Festival live","Notificări",`<div class="alert-list drawer-list">
    ${items.map(item=>item.invite
      ? alertItem("surprise","Concert-surpriză · "+esc(liveSurprise()?.artist || ""),liveSurprise() ? liveSurprise().start+" · "+stages[liveSurprise().stage].name : "","sparkle")
      : alertItem("plan",item.after.name+" · "+(item.after.cancelled ? "Anulat" : item.after.start),
        item.after.cancelled ? "Vezi alternativa disponibilă" : "Modificare pe "+stages[item.after.stage].name,
        item.after.cancelled ? "alert" : "bell",item.key)).join("")}
  </div>`,false,true);
}

/* Ce poate oferi organizatorul când o modificare afectează un bilet plătit. Alegerea se face la publicare. */
const offers = {
  credit: { label:"Credit de 50 lei pe brățară", short:"Credit 50 lei", detail:"Se încarcă pe brățara cashless, valabil la orice stand." },
  surprise: { label:"Acces prioritar la concertul-surpriză", short:"Prioritate la surpriză", detail:"Intri primul în zona concertului-surpriză, când organizatorul îl anunță." },
  refund: { label:"Rambursarea diferenței de categorie", short:"Rambursare diferență", detail:"Pentru Golden Circle și VIP, când artistul mutat nu mai cântă în zona plătită." },
  none: { label:"Fără compensație", short:"—", detail:"" },
};

function changeOffer(change) {
  return change.offer || (change.after.cancelled ? "credit" : "none");
}

function ticketImpact(change) {
  const {before,after} = change;
  const ticket = tickets[state.ticket];
  const premium = state.ticket!=="general";
  const lostZone = premium && before.stage==="main" && (after.cancelled || after.stage!=="main");
  const offerId = changeOffer(change);
  const options = [offerId!=="none" ? offerId : "", lostZone && offerId!=="refund" ? "refund" : ""].filter(Boolean);
  const claimed = state.claims[change.key];
  const valid = [
    ticket.name+" rămâne valabil pentru toată ziua și toate scenele.",
    after.cancelled ? "Concertul anulat nu mai apare în programul tău; restul concertelor salvate rămân." : "Accesul tău funcționează și la noua oră, "+after.start+", pe "+stages[after.stage].name+".",
    lostZone ? "Zona "+zones[state.ticket].name+" e doar la Beach, Please! Stage, deci nu se aplică acestui set." : premium ? "Zona "+zones[state.ticket].name+" rămâne valabilă la Beach, Please! Stage." : "",
  ].filter(Boolean);
  return `<section class="impact-box"><h3 class="section-label">${icon("ticket",15)} Biletul tău · ${ticket.name}</h3>
    <ul class="impact-list">${valid.map(line=>`<li>${icon("check",14)}${line}</li>`).join("")}</ul>
    ${options.length ? `<h3 class="section-label">Ce îți oferă organizatorul</h3><div class="impact-offers">${options.map(id=>`
      <button type="button" class="impact-offer" data-action="claim-offer" data-value="${change.key}|${id}" aria-pressed="${claimed===id}" ${claimed && claimed!==id ? "disabled" : ""}>
        <strong>${offers[id].label}</strong><small>${claimed===id ? "Ales · confirmat în contul tău" : offers[id].detail}</small></button>`).join("")}</div>` : ""}
  </section>`;
}

function claimOffer(value) {
  const [key,id] = value.split("|");
  if (state.claims[key] || !offers[id]) return;
  state.claims = {...state.claims,[key]:id};
  persistDemo();
  showToast(offers[id].label+" · confirmat în cont.");
  openPlan(key);
}

/* „Vezi opțiunile”: ce s-a schimbat (înainte → acum), apoi opțiunile participantului ca niște carduri de ales —
   planul recomandat (alt concert + drumul pe jos, calculat cu aglomerația), varianta de a păstra programul, apoi ce
   înseamnă schimbarea pentru bilet și ce compensație oferă organizatorul. */
function openPlan(key) {
  const change = notificationItems().find(item=>item.key===key && !item.invite);
  if (!change) return;
  const {before,after} = change;
  const plan = festivalModel.alternativeFor(change,allShows(),conditions());
  const applied = state.accepted.includes(change.key);
  const cancelled = Boolean(after.cancelled);
  state.read.add(change.key);
  persistDemo();
  renderHeader();
  const summary = cancelled ? esc(after.name)+" nu mai cântă în seara asta. Restul programului tău rămâne neschimbat."
    : esc(after.name)+" se mută de la "+before.start+" la "+after.start+(after.stage!==before.stage ? ", pe "+stages[after.stage].name : "")+".";
  const flow = `<div class="opt-flow">
      <div class="opt-slot"><small>Inițial</small><strong>${before.start}</strong><span>${stages[before.stage].name}</span></div>
      <span class="opt-arrow" aria-hidden="true">${icon("chevron",18)}</span>
      ${cancelled ? `<div class="opt-slot is-void"><small>Acum</small><strong>Anulat</strong><span>Nu mai are loc</span></div>`
        : `<div class="opt-slot is-new"><small>Acum</small><strong>${after.start}</strong><span>${stages[after.stage].name}</span></div>`}
    </div>`;
  const options = [];
  if (plan) {
    const alt = plan.show;
    const steps = plan.cancelled
      ? [[alt.start+"–"+alt.end,alt.name+" · "+stages[alt.stage].name],["Drum",plan.route ? routeLabel(plan.route)+" · "+plan.route.minutes+" min pe jos" : "Aceeași zonă"]]
      : [[alt.start+"–"+alt.end,alt.name+" · "+stages[alt.stage].name],[plan.departure,"Pleci spre "+stages[after.stage].name+" · "+plan.route.minutes+" min pe jos"],
         [plan.arrival,"Ajungi "+(plan.buffer ? "cu "+plan.buffer+" min înainte" : "chiar la început")],[after.start,after.name+" · "+stages[after.stage].name]];
    options.push(`<article class="opt-card is-recommended">
        <header><span class="opt-badge">${icon("check",12)} Recomandat</span><h3>${plan.cancelled ? "Mergi la "+esc(alt.name) : "Prinde și "+esc(alt.name)}</h3></header>
        <p>${plan.cancelled ? "Concertul cel mai apropiat ca oră, pe altă scenă, cu drumul calculat după aglomerația de acum." : "Ai timp de un concert înainte și ajungi la "+esc(after.name)+" fără grabă."}</p>
        <ol class="opt-steps">${steps.map(([time,text])=>`<li><time>${time}</time><span>${esc(text)}</span></li>`).join("")}</ol>
        ${button("accept-plan",applied ? "Arată traseul" : plan.cancelled ? "Salvează alternativa" : "Acceptă planul","primary-button","route",change.key)}
      </article>`);
  }
  options.push(`<article class="opt-card">
      <header><h3>${cancelled ? "Alege alt concert" : "Păstrează noua oră"}</h3></header>
      <p>${cancelled ? "Vezi tot programul serii pe scene și salvează ce îți place." : esc(after.name)+" rămâne în programul tău, la "+after.start+" pe "+stages[after.stage].name+"."}</p>
      ${cancelled ? `<button type="button" class="secondary-button" data-nav="program">${icon("calendar",15)}Deschide programul</button>`
        : button("show-stage","Vezi scena pe hartă","secondary-button","pin",after.stage)}
    </article>`);
  openDialog(cancelled ? "Concert anulat" : "Program modificat","Opțiunile tale",`
    <div class="opt" style="--tone:${festivalPlaces[before.stage].color}">
      <div class="opt-hero"><div><p class="opt-artist">${esc(after.name)}</p><p class="opt-summary">${summary}</p></div>${flow}</div>
      <h3 class="opt-label">Ce poți face</h3>
      <div class="opt-grid">${options.join("")}</div>
      ${ticketImpact(change)}
    </div>
    ${dialogActions(button("close-dialog","Mai târziu","secondary-button"))}`);
  nodes.dialog.classList.add("is-wide");
}

function openCancelPlan(id) {
  const change = cancellationChange(id);
  if (change) openPlan(change.key);
}

function acceptPlan(key) {
  const change = notificationItems().find(item=>item.key===key && !item.invite);
  if (!change) return;
  const plan = festivalModel.alternativeFor(change,allShows(),conditions());
  if (!plan) return openPlan(key);
  if (plan.cancelled) state.saved.delete(plan.source);
  else state.saved.add(plan.source);
  state.saved.add(plan.show.id);
  if (!state.accepted.includes(key)) state.accepted.push(key);
  state.route = {...plan.route,departure:plan.departure,arrival:plan.arrival,source:plan.source,alternative:plan.show.id};
  state.filter = "saved";
  persistDemo();
  goToRoute();
  showToast("Programul meu a fost actualizat.");
}

function saveShow(id) {
  const saved = state.saved.has(id);
  if (saved) state.saved.delete(id);
  else state.saved.add(id);
  persistDemo();
  if (state.page==="program") renderStandalone();
  else renderSecondary();
  if (state.entry) renderFestivalStory(conditions(),allShows());
  document.querySelector('[data-action="save"][data-value="'+id+'"]')?.focus({ preventScroll: true });
  const show = showById(id);
  showToast((show?.name || "Concertul")+(saved ? " a fost eliminat din Programul meu." : " a fost adăugat în Programul meu."));
}

/* Notificarea de sistem pentru o modificare de program nouă, publicată de organizator (sau „Smiley +40 min” din demo),
   pe site și pe telefon (vsPush.notify, backend/comun/push.js). Citește starea salvată, comună site-ului și telefonului;
   la prima rulare doar ține minte ce există, ca să nu anunțe modificările vechi. Fiecare modificare se anunță o dată. */
const CHANGES_NOTIFIED = "vibesync-changes-notified";
function announceChanges() {
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const keep = keys => { try { localStorage.setItem(CHANGES_NOTIFIED, JSON.stringify(keys.slice(-60))); } catch {} };
  const changes = (read(storageKey)?.changes || []).filter(change => change?.key && change.after && change.before);
  const done = read(CHANGES_NOTIFIED);
  if (!Array.isArray(done)) return keep(changes.map(change => change.key));
  const fresh = changes.filter(change => !done.includes(change.key));
  if (!fresh.length) return;
  keep([...done, ...fresh.map(change => change.key)]);
  if (state.role==="organizer" || (typeof accountState!=="undefined" && accountState.prefs?.changes===false)) return;
  const phone = document.documentElement.classList.contains("is-phone");
  for (const { key, before, after } of fresh) {
    const where = stages[after.stage]?.name || "";
    window.vsPush?.notify({
      title: after.cancelled ? `❌ ${after.name} a fost anulat` : `🕒 ${after.name} se mută la ${after.start}`,
      body: after.cancelled ? `Trebuia la ${before.start}, ${stages[before.stage]?.name || ""}. Vezi alternativa în VibeSync.`
        : `Pe ${where}, nu la ${before.start}. Vezi ce poți face în VibeSync.`,
      tag: "program-"+key, link: phone ? "/frontend/mobile.html" : "/frontend/index.html" });
  }
}
