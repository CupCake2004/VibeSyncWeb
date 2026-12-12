"use strict";

/* Funcțiile noi: Gașca mea, remindere, cozi live, vremea și alertele meteo (calculul din aplicație și funcțiile serverului). */
require("../functions/scripts/copy-shared.cjs");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");
const { makeContext } = require("./firestore-fals.cjs");
const vsQueues = require("../cozi/cozi.js");
const vsWeather = require("../meteo/meteo.js");
const vsReminders = require("../remindere/remindere.js");
const festival = require("../comun/festival.js");
const gasca = require("../functions/src/gasca");
const remindere = require("../functions/src/remindere");
const meteo = require("../functions/src/meteo");
const organizator = require("../functions/src/organizator");

const asUser = uid => ({ uid, token: { email: uid + "@test.ro" } });
const organizer = async t => { await t.ctx.db.doc("users/org").set({ role: "organizer" }); return asUser("org"); };
const rejects = (promise, code) => assert.rejects(promise, error => error.code === code);

/* ---------------- cozi ---------------- */
test("queues: the organizer's value wins while fresh, then the median of recent reports, then the estimate", () => {
  const now = Date.parse("2026-07-09T19:00:00Z");
  const minute = 60000;
  const places = vsQueues.estimate({ festival: "beach_please", now,
    official: { "bar-main": { minutes: 14, updatedAt: now - 5 * minute, source: "organizer" }, "wc-east": { minutes: 30, updatedAt: now - 40 * minute } },
    reports: [{ place: "wc-east", minutes: 3, at: now - minute }, { place: "wc-east", minutes: 8, at: now - 2 * minute },
      { place: "wc-east", minutes: 25, at: now - 3 * minute }, { place: "food-corner", minutes: 15, at: now - 60 * minute }] });
  const by = id => places.find(place => place.id === id);
  assert.equal(by("bar-main").minutes, 14);
  assert.equal(by("bar-main").source, "organizer");
  assert.equal(by("wc-east").minutes, 8);                 /* valoarea veche a organizatorului nu mai contează */
  assert.equal(by("wc-east").source, "participants");
  assert.equal(by("wc-east").reports, 3);
  assert.equal(by("food-corner").source, "estimare");     /* raportul de acum o oră a expirat */
  assert.equal(vsQueues.sourceText(by("wc-east")), "din 3 rapoarte ale participanților");
});

test("queues: the best choice counts the walk too, and every place has a level", () => {
  const list = vsQueues.places("beach_please").map(place => ({ ...place, minutes: place.id === "wc-west" ? 15 : place.id === "wc-east" ? 2 : 6 }));
  const from = { x: 23, y: 67 };   /* lângă scena principală, aproape de toaletele de vest */
  const [best] = vsQueues.nearest(list, from, "toilet");
  assert.equal(best.id, "wc-center");
  assert.ok(best.total < vsQueues.nearest(list, from, "toilet").find(place => place.id === "wc-west").total);
  assert.equal(vsQueues.level(4).id, "low");
  assert.equal(vsQueues.level(10).id, "mid");
  assert.equal(vsQueues.level(20).id, "high");
  assert.equal(vsQueues.median([25, 3, 8]), 8);
  assert.equal(vsQueues.places("nibiru").find(place => place.id === "gate-fast").name, "Intrarea principală");
});

test("sensors can send queue minutes too", async () => {
  const t = makeContext();
  await t.ctx.db.doc("config/sensors").set({ keyHash: crypto.createHash("sha256").update("secret").digest("hex") });
  const result = await organizator.occupancySensor(t.ctx, "secret", { queues: { "bar-main": 7.4, "wc-east": 2 } });
  assert.deepEqual(result.queues, { "bar-main": 7, "wc-east": 2 });
  assert.equal(t.data("queues/bar-main").source, "sensor");
  await rejects(organizator.occupancySensor(t.ctx, "secret", { queues: { "bar main": 3 } }), "invalid-argument");
  await rejects(organizator.occupancySensor(t.ctx, "secret", { queues: { "bar-main": 400 } }), "invalid-argument");
});

/* ---------------- remindere ---------------- */
test("reminders: leave time = start − walk − spare minutes, from the previous saved concert when there is one", () => {
  const shows = festival.showsWith({});
  const walk = (from, to) => festival.routeBetween(from, to)?.minutes || 0;
  const plan = vsReminders.plan({ shows, saved: ["luna", "echo", "noir", "nova"], here: "orbit", walk, lead: 5, clock: "19:45" });
  const luna = plan.find(item => item.id === "luna");
  assert.equal(luna.from, "main");             /* Sickotoy (main) se termină la 19:55, înainte de Smiley */
  assert.equal(luna.walk, 0);
  assert.equal(luna.leave, "19:55");
  const echo = plan.find(item => item.id === "echo");
  assert.equal(echo.from, "main");             /* după Smiley? nu: Smiley se termină la 20:45, după 20:10 → de la Sickotoy */
  assert.equal(echo.leave, vsReminders.toTime(vsReminders.toMin("20:10") - walk("main", "orbit") - 5));
  assert.equal(plan.some(item => item.id === "noir"), false);   /* anulat */
  assert.equal(plan.some(item => item.id === "nova"), false);   /* a început deja */
});

test("reminders: due when the leave time has come, never when muted", () => {
  const shows = festival.showsWith({});
  const walk = () => 12;
  const [first] = vsReminders.plan({ shows, saved: ["luna"], here: "deck", walk, lead: 5, clock: "19:45" });
  assert.equal(first.leave, "19:43");
  assert.equal(first.due, true);
  const [muted] = vsReminders.plan({ shows, saved: ["luna"], muted: ["luna"], here: "deck", walk, lead: 5, clock: "19:45" });
  assert.equal(muted.due, false);
  const at = vsReminders.at("2026-07-09", vsReminders.toMin("20:05"));
  assert.equal(new Date(at).toISOString(), "2026-07-09T17:05:00.000Z");   /* vara, România e UTC+3 */
});

test("tickReminders pushes each due reminder once and skips stale ones", async () => {
  const t = makeContext(Date.parse("2026-07-09T17:00:00Z"));
  const now = t.ctx.now();
  await t.ctx.db.doc("reminders/u1_luna").set({ uid: "u1", show: "luna", name: "Smiley", stage: "main", stageName: "Beach, Please! Stage",
    start: "20:00", walk: 4, lead: 5, at: new Date(now - 60000), sent: false });
  await t.ctx.db.doc("reminders/u1_old").set({ uid: "u1", show: "old", name: "X", stage: "main", stageName: "Main", start: "19:00",
    walk: 1, lead: 0, at: new Date(now - 3600000), sent: false });
  await t.ctx.db.doc("reminders/u2_later").set({ uid: "u2", show: "later", name: "Y", stage: "deck", stageName: "Essence", start: "22:00",
    walk: 3, lead: 5, at: new Date(now + 3600000), sent: false });
  assert.deepEqual(await remindere.tickReminders(t.ctx), { sent: 1, skipped: 1 });
  assert.equal(t.sent.users.length, 1);
  assert.equal(t.sent.users[0].uid, "u1");
  assert.match(t.sent.users[0].title, /Pleacă acum spre Beach, Please! Stage/);
  assert.match(t.sent.users[0].body, /Smiley începe la 20:00/);
  assert.equal(t.data("reminders/u1_luna").sent, true);
  assert.equal(t.data("reminders/u2_later").sent, false);
  assert.deepEqual(await remindere.tickReminders(t.ctx), { sent: 0, skipped: 0 });
});

/* ---------------- gașca ---------------- */
test("a new 'I'm lost' alert pushes once, only to the other members who turned the option on, with a link to the map", async () => {
  const t = makeContext();
  await t.ctx.db.doc("squads/K7M2QX/members/u3").set({ name: "Ioana" });
  await t.ctx.db.doc("users/u1").set({ role: "participant", squadAlerts: true });   /* cel pierdut nu-și primește alerta */
  await t.ctx.db.doc("users/u2").set({ role: "participant", squadAlerts: true });
  await t.ctx.db.doc("users/u4").set({ role: "participant", squadAlerts: false });
  const before = { name: "Gașca din Cluj", members: ["u1", "u2", "u4", "u5"], ping: null };
  const lost = { ...before, ping: { id: "p1", uid: "u1", name: "Ana", spot: "food-corner", spotName: "Food Corner", at: new Date() } };
  assert.equal((await gasca.onSquadUpdated(t.ctx, "K7M2QX", before, lost)).sent, 1);
  assert.equal(t.sent.users.length, 1);
  const note = t.sent.users[0];
  assert.equal(note.uid, "u2");
  assert.match(note.title, /Ana s-a pierdut de gașcă/);
  assert.match(note.body, /Ultimul loc: Food Corner/);
  assert.equal(note.link, "/frontend/mobile.html#harta=food-corner");
  assert.equal(note.urgent, true);
  assert.equal(gasca.mapLink("<script>"), "/frontend/mobile.html");
  assert.equal((await gasca.onSquadUpdated(t.ctx, "K7M2QX", lost, { ...lost, name: "Alt nume" })).sent, 0);
});

test("squad join announcements still reach everyone already in the squad", async () => {
  const t = makeContext();
  await t.ctx.db.doc("squads/K7M2QX/members/u3").set({ name: "Ioana" });
  const lost = { name: "Gașca din Cluj", members: ["u1", "u2"], ping: null };
  const joined = await gasca.onSquadUpdated(t.ctx, "K7M2QX", lost, { ...lost, members: ["u1", "u2", "u3"] });
  assert.equal(joined.sent, 2);
  assert.match(t.sent.users.at(-1).body, /Ioana a intrat în Gașca din Cluj/);
});

/* ---------------- vremea ---------------- */
const sample = {
  current: { time: "2026-07-09T21:00", temperature_2m: 27.4, apparent_temperature: 29.1, precipitation: 0, weather_code: 2, wind_speed_10m: 14, wind_gusts_10m: 31, uv_index: 0 },
  hourly: {
    time: ["2026-07-09T20:00", "2026-07-09T21:00", "2026-07-09T22:00", "2026-07-09T23:00", "2026-07-10T00:00"],
    temperature_2m: [28, 27, 25, 24, 23], precipitation_probability: [5, 10, 80, 90, 40],
    weather_code: [1, 2, 95, 61, 3], wind_gusts_10m: [25, 31, 66, 40, 20], uv_index: [1, 0, 0, 0, 0],
  },
};
test("weather: the forecast starts at the current hour and storms or strong gusts become suggested alerts", () => {
  const forecast = vsWeather.parse(sample, "2026-07-09T21");
  assert.equal(forecast.now.temp, 27);
  assert.equal(forecast.now.label, "Parțial noros");
  assert.equal(forecast.hours[0].time, "21:00");
  assert.equal(forecast.hours[1].label, "Furtună");
  const risks = vsWeather.risks(forecast);
  assert.deepEqual(risks.map(item => item.kind), ["storm", "wind"]);
  assert.equal(risks[0].level, "pericol");
  assert.equal(risks[1].level, "pericol");
  assert.match(risks[1].why, /66 km\/h/);
  assert.match(vsWeather.url(), /latitude=43.9465/);
  assert.deepEqual(vsWeather.risks(vsWeather.parse({ current: { temperature_2m: 22, weather_code: 0 }, hourly: { time: [] } })), []);
});

test("a program change notifies everyone and leaves the active weather alert alone", async () => {
  const t = makeContext();
  await t.ctx.db.doc("users/org").set({ role: "organizer" });
  const org = asUser("org");
  const danger = await meteo.sendWeatherAlert(t.ctx, org, { kind: "storm", level: "pericol", title: "Furtună în zonă", text: "Mergi la adăpost." });
  await rejects(organizator.sendProgramNotice(t.ctx, asUser("u1"), { text: "Sickotoy la 20:30" }), "permission-denied");
  await rejects(organizator.sendProgramNotice(t.ctx, org, { text: " " }), "invalid-argument");
  await organizator.sendProgramNotice(t.ctx, org, { text: "Sickotoy la 20:30, Space Theatre" });
  assert.equal(t.data(`weatherAlerts/${danger.alert.id}`).active, true);
  assert.deepEqual([t.sent.topics.at(-1).topic, t.sent.topics.at(-1).tag], ["festival", "program"]);
});

test("only organizers send weather alerts; the new one replaces the old and everyone is notified", async () => {
  const t = makeContext();
  await rejects(meteo.sendWeatherAlert(t.ctx, asUser("u1"), { kind: "storm", title: "Furtună" }), "permission-denied");
  const org = await organizer(t);
  await rejects(meteo.sendWeatherAlert(t.ctx, org, { kind: "storm", title: "" }), "invalid-argument");
  const one = await meteo.sendWeatherAlert(t.ctx, org, { kind: "heat", level: "atentie", title: "Caniculă", text: "Bea apă." });
  const two = await meteo.sendWeatherAlert(t.ctx, org, { kind: "storm", level: "pericol", title: "Furtună în zonă", text: "Mergi la adăpost.", stages: ["main", "moon", "main"] });
  assert.equal(t.data(`weatherAlerts/${one.alert.id}`).active, false);
  assert.deepEqual(two.alert.stages, ["main"]);
  assert.equal(t.sent.topics.at(-1).title, "⛈️ Furtună în zonă");
  await meteo.retractWeatherAlert(t.ctx, org, { id: two.alert.id });
  assert.equal(t.data(`weatherAlerts/${two.alert.id}`).active, false);
  await rejects(meteo.retractWeatherAlert(t.ctx, org, { id: "nope" }), "not-found");
});
