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
    const { collection, query, orderBy, where, limit } = lib.fb.store;
    const ref=collection(lib.fb.db,"sos");
    return Promise.all([watch("sos",()=>query(ref,orderBy("createdAt","desc"),limit(200))),watch("sosActive",()=>query(ref,where("status","in",["nou","echipa-trimisa"]),limit(500)))]);
  };
  async function getIncident(id){
    try{
      const store=lib.fb.store, ref=store.doc(lib.fb.db,"sos",id), snap=await (store.getDocFromServer||store.getDoc)(ref);
      if(snap.metadata?.fromCache)return failure(503,"Starea SOS nu poate fi confirmată.");
      return snap.exists()?reply(200,publicIncident({id,...snap.data({serverTimestamps:"estimate"})})):failure(404,"Incidentul nu există.");
    }catch{return failure(503,"Starea SOS nu poate fi confirmată.");}
  }

  function publicIncident(item) {
    const counts = { aid: 0, lost: 0, security: 0, ...item.counts };
    const mainType = item.count ? Object.keys(TYPES).reduce((best, kind) => counts[kind] > counts[best] ? kind : best, "aid") : "aid";
    return {
      id: item.id, spot: item.spot, spotName: item.spotName, festival: item.festival || "", count: item.count || 0, forOther: item.forOther || 0,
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
    if (action === "cancel") return lib.server("sosCancel", { incidentId: id, reportId: body.reportId, cancelToken:body.cancelToken }, { direct: () => sosActionDirect(id, action, body) });
    if (action !== "status" && action !== "pause") return failure(404, "Nu există.");
    return lib.server("sosUpdate", { incidentId: id, action, status: body.status, pause: body.pause }, { direct: () => sosActionDirect(id, action, body) });
  }

  /* Un participant cere ajutor. Într-o tranzacție: dacă în același loc e deja un incident activ, se adaugă la el.
     Pe calea aceasta (funcțiile nu răspund) nu promitem notificarea push, dar păstrăm inclusiv marcajul discret. */
  async function reportSosDirect(body) {
    const type = body.type;
    const spot = clean(body.spot, 40);
    if (!TYPES[type] || !spot) return failure(400, "Lipsește tipul sau locul.");
    const who = body.who === "other" ? "other" : "self";
    const method = ["gps", "map", "code"].includes(body.method) ? body.method : "map";
    const festival = ["beach_please", "nibiru"].includes(body.festival) ? body.festival : "";
    const requestId = typeof body.requestId === "string" && /^[a-f0-9]{32}$/.test(body.requestId) ? body.requestId : "";
    if (body.requestId && !requestId) return failure(400,"Identificator SOS invalid.");
    const cancelHash = typeof body.cancelHash === "string" && /^[a-f0-9]{64}$/.test(body.cancelHash) ? body.cancelHash : "";
    const discreet = body.discreet === true;
    const position = body.location;
    const gps = position && [position.lat, position.lon, position.accuracy, position.capturedAt].every(Number.isFinite)
      && Math.abs(position.lat) <= 90 && Math.abs(position.lon) <= 180 && position.accuracy > 0 && position.accuracy <= 100000
      ? {lat:position.lat,lon:position.lon,accuracy:position.accuracy,capturedAt:position.capturedAt} : null;
    const { doc, collection, runTransaction, serverTimestamp } = lib.fb.store;
    const pointer = doc(lib.fb.db, "sosOpen", (festival ? festival + "_" : "") + spot);
    const receipt = requestId ? doc(lib.fb.db, "sosRequests", requestId) : null;
    let incidentId = "", reportId = "";
    let confirmed = null;
    await runTransaction(lib.fb.db, async tx => {
      if (receipt) {
        const previous = await tx.get(receipt);
        if (previous.exists()) {
          ({ incidentId, reportId } = previous.data());
          const stored = await tx.get(doc(lib.fb.db, "sos", incidentId));
          if (!stored.exists()) throw new Error("Incidentul confirmat nu mai există.");
          confirmed = previous.data().cancelledAt ? { ...stored.data(), status:"anulat" } : stored.data();
          return;
        }
      }
      const open = await tx.get(pointer);
      let ref = null, current = null;
      if (open.exists() && open.data().incidentId) {
        ref = doc(lib.fb.db, "sos", open.data().incidentId);
        const snap = await tx.get(ref);
        const data = snap.exists() ? snap.data() : null;
        if (data && ACTIVE.has(data.status) && Date.now() - ms(data.updatedAt) < GROUP_WINDOW) current = data;
      }
      if (!current) ref = doc(collection(lib.fb.db, "sos"));
      const report = requestId ? doc(lib.fb.db, "sos", ref.id, "reports", requestId) : doc(collection(lib.fb.db, "sos", ref.id, "reports"));
      const now = serverTimestamp();
      tx.set(report, { type, who, method, discreet, at: now });
      if (current) {
        const counts = { aid: 0, lost: 0, security: 0, ...current.counts };
        counts[type] += 1;
        const change = { count: current.count + 1, counts, forOther: (current.forOther || 0) + (who === "other" ? 1 : 0), discreet:(current.discreet || 0)+(discreet?1:0),
          lastReport: report.id, lastReportAt: now, updatedAt: now };
        tx.update(ref, change);
        confirmed = { ...current, ...change };
      } else {
        const counts = { aid: 0, lost: 0, security: 0 };
        counts[type] = 1;
        confirmed = { spot, spotName: clean(body.spotName || spot, 80), ...(festival ? { festival } : {}), festivalTime: clean(body.festivalTime, 5),
          status: "nou", stagePause: false, count: 1, counts, forOther: who === "other" ? 1 : 0, discreet:discreet?1:0,
          lastReport: report.id, cancelled: "", createdAt: now, updatedAt: now, lastReportAt: now };
        tx.set(ref, confirmed);
        tx.set(pointer, { incidentId: ref.id });
      }
      incidentId = ref.id;
      reportId = report.id;
      if (receipt) tx.set(receipt, { incidentId, reportId, at: now });
      if (requestId && cancelHash) tx.set(doc(lib.fb.db,"sosCancelKeys",requestId), {incidentId,hash:cancelHash,at:now});
      if (gps) tx.set(doc(lib.fb.db, "sosLocations", reportId), { ...gps, incidentId, createdAt:now });
    });
    const result = { id: incidentId, status: confirmed.status, count: confirmed.count, stagePause: Boolean(confirmed.stagePause), festival };
    /* Tipul apăsării rămâne pe telefon, ca retragerea ei să scadă numărul corect. */
    remember(reportId, { type, who });
    return reply(201, { ...result, reportId, direct: true });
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
          if (/^[a-f0-9]{32}$/.test(reportId)) throw Object.assign(new Error("Retragerea securizată necesită serverul. Cererea rămâne activă până la confirmare."), {status:503});
          const report = doc(lib.fb.db, "sos", id, "reports", reportId);
          if (!reportId) throw Object.assign(new Error("Lipsește confirmarea solicitării."), { status: 400 });
          const sent = await tx.get(report);
          if (!sent.exists()) throw Object.assign(new Error("Solicitarea nu mai există."), { status: 404 });
          const kind = sent.data();
          if (kind.discreet) throw Object.assign(new Error("Anularea discretă necesită serverul."), { status: 503 });
          const counts = { aid: 0, lost: 0, security: 0, ...data.counts };
          counts[kind.type] = Math.max(0, counts[kind.type] - 1);
          const count = Math.max(0, data.count - 1);
          tx.delete(report);
          tx.delete(doc(lib.fb.db, "sosLocations", reportId));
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
    return reply(200,{id}); /* tranzacția este confirmată; nu depinde de lista organizatorului */
  }


  vsApi.route("sos", async ({ method, id, action, body }) => {
    if (method === "GET") {
      if(id)return getIncident(id);
      if(window.vsAuth?.user?.role!=="organizer")return failure(403,"Doar organizatorul poate lista incidentele.");
      try{await watchSos();}catch{return failure(503,"Fără legătură confirmată cu Firebase.");}
      if(live.sos?.offline||live.sosActive?.offline||!live.sos||!live.sosActive)return failure(503,"Fără legătură confirmată cu Firebase.");
      if(live.sosActive.docs.length>=500)return failure(503,"Lista de incidente active poate fi incompletă. Verifică dispeceratul.");
      const combined=new Map([...live.sos.docs,...live.sosActive.docs].map(item=>[item.id,item]));
      return reply(200,sortIncidents([...combined.values()].map(publicIncident)));
    }
    return id ? sosAction(id, action, body) : reportSos(body);
  });
})();
