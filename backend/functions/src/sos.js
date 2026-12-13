"use strict";

/* SOS pe server. Înainte, telefonul scria singur incidentul, iar regulile din firestore.rules verificau fiecare număr;
   acum trece prin aceste funcții, care scriu cu Admin SDK, iar organizatorii primesc notificare push.
   - sosReport (oricine, și fără cont: o cerere de ajutor nu depinde de login): apăsările din același loc, cât incidentul
     e activ, intră în același incident (sosOpen/<loc> ține incidentul deschis al locului).
   - sosCancel: participantul își retrage apăsarea; solicitările noi cer cheia privată de anulare, nu ID-ul public.
     Tipul apăsării se citește de pe server (înainte era ținut în telefon).
   - sosUpdate (organizatorul): trimite echipa, închide, cere pauză pe scenă.
   O apăsare poate fi „discretă” (hărțuire, cineva te urmărește): telefonul nu face zgomot, iar echipa vede incidentul
   marcat și primește sfatul să se apropie fără să atragă atenția. `discreet` numără apăsările discrete din incident. */
const { Fail, clean, toMs, requireOrganizer, STAGE_NAMES } = require("./comun");
const { TOPICS } = require("./push");
const { createHash, timingSafeEqual } = require("node:crypto");
const protectedId = id => /^[a-f0-9]{32}$/.test(id);
const hashValid = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const tokenMatches = (token, hash) => hashValid(token) && hashValid(hash)
  && timingSafeEqual(Buffer.from(createHash("sha256").update(token).digest("hex"), "hex"), Buffer.from(hash, "hex"));

const TYPES = { aid: "Prim ajutor", lost: "M-am pierdut de grup", security: "Securitate" };
const STATUSES = ["nou", "echipa-trimisa", "rezolvat", "anulat"];
const ACTIVE = new Set(["nou", "echipa-trimisa"]);
const GROUP_WINDOW = 20 * 60 * 1000;
const ESCALATE = new Set([3, 5, 10, 20]);   /* organizatorii primesc din nou alerta când tot mai mulți cer ajutor în același loc */

function publicIncident(id, item) {
  const counts = { aid: 0, lost: 0, security: 0, ...item.counts };
  const type = item.count ? Object.keys(TYPES).reduce((best, kind) => counts[kind] > counts[best] ? kind : best, "aid") : "aid";
  const at = value => value ? new Date(toMs(value)).toISOString() : new Date().toISOString();
  return { id, spot: item.spot, spotName: item.spotName, festival: item.festival || "", count: item.count || 0, forOther: item.forOther || 0, counts, type,
    typeLabel: TYPES[type], festivalTime: item.festivalTime || "", createdAt: at(item.createdAt), updatedAt: at(item.updatedAt),
    lastReportAt: at(item.lastReportAt || item.updatedAt), status: item.status, stagePause: Boolean(item.stagePause),
    discreet: item.discreet || 0 };
}

async function sosReport(ctx, body) {
  const type = body?.type;
  const spot = clean(body?.spot, 40);
  if (!TYPES[type] || !spot || !/^[\w-]+$/.test(spot)) throw new Fail("invalid-argument", "Lipsește tipul sau locul.");
  const who = body.who === "other" ? "other" : "self";
  const method = ["gps", "map", "code"].includes(body.method) ? body.method : "map";
  const discreet = body.discreet === true;
  const spotName = clean(body.spotName || spot, 80);
  const festival = ["beach_please", "nibiru"].includes(body.festival) ? body.festival : "";
  const requestId = typeof body.requestId === "string" && /^[a-f0-9]{32}$/.test(body.requestId) ? body.requestId : "";
  if (body.requestId && !requestId) throw new Fail("invalid-argument", "Identificator SOS invalid.");
  const cancelHash = hashValid(body.cancelHash) ? body.cancelHash : "";
  const position = body.location;
  const gps = position && [position.lat, position.lon, position.accuracy, position.capturedAt].every(Number.isFinite)
    && Math.abs(position.lat) <= 90 && Math.abs(position.lon) <= 180 && position.accuracy > 0 && position.accuracy <= 100000
    ? { lat:position.lat, lon:position.lon, accuracy:position.accuracy, capturedAt:position.capturedAt } : null;
  const now = ctx.now();
  const pointer = ctx.db.doc(`sosOpen/${festival ? festival + "_" : ""}${spot}`);
  const receipt = requestId ? ctx.db.doc(`sosRequests/${requestId}`) : null;
  const result = await ctx.db.runTransaction(async tx => {
    if (receipt) {
      const previous = await tx.get(receipt);
      if (previous.exists) {
        const { incidentId, reportId } = previous.data();
        const stored = await tx.get(ctx.db.doc(`sos/${incidentId}`));
        if (!stored.exists) throw new Fail("not-found", "Incidentul confirmat nu mai există.");
        return { id: incidentId, reportId, incident: previous.data().cancelledAt ? { ...stored.data(), status:"anulat" } : stored.data(), replay: true };
      }
    }
    const open = await tx.get(pointer);
    let ref = null, current = null;
    if (open.exists && open.data().incidentId) {
      ref = ctx.db.doc(`sos/${open.data().incidentId}`);
      const snap = await tx.get(ref);
      const data = snap.exists ? snap.data() : null;
      if (data && ACTIVE.has(data.status) && now - toMs(data.updatedAt) < GROUP_WINDOW) current = data;
    }
    if (!current) ref = ctx.db.collection("sos").doc();
    const report = requestId ? ref.collection("reports").doc(requestId) : ref.collection("reports").doc();
    const stamp = ctx.ts(now);
    tx.set(report, { type, who, method, discreet, at: stamp });
    let next;
    if (current) {
      const counts = { aid: 0, lost: 0, security: 0, ...current.counts };
      counts[type] += 1;
      const change = { count: current.count + 1, counts, forOther: (current.forOther || 0) + (who === "other" ? 1 : 0),
        discreet: (current.discreet || 0) + (discreet ? 1 : 0), lastReport: report.id, lastReportAt: stamp, updatedAt: stamp };
      tx.update(ref, change);
      next = { ...current, ...change };
    } else {
      const counts = { aid: 0, lost: 0, security: 0, [type]: 1 };
      next = { spot, spotName, ...(festival ? { festival } : {}), festivalTime: clean(body.festivalTime, 5), status: "nou", stagePause: false, count: 1, counts,
        forOther: who === "other" ? 1 : 0, discreet: discreet ? 1 : 0, lastReport: report.id, cancelled: "", createdAt: stamp,
        updatedAt: stamp, lastReportAt: stamp };
      tx.set(ref, next);
      tx.set(pointer, { incidentId: ref.id });
    }
    if (receipt) tx.set(receipt, { incidentId: ref.id, reportId: report.id, at: stamp });
    if (requestId && cancelHash) tx.set(ctx.db.doc(`sosCancelKeys/${requestId}`), { incidentId:ref.id, hash:cancelHash, at:stamp });
    if (gps) tx.set(ctx.db.doc(`sosLocations/${report.id}`), { ...gps, incidentId: ref.id, createdAt:stamp });
    return { id: ref.id, reportId: report.id, incident: next, fresh: !current };
  });
  const { incident } = result;
  if (!result.replay && (result.fresh || ESCALATE.has(incident.count) || (discreet && incident.discreet === 1))) {
    const place = incident.spotName || STAGE_NAMES[spot] || spot;
    try { await ctx.push.topic(TOPICS.organizers, {
      title: discreet ? `🆘 SOS discret · ${TYPES[type]}` : result.fresh ? `🆘 SOS · ${TYPES[type]}` : `🆘 ${incident.count} persoane cer ajutor`,
      body: `${place}${who === "other" ? " · pentru altcineva" : ""}${incident.festivalTime ? " · " + incident.festivalTime : ""}`
        + (discreet ? " · apropiați-vă fără să atrageți atenția" : ""),
      link: "/frontend/organizator.html#sos", tag: "sos-" + result.id, ttl: 600, data: { incidentId: result.id },
    }); } catch (error) { console.error("SOS: incident committed, push failed", error.message); }
  }
  return { ...publicIncident(result.id, incident), reportId: result.reportId };
}

async function sosCancel(ctx, body) {
  const id = clean(body?.incidentId, 40), reportId = clean(body?.reportId, 40);
  if (!id || !reportId) throw new Fail("invalid-argument", "Apăsarea nu a putut fi retrasă.");
  const ref = ctx.db.doc(`sos/${id}`);
  const report = ref.collection("reports").doc(reportId);
  const incident = await ctx.db.runTransaction(async tx => {
    const [snap, sent] = await Promise.all([tx.get(ref), tx.get(report)]);
    if (!snap.exists) throw new Fail("not-found", "Incidentul nu există.");
    let receipt = null;
    if (protectedId(reportId)) {
      const key = await tx.get(ctx.db.doc(`sosCancelKeys/${reportId}`));
      if (!key.exists || key.data().incidentId !== id || !tokenMatches(body.cancelToken, key.data().hash))
        throw new Fail("permission-denied", "Cheia privată de anulare lipsește sau nu este validă.");
      receipt = ctx.db.doc(`sosRequests/${reportId}`);
      const confirmation = await tx.get(receipt);
      if (!sent.exists && confirmation.exists && confirmation.data().cancelledAt) return { ...snap.data(), status:"anulat" };
      if (!confirmation.exists) receipt = null;
    }
    if (!sent.exists) throw new Fail("not-found", "Apăsarea a fost deja retrasă.");
    const data = snap.data(), kind = sent.data();
    const counts = { aid: 0, lost: 0, security: 0, ...data.counts };
    counts[kind.type] = Math.max(0, counts[kind.type] - 1);
    const count = Math.max(0, data.count - 1);
    const change = { count, counts, forOther: Math.max(0, (data.forOther || 0) - (kind.who === "other" ? 1 : 0)),
      discreet: Math.max(0, (data.discreet || 0) - (kind.discreet ? 1 : 0)),
      cancelled: reportId, status: count === 0 && data.status === "nou" ? "anulat" : data.status, updatedAt: ctx.ts(ctx.now()) };
    tx.delete(report);
    tx.delete(ctx.db.doc(`sosLocations/${reportId}`));
    if (receipt) tx.update(receipt, { cancelledAt:ctx.ts(ctx.now()) });
    tx.update(ref, change);
    return { ...data, ...change };
  });
  return publicIncident(id, incident);
}

async function sosUpdate(ctx, auth, body) {
  await requireOrganizer(ctx, auth, "Doar organizatorul poate face asta. Contul tău nu are rolul de organizator.");
  const id = clean(body?.incidentId, 40);
  if (!id) throw new Fail("invalid-argument", "Lipsește incidentul.");
  const ref = ctx.db.doc(`sos/${id}`);
  const incident = await ctx.db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Fail("not-found", "Incidentul nu există.");
    const data = snap.data();
    let change;
    if (body.action === "status") {
      if (!STATUSES.includes(body.status)) throw new Fail("invalid-argument", "Stare necunoscută.");
      change = { status: body.status, stagePause: ACTIVE.has(body.status) ? Boolean(data.stagePause) : false };
    } else if (body.action === "pause") {
      change = { stagePause: Boolean(body.pause) };
    } else {
      throw new Fail("invalid-argument", "Acțiune necunoscută.");
    }
    change.updatedAt = ctx.ts(ctx.now());
    if (!ACTIVE.has(change.status || data.status) && data.spot) {
      const pointer = ctx.db.doc(`sosOpen/${data.festival ? data.festival + "_" : ""}${data.spot}`);
      const open = await tx.get(pointer);
      if (open.exists && open.data().incidentId === id) tx.delete(pointer);
    }
    tx.update(ref, change);
    return { ...data, ...change };
  });
  return publicIncident(id, incident);
}

module.exports = { sosReport, sosCancel, sosUpdate, publicIncident, TYPES };
