"use strict";

/* Momentul VibeSync pe server.
   - tickMoment (la fiecare minut): când începe momentul automat al orei (minutul lui vine din shared/momente.js, la fel ca
     pe telefon), îl scrie la moments/<id> și trimite tuturor notificarea push „E momentul VibeSync!”, cu o poză.
   - startMoment (organizatorul): pornește un moment acum, cu aceeași notificare.
   Notificarea e a festivalului din perioada de acum (shared/perioade.js): Beach, Please! pe 7–11 iulie, NIBIRU în rest;
   poza e una a festivalului, alta în fiecare oră (aceeași pe toate telefoanele, ca s-o arate și aplicația deschisă).
   moments/<id>: { startedAt, deadline, source: "auto" | "organizer", by?, festival, posts } — posts îl numără onMemoryCreated. */
const vsMoments = require("../shared/momente.js");
const vsPeriods = require("../shared/perioade.js");
const { Fail, requireOrganizer, iso } = require("./comun");
const { TOPICS } = require("./push");

/* Notificarea unui moment: titlul, textul (cu numele Beach, Please! doar în zilele ediției; altfel oamenii pot fi la oricare
   dintre festivaluri), poza (cale din rădăcina site-ului) și linkul direct la cameră. */
function announce(id, startedAt, deadline) {
  const festival = vsPeriods.get(vsPeriods.festivalOn(vsMoments.slot(startedAt).date));
  return { title: "⚡ E momentul VibeSync! ⚡", body: vsPeriods.sentence(`Ai 2 minute să arăți ce vezi acum la ${festival.from ? festival.name : "festival"}`),
    image: "/frontend/" + vsPeriods.photoFor(festival.id, id), link: "/frontend/mobile.html#moment", ttl: vsMoments.WINDOW / 1000,
    tag: id, data: { momentId: id, deadline: iso(deadline), festival: festival.id } };
}

function payload(moment, now) {
  return { moment: { id: moment.id, startedAt: iso(moment.startedAt), deadline: iso(moment.deadline), source: moment.source,
    active: now < Date.parse(iso(moment.deadline)) }, next: vsMoments.nextWindow(now), serverNow: new Date(now).toISOString() };
}

/* Rulează în fiecare minut. Scrie momentul o singură dată (create eșuează dacă există), deci și o rulare dublă e sigură. */
async function tickMoment(ctx) {
  const now = ctx.now();
  const moment = vsMoments.latestAuto(now);
  const start = Date.parse(moment.startedAt);
  if (now - start >= vsMoments.WINDOW) return null;     /* momentul orei a trecut sau n-a venit încă */
  const ref = ctx.db.doc(`moments/${moment.id}`);
  try {
    await ref.create({ startedAt: ctx.ts(start), deadline: ctx.ts(start + vsMoments.WINDOW), source: "auto",
      festival: vsPeriods.festivalOn(vsMoments.slot(start).date), posts: 0 });
  } catch (error) {
    if (error.code === 6 || error.code === "already-exists" || /already exists/i.test(error.message)) return null;
    throw error;
  }
  await ctx.push.topic(TOPICS.all, announce(moment.id, start, start + vsMoments.WINDOW));
  return moment.id;
}

async function startMoment(ctx, auth) {
  const who = await requireOrganizer(ctx, auth, "Doar organizatorul pornește momentul.");
  const now = ctx.now();
  /* Două apăsări la rând (sau doi organizatori deodată) nu pornesc două momente. */
  const latest = await ctx.db.collection("moments").orderBy("startedAt", "desc").limit(1).get();
  const last = latest.docs[0]?.data();
  if (last?.source === "organizer" && last.deadline && now < Date.parse(iso(last.deadline))) {
    throw new Fail("failed-precondition", "Un moment pornit de organizator e deja deschis.");
  }
  const id = "org-" + now;
  const moment = { startedAt: ctx.ts(now), deadline: ctx.ts(now + vsMoments.WINDOW), source: "organizer", by: who.uid,
    festival: vsPeriods.festivalOn(vsMoments.slot(now).date), posts: 0 };
  await ctx.db.doc(`moments/${id}`).create(moment);
  await ctx.push.topic(TOPICS.all, announce(id, now, now + vsMoments.WINDOW));
  return payload({ id, ...moment, deadline: now + vsMoments.WINDOW, startedAt: now }, now);
}

/* Termenul unui moment: din documentul lui sau, la momentele automate, calculat din id. */
async function momentDeadline(ctx, id) {
  const snap = await ctx.db.doc(`moments/${id}`).get();
  if (snap.exists && snap.data().deadline) return { ...snap.data(), id, deadlineMs: Date.parse(iso(snap.data().deadline)) };
  const auto = vsMoments.byId(id);
  return auto ? { ...auto, deadlineMs: Date.parse(auto.deadline) } : null;
}

module.exports = { tickMoment, startMoment, momentDeadline, payload, announce };
