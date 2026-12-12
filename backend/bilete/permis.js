"use strict";

/* Biletul ca permis pentru feed-ul Amintiri: pozele festivalului le văd doar cei care au bilet (și organizatorul).
   Sursa de încredere e Firestore, passes/<uid>, pus de server când contul are un bilet plătit
   (backend/functions/src/plata.js: la plată și la fiecare myAccount). Regulile (firestore.rules → memories) cer același
   document, deci fără bilet nici baza de date nu dă pozele altora, nu doar pagina.
     vsPass.has()       true / false / null (null = încă nu știm)
     vsPass.check()     promisiune: true / false, citită din Firestore (și din biletele contului, de la vsPay)
   La fiecare schimbare pagina primește evenimentul "vs-pass" (detail = true / false). */
window.vsPass = (() => {
  let value = null, pending = null, uid = "";

  function set(next) {
    if (value === next) return next;
    value = next;
    window.dispatchEvent(new CustomEvent("vs-pass", { detail: next }));
    return next;
  }

  async function read() {
    const user = window.vsAuth?.user;
    if (!user) return false;
    if (user.role === "organizer") return true;
    if (window.vsPay?.bestTicket?.("")) return true;
    const lib = window.vsApi?.lib;
    if (!lib) return false;
    try {
      await lib.start();
      const account = lib.fb.a.currentUser;
      if (!account) return false;
      const { doc, getDoc } = lib.fb.store;
      const snap = await getDoc(doc(lib.fb.db, "passes", account.uid));
      return snap.exists();
    } catch { return false; }
  }

  function check(force = false) {
    const now = window.vsAuth?.user?.uid || "";
    if (pending && !force && now === uid) return pending;
    uid = now;
    pending = read().then(set);
    return pending;
  }

  window.vsAuth?.ready?.then(() => {
    check();
    window.vsAuth.onChange(() => check(true));
  });
  /* Contul de pe server tocmai s-a încărcat (vsPay): poate are bilet de acum (și serverul a pus passes/<uid>). */
  window.addEventListener("vs-account", () => check(true));

  return { has: () => value, check };
})();
