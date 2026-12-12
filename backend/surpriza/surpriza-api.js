"use strict";

/* Backend concert-surpriză (Firestore, colecția surprises): organizatorul îl trimite și îl retrage; site-ul și telefoanele
   îl primesc live și arată o notificare.
     GET /api/surprise      POST /api/surprise      POST /api/surprise/<id>/retract */
(() => {
  const lib = vsApi.lib;
  const { live, reply, failure, iso, clean, watch, model } = lib;
  const watchSurprises = () => {
    const { collection, query, orderBy, limit } = lib.fb.store;
    return watch("surprises", () => query(collection(lib.fb.db, "surprises"), orderBy("sentAt", "desc"), limit(5)));
  };

  /* ---------------- Concert-surpriză ----------------
     surprises/<id>: { artist, stage, start, end, genre, note, active, sentAt, by }. Cel mai nou document activ e concertul
     de acum. Organizatorul îl trimite; telefoanele și site-ul îl primesc live (onSnapshot) și arată o notificare. */
  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  function publicSurprise(item) {
    return item ? { id: item.id, artist: item.artist, stage: item.stage, start: item.start, end: item.end, genre: item.genre || "",
      note: item.note || "", sentAt: iso(item.sentAt) } : null;
  }
  const currentSurprise = () => publicSurprise((live.surprises?.docs || []).find(item => item.active));

  /* Prin funcțiile sendSurprise / retractSurprise (care trimit și notificarea push la toți); direct, dacă nu răspund. */
  const sendSurprise = body => lib.server("sendSurprise", body, { status: 201, direct: () => sendSurpriseDirect(body) });
  const retractSurprise = id => lib.server("retractSurprise", { id }, { direct: () => retractSurpriseDirect(id) });

  async function sendSurpriseDirect(body) {
    const stages = model()?.stages || {};
    const artist = clean(body.artist, 60), stage = clean(body.stage, 20), start = clean(body.start, 5), end = clean(body.end, 5);
    if (!artist) return failure(400, "Scrie numele artistului.");
    if (!stages[stage]) return failure(400, "Alege scena.");
    if (!TIME.test(start) || !TIME.test(end) || start >= end) return failure(400, "Ora de început trebuie să fie înainte de final.");
    const { collection, doc, writeBatch, serverTimestamp } = lib.fb.store;
    await watchSurprises().catch(() => {});
    const batch = writeBatch(lib.fb.db);
    /* Un singur concert-surpriză activ: cel vechi se retrage în aceeași scriere. */
    for (const item of (live.surprises?.docs || []).filter(entry => entry.active)) batch.update(doc(lib.fb.db, "surprises", item.id), { active: false });
    const ref = doc(collection(lib.fb.db, "surprises"));
    batch.set(ref, { artist, stage, start, end, genre: clean(body.genre, 40), note: clean(body.note, 200), active: true,
      sentAt: serverTimestamp(), by: lib.fb.a.currentUser?.uid || "" });
    try { await batch.commit(); }
    catch (error) {
      if (error.code === "permission-denied") return failure(403, "Doar organizatorul trimite concertul-surpriză. Contul trebuie să aibă rolul de organizator în Firebase.");
      throw error;
    }
    await watchSurprises();
    return reply(201, { surprise: currentSurprise() || publicSurprise({ id: ref.id, artist, stage, start, end, genre: body.genre, active: true, sentAt: new Date() }) });
  }
  async function retractSurpriseDirect(id) {
    const { doc, updateDoc } = lib.fb.store;
    try { await updateDoc(doc(lib.fb.db, "surprises", id), { active: false }); }
    catch (error) {
      if (error.code === "permission-denied") return failure(403, "Doar organizatorul retrage concertul-surpriză.");
      if (error.code === "not-found") return failure(404, "Concertul nu există.");
      throw error;
    }
    return reply(200, { surprise: currentSurprise() });
  }

  /* Ocuparea (Pulsul festivalului) are nevoie de concertul activ, ca să-l numere în concertele serii. */
  lib.surprise = { current: currentSurprise, watch: watchSurprises };

  vsApi.route("surprise", async ({ method, id, action, body }) => {
    if (method === "GET") {
      try { await watchSurprises(); } catch { return failure(503, "Concertul-surpriză nu poate fi citit acum."); }
      return reply(200, { surprise: currentSurprise() });
    }
    return id && action === "retract" ? retractSurprise(id) : sendSurprise(body);
  });
})();
