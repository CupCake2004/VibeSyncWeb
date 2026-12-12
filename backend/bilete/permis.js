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

  /* Wrapped-ul se înregistrează doar în zilele biletului tău: abonamentul Beach, Please! = cele 5 zile ale ediției, biletul
     de o zi = ziua lui; la NIBIRU (deschis tot anul) abonamentul ține tot sezonul, biletul de o zi doar ziua lui.
     recording(festival) → { ok, reason }. Fără bilet (sau în afara zilelor lui) nu se scrie nimic în jurnal.
     covers(festival, zi) → aceeași regulă pentru o zi anume: filmul ia doar pozele și locurile din zilele biletului. */
  const MONTHS = ["ianuarie","februarie","martie","aprilie","mai","iunie","iulie","august","septembrie","octombrie","noiembrie","decembrie"];
  const pad = n => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  function dateOfDay(festival, dayId) {
    if (festival === "beach_please" && typeof vsPeriods !== "undefined") {
      const list = vsPeriods.days("beach_please", today()) || [];
      return list[Number(String(dayId).replace(/\D/g, ""))] || "";
    }
    const day = typeof festivalWeek !== "undefined" ? festivalWeek.days.find(item => item.id === dayId) : null;
    const match = /^(\d{1,2})\s+(\p{L}+)/u.exec(day?.date || "");
    const month = match ? MONTHS.indexOf(match[2].toLowerCase()) : -1;
    return month >= 0 ? `${new Date().getFullYear()}-${pad(month + 1)}-${pad(match[1])}` : "";
  }
  /* Ziua („AAAA-LL-ZZ”) e acoperită de un bilet al contului la festivalul ales? null = biletele nu s-au încărcat încă. */
  function covers(festival, date) {
    if (window.vsAuth?.user?.role === "organizer") return true;
    if (!window.vsPay?.last) return null;
    return window.vsPay.last.tickets.filter(ticket => !festival || ticket.festival === festival).some(ticket => {
      if (ticket.mode === "day" && ticket.day) return dateOfDay(ticket.festival, ticket.day) === date;
      if (ticket.festival === "beach_please" && typeof vsPeriods !== "undefined") return (vsPeriods.days("beach_please", date) || []).includes(date);
      return true;   /* abonamentul NIBIRU: tot sezonul */
    });
  }
  function recording(festival) {
    if (window.vsAuth?.user?.role === "organizer") return { ok: true };
    const tickets = (window.vsPay?.last?.tickets || []).filter(ticket => !festival || ticket.festival === festival);
    if (!window.vsAuth?.user) return { ok: false, reason: "Intră în cont: Wrapped-ul se face din zilele biletului tău." };
    if (!tickets.length) return { ok: false, reason: "Wrapped-ul se înregistrează doar în zilele pentru care ai bilet." };
    return covers(festival, today()) ? { ok: true } : { ok: false, reason: "Azi nu e o zi din biletul tău: Wrapped-ul nu înregistrează nimic azi." };
  }

  return { has: () => value, check, recording, covers };
})();
