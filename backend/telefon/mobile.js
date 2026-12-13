"use strict";

/* Interfața VibeSync pentru web mobil și Android. Acasă adună vremea, informațiile festivalului și uneltele.
   Programul, Biletele, Contul, Artiștii și Ghidul folosesc paginile de pe site prin telefon/pagini-telefon.js. */
(() => {
  const root = document.getElementById("m-site");
  if (!root || !document.documentElement.classList.contains("is-phone") || typeof festivalModel === "undefined") return;

  const M = festivalModel;
  const {stages, zones, tickets, minutes, timeAt} = M;
  let clock = M.clock;   /* ora reală; se schimbă în fiecare minut („vs-clock”, mai jos) */
  /* Concertul-surpriză vine live din backend (api.js → Firestore), trimis de organizator. null = niciun concert acum. */
  let surprise = null;
  /* Gașca mea (backend/gasca/gasca.js); pornește la sfârșit, după ce toate ecranele sunt definite. */
  let squad = null;
  /* Cozile live (backend/cozi/cozi-telefon.js). */
  let queues = null;
  /* Vremea și alertele meteo (backend/meteo/meteo-telefon.js). */
  let weather = null;
  let weatherMarkup = "";
  /* Trusa de festival (backend/trusa/trusa-telefon.js), pornită mai jos. */
  let kit = null;
  let crowdSnapshot = null, forecastEnabled = false;
  const {spots: SPOTS, nearestAid, image: MAP_IMAGE, ratio: MAP_RATIO} = festivalSpots;
  const ico = (name, size = 18) => typeof icon === "function" ? icon(name, size) : "";
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const isAndroid = navigator.userAgent.includes("VibeSyncAndroid/");
  const isInstalled = isAndroid || matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  /* ---------- stare: cea comună cu desktopul + cea proprie telefonului ---------- */
  const SHARED = "vibesync-festival-demo-v1";
  const OWN = "vibesync-phone-v1";
  const readKey = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const writeKey = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* fără stocare: merge în tabul curent */ } };
  const sharedDefaults = () => ({ticket:"general",saved:["luna"],read:[],updates:{},changes:[],accepted:[],route:null,sos:"",sosAid:"",surprise:"",demand:"normal",crowd:false});
  function loadShared() {
    const value = {...sharedDefaults(), ...readKey(SHARED)};
    if (!tickets[value.ticket]) value.ticket = "general";
    for (const key of ["saved","read","changes","accepted"]) if (!Array.isArray(value[key])) value[key] = sharedDefaults()[key];
    if (!value.updates || typeof value.updates !== "object") value.updates = {};
    return value;
  }
  const TAB_IDS = ["home","map","program","memories","shop","account","more"];
  let shared = loadShared();
  let own = {here:"main", tab:"home", dismissed:[], sos:null, seen:[], lead:5, muted:[], ...readKey(OWN)};
  /* Ecranul de start (Acasă, ca pe un telefon Samsung) a venit după hartă: prima dată după schimbare, telefonul pornește acolo. */
  if (!own.homeV1) { own.tab = "home"; own.homeV1 = true; }
  if (isInstalled || own.tab === "more") own.tab = "home";
  if (!stages[own.here]) own.here = "main";
  if (![0,5,10,15].includes(own.lead)) own.lead = 5;
  if (!Array.isArray(own.muted)) own.muted = [];
  /* Biletul și Notificările erau tab-uri; acum sunt în Cont. */
  const OLD_TABS = {ticket:"ticket", alerts:"alerts"};
  const firstSub = OLD_TABS[own.tab] || "";
  if (firstSub) own.tab = "account";
  if (!TAB_IDS.includes(own.tab)) own.tab = "home";
  if (!Array.isArray(own.seen)) own.seen = [];
  const ui = {homePane:0, homeScroll:0, introDone:Boolean(location.hash), sub:firstSub, filter:"all", mapFilter:"all", selected:"", target:"", targetKind:"", zoom:1, view:"gold", sosType:"aid", sosSpot:"", sosDiscreet:false, more:"", sending:false};
  const saveShared = () => writeKey(SHARED, {...readKey(SHARED), ...shared});
  const SOS_SCOPED = "vibesync-phone-sos-festivals";
  const savedSos = readKey(SOS_SCOPED);
  own.sos = Object.hasOwn(savedSos, M.festival) ? savedSos[M.festival] : own.sos?.festival && own.sos.festival !== M.festival ? null : own.sos;
  const saveOwn = () => { writeKey(OWN, own); writeKey(SOS_SCOPED, { ...readKey(SOS_SCOPED), [M.festival]: own.sos }); };
  const spotName = id => stages[id]?.name || SPOTS[id]?.name || queues?.name(id) || id;
  /* Un punct de pe hartă: un loc al festivalului sau un loc cu coadă (cozi live). */
  const pointOf = id => SPOTS[id] || queues?.point(id) || null;

  /* ---------- date derivate ---------- */
  const shows = () => M.showsWith(shared.updates, surprise);
  const showById = id => shows().find(show => show.id === id);
  const saved = () => new Set(shared.saved);
  const route = (from, to) => from === to ? {minutes:0, base:0, delay:0} : M.routeBetween(from, to, zones);
  const statusNames = {live:"Live", upcoming:"Urmează", late:"Decalat", moved:"Mutat", cancelled:"Anulat", finished:"Încheiat"};
  let now = minutes(clock);

  function latestChanges() {
    const seen = new Set();
    const list = [...shared.changes].reverse().filter(change => {
      if (!change?.after?.id || seen.has(change.after.id)) return false;
      seen.add(change.after.id);
      return true;
    });
    const noir = showById("noir");
    if (noir?.cancelled && !seen.has("noir")) list.push({key:"initial-noir", before:{...noir, cancelled:false, status:"upcoming"}, after:noir});
    return list;
  }
  /* „Salvează-mi seara”: doar schimbările care ating un concert salvat, neacceptate și neamânate. */
  function activeChange() {
    const mine = saved();
    return latestChanges().find(change => mine.has(change.before.id) && !shared.accepted.includes(change.key) && !own.dismissed.includes(change.key));
  }
  const planFor = change => change ? M.alternativeFor(change, shows(), zones) : null;

  const savedShows = () => {
    const mine = saved();
    return shows().filter(show => mine.has(show.id) && show.status !== "cancelled" && show.id !== "surprise");
  };

  /* ---------- remindere (backend/remindere): când pleci ca să ajungi la timp la concertele salvate ---------- */
  const reminders = () => typeof vsReminders === "undefined" ? [] : vsReminders.plan({
    shows: shows(), saved: shared.saved, muted: own.muted, here: own.here, walk: (from, to) => route(from, to)?.minutes || 0,
    lead: own.lead, clock});
  let reminderTimer = 0;
  /* Reminderele merg și la server (push la ora reală) și pornesc ceasurile locale; cu o mică pauză, ca mai multe
     schimbări la rând să plece o singură dată. */
  function syncReminders() {
    clearTimeout(reminderTimer);
    reminderTimer = setTimeout(() => {
      if (typeof vsApi !== "function") return;
      const items = reminders().filter(item => !item.muted).map(item => ({...item, stageName: spotName(item.stage)}));
      vsApi("/api/reminders", {method:"POST", body:JSON.stringify({items})}).catch(() => {});
    }, 700);
  }
  const fromText = item => item.walk ? `${item.walk} min de mers de la ${esc(spotName(item.from))}` : "Ești deja acolo";
  function reminderDue(item) {
    return `
      <article class="m-card is-hero rm-due" style="--c:${SPOTS[item.stage]?.color || "#b788ec"}">
        <span class="m-kicker m-accent">${ico("clock",14)} Reminder · pleacă la ${item.leave}</span>
        <p class="m-big">Pleacă acum spre ${esc(spotName(item.stage))}</p>
        <p class="m-meta">${esc(item.name)} începe la ${item.start}. ${fromText(item)}${item.lead ? ` + ${item.lead} min rezervă` : ""}.</p>
        <button type="button" class="m-btn" data-act="rm-go" data-spot="${item.stage}">${ico("route",17)}Arată drumul</button>
      </article>`;
  }
  function reminderSection() {
    const list = reminders();
    return `
      <section class="m-stack rm-section" aria-labelledby="rm-title">
        <div class="m-row"><span class="m-label" id="rm-title">${ico("bell",14)} Remindere în seara asta</span></div>
        <div class="m-chips rm-leads" role="group" aria-label="Cu cât timp înainte să pleci">
          ${[0,5,10,15].map(lead => `<button type="button" class="m-chip" data-act="rm-lead" data-id="${lead}" aria-pressed="${own.lead === lead}">${lead ? lead + " min rezervă" : "Fix la timp"}</button>`).join("")}
        </div>
        ${list.length ? `<ol class="rm-list">${list.map(item => `
          <li class="${item.muted ? "is-muted" : ""}${item.due ? " is-due" : ""}">
            <time>${item.leave}</time>
            <span><b>${esc(item.name)}</b><small>${esc(spotName(item.stage))} · începe la ${item.start} · ${item.walk ? item.walk + " min de mers" : "ești acolo"}</small></span>
            <button type="button" class="rm-bell" data-act="rm-mute" data-id="${item.id}" aria-pressed="${!item.muted}" aria-label="${item.muted ? "Pornește" : "Oprește"} reminderul pentru ${esc(item.name)}">${ico(item.muted ? "minus" : "bell",16)}</button>
          </li>`).join("")}</ol>`
          : '<p class="m-meta">Salvează concerte în program (♡) și îți spunem când să pleci ca să ajungi la timp.</p>'}
        <div class="m-btns">
          ${!window.vsNative?.on && !window.vsPush?.registered?.() ? `<button type="button" class="m-btn is-ghost is-small" data-act="rm-notify">${ico("bell",15)}Pornește notificările</button>` : ""}
          <button type="button" class="m-btn is-ghost is-small" data-act="rm-test">Trimite-mi un reminder de probă</button>
        </div>
      </section>`;
  }
  /* Ora plecării a venit (ceasul din remindere-api.js): vibrație, mesaj și notificare de sistem. */
  window.addEventListener("vs-reminder", event => {
    const item = event.detail || {};
    const title = `⏰ Pleacă acum spre ${item.stageName || spotName(item.stage)}`;
    const body = item.test ? "Așa arată reminderul: îl primești la ora la care trebuie să pleci." : `${item.name} începe la ${item.start}. Ai ${item.walk} min de mers.`;
    buzz(); toast(title);
    /* Notificare de sistem (pe Android doar prin service worker: vsPush.notify, backend/comun/push.js). */
    window.vsPush?.notify({title, body, tag:"reminder-" + item.id, link:"/frontend/mobile.html"});
    if (own.tab === "account" && ui.sub === "alerts" && !$layer.querySelector(".m-sheet")) render();
  });

  /* Concertul-surpriză: se verifică dacă încape în programul salvat, cu tot cu drumul (doar ca informație, fără rezervare). */
  function surpriseFit() {
    if (!surprise) return {fits:false, reason:""};
    const start = minutes(surprise.start), end = minutes(surprise.end);
    const list = savedShows();
    const clash = list.find(show => minutes(show.start) < end && start < minutes(show.end));
    if (clash) return {fits:false, reason:`Se suprapune cu ${clash.name} din programul tău.`};
    const before = list.filter(show => minutes(show.end) <= start).sort((a, b) => minutes(b.end) - minutes(a.end))[0];
    const after = list.filter(show => minutes(show.start) >= end).sort((a, b) => minutes(a.start) - minutes(b.start))[0];
    const from = before ? before.stage : own.here;
    const there = route(from, surprise.stage)?.minutes || 0;
    const back = after ? route(surprise.stage, after.stage)?.minutes || 0 : 0;
    if ((before ? minutes(before.end) : now) + there > start) return {fits:false, reason:`Nu ajungi la timp: ai ${there} min de mers.`};
    if (after && end + back > minutes(after.start)) return {fits:false, reason:`Nu mai prinzi începutul la ${after.name}.`};
    return {fits:true, there, back, after};
  }

  const showingAlerts = () => own.tab === "account" && ui.sub === "alerts";
  let alertsOrigin = null;

  /* Cheile notificărilor necitite pentru indicatorul din antet. */
  function unseenKeys() {
    const keys = [];
    const change = activeChange();
    if (change) keys.push("change:" + change.key);
    if (surprise) keys.push("surprise:" + surprise.id);
    if (own.sos?.status && own.sos.status !== "nou") keys.push("sos:" + own.sos.id + ":" + own.sos.status);
    if (squad?.alertKey()) keys.push(squad.alertKey());
    if (weather?.alertKey()) keys.push(weather.alertKey());
    for (const item of reminders()) if (item.due) keys.push(`rm:${item.id}:${item.leave}`);
    return keys.filter(key => !own.seen.includes(key));
  }

  /* ---------- festivalul ales (același ca pe desktop) ---------- */
  const FESTIVALS = [
    {id:"beach_please", name:"Beach, Please!", where:"Costinești · 7–11 iulie 2027", image:"assets/macheta-bp/img/master.webp"},
    {id:"nibiru", name:"NIBIRU", where:"Costinești · deschis tot anul", image:"assets/macheta-nibiru/img/master.webp"},
  ];
  const FEST = (() => {
    let id = "beach_please";
    try { id = localStorage.getItem("vibesync-festival") || id; } catch {}
    return FESTIVALS.find(item => item.id === id) || FESTIVALS[0];
  })();

  /* ---------- schelet ---------- */
  /* Cutia paginilor de pe site și fereastra lor de dialog sunt în mobile.html, ca stare.js să le găsească (nodes);
     aici intră în pagina telefonului. */
  const pageBox = document.getElementById("standalone-content");
  const pageDialog = document.getElementById("dialog");
  root.hidden = false;
  root.innerHTML = `
    <header class="m-top">
      <button type="button" class="m-homebtn" data-act="go-home" aria-label="Înapoi" hidden>${ico("back",18)}</button>
      <div class="m-brand"><img src="assets/mark.svg" alt=""><span>Vibe<span>Sync</span></span></div>
      <button type="button" class="m-fest" data-act="fest" aria-haspopup="dialog"><small>Festival</small><span>${esc(FEST.name)}</span>${ico("down",14)}</button>
      <button type="button" class="m-safety" data-act="sos" aria-label="Siguranță: SOS, cere ajutor" hidden></button>
      <button type="button" class="m-notifications" data-act="open-notifications" aria-label="Notificări">
        ${ico("bell", 20)}<span class="m-notification-dot" aria-hidden="true" hidden></span>
      </button>
    </header>
    <main class="m-main" id="m-main" tabindex="-1"></main>
    <div class="m-layer"></div>`;
  const $top = root.querySelector(".m-top");
  const $main = root.querySelector("#m-main");
  const $layer = root.querySelector(".m-layer");
  const $sos = root.querySelector(".m-safety");
  const $notifications = root.querySelector(".m-notifications");
  const $notificationDot = $notifications.querySelector(".m-notification-dot");
  const measureHeader = () => document.documentElement.style.setProperty("--m-top-h", $top.offsetHeight + "px");
  measureHeader();
  new ResizeObserver(measureHeader).observe($top);
  let stopHome = () => {};
  let slideHome = null;
  let homeMoving = false;
  let pendingHomeRender = false;
  if (pageBox) pageBox.classList.add("m-pages");
  if (pageDialog) root.append(pageDialog);
  /* SOS-ul stă în antet, în același loc pe fiecare ecran, la orice oră: cu ora reală, un ajutor ascuns ziua ar fi periculos. */

  function renderTabs() {
    const unread = unseenKeys().length > 0;
    $notificationDot.hidden = !unread;
    $notifications.setAttribute("aria-label", unread ? "Notificări necitite" : "Notificări");
    if (showingAlerts()) $notifications.setAttribute("aria-current", "page");
    else $notifications.removeAttribute("aria-current");
    const homeBtn = root.querySelector(".m-homebtn");
    if (homeBtn) homeBtn.hidden = own.tab === "home";
    const active = Boolean(sosOpen(own.sos));
    $sos.hidden = false;
    $sos.classList.toggle("is-active", active);
    const unsent = active && !own.sos?.id;
    $sos.classList.toggle("is-discreet", active && !unsent && Boolean(own.sos?.discreet));
    $sos.innerHTML = `${ico("alert",15)}<span>${!active ? "SOS" : unsent ? "Neconfirmat" : own.sos?.discreet ? "Trimis" : "SOS activ"}</span>`;
  }

  /* Pagina site-ului pe care o arată acum telefonul (Program, Bilete, Contul meu, Artiști, Ghid), sau "". */
  function sitePage() {
    if (own.tab === "program" || own.tab === "shop") return own.tab;
    if (own.tab === "account" && !ui.sub && window.vsAuth?.user) return "account";
    if (own.tab === "more" && (ui.more === "artists" || ui.more === "guide")) return ui.more;
    return "";
  }
  /* Titlul paginii, cu aceleași texte ca pe site (comun/pagini.js, pageIntro). */
  /* lead: rândul de sub titlu, când telefonul are ceva mai util de spus (pe hartă: unde ești și drumul). */
  function pageHead(page, lead = null) {
    if (typeof pageIntro !== "function") return "";
    const intro = pageIntro(page);
    const sub = lead ?? intro.subtitle;
    return `<div class="m-intro"><p class="m-eyebrow">${esc(intro.eyebrow)}</p><h1 class="m-title">${intro.heading}</h1>${sub ? `<p class="m-lead">${sub}</p>` : ""}</div>`;
  }

  /* Aceeași pagină, cu date noi: se schimbă doar ce diferă (comun/schimba-pe-loc.js). Pozele nu se mai reîncarcă, iar
     paginile Program și Contul meu se refac doar dacă s-a schimbat ceva din ele. Întoarce false când pagina trebuie desenată
     de la capăt (altă pagină, intro-ul abia închis, harta de pe tab-ul ei). */
  const programSign = () => JSON.stringify([shared.saved, shared.updates, shared.ticket, M.liveProgram(), Math.floor(now / 5), surprise?.id || ""]);
  const accountSign = () => window.vsAuth?.user?.uid || "";
  let drawn = { program: "", account: "" };
  function patchPage() {
    if (typeof vsPatch !== "function" || ui.toDeck) return false;
    if (own.tab === "memories") {
      const box = $main.querySelector(".mx");
      if (!box || !memories || $main.dataset.page !== "memories") return false;
      const next = document.createElement("template");
      next.innerHTML = memories.view();
      const page = next.content.firstElementChild;
      if (!page || page.className !== box.className) return false;
      renderTabs();
      vsPatch(box, page.innerHTML);
      return true;
    }
    if (own.tab !== "home" || $main.dataset.page !== "home" || Boolean(root.querySelector("#h-intro")) === ui.introDone) return false;
    const next = document.createElement("template");
    next.innerHTML = viewHome();
    renderTabs();
    for (const part of ['[data-pane="home"]', '[data-pane="memories"]', '[data-pane="squad"]', ".h-intro-text", ".h-map-hint", ".h-map-text", "#h-mapstage .m-map-inner", "#h-mapstage .m-mini"]) {
      const old = $main.querySelector(part), fresh = next.content.querySelector(part);
      if (old && fresh) vsPatch(old, fresh.innerHTML);
    }
    if (drawn.program !== programSign()) {
      drawn.program = programSign();
      if (pageBox?.dataset.page === "program") { state.page = "program"; try { renderStandalone(); } catch (error) { console.error(error); } }
    }
    if (drawn.account !== accountSign()) { drawn.account = accountSign(); renderHomeAccount(); }
    return true;
  }

  function render(animate = false) {
    if (own.tab === "home" && homeMoving && !animate) {
      pendingHomeRender = true;
      return;
    }
    pendingHomeRender = false;
    if (!animate && patchPage()) return;
    /* Acasă redesenată (poze noi, vreme, ora): pagina rămâne unde era, nu sare sus. */
    const keep = own.tab === "home" && !ui.toDeck && root.querySelector("#h-deck") ? window.scrollY : null;
    stopHome();
    if (showingAlerts()) {
      const keys = unseenKeys();
      if (keys.length) { own.seen.push(...keys); saveOwn(); }
    }
    renderTabs();
    const page = sitePage();
    if (window.vsStageView && !page) window.vsStageView.hideMapView?.();
    $main.innerHTML = (own.tab === "home" ? "" : weather?.banner() || "") + ({home:viewHome, map:viewMap, program:() => pageHead("program"), shop:viewShop, memories:viewMemories, account:viewAccount, more:viewMore}[own.tab] || viewHome)();
    document.documentElement.classList.toggle("is-home", own.tab === "home");
    if (page && pageBox && typeof renderStandalone === "function") {
      if (page === "account") $main.querySelector(".h-account-heading").after(pageBox);
      else $main.append(pageBox);
      pageBox.hidden = false;
      pageBox.dataset.page = page;
      state.page = page;
      try { renderStandalone(); } catch (error) { console.error(error); pageBox.innerHTML = '<p class="m-meta">Pagina nu s-a putut deschide. Reîncarcă aplicația.</p>'; }
    } else if (pageBox) pageBox.hidden = true;
    /* Fiecare ecran începe la fel ca paginile site-ului: rândul mic de sus, titlul, rândul de sub titlu. */
    const title = $main.querySelector("h1.m-title");
    if (title && !title.closest(".m-intro") && title.parentElement !== $main) {
      title.parentElement.classList.add("m-intro");
      title.insertAdjacentHTML("beforebegin", `<p class="m-eyebrow">${esc(typeof PAGE_EYEBROW === "string" ? PAGE_EYEBROW : "Costinești")}</p>`);
    }
    if (own.tab === "home") $main.classList.remove("is-entering");
    else if (animate && !reduced.matches) { $main.classList.remove("is-entering"); void $main.offsetWidth; $main.classList.add("is-entering"); }
    if (own.tab === "map") { afterMap(); window.vsPhoneHome?.(); }
    $main.dataset.page = own.tab;
    if (own.tab === "home") { drawn = { program: programSign(), account: accountSign() }; afterHome(); }
    if (keep !== null) window.scrollTo({ top: keep, behavior: "instant" });
    if (own.tab === "account" && ui.sub === "ticket") drawQr();
  }

  /* ---------- Acasă ---------- */
  /* Cele cinci pagini ale meniului: numele, iconița lor (comun/icons.js) și culoarea cardurilor din ele
     (meniu-telefon.css, data-pane). */
  const PANES = [
    ["home", "Acasă", "tabHome"],
    ["program", "Program", "tabProgram"],
    ["memories", "Amintiri", "tabMemories"],
    ["squad", "Gașca mea", "tabSquad"],
    ["account", "Contul meu", "tabAccount"]
  ];
  const HOME_SHORTCUTS = [
    ["tab:map", "map", "Hartă", "var(--m-teal)"],
    ["tab:shop", "ticket", "Bilete", "var(--m-gold)"],
    ["more:cozi", "clock", "Cozi acum", "var(--m-gold)"],
    ["more:guide", "compass", "Ghid", "var(--m-teal)"]
  ];

  function homeTool([go, symbol, label, tone, detail]) {
    const arrow = detail ? ico("chevron", 16) : "";
    return `<button type="button" class="h-tool" data-act="home-app" data-go="${go}" style="--tone:${tone}">
      <span class="h-tool-icon" aria-hidden="true">${ico(symbol, 19)}</span>
      <span class="h-tool-copy"><b>${label}</b>${detail ? `<small>${detail}</small>` : ""}</span>${arrow}
    </button>`;
  }

  function homeWeather() {
    weatherMarkup = weather ? weather.banner() + weather.card() : "";
    return weatherMarkup;
  }

  function homeDashboard(live, next, day) {
    const featured = live[0] || next[0];
    const tools = [
      ["more:artists", "music", "Artiști", "var(--m-accent)", "Line-up și scene"],
      ["more:live", "users", "Pulsul festivalului", "var(--m-accent)", "Aglomerație și concerte live"],
      ["more:surprise", "sparkle", "Concert-surpriză", "var(--m-accent-2)", surprise ? `${esc(surprise.artist)} · ${esc(surprise.start)}` : "Niciunul anunțat acum"],
      ["wrapped", "play", "Wrapped", "var(--m-teal)", "Recapitularea festivalului tău"],
      ["more:trusa", "sparkle", "Trusa de festival", "var(--m-accent)", kit ? esc(kit.tile()) : "Unelte pentru festival"],
      ["more:routejournal", "route", "Jurnal GPS", "var(--m-teal)", "Statistici personale pentru Wrapped"],
      ["sos", "alert", "SOS și siguranță", "var(--m-red)", "Deschide opțiunile de ajutor"]
    ];
    return `<div class="h-dashboard">
      <header class="h-dashboard-head">
        <p class="h-dashboard-day">${esc(day)} · <time data-clock>${clock}</time></p>
        <h1 class="h-dashboard-title">${esc(FEST.name)}</h1>
      </header>
      ${weather ? `<section class="h-weather" data-home-weather aria-label="Vremea">${homeWeather()}</section>` : ""}
      <nav class="h-shortcuts" aria-label="Scurtături">${HOME_SHORTCUTS.map(homeTool).join("")}</nav>
      ${featured ? `<button type="button" class="h-tool h-featured" data-act="home-pane" data-id="1"
        style="--tone:${SPOTS[featured.stage]?.color || "var(--m-accent)"}">
        <span class="h-tool-icon" aria-hidden="true">${ico("music", 19)}</span>
        <span class="h-tool-copy"><b>${esc(featured.name)}</b><small>
          ${live.length ? "Live" : featured.start} · ${esc(spotName(featured.stage))}</small></span>${ico("chevron", 16)}
      </button>` : ""}
      <details class="h-other-tools"${ui.toolsOpen ? " open" : ""}>
        <summary>Alte funcții ${ico("down", 16)}</summary>
        <div class="h-tools">${tools.map(homeTool).join("")}</div>
      </details>
    </div>`;
  }

  function viewHome() {
    const list = shows().filter(show => !show.cancelled);
    const live = list.filter(show => show.status === "live");
    const next = list.filter(show => minutes(show.start) > now).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3);
    const crowd = Object.entries(zones).map(([id, zone]) => [id, crowdSnapshot?.zones?.[id]?.crowd ?? zone.crowd]).sort((a, b) => b[1] - a[1])[0];
    const day = typeof M.dayName === "function" ? M.dayName().split(" · ")[0] : "";   /* ziua din program, lângă ora reală */
    const pane = ui.homePane;
    return `${ui.introDone ? "" : `<section class="h-intro" id="h-intro" aria-label="Bun venit">
        <div class="h-intro-art" aria-hidden="true"></div>
        <div class="h-intro-text"><img src="assets/mark.svg" alt="" width="56" height="56">
          <p class="h-brand">Vibe<span>Sync</span></p>
          <p class="h-fest">${esc(FEST.name)}</p><p class="h-day">${esc(day)} · <time data-clock>${clock}</time></p></div>
        <div class="h-entry-actions">
          <button type="button" class="m-btn" data-act="home-dashboard">Acasă</button>
          <button type="button" class="m-btn is-ghost" data-act="home-to-map">Deschide harta</button>
        </div>
      </section>`}
      ${`<section class="h-mapstage" id="h-mapstage" aria-label="Harta festivalului">
        <p class="h-map-hint">${esc(ui.mapCaption || "Trage harta, apasă pe un loc.")}</p>
        ${homeMap()}
        <div class="h-map-text">
          <p class="h-clock" data-clock>${clock}</p>
          <div class="h-chips">
            ${live.length ? `<span class="h-chip is-live"><i></i>Live: ${esc(live[0].name)}${live.length > 1 ? ` +${live.length - 1}` : ""}</span>` : ""}
            ${next[0] ? `<span class="h-chip">${ico("clock", 14)}${next[0].start} · ${esc(next[0].name)}</span>` : ""}
            ${crowd ? `<span class="h-chip">${ico("users", 14)}${esc(zones[crowd[0]].name)} ${crowd[1]}%</span>` : ""}
          </div>
          <button type="button" class="h-down" data-act="home-to-deck">${ico("down", 18)}<span>Deschide meniul</span></button>
        </div>
      </section>`}
      <section class="h-deck" id="h-deck" aria-label="Meniul">
        <div class="h-pager" id="h-pager">
          <div class="h-pane" data-pane="home">${homeDashboard(live, next, day)}</div>
          <div class="h-pane" data-pane="program"><div id="h-program"></div></div>
          <div class="h-pane" data-pane="memories">${memories ? memories.view() : ""}</div>
          <div class="h-pane" data-pane="squad">${squad ? squad.view() : '<p class="m-meta">Gașca nu e disponibilă.</p>'}</div>
          <div class="h-pane" data-pane="account"></div>
        </div>
        <nav class="h-panes" aria-label="Meniu">${PANES.map(([id, label, symbol], index) =>
          `<button type="button" data-act="home-pane" data-id="${index}" data-tab="${id}" aria-current="${index === pane}">${ico(symbol, 22)}<span>${label}</span></button>`).join("")}</nav>
      </section>`;
  }
  function accountLanguage() {
    return window.vsLang ? `<section class="m-card m-lang" aria-label="Limba · Language"><span><b>Limba aplicației</b><small translate="no">Română · English</small></span>${vsLang.switcher()}</section>` : "";
  }

  function accountHeading() {
    return `<header class="h-account-heading">
      <h1 class="h-account-title">Contul <span>meu</span></h1>
    </header>`;
  }

  function accountSignIn() {
    return `<article class="m-card is-hero h-account-sign-in">
      <p class="m-name">Intră în cont</p>
      <p class="m-meta">Vezi biletele, comenzile și soldul brățării tale.</p>
      <button type="button" class="m-btn" data-act="account-login">${ico("user", 17)}Intră în cont</button>
    </article>`;
  }

  function renderHomeAccount() {
    const pane = root.querySelector('[data-pane="account"]');
    if (!pane) return;
    const user = window.vsAuth?.user;
    pane.innerHTML = `<section class="h-account-page">${accountHeading()}
      ${user ? '<div id="h-account-content" class="m-pages"></div>' : accountSignIn()}
      ${accountLanguage()}
    </section>`;
    if (user) renderAccountPage();
  }

  /* După desen: pagina aleasă din meniu, Programul site-ului în pagina lui, înălțimea meniului după pagina deschisă și
     „blocarea” hărții (intro-ul dispare după ce ai ajuns la hartă). */
  function afterHome() {
    const pager = root.querySelector("#h-pager");
    if (!pager) return;
    const box = root.querySelector("#h-program");
    if (box && pageBox && typeof renderStandalone === "function") {
      box.append(pageBox);
      pageBox.hidden = false; pageBox.dataset.page = "program"; state.page = "program";
      try { renderStandalone(); } catch (error) { console.error(error); }
    }
    renderHomeAccount();
    const panes = [...pager.children];
    const deck = root.querySelector("#h-deck");
    const nav = deck.querySelector(".h-panes");
    const events = new AbortController();
    const scrollOptions = { passive: true, signal: events.signal };
    let width = 0;
    let settleTimer = 0;
    let touching = false;
    let misses = 0;

    const fit = () => {
      if (width !== pager.clientWidth) {
        width = pager.clientWidth;
        pager.scrollLeft = ui.homePane * width;
      }
      const position = width ? Math.max(0, Math.min(pager.scrollLeft / width, panes.length - 1)) : 0;
      const left = panes[Math.floor(position + 0.001)];
      const right = panes[Math.ceil(position - 0.001)];
      pager.style.height = Math.max(left.scrollHeight, right.scrollHeight) + "px";
    };
    const activate = index => {
      ui.homePane = index;
      panes.forEach((pane, at) => { pane.inert = at !== index; });
      [...nav.children].forEach((button, at) => button.setAttribute("aria-current", String(at === index)));
    };
    const settle = () => {
      if (!width || touching) return;
      const index = Math.max(0, Math.min(Math.round(pager.scrollLeft / width), panes.length - 1));
      /* Pe ecranele cu lățimi fracționare, pagina se oprește la 1–2 px de loc. Dacă tot nu se așază, o punem noi: altfel
         aplicația ar crede mereu că glisezi și n-ar mai redesena nimic. */
      const at = panes[index].offsetLeft - panes[0].offsetLeft;
      if (Math.abs(pager.scrollLeft - at) > 3) {
        if (++misses < 5) return deferSettle();
        pager.scrollLeft = at;
      }
      misses = 0;
      clearTimeout(settleTimer);
      homeMoving = false;
      pager.classList.remove("is-sliding");
      activate(index);
      fit();
      if (pendingHomeRender) render();
    };
    const deferSettle = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 140);
    };
    fit();
    activate(ui.homePane);
    const watch = new ResizeObserver(fit);
    panes.forEach(pane => watch.observe(pane));
    pager.addEventListener("scroll", () => {
      homeMoving = true;
      pager.classList.add("is-sliding");
      fit();
      deferSettle();
    }, scrollOptions);
    pager.addEventListener("scrollend", settle, scrollOptions);

    // O glisare spre exterior se oprește la prima sau ultima filă.
    let edgeStart = null;
    pager.addEventListener("touchstart", event => {
      touching = true;
      homeMoving = true;
      const last = pager.scrollWidth - pager.clientWidth;
      const side = pager.scrollLeft <= 1 ? 1 : pager.scrollLeft >= last - 1 ? -1 : 0;
      const touch = event.touches[0];
      edgeStart = side && event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY, side } : null;
    }, scrollOptions);
    pager.addEventListener("touchmove", event => {
      if (!edgeStart || event.touches.length !== 1) { edgeStart = null; return; }
      const touch = event.touches[0];
      const x = touch.clientX - edgeStart.x;
      const y = touch.clientY - edgeStart.y;
      if (Math.max(Math.abs(x), Math.abs(y)) < 6) return;
      if (x * edgeStart.side > Math.abs(y)) {
        if (event.cancelable) event.preventDefault();
      } else edgeStart = null;
    }, { passive: false, signal: events.signal });
    const finishTouch = event => {
      if (event.touches.length) return;
      touching = false;
      deferSettle();
    };
    pager.addEventListener("touchend", finishTouch, scrollOptions);
    pager.addEventListener("touchcancel", finishTouch, scrollOptions);

    slideHome = index => {
      if (!panes[index]) return;
      activate(index);
      deck.scrollIntoView({ block: "start" });
      const left = index * width;
      if (Math.abs(pager.scrollLeft - left) > 1) homeMoving = true;
      pager.scrollTo({ left, behavior: reduced.matches ? "instant" : "smooth" });
      if (reduced.matches) fit();
      deferSettle();
    };
    lockMap(events.signal);
    afterMap();
    const showNav = () => {
      const rect = deck.getBoundingClientRect();
      const headerBottom = $top.getBoundingClientRect().bottom;
      nav.classList.toggle("is-on", rect.top <= headerBottom + 2 && rect.bottom > headerBottom);
      /* În meniu derularea e liberă; „lipirea” de secțiuni rămâne doar între intro și hartă (acasa-telefon.css). */
      document.documentElement.classList.toggle("is-deck", rect.top <= headerBottom + 2);
    };
    addEventListener("scroll", showNav, scrollOptions);
    addEventListener("resize", showNav, scrollOptions);
    showNav();
    stopHome = () => {
      events.abort();
      watch.disconnect();
      clearTimeout(settleTimer);
      slideHome = null;
      homeMoving = false;
    };
    if (ui.toDeck) {
      ui.toDeck = false;
      requestAnimationFrame(() => {
        if (deck.isConnected) window.scrollBy(0, deck.getBoundingClientRect().top - $top.getBoundingClientRect().bottom + ui.homeScroll);
      });
    }
  }
  /* Când harta ajunge sus, intro-ul se scoate, iar pagina rămâne pe hartă: de aici nu mai urci înapoi la intro. */
  /* La deschidere, Acasă începe mereu de sus (cu intro-ul), nu unde rămăsese pagina data trecută. */
  try { history.scrollRestoration = "manual"; } catch {}
  function lockMap(signal) {
    const intro = root.querySelector("#h-intro"), stage = root.querySelector("#h-mapstage");
    if (!intro || !stage || ui.introDone) return;
    /* Doar derularea pornită de participant închide intro-ul. */
    let touched = false;
    const touch = () => { touched = true; };
    ["touchstart", "wheel", "keydown", "pointerdown"].forEach(name => addEventListener(name, touch, { passive: true, once: true, signal }));
    const check = () => {
      const headerBottom = $top.getBoundingClientRect().bottom;
      if (!touched || stage.getBoundingClientRect().top > headerBottom + 2) return;
      removeEventListener("scroll", check);
      ui.introDone = true;
      const html = document.documentElement;
      html.style.scrollSnapType = "none";
      intro.remove();
      window.scrollBy(0, stage.getBoundingClientRect().top - headerBottom);
      html.style.removeProperty("scroll-snap-type");
    };
    addEventListener("scroll", check, { passive: true, signal });
  }

  /* ---------- tab 1: Hartă ---------- */
  /* Harta arată toate locurile; cozile pe hartă vin din Mai multe → Cozi acum. */
  function viewMap() {
    const live = new Set(shows().filter(show => show.status === "live").map(show => show.stage));
    const here = SPOTS[own.here];
    const sosSpot = sosOpen(own.sos) ? own.sos.spot : "";
    const markers = Object.entries(SPOTS).map(([id, spot]) => {
      const faded = ui.mapFilter !== "all" && spot.kind !== ui.mapFilter;
      /* lângă marginea machetei eticheta se întinde spre interior, ca să nu fie tăiată */
      const edge = spot.x > 90 ? "is-right" : spot.x < 10 ? "is-left" : "";
      return `<button type="button" class="m-spot ${edge} ${spot.kind === "stage" ? "is-stage" : ""} ${live.has(id) ? "is-live" : ""} ${ui.selected === id ? "is-selected" : ""} ${faded ? "is-faded" : ""} ${id === sosSpot ? "is-sos" : ""}"
        style="--x:${spot.x};--y:${spot.y};--c:${spot.color}" data-spot="${id}" aria-label="${esc(spotName(id))}"><i></i><span>${esc(spotName(id))}</span></button>`;
    }).join("");
    const target = ui.target && pointOf(ui.target);
    const from = ui.targetKind === "sos" && own.sos ? SPOTS[own.sos.spot] : here;
    /* grila liniei are proporțiile machetei, ca linia să nu se deformeze */
    const H = 100 * MAP_RATIO, at = p => `${p.x.toFixed(2)} ${(p.y * MAP_RATIO).toFixed(2)}`;
    const forecast = forecastEnabled && typeof vsIntelligence !== "undefined" ? vsIntelligence.simulate({ festival:M.festival,
      zones:Object.fromEntries(Object.entries(zones).map(([id,z])=>[id,{...z,crowd:crowdSnapshot?.zones?.[id]?.crowd ?? z.crowd}])),
      stages, spots:SPOTS, shows:shows(), clock }) : null;
    const heat = forecast ? Object.values(forecast.zones).map(z=>`<circle cx="${z.x}" cy="${z.y*MAP_RATIO}" r="${4+z.forecast/18}" fill="${M.crowdLevel(z.forecast).color}" opacity=".48"/><circle cx="${z.x}" cy="${z.y*MAP_RATIO}" r="${2+z.forecast/28}" fill="${M.crowdLevel(z.forecast).color}" opacity=".52"/>`).join("") : "";
    const d = target && from ? `M${at(from)} L${at(target)}` : "";
    const tone = ui.targetKind === "sos" ? "is-sos" : "";
    const line = d ? `<path class="m-route-glow ${tone}" d="${d}"/><path class="m-route ${tone}" d="${d}"/>` : "";
    const caption = !target && ui.mapFilter === "queue" ? "Cozile acum: verde e mică, galben medie, roșu mare. Atinge un loc ca să spui cât ai stat."
      : target ? (ui.targetKind === "sos" ? `Drumul spre ${esc(spotName(ui.target))}` : routeCaption(ui.target)) : `Ești la ${esc(spotName(own.here))}. Atinge un loc ca să vezi ce e acolo.`;
    ui.mapCaption = caption;
    return `
      ${pageHead("map", caption)}
      ${mapWidget(markers, H, heat, line, here, forecast)}
      ${homeSections()}`;
  }
  /* Harta interactivă (o tragi, o mărești, apeși pe locuri): aceeași pe tab-ul Hartă și pe Acasă. */
  function mapWidget(markers, H, heat, line, here, forecast) {
    return `
      <div class="m-map-wrap">
        <div class="m-map${ui.zoom > 1 ? " is-zoomed" : ""}" id="m-map" aria-label="Macheta festivalului văzută de sus">
          <div class="m-map-inner" style="--z:${ui.zoom}">
            <img src="${MAP_IMAGE}" alt="" width="1920" height="1086">
            <svg viewBox="0 0 100 ${H.toFixed(2)}" aria-hidden="true">${heat}${line}</svg>
            ${markers}
            ${ui.mapFilter === "queue" && queues ? queues.mapMarkers() : ""}
            ${squad ? squad.mapDots() : ""}
            ${here ? `<span class="m-here" style="--x:${here.x};--y:${here.y}">Ești aici</span>` : ""}
          </div>
        </div>
        <button type="button" class="m-mini" aria-label="Toată macheta: atinge ca să mergi acolo">
          <img src="${MAP_IMAGE}" alt="" width="1920" height="1086">
          <i class="m-mini-view"></i>
          ${here ? `<b class="m-mini-me" style="--x:${here.x};--y:${here.y}"></b>` : ""}
        </button>
        <div class="m-map-tools"><button type="button" data-act="forecast" aria-label="Prognoză +15 min (model)" aria-pressed="${forecastEnabled}">${ico("signal",19)}</button><button type="button" data-act="zoom-in" aria-label="Mărește">+</button><button type="button" data-act="zoom-out" aria-label="Micșorează">−</button></div>
      </div>
      ${forecast ? '<p class="m-meta m-forecast-note">Prognoză +15 min (model) · verde / galben / roșu · nu este o măsurare reală.</p>' : ""}`;
  }
  /* Bucata de hartă pentru Acasă: viewMap desenează tot, de aici luăm doar harta interactivă. */
  function homeMap() {
    const box = document.createElement("div");
    box.innerHTML = viewMap();
    return box.querySelector(".m-map-wrap")?.outerHTML || "";
  }
  async function refreshCrowd() {
    if (document.hidden) return;
    if(navigator.onLine===false){if(crowdSnapshot){crowdSnapshot=null;live.pulse=null;if(own.tab==="map")forecastEnabled?render():window.vsPhoneHome?.();}return;}
    try {
      const response = await vsApi("/api/pulse", {body:{updates:shared.updates,demand:shared.demand}});
      if (!response.ok) return;
      const data = await response.json();
      const changed = JSON.stringify(crowdSnapshot?.zones) !== JSON.stringify(data.zones);
      crowdSnapshot = data;
      if (typeof window.vsPhoneHome === "function") { live.pulse = data; if (changed && own.tab === "map") forecastEnabled ? render() : window.vsPhoneHome(); }
    } catch { crowdSnapshot=null;live.pulse=null;if(own.tab==="map")forecastEnabled?render():window.vsPhoneHome?.(); }
  }
  /* Sub hartă, ca pe pagina principală a site-ului: Ce urmează pe scene, cele șase scene, Pulsul festivalului și
     footer-ul festivalului. Le desenează codul site-ului (acasa/acasa.js, aglomeratie/puls.js), prin pagini-telefon.js. */
  const homeSections = () => `
      <div id="m-home" class="m-home">
        <!-- Programul e doar în tabul Program: aici rămâne cutia ascunsă, pe care o umple codul comun cu site-ul. -->
        <section id="festival-story" hidden style="display:none"><div id="story-content"></div></section>
        <section id="festival-interlude" class="festival-interlude" aria-labelledby="festival-interlude-title">
          <h2 id="festival-interlude-title">Șase scene.<br><em>Un singur loc de explorat.</em></h2>
        </section>
        <section id="festival-pulse" class="festival-pulse" aria-labelledby="festival-pulse-title"><div id="pulse-content"></div></section>
        <footer id="festival-footer" class="festival-footer"></footer>
      </div>`;
  function routeCaption(id) {
    if (!stages[id]) return `Spre ${esc(spotName(id))}`;
    const walk = route(own.here, id);
    return walk ? `Spre ${esc(spotName(id))}: ${walk.minutes} min de mers de la ${esc(spotName(own.here))}` : `Spre ${esc(spotName(id))}`;
  }
  function afterMap() {
    const box = root.querySelector("#m-map");
    if (!box) return;
    const path = box.querySelector(".m-route");
    if (path && !reduced.matches && path.animate) {
      const length = path.getTotalLength();
      path.style.strokeDasharray = String(length);
      const draw = path.animate([{strokeDashoffset:length}, {strokeDashoffset:0}], {duration:600, easing:"cubic-bezier(.2,.8,.2,1)"});
      /* Linia rămâne vizibilă chiar dacă animația nu rulează (tab în fundal, economie de baterie). */
      const done = () => { draw.cancel(); path.style.strokeDasharray = ""; };
      draw.onfinish = done;
      setTimeout(done, 800);
    }
    const focus = pointOf(ui.target) || SPOTS[ui.selected] || SPOTS[own.here];
    const inner = box.firstElementChild;
    /* Mini-harta din colț: dreptunghiul arată ce bucată din festival e pe ecran; un tap acolo duce harta în locul acela. */
    const mini = root.querySelector(".m-mini"), view = mini?.querySelector(".m-mini-view");
    const sync = () => {
      if (!view) return;
      const w = inner.offsetWidth, h = inner.offsetHeight;
      view.style.cssText = `--l:${box.scrollLeft / w * 100};--t:${box.scrollTop / h * 100};--w:${Math.min(1, box.clientWidth / w) * 100};--h:${Math.min(1, box.clientHeight / h) * 100}`;
    };
    const center = () => {
      box.scrollLeft = inner.offsetWidth * focus.x / 100 - box.clientWidth / 2;
      box.scrollTop = inner.offsetHeight * focus.y / 100 - box.clientHeight / 2;
      sync();
    };
    box.addEventListener("scroll", sync, {passive:true});
    mini?.addEventListener("click", event => {
      const r = mini.getBoundingClientRect();
      box.scrollTo({left:(event.clientX - r.left) / r.width * inner.offsetWidth - box.clientWidth / 2,
        top:(event.clientY - r.top) / r.height * inner.offsetHeight - box.clientHeight / 2, behavior:reduced.matches ? "auto" : "smooth"});
    });
    const picture = box.querySelector("img");
    if (!picture.complete) picture.addEventListener("load", center, {once:true});
    center();
  }

  function spotSheet(id) {
    const spot = SPOTS[id];
    ui.selected = id;
    if (spot.kind !== "stage") {
      openSheet(`
        ${sheetHead(spot.name, spot.kind === "useful" ? "Util" : "Loc")}
        <p class="m-meta">${esc(spot.info)}</p>
        <button type="button" class="m-btn" data-act="go" data-spot="${id}">${ico("route",17)}Arată drumul</button>`);
      return;
    }
    const list = shows().filter(show => show.stage === id);
    const live = list.find(show => show.status === "live");
    const next = list.find(show => minutes(show.start) > now && show.status !== "cancelled");
    const walk = route(own.here, id);
    const zone = zones[M.audienceZone(id)];
    const crowd = M.crowdLevel(zone.crowd);
    openSheet(`
      ${sheetHead(stages[id].name, live ? '<span class="m-live">LIVE</span>' : "Scenă")}
      <p class="m-meta">${esc(stages[id].description)}</p>
      ${live ? `<article class="m-card"><div class="m-row"><p class="m-name">${esc(live.name)}</p><span class="m-time">${live.start}–${live.end}</span></div><p class="m-meta">${esc(live.genre)}</p></article>` : ""}
      ${next ? `<article class="m-card"><span class="m-label">Urmează</span><div class="m-row"><p class="m-name">${esc(next.name)}</p><span class="m-time">${next.start}</span></div><p class="m-meta">${esc(next.genre)}${next.status === "late" ? ' · <span class="m-gold">decalat</span>' : ""}</p></article>` : ""}
      <dl class="m-facts">
        <div><dt>Drum</dt><dd>${id === own.here ? "Ești aici" : `${walk?.minutes ?? "?"} min`}</dd></div>
        <div><dt>Aglomerație</dt><dd style="color:${crowd.color}">${crowd.label}</dd></div>
        <div><dt>Intrare</dt><dd>${esc(zone.entry)}</dd></div>
      </dl>
      <div class="m-btns">
        <button type="button" class="m-btn" data-act="go" data-spot="${id}" ${id === own.here ? "disabled" : ""}>${ico("route",17)}Du-mă acolo</button>
        <button type="button" class="m-btn is-ghost" data-act="here" data-spot="${id}" ${id === own.here ? "disabled" : ""}>Sunt aici</button>
      </div>
      ${id==="main" && FEST.id==="beach_please" ? `<button type="button" class="m-btn is-ghost" data-stage-view="beach-please">${ico("eye",17)}Cum se vede de aici?</button>` : ""}`);
  }

  /* ---------- Amintiri: Pozele festivalului (feed-ul telefonului, mobile-memories.js, cu Momentul și camera) și Wrapped ---------- */
  const memTabs = () => `<div class="segment mm-tabs" role="tablist" aria-label="Ce vrei să vezi">
      <button type="button" role="tab" aria-selected="true">${ico("image",15)} Pozele festivalului</button>
      <button type="button" data-act="mem-wrapped">${ico("play",15)} Wrapped</button></div>`;
  function viewMemories() {
    return pageHead("memories") + memTabs() + (memories ? memories.view() : "");
  }

  /* ---------- Bilete: magazinul site-ului, cu biletul tău deasupra când îl ai ---------- */
  function viewShop() {
    const mine = window.vsAuth?.user ? myTicket() : null;
    return pageHead("shop") + (mine ? `
      <button type="button" class="m-card m-shortcut" data-act="sub" data-tab="account" data-sub="ticket">
        <span class="m-tile-icon">${ico("ticket",20)}</span><span><b>Biletul meu</b><small>${esc(mine.tierName)} · codul QR de intrare</small></span>${ico("chevron",16)}
      </button>` : "");
  }

  /* ---------- Cont: Contul meu de pe site, plus ce ține de telefon (biletul cu QR, notificările, gașca) ---------- */
  const ACCOUNT_SUBS = {ticket:"Biletul meu", alerts:"Notificări", gasca:"Gașca mea"};
  function viewAccount() {
    if (ui.sub === "ticket") return subPage("Contul meu", viewTicket());
    if (ui.sub === "alerts") return viewAlerts();
    if (ui.sub === "gasca") return subPage("Contul meu", squad?.view() || "");
    return `<div class="h-account-page">${accountHeading()}
      ${window.vsAuth?.user ? "" : accountSignIn()}${accountLanguage()}</div>`;
  }

  /* ---------- Biletul meu (în Cont) ---------- */
  const VIEWS = {
    gold:    {label:"Golden Circle", image:"assets/macheta/img/main_stage-front.webp", alt:"Scena principală văzută frontal, de pe aleea centrală", sight:"Frontal, aproape", space:"Moderat", access:"Intrarea A · 6 min"},
    general: {label:"Acces general", image:"assets/macheta/img/main_stage-left.webp", alt:"Scena principală văzută din lateral, de pe peluză", sight:"Din lateral", space:"Generos", access:"Intrarea A · 5 min"},
    vip:     {label:"Terasa VIP", image:"assets/macheta/img/main_stage-vip.webp", alt:"Scena văzută de pe terasa VIP, cu bar", sight:"De sus, lateral", space:"Generos", access:"Intrarea A · culoar VIP"},
  };
  /* Biletul tău plătit cu Stripe (cel cu cea mai bună zonă la festivalul ales), din contul de pe server. */
  const myTicket = () => window.vsPay?.bestTicket(M.festival) || null;
  function viewTicket() {
    /* Biletul e al contului tău: fără cont, tab-ul îl explică și cere intrarea (poarta de login, login-gate.js). */
    if (!window.vsAuth?.user) return `
      <div><h1 class="m-title">Biletul <em>tău</em></h1><p class="m-lead">Codul de intrare stă în contul tău.</p></div>
      <article class="m-card is-hero">
        <span class="m-kicker m-accent">Fără cont</span>
        <p class="m-name">Intră în cont ca să-ți vezi biletul</p>
        <p class="m-meta">Biletele le cumperi din Bilete și plătești pe pagina Stripe. După plată, apar aici.</p>
        <button type="button" class="m-btn" data-act="ticket-login">${ico("ticket",17)}Intră în cont</button>
      </article>`;
    const ticket = tickets[shared.ticket];
    const mine = myTicket();
    const rank = {general:0, gold:1, vip:2};
    const gold = shared.ticket !== "general";
    const view = VIEWS[ui.view];
    const next = shared.ticket === "general" ? "gold" : "vip";
    const extra = tickets[next].price - tickets[shared.ticket].price;
    const owned = id => rank[shared.ticket] >= rank[id];
    const diff = id => tickets[id].price - tickets[shared.ticket].price;
    return `
      <div><h1 class="m-title">Biletul <em>tău</em></h1><p class="m-lead">Arată codul la intrare. Luminozitatea ecranului ajută.</p></div>
      <article class="m-ticket" style="--tone:${gold ? "var(--m-gold)" : "var(--m-accent)"}">
        ${mine ? `<span class="m-kicker ${gold ? "m-gold" : "m-accent"}">${esc(mine.festivalName)} · ${esc(mine.when)}</span>
        <p class="m-big">${esc(mine.tierName)}</p>
        <div class="m-qr-code">${typeof vsQR !== "undefined" ? vsQR.svg(mine.id, {label: "Codul QR al biletului " + mine.id}) : ""}</div>
        <p class="m-meta">${esc(ticket.entry)} · ${esc(mine.id)}${mine.holder ? " · " + esc(mine.holder) : ""}</p>`
        : `<span class="m-kicker m-accent">Fără bilet încă</span>
        <p class="m-big">Nu ai încă bilet</p>
        <p class="m-meta">Îl cumperi din Bilete și plătești pe pagina Stripe. Apare aici imediat după plată.</p>
        <button type="button" class="m-btn" data-tab="shop">${ico("ticket",17)}Alege-ți biletul</button>`}
      </article>
      ${shared.ticket === "vip" || !mine ? "" : `
      <article class="m-card is-hero">
        <span class="m-kicker m-gold">Upgrade</span>
        <div class="m-row"><p class="m-name">${esc(tickets[next].name)}</p><span class="m-time">+${extra} lei</span></div>
        <p class="m-meta">${esc(zones[next].description)}</p>
        <button type="button" class="m-btn is-gold" data-act="upgrade" data-tier="${next}">${ico("crown",17)}Fă upgrade</button>
      </article>`}
      <section class="m-stack">
        <span class="m-label">Cum se vede de aici?</span>
        <button type="button" class="m-btn is-ghost" data-stage-view="beach-please" data-stage-angle="${ui.view==="general" ? "side" : "gold"}">${ico("eye",17)}Compară perspectivele video</button>
        <div class="m-views" role="group" aria-label="Alege zona">${Object.entries(VIEWS).map(([id, item]) => `<button type="button" class="m-view-btn" data-view="${id}" aria-pressed="${ui.view === id}">${esc(item.label)}${owned(id) ? "<br><small>inclus</small>" : ""}</button>`).join("")}</div>
        <img class="m-view-img" src="${view.image}" alt="${esc(view.alt)}" width="1920" height="1086" loading="lazy">
        <dl class="m-facts">
          <div><dt>Vedere</dt><dd>${view.sight}</dd></div>
          <div><dt>Spațiu</dt><dd>${view.space}</dd></div>
          <div><dt>Acces</dt><dd>${view.access}</dd></div>
        </dl>
        ${mine && !owned(ui.view) ? `<button type="button" class="m-btn is-gold" data-act="upgrade" data-tier="${ui.view}">Vreau aici · +${diff(ui.view)} lei</button>` : ""}
      </section>`;
  }
  function drawQr() {
    const canvas = root.querySelector("#m-qr");
    if (!canvas) return;
    const context = canvas.getContext("2d");
    const size = 29;
    let seed = 2166136261;
    for (const c of "VS-" + shared.ticket + "-2027-0417") seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
    const random = () => (seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0, seed / 4294967296);
    context.fillStyle = "#fff"; context.fillRect(0, 0, size, size);
    context.fillStyle = "#111";
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (random() > .52) context.fillRect(x, y, 1, 1);
    for (const [fx, fy] of [[0,0],[size-7,0],[0,size-7]]) {
      context.fillStyle = "#fff"; context.fillRect(Math.max(0, fx-1), Math.max(0, fy-1), 9, 9);
      context.fillStyle = "#111"; context.fillRect(fx, fy, 7, 7);
      context.fillStyle = "#fff"; context.fillRect(fx+1, fy+1, 5, 5);
      context.fillStyle = "#111"; context.fillRect(fx+2, fy+2, 3, 3);
    }
  }

  /* ---------- Notificările din antet ---------- */
  function viewAlerts() {
    const change = activeChange();
    const plan = planFor(change);
    const fit = surpriseFit();
    const parts = [];
    if (weather) parts.push(...weather.alerts());
    if (squad) parts.push(...squad.alerts());
    for (const item of reminders()) if (item.due) parts.push(reminderDue(item));
    if (own.sos) parts.push(sosCard());
    if (change) parts.push(alertCard(change, plan));
    if (shared.route?.departure && shared.route.from && shared.route.to) parts.push(`
      <article class="m-card is-hero">
        <span class="m-kicker m-accent">Planul tău</span>
        <p class="m-big">Pleacă la ${esc(shared.route.departure)}</p>
        <p class="m-meta">De la ${esc(spotName(shared.route.from))} spre ${esc(spotName(shared.route.to))} · ${shared.route.minutes} min cu aglomerația · ajungi la ${esc(shared.route.arrival)}</p>
        <button type="button" class="m-link" data-act="show-route">Vezi traseul pe hartă ${ico("chevron",14)}</button>
      </article>`);
    if (surprise) parts.push(`
      <article class="m-card is-invite">
        <span class="m-kicker m-accent">Concert-surpriză · anunțat de organizator</span>
        <p class="m-name">${esc(surprise.artist)}</p>
        <p class="m-meta">${surprise.start}–${surprise.end} · ${esc(stages[surprise.stage].name)}${surprise.genre ? " · " + esc(surprise.genre) : ""}</p>
        ${fit.fits ? '<p class="m-meta">Încape în programul tău.</p>' : fit.reason ? `<p class="m-meta">${esc(fit.reason)}</p>` : ""}
        <button type="button" class="m-link" data-act="invite">Vezi detalii ${ico("chevron",14)}</button>
      </article>`);
    const history = latestChanges().filter(item => item.key !== change?.key);
    if (history.length) parts.push(`
      <section class="m-stack">
        <span class="m-label">Schimbări în program</span>
        ${history.map(item => `
          <article class="m-chg ${item.after.cancelled ? "is-cancelled" : ""}" style="--c:${item.after.cancelled ? "var(--m-red)" : SPOTS[item.after.stage]?.color || "#b788ec"}">
            <div class="m-row"><p class="m-name">${esc(item.after.name)}</p><span class="m-pill ${item.after.status}">${statusNames[item.after.status]}</span></div>
            ${item.after.cancelled
              ? `<p class="m-chg-was"><small>Era</small><s>${item.before.start}</s><em>${esc(stages[item.before.stage].name)}</em></p>`
              : `<div class="m-chg-flow">
              <span class="is-before"><small>Era</small><b>${item.before.start}</b><em>${esc(stages[item.before.stage].name)}</em></span>
              <i aria-hidden="true"></i>
              <span class="is-after"><small>Acum</small><b>${item.after.start}</b><em>${esc(stages[item.after.stage].name)}</em></span>
            </div>`}
          </article>`).join("")}
      </section>`);
    parts.push(reminderSection());
    if (parts.length === 1) parts.unshift(`
      <article class="m-card is-quiet">
        <p class="m-name">Nicio notificare nouă</p>
        <p class="m-meta">Aici apar schimbările din programul tău, invitațiile și răspunsul echipei la SOS.</p>
      </article>`);
    return `<header class="m-intro"><h1 class="m-title">Notificări</h1></header>${parts.join("")}`;
  }

  function alertCard(change, plan) {
    const {before, after} = change;
    const title = after.cancelled ? `${esc(after.name)} a fost anulat` : `${esc(after.name)} întârzie ${minutes(after.start) - minutes(before.start)} min`;
    const detail = after.cancelled ? `Concertul de la ${before.start} nu mai are loc.` : `Începe la ${after.start} pe ${esc(stages[after.stage].name)}, nu la ${before.start}.`;
    if (!plan) return `
      <article class="m-card is-alert">
        <span class="m-kicker m-gold">Schimbare în programul tău</span>
        <p class="m-big">${title}</p><p class="m-meta">${detail}</p>
        <button type="button" class="m-btn is-ghost" data-act="dismiss" data-key="${esc(change.key)}">Am înțeles</button>
      </article>`;
    const alt = plan.show;
    const steps = plan.cancelled ? [
      ["--m-accent", alt.start, `<b>${esc(alt.name)}</b> · ${esc(stages[alt.stage].name)}`],
      ["--m-teal", "", `${plan.route.minutes} min de mers de la ${esc(stages[before.stage].name)}`],
    ] : [
      ["--m-accent", alt.start, `<b>${esc(alt.name)}</b> · ${esc(stages[alt.stage].name)}`],
      ["--m-gold", plan.departure, `Pleci spre ${esc(stages[after.stage].name)}`],
      ["--m-teal", "", `${plan.route.base} min de mers + ${plan.route.delay} min din cauza aglomerației`],
      ["--m-accent-2", plan.arrival, `Ajungi · <b>${esc(after.name)}</b> începe la ${after.start}`],
    ];
    const lead = plan.cancelled ? `Ai o alternativă care se potrivește în același interval.`
      : `Ai timp să prinzi ${minutes(alt.end) - minutes(alt.start)} de minute la ${esc(stages[alt.stage].name)} și să revii pentru început.`;
    return `
      <article class="m-card is-alert">
        <span class="m-kicker m-gold">Salvează-mi seara</span>
        <p class="m-big">${title}</p>
        <p class="m-meta">${detail} ${lead}</p>
        <ol class="m-plan">${steps.map(([tone, time, text]) => `<li style="--dot:var(${tone})"><time>${time}</time><span>${text}</span></li>`).join("")}</ol>
        <button type="button" class="m-btn" data-act="accept" data-key="${esc(change.key)}">Aleg planul</button>
        <button type="button" class="m-btn is-ghost" data-act="dismiss" data-key="${esc(change.key)}">${plan.cancelled ? "Nu, mulțumesc" : `Rămân la ${esc(stages[after.stage].name)}`}</button>
      </article>`;
  }

  /* Paginile deschise din Acasă folosesc aceleași acțiuni ca înainte. */
  function viewMore() {
    if (ui.more === "artists") return subPage("Acasă", pageHead("artists"));
    if (ui.more === "guide") return subPage("Acasă", pageHead("guide"));
    if (ui.more === "live") return subPage("Acasă", viewLive());
    if (ui.more === "cozi") return subPage("Acasă", queues?.view() || "");
    if (ui.more === "routejournal") return subPage("Acasă", viewRouteJournal());
    return subPage("Acasă", kit?.view() || "");
  }
  const routeOwner=()=>window.vsAuth?.user?.uid||"guest";
  function viewRouteJournal(){
    const tracker=window.vsRouteTracker,s=tracker?.read(M.festival,routeOwner());
    if(!s)return '<p class="m-meta">Jurnalul GPS nu este disponibil.</p>';
    return `<div class="m-intro"><h1 class="m-title">Jurnal <span>GPS</span></h1><p class="m-lead">Statistici personale pentru Wrapped</p></div>
      <article class="m-card"><p class="m-name">Măsurători ale telefonului</p><p class="m-meta">Pornește doar dacă vrei. Coordonatele nu sunt salvate și nu pleacă la Firebase. Se păstrează numai statistici pe acest dispozitiv.</p>
        <p class="m-meta">Stare: <b id="m-route-state">${esc(tracker.state())}</b></p>
        <div class="m-row"><div><span class="m-label">GPS filtrat</span><p class="m-name" id="m-route-km">${(s.meters/1000).toFixed(2)} km</p></div><div><span class="m-label">Pași estimați</span><p class="m-name" id="m-route-steps">${Math.round(s.steps)}</p></div></div>
        <p class="m-meta" id="m-route-samples">${s.samples} măsurători GPS · ${Math.round(s.coveredMs/60000)} min acoperite</p>
        <p class="m-meta">Estimări, nu măsurători de precizie. Senzorii se opresc când aplicația nu mai este vizibilă. Jurnalul nu transmite SOS.</p>
        <button class="m-btn" id="m-route-start" data-act="route-start" ${tracker.active()?"disabled":""}>Pornește jurnalul GPS</button>
        <button class="m-btn is-ghost" id="m-route-stop" data-act="route-stop" ${tracker.active()?"":"disabled"}>Oprește jurnalul</button>
        <button class="m-btn is-ghost" data-act="route-clear">Șterge statisticile locale</button></article>`;
  }
  function updateRouteJournal(){
    const t=window.vsRouteTracker, label=root.querySelector("#m-route-state");if(!t||!label)return;
    const s=t.read(M.festival,routeOwner());label.textContent=t.state();
    root.querySelector("#m-route-km").textContent=(s.meters/1000).toFixed(2)+" km";
    root.querySelector("#m-route-steps").textContent=Math.round(s.steps);
    root.querySelector("#m-route-samples").textContent=`${s.samples} măsurători GPS · ${Math.round(s.coveredMs/60000)} min acoperite`;
    root.querySelector("#m-route-start").disabled=t.active();root.querySelector("#m-route-stop").disabled=!t.active();
  }
  window.addEventListener("vs-route-tracker",updateRouteJournal);
  window.vsAuth?.onChange(()=>window.vsRouteTracker?.stop());
  /* O pagină din Cont sau din Mai multe, cu butonul înapoi. */
  const subPage = (back, html) => `
    <button type="button" class="m-back" data-act="back">${ico("back",16)}${esc(back)}</button>${html}`;

  function viewLive() {
    const live = shows().filter(show => show.status === "live");
    const mine = saved();
    const next = savedShows().filter(show => minutes(show.start) > now).sort((a, b) => minutes(a.start) - minutes(b.start))[0];
    const walk = next && route(own.here, next.stage);
    return `
      <div><h1 class="m-title">Acum, <em data-clock>${clock}</em></h1><p class="m-lead">${live.length} scene live</p></div>
      ${next ? `
        <article class="m-card is-hero">
          <span class="m-label">Următorul din programul tău</span>
          <div class="m-row"><p class="m-big">${esc(next.name)}</p><span class="m-time">${next.start}</span></div>
          <p class="m-meta">${esc(stages[next.stage].name)} · ${esc(next.genre)}${next.status === "late" ? ' · <span class="m-gold">decalat</span>' : ""}</p>
          <p class="m-teal">${next.stage === own.here ? "Ești deja aici." : `${walk?.minutes ?? "?"} min de mers de la ${esc(spotName(own.here))} · pleacă la ${timeAt(minutes(next.start) - (walk?.minutes || 0))}`}</p>
        </article>` : ""}
      <div class="m-stack m-stagger">${live.map(show => `
        <article class="m-card">
          <div class="m-row"><span class="m-live">LIVE</span><span class="m-meta">până la ${show.end} · încă ${minutes(show.end) - now} min</span></div>
          <div class="m-row"><p class="m-name">${esc(show.name)}</p>${mine.has(show.id) ? `<span class="m-accent">${ico("bookmark",16)}</span>` : ""}</div>
          <p class="m-meta">${esc(stages[show.stage].name)} · ${esc(show.genre)}</p>
        </article>`).join("") || '<p class="m-meta">Nicio scenă nu e live acum.</p>'}</div>`;
  }

  /* ---------- SOS: pleacă în Firebase, organizatorul îl vede și trimite echipa ----------
     Gândit pentru mulțime (de exemplu cineva rănit într-un mosh-pit): un singur buton mare trimite
     „Prim ajutor” din locul în care ești. Apăsările din același loc se adună într-un incident. */
  const sosTypes = {aid:"Prim ajutor", lost:"M-am pierdut de grup", security:"Securitate"};
  const sosStatus = {
    nou: ["Înregistrat în sistem · așteaptă echipa", "m-gold"],
    "echipa-trimisa": ["Echipa e pe drum", "m-accent"],
    rezolvat: ["Rezolvat", "m-teal"],
    anulat: ["Anulat", "m-muted"],
    netrimis: ["Neconfirmat · retransmitere la reconectare", "m-red"],
    "se-trimite": ["Se trimite · încă neconfirmat", "m-red"],
    expirat: ["Retransmitere oprită · necesită reconfirmare", "m-red"],
  };
  const sosOpen = sos => sos && !["rezolvat","anulat"].includes(sos.status);
  const sosLine = sos => { const [label, tone] = sosStatus[sos.status] || sosStatus.nou; return `<span class="m-kicker ${tone}">${label}</span>`; };
  const others = sos => Math.max(0, (sos.count || 1) - 1);
  const crowdLine = sos => others(sos) ? `Încă ${others(sos)} ${others(sos) === 1 ? "persoană a raportat" : "persoane au raportat"} aici.` : "Ești primul care a raportat aici.";
  function sosCard() {
    const sos = own.sos;
    return `
      <article class="m-card is-sos">
        ${sosLine(sos)}
        <p class="m-name">SOS · ${esc(sosTypes[sos.type])}</p>
        <p class="m-meta">${esc(spotName(sos.spot))} · solicitat la ${esc(sos.at)}${sos.id ? ` · ${sos.count || 1} ${sos.count > 1 ? "persoane" : "persoană"}` : ""}</p>
        ${sos.stagePause ? `<p class="m-meta m-gold">Concertul de pe ${esc(spotName(sos.spot))} e oprit. Faceți loc echipei.</p>` : ""}
        <button type="button" class="m-link" data-act="sos">Vezi solicitarea ${ico("chevron",14)}</button>
      </article>`;
  }
  const BANNER_112 = `<div class="m-112"><b>Urgență gravă? Sună la 112.</b><span class="m-meta">SOS-ul de aici anunță echipa festivalului, nu înlocuiește 112.</span></div>`;
  /* Dacă există un număr pentru SMS, compunem mesajul; nici apelul, nici SMS-ul nu sunt garantate fără semnal. */
  function noSignal(type, spot) {
    const sms = window.VIBESYNC_SETTINGS?.sosSms;
    const text = `SOS VibeSync · ${sosTypes[type] || sosTypes.aid} · ${spotName(spot)} · ${clock}`;
    return `<div class="m-nosignal"><b>Fără semnal?</b>
        <span class="m-meta">Încearcă 112 dacă există o rețea mobilă disponibilă. Dacă apelul nu reușește, cere ajutor direct personalului.${sms ? " Sau încearcă SMS către echipă, cu locul tău." : ""}</span>
        <a class="m-btn is-red" href="tel:112">${ico("alert",17)}Sună la 112</a>
        ${sms ? `<a class="m-btn is-ghost" href="sms:${esc(sms)}?&body=${encodeURIComponent(text)}">Trimite SMS echipei</a>` : ""}</div>`;
  }
  const holdHint = "Ține apăsat 2 secunde";
  function openSos() {
    const sos = own.sos;
    if (sos) {
      const closed = !sosOpen(sos);
      const pending = !sos.id && !closed;
      openSheet(`
        ${sheetHead("SOS · " + sosTypes[sos.type], sosLine(sos))}
        ${sos.stagePause ? `<div class="m-pause"><b>Concertul a fost oprit.</b><span>Organizatorul a cerut pauză pe ${esc(spotName(sos.spot))}. Faceți loc echipei de prim ajutor.</span></div>` : ""}
        ${BANNER_112}
        <article class="m-card is-sos">
          <p class="m-meta">Locul: <b>${esc(spotName(sos.spot))}</b></p>
          ${sos.id ? `<p class="m-meta">${crowdLine(sos)}</p>` : ""}
          ${sos.discreet && !closed ? '<p class="m-meta m-discreet-note">Telefonul rămâne discret, fără sunet și vibrații. ' + (pending || sos.direct ? "Protocolul discret al echipei nu este confirmat." : "Echipa a primit solicitarea discretă în sistem.") + '</p>' : ""}
          <p class="m-meta">${pending ? "Nu există încă o confirmare de primire. Nu aștepta retransmiterea: sună la 112 sau cere ajutor direct personalului."
            : sos.status === "echipa-trimisa" ? "Echipa de prim ajutor vine spre voi. Rămâneți în locul ales, dacă puteți, și faceți-i loc."
            : sos.status === "rezolvat" ? "Echipa a închis solicitarea."
            : sos.status === "anulat" ? "Solicitarea a fost anulată."
            : "Solicitarea este înregistrată pe server. Așteaptă confirmarea echipei."}</p>
          ${pending ? `<p class="m-meta">${sos.storage === false ? "Stocarea durabilă nu este disponibilă pe acest telefon." : sos.status === "expirat" ? "Alerta este veche. Reconfirmă doar dacă situația persistă." : "Alerta rămâne local și se reîncearcă cât aplicația este deschisă."}</p>` : ""}
          ${pending && sos.mesh ? `<p class="m-meta">${sos.relayed ? "Un telefon cu internet din apropiere a dus cererea mai departe. Aștept confirmarea serverului." : "Cererea a plecat și prin telefoanele VibeSync din jur, până ajunge la unul cu internet."}</p>` : ""}
        </article>
        ${pending ? `<button type="button" class="m-btn is-red" data-act="sos-retry" ${ui.sending ? "disabled" : ""}>${ico("alert",17)}Încearcă din nou</button>${noSignal(sos.type, sos.spot)}` : ""}
        ${closed ? "" : `<button type="button" class="m-btn is-ghost" data-act="sos-map">${ico("route",17)}Cel mai apropiat prim ajutor: ${esc(spotName(sos.aid))}</button>`}
        <button type="button" class="m-btn is-ghost" data-act="${closed ? "sos-clear" : pending ? "sos-stop" : "sos-cancel"}" ${ui.sending ? "disabled" : ""}>${closed ? "Închide" : pending ? "Oprește retransmiterea" : "Am apăsat din greșeală"}</button>`, true);
      return;
    }
    if (!ui.sosSpot) ui.sosSpot = own.here;
    openSheet(`
      ${sheetHead("SOS", "Cere ajutor")}
      ${BANNER_112}
      ${navigator.onLine === false ? noSignal("aid", ui.sosSpot) : ""}
      <button type="button" class="m-sos-big" data-hold="aid" ${ui.sending ? "disabled" : ""}>
        <b>${ui.sending ? "Se trimite…" : "Cineva e rănit aici"}</b>
        <span class="m-hold-hint">${holdHint} · prim ajutor la ${esc(spotName(ui.sosSpot))}</span>
        <i class="m-hold-bar" aria-hidden="true"></i>
      </button>
      <label class="m-discreet"><input type="checkbox" id="m-sos-discreet"${ui.sosDiscreet ? " checked" : ""}>
        <span><b>Discret</b><small>Fără sunet și vibrație. Echipa se apropie fără să atragă atenția (hărțuire, cineva te urmărește).</small></span></label>
      <button type="button" class="m-btn is-ghost" data-act="sos-gps">${ico("pin",17)}Atașează poziția GPS (opțional)</button>
      <p class="m-meta">${esc(gpsMessage || "GPS-ul este transmis doar organizatorilor, dacă alegi să îl atașezi.")}</p>
      <details class="m-more-sos">
        <summary>Alt loc sau altă problemă</summary>
        <div class="m-choice" role="group" aria-label="Ce s-a întâmplat?">
          ${Object.entries(sosTypes).map(([id, label]) => `<button type="button" data-sostype="${id}" aria-pressed="${ui.sosType === id}">${label}</button>`).join("")}
        </div>
        <label class="m-field" for="m-sos-spot">Unde ești?
          <select id="m-sos-spot">${Object.keys(SPOTS).map(id => `<option value="${id}" ${id === ui.sosSpot ? "selected" : ""}>${esc(spotName(id))}</option>`).join("")}</select>
        </label>
        <button type="button" class="m-btn is-red m-hold" data-hold="pick" ${ui.sending ? "disabled" : ""}>${ico("alert",17)}<span class="m-hold-hint">${holdHint} ca să trimiți</span><i class="m-hold-bar" aria-hidden="true"></i></button>
      </details>`, true);
  }
  function applyIncident(incident) {
    own.sos.id = incident.id;
    own.sos.status = incident.status;
    own.sos.count = incident.count;
    own.sos.stagePause = incident.stagePause;
    if (["rezolvat","anulat"].includes(incident.status)) { delete own.sos.cancelToken; delete own.sos.cancelHash; }
  }
  let nextSosAttempt = 0;
  let sosGps = null, gpsMessage = "";
  function locateSosGps() {
    if (!navigator.geolocation) { gpsMessage = "GPS indisponibil. Alege reperul pe hartă."; return openSos(); }
    gpsMessage = "Se caută poziția GPS…"; openSos();
    navigator.geolocation.getCurrentPosition(({coords, timestamp}) => {
      sosGps = {lat:coords.latitude, lon:coords.longitude, accuracy:coords.accuracy, capturedAt:timestamp};
      gpsMessage = `GPS atașat · precizie estimată ±${Math.round(coords.accuracy)} m`;
      if (!own.sos && $layer.querySelector(".m-sos-big")) openSos();
    }, () => {
      sosGps = null; gpsMessage = "GPS indisponibil. Alege reperul pe hartă.";
      if (!own.sos && $layer.querySelector(".m-sos-big")) openSos();
    }, {enableHighAccuracy:true,timeout:10000,maximumAge:20000});
  }
  const updateSosView = () => { const open = Boolean($layer.querySelector(".m-sheet .is-sos, .m-sos-big")); render(); if (open) openSos(); };
  async function sendSos(type, spot, discreet = false) {
    if (ui.sending || sosOpen(own.sos)) return;
    own.sos = {type, spot, aid:nearestAid(spot), at:clock, status:"netrimis", count:1, discreet, festival:M.festival,
      requestId:vsOffline.id(), cancelToken:vsOffline.cancelToken(), createdAt:Date.now(), attempts:0};
    if (sosGps && Date.now()-sosGps.capturedAt<120000) own.sos.location = sosGps;
    sosGps = null; gpsMessage = "";
    saveOwn();
    own.sos.storage = await vsOffline.save(own.sos);
    saveOwn(); updateSosView();
    return attemptSos(true);
  }
  /* Fără internet: cererea pleacă și prin telefoanele din jur (doar în aplicația Android, cu rețeaua pornită), cel mult o dată
     la 30 de secunde. Serverul o recunoaște după requestId, deci nu se numără de două ori. */
  let relayedAt = 0;
  async function relaySos(pending) {
    if (!window.vsMesh?.on || Date.now() - relayedAt < 30000) return;
    relayedAt = Date.now();
    try {
      pending.cancelHash ||= await vsOffline.cancelHash(pending.cancelToken);
      const sent = await kit?.relaySos({type:pending.type, spot:pending.spot, spotName:spotName(pending.spot), festivalTime:pending.at, festival:M.festival,
        discreet:Boolean(pending.discreet), requestId:pending.requestId, cancelHash:pending.cancelHash, location:pending.location});
      if (!sent || own.sos !== pending) return;
      pending.mesh = true; if (sent.location) pending.location = sent.location;
      saveOwn(); updateSosView();
    } catch (error) { console.warn("SOS prin rețea:", error.message); }
  }
  async function attemptSos(manual = false) {
    const pending = own.sos;
    if (!pending || pending.id || ui.sending || !sosOpen(pending)) return;
    if (!pending.requestId) { pending.requestId = vsOffline.id(); pending.createdAt = Date.now(); pending.festival = M.festival; }
    if (!pending.cancelToken) pending.cancelToken = vsOffline.cancelToken();
    if (Date.now() - pending.createdAt > vsOffline.MAX_AGE) {
      if (!manual) { if (pending.status !== "expirat") { pending.status = "expirat"; delete pending.location; saveOwn(); await vsOffline.save(pending); updateSosView(); } return; }
      pending.createdAt = Date.now();
    }
    if (navigator.onLine === false) { pending.status = "netrimis"; saveOwn(); await vsOffline.save(pending); if (manual) updateSosView(); relaySos(pending); return; }
    if (!manual && Date.now() < nextSosAttempt) return;
    ui.sending = true; pending.status = "se-trimite"; pending.attempts = (pending.attempts || 0) + 1;
    saveOwn(); await vsOffline.save(pending); updateSosView();
    let expiry;
    try {
      if (!pending.cancelHash) { pending.cancelHash = await vsOffline.cancelHash(pending.cancelToken); saveOwn(); await vsOffline.save(pending); }
      const response = await Promise.race([vsApi("/api/sos", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:pending.type, spot:pending.spot, spotName:spotName(pending.spot), festivalTime:pending.at,
          festival:M.festival, discreet:pending.discreet, requestId:pending.requestId, cancelHash:pending.cancelHash, method:pending.location ? "gps" : "map", location:pending.location})}),
        new Promise((_, reject) => { expiry = setTimeout(() => reject(new Error("SOS încă neconfirmat")), 35000); })]);
      if (!response.ok) throw new Error(String(response.status));
      const incident = await response.json();
      if (!incident.id || !incident.reportId) throw new Error("Lipsește confirmarea serverului.");
      if (own.sos !== pending) return;
      applyIncident(incident);
      own.sos.reportId = incident.reportId;
      own.sos.direct = Boolean(incident.direct);
      delete own.sos.location;
      saveOwn(); await vsOffline.remove(pending.requestId);
      if (!pending.discreet) buzz();
      if (pending.type === "lost" && squad?.has()) squad.lost(pending.spot);
    } catch {
      if (own.sos === pending) { pending.status = "netrimis"; relaySos(pending); nextSosAttempt = Date.now() + Math.min(60000, 5000 * 2 ** Math.min(pending.attempts, 4)); await vsOffline.save(pending); }
    } finally {
      clearTimeout(expiry); ui.sending = false; saveOwn(); updateSosView(); watchSos();
    }
  }
  /* Telefonul verifică la 3 secunde: starea echipei, câți au raportat, dacă s-a oprit concertul. */
  let sosTimer = 0;
  function watchSos() {
    clearInterval(sosTimer);
    if (!own.sos?.id || !sosOpen(own.sos)) return;
    sosTimer = setInterval(async () => {
      try {
        const response = await vsApi("/api/sos/" + encodeURIComponent(own.sos.id), {cache:"no-store"});
        if (!response.ok) return;
        const incident = await response.json();
        const before = own.sos;
        if (!before || before.id !== incident.id) return;
        if (incident.status === before.status && incident.count === before.count && incident.stagePause === before.stagePause) return;
        const teamSent = incident.status === "echipa-trimisa" && before.status !== "echipa-trimisa";
        const paused = incident.stagePause && !before.stagePause;
        applyIncident(incident);
        saveOwn();
        /* Și ca notificare de sistem, ca să o vezi și cu telefonul în buzunar (fără sunet la o alertă discretă). */
        const sosNote = (title, body) => window.vsPush?.notify({title, body, tag:"sos-" + own.sos.id, link:"/frontend/mobile.html#sos", silent:Boolean(own.sos.discreet)});
        if (teamSent) { if (!own.sos.discreet) buzz(); toast("Echipa de prim ajutor e pe drum."); sosNote("🚑 Echipa e pe drum", `Vine spre ${spotName(own.sos.spot)}. Rămâi unde ești.`); }
        else if (paused) { if (!own.sos.discreet) buzz(); toast("Concertul a fost oprit. Faceți loc echipei."); sosNote("⏸ Concertul a fost oprit", "Faceți loc echipei de prim ajutor."); }
        else if (incident.status === "rezolvat") { toast("Solicitarea a fost rezolvată."); sosNote("✅ Solicitarea a fost rezolvată", "Echipa a închis alerta ta SOS."); }
        const sheetOpen = Boolean($layer.querySelector(".m-sheet"));
        render();
        if (sheetOpen) openSos();
        if (!sosOpen(own.sos)) clearInterval(sosTimer);
      } catch { /* fără rețea: încearcă din nou la următorul pas */ }
    }, 3000);
  }
  async function cancelSos() {
    if (!own.sos?.id || ui.sending || ui.canceling) return false;
    ui.canceling=true;
    let timeout;
    try {
      const response = await Promise.race([vsApi(`/api/sos/${encodeURIComponent(own.sos.id)}/cancel`, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({reportId:own.sos.reportId,cancelToken:own.sos.cancelToken})}),
        new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error("Anulare neconfirmată")),25000);})]);
      if (!response.ok) throw new Error(String(response.status));
      return true;
    } catch { toast("Anularea nu a fost confirmată. Solicitarea poate fi încă activă."); return false; }
    finally { clearTimeout(timeout); ui.canceling=false; }
  }
  window.addEventListener("online", () => { nextSosAttempt = 0; attemptSos(); });
  setInterval(() => { if (!document.hidden) attemptSos(); }, 5000);

  /* ---------- concertul-surpriză ---------- */
  function openInvite() {
    if (!surprise) {
      return openSheet(`
        ${sheetHead("Niciun concert momentan", '<span class="m-accent">Concert-surpriză</span>')}
        <p class="m-meta">Nu este niciun concert-surpriză disponibil momentan. Când organizatorul anunță unul, primești o notificare și apare în program.</p>`);
    }
    const fit = surpriseFit();
    const isSaved = saved().has("surprise");
    openSheet(`
      ${sheetHead(surprise.artist, '<span class="m-accent">Concert-surpriză · anunțat de organizator</span>')}
      ${surprise.note ? `<p class="m-meta">${esc(surprise.note)}</p>` : ""}
      <dl class="m-facts">
        <div><dt>Ora</dt><dd>${surprise.start}–${surprise.end}</dd></div>
        <div><dt>Scena</dt><dd>${esc(stages[surprise.stage].name)}</dd></div>
        <div><dt>Acces</dt><dd>Liber, cu orice bilet</dd></div>
      </dl>
      ${fit.fits ? `<p class="m-meta">${fit.there} min de mers până acolo${fit.after ? ` · ajungi la timp la ${esc(fit.after.name)}` : ""}.</p>` : fit.reason ? `<p class="m-meta">${esc(fit.reason)}</p>` : ""}
      <button type="button" class="m-btn${isSaved ? " is-ghost" : ""}" data-act="save" data-id="surprise">${isSaved ? "Salvat în programul meu" : "Salvează în programul meu"}</button>`);
  }

  /* Concertul-surpriză live: la pornire și la fiecare schimbare din Firestore ("vs-live"). Unul nou → vibrație, toast și
     notificare de sistem (dacă telefonul are voie). */
  const SURPRISE_SEEN = "vibesync-surprise-seen";
  async function loadSurprise() {
    if (typeof vsApi !== "function") return;
    let next = null;
    try {
      const response = await vsApi("/api/surprise");
      if (!response.ok) return;
      next = (await response.json()).surprise;
    } catch { return; }
    const changed = JSON.stringify(next) !== JSON.stringify(surprise);
    surprise = next;
    if (surprise) {
      let seen = "";
      try { seen = localStorage.getItem(SURPRISE_SEEN) || ""; } catch {}
      if (seen !== surprise.id) {
        try { localStorage.setItem(SURPRISE_SEEN, surprise.id); } catch {}
        buzz();
        toast(`Concert-surpriză: ${surprise.artist} · ${stages[surprise.stage].name} · ${surprise.start}`);
        if (window.vsPush) {
          /* Același titlu și tag ca push-ul de la server: dacă vin amândouă, rămâne o singură notificare. */
          window.vsPush.notify({title:"🎤 Concert-surpriză!", body:`${surprise.artist} cântă la ${stages[surprise.stage].name}, ${surprise.start}–${surprise.end}.`, tag:"surprise-" + surprise.id, link:"/frontend/mobile.html"});
        }
      }
    }
    if (changed && !$layer.querySelector(".m-sheet")) render();
  }
  /* Programul pus live de organizator (backend/program/program-live.js): o schimbare la un concert salvat vine ca
     notificare, iar ecranul deschis se redesenează. */
  window.addEventListener("vs-program", event => {
    for (const change of event.detail?.changes || []) {
      if (!saved().has(change.id) && !change.id.startsWith("x-")) continue;
      toast(change.text);
      window.vsPush?.notify({ title: "Programul s-a schimbat", body: change.text, tag: "program-" + change.id });
    }
    if (!$layer.querySelector(".m-sheet") && !document.activeElement?.matches?.("input, textarea, select")) render();
  });
  let surpriseTimer = 0;
  window.addEventListener("vs-live", event => {
    if (event.detail?.name !== "surprises") return;
    clearTimeout(surpriseTimer);
    surpriseTimer = setTimeout(loadSurprise, 250);
  });

  /* ---------- panou de jos + toast ---------- */
  function sheetHead(title, kicker) {
    return `<button type="button" class="m-handle" data-act="close" aria-label="Închide"></button>
      <div class="m-sheet-head"><div><span class="m-label">${kicker}</span><h2 class="m-big" style="margin-top:6px">${esc(title)}</h2></div>
      <button type="button" class="m-close" data-act="close" aria-label="Închide">${ico("close",18)}</button></div>`;
  }
  let lastFocus = null;
  function openSheet(html, instant = false) {
    if (!$layer.firstChild) lastFocus = document.activeElement;
    $layer.innerHTML = `<div class="m-sheet-wrap ${instant ? "is-instant" : ""}"><div class="m-backdrop" data-act="close"></div>
      <section class="m-sheet ${instant ? "is-instant" : ""}" role="dialog" aria-modal="true">${html}</section></div>`;
    const sheet = $layer.querySelector(".m-sheet");
    (sheet.querySelector(".m-btn:not(:disabled), .m-choice button") || sheet).focus({preventScroll:true});
    enableDrag(sheet);
  }
  function closeSheet() {
    if (!$layer.firstChild) return;
    $layer.innerHTML = "";
    ui.selected = "";
    if (own.tab === "map") render();
    lastFocus?.focus?.({preventScroll:true});
  }
  function enableDrag(sheet) {
    let startY = null, delta = 0;
    sheet.addEventListener("pointerdown", event => {
      if (!event.target.closest(".m-handle, .m-sheet-head") || sheet.scrollTop > 0) return;
      startY = event.clientY; delta = 0;
    });
    sheet.addEventListener("pointermove", event => {
      if (startY === null) return;
      delta = Math.max(0, event.clientY - startY);
      sheet.style.transform = `translateY(${delta}px)`;
    });
    const end = () => {
      if (startY === null) return;
      startY = null;
      if (delta > 80) closeSheet();
      else { sheet.style.transition = "transform 200ms ease"; sheet.style.transform = ""; setTimeout(() => { sheet.style.transition = ""; }, 220); }
    };
    sheet.addEventListener("pointerup", end);
    sheet.addEventListener("pointercancel", end);
  }
  function toast(text) {
    root.querySelector(".m-toast")?.remove();
    const element = document.createElement("div");
    element.className = "m-toast"; element.setAttribute("role", "status"); element.textContent = text;
    root.append(element);
    setTimeout(() => element.remove(), 2700);
  }
  const buzz = () => { try { navigator.userActivation?.hasBeenActive && navigator.vibrate?.(12); } catch { /* fără vibrație */ } };

  /* ---------- acțiuni ---------- */
  function setTab(tab, sub = "", more = "") {
    if (showingAlerts() && (tab !== "account" || sub !== "alerts")) alertsOrigin = null;
    if (own.tab === "home" && tab !== "home") {
      const deck = root.querySelector("#h-deck");
      ui.homeScroll = Math.max(0, $top.getBoundingClientRect().bottom - deck.getBoundingClientRect().top);
    }
    if (tab === "home" && own.tab !== "home") { ui.introDone = true; ui.toDeck = true; }
    const changed = own.tab !== tab || ui.sub !== sub || ui.more !== more;
    ui.sub = sub;
    ui.more = more;
    own.tab = tab;
    if (changed) saveOwn();
    window.scrollTo(0, 0);
    render(changed);
  }

  function openDashboard() {
    Object.assign(ui, { homePane: 0, homeScroll: 0, introDone: true, toDeck: true });
    setTab("home");
  }

  function openNotifications() {
    if (showingAlerts()) return;
    closeSheet();
    if (pageDialog?.open) pageDialog.close();
    alertsOrigin = { tab: own.tab, sub: ui.sub, more: ui.more, scroll: window.scrollY };
    setTab("account", "alerts");
  }

  function leaveNotifications() {
    const from = alertsOrigin;
    setTab(from?.tab || "home", from?.sub, from?.more);
    if (from && from.tab !== "home") window.scrollTo(0, from.scroll);
  }

  function showHomePane(index) {
    slideHome?.(index);
  }

  /* Paginile site-ului cer o pagină după numele ei de pe site (switchPage, data-nav). */
  function goPage(page) {
    closeSheet();
    if (page === "home") return openDashboard();
    if (page === "map") return setTab("map");
    if (page === "program" || page === "shop" || page === "memories") return setTab(page);
    if (page === "ticket") return setTab("account", "ticket");
    if (page === "account") {
      if (!window.vsAuth?.user && window.vsNeedAccount) return window.vsNeedAccount("Contul meu: biletele, comenzile și ratele, brățara cashless și notificările tale. Intră în cont sau fă-ți unul nou.", () => setTab("account"));
      return setTab("account");
    }
    if (page === "artists" || page === "guide") return setTab("more", "", page);
    setTab("map");
  }
  /* Cu un drum pe hartă, ecranul sare direct la machetă (peste titlul de sus). */
  const showMap = () => { root.querySelector(".m-map-wrap")?.scrollIntoView({block:"center"}); };
  const goToSpot = id => { closeSheet(); if (pointOf(id)) { ui.target = id; ui.targetKind = "route"; ui.selected = ""; } setTab("map"); showMap(); };
  function acceptPlan(key) {
    const change = latestChanges().find(item => item.key === key);
    const plan = planFor(change);
    if (!plan) return;
    const list = new Set(shared.saved);
    if (plan.cancelled) list.delete(plan.source); else list.add(plan.source);
    list.add(plan.show.id);
    shared.saved = [...list];
    if (!shared.accepted.includes(key)) shared.accepted.push(key);
    if (!shared.read.includes(key)) shared.read.push(key);
    shared.route = {...plan.route, departure:plan.departure, arrival:plan.arrival, source:plan.source, alternative:plan.show.id};
    if (!plan.cancelled) own.here = plan.show.stage;
    saveShared(); saveOwn();
    buzz();
    toast("Programul tău a fost actualizat.");
    syncReminders();
    render();
  }
  root.addEventListener("click", async event => {
    const target = event.target.closest("[data-tab],[data-act],[data-spot],[data-filter],[data-mapfilter],[data-view],[data-sostype]");
    if (!target || target.disabled) return;
    const {act} = target.dataset;
    if (act?.startsWith("mem-")) { memories?.click(act, target); return; }
    if (act?.startsWith("sq-")) { squad?.click(act, target); return; }
    if (act?.startsWith("q-")) { queues?.click(act, target); return; }
    if (act?.startsWith("wx-")) { weather?.click(act, target); return; }
    if (act?.startsWith("k-")) { kit?.click(act, target); return; }
    if (target.dataset.tab && !act) { closeSheet(); if (pageDialog?.open) pageDialog.close(); return setTab(target.dataset.tab); }
    if (act === "sub") { closeSheet(); return setTab(target.dataset.tab, target.dataset.sub || ""); }
    if (act === "back") return showingAlerts() ? leaveNotifications() : setTab(own.tab === "more" ? "home" : own.tab);
    if (act === "account-login") {
      if (target.closest('[data-pane="account"]')) return window.vsNeedAccount?.("Intră în cont sau fă-ți unul nou.", renderHomeAccount);
      return goPage("account");
    }
    if (target.dataset.filter) { ui.filter = target.dataset.filter; return render(); }
    if (target.dataset.mapfilter) { ui.mapFilter = target.dataset.mapfilter; return render(); }
    if (target.dataset.view) { ui.view = target.dataset.view; return render(); }
    if (target.dataset.sostype) {
      ui.sosType = target.dataset.sostype;
      target.parentElement.querySelectorAll("[data-sostype]").forEach(button => button.setAttribute("aria-pressed", String(button === target)));
      return;
    }
    if (target.dataset.spot && !act) { ui.selected = target.dataset.spot; render(); return spotSheet(target.dataset.spot); }
    switch (act) {
      case "home-to-map": return root.querySelector("#h-mapstage")?.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "start" });
      case "home-to-deck": return root.querySelector("#h-deck")?.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "start" });
      case "go-home": return showingAlerts() ? leaveNotifications() : setTab("home");
      case "open-notifications": return openNotifications();
      case "home-dashboard": return openDashboard();
      case "home-pane": return showHomePane(Number(target.dataset.id));
      case "home-app": {
        const [kind, a, b] = String(target.dataset.go || "").split(":");
        if (kind === "tab") return setTab(a);
        if (kind === "sub") return setTab(a, b || "");
        if (kind === "pane") return showHomePane(Number(a));
        if (kind === "more") return a === "surprise" ? openInvite() : setTab("more", "", a);
        if (kind === "sos") return openSos();
        if (kind === "wrapped") return memories?.click("mem-wrapped", target);
        if (kind === "link") { location.href = a; return; }
        return;
      }
      case "close": return closeSheet();
      case "route-start": return window.vsRouteTracker?.start(M.festival,routeOwner());
      case "route-stop": return window.vsRouteTracker?.stop();
      case "route-clear": if(confirm("Ștergi statisticile GPS și de mișcare salvate pe acest dispozitiv?"))window.vsRouteTracker?.clear(M.festival,routeOwner());return;
      case "fest":
        return openSheet(`
          ${sheetHead("Alege festivalul", "Festival")}
          <div class="m-fest-list">${FESTIVALS.map((item, index) => `
            <button type="button" class="m-fest-option" data-act="pick-fest" data-fest="${item.id}" aria-current="${item.id === FEST.id}" style="--i:${index}">
              <img src="${item.image}" alt="" loading="lazy"><span><b>${esc(item.name)}</b><small>${esc(item.where)}</small></span><i aria-hidden="true">${item.id === FEST.id ? "✓" : "→"}</i>
            </button>`).join("")}</div>`);
      case "pick-fest":
        if (target.dataset.fest === FEST.id) return closeSheet();
        try { localStorage.setItem("vibesync-festival", target.dataset.fest); } catch {}
        return location.reload();
      case "open-stage":
        setTab("map");
        return spotSheet(target.dataset.stage);
      case "sos": return openSos();
      case "invite": return openInvite();
      case "accept": return acceptPlan(target.dataset.key);
      case "dismiss": own.dismissed.push(target.dataset.key); saveOwn(); return render();
      case "rm-lead": own.lead = Number(target.dataset.id) || 0; saveOwn(); syncReminders(); return render();
      case "rm-mute": {
        const id = target.dataset.id;
        own.muted = own.muted.includes(id) ? own.muted.filter(item => item !== id) : [...own.muted, id];
        saveOwn(); syncReminders(); return render();
      }
      case "rm-go": ui.target = target.dataset.spot; ui.targetKind = "route"; return setTab("map");
      case "rm-notify":
        if (!window.vsNotifyAsk?.open(() => render())) toast("Telefonul ăsta nu poate primi notificări din VibeSync.");
        return;
      case "rm-test": {
        const next = reminders().find(item => !item.muted) || {};
        try {
          await vsApi("/api/reminders/test", {method:"POST", body:JSON.stringify({name:next.name, stage:next.stage, stageName:next.stage ? spotName(next.stage) : "", start:next.start, walk:next.walk})});
          toast("Reminderul de probă vine peste un minut.");
        } catch { toast("Reminderul de probă nu a pornit."); }
        return;
      }
      case "show-route":
        ui.target = shared.route.to; ui.targetKind = "route"; own.here = shared.route.from; saveOwn();
        return setTab("map");
      case "zoom-in": ui.zoom = Math.min(2.2, +(ui.zoom + .4).toFixed(1)); return render();
      case "zoom-out": ui.zoom = Math.max(1, +(ui.zoom - .4).toFixed(1)); return render();
      case "go": ui.target = target.dataset.spot; ui.targetKind = "route"; $layer.innerHTML = ""; ui.selected = ""; return render();
      case "here":
        own.here = target.dataset.spot; saveOwn(); ui.target = ""; $layer.innerHTML = ""; ui.selected = "";
        window.vsWrappedLog?.add(own.here);   /* drumul tău pentru Wrapped, doar pe telefon */
        squad?.onHere(own.here);
        kit?.onHere(own.here);
        syncReminders();
        toast(`Locul tău: ${spotName(own.here)}`); return render();
      case "save": {
        const id = target.dataset.id;
        const list = new Set(shared.saved);
        if (list.has(id)) list.delete(id); else { list.add(id); buzz(); }
        shared.saved = [...list]; saveShared();
        syncReminders();
        render();
        if (id === "surprise" && $layer.querySelector(".m-sheet")) openInvite();
        root.querySelector(`[data-act="save"][data-id="${id}"]`)?.classList.add("is-pop");
        return;
      }
      case "upgrade": {
        const tier = tickets[target.dataset.tier] ? target.dataset.tier : "gold";
        return openSheet(`
          ${sheetHead("Upgrade la " + esc(tickets[tier].name), "Bilet")}
          <p class="m-meta">${esc(zones[tier].description)}</p>
          <div class="m-row"><span>Diferența de preț</span><span class="m-time">+${tickets[tier].price - tickets[shared.ticket].price} lei</span></div>
          <p class="m-meta m-muted">Plătești diferența pe pagina securizată Stripe (sandbox, card de test), apoi revii aici.</p>
          <button type="button" class="m-btn is-gold" data-act="confirm-upgrade" data-tier="${tier}">Plătește cu Stripe</button>`);
      }
      case "ticket-login":
        return window.vsNeedAccount?.("Biletul tău, cu codul de intrare, apare aici după ce intri în cont.", () => render());
      case "confirm-upgrade": {
        const tier = tickets[target.dataset.tier] ? target.dataset.tier : "gold";
        const mine = myTicket();
        if (!mine) { closeSheet(); return toast("Întâi ai nevoie de un bilet, de pe site."); }
        target.disabled = true; target.textContent = "Te ducem la Stripe…";
        window.vsPay.start({kind: "upgrade", ticket: mine.id, to: tier}).catch(error => {
          target.disabled = false; target.textContent = "Încearcă din nou"; toast(error.message || "Nu am putut porni plata.");
        });
        return;
      }
      case "sos-now":
        if (ui.sending) return;
        return sendSos("aid", ui.sosSpot || own.here);
      case "forecast": forecastEnabled = !forecastEnabled; return render();
      case "sos-send": {
        if (ui.sending) return;
        const spot = root.querySelector("#m-sos-spot")?.value || own.here;
        ui.sosSpot = spot;
        return sendSos(ui.sosType, spot);
      }
      case "sos-retry": return attemptSos(true);
      case "sos-gps": return locateSosGps();
      case "sos-map":
        $layer.innerHTML = ""; ui.target = own.sos.aid; ui.targetKind = "sos"; return setTab("map");
      case "sos-cancel":
        return cancelSos().then(ok => { if (ok) { clearSosLocal(); toast("Solicitarea a fost anulată."); } });
      case "sos-stop":
        if (ui.sending || !own.sos || !confirm("Oprești retransmiterea? Dacă o încercare anterioară a ajuns la server, solicitarea poate să rămână activă.")) return;
        return vsOffline.remove(own.sos.requestId).then(() => { clearSosLocal(); toast("Retransmiterea a fost oprită; primirea anterioară nu este exclusă."); });
      case "sos-clear":
        clearSosLocal(); toast("Solicitarea a fost închisă."); return;
    }
  });
  function clearSosLocal() {
    clearInterval(sosTimer);
    own.sos = null; ui.sosSpot = ""; if (ui.targetKind === "sos") { ui.target = ""; ui.targetKind = ""; }
    saveOwn(); closeSheet(); render();
  }
  root.addEventListener("change", event => {
    if (event.target.id !== "m-sos-spot") return;
    ui.sosSpot = event.target.value;
    const label = root.querySelector(".m-sos-big span");
    if (label) label.textContent = `Trimite prim ajutor la ${spotName(ui.sosSpot)}`;
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeSheet(); });
  /* Când organizatorul publică o modificare în alt tab, telefonul o primește imediat. */
  window.addEventListener("storage", event => {
    if (event.key === SHARED || event.key === null) { shared = loadShared(); if (typeof announceChanges === "function") announceChanges(); render(); }
  });

  /* Amintiri (mobile-memories.js): feed-ul, contul și Momentul VibeSync, pentru festivalul ales. switchFestival schimbă
     festivalul (ca alegerea din header) și poate redeschide pagina direct la cameră ("#moment"). */
  const memories = typeof window.vsPhoneMemories === "function" ? window.vsPhoneMemories({
    root, esc, ico, openSheet, closeSheet, sheetHead, toast, render, renderTabs,
    isTab: tab => own.tab === tab || (tab === "memories" && own.tab === "home"), stages, spotName, here: () => own.here, festival: FEST.id,
    switchFestival: (id, hash = "") => {
      let saved = "";
      try { localStorage.setItem("vibesync-festival", id); saved = localStorage.getItem("vibesync-festival"); } catch {}
      if (saved !== id) return toast("Browserul nu ține minte festivalul ales. Alege-l din header.");   /* fără buclă de reîncărcări */
      history.replaceState(null, "", location.pathname + location.search + hash);
      location.reload();
    },
    /* Sus, la începutul paginii Amintiri: pe Acasă înseamnă începutul meniului, nu harta de deasupra lui. */
    toTop: () => {
      const deck = own.tab === "home" ? root.querySelector("#h-deck") : null;
      window.scrollTo({ top: deck ? window.scrollY + deck.getBoundingClientRect().top - $top.getBoundingClientRect().bottom : 0, behavior: "instant" });
    },
    goTo: tab => { closeSheet(); if (own.tab !== tab) setTab(tab); else render(); },
    /* Butonul cu prietenii din stânga antetului Amintirilor (ca în designul din Figma) duce la Gașca mea. */
    openSquad: () => { closeSheet(); setTab("account", "gasca"); },
  }) : null;

  /* Cozi acum din Acasă și filtrul „Cozi” de pe hartă. */
  queues = typeof window.vsPhoneQueues === "function" && typeof vsQueues !== "undefined" ? window.vsPhoneQueues({
    esc, ico, openSheet, closeSheet, sheetHead, toast, render, spots: SPOTS, spotName, here: () => own.here, festival: FEST.id,
    demand: () => shared.demand,
    goToSpot,
    showing: () => !$layer.querySelector(".m-sheet") && ((own.tab === "more" && ui.more === "cozi") || (own.tab === "map" && ui.mapFilter === "queue")),
  }) : null;

  /* Vremea din Acasă și banda de alertă din celelalte ecrane. */
  weather = typeof window.vsPhoneWeather === "function" && typeof vsWeather !== "undefined" ? window.vsPhoneWeather({
    esc, ico, openSheet, closeSheet, sheetHead, toast, spotName,
    goToSpot,
    refresh: () => {
      const home = root.querySelector("[data-home-weather]");
      if (home) {
        const previous = weatherMarkup;
        const markup = homeWeather();
        if (previous !== markup) {
          const expanded = home.querySelector(".wx-details")?.open;
          home.innerHTML = markup;
          if (expanded && home.querySelector(".wx-details")) home.querySelector(".wx-details").open = true;
        }
        renderTabs();
      } else {
        const typing = document.activeElement?.matches?.("input, textarea, select");
        if (!typing && !$layer.querySelector(".m-sheet")) render(); else renderTabs();
      }
    },
  }) : null;

  /* Gașca mea (backend/gasca/gasca.js): prietenii pe hartă, alerta „m-am pierdut”, invitațiile prin cod QR. */
  squad = typeof window.vsPhoneSquad === "function" ? window.vsPhoneSquad({
    root, esc, ico, openSheet, closeSheet, sheetHead, toast, render, renderTabs, spots: SPOTS, spotName, here: () => own.here,
    goToSpot,
    openSquad: () => { closeSheet(); setTab("account", "gasca"); },
  }) : null;

  /* Trusa de festival (backend/trusa): busola spre cort, modul 3%, rețeaua fără semnal, nota comună și restul. */
  kit = typeof window.vsPhoneKit === "function" ? window.vsPhoneKit({
    root, esc, ico, toast, render, spots: SPOTS, spotName, here: () => own.here, festival: M.festival, shows, goToSpot,
    savedIds: () => [...shared.saved], ticket: myTicket, openSos, sendSos: type => { sendSos(type, own.here); openSos(); },
    openSquad: () => setTab("account", "gasca"),
    back: () => {
      if ($layer.firstChild) { closeSheet(); return true; }
      if (pageDialog?.open) { pageDialog.close(); return true; }
      if (showingAlerts()) { leaveNotifications(); return true; }
      if (ui.sub) { setTab(own.tab); return true; }
      if (own.tab !== "home") { setTab("home"); return true; }
      if (ui.homePane !== 0) { showHomePane(0); return true; }
      return false;
    },
    showKit: () => setTab("more", "", "trusa"),
    nearestWater: () => queues?.nearest("water") || null,
    heat: () => weather?.heat() ?? null,
    showing: () => own.tab === "more" && ui.more === "trusa" && !$layer.firstChild,
    /* Un telefon din apropiere a dus cererea la server; cererea noastră rămâne și ea în coadă, cu același număr. */
    sosRelayed: id => { if (own.sos?.requestId !== id || own.sos.id) return; own.sos.relayed = true; saveOwn(); updateSosView(); nextSosAttempt = 0; attemptSos(); },
  }) : null;

  /* Trimiterea SOS-ului: butonul se ține apăsat 2 secunde (cu degetul, mouse-ul sau Enter/Space), ca să nu plece
     alerte din buzunar. Ridicat mai devreme, nu se trimite nimic. */
  let hold = null;
  function holdStart(button) {
    if (hold || button.disabled || ui.sending) return;
    const hint = button.querySelector(".m-hold-hint"), base = hint?.textContent || "";
    const started = Date.now();
    button.classList.add("is-holding");
    const tick = setInterval(() => {
      const left = Math.max(0, 2 - (Date.now() - started) / 1000);
      if (hint) hint.textContent = left > 0 ? `Mai ține ${left.toFixed(1).replace(".", ",")} s…` : "Se trimite…";
    }, 100);
    const done = setTimeout(() => {
      holdStop(false);
      const discreet = Boolean(root.querySelector("#m-sos-discreet")?.checked);
      ui.sosDiscreet = discreet;
      if (button.dataset.hold === "pick") {
        const spot = root.querySelector("#m-sos-spot")?.value || own.here;
        ui.sosSpot = spot;
        return sendSos(ui.sosType, spot, discreet);
      }
      return sendSos("aid", ui.sosSpot || own.here, discreet);
    }, 2000);
    hold = { button, hint, base, tick, done };
  }
  function holdStop(cancelled = true) {
    if (!hold) return;
    clearInterval(hold.tick); clearTimeout(hold.done);
    hold.button.classList.remove("is-holding");
    if (cancelled && hold.hint) hold.hint.textContent = hold.base;
    hold = null;
  }
  root.addEventListener("pointerdown", event => {
    const b = event.target.closest("[data-hold]");
    if (!b) return;
    event.preventDefault();
    try { b.setPointerCapture(event.pointerId); } catch {}     /* degetul poate aluneca pe text: butonul rămâne apăsat */
    holdStart(b);
  });
  for (const type of ["pointerup", "pointercancel"]) root.addEventListener(type, () => holdStop(), true);
  /* Doar ieșirea de pe buton oprește trimiterea, nu trecerea de pe textul lui pe margine. */
  root.addEventListener("pointerleave", event => { if (hold && event.target === hold.button) holdStop(); }, true);
  root.addEventListener("keydown", event => { const b = event.target.closest?.("[data-hold]"); if (b && (event.key === "Enter" || event.key === " ") && !event.repeat) { event.preventDefault(); holdStart(b); } });
  root.addEventListener("keyup", event => { if (event.key === "Enter" || event.key === " ") holdStop(); });
  root.addEventListener("contextmenu", event => { if (event.target.closest("[data-hold]")) event.preventDefault(); });
  root.addEventListener("change", event => { if (event.target.id === "m-sos-discreet") ui.sosDiscreet = event.target.checked; });

  root.addEventListener("toggle", event => {
    if (event.target.matches?.(".h-other-tools") && event.target.isConnected) ui.toolsOpen = event.target.open;
  }, true);
  window.vsAuth?.onChange?.(() => {
    if (own.tab === "home") renderHomeAccount();
    else if (own.tab === "account" || own.tab === "shop") render();
  });
  /* Zona ta vine din biletele plătite (contul de pe server). */
  window.addEventListener("vs-account", () => {
    const mine = myTicket();
    if (mine && shared.ticket !== mine.zone) { shared.ticket = mine.zone; ui.view = mine.zone; saveShared(); }
    if (own.tab === "account" || own.tab === "shop" || mine) render();
  });
  /* Întoarcerea de pe pagina Stripe (bilete, upgrade, încărcarea brățării) o face bilete/plata.js, ca pe site: deschide
     pagina potrivită prin switchPage (aici goPage) și arată rezultatul în fereastra de dialog. */

  /* Ce cer paginile site-ului de la telefon (telefon/pagini-telefon.js). */
  window.vsPhoneApp = {
    go: goPage, goToSpot, renderTabs, toast, openSos, openInvite,
    refresh: () => render(),
    showRoute: () => {
      shared = loadShared();
      if (!shared.route?.to) return setTab("map");
      ui.target = shared.route.to; ui.targetKind = "route"; own.here = shared.route.from || own.here; saveOwn();
      if (pageDialog?.open) pageDialog.close();
      setTab("map");
      showMap();
    },
    syncShared: () => { shared = loadShared(); syncReminders(); renderTabs(); },
    posts: () => memories?.posts() || [],
  };
  render();
  /* Scurtăturile de pe iconița aplicației (manifest.webmanifest): mobile.html#sos și mobile.html#bilet. */
  /* Tapul pe alerta gășcii (push de la backend/functions/src/gasca.js): mobile.html#harta=<loc> deschide harta cu drumul
     până la locul prietenului. Vine și cu aplicația deja deschisă (hashchange, prin firebase-messaging-sw.js). */
  function fromMapLink() {
    const match = /^#harta=([\w-]{1,20})$/.exec(location.hash);
    if (!match) return false;
    history.replaceState(null, "", location.pathname + location.search);
    closeSheet();
    if (pointOf(match[1])) { ui.target = match[1]; ui.targetKind = "route"; $layer.innerHTML = ""; }
    setTab("map");
    if (ui.target) showMap();
    return true;
  }
  window.addEventListener("hashchange", () => {
    /* Tap pe notificarea SOS (vsPush.notify, link mobile.html#sos) cu aplicația deschisă: se deschide SOS-ul. */
    if (location.hash === "#sos") { history.replaceState(null, "", location.pathname + location.search); return openSos(); }
    if (!kit?.hash()) fromMapLink();
  });
  if (location.hash === "#sos") { history.replaceState(null, "", location.pathname + location.search); openSos(); }
  else if (location.hash === "#bilet") { history.replaceState(null, "", location.pathname + location.search); setTab("account", "ticket"); }
  else if (!kit?.hash()) fromMapLink();
  watchSos();
  /* Ora reală: ceasurile se schimbă pe loc în fiecare minut, iar pagina se redesenează când un concert începe sau se termină
     (și la 5 minute, pentru „începe în …”). Nu cât scrii, faci o poză sau ai o fereastră deschisă: atunci așteaptă minutul următor. */
  const programNow = () => shows().map(show => show.id + ":" + show.status).join() + "|" + Math.floor(now / 5);
  let drawnProgram = programNow();
  window.addEventListener("vs-clock", () => {
    clock = M.clock; now = minutes(clock);
    root.querySelectorAll("[data-clock]").forEach(element => { element.textContent = clock; });
    if (programNow() === drawnProgram) return;
    const busy = document.activeElement?.matches?.("input, textarea, select") || root.querySelector(".m-sheet, .mx-cam, .mx-viewer, dialog[open]");
    if (busy || document.hidden) return;
    drawnProgram = programNow();
    render();
  });
  refreshCrowd(); setInterval(refreshCrowd, 20000);
  vsOffline.latest(M.festival).then(record => {
    if (!own.sos && record) { own.sos = record; saveOwn(); updateSosView(); }
    if (own.sos && !own.sos.id) attemptSos();
  });
  /* Ține minte modificările de program de acum, ca notificarea să vină doar pentru cele noi (program/schimbari.js). */
  if (typeof announceChanges === "function") announceChanges();
  window.vsAuth?.ready.then(loadSurprise).then(syncReminders);
  window.vsAuth?.onChange(syncReminders);
})();
