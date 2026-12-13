"use strict";

/* Vibo, asistentul festivalului, pe telefon (Acasă → Vibo). Ia locul listei Trusei de festival: întrebi în cuvintele tale,
   Vibo răspunde scurt și îți dă butoanele uneltelor potrivite (care se deschid ca înainte, prin Trusă).
   Răspunsul vine de la Claude, prin funcția askVibo (backend/functions/src/asistent.js). Fără cont, fără internet sau dacă
   serverul nu răspunde, Vibo caută singur, pe telefon, unealta potrivită după cuvinte, ca să nu rămâi fără răspuns.
   Conversația stă doar pe telefon (ultimele 30 de mesaje). mobile.js îl pornește: window.vsVibo(phone) → { view, click, mount }. */
window.vsVibo = phone => {
  const { esc, ico, toast } = phone;
  const KEY = "vibesync-vibo-v1";
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(log.slice(-30))); } catch {} };
  let log = read(), busy = false;
  const tools = () => Object.entries(window.vsKitTools || {}).filter(([, t]) => !t.hidden).map(([id, t]) => ({ id, title: t.title, text: t.text, icon: t.icon, tone: t.tone, group: t.group }));
  /* Paginile aplicației pe care Vibo le poate deschide (mobile.js → go). */
  const PAGES = [["pagina:harta", "Harta festivalului", "map", "Scenele, locurile, drumul până acolo"], ["pagina:program", "Programul serii", "calendar", "Concertele, salvarea lor, schimbările"],
    ["pagina:artisti", "Artiștii", "music", "Line-up-ul pe zile"], ["pagina:bilete", "Bilete", "ticket", "Cumperi sau faci upgrade"], ["pagina:ghid", "Ghidul festivalului", "compass", "Acces, camping, reguli, ce ai voie să aduci"],
    ["pagina:cozi", "Cozi acum", "clock", "Cea mai scurtă coadă la mâncare, bar, toalete"], ["pagina:amintiri", "Amintiri", "camera", "Momentul VibeSync și pozele festivalului"],
    ["pagina:wrapped", "Wrapped", "play", "Festivalul tău ca un film"], ["pagina:gasca", "Gașca mea", "users", "Prietenii pe hartă, „M-am pierdut”"], ["pagina:cont", "Contul meu", "user", "Biletul cu cod QR, brățara, limba"],
    ["pagina:sos", "SOS", "alert", "Ajutor de la echipa festivalului"]];
  const SUGGEST = ["Pierd ultimul tren?", "Unde mi-e cortul?", "Ce concerte prind până la 23:00?", "Nu mai am baterie", "Mi-e rău", "M-am pierdut de prieteni"];

  /* ---------- căutarea pe telefon, după cuvinte ---------- */
  const plain = text => String(text || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const WORDS = { acasa: "tren autobuz gara plec acasa ultimul ultima conexiune", cort: "cort masina parcat unde am lasat", baterie: "baterie bateria telefon moare descarcat procent",
    cadere: "cazut cad lesin rau ameteala", drum: "singur noapte camping insotit impreuna merg", retea: "semnal fara retea bluetooth mesaj", pierdute: "pierdut pierdut portofel cheie gasit obiect",
    apa: "apa sete cald caldura odihna", sunet: "sunet aud bine acustica", bas: "surd aud nu aud vibratie bas", setlist: "setlist ce am vazut concerte fost", nota: "bani plata datorie cine plateste nota",
    contact: "contact numar telefon instagram", nisip: "mesaj ascuns surpriza", secret: "secret scena secreta", marja: "cat fac timp ajung drum minute", intalnire: "intalnim intalnire punct prieteni ne vedem",
    reper: "gps gresit pozitie unde sunt qr", planificator: "plan concerte prind program seara artisti", compromis: "gasca impreuna alegem toti", rezerva: "rezerva daca se anuleaza plan b",
    confirmare: "sigur ora confirmat schimbat", intreaba: "ce pot vedea pana la", buget: "buget cost bani cat ma costa", calendar: "calendar alarma", bilete: "bilet vip gold general include",
    offline: "offline descarc fara internet salvez", stare: "inchis poarta coada", transport: "shuttle parcare masina loc", bis: "bis vot piesa", semnal: "internet semnal slab",
    accesibil: "scaun rulant carje dizabilitate rampa", linistit: "liniste zgomot liniste obosit anxietate", voce: "orb vad greu voce citit", asistenta: "asistenta ajutor intrare dizabilitate",
    comunicare: "nu pot vorbi surd card limba engleza strain", estompare: "fata ascund blur poza", selectie: "poza buna clara rafala",
    "pagina:harta": "harta unde este scena locul drum", "pagina:program": "program cine canta ora concert concerte seara", "pagina:artisti": "artist artisti line-up lineup",
    "pagina:bilete": "bilet bilete cumpar pret upgrade", "pagina:ghid": "reguli voie aduc camping acces intrare autobuz parcare ghid", "pagina:cozi": "coada cozi mancare bar toaleta",
    "pagina:amintiri": "poza poze amintiri moment", "pagina:wrapped": "wrapped rezumat film", "pagina:gasca": "gasca prieteni pierdut", "pagina:cont": "cont qr bratara cashless sold limba",
    "pagina:sos": "sos ajutor urgenta medic" };
  function local(question) {
    const q = plain(question), words = q.split(/[^a-z0-9:]+/).filter(w => w.length > 2);
    if (/\b(sos|urgent|ambulanta|sange|ranit|bataie|atac)\b/.test(q)) return { reply: "Dacă e o urgență, ține apăsat butonul roșu SOS din colțul de sus timp de 2 secunde: vine echipa la tine.", tools: ["cadere"] };
    const scored = [...PAGES.map(([id, title, , text]) => ({ id, title, text })), ...tools()].map(t => { const hay = plain(`${t.title} ${t.text} ${WORDS[t.id] || ""}`); return { t, score: words.reduce((s, w) => s + (hay.includes(w) ? (WORDS[t.id] && plain(WORDS[t.id]).includes(w) ? 3 : 1) : 0), 0) }; })
      .filter(x => x.score > 0).sort((a, b) => b.score - a.score).filter((x, i, all) => x.score * 2 > all[0].score).slice(0, 3);
    return scored.length ? { reply: scored.length === 1 ? "Asta te ajută:" : "Uite ce te poate ajuta:", tools: scored.map(x => x.t.id), local: true }
      : { reply: "N-am găsit ceva potrivit. Încearcă altfel, de exemplu „unde mi-e cortul” sau „pierd trenul?”, ori deschide toate uneltele de mai jos.", tools: [], local: true };
  }
  /* Tot ce știe aplicația acum, ca text: Vibo răspunde din asta, nu din ce și-ar imagina. */
  const words = value => { const out = []; const walk = v => { if (v == null) return; if (typeof v === "string") { if (v.length > 2 && !/^(#|var\(|[a-z]+$)/.test(v)) out.push(v); } else if (Array.isArray(v)) v.forEach(walk); else if (typeof v === "object") Object.values(v).forEach(walk); }; walk(value); return out.join("; "); };
  const guide = name => { try { return typeof globalThis[name] !== "undefined" ? globalThis[name] : (0, eval)(`typeof ${name} !== "undefined" ? ${name} : null`); } catch { return null; } };
  function context() {
    const M = festivalModel, spots = phone.spots || {}, user = window.vsAuth?.user, squad = window.vsSquad?.current?.();
    const show = s => `${s.start}–${s.end} ${s.name}${s.genre ? " (" + s.genre + ")" : ""}, ${M.stages[s.stage]?.name || s.stage}${s.cancelled ? ", ANULAT" : s.status === "live" ? ", cântă acum" : s.status === "finished" ? ", s-a terminat" : ""}`;
    return [`Festival: ${M.festival === "nibiru" ? "NIBIRU" : "Beach, Please!"}, Costinești, ${typeof M.dayName === "function" ? M.dayName() : ""}. Ora acum: ${M.clock}.`,
      `Locul ales pe hartă: ${phone.spotName(phone.here())}.`,
      `Programul serii: ${phone.shows().map(show).join(" | ")}.`,
      `Concerte salvate de participant: ${phone.shows().filter(s => phone.savedIds().includes(s.id)).map(s => s.name).join(", ") || "niciunul"}.`,
      `Locuri pe hartă: ${Object.values(spots).map(s => s.name + (s.info ? ` (${s.info})` : "")).join("; ")}.`,
      `Aglomerația pe zone: ${Object.entries(M.zones).map(([, z]) => `${z.name} ${z.crowd}%`).join(", ")}.`,
      `Bilete: ${Object.values(M.tickets).map(t => `${t.name} ${t.price} lei, intrare pe ${t.entry}`).join("; ")}. ${Object.values(M.zones).filter(z => z.description).map(z => `${z.name}: ${z.description}`).join(" ")}`,
      `Ghid · reguli: ${words(guide("RULES"))}. Ai voie: ${words(guide("ALLOWED"))}. Nu ai voie: ${words(guide("FORBIDDEN"))}. Camping: ${words(guide("CAMPING"))}. Sosire: ${words(guide("ARRIVALS"))}. Autobuze: ${words(guide("BUS_LINES"))}.`,
      `Participantul: ${user ? `are cont (${user.name || "fără nume"})` : "nu e intrat în cont"}${squad?.code ? `, e în gașca „${squad.name || squad.code}” cu ${squad.members?.length || 0} oameni` : ""}.`,
      `În aplicație: Acasă (vremea, scurtături), Hartă, Program, Amintiri (Momentul VibeSync, o poză dublă pe oră; Wrapped), Gașca mea, Contul meu, butonul SOS sus (ține apăsat 2 secunde), notificări la clopoțel.`].join("\n");
  }

  /* ---------- pagina ---------- */
  const toolButton = id => { const page = PAGES.find(([p]) => p === id); if (page) return `<button type="button" class="vb-tool" data-act="vibo-tool" data-id="${esc(id)}" style="--tone:var(--m-accent)">${ico(page[2], 16)}<span>${esc(page[1])}</span>${ico("chevron", 14)}</button>`;
    const t = (window.vsKitTools || {})[id]; return t ? `<button type="button" class="vb-tool" data-act="vibo-tool" data-id="${esc(id)}" style="--tone:${t.tone}">${ico(t.icon, 16)}<span>${esc(t.title)}</span>${ico("chevron", 14)}</button>` : ""; };
  const bubble = m => `<div class="vb-msg is-${m.role}"><p>${esc(m.text)}</p>${(m.tools || []).map(toolButton).join("")}</div>`;
  function groups() {
    const NAMES = { drum: "Drum și orientare", plan: "Planifică seara", oficial: "De la organizator", acces: "Accesibilitate", muzica: "Muzică", prieteni: "Cu gașca", lab: "Poze" };
    const by = {}; tools().forEach(t => (by[t.group] = by[t.group] || []).push(t));
    return Object.entries(by).map(([g, list]) => `<p class="m-label">${esc(NAMES[g] || g)}</p><div class="vb-all-list">${list.map(t => toolButton(t.id)).join("")}</div>`).join("");
  }
  function view() {
    return `<section class="vb" aria-label="Vibo">
      <header class="vb-head"><span class="vb-avatar" aria-hidden="true">${ico("sparkle", 24)}</span><div><h1 class="m-title">Vibo</h1><p class="m-lead">Asistentul tău de festival. Întreabă-mă orice despre festival și aplicație: program, bilete, harta, reguli, gașca, cortul, trenul.</p></div></header>
      <div class="vb-log" id="vb-log" aria-live="polite">${log.length ? log.map(bubble).join("") : `<div class="vb-msg is-assistant"><p>Salut! Sunt Vibo. Spune-mi ce ai nevoie și îți arăt unealta potrivită.</p></div>`}
        ${busy ? '<div class="vb-msg is-assistant is-typing"><p><i></i><i></i><i></i></p></div>' : ""}</div>
      ${log.length ? "" : `<div class="m-chips vb-chips">${SUGGEST.map(s => `<button type="button" class="m-chip" data-act="vibo-ask" data-id="${esc(s)}">${esc(s)}</button>`).join("")}</div>`}
      <div class="vb-input"><input id="vb-text" maxlength="400" placeholder="Scrie o întrebare…" autocomplete="off" aria-label="Întrebarea pentru Vibo" ${busy ? "disabled" : ""}>
        <button type="button" class="vb-send" data-act="vibo-send" aria-label="Trimite" ${busy ? "disabled" : ""}>${ico("send", 18)}</button></div>
      <details class="vb-all"><summary>${ico("grid", 16)} Toate uneltele (${tools().length})</summary>${groups()}</details>
      ${log.length ? '<button type="button" class="m-link vb-clear" data-act="vibo-clear">Începe o conversație nouă</button>' : ""}
    </section>`;
  }
  function redraw() {
    const box = phone.root.querySelector(".vb");
    if (!box) return;
    const typed = box.querySelector("#vb-text")?.value || "";
    box.outerHTML = view();
    mount(); const input = phone.root.querySelector("#vb-text"); if (input) { input.value = typed; if (!busy) input.focus({ preventScroll: true }); }
  }
  function mount() {
    const logBox = phone.root.querySelector("#vb-log"); if (logBox) logBox.scrollTop = logBox.scrollHeight;
    const input = phone.root.querySelector("#vb-text");
    if (input && !input.dataset.bound) { input.dataset.bound = "1"; input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); ask(input.value); } }); }
    phone.root.querySelector(".vb")?.scrollIntoView?.({ block: "end" });
  }
  async function ask(text) {
    text = String(text || "").trim().slice(0, 400);
    if (!text || busy) return;
    const input = phone.root.querySelector("#vb-text"); if (input) input.value = "";
    log.push({ role: "user", text }); busy = true; save(); redraw();
    let answer;
    try {
      if (!window.vsAuth?.user || navigator.onLine === false) throw new Error("local");
      answer = await vsApi.lib.call("askVibo", { messages: log.map(m => ({ role: m.role, text: m.text })), actions: [...PAGES.map(([id, title, , text]) => ({ id, title, text })), ...tools().map(({ id, title, text }) => ({ id, title, text }))], context: context() }, { timeout: 45000 });
      /* Modelul mic uită uneori butoanele: dacă n-a ales nimic, le caută telefonul după întrebare. */
      if (!answer.tools?.length) answer.tools = local(text).tools;
    } catch (error) {
      answer = local(text);
      if (error.message !== "local" && error.code !== "functions/unauthenticated") answer.reply = (error.message && !/internal|local/i.test(error.message) && !error.fallback ? error.message + " " : "") + answer.reply;
    }
    log.push({ role: "assistant", text: answer.reply, tools: answer.tools || [] });
    busy = false; save(); redraw();
  }
  function click(act, target) {
    if (act === "vibo-send") return ask(phone.root.querySelector("#vb-text")?.value);
    if (act === "vibo-ask") return ask(target.dataset.id);
    if (act === "vibo-tool") return target.dataset.id.startsWith("pagina:") ? phone.go?.(target.dataset.id.slice(7)) : phone.kit()?.open(target.dataset.id);
    if (act === "vibo-clear") { log = []; save(); return redraw(); }
  }
  return { view, click, mount };
};
