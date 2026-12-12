"use strict";

/* Momentul VibeSync, o dată pe oră: programul, seria și formatele (backend/amintiri/momente.js). */
const assert = require("node:assert/strict");
const test = require("node:test");
const moments = require("../amintiri/momente.js");

const at = text => Date.parse(text);

test("every hour has exactly one automatic moment, inside that hour, 2 minutes long", () => {
  for (let hour = 0; hour < 24; hour++) {
    const moment = moments.autoMoment("2026-12-04", hour);
    const start = Date.parse(moment.startedAt);
    const hourStart = moments.hourStart("2026-12-04", hour);
    assert.equal(moment.id, `auto-2026-12-04-${String(hour).padStart(2, "0")}`);
    assert.ok(start >= hourStart && Date.parse(moment.deadline) <= hourStart + moments.HOUR, `ora ${hour}`);
    assert.equal(Date.parse(moment.deadline) - start, moments.WINDOW);
    assert.deepEqual(moments.slot(start), { date: "2026-12-04", hour });
  }
});

test("the minute is the same on every phone and changes from hour to hour", () => {
  assert.deepEqual(moments.autoMoment("2026-12-04", 21), moments.autoMoment("2026-12-04", 21));
  const minutes = new Set(Array.from({ length: 24 }, (_, hour) => moments.time(moments.autoMoment("2026-12-04", hour).startedAt).slice(3)));
  assert.ok(minutes.size > 6, "minutele nu ar trebui să fie toate la fel");
});

test("hours follow Romania's time, in winter (UTC+2) and in summer (UTC+3)", () => {
  assert.equal(moments.hourStart("2026-12-04", 21), at("2026-12-04T19:00:00Z"));
  assert.equal(moments.hourStart("2026-07-10", 21), at("2026-07-10T18:00:00Z"));
  assert.deepEqual(moments.slot(at("2026-07-10T18:30:00Z")), { date: "2026-07-10", hour: 21 });
});

test("the latest moment is this hour's once it started, otherwise last hour's", () => {
  const moment = moments.autoMoment("2026-12-04", 21);
  const start = Date.parse(moment.startedAt);
  assert.equal(moments.latestAuto(start).id, "auto-2026-12-04-21");
  assert.equal(moments.latestAuto(start + 60_000).id, "auto-2026-12-04-21");
  if (start > moments.hourStart("2026-12-04", 21)) assert.equal(moments.latestAuto(start - 1).id, "auto-2026-12-04-20");
  /* la miezul nopții, ora trecută e din ziua de ieri */
  const midnight = moments.autoMoment("2026-12-05", 0);
  if (Date.parse(midnight.startedAt) > moments.hourStart("2026-12-05", 0)) {
    assert.equal(moments.latestAuto(moments.hourStart("2026-12-05", 0)).id, "auto-2026-12-04-23");
  }
});

test("the next window says only the hour, never the minute", () => {
  const moment = moments.autoMoment("2026-12-04", 21);
  const start = Date.parse(moment.startedAt);
  const after = moments.nextWindow(start + 1000);
  assert.equal(after.from, new Date(moments.hourStart("2026-12-04", 22)).toISOString());
  assert.equal(moments.nextText(after, start + 1000), "între 22:00 și 23:00");
  const before = moments.nextWindow(moments.hourStart("2026-12-04", 21));
  if (start > moments.hourStart("2026-12-04", 21)) assert.equal(moments.nextText(before, moments.hourStart("2026-12-04", 21)), "oricând până la 22:00");
});

test("the streak counts moments in a row and survives until the current one has passed", () => {
  const now = Date.parse(moments.autoMoment("2026-12-04", 21).startedAt) + 30_000;
  const ids = ["auto-2026-12-04-18", "auto-2026-12-04-19", "auto-2026-12-04-20"];
  assert.equal(moments.streak(ids, now), 3, "n-ai postat încă la 21, seria rămâne 3");
  assert.equal(moments.streak([...ids, "auto-2026-12-04-21"], now), 4);
  assert.equal(moments.streak(["auto-2026-12-04-18", "auto-2026-12-04-20"], now), 1, "ora 19 lipsă rupe seria");
  assert.equal(moments.streak([], now), 0);
  assert.equal(moments.streak(["auto-2026-12-04-23", "auto-2026-12-05-00"], Date.parse(moments.autoMoment("2026-12-05", 0).startedAt)), 2, "seria trece de miezul nopții");
});

test("old daily ids still resolve, so late seconds stay right on old posts", () => {
  const legacy = moments.byId("auto-2026-11-30");
  assert.equal(legacy.id, "auto-2026-11-30");
  assert.equal(Date.parse(legacy.deadline) - Date.parse(legacy.startedAt), moments.WINDOW);
  assert.equal(moments.byId("auto-2026-12-04-21").id, "auto-2026-12-04-21");
  assert.equal(moments.byId("721127529d"), null);
});

test("formats are Romanian and fixed, whatever the computer's language", () => {
  assert.equal(moments.clock(107), "1:47");
  assert.equal(moments.clock(0), "0:00");
  assert.equal(moments.lateText(0), "la timp");
  assert.equal(moments.lateText(12 * 60), "12 min târziu");
  assert.equal(moments.lateText(2 * 3600), "2 h târziu");
  assert.equal(moments.time(at("2026-12-04T19:14:00Z")), "21:14");
  assert.equal(moments.ago("2026-12-04T19:14:00Z", at("2026-12-04T19:19:30Z")), "5 min");
  assert.equal(moments.time(undefined), "");
  assert.equal(moments.day("nu e o dată"), "");
});
