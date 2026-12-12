"use strict";

/* Wrapped-ul de festival (backend/wrapped/wrapped.js): drumurile pe alei, zilele (cu noaptea lipită de seara dinainte),
   kilometrii, locul tău, gașca (împreună, pierdut, regăsit), titlul și exemplul. */
const assert = require("node:assert/strict");
const test = require("node:test");
const vsMoments = require("../amintiri/momente.js");
const vsWrapped = require("../wrapped/wrapped.js");

/* Locurile machetei Beach, Please! (ca în backend/harta/spots.js). */
const places = {
  main: { x: 23, y: 67, kind: "stage", name: "Beach, Please! Stage" }, orbit: { x: 63, y: 41, kind: "stage", name: "Space Theatre" },
  neon: { x: 72.5, y: 66, kind: "stage", name: "Hype Play" }, deck: { x: 78, y: 19, kind: "stage", name: "Essence Stage" },
  arena: { x: 54, y: 62, kind: "stage", name: "NIBIRU Arena" }, chevron: { x: 38, y: 38, kind: "stage", name: "Eclipse Music Spot" },
  food: { x: 56, y: 31, kind: "food", name: "Food Corner" }, fashion: { x: 70, y: 40, kind: "place", name: "Fashion Street" },
  fun: { x: 31, y: 15, kind: "place", name: "Parcul de distracții" }, beach: { x: 92, y: 46, kind: "place", name: "Plaja și faleza" },
  gate: { x: 88, y: 76, kind: "useful", name: "Intrarea Fast Lane" },
};
/* Ora României → milisecunde (ora < 6 = după miezul nopții, ziua următoare). */
const at = (date, hour, minute = 0) => vsMoments.hourStart(date, hour) + minute * 60e3;
const here = (s, date, hour, minute) => ({ s, t: at(date, hour, minute) });
function post(uid, stage, date, hour, minute = 0) {
  const t = at(date, hour, minute);
  return { id: `${uid}-${date}-${hour}-${minute}`, authorId: uid, stage, momentId: vsMoments.idFor(vsMoments.slot(t)), late: 0,
    createdAt: new Date(t).toISOString(), photo: `p-${hour}.jpg`, selfie: "", reactions: [], comments: [] };
}

test("every place reaches every other place along the paths, never through a building wall", () => {
  for (const from of Object.keys(places)) for (const to of Object.keys(places)) {
    if (from === to) continue;
    const walk = vsWrapped.walk("beach_please", places, from, to);
    assert.ok(walk && walk.meters > 0, `${from} → ${to}`);
    assert.deepEqual(walk.points[0], [places[from].x, places[from].y]);
    assert.deepEqual(walk.points[walk.points.length - 1], [places[to].x, places[to].y]);
  }
  const far = vsWrapped.walk("beach_please", places, "main", "deck");
  assert.ok(far.points.length > 8, "the long walk bends at the crossings");
  assert.ok(far.meters > 500 && far.meters < 900, `${far.meters} m`);
});

test("builds days from 'I'm here' and Moment photos; 01:30 belongs to the evening before", () => {
  const posts = [post("me", "orbit", "2026-07-08", 20, 30), post("me", "main", "2026-07-09", 0, 40), post("other", "deck", "2026-07-08", 21)];
  const log = { here: [here("gate", "2026-07-08", 18), here("food", "2026-07-08", 19), here("gate", "2026-07-09", 1, 30)] };
  const w = vsWrapped.build({ festival: "beach_please", uid: "me", name: "Ana Pop", posts, log, places });
  assert.equal(w.empty, false);
  assert.equal(w.days.length, 1);
  assert.equal(w.days[0].date, "2026-07-08");
  assert.deepEqual(w.days[0].stops.map(stop => stop.spot), ["gate", "food", "orbit", "main", "gate"]);
  assert.equal(w.days[0].stops[2].posts.length, 1);
  assert.equal(w.stats.photos, 2);
  assert.equal(w.stats.spots, 4);
  assert.equal(w.stats.stages, 2);
  assert.ok(w.stats.km > 1 && w.stats.km < 4, `${w.stats.km} km`);
  assert.equal(w.squad, null);
});

test("a photo without a stage stays where you were; other festivals and other people are left out", () => {
  const posts = [{ ...post("me", "other", "2026-07-08", 21), stage: "other" }, post("me", "main", "2026-08-20", 21)];
  const log = { here: [here("neon", "2026-07-08", 20), here("beach", "2026-07-08", 22)] };
  const w = vsWrapped.build({ festival: "beach_please", uid: "me", posts, log, places });
  assert.deepEqual(w.days[0].stops.map(stop => stop.spot), ["neon", "beach"]);
  assert.equal(w.days[0].stops[0].posts.length, 1);
  assert.equal(w.stats.photos, 1, "the August photo is from NIBIRU");
});

test("the place you stayed longest is yours; one stop is not a Wrapped yet", () => {
  const log = { here: [here("gate", "2026-07-08", 18), here("main", "2026-07-08", 18, 30), here("food", "2026-07-08", 22, 30)] };
  const w = vsWrapped.build({ festival: "beach_please", uid: "me", log, places });
  assert.equal(w.stats.topSpot.id, "main");
  assert.equal(w.stats.topSpot.name, "Beach, Please! Stage");
  assert.ok(w.stats.topSpot.share > 50);
  assert.equal(w.title.id, "loyal");
  assert.equal(vsWrapped.build({ festival: "beach_please", uid: "me", log: { here: [here("gate", "2026-07-08", 18)] }, places }).empty, true);
});

test("the squad: time together, where you lost each other and where you found each other again", () => {
  const mine = [["gate", 18], ["neon", 19], ["main", 21], ["gate", 23]];
  const log = { here: mine.map(([s, h]) => here(s, "2026-07-09", h)) };
  /* Vlad e cu tine, dar la 19:40 pleacă la Essence Stage și vă regăsiți la 21:00 la scena mare. */
  const vlad = { uid: "vlad", name: "Vlad", trail: [here("gate", "2026-07-09", 18, 2), here("neon", "2026-07-09", 19, 2),
    here("deck", "2026-07-09", 19, 40), here("main", "2026-07-09", 21), here("gate", "2026-07-09", 23, 1)] };
  const w = vsWrapped.build({ festival: "beach_please", uid: "me", log, friends: [vlad], places });
  assert.ok(w.squad.together > 50 && w.squad.together < 90, `${w.squad.together}%`);
  const { highlight } = w.squad;
  assert.equal(highlight.uid, "vlad");
  assert.equal(highlight.lost.spot, "neon");
  assert.equal(highlight.found.spot, "main");
  assert.equal(vsMoments.time(highlight.found.t), "21:00");
  assert.equal(w.squad.day, "2026-07-09");
});

test("'I'm lost' from the squad wins, and the reunion comes only after you were really apart", () => {
  const log = { here: [here("gate", "2026-07-09", 18), here("neon", "2026-07-09", 19), here("main", "2026-07-09", 21)],
    events: [{ k: "lost", id: "p1", uid: "vlad", name: "Vlad", s: "deck", t: at("2026-07-09", 19, 50) }] };
  const vlad = { uid: "vlad", name: "Vlad", trail: [here("gate", "2026-07-09", 18), here("neon", "2026-07-09", 19),
    here("deck", "2026-07-09", 19, 45), here("main", "2026-07-09", 21, 10)] };
  const w = vsWrapped.build({ festival: "beach_please", uid: "me", log, friends: [vlad], places });
  assert.equal(w.squad.highlight.ping, true);
  assert.equal(w.squad.highlight.lost.spot, "deck");
  assert.equal(vsMoments.time(w.squad.highlight.lost.t), "19:50");
  assert.equal(w.squad.highlight.found.spot, "main");
  assert.ok(w.squad.highlight.found.t >= at("2026-07-09", 21, 10));
});

test("the example: five evenings at Beach, Please!, three friends, Vlad lost on Thursday", () => {
  const w = vsWrapped.demo({ festival: "beach_please", uid: "me", name: "Alex Pop", places });
  assert.equal(w.demo, true);
  assert.equal(w.empty, false);
  assert.equal(w.days.length, 5);
  assert.deepEqual(w.days.map(day => day.date.slice(5)), ["07-07", "07-08", "07-09", "07-10", "07-11"]);
  assert.equal(w.squad.friends.length, 3);
  assert.equal(w.squad.highlight.name, "Vlad");
  assert.equal(vsMoments.time(w.squad.highlight.lost.t), "22:40");
  assert.equal(vsMoments.time(w.squad.highlight.found.t), "23:30");
  assert.equal(w.squad.highlight.found.spot, "main");
  assert.ok(w.days.every(day => day.stops.flatMap(stop => stop.posts).every(item => item.photo.startsWith("assets/macheta-bp/img/"))));
  const again = vsWrapped.demo({ festival: "beach_please", uid: "me", name: "Alex Pop", places });
  assert.equal(again.stats.km, w.stats.km, "the example is always the same");
  const nibiru = vsWrapped.demo({ festival: "nibiru", uid: "me", places });
  assert.equal(nibiru.days.length, 3);
  assert.equal(nibiru.festivalName, "NIBIRU");
});

test("every place has its picture from the model for the top places card; an unknown place has none", () => {
  assert.equal(vsWrapped.placePhoto("beach_please", "main"), "assets/macheta-bp/img/main_stage-front.webp");
  assert.equal(vsWrapped.placePhoto("nibiru", "chevron"), "assets/macheta/img/beer_garden-front.webp");
  assert.equal(vsWrapped.placePhoto("beach_please", "nowhere"), "");
  assert.equal(vsWrapped.placePhoto("untold", "main"), "");
  const fs = require("node:fs"), path = require("node:path");
  for (const id of Object.keys(places)) {
    const file = vsWrapped.placePhoto("beach_please", id);
    if (file) assert.ok(fs.existsSync(path.join(__dirname, "../../frontend", file)), file);
  }
});
