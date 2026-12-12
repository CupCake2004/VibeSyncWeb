"use strict";

/* Impactul VibeSync în cifre: totalul, momentele, scenele și raportul pentru artist (backend/impact/impact-calcul.js). */
const assert = require("node:assert/strict");
const test = require("node:test");
const impact = require("../impact/impact-calcul.js");

const post = (id, fields = {}) => ({ id, authorId: "u1", stage: "main", day: "d4", momentId: "", late: 0,
  createdAt: "2026-12-04T19:00:00.000Z", reactions: [], comments: [], likes: [], ...fields });

const posts = [
  post("a", { authorId: "u1", momentId: "auto-1", reactions: [{ uid: "u2" }, { uid: "u3" }], likes: ["u4"], createdAt: "2026-12-04T19:01:00.000Z" }),
  post("b", { authorId: "u2", momentId: "auto-1", late: 95, comments: [{ authorId: "u1" }], createdAt: "2026-12-04T19:04:00.000Z" }),
  post("c", { authorId: "u3", momentId: "auto-2", stage: "orbit", createdAt: "2026-12-04T20:30:00.000Z" }),
  post("d", { authorId: "u1", stage: "other", createdAt: "2026-12-04T21:00:00.000Z" }),
];

test("the summary counts posts, people, moments, on-time posts and every kind of interaction", () => {
  const total = impact.summary(posts);
  assert.equal(total.posts, 4);
  assert.equal(total.people, 3);
  assert.equal(total.engaged, 4, "u4 doar a dat like, dar e tot un om implicat");
  assert.equal(total.atMoment, 3);
  assert.equal(total.moments, 2);
  assert.equal(total.onTime, 67, "2 din 3 poze de la momente au venit în cele 2 minute");
  assert.deepEqual([total.reactions, total.comments, total.likes, total.interactions], [2, 1, 1, 4]);
  assert.equal(total.perPost, 1);
});

test("an empty festival gives zeros, not NaN", () => {
  const total = impact.summary([]);
  assert.deepEqual([total.posts, total.engaged, total.onTime, total.perPost, total.interactions], [0, 0, 0, 0, 0]);
  assert.deepEqual(impact.byMoment([]), []);
  assert.ok(impact.byStage([], ["main"]).every(row => row.posts === 0 && row.share === 0));
});

test("moments are grouped, newest first, with their own on-time share", () => {
  const rows = impact.byMoment(posts);
  assert.deepEqual(rows.map(row => row.id), ["auto-2", "auto-1"]);
  assert.deepEqual(rows[1], { id: "auto-1", at: "2026-12-04T19:01:00.000Z", posts: 2, people: 2, onTime: 50, interactions: 4 });
});

test("every stage is listed, places that are not stages come last, and the shares add up", () => {
  const rows = impact.byStage(posts, ["main", "orbit", "neon"]);
  assert.deepEqual(rows.map(row => row.stage), ["main", "orbit", "neon", "other"]);
  assert.deepEqual(rows.map(row => row.posts), [2, 1, 0, 1]);
  assert.equal(rows.find(row => row.stage === "neon").share, 0);
  assert.equal(rows.reduce((sum, row) => sum + row.share, 0), 100);
});

test("the artist report takes the posts of the artist's stage and festival day, best first", () => {
  const show = { id: "luna", name: "Smiley", stage: "main", start: "20:00", end: "20:45", genre: "Pop", saves: 1248 };
  const extra = post("e", { authorId: "u5", day: "d3" });
  const report = impact.artistReport(show, [...posts, extra], { crowd: 82, day: "d4" });
  assert.equal(report.posts, 2, "poza din altă zi nu intră");
  assert.equal(report.people, 2);
  assert.equal(report.interactions, 4);
  assert.equal(report.saves, 1248);
  assert.equal(report.crowd, 82);
  assert.deepEqual(report.top.map(item => item.id), ["a", "b"]);
});

test("the report text is ready to send, in Romanian, with every number in it", () => {
  const show = { id: "luna", name: "Smiley", stage: "main", start: "20:00", end: "20:45", genre: "Pop", saves: 1248 };
  const text = impact.reportText(impact.artistReport(show, posts, { crowd: 82, day: "d4" }),
    { stageName: "Beach, Please! Stage", festival: "Beach, Please!", dayLabel: "Day 4" });
  assert.match(text, /^Smiley · Beach, Please!\nBeach, Please! Stage · Day 4, 20:00–20:45 · Pop/);
  assert.match(text, /1\.248 oameni și-au salvat concertul/);
  assert.match(text, /82% ocupare maximă/);
  assert.match(text, /2 poze din public .* de la 2 oameni/);
  assert.match(text, /4 interacțiuni/);
});
