"use strict";

/* Poarta de login, doar când e nevoie de cont. Site-ul și telefonul se pot vizita fără cont (harta, programul, artiștii,
   biletele de văzut, ghidul, SOS); poarta apare abia când faci ceva ce cere cont: cumperi bilet, deschizi Contul meu sau
   Biletul meu, faci upgrade. Paginile o cer cu window.vsNeedAccount(motiv, apoi): motivul apare pe poartă, iar după
   intrare acțiunea continuă singură. „Nu acum” o închide. După intrare, fiecare ajunge în interfața lui:
     - organizator  → interfața de administrare (index.html, panoul organizatorului), pe orice ecran;
     - participant pe telefon → mobile.html (codul de telefon, separat);
     - participant pe calculator → site-ul web (index.html).
   Rolul ultimului cont e ținut minte (vibesync-role), ca pagina potrivită să se deschidă direct data viitoare, fără să
   clipească altă interfață; cu „Rămâi conectat” debifat, doar până se închide browserul (sessionStorage).
   Folosește doar window.vsAuth (auth.js): signIn, signUp, onChange, ready, remembers. */
/* Bifa „Rămâi conectat”, aceeași în poarta de login, în dialogul site-ului (autentificare.js) și pe telefon
   (mobile-memories.js). Pornește cum a ales omul data trecută (implicit bifată). Stilul: frontend/cont/login.css. */
window.vsRememberBox = (auth = window.vsAuth) => `<label class="vs-remember">
    <input class="vs-remember-box" type="checkbox" name="remember"${auth?.remembers?.() === false ? "" : " checked"}>
    <span><b>Rămâi conectat</b><small>Debifează pe un dispozitiv care nu e al tău: ieși singur când închizi browserul.</small></span>
  </label>`;

(() => {
  const auth = window.vsAuth;
  if (!auth) return;
  const html = document.documentElement;
  const ROLE = "vibesync-role";
  const phone = matchMedia("(max-width: 820px)");
  const installed = navigator.userAgent.includes("VibeSyncAndroid/") || navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const here = /mobile\.html$/.test(location.pathname) ? "mobile.html" : "index.html";
  let gate = null, tab = "in", who = "participant", busy = false, why = "", then = null;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const remember = user => {
    try {
      localStorage.removeItem(ROLE);
      sessionStorage.removeItem(ROLE);
      if (user) (auth.remembers() ? localStorage : sessionStorage).setItem(ROLE, user.role === "organizer" ? "organizer" : who === "staff" ? "staff" : "participant");
    } catch {}
  };
  /* Organizatorul → pagina Organizator; staff-ul (ușa „Staff”) → pagina Staff, făcută pentru telefon. */
  const targetFor = user => user.role === "organizer" && who === "organizer" ? "organizator.html" : user.role === "organizer" ? "index.html"
    : who === "staff" ? "staff.html" : phone.matches || installed ? "mobile.html" : "index.html";

  function route(user) {
    remember(user);
    const where = targetFor(user);
    if (where !== here) { location.replace(where + location.search + location.hash); return; }
    const next = then;
    then = null;
    hide();
    if (next) setTimeout(next, 0);
  }

  function hide() {
    why = "";
    html.classList.remove("vs-asking");
    if (!gate) { html.classList.remove("vs-locked"); return; }
    gate.classList.add("is-leaving");
    html.classList.remove("vs-locked");
    const old = gate;
    gate = null;
    setTimeout(() => old.remove(), 450);
  }

  /* Două uși separate: Participant (Am cont / Cont nou) și Organizator (doar intrare, direct în panoul de administrare). */
  function form() {
    const org = who === "organizer" || who === "staff";
    const up = !org && tab === "up";
    return `
      <div class="vs-gate-tabs vs-gate-who" role="tablist" aria-label="Tipul contului">${[["participant","Participant"],["organizer","Organizator"],["staff","Staff"]].map(([id, label]) =>
        `<button type="button" role="tab" data-gate-who="${id}" aria-selected="${id === who}">${label}</button>`).join("")}</div>
      ${org ? "" : `<div class="vs-gate-tabs" role="tablist">${[["in","Am cont"],["up","Cont nou"]].map(([id, label]) =>
        `<button type="button" role="tab" data-gate-tab="${id}" aria-selected="${id === tab}">${label}</button>`).join("")}</div>`}
      <form class="vs-gate-form" novalidate>
        ${up ? '<label>Nume<input name="name" type="text" autocomplete="name" required></label>' : ""}
        <label>${up ? "E-mail" : who === "staff" ? "Utilizator sau e-mail (staff)" : org ? "Utilizator sau e-mail de organizator" : "E-mail sau utilizator"}<input name="email" type="${up ? "email" : "text"}" autocomplete="${up ? "email" : "username"}" autocapitalize="none" spellcheck="false" required></label>
        <label>Parolă<input name="password" type="password" autocomplete="${up ? "new-password" : "current-password"}" minlength="6" required></label>
        ${window.vsRememberBox(auth)}
        <p class="vs-gate-error" role="alert" hidden></p>
        <button type="submit" class="vs-gate-submit">${up ? "Creează contul" : who === "staff" ? "Intră ca staff" : org ? "Intră în panoul organizatorului" : "Intră"}</button>
      </form>
      <p class="vs-gate-note">${who === "staff" ? "Pentru voluntarii de pe teren: intri cu contul tău (sau contul demo „staff”) și ajungi pe pagina Staff. Prima dată îți cere codul echipei."
        : org ? "Doar pentru echipa festivalului: intri cu contul primit și ajungi direct în panoul de administrare."
        : up ? "Contul nou este de participant. Conturile de organizator le activează echipa festivalului."
        : "Ești organizator? Alege fila „Organizator” de sus."}</p>`;
  }

  function show(loading = false) {
    /* Cerută de o acțiune, poarta stă peste pagină, iar pagina rămâne în spate (vs-asking); altfel o acoperă (vs-locked). */
    html.classList.add(why ? "vs-asking" : "vs-locked");
    if (!gate) {
      gate = document.createElement("section");
      gate.id = "vs-gate";
      gate.className = "vs-gate";
      gate.setAttribute("role", "dialog");
      gate.setAttribute("aria-modal", "true");
      gate.setAttribute("aria-labelledby", "vs-gate-title");
      document.body.append(gate);
      gate.addEventListener("click", onClick);
      gate.addEventListener("submit", onSubmit);
    }
    gate.innerHTML = `
      <div class="vs-gate-glow" aria-hidden="true"></div>
      <div class="vs-gate-card">
        ${window.vsLang ? vsLang.switcher() : ""}
        <div class="vs-gate-brand"><img src="assets/mark.svg" alt="" width="34" height="34"><span>Vibe<b>Sync</b></span></div>
        <h1 id="vs-gate-title">Intră în <em>festival.</em></h1>
        <p class="vs-gate-lead">${why ? esc(why) : "Un singur cont pentru tot festivalul. Te ducem automat pe site, pe telefon sau în panoul organizatorului."}</p>
        <div class="vs-gate-body">${loading ? '<p class="vs-gate-loading"><i aria-hidden="true"></i> Se verifică sesiunea…</p>' : form()}</div>
        ${why && !loading ? '<button type="button" class="vs-gate-later" data-gate-close>Nu acum, mă mai uit</button>' : ""}
      </div>`;
    if (!loading) gate.querySelector("input")?.focus({ preventScroll: true });
  }

  function onClick(event) {
    if (event.target.closest("[data-gate-close]") && !busy) { then = null; return hide(); }
    const door = event.target.closest("[data-gate-who]");
    if (door && !busy) { who = door.dataset.gateWho; tab = "in"; return show(); }
    const button = event.target.closest("[data-gate-tab]");
    if (!button || busy) return;
    tab = button.dataset.gateTab;
    show();
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const formEl = event.target, data = new FormData(formEl);
    const error = formEl.querySelector(".vs-gate-error"), submit = formEl.querySelector(".vs-gate-submit");
    error.hidden = true;
    busy = true;
    submit.disabled = true;
    submit.textContent = "Se verifică…";
    try {
      const keep = { remember: !formEl.elements.remember || formEl.elements.remember.checked };
      const user = who === "organizer"
        ? await auth.signInOrganizer(data.get("email"), data.get("password"), keep)
        : tab === "in"
        ? await auth.signIn(data.get("email"), data.get("password"), keep)
        : await auth.signUp(data.get("name"), data.get("email"), data.get("password"), keep);
      busy = false;
      route(user);
    } catch (problem) {
      busy = false;
      error.innerHTML = esc(problem.message || "Nu a mers. Încearcă din nou.");
      error.hidden = false;
      submit.disabled = false;
      submit.textContent = who === "staff" ? "Intră ca staff" : who === "organizer" ? "Intră în panoul organizatorului" : tab === "in" ? "Intră" : "Creează contul";
    }
  }

  /* Pagina cere cont pentru o acțiune: cu cont, acțiunea merge direct; fără, poarta o explică și o reia după intrare. */
  window.vsNeedAccount = (reason, next) => {
    if (auth.user) return next?.();
    why = reason || "Pentru asta ai nevoie de un cont VibeSync.";
    then = next || null;
    tab = "in";
    who = "participant";
    show();
  };
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && gate && why && !busy) { then = null; hide(); }
  });

  html.classList.remove("vs-locked");
  auth.onChange(user => {
    if (busy) return;              /* intrarea din formular își face singură rutarea */
    if (user) route(user);
    else remember(null);
  });
  auth.ready.then(() => {
    if (auth.user) route(auth.user);
    else remember(null);
  });
})();
