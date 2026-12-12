"use strict";

/* Pagina Organizator (frontend/organizator.html), simplă, pe secțiuni:
     Acum         ce cere atenție: SOS deschise, mesaje de la staff, cea mai plină zonă, alerta activă
     Program      seara de azi ca tabel: ora, artistul, scena, anulat; se salvează live (program/<festival>)
     Artiști      celelalte zile, ca tabel pe zile (program/<festival>.week)
     Alerte       vreme rea, poartă închisă, copil pierdut… către toți participanții (weatherAlerts, cu push)
     Echipa       staff-ul de pe teren: codul echipei, cine e pe teren, mesajele lor către bază și mesajele bazei
     Aglomerație  ocuparea zonelor din surse reale (camere cu numărare AI, staff, manual) și de unde vin datele
     Implicare    pe scurt: cât se implică publicul și ce ai făcut tu azi
   Datele: Firebase (api.js și Firestore direct). Doar un cont cu rolul „organizer”, conectat la Firebase, vede pagina. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const ico = (name, size = 16) => typeof icon === "function" ? icon(name, size) : "";
  const M = festivalModel;
  const lib = vsApi.lib;
  const FEST_NAME = M.festival === "nibiru" ? "NIBIRU" : "Beach, Please!";
  const STAGE_COLORS = { main:"#b6ff3b", orbit:"#8adcff", neon:"#c98bff", deck:"#ffb86b", arena:"#ff8fb8", chevron:"#66dfcf" };
  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  const SECTIONS = [["now","Acum","bell"],["program","Program","calendar"],["artists","Artiști","music"],["alerts","Alerte","alert"],
    ["team","Echipa","users"],["crowd","Aglomerație","layers"],["impact","Implicare","trend"]];
  const REPORT_KINDS = { medical:["🩺","Medical"], security:["🛡️","Siguranță"], crowd:["👥","Aglomerație"], lost:["🧒","Copil / om pierdut"], tech:["🔧","Tehnic"], other:["💬","Altceva"] };
  const REPORT_STATUS = { new:["Nou","is-red"], seen:["Văzut","is-blue"], sent:["Echipă trimisă","is-gold"], done:["Rezolvat","is-ok"] };
  const SOURCE_NAMES = { camera:"Cameră AI", staff:"Staff pe teren", organizer:"Pus de mână", sensor:"Senzor", estimare:"Estimare (fără date)" };

  const ui = { tab: (location.hash.slice(1) || "now"), artistDay: "", saving: false, alertDraft: null, camZone: "general" };
  if (!SECTIONS.some(([id]) => id === ui.tab)) ui.tab = "now";
  const data = { sos: [], reports: [], members: [], broadcasts: [], code: "", occupancy: {}, weather: null, posts: [], flags: [], loaded: {} };

  /* ---------- jurnalul organizatorului (Implicare → ce ai făcut azi) ---------- */
  const LOG = "vibesync-org-log";
  const readLog = () => { try { return JSON.parse(localStorage.getItem(LOG)) || []; } catch { return []; } };
  function logAction(text) {
    const list = [{ at: Date.now(), text }, ...readLog()].slice(0, 80);
    try { localStorage.setItem(LOG, JSON.stringify(list)); } catch {}
  }
  const clock = at => new Date(at).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
  const ago = at => {
    const minutes = Math.round((Date.now() - at) / 60000);
    return minutes < 1 ? "acum" : minutes < 60 ? `acum ${minutes} min` : `la ${clock(at)}`;
  };
  const ms = value => value?.toMillis ? value.toMillis() : typeof value === "number" ? value : Date.parse(value || "") || 0;

  function toast(text) {
    const el = $("toast");
    el.textContent = text; el.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { el.hidden = true; }, 3200);
  }

  /* ============================ poarta: doar organizatorul ============================ */
  let started = false;
  function gate(user) {
    const ok = user?.role === "organizer" && user.connected !== false;
    $("gate").hidden = ok;
    $("who").textContent = user ? user.name : "";
    if (ok) { if (!started) { started = true; boot(); } return; }
    const form = $("gate-form");
    form.hidden = false;
    $("gate-text").textContent = user?.role === "organizer" && user.connected === false
      ? "Contul de organizator nu e conectat la Firebase, așa că nimic nu s-ar salva. Intră din nou mai jos."
      : user ? `Contul ${user.email || user.name} nu are drept de organizator.` : "Intră cu contul de organizator primit de la echipă.";
  }
  $("gate-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.target, error = form.querySelector(".gate-error"), button = form.querySelector("button");
    error.hidden = true; button.disabled = true; button.textContent = "Se verifică…";
    try {
      if (vsAuth.user) await vsAuth.signOut();
      await vsAuth.signInOrganizer(form.elements.login.value, form.elements.password.value, { remember: true });
      try { localStorage.setItem("vibesync-role", "organizer"); } catch {}
    } catch (problem) {
      error.textContent = problem.message || "Nu a mers. Încearcă din nou."; error.hidden = false;
    }
    button.disabled = false; button.textContent = "Intră";
  });
  /* Schimbă parola: o scrie doar organizatorul, direct în Firebase (auth.js → changePassword). */
  $("open-password").addEventListener("click", () => openPassword());
  function openPassword() { const form = $("password-form"); form.reset(); form.querySelector(".gate-error").hidden = true; $("password-dialog").showModal(); }
  $("password-dialog").addEventListener("click", event => { if (event.target.closest("[data-pw=close]")) $("password-dialog").close(); });
  $("password-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.target, error = form.querySelector(".gate-error"), button = form.querySelector("[type=submit]");
    const { current, next, again } = Object.fromEntries(new FormData(form));
    error.hidden = true; button.disabled = true;
    try {
      if (next !== again) throw new Error("Cele două parole noi nu sunt la fel.");
      await vsAuth.changePassword(current, next);
      $("password-dialog").close();
      toast("Parola e schimbată."); render();
    } catch (problem) { error.textContent = problem.message; error.hidden = false; }
    button.disabled = false;
  });
  $("sign-out").addEventListener("click", async () => {
    await vsAuth.signOut().catch(() => {});
    try { localStorage.removeItem("vibesync-role"); } catch {}
    location.href = "index.html";
  });

  /* ============================ datele live ============================ */
  async function store() { await lib.start(); return lib.fb.store; }
  function listen(name, build, apply) {
    store().then(({ onSnapshot }) => onSnapshot(build(), snap => { apply(snap); data.loaded[name] = true; refresh(name); },
      error => { console.warn("Firestore", name, error.message); data.loaded[name] = "error"; refresh(name); })).catch(() => {});
  }
  function boot() {
    $("fest").textContent = FEST_NAME;
    store().then(fs => {
      const db = lib.fb.db;
      listen("reports", () => fs.query(fs.collection(db, "staffReports"), fs.orderBy("at", "desc"), fs.limit(60)),
        snap => { const before = new Set(data.reports.map(item => item.id)); data.reports = snap.docs.map(item => ({ id: item.id, ...item.data({ serverTimestamps: "estimate" }) }));
          const fresh = data.reports.filter(item => item.status === "new" && !before.has(item.id));
          if (data.loaded.reports && fresh.length) {
            const first = fresh[0];
            toast(`Staff: ${REPORT_KINDS[first.kind]?.[1] || "Mesaj"} · ${zoneName(first.zone)}`);
            window.vsPush?.notify({ title: "Mesaj de la staff · " + (REPORT_KINDS[first.kind]?.[1] || ""), body: `${first.name} · ${zoneName(first.zone)}: ${first.text}`, tag: "staff-" + first.id, link: "/frontend/organizator.html#team" });
          } });
      listen("members", () => fs.collection(db, "staff"), snap => { data.members = snap.docs.map(item => ({ id: item.id, ...item.data() })); });
      listen("broadcasts", () => fs.query(fs.collection(db, "staffBroadcasts"), fs.orderBy("at", "desc"), fs.limit(10)),
        snap => { data.broadcasts = snap.docs.map(item => ({ id: item.id, ...item.data({ serverTimestamps: "estimate" }) })); });
      listen("code", () => fs.doc(db, "staffCodes", "current"), snap => { data.code = snap.exists() ? snap.data().code : ""; });
      listen("moderation", () => fs.doc(db, "status", "moderation"), snap => { data.moderation = snap.exists() ? snap.data() : null; });
      listen("flags", () => fs.collection(db, "memoryReports"), snap => { data.flags = snap.docs.map(item => ({ id: item.id, ...item.data() })); });
    }).catch(error => console.warn("Organizator: fără Firebase", error.message));
    loadOccupancy(); loadSos(); loadWeather(); loadPosts();
    setInterval(loadSos, 5000);
    setInterval(loadOccupancy, 15000);
    addEventListener("vs-live", event => { if (event.detail?.name === "occupancy") loadOccupancy(); if (event.detail?.name === "weatherAlerts") loadWeather(); });
    addEventListener("vs-program", () => { if (!dirty()) { resetDrafts(); if (["program","artists","now"].includes(ui.tab)) render(); } });
    vsProgramLive.ready.then(() => { resetDrafts(); render(); });
    render();
  }
  async function getJson(path) {
    try { const response = await vsApi(path, { cache: "no-store" }); return response.ok ? await response.json() : null; } catch { return null; }
  }
  async function loadSos() {
    const list = await getJson("/api/sos");
    $("live").classList.toggle("is-off", !list);
    if (list) { data.sos = list; data.loaded.sos = true; refresh("sos"); }
  }
  async function loadOccupancy() { const value = await getJson("/api/occupancy"); if (value) { data.occupancy = value; data.loaded.occupancy = true; refresh("occupancy"); } }
  async function loadWeather() { const value = await getJson("/api/weather"); if (value) { data.weather = value; data.loaded.weather = true; refresh("weather"); } }
  async function loadPosts() { const value = await getJson("/api/memories"); data.posts = value || []; data.loaded.posts = true; refresh("posts"); }

  /* Redesenează doar dacă secțiunea deschisă folosește datele venite și omul nu scrie chiar acum. */
  const USES = { now:["sos","reports","occupancy","weather"], team:["reports","members","broadcasts","code"], crowd:["occupancy"], alerts:["weather"], impact:["posts","reports","flags","moderation"] };
  function refresh(name) {
    renderTabs();
    if (dataOnly()) { if (!document.activeElement?.matches?.("input, textarea, select")) render(); return; }
    if (!(USES[ui.tab] || []).includes(name)) return;
    const typing = document.activeElement?.matches?.("input, textarea, select");
    if (typing) return;
    /* La Aglomerație, camera rămâne pornită: se schimbă doar tabelul zonelor. */
    if (ui.tab === "crowd" && $("zones-card")) { $("zones-card").outerHTML = zonesCard(); return; }
    render();
  }

  const zoneName = id => M.zones[id]?.name || M.stages[id]?.name || (id ? id : "Fără zonă");
  const openSos = () => data.sos.filter(item => item.status === "nou" || item.status === "echipa-trimisa");
  const newReports = () => data.reports.filter(item => item.status === "new");

  /* ============================ schelet ============================ */
  function renderTabs() {
    const counts = { team: newReports().length, now: openSos().filter(item => item.status === "nou").length };
    $("tabs").innerHTML = SECTIONS.map(([id, label, symbol]) => `<a class="tab" href="#${id}" data-tab="${id}" ${ui.tab === id ? 'aria-current="page"' : ""}>${ico(symbol, 15)}${label}${counts[id] ? `<span class="count">${counts[id]}</span>` : ""}</a>`).join("")
      + `<a class="tab is-sos" href="sos-live.html">${ico("alert", 15)}Harta SOS live</a>`;
  }
  /* Pe telefon, organizatorul vede doar datele (fără tabele de schimbat): ce cere atenție, zonele, mesajele staff-ului,
     alerta activă, programul serii și cât se implică publicul. Schimbările se fac de pe calculator. „Vreau să schimb ceva”
     deschide totuși secțiunile complete. */
  const phone = matchMedia("(max-width: 760px)");
  const dataOnly = () => phone.matches && !ui.full;
  phone.addEventListener("change", () => { if (started) render(); });
  function viewPhone() {
    const sos = openSos(), sosNew = sos.filter(item => item.status === "nou"), reports = newReports();
    const zones = Object.entries(M.zones).map(([id, zone]) => [id, zone, data.occupancy[id] || { crowd: zone.crowd, source: "estimare" }]).sort((a, b) => b[2].crowd - a[2].crowd);
    const alert = data.weather?.alert;
    const shows = M.showsWith({}).filter(show => show.id !== "surprise");
    const live = shows.filter(show => show.status === "live"), next = shows.filter(show => !show.cancelled && show.start > M.clock).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 4);
    const changed = shows.filter(show => ["moved", "late", "cancelled"].includes(show.status) || show.added);
    const today = new Date().toDateString(), posts = data.posts.filter(post => new Date(post.createdAt).toDateString() === today);
    const color = value => value > 85 ? "var(--red)" : value > 65 ? "var(--gold)" : "var(--accent)";
    return `<header class="head"><div><p class="kicker">${FEST_NAME} · ${M.clock} · doar date</p><h2>Festivalul, acum</h2></div></header>
      <section class="grid ph-tiles">
        <a class="tile ${sosNew.length ? "is-red" : "is-ok"}" href="sos-live.html"><small>SOS fără echipă</small><b>${data.loaded.sos ? sosNew.length : "…"}</b><span class="muted">${sos.length} deschise</span></a>
        <div class="tile ${reports.length ? "is-red" : "is-ok"}"><small>Mesaje noi de la staff</small><b>${reports.length}</b><span class="muted">${data.members.length} pe teren</span></div>
        <div class="tile ${zones[0][2].crowd > 85 ? "is-red" : zones[0][2].crowd > 65 ? "is-gold" : "is-ok"}"><small>Cea mai plină zonă</small><b>${zones[0][2].crowd}%</b><span class="muted">${esc(zones[0][1].name)}</span></div>
        <div class="tile"><small>Poze azi</small><b>${posts.length}</b><span class="muted">${new Set(posts.map(post => post.authorId)).size} oameni</span></div>
      </section>
      ${alert ? `<div class="active-alert" style="--c:${vsWeather.LEVELS[alert.level]?.color}"><span>${vsWeather.KINDS[alert.kind]?.emoji || "📣"}</span><div><b>${esc(alert.title)}</b><span class="muted">trimisă ${ago(ms(alert.sentAt))}</span></div></div>` : ""}
      ${reports.length ? `<section class="card is-red"><h3>De la staff</h3>${reports.slice(0, 4).map(item => `<p><b>${(REPORT_KINDS[item.kind] || REPORT_KINDS.other)[0]} ${esc(zoneName(item.zone))}</b> · ${esc(item.text || (REPORT_KINDS[item.kind] || REPORT_KINDS.other)[1])} <span class="muted">${item.at ? ago(ms(item.at)) : ""}</span></p>`).join("")}</section>` : ""}
      <section class="card"><h3>Zonele</h3>
        ${zones.map(([id, zone, value]) => `<div class="ph-zone"><span>${esc(zone.name)}</span><strong>${value.crowd}%</strong>
          <span class="bar"><i style="--p:${value.crowd}%;--c:${color(value.crowd)}"></i></span><small class="muted">${esc(SOURCE_NAMES[value.source] || value.source)}${value.updatedAt ? " · " + ago(ms(value.updatedAt)) : ""}</small></div>`).join("")}
      </section>
      <section class="card"><h3>Programul serii</h3>
        ${live.map(show => `<p><span class="pill is-red">Live</span> <b>${esc(show.name)}</b> · <span class="muted">${esc(M.stages[show.stage].name)}</span></p>`).join("")}
        ${next.map(show => `<p><b>${show.start}</b> · ${esc(show.name)} · <span class="muted">${esc(M.stages[show.stage].name)}</span></p>`).join("") || '<p class="muted">Nimic după ora asta.</p>'}
        ${changed.length ? `<p class="muted">Schimbat azi: ${changed.map(show => esc(show.name) + (show.status === "cancelled" ? " (anulat)" : " → " + show.start)).join(", ")}</p>` : ""}
      </section>
      ${staffForm()}
      <div class="row"><a class="btn is-red" href="sos-live.html">${ico("alert")}Harta SOS</a><button type="button" class="btn is-ghost" data-act="full">${ico("sliders")}Vreau să schimb ceva</button></div>
      <p class="muted">Pe telefon vezi doar datele, actualizate singure. Programul și alertele le schimbi de pe calculator.</p>`;
  }

  function render() {
    renderTabs();
    $("tabs").hidden = dataOnly();
    if (dataOnly()) { $("main").innerHTML = viewPhone(); return; }
    const view = { now: viewNow, program: viewProgram, artists: viewArtists, alerts: viewAlerts, team: viewTeam, crowd: viewCrowd, impact: viewImpact }[ui.tab];
    $("main").innerHTML = view();
    if (ui.tab === "crowd") window.vsCamera?.mount?.($("main"));
  }
  addEventListener("hashchange", () => {
    const id = location.hash.slice(1);
    if (SECTIONS.some(([key]) => key === id) && id !== ui.tab) {
      if (ui.tab === "crowd") window.vsCamera?.unmount?.();
      ui.tab = id; render(); window.scrollTo(0, 0);
    }
  });

  const head = (kicker, title, text, right = "") => `<header class="head"><div><p class="kicker">${kicker}</p><h2>${title}</h2>${text ? `<p>${text}</p>` : ""}</div>${right}</header>`;

  /* ============================ Acum ============================ */
  function viewNow() {
    const sos = openSos(), sosNew = sos.filter(item => item.status === "nou");
    const reports = newReports();
    const zones = Object.entries(data.occupancy).sort((a, b) => b[1].crowd - a[1].crowd);
    const busiest = zones[0];
    const real = zones.filter(([, zone]) => zone.source !== "estimare").length;
    const alert = data.weather?.alert;
    const next = M.showsWith({}).filter(show => !show.cancelled && show.start > M.clock).sort((a, b) => a.start.localeCompare(b.start))[0];
    return `${head(`${FEST_NAME} · ${M.dayName()} · ${M.clock}`, "Ce cere atenție acum", "Totul se actualizează singur. Apasă pe un card ca să rezolvi.")}
      <section class="grid">
        <a class="tile ${sosNew.length ? "is-red" : "is-ok"}" href="sos-live.html"><small>SOS fără echipă</small><b>${data.loaded.sos ? sosNew.length : "…"}</b><span class="muted">${sos.length} deschise în total · deschide harta SOS</span></a>
        <a class="tile ${reports.length ? "is-red" : "is-ok"}" href="#team"><small>Mesaje noi de la staff</small><b>${reports.length}</b><span class="muted">${data.members.length} oameni pe teren</span></a>
        <a class="tile ${busiest && busiest[1].crowd > 85 ? "is-red" : busiest && busiest[1].crowd > 70 ? "is-gold" : "is-ok"}" href="#crowd"><small>Cea mai plină zonă</small><b>${busiest ? busiest[1].crowd + "%" : "…"}</b><span class="muted">${busiest ? esc(zoneName(busiest[0])) + " · " + esc(SOURCE_NAMES[busiest[1].source] || busiest[1].source) : ""} · ${real}/${zones.length} zone cu date reale</span></a>
        <a class="tile ${alert ? "is-gold" : ""}" href="#alerts"><small>Alertă către public</small><b>${alert ? esc(vsWeather.KINDS[alert.kind]?.emoji || "📣") : "—"}</b><span class="muted">${alert ? esc(alert.title) : "Nicio alertă activă"}</span></a>
      </section>
      ${reports.length ? `<section class="card is-red"><h3>Mesaje noi de la staff</h3><div class="list">${reports.slice(0, 3).map(reportCard).join("")}</div></section>` : ""}
      <section class="grid is-2">
        <div class="card"><h3>${ico("calendar")} Următorul concert</h3>
          ${next ? `<p><b>${esc(next.start)}</b> · ${esc(next.name)} · <span class="sub">${esc(M.stages[next.stage].name)}</span></p>` : '<p class="sub">Nimic programat după ora asta.</p>'}
          <div class="row"><a class="btn" href="#program">${ico("sliders")}Schimbă programul</a><a class="btn is-ghost" href="#alerts">${ico("bell")}Anunță ceva</a></div></div>
        <div class="card"><h3>${ico("users")} Echipa de pe teren</h3>
          <p class="sub">Voluntarii intră pe <b>staff.html</b> cu codul echipei${data.code ? `: <b class="sub">${esc(data.code)}</b>` : ""}. Îți trimit de acolo ce se întâmplă, iar tu le răspunzi de aici.</p>
          <div class="row"><a class="btn" href="#team">${ico("mail")}Deschide Echipa</a></div></div>
      </section>
      <p class="muted">Ai nevoie de mai mult? <a href="index.html?panou=complet">Panoul complet</a> (bilete, porți, mesaje primite, harta 3D) · <a href="harta-vie.html">Harta vie</a> · <a href="index.html?participant=1">Site-ul ca participant</a></p>`;
  }

  /* ============================ Program (seara de azi) ============================ */
  let programDraft = [], weekDraft = {};
  const baseShow = id => M.schedule.find(show => show.id === id);
  function resetDrafts() {
    const live = vsProgramLive.data();
    programDraft = M.showsWith({}).filter(show => show.id !== "surprise").map(show => ({
      id: show.id, start: show.start, end: show.end, name: show.name, genre: show.genre || "", stage: show.stage, cancelled: Boolean(show.cancelled), added: Boolean(show.added) }));
    weekDraft = JSON.parse(JSON.stringify(live.week || {}));
  }
  /* Ce trimitem: pentru fiecare concert doar ce diferă de programul de bază; concertele noi întregi. */
  function showsPayload() {
    const out = {};
    for (const row of programDraft) {
      if (row.added) { out[row.id] = { name: row.name, genre: row.genre, stage: row.stage, start: row.start, end: row.end, cancelled: row.cancelled }; continue; }
      const base = baseShow(row.id);
      if (!base) continue;
      const diff = {};
      for (const key of ["name","genre","stage","start","end"]) if (row[key] !== (base[key] || "")) diff[key] = row[key];
      if (row.cancelled !== Boolean(base.cancelled)) diff.cancelled = row.cancelled;
      if (Object.keys(diff).length) out[row.id] = diff;
    }
    return out;
  }
  const dirty = () => JSON.stringify(showsPayload()) !== JSON.stringify(normalize(vsProgramLive.data().shows || {}))
    || JSON.stringify(weekDraft) !== JSON.stringify(vsProgramLive.data().week || {});
  function normalize(shows) {
    const out = {};
    for (const [id, item] of Object.entries(shows)) {
      if (id.startsWith("x-")) { out[id] = { name: item.name, genre: item.genre || "", stage: item.stage, start: item.start, end: item.end, cancelled: Boolean(item.cancelled) }; continue; }
      const base = baseShow(id); if (!base) continue;
      const diff = {};
      for (const key of ["name","genre","stage","start","end"]) if (key in item && item[key] !== (base[key] || "")) diff[key] = item[key];
      if ("cancelled" in item && Boolean(item.cancelled) !== Boolean(base.cancelled)) diff.cancelled = Boolean(item.cancelled);
      if (Object.keys(diff).length) out[id] = diff;
    }
    return out;
  }
  /* Problemele tabelului: ore greșite și două concerte în același timp pe aceeași scenă. */
  function problems() {
    const bad = new Map();
    for (const row of programDraft) {
      if (!row.name.trim()) bad.set(row.id, "Scrie numele artistului.");
      else if (!TIME.test(row.start) || !TIME.test(row.end) || row.start >= row.end) bad.set(row.id, "Ora de început trebuie să fie înainte de final.");
    }
    const active = programDraft.filter(row => !row.cancelled && !bad.has(row.id));
    for (const a of active) for (const b of active) {
      if (a.id < b.id && a.stage === b.stage && a.start < b.end && b.start < a.end) {
        bad.set(a.id, `Se suprapune cu ${b.name} pe aceeași scenă.`); bad.set(b.id, `Se suprapune cu ${a.name} pe aceeași scenă.`);
      }
    }
    return bad;
  }
  const stageOptions = picked => Object.entries(M.stages).map(([id, stage]) => `<option value="${id}"${id === picked ? " selected" : ""}>${esc(stage.name)}</option>`).join("");
  function viewProgram() {
    const bad = problems();
    const live = normalize(vsProgramLive.data().shows || {});
    const rows = [...programDraft].sort((a, b) => a.start.localeCompare(b.start) || a.stage.localeCompare(b.stage));
    const changed = row => row.added || JSON.stringify(showsPayload()[row.id] || null) !== JSON.stringify(null);
    return `${head(`Program · ${M.dayName()}`, "Programul serii, ca tabel", "Schimbă direct în tabel ora, artistul sau scena, sau bifează „Anulat”. Apasă „Salvează” și participanții văd noul program pe loc, iar cine a salvat concertul primește notificare.")}
      <div class="table-wrap"><table>
        <thead><tr><th>Început</th><th>Final</th><th>Artist</th><th>Gen</th><th>Scena</th><th>Anulat</th><th></th></tr></thead>
        <tbody>${rows.map(row => `<tr data-row="${esc(row.id)}" class="${bad.has(row.id) ? "is-bad" : changed(row) ? "is-changed" : ""}${row.cancelled ? " is-cancelled" : ""}" title="${esc(bad.get(row.id) || "")}">
          <td><input class="hhmm" name="start" value="${esc(row.start)}" inputmode="numeric" maxlength="5" placeholder="hh:mm" aria-label="Început ${esc(row.name)}"></td>
          <td><input class="hhmm" name="end" value="${esc(row.end)}" inputmode="numeric" maxlength="5" placeholder="hh:mm" aria-label="Final ${esc(row.name)}"></td>
          <td><input name="name" value="${esc(row.name)}" maxlength="60" aria-label="Artist"></td>
          <td><input name="genre" value="${esc(row.genre)}" maxlength="30" aria-label="Gen"></td>
          <td><span class="stage-dot" style="--c:${STAGE_COLORS[row.stage]}"></span><select name="stage" aria-label="Scena" style="width:auto">${stageOptions(row.stage)}</select></td>
          <td><input type="checkbox" name="cancelled" ${row.cancelled ? "checked" : ""} aria-label="Anulat"></td>
          <td class="num">${row.added ? `<button type="button" class="icon-btn is-red" data-act="del-row" data-id="${esc(row.id)}" aria-label="Șterge concertul">${ico("close")}</button>` : bad.has(row.id) ? '<span class="pill is-red">!</span>' : ""}</td>
        </tr>`).join("")}</tbody></table></div>
      ${bad.size ? `<p class="error" role="alert">${ico("alert")} ${esc([...new Set(bad.values())][0])} (rândurile roșii)</p>` : ""}
      <div class="row"><button type="button" class="btn" data-act="add-row">${ico("plus")}Adaugă un concert</button>
        ${Object.keys(live).length ? `<button type="button" class="btn is-ghost" data-act="reset-program">${ico("reset")}Revino la programul inițial</button>` : ""}</div>
      ${saveBar(bad.size > 0)}`;
  }
  function saveBar(blocked) {
    if (!dirty()) return `<p class="muted">${ico("check")} Tot ce e în tabel e salvat și se vede la participanți.${vsProgramLive.data().updatedAt ? " Ultima salvare: " + clock(vsProgramLive.data().updatedAt) + "." : ""}</p>`;
    return `<div class="savebar"><span><b>Ai schimbări nesalvate.</b> <span class="muted">Participanții nu le văd încă.</span></span>
      <span class="row"><label class="check"><input type="checkbox" id="announce" checked> Anunță participanții (notificare)</label>
        <button type="button" class="btn is-ghost" data-act="discard">Renunță</button>
        <button type="button" class="btn is-primary" data-act="save-program" ${blocked || ui.saving ? "disabled" : ""}>${ui.saving ? "Se salvează…" : "Salvează"}</button></span></div>`;
  }
  async function saveProgram() {
    if (ui.saving) return;
    const before = M.showsWith({});
    const announce = $("announce")?.checked !== false;   /* înainte de redesenare, care pune bifa la loc */
    ui.saving = true; render();
    try {
      await vsProgramLive.save({ shows: showsPayload(), week: weekDraft });
      const moved = programDraft.map(row => { const old = before.find(show => show.id === row.id);
        return !old ? `${row.name} (nou, ${row.start})` : row.cancelled && !old.cancelled ? `${row.name} anulat` : row.start !== old.start || row.stage !== old.stage ? `${row.name} la ${row.start}, ${M.stages[row.stage].name}` : ""; }).filter(Boolean);
      let told = true;
      if (announce && moved.length) {
        told = await lib.call("sendProgramNotice", { text: moved.slice(0, 3).join(" · ").slice(0, 240) }).then(() => true, () => false);
      }
      logAction(moved.length ? "Program schimbat: " + moved.join(", ") : "Artiști actualizați");
      toast(!told ? "Salvat, dar notificarea nu a plecat." : moved.length ? "Salvat. Participanții văd noul program." : "Salvat.");
    } catch (error) { toast(error.message || "Nu s-a salvat."); }
    ui.saving = false; render();
  }

  /* ============================ Artiști (celelalte zile) ============================ */
  function viewArtists() {
    const days = festivalWeek.days;
    if (!days.some(day => day.id === ui.artistDay)) ui.artistDay = (days.find(day => !day.today) || days[0]).id;
    const day = days.find(item => item.id === ui.artistDay);
    const sent = weekDraft[day.id];
    const acts = sent ? sent.acts : day.acts.map(act => ({ name: act.name, genre: act.genre, stage: act.stage, start: act.start }));
    const event = sent ? sent.event : day.event;
    return `${head("Artiști · pagina Artiști a participanților", "Artiștii pe zile", "Alege ziua, apoi schimbă tabelul. Primul rând e headlinerul serii (cu litere mari pe afiș); mută-i cu săgețile.")}
      <div class="days" role="group" aria-label="Ziua">${days.map(item => `<button type="button" class="day" data-act="artist-day" data-id="${item.id}" aria-pressed="${item.id === day.id}">
        <b>${esc(item.label || item.weekday)}${weekDraft[item.id] ? " •" : ""}</b><small>${esc(item.weekday || "")} ${esc(item.date || "")}${item.today ? " · azi" : ""}</small></button>`).join("")}</div>
      ${day.today ? `<div class="note">Seara de azi se schimbă din <a href="#program">Program</a>: artiștii de azi vin direct de acolo.</div>` : `
      <label class="field" style="max-width:420px">Numele serii<input id="day-event" value="${esc(event || "")}" maxlength="60" placeholder="ex. Noaptea lui Future"></label>
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th>Artist</th><th>Gen</th><th>Scena</th><th>Ora</th><th></th></tr></thead>
        <tbody>${acts.map((act, index) => `<tr data-act-row="${index}">
          <td class="num">${index === 0 ? '<span class="pill is-ok">Headliner</span>' : index + 1}</td>
          <td><input name="name" value="${esc(act.name)}" maxlength="60" aria-label="Artist"></td>
          <td><input name="genre" value="${esc(act.genre || "")}" maxlength="30" aria-label="Gen"></td>
          <td><span class="stage-dot" style="--c:${STAGE_COLORS[act.stage]}"></span><select name="stage" style="width:auto" aria-label="Scena">${stageOptions(act.stage)}</select></td>
          <td><input class="hhmm" name="start" value="${esc(act.start)}" inputmode="numeric" maxlength="5" placeholder="hh:mm" aria-label="Ora"></td>
          <td class="num"><button type="button" class="icon-btn" data-act="act-up" data-id="${index}" aria-label="Mai sus" ${index === 0 ? "disabled" : ""}>${ico("arrowup")}</button>
            <button type="button" class="icon-btn is-red" data-act="act-del" data-id="${index}" aria-label="Șterge">${ico("close")}</button></td>
        </tr>`).join("")}</tbody></table></div>
      <div class="row"><button type="button" class="btn" data-act="act-add">${ico("plus")}Adaugă un artist</button>
        ${sent ? `<button type="button" class="btn is-ghost" data-act="act-reset">${ico("reset")}Lista inițială pentru ziua asta</button>` : ""}</div>`}
      ${saveBar(false)}`;
  }
  /* Ziua aleasă, ca listă editabilă (o copie în weekDraft, la prima schimbare). */
  function dayDraft() {
    const day = festivalWeek.days.find(item => item.id === ui.artistDay);
    if (!weekDraft[day.id]) weekDraft[day.id] = { event: day.event || "", acts: day.acts.map(act => ({ name: act.name, genre: act.genre || "", stage: act.stage, start: act.start })) };
    return weekDraft[day.id];
  }

  /* ============================ Alerte ============================ */
  const TEMPLATES = [
    ["storm","pericol","⛈️","Furtună"], ["wind","atentie","💨","Vânt puternic"], ["heat","atentie","🥵","Caniculă"], ["rain","info","🌧️","Ploaie"],
    ["uv","info","☀️","Soare puternic"],
    ["other","atentie","🚪","Poartă închisă","Poarta B e închisă","Intră pe Poarta A. Echipa de la poartă te îndrumă."],
    ["other","pericol","🧒","Copil pierdut","Căutăm un copil","Dacă vezi un copil singur, du-l la cel mai apropiat punct de prim ajutor sau anunță un voluntar."],
    ["other","pericol","🚨","Evacuare","Evacuare în zonă","Ieși calm pe cea mai apropiată ieșire și urmează indicațiile echipei. Nu alerga."],
    ["other","info","📣","Anunț","Anunț de la organizatori",""],
  ];
  function viewAlerts() {
    const alert = data.weather?.alert, risks = data.weather?.risks || [], now = data.weather?.forecast?.now;
    const draft = ui.alertDraft || (ui.alertDraft = { template: 0, ...templateDraft(0) });
    const level = vsWeather.LEVELS;
    return `${head("Alerte către participanți", "Trimite o alertă", "Alege ce s-a întâmplat, verifică textul și trimite. Apare sus pe telefonul fiecărui participant, cu notificare și vibrație.")}
      ${alert ? `<div class="active-alert" style="--c:${level[alert.level]?.color}"><span>${vsWeather.KINDS[alert.kind]?.emoji || "📣"}</span>
        <div><b>Activă acum: ${esc(alert.title)}</b><span class="sub">${esc(alert.text)}</span><span class="muted">${esc(level[alert.level]?.label || "")} · trimisă ${ago(ms(alert.sentAt))}</span></div>
        <button type="button" class="btn" data-act="retract" data-id="${esc(alert.id)}">Retrage</button></div>` : ""}
      <section class="card">
        <h3>1. Ce s-a întâmplat?</h3>
        <div class="templates">${TEMPLATES.map(([, , emoji, name], index) => `<button type="button" class="template" data-act="template" data-id="${index}" aria-pressed="${draft.template === index}"><span>${emoji}</span><b>${name}</b></button>`).join("")}</div>
        ${risks.length ? `<p class="note">${ico("sparkle")} Prognoza propune: ${risks.map(risk => `<b>${esc(risk.title)}</b> (${esc(risk.why)})`).join("; ")}</p>` : now ? `<p class="muted">Acum la ${esc(vsWeather.PLACE.name)}: ${esc(now.emoji)} ${now.temp}°, vânt ${now.wind} km/h. Prognoza nu cere nicio alertă.</p>` : ""}
        <h3>2. Cât de grav e?</h3>
        <div class="levels">${Object.entries(level).map(([id, item]) => `<button type="button" class="level" data-act="level" data-id="${id}" style="--c:${item.color}" aria-pressed="${draft.level === id}">${item.label}</button>`).join("")}</div>
        <h3>3. Ce le spui oamenilor</h3>
        <label class="field">Titlu<input id="alert-title" maxlength="60" value="${esc(draft.title)}"></label>
        <label class="field">Ce trebuie să facă<textarea id="alert-text" maxlength="240">${esc(draft.text)}</textarea></label>
        <fieldset class="row" style="border:0;padding:0;margin:0"><legend class="muted" style="margin-bottom:6px">Pauză pe scene (opțional)</legend>
          ${Object.entries(M.stages).map(([id, stage]) => `<label class="check"><input type="checkbox" name="alert-stage" value="${id}" ${draft.stages.includes(id) ? "checked" : ""}> ${esc(stage.name)}</label>`).join("")}</fieldset>
        <label class="check"><input type="checkbox" id="alert-staff" ${draft.staff ? "checked" : ""}> Trimite-o și echipei de pe teren (Staff)</label>
        <div class="row is-end"><button type="button" class="btn is-primary" data-act="send-alert" ${ui.saving ? "disabled" : ""}>${ico("send")}${alert ? "Înlocuiește alerta activă" : "Trimite tuturor"}</button></div>
      </section>`;
  }
  function templateDraft(index) {
    const [kind, levelId, , , title, text] = TEMPLATES[index];
    const base = vsWeather.KINDS[kind];
    return { kind, level: levelId, title: title || base.title, text: text ?? base.text, stages: [], staff: levelId === "pericol" };
  }
  async function sendAlert() {
    const draft = ui.alertDraft;
    draft.title = $("alert-title").value.trim(); draft.text = $("alert-text").value.trim();
    draft.stages = [...document.querySelectorAll('[name="alert-stage"]:checked')].map(el => el.value);
    draft.staff = $("alert-staff").checked;
    if (!draft.title) return toast("Scrie un titlu.");
    ui.saving = true; render();
    const response = await vsApi("/api/weather", { method: "POST", body: { kind: draft.kind, level: draft.level, title: draft.title, text: draft.text, stages: draft.stages } });
    if (response.ok) {
      if (draft.staff) await broadcast(`${draft.title}. ${draft.text}`.slice(0, 280), draft.level).catch(() => {});
      logAction(`Alertă trimisă: ${draft.title}`);
      toast("Alerta a plecat la toți participanții.");
      await loadWeather();
    } else toast((await response.json().catch(() => ({}))).error || "Alerta nu a plecat.");
    ui.saving = false; render();
  }

  /* ============================ Echipa (staff) ============================ */
  function reportCard(item) {
    const [emoji, kind] = REPORT_KINDS[item.kind] || REPORT_KINDS.other;
    const [label, tone] = REPORT_STATUS[item.status] || REPORT_STATUS.new;
    return `<article class="report is-${item.status}">
      <div class="report-top"><span style="font-size:22px">${emoji}</span><b>${esc(kind)} · ${esc(zoneName(item.zone))}</b><span class="pill ${tone}">${label}</span><time>${item.at ? ago(ms(item.at)) : ""}</time></div>
      ${item.text ? `<p>${esc(item.text)}</p>` : ""}
      <p class="muted">${esc(item.name)}</p>
      ${item.reply ? `<p class="reply">${ico("send", 14)} Răspunsul bazei: ${esc(item.reply)}</p>` : ""}
      ${item.status !== "done" ? `<div class="row">
        ${item.status === "new" ? `<button type="button" class="btn is-small" data-act="report" data-id="${item.id}" data-status="seen">Am văzut</button>` : ""}
        ${item.status !== "sent" ? `<button type="button" class="btn is-small" data-act="report" data-id="${item.id}" data-status="sent" data-reply="Trimitem o echipă la tine.">Trimit echipa</button>` : ""}
        <button type="button" class="btn is-small is-primary" data-act="report" data-id="${item.id}" data-status="done">Rezolvat</button>
        <input class="reply-input" data-id="${item.id}" maxlength="280" placeholder="Răspunde…" style="flex:1;min-width:160px">
        <button type="button" class="btn is-small" data-act="reply" data-id="${item.id}">${ico("send", 14)}</button></div>` : ""}
    </article>`;
  }
  /* Adaugă staff: după e-mailul contului (funcția addStaff). Și pe calculator (Echipa), și pe telefonul organizatorului. */
  function staffForm() {
    return `<form class="card is-accent" id="add-staff" novalidate><h3>${ico("plus")} Adaugă staff</h3>
        <p class="sub">Scrie e-mailul contului VibeSync al persoanei. De la următoarea intrare în cont ajunge direct pe pagina Staff. Dacă nu are cont, și-l face întâi din aplicație.</p>
        <div class="staff-add">
          <label>E-mailul contului<input name="email" type="email" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="120" placeholder="nume@exemplu.ro" value="${esc(ui.staffDraft?.email || "")}" required></label>
          <label>Nume (opțional)<input name="name" autocomplete="off" maxlength="60" value="${esc(ui.staffDraft?.name || "")}"></label>
          <label>Zona<select name="zone">${Object.entries(M.zones).map(([id, zone]) => `<option value="${id}"${id === (ui.staffDraft?.zone || "general") ? " selected" : ""}>${esc(zone.name)}</option>`).join("")}</select></label>
          <button type="submit" class="btn is-primary" ${ui.staffBusy ? "disabled" : ""}>${ui.staffBusy ? "Se adaugă…" : "Adaugă"}</button></div>
        ${ui.staffNote ? `<p class="${ui.staffNote.ok ? "sub" : "gate-error"}" role="${ui.staffNote.ok ? "status" : "alert"}">${esc(ui.staffNote.text)}</p>` : ""}
      </form>`;
  }
  function viewTeam() {
    const staffLink = new URL("staff.html", location.href).href;
    return `${head("Echipa de pe teren", "Staff și voluntari", "Voluntarii au o pagină foarte simplă: trimit ce se întâmplă (medical, aglomerație, copil pierdut…) și primesc mesajele tale.")}
      ${staffForm()}
      <section class="grid is-2">
        <div class="card"><h3>Sau cu codul echipei</h3>
          ${data.code ? `<span class="code">${esc(data.code)}</span>` : '<p class="sub">Nu există încă un cod. Fă unul și dă-l voluntarilor.</p>'}
          <p class="sub">Voluntarii deschid <a href="staff.html" target="_blank">${esc(staffLink)}</a>, își fac cont și scriu codul. Un cod nou nu-i scoate pe cei intrați deja.</p>
          <div class="row"><button type="button" class="btn ${data.code ? "" : "is-primary"}" data-act="new-code">${ico("reset")}${data.code ? "Cod nou" : "Fă codul echipei"}</button>
            <button type="button" class="btn is-ghost" data-act="copy-link">${ico("share")}Copiază linkul</button></div></div>
        <div class="card"><h3>Mesaj către toată echipa</h3>
          <textarea id="broadcast" maxlength="280" placeholder="ex. Deschidem linia 13 la Intrarea A. Cine e liber, la poartă."></textarea>
          <div class="row is-end"><select id="broadcast-level" style="width:auto">${Object.entries(vsWeather.LEVELS).map(([id, item]) => `<option value="${id}">${item.label}</option>`).join("")}</select>
            <button type="button" class="btn is-primary" data-act="broadcast">${ico("send")}Trimite echipei</button></div>
          ${data.broadcasts.slice(0, 3).map(item => `<p class="muted">${item.at ? clock(ms(item.at)) : ""} · ${esc(item.text)}</p>`).join("")}</div>
      </section>
      <section class="grid is-2">
        <div class="card"><h3>Ce trimite echipa ${newReports().length ? `<span class="pill is-red">${newReports().length} noi</span>` : ""}</h3>
          <div class="list">${data.reports.length ? data.reports.map(reportCard).join("") : `<p class="sub">${data.loaded.reports === "error" ? "Mesajele nu se pot citi (contul nu e organizator în Firebase)." : "Niciun mesaj încă. Apar aici pe loc, cu notificare."}</p>`}</div></div>
        <div class="card"><h3>Pe teren acum · ${data.members.length}</h3>
          ${data.members.length ? data.members.map(member => `<div class="member"><span class="avatar">${esc((member.name || "?").slice(0, 1).toUpperCase())}</span>
            <span><b>${esc(member.name)}</b><br><small class="muted">${esc(zoneName(member.zone))}${member.email ? " · " + esc(member.email) : ""}</small></span>
            <button type="button" class="icon-btn is-red" data-act="remove-staff" data-id="${esc(member.id)}" aria-label="Scoate din echipă">${ico("close")}</button></div>`).join("") : '<p class="sub">Nimeni încă.</p>'}</div>
      </section>`;
  }
  document.addEventListener("input", event => {
    const form = event.target.closest("#add-staff");
    if (form) ui.staffDraft = Object.fromEntries(new FormData(form));
  });
  document.addEventListener("submit", async event => {
    if (event.target.id !== "add-staff") return;
    event.preventDefault();
    if (ui.staffBusy) return;
    const values = Object.fromEntries(new FormData(event.target));
    Object.assign(ui, { staffDraft: values, staffBusy: true, staffNote: null });
    render();
    try {
      await lib.start();
      const result = await lib.call("addStaff", values);
      ui.staffNote = { ok: true, text: result.already ? `${result.name} e deja în echipă.` : `${result.name} e în echipă.` };
      ui.staffDraft = null;
      if (!result.already) logAction("Staff adăugat: " + result.name);
    } catch (error) { ui.staffNote = { ok: false, text: error.message || "Nu a mers. Încearcă din nou." }; }
    ui.staffBusy = false;
    render();
  });
  async function broadcast(text, level) {
    const fs = await store();
    await fs.addDoc(fs.collection(lib.fb.db, "staffBroadcasts"), { text, level, at: fs.serverTimestamp(), by: lib.fb.a.currentUser.uid });
  }

  /* ============================ Aglomerație ============================ */
  function viewCrowd() {
    const zones = Object.entries(M.zones);
    return `${head("Aglomerație · date reale", "Cât de plin e, zonă cu zonă", "Valorile vin din camere (numărare automată a oamenilor), de la staff-ul de pe teren și, la nevoie, puse de mână. Merg direct în Pulsul festivalului, Festival Intelligence și pe harta participanților.")}
      ${zonesCard()}
      <section class="card"><h3>${ico("camera")} Camere cu numărare AI</h3><div id="cam-root"></div></section>
      ${sourcesCard()}`;
  }
  function zonesCard() {
    const zones = Object.entries(M.zones);
    return `<section class="card" id="zones-card"><h3>Zonele, acum</h3>
        ${zones.map(([id, zone]) => { const live = data.occupancy[id] || { crowd: zone.crowd, source: "estimare" };
          const color = live.crowd > 85 ? "var(--red)" : live.crowd > 65 ? "var(--gold)" : "var(--accent)";
          return `<div class="zone"><b>${esc(zone.name)}</b><span class="bar"><i style="--p:${live.crowd}%;--c:${color}"></i></span><strong>${live.crowd}%</strong>
            <span class="zone-src"><span class="pill ${live.source === "estimare" ? "is-muted" : live.source === "camera" ? "is-blue" : "is-ok"}">${esc(SOURCE_NAMES[live.source] || live.source)}</span> <small class="muted">${live.updatedAt ? ago(ms(live.updatedAt)) : ""}</small></span>
            <span class="zone-set"><input type="range" min="0" max="100" step="5" value="${live.crowd}" data-zone="${id}" aria-label="Pune de mână ocuparea pentru ${esc(zone.name)}"></span></div>`; }).join("")}
        <p class="muted">Trage de bară ca să pui ocuparea de mână (o folosești când o cameră nu merge). O valoare e „live” 20 de minute; apoi zona revine la estimare până vine una nouă.</p></section>`;
  }
  function sourcesCard() {
    return `<details class="card" open><summary>De unde vin datele și cum le folosești la festival</summary>
      <div class="sources">
        <div class="source"><b>📹 Camere (AI)</b><p>Camerele de supraveghere de deasupra zonelor de public. Un model de recunoaștere a persoanelor (COCO-SSD, rulează în browser, fără să trimită imaginea nicăieri) numără oamenii din cadru. Cu câți încap în cadru la 100%, ies procentele zonei. Merge cu orice cameră IP, cu un telefon pus pe un stâlp sau cu o filmare.</p></div>
        <div class="source"><b>🦺 Staff pe teren</b><p>Voluntarul apasă pe pagina Staff cât de plin e unde e el (1–5). E rapid, nu cere aparatură și corectează camerele acolo unde nu văd (cozi, intrări).</p></div>
        <div class="source"><b>🎟️ Porți și brățări</b><p>Scanările de la porți și de la intrările în zone (Golden Circle, VIP) dau câți oameni sunt înăuntru. Se trimit automat prin intrarea pentru senzori (occupancySensor, cu cheie).</p></div>
        <div class="source"><b>📱 Telefoanele participanților</b><p>Cine are aplicația trimite, dacă vrea, mișcarea și nivelul sonor (Trusa de festival). Intră în Crowd Vibe Score din Festival Intelligence.</p></div>
      </div>
      <h3>Harta vie 3D</h3>
      <p class="sub">Harta vie (harta-vie.html) desenează aceleași valori pe macheta festivalului: fiecare zonă se colorează după ocuparea de aici, iar incidentele SOS și locurile periculoase apar pe ea. La festival o pui pe un ecran mare în dispecerat: vezi dintr-o privire unde se strâng oamenii, trimiți staff acolo și, dacă trebuie, o alertă din „Alerte”.</p>
      <ol class="steps"><li>Pune câte o cameră deasupra fiecărei zone de public (sau un telefon vechi pe un stâlp).</li>
        <li>Deschide aici „Camere cu numărare AI” pe un laptop din dispecerat, alege zona și camera (sau o filmare).</li>
        <li>Spune câți oameni încap în cadru când zona e plină: de aici ies procentele.</li>
        <li>Lasă pagina deschisă: la fiecare 10 secunde trimite numărul. Participanții văd pe hartă unde e liber.</li></ol>
    </details>`;
  }
  /* Numărătoarea camerei (backend/aglomeratie/camere.js) ajunge aici: se scrie ca ocupare, sursa „camera”. */
  window.vsOrgCamera = {
    zones: () => Object.entries(M.zones).map(([id, zone]) => [id, zone.name]),
    async send(zone, crowd, count) {
      const fs = await store();
      await fs.setDoc(fs.doc(lib.fb.db, "occupancy", M.festival + "_" + zone), { crowd: Math.max(0, Math.min(100, Math.round(crowd))), count: Math.max(0, Math.round(count)),
        updatedAt: fs.serverTimestamp(), source: "camera", by: lib.fb.a.currentUser.uid });
    },
    log: logAction,
  };

  /* ============================ Implicare ============================ */
  function viewImpact() {
    const today = new Date().toDateString();
    const posts = data.posts.filter(post => new Date(post.createdAt).toDateString() === today);
    const all = data.posts;
    const people = new Set(all.map(post => post.authorId)).size;
    const reactions = all.reduce((sum, post) => sum + (post.reactions?.length || 0) + (post.comments?.length || 0), 0);
    const moments = all.filter(post => post.momentId);
    const onTime = moments.length ? Math.round(moments.filter(post => !post.late || post.late < 120).length * 100 / moments.length) : 0;
    const log = readLog().filter(item => new Date(item.at).toDateString() === today);
    const handled = data.reports.filter(item => item.status !== "new").length;
    return `${head("Implicare", "Cât se implică publicul și echipa", "Patru cifre, din datele reale, și ce ai făcut tu azi.")}
      <section class="grid">
        <div class="tile"><small>Poze azi în Amintiri</small><b>${posts.length}</b><span class="muted">${all.length} în total</span></div>
        <div class="tile"><small>Oameni care postează</small><b>${people}</b><span class="muted">conturi diferite</span></div>
        <div class="tile"><small>Reacții și comentarii</small><b>${reactions}</b><span class="muted">la toate pozele</span></div>
        <div class="tile"><small>La timp la Moment</small><b>${moments.length ? onTime + "%" : "—"}</b><span class="muted">au postat în cele 2 minute</span></div>
      </section>
      <section class="grid is-2">
        <div class="card"><h3>Ce ai făcut tu azi</h3>
          ${log.length ? `<ul class="log">${log.map(item => `<li><time>${clock(item.at)}</time><span>${esc(item.text)}</span></li>`).join("")}</ul>` : '<p class="sub">Încă nimic azi. Programul schimbat, alertele trimise și mesajele către echipă apar aici.</p>'}</div>
        <div class="card"><h3>Raportate din feed ${flagged().length ? `<span class="pill is-red">${flagged().length}</span>` : ""}</h3>
          <p class="muted">Pozele trec singure printr-un filtru de nuditate, iar comentariile printr-unul de jigniri. Ce scapă, raportează participanții și apare aici.</p>
          ${flagged().length ? flagged().map(({ post, count }) => `<div class="member"><img src="${esc(post.photo)}" alt="" width="56" height="56" style="border-radius:10px;object-fit:cover">
            <span><b>${esc(post.author)}</b><br><small class="muted">${count} ${count === 1 ? "raportare" : "raportări"} · ${esc(M.stages[post.stage]?.name || "")}</small></span>
            <button type="button" class="btn is-small" data-act="flag-keep" data-id="${esc(post.id)}">Las-o</button>
            <button type="button" class="btn is-small is-red" data-act="flag-delete" data-id="${esc(post.id)}">Șterge</button></div>`).join("") : '<p class="sub">Nimic raportat.</p>'}</div>
        ${moderationCard()}
        <div class="card"><h3>Echipa de pe teren</h3>
          <div class="grid"><div class="tile"><small>Mesaje primite</small><b>${data.reports.length}</b></div><div class="tile is-ok"><small>Rezolvate sau preluate</small><b>${handled}</b></div></div>
          <p class="muted">Un organizator implicat răspunde repede: ținta e ca niciun mesaj să nu stea „Nou” mai mult de 5 minute.</p></div>
      </section>`;
  }

  /* Moderarea pozelor pe server (functions/src/moderare.js): starea, ultimele poze blocate și verificarea celor rămase. */
  function moderationCard() {
    const state = data.moderation, result = ui.moderation;
    const why = result?.reason === "keys" ? "Lipsesc cheile Sightengine (config/moderation din Firestore)." : result?.reason ? "Sightengine a răspuns: " + result.reason : "";
    return `<div class="card"><h3>Moderarea pozelor <span class="pill ${state?.on ? "is-ok" : "is-gold"}">${state?.on ? "Pornită" : "Oprită"}</span></h3>
      <p class="muted">${state?.on ? `Automat, la fiecare postare: poza e verificată pe server cu ${esc(state.provider)} (simboluri de ură, nuditate, violență) și, dacă nu trece, dispare singură. Butonul e doar pentru o verificare pe loc.` : "Pe server nu se verifică încă pozele. Rămân filtrul de nuditate de pe telefon și raportările."}</p>
      ${why ? `<p class="gate-error" role="alert">${esc(why)}</p>` : result ? `<p class="sub" role="status">Verificate acum: ${result.checked}. Scoase: ${result.removed}.${result.left ? ` Au mai rămas ${result.left}: apasă din nou.` : ""}</p>` : ""}
      ${(result?.blocked || []).slice(0, 5).map(item => `<p class="muted">${esc(ago(ms(item.at)))} · ${esc(item.name || "Cont șters")} · ${esc(item.why)}</p>`).join("")}
      <div class="row"><button type="button" class="btn" data-act="moderation" ${ui.moderating ? "disabled" : ""}>${ico("shield")}${ui.moderating ? "Se verifică… (până la 2 minute)" : "Verifică moderarea"}</button></div></div>`;
  }
  function flagged() {
    const counts = new Map();
    for (const flag of data.flags) counts.set(flag.post, (counts.get(flag.post) || 0) + 1);
    return [...counts].map(([id, count]) => ({ post: data.posts.find(post => post.id === id), count })).filter(item => item.post);
  }
  async function clearFlags(id) {
    const fs = await store();
    await Promise.all(data.flags.filter(flag => flag.post === id).map(flag => fs.deleteDoc(fs.doc(lib.fb.db, "memoryReports", flag.id))));
  }

  /* ============================ acțiuni ============================ */
  document.addEventListener("click", async event => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const { act, id } = button.dataset;
    if (act === "full") { ui.full = true; return render(); }
    if (act === "add-row") {
      const first = Object.keys(M.stages)[0];
      programDraft.push({ id: "x-" + Math.random().toString(36).slice(2, 8), start: "23:00", end: "23:45", name: "Artist nou", genre: "", stage: first, cancelled: false, added: true });
      return render();
    }
    if (act === "del-row") { programDraft = programDraft.filter(row => row.id !== id); return render(); }
    if (act === "reset-program") { if (!confirm("Revii la programul inițial al serii? Toate schimbările de azi dispar după ce salvezi.")) return;
      programDraft = M.schedule.map(show => ({ id: show.id, start: show.start, end: show.end, name: show.name, genre: show.genre || "", stage: show.stage, cancelled: Boolean(show.cancelled), added: false })); return render(); }
    if (act === "discard") { resetDrafts(); return render(); }
    if (act === "save-program") return saveProgram();
    if (act === "artist-day") { ui.artistDay = id; return render(); }
    if (act === "act-add") { dayDraft().acts.push({ name: "Artist nou", genre: "", stage: Object.keys(M.stages)[0], start: "21:00" }); return render(); }
    if (act === "act-del") { dayDraft().acts.splice(Number(id), 1); return render(); }
    if (act === "act-up") { const list = dayDraft().acts, index = Number(id); [list[index - 1], list[index]] = [list[index], list[index - 1]]; return render(); }
    if (act === "act-reset") { delete weekDraft[ui.artistDay]; return render(); }
    if (act === "template") { ui.alertDraft = { template: Number(id), ...templateDraft(Number(id)) }; return render(); }
    if (act === "level") { ui.alertDraft.level = id; ui.alertDraft.title = $("alert-title").value; ui.alertDraft.text = $("alert-text").value; return render(); }
    if (act === "send-alert") return sendAlert();
    if (act === "retract") {
      const response = await vsApi(`/api/weather/${id}/retract`, { method: "POST", body: {} });
      if (response.ok) { logAction("Alertă retrasă"); toast("Alerta a fost retrasă."); await loadWeather(); render(); } else toast("Alerta nu s-a putut retrage.");
      return;
    }
    if (act === "new-code") {
      const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => letters[byte % letters.length]).join("");
      const fs = await store();
      try { await fs.setDoc(fs.doc(lib.fb.db, "staffCodes", "current"), { code, updatedAt: fs.serverTimestamp() }); logAction("Cod nou pentru echipă: " + code); toast("Codul echipei: " + code); }
      catch (error) { toast("Codul nu s-a salvat: " + error.message); }
      return;
    }
    if (act === "moderation") {
      ui.moderating = true; render();
      try { ui.moderation = await lib.call("checkModeration", {}, { timeout: 170000 }); data.moderation = { ...data.moderation, provider: "Sightengine", on: ui.moderation.on }; }
      catch (error) { toast(error.message || "Verificarea nu a mers."); }
      ui.moderating = false; return render();
    }
    if (act === "copy-link") {
      const text = new URL("staff.html", location.href).href + (data.code ? ` · codul echipei: ${data.code}` : "");
      try { await navigator.clipboard.writeText(text); toast("Linkul e copiat."); } catch { prompt("Copiază linkul:", text); }
      return;
    }
    if (act === "broadcast") {
      const text = $("broadcast").value.trim();
      if (!text) return $("broadcast").focus();
      try { await broadcast(text, $("broadcast-level").value); logAction("Mesaj către echipă: " + text); toast("Mesajul a plecat la echipă."); $("broadcast").value = ""; }
      catch (error) { toast("Nu a plecat: " + error.message); }
      return;
    }
    if (act === "report" || act === "reply") {
      const input = document.querySelector(`.reply-input[data-id="${id}"]`);
      const reply = (input?.value.trim() || button.dataset.reply || data.reports.find(item => item.id === id)?.reply || "").slice(0, 280);
      const status = button.dataset.status || (act === "reply" ? "seen" : "seen");
      if (act === "reply" && !input?.value.trim()) return input?.focus();
      const fs = await store();
      try { await fs.updateDoc(fs.doc(lib.fb.db, "staffReports", id), { status, reply }); logAction(`Mesaj de la staff: ${REPORT_STATUS[status][0].toLowerCase()}${reply ? " · " + reply : ""}`); }
      catch (error) { toast("Nu s-a salvat: " + error.message); }
      return;
    }
    if (act === "flag-keep" || act === "flag-delete") {
      try {
        if (act === "flag-delete") {
          const response = await vsApi(`/api/memories/${id}/delete`, { method: "POST", body: {} });
          if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "nu s-a șters");
          data.posts = data.posts.filter(post => post.id !== id);
          logAction("Postare ștearsă din feed (raportată)");
        }
        await clearFlags(id);
        toast(act === "flag-delete" ? "Postarea a fost ștearsă." : "Postarea rămâne.");
      } catch (error) { toast("Nu a mers: " + error.message); }
      return render();
    }
    if (act === "remove-staff") {
      if (!confirm("Scoți omul ăsta din echipă? Nu mai poate trimite mesaje până nu îl adaugi din nou sau nu intră cu codul.")) return;
      const fs = await store();
      try { await fs.deleteDoc(fs.doc(lib.fb.db, "staff", id)); toast("Scos din echipă."); } catch (error) { toast(error.message); }
    }
  });
  /* „2140”, „21.40”, „9:05” → „21:40”, „09:05”. */
  function hhmm(value) {
    const digits = String(value).replace(/\D/g, "");
    const [h, m] = /[.:,\s]/.test(value) ? String(value).split(/[.:,\s]/) : [digits.slice(0, digits.length - 2), digits.slice(-2)];
    const out = String(Number(h) || 0).padStart(2, "0") + ":" + String(Number(m) || 0).padStart(2, "0");
    return TIME.test(out) ? out : String(value).trim();
  }
  /* Tabelele: fiecare câmp schimbat intră direct în ciornă. */
  document.addEventListener("change", async event => {
    const field = event.target;
    const row = field.closest("[data-row]");
    if (row) {
      const item = programDraft.find(entry => entry.id === row.dataset.row);
      if (!item) return;
      const value = field.type === "checkbox" ? field.checked : field.classList.contains("hhmm") ? hhmm(field.value) : field.value.trim();
      /* Muți începutul: finalul vine după el, cu aceeași durată. */
      if (field.name === "start" && TIME.test(value) && TIME.test(item.start) && TIME.test(item.end)) {
        const end = M.minutes(value) + M.minutes(item.end) - M.minutes(item.start);
        if (end < 24 * 60) item.end = M.timeAt(end);
      }
      item[field.name] = value;
      return render();
    }
    const actRow = field.closest("[data-act-row]");
    if (actRow) { dayDraft().acts[Number(actRow.dataset.actRow)][field.name] = field.classList.contains("hhmm") ? hhmm(field.value) : field.value.trim(); return render(); }
    if (field.id === "day-event") { dayDraft().event = field.value.trim(); return render(); }
    if (field.dataset.zone) {
      const response = await vsApi(`/api/occupancy/${field.dataset.zone}`, { method: "POST", body: { crowd: Number(field.value) } });
      if (response.ok) { data.occupancy = await response.json(); logAction(`Ocupare pusă de mână: ${zoneName(field.dataset.zone)} ${field.value}%`); field.blur(); refresh("occupancy"); }
      else toast((await response.json().catch(() => ({}))).error || "Nu s-a salvat.");
    }
  });
  addEventListener("beforeunload", event => { if (started && dirty()) { event.preventDefault(); event.returnValue = ""; } });

  window.vsAuth.ready.then(() => { gate(vsAuth.user); vsAuth.onChange(gate); });
})();
