"use strict";

/* Trusa de festival · Informații oficiale (unelte noi), legate de pagina Organizator și de Staff prin vsOps
   (backend/operatiuni/ops-api.js): panoul de stare și avertizările de lumini, shuttle și parcare, votul pentru bis,
   asistența la intrare, harta semnalului și recalibrarea la un reper. */
(() => {
  const T = window.vsKitTools = window.vsKitTools || {};
  const STATE = { ok: ["Funcționează", "is-hero"], slow: ["Merge greu", "is-alert"], closed: ["Închis", "is-sos"] };
  const until = at => at ? new Date(at).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }) : "";
  const wait = h => '<p class="m-meta">Se încarcă de la organizator…</p>';

  T.stare = { title: "Panoul oficial", icon: "signal", group: "oficial", tone: "#bce683", text: "Porțile, scenele și serviciile: ce merge, cine a anunțat și până când e valabil",
    open(h) {
      let board = null, lights = null;
      const draw = () => {
        const items = (board?.items || []).filter(x => !x.until || x.until > Date.now());
        const strobe = Object.entries(lights?.items || {}).map(([id, text]) => [h.phone.shows().find(s => s.id === id), text]).filter(([s]) => s);
        h.draw(`${board === null ? wait(h) : items.length ? items.map(x => `<article class="m-card ${STATE[x.state]?.[1] || ""}"><div class="m-row"><b>${h.esc(x.name)}</b><span class="m-time">${STATE[x.state]?.[0] || ""}</span></div>${x.note ? `<p class="m-meta">${h.esc(x.note)}</p>` : ""}<p class="m-meta">${h.esc(board.author || "Organizatorul")} · ${vsOps.ago(board.at)}${x.until ? ` · valabil până la ${until(x.until)}` : ""}</p></article>`).join("")
          : '<article class="m-card is-hero"><p class="m-name">Totul funcționează normal</p><p class="m-meta">Organizatorul n-a anunțat nicio problemă.</p></article>'}
          <p class="m-label">Efecte de lumină intense</p>${strobe.length ? strobe.map(([s, text]) => `<article class="m-card is-alert"><p class="m-name">${s.start} · ${h.esc(s.name)}</p><p class="m-meta">${h.esc(text)}</p></article>`).join("") : '<p class="m-meta">Producția n-a anunțat stroboscoape sau lasere intense în seara asta.</p>'}`);
      };
      h.cleanup(vsOps.watch("stare", d => { board = d || { items: [] }; draw(); }));
      h.cleanup(vsOps.watch("lumini", d => { lights = d; draw(); }));
      draw();
    } };

  T.transport = { title: "Shuttle și parcare", icon: "route", group: "oficial", tone: "#8adcff", text: "Locurile libere din următoarele curse și din fiecare parcare, live",
    open(h) {
      let data = null;
      const bar = (free, total) => `<span class="k-bar"><i style="width:${total ? Math.round(100 * (total - free) / total) : 0}%"></i></span>`;
      const draw = () => h.draw(data === null ? wait(h) : `<p class="m-label">Shuttle</p>${(data.shuttles || []).map(s => `<article class="m-card ${s.free ? "" : "is-alert"}"><div class="m-row"><b>${h.esc(s.to)}</b><span class="m-time">${h.esc(s.at)}</span></div><p class="m-meta">${s.free} locuri libere din ${s.total}</p>${bar(s.free, s.total)}</article>`).join("") || '<p class="m-meta">Nicio cursă anunțată.</p>'}
        <p class="m-label">Parcare</p>${(data.parking || []).map(p => `<article class="m-card ${p.free < 20 ? "is-alert" : ""}"><div class="m-row"><b>${h.esc(p.name)}</b><span class="m-time">${p.free} libere</span></div><p class="m-meta">Intră pe ${h.esc(p.entry || "intrarea principală")}</p>${bar(p.free, p.total)}</article>`).join("") || '<p class="m-meta">Nicio parcare anunțată.</p>'}
        ${data.at ? `<p class="m-meta">Actualizat ${vsOps.ago(data.at)} de echipa de transport.</p>` : ""}`);
      h.cleanup(vsOps.watch("transport", d => { data = d || {}; draw(); }));
      draw();
    } };

  T.bis = { title: "Vot pentru bis", icon: "music", group: "oficial", tone: "#ff8fbd", text: "Când artistul deschide votul, alegi piesa de la final; rezultatul ajunge în culise",
    open(h) {
      let poll = null, count = {}, mine = "", stopVotes = () => {};
      const draw = () => {
        if (poll === null) return h.draw(wait(h));
        if (!poll?.open) return h.draw('<article class="m-card"><p class="m-name">Niciun vot deschis acum</p><p class="m-meta">Când un artist deschide votul pentru bis, apare aici și primești notificare.</p></article>');
        const total = Object.values(count).reduce((a, b) => a + b, 0);
        h.draw(`<article class="m-card is-hero"><p class="m-meta">${h.esc(poll.stageName || "")}</p><p class="m-big">${h.esc(poll.artist)} alege bisul</p></article>
          ${(poll.choices || []).map(c => `<button type="button" class="m-btn ${mine === c ? "" : "is-ghost"}" data-k="vote" data-id="${h.esc(c)}">${h.esc(c)}${total ? ` · ${Math.round(100 * (count[c] || 0) / total)}%` : ""}</button>`).join("")}
          <p class="m-meta">${total} voturi. Poți să-ți schimbi votul până se închide.</p>`);
      };
      h.cleanup(vsOps.watch("bis", d => { poll = d || {}; stopVotes(); if (poll.open && poll.id) stopVotes = vsOps.votes(poll.id, (c, m) => { count = c; mine = m; draw(); }); draw(); }));
      h.cleanup(() => stopVotes());
      h.act({ vote: async b => { if (!h.user()) return h.login("Intră în cont ca să votezi bisul."); await vsOps.vote(poll.id, b.dataset.id); mine = b.dataset.id; draw(); } });
      draw();
    } };

  T.asistenta = { title: "Asistență la intrare", icon: "hand", group: "acces", tone: "#8cb8ff", text: "Alegi poarta și ora la care ai nevoie de ajutor; echipa confirmă întâlnirea",
    open(h) {
      let list = null;
      const NEEDS = ["Scaun rulant", "Văd greu", "Aud greu", "Cârje sau mers greu", "Însoțitor pentru un copil", "Altceva"];
      const STATUS = { nou: "Trimis, așteaptă echipa", confirmat: "Confirmat de echipă", gata: "Încheiat", refuzat: "Echipa nu poate atunci" };
      const draw = () => h.draw(`<form class="k-form" data-k-form="send"><label>De ce ai nevoie<select name="need">${NEEDS.map(n => `<option>${n}</option>`).join("")}</select></label>
          <label>La poarta<select name="gate"><option>Intrarea A</option><option>Intrarea B</option></select></label>
          <label>La ora<input name="time" type="time" required value="${new Date(Date.now() + 36e5).toTimeString().slice(0, 5)}"></label>
          <label>Ceva ce ar trebui să știe echipa<input name="note" maxlength="140"></label>
          <button type="submit" class="m-btn">Cere asistență</button></form>
        ${list === null ? "" : list.map(r => `<article class="m-card ${r.status === "confirmat" ? "is-hero" : ""}"><p class="m-name">${h.esc(r.need)} · ${h.esc(r.gate)}, ${h.esc(r.time)}</p><p class="m-meta">${STATUS[r.status] || r.status}${r.note && r.status !== "nou" ? " · " + h.esc(r.note) : ""}</p></article>`).join("")}`);
      if (h.user()) h.cleanup(vsOps.requests("assist", l => { list = l || []; draw(); }, { mine: true }));
      h.act({ send: async d => { if (!h.user()) return h.login("Intră în cont ca echipa să știe pe cine întâmpină."); await vsOps.request("assist", { need: d.need, gate: d.gate, time: d.time, note: (d.note || "").slice(0, 140), name: (h.user().name || "").split(" ")[0] }); h.toast("Cererea a ajuns la echipa de la intrare."); } });
      draw();
    } };

  T.semnal = { title: "Unde e semnal", icon: "signal", group: "oficial", tone: "#c98bff", text: "Măsori semnalul unde ești și vezi unde au reușit alții să trimită mesaje și poze",
    open(h) {
      let probes = null;
      const score = p => Math.max(0, Math.min(100, Math.round((p.down || 0) * 8 + (p.ok ? 30 : 0) - (p.rtt || 0) / 40)));
      const draw = () => {
        const by = {}; (probes || []).filter(p => Date.now() - p.at < 2 * 36e5).forEach(p => (by[p.spot] = by[p.spot] || []).push(score(p)));
        const rows = Object.entries(by).map(([id, v]) => [id, Math.round(v.reduce((a, b) => a + b, 0) / v.length), v.length]).sort((a, b) => b[1] - a[1]);
        h.draw(`<button type="button" class="m-btn" data-k="probe">Măsoară semnalul aici</button>
          <p class="m-meta">Trimite doar locul ales pe hartă (${h.esc(h.phone.spotName(h.phone.here()))}), tipul rețelei și viteza. Nimic altceva.</p>
          ${rows.length ? rows.map(([id, s, n]) => `<article class="m-card ${s > 60 ? "is-hero" : s < 30 ? "is-alert" : ""}"><div class="m-row"><b>${h.esc(h.phone.spotName(id))}</b><span class="m-time">${s > 60 ? "bun" : s < 30 ? "slab" : "mediu"}</span></div><p class="m-meta">${n} măsurători în ultimele 2 ore</p></article>`).join("") : '<p class="m-meta">Nicio măsurătoare în ultimele 2 ore.</p>'}`);
      };
      if (h.user()) h.cleanup(vsOps.requests("signal", l => { probes = l || []; draw(); }));
      h.act({ probe: async b => {
        if (!h.user()) return h.login("Intră în cont ca să trimiți măsurătoarea.");
        b.disabled = true; b.textContent = "Măsor…";
        const c = navigator.connection || {}, t0 = performance.now(); let ok = false;
        try { await fetch(location.origin + "/frontend/manifest.webmanifest?p=" + Date.now(), { cache: "no-store" }); ok = true; } catch {}
        const rtt = Math.round(performance.now() - t0);
        await vsOps.request("signal", { spot: h.phone.here(), type: c.effectiveType || "necunoscut", down: Math.round((c.downlink || 0) * 10) / 10, rtt, ok });
        h.toast(ok ? `Semnal: ${rtt} ms până la server.` : "Fără legătură la server aici."); draw();
      } });
      draw();
    } };

  T.reper = { title: "Recalibrare la reper", icon: "pin", group: "drum", tone: "#66dfcf", text: "Scanezi codul de pe un stâlp sau o poartă și harta știe exact unde ești, chiar dacă GPS-ul greșește",
    open(h) {
      h.draw(`<p class="m-lead">Codurile VibeSync sunt pe stâlpii de la intersecții, la porți și lângă scene.</p><div id="k-scan"></div><p class="m-meta">Nu vezi un cod? Alege locul de pe hartă cu „Sunt aici”.</p>`);
      h.scan(h.$("#k-scan"), text => {
        const id = (String(text).match(/VS-REPER:([a-zA-Z]+)/) || [])[1];
        if (!id || !h.phone.spots[id]) return h.toast("Codul ăsta nu e un reper VibeSync.");
        h.phone.setHere?.(id);
        h.toast(`Poziția e fixată la ${h.phone.spotName(id)}.`);
        h.close();
      });
    } };
})();
