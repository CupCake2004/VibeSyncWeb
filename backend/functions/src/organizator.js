"use strict";

/* Ce trimite organizatorul din panou: concertul-surpriză (cu notificare push la toți) și ocuparea zonelor.
   Plus intrarea pentru senzori (occupancySensor): contoarele de la porțile zonelor trimit ocuparea direct, cu o cheie.
   Cheia nu stă în cod: în Firestore, la config/sensors, se ține doar amprenta ei (keyHash = sha256 în hex); documentul
   îl poate citi doar serverul. Fără document, intrarea pentru senzori e închisă. */
const crypto = require("node:crypto");
const { Fail, clean, requireOrganizer, STAGES, ZONES, STAGE_NAMES, iso } = require("./comun");
const { TOPICS } = require("./push");

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function publicSurprise(id, item) {
  return { id, artist: item.artist, stage: item.stage, start: item.start, end: item.end, genre: item.genre || "",
    note: item.note || "", sentAt: iso(item.sentAt) };
}

async function sendSurprise(ctx, auth, body) {
  const who = await requireOrganizer(ctx, auth, "Doar organizatorul trimite concertul-surpriză.");
  const artist = clean(body?.artist, 60), stage = clean(body?.stage, 20), start = clean(body?.start, 5), end = clean(body?.end, 5);
  if (!artist) throw new Fail("invalid-argument", "Scrie numele artistului.");
  if (!STAGES.includes(stage)) throw new Fail("invalid-argument", "Alege scena.");
  if (!TIME.test(start) || !TIME.test(end) || start >= end) throw new Fail("invalid-argument", "Ora de început trebuie să fie înainte de final.");
  const active = await ctx.db.collection("surprises").where("active", "==", true).get();
  const batch = ctx.db.batch();
  /* Un singur concert-surpriză activ: cel vechi se retrage în aceeași scriere. */
  active.docs.forEach(item => batch.update(item.ref, { active: false }));
  const ref = ctx.db.collection("surprises").doc();
  const item = { artist, stage, start, end, genre: clean(body.genre, 40), note: clean(body.note, 200), active: true,
    sentAt: ctx.ts(ctx.now()), by: who.uid };
  batch.set(ref, item);
  await batch.commit();
  await ctx.push.topic(TOPICS.all, { title: "🎤 Concert-surpriză!", body: `${artist} cântă la ${STAGE_NAMES[stage]}, ${start}–${end}.`,
    link: "/frontend/mobile.html", tag: "surprise-" + ref.id, ttl: 3 * 3600, data: { surpriseId: ref.id } });
  return { surprise: publicSurprise(ref.id, item) };
}

/* Schimbarea de program: doar notificarea. Are canalul ei, separat de alertele meteo (weatherAlerts): înainte mergea ca
   alertă „info” și oprea alerta activă, chiar și una de pericol. Programul nou ajunge în aplicații din documentul program. */
async function sendProgramNotice(ctx, auth, body) {
  await requireOrganizer(ctx, auth, "Doar organizatorul anunță schimbările de program.");
  const text = clean(body?.text, 240);
  if (!text) throw new Fail("invalid-argument", "Scrie ce s-a schimbat în program.");
  await ctx.push.topic(TOPICS.all, { title: "📅 Schimbare în program", body: text, link: "/frontend/mobile.html", tag: "program", ttl: 2 * 3600 });
  return { sent: true };
}

async function retractSurprise(ctx, auth, body) {
  await requireOrganizer(ctx, auth, "Doar organizatorul retrage concertul-surpriză.");
  const id = clean(body?.id, 40);
  const ref = ctx.db.doc(`surprises/${id}`);
  const snap = id ? await ref.get() : null;
  if (!snap?.exists) throw new Fail("not-found", "Concertul nu există.");
  await ref.update({ active: false });
  return { surprise: null };
}

function crowdOf(value) {
  const crowd = Math.round(Number(value));
  if (!Number.isFinite(crowd) || crowd < 0 || crowd > 100) throw new Fail("invalid-argument", "Ocuparea e între 0 și 100.");
  return crowd;
}

async function setOccupancy(ctx, auth, body) {
  const who = await requireOrganizer(ctx, auth, "Doar organizatorul actualizează ocuparea.");
  const zone = clean(body?.zone, 20);
  if (!ZONES.includes(zone)) throw new Fail("not-found", "Zona nu există.");
  const crowd = crowdOf(body.crowd);
  const festival = ["beach_please", "nibiru"].includes(body.festival) ? body.festival : "";
  await ctx.db.doc(`occupancy/${festival ? festival + "_" : ""}${zone}`).set({ crowd, updatedAt: ctx.ts(ctx.now()), source: "organizer", by: who.uid });
  return { zone, crowd };
}

/* Senzorii: POST { zone, crowd } sau { zones: { general: 81, … } } și/sau { queues: { "bar-main": 7, … } } (minute de coadă),
   cu antetul X-VibeSync-Key. */
async function occupancySensor(ctx, key, body) {
  const config = await ctx.db.doc("config/sensors").get();
  const expected = config.exists ? String(config.data().keyHash || "") : "";
  const given = crypto.createHash("sha256").update(String(key || "")).digest("hex");
  if (!expected || expected.length !== given.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given))) {
    throw new Fail("permission-denied", "Cheie de senzor greșită.");
  }
  /* Cozile live (numărătoarele de la baruri, toalete, porți): { queues: { "bar-main": 7, … } }, în minute. */
  const queues = body?.queues && typeof body.queues === "object" ? Object.entries(body.queues) : [];
  const values = body?.zones && typeof body.zones === "object" ? body.zones : queues.length && body?.zone === undefined ? {} : { [body?.zone]: body?.crowd };
  const entries = Object.entries(values);
  if ((!entries.length && !queues.length) || entries.some(([zone]) => !ZONES.includes(zone))) throw new Fail("invalid-argument", "Zona nu există.");
  if (queues.some(([id]) => !/^[a-z0-9-]{1,30}$/.test(id))) throw new Fail("invalid-argument", "Locul cozii nu există.");
  const batch = ctx.db.batch();
  const stamp = ctx.ts(ctx.now());
  const saved = {};
  for (const [zone, value] of entries) {
    saved[zone] = crowdOf(value);
    const festival = ["beach_please", "nibiru"].includes(body.festival) ? body.festival : "";
    batch.set(ctx.db.doc(`occupancy/${festival ? festival + "_" : ""}${zone}`), { crowd: saved[zone], updatedAt: stamp, source: "sensor", by: "sensor" });
  }
  const lines = {};
  for (const [id, value] of queues) {
    const minutes = Math.round(Number(value));
    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 120) throw new Fail("invalid-argument", "Coada e între 0 și 120 de minute.");
    lines[id] = minutes;
    batch.set(ctx.db.doc(`queues/${id}`), { minutes, updatedAt: stamp, source: "sensor", by: "sensor" });
  }
  await batch.commit();
  return queues.length ? { saved, queues: lines } : { saved };
}

module.exports = { sendProgramNotice, sendSurprise, retractSurprise, setOccupancy, occupancySensor, publicSurprise };
