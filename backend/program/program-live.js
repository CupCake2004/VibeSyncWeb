"use strict";

/* Programul și artiștii, live, puși de organizator (pagina Organizator → Program / Artiști).
   Firestore: program/<festival> = {
     shows: { <id concert>: { name, genre, stage, start, end, cancelled, bio } }   seara de azi (id „x-…” = concert adăugat)
     week:  { <zi>: { event, acts: [{ name, genre, stage, start }] } }           celelalte zile, pentru pagina Artiști
     updatedAt, by }
   Îl citește oricine (site, telefon, panou), îl scrie doar organizatorul (firestore.rules → program).
   La fiecare schimbare: festivalModel.setLiveProgram (programul tuturor), festivalWeek.applyLive (pagina Artiști) și
   evenimentul "vs-program" pe window, ca paginile deschise să se redeseneze singure.
     vsProgramLive.ready          promisiune: primele date (sau nimic, fără Firebase)
     vsProgramLive.data()         { shows, week } de acum
     vsProgramLive.save(next)     organizatorul: scrie { shows, week } (înlocuiește tot documentul) */
window.vsProgramLive = (() => {
  const model = () => (typeof festivalModel !== "undefined" ? festivalModel : null);
  const week = () => (typeof festivalWeek !== "undefined" ? festivalWeek : null);
  let current = { shows: {}, week: {} }, unsubscribe = null, first = null;

  /* Ce s-a schimbat față de data trecută, pe înțelesul omului (pentru notificare): „Tyla se mută la 21:30 pe Space Theatre”. */
  const snapshot = () => Object.fromEntries((model()?.showsWith?.({}) || []).map(show => [show.id, show]));
  function differences(before, after) {
    const M = model(), out = [];
    for (const [id, show] of Object.entries(after)) {
      const old = before[id];
      if (!old) { out.push({ id, name: show.name, text: `${show.name} a fost adăugat: ${show.start} pe ${M.stages[show.stage]?.name || show.stage}.` }); continue; }
      if (show.cancelled && !old.cancelled) out.push({ id, name: show.name, text: `${show.name} de la ${old.start} a fost anulat.` });
      else if (!show.cancelled && (show.start !== old.start || show.stage !== old.stage))
        out.push({ id, name: show.name, text: `${show.name} se mută la ${show.start} pe ${M.stages[show.stage]?.name || show.stage}.` });
    }
    return out;
  }
  let loaded = false;
  function apply(data) {
    const before = snapshot();
    current = { shows: data?.shows && typeof data.shows === "object" ? data.shows : {}, week: data?.week && typeof data.week === "object" ? data.week : {},
      updatedAt: data?.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : "" };
    model()?.setLiveProgram?.(current.shows);
    week()?.applyLive?.(current.week);
    const changes = loaded ? differences(before, snapshot()) : [];
    loaded = true;
    window.dispatchEvent(new CustomEvent("vs-program", { detail: { ...current, changes } }));
  }

  async function start() {
    const lib = window.vsApi?.lib;
    if (!lib || !model()) return;
    try { await lib.start(); } catch { return; }      /* fără Firebase: rămâne programul de bază */
    const { doc, onSnapshot } = lib.fb.store;
    await new Promise(resolve => {
      setTimeout(resolve, 5000);
      unsubscribe = onSnapshot(doc(lib.fb.db, "program", model().festival), snap => { apply(snap.exists() ? snap.data() : null); resolve(); },
        error => { console.warn("Programul live nu s-a încărcat:", error.message); resolve(); });
    });
  }

  async function save(next) {
    /* Salvarea înlocuiește tot documentul: fără programul de acum încărcat, ar șterge modificările făcute înainte. */
    if (!loaded) throw new Error("Programul de acum nu s-a încărcat încă. Verifică internetul și încearcă din nou în câteva secunde.");
    const lib = window.vsApi.lib;
    await lib.start();
    const { doc, setDoc, serverTimestamp } = lib.fb.store;
    const user = lib.fb.a.currentUser;
    if (!user) throw new Error("Intră din nou în contul de organizator: sesiunea Firebase a expirat.");
    const body = { shows: next.shows || {}, week: next.week || {}, updatedAt: serverTimestamp(), by: user.uid };
    try { await setDoc(doc(lib.fb.db, "program", model().festival), body); }
    catch (error) {
      if (error.code === "permission-denied") throw new Error("Nu s-a salvat: contul nu are drept de organizator în Firebase.");
      throw error;
    }
  }

  /* Pornește după ce sunt încărcate festival.js și (pe paginile cu artiști) saptamana.js. */
  first = new Promise(resolve => {
    const go = () => start().finally(resolve);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go, { once: true }); else go();
  });

  return { get ready() { return first; }, data: () => current, save, stop: () => unsubscribe?.() };
})();
