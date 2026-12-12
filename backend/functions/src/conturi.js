"use strict";

/* Conturile și rolurile.
   Rolul stă la users/<uid>.role ("participant" | "organizer"). Regulile din firestore.rules nu lasă pe nimeni să și-l
   schimbe singur, așa că rolul de organizator îl pune serverul:
   - syncRole (după fiecare login): adresele din ORGANIZER_EMAILS (parametru la deploy) primesc rolul de organizator.
   - onUserWritten: când rolul se schimbă (din consolă sau din syncRole), îl pune și în token (custom claim „role”),
     ca regulile să-l citească fără o citire în plus, și mută dispozitivele contului pe/de pe subiectul „organizers”.
   - addStaff: organizatorul pune un cont existent în echipa de pe teren, după adresa de e-mail (Organizator → Echipa).
   - cleanup (zilnic): scoate dispozitivele de notificări vechi și locurile SOS rămase deschise după incidente închise. */
const { Fail, caller, clean, requireOrganizer, toMs } = require("./comun");
const { TOPICS } = require("./push");

const emailsFrom = value => String(value || "").split(/[,\s]+/).map(item => item.trim().toLowerCase()).filter(Boolean);

async function syncRole(ctx, auth, organizerEmails, staffEmails = "") {
  const who = caller(auth);
  const ref = ctx.db.doc(`users/${who.uid}`);
  const snap = await ref.get();
  let role = snap.exists && snap.data().role === "organizer" ? "organizer" : "participant";
  if (role !== "organizer" && who.email && emailsFrom(organizerEmails).includes(who.email)) {
    role = "organizer";
    await ref.set({ role, email: who.email, roleBy: "ORGANIZER_EMAILS" }, { merge: true });
  }
  /* Tokenul are alt rol decât baza de date: îl punem acum, aplicația își reîmprospătează tokenul. */
  const refresh = who.claim !== role;
  if (refresh) await ctx.auth.setCustomUserClaims(who.uid, { role });
  /* Conturile de staff fără cod (STAFF_EMAILS, de exemplu contul demo „staff”): intră direct în echipă (staff/<uid>). */
  const member = ctx.db.doc(`staff/${who.uid}`);
  let staff = (await member.get()).exists;
  if (!staff && who.email && emailsFrom(staffEmails).includes(who.email)) {
    await member.set({ name: "Staff demo", code: "DEMO", zone: "general", joinedAt: ctx.ts(ctx.now()) });
    staff = true;
  }
  return staff ? { role, refresh, staff } : { role, refresh };
}

/* addStaff: { email, name, zone } — doar un cont care există deja. O invitație pe o adresă fără cont ar putea fi luată de
   oricine își face primul cont cu ea (adresele nu sunt verificate), iar staff-ul vede mesajele medicale și de siguranță. */
async function addStaff(ctx, auth, body) {
  const who = await requireOrganizer(ctx, auth, "Doar organizatorul adaugă staff.");
  const email = clean(body?.email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Fail("invalid-argument", "Scrie adresa de e-mail a contului.");
  const user = await ctx.auth.getUserByEmail(email).catch(error => {
    if (error.code === "auth/user-not-found") return null;
    throw error;
  });
  if (!user) throw new Fail("not-found", "Nu există cont VibeSync cu adresa asta. Roagă persoana să-și facă întâi cont, apoi adaug-o.");
  const profile = await ctx.db.doc(`users/${user.uid}`).get();
  if (profile.exists && profile.data().role === "organizer") throw new Fail("failed-precondition", "Contul ăsta e de organizator: vede deja tot ce vede echipa.");
  const ref = ctx.db.doc(`staff/${user.uid}`);
  const name = clean(body?.name, 60) || clean(profile.exists && profile.data().name || user.displayName, 60) || email.split("@")[0];
  if ((await ref.get()).exists) return { already: true, uid: user.uid, name };
  const zone = /^[a-z0-9_-]{1,20}$/.test(body?.zone || "") ? body.zone : "general";
  await ref.set({ name, email, zone, code: "ORG", addedBy: who.uid, joinedAt: ctx.ts(ctx.now()) });
  return { already: false, uid: user.uid, name };
}

async function onUserWritten(ctx, uid, before, after) {
  /* Profilul se rescrie des (seria, după fiecare poză): lucrăm doar când se schimbă rolul. */
  if (!after || (before && before.role === after.role)) return null;
  const role = after.role === "organizer" ? "organizer" : "participant";
  const previous = before?.role === "organizer" ? "organizer" : "participant";
  const user = await ctx.auth.getUser(uid).catch(() => null);
  if (!user) return null;
  if ((user.customClaims?.role || "participant") !== role) await ctx.auth.setCustomUserClaims(uid, { ...user.customClaims, role });
  if (role !== previous) {
    const devices = await ctx.db.collection(`users/${uid}/devices`).get();
    const tokens = devices.docs.map(item => item.data().token).filter(Boolean);
    if (tokens.length) await (role === "organizer" ? ctx.push.subscribe(tokens, TOPICS.organizers) : ctx.push.unsubscribe(tokens, TOPICS.organizers));
    await Promise.all(devices.docs.map(item => item.ref.update({ topics: role === "organizer" ? [TOPICS.all, TOPICS.organizers] : [TOPICS.all] })));
  }
  return role;
}

const DEVICE_AGE = 60 * 24 * 3600 * 1000;
const SOS_OPEN = 20 * 60 * 1000;

async function cleanup(ctx) {
  const now = ctx.now();
  const old = await ctx.db.collectionGroup("devices").where("updatedAt", "<", ctx.ts(now - DEVICE_AGE)).get();
  await Promise.all(old.docs.map(item => item.ref.delete()));
  const gps = await ctx.db.collection("sosLocations").where("createdAt", "<", ctx.ts(now - 24*3600*1000)).get();
  await Promise.all(gps.docs.map(item => item.ref.delete()));
  /* Drum sigur: grupurile de ieri, cu locurile lor pe drum. */
  const walks = await ctx.db.collection("walks").where("leaveAt", "<", ctx.ts(now - 24*3600*1000)).get();
  for (const walk of walks.docs) {
    const places = await walk.ref.collection("places").get();
    await Promise.all(places.docs.map(item => item.ref.delete()));
    await walk.ref.delete();
  }
  const open = await ctx.db.collection("sosOpen").get();
  let closed = 0;
  for (const pointer of open.docs) {
    const removed = await ctx.db.runTransaction(async tx => {
      const current=await tx.get(pointer.ref); if(!current.exists)return false;
      const incident=await tx.get(ctx.db.doc(`sos/${current.data().incidentId}`));
      const data=incident.exists?incident.data():null;
      if(data && ["nou","echipa-trimisa"].includes(data.status) && now-toMs(data.updatedAt)<=SOS_OPEN)return false;
      tx.delete(pointer.ref);return true;
    });
    if(removed)closed++;
  }
  return { devices: old.docs.length, sosOpen: closed };
}

module.exports = { syncRole, addStaff, onUserWritten, cleanup, emailsFrom };
