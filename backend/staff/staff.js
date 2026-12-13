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
  const ui = { step: "loading", view: ["send", "messages", "gate", "festival"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "send", tab: "in", error: "", busy: false, sheet: "", crowd: 0 };
  const data = { me: null, reports: [], broadcasts: [], occupancy: [], alert: null, seenBroadcast: localStorage.getItem("vibesync-staff-seen") || "" };
  const ms = value => value?.toMillis ? value.toMillis() : Date.parse(value || "") || 0;
  const clock = value => new Date(ms(value)).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
  const zoneName = id => M.zones[id] ? M.placeName(id) : id || "Alege zona";
  const person = name => String(name || "").replace(/\s*demo$/i, "") || "Staff";

  function toast(text) { const el = $("toast"); el.textContent = text; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3000); }
  async function fs() { await lib.start(); return lib.fb.store; }
  const uid = () => lib.fb?.a.currentUser?.uid || "";

  /* ---------- cine e: cont + intrat în echipă ---------- */
  let unsub = [];
  async function check(user) {
    unsub.forEach(stop => stop()); unsub = [];
    $("who").textContent = user ? person(user.name) : "";
    if (!onPhone.matches) { ui.step = "desktop"; return render(); }
    if (!user) { ui.step = "login"; return render(); }
    if (user.connected === false && user.role === "organizer") { ui.step = "login"; ui.error = "Contul nu e conectat la Firebase. Intră din nou."; return render(); }
    let store;
    try { store = await fs(); }
    catch { $("main").innerHTML = '<p class="error">Nu există legătură cu serverul VibeSync. Verifică internetul și reîncarcă pagina.</p>'; return; }
    if (!uid()) { ui.step = "login"; return render(); }
    const read = async () => { try { const snap = await store.getDoc(store.doc(lib.fb.db, "staff", uid())); return snap.exists() ? snap.data() : null; } catch { return null; } };
    data.me = await read();
    /* Contul „staff” al echipei: serverul îl pune în echipă la intrare (syncRole); dacă încă n-a ajuns, îl cerem acum. */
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
    return `<section class="card"><h3>Zona ta</h3>
        <div class="st-mine"><span>${esc(zoneName(data.me.zone))}</span><strong style="color:${tone(mine.crowd)}">${mine.crowd}%</strong>
          <span class="bar"><i style="--p:${mine.crowd}%;--c:${tone(mine.crowd)}"></i></span><small class="muted">${esc(mine.source)}${mine.at ? " · " + clock(mine.at) : ""}</small></div></section>
      <section class="card"><h3>Cele mai pline locuri</h3>${top.map(([id, value]) => `<div class="line"><span>${esc(zoneName(id))}</span><b style="color:${tone(value.crowd)}">${value.crowd}%</b></div>`).join("")}</section>
      <section class="card"><h3>Pe scene · ${esc(M.clock)}</h3>
        ${live.map(show => `<div class="line"><span><b>${esc(show.name)}</b><br><small class="muted">${esc(M.stages[show.stage].name)}</small></span><span class="pill is-red">Acum</span></div>`).join("")}
        ${next ? `<div class="line"><span><b>${esc(next.name)}</b><br><small class="muted">${esc(M.stages[next.stage].name)}</small></span><b>${next.start}</b></div>` : ""}
        ${!live.length && !next ? '<p class="sub">Niciun concert azi de acum încolo.</p>' : ""}</section>`;
  }

  /* ---------- ecrane ---------- */
  let drawn = "";
  function render() {
    const html = ({ loading: () => '<p class="sub">Se încarcă…</p>', desktop: viewDesktop, login: viewLogin, code: viewCode, home: viewHome }[ui.step])();
    const name = ui.step + ui.view + Boolean(ui.sheet);
    if (drawn === name && ui.step === "home") vsPatch($("main"), html); else $("main").innerHTML = html;
    drawn = name;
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
  const zoneOptions = picked => Object.entries(M.zones).map(([id, zone]) => `<option value="${id}"${id === picked ? " selected" : ""}>${esc(M.placeName(id))}</option>`).join("");
  const unread = () => data.broadcasts[0] && data.broadcasts[0].id !== data.seenBroadcast;
  const alertCard = () => data.alert ? `<div class="msg" style="--c:${LEVELS[data.alert.level] || LEVELS.atentie}"><b>Alertă pentru public: ${esc(data.alert.title)}</b>${data.alert.text ? `<span class="sub">${esc(data.alert.text)}</span>` : ""}</div>` : "";
  function viewSend() {
    const latest = data.broadcasts[0];
    return `${latest && unread() ? `<button type="button" class="msg" data-s="view" data-id="messages" style="--c:${LEVELS[latest.level] || LEVELS.info}"><b>Baza: ${esc(latest.text)}</b><time>${latest.at ? clock(latest.at) : ""} · vezi mesajele</time></button>` : ""}${alertCard()}
      <section class="card"><label class="field">Unde ești acum<select id="zone">${gate.shift && M.zones[gate.shift.zone] ? `<option value="${gate.shift.zone}" selected>${esc(M.placeName(gate.shift.zone))} (zona turii tale)</option>` : zoneOptions(data.me.zone)}</select></label><p class="muted">${esc(M.zones[data.me.zone]?.description || "")}</p></section>
      <section class="card"><h3>Ce se întâmplă?</h3>
        <div class="big-grid">${KINDS.map(([id, emoji, name, hint]) => `<button type="button" class="big${id === "medical" || id === "security" ? " is-red" : ""}" data-s="kind" data-id="${id}"><span>${emoji}</span><b>${name}</b><small>${hint}</small></button>`).join("")}</div></section>
      <section class="card"><h3>Cât e de plin la ${esc(zoneName(data.me.zone))}?</h3>
        <div class="crowd-row">${CROWD.map(([n, , label, color]) => `<button type="button" class="crowd-btn" data-s="crowd" data-id="${n}" style="--c:${color}" aria-pressed="${ui.crowd === n}"><i></i>${n}<small>${label}</small></button>`).join("")}</div>
        <p class="muted">Apasă când se schimbă ceva. Ajunge direct pe hartă.</p></section>`;
  }
  function viewMessages() {
    return `<section class="card"><h3>De la bază</h3>${data.broadcasts.length ? data.broadcasts.slice(0, 8).map(item => `<div class="msg" data-key="b-${item.id}" style="--c:${LEVELS[item.level] || LEVELS.info}"><b>${esc(item.text)}</b><time>${item.at ? clock(item.at) : ""}</time></div>`).join("") : '<p class="sub">Niciun mesaj încă.</p>'}</section>
      <section class="card"><h3>Ce ai trimis</h3>${data.reports.length ? data.reports.slice(0, 10).map(item => { const kind = KINDS.find(([id]) => id === item.kind) || KINDS[5];
        return `<div class="msg" data-key="r-${item.id}" style="--c:${item.status === "done" ? "var(--accent)" : item.status === "new" ? "var(--red)" : "var(--gold)"}"><b>${kind[1]} ${kind[2]} · ${esc(zoneName(item.zone))}</b>${item.text ? `<span class="sub">${esc(item.text)}</span>` : ""}<span>${STATUS[item.status] || ""}${item.reply ? ` · <b>${esc(item.reply)}</b>` : ""}</span><time>${item.at ? clock(item.at) : ""}</time></div>`; }).join("") : '<p class="sub">Nimic încă. Ce trimiți apare aici, cu răspunsul bazei.</p>'}</section>`;
  }
  const viewFestival = () => `${alertCard()}${dataCard()}
      <section class="card"><h3>Contul tău</h3>
        ${"Notification" in window && Notification.permission !== "granted" ? '<button type="button" class="btn is-primary is-wide" data-s="notify">Pornește notificările</button>' : ""}
        <a class="btn is-wide" href="mobile.html?participant=1">Aplicația festivalului</a>
        <button type="button" class="btn is-ghost is-wide" data-s="out">Ieși din cont</button></section>`;
  /* ---------- Poartă: tura mea, asistența la intrare, biletele (merge și fără internet) ---------- */
  const gate = { shift: null, assist: [], scans: [], handover: [], result: null, started: false, queue: JSON.parse(localStorage.getItem("vibesync-staff-scans") || "[]"),
    count: Number(localStorage.getItem("vibesync-staff-count") || 0), sent: Number(localStorage.getItem("vibesync-staff-count-sent") || 0), checks: JSON.parse(localStorage.getItem("vibesync-staff-checks") || "{}") };
  const CHECKS = ["Gardul e întreg", "Iluminatul merge", "Apă la punctul de apă", "Trusa de prim ajutor e plină", "Ieșirea de urgență e liberă", "Stația radio merge"];
  const GUIDE = [["🫥 Cineva a leșinat", "Cheamă Medical din Trimite. Întinde-l pe o parte, nu-i da apă dacă nu răspunde. Rămâi lângă el până vine echipa."],
    ["🧒 Copil pierdut", "Ține copilul lângă tine, la un loc vizibil. Trimite Om pierdut cu ce poartă. Nu-l da nimănui fără confirmarea bazei."],
    ["👊 Bătaie", "Nu intra între ei. Trimite Siguranță cu locul exact și ține oamenii din jur la distanță."],
    ["🍺 Om băut rău", "Dacă vomită sau nu stă în picioare, trimite Medical. Nu-l lăsa singur și nu-l pune să meargă."],
    ["⛈️ Furtună", "Ascultă mesajul bazei. Îndrumă oamenii spre ieșiri, nu spre corturi sau structuri înalte."],
    ["🔥 Foc sau fum", "Trimite Siguranță. Îndepărtează oamenii, nu încerca să stingi singur dacă e mare."]];
  const keepCount = () => { try { localStorage.setItem("vibesync-staff-count", gate.count); localStorage.setItem("vibesync-staff-count-sent", gate.sent); } catch {} };
  const saveQueue = () => { try { localStorage.setItem("vibesync-staff-scans", JSON.stringify(gate.queue.slice(-500))); } catch {} };
  const TICKET = /^VS-[A-Z0-9]+(?:-[A-Z0-9]+)*-2027-\d{6}$/;
  function startGate() {
    if (gate.started || typeof vsOps === "undefined") return; gate.started = true;
    vsOps.watch("ture", value => { gate.shift = (value?.items || []).find(item => item.uid === uid()) || null; if (gate.shift?.zone && data.me && M.zones[gate.shift.zone]) data.me.zone = gate.shift.zone; render(); });
    vsOps.requests("assist", list => { gate.assist = list || []; render(); });
    vsOps.requests("scan", list => { gate.scans = list || []; render(); });
    vsOps.requests("handover", list => { gate.handover = list || []; render(); });
    addEventListener("online", syncScans); syncScans();
  }
  async function syncScans() {
    for (const item of gate.queue.filter(x => !x.synced)) { try { await vsOps.request("scan", { code: item.code, gate: item.gate, ok: item.ok, scannedAt: item.at, name: person(data.me?.name) }); item.synced = true; } catch { break; } }
    saveQueue(); render();
  }
  function checkTicket(code) {
    code = String(code || "").trim().toUpperCase();
    const seen = [...gate.queue.map(x => ({ code: x.code, at: x.at, gate: x.gate, mine: true })), ...gate.scans.map(x => ({ code: x.code, at: x.scannedAt || x.at, gate: x.gate, name: x.name }))].filter(x => x.code === code && x.ok);
    const ok = TICKET.test(code) && !seen.length;
    gate.result = { code, ok, why: !TICKET.test(code) ? "Nu e un bilet VibeSync (formatul nu se potrivește)." : seen.length ? `Deja scanat la ${esc(seen[0].gate || "")}, ${clock(seen[0].at)}${seen[0].name ? " de " + esc(seen[0].name) : ""}.` : navigator.onLine ? "Bilet valid. Intră." : "Bilet valid (verificat pe telefon, fără internet). Se sincronizează când revine semnalul." };
    gate.queue.push({ code, ok, at: Date.now(), gate: gate.shift ? zoneName(gate.shift.zone) : zoneName(data.me.zone), synced: false }); saveQueue();
    try { navigator.vibrate?.(ok ? 40 : [80, 60, 80]); } catch {}
    if (navigator.onLine) syncScans(); else render();
  }
  async function scanTicket() {
    if (!("BarcodeDetector" in window)) return toast("Telefonul nu citește coduri QR aici: scrie codul de pe bilet.");
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); } catch { return toast("Nu am voie la cameră."); }
    const video = Object.assign(document.createElement("video"), { srcObject: stream, playsInline: true, muted: true }); video.className = "st-scan"; $("gate-scan").replaceChildren(video); await video.play();
    const detector = new BarcodeDetector({ formats: ["qr_code"] }), stop = () => { stream.getTracks().forEach(t => t.stop()); video.remove(); };
    const loop = async () => { if (!video.isConnected) return stop(); try { const [code] = await detector.detect(video); if (code) { stop(); return checkTicket(code.rawValue); } } catch {} requestAnimationFrame(loop); };
    loop();
  }
  function viewGate() {
    startGate();
    const s = gate.shift, pending = gate.queue.filter(x => !x.synced).length, today = gate.queue.filter(x => Date.now() - x.at < 18 * 36e5);
    const conflicts = gate.scans.filter((x, i, all) => x.ok && all.findIndex(y => y.code === x.code && y.ok) !== i);
    const open = gate.assist.filter(r => r.status !== "gata");
    return `<section class="card"><h3>Tura mea</h3>${s ? `<p><b>${esc(zoneName(s.zone))}</b> · ${esc(s.from)}–${esc(s.to)}${s.pause ? ` · pauză ${esc(s.pause)}` : ""}</p><p class="muted">Rapoartele tale merg în zona turii; după tură, zona se poate schimba din nou.</p>` : '<p class="muted">Baza nu ți-a dat încă o tură.</p>'}</section>
      <section class="card"><h3>Bilete la poartă</h3>
        <div id="gate-scan"></div>
        <button type="button" class="btn is-primary is-wide" data-s="scan">Scanează biletul</button>
        <form id="gate-form" class="row"><label class="field">Sau scrie codul<input name="code" autocomplete="off" autocapitalize="characters" placeholder="VS-…-2027-123456"></label><button class="btn">Verifică</button></form>
        ${gate.result ? `<div class="msg" style="--c:${gate.result.ok ? "var(--accent)" : "var(--red)"}"><b>${gate.result.ok ? "✓ Valid" : "✕ Oprește"} · ${esc(gate.result.code)}</b><span class="sub">${gate.result.why}</span></div>` : ""}
        <p class="muted">${today.length} scanări azi pe telefonul tău${pending ? ` · ${pending} așteaptă semnal` : " · toate sincronizate"}.</p>
        ${conflicts.length ? `<div class="msg" style="--c:var(--gold)"><b>${conflicts.length} bilete scanate de două ori</b><span class="sub">Le vede și baza; verifică persoana și actul.</span></div>` : ""}</section>
      <section class="card"><h3>Numărătorul de intrări</h3><button type="button" class="btn is-primary is-wide st-count" data-s="count-add">+1 a intrat · ${gate.count}</button>
        <div class="row"><button type="button" class="btn is-small is-ghost" data-s="count-undo">−1</button><button type="button" class="btn is-small" data-s="count-send" ${gate.count > gate.sent ? "" : "disabled"}>Trimite la bază (${gate.count - gate.sent} noi)</button></div>
        <p class="muted">Se trimite singur la fiecare 25 de oameni. Baza vede intrările pe porți.</p></section>
      <section class="card"><h3>Verificări la deschidere</h3>${CHECKS.map((c, i) => `<label class="check"><input type="checkbox" data-s="check" data-id="${i}" ${gate.checks[i] ? "checked" : ""}> ${c}</label>`).join("")}
        <button type="button" class="btn is-wide" data-s="check-send">Trimite verificarea la bază</button></section>
      <section class="card"><h3>Predarea turei</h3>${(() => { const last = gate.handover.find(x => x.zone === (gate.shift?.zone || data.me.zone) && x.uid !== uid()); return last ? `<div class="msg" style="--c:var(--gold)"><b>De la ${esc(last.name || "colegul de dinainte")} · ${clock(last.at)}</b><span class="sub">${esc(last.text)}</span></div>` : '<p class="muted">Nicio predare de la tura dinainte.</p>'; })()}
        <form id="handover-form"><label class="field">Ce trebuie să știe cine vine după tine<textarea name="text" maxlength="400" required placeholder="ex. coada se strânge la 22:00, gardul din stânga e slăbit"></textarea></label><button class="btn is-wide">Lasă predarea</button></form></section>
      <section class="card"><h3>Ce faci când…</h3>${GUIDE.map(([t, x]) => `<details class="st-guide"><summary>${t}</summary><p>${x}</p></details>`).join("")}<p class="muted">Merge și fără internet.</p></section>
      <section class="card"><h3>Asistență la intrare</h3>${open.length ? open.map(r => `<div class="msg" style="--c:${r.status === "confirmat" ? "var(--accent)" : "var(--gold)"}"><b>${esc(r.time)} · ${esc(r.gate)} · ${esc(r.need)}</b><span class="sub">${esc(r.name || "")}${r.note ? " · " + esc(r.note) : ""}</span>
        <div class="row">${r.status === "nou" ? `<button type="button" class="btn is-small is-primary" data-s="assist" data-id="${r.id}" data-to="confirmat">Mă ocup eu</button>` : ""}<button type="button" class="btn is-small is-ghost" data-s="assist" data-id="${r.id}" data-to="gata">Gata</button></div></div>`).join("") : '<p class="muted">Nicio cerere deschisă.</p>'}</section>`;
  }
  function viewHome() {
    if (ui.view === "messages" && unread()) { data.seenBroadcast = data.broadcasts[0].id; try { localStorage.setItem("vibesync-staff-seen", data.seenBroadcast); } catch {} }
    return `${{ send: viewSend, messages: viewMessages, gate: viewGate, festival: viewFestival }[ui.view]()}
      <nav class="st-nav" aria-label="Meniu">${[["send", "Trimite"], ["messages", "Mesaje"], ["gate", "Poartă"], ["festival", "Festival"]].map(([id, label]) => `<button type="button" data-s="view" data-id="${id}" aria-current="${ui.view === id ? "page" : "false"}">${label}${id === "messages" && unread() ? '<i aria-label="mesaj nou"></i>' : ""}</button>`).join("")}</nav>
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
    if (form.id === "gate-form") return checkTicket(values.code);
    if (form.id === "handover-form") { try { await vsOps.request("handover", { zone: gate.shift?.zone || data.me.zone, text: String(values.text).slice(0, 400), name: person(data.me.name) }); toast("Predarea e lăsată pentru tura următoare."); form.reset(); } catch { toast("Nu s-a trimis. Verifică internetul."); } return; }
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
    if (s === "view") { ui.view = id; history.replaceState(null, "", "#" + id); render(); return scrollTo(0, 0); }
    if (s === "kind") { ui.sheet = id; render(); return $("report-text")?.focus(); }
    if (s === "scan") return scanTicket();
    const sendCount = async () => { const n = gate.count - gate.sent; if (n <= 0) return; try { await vsOps.request("count", { gate: gate.shift ? zoneName(gate.shift.zone) : zoneName(data.me.zone), n, name: person(data.me.name) }); gate.sent = gate.count; keepCount(); toast(`${n} intrări trimise la bază.`); render(); } catch { toast("Se trimit când revine semnalul."); } };
    if (s === "count-add") { gate.count++; keepCount(); try { navigator.vibrate?.(15); } catch {} if (gate.count - gate.sent >= 25) sendCount(); return render(); }
    if (s === "count-undo") { if (gate.count > gate.sent) { gate.count--; keepCount(); } return render(); }
    if (s === "count-send") return sendCount();
    if (s === "check") { gate.checks[id] = target.checked; try { localStorage.setItem("vibesync-staff-checks", JSON.stringify(gate.checks)); } catch {} return; }
    if (s === "check-send") { const done = CHECKS.filter((_, i) => gate.checks[i]); try { await vsOps.request("check", { zone: gate.shift?.zone || data.me.zone, done: done.length, total: CHECKS.length, missing: CHECKS.filter((_, i) => !gate.checks[i]), name: person(data.me.name) }); toast(done.length === CHECKS.length ? "Totul e verificat. Baza vede." : "Trimis, cu ce lipsește."); } catch { toast("Nu s-a trimis. Verifică internetul."); } return; }
    if (s === "assist") { try { await vsOps.setRequest(id, { status: target.dataset.to, note: target.dataset.to === "confirmat" ? `Te așteaptă ${person(data.me.name)} la poartă.` : "" }); toast(target.dataset.to === "confirmat" ? "Participantul vede că vii." : "Cererea e încheiată."); } catch { toast("Nu s-a salvat. Verifică internetul."); } return; }
    if (s === "close" || s === "close-bg") { ui.sheet = ""; return render(); }
    if (s === "notify") { const ok = await window.vsPush?.enable(); toast(ok ? "Notificările sunt pornite." : "Nu au pornit: " + (window.vsPush?.lastError?.() || "browserul nu le permite") + "."); return render(); }
    if (s === "send") {
      const text = ($("report-text")?.value || "").trim().slice(0, 280);
      ui.busy = true; render();
      try {
        const store = await fs();
        await store.addDoc(store.collection(lib.fb.db, "staffReports"), { kind: ui.sheet, zone: data.me.zone, text, name: person(data.me.name),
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
