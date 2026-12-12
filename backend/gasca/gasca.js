"use strict";

/* Gașca mea pe telefon (mobile.html): Mai multe → Gașca mea.
   - Fără gașcă: îți faci una (primești un cod de 6 caractere și un cod QR) sau intri cu codul unui prieten.
     Codul QR deschide mobile.html#gasca=COD: telefonul prietenului te întreabă dacă intri.
   - În gașcă: cine e unde (locul ales pe hartă cu „Sunt aici”, nu GPS-ul) și de când; „Arată drumul” până la el;
     poți opri oricând arătarea locului tău. Prietenii apar și pe hartă, cu inițiala lor.
   - „M-am pierdut de gașcă” (și SOS → „M-am pierdut de grup”): toți ceilalți primesc alerta pe loc, cu locul tău,
     și o închid cu „L-am găsit”.
   - „Notificări de la gașcă”: comutatorul cere voie la notificări (window.vsPush) și ține alegerea în cont; cu el pornit,
     alerta unui prieten vine ca push și cu aplicația închisă, iar un tap deschide harta cu drumul până la el.
     Pe iPhone push-ul merge doar din aplicația adăugată pe ecranul principal (iOS 16.4+): în Safari arătăm cum o adaugi.
   Datele: backend/gasca/gasca-api.js (Firestore). Stilul: frontend/gasca/gasca.css.
   mobile.js îl pornește: window.vsPhoneSquad(phone) → { view, click, mapDots, alerts, alertKey, onHere, lost }. */
window.vsPhoneSquad = phone => {
  const { root, esc, ico, openSheet, closeSheet, sheetHead, toast } = phone;
  const T = typeof vsMoments !== "undefined" ? vsMoments : null;
  const ui = { busy: false, code: "", invite: "", error: "", lastPing: "" };
  let data = null;
  let peer = null, localLog = [];
  let board=null;
  const boardPacket=()=>{if(!board)return null;board.records=vsLocalCRDT.merge([],board.records);vsLocalCRDT.write(board.room,board.records);return {kind:"board",room:board.room,records:board.records};};
  function receiveBoard(packet) {
    if(!board || packet.room!==board.room)return null;
    const merged=vsLocalCRDT.merge(board.records,packet.records);
    if(JSON.stringify(merged)===JSON.stringify(board.records))return null;
    board.records=merged;vsLocalCRDT.write(board.room,merged);updateLocal();return boardPacket();
  }
  const localButton = '<button type="button" class="m-btn is-ghost" data-act="sq-local-open">Canal local WebRTC (experimental)</button>';
  function updateLocal() {
    const box=root.querySelector("#sq-local-log"), count=root.querySelector("#sq-local-count");
    if(box)box.textContent=localLog.slice(-10).join("\n");
    if(count)count.textContent=String(peer?.count()||0);
    const boardLog=root.querySelector("#sq-board-log"), boardState=root.querySelector("#sq-board-state");
    if(boardLog)boardLog.textContent=board?.records.map(note=>new Date(note.at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})+" · "+note.text).join("\n")||"";
    if(boardState)boardState.textContent=board?board.room:"Oprit";
  }
  function openLocal() {
    if(!peer) peer=vsPeerLocal.mesh(text=>{localLog.push("← "+text);localLog=localLog.slice(-30);updateLocal();},updateLocal,{current:boardPacket,receive:receiveBoard});
    openSheet(`${sheetHead("Canal local WebRTC", "Experimental · nu este SOS")}
      <p class="m-meta">Două telefoane pe aceeași rețea locală pot încerca să se asocieze prin schimb manual de coduri. Nu este garantată conexiunea.</p>
      <p class="m-meta">Conexiuni active: <b id="sq-local-count">0</b></p>
      <label class="m-field">Cod primit<textarea id="sq-local-in" rows="3" maxlength="123000" translate="no"></textarea></label>
      <button class="m-btn is-ghost" data-act="sq-local-offer">1. Generează ofertă</button>
      <button class="m-btn is-ghost" data-act="sq-local-answer">2. Generează răspuns</button>
      <button class="m-btn is-ghost" data-act="sq-local-finish">3. Aplică răspunsul</button>
      <label class="m-field">Cod de transmis<textarea id="sq-local-out" rows="3" readonly translate="no"></textarea></label>
      <button class="m-btn is-ghost" data-act="sq-local-copy">Copiază codul</button>
      <label class="m-field">Mesaj local<input id="sq-local-msg" maxlength="240" autocomplete="off"></label>
      <button class="m-btn" data-act="sq-local-send">Trimite pe canalul local</button><pre id="sq-local-log" style="white-space:pre-wrap;overflow-wrap:anywhere" translate="no"></pre>
      <button class="m-btn is-ghost" data-act="sq-local-close">Deconectează toate dispozitivele</button>
      <details class="m-more-sos"><summary>Panou local sincronizat · CRDT</summary>
        <p class="m-meta">Opțional: aceleași notițe apar pe dispozitivele asociate care folosesc același cod. Notițele mai vechi de două ore nu se mai sincronizează. Nu este o cameră autentificată.</p>
        <p class="m-meta">Sincronizare: <b id="sq-board-state">Oprit</b></p>
        <label class="m-field">Cod comun (4–17 caractere)<input id="sq-board-room" maxlength="17" autocomplete="off"></label>
        <button class="m-btn is-ghost" data-act="sq-local-board-enable">Activează sincronizarea notițelor</button>
        <label class="m-field">Notiță de întâlnire<input id="sq-board-note" maxlength="240" autocomplete="off"></label>
        <button class="m-btn is-ghost" data-act="sq-local-board-post">Adaugă și sincronizează</button>
        <pre id="sq-board-log" style="white-space:pre-wrap;overflow-wrap:anywhere" translate="no"></pre>
        <button class="m-btn is-ghost" data-act="sq-local-board-clear">Oprește și șterge copia locală</button>
      </details>
      <p class="m-meta">Nu transmite date sensibile sau SOS. Mesajele nu sunt confirmări ale echipei de intervenție.</p>`);
    updateLocal();
  }
  const user = () => window.vsAuth?.user || null;
  /* „acum”, „acum 5 min”, „acum 2 h” sau data. */
  const ago = at => {
    if (!at || !T) return "";
    const text = T.ago(new Date(at).toISOString(), Date.now());
    return /^\d+ (min|h)$/.test(text) ? "acum " + text : text;
  };
  const buzz = pattern => { try { navigator.userActivation?.hasBeenActive && navigator.vibrate?.(pattern); } catch {} };
  const link = code => `${location.origin}${location.pathname}#gasca=${code}`;
  const api = async (path, body) => {
    const response = await vsApi("/api/squad" + path, { method: "POST", body: JSON.stringify(body || {}) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Nu a mers. Încearcă din nou.");
    return result;
  };
  const here = () => ({ spot: phone.here(), spotName: phone.spotName(phone.here()) });

  async function load() {
    if (typeof vsApi !== "function" || !user()) { data = null; return; }
    try {
      const response = await vsApi("/api/squad");
      if (response.ok) data = (await response.json()).squad;
    } catch { /* fără rețea */ }
  }

  /* ---------- pagina ---------- */
  function memberRow(member) {
    const spot = member.spot && phone.spots[member.spot];
    const radar = !member.me && member.sharing && spot && typeof vsSquadRadar !== "undefined" ? vsSquadRadar.locate(phone.spots[phone.here()],spot,member.at) : null;
    return `<li class="sq-member${member.me ? " is-me" : ""}">
      ${typeof vsDual !== "undefined" ? vsDual.face(member.name, "is-36") : ""}
      <span class="sq-who"><b>${esc(member.name)}${member.me ? " <em>(tu)</em>" : ""}</b>
        <small>${member.sharing && spot ? `${ico("pin", 12)} ${esc(member.spotName || phone.spotName(member.spot))} · ${esc(ago(member.at))}` : "Nu își arată locul"}</small>
        ${radar ? `<small class="sq-radar">${radar.stale ? "Ultim loc cunoscut · " : "Radar pe machetă · "}<span style="display:inline-block;transform:rotate(${radar.angle}deg)" aria-hidden="true">↑</span> ${esc(radar.direction)} · ~${radar.minutes} min</small>` : ""}</span>
      ${!member.me && member.sharing && spot ? `<div><button type="button" class="m-btn is-ghost is-small" data-act="sq-go" data-id="${esc(member.spot)}">${ico("route", 15)}Drum</button><button type="button" class="m-btn is-ghost is-small" data-act="sq-ar" data-id="${esc(member.spot)}">AR demo</button></div>` : ""}
    </li>`;
  }
  function view() {
    if (!user()) return `<div><h1 class="m-title">Gașca <em>mea</em></h1><p class="m-lead">Prietenii tăi, pe aceeași hartă.</p></div>
      <article class="m-card is-hero"><p class="m-name">Intră în cont</p>
        <p class="m-meta">Gașca leagă conturile voastre: vedeți unde e fiecare și vă găsiți mai ușor.</p>
        <button type="button" class="m-btn" data-act="mem-login">Intră în cont</button></article>${localButton}`;
    if (!data) return `<div><h1 class="m-title">Gașca <em>mea</em></h1><p class="m-lead">Vedeți unde e fiecare și vă găsiți când vă pierdeți.</p></div>
      ${ui.invite ? inviteCard() : ""}
      <article class="m-card is-hero sq-intro">
        <span class="m-kicker m-accent">${ico("users", 15)} Fă-ți gașca</span>
        <p class="m-meta">Primești un cod și un cod QR. Prietenii îl scanează și intră. Cel mult 12 oameni.</p>
        <label class="m-field" for="sq-name">Numele gășcii
          <input id="sq-name" maxlength="40" placeholder="ex. Gașca din Cluj" autocomplete="off"></label>
        <button type="button" class="m-btn" data-act="sq-create" ${ui.busy ? "disabled" : ""}>${ico("plus", 17)}Fă gașca</button>
      </article>
      <article class="m-card">
        <span class="m-label">Ai un cod de la un prieten?</span>
        <div class="sq-join">
          <input id="sq-code" maxlength="7" placeholder="K7M2QX" value="${esc(ui.code)}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Codul gășcii">
          <button type="button" class="m-btn" data-act="sq-join" ${ui.busy ? "disabled" : ""}>Intră</button>
        </div>
        <p class="m-meta">Sau scanează codul QR al prietenului cu camera telefonului.</p>
      </article>
      ${ui.error ? `<p class="m-warn" role="alert">${esc(ui.error)}</p>` : ""}${localButton}`;
    const meMember = data.members.find(member => member.me);
    const sharing = Boolean(meMember?.share);
    const qr = typeof vsQR !== "undefined" ? vsQR.svg(link(data.code), { label: "Codul QR al gășcii" }) : "";
    return `<div><h1 class="m-title">${esc(data.name)}</h1><p class="m-lead">${data.members.length} din ${data.max} · codul <b class="sq-code">${esc(data.code)}</b></p></div>
      ${ui.invite && ui.invite !== data.code ? inviteCard() : ""}
      ${alerts().join("")}
      <ul class="sq-list">${data.members.map(memberRow).join("")}</ul>
      <p class="m-meta">Radarul indică direcția pe machetă și timpul estimat de mers, după ultimul reper declarat. Nu este urmărire GPS live.</p>
      <article class="m-card sq-share-card">
        <div class="m-row"><div><p class="m-name">Arată-le unde ești</p>
          <p class="m-meta">${sharing ? `Gașca te vede la ${esc(phone.spotName(phone.here()))}. Schimbă locul cu „Sunt aici” pe hartă.` : "Gașca nu vede unde ești."}</p></div>
          <button type="button" class="sq-switch" role="switch" aria-checked="${sharing}" data-act="sq-sharing" aria-label="Arată-mi locul gășcii"><i></i></button></div>
      </article>
      ${alertsCard()}
      ${localButton}
      <button type="button" class="m-btn is-red sq-lost" data-act="sq-lost" ${ui.busy ? "disabled" : ""}>${ico("alert", 17)}M-am pierdut de gașcă</button>
      <details class="m-card sq-invite">
        <summary>${ico("plus", 16)} Adaugă prieteni</summary>
        <div class="sq-qr">${qr}</div>
        <p class="m-meta">Scanează codul cu camera telefonului sau scrie <b>${esc(data.code)}</b> în Gașca mea.</p>
        <button type="button" class="m-btn is-ghost" data-act="sq-share">${ico("share", 16)}Trimite linkul</button>
      </details>
      <button type="button" class="m-link sq-leave" data-act="sq-leave">Ieși din gașcă</button>`;
  }
  /* Comutatorul „Notificări de la gașcă”; unde push-ul nu merge, spunem de ce și ce poți face. */
  const blocked = () => window.vsPush?.blocked?.() ?? "browser";
  const pushOn = () => Boolean(data?.alerts) && "Notification" in window && Notification.permission === "granted" && !blocked();
  const WHY = {
    local: "Notificările push merg doar cu contul online VibeSync. Cât ești cu aplicația deschisă, alerta apare oricum aici.",
    key: "Notificările push nu sunt pornite încă pentru VibeSync. Cât ești cu aplicația deschisă, alerta apare oricum aici.",
    "ios-old": "Pe iPhone, notificările vin de la iOS 16.4 în sus. Actualizează telefonul din Configurări → General → Actualizare software.",
    browser: "Browserul ăsta nu primește notificări push. Pe Android deschide VibeSync în Chrome; pe iPhone, adaugă-l pe ecranul principal.",
    denied: "Ai oprit notificările pentru VibeSync. Pornește-le din setările telefonului (sau ale browserului), apoi revino aici.",
  };
  function alertsCard() {
    const why = blocked(), on = pushOn();
    const text = why === "ios-home" ? "Pe iPhone, notificările vin doar din aplicația VibeSync de pe ecranul principal."
      : WHY[why] || (on ? "Primești notificare când cineva din gașcă se pierde, chiar și cu aplicația închisă."
        : data.alerts ? "Pe telefonul ăsta nu ai dat încă voie la notificări. Pornește comutatorul." : "Află pe loc când cineva din gașcă se pierde, chiar și cu aplicația închisă.");
    const steps = why === "ios-home" ? `<ol class="sq-steps">
        <li>Apasă ${ico("share", 14)} <b>Partajează</b> în Safari.</li>
        <li>Alege <b>Adaugă pe ecranul principal</b>.</li>
        <li>Deschide VibeSync de pe ecran, intră în cont și pornește aici notificările.</li></ol>` : "";
    const toggle = !why || why === "denied" ? `<button type="button" class="sq-switch" role="switch" aria-checked="${on}" data-act="sq-alerts" aria-label="Notificări când cineva din gașcă se pierde" ${ui.busy ? "disabled" : ""}><i></i></button>` : "";
    return `<article class="m-card sq-share-card sq-alerts">
        <div class="m-row"><div><p class="m-name">${ico("bell", 15)} Notificări de la gașcă</p>
          <p class="m-meta">${esc(text)}</p></div>${toggle}</div>${steps}
      </article>`;
  }
  async function alertsOn() {
    if (blocked() === "denied") throw new Error(WHY.denied);
    const ok = await window.vsPush.enable();   /* cere voie: trebuie chemat direct din tap (iOS altfel refuză) */
    if (!ok) {
      if (Notification.permission === "denied") throw new Error(WHY.denied);
      const why = window.vsPush.lastError?.();
      throw new Error(`Notificările nu au pornit${why ? " (" + why + ")" : ""}. Încearcă din nou.`);
    }
    await api("/" + data.code + "/alerts", { on: true });
  }

  function inviteCard() {
    return `<article class="m-card is-invite">
      <span class="m-kicker m-accent">${ico("users", 15)} Invitație</span>
      <p class="m-name">Intri în gașca cu codul ${esc(ui.invite)}?</p>
      <p class="m-meta">${data ? "Ieși din gașca de acum." : "Prietenii tăi vor vedea locul pe care îl alegi pe hartă."}</p>
      <div class="m-btns"><button type="button" class="m-btn" data-act="sq-accept" ${ui.busy ? "disabled" : ""}>Intru</button>
        <button type="button" class="m-btn is-ghost" data-act="sq-decline">Nu acum</button></div>
    </article>`;
  }

  /* Alerta „s-a pierdut” a unui prieten (sau a ta, cât e deschisă). */
  function alerts() {
    const ping = data?.ping;
    if (!ping || Date.now() - ping.at > 2 * 3600 * 1000) return [];
    const where = ping.spotName || phone.spotName(ping.spot);
    return [`<article class="m-card is-sos sq-ping" role="alert">
      <span class="m-kicker m-red">${ico("alert", 14)} ${ping.mine ? "Gașca ta a primit alerta" : "Gașca ta"} · ${esc(ago(ping.at))}</span>
      <p class="m-name">${ping.mine ? "Ți-ai anunțat gașca" : `${esc(ping.name)} s-a pierdut de gașcă`}</p>
      <p class="m-meta">${ping.mine ? `Le-ai spus că ești la ${esc(where)}. Rămâi acolo dacă poți.` : `Ultimul loc: ${esc(where)}.`}</p>
      <div class="m-btns">
        ${!ping.mine && ping.spot ? `<button type="button" class="m-btn" data-act="sq-go" data-id="${esc(ping.spot)}">${ico("route", 16)}Arată drumul</button>` : ""}
        <button type="button" class="m-btn is-ghost" data-act="sq-found">${ping.mine ? "M-au găsit" : "L-am găsit"}</button>
      </div></article>`];
  }
  const alertKey = () => data?.ping && !data.ping.mine && Date.now() - data.ping.at < 2 * 3600 * 1000 ? "squad:" + data.ping.id : "";

  /* Prietenii pe harta telefonului: inițiala lor în locul ales; mai mulți în același loc stau unul lângă altul. */
  function mapDots() {
    if (!data) return "";
    const byspot = new Map();
    for (const member of data.members) {
      if (member.me || !member.sharing || !phone.spots[member.spot]) continue;
      if (!byspot.has(member.spot)) byspot.set(member.spot, []);
      byspot.get(member.spot).push(member);
    }
    return [...byspot].map(([spot, list]) => list.map((member, index) => {
      const place = phone.spots[spot];
      const lost = data.ping && data.ping.uid === member.uid;
      return `<span class="sq-dot${lost ? " is-lost" : ""}" style="--x:${place.x};--y:${place.y};--i:${index}" title="${esc(member.name)} · ${esc(ago(member.at))}">
        ${typeof vsDual !== "undefined" ? vsDual.face(member.name, "is-24") : ""}<small>${esc(member.name.split(" ")[0])}</small></span>`;
    }).join("")).join("");
  }

  /* ---------- acțiuni ---------- */
  async function run(task, done) {
    if (ui.busy) return;
    ui.busy = true; ui.error = "";
    try { await task(); if (done) toast(done); }
    catch (error) { ui.error = error.message; toast(error.message); }
    ui.busy = false;
    await load();
    phone.render();
  }
  async function click(act, target) {
    const id = target.dataset.id;
    if(act.startsWith("sq-local-")) {
      if(act==="sq-local-open")return openLocal();
      if(!peer)return;
      const input=root.querySelector("#sq-local-in"), output=root.querySelector("#sq-local-out"), msg=root.querySelector("#sq-local-msg");
      try {
        if(act==="sq-local-copy") { await navigator.clipboard.writeText(output.value);return toast("Codul a fost copiat."); }
        if(act==="sq-local-send") { if(!peer.send(msg.value))return toast("Nicio conexiune locală activă sau mesaj gol."); localLog.push("→ "+msg.value);localLog=localLog.slice(-30);msg.value="";return updateLocal(); }
        if(act==="sq-local-close") { peer.close();localLog=[];return updateLocal(); }
        if(act==="sq-local-board-enable") {
          const code=vsLocalCRDT.room(root.querySelector("#sq-board-room")?.value);
          if(code.length<4 || code.length>17)return toast("Codul comun trebuie să aibă 4–17 caractere.");
          const room=(typeof festivalModel!=="undefined"&&festivalModel.festival==="nibiru"?"NB-":"BP-")+code;
          board={room,records:vsLocalCRDT.read(room)};peer.syncBoard();return updateLocal();
        }
        if(act==="sq-local-board-post") {
          if(!board)return toast("Activează mai întâi sincronizarea.");
          const input=root.querySelector("#sq-board-note"),text=input?.value.trim();if(!text)return;
          board.records=vsLocalCRDT.merge(board.records,[vsLocalCRDT.note(text)]);vsLocalCRDT.write(board.room,board.records);
          input.value="";peer.syncBoard();return updateLocal();
        }
        if(act==="sq-local-board-clear") { if(board)vsLocalCRDT.clear(board.room);board=null;return updateLocal(); }
        target.disabled=true;
        if(act==="sq-local-offer")output.value=await peer.offer();
        else if(act==="sq-local-answer")output.value=await peer.answer(input.value);
        else if(act==="sq-local-finish") {await peer.finish(input.value);toast("Se încearcă asocierea…");}
      }catch(error){toast(error.message||"Conexiunea locală nu a reușit.");}finally{target.disabled=false;updateLocal();}
      return;
    }
    switch (act) {
      case "sq-create":
        return run(() => api("", { name: root.querySelector("#sq-name")?.value || "", ...here() }), "Gașca e gata. Trimite codul prietenilor.");
      case "sq-join": {
        const code = window.vsSquad?.normalize(root.querySelector("#sq-code")?.value) || "";
        ui.code = code;
        return run(() => api("/" + code + "/join", here()), "Ai intrat în gașcă.");
      }
      case "sq-accept": {
        const code = ui.invite;
        ui.invite = "";
        return run(() => api("/" + code + "/join", here()), "Ai intrat în gașcă.");
      }
      case "sq-decline": ui.invite = ""; return phone.render();
      case "sq-leave":
        if (!data) return;
        return openSheet(`${sheetHead("Ieși din gașcă?", esc(data.name))}
          <p class="m-meta">Nu le mai vezi locul și nu mai primești alertele lor. Poți reveni oricând cu codul ${esc(data.code)}.</p>
          <button type="button" class="m-btn is-red" data-act="sq-leave-yes">Ies din gașcă</button>
          <button type="button" class="m-btn is-ghost" data-act="close">Rămân</button>`);
      case "sq-leave-yes": closeSheet(); return run(() => api("/" + data.code + "/leave"), "Ai ieșit din gașcă.");
      case "sq-sharing": {
        if (!data) return;
        const on = target.getAttribute("aria-checked") !== "true";
        return run(() => api("/" + data.code + "/where", { ...here(), sharing: on }), on ? "Gașca vede unde ești." : "Gașca nu mai vede unde ești.");
      }
      case "sq-alerts": {
        if (!data) return;
        const on = target.getAttribute("aria-checked") !== "true";
        return on ? run(alertsOn, "Gata: află pe loc când cineva din gașcă se pierde.")
          : run(() => api("/" + data.code + "/alerts", { on: false }), "Nu mai primești notificări de la gașcă.");
      }
      case "sq-lost": return lost(phone.here());
      case "sq-found": return run(() => api("/" + data.code + "/found"), "Alerta s-a închis. Ne bucurăm!");
      case "sq-go": closeSheet(); return phone.goToSpot(id);
      case "sq-ar":
        try { await vsWebXRRadar.start(phone.spotName(id)); } catch(error) { toast(error.message||"AR indisponibil."); } return;
      case "sq-share": {
        const url = link(data.code);
        const text = `Intră în gașca mea pe VibeSync: codul ${data.code}`;
        try { if (navigator.share) return await navigator.share({ title: data.name, text, url }); } catch (error) { if (error?.name === "AbortError") return; }
        try { await navigator.clipboard.writeText(`${text} · ${url}`); toast("Linkul a fost copiat."); } catch { toast(`Codul gășcii: ${data.code}`); }
        return;
      }
    }
  }

  /* „Sunt aici” pe hartă: gașca primește noul loc (dacă îl arăți). */
  async function onHere(spot) {
    const meMember = data?.members.find(member => member.me);
    if (!data || !meMember?.share) return;
    try { await api("/" + data.code + "/where", { spot, spotName: phone.spotName(spot), sharing: true }); } catch {}
  }
  /* M-am pierdut: alerta pleacă la toată gașca (și locul tău se actualizează). */
  async function lost(spot) {
    if (!data) {
      if (!user()) return;
      return toast("Nu ești într-o gașcă. Fă-ți una din Mai multe → Gașca mea.");
    }
    return run(async () => {
      await api("/" + data.code + "/where", { spot, spotName: phone.spotName(spot), sharing: true });
      await api("/" + data.code + "/ping", { spot, spotName: phone.spotName(spot) });
    }, "Gașca ta a primit alerta, cu locul tău.");
  }

  /* Live: o alertă nouă de la un prieten → vibrație, mesaj și notificare (dacă telefonul are voie). */
  let timer = 0;
  window.addEventListener("vs-live", event => {
    if (event.detail?.name !== "squad") return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      await load();
      const ping = data?.ping;
      if (ping && !ping.mine && ping.id !== ui.lastPing && Date.now() - ping.at < 10 * 60 * 1000) {
        ui.lastPing = ping.id;
        try { localStorage.setItem("vibesync-squad-ping", ping.id); } catch {}
        buzz([200, 100, 200, 100, 300]);
        toast(`${ping.name} s-a pierdut de gașcă · ${ping.spotName || phone.spotName(ping.spot)}`);
        /* Pe iPhone (aplicația de pe ecranul principal) și pe Android, notificarea de sistem merge doar prin service worker
           (vsPush.notify); new Notification() nu există acolo. În Safari, fără aplicația instalată, rămâne alerta din pagină. */
        const where = ping.spotName || phone.spotName(ping.spot);
        const shown = await window.vsPush?.notify({ title: "VibeSync · Gașca ta", body: `${ping.name} s-a pierdut. Ultimul loc: ${where}.`,
          tag: "squad-" + ping.id, link: "/frontend/mobile.html#harta=" + (ping.spot || "") });
        if (!shown) window.vsInAppAlert?.({ title: `${ping.name} s-a pierdut de gașcă`, body: `Ultimul loc: ${where}.`, action: "Arată drumul", go: () => phone.goToSpot?.(ping.spot) });
      }
      const typing = document.activeElement?.matches?.("input, textarea, select");
      if (!typing && !root.querySelector(".m-sheet")) phone.render(); else phone.renderTabs();
    }, 200);
  });
  try { ui.lastPing = localStorage.getItem("vibesync-squad-ping") || ""; } catch {}

  /* mobile.html#gasca=COD (codul QR al unui prieten): deschide Gașca mea cu invitația. */
  function fromLink() {
    const match = /^#gasca=([A-Za-z0-9-]{4,12})$/.exec(location.hash);
    if (!match) return false;
    history.replaceState(null, "", location.pathname + location.search);
    ui.invite = window.vsSquad?.normalize(match[1]) || match[1].toUpperCase();
    ui.code = ui.invite;
    phone.openSquad();
    return true;
  }
  window.addEventListener("hashchange", fromLink);
  setTimeout(fromLink, 0);
  window.vsAuth?.ready.then(load).then(() => phone.render());
  window.vsAuth?.onChange(() => load().then(() => phone.render()));

  return { view, click, mapDots, alerts, alertKey, onHere, lost, has: () => Boolean(data) };
};
