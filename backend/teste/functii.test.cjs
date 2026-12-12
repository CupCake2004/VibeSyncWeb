"use strict";

/* Cloud Functions VibeSync (backend/functions/src), rulate pe baza de date din memorie (firestore-fals.cjs):
   momentul orei, postările, SOS-ul, concertul-surpriză, senzorii, rolurile și notificările push. */
require("../functions/scripts/copy-shared.cjs");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");
const { makeContext } = require("./firestore-fals.cjs");
const vsMoments = require("../functions/shared/momente.js");
const momente = require("../functions/src/momente");
const amintiri = require("../functions/src/amintiri");
const sos = require("../functions/src/sos");
const organizator = require("../functions/src/organizator");
const conturi = require("../functions/src/conturi");
const push = require("../functions/src/push");

const auto = vsMoments.autoMoment("2026-12-04", 21);
const start = Date.parse(auto.startedAt);
const asUser = (uid, extra = {}) => ({ uid, token: { email: uid + "@test.ro", ...extra } });
const organizer = async t => { await t.ctx.db.doc("users/org").set({ role: "organizer" }); return asUser("org"); };
const rejects = (promise, code) => assert.rejects(promise, error => error.code === code);

test("tickMoment writes the hour's moment once, when it starts, and notifies everyone", async () => {
  const t = makeContext(start - 30_000);
  assert.equal(await momente.tickMoment(t.ctx), null);                    /* încă n-a început */
  t.setNow(start + 20_000);
  assert.equal(await momente.tickMoment(t.ctx), auto.id);
  assert.equal(await momente.tickMoment(t.ctx), null);                    /* a doua rulare nu mai anunță */
  t.setNow(start + vsMoments.WINDOW + 1000);
  assert.equal(await momente.tickMoment(t.ctx), null);                    /* fereastra a trecut */
  assert.equal(t.sent.topics.length, 1);
  assert.equal(t.sent.topics[0].topic, "festival");
  assert.match(t.sent.topics[0].link, /mobile\.html#moment$/);
  /* Notificarea are poza orei, a festivalului din perioada de acum (decembrie: NIBIRU). */
  assert.match(t.sent.topics[0].image, /^\/frontend\/assets\/macheta-nibiru\/img\/.+\.webp$/);
  assert.match(t.sent.topics[0].body, /la festival\.$/);
  assert.equal(t.sent.topics[0].data.festival, "nibiru");
  const saved = t.data(`moments/${auto.id}`);
  assert.equal(saved.source, "auto");
  assert.equal(saved.festival, "nibiru");
  assert.equal(saved.deadline.getTime() - saved.startedAt.getTime(), vsMoments.WINDOW);
});

test("only an organizer starts a moment, and not twice while it is open", async () => {
  const t = makeContext(start + 10 * 60_000);
  await rejects(momente.startMoment(t.ctx, asUser("u1")), "permission-denied");
  await rejects(momente.startMoment(t.ctx, null), "unauthenticated");
  const result = await momente.startMoment(t.ctx, await organizer(t));
  assert.equal(result.moment.source, "organizer");
  assert.equal(result.moment.active, true);
  await rejects(momente.startMoment(t.ctx, asUser("org")), "failed-precondition");
  t.setNow(start + 13 * 60_000);
  /* rolul din token ajunge, fără document */
  const again = await momente.startMoment(t.ctx, asUser("boss", { role: "organizer" }));
  assert.notEqual(again.moment.id, result.moment.id);
  assert.equal(t.sent.topics.length, 2);
});

test("a new post gets its lateness from the server clock, counts for the moment and updates the streak", async () => {
  const t = makeContext(start + 6 * 60_000);
  const id = `${auto.id}_u1`;
  const post = { authorId: "u1", momentId: auto.id, late: 0, createdAt: new Date(start + vsMoments.WINDOW + 300_000) };
  await t.ctx.db.doc(`memories/${id}`).set(post);
  await amintiri.onMemoryCreated(t.ctx, id, post);
  assert.equal(t.data(`memories/${id}`).late, 300);
  assert.equal(t.data(`moments/${auto.id}`).posts, 1);
  assert.equal(t.data(`moments/${auto.id}`).source, "auto");
  assert.deepEqual([t.data("users/u1").stats.moments, t.data("users/u1").stats.streak], [1, 1]);
  /* la timp: întârzierea rămâne 0 și nu se mai scrie */
  const onTime = { authorId: "u2", momentId: auto.id, late: 0, createdAt: new Date(start + 30_000) };
  await t.ctx.db.doc(`memories/${auto.id}_u2`).set(onTime);
  await amintiri.onMemoryCreated(t.ctx, `${auto.id}_u2`, onTime);
  assert.equal(t.data(`memories/${auto.id}_u2`).late, 0);
  assert.equal(t.data(`moments/${auto.id}`).posts, 2);
});

test("the author is notified of other people's reactions and comments, not their own", async () => {
  const t = makeContext();
  const before = { authorId: "u1", caption: "primul rând", reactions: {}, comments: [] };
  const after = { ...before, reactions: { u1: { kind: "love", name: "Eu" }, u2: { kind: "wow", name: "Maya" } } };
  assert.equal(await amintiri.onMemoryUpdated(t.ctx, "p1", before, after), 1);
  assert.equal(t.sent.users[0].uid, "u1");
  assert.match(t.sent.users[0].title, /Maya a reacționat 😲/);
  const commented = { ...after, comments: [{ authorId: "u1", text: "mersi" }, { authorId: "u3", author: "Leo", text: "unde ești?" }] };
  assert.equal(await amintiri.onMemoryUpdated(t.ctx, "p1", after, commented), 1);
  assert.match(t.sent.users[1].title, /Leo a comentat/);
  assert.equal(await amintiri.onMemoryUpdated(t.ctx, "p1", commented, { ...commented, late: 5 }), 0);
  assert.equal(t.sent.users.length, 2);
});

test("deleting a post removes its photos, and only files of that post", async () => {
  const t = makeContext();
  await t.ctx.db.doc("moments/m1").set({ posts: 2 });
  const paths = await amintiri.onMemoryDeleted(t.ctx, "m1_u1", { authorId: "u1", momentId: "m1",
    photoPath: "memories/u1/m1_u1.jpg", selfiePath: "memories/u2/altceva.jpg" });
  assert.deepEqual(paths, ["memories/u1/m1_u1.jpg"]);
  assert.deepEqual(t.deleted, ["memories/u1/m1_u1.jpg"]);
  assert.equal(t.data("moments/m1").posts, 1);
});

test("SOS presses in one place form one incident; organizers are alerted on the first and as it grows", async () => {
  const t = makeContext();
  const first = await sos.sosReport(t.ctx, { type: "aid", spot: "main", spotName: "Beach, Please! Stage", festivalTime: "22:10" });
  assert.equal(first.count, 1);
  assert.equal(t.data("sosOpen/main").incidentId, first.id);
  const second = await sos.sosReport(t.ctx, { type: "lost", spot: "main", who: "other" });
  assert.equal(second.id, first.id);
  assert.deepEqual([second.count, second.counts.lost, second.forOther], [2, 1, 1]);
  await sos.sosReport(t.ctx, { type: "aid", spot: "main" });
  assert.deepEqual(t.sent.topics.map(item => item.topic), ["organizers", "organizers"]);   /* primul și al treilea */
  assert.match(t.sent.topics[1].title, /3 persoane/);
  await assert.rejects(sos.sosReport(t.ctx, { type: "fire", spot: "main" }), /tipul/);
  /* după 20 de minute fără apăsări, o apăsare nouă deschide alt incident */
  t.setNow(t.ctx.now() + 21 * 60_000);
  const later = await sos.sosReport(t.ctx, { type: "security", spot: "main" });
  assert.notEqual(later.id, first.id);
});

test("a press is withdrawn by its id, with the type read on the server", async () => {
  const t = makeContext();
  const a = await sos.sosReport(t.ctx, { type: "security", spot: "arena", who: "other" });
  const b = await sos.sosReport(t.ctx, { type: "aid", spot: "arena" });
  const after = await sos.sosCancel(t.ctx, { incidentId: a.id, reportId: a.reportId });
  assert.deepEqual([after.count, after.counts.security, after.forOther, after.status], [1, 0, 0, "nou"]);
  await rejects(sos.sosCancel(t.ctx, { incidentId: a.id, reportId: a.reportId }), "not-found");
  const empty = await sos.sosCancel(t.ctx, { incidentId: a.id, reportId: b.reportId });
  assert.equal(empty.status, "anulat");
});

test("only organizers change an incident; closing it frees the place", async () => {
  const t = makeContext();
  const incident = await sos.sosReport(t.ctx, { type: "aid", spot: "deck" });
  await rejects(sos.sosUpdate(t.ctx, asUser("u1"), { incidentId: incident.id, action: "status", status: "rezolvat" }), "permission-denied");
  const org = await organizer(t);
  const paused = await sos.sosUpdate(t.ctx, org, { incidentId: incident.id, action: "pause", pause: true });
  assert.equal(paused.stagePause, true);
  const done = await sos.sosUpdate(t.ctx, org, { incidentId: incident.id, action: "status", status: "rezolvat" });
  assert.deepEqual([done.status, done.stagePause], ["rezolvat", false]);
  assert.equal(t.data("sosOpen/deck"), undefined);
});

test("a surprise concert replaces the active one and notifies everyone", async () => {
  const t = makeContext();
  const org = await organizer(t);
  await rejects(organizator.sendSurprise(t.ctx, asUser("u1"), { artist: "X", stage: "main", start: "22:00", end: "23:00" }), "permission-denied");
  await rejects(organizator.sendSurprise(t.ctx, org, { artist: "X", stage: "moon", start: "22:00", end: "23:00" }), "invalid-argument");
  await rejects(organizator.sendSurprise(t.ctx, org, { artist: "X", stage: "main", start: "23:00", end: "22:00" }), "invalid-argument");
  const one = await organizator.sendSurprise(t.ctx, org, { artist: "The Motans", stage: "arena", start: "22:30", end: "23:15" });
  const two = await organizator.sendSurprise(t.ctx, org, { artist: "Irina Rimes", stage: "main", start: "23:30", end: "23:59" });
  assert.equal(t.data(`surprises/${one.surprise.id}`).active, false);
  assert.equal(t.data(`surprises/${two.surprise.id}`).active, true);
  assert.match(t.sent.topics[0].body, /The Motans cântă la NIBIRU Arena, 22:30–23:15/);
  await organizator.retractSurprise(t.ctx, org, { id: two.surprise.id });
  assert.equal(t.data(`surprises/${two.surprise.id}`).active, false);
});

test("sensors need the key whose hash is in config/sensors; organizers set zones by hand", async () => {
  const t = makeContext();
  await rejects(organizator.occupancySensor(t.ctx, "secret", { zone: "general", crowd: 80 }), "permission-denied");
  await t.ctx.db.doc("config/sensors").set({ keyHash: crypto.createHash("sha256").update("secret").digest("hex") });
  await rejects(organizator.occupancySensor(t.ctx, "wrong", { zone: "general", crowd: 80 }), "permission-denied");
  const saved = await organizator.occupancySensor(t.ctx, "secret", { zones: { general: 81.4, vip: 40 } });
  assert.deepEqual(saved.saved, { general: 81, vip: 40 });
  assert.equal(t.data("occupancy/general").source, "sensor");
  await rejects(organizator.occupancySensor(t.ctx, "secret", { zone: "mars", crowd: 1 }), "invalid-argument");
  await rejects(organizator.setOccupancy(t.ctx, await organizer(t), { zone: "arena", crowd: 140 }), "invalid-argument");
  await organizator.setOccupancy(t.ctx, asUser("org"), { zone: "arena", crowd: 55 });
  assert.equal(t.data("occupancy/arena").source, "organizer");
});

test("listed addresses become organizers, the role reaches the token and the SOS alerts", async () => {
  const t = makeContext();
  await t.ctx.db.doc("users/admin").set({ role: "participant" });
  const result = await conturi.syncRole(t.ctx, { uid: "admin", token: { email: "Admin@VibeSync.local" } }, "admin@vibesync.local, sef@vibesync.ro");
  assert.deepEqual(result, { role: "organizer", refresh: true });
  assert.equal(t.data("users/admin").role, "organizer");
  assert.deepEqual(await conturi.syncRole(t.ctx, asUser("u1"), "admin@vibesync.local"), { role: "participant", refresh: true });
  /* rolul schimbat în baza de date ajunge în token și mută dispozitivele pe subiectul organizatorilor */
  await t.ctx.db.doc("users/u2/devices/d1").set({ token: "tok-u2", topics: ["festival"] });
  assert.equal(await conturi.onUserWritten(t.ctx, "u2", { role: "participant" }, { role: "organizer" }), "organizer");
  assert.equal(t.claims.u2.role, "organizer");
  assert.deepEqual(t.sent.subscribed.at(-1), { tokens: ["tok-u2"], topic: "organizers" });
  assert.equal(await conturi.onUserWritten(t.ctx, "u2", { role: "organizer" }, { role: "organizer", stats: {} }), null);
});

test("only the organizer adds staff, by the email of an account that exists, and login then reports it", async () => {
  const t = makeContext();
  await t.ctx.db.doc("users/org").set({ role: "organizer", email: "org@vibesync.ro" });
  await t.ctx.db.doc("users/u7").set({ role: "participant", name: "Ioana", email: "ioana@exemplu.ro" });
  await rejects(conturi.addStaff(t.ctx, null, { email: "ioana@exemplu.ro" }), "unauthenticated");
  await rejects(conturi.addStaff(t.ctx, asUser("u1"), { email: "ioana@exemplu.ro" }), "permission-denied");
  await rejects(conturi.addStaff(t.ctx, asUser("org"), { email: "ioana" }), "invalid-argument");
  await rejects(conturi.addStaff(t.ctx, asUser("org"), { email: "nimeni@exemplu.ro" }), "not-found");
  await rejects(conturi.addStaff(t.ctx, asUser("org"), { email: "org@vibesync.ro" }), "failed-precondition");
  assert.equal((await conturi.syncRole(t.ctx, asUser("u7"), "")).staff, undefined);
  assert.deepEqual(await conturi.addStaff(t.ctx, asUser("org"), { email: " Ioana@Exemplu.ro ", zone: "arena" }), { already: false, uid: "u7", name: "Ioana" });
  const member = t.data("staff/u7");
  assert.deepEqual([member.name, member.email, member.zone, member.addedBy], ["Ioana", "ioana@exemplu.ro", "arena", "org"]);
  assert.equal((await conturi.addStaff(t.ctx, asUser("org"), { email: "ioana@exemplu.ro" })).already, true);
  assert.equal((await conturi.syncRole(t.ctx, asUser("u7"), "")).staff, true);
});

test("devices register for push on their account's topics and can leave", async () => {
  const t = makeContext();
  const token = "fcm-token-".padEnd(60, "x");
  await rejects(push.registerPush(t.ctx, null, { token }), "unauthenticated");
  await rejects(push.registerPush(t.ctx, asUser("u1"), { token: "bad token" }), "invalid-argument");
  assert.deepEqual((await push.registerPush(t.ctx, asUser("u1"), { token })).topics, ["festival"]);
  assert.equal(t.data(`users/u1/devices/${push.deviceId(token)}`).token, token);
  assert.deepEqual((await push.registerPush(t.ctx, await organizer(t), { token })).topics, ["festival", "organizers"]);
  await push.registerPush(t.ctx, asUser("u1"), { token, enabled: false });
  assert.equal(t.data(`users/u1/devices/${push.deviceId(token)}`), undefined);
  /* Abonarea la subiecte cade: tokenul rămâne salvat, ca alerta gășcii să ajungă oricum pe telefon. */
  t.ctx.push.subscribe = async () => { throw new Error("topic API down"); };
  const quiet = console.error; console.error = () => {};
  try { assert.deepEqual((await push.registerPush(t.ctx, asUser("u1"), { token })).topics, []); }
  finally { console.error = quiet; }
  assert.equal(t.data(`users/u1/devices/${push.deviceId(token)}`).token, token);
});

test("the moment notification is Beach, Please!'s on 7–11 July, with one of its photos", () => {
  const july = vsMoments.autoMoment("2026-07-09", 22);
  const note = momente.announce(july.id, Date.parse(july.startedAt), Date.parse(july.deadline));
  assert.match(note.body, /Beach, Please!/);
  assert.match(note.image, /^\/frontend\/assets\/macheta-bp\/img\/.+\.webp$/);
  assert.equal(note.data.festival, "beach_please");
  const message = push.message(note, "https://hackstage2026.web.app");
  assert.equal(message.webpush.notification.image, "https://hackstage2026.web.app" + note.image);
  assert.equal(message.notification.imageUrl, message.webpush.notification.image);
});

test("push messages carry an https link, a lifetime and string data", () => {
  const note = push.message({ title: "T", body: "B", link: "/frontend/mobile.html#moment", ttl: 120, tag: "m1", data: { n: 3 } }, "https://hackstage2026.web.app");
  assert.equal(note.webpush.fcmOptions.link, "https://hackstage2026.web.app/frontend/mobile.html#moment");
  assert.equal(note.webpush.headers.TTL, "120");
  assert.equal(note.webpush.headers.Urgency, "high");
  assert.equal(note.data.n, "3");
  /* Alerta gășcii trăiește 2 ore, dar trebuie să ajungă imediat, și cu telefonul în repaus. */
  const site = "https://hackstage2026.web.app";
  assert.equal(push.message({ title: "T", body: "B", ttl: 7200 }, site).webpush.headers.Urgency, "normal");
  const lost = push.message({ title: "T", body: "B", ttl: 7200, urgent: true, link: "/frontend/mobile.html#harta=food" }, site);
  assert.equal(lost.webpush.headers.Urgency, "high");
  assert.equal(lost.data.link, site + "/frontend/mobile.html#harta=food");
});

test("the daily cleanup drops old devices and SOS places left open", async () => {
  const t = makeContext();
  const day = 24 * 3600 * 1000;
  await t.ctx.db.doc("users/u1/devices/old").set({ token: "a", updatedAt: new Date(t.ctx.now() - 90 * day) });
  await t.ctx.db.doc("users/u1/devices/new").set({ token: "b", updatedAt: new Date(t.ctx.now() - day) });
  const open = await sos.sosReport(t.ctx, { type: "aid", spot: "orbit" });
  await t.ctx.db.doc("sos/gone").set({ status: "rezolvat", updatedAt: new Date(t.ctx.now()) });
  await t.ctx.db.doc("sosOpen/neon").set({ incidentId: "gone" });
  assert.deepEqual(await conturi.cleanup(t.ctx), { devices: 1, sosOpen: 1 });
  assert.equal(t.data("sosOpen/orbit").incidentId, open.id);
});

test("a discreet SOS is marked for the team, tells them to approach quietly, and is counted out when withdrawn", async () => {
  const t = makeContext(start);
  const first = await sos.sosReport(t.ctx, { type: "security", spot: "neon", spotName: "Hype Play", discreet: true });
  assert.equal(first.discreet, 1);
  assert.equal(t.data(`sos/${first.id}/reports/${first.reportId}`).discreet, true);
  const note = t.sent.topics.at(-1);
  assert.match(note.title, /discret/);
  assert.match(note.body, /fără să atrageți atenția/);
  const loud = await sos.sosReport(t.ctx, { type: "aid", spot: "neon" });
  assert.equal(loud.discreet, 1);
  assert.equal(loud.count, 2);
  const back = await sos.sosCancel(t.ctx, { incidentId: first.id, reportId: first.reportId });
  assert.equal(back.discreet, 0);
  assert.equal(back.count, 1);
});
