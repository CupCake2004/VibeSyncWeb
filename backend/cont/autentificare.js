"use strict";

/* Intrarea în cont din site (dialogul), și rolul care vine din cont: organizatorul ajunge în panou. */

/* ---------- Cont: intrare, cont nou, ieșire ---------- */
let loginTab = "in";

function openLogin(tab = loginTab) {
  loginTab = tab;
  const local = window.vsAuth?.mode==="local";
  openDialog("Contul tău",tab==="in" ? "Intră în cont" : "Cont nou",`
    <div class="segment login-tabs" role="group">${[["in","Am cont"],["up","Cont nou"]].map(([id,label])=>`<button type="button" data-action="login-tab" data-value="${id}" aria-pressed="${id===tab}">${label}</button>`).join("")}</div>
    <form id="login-form" class="login-form" novalidate>
      ${tab==="up" ? '<label class="select-label">Nume<input name="name" type="text" autocomplete="name" required></label>' : ""}
      <label class="select-label">${tab==="in" ? "Email sau utilizator" : "Email"}<input name="email" type="${tab==="in" ? "text" : "email"}" autocomplete="${tab==="in" ? "username" : "email"}" autocapitalize="none" spellcheck="false" required></label>
      <label class="select-label">Parolă<input name="password" type="password" autocomplete="${tab==="in" ? "current-password" : "new-password"}" minlength="6" required></label>
      ${window.vsRememberBox ? vsRememberBox() : ""}
      <p class="login-error" role="alert" hidden></p>
      <button type="submit" class="primary-button login-submit">${tab==="in" ? "Intră" : "Creează contul"}</button>
    </form>
    <p class="detail-copy login-note">${tab==="up" ? "Contul nou este de participant. Conturile de organizator le activează echipa festivalului." : "Organizatorii intră cu contul primit de la echipă și văd direct panoul de organizator."}${local ? " <br><small>Mod local: conturile se salvează doar în browserul acesta.</small>" : ""}</p>`);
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
    const user = loginTab==="in"
      ? await vsAuth.signIn(data.get("email"),data.get("password"),keep)
      : await vsAuth.signUp(data.get("name"),data.get("email"),data.get("password"),keep);
    nodes.dialog.close();
    showToast(user.role==="organizer" ? "Bun venit, "+user.name+". Ești în panoul de organizator." : "Bun venit, "+user.name+"!");
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
    submit.disabled = false;
    submit.textContent = loginTab==="in" ? "Intră" : "Creează contul";
  }
});

/* Rolul vine din cont: organizatorul intră direct în panou, iar cine iese revine la varianta de participant. */
let lastRole = "participant";

function applyAccount(user) {
  const role = user?.role==="organizer" ? "organizer" : "participant";
  if (role!==lastRole) {
    lastRole = role;
    state.role = role;
    if (role==="organizer") { state.crowd = true; switchPage("dashboard"); }
    /* Back to participant (or signed out): organizer-only pages and the organizer's map go home; the panel is reset either way. */
    else switchPage(["dashboard","tickets","inbox","map"].includes(state.page) ? "home" : state.page);
  } else renderHeader();
  /* Cine iese din cont nu mai vede paginile cu biletele și contul lui. */
  if (!user && ["account","ticket"].includes(state.page)) switchPage("home");
}
