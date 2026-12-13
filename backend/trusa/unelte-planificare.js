"use strict";

/* Trusa de festival · Planifică seara și Drum (unelte noi). Fiecare se înscrie în window.vsKitTools, ca celelalte
   (trusa-telefon.js): { title, icon, group, text, tone, open(h) }. Totul se calculează pe telefon, din programul live,
   locurile de pe machetă (vsOps.walk) și aglomerație; nimic nu pleacă din telefon decât unde scrie. */
(() => {
  const T = window.vsKitTools = window.vsKitTools || {};
  const M = () => festivalModel;
  const min = text => M().minutes(text);
  const hhmm = value => { const m = ((Math.round(value) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  const now = () => min(M().clock);
  const upcoming = h => h.phone.shows().filter(s => !s.cancelled && s.id !== "surprise" && min(s.end) > now());
  const stageName = id => M().stages[id]?.name || festivalSpots.spots[id]?.name || id;
  const crowdAt = id => { const zone = M().stages[id]?.zones?.[0] || id; return M().zones[zone]?.crowd || 40; };
  const spotOptions = (h, selected, filter = () => true) => Object.entries(h.phone.spots).filter(([id, s]) => filter(id, s))
    .map(([id, s]) => `<option value="${id}" ${id === selected ? "selected" : ""}>${h.esc(s.name)}</option>`).join("");
  const card = (title, body, extra = "") => `<article class="m-card ${extra}"><p class="m-name">${title}</p>${body}</article>`;

  /* Toate serile posibile din concertele rămase: fiecare concert văzut cel puțin `watch` minute, plus drumul și pauza. */
  function plans(list, { must = [], maxWalk = 15, pause = 0, watch = 20, limit = 4 } = {}) {
    const shows = [...list].sort((a, b) => a.start.localeCompare(b.start)), out = [];
    const ok = (prev, next) => { const walk = vsOps.walk(prev.stage, next.stage, crowdAt(next.stage)); const leave = Math.max(min(prev.start) + watch, Math.min(min(prev.end), min(next.start) - walk - pause));
      return walk <= maxWalk && leave + walk + pause <= min(next.end) - watch && min(next.start) >= min(prev.start) + watch ? walk : -1; };
    const walkDFS = (at, path, walked) => {
      if (out.length > 400) return;
      if (must.every(id => path.some(s => s.id === id))) out.push({ path, walked });
      for (let i = at; i < shows.length; i++) { const prev = path.at(-1), w = prev ? ok(prev, shows[i]) : 0; if (w >= 0) walkDFS(i + 1, [...path, shows[i]], walked + w); }
    };
    walkDFS(0, [], 0);
    return out.filter(p => p.path.length).sort((a, b) => b.path.length - a.path.length || a.walked - b.walked).slice(0, limit);
  }
  const planList = (h, plan) => `<ol class="k-plan">${plan.path.map((s, i) => `<li><b>${s.start}</b> ${h.esc(s.name)} <small>${h.esc(stageName(s.stage))}${i ? (plan.path[i - 1].stage === s.stage ? " · rămâi la aceeași scenă" : ` · ${vsOps.walk(plan.path[i - 1].stage, s.stage, crowdAt(s.stage))} min de mers`) : ""}</small></li>`).join("")}</ol>`;

  T.planificator = { title: "Planificator de seară", icon: "calendar", group: "plan", tone: "#f1c573", text: "Alegi artiștii obligatorii, cât mergi și pauzele; primești seri care chiar se pot face",
    open(h) {
      const st = h.store.get("plan-opt", { must: h.phone.savedIds(), maxWalk: 12, pause: 5 });
      const draw = () => {
        const list = upcoming(h), must = st.must.filter(id => list.some(s => s.id === id)), result = plans(list, { must, maxWalk: st.maxWalk, pause: st.pause });
        h.draw(`<p class="m-lead">Bifează ce nu vrei să ratezi. Planul păstrează cel puțin 20 de minute din fiecare concert.</p>
          <div class="m-chips">${list.map(s => `<button type="button" class="m-chip" data-k="must" data-id="${s.id}" aria-pressed="${must.includes(s.id)}">${s.start} ${h.esc(s.name)}</button>`).join("")}</div>
          <label class="k-range">Mers între scene, cel mult <b>${st.maxWalk} min</b><input type="range" min="3" max="25" value="${st.maxWalk}" data-k="walk"></label>
          <label class="k-range">Pauză între concerte <b>${st.pause} min</b><input type="range" min="0" max="30" step="5" value="${st.pause}" data-k="pause"></label>
          ${result.length ? result.map((p, i) => card(`Varianta ${i + 1} · ${p.path.length} concerte · ${p.walked} min de mers`, planList(h, p), i ? "" : "is-hero")).join("")
            : card("Nu se poate așa", '<p class="m-meta">Concertele bifate se suprapun sau sunt prea departe. Mărește timpul de mers sau scoate un artist.</p>', "is-alert")}`);
      };
      const save = () => { h.store.set("plan-opt", st); draw(); };
      h.act({ must: b => { const id = b.dataset.id; st.must = st.must.includes(id) ? st.must.filter(x => x !== id) : [...st.must, id]; save(); } });
      h.body.addEventListener("change", e => { if (e.target.dataset.k === "walk") st.maxWalk = +e.target.value; if (e.target.dataset.k === "pause") st.pause = +e.target.value; if (e.target.type === "range") save(); });
      draw();
    } };

  T.compromis = { title: "Compromis pentru gașcă", icon: "users", group: "plan", tone: "#66dfcf", text: "Fiecare își alege 3 concerte; planul ține cont mai întâi de cel care pierde cel mai mult",
    open(h) {
      const squad = window.vsSquad?.current?.();
      if (!h.user()) return h.draw(`<p class="m-lead">Prioritățile se împart prin cont.</p><button type="button" class="m-btn" data-k="login">Intră în cont</button>`, h.act({ login: () => h.login("Intră în cont ca să-ți spui prioritățile găștii.") }));
      if (!squad?.code) return h.draw(`<p class="m-lead">Fă-ți întâi o gașcă în Gașca mea; apoi fiecare își alege aici concertele preferate.</p>`);
      let picks = [], mine = h.store.get("picks-" + squad.code, []);
      const draw = () => {
        const list = upcoming(h), people = picks.length ? picks : [];
        const all = plans(list, { maxWalk: 20, limit: 300 });
        const score = p => people.map(x => (x.picks || []).filter(id => p.path.some(s => s.id === id)).length);
        const best = all.map(p => ({ p, s: score(p) })).sort((a, b) => Math.min(...b.s, 9) - Math.min(...a.s, 9) || b.s.reduce((x, y) => x + y, 0) - a.s.reduce((x, y) => x + y, 0))[0];
        h.draw(`<p class="m-lead">Alege-ți 3 concerte. ${people.length} din gașca <b>${h.esc(squad.name || squad.code)}</b> și-au ales deja.</p>
          <div class="m-chips">${list.map(s => `<button type="button" class="m-chip" data-k="pick" data-id="${s.id}" aria-pressed="${mine.includes(s.id)}">${s.start} ${h.esc(s.name)}</button>`).join("")}</div>
          <button type="button" class="m-btn" data-k="send" ${mine.length ? "" : "disabled"}>Trimite gășcii alegerea mea</button>
          ${best && people.length ? card("Planul găștii", planList(h, best.p) + `<p class="m-meta">${people.map((x, i) => `${h.esc(x.name || "Cineva")}: ${best.s[i]} din ${(x.picks || []).length}`).join(" · ")}</p>`, "is-hero") : '<p class="m-meta">Planul apare după primele alegeri.</p>'}`);
      };
      const stop = vsOps.requests("squadpick", list => { picks = (list || []).filter(x => x.code === squad.code).reduce((acc, x) => acc.some(y => y.uid === x.uid) ? acc : [...acc, x], []); draw(); });
      h.cleanup(stop);
      h.act({ pick: b => { const id = b.dataset.id; mine = mine.includes(id) ? mine.filter(x => x !== id) : [...mine, id].slice(-3); h.store.set("picks-" + squad.code, mine); draw(); },
        send: async () => { await vsOps.request("squadpick", { code: squad.code, picks: mine, name: (h.user().name || "").split(" ")[0] }); h.toast("Gașca îți vede alegerea."); } });
      draw();
    } };

  T.rezerva = { title: "Plan de rezervă", icon: "shield", group: "plan", tone: "#8cb8ff", text: "Ce faci dacă un set se decalează, dacă vă pierdeți sau dacă pleci mai devreme",
    open(h) {
      const p = h.store.get("rezerva", { show: "", alt: "", meet: "food", meetAt: "23:30", leave: "01:00" });
      const list = upcoming(h), opt = (v, sel) => list.map(s => `<option value="${s.id}" ${s.id === sel ? "selected" : ""}>${s.start} ${h.esc(s.name)}</option>`).join("");
      const text = () => `Planul meu de rezervă: dacă ${list.find(s => s.id === p.show)?.name || "concertul"} se decalează, merg la ${list.find(s => s.id === p.alt)?.name || "altul"}. Dacă ne pierdem: ${stageName(p.meet)}, la ${p.meetAt}. Plec cel târziu la ${p.leave}.`;
      h.draw(`<form class="k-form" data-k-form="save">
        <label>Dacă se decalează<select name="show"><option value="">alege concertul</option>${opt(0, p.show)}</select></label>
        <label>…merg la<select name="alt"><option value="">alt concert</option>${opt(0, p.alt)}</select></label>
        <label>Dacă ne pierdem, ne vedem la<select name="meet">${spotOptions(h, p.meet)}</select></label>
        <label>La ora<input name="meetAt" type="time" value="${p.meetAt}"></label>
        <label>Plec cel târziu la<input name="leave" type="time" value="${p.leave}"></label>
        <button type="submit" class="m-btn">Salvează planul</button></form>
        <button type="button" class="m-btn is-ghost" data-k="share">Trimite-l gășcii</button>`);
      h.act({ save: data => { Object.assign(p, data); h.store.set("rezerva", p); h.toast("Planul de rezervă e salvat pe telefon."); }, share: () => h.share("Planul de rezervă", text()) });
    } };

  T.confirmare = { title: "Cât de sigur e programul", icon: "check", group: "plan", tone: "#bce683", text: "Ce oră e confirmată de organizator, ce e orientativ și ce s-a schimbat",
    open(h) {
      const live = M().liveProgram?.() || {}, list = h.phone.shows().filter(s => s.id !== "surprise");
      const level = s => s.status === "cancelled" ? ["Anulat", "is-sos"] : ["moved", "late"].includes(s.status) ? ["Schimbat", "is-alert"] : live[s.id] || s.added ? ["Confirmat de organizator", "is-hero"] : ["Orientativ, din programul publicat", ""];
      h.draw(`<p class="m-lead">Sursa fiecărei ore, ca să știi pe ce te poți baza.</p>${list.map(s => { const [t, c] = level(s); return `<article class="m-card ${c}"><div class="m-row"><b>${s.start}–${s.end} ${h.esc(s.name)}</b></div><p class="m-meta">${h.esc(stageName(s.stage))} · ${t}</p></article>`; }).join("")}`);
    } };

  T.intreaba = { title: "Întreabă festivalul", icon: "sparkle", group: "plan", tone: "#c98bff", text: "„Ce pot vedea până la 22:30 dacă plec de la intrarea B?” Răspunsul arată și datele folosite",
    open(h) {
      let q = "";
      const answer = () => {
        if (!q.trim()) return "";
        const text = q.toLowerCase(), until = text.match(/(?:până|pana|inainte|înainte)[^0-9]*(\d{1,2})[:.](\d{2})/), from = Object.entries(h.phone.spots).find(([id, s]) => text.includes(s.name.toLowerCase())) || (/intrarea\s*b/.test(text) ? ["gate", h.phone.spots.gate] : null);
        const start = from ? from[0] : h.phone.here(), limit = until ? +until[1] * 60 + +until[2] + (+until[1] < 12 ? 1440 : 0) : 1e9;
        const words = text.split(/[^a-zăâîșț0-9]+/).filter(w => w.length > 3);
        const shows = upcoming(h).filter(s => { const arrive = now() + vsOps.walk(start, s.stage, crowdAt(s.stage)); return Math.max(arrive, min(s.start)) + 15 <= Math.min(limit, min(s.end) + (min(s.end) < 600 ? 1440 : 0)); });
        const named = h.phone.shows().filter(s => words.some(w => s.name.toLowerCase().includes(w) || (s.genre || "").toLowerCase().includes(w)));
        const places = Object.entries(h.phone.spots).filter(([, s]) => words.some(w => (s.name + " " + (s.info || "")).toLowerCase().includes(w)));
        return `${named.length ? card("Artiști găsiți", named.map(s => `<p>${s.start} · <b>${h.esc(s.name)}</b> · ${h.esc(stageName(s.stage))}${s.cancelled ? " (anulat)" : ""}</p>`).join("")) : ""}
          ${places.length ? card("Locuri", places.map(([id, s]) => `<p><b>${h.esc(s.name)}</b> · ${vsOps.walk(start, id)} min de mers <button type="button" class="m-link" data-k="go" data-id="${id}">pe hartă</button></p>`).join("")) : ""}
          ${until || !named.length && !places.length ? card(until ? `Ce prinzi până la ${until[1]}:${until[2]}` : "Ce mai poți prinde", shows.map(s => `<p>${s.start} · <b>${h.esc(s.name)}</b> · ${vsOps.walk(start, s.stage, crowdAt(s.stage))} min de mers</p>`).join("") || '<p class="m-meta">Nimic nu încape în intervalul ăsta.</p>', "is-hero") : ""}
          <p class="m-meta">Date folosite: programul live (${h.phone.shows().length} concerte), ${Object.keys(h.phone.spots).length} locuri de pe machetă, plecare de la ${h.esc(stageName(start))}, aglomerația de acum, ora ${M().clock}.</p>`;
      };
      const draw = () => h.draw(`<form class="k-form" data-k-form="ask"><label>Întrebarea ta<input name="q" value="${h.esc(q)}" placeholder="Ce pot vedea până la 22:30 dacă plec de la intrarea B?" autocomplete="off"></label><button type="submit" class="m-btn">Întreabă</button></form>${answer()}`);
      h.act({ ask: data => { q = data.q || ""; draw(); }, go: b => { h.close(); h.phone.goToSpot(b.dataset.id); } });
      draw();
    } };

  T.buget = { title: "Bugetul zilei", icon: "wallet", group: "plan", tone: "#f1c573", text: "Compari două variante: bilet, drum, mâncare și cazare",
    open(h) {
      const T0 = M().tickets, base = { ticket: "general", travel: 120, food: 90, drinks: 60, sleep: 0, nights: 1, people: 1 };
      const st = h.store.get("buget", { a: { ...base }, b: { ...base, ticket: "gold", sleep: 250 } });
      const total = v => (T0[v.ticket]?.price || 0) + (+v.travel || 0) / Math.max(1, +v.people || 1) + (+v.food || 0) + (+v.drinks || 0) + (+v.sleep || 0) * (+v.nights || 0) / Math.max(1, +v.people || 1);
      const form = (key, v) => `<form class="k-form" data-k-form="set-${key}"><p class="m-name">Varianta ${key.toUpperCase()} · <b>${Math.round(total(v))} lei</b></p>
        <label>Bilet<select name="ticket">${Object.entries(T0).map(([id, t]) => `<option value="${id}" ${id === v.ticket ? "selected" : ""}>${h.esc(t.name)} · ${t.price} lei</option>`).join("")}</select></label>
        <label>Drumul dus-întors (total)<input name="travel" type="number" min="0" value="${v.travel}"></label>
        <label>Împărțit la câți<input name="people" type="number" min="1" max="8" value="${v.people}"></label>
        <label>Mâncare pe zi<input name="food" type="number" min="0" value="${v.food}"></label>
        <label>Băuturi pe zi<input name="drinks" type="number" min="0" value="${v.drinks}"></label>
        <label>Cazare pe noapte (0 la camping)<input name="sleep" type="number" min="0" value="${v.sleep}"></label>
        <label>Nopți<input name="nights" type="number" min="0" max="7" value="${v.nights}"></label>
        <button type="submit" class="m-btn is-small">Recalculează</button></form>`;
      const draw = () => { const a = total(st.a), b = total(st.b); h.draw(`<article class="m-card is-hero"><p class="m-big">${a <= b ? "A" : "B"} e mai ieftină cu ${Math.round(Math.abs(a - b))} lei</p><p class="m-meta">Prețurile biletelor sunt cele din magazinul festivalului; restul le pui tu.</p></article>${form("a", st.a)}${form("b", st.b)}`); };
      h.act({ "set-a": d => { Object.assign(st.a, d); h.store.set("buget", st); draw(); }, "set-b": d => { Object.assign(st.b, d); h.store.set("buget", st); draw(); } });
      draw();
    } };

  T.calendar = { title: "Calendarul serii", icon: "bell", group: "plan", tone: "#8adcff", text: "Concertele salvate și ora de plecare, în calendarul telefonului; refaci fișierul când se schimbă ceva",
    open(h) {
      const day = (M().days.find(d => d.id === M().today) || M().days.at(-1)), year = M().year || 2027;
      const MONTHS = { iulie: 7, august: 8, iunie: 6 }, [dd, mm] = day.date.split(" "), date = `${year}${String(MONTHS[mm] || 7).padStart(2, "0")}${dd.padStart(2, "0")}`;
      const stamp = (t, add = 0) => { const m = min(t) + add, next = m >= 1440 || min(t) < 360; return (next ? String(+date + 1) : date) + "T" + hhmm(m).replace(":", "") + "00"; };
      const list = h.phone.shows().filter(s => h.phone.savedIds().includes(s.id) && !s.cancelled);
      const ics = () => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VibeSync//RO", ...list.flatMap(s => { const walk = vsOps.walk(h.phone.here(), s.stage, crowdAt(s.stage));
        return ["BEGIN:VEVENT", `UID:${s.id}-${date}@vibesync`, `DTSTART;TZID=Europe/Bucharest:${stamp(s.start)}`, `DTEND;TZID=Europe/Bucharest:${stamp(s.end)}`, `SUMMARY:${s.name} · ${stageName(s.stage)}`, `DESCRIPTION:Pleacă cu ${walk + 5} min înainte (VibeSync)`, "BEGIN:VALARM", `TRIGGER:-PT${walk + 5}M`, "ACTION:DISPLAY", `DESCRIPTION:Pleacă spre ${stageName(s.stage)}`, "END:VALARM", "END:VEVENT"]; }), "END:VCALENDAR"].join("\r\n");
      h.draw(`<p class="m-lead">${list.length === 1 ? "Un concert salvat" : list.length + " concerte salvate"}. Fiecare are o alarmă la ora de plecare, după locul în care ești.</p>
        ${list.map(s => `<p class="m-meta"><b>${s.start}</b> ${h.esc(s.name)} · ${h.esc(stageName(s.stage))}</p>`).join("") || '<p class="m-meta">Salvează concerte în Program (♡).</p>'}
        <button type="button" class="m-btn" data-k="save" ${list.length ? "" : "disabled"}>Pune în calendar</button>
        <p class="m-meta">Dacă organizatorul mută un concert, apasă din nou: fișierul nou înlocuiește evenimentele vechi (același cod).</p>`);
      h.act({ save: async () => {
        const file = new File([ics()], "vibesync-seara.ics", { type: "text/calendar" });
        if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: "Seara mea VibeSync" }); return; } catch (e) { if (e.name === "AbortError") return; } }
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); a.remove();
      } });
    } };

  /* ---------- Drum ---------- */
  T.marja = { title: "Traseu cu marjă", icon: "route", group: "drum", tone: "#8adcff", text: "Cât faci de obicei și cât să-ți iei ca să ajungi sigur, după aglomerație",
    open(h) {
      let to = h.store.get("marja-to", "main");
      const draw = () => {
        const here = h.phone.here(), crowd = crowdAt(to), typical = vsOps.walk(here, to, crowd), prudent = Math.round(typical * 1.3 + crowd / 12 + 2);
        const next = upcoming(h).find(s => s.stage === to && min(s.start) > now());
        h.draw(`<form class="k-form" data-k-form="to"><label>Unde mergi<select name="to">${spotOptions(h, to)}</select></label><button type="submit" class="m-btn is-small">Calculează</button></form>
          <div class="k-two"><article class="m-card"><p class="m-meta">De obicei</p><p class="m-big">${typical} min</p></article><article class="m-card is-hero"><p class="m-meta">Ca să fii sigur</p><p class="m-big">${prudent} min</p></article></div>
          ${next ? `<p class="m-meta">Pentru ${h.esc(next.name)} (${next.start}) pleacă de la ${h.esc(stageName(here))} cel târziu la <b>${hhmm(min(next.start) - prudent)}</b>.</p>` : ""}
          <p class="m-meta">Marja ține cont de aglomerația de acum (${crowd}%), de schimbarea de ritm în mulțime și de trecerea dintre sectoare.</p>
          <button type="button" class="m-btn is-ghost" data-k="map">Arată drumul</button>`);
      };
      h.act({ to: d => { to = d.to; h.store.set("marja-to", to); draw(); }, map: () => { h.close(); h.phone.goToSpot(to); } });
      draw();
    } };

  T.intalnire = { title: "Punct de întâlnire corect", icon: "pin", group: "drum", tone: "#66dfcf", text: "Locul unde ajunge cel mai repede și prietenul cel mai îndepărtat",
    open(h) {
      const squad = window.vsSquad?.current?.(), known = (squad?.members || []).filter(m => m.spot && h.phone.spots[m.spot]).map(m => ({ name: m.name, spot: m.spot }));
      let people = known.length ? [{ name: "Tu", spot: h.phone.here() }, ...known.filter(m => !m.me)] : h.store.get("intalnire", [{ name: "Tu", spot: h.phone.here() }, { name: "Prieten", spot: "food" }]);
      const draw = () => {
        const options = Object.keys(h.phone.spots).map(id => ({ id, worst: Math.max(...people.map(p => vsOps.walk(p.spot, id))), sum: people.reduce((a, p) => a + vsOps.walk(p.spot, id), 0) })).sort((a, b) => a.worst - b.worst || a.sum - b.sum);
        const best = options[0];
        h.draw(`${known.length ? `<p class="m-lead">Din locurile pe care gașca ${h.esc(squad.name || "")} le-a ales să le arate.</p>` : '<p class="m-lead">Spune unde e fiecare (nimeni din gașcă nu își arată locul acum).</p>'}
          ${people.map((p, i) => `<label class="k-row">${h.esc(p.name)}<select data-k="who" data-i="${i}">${spotOptions(h, p.spot)}</select></label>`).join("")}
          ${known.length ? "" : '<button type="button" class="m-btn is-ghost is-small" data-k="add">Mai adaug un prieten</button>'}
          <article class="m-card is-hero"><p class="m-meta">Cel mai corect loc</p><p class="m-big">${h.esc(stageName(best.id))}</p><p class="m-meta">Cel mai departe are ${best.worst} min de mers · ${people.map(p => `${h.esc(p.name)} ${vsOps.walk(p.spot, best.id)} min`).join(" · ")}</p></article>
          <p class="m-meta">Alternative: ${options.slice(1, 3).map(o => `${h.esc(stageName(o.id))} (cel mult ${o.worst} min)`).join(", ")}</p>
          <button type="button" class="m-btn" data-k="share">Trimite gășcii</button>`);
        h.store.set("intalnire", people);
      };
      h.body.addEventListener("change", e => { if (e.target.dataset.k === "who") { people[+e.target.dataset.i].spot = e.target.value; draw(); } });
      h.act({ add: () => { people.push({ name: "Prieten " + people.length, spot: "main" }); draw(); },
        share: () => { const best = Object.keys(h.phone.spots).sort((a, b) => Math.max(...people.map(p => vsOps.walk(p.spot, a))) - Math.max(...people.map(p => vsOps.walk(p.spot, b))))[0]; h.share("Ne vedem aici", `Ne întâlnim la ${stageName(best)} (VibeSync a ales locul unde ajunge cel mai repede și cel mai îndepărtat dintre noi).`); } });
      draw();
    } };

  T.accesibil = { title: "Rută fără trepte și nisip", icon: "route", group: "acces", tone: "#8cb8ff", text: "Alegi o rută pe suprafață fermă, fără trepte, cu ritm mai lent",
    open(h) {
      const SURFACE = { arena: "nisip în raze", orbit: "spirală de nisip", beach: "plajă", vip: "terasă înălțată (rampa e pe latura de est)", fun: "pietriș" };
      const firm = id => !SURFACE[id];
      let to = "main", pace = 50;
      const draw = () => {
        const here = h.phone.here(), soft = SURFACE[to], near = soft ? Object.keys(h.phone.spots).filter(firm).sort((a, b) => vsOps.meters(a, to) - vsOps.meters(b, to))[0] : to;
        const time = Math.max(1, Math.round(vsOps.meters(here, near) / pace));
        h.draw(`<form class="k-form" data-k-form="to"><label>Unde mergi<select name="to">${spotOptions(h, to)}</select></label>
          <label>Ritmul tău<select name="pace"><option value="50" ${pace === 50 ? "selected" : ""}>Încet (scaun rulant, cârje)</option><option value="65" ${pace === 65 ? "selected" : ""}>Obișnuit, fără grabă</option></select></label><button type="submit" class="m-btn is-small">Arată ruta</button></form>
          <article class="m-card is-hero"><p class="m-big">${time} min până la ${h.esc(stageName(near))}</p>
          <p class="m-meta">${soft ? `${h.esc(stageName(to))} are ${soft}. Cel mai apropiat punct ferm, cu vedere, e ${h.esc(stageName(near))}.` : "Drumul e pe suprafață fermă, fără trepte."}</p></article>
          <p class="m-meta">Locuri de evitat azi: ${Object.entries(SURFACE).filter(([id]) => h.phone.spots[id]).map(([id, t]) => `${h.esc(stageName(id))} (${t})`).join(", ")}.</p>
          <button type="button" class="m-btn is-ghost" data-k="map">Arată pe hartă</button>`);
      };
      h.act({ to: d => { to = d.to; pace = +d.pace; draw(); }, map: () => { h.close(); h.phone.goToSpot(to); } });
      draw();
    } };

  T.linistit = { title: "Unde e liniște", icon: "clock", group: "acces", tone: "#66dfcf", text: "Ce zone vor fi mai calme acum, peste 30 și peste 60 de minute, după program",
    open(h) {
      const at = add => { const t = now() + add, live = h.phone.shows().filter(s => !s.cancelled && min(s.start) <= t && min(s.end) > t);
        return Object.keys(h.phone.spots).map(id => ({ id, noise: live.reduce((sum, s) => sum + 100 / (1 + vsOps.meters(id, s.stage) / 60), 0) })).sort((a, b) => a.noise - b.noise); };
      h.draw(`<p class="m-lead">Calculat din concertele care cântă la fiecare oră și din distanța până la scene.</p>${[0, 30, 60].map(add => card(add ? `Peste ${add} min (${hhmm(now() + add)})` : "Acum", at(add).slice(0, 3).map((z, i) => `<p>${i + 1}. <b>${h.esc(stageName(z.id))}</b> · ${z.noise < 25 ? "liniște" : z.noise < 60 ? "zgomot moderat" : "zgomotos"}</p>`).join(""), add ? "" : "is-hero")).join("")}`);
    } };

  T.acasa = { title: "Ultima conexiune spre casă", icon: "route", group: "drum", tone: "#ff8fbd", text: "La ce oră pleci de la scenă ca să prinzi trenul sau autobuzul",
    open(h) {
      const LIST = [["Tren spre București Nord", "00:40", "gara"], ["Tren spre București Nord", "05:55", "gara"], ["Autobuz spre Constanța", "01:30", "gate"], ["Autobuz spre Constanța", "03:00", "gate"], ["Maxi-taxi spre Mangalia", "02:15", "gate"]];
      const here = h.phone.here(), walkTo = place => place === "gara" ? vsOps.walk(here, "gate") + 12 : vsOps.walk(here, "gate");
      const items = LIST.map(([name, t, place]) => { let dep = min(t); if (dep < now() - 60) dep += 1440; return { name, t, leave: dep - walkTo(place) - 10, place }; }).filter(x => x.leave > now() - 5).sort((a, b) => a.leave - b.leave);
      h.draw(`<p class="m-lead">De la ${h.esc(stageName(here))}, cu 10 minute rezervă la stație.</p>${items.map((x, i) => card(`${h.esc(x.name)} · ${x.t}`, `<p class="m-big">Pleacă la ${hhmm(x.leave)}</p><p class="m-meta">${x.place === "gara" ? "Gara Costinești, la 12 min de poartă" : "Stația de lângă intrare"} · ${walkTo(x.place)} min de mers</p>`, i ? "" : "is-hero")).join("")}
        <p class="m-meta">Orarul e cel publicat de operatori pentru perioada festivalului; verifică-l și în aplicația CFR.</p>`);
    } };

  T.voce = { title: "Navigație vorbită", icon: "route", group: "acces", tone: "#c98bff", text: "Indicații după repere, citite cu voce: „treci pe lângă Food Corner…”. Le poți repeta oricând",
    open(h) {
      let to = "main";
      const dir = (a, b) => { const A = h.phone.spots[a], B = h.phone.spots[b], ang = Math.atan2(-(B.y - A.y) * 0.57, B.x - A.x) * 180 / Math.PI; return ["est", "nord-est", "nord", "nord-vest", "vest", "sud-vest", "sud", "sud-est"][Math.round(((ang + 360) % 360) / 45) % 8]; };
      const steps = () => { const here = h.phone.here(), A = h.phone.spots[here], B = h.phone.spots[to]; if (!A || !B || here === to) return ["Ești deja acolo."];
        const along = Object.entries(h.phone.spots).filter(([id]) => id !== here && id !== to).map(([id, s]) => { const t = ((s.x - A.x) * (B.x - A.x) + (s.y - A.y) * (B.y - A.y)) / ((B.x - A.x) ** 2 + (B.y - A.y) ** 2 || 1); const px = A.x + t * (B.x - A.x), py = A.y + t * (B.y - A.y); return { id, t, off: Math.hypot((s.x - px) * 9, (s.y - py) * 5.1) }; })
          .filter(p => p.t > .1 && p.t < .9 && p.off < 70).sort((a, b) => a.t - b.t).slice(0, 3);
        return [`Pornește spre ${dir(here, to)}, dinspre ${stageName(here)}.`, ...along.map((p, i) => `${i ? "Apoi treci" : "Treci"} pe lângă ${stageName(p.id)}, ${p.off < 30 ? "chiar pe lângă el" : "pe partea ta"}.`), `Ai ajuns la ${stageName(to)}. În total cam ${vsOps.walk(here, to)} minute.`]; };
      const say = () => { if (!("speechSynthesis" in window)) return h.toast("Telefonul nu are voce pentru citit."); speechSynthesis.cancel(); for (const s of steps()) { const u = new SpeechSynthesisUtterance(s); u.lang = "ro-RO"; u.rate = .95; speechSynthesis.speak(u); } };
      const draw = () => h.draw(`<form class="k-form" data-k-form="to"><label>Unde mergi<select name="to">${spotOptions(h, to)}</select></label><button type="submit" class="m-btn">${h.ico("play", 16)}Spune-mi drumul</button></form><ol class="k-plan">${steps().map(s => `<li>${h.esc(s)}</li>`).join("")}</ol><button type="button" class="m-btn is-ghost" data-k="again">Repetă</button>`);
      h.act({ to: d => { to = d.to; draw(); say(); }, again: say });
      h.cleanup(() => window.speechSynthesis?.cancel());
      draw();
    } };

  T.bilete = { title: "Ce include fiecare bilet", icon: "ticket", group: "plan", tone: "#f1c573", text: "Zonele, intrarea și locurile de vizionare pentru fiecare tip de bilet, pe aceeași hartă",
    open(h) {
      const ACCESS = { general: ["general", "orbit", "neon", "deck", "arena", "chevron"], gold: ["gold", "general", "orbit", "neon", "deck", "arena", "chevron"], vip: ["vip", "gold", "general", "orbit", "neon", "deck", "arena", "chevron"] };
      const mine = h.phone.ticket?.()?.zone || "";
      h.draw(`${Object.entries(M().tickets).map(([id, t]) => card(`${h.esc(t.name)} · ${t.price} lei${id === mine ? " · biletul tău" : ""}`, `<p class="m-meta">Intrare: ${h.esc(t.entry)}</p><div class="m-chips">${ACCESS[id].map(z => `<span class="m-chip">${h.esc(M().zones[z]?.name || z)}</span>`).join("")}</div>${id !== "general" ? `<p class="m-meta">În plus față de general: ${ACCESS[id].filter(z => !ACCESS.general.includes(z)).map(z => h.esc(M().zones[z].description)).join(" ")}</p>` : ""}`, id === mine ? "is-hero" : "")).join("")}`);
    } };

  T.offline = { title: "Descarcă festivalul", icon: "down", group: "drum", tone: "#bce683", text: "Salvezi harta, programul și ghidul înainte de intrare; fără semnal vezi ce ai și de când",
    open(h) {
      const draw = () => { const at = h.store.get("offline-at", 0);
        h.draw(`<article class="m-card ${navigator.onLine ? "" : "is-alert"}"><p class="m-big">${navigator.onLine ? "Ai internet acum" : "Fără semnal"}</p><p class="m-meta">${at ? `Ultima descărcare: ${new Date(at).toLocaleString("ro-RO", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}` : "Nu ai descărcat încă festivalul pe telefon."}</p></article>
          ${at ? `<ul class="k-plan"><li>Harta și machetele</li><li>Programul serii (${h.phone.shows().length} concerte)</li><li>Ghidul, artiștii, biletul</li><li>Uneltele din Trusă</li></ul>` : ""}
          <button type="button" class="m-btn" data-k="get" ${navigator.onLine ? "" : "disabled"}>${at ? "Actualizează" : "Descarcă acum"}</button>
          <p class="m-meta">Pozele noi, SOS-ul către server și gașca cer semnal. SOS-ul pleacă oricum, din telefon în telefon, în aplicația Android.</p>`); };
      h.act({ get: async b => {
        b.disabled = true; b.textContent = "Se descarcă…";
        const urls = new Set([location.pathname, ...[...document.querySelectorAll("script[src],link[rel=stylesheet],link[rel=manifest]")].map(e => e.src || e.href), new URL(festivalSpots.image, location.href).href, new URL("assets/festival-film.webp", location.href).href, new URL("assets/textura.png", location.href).href]);
        let done = 0; await Promise.all([...urls].map(u => fetch(u, { cache: "reload" }).then(() => done++).catch(() => {})));
        h.store.set("offline-at", Date.now()); h.toast(`Gata: ${done} fișiere pe telefon.`); draw();
      } });
      draw();
    } };

  T.umbra = { title: "Harta umbrei", icon: "eye", group: "acces", tone: "#f1c573", text: "Unde găsești umbră la următorul concert, după poziția reală a soarelui la Costinești",
    open(h) {
      const LAT = 43.95, LON = 28.64;
      const sun = date => { const d = date / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * Math.PI / 180, q = 280.459 + .98564736 * d, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * Math.PI / 180, e = (23.439 - 3.6e-7 * d) * Math.PI / 180;
        const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), gmst = (18.697374558 + 24.06570982441908 * d) % 24, H = ((gmst * 15 + LON) * Math.PI / 180) - ra, lat = LAT * Math.PI / 180;
        const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(H));
        return { alt: alt * 180 / Math.PI, az: ((az * 180 / Math.PI) + 360) % 360 }; };
      let hour = Math.max(12, Math.min(21, Math.floor(now() / 60) % 24));
      const draw = () => { const date = Date.UTC(M().year || 2027, 6, 10, hour - 3, 0), s = sun(date), side = ["nord", "nord-est", "est", "sud-est", "sud", "sud-vest", "vest", "nord-vest"][Math.round(((s.az + 180) % 360) / 45) % 8];
        const len = hgt => s.alt > 1 ? Math.round(hgt / Math.tan(s.alt * Math.PI / 180)) : 0;
        h.draw(`<label class="k-range">Ora <b>${String(hour).padStart(2, "0")}:00</b><input type="range" min="8" max="21" value="${hour}" data-k="hour"></label>
          <article class="m-card is-hero"><p class="m-big">${s.alt > 1 ? `Soarele la ${Math.round(s.alt)}°` : "Soarele a apus"}</p><p class="m-meta">${s.alt > 1 ? `Umbra cade spre ${side}.` : "Nu mai e nevoie de umbră; ia ceva gros pentru briza de la mare."}</p></article>
          ${s.alt > 1 ? ["Scena principală (20 m)|20", "Turnul de lumini (12 m)|12", "Un cort de bar (4 m)|4"].map(x => { const [n, v] = x.split("|"); return `<p class="m-meta"><b>${n}</b>: umbră de ${len(+v)} m spre ${side}</p>`; }).join("") : ""}
          <p class="m-meta">Calculat cu poziția soarelui pe 10 iulie la Costinești (43,95° N). Stai pe latura de ${side} a structurilor mari.</p>`); };
      h.body.addEventListener("change", e => { if (e.target.dataset.k === "hour") { hour = +e.target.value; draw(); } });
      draw();
    } };
})();
