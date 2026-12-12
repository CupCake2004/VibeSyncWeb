"use strict";

/* Intrarea în cont din site (dialogul), și rolul care vine din cont: organizatorul ajunge în panou. */

/* ---------- Cont: intrare, cont nou, ieșire ---------- */
/* Filele: „in” și „up” sunt pentru participanți; „org” e ușa separată a organizatorului (doar intrare, direct în panou). */
let loginTab = "in";

function openLogin(tab = loginTab) {
  loginTab = tab;
  const local = window.vsAuth?.mode==="local";
  const org = tab==="org";
  openDialog(org ? "Organizator" : "Contul tău",org ? "Intră în panoul organizatorului" : tab==="in" ? "Intră în cont" : "Cont nou",`
    <div class="segment login-tabs login-who" role="group" aria-label="Tipul contului">${[["in","Participant"],["org","Organizator"]].map(([id,label])=>`<button type="button" data-action="login-tab" data-value="${id}" aria-pressed="${org ? id==="org" : id==="in"}">${label}</button>`).join("")}</div>
    ${org ? "" : `<div class="segment login-tabs" role="group">${[["in","Am cont"],["up","Cont nou"]].map(([id,label])=>`<button type="button" data-action="login-tab" data-value="${id}" aria-pressed="${id===tab}">${label}</button>`).join("")}</div>`}
    <form id="login-form" class="login-form" novalidate>
      ${tab==="up" ? '<label class="select-label">Nume<input name="name" type="text" autocomplete="name" required></label>' : ""}
      <label class="select-label">${org ? "Utilizator sau email de organizator" : tab==="in" ? "Email sau utilizator" : "Email"}<input name="email" type="${tab==="in" ? "text" : "email"}" autocomplete="${tab==="in" ? "username" : "email"}" autocapitalize="none" spellcheck="false" required></label>
      <label class="select-label">Parolă<input name="password" type="password" autocomplete="${tab==="in" ? "current-password" : "new-password"}" minlength="6" required></label>
      ${window.vsRememberBox ? vsRememberBox() : ""}
      <p class="login-error" role="alert" hidden></p>
      <button type="submit" class="primary-button login-submit">${org ? "Intră în panou" : tab==="in" ? "Intră" : "Creează contul"}</button>
    </form>
    <p class="detail-copy login-note">${org ? "Doar pentru echipa festivalului: intri cu contul primit și ajungi direct în panoul de administrare." : tab==="up" ? "Contul nou este de participant. Conturile de organizator le activează echipa festivalului." : "Ești organizator? Alege fila „Organizator” de sus."}${local ? " <br><small>Mod local: conturile se salvează doar în browserul acesta.</small>" : ""}</p>`);
  nodes.dialog.querySelector("input")?.focus();
}

document.addEventListener("submit",async event => {
  if (event.target.id!=="login-form") return;
  event.preventDefault();
  const form = event.target, data = new FormData(form);
  const error = form.querySelector(".login-error"), submit = form.querySelector(".login-submit");
  error.hidden = true;
  submit.disabled = true;
  submit.textContent = "Se verifică…";
  try {
    const keep = { remember: !form.elements.remember || form.elements.remember.checked };
    const user = loginTab==="org"
      ? await vsAuth.signInOrganizer(data.get("email"),data.get("password"),keep)
      : loginTab==="in"
      ? await vsAuth.signIn(data.get("email"),data.get("password"),keep)
      : await vsAuth.signUp(data.get("name"),data.get("email"),data.get("password"),keep);
    nodes.dialog.close();
    showToast(user.role==="organizer" ? "Bun venit, "+user.name+". Ești în panoul de organizator." : "Bun venit, "+user.name+"!");
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
    submit.disabled = false;
    submit.textContent = loginTab==="org" ? "Intră în panou" : loginTab==="in" ? "Intră" : "Creează contul";
  }
});

/* Rolul vine din cont: organizatorul intră direct în panou, iar cine iese revine la varianta de participant. */
let lastRole = "participant";

function applyAccount(user) {
  const role = user?.role==="organizer" ? "organizer" : "participant";
  if (role!==lastRole) {
    lastRole = role;
    state.role = role;
    /* Organizatorul are pagina lui, simplă (organizator.html); panoul complet de aici rămâne la index.html?panou=complet. */
    if (role==="organizer" && !/[?&](panou=complet|participant=1)/.test(location.search)) { location.href = "organizator.html"; return; }
    if (role==="organizer" && /[?&]participant=1/.test(location.search)) { lastRole = "organizer"; state.role = "participant"; renderHeader(); return; }
    if (role==="organizer") { state.crowd = true; switchPage("dashboard"); }
    /* Back to participant (or signed out): organizer-only pages and the organizer's map go home; the panel is reset either way. */
    else switchPage(["dashboard","tickets","inbox","map"].includes(state.page) ? "home" : state.page);
  } else renderHeader();
  /* Cine iese din cont nu mai vede paginile cu biletele și contul lui. */
  if (!user && ["account","ticket"].includes(state.page)) switchPage("home");
}
