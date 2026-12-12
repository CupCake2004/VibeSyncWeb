"use strict";

/* Moderarea pozelor pe server (functions/src/moderare.js), cu un Sightengine fals, și ora reală din aplicația de telefon. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { makeContext } = require("./firestore-fals.cjs");
const moderare = require("../functions/src/moderare");
const amintiri = require("../functions/src/amintiri");

const org = { uid: "org", token: { email: "org@test.ro" } };
const clean = { status: "success", offensive: { nazi: .01, middle_finger: .02 }, nudity: { sexual_activity: .01 }, gore: { prob: .01 } };
const hate = { ...clean, offensive: { nazi: .97 } };
const reply = (body, status = 200) => ({ status, json: async () => body });
const noWait = async () => {};
/* Poza vine din Storage (cererea fără corp; conținutul ei e chiar adresa), apoi pleacă la Sightengine ca fișier. */
const service = answer => async (url, options) => options?.body ? answer(await options.body.get("media").text(), options.body)
  : { status: 200, blob: async () => new Blob([url]) };
async function ready(keys = true) {
  const t = makeContext();
  await t.ctx.db.doc("users/org").set({ role: "organizer" });
  if (keys) await t.ctx.db.doc("config/moderation").set({ sightengineUser: "u", sightengineSecret: "s" });
  return t;
}

test("a hate symbol removes the post, leaves a trace and tells the author; a clean post stays", async () => {
  const t = await ready();
  await t.ctx.db.doc("memories/bun").set({ authorId: "u1", author: "Ana", photo: "https://x/bun.jpg", selfie: "" });
  await t.ctx.db.doc("memories/rau").set({ authorId: "u2", author: "Dan", photo: "https://x/ok.jpg", selfie: "https://x/rau.jpg" });
  const request = service(photo => reply(photo.includes("rau") ? hate : clean));
  assert.equal((await moderare.moderatePost(t.ctx, "bun", t.data("memories/bun"), request, noWait)).blocked, false);
  assert.equal((await moderare.moderatePost(t.ctx, "rau", t.data("memories/rau"), request, noWait)).blocked, true);
  assert.ok(t.data("memories/bun"));
  assert.equal(t.data("memories/rau"), undefined);
  assert.equal(t.sent.users.at(-1).uid, "u2");
});

test("the rate limit is waited out, so the second photo of a post is still checked", async () => {
  const t = await ready();
  let calls = 0, waits = 0;
  const request = service(() => ++calls < 3 ? reply({ status: "failure", error: { message: "rate" } }, 429) : reply(hate));
  assert.equal((await moderare.check(t.ctx, "https://x/a.jpg", request, async () => { waits++; })).blocked, true);
  assert.equal(waits, 2);
});

test("the organizer's check reports the real state and works through the posts that were never checked", async () => {
  const off = await ready(false);
  const none = await moderare.checkModeration(off.ctx, org, {}, service(() => reply(clean)), noWait);
  assert.deepEqual([none.on, none.reason, off.data("status/moderation").on], [false, "keys", false]);

  const wrong = await ready();
  const bad = await moderare.checkModeration(wrong.ctx, org, {}, service(() => reply({ status: "failure", error: { message: "Incorrect API user or API secret" } }, 401)), noWait);
  assert.deepEqual([bad.on, wrong.data("status/moderation").on], [false, false]);
  assert.match(bad.reason, /^Incorrect API user or API secret\. La sightengineUser e un text cu litere/);
  /* mesajul ajută, dar nu arată cheile */
  await wrong.ctx.db.doc("config/moderation").set({ sightengineUser: "eu@exemplu.ro", sightengineSecret: "abcSECRETxyz" });
  const mail = await moderare.checkModeration(wrong.ctx, org, {}, service(() => reply({ status: "failure", error: { message: "Incorrect API user or API secret" } }, 401)), noWait);
  assert.match(mail.reason, /adresă de e-mail/);
  assert.ok(!mail.reason.includes("abcSECRETxyz") && !mail.reason.includes("eu@exemplu.ro"));
  /* puse invers și cu spații: se folosesc corect */
  await wrong.ctx.db.doc("config/moderation").set({ sightengineUser: " abcSECRETxyz\n", sightengineSecret: " 123456 " });
  let used = null;
  await moderare.check(wrong.ctx, "https://x/a.jpg", service((photo, body) => { used = [body.get("api_user"), body.get("api_secret")]; return reply(clean); }), noWait);
  assert.deepEqual(used, ["123456", "abcSECRETxyz"]);

  const t = await ready();
  await assert.rejects(moderare.checkModeration(t.ctx, { uid: "u1", token: {} }, {}), error => error.code === "permission-denied");
  await t.ctx.db.doc("memories/a").set({ authorId: "u1", photo: "https://x/a.jpg", createdAt: new Date(1) });
  await t.ctx.db.doc("memories/b").set({ authorId: "u2", photo: "https://x/rau.jpg", createdAt: new Date(2) });
  const request = service(photo => reply(photo.includes("rau") ? hate : clean));
  const first = await moderare.checkModeration(t.ctx, org, {}, request, noWait);
  assert.deepEqual([first.on, first.checked, first.removed, first.left, first.blocked.length], [true, 2, 1, 0, 1]);
  assert.equal((await moderare.checkModeration(t.ctx, org, {}, request, noWait)).checked, 0);
  assert.equal(t.data("status/moderation").on, true);
});

test("a passing error is tried again, and one photo that keeps failing does not stop the others", async () => {
  const t = await ready();
  let first = true;
  const once = service(() => { if (first) { first = false; return reply({ status: "failure", error: { message: "Could not download media. Timeout was reached." } }); } return reply(clean); });
  assert.equal((await moderare.check(t.ctx, "https://x/a.jpg", once, noWait)).blocked, false);
  for (const [id, at] of [["a", 3], ["stricata", 2], ["c", 1]]) await t.ctx.db.doc("memories/" + id).set({ authorId: "u1", photo: `https://x/${id}.jpg`, createdAt: new Date(at) });
  const request = service(photo => photo.includes("stricata") ? reply({ status: "failure", error: { message: "Timeout was reached" } }) : reply(clean));
  const result = await moderare.checkModeration(t.ctx, org, {}, request, noWait);
  assert.deepEqual([result.checked, result.left], [2, 1]);
});

test("posts that missed the check are picked up by themselves, without the button", async () => {
  const t = await ready();
  const ago = hours => t.ctx.ts(t.ctx.now() - hours * 3600000);
  await t.ctx.db.doc("memories/noua").set({ authorId: "u1", photo: "https://x/rau.jpg", createdAt: ago(1) });
  await t.ctx.db.doc("memories/veche").set({ authorId: "u1", photo: "https://x/rau.jpg", createdAt: ago(30) });
  const request = service(photo => reply(photo.includes("rau") ? hate : clean));
  assert.deepEqual(await moderare.tickModeration(t.ctx, request, noWait), { checked: 1, removed: 1, left: 0 });
  assert.equal(t.data("memories/noua"), undefined);
  assert.ok(t.data("memories/veche"));
  assert.equal(await moderare.tickModeration((await ready(false)).ctx, request, noWait), null);
});

test("a photo of a moment already written by the server counts for the moment", async () => {
  const t = await ready(false);
  const startedAt = t.ctx.ts(t.ctx.now() - 60000), deadline = t.ctx.ts(t.ctx.now() + 60000);
  await t.ctx.db.doc("moments/auto-2026-12-04-21").set({ startedAt, deadline, source: "auto", posts: 1 });
  const post = { authorId: "u1", momentId: "auto-2026-12-04-21", late: 0, createdAt: new Date(t.ctx.now()) };
  await t.ctx.db.doc("memories/p").set(post);
  await amintiri.onMemoryCreated(t.ctx, "p", post);
  const moment = t.data("moments/auto-2026-12-04-21");
  assert.equal(moment.posts, 2);
  assert.ok(Number.isFinite(new Date(moment.startedAt).getTime()));
});

test("in the phone app the program follows the real Romanian time; elsewhere it stays at 19:45", () => {
  const source = fs.readFileSync(path.join(__dirname, "../comun/festival.js"), "utf8") + "\n;globalThis.model = festivalModel;";
  let now = Date.parse("2026-12-13T17:30:00Z"), tick = null;   /* 19:30 în România */
  class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [now])); } }
  const events = [];
  const sandbox = { Date: FakeDate, Intl, CustomEvent: class { constructor(name, init) { this.name = name; this.detail = init.detail; } },
    setInterval: work => { tick = work; }, document: { addEventListener() {} }, localStorage: { getItem: () => null } };
  sandbox.window = { VIBESYNC_REAL_TIME: true, dispatchEvent: event => events.push(event.detail) };
  vm.runInNewContext(source, sandbox);
  const status = id => sandbox.model.showsWith({}).find(show => show.id === id).status;
  assert.deepEqual([sandbox.model.clock, status("nova"), status("luna")], ["19:30", "live", "upcoming"]);
  now += 35 * 60000; tick(); tick();
  assert.deepEqual([sandbox.model.clock, status("nova"), status("luna"), events], ["20:05", "finished", "live", ["20:05"]]);
  assert.equal(require("../comun/festival.js").clock, "19:45");
});
