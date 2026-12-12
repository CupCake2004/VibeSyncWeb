"use strict";

/* Recapul de festival (backend/amintiri/recap.js): ce numără, ce scenă și ce oră alege, titlul. */
const assert = require("node:assert/strict");
const test = require("node:test");
const vsMoments = require("../amintiri/momente.js");
const vsRecap = require("../amintiri/recap.js");

const stages = { main: { name: "Beach, Please! Stage" }, orbit: { name: "Space Theatre" }, arena: { name: "NIBIRU Arena" } };
/* O postare la momentul automat al unei ore (ora României), făcută de `uid`. */
function post(uid, date, hour, extra = {}) {
  const moment = vsMoments.autoMoment(date, hour);
  return { id: `${moment.id}_${uid}`, authorId: uid, author: uid, stage: "main", momentId: moment.id, late: 0,
    createdAt: moment.startedAt, photo: `p-${date}-${hour}.jpg`, selfie: "", reactions: [], comments: [], ...extra };
}

test("counts moments, on-time share and the longest run of consecutive hours", () => {
  const posts = [
    post("me", "2026-07-09", 20), post("me", "2026-07-09", 21), post("me", "2026-07-09", 22, { late: 300 }),
    post("me", "2026-07-10", 18), post("other", "2026-07-09", 20),
    { ...post("me", "2026-07-09", 15), momentId: "", id: "gallery-1" },
  ];
  const recap = vsRecap.build({ posts, uid: "me", name: "Ana Pop", festival: "beach_please", stages });
  assert.equal(recap.total, 5);
  assert.equal(recap.moments, 4);
  assert.equal(recap.onTime, 3);
  assert.equal(recap.onTimePct, 75);
  assert.equal(recap.bestStreak, 3);
  assert.equal(recap.days, 2);
  assert.equal(recap.festivalName, "Beach, Please!");
  assert.equal(recap.year, "2026");
});

test("only the posts of the chosen festival count (Beach, Please! is 7–11 July)", () => {
  const posts = [post("me", "2026-07-09", 20), post("me", "2026-08-01", 20), post("me", "2026-12-04", 21)];
  assert.equal(vsRecap.build({ posts, uid: "me", festival: "beach_please", stages }).total, 1);
  assert.equal(vsRecap.build({ posts, uid: "me", festival: "nibiru", stages }).total, 2);
});

test("picks the favourite stage and hour, and the post others liked most (own reactions do not count)", () => {
  const posts = [
    post("me", "2026-07-09", 22, { stage: "orbit" }), post("me", "2026-07-10", 22, { stage: "orbit" }),
    post("me", "2026-07-10", 19, { stage: "main", reactions: [{ uid: "a", kind: "love" }, { uid: "b", kind: "wow" }],
      comments: [{ authorId: "a", text: "super" }] }),
    post("me", "2026-07-11", 23, { stage: "arena", reactions: [{ uid: "me", kind: "love" }] }),
  ];
  const recap = vsRecap.build({ posts, uid: "me", festival: "beach_please", stages });
  assert.deepEqual(recap.topStage, { id: "orbit", name: "Space Theatre", count: 2 });
  assert.equal(recap.stagesVisited, 3);
  assert.equal(recap.topHour, 22);
  assert.equal(vsRecap.hourText(recap.topHour), "22:00");
  assert.equal(recap.reactions, 2);
  assert.equal(recap.comments, 1);
  assert.equal(recap.topPost.id, posts[2].id);
});

test("the title follows the numbers, and an empty recap says so", () => {
  const punctual = [20, 21, 22].map(hour => post("me", "2026-07-09", hour));
  assert.equal(vsRecap.build({ posts: punctual, uid: "me", festival: "beach_please" }).title.id, "punctual");
  const night = [1, 2].map(hour => post("me", "2026-07-10", hour, { late: 900 }));
  assert.equal(vsRecap.build({ posts: night, uid: "me", festival: "beach_please" }).title.id, "night");
  const empty = vsRecap.build({ posts: [], uid: "me", festival: "nibiru" });
  assert.equal(empty.empty, true);
  assert.equal(empty.title.id, "soul");
  assert.equal(empty.topHour, null);
});

test("the best streak ignores organizer moments and repeated ids", () => {
  assert.equal(vsRecap.bestStreak(["auto-2026-07-09-23", "auto-2026-07-10-00", "auto-2026-07-10-01", "org-1", "auto-2026-07-10-01"]), 3);
  assert.equal(vsRecap.bestStreak([]), 0);
});
