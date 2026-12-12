"use strict";

/* Ce folosesc toate funcțiile: erorile pe care le vede aplicația, curățarea textului, timpul și rolul de organizator.
   Fiecare funcție primește un context `ctx` (index.js îl face cu Firebase Admin; testele, cu o bază de date în memorie):
     ctx.db      Firestore          ctx.fv   { serverTimestamp, increment, delete }
     ctx.now()   ora serverului     ctx.ts   ms → Timestamp
     ctx.push    notificările push  ctx.bucket  Storage   ctx.auth  Firebase Auth */

/* O eroare pe care aplicația o arată așa cum e. code e unul din codurile Firebase (permission-denied, not-found …). */
class Fail extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const clean = (value, limit) => String(value ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, limit);
const toMs = value => value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : new Date(value || 0).getTime();
const iso = value => new Date(toMs(value)).toISOString();

const STAGES = ["main", "orbit", "neon", "deck", "arena", "chevron"];
const ZONES = ["gold", "general", "orbit", "neon", "deck", "arena", "chevron", "vip"];
const STAGE_NAMES = { main: "Beach, Please! Stage", orbit: "Space Theatre", neon: "Hype Play", deck: "Essence Stage",
  arena: "NIBIRU Arena", chevron: "Eclipse Music Spot", other: "festival" };

/* Contul care cheamă funcția. Fără cont: eroare, dacă funcția cere cont. */
function caller(auth, required = true) {
  if (!auth?.uid) {
    if (required) throw new Fail("unauthenticated", "Intră în cont.");
    return null;
  }
  return { uid: auth.uid, email: String(auth.token?.email || "").toLowerCase(), claim: auth.token?.role || "" };
}

/* Organizatorul: rolul din token (pus de syncRole / onUserWritten) sau, până se reîmprospătează tokenul, cel din users/<uid>. */
async function isOrganizer(ctx, who) {
  if (!who) return false;
  if (who.claim === "organizer") return true;
  const snap = await ctx.db.doc(`users/${who.uid}`).get();
  return snap.exists && snap.data().role === "organizer";
}
async function requireOrganizer(ctx, auth, message = "Doar organizatorul poate face asta.") {
  const who = caller(auth);
  if (!(await isOrganizer(ctx, who))) throw new Fail("permission-denied", message);
  return who;
}

module.exports = { Fail, clean, toMs, iso, STAGES, ZONES, STAGE_NAMES, caller, isOrganizer, requireOrganizer };
