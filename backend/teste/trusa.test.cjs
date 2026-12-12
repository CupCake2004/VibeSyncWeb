"use strict";

/* Trusa de festival: calculele din backend/trusa/nucleu.js. */
const test = require("node:test"), assert = require("node:assert/strict");
const K = require("../trusa/nucleu.js");
const SEA = { lat: 43.9478, lon: 28.6336 };
const move = (p, north, east) => ({ lat: p.lat + north / 110540, lon: p.lon + east / (111320 * Math.cos(p.lat * Math.PI / 180)) });

test("kit: distance and bearing on a festival scale", () => {
  const p = move(SEA, 0, 100);
  assert.ok(Math.abs(K.distance(SEA, p) - 100) < 1);
  assert.ok(Math.abs(K.bearing(SEA, p) - 90) < 1);
  assert.equal(K.turn(350, 10), 20);
  assert.equal(K.turn(10, 350), -20);
});

test("kit: the saved place leans on the precise measurements", () => {
  const fix = K.averageFix([{ ...SEA, accuracy: 5 }, { ...move(SEA, 60, 0), accuracy: 60 }, { lat: NaN, lon: 1, accuracy: 1 }]);
  assert.equal(fix.samples, 2);
  assert.ok(K.distance(SEA, fix) < 2);
  assert.equal(K.averageFix([]), null);
});

test("kit: a phone is found from the distances to its neighbours", () => {
  const target = move(SEA, 12, -8);
  const peers = [[0, 0], [30, 0], [0, 30], [-20, -25]].map(([n, e]) => { const p = move(SEA, n, e); return { ...p, accuracy: 4, distance: K.distance(p, target) }; });
  assert.ok(K.distance(K.trilaterate(peers), target) < 1.5);
  const one = K.trilaterate(peers.slice(0, 1));
  assert.ok(one.accuracy >= 10 && K.distance(one, SEA) < 1);
  assert.equal(K.trilaterate([]), null);
});

test("kit: the extended Kalman filter tightens noisy ranges and ignores reflections", () => {
  const random = (s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(11), noise = s => s * (random() + random() + random() - 1.5) * 1.6;
  const target = move(SEA, 9, 14), anchors = [[0, 0], [25, 5], [5, 30], [-12, 10], [20, 28]].map(([n, e]) => ({ ...move(SEA, n, e), accuracy: 2 }));
  const rounds = Array.from({ length: 12 }, () => anchors.map(p => ({ ...p, distance: Math.max(.5, K.distance(p, target) + noise(2)) })));
  const found = K.locate(rounds);
  assert.ok(K.distance(found, target) < 1.5, "error " + K.distance(found, target));
  const filter = K.tracker(SEA); filter.fix(SEA, 2);
  assert.equal(filter.range(move(SEA, 10, 0), 60, 2), false);
  assert.equal(filter.place.rejected, 1);
  assert.equal(K.locate([]), null);
});

test("kit: steps carry the position between two GPS fixes", () => {
  const steps = K.stepDetector(), filter = K.tracker(SEA); filter.fix(SEA, 3);
  let count = 0;
  for (let t = 0; t < 10000; t += 20) { const length = steps(9.81 + 3 * Math.sin(t / 500 * 2 * Math.PI), t); if (length) { count++; filter.step(length, 90); } }
  assert.ok(count >= 18 && count <= 21, "steps " + count);
  const walked = K.distance(SEA, filter.place);
  assert.ok(walked > 9 && walked < 16, "walked " + walked);
  assert.ok(Math.abs(K.bearing(SEA, filter.place) - 90) < 5);
});

test("kit: Crowd Vibe Score follows the formula and skips what is not measured", () => {
  assert.equal(K.vibeScore({ density: 4.5, motion: 11, db: 105 }), 100);
  assert.equal(K.vibeScore({ density: 0, motion: 0, db: 60 }), 0);
  assert.equal(K.vibeScore({ density: 2.25, motion: 5.5, db: 82.5 }), 50);
  assert.equal(K.vibeScore({ density: 4.5 }), 100);
  assert.equal(K.vibeScore({}), 0);
  const at = 1e9, r = (stage, value, ago = 0) => ({ stage, value, at: at - ago });
  assert.deepEqual(K.crowdPeaks([r("main", 90), r("main", 80), r("main", 76), r("deck", 99), r("deck", 99, 2e5)], at), [{ stage: "main", people: 3 }]);
});

test("kit: density thresholds are 2 and 4.5 people per square meter; medics avoid the red zone", () => {
  assert.deepEqual([1.9, 2, 4.4, 4.5].map(K.densityRisk), ["mic", "mediu", "mediu", "mare"]);
  const spots = require("../harta/spots.js").festivals.beach_please.spots, incident = spots.orbit;
  const usual = K.medicRoute(spots, incident), middle = usual.path[Math.floor(usual.path.length / 2)];
  const busy = K.medicRoute(spots, incident, [{ x: spots[middle].x, y: spots[middle].y, risk: "mare" }]);
  assert.equal(usual.to, "orbit");
  assert.ok(!busy.path.slice(1, -1).includes(middle) || usual.path.length < 3, usual.path + " / " + busy.path);
});

test("kit: a fall needs free fall, impact and stillness; jumping does not trigger it", () => {
  const run = samples => { const fall = K.fallDetector(); return samples.some(([a, t]) => fall(a, t)); };
  const still = (from, to) => Array.from({ length: (to - from) / 50 }, (_, i) => [9.8, from + i * 50]);
  const drop = [...still(0, 1000), ...Array.from({ length: 8 }, (_, i) => [1, 1000 + i * 50]), [32, 1420]];
  assert.equal(run([...drop, ...still(1500, 12000)]), true);
  const jumping = [...drop, ...Array.from({ length: 200 }, (_, i) => [i % 2 ? 17 : 4, 1500 + i * 50])];
  assert.equal(run(jumping), false);
  assert.equal(run(still(0, 20000)), false);
});

test("kit: a jump after a calm stretch is one peak moment", () => {
  const meter = K.hypeMeter();
  let peaks = 0, energy = 0;
  for (let t = 0; t < 40000; t += 50) { const r = meter(t < 20000 ? 1 : 10, t); energy = r.energy; peaks += r.peak; }
  assert.equal(peaks, 1);
  assert.ok(energy > 80);
});

test("kit: heat brings the water break sooner", () => {
  assert.equal(K.fatigue({ activeMinutes: 5, sinceWater: 10, heat: 22 }).level, "bine");
  assert.ok(K.fatigue({ activeMinutes: 20, sinceWater: 60, heat: 34 }).score > K.fatigue({ activeMinutes: 20, sinceWater: 60, heat: 20 }).score);
  assert.equal(K.fatigue({ activeMinutes: 45, sinceWater: 90, heat: 30 }).level, "acum");
});

test("kit: the light show never flashes faster than 2 Hz and is the same on every phone", () => {
  for (const kind of Object.keys(K.SHOW)) {
    const colors = Array.from({ length: 1000 }, (_, i) => K.showFrame(1e12 + i * 10, kind).color);
    const changes = colors.filter((c, i) => i && c !== colors[i - 1]).length;
    assert.ok(changes <= 20, kind + " " + changes);
    assert.deepEqual(K.showFrame(1e12, kind, 2), K.showFrame(1e12, kind, 2));
  }
});

test("kit: two videos of the same moment line up by their sound", () => {
  const rate = 8000, random = (s => () => (s = (s * 16807) % 2147483647) / 2147483647 - .5)(7);
  const song = new Float32Array(rate * 20);
  let level = 0;
  for (let i = 0; i < song.length; i++) { if (i % 1700 === 0) level = random() + .5; song[i] = random() * level; }
  const a = song.slice(0, rate * 12), b = song.slice(rate * 3.5, rate * 18).map(v => v * .6 + random() * .05);
  const { lag, score } = K.align(K.onsetEnvelope(a, rate), K.onsetEnvelope(b, rate), 1000);
  assert.ok(Math.abs(lag - 350) <= 1, "lag " + lag);
  assert.ok(score > .5, "score " + score);
});

test("kit: the cleanest audio is the one that is not clipped", () => {
  const good = Float32Array.from({ length: 4000 }, (_, i) => Math.sin(i / 5) * .5), bad = good.map(v => Math.max(-1, Math.min(1, v * 6)));
  assert.equal(K.cleanest([bad, good]), 1);
});

test("kit: the shared bill merges in any order and settles to zero", () => {
  const e = (id, payer, amount, list, at) => ({ id: id.repeat(16), at, payer, amount, for: list, what: "bere" });
  const one = e("a", "Ana", 10000, ["Ana", "Dan", "Ema"], 1), two = e("b", "Dan", 3000, ["Ana", "Dan"], 2), three = e("c", "Ema", 100, ["Dan"], 3);
  const left = K.mergeBill([one, two], [three, one]), right = K.mergeBill([three], [two], [one]);
  assert.deepEqual(left, right);
  assert.equal([...K.balances(left).values()].reduce((a, b) => a + b, 0), 0);
  const after = new Map(K.balances(left));
  for (const t of K.settle(left)) { after.set(t.from, after.get(t.from) + t.amount); after.set(t.to, after.get(t.to) - t.amount); }
  assert.ok([...after.values()].every(v => v === 0));
  assert.equal(K.mergeBill([{ ...one, amount: -5 }, { ...one, amount: 1.5 }]).length, 0);
});

test("kit: only the author can delete an expense", () => {
  const one = { id: "a".repeat(16), at: 1, payer: "Ana", amount: 100, for: ["Dan"], what: "", pub: "X" };
  assert.equal(K.activeBill([one, { id: "b".repeat(16), at: 2, del: one.id, pub: "Y" }]).length, 1);
  assert.equal(K.activeBill([one, { id: "b".repeat(16), at: 2, del: one.id, pub: "X" }]).length, 0);
});

test("kit: a long text survives the multi-frame QR in any order, and each frame fits a QR code", () => {
  const text = "Salut, gașcă! 🎉 ".repeat(40), add = K.collector(), list = K.frames(text).reverse();
  let last;
  for (const frame of list) { assert.ok(Buffer.byteLength(frame) <= 213, "frame " + Buffer.byteLength(frame)); last = add(frame); }
  assert.equal(last.text, text);
  assert.equal(add("https://example.com"), null);
});

test("kit: a message in the sand opens only where it was buried", async () => {
  const code = await K.buryMessage("Ne vedem la răsărit", SEA, { from: "Ana", hint: "lângă scenă" });
  assert.equal(K.readCapsule(code).from, "Ana");
  assert.equal((await K.digMessage(code, move(SEA, 8, 8))).text, "Ne vedem la răsărit");
  assert.equal((await K.digMessage(code, move(SEA, 300, 0))).reason, "departe");
  const later = await K.buryMessage("x", SEA, { after: Date.now() + 1e6 });
  assert.equal((await K.digMessage(later, SEA)).reason, "devreme");
  assert.equal((await K.digMessage("gunoi", SEA)).reason, "stricat");
  const box = await K.sealAt("data:image/jpeg;base64,AAAA", SEA);
  assert.equal(await K.unsealAt(box, move(SEA, 5, 5)), "data:image/jpeg;base64,AAAA");
  assert.equal(await K.unsealAt(box, move(SEA, 500, 0)), null);
});

test("kit: squad messages are readable only with the squad code", async () => {
  const box = await K.seal("K7M2QX", { t: "la bar" });
  assert.deepEqual(await K.unseal("K7M2QX", box), { t: "la bar" });
  assert.equal(await K.unseal("AAAAAA", box), null);
});

test("kit: setlist, twin score, squad unlock and stage energy", () => {
  const shows = [{ id: "b", start: "21:00" }, { id: "a", start: "19:00" }];
  const list = K.setlist([{ show: "b", t: 2, energy: 40 }, { show: "a", t: 1, energy: 20, peak: true }, { show: "b", t: 3, energy: 80 }, { show: "?", t: 1 }], shows);
  assert.deepEqual(list.map(r => [r.id, r.energy, r.peaks]), [["a", 20, 1], ["b", 80, 0]]);
  assert.equal(K.twinScore({ shows: ["a", "b"], energy: 60 }, { shows: ["a", "b"], energy: 60 }).score, 100);
  assert.equal(K.twinScore({ shows: ["a"] }, { shows: ["b"] }).score, 0);
  assert.ok(K.twinScore({ shows: ["a"] }, { shows: ["b"] }, () => "Trap").score > 0);   /* alt concert, același gen */
  const at = 1e9, m = (name, spot, ago) => ({ name, spot, at: at - ago, sharing: true });
  assert.equal(K.squadUnlock([m("A", "main", 0), m("B", "main", 1000), m("C", "main", 3600e3)], "main", at).open, false);
  assert.equal(K.squadUnlock([m("A", "main", 0), m("B", "main", 1000), m("C", "main", 60e3)], "main", at).open, true);
  const rows = K.stageEnergy([{ stage: "main", value: 90, at }, { stage: "main", value: 70, at }, { stage: "deck", value: 99, at: at - 3600e3 }], ["main", "deck"], at, { deck: 30 });
  assert.deepEqual(rows.map(r => [r.stage, r.energy, r.live]), [["main", 80, true], ["deck", 30, false]]);
});

test("kit: an incident moves people away from it and sends the medics to it", () => {
  for (const [festival, { spots }] of Object.entries(require("../harta/spots.js").festivals)) {
    const people = { main: 9000, arena: 4000, orbit: 2500, deck: 2000, neon: 2000, chevron: 800 };
    const calm = K.evacuate(spots, people, null);
    assert.equal(calm.trapped, 0);
    const chaos = K.evacuate(spots, people, { x: spots.neon.x, y: spots.neon.y });
    assert.notDeepEqual(chaos.routes.map(r => r.path), calm.routes.map(r => r.path), festival);
    assert.ok(chaos.routes.filter(r => r.path && r.from !== "neon").every(r => !r.path.includes("neon")), festival);
    assert.ok(chaos.medic.path.at(-1) === "neon" && chaos.medic.minutes >= 1);
    const atGate = K.evacuate(spots, people, { x: spots.gate.x, y: spots.gate.y });
    assert.ok(atGate.routes.every(r => r.trapped || r.to === "fun"), festival);
  }
});

test("kit: crowd follows the show and the hex grid counts everyone", () => {
  const spots = { a: { x: 20, y: 50, kind: "stage" }, b: { x: 80, y: 50, kind: "stage" } }, mins = t => { const [h, m] = t.split(":"); return h * 60 + +m; };
  const pull = K.pullAt("20:00", [{ stage: "a", start: "19:30", end: "20:30", saves: 1600 }], spots, mins);
  const points = K.crowd(1000, pull, spots);
  assert.ok(points.filter(p => p.x < 50).length > 850);
  assert.equal(K.hexGrid(points).reduce((s, c) => s + c.n, 0), 1000);
  assert.equal(K.littleWait(30, 6), 5);
  assert.equal(K.littleWait(30, 0), null);
});
