"use strict";

/* Perioadele festivalurilor (backend/amintiri/perioade.js): Beach, Please! 7–11 iulie 2026, NIBIRU tot restul anului. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const periods = require("../amintiri/perioade.js");

test("Beach, Please! has exactly the 5 days 7–11 July; every other day is NIBIRU", () => {
  assert.deepEqual(periods.days("beach_please", "2026-12-06"), ["2026-07-07", "2026-07-08", "2026-07-09", "2026-07-10", "2026-07-11"]);
  assert.equal(periods.days("nibiru", "2026-12-06"), null);
  assert.equal(periods.days("beach_please").length, 5);
  assert.equal(periods.festivalOn("2026-07-06"), "nibiru");
  assert.equal(periods.festivalOn("2026-07-07"), "beach_please");
  assert.equal(periods.festivalOn("2026-07-11"), "beach_please");
  assert.equal(periods.festivalOn("2026-07-12"), "nibiru");
  assert.equal(periods.festivalOn("2026-12-06"), "nibiru");
  assert.equal(periods.festivalOn("not a date"), "nibiru");
});

test("Beach, Please! comes back every year; the boxes show the latest edition that has started", () => {
  assert.equal(periods.festivalOn("2027-07-07"), "beach_please");
  assert.equal(periods.festivalOn("2027-07-11"), "beach_please");
  assert.equal(periods.festivalOn("2027-07-12"), "nibiru");
  assert.equal(periods.canPost("beach_please", "2027-07-09"), true);
  assert.equal(periods.edition("beach_please", "2027-07-06"), 2026);   /* înainte de ediția nouă: pozele de anul trecut */
  assert.equal(periods.edition("beach_please", "2027-07-07"), 2027);
  assert.deepEqual(periods.days("beach_please", "2027-08-01"), ["2027-07-07", "2027-07-08", "2027-07-09", "2027-07-10", "2027-07-11"]);
  assert.equal(periods.label("2027-07-07").weekday, "Mie");
});

test("you can post at Beach, Please! only on its days, and at NIBIRU only outside them", () => {
  assert.equal(periods.canPost("beach_please", "2026-07-09"), true);
  assert.equal(periods.canPost("beach_please", "2026-12-06"), false);
  assert.equal(periods.canPost("nibiru", "2026-07-09"), false);
  assert.equal(periods.canPost("nibiru", "2026-12-06"), true);
  assert.equal(periods.canPost("unknown", "2026-12-06"), true);      /* un festival necunoscut e tratat ca NIBIRU */
});

test("labels and ranges are written in Romanian", () => {
  assert.deepEqual(periods.label("2026-07-07"), { weekday: "Mar", day: 7, month: "iulie" });
  assert.equal(periods.label("2026-07-11").weekday, "Sâm");
  assert.equal(periods.rangeText("beach_please"), "7–11 iulie");
  assert.equal(periods.rangeText("nibiru"), "tot anul");
  assert.equal(periods.sentence("Ai 2 minute la Beach, Please!"), "Ai 2 minute la Beach, Please!");
  assert.equal(periods.sentence("Ai 2 minute la NIBIRU"), "Ai 2 minute la NIBIRU.");
});

test("the hourly notification photo is stable per moment and always a real file of that festival", () => {
  const ids = Array.from({ length: 24 }, (_, hour) => `auto-2026-07-09-${String(hour).padStart(2, "0")}`);
  const picked = ids.map(id => periods.photoFor("beach_please", id));
  assert.deepEqual(picked, ids.map(id => periods.photoFor("beach_please", id)));
  assert.ok(new Set(picked).size > 1, "nu e aceeași poză în fiecare oră");
  for (const id of Object.keys(periods.FESTIVALS)) {
    for (const photo of periods.FESTIVALS[id].photos) {
      assert.ok(fs.existsSync(path.join(__dirname, "..", "..", "frontend", photo)), photo);
    }
  }
});
