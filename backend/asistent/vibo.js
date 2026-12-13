"use strict";

/* Vibo, asistentul festivalului, în fereastra deschisă din butonul plutitor. Întrebi în cuvintele tale,
   Vibo răspunde scurt și îți dă butoanele uneltelor potrivite (care se deschid ca înainte, prin Trusă).
   Răspunsul vine de la Gemma, prin funcția askVibo (backend/functions/src/asistent.js). Fără cont, fără internet sau dacă
   serverul nu răspunde, Vibo caută singur, pe telefon, unealta potrivită după cuvinte, ca să nu rămâi fără răspuns.
   Telefonul păstrează ultimele 30 de mesaje. */
window.vsVibo = phone => {
  const { esc, ico, toast } = phone;
  const KEY = "vibesync-vibo-v1";
  const read = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(saved) ? saved.filter(m => ["assistant", "user"].includes(m?.role) && typeof m.text === "string")
        .slice(-30).map(m => ({ role: m.role, text: m.text, tools: Array.isArray(m.tools) ? m.tools : [] })) : [];
    } catch { return []; }
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(log)); } catch {} };
  let log = read(), busy = false;
  const launcher = phone.root.querySelector(".m-vibo-launcher");
  const tools = () => Object.entries(window.vsKitTools || {}).filter(([, t]) => !t.hidden).map(([id, t]) => ({ id, title: t.title, text: t.text, icon: t.icon, tone: t.tone, group: t.group }));
  /* Paginile aplicației pe care Vibo le poate deschide (mobile.js → go). */
  const PAGES = [["pagina:harta", "Harta festivalului", "map", "Scenele, locurile, drumul până acolo"], ["pagina:program", "Programul serii", "calendar", "Concertele, salvarea lor, schimbările"],
    ["pagina:artisti", "Artiștii", "music", "Line-up-ul pe zile"], ["pagina:bilete", "Bilete", "ticket", "Cumperi sau faci upgrade"], ["pagina:ghid", "Ghidul festivalului", "compass", "Acces, camping, reguli, ce ai voie să aduci"],
    ["pagina:cozi", "Cozi acum", "clock", "Cea mai scurtă coadă la mâncare, bar, toalete"], ["pagina:amintiri", "Amintiri", "camera", "Momentul VibeSync și pozele festivalului"],
    ["pagina:wrapped", "Wrapped", "play", "Festivalul tău ca un film"], ["pagina:gasca", "Gașca mea", "users", "Prietenii pe hartă, „M-am pierdut”"], ["pagina:cont", "Contul meu", "user", "Biletul cu cod QR, brățara, limba"],
    ["pagina:sos", "SOS", "alert", "Ajutor de la echipa festivalului"],
    ["pagina:festival", "Alege festivalul", "down", "Schimbă festivalul din antet: Beach, Please! sau NIBIRU"]];
  const SUGGEST = [
    ["Pierd ultimul tren?", ["acasa"]], ["Unde mi-e cortul?", ["cort"]],
    ["Ce concerte prind până la 23:00?", ["planificator", "pagina:program"]], ["Nu mai am baterie", ["baterie"]],
    ["Mi-e rău", ["pagina:sos"]], ["M-am pierdut de prieteni", ["pagina:gasca"]],
  ];

  /* ---------- căutarea pe telefon, după cuvinte ---------- */
  const plain = text => String(text || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const WORDS = { acasa: "tren autobuz gara plec acasa ultimul ultima conexiune train bus station", cort: "cort masina parcat unde am lasat tent", baterie: "baterie bateria telefon moare descarcat procent battery charging",
    cadere: "cazut cad lesin rau ameteala", drum: "singur noapte camping insotit impreuna merg", retea: "semnal fara retea bluetooth mesaj", pierdute: "pierdut pierdut portofel cheie gasit obiect",
    apa: "apa sete cald caldura odihna", sunet: "sunet aud bine acustica", bas: "surd aud nu aud vibratie bas", setlist: "setlist ce am vazut concerte fost", nota: "bani plata datorie cine plateste nota",
    contact: "contact numar telefon instagram", nisip: "mesaj ascuns surpriza", secret: "secret scena secreta", marja: "cat fac timp ajung drum minute", intalnire: "intalnim intalnire punct prieteni ne vedem",
    reper: "gps gresit pozitie unde sunt qr", planificator: "plan concerte prind program seara artisti", compromis: "gasca impreuna alegem toti", rezerva: "rezerva daca se anuleaza plan b",
    confirmare: "sigur ora confirmat schimbat", intreaba: "ce pot vedea pana la", buget: "buget cost bani cat ma costa", calendar: "calendar alarma", bilete: "bilet vip gold general include",
    offline: "offline descarc fara internet salvez", stare: "inchis poarta coada", transport: "shuttle parcare masina loc", bis: "bis vot piesa", semnal: "internet semnal slab",
    accesibil: "scaun rulant carje dizabilitate rampa", linistit: "liniste zgomot liniste obosit anxietate", voce: "orb vad greu voce citit", asistenta: "asistenta ajutor intrare dizabilitate",
    comunicare: "nu pot vorbi surd card limba engleza strain", estompare: "fata ascund blur poza", selectie: "poza buna clara rafala",
    "pagina:harta": "harta unde este scena locul drum map stage", "pagina:program": "program cine canta ora concert concerte seara schedule shows", "pagina:artisti": "artist artisti line-up lineup performers",
    "pagina:bilete": "bilet bilete cumpar pret upgrade tickets ticket", "pagina:ghid": "reguli voie aduc camping acces intrare autobuz parcare ghid guide rules entry parking", "pagina:cozi": "coada cozi mancare bar toaleta queues food toilets",
    "pagina:amintiri": "poza poze amintiri moment memories photos", "pagina:wrapped": "wrapped rezumat film recap", "pagina:gasca": "gasca prieteni pierdut squad friends", "pagina:cont": "cont qr bratara cashless sold limba account wristband language",
    "pagina:sos": "sos ajutor urgenta medic" };
  const STOP = new Set("care ce unde cum cat pana sunt este pentru vreau poti imi mai mea meu asta unei dintre the what where how can could please with from".split(" "));
  const urgent = q => /\b(sos|urgent|urgenta|ambulant[ae]|sange|ranit[ae]?|lesin(?:at)?|bataie|atac|emergency|ambulance|injured|fainted)\b|\bmi[- ]e rau\b/i.test(plain(q));
  const urgentReply = () => ({
    reply: "Dacă e o urgență, sună la 112. Pentru echipa festivalului, apasă SOS, alege tipul și locul, apoi ține apăsat butonul de trimitere timp de 2 secunde.",
    tools: ["pagina:sos"],
  });
  function quickReply(question) {
    if (urgent(question)) return urgentReply();
    if (/\b(schimb|schimba|aleg|alege|selectez|selecteaza|switch|change|choose|select)\s+(?:(?:pe|la|the|to)\s+)?(festival(?:ul|s)?|nibiru|beach)\b/.test(plain(question))) {
      return { reply: "Apasă pe numele festivalului din antet, apoi alege Beach, Please! sau NIBIRU.", tools: ["pagina:festival"] };
    }
    return null;
  }
  /* „Ce cântă diseară la Beach Arena?”, „Cine cântă acum?”: răspunsul vine direct din programul de pe telefon, și fără
     cont sau internet. Recunoaște scena după nume sau după cuvântul ei propriu (arena, space, hype...). */
  const GENERIC = new Set(["stage", "beach", "please", "music", "spot", "scena", "the"]);
  function scheduleReply(question) {
    const q = plain(question);
    const stage = Object.entries(festivalModel.stages || {}).find(([, s]) => {
      const name = plain(s.name);
      return q.includes(name) || name.split(/[^a-z0-9]+/).some(w => w.length > 3 && !GENERIC.has(w) && new RegExp(`\\b${w}\\b`).test(q));
    });
    const about = /\b(concert\w*|canta|canti|programul?|line-?up|setul|diseara|playing|plays|tonight)\b/.test(q)
      || (/\b(cine|acum|urmeaza|urmatorul|who|now)\b/.test(q) && (stage || /\b(canta|scena|scene)\b/.test(q)));
    if (!about) return null;
    const all = phone.shows().filter(s => !stage || s.stage === stage[0]);
    const where = stage ? ` la ${stage[1].name}` : "";
    const dot = text => /[.!?]$/.test(text) ? text : text + ".";
    const line = s => `${s.start}–${s.end} ${s.name}${stage ? "" : ` (${festivalModel.stages[s.stage]?.name || s.stage})`}${s.cancelled ? ", anulat" : ""}`;
    if (/\b(acum|now)\b/.test(q)) {
      const live = all.filter(s => s.status === "live" && !s.cancelled);
      const next = all.find(s => s.status !== "live" && s.status !== "finished" && !s.cancelled);
      const reply = live.length ? dot(`Acum cântă${where}: ${live.map(line).join("; ")}`)
        : `Acum nu cântă nimeni${where}.${next ? ` Urmează ${dot(line(next))}` : ""}`;
      return { reply, tools: ["pagina:program"] };
    }
    const left = all.filter(s => s.status !== "finished");
    if (!left.length) return { reply: `Diseară nu mai e niciun concert${where}.`, tools: ["pagina:program"] };
    return { reply: dot(`Diseară${where}: ${left.slice(0, 6).map(line).join("; ")}${left.length > 6 ? `, și încă ${left.length - 6}` : ""}`), tools: ["pagina:program"] };
  }
  function local(question, suggested = []) {
    const words = [...new Set(plain(question).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)))];
    if (suggested.length) return { reply: "Uite ce te poate ajuta:", tools: suggested };
    const schedule = scheduleReply(question);
    if (schedule) return schedule;
    const scored = [...PAGES.map(([id, title, , text]) => ({ id, title, text })), ...tools()].map(t => { const hay = plain(`${t.title} ${t.text} ${WORDS[t.id] || ""}`); return { t, score: words.reduce((s, w) => s + (hay.includes(w) ? (WORDS[t.id] && plain(WORDS[t.id]).includes(w) ? 3 : 1) : 0), 0) }; })
      .filter(x => x.score > 0).sort((a, b) => b.score - a.score).filter((x, i, all) => x.score * 2 > all[0].score).slice(0, 3);
    return scored.length ? { reply: scored.length === 1 ? "Asta te ajută:" : "Uite ce te poate ajuta:", tools: scored.map(x => x.t.id) }
      : { reply: "N-am găsit ceva potrivit. Încearcă altă formulare sau caută în lista de unelte.", tools: [] };
  }
  /* Tot ce știe aplicația acum, ca text: Vibo răspunde din asta, nu din ce și-ar imagina. */
  const words = value => { const out = []; const walk = v => { if (v == null) return; if (typeof v === "string") { if (v.length > 2 && !/^(#|var\(|[a-z]+$)/.test(v)) out.push(v); } else if (Array.isArray(v)) v.forEach(walk); else if (typeof v === "object") Object.values(v).forEach(walk); }; walk(value); return out.join("; "); };
  function context() {
    const M = festivalModel, spots = phone.spots || {}, squad = window.vsSquad?.current?.();
    const show = s => `${s.start}–${s.end} ${s.name}${s.genre ? " (" + s.genre + ")" : ""}, ${M.stages[s.stage]?.name || s.stage}${s.cancelled ? ", ANULAT" : s.status === "live" ? ", cântă acum" : s.status === "finished" ? ", s-a terminat" : ""}`;
    return [`Festival: ${M.festival === "nibiru" ? "NIBIRU" : "Beach, Please!"}, Costinești, ${typeof M.dayName === "function" ? M.dayName() : ""}. Ora acum: ${M.clock}.`,
      "Pentru schimbarea festivalului, apasă pe numele festivalului din antet și alege Beach, Please! sau NIBIRU.",
      `Locul ales pe hartă: ${phone.spotName(phone.here())}.`,
      `Programul serii: ${phone.shows().map(show).join(" | ")}.`,
      `Concerte salvate de participant: ${phone.shows().filter(s => phone.savedIds().includes(s.id)).map(s => s.name).join(", ") || "niciunul"}.`,
      `Locuri pe hartă: ${Object.values(spots).map(s => s.name + (s.info ? ` (${s.info})` : "")).join("; ")}.`,
      `Aglomerația pe zone: ${Object.entries(M.zones).map(([, z]) => `${z.name} ${z.crowd}%`).join(", ")}.`,
      `Bilete: ${Object.values(M.tickets).map(t => `${t.name} ${t.price} lei, intrare pe ${t.entry}`).join("; ")}. ${Object.values(M.zones).filter(z => z.description).map(z => `${z.name}: ${z.description}`).join(" ")}`,
      `Ghid · reguli: ${words(typeof RULES === "undefined" ? null : RULES)}. Ai voie: ${words(typeof ALLOWED === "undefined" ? null : ALLOWED)}. Nu ai voie: ${words(typeof FORBIDDEN === "undefined" ? null : FORBIDDEN)}. Camping: ${words(typeof CAMPING === "undefined" ? null : CAMPING)}. Sosire: ${words(typeof ARRIVALS === "undefined" ? null : ARRIVALS)}. Autobuze: ${words(typeof BUS_LINES === "undefined" ? null : BUS_LINES)}.`,
      `Gașca participantului: ${squad?.code ? `${squad.members?.length || 0} membri` : "nu este într-o gașcă"}.`,
      "În aplicație: Acasă (vremea, scurtături), Hartă, Program, Amintiri (Momentul VibeSync și Wrapped), Gașca mea, Contul meu, SOS în antet, notificări la clopoțel, Vibo jos în dreapta."].join("\n");
  }

  /* ---------- pagina ---------- */
  const toolButton = id => { const page = PAGES.find(([p]) => p === id); if (page) return `<button type="button" class="vb-tool" data-act="vibo-tool" data-id="${esc(id)}" style="--tone:var(--m-accent)">${ico(page[2], 16)}<span>${esc(id === "pagina:cont" && !window.vsAuth?.user ? "Intră în cont" : page[1])}</span>${ico("chevron", 14)}</button>`;
    const t = (window.vsKitTools || {})[id]; return t && !t.hidden ? `<button type="button" class="vb-tool" data-act="vibo-tool" data-id="${esc(id)}" style="--tone:${t.tone}">${ico(t.icon, 16)}<span>${esc(t.title)}</span>${ico("chevron", 14)}</button>` : ""; };
  const bubble = m => `<div class="vb-msg is-${m.role}"><p${m.role === "user" ? ' translate="no"' : ""}>${esc(m.text)}</p>${(m.tools || []).map(toolButton).join("")}</div>`;
  function groups() {
    const NAMES = { drum: "Drum și orientare", plan: "Planifică seara", oficial: "De la organizator", acces: "Accesibilitate", muzica: "Muzică", prieteni: "Cu gașca", lab: "Poze" };
    const by = {}; tools().forEach(t => (by[t.group] = by[t.group] || []).push(t));
    return Object.entries(by).map(([g, list]) => `<p class="m-label">${esc(NAMES[g] || g)}</p><div class="vb-all-list">${list.map(t => toolButton(t.id)).join("")}</div>`).join("");
  }
  const greeting = '<div class="vb-msg is-assistant"><p>Salut! Sunt Vibo. Cu ce te pot ajuta la festival?</p></div>';
  const typing = '<div class="vb-msg is-assistant is-typing" role="status" aria-label="Vibo scrie"><p aria-hidden="true"><i></i><i></i><i></i></p></div>';
  const dialog = document.createElement("dialog");
  dialog.className = "vb";
  dialog.id = "m-vibo";
  dialog.setAttribute("aria-labelledby", "vb-title");
  dialog.innerHTML = `
    <header class="vb-head"><span class="vb-avatar" aria-hidden="true">${ico("sparkle", 23)}</span>
      <div><h2 id="vb-title">Vibo</h2><p>Asistentul tău de festival</p></div>
      <button type="button" class="vb-close" data-act="vibo-close" aria-label="Închide Vibo" autofocus>${ico("close", 20)}</button>
    </header>
    <div class="vb-body" tabindex="-1">
      <div class="vb-log" role="log" aria-label="Conversație cu Vibo">${log.length ? log.map(bubble).join("") : greeting}</div>
      <div class="vb-chips"${log.length ? " hidden" : ""}>${SUGGEST.map(([question], index) => `<button type="button" class="m-chip" data-act="vibo-ask" data-id="${index}">${esc(question)}</button>`).join("")}</div>
      <details class="vb-all"><summary>${ico("grid", 16)}<span>Toate uneltele</span><span class="vb-count">${tools().length}</span>${ico("down", 16)}</summary>${groups()}</details>
      <button type="button" class="vb-clear m-link" data-act="vibo-clear"${log.length ? "" : " hidden"}>Începe o conversație nouă</button>
    </div>
    <form class="vb-composer">
      <div class="vb-input"><input id="vb-text" type="text" maxlength="400" placeholder="Scrie o întrebare…" autocomplete="off" enterkeyhint="send" aria-label="Întrebarea pentru Vibo" required>
        <button type="submit" class="vb-send" aria-label="Trimite">${ico("send", 18)}</button></div>
    </form>`;
  phone.root.append(dialog);
  launcher.hidden = false;
  const body = dialog.querySelector(".vb-body"), logBox = dialog.querySelector(".vb-log");
  const form = dialog.querySelector("form"), input = form.elements[0], send = form.querySelector(".vb-send");
  const suggestions = dialog.querySelector(".vb-chips"), clear = dialog.querySelector(".vb-clear");

  function scrollToReply() {
    if (!dialog.open) return;
    body.scrollTop = Math.max(0, logBox.offsetHeight - body.clientHeight + 20);
  }
  const viewport = window.visualViewport;
  function fitViewport() {
    if (!dialog.open || !viewport) return;
    dialog.style.setProperty("--vb-viewport", viewport.height + "px");
    dialog.style.setProperty("--vb-keyboard", Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + "px");
  }
  function open() {
    if (dialog.open) return;
    dialog.showModal();
    launcher.setAttribute("aria-expanded", "true");
    fitViewport();
    scrollToReply();
  }
  function close() { if (dialog.open) dialog.close(); }
  dialog.addEventListener("close", () => { if (!dialog.open) launcher.setAttribute("aria-expanded", "false"); });
  viewport?.addEventListener("resize", fitViewport);
  viewport?.addEventListener("scroll", fitViewport);
  let onBackdrop = false;
  dialog.addEventListener("pointerdown", event => { onBackdrop = event.target === dialog; });
  dialog.addEventListener("click", event => { if (onBackdrop && event.target === dialog) close(); });
  form.addEventListener("submit", event => { event.preventDefault(); ask(input.value); });

  function setBusy(value) {
    busy = value;
    send.disabled = value;
    clear.disabled = value;
    input.readOnly = value;
  }
  function append(message) {
    log.push(message);
    if (log.length > 30) { log.shift(); logBox.firstElementChild?.remove(); }
    logBox.insertAdjacentHTML("beforeend", bubble(message));
    save();
  }
  async function ask(text, source = text, suggested = []) {
    text = String(text || "").trim().slice(0, 400);
    if (!text || busy) return;
    input.value = "";
    if (!log.length) logBox.replaceChildren();
    if (suggestions.contains(document.activeElement)) body.focus({ preventScroll: true });
    suggestions.hidden = true;
    clear.hidden = false;
    setBusy(true);
    append({ role: "user", text });
    const known = quickReply(source);
    const fallback = known || local(source, suggested);
    let answer = fallback;
    if (!known && window.vsAuth?.user && navigator.onLine !== false) {
      logBox.insertAdjacentHTML("beforeend", typing);
      scrollToReply();
      try {
        await vsApi.lib.start();
        const result = await vsApi.lib.call("askVibo", {
          messages: log.slice(-10).map(m => ({ role: m.role, text: m.text })),
          actions: [...PAGES.map(([id, title, , text]) => ({ id, title, text })), ...tools().map(({ id, title, text }) => ({ id, title, text }))],
          context: context(),
        }, { timeout: 45000 });
        if (typeof result?.reply === "string" && result.reply.trim()) {
          answer = { reply: result.reply, tools: Array.isArray(result.tools) && result.tools.length ? result.tools : fallback.tools };
        }
      } catch {
        /* Scurtăturile locale rămân disponibile dacă serverul nu răspunde. */
      } finally {
        logBox.querySelector(".is-typing")?.remove();
      }
    }
    append({ role: "assistant", text: answer.reply, tools: answer.tools });
    setBusy(false);
    scrollToReply();
  }
  function click(act, target) {
    if (act === "vibo-close") return close();
    if (act === "vibo-ask") {
      const [question, ids] = SUGGEST[Number(target.dataset.id)];
      return ask(target.textContent, question, ids);
    }
    if (act === "vibo-tool") {
      const id = target.dataset.id;
      close();
      return id.startsWith("pagina:") ? phone.go(id.slice(7)) : phone.kit()?.open(id);
    }
    if (act === "vibo-clear" && !busy) {
      log = [];
      save();
      logBox.innerHTML = greeting;
      suggestions.hidden = false;
      clear.hidden = true;
      input.value = "";
      input.focus({ preventScroll: true });
      body.scrollTop = 0;
    }
  }
  return { open, close, click, showing: () => dialog.open };
};
