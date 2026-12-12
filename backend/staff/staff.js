"use strict";

/* Pagina Staff (frontend/staff.html), pentru voluntarii de pe teren. Gândită să fie simplă:
     1. Intri în cont. Organizatorul te-a adăugat după e-mail (Organizator → Echipa → Adaugă staff) sau scrii codul echipei → staff/<uid>.
     2. Alegi zona în care ești.
     3. Trimiți la bază ce se întâmplă (medical, siguranță, aglomerație, om pierdut, tehnic, altceva) → staffReports,
        apare pe loc la organizator (pagina Organizator → Echipa), cu notificare.
     4. Spui cât e de plin unde ești (1–5) → occupancy, sursa „staff”: intră în Pulsul festivalului și pe hartă.
     5. Citești mesajele bazei (staffBroadcasts) și răspunsurile la ce ai trimis.
   Regulile: backend/firebase/firestore.rules → staff, staffReports, staffBroadcasts, occupancy. */
(() => {
  /* Staff-ul lucrează doar de pe telefon: pe calculator pagina arată codul QR care o deschide pe telefon. */
  const onPhone = matchMedia("(max-width: 820px), (pointer: coarse)");
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const M = festivalModel, lib = vsApi.lib;
  const KINDS = [["medical","🩺","Medical","Cineva are nevoie de ajutor"],["security","🛡️","Siguranță","Bătaie, furt, comportament periculos"],
    ["crowd","👥","Prea multă lume","Coadă, înghesuială, blocaj"],["lost","🧒","Om pierdut","Copil sau persoană rătăcită"],
    ["tech","🔧","Tehnic","Curent, sonorizare, gard rupt"],["other","💬","Altceva","Scrie tu ce e"]];
  const STATUS = { new:"Trimis, așteaptă baza", seen:"Baza a văzut", sent:"Vine o echipă", done:"Rezolvat" };
  const LEVELS = { info:"#8adcff", atentie:"#f6c981", pericol:"#ff5a6e" };
  const CROWD = [[1,15,"Liber","#b6ff3b"],[2,35,"Ok","#b6ff3b"],[3,60,"Plin","#f1c573"],[4,80,"Foarte plin","#ff9b6b"],[5,95,"Blocaj","#ff5a6e"]];
  const ui = { step: "loading", tab: "in", error: "", busy: false, sheet: "", crowd: 0 };
  const data = { me: null, reports: [], broadcasts: [], occupancy: [], alert: null, seenBroadcast: localStorage.getItem("vibesync-staff-seen") || "" };
  const ms = value => value?.toMillis ? value.toMillis() : Date.parse(value || "") || 0;
  const clock = value => new Date(ms(value)).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
  const zoneName = id => M.zones[id]?.name || id || "Alege zona";

  function toast(text) { const el = $("toast"); el.textContent = text; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3000); }
  async function fs() { await lib.start(); return lib.fb.store; }
  const uid = () => lib.fb?.a.currentUser?.uid || "";

  /* ---------- cine e: cont + intrat în echipă ---------- */
  let unsub = [];
  async function check(user) {
    unsub.forEach(stop => stop()); unsub = [];
    $("who").textContent = user?.name || "";
    if (!onPhone.matches) { ui.step = "desktop"; return render(); }
    if (!user) { ui.step = "login"; return render(); }
    if (user.connected === false && user.role === "organizer") { ui.step = "login"; ui.error = "Contul nu e conectat la Firebase. Intră din nou."; return render(); }
    let store;
    try { store = await fs(); }
    catch { $("main").innerHTML = '<p class="error">Nu există legătură cu serverul VibeSync. Verifică internetul și reîncarcă pagina.</p>'; return; }
    if (!uid()) { ui.step = "login"; return render(); }
    const read = async () => { try { const snap = await store.getDoc(store.doc(lib.fb.db, "staff", uid())); return snap.exists() ? snap.data() : null; } catch { return null; } };
    data.me = await read();
    /* Contul demo „staff”: serverul îl pune în echipă la intrare (syncRole); dacă încă n-a ajuns, îl cerem acum. */
    if (!data.me && user.role !== "organizer") { await lib.call("syncRole").catch(() => {}); data.me = await read(); }
    if (!data.me && user.role === "organizer") data.me = { name: user.name, zone: "general" };
    ui.step = data.me ? "home" : "code";
    try { if (data.me && user.role !== "organizer") localStorage.setItem("vibesync-role", "staff"); } catch {}
    if (data.me) listen();
    render();
  }
  function listen() {
    fs().then(store => {
      const db = lib.fb.db;
      unsub.push(store.onSnapshot(store.query(store.collection(db, "staffReports"), store.where("by", "==", uid()), store.limit(20)), snap => {
        data.reports = snap.docs.map(item => ({ id: item.id, ...item.data({ serverTimestamps: "estimate" }) })).sort((a, b) => ms(b.at) - ms(a.at));
        if (ui.step === "home" && !ui.sheet) render();
      }, () => {}));
      unsub.push(store.onSnapshot(store.query(store.collection(db, "staffBroadcasts"), store.orderBy("at", "desc"), store.limit(10)), snap => {
        const before = data.broadcasts[0]?.id;
        data.broadcasts = snap.docs.map(item => ({ id: item.id, ...item.data({ serverTimestamps: "estimate" }) }));
        const top = data.broadcasts[0];
        if (top && before !== undefined && top.id !== before) {
          toast("Mesaj de la bază: " + top.text);
          try { navigator.vibrate?.([200, 100, 200]); } catch {}
          window.vsPush?.notify({ title: "VibeSync Staff · mesaj de la bază", body: top.text, tag: "staff-" + top.id, link: "/frontend/staff.html" });
        }
        if (ui.step === "home" && !ui.sheet) render();
      }, () => {}));
      /* Datele festivalului, de citit (le citește oricine): ocuparea zonelor și alerta trimisă participanților. */
      unsub.push(store.onSnapshot(store.collection(db, "occupancy"), snap => {
        data.occupancy = snap.docs.map(item => ({ id: item.id, ...item.data({ serverTimestamps: "estimate" }) }));
        if (ui.step === "home" && !ui.sheet && !busyTyping()) render();
      }, () => {}));
      unsub.push(store.onSnapshot(store.query(store.collection(db, "weatherAlerts"), store.where("active", "==", true), store.limit(1)), snap => {
        data.alert = snap.docs[0] ? { id: snap.docs[0].id, ...snap.docs[0].data({ serverTimestamps: "estimate" }) } : null;
        if (ui.step === "home" && !ui.sheet && !busyTyping()) render();
      }, () => {}));
    });
  }
  const busyTyping = () => document.activeElement?.matches?.("input, textarea, select");
  /* Ocuparea unei zone: valoarea live (cel mult 20 de minute) sau estimarea din program. */
  const SOURCES = { camera: "cameră AI", staff: "staff", organizer: "bază", sensor: "senzor" };
  function crowdOf(zone) {
    const item = data.occupancy.find(entry => entry.id === M.festival + "_" + zone) || (M.festival === "beach_please" ? data.occupancy.find(entry => entry.id === zone) : null);
    const fresh = item && Number.isInteger(item.crowd) && Date.now() - ms(item.updatedAt) < 20 * 60e3;
    return fresh ? { crowd: item.crowd, source: SOURCES[item.source] || item.source, at: item.updatedAt } : { crowd: M.zones[zone]?.crowd ?? 0, source: "estimare" };
  }
  const tone = value => value > 85 ? "var(--red)" : value > 65 ? "var(--gold)" : "var(--accent)";
  /* Datele pentru voluntar, pe scurt: alerta activă, zona lui, cele mai pline zone, ce se cântă acum și ce urmează. */
  function dataCard() {
    const mine = crowdOf(data.me.zone);
    const top = Object.keys(M.zones).filter(id => id !== data.me.zone).map(id => [id, crowdOf(id)]).sort((a, b) => b[1].crowd - a[1].crowd).slice(0, 3);
    const shows = M.showsWith({}).filter(show => !show.cancelled && show.id !== "surprise");
    const live = shows.filter(show => show.status === "live").slice(0, 3);
    const next = shows.filter(show => show.start > M.clock).sort((a, b) => a.start.localeCompare(b.start))[0];
    const alert = data.alert;
    return `${alert ? `<div class="msg" style="--c:${LEVELS[alert.level] || LEVELS.atentie}"><b>⚠️ Alertă către public: ${esc(alert.title)}</b><span class="sub">${esc(alert.text || "")}</span></div>` : ""}
      <section class="card"><h3>Acum la festival · ${esc(M.clock)}</h3>
        <div class="st-mine"><span>Zona ta · ${esc(zoneName(data.me.zone))}</span><strong style="color:${tone(mine.crowd)}">${mine.crowd}%</strong>
          <span class="bar"><i style="--p:${mine.crowd}%;--c:${tone(mine.crowd)}"></i></span><small class="muted">${esc(mine.source)}${mine.at ? " · " + clock(mine.at) : ""}</small></div>
        <p class="muted">Cele mai pline: ${top.map(([id, value]) => `<b style="color:${tone(value.crowd)}">${esc(zoneName(id))} ${value.crowd}%</b>`).join(" · ")}</p>
        ${live.length ? `<p>🎤 Acum: ${live.map(show => `<b>${esc(show.name)}</b> <span class="muted">(${esc(M.stages[show.stage].name)})</span>`).join(", ")}</p>` : ""}
        ${next ? `<p>⏭️ La ${next.start}: <b>${esc(next.name)}</b> <span class="muted">(${esc(M.stages[next.stage].name)})</span></p>` : ""}
      </section>`;
  }

  /* ---------- ecrane ---------- */
  function render() {
    $("main").innerHTML = ({ loading: () => '<p class="sub">Se încarcă…</p>', desktop: viewDesktop, login: viewLogin, code: viewCode, home: viewHome }[ui.step])();
  }
  function viewDesktop() {
    const url = new URL("staff.html", location.href).href;
    return `<header class="head"><div><p class="kicker">Staff</p><h2>Doar de pe telefon</h2><p>Pagina Staff merge doar pe telefon. Scanează codul și intră cu același cont.</p></div></header>
      ${typeof vsQR === "undefined" ? "" : `<div class="card staff-qr">${vsQR.svg(url, { label: "Cod QR: deschide pagina Staff pe telefon" })}<p class="muted">${esc(url)}</p></div>`}
      ${vsAuth.user ? '<button type="button" class="btn is-ghost" data-s="out">Ieși din cont</button>' : ""}`;
  }
  function viewLogin() {
    const up = ui.tab === "up";
    return `<header class="head"><div><p class="kicker">Contul tău</p><h2>Intră în cont</h2><p>Același cont ca în aplicația VibeSync.</p></div></header>
      <div class="levels" role="group"><button type="button" class="level" data-s="tab" data-id="in" aria-pressed="${!up}" style="--c:var(--accent)">Am cont</button>
        <button type="button" class="level" data-s="tab" data-id="up" aria-pressed="${up}" style="--c:var(--accent)">Cont nou</button></div>
      <form class="card" id="login" novalidate>
        ${up ? '<label class="field">Numele tău<input name="name" autocomplete="name" required></label>' : ""}
        <label class="field">${up ? "E-mail" : "Utilizator sau e-mail"}<input name="email" type="${up ? "email" : "text"}" autocomplete="${up ? "email" : "username"}" autocapitalize="none" spellcheck="false" required></label>
        <label class="field">Parolă<input name="password" type="password" minlength="6" autocomplete="${up ? "new-password" : "current-password"}" required></label>
        ${ui.error ? `<p class="error" role="alert">${esc(ui.error)}</p>` : ""}
        <button class="btn is-primary is-wide" ${ui.busy ? "disabled" : ""}>${ui.busy ? "Se verifică…" : up ? "Fă contul" : "Intră"}</button>
      </form>`;
  }
  function viewCode() {
    return `<header class="head"><div><p class="kicker">Ultimul pas</p><h2>Codul echipei</h2><p>Nu ești încă în echipă. Roagă organizatorul să te adauge după e-mailul contului (<b>${esc(vsAuth.user?.email || "")}</b>) și reîncarcă pagina, sau scrie codul de 6 caractere primit de la el.</p></div></header>
      <form class="card" id="join" novalidate>
        <label class="field">Codul echipei<input name="code" maxlength="6" autocapitalize="characters" autocomplete="off" required style="font:800 26px ui-monospace,Menlo,monospace;letter-spacing:.2em;text-transform:uppercase"></label>
        <label class="field">Numele, cum te văd colegii<input name="name" maxlength="60" value="${esc(vsAuth.user?.name || "")}" required></label>
        <label class="field">Unde ești acum<select name="zone">${zoneOptions("general")}</select></label>
        ${ui.error ? `<p class="error" role="alert">${esc(ui.error)}</p>` : ""}
        <button class="btn is-primary is-wide" ${ui.busy ? "disabled" : ""}>${ui.busy ? "Se verifică…" : "Intru în echipă"}</button>
      </form>
      <a class="btn" href="mobile.html?participant=1">Deschide aplicația festivalului</a>
      <button type="button" class="btn is-ghost" data-s="out">Ieși din cont</button>`;
  }
  const zoneOptions = picked => Object.entries(M.zones).map(([id, zone]) => `<option value="${id}"${id === picked ? " selected" : ""}>${esc(zone.name)}</option>`).join("");
  function viewHome() {
    const me = data.me;
    const latest = data.broadcasts[0];
    return `<label class="zone-pick"><span>Sunt la</span><select id="zone">${zoneOptions(me.zone)}</select></label>
      ${latest ? `<div class="msg" style="--c:${LEVELS[latest.level] || LEVELS.info}"><b>📣 ${esc(latest.text)}</b><time>De la bază · ${latest.at ? clock(latest.at) : ""}</time></div>` : ""}
      ${dataCard()}
      <section class="card"><h3>Trimite la bază</h3>
        <div class="big-grid">${KINDS.map(([id, emoji, name, hint]) => `<button type="button" class="big${id === "medical" || id === "security" ? " is-red" : ""}" data-s="kind" data-id="${id}"><span>${emoji}</span><b>${name}</b><small>${hint}</small></button>`).join("")}</div>
      </section>
      <section class="card"><h3>Cât e de plin aici?</h3>
        <div class="crowd-row">${CROWD.map(([n, , label, color]) => `<button type="button" class="crowd-btn" data-s="crowd" data-id="${n}" style="--c:${color}" aria-pressed="${ui.crowd === n}"><i></i>${n}<small>${label}</small></button>`).join("")}</div>
        <p class="muted">Apasă la 15–20 de minute sau când se schimbă ceva. Ajunge direct pe harta festivalului.</p>
      </section>
      ${data.reports.length ? `<section class="card"><h3>Ce ai trimis</h3><div class="list">${data.reports.slice(0, 5).map(item => {
        const kind = KINDS.find(([id]) => id === item.kind) || KINDS[5];
        return `<div class="msg" style="--c:${item.status === "done" ? "var(--accent)" : item.status === "new" ? "var(--red)" : "var(--gold)"}"><b>${kind[1]} ${kind[2]} · ${esc(zoneName(item.zone))}</b>
          ${item.text ? `<span class="sub">${esc(item.text)}</span>` : ""}<span>${STATUS[item.status] || ""}${item.reply ? ` · <b>${esc(item.reply)}</b>` : ""}</span><time>${item.at ? clock(item.at) : ""}</time></div>`; }).join("")}</div></section>` : ""}
      ${data.broadcasts.length > 1 ? `<section class="card"><h3>Mesajele bazei</h3>${data.broadcasts.slice(1, 6).map(item => `<div class="msg" style="--c:${LEVELS[item.level] || LEVELS.info}"><span>${esc(item.text)}</span><time>${item.at ? clock(item.at) : ""}</time></div>`).join("")}</section>` : ""}
      <div class="emergency"><a class="btn is-red is-wide" href="tel:112">Urgență: sună la 112</a></div>
      ${"Notification" in window && Notification.permission === "default" ? `<button type="button" class="btn is-wide" data-s="notify">🔔 Primește notificare la mesajele bazei</button>` : ""}
      <a class="btn" href="mobile.html?participant=1">Deschide aplicația festivalului</a>
      <button type="button" class="btn is-ghost" data-s="out">Ieși din cont</button>
      ${ui.sheet ? sheet() : ""}`;
  }
  function sheet() {
    const kind = KINDS.find(([id]) => id === ui.sheet);
    return `<div class="sheet" data-s="close-bg"><div role="dialog" aria-label="${kind[2]}">
      <h3>${kind[1]} ${kind[2]} · ${esc(zoneName(data.me.zone))}</h3>
      <label class="field">Ce se întâmplă? (scurt, opțional)<textarea id="report-text" maxlength="280" placeholder="ex. o fată leșinată lângă bar, e conștientă"></textarea></label>
      <button type="button" class="btn is-primary is-wide" data-s="send" ${ui.busy ? "disabled" : ""}>${ui.busy ? "Se trimite…" : "Trimite la bază"}</button>
      <button type="button" class="btn is-ghost is-wide" data-s="close">Renunță</button></div></div>`;
  }

  /* ---------- acțiuni ---------- */
  document.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.target, values = Object.fromEntries(new FormData(form));
    ui.busy = true; ui.error = ""; render();
    try {
      if (form.id === "login") {
        if (ui.tab === "up") await vsAuth.signUp(values.name, values.email, values.password);
        else await vsAuth.signIn(values.email, values.password);
      } else if (form.id === "join") {
        const store = await fs();
        const code = String(values.code || "").trim().toUpperCase();
        if (!/^[A-Z2-9]{6}$/.test(code)) throw new Error("Codul are 6 litere și cifre.");
        try {
          await store.setDoc(store.doc(lib.fb.db, "staff", uid()), { name: String(values.name).trim().slice(0, 60), code, zone: values.zone, joinedAt: store.serverTimestamp() });
        } catch (error) { throw new Error(error.code === "permission-denied" ? "Codul nu e bun. Cere-l din nou coordonatorului." : error.message); }
        ui.busy = false;
        return check(vsAuth.user);
      }
    } catch (error) { ui.error = error.message || "Nu a mers."; }
    ui.busy = false; render();
  });
  document.addEventListener("click", async event => {
    const target = event.target.closest("[data-s]");
    if (!target) return;
    const { s, id } = target.dataset;
    if (s === "close-bg" && event.target !== target) return;
    if (s === "tab") { ui.tab = id; ui.error = ""; return render(); }
    if (s === "out") { await vsAuth.signOut(); try { localStorage.removeItem("vibesync-role"); sessionStorage.removeItem("vibesync-role"); } catch {} location.href = onPhone.matches ? "mobile.html" : "index.html"; return; }
    if (s === "kind") { ui.sheet = id; render(); return $("report-text")?.focus(); }
    if (s === "close" || s === "close-bg") { ui.sheet = ""; return render(); }
    if (s === "notify") { await window.vsPush?.enable(); return render(); }
    if (s === "send") {
      const text = ($("report-text")?.value || "").trim().slice(0, 280);
      ui.busy = true; render();
      try {
        const store = await fs();
        await store.addDoc(store.collection(lib.fb.db, "staffReports"), { kind: ui.sheet, zone: data.me.zone, text, name: data.me.name,
          by: uid(), at: store.serverTimestamp(), status: "new", reply: "" });
        toast("Trimis. Baza îl vede acum.");
        try { navigator.vibrate?.(30); } catch {}
        ui.sheet = "";
      } catch (error) { toast(error.code === "permission-denied" ? "Nu ai voie: intră din nou cu codul echipei." : "Nu a plecat. Verifică internetul și încearcă din nou."); }
      ui.busy = false; return render();
    }
    if (s === "crowd") {
      const level = CROWD.find(([n]) => n === Number(id));
      try {
        const store = await fs();
        await store.setDoc(store.doc(lib.fb.db, "occupancy", M.festival + "_" + data.me.zone), { crowd: level[1], updatedAt: store.serverTimestamp(), source: "staff", by: uid() });
        ui.crowd = level[0]; toast(`Mulțumim! ${zoneName(data.me.zone)}: ${level[2].toLowerCase()}.`); render();
      } catch (error) { toast("Nu s-a trimis: " + (error.code === "permission-denied" ? "nu ești în echipă." : error.message)); }
    }
  });
  document.addEventListener("change", async event => {
    if (event.target.id !== "zone") return;
    data.me.zone = event.target.value; ui.crowd = 0;
    try { const store = await fs(); if (vsAuth.user?.role !== "organizer") await store.updateDoc(store.doc(lib.fb.db, "staff", uid()), { zone: data.me.zone }); } catch {}
    render();
  });

  vsAuth.ready.then(() => { check(vsAuth.user); vsAuth.onChange(check); });
  window.addEventListener("vs-clock", () => { if (ui.step === "home" && !ui.sheet && !busyTyping()) render(); });
  onPhone.addEventListener("change", () => check(vsAuth.user));
})();
