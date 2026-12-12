"use strict";

/* Regulile Trusei de festival, doar pe emulatorul local, niciodată pe proiectul real:
   firebase emulators:exec --only firestore --project demo-vibesync "node backend/teste/trusa-rules-emulator.cjs" */
const assert = require("node:assert/strict");
const host = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080", project = "demo-vibesync";
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) throw new Error("Local emulator required.");
const root = `projects/${project}/databases/(default)/documents`, base = `http://${host}/v1/${root}`;

/* Emulatorul acceptă tokenuri nesemnate: {sub, role}. */
const part = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = (uid, role = "participant") => `${part({ alg: "none", typ: "JWT" })}.${part({ iss: `https://securetoken.google.com/${project}`, aud: project, sub: uid, user_id: uid, role, iat: 1, exp: 4102444800, firebase: { sign_in_provider: "password" } })}.`;
const ANA = token("ana"), DAN = token("dan"), EMA = token("ema"), ORG = token("org", "organizer");
const value = v => v === null ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(value) } }
  : typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === "number" ? { doubleValue: v } : { mapValue: { fields: fields(v) } };
const fields = object => Object.fromEntries(Object.entries(object).map(([k, v]) => [k, value(v)]));
const headers = who => ({ "Content-Type": "application/json", ...(who ? { Authorization: "Bearer " + who } : {}) });
async function write(who, path, data, { stamp = [], mask, exists } = {}) {
  const item = { update: { name: `${root}/${path}`, fields: fields(data) }, updateTransforms: stamp.map(fieldPath => ({ fieldPath, setToServerValue: "REQUEST_TIME" })) };
  if (mask) item.updateMask = { fieldPaths: mask };
  if (exists !== undefined) item.currentDocument = { exists };
  return (await fetch(base + ":commit", { method: "POST", headers: headers(who), body: JSON.stringify({ writes: [item] }) })).status;
}
const read = async (who, path) => (await fetch(`${base}/${path}`, { headers: headers(who) })).status;
const ok = async (promise, label) => assert.equal(await promise, 200, label);
const no = async (promise, label) => assert.equal(await promise, 403, label);
const soon = minutes => new Date(Date.now() + minutes * 60e3);

async function main() {
  const run = Math.random().toString(36).slice(2, 8);
  /* Drum sigur */
  const walk = `walks/w${run}`, plan = { festival: "beach_please", to: "Camping", from: "Poarta", leaveAt: soon(30), note: "", owner: "ana", members: ["ana"], names: { ana: "Ana" }, arrived: [] };
  await no(write(null, walk, plan, { stamp: ["createdAt"] }), "walk without an account");
  await no(write(DAN, walk, plan, { stamp: ["createdAt"] }), "walk in someone else's name");
  await ok(write(ANA, walk, plan, { stamp: ["createdAt"] }), "walk created");
  await no(read(null, walk), "walks are not public");
  await ok(write(DAN, walk, { members: ["ana", "dan"], names: { ana: "Ana", dan: "Dan" } }, { mask: ["members", "names"] }), "join");
  await no(write(EMA, walk, { members: ["ana"], names: { ana: "Ana" } }, { mask: ["members", "names"] }), "removing someone else");
  await no(write(EMA, walk, { arrived: ["ema"] }, { mask: ["arrived"] }), "arrived without being in the group");
  await ok(write(DAN, walk, { arrived: ["dan"] }, { mask: ["arrived"] }), "arrived");
  const spot = { lat: 43.95, lon: 28.63, accuracy: 9 };
  await ok(write(DAN, `${walk}/places/dan`, spot, { stamp: ["at"] }), "place on the way");
  await ok(read(ANA, `${walk}/places/dan`), "the group sees it");
  await no(read(EMA, `${walk}/places/dan`), "others do not");
  await no(write(EMA, `${walk}/places/ema`, spot, { stamp: ["at"] }), "place without being in the group");
  await ok(write(DAN, walk, { members: ["ana"], names: { ana: "Ana" } }, { mask: ["members", "names"] }), "leave");
  /* Pierdute și găsite */
  const item = `lostItems/l${run}`, lost = { festival: "nibiru", kind: "lost", what: "Chei", spot: "main", spotName: "Scena", note: "", uid: "ana", name: "Ana", open: true };
  await ok(write(ANA, item, lost, { stamp: ["createdAt"] }), "lost item");
  await ok(read(null, item), "lost items are public");
  await ok(write(DAN, `${item}/messages/m1`, { pair: ["ana", "dan"], uid: "dan", name: "Dan", text: "Le am eu" }, { stamp: ["at"] }), "message to the owner");
  await no(write(EMA, `${item}/messages/m2`, { pair: ["dan", "ema"], uid: "ema", name: "Ema", text: "spam" }, { stamp: ["at"] }), "message between strangers");
  await ok(read(ANA, `${item}/messages/m1`), "the owner reads it");
  await no(read(EMA, `${item}/messages/m1`), "others cannot read it");
  await no(write(DAN, item, { open: false }, { mask: ["open"] }), "closing someone else's item");
  await ok(write(ANA, item, { open: false }, { mask: ["open"] }), "closing your item");
  /* Geamăn, energie, sunet */
  await ok(write(ANA, "twins/ana", { festival: "nibiru", name: "Ana", shows: ["luna"], energy: 70 }, { stamp: ["at"] }), "twin");
  await no(write(DAN, "twins/ana", { festival: "nibiru", name: "X", shows: [], energy: 1 }, { stamp: ["at"] }), "someone else's twin");
  await no(read(null, "twins/ana"), "twins need an account");
  await ok(write(DAN, "twins/ana/waves/dan", { name: "Dan" }, { stamp: ["at"] }), "wave");
  await no(write(EMA, "twins/ana/waves/dan", { name: "Dan" }, { stamp: ["at"] }), "wave in someone else's name");
  await no(read(EMA, "twins/ana/waves/dan"), "waves are private");
  await ok(write(ANA, `capsules/c${run}`, { owner: "ana", data: "x".repeat(40) }, { stamp: ["at"] }), "capsule");
  await ok(read(null, `capsules/c${run}`), "whoever has the link");
  await no(read(DAN, "capsules"), "no list of capsules");
  const energy = `energy/nibiru_main_${"ana"}`;
  await write(ANA, energy, { festival: "nibiru", stage: "main", value: 80 }, { stamp: ["at"] });
  await no(write(ANA, energy, { festival: "nibiru", stage: "main", value: 81 }, { stamp: ["at"] }), "energy twice in 20 seconds");
  await no(write(DAN, `energy/nibiru_deck_dan`, { festival: "nibiru", stage: "deck", value: 400 }, { stamp: ["at"] }), "energy over 100");
  await no(write(DAN, `soundReports/nibiru_main_ana`, { festival: "nibiru", spot: "main", level: 90, score: 50 }, { stamp: ["at"] }), "sound for someone else");
  /* Oferte */
  const voucher = `vouchers/v${run}`, offer = { festival: "beach_please", from: "main", to: "deck", toName: "Essence", title: "-20%", percent: 20, code: "VIBE1234", until: soon(20), active: true, by: "org" };
  await no(write(ANA, voucher, { ...offer, by: "ana" }, { stamp: ["sentAt"] }), "a participant cannot send offers");
  await ok(write(ORG, voucher, offer, { stamp: ["sentAt"] }), "the organizer sends an offer");
  await ok(write(ANA, `${voucher}/claims/ana`, {}, { stamp: ["at"], exists: false }), "claim");
  await no(write(DAN, `${voucher}/claims/ana`, {}, { stamp: ["at"] }), "claim for someone else");
  await no(read(DAN, `${voucher}/claims/ana`), "claims are private");
  await ok(write(ORG, voucher, { active: false }, { mask: ["active"] }), "retract");
  await no(write(DAN, `${voucher}/claims/dan`, {}, { stamp: ["at"] }), "claim after it was retracted");
  /* Telefonul pierdut */
  const id = Array.from({ length: 16 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join(""), beacon = `beacons/${id}`, seen = { lat: 43.95, lon: 28.63, accuracy: 12 };
  await ok(write(ANA, beacon, { owner: "ana", label: "Telefonul", lost: false }, { stamp: ["at"] }), "beacon");
  await no(read(DAN, beacon), "a phone that is not lost stays private");
  await no(write(DAN, `${beacon}/sightings/dan`, seen, { stamp: ["at"] }), "no tracking of phones that are not lost");
  await ok(write(ANA, beacon, { lost: true }, { mask: ["lost"], stamp: ["at"] }), "declared lost");
  await ok(write(DAN, `${beacon}/sightings/dan`, seen, { stamp: ["at"] }), "another phone heard it");
  await ok(read(ANA, `${beacon}/sightings/dan`), "the owner sees where");
  await no(read(EMA, `${beacon}/sightings/dan`), "nobody else sees where");
  console.log("Trusa rules: walks, lost & found, twins, energy, sound, vouchers, beacons OK.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
