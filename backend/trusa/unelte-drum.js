"use strict";

/* Trusa de festival: siguranță și drum. Cort și mașină · Modul 3% · Rețeaua fără semnal · Drum sigur · Pierdute și găsite ·
   Detectarea căderii · Apă și odihnă. Cadrul comun: trusa-telefon.js; calculele: nucleu.js. */
window.vsKitTools = window.vsKitTools || {};
(() => {
  const K = vsKit, TOOLS = window.vsKitTools;
  const ago = at => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? "acum" : m < 60 ? `acum ${m} min` : m < 1440 ? `acum ${Math.round(m / 60)} h` : `acum ${Math.round(m / 1440)} zile`; };
  const hour = at => new Date(at).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
  const COMPASS = ["nord", "nord-est", "est", "sud-est", "sud", "sud-vest", "vest", "nord-vest"];

  /* ---------- săgeata spre un loc (cort, mașină, prieten din rețea) ---------- */
  async function guide(h, target, back) {
    let here = null, facing = null, level = null, camera = null, filter = null, fixAt = 0, steps = 0, field = null;
    const read = () => typeof target === "function" ? target() : target;
    const first = read();
    h.draw(`<div class="k-guide"><video playsinline muted hidden></video>
        <div class="k-arrow" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="M50 6 82 88 50 70 18 88Z"/></svg></div>
        <p class="k-huge" id="k-dist" aria-live="polite">…</p><p class="m-lead" id="k-way">Caut GPS-ul…</p></div>
      <p class="m-meta" id="k-fix"></p>
      <button type="button" class="m-btn is-ghost" data-k="guide-camera">${h.ico("camera", 17)}Arată săgeata prin cameră</button>
      <button type="button" class="m-btn is-ghost" data-k="guide-back">Înapoi</button>`);
    const stops = [], stopAll = () => { camera?.getTracks().forEach(track => track.stop()); h.element.classList.remove("is-near"); for (const stop of stops.splice(0)) { try { stop(); } catch { /* deja oprit */ } } };
    h.cleanup(stopAll);
    const arrow = h.$(".k-arrow"), dist = h.$("#k-dist"), way = h.$("#k-way"), info = h.$("#k-fix");
    const paint = () => {
      const to = read();
      if (!here || !to || !dist.isConnected) return;
      const d = K.distance(here, to), angle = K.bearing(here, to), slack = Math.max(8, (here.accuracy + (to.accuracy || 10)) / 2);
      const near = d < slack;
      dist.textContent = K.metersText(d);
      h.element.classList.toggle("is-near", near);
      const side = facing === null ? null : K.turn(facing, angle);
      arrow.style.transform = `rotate(${side === null ? angle : side}deg)`;
      way.textContent = near ? `Ai ajuns: ${to.name}. Uită-te în jur.`
        : side === null ? `Mergi spre ${COMPASS[Math.round(angle / 45) % 8]} (săgeata arată față de nord)`
        : Math.abs(side) < 20 ? "Drept înainte" : Math.abs(side) > 150 ? "Întoarce-te" : side > 0 ? "Ia-o la dreapta" : "Ia-o la stânga";
      const magnetic = field !== null && to.field && d < 40 ? (Math.abs(field - to.field) < 5 ? " · câmpul magnetic se potrivește" : "") : "";
      info.textContent = `Precizie: ±${Math.round(slack)} m${steps ? ` · ${steps} pași urmăriți` : ""}${magnetic}${to.at ? ` · locul e de ${ago(to.at)}` : ""}${level !== null && to.pressure ? ` · ${Math.abs(K.heightBetween(to.pressure, level)).toFixed(0)} m diferență de înălțime` : ""}`;
      if (near && !paint.done) { paint.done = true; h.vibrate(200); }
    };
    /* GPS-ul și pașii, împreună: între două măsurători, filtrul Kalman mută punctul cu fiecare pas, în direcția telefonului. */
    stops.push(h.gps(p => { filter ||= K.tracker(p); if (fixAt) filter.wait((Date.now() - fixAt) / 1000); fixAt = Date.now(); filter.fix(p, Math.max(3, p.accuracy)); here = filter.place; paint(); }, message => { if (way.isConnected && !here) way.textContent = message; }));
    stops.push(await h.heading((deg, ut) => { facing = deg; if (ut) field = ut; paint(); }));
    const step = K.stepDetector();
    await h.motion(({ full, at }) => { const length = step(full, at); if (!length || !filter || facing === null) return; steps++; filter.step(length, facing); here = filter.place; paint(); }).then(stop => stops.push(stop), () => { /* fără senzor de mișcare: doar GPS */ });
    if (h.native?.on) { stops.push(h.native.listen("pressure", data => { level = data.hpa; }), () => h.native.ask("pressure.stop").catch(() => {})); h.native.ask("pressure.start").catch(() => {}); }
    const timer = setInterval(paint, 2000);
    stops.push(() => clearInterval(timer), await h.awake());
    h.act({ "guide-back": () => { stopAll(); back(); },
      "guide-camera": async button => {
        const video = h.$("video");
        camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).catch(() => { throw new Error("Nu am voie la cameră."); });
        video.srcObject = camera; video.hidden = false; await video.play(); h.$(".k-guide").classList.add("has-camera"); button.hidden = true;
      } });
    if (!first) way.textContent = "Locul nu mai e disponibil.";
  }

  TOOLS.cort = { title: "Cort și mașină", icon: "pin", group: "drum", tone: "#f1c573", offline: true, text: "Salvezi locul, apoi o săgeată te duce înapoi noaptea",
    open(h, direct) {
      const KIND = { cort: "Cortul", masina: "Mașina", alt: "Locul" };
      const list = () => h.store.get("locuri", []);
      const draw = () => {
        const places = list();
        h.draw(`<p class="m-lead">Stai lângă cort sau mașină și salvează locul. GPS-ul merge și fără internet.</p>
          <div class="k-two"><button type="button" class="m-btn" data-k="save" data-kind="cort">Sunt la cort</button><button type="button" class="m-btn is-ghost" data-k="save" data-kind="masina">Sunt la mașină</button></div>
          <button type="button" class="m-btn is-ghost" data-k="save" data-kind="alt">Salvează alt loc</button>
          <div id="k-save"></div>
          <div class="m-stack">${places.map((p, i) => `<article class="m-card"><div class="m-row"><div><p class="m-name">${h.esc(p.name)}</p><p class="m-meta">${ago(p.at)} · ±${Math.round(p.accuracy)} m</p></div>
            <button type="button" class="m-btn is-small" data-k="go" data-i="${i}">${h.ico("compass", 16)}Du-mă</button></div>
            <button type="button" class="k-link" data-k="del" data-i="${i}">Șterge</button></article>`).join("") || '<p class="m-meta">Niciun loc salvat încă.</p>'}</div>`);
      };
      h.act({
        save: async button => {
          const kind = button.dataset.kind, box = h.$("#k-save"), fixes = [];
          h.body.querySelectorAll('[data-k="save"]').forEach(b => { b.disabled = true; });
          box.innerHTML = '<article class="m-card is-hero"><p class="m-name" role="status">Stau pe loc și măsor… rămâi lângă el 8 secunde.</p></article>';
          let pressure = 0, field = 0, problem = "";
          const stopField = await h.heading((deg, ut) => { if (ut) field = field ? field * .9 + ut * .1 : ut; });
          const stopPressure = h.native?.on ? h.native.listen("pressure", d => { pressure = d.hpa; }) : () => {};
          if (h.native?.on) h.native.ask("pressure.start").catch(() => {});
          const stop = h.gps(p => { fixes.push(p); const t = box.querySelector("p"); if (t) t.textContent = `Măsor… precizie ±${Math.round(Math.min(...fixes.map(f => f.accuracy)))} m`; }, m => { problem = m; });
          h.cleanup(stop);
          for (let i = 0; i < 24 && h.alive(); i++) { await new Promise(r => setTimeout(r, 1000)); if (i >= 7 && fixes.length) break; }
          stop(); stopPressure(); stopField(); if (h.native?.on) h.native.ask("pressure.stop").catch(() => {});
          const place = K.averageFix(fixes);
          if (!h.alive()) return;
          if (!place) { draw(); throw new Error(problem || "GPS-ul nu a prins. Mai încearcă sub cerul liber."); }
          const same = list().filter(p => p.kind === kind).length;
          h.store.set("locuri", [{ ...place, kind, name: KIND[kind] + (kind === "alt" ? ` ${same + 1}` : ""), at: Date.now(), pressure, field: Math.round(field) }, ...(kind === "alt" ? list() : list().filter(p => p.kind !== kind))].slice(0, 12));
          h.vibrate(60); h.toast("Loc salvat pe telefon."); draw();
        },
        go: button => guide(h, list()[Number(button.dataset.i)], draw),
        del: button => { h.store.set("locuri", list().filter((_, i) => i !== Number(button.dataset.i))); draw(); },
      });
      if (direct === "cort" && list()[0]) return guide(h, list()[0], draw);
      draw();
    } };

  /* ---------- Modul 3%: ecran negru, doar ce e vital ---------- */
  TOOLS.baterie = { title: "Modul 3%", icon: "bolt", group: "drum", tone: "#ff8a5c", offline: true, text: "Ecran negru cu biletul, cortul și SOS, când moare bateria",
    async open(h) {
      const ticket = h.phone.ticket(), place = h.store.get("locuri", [])[0];
      let battery = null;
      try { battery = await navigator.getBattery?.(); } catch { /* browserul nu spune */ }
      document.documentElement.classList.add("k-low");
      h.cleanup(() => document.documentElement.classList.remove("k-low"));
      window.vsRouteTracker?.stop?.();
      if (h.native?.on) { h.native.ask("screen", { level: .02 }).catch(() => {}); h.cleanup(() => h.native.ask("screen", { level: -1 }).catch(() => {}));
        /* Rămâne doar Bluetooth-ul de consum mic: telefonul încă poate fi găsit, dar nu mai caută alte telefoane. */
        if (h.mesh?.on) { h.native.ask("mesh.power", { low: true }).catch(() => {}); h.cleanup(() => h.native.ask("mesh.power", { low: false }).catch(() => {})); } }
      const draw = () => {
        const level = battery ? Math.round(battery.level * 100) : null;
        h.draw(`<div class="k-night"><p class="k-clock" id="k-clock">${hour(Date.now())}</p><p class="m-meta">${level === null ? "Baterie: vezi sus, în bara telefonului" : `Baterie ${level}%${battery.charging ? " · se încarcă" : ""}`}</p>
          <button type="button" class="k-dark is-sos" data-k="sos">SOS</button>
          <button type="button" class="k-dark" data-k="ticket">Biletul de intrare</button>
          <button type="button" class="k-dark" data-k="tent" ${place ? "" : "disabled"}>${place ? `Drumul la ${h.esc(place.name.toLowerCase())}` : "Niciun loc salvat"}</button>
          <div id="k-ticket"></div>
          <p class="m-meta">Aplicația a oprit animațiile, hărțile și jurnalul GPS. Ca să ții mai mult, pornește și economisirea din telefon${h.native?.on ? "" : " și scade luminozitatea"}.</p></div>`);
      };
      draw();
      const timer = setInterval(() => { const clock = h.$("#k-clock"); if (clock) clock.textContent = hour(Date.now()); }, 20000);
      h.cleanup(() => clearInterval(timer));
      if (battery) { battery.addEventListener("levelchange", draw); h.cleanup(() => battery.removeEventListener("levelchange", draw)); }
      h.act({
        sos: () => { h.close(); h.phone.openSos(); },
        ticket: () => { const box = h.$("#k-ticket"); if (box.firstChild) { box.innerHTML = ""; return; } if (ticket) h.qr(box, ticket.id, "Codul QR al biletului"); else box.innerHTML = '<p class="m-meta">Nu ai un bilet în contul de pe telefonul ăsta.</p>'; },
        tent: () => h.open("cort", "cort"),
      });
    } };

  /* ---------- Rețeaua fără semnal ---------- */
  TOOLS.retea = { title: "Rețea fără semnal", icon: "signal", group: "drum", tone: "#67e5dc", android: true, text: "Mesaje și SOS din telefon în telefon, prin Bluetooth",
    open(h) {
      const mesh = h.mesh;
      if (!mesh?.available) {
        h.draw(`<p class="m-lead">Telefoanele VibeSync din jur se leagă direct între ele, iar mesajul tău sare din telefon în telefon până ajunge la gașcă sau la un telefon cu semnal.</p>
          <article class="m-card is-hero"><p class="m-name">Merge în aplicația Android</p><p class="m-meta">Browserul nu are voie să folosească Bluetooth-ul așa. Deschide VibeSync din aplicația Android ca s-o pornești.</p></article>
          <article class="m-card"><p class="m-name">În browser, fără internet</p><p class="m-meta">SOS-ul se păstrează pe telefon și pleacă singur când revine semnalul. Pe același Wi-Fi poți deschide canalul local din Gașca mea.</p>
          <button type="button" class="m-btn is-ghost" data-k="squad">Deschide Gașca mea</button></article>`);
        return h.act({ squad: () => { h.close(); h.phone.openSquad(); } });
      }
      let hot = "", typing = "";
      const draw = () => {
        const s = mesh.state, squad = mesh.squad(), near = mesh.nearby();
        typing = h.$("#k-msg")?.value ?? typing;
        const focused = document.activeElement?.id === "k-msg";
        const friends = Object.entries(s.friends).sort((a, b) => b[1].at - a[1].at);
        h.draw(`<article class="m-card ${s.on ? "is-hero" : ""}"><div class="m-row"><div><p class="m-name">${s.on ? (s.peers ? `Legat cu ${s.peers} ${s.peers === 1 ? "telefon" : "telefoane"}` : "Caut telefoane în jur…") : "Rețeaua e oprită"}</p>
            <p class="m-meta">${s.error ? h.esc(s.error) : s.on ? `${near.length} ${near.length === 1 ? "auzit" : "auzite"} prin Bluetooth${s.carried ? ` · ai dus ${s.carried} SOS la server` : ""}` : "Consumă mai multă baterie. Merge și cu ecranul stins."}</p></div>
            <button type="button" class="m-btn is-small ${s.on ? "is-ghost" : ""}" data-k="toggle">${s.on ? "Oprește" : "Pornește"}</button></div></article>
          ${squad ? `<article class="m-card"><span class="m-label">${h.esc(squad.name)} · criptat cu codul gășcii</span>
            <div class="k-chat" aria-live="polite">${s.messages.map(m => `<p class="${m.mine ? "is-mine" : ""}"><b>${h.esc(m.mine ? "Tu" : m.n)}</b> ${h.esc(m.t)} <small>${hour(m.at)}</small></p>`).join("") || '<p class="m-meta">Niciun mesaj încă.</p>'}</div>
            <form class="k-inline" data-k-form="chat"><input id="k-msg" name="text" maxlength="200" placeholder="Scrie gășcii" autocomplete="off" ${s.on ? "" : "disabled"}><button type="submit" class="m-btn is-small" ${s.on ? "" : "disabled"}>${h.ico("send", 16)}</button></form>
            <button type="button" class="m-btn is-ghost" data-k="place" ${s.on ? "" : "disabled"}>${h.ico("pin", 16)}Trimite gășcii locul meu</button></article>`
          : `<article class="m-card"><p class="m-name">Ca să vorbiți, intrați în aceeași gașcă</p><p class="m-meta">Mesajele se criptează cu codul gășcii. SOS-ul merge și fără gașcă.</p><button type="button" class="m-btn is-ghost" data-k="squad">Deschide Gașca mea</button></article>`}
          ${friends.length ? `<h2 class="m-label">Prieteni găsiți</h2>${friends.map(([id, f]) => { const close = s.near[f.beacon]; const live = close && Date.now() - close.at < 20000; return `<article class="m-card"><div class="m-row"><div><p class="m-name">${h.esc(f.name)}</p>
            <p class="m-meta">loc de ${ago(f.at)}${live ? ` · semnal ${close.distance < 3 ? "foarte aproape" : close.distance < 12 ? "cald" : "rece"} (~${Math.round(close.distance)} m)` : ""}</p></div><button type="button" class="m-btn is-small" data-k="friend" data-id="${h.esc(id)}">${h.ico("compass", 16)}Du-mă</button></div></article>`; }).join("")}` : ""}
          <p class="m-meta">Raza e de 10–50 m între două telefoane, mai mică în mulțime. Distanțele din Bluetooth sunt aproximative. SOS-ul pornit fără internet pleacă singur pe aici.</p>`);
        const input = h.$("#k-msg");
        if (input && typing) { input.value = typing; }
        if (input && focused) input.focus({ preventScroll: true });
        const chat = h.$(".k-chat"); if (chat) chat.scrollTop = chat.scrollHeight;
      };
      let queued = 0;
      const later = () => { if (hot) return; clearTimeout(queued); queued = setTimeout(() => h.alive() && !hot && draw(), 250); };
      window.addEventListener("vs-mesh", later); h.cleanup(() => { clearTimeout(queued); window.removeEventListener("vs-mesh", later); });
      h.act({
        toggle: async button => { button.disabled = true; try { await (mesh.on ? mesh.stop() : mesh.start()); } finally { draw(); } },
        chat: async ({ text }) => { await mesh.chat(text); typing = ""; const input = h.$("#k-msg"); if (input) input.value = ""; draw(); },
        place: async () => { await mesh.sharePlace(); h.toast("Locul tău a plecat către gașcă."); },
        squad: () => { h.close(); h.phone.openSquad(); },
        friend: button => { hot = button.dataset.id; return guide(h, () => mesh.state.friends[hot], () => { hot = ""; draw(); }); },
      });
      draw();
    } };

  /* ---------- Drum sigur ---------- */
  TOOLS.drum = { title: "Drum sigur", icon: "shield", group: "drum", tone: "#7df0b4", text: "Pleci spre camping sau gară împreună cu alții",
    open(h) {
      const TO = ["Camping", "Gara Costinești", "Stația de autobuz", "Parcare", "Taxi", "Altundeva"];
      let walks = null, error = "", form = false, sharing = null, places = [], me = null;
      const stopShare = () => { sharing?.stop(); sharing = null; places = []; };
      h.cleanup(stopShare);
      /* Cine nu a apăsat „Am ajuns” la 40 de minute de la plecare apare cu semnul întrebării. */
      const late = w => Date.now() > w.leaveAt + 40 * 60e3;
      const load = async () => { try { walks = await h.api("/api/walks"); error = ""; } catch (e) { error = e.message; } };
      const draw = () => {
        if (form) return h.draw(`<form class="k-form" data-k-form="create"><label>Unde mergeți<select name="to">${TO.map(t => `<option>${t}</option>`).join("")}</select></label>
            <label>De unde plecați<input name="from" maxlength="60" required value="${h.esc(h.phone.spotName(h.phone.here()))}"></label>
            <label>Peste cât timp<select name="after">${[[10, "10 minute"], [20, "20 de minute"], [30, "30 de minute"], [60, "o oră"], [120, "2 ore"]].map(([v, t]) => `<option value="${v}" ${v === 20 ? "selected" : ""}>${t}</option>`).join("")}</select></label>
            <label>Cum vă recunoașteți<input name="note" maxlength="120" placeholder="ex. lângă food truck-ul roșu"></label>
            <button type="submit" class="m-btn">Anunță plecarea</button><button type="button" class="m-btn is-ghost" data-k="list">Renunță</button></form>`);
        h.draw(`<p class="m-lead">Nu pleca singur noaptea. Alege un grup sau anunță tu o plecare.</p>
          <button type="button" class="m-btn" data-k="new">${h.ico("plus", 17)}Plec și eu, caut oameni</button>
          ${error ? `<p class="m-meta">${h.esc(error)}</p>` : walks === null ? '<p class="m-meta">Se încarcă…</p>' : walks.map(w => `<article class="m-card ${w.joined ? "is-hero" : ""}">
            <div class="m-row"><p class="m-big">${h.esc(w.to)}</p><span class="m-time">${hour(w.leaveAt)}</span></div>
            <p class="m-meta">Plecare: ${h.esc(w.from)}${w.note ? ` · ${h.esc(w.note)}` : ""}</p>
            <p class="m-meta">${w.people.map(p => h.esc(p.name) + (p.arrived ? " ✓" : late(w) ? " (încă nu a confirmat)" : "")).join(", ")} · ${w.people.length} din 8</p>
            ${w.joined && w.people.some(p => p.me && !p.arrived) ? `<label class="k-switch"><span><b>Arată-le locul meu până ajung</b><small>Îl vede doar grupul, cel mult 3 ore</small></span><input type="checkbox" data-k="share" data-id="${w.id}" ${sharing?.id === w.id ? "checked" : ""}></label>
              ${sharing?.id === w.id ? places.filter(p => !p.me && Date.now() - p.at < 10 * 60e3).map(p => `<p class="m-teal">${h.esc(w.names?.[p.uid] || "Cineva")}: ${me ? `la ${K.metersText(K.distance(me, p))} de tine` : "pe drum"} · ${ago(p.at)}</p>`).join("") : ""}` : ""}
            ${w.joined ? `<div class="k-two"><button type="button" class="m-btn is-small" data-k="arrived" data-id="${w.id}" ${w.people.some(p => p.me && p.arrived) ? "disabled" : ""}>Am ajuns</button><button type="button" class="m-btn is-small is-ghost" data-k="leave" data-id="${w.id}">Ies din grup</button></div>`
              : `<button type="button" class="m-btn is-small" data-k="join" data-id="${w.id}" ${w.people.length >= 8 ? "disabled" : ""}>Merg cu ei</button>`}</article>`).join("") || '<p class="m-meta">Niciun grup acum. Fii primul.</p>'}
          <p class="m-meta">Grupurile le văd doar oamenii cu cont VibeSync, cu prenumele. Un cont nu e o garanție: întâlniți-vă într-un loc luminat și spune-i unui prieten că pleci.</p>`);
      };
      const change = action => async button => { await h.api(`/api/walks/${button.dataset.id}/${action}`, { method: "POST" }); await load(); draw(); };
      h.act({
        new: () => { if (!h.user()) return h.login("La drum sigur vin doar oameni cu cont. Intră în cont ca să te vadă grupul."); form = true; draw(); },
        list: () => { form = false; draw(); },
        create: async data => { await h.api("/api/walks", { method: "POST", body: { ...data, leaveAt: Date.now() + Number(data.after) * 60e3 } }); form = false; h.toast("Plecarea e anunțată."); await load(); draw(); },
        join: change("join"), leave: async b => { stopShare(); await change("leave")(b); }, arrived: async b => { stopShare(); await change("arrived")(b); h.toast("Bun. Grupul vede că ai ajuns."); },
        share: b => {
          if (!b.checked) { stopShare(); return draw(); }
          const id = b.dataset.id; let sent = 0;
          const stop = h.gps(async p => {
            me = p; if (Date.now() - sent < 20000) return; sent = Date.now();
            try { await h.api(`/api/walks/${id}/place`, { method: "POST", body: p }); places = await h.api("/api/walks/" + id); if (h.alive() && !form) draw(); } catch { /* data viitoare */ }
          }, m => h.toast(m));
          sharing = { id, stop }; draw();
        },
      });
      /* La 40 de minute de la plecare, cine a uitat să confirme e întrebat. */
      const remind = setInterval(() => { const w = (walks || []).find(x => x.joined && late(x) && x.people.some(p => p.me && !p.arrived)); if (w) { h.vibrate(200); h.toast(`Ai ajuns la ${w.to}? Apasă „Am ajuns”.`); } }, 120000);
      h.cleanup(() => clearInterval(remind));
      const live = async event => { if (event.detail?.name === "walks" && !form) { await load(); if (h.alive()) draw(); } };
      window.addEventListener("vs-live", live); h.cleanup(() => window.removeEventListener("vs-live", live));
      draw();
      if (!h.user()) { error = "Intră în cont ca să vezi grupurile."; return draw(); }
      return load().then(() => h.alive() && draw());
    } };

  /* ---------- Pierdute și găsite ---------- */
  TOOLS.pierdute = { title: "Pierdute și găsite", icon: "eye", group: "drum", tone: "#d9a6ff", text: "Anunțuri cu obiecte și telefonul tău, căutat prin Bluetooth",
    open(h) {
      let items = null, kind = "found", error = "", beacons = null, openItem = null, mail = [], form = "";
      const load = async () => { try { items = await h.api("/api/lost"); error = ""; } catch (e) { error = e.message; } };
      const loadBeacons = async () => { if (!h.user()) return; try { beacons = await h.api("/api/beacons"); } catch { beacons = null; } };
      const phoneCard = () => {
        const mine = beacons?.[0], seen = mine?.sightings?.[0];
        return `<article class="m-card"><p class="m-name">Telefonul meu</p>${mine ? `
            <p class="m-meta">${mine.lost ? "Declarat pierdut. Telefoanele cu aplicația Android îl caută." : "Înscris. Dacă îl pierzi, intră în cont de pe alt telefon și declară-l pierdut aici."}</p>
            ${mine.lost ? (seen ? `<p class="m-teal">Auzit ${ago(seen.at)}, la ±${Math.round(seen.accuracy + 15)} m</p><button type="button" class="m-btn is-small" data-k="seen">${h.ico("compass", 16)}Du-mă acolo</button>` : '<p class="m-meta">Nu l-a auzit nimeni încă.</p>') : ""}
            <button type="button" class="m-btn is-small ${mine.lost ? "is-ghost" : "is-red"}" data-k="lostphone" data-id="${mine.id}" data-lost="${mine.lost ? "" : "1"}">${mine.lost ? "L-am găsit" : "Mi-am pierdut telefonul"}</button>`
          : `<p class="m-meta">În aplicația Android, telefonul primește un cod Bluetooth. Dacă îl pierzi, alte telefoane VibeSync îl pot auzi. Merge doar cât rețeaua fără semnal e pornită pe el.</p>
            ${h.native?.on ? '<button type="button" class="m-btn is-small" data-k="register">Înscrie telefonul ăsta</button>' : ""}`}</article>`;
      };
      const draw = () => {
        if (form) return h.draw(`<form class="k-form" data-k-form="create"><p class="m-name">${form === "found" ? "Am găsit ceva" : "Am pierdut ceva"}</p>
            <label>Ce anume<input name="what" required minlength="3" maxlength="60" placeholder="${form === "found" ? "ex. chei cu breloc roșu" : "ex. rucsac negru"}"></label>
            <label>Unde<select name="spot">${Object.entries(h.phone.spots).map(([id, s]) => `<option value="${id}" ${id === h.phone.here() ? "selected" : ""}>${h.esc(s.name)}</option>`).join("")}</select></label>
            <label>Detalii<input name="note" maxlength="160" placeholder="${form === "found" ? "Nu scrie tot: cere-i celuilalt să-l descrie" : "ora, semne, ce e înăuntru"}"></label>
            <button type="submit" class="m-btn">Publică anunțul</button><button type="button" class="m-btn is-ghost" data-k="list">Renunță</button></form>`);
        if (openItem) {
          const item = openItem, threads = [...new Set(mail.map(m => m.other))], to = item.mine ? threads : [item.uid];
          return h.draw(`<article class="m-card is-hero"><span class="m-label">${item.kind === "found" ? "Găsit" : "Pierdut"} · ${ago(item.at)}</span><p class="m-big">${h.esc(item.what)}</p><p class="m-meta">${h.esc(item.spotName)}${item.note ? ` · ${h.esc(item.note)}` : ""}</p>
              ${item.mine ? '<button type="button" class="m-btn is-small" data-k="done">S-a rezolvat, închide anunțul</button>' : ""}</article>
            ${to.map(uid => `<article class="m-card"><div class="k-chat">${mail.filter(m => m.other === uid).map(m => `<p class="${m.mine ? "is-mine" : ""}"><b>${h.esc(m.mine ? "Tu" : m.name)}</b> ${h.esc(m.text)}</p>`).join("") || `<p class="m-meta">Scrie-i lui ${h.esc(item.name)}. Mesajul îl vede doar el.</p>`}</div>
              <form class="k-inline" data-k-form="send"><input type="hidden" name="to" value="${h.esc(uid)}"><input name="text" required maxlength="200" placeholder="Mesaj" autocomplete="off"><button type="submit" class="m-btn is-small">${h.ico("send", 16)}</button></form></article>`).join("") || '<p class="m-meta">Nu ți-a scris nimeni încă.</p>'}
            <p class="m-meta">Predarea se face cel mai sigur la punctul de informații.</p><button type="button" class="m-btn is-ghost" data-k="list">Înapoi la listă</button>`);
        }
        const shown = (items || []).filter(i => i.kind === kind);
        h.draw(`<div class="k-two"><button type="button" class="m-btn" data-k="add" data-kind="lost">Am pierdut</button><button type="button" class="m-btn is-ghost" data-k="add" data-kind="found">Am găsit</button></div>
          <div class="m-chips" role="group" aria-label="Ce vezi"><button type="button" class="m-chip" data-k="tab" data-kind="found" aria-pressed="${kind === "found"}">Găsite</button><button type="button" class="m-chip" data-k="tab" data-kind="lost" aria-pressed="${kind === "lost"}">Pierdute</button></div>
          ${error ? `<p class="m-meta">${h.esc(error)}</p>` : items === null ? '<p class="m-meta">Se încarcă…</p>' : `<div class="m-stack">${shown.map(i => `<button type="button" class="m-card k-row" data-k="item" data-id="${i.id}"><span class="m-name">${h.esc(i.what)}</span><span class="m-meta">${h.esc(i.spotName)} · ${ago(i.at)}${i.mine ? " · anunțul tău" : ""}</span></button>`).join("") || `<p class="m-meta">Niciun obiect ${kind === "found" ? "găsit" : "pierdut"} acum.</p>`}</div>`}
          ${phoneCard()}`);
      };
      const readMail = async () => { mail = h.user() ? await h.api("/api/lostmail/" + openItem.id).catch(() => []) : []; };
      h.act({
        tab: b => { kind = b.dataset.kind; draw(); },
        add: b => { if (!h.user()) return h.login("Ca să-ți poată răspunde cineva, intră în cont."); form = b.dataset.kind; draw(); },
        list: () => { form = ""; openItem = null; draw(); },
        create: async data => { await h.api("/api/lost", { method: "POST", body: { ...data, kind: form, spotName: h.phone.spotName(data.spot) } }); kind = form; form = ""; h.toast("Anunțul e publicat."); await load(); draw(); },
        item: async b => { if (!h.user()) return h.login("Intră în cont ca să scrii celui care a pus anunțul."); openItem = items.find(i => i.id === b.dataset.id); mail = []; draw(); await readMail(); if (openItem) draw(); },
        send: async (data, element) => { await h.api(`/api/lost/${openItem.id}/message`, { method: "POST", body: data }); element.reset(); await readMail(); draw(); },
        done: async () => { await h.api(`/api/lost/${openItem.id}/close`, { method: "POST" }); openItem = null; await load(); draw(); },
        register: async () => { if (!h.user()) return h.login("Intră în cont ca să poți găsi telefonul de pe altul."); const { beacon } = await h.native.ask("mesh.state"); if (!beacon) throw new Error("Pornește o dată rețeaua fără semnal, apoi înscrie telefonul."); await h.api(`/api/beacons/${beacon}`, { method: "POST", body: { label: "Telefonul meu" } }); await loadBeacons(); draw(); },
        lostphone: async b => { await h.api(`/api/beacons/${b.dataset.id}/lost`, { method: "POST", body: { lost: Boolean(b.dataset.lost) } }); await loadBeacons(); draw(); },
        seen: () => { const s = beacons[0].sightings[0]; return guide(h, { ...s, name: "telefonul tău", accuracy: s.accuracy + 15 }, draw); },
      });
      draw();
      return Promise.all([load(), loadBeacons()]).then(() => h.alive() && !form && !openItem && draw());
    } };

  /* ---------- Detectarea căderii ---------- */
  let fallStop = null;
  TOOLS.cadere = { title: "Detectarea căderii", icon: "alert", group: "drum", tone: "#ff5a6e", offline: true, text: "Dacă ai căzut și nu răspunzi, deschide singur SOS-ul",
    open(h) {
      const set = () => h.store.get("cadere", { on: false, auto: false });
      const draw = () => { const s = set(); h.draw(`<p class="m-lead">Telefonul recunoaște o cădere: plutire scurtă, izbitură, apoi nemișcare. Te întreabă dacă ești bine, 20 de secunde.</p>
        <label class="k-switch"><span><b>Urmărește căderile</b><small>Merge cât aplicația e deschisă pe ecran</small></span><input type="checkbox" data-k="on" ${s.on && fallStop ? "checked" : ""}></label>
        <label class="k-switch"><span><b>Trimite singur SOS dacă nu răspund</b><small>Altfel doar sună și deschide ecranul SOS</small></span><input type="checkbox" data-k="auto" ${s.auto ? "checked" : ""}></label>
        <button type="button" class="m-btn is-ghost" data-k="test">Vezi cum arată întrebarea</button>
        <p class="m-meta">Poate greși: un telefon scăpat pe jos seamănă cu o cădere, iar o leșinare lentă nu se vede. Nu înlocuiește 112.</p>`); };
      h.act({
        on: async b => { h.store.set("cadere", { ...set(), on: b.checked }); if (b.checked) { try { await TOOLS.cadere.start(); } catch (e) { h.store.set("cadere", { ...set(), on: false }); draw(); throw e; } } else { fallStop?.(); fallStop = null; } draw(); },
        auto: b => { h.store.set("cadere", { ...set(), auto: b.checked }); },
        test: () => { h.close(); ask(true); },
      });
      draw();
    } };
  let ask = () => {};
  TOOLS.cadere.background = (kit, phone, { motion, vibrate, store }) => {
    let box = null, levels = [];
    /* Barometrul din telefon (aplicația Android) confirmă căderea: presiunea de acum față de cea de dinainte. */
    const dropped = () => { const now = Date.now(), old = levels.filter(([t]) => now - t > 9000 && now - t < 16000).map(([, p]) => p), fresh = levels.filter(([t]) => now - t < 4000).map(([, p]) => p), avg = l => l.reduce((a, b) => a + b, 0) / l.length; return old.length > 3 && fresh.length > 3 ? -K.heightBetween(avg(old), avg(fresh)) : 0; };
    ask = (test = false) => {
      if (box) return;
      const drop = test ? 0 : dropped();
      let left = drop > .7 ? 12 : 20;
      box = document.createElement("div"); box.className = "k-fall"; box.setAttribute("role", "alertdialog"); box.setAttribute("aria-label", "Ești bine?");
      box.innerHTML = `<p class="k-huge">Ești bine?</p><p class="m-lead" aria-live="assertive"></p>${drop > .7 ? `<p class="m-meta">Barometrul arată o coborâre de ${drop.toFixed(1).replace(".", ",")} m.</p>` : ""}<button type="button" class="m-btn" data-fall="ok">Sunt bine</button><button type="button" class="m-btn is-red" data-fall="sos">Am nevoie de ajutor</button>`;
      phone.root.append(box);
      const line = box.querySelector(".m-lead"), end = () => { clearInterval(timer); box?.remove(); box = null; };
      const tick = () => {
        const auto = store.get("cadere", {}).auto && !test;
        line.textContent = `${test ? "Probă. " : ""}${auto ? "Trimit SOS" : "Deschid SOS"} în ${left} s`;
        vibrate(400);
        if (left-- > 0) return;
        end();
        if (test) return phone.toast("Proba s-a terminat. Nu s-a trimis nimic.");
        if (auto) phone.sendSos("aid"); else phone.openSos();
      };
      const timer = setInterval(tick, 1000); tick();
      box.addEventListener("click", event => { const pick = event.target.closest("[data-fall]")?.dataset.fall; event.stopPropagation(); if (!pick) return; end(); if (pick === "sos") phone.openSos(); });
      box.querySelector("button").focus();
    };
    TOOLS.cadere.start = async () => { if (fallStop) return; const fall = K.fallDetector(), stop = await motion(({ full, at }) => { if (fall(full, at)) ask(); });
      let quiet = () => {};
      if (window.vsNative?.on) { const off = window.vsNative.listen("pressure", d => { levels.push([Date.now(), d.hpa]); if (levels.length > 200) levels = levels.slice(-150); }); window.vsNative.ask("pressure.start").catch(() => {}); quiet = () => { off(); window.vsNative.ask("pressure.stop").catch(() => {}); }; }
      fallStop = () => { stop(); quiet(); }; };
    /* Pornită data trecută: reia singură unde browserul lasă fără o atingere (pe iPhone se pornește din nou de aici). */
    if (store.get("cadere", {}).on) TOOLS.cadere.start().catch(() => {});
  };

  /* ---------- Apă și odihnă ---------- */
  const rest = { since: Date.now(), active: 0, steps: 0, on: null, told: 0 };
  TOOLS.apa = { title: "Apă și odihnă", icon: "water", group: "drum", tone: "#8adcff", offline: true, text: "Îți spune când să bei apă, după cât te-ai mișcat",
    open(h) {
      const draw = () => {
        const heat = h.phone.heat(), sinceWater = (Date.now() - rest.since) / 60000, f = K.fatigue({ activeMinutes: rest.active, sinceWater, heat: heat ?? 24 }), water = h.phone.nearestWater();
        h.draw(`<div class="k-ring" style="--p:${f.score}"><b>${f.score}%</b><span>${{ bine: "Ești bine", curand: "Apă în curând", acum: "Bea apă acum" }[f.level]}</span></div>
          <div class="m-row k-stats"><div><span class="m-label">Dans intens</span><p class="m-big">${Math.round(rest.active)} min</p></div><div><span class="m-label">De la apă</span><p class="m-big">${Math.round(sinceWater)} min</p></div><div><span class="m-label">Se simt</span><p class="m-big">${heat === null ? "—" : heat + "°"}</p></div></div>
          <button type="button" class="m-btn" data-k="drank">Am băut apă</button>
          ${water ? `<button type="button" class="m-btn is-ghost" data-k="water">${h.ico("water", 17)}${h.esc(water.name)} · ${water.walk} min de mers</button>` : ""}
          <label class="k-switch"><span><b>Urmărește mișcarea</b><small>Din accelerometru, cât aplicația e deschisă</small></span><input type="checkbox" data-k="track" ${rest.on ? "checked" : ""}></label>
          <p class="m-meta">E o estimare din mișcare, timp și căldură, nu un sfat medical. Dacă ai amețeli sau greață, oprește-te și mergi la prim ajutor.</p>`);
      };
      h.act({ drank: () => { rest.since = Date.now(); rest.active = 0; h.toast("Bravo. O luăm de la zero."); draw(); }, water: () => { const w = h.phone.nearestWater(); h.close(); h.phone.goToSpot(w.id); },
        track: async b => { if (b.checked) await TOOLS.apa.start(h.motion); else { rest.on?.(); rest.on = null; } draw(); } });
      draw();
      const timer = setInterval(draw, 15000); h.cleanup(() => clearInterval(timer));
    },
    async start(motion) {
      if (rest.on) return;
      const meter = K.hypeMeter(); let last = Date.now();
      rest.on = await motion(({ move, at }) => { const { energy } = meter(move, at); if (energy > 25) rest.active += Math.min(1000, at - last) / 60000; last = at; });
    },
    background(kit, phone, { vibrate }) {
      setInterval(() => {
        if (!rest.on || Date.now() - rest.told < 20 * 60e3) return;
        const f = K.fatigue({ activeMinutes: rest.active, sinceWater: (Date.now() - rest.since) / 60000, heat: phone.heat() ?? 24 });
        if (f.level !== "acum") return;
        rest.told = Date.now(); vibrate(120);
        const water = phone.nearestWater();
        phone.toast(water ? `Bea apă: ${water.name}, la ${water.walk} min.` : "Ai dansat mult. Bea niște apă.");
      }, 30000);
    } };
})();
