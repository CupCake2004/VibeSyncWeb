"use strict";

/* Backend SOS (Firestore): un participant cere ajutor, apăsările din același loc formează un incident, organizatorul
   trimite echipa / închide / cere pauză pe scenă, participantul își poate retrage apăsarea.
     GET  /api/sos, /api/sos/<id>      POST /api/sos      POST /api/sos/<id>/status|pause|cancel */
(() => {
  const lib = vsApi.lib;
  const { live, reply, failure, iso, ms, clean, watch } = lib;
  const TYPES = { aid: "Prim ajutor", lost: "M-am pierdut de grup", security: "Securitate" };
  const STATUSES = new Set(["nou", "echipa-trimisa", "rezolvat", "anulat"]);
  const ACTIVE = new Set(["nou", "echipa-trimisa"]);
  const GROUP_WINDOW = 20 * 60 * 1000;   /* apăsările din același loc, cât incidentul e activ, intră în același incident */

  const watchSos = () => {
    const { collection, query, orderBy, limit } = lib.fb.store;
    return watch("sos", () => query(collection(lib.fb.db, "sos"), orderBy("createdAt", "desc"), limit(200)));
  };

  function publicIncident(item) {
    const counts = { aid: 0, lost: 0, security: 0, ...item.counts };
    const mainType = item.count ? Object.keys(TYPES).reduce((best, kind) => counts[kind] > counts[best] ? kind : best, "aid") : "aid";
    return {
      id: item.id, spot: item.spot, spotName: item.spotName, count: item.count || 0, forOther: item.forOther || 0,
      counts, type: mainType, typeLabel: TYPES[mainType], festivalTime: item.festivalTime || "",
      createdAt: iso(item.createdAt), updatedAt: iso(item.updatedAt), lastReportAt: iso(item.lastReportAt || item.updatedAt),
      status: item.status, stagePause: Boolean(item.stagePause), discreet: item.discreet || 0,
    };
  }
  const sortIncidents = list => list.sort((a, b) =>
    (!ACTIVE.has(a.status)) - (!ACTIVE.has(b.status)) || (a.status !== "nou") - (b.status !== "nou") || b.count - a.count || a.createdAt.localeCompare(b.createdAt));

  /* Calea principală: funcțiile sosReport / sosCancel / sosUpdate din backend/functions/src/sos.js (organizatorii primesc
     notificare push la fiecare incident nou). Dacă funcțiile nu răspund, telefonul scrie direct, ca înainte: o cerere de
     ajutor nu trebuie să se piardă. */
  function reportSos(body) {
    const kind = { type: body.type, who: body.who === "other" ? "other" : "self" };
    return lib.server("sosReport", body, { status: 201, direct: () => reportSosDirect(body),
      map: data => { remember(data.reportId, kind); return data; } });
  }
  function sosAction(id, action, body) {
    if (action === "cancel") return lib.server("sosCancel", { incidentId: id, reportId: body.reportId }, { direct: () => sosActionDirect(id, action, body) });
    if (action !== "status" && action !== "pause") return failure(404, "Nu există.");
    return lib.server("sosUpdate", { incidentId: id, action, status: body.status, pause: body.pause }, { direct: () => sosActionDirect(id, action, body) });
  }

  /* Un participant cere ajutor. Într-o tranzacție: dacă în același loc e deja un incident activ, se adaugă la el.
     Pe calea aceasta (funcțiile nu răspund) regulile Firestore primesc doar câmpurile vechi: o alertă discretă ajunge
     ca alertă obișnuită, dar ajunge. */
  async function reportSosDirect(body) {
    const type = body.type;
    const spot = clean(body.spot, 40);
    if (!TYPES[type] || !spot) return failure(400, "Lipsește tipul sau locul.");
    const who = body.who === "other" ? "other" : "self";
    const method = ["gps", "map", "code"].includes(body.method) ? body.method : "map";
    const { doc, collection, runTransaction, serverTimestamp } = lib.fb.store;
    const pointer = doc(lib.fb.db, "sosOpen", spot);
    let incidentId = "", reportId = "";
    await runTransaction(lib.fb.db, async tx => {
      const open = await tx.get(pointer);
      let ref = null, current = null;
      if (open.exists() && open.data().incidentId) {
        ref = doc(lib.fb.db, "sos", open.data().incidentId);
        const snap = await tx.get(ref);
        const data = snap.exists() ? snap.data() : null;
        if (data && ACTIVE.has(data.status) && Date.now() - ms(data.updatedAt) < GROUP_WINDOW) current = data;
      }
      if (!current) ref = doc(collection(lib.fb.db, "sos"));
      const report = doc(collection(lib.fb.db, "sos", ref.id, "reports"));
      const now = serverTimestamp();
      tx.set(report, { type, who, method, at: now });
      if (current) {
        const counts = { aid: 0, lost: 0, security: 0, ...current.counts };
        counts[type] += 1;
        tx.update(ref, { count: current.count + 1, counts, forOther: (current.forOther || 0) + (who === "other" ? 1 : 0),
          lastReport: report.id, lastReportAt: now, updatedAt: now });
      } else {
        const counts = { aid: 0, lost: 0, security: 0 };
        counts[type] = 1;
        tx.set(ref, { spot, spotName: clean(body.spotName || spot, 80), festivalTime: clean(body.festivalTime, 5),
          status: "nou", stagePause: false, count: 1, counts, forOther: who === "other" ? 1 : 0,
          lastReport: report.id, cancelled: "", createdAt: now, updatedAt: now, lastReportAt: now });
        tx.set(pointer, { incidentId: ref.id });
      }
      incidentId = ref.id;
      reportId = report.id;
    });
    await watchSos();
    const item = live.sos.docs.find(entry => entry.id === incidentId);
    const result = item ? publicIncident(item) : { id: incidentId, status: "nou", count: 1, stagePause: false };
    /* Tipul apăsării rămâne pe telefon, ca retragerea ei să scadă numărul corect. */
    remember(reportId, { type, who });
    return reply(201, { ...result, reportId });
  }

  const REPORTS = "vibesync-sos-reports";
  function remember(id, data) {
    try { const all = JSON.parse(localStorage.getItem(REPORTS)) || {}; all[id] = data; localStorage.setItem(REPORTS, JSON.stringify(all)); } catch {}
  }
  function recall(id) {
    try { return (JSON.parse(localStorage.getItem(REPORTS)) || {})[id] || null; } catch { return null; }
  }

  async function sosActionDirect(id, action, body) {
    const { doc, runTransaction, serverTimestamp } = lib.fb.store;
    const ref = doc(lib.fb.db, "sos", id);
    try {
      await runTransaction(lib.fb.db, async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw Object.assign(new Error("Incidentul nu există."), { status: 404 });
        const data = snap.data();
        const now = serverTimestamp();
        if (action === "status") {
          if (!STATUSES.has(body.status)) throw Object.assign(new Error("Stare necunoscută."), { status: 400 });
          tx.update(ref, { status: body.status, stagePause: ACTIVE.has(body.status) ? Boolean(data.stagePause) : false, updatedAt: now });
        } else if (action === "pause") {
          tx.update(ref, { stagePause: Boolean(body.pause), updatedAt: now });
        } else if (action === "cancel") {
          /* Participantul a apăsat din greșeală: se șterge apăsarea lui și scade numărul. */
          const reportId = String(body.reportId || "");
          const report = doc(lib.fb.db, "sos", id, "reports", reportId);
          const kind = recall(reportId);
          if (!reportId || !kind) return;
          const counts = { aid: 0, lost: 0, security: 0, ...data.counts };
          counts[kind.type] = Math.max(0, counts[kind.type] - 1);
          const count = Math.max(0, data.count - 1);
          tx.delete(report);
          tx.update(ref, { count, counts, forOther: Math.max(0, (data.forOther || 0) - (kind.who === "other" ? 1 : 0)),
            cancelled: reportId, status: count === 0 && data.status === "nou" ? "anulat" : data.status, updatedAt: now });
        } else {
          throw Object.assign(new Error("Nu există."), { status: 404 });
        }
      });
    } catch (error) {
      if (error.status) return failure(error.status, error.message);
      if (error.code === "permission-denied") return failure(403, action === "cancel"
        ? "Apăsarea nu a putut fi retrasă." : "Doar organizatorul poate face asta. Contul tău nu are rolul de organizator în Firebase.");
      throw error;
    }
    await watchSos();
    const item = live.sos.docs.find(entry => entry.id === id);
    return reply(200, item ? publicIncident(item) : { id });
  }


  vsApi.route("sos", async ({ method, id, action, body }) => {
    if (method === "GET") {
      await watchSos();
      /* Lista fără legătură cu Firebase ar putea fi veche: organizatorul trebuie să știe asta. */
      if (!id) return live.sos.offline ? failure(503, "Fără legătură cu Firebase.") : reply(200, sortIncidents(live.sos.docs.map(publicIncident)));
      const item = live.sos.docs.find(entry => entry.id === id);
      if (item) return reply(200, publicIncident(item));
      const snap = await lib.fb.store.getDoc(lib.fb.store.doc(lib.fb.db, "sos", id));
      return snap.exists() ? reply(200, publicIncident({ id, ...snap.data({ serverTimestamps: "estimate" }) })) : failure(404, "Incidentul nu există.");
    }
    return id ? sosAction(id, action, body) : reportSos(body);
  });
})();
