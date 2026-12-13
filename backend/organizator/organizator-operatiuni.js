"use strict";

/* Pagina Organizator · două secțiuni noi, legate de participanți și de staff prin vsOps (backend/operatiuni/ops-api.js):
     Operațiuni  panoul oficial de stare, jurnalul cu confirmări, reluarea serii, încrederea în date și contorizarea
                 reconciliată pe zone, prognoza după finalul setului (cu interval) și reperele QR pentru recalibrare
     Logistică   shuttle și parcare, votul pentru bis, avertizările de lumini, planul de ture, apa și stocurile,
                 cererile de asistență la intrare
   organizator-hub.js le pornește: window.vsOrgOps(ctx) → { viewOps, viewLogistics, start }. Acțiunile au data-op. */
window.vsOrgOps = ctx => {
  const { M, esc, ico, toast, data, ago, ms, zoneName, render, head } = ctx;
  const st = { stare: null, jurnal: null, transport: null, bis: null, lumini: null, ture: null, resurse: null, assist: [], votes: {}, replay: 100, scan: [], signal: [], count: [], handover: [], check: [] };
  const STATE = { ok: "Funcționează", slow: "Merge greu", closed: "Închis" };
  const hhmm = at => at ? new Date(at).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }) : "";
  const shows = () => M.showsWith({}).filter(s => s.id !== "surprise");
  const busy = () => document.activeElement?.closest?.("form, [data-op-live]");
  const redraw = () => { if (["ops", "logistics"].includes(location.hash.slice(1)) && !busy()) render(); };
  const save = async (kind, value, done) => { try { await vsOps.publish(kind, value); ctx.logAction?.(done); toast(done); } catch (e) { toast(e.code === "permission-denied" ? "Doar organizatorul poate publica." : "Nu s-a salvat. Încearcă din nou."); } };
  let started = false, stopVotes = () => {};
  function start() {
    if (started) return; started = true;
    for (const kind of ["stare", "jurnal", "transport", "bis", "lumini", "ture", "resurse"]) vsOps.watch(kind, value => { st[kind] = value || {}; if (kind === "bis") { stopVotes(); if (value?.id) stopVotes = vsOps.votes(value.id, count => { st.votes = count; redraw(); }); } redraw(); });
    vsOps.requests("assist", list => { st.assist = list || []; redraw(); });
    for (const kind of ["scan", "signal", "count", "handover", "check"]) vsOps.requests(kind, list => { st[kind] = list || []; redraw(); });
  }
  const table = (cols, rows) => `<div class="table-wrap"><table><thead><tr>${cols.map(c => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;

  /* ============================ Operațiuni ============================ */
  function viewOps() {
    const items = st.stare?.items || [], log = st.jurnal?.items || [];
    const places = [...Object.values(M.stages).map(s => s.name), "Intrarea A", "Intrarea B", "Toaletele de la Food Corner", "Punctul de apă din centru", "Prim ajutor"];
    /* Încrederea în date: vârsta ultimei măsurători, câte surse are zona și cât diferă între ele. */
    const reports = data.reports || [], recent = Date.now() - 30 * 60e3;
    const trust = Object.keys(M.zones).map(id => {
      const occ = data.occupancy[id] || { crowd: M.zones[id].crowd, source: "estimare" }, age = occ.updatedAt ? (Date.now() - ms(occ.updatedAt)) / 60e3 : null;
      const staff = reports.filter(r => r.zone === id && r.kind === "crowd" && ms(r.at || r.createdAt) > recent);
      const values = [occ.source !== "estimare" ? occ.crowd : null, staff.length ? Math.min(100, 60 + 10 * staff.length) : null, M.zones[id].crowd].filter(v => v !== null);
      const spread = Math.max(...values) - Math.min(...values), sources = (occ.source !== "estimare") + (staff.length > 0);
      const weights = [occ.source === "camera" ? 3 : occ.source !== "estimare" ? 2 : 0, staff.length ? 1.5 : 0, .5];
      const merged = Math.round([occ.source !== "estimare" ? occ.crowd : 0, staff.length ? Math.min(100, 60 + 10 * staff.length) : 0, M.zones[id].crowd].reduce((sum, v, i) => sum + v * weights[i], 0) / weights.reduce((a, b) => a + b, 0));
      const level = !sources ? "is-red" : age !== null && age > 20 || spread > 25 ? "is-gold" : "is-ok";
      return { id, occ, age, staff: staff.length, spread, sources, merged, level };
    });
    /* Prognoza după finalul următorului set: trei rulări cu mulțimi diferite dau intervalul. */
    const end = shows().filter(s => !s.cancelled && s.end > M.clock).sort((a, b) => a.end.localeCompare(b.end))[0];
    let forecast = [];
    if (end && typeof vsIntelligence !== "undefined") {
      const zones = Object.fromEntries(Object.keys(M.zones).map(id => [id, { crowd: data.occupancy[id]?.crowd ?? M.zones[id].crowd }]));
      const runs = [800, 1200, 1700].flatMap(count => [10, 20, 30].map(horizon => ({ horizon, r: vsIntelligence.simulate({ festival: M.festival, zones, stages: M.stages, spots: festivalSpots.spots, shows: shows(), clock: end.end, count, horizon }) })));
      forecast = Object.keys(M.zones).map(id => ({ id, h: [10, 20, 30].map(hz => { const v = runs.filter(x => x.horizon === hz).map(x => x.r.zones[id]?.forecast ?? 0); return [Math.min(...v), Math.max(...v)]; }) })).sort((a, b) => b.h[1][1] - a.h[1][1]);
    }
    const events = [...log.map(e => ({ at: e.at, text: `${e.title} · ${e.owner || "fără responsabil"} · ${e.state}` })), ...items.map(x => ({ at: st.stare.at, text: `Stare: ${x.name} → ${STATE[x.state]}` })), ...(data.sos || []).map(s => ({ at: ms(s.createdAt || s.at), text: `SOS ${s.status} · ${zoneName(s.zone || s.spot)}` }))].filter(e => e.at).sort((a, b) => a.at - b.at);
    const cut = events.length ? events[0].at + (events.at(-1).at - events[0].at) * st.replay / 100 : 0;
    return `${head("Operațiuni", "Centrul de comandă", "Ce văd participanții, ce face echipa și cât de sigure sunt datele.")}
      <section class="card"><h3>${ico("signal")} Panoul oficial de stare</h3><p class="muted">Apare pe telefoane în Trusă → Panoul oficial, cu autorul și ora până la care e valabil.</p>
        ${items.length ? table(["Ce", "Stare", "Notă", "Valabil până", ""], items.map((x, i) => `<tr><td>${esc(x.name)}</td><td>${STATE[x.state]}</td><td>${esc(x.note || "")}</td><td>${hhmm(x.until)}</td><td><button type="button" class="btn is-small is-ghost" data-op="stare-del" data-id="${i}">Scoate</button></td></tr>`)) : '<p class="muted">Nimic anunțat: participanții văd „Totul funcționează normal”.</p>'}
        <form class="row" data-op-form="stare"><label class="field">Ce<select name="name">${places.map(p => `<option>${esc(p)}</option>`).join("")}</select></label>
          <label class="field">Stare<select name="state">${Object.entries(STATE).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
          <label class="field">Notă<input name="note" maxlength="100" placeholder="ex. folosiți Intrarea B"></label>
          <label class="field">Valabil<select name="for"><option value="30">30 min</option><option value="60" selected>1 oră</option><option value="180">3 ore</option><option value="0">până o scot</option></select></label>
          <button class="btn is-primary">Publică</button></form></section>
      <section class="card"><h3>${ico("check")} Jurnal operațional</h3><p class="muted">Fiecare incident are responsabil, oră și stare; confirmarea din teren se vede separat de ce e doar pregătit.</p>
        ${log.length ? table(["Ora", "Incident", "Responsabil", "Stare", ""], log.slice().reverse().map((e, i) => `<tr><td>${hhmm(e.at)}</td><td>${esc(e.title)}</td><td>${esc(e.owner || "—")}</td><td><span class="pill ${e.state === "confirmat" ? "is-ok" : e.state === "pregătit" ? "" : "is-red"}">${esc(e.state)}</span></td><td>${e.state !== "confirmat" ? `<button type="button" class="btn is-small" data-op="log-ok" data-id="${log.length - 1 - i}">Confirmat din teren</button>` : ""}</td></tr>`)) : '<p class="muted">Jurnalul e gol.</p>'}
        <form class="row" data-op-form="jurnal"><label class="field">Incident<input name="title" maxlength="90" required placeholder="ex. coadă blocată la Intrarea B"></label><label class="field">Responsabil<input name="owner" maxlength="40" list="op-staff"></label>
          <label class="field">Stare<select name="state"><option>trimis</option><option>pregătit</option></select></label><button class="btn is-primary">Adaugă</button>
          <datalist id="op-staff">${(data.members || []).map(m => `<option value="${esc(m.name || "")}">`).join("")}</datalist></form></section>
      <section class="card"><h3>${ico("play")} Reluarea serii</h3><p class="muted">Schimbările de stare, incidentele și SOS-urile, în ordine; fără trasee individuale.</p>
        <label class="field" data-op-live>Momentul serii · ${cut ? hhmm(cut) : "—"}<input type="range" min="0" max="100" value="${st.replay}" data-op="replay"></label>
        <ol class="list">${events.filter(e => e.at <= cut).slice(-8).map(e => `<li><b>${hhmm(e.at)}</b> ${esc(e.text)}</li>`).join("") || '<li class="muted">Nicio întâmplare înregistrată încă.</li>'}</ol></section>
      <section class="card"><h3>${ico("layers")} Încrederea în date și contorizarea reconciliată</h3><p class="muted">Fiecare zonă: ultima măsurătoare, câte surse are, cât diferă ele și valoarea împăcată (camera AI cântărește cel mai mult, apoi organizatorul, staff-ul și estimarea).</p>
        ${table(["Zona", "Valoare împăcată", "Surse", "Ultima măsurătoare", "Diferență", "Încredere"], trust.map(t => `<tr><td>${esc(zoneName(t.id))}</td><td><b>${t.merged}%</b></td><td>${t.sources ? `${t.occ.source !== "estimare" ? esc(ctx.SOURCE_NAMES?.[t.occ.source] || t.occ.source) : ""}${t.staff ? ` + staff (${t.staff})` : ""}` : "doar estimare"}</td><td>${t.age === null ? "—" : Math.round(t.age) + " min"}</td><td>${t.spread} pp</td><td><span class="pill ${t.level}">${t.level === "is-ok" ? "bună" : t.level === "is-gold" ? "de verificat" : "fără măsurători"}</span></td></tr>`))}</section>
      <section class="card"><h3>${ico("trend")} După finalul setului</h3>${end ? `<p class="muted">${esc(end.name)} se termină la ${end.end}. Intervalul vine din simulări cu 800–1.700 de oameni virtuali.</p>
        ${table(["Zona", "+10 min", "+20 min", "+30 min"], forecast.map(f => `<tr><td>${esc(zoneName(f.id))}</td>${f.h.map(([a, b]) => `<td>${a}–${b}%</td>`).join("")}</tr>`))}` : '<p class="muted">Nu mai e niciun set în seara asta.</p>'}</section>
      ${extraOps()}
      <section class="card"><h3>${ico("pin")} Repere QR pentru recalibrare</h3><p class="muted">Tipărește-le și pune-le pe stâlpi, la porți și lângă scene. Participantul le scanează în Trusă → Recalibrare la reper.</p>
        <button type="button" class="btn" data-op="qr-print">${ico("expand")}Deschide foaia de tipărit</button></section>`;
  }

  /* ============================ Logistică ============================ */
  function viewLogistics() {
    const tr = st.transport || {}, poll = st.bis || {}, total = Object.values(st.votes).reduce((a, b) => a + b, 0);
    const shifts = st.ture?.items || [], res = st.resurse?.items || [];
    const left = r => r.use > 0 ? Math.round(r.level / r.use * 60) : null;
    const ASSIST = { nou: "Nou", confirmat: "Confirmat", gata: "Încheiat", refuzat: "Refuzat" };
    return `${head("Logistică", "Transport, public și echipă", "Ce publici aici apare imediat pe telefoanele participanților și ale staff-ului.")}
      <section class="grid is-2">
        <div class="card"><h3>${ico("route")} Shuttle</h3>${(tr.shuttles || []).map((s, i) => `<p><b>${esc(s.at)}</b> ${esc(s.to)} · ${s.free}/${s.total} libere <button type="button" class="btn is-small is-ghost" data-op="board" data-id="${i}">−1 urcat</button> <button type="button" class="btn is-small is-ghost" data-op="shuttle-del" data-id="${i}">Scoate</button></p>`).join("") || '<p class="muted">Nicio cursă.</p>'}
          <form class="row" data-op-form="shuttle"><label class="field">Spre<input name="to" required maxlength="40" value="Gara Costinești"></label><label class="field">Ora<input name="at" type="time" required></label><label class="field">Locuri<input name="total" type="number" min="1" max="90" value="50"></label><button class="btn is-primary">Adaugă</button></form></div>
        <div class="card"><h3>${ico("door")} Parcare</h3>${(tr.parking || []).map((p, i) => `<p><b>${esc(p.name)}</b> · <input class="num" type="number" min="0" max="${p.total}" value="${p.free}" data-op-park="${i}" aria-label="Locuri libere în ${esc(p.name)}"> libere din ${p.total} · ${esc(p.entry)}</p>`).join("") || '<p class="muted">Nicio parcare.</p>'}
          <form class="row" data-op-form="parking"><label class="field">Sector<input name="name" required maxlength="30" value="Parcarea P1"></label><label class="field">Locuri<input name="total" type="number" min="1" value="400"></label><label class="field">Intrarea<input name="entry" maxlength="40" value="DN39, intrarea nord"></label><button class="btn is-primary">Adaugă</button></form></div>
      </section>
      <section class="card"><h3>${ico("music")} Vot pentru bis</h3>${poll.open ? `<p><b>${esc(poll.artist)}</b> · ${total} voturi</p>${(poll.choices || []).map(c => `<p>${esc(c)} <span class="bar"><i style="--p:${total ? Math.round(100 * (st.votes[c] || 0) / total) : 0}%;--c:var(--accent)"></i></span> ${st.votes[c] || 0}</p>`).join("")}<button type="button" class="btn is-red" data-op="bis-close">Închide votul</button>`
        : `<form class="row" data-op-form="bis"><label class="field">Artistul<select name="show">${shows().filter(s => !s.cancelled).map(s => `<option value="${s.id}">${s.start} ${esc(s.name)}</option>`).join("")}</select></label><label class="field">Piesele aprobate (cu virgulă)<input name="choices" required maxlength="200" placeholder="Piesa 1, Piesa 2, Piesa 3"></label><button class="btn is-primary">Deschide votul</button></form>`}</section>
      <section class="card"><h3>${ico("eye")} Avertizări pentru efecte de lumină</h3>${Object.entries(st.lumini?.items || {}).map(([id, text]) => `<p><b>${esc(shows().find(s => s.id === id)?.name || id)}</b>: ${esc(text)} <button type="button" class="btn is-small is-ghost" data-op="light-del" data-id="${id}">Scoate</button></p>`).join("") || '<p class="muted">Nicio avertizare.</p>'}
        <form class="row" data-op-form="lumini"><label class="field">Setul<select name="show">${shows().filter(s => !s.cancelled).map(s => `<option value="${s.id}">${s.start} ${esc(s.name)}</option>`).join("")}</select></label><label class="field">Ce și când<input name="text" required maxlength="100" placeholder="stroboscop puternic între 21:20 și 21:30"></label><button class="btn is-primary">Publică</button></form></section>
      <section class="card"><h3>${ico("users")} Planul de ture</h3><p class="muted">Fiecare om din staff își vede tura și zona în pagina lui; rapoartele lui merg în zona asta.</p>
        ${shifts.length ? table(["Cine", "Zona", "De la", "Până la", "Pauză", ""], shifts.map((s, i) => `<tr><td>${esc(s.name)}</td><td>${esc(zoneName(s.zone))}</td><td>${esc(s.from)}</td><td>${esc(s.to)}</td><td>${esc(s.pause || "—")}</td><td><button type="button" class="btn is-small is-ghost" data-op="shift-del" data-id="${i}">Scoate</button></td></tr>`)) : '<p class="muted">Nicio tură.</p>'}
        <form class="row" data-op-form="ture"><label class="field">Cine<select name="uid">${(data.members || []).map(m => `<option value="${esc(m.uid || m.id)}">${esc(m.name || "Fără nume")}</option>`).join("") || '<option value="">Adaugă staff în Echipa</option>'}</select></label>
          <label class="field">Zona<select name="zone">${Object.keys(M.zones).map(id => `<option value="${id}">${esc(zoneName(id))}</option>`).join("")}</select></label>
          <label class="field">De la<input name="from" type="time" value="18:00"></label><label class="field">Până la<input name="to" type="time" value="02:00"></label><label class="field">Pauză<input name="pause" maxlength="20" placeholder="22:00–22:30"></label><button class="btn is-primary">Adaugă</button></form></section>
      <section class="card"><h3>${ico("food")} Apă și stocuri</h3><p class="muted">Pui nivelul și consumul pe oră; vezi când se golește și ce trebuie adus pe culoarele logistice.</p>
        ${res.length ? table(["Punct", "Nivel", "Consum pe oră", "Se golește în", ""], res.map((r, i) => `<tr><td>${esc(r.name)}</td><td>${r.level} ${esc(r.unit)}</td><td>${r.use} ${esc(r.unit)}</td><td>${left(r) === null ? "—" : `<span class="pill ${left(r) < 45 ? "is-red" : left(r) < 120 ? "" : "is-ok"}">${left(r)} min</span>`}</td><td><button type="button" class="btn is-small is-ghost" data-op="res-refill" data-id="${i}">Reumplut</button></td></tr>`)) : '<p class="muted">Niciun punct.</p>'}
        <form class="row" data-op-form="resurse"><label class="field">Punct<input name="name" required maxlength="40" placeholder="Apă · centru"></label><label class="field">Nivel<input name="level" type="number" min="0" value="1000"></label><label class="field">Unitate<input name="unit" maxlength="10" value="litri"></label><label class="field">Consum pe oră<input name="use" type="number" min="0" value="300"></label><button class="btn is-primary">Adaugă</button></form></section>
      ${gatesCard()}
      <section class="card"><h3>${ico("hand")} Asistență la intrare</h3>${st.assist.length ? table(["Ora", "Cine", "Nevoie", "Poarta", "Stare", ""], st.assist.map(r => `<tr><td>${esc(r.time)}</td><td>${esc(r.name || "")}</td><td>${esc(r.need)}${r.note ? ` · ${esc(r.note)}` : ""}</td><td>${esc(r.gate)}</td><td>${ASSIST[r.status] || esc(r.status)}</td><td>${r.status === "nou" ? `<button type="button" class="btn is-small" data-op="assist-ok" data-id="${r.id}">Confirmă</button>` : ""}</td></tr>`)) : '<p class="muted">Nicio cerere.</p>'}</section>`;
  }

  /* ============================ seara pe ore, porți, semnal, raport ============================ */
  const hourOf = at => new Date(at).getHours();
  const sosAt = s => ms(s.createdAt || s.at);
  function extraOps() {
    const sos = (data.sos || []).filter(s => sosAt(s));
    const hours = [...new Set(sos.map(s => hourOf(sosAt(s))))].sort((a, b) => ((a + 12) % 24) - ((b + 12) % 24));
    const zones = [...new Set(sos.map(s => s.zone || s.spot || "fără zonă"))];
    const cell = (z, hr) => sos.filter(s => (s.zone || s.spot || "fără zonă") === z && hourOf(sosAt(s)) === hr).length;
    const max = Math.max(1, ...zones.flatMap(z => hours.map(hr => cell(z, hr))));
    const by = {}; st.signal.filter(p => Date.now() - p.at < 3 * 36e5).forEach(p => { (by[p.spot] = by[p.spot] || []).push(p); });
    const sig = Object.entries(by).map(([spot, list]) => ({ spot, n: list.length, ok: Math.round(100 * list.filter(p => p.ok).length / list.length), rtt: Math.round(list.reduce((a, p) => a + (p.rtt || 0), 0) / list.length) })).sort((a, b) => a.ok - b.ok);
    return `<section class="card"><h3>${ico("alert")} SOS-urile pe ore și zone</h3><p class="muted">Unde și când s-au cerut cele mai multe ajutoare în seara asta; culoarea mai tare înseamnă mai multe.</p>
        ${sos.length ? table(["Zona", ...hours.map(hr => String(hr).padStart(2, "0") + ":00")], zones.map(z => `<tr><td>${esc(zoneName(z))}</td>${hours.map(hr => { const n = cell(z, hr); return `<td style="background:color-mix(in srgb, var(--red) ${Math.round(70 * n / max)}%, transparent)">${n || ""}</td>`; }).join("")}</tr>`)) : '<p class="muted">Niciun SOS în seara asta.</p>'}</section>
      <section class="card"><h3>${ico("door")} Poartă plină</h3><p class="muted">Un singur buton: participanții văd poarta ca „merge greu” cu îndrumarea spre cealaltă, iar incidentul intră în jurnal.</p>
        <div class="row">${[["Intrarea A", "Intrarea B"], ["Intrarea B", "Intrarea A"]].map(([full, other]) => { const on = (st.stare?.items || []).some(x => x.name === full && x.state !== "ok"); return `<button type="button" class="btn ${on ? "is-ghost" : "is-red"}" data-op="gate-full" data-id="${full}" data-to="${other}">${on ? `${full} s-a eliberat` : `${full} e plină → ${other}`}</button>`; }).join("")}</div></section>
      <section class="card"><h3>${ico("signal")} Harta semnalului</h3><p class="muted">Din măsurătorile voluntare ale participanților (Trusă → Unde e semnal), ultimele 3 ore.</p>
        ${sig.length ? table(["Locul", "Reușite", "Timp de răspuns", "Măsurători"], sig.map(x => `<tr><td>${esc(festivalSpots.spots[x.spot]?.name || x.spot)}</td><td><span class="pill ${x.ok > 80 ? "is-ok" : x.ok > 50 ? "" : "is-red"}">${x.ok}%</span></td><td>${x.rtt} ms</td><td>${x.n}</td></tr>`)) : '<p class="muted">Nicio măsurătoare încă.</p>'}</section>
      <section class="card"><h3>${ico("share")} Raportul de final de seară</h3><p class="muted">Tot ce s-a întâmplat azi, pe o pagină de tipărit sau de trimis echipei.</p><button type="button" class="btn" data-op="report">Deschide raportul</button></section>`;
  }
  function gatesCard() {
    const scans = st.scan, counts = st.count, gates = [...new Set([...scans.map(x => x.gate), ...counts.map(x => x.gate)].filter(Boolean))];
    const dup = scans.filter((x, i, all) => x.ok && all.findIndex(y => y.code === x.code && y.ok) !== i);
    const handovers = st.handover.slice(0, 4), checks = st.check.slice(0, 6);
    return `<section class="card"><h3>${ico("ticket")} Porțile: bilete scanate și intrări numărate</h3>
        ${gates.length ? table(["Poarta", "Bilete valide", "Oprite", "Intrări numărate", "Ultima oră"], gates.map(g => { const s = scans.filter(x => x.gate === g), c = counts.filter(x => x.gate === g), sum = list => list.reduce((a, x) => a + (+x.n || 0), 0);
          return `<tr><td>${esc(g)}</td><td>${s.filter(x => x.ok).length}</td><td>${s.filter(x => !x.ok).length}</td><td>${sum(c)}</td><td>${s.filter(x => Date.now() - x.at < 36e5).length + sum(c.filter(x => Date.now() - x.at < 36e5))}</td></tr>`; })) : '<p class="muted">Staff-ul n-a scanat sau numărat încă (Staff → Poartă).</p>'}
        ${dup.length ? `<p><span class="pill is-red">${dup.length} bilete scanate de două ori</span> ${dup.slice(0, 5).map(x => esc(x.code)).join(", ")}</p>` : ""}</section>
      <section class="grid is-2"><div class="card"><h3>${ico("handoff")} Predări de tură</h3>${handovers.map(x => `<p><b>${esc(zoneName(x.zone))}</b> · ${esc(x.name || "")} · ${hhmm(x.at)}<br><span class="muted">${esc(x.text)}</span></p>`).join("") || '<p class="muted">Nicio predare încă.</p>'}</div>
        <div class="card"><h3>${ico("check")} Verificări la deschidere</h3>${checks.map(x => `<p><b>${esc(zoneName(x.zone))}</b> · ${esc(x.name || "")} · ${x.done}/${x.total} ${x.done === x.total ? '<span class="pill is-ok">gata</span>' : `<span class="pill is-red">lipsă: ${esc((x.missing || []).join(", "))}</span>`}</p>`).join("") || '<p class="muted">Nicio verificare trimisă.</p>'}</div></section>`;
  }
  function report() {
    const sos = data.sos || [], log = st.jurnal?.items || [], sum = list => list.reduce((a, x) => a + (+x.n || 0), 0);
    const w = open("", "_blank"); if (!w) return toast("Permite ferestrele noi ca să deschizi raportul.");
    const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Raportul serii · ${esc(M.festival === "nibiru" ? "NIBIRU" : "Beach, Please!")}</title><style>body{font:15px system-ui;max-width:760px;margin:30px auto;padding:0 18px}th{text-align:left;padding:6px 18px 6px 0;color:#555}td{padding:6px 0}h2{margin-top:28px}</style>
      <h1>Raportul serii · ${new Date().toLocaleDateString("ro-RO")}</h1><table>
      ${row("SOS-uri", `${sos.length} (${sos.filter(s => s.status === "rezolvat" || s.status === "inchis").length} închise)`)}${row("Incidente în jurnal", `${log.length} (${log.filter(e => e.state === "confirmat").length} confirmate din teren)`)}
      ${row("Bilete scanate", `${st.scan.filter(x => x.ok).length} valide, ${st.scan.filter(x => !x.ok).length} oprite`)}${row("Intrări numărate de staff", sum(st.count))}
      ${row("Cereri de asistență", `${st.assist.length} (${st.assist.filter(r => r.status !== "nou").length} preluate)`)}${row("Voturi pentru bis", Object.values(st.votes).reduce((a, b) => a + b, 0))}
      ${row("Mesaje de la staff", (data.reports || []).length)}</table>
      <h2>Jurnal</h2><ol>${log.map(e => `<li>${hhmm(e.at)} · ${esc(e.title)} · ${esc(e.owner || "")} · ${esc(e.state)}</li>`).join("") || "<li>Gol</li>"}</ol>
      <h2>Predări de tură</h2><ol>${st.handover.map(x => `<li>${hhmm(x.at)} · ${esc(zoneName(x.zone))} · ${esc(x.name || "")}: ${esc(x.text)}</li>`).join("") || "<li>Niciuna</li>"}</ol><p><button onclick="print()">Tipărește</button></p>`);
    w.document.close();
  }

  /* ============================ acțiuni ============================ */
  const forms = {
    stare: d => save("stare", { items: [...(st.stare?.items || []).filter(x => x.name !== d.name), { name: d.name, state: d.state, note: d.note || "", until: +d.for ? Date.now() + d.for * 60e3 : 0 }], author: "Organizatorul" }, "Starea e publicată pe telefoane."),
    jurnal: d => save("jurnal", { items: [...(st.jurnal?.items || []), { title: d.title, owner: d.owner || "", state: d.state, at: Date.now() }].slice(-80) }, "Incidentul e în jurnal."),
    shuttle: d => save("transport", { ...st.transport, shuttles: [...(st.transport?.shuttles || []), { to: d.to, at: d.at, total: +d.total, free: +d.total }].sort((a, b) => a.at.localeCompare(b.at)) }, "Cursa e publicată."),
    parking: d => save("transport", { ...st.transport, parking: [...(st.transport?.parking || []), { name: d.name, total: +d.total, free: +d.total, entry: d.entry }] }, "Parcarea e publicată."),
    bis: d => { const show = shows().find(s => s.id === d.show), choices = d.choices.split(",").map(x => x.trim()).filter(Boolean).slice(0, 6);
      if (choices.length < 2) return toast("Pune cel puțin două piese."); return save("bis", { open: true, id: `${d.show}-${Date.now().toString(36)}`, artist: show?.name || "", stageName: M.stages[show?.stage]?.name || "", choices }, "Votul e deschis pe toate telefoanele."); },
    lumini: d => save("lumini", { items: { ...(st.lumini?.items || {}), [d.show]: d.text } }, "Avertizarea e publicată."),
    ture: d => { const m = (data.members || []).find(x => (x.uid || x.id) === d.uid); if (!m) return toast("Alege un om din echipă.");
      return save("ture", { items: [...(st.ture?.items || []).filter(x => x.uid !== d.uid), { uid: d.uid, name: m.name || "", zone: d.zone, from: d.from, to: d.to, pause: d.pause || "" }] }, "Tura e trimisă în pagina staff-ului."); },
    resurse: d => save("resurse", { items: [...(st.resurse?.items || []), { name: d.name, level: +d.level, full: +d.level, unit: d.unit || "", use: +d.use }] }, "Punctul e adăugat."),
  };
  const clicks = {
    "stare-del": b => save("stare", { ...st.stare, items: (st.stare?.items || []).filter((_, i) => i !== +b.dataset.id) }, "Starea e scoasă."),
    "log-ok": b => save("jurnal", { items: (st.jurnal?.items || []).map((e, i) => i === +b.dataset.id ? { ...e, state: "confirmat", confirmedAt: Date.now() } : e) }, "Confirmarea e în jurnal."),
    board: b => save("transport", { ...st.transport, shuttles: (st.transport?.shuttles || []).map((s, i) => i === +b.dataset.id ? { ...s, free: Math.max(0, s.free - 1) } : s) }, "Un loc mai puțin."),
    "shuttle-del": b => save("transport", { ...st.transport, shuttles: (st.transport?.shuttles || []).filter((_, i) => i !== +b.dataset.id) }, "Cursa e scoasă."),
    "bis-close": () => save("bis", { ...st.bis, open: false, closedAt: Date.now() }, "Votul e închis."),
    "light-del": b => { const items = { ...(st.lumini?.items || {}) }; delete items[b.dataset.id]; return save("lumini", { items }, "Avertizarea e scoasă."); },
    "shift-del": b => save("ture", { items: (st.ture?.items || []).filter((_, i) => i !== +b.dataset.id) }, "Tura e scoasă."),
    "res-refill": b => save("resurse", { items: (st.resurse?.items || []).map((r, i) => i === +b.dataset.id ? { ...r, level: r.full || r.level } : r) }, "Punctul e plin din nou."),
    "assist-ok": async b => { try { await vsOps.setRequest(b.dataset.id, { status: "confirmat", note: "Te așteaptă un om din echipă la poartă." }); toast("Participantul vede confirmarea."); } catch { toast("Nu s-a salvat."); } },
    "gate-full": b => { const full = b.dataset.id, other = b.dataset.to, on = (st.stare?.items || []).some(x => x.name === full && x.state !== "ok");
      const items = (st.stare?.items || []).filter(x => x.name !== full);
      if (!on) items.push({ name: full, state: "slow", note: `E plină. Folosiți ${other}.`, until: Date.now() + 2 * 36e5 });
      save("jurnal", { items: [...(st.jurnal?.items || []), { title: on ? `${full} s-a eliberat` : `${full} plină, oamenii trimiși la ${other}`, owner: "Organizatorul", state: "trimis", at: Date.now() }].slice(-80) }, "Jurnalul e la zi.");
      return save("stare", { items, author: "Organizatorul" }, on ? `${full} apare din nou normal.` : `Participanții sunt trimiși la ${other}.`); },
    report,
    "qr-print": () => { const w = open("", "_blank"); if (!w) return toast("Permite ferestrele noi pentru tipărire.");
      w.document.write(`<!doctype html><meta charset="utf-8"><title>Repere VibeSync</title><style>body{font:14px system-ui;display:grid;grid-template-columns:repeat(3,1fr);gap:18px;padding:18px}figure{margin:0;border:1px solid #ccc;border-radius:12px;padding:12px;text-align:center;break-inside:avoid}svg{width:100%;height:auto}</style>${Object.entries(festivalSpots.spots).map(([id, s]) => `<figure>${vsQR.svg("VS-REPER:" + id, { label: s.name })}<figcaption><b>${esc(s.name)}</b><br>Scanează în VibeSync → Trusă → Recalibrare</figcaption></figure>`).join("")}`); w.document.close(); },
  };
  document.addEventListener("submit", async event => {
    const name = event.target.dataset?.opForm; if (!name || !forms[name]) return;
    event.preventDefault(); event.stopPropagation();
    await forms[name](Object.fromEntries(new FormData(event.target))); event.target.reset?.(); render();
  }, true);
  document.addEventListener("click", async event => { const b = event.target.closest("[data-op]"); if (!b || !clicks[b.dataset.op]) return; event.preventDefault(); await clicks[b.dataset.op](b); });
  document.addEventListener("input", event => { if (event.target.dataset?.op === "replay") { st.replay = +event.target.value; } });
  document.addEventListener("change", event => {
    if (event.target.dataset?.op === "replay") { st.replay = +event.target.value; event.target.blur(); render(); }
    const park = event.target.dataset?.opPark; if (park !== undefined) save("transport", { ...st.transport, parking: (st.transport?.parking || []).map((p, i) => i === +park ? { ...p, free: Math.max(0, Math.min(p.total, +event.target.value)) } : p) }, "Locurile libere sunt actualizate.");
  });
  return { viewOps, viewLogistics, start };
};
