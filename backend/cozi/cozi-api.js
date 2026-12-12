"use strict";

/* Backend cozi live (Firestore): cât se stă la fiecare loc cu coadă, calculat în backend/cozi/cozi.js.
     GET  /api/queues                          lista locurilor, cu minutele, sursa și nivelul
     POST /api/queues/<loc>/report { minutes } un participant spune cât a stat (un raport pe om și loc, se suprascrie)
     POST /api/queues/<loc> { minutes }        organizatorul pune valoarea (ține 20 de minute)
   Colecțiile:
     queues/<loc>                   { minutes, updatedAt, source: "organizer" | "sensor", by }
     queueReports/<loc>_<uid>       { place, minutes, at }
   Senzorii (numărătoarele de la baruri și toalete) pot scrie queues/<loc> prin funcția occupancySensor, cu { queues: {…} }. */
(() => {
  const lib = vsApi.lib;
  const { live, reply, failure, watch } = lib;
  const festival = () => { try { return localStorage.getItem("vibesync-festival") || "beach_please"; } catch { return "beach_please"; } };
  const watchAll = () => {
    const { collection, query, orderBy, limit } = lib.fb.store;
    return Promise.all([
      watch("queues", () => collection(lib.fb.db, "queues")),
      watch("queueReports", () => query(collection(lib.fb.db, "queueReports"), orderBy("at", "desc"), limit(400))),
    ]);
  };
  const valid = id => vsQueues.places(festival()).some(place => place.id === id);
  const minutesOf = value => {
    const minutes = Math.round(Number(value));
    return Number.isFinite(minutes) && minutes >= 0 && minutes <= 120 ? minutes : null;
  };

  async function list(body) {
    let offline = false;
    try { await watchAll(); } catch { offline = true; }
    const official = Object.fromEntries((live.queues?.docs || []).map(item => [item.id, item]));
    const reports = live.queueReports?.docs || [];
    const places = vsQueues.estimate({ festival: festival(), official, reports, now: Date.now(), demand: body.demand || "normal" });
    return reply(200, { places, offline, live: places.some(place => place.source !== "estimare") });
  }
  async function report(id, body) {
    const uid = lib.fb.a.currentUser?.uid;
    if (!uid) return failure(401, "Intră în cont ca să trimiți coada.");
    if (!valid(id)) return failure(404, "Locul nu există.");
    const minutes = minutesOf(body.minutes);
    if (minutes === null) return failure(400, "Alege cât ai stat.");
    const { doc, setDoc, serverTimestamp } = lib.fb.store;
    try { await setDoc(doc(lib.fb.db, "queueReports", `${id}_${uid}`), { place: id, minutes, at: serverTimestamp() }); }
    catch { return failure(403, "Raportul nu s-a trimis. Încearcă din nou."); }
    return list(body);
  }
  async function set(id, body) {
    if (!valid(id)) return failure(404, "Locul nu există.");
    const minutes = minutesOf(body.minutes);
    if (minutes === null) return failure(400, "Coada e între 0 și 120 de minute.");
    const { doc, setDoc, serverTimestamp } = lib.fb.store;
    try {
      await setDoc(doc(lib.fb.db, "queues", id), { minutes, updatedAt: serverTimestamp(), source: "organizer", by: lib.fb.a.currentUser?.uid || "" });
    } catch (error) {
      return failure(error.code === "permission-denied" ? 403 : 503, error.code === "permission-denied" ? "Doar organizatorul pune coada." : "Coada nu s-a salvat.");
    }
    return list(body);
  }

  vsApi.route("queues", async ({ method, id, action, body }) => {
    if (method === "GET") return list(body);
    if (action === "report") return report(id, body);
    return set(id, body);
  });
})();
