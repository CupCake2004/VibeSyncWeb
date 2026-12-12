"use strict";

/* „Activează notificările”: fereastra de jos, pe telefon, care cere voie pentru alerte (push.js face restul).
   Apare singură la puțin timp după deschidere, doar dacă telefonul NU primește încă alertele, și spune exact ce lipsește:
     ask       se poate porni: un tap cere voia, apoi (dacă e nevoie) contul, apoi înregistrează telefonul pe server
     account   voia e dată, dar fără cont serverul nu știe cui să trimită
     ios-home  iPhone în Safari: pașii pentru „Adaugă pe ecranul principal” (altfel iOS nu lasă notificări)
     denied    voia a fost refuzată: de unde se pornește din setări
   „Nu acum” o amână o zi, apoi câte 7 zile. Nu apare peste cameră, SOS, login sau când aplicația e deschisă la un loc anume
   (link cu #moment, #sos, #harta=…). Butonul din Notificări (clopoțel) o deschide oricând: vsNotifyAsk.open().
   Stilul: frontend/telefon/cere-notificari.css. */
window.vsNotifyAsk = (() => {
  const KEY = "vibesync-ask-notifications", DAY = 24 * 3600 * 1000;
  const started = location.hash;
  const BUSY = ".m-sheet, .mx-cam, .mx-viewer, .vs-gate, .rc, .wr, dialog[open]";
  const push = () => window.vsPush;
  const ico = (name, size = 18) => typeof icon === "function" ? icon(name, size) : "";
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let box = null, after = null;

  /* Ce lipsește ca telefonul să primească alerte; "" = nimic (sau nu se poate face nimic din pagină). */
  function missing() {
    if (!push() || window.vsNative?.on) return "";
    const why = push().blocked();
    if (why === "ios-home" || why === "denied") return why;
    if (why) return "";
    if (Notification.permission === "default") return "ask";
    if (!window.vsAuth?.user) return "account";
    return push().registered() ? "" : "ask";
  }

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const snoozed = () => Date.now() < (read().until || 0);
  function snooze() {
    const times = (read().times || 0) + 1;
    try { localStorage.setItem(KEY, JSON.stringify({ times, until: Date.now() + (times > 1 ? 7 : 1) * DAY })); } catch {}
  }

  const GAINS = [["alert", "Alerte de vreme și de siguranță"], ["clock", "Când să pleci spre concert și ce s-a schimbat"], ["users", "Dacă cineva din gașcă s-a pierdut"]];
  const gains = () => `<ul class="nt-gains">${GAINS.map(([name, text]) => `<li>${ico(name)}<span>${text}</span></li>`).join("")}</ul>`;
  const steps = list => `<ol class="nt-steps">${list.map(text => `<li><span>${text}</span></li>`).join("")}</ol>`;
  const later = (text = "Nu acum") => `<button type="button" class="m-btn is-ghost" data-nt="later">${text}</button>`;
  const go = text => `<button type="button" class="m-btn" data-nt="go">${ico("bell", 17)}${text}</button>`;

  const VIEWS = {
    ask: () => ["Activează notificările", "Ca să primești alertele festivalului, chiar și cu aplicația închisă:", gains(), go("Activează") + later()],
    account: () => ["Mai e un pas", "Ai dat voie la notificări. Intră în cont, ca alertele să ajungă pe telefonul tău.", gains(), go("Intră în cont") + later()],
    "ios-home": () => ["Activează notificările", "Pe iPhone, alertele vin doar în aplicația de pe ecranul principal. O adaugi în câteva secunde:",
      steps([`Apasă ${ico("share", 16)} <b>Partajează</b> în Safari.`, "Alege <b>Adaugă pe ecranul principal</b>.", "Deschide VibeSync de acolo și apasă <b>Activează</b>."]), later("Am înțeles")],
    denied: () => ["Notificările sunt oprite", "Fără ele nu primești alertele festivalului. Le pornești din setări:",
      push()?.iOS() ? steps(["Deschide <b>Configurări</b> → <b>Notificări</b>.", "Alege <b>VibeSync</b>.", "Pornește <b>Permiteți notificări</b>, apoi revino aici."])
        : steps(["Apasă pictograma de lângă adresa site-ului.", "Deschide <b>Permisiuni</b> → <b>Notificări</b>.", "Alege <b>Permite</b>, apoi reîncarcă pagina."]), later("Am înțeles")],
    busy: () => ["Se activează…", "Durează câteva secunde.", '<i class="nt-spin" aria-hidden="true"></i>', ""],
    done: () => ["Gata, primești alertele", "Telefonul tău e înregistrat. Ți-am trimis și o notificare, ca să vezi cum arată.", "", `<button type="button" class="m-btn" data-nt="close">În regulă</button>`],
  };

  function paint(view, problem = "") {
    if (!box) return;
    const [title, text, body, buttons] = VIEWS[view]();
    box.dataset.view = view;
    box.setAttribute("aria-busy", String(view === "busy"));
    box.innerHTML = `<div class="nt-card">
      <span class="nt-icon" aria-hidden="true">${ico(view === "done" ? "check" : "bell", 26)}</span>
      <h2 id="nt-title">${title}</h2><p class="nt-text">${text}</p>${body}
      ${problem ? `<p class="nt-error" role="alert">Nu au pornit: ${esc(problem)}. Încearcă din nou.</p>` : ""}
      ${buttons ? `<div class="nt-buttons">${buttons}</div>` : ""}</div>`;
    box.querySelector("button")?.focus({ preventScroll: true });
  }

  function close(postpone = false) {
    if (!box) return;
    if (postpone) snooze();
    box.close(); box.remove(); box = null;
    const next = after; after = null;
    next?.();
  }

  function open(then = null, view = missing()) {
    if (!view && !push()?.registered()) return false;
    after = then;
    if (!box) {
      box = document.createElement("dialog");
      box.className = "nt-ask";
      box.setAttribute("aria-labelledby", "nt-title");
      (document.getElementById("m-site") || document.body).append(box);
      box.addEventListener("cancel", event => { event.preventDefault(); if (box?.dataset.view !== "busy") close(box.dataset.view !== "done"); });
      box.addEventListener("click", event => {
        const what = event.target.closest("[data-nt]")?.dataset.nt;
        if (what === "go") return activate();
        if (what === "later" || (event.target === box && !["busy", "done"].includes(box.dataset.view))) return close(true);
        if (what === "close" || event.target === box && box.dataset.view === "done") close();
      });
      box.showModal();
    }
    paint(view || "done");
    return true;
  }

  async function register() {
    if (!box) open(after, "busy"); else paint("busy");
    const ok = await push().enable();
    if (!ok) return paint(missing() || "ask", missing() === "denied" ? "" : push().lastError());
    try { localStorage.removeItem(KEY); } catch {}
    paint("done");
    push().notify({ title: "VibeSync · Notificările sunt pornite", body: "Așa îți vor veni alertele festivalului.", tag: "vs-on", link: "/frontend/mobile.html" });
  }

  /* Din tap: întâi voia (iOS o dă doar direct din atingere), apoi contul, apoi înregistrarea pe server. */
  async function activate() {
    if (window.vsAuth?.user) return register();
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (permission !== "granted") return permission === "denied" ? paint("denied") : paint("ask", "nu ai dat voie la notificări");
    const then = after; after = null;
    close();
    window.vsNeedAccount?.("Intră în cont, ca alertele festivalului să ajungă pe telefonul tău.", () => { after = then; register(); });
  }

  async function auto(tries = 0) {
    if (started || snoozed() || box || !missing()) return;
    /* Voia și contul există, dar telefonul nu e încă pe server: încercăm întâi în liniște. */
    if (Notification?.permission === "granted" && window.vsAuth?.user && await push().enable()) return;
    if (document.hidden || document.querySelector(BUSY)) { if (tries < 20) setTimeout(auto, 8000, tries + 1); return; }
    open();
  }
  window.vsAuth?.ready.then(() => setTimeout(auto, 1600));

  return { open, missing };
})();
