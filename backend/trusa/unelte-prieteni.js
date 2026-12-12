"use strict";

/* Trusa de festival: prieteni și bani. Nota comună · Contact rapid · Geamănul muzical · Mesaj în nisip · Scena secretă ·
   oferta Happy Hour. Cadrul comun: trusa-telefon.js; calculele: nucleu.js. */
window.vsKitTools = window.vsKitTools || {};
(() => {
  const K = vsKit, TOOLS = window.vsKitTools;
  const page = () => location.origin + location.pathname;

  /* Cheia cu care telefonul își semnează cheltuielile. Rămâne în browser și nu se poate copia din el. */
  let keys = null;
  function signer() {
    keys ||= new Promise((resolve, reject) => {
      const open = indexedDB.open("vibesync-trusa", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("chei");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result, get = db.transaction("chei").objectStore("chei").get("semnatura");
        get.onerror = () => reject(get.error);
        get.onsuccess = async () => {
          try {
            let pair = get.result;
            if (!pair) {
              pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
              await new Promise((ok, bad) => { const tx = db.transaction("chei", "readwrite"); tx.objectStore("chei").put(pair, "semnatura"); tx.oncomplete = ok; tx.onerror = () => bad(tx.error); });
            }
            resolve({ pair, pub: K.b64(await crypto.subtle.exportKey("raw", pair.publicKey)) });
          } catch (error) { reject(error); }
        };
      };
    });
    return keys;
  }
  const SIGN = { name: "ECDSA", hash: "SHA-256" };
  async function signed(entry) {
    const { pair, pub } = await signer();
    return { ...entry, pub, sig: K.b64(await crypto.subtle.sign(SIGN, pair.privateKey, new TextEncoder().encode(K.entryText(entry)))) };
  }
  /* Din ce primești rămân doar rândurile cu semnătură bună: nimeni nu poate schimba suma altcuiva pe drum. */
  async function verified(list) {
    const out = [];
    for (const entry of (Array.isArray(list) ? list : []).slice(0, 500)) {
      if (!K.validEntry(entry) || typeof entry.pub !== "string" || typeof entry.sig !== "string") continue;
      try {
        const key = await crypto.subtle.importKey("raw", K.unb64(entry.pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        if (await crypto.subtle.verify(SIGN, key, K.unb64(entry.sig), new TextEncoder().encode(K.entryText(entry)))) out.push(entry);
      } catch { /* semnătură stricată */ }
    }
    return out;
  }
  const pack = value => K.b64(new TextEncoder().encode(JSON.stringify(value)));
  const unpack = text => JSON.parse(new TextDecoder().decode(K.unb64(text)));

  /* ---------- Nota comună ---------- */
  TOOLS.nota = { title: "Nota comună", icon: "wallet", group: "prieteni", tone: "#7df0b4", offline: true, text: "Cine a plătit la bar și cine cui dă, fără internet",
    async open(h, received) {
      const read = () => K.mergeBill(h.store.get("nota", [])), save = list => h.store.set("nota", list.slice(-500));
      const people = () => h.store.get("nota-oameni", []);
      let mode = "list", notice = "", nfc = null;
      const stopNfc = () => { if (nfc) { nfc(); nfc = null; h.native.ask("nfc.stop").catch(() => {}); } };
      h.cleanup(stopNfc);
      async function join(list) {
        const good = await verified(list), before = read(), next = K.mergeBill(before, good), bad = (Array.isArray(list) ? list.length : 0) - good.length;
        save(next);
        const names = new Set(people()); for (const e of next) if (!e.del) { names.add(e.payer); e.for.forEach(n => names.add(n)); }
        h.store.set("nota-oameni", [...names].slice(0, 20));
        notice = `${next.length - before.length} ${next.length - before.length === 1 ? "rând nou" : "rânduri noi"} adăugate${bad > 0 ? `, ${bad} respinse (semnătură greșită)` : ""}.`;
      }
      const fromText = async text => { const code = /(?:#nota=)?([\w-]{20,})$/.exec(String(text).trim())?.[1]; if (!code) throw new Error("Asta nu e o notă VibeSync."); let list; try { list = unpack(code); } catch { throw new Error("Nota e tăiată sau stricată. Trimite-o din nou."); } await join(list); mode = "list"; draw(); };
      const chips = (name, list, type, checked) => `<div class="k-names">${list.map(n => `<label><input type="${type}" name="${name}" value="${h.esc(n)}" ${checked ? "checked" : ""}><span>${h.esc(n)}</span></label>`).join("")}</div>`;
      function draw() {
        const all = read(), list = K.activeBill(all), names = people(), debts = K.settle(all);
        if (mode === "add") return h.draw(`<form class="k-form" data-k-form="add"><label>Ce ați luat<input name="what" required maxlength="40" placeholder="ex. 4 beri"></label><label>Cât a costat, în lei<input name="amount" required inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="60"></label>
            <fieldset><legend>Cine a plătit</legend>${chips("payer", names, "radio")}</fieldset><fieldset><legend>Pentru cine</legend>${chips("for", names, "checkbox", true)}</fieldset>
            <button type="submit" class="m-btn">Adaugă</button><button type="button" class="m-btn is-ghost" data-k="list">Renunță</button></form>`);
        if (mode === "send") { h.draw(`<p class="m-lead">Celălalt deschide Nota comună și apasă „Citește codul”. Merge fără internet.</p><div id="k-box"></div><button type="button" class="m-btn is-ghost" data-k="link">Trimite ca link</button>${h.mesh?.on ? '<button type="button" class="m-btn is-ghost" data-k="mesh">Trimite gășcii prin Bluetooth</button>' : ""}${h.native?.on ? `<button type="button" class="m-btn is-ghost" data-k="tap">${nfc ? "Lipiți telefoanele spate în spate…" : "Atinge alt telefon (NFC)"}</button>` : ""}<button type="button" class="m-btn is-ghost" data-k="list">Gata</button>`); return h.qr(h.$("#k-box"), pack(all), "Codul notei comune"); }
        if (mode === "scan") { h.draw('<div id="k-box"></div><button type="button" class="m-btn is-ghost" data-k="list">Renunță</button>'); return h.scan(h.$("#k-box"), text => fromText(text).catch(e => { h.toast(e.message); mode = "list"; draw(); })); }
        h.draw(`${notice ? `<article class="m-card"><p class="m-meta">${h.esc(notice)}</p></article>` : ""}
          ${debts.length ? `<h2 class="m-label">Cine cui dă</h2><div class="m-stack">${debts.map(d => `<article class="m-card is-hero"><div class="m-row"><p class="m-name">${h.esc(d.from)} → ${h.esc(d.to)}</p><span class="m-big">${K.lei(d.amount)}</span></div></article>`).join("")}</div>` : list.length ? '<p class="m-name">Sunteți chit.</p>' : '<p class="m-lead">Scrie cine a plătit, iar la final vezi cine cui dă, cu cât mai puține transferuri.</p>'}
          <form class="k-inline" data-k-form="person"><input name="name" required maxlength="30" placeholder="Adaugă un om" autocomplete="off"><button type="submit" class="m-btn is-small">${h.ico("plus", 16)}</button></form>
          ${names.length ? `<p class="m-meta">În grup: ${names.map(h.esc).join(", ")}</p>` : ""}
          <button type="button" class="m-btn" data-k="add" ${names.length < 2 ? "disabled" : ""}>Adaugă o cheltuială</button>
          <div class="k-two"><button type="button" class="m-btn is-ghost" data-k="send" ${all.length ? "" : "disabled"}>Arată codul</button><button type="button" class="m-btn is-ghost" data-k="scan">Citește codul</button></div>
          <div class="m-stack">${[...list].reverse().map(e => `<article class="m-card"><div class="m-row"><p class="m-name">${h.esc(e.what || "Cheltuială")}</p><span class="m-time">${K.lei(e.amount)}</span></div><p class="m-meta">a plătit ${h.esc(e.payer)} · pentru ${e.for.map(h.esc).join(", ")}</p>${e.pub === mine ? `<button type="button" class="k-link" data-k="del" data-id="${e.id}">Șterge</button>` : ""}</article>`).join("")}</div>
          <p class="m-meta">Fiecare rând e semnat de telefonul care l-a scris. Aplicația doar ține socoteala: banii îi dați voi.</p>`);
        notice = "";
      }
      const mine = (await signer().catch(() => ({ pub: "" }))).pub;
      h.act({
        /* Prin NFC se schimbă ambele note deodată: fiecare telefon o dă pe a lui și o primește pe a celuilalt. */
        tap: async () => { if (nfc) { stopNfc(); return draw(); } await h.native.ask("nfc.start", { text: "VSNOTA|" + pack(read()) }); nfc = h.native.listen("nfc", d => { if (String(d.text).startsWith("VSNOTA|")) { stopNfc(); h.vibrate(80); fromText(d.text.slice(7)).catch(e => h.toast(e.message)); } }); draw(); },
        list: () => { stopNfc(); mode = "list"; draw(); }, send: () => { mode = "send"; draw(); }, scan: () => { mode = "scan"; draw(); },
        link: () => h.share("Nota comună", "Nota noastră de la festival:", `${page()}#nota=${pack(read())}`),
        mesh: async () => { await h.mesh.sendBill(read()); h.toast("Trimisă gășcii."); },
        person: data => { const name = data.name.trim().replace(/\s+/g, " "); if (name) h.store.set("nota-oameni", [...new Set([...people(), name])].slice(0, 20)); draw(); },
        del: async b => { save(K.mergeBill(read(), [await signed({ id: K.hexId(), at: Date.now(), del: b.dataset.id })])); draw(); },
      });
      /* Formularul cheltuielii are mai multe valori cu același nume, deci se citește direct. */
      h.act({ add: async (data, form) => {
        if (!(form instanceof HTMLFormElement)) { mode = "add"; return draw(); }
        const fields = new FormData(form), amount = Math.round(parseFloat(String(data.amount).replace(",", ".")) * 100), entry = { id: K.hexId(), at: Date.now(), payer: String(data.payer || ""), amount, for: fields.getAll("for").map(String), what: data.what.trim() };
        if (!entry.payer) throw new Error("Alege cine a plătit.");
        if (!entry.for.length) throw new Error("Alege pentru cine.");
        if (!K.validEntry(entry)) throw new Error("Verifică suma.");
        save(K.mergeBill(read(), [await signed(entry)])); mode = "list"; draw();
      } });
      const mesh = async event => { await join(event.detail); if (h.alive() && mode === "list") draw(); };
      window.addEventListener("vs-mesh-bill", mesh); h.cleanup(() => window.removeEventListener("vs-mesh-bill", mesh));
      if (received) return fromText(received).catch(e => { draw(); h.toast(e.message); });
      draw();
    } };

  /* ---------- Contact rapid ---------- */
  TOOLS.contact = { title: "Contact rapid", icon: "handoff", group: "prieteni", tone: "#8adcff", offline: true, text: "Dai contactul din cod QR sau atingând telefoanele",
    open(h) {
      const card = () => h.store.get("contact", { name: h.user()?.name || "", phone: "", insta: "" }), friends = () => h.store.get("contacte", []);
      let mode = card().name ? "list" : "edit", nfc = null;
      const squadCode = () => h.mesh?.squad?.()?.code || "";
      const text = c => "VSC1|" + [c.name, c.phone, c.insta, squadCode()].map(v => String(v || "").replace(/\|/g, " ")).join("|");
      const parse = value => { const m = /^VSC1\|([^|]{1,40})\|([^|]{0,20})\|([^|]{0,40})(?:\|([A-Z2-9]{6})?)?$/.exec(value || ""); return m ? { name: m[1], phone: m[2].replace(/[^\d+ ]/g, ""), insta: m[3].replace(/[^\w.]/g, ""), squad: m[4] || "", at: Date.now() } : null; };
      const add = value => { const c = parse(value); if (!c) throw new Error("Asta nu e un contact VibeSync."); h.store.set("contacte", [c, ...friends().filter(f => f.name !== c.name || f.phone !== c.phone)].slice(0, 100)); h.vibrate(60); mode = "list"; draw(); h.toast(`${c.name} e în lista ta.`); };
      const canTag = "NDEFReader" in window;
      function draw() {
        const c = card();
        if (mode === "edit") return h.draw(`<form class="k-form" data-k-form="save"><label>Numele tău<input name="name" required maxlength="40" value="${h.esc(c.name)}"></label><label>Telefon<input name="phone" inputmode="tel" maxlength="20" value="${h.esc(c.phone)}"></label><label>Instagram<input name="insta" maxlength="40" value="${h.esc(c.insta)}" placeholder="fără @"></label>
          <button type="submit" class="m-btn">Salvează</button><p class="m-meta">Rămâne pe telefonul tău. Pleacă doar când arăți codul sau atingi telefoanele.</p></form>`);
        if (mode === "scan") { h.draw('<div id="k-box"></div><button type="button" class="m-btn is-ghost" data-k="list">Renunță</button>'); return h.scan(h.$("#k-box"), value => { try { add(value); } catch (e) { mode = "list"; draw(); h.toast(e.message); } }); }
        h.draw(`<article class="m-card k-center"><p class="m-name">${h.esc(c.name)}</p><div id="k-box"></div><button type="button" class="k-link" data-k="edit">Schimbă datele</button></article>
          <button type="button" class="m-btn" data-k="scan">${h.ico("camera", 17)}Citește codul altcuiva</button>
          ${h.native?.on ? `<button type="button" class="m-btn is-ghost" data-k="tap">${nfc ? "Lipiți telefoanele spate în spate…" : "Atinge alt telefon (NFC)"}</button>` : canTag ? '<button type="button" class="m-btn is-ghost" data-k="tag">Scrie contactul pe o brățară NFC</button>' : ""}
          <div class="m-stack">${friends().map((f, i) => `<article class="m-card"><div class="m-row"><div><p class="m-name">${h.esc(f.name)}</p><p class="m-meta">${[f.phone, f.insta && "@" + f.insta].filter(Boolean).map(h.esc).join(" · ") || "fără alte date"}</p></div><button type="button" class="m-btn is-small is-ghost" data-k="book" data-i="${i}">În agendă</button></div>${f.squad && f.squad !== squadCode() ? `<button type="button" class="m-btn is-small is-ghost" data-k="join" data-code="${f.squad}">Intră în gașca lui</button>` : ""}</article>`).join("")}</div>`);
        h.qr(h.$("#k-box"), text(c), "Codul contactului tău");
      }
      const stopNfc = () => { if (nfc) { nfc(); nfc = null; h.native.ask("nfc.stop").catch(() => {}); } };
      h.cleanup(stopNfc);
      h.act({
        save: data => { h.store.set("contact", { name: data.name.trim(), phone: data.phone.trim(), insta: data.insta.trim().replace(/^@/, "") }); mode = "list"; draw(); },
        join: b => { h.close(); location.hash = "gasca=" + b.dataset.code; },
        edit: () => { mode = "edit"; draw(); }, scan: () => { mode = "scan"; draw(); }, list: () => { mode = "list"; draw(); },
        tap: async () => { if (nfc) { stopNfc(); return draw(); } await h.native.ask("nfc.start", { text: text(card()) }); nfc = h.native.listen("nfc", d => { try { add(d.text); } catch (e) { h.toast(e.message); } }); draw(); },
        tag: async () => { h.toast("Apropie brățara de spatele telefonului."); await new NDEFReader().write({ records: [{ recordType: "text", data: text(card()) }] }).catch(() => { throw new Error("Nu s-a scris. Verifică dacă NFC-ul e pornit."); }); h.toast("Scris pe brățară."); },
        book: b => {
          const f = friends()[Number(b.dataset.i)], line = v => v.replace(/([\\,;])/g, "\\$1");
          const file = new Blob([`BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${line(f.name)}\r\n${f.phone ? `TEL;TYPE=CELL:${f.phone}\r\n` : ""}${f.insta ? `URL:https://instagram.com/${f.insta}\r\n` : ""}NOTE:VibeSync\r\nEND:VCARD\r\n`], { type: "text/vcard" });
          if (h.native?.on) return h.native.ask("contact", { name: f.name, phone: f.phone });
          const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: f.name + ".vcf" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        },
      });
      draw();
    } };

  /* ---------- Geamănul muzical ---------- */
  TOOLS.geaman = { title: "Geamănul muzical", icon: "users", group: "prieteni", tone: "#ff9fd8", text: "Cine a ascultat aceleași concerte ca tine",
    open(h) {
      const mine = () => { const log = K.setlist(h.store.get("seara-" + h.phone.festival, []), h.phone.shows()); return { shows: [...new Set([...log.map(r => r.id), ...h.phone.savedIds()])], energy: Math.round(log.reduce((s, r) => s + r.energy, 0) / Math.max(1, log.length)) }; };
      let list = null, on = h.store.get("geaman", false);
      const genreOf = id => h.phone.shows().find(s => s.id === id)?.genre || "", here = () => h.phone.here();
      const waved = () => new Set(h.store.get("geaman-salut", []));
      const draw = () => {
        const me = mine(), found = (list || []).map(o => ({ ...o, ...K.twinScore(me, o, genreOf), near: Boolean(o.spot) && o.spot === here() && Date.now() - o.at < 2 * 3600e3 }))
          .filter(o => o.score > 0).sort((a, b) => b.near - a.near || b.score - a.score).slice(0, 12), mineWaves = waved();
        h.draw(`<p class="m-lead">Comparăm concertele salvate și vizitate, plus energia de pe ring.</p>
          <label class="k-switch"><span><b>Vreau să fiu găsit</b><small>Ceilalți cu funcția pornită îți văd prenumele, concertele și zona în care ești. O poți opri oricând.</small></span><input type="checkbox" data-k="on" ${on ? "checked" : ""}></label>
          ${!on ? "" : list === null ? '<p class="m-meta">Caut…</p>' : found.length ? `<div class="m-stack">${found.map(o => `<article class="m-card"><div class="m-row"><div><p class="m-name">${h.esc(o.name)}</p>${o.near ? '<p class="m-teal">În aceeași zonă cu tine</p>' : ""}<p class="m-meta">${o.common.slice(0, 4).map(id => h.esc(h.phone.shows().find(s => s.id === id)?.name || "")).filter(Boolean).join(", ")}</p></div><span class="m-big">${o.score}%</span></div>
            ${mineWaves.has(o.uid) && o.wavedAtMe ? `<p class="m-name">V-ați salutat amândoi. Ne vedem la ${h.esc(h.phone.spotName("food"))}?</p><button type="button" class="m-btn is-small" data-k="meet">${h.ico("route", 16)}Arată drumul</button>`
              : mineWaves.has(o.uid) ? '<p class="m-meta">Salut trimis. Dacă te salută și el, vă propunem un loc.</p>' : `<button type="button" class="m-btn is-small is-ghost" data-k="wave" data-id="${h.esc(o.uid)}">${o.wavedAtMe ? "Te-a salutat. Salută-l și tu" : "Salută"}</button>`}</article>`).join("")}</div>` : `<p class="m-meta">${me.shows.length ? "Nimeni cu gusturi ca ale tale încă. Mai încearcă mai târziu." : "Salvează câteva concerte în Program ca să avem ce compara."}</p>`}
          <p class="m-meta">Fără mesaje și fără poze. Un loc de întâlnire apare doar dacă salutați amândoi.</p>`);
      };
      const join = async () => { const me = mine(); list = await h.api("/api/twins", { method: "POST", body: { ...me, spot: here() } }); };
      h.act({ on: async b => {
        if (b.checked && !h.user()) { b.checked = false; return h.login("Intră în cont ca să poți fi găsit."); }
        if (b.checked) { try { await join(); on = true; } catch (e) { b.checked = false; throw e; } } else { await h.api("/api/twins", { method: "DELETE" }); on = false; list = null; }
        h.store.set("geaman", on); draw();
      },
      wave: async b => { await h.api(`/api/twins/${b.dataset.id}/wave`, { method: "POST" }); h.store.set("geaman-salut", [...waved(), b.dataset.id].slice(-100)); h.vibrate(40); await join(); draw(); },
      meet: () => { h.close(); h.phone.goToSpot("food"); } });
      draw();
      if (on && h.user()) return join().catch(() => { list = []; }).then(() => h.alive() && draw());
    } };

  /* ---------- Mesaj în nisip ---------- */
  TOOLS.nisip = { title: "Mesaj în nisip", icon: "mail", group: "prieteni", tone: "#f5aa8e", offline: true, text: "Un mesaj care se deschide doar în locul unde l-ai lăsat",
    open(h, received) {
      let code = received || "", mode = code ? "dig" : "list", found = "", status = "";
      const place = () => new Promise((resolve, reject) => { let stop = () => {}; const fixes = []; const end = () => { stop(); clearTimeout(timer); const p = K.averageFix(fixes); p ? resolve(p) : reject(new Error("GPS-ul nu a prins. Ieși sub cerul liber.")); }; const timer = setTimeout(end, 12000); stop = h.gps(p => { fixes.push(p); if (p.accuracy < 12 || fixes.length > 5) end(); }, m => { clearTimeout(timer); reject(new Error(m)); }); h.cleanup(() => stop()); });
      let picture = "";
      /* Poza, cel mult 900 px, ca să încapă criptată într-un singur document. */
      const shrink = async file => {
        const image = await createImageBitmap(file).catch(() => { throw new Error("Nu pot citi poza."); }), k = Math.min(1, 900 / Math.max(image.width, image.height));
        const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * k), height: Math.round(image.height * k) }); canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        for (const quality of [.78, .6, .4]) { const url = canvas.toDataURL("image/jpeg", quality); if (url.length < 420000) return url; }
        throw new Error("Poza e prea mare.");
      };
      const draw = () => {
        const saved = h.store.get("nisip", []);
        if (mode === "write") return h.draw(`<form class="k-form" data-k-form="bury"><label>Mesajul<textarea name="text" required maxlength="200" rows="3"></textarea></label><label>Poză (opțional, cere internet și cont)<input type="file" name="photo" accept="image/*"></label><label>Indiciu despre loc<input name="hint" maxlength="60" placeholder="ex. lângă roata mare"></label>
            <label>Când se poate deschide<select name="after"><option value="0">Oricând</option><option value="1">Mâine</option><option value="365">La ediția următoare (peste un an)</option></select></label>
            <button type="submit" class="m-btn">Îngroapă-l aici</button><p class="m-meta" role="status">${h.esc(status) || "Se leagă de locul în care ești acum. Nu pune parole sau date personale."}</p><button type="button" class="m-btn is-ghost" data-k="list">Renunță</button></form>`);
        if (mode === "sent") { const m = saved[0]; h.draw(`<article class="m-card is-hero"><p class="m-big">Mesajul e în nisip</p><p class="m-meta">Trimite-l prietenului. Îl poate citi doar când ajunge la vreo 30 m de aici.</p></article><button type="button" class="m-btn" data-k="share">${h.ico("share", 17)}Trimite linkul</button><div id="k-box" class="m-card k-center"></div><button type="button" class="m-btn is-ghost" data-k="list">Gata</button>`); return h.qr(h.$("#k-box"), `${page()}#nisip=${m.code}`, "Codul mesajului"); }
        if (mode === "scan") { h.draw('<div id="k-box"></div><button type="button" class="m-btn is-ghost" data-k="list">Renunță</button>'); return h.scan(h.$("#k-box"), value => { code = /#nisip=([\w-]+)/.exec(value)?.[1] || ""; mode = code ? "dig" : "list"; draw(); if (!code) h.toast("Asta nu e un mesaj din nisip."); }); }
        if (mode === "dig") { const c = K.readCapsule(code); return h.draw(!c ? '<p class="m-name">Mesajul e stricat. Cere-l din nou.</p><button type="button" class="m-btn is-ghost" data-k="list">Înapoi</button>'
          : `<article class="m-card is-hero"><span class="m-label">De la ${h.esc(c.from || "un prieten")}</span>${found ? `<p class="m-big">${h.esc(found)}</p>${picture ? `<img class="k-photo" src="${picture}" alt="Poza din nisip">` : ""}` : `<p class="m-big">Un mesaj te așteaptă</p><p class="m-meta">${c.hint ? `Indiciu: ${h.esc(c.hint)}` : "Fără indiciu."}${c.after > Date.now() ? ` · se deschide pe ${new Date(c.after).toLocaleDateString("ro-RO")}` : ""}</p>`}</article>
            ${found ? "" : '<button type="button" class="m-btn" data-k="dig">Sunt la loc, sapă</button>'}<p class="m-meta" role="status">${h.esc(status)}</p><button type="button" class="m-btn is-ghost" data-k="list">Înapoi</button>`); }
        h.draw(`<p class="m-lead">Lasă un mesaj exact aici. Prietenul îl poate citi doar dacă vine în același loc.</p><button type="button" class="m-btn" data-k="write">Scrie un mesaj aici</button><button type="button" class="m-btn is-ghost" data-k="scan">Am primit un cod</button>
          <div class="m-stack">${saved.map((m, i) => `<article class="m-card"><p class="m-name">${h.esc(m.text)}</p><p class="m-meta">${new Date(m.at).toLocaleDateString("ro-RO")}${m.hint ? ` · ${h.esc(m.hint)}` : ""}</p><button type="button" class="k-link" data-k="again" data-i="${i}">Trimite din nou</button></article>`).join("")}</div>`);
      };
      h.act({
        write: () => { mode = "write"; status = ""; draw(); }, list: () => { mode = "list"; found = ""; picture = ""; status = ""; draw(); }, scan: () => { mode = "scan"; draw(); },
        bury: async (data, form) => {
          const note = h.$("[role=status]"); if (note) note.textContent = "Caut locul exact…";
          const here = await place(); if (!h.alive()) return;
          const text = data.text.trim(), file = form.elements.photo.files[0];
          let photo = "";
          if (file) {
            if (!h.user()) throw new Error("Pentru poză, intră întâi în cont. Textul merge și fără.");
            photo = await shrink(file);
            const box = await K.sealAt(photo, here); photo = (await h.api("/api/capsules", { method: "POST", body: { data: box } })).id;
            if (!h.alive()) return;
          }
          const made = await K.buryMessage(text, here, { photo, from: (h.user()?.name || "").split(" ")[0], hint: data.hint.trim(), after: Number(data.after) ? Date.now() + Number(data.after) * 864e5 : 0 });
          h.store.set("nisip", [{ code: made, text, hint: data.hint.trim(), at: Date.now() }, ...h.store.get("nisip", [])].slice(0, 20)); mode = "sent"; draw();
        },
        share: () => h.share("Mesaj în nisip", "Ți-am lăsat un mesaj la festival. Se deschide doar acolo:", `${page()}#nisip=${h.store.get("nisip", [])[0].code}`),
        again: b => { const all = h.store.get("nisip", []), [m] = all.splice(Number(b.dataset.i), 1); h.store.set("nisip", [m, ...all]); mode = "sent"; draw(); },
        dig: async () => {
          status = "Caut locul…"; draw();
          let here; try { here = await place(); } catch (e) { status = e.message; return draw(); }
          const r = await K.digMessage(code, here); if (!h.alive()) return;
          if (r.ok) {
            found = r.text; status = ""; h.vibrate(150);
            const id = K.readCapsule(code).photo;
            if (id) { draw(); try { const opened = await K.unsealAt((await h.api("/api/capsules/" + id)).data, here); if (/^data:image\/jpeg;base64,[\w+/=]+$/.test(opened || "")) picture = opened; } catch (e) { status = e.message; } }
          } else status = { departe: "Nu e aici. Mai caută prin zonă.", devreme: "E prea devreme. Mai așteaptă.", stricat: "Mesajul e stricat." }[r.reason];
          draw();
        },
      });
      draw();
    } };

  /* ---------- Scena secretă ---------- */
  TOOLS.secret = { title: "Scena secretă", icon: "crown", group: "prieteni", tone: "#c98bff", text: "Se deblochează când trei din gașcă sunteți în același loc",
    open(h) {
      const draw = () => {
        const squad = h.mesh?.squad?.() || window.vsSquad?.current?.(), spot = h.phone.here();
        if (!squad) return h.draw('<p class="m-lead">Ai nevoie de o gașcă. Fă una și trimite codul prietenilor.</p><button type="button" class="m-btn" data-k="squad">Deschide Gașca mea</button>');
        /* Un prieten auzit prin Bluetooth la sub 15 m contează ca fiind aici, chiar dacă nu a apăsat „Sunt aici”. */
        const close = new Set(Object.entries(h.mesh?.state.friends || {}).filter(([, f]) => { const n = h.mesh.state.near[f.beacon]; return n && Date.now() - n.at < 20000 && n.distance < 15; }).map(([uid]) => uid));
        const r = K.squadUnlock(squad.members.map(m => close.has(m.uid) ? { ...m, spot, sharing: true, at: Date.now() } : m), spot, Date.now()), prize = { name: h.phone.spotName("beach"), id: "beach" };
        h.draw(`<article class="m-card ${r.open ? "is-hero" : ""} k-center"><div class="k-locks">${Array.from({ length: r.need }, (_, i) => `<i class="${i < r.here.length ? "is-on" : ""}">${h.ico(i < r.here.length ? "check" : "user", 22)}</i>`).join("")}</div>
            <p class="m-big">${r.open ? "Deblocat!" : `${r.here.length} din ${r.need} la ${h.esc(h.phone.spotName(spot))}`}</p><p class="m-meta">${r.here.length ? h.esc(r.here.join(", ")) : "Apăsați toți „Sunt aici” pe hartă, în același loc."}</p></article>
          ${r.open ? `<article class="m-card"><span class="m-label">Scena secretă · demonstrativ</span><p class="m-big">Warm-up la apus, ${h.esc(prize.name)}</p><p class="m-meta">Arată codul la intrare.</p><div id="k-box" class="k-center"></div><button type="button" class="m-btn" data-k="go">${h.ico("route", 17)}Arată drumul</button></article>` : ""}
          <p class="m-meta">Locul contează 20 de minute de la „Sunt aici”. Recompensa o stabilește organizatorul; cea de acum e un exemplu.</p>`);
        if (r.open) h.qr(h.$("#k-box"), `VS-SECRET-${squad.code}-${spot}`, "Codul scenei secrete");
      };
      h.act({ squad: () => { h.close(); h.phone.openSquad(); }, go: () => { h.close(); h.phone.goToSpot("beach"); } });
      const live = event => { if (event.detail?.name === "squad" && h.alive()) draw(); };
      window.addEventListener("vs-live", live); h.cleanup(() => window.removeEventListener("vs-live", live));
      draw();
    } };

  /* ---------- Oferta Happy Hour (se deschide din cardul de sus) ---------- */
  TOOLS.oferta = { title: "Happy Hour", icon: "ticket", group: "prieteni", tone: "#f1c573", hidden: true, text: "",
    open(h, id) {
      const v = h.phone.voucher(id); let taken = h.store.get("oferte", []).includes(id);
      const draw = () => {
        if (!v || v.until < Date.now()) return h.draw('<p class="m-lead">Oferta a expirat.</p>');
        h.draw(`<article class="m-card is-hero k-center"><p class="k-huge">-${v.percent}%</p><p class="m-big">${h.esc(v.title)}</p><p class="m-meta">Valabil până la ${new Date(v.until).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}</p>${taken ? '<div id="k-box"></div>' + `<p class="m-name">${h.esc(v.code)}</p>` : ""}</article>
          ${taken ? '<p class="m-meta">Arată codul la bar, înainte să plătești.</p>' : '<button type="button" class="m-btn" data-k="take">Iau oferta</button>'}<button type="button" class="m-btn is-ghost" data-k="go">${h.ico("route", 17)}Drumul la ${h.esc(v.toName)}</button>`);
        if (taken) h.qr(h.$("#k-box"), `${v.code}-${id.slice(0, 8)}`, "Codul ofertei");
      };
      h.act({ go: () => { h.close(); h.phone.goToSpot(v.to); }, take: async () => { if (!h.user()) return h.login("Oferta se ia o singură dată, pe contul tău."); await h.api(`/api/vouchers/${id}/claim`, { method: "POST" }); taken = true; h.store.set("oferte", [...h.store.get("oferte", []), id].slice(-30)); draw(); } });
      draw();
    } };
})();
