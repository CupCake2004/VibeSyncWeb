"use strict";

/* Regulile Amintirilor (postare, aprecieri, reacții, comentarii, ștergere), doar pe emulatorul local:
   firebase emulators:exec --only firestore --project demo-vibesync "node backend/teste/memories-rules-emulator.cjs" */
const assert = require("node:assert/strict");
const host = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080", project = "demo-vibesync";
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) throw new Error("Local emulator required.");
const root = `projects/${project}/databases/(default)/documents`, base = `http://${host}/v1/${root}`;
const part = v => Buffer.from(JSON.stringify(v)).toString("base64url");
const token = (uid, role = "participant") => `${part({ alg: "none", typ: "JWT" })}.${part({ iss: `https://securetoken.google.com/${project}`, aud: project, sub: uid, user_id: uid, role, iat: 1, exp: 4102444800, firebase: { sign_in_provider: "password" } })}.`;
const ANA = token("ana"), DAN = token("dan"), ORG = token("org", "organizer");
const value = v => Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : typeof v === "string" ? { stringValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { mapValue: { fields: fields(v) } };
const fields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, value(v)]));
const commit = async (who, item) => (await fetch(base + ":commit", { method: "POST", headers: { "Content-Type": "application/json", ...(who ? { Authorization: "Bearer " + who } : {}) }, body: JSON.stringify({ writes: [item] }) })).status;
const write = (who, path, data, mask) => commit(who, { update: { name: `${root}/${path}`, fields: fields(data) }, ...(mask ? { updateMask: { fieldPaths: mask } } : { updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }] }) });
const remove = (who, path) => commit(who, { delete: `${root}/${path}` });
const ok = async (p, label) => assert.equal(await p, 200, label), no = async (p, label) => assert.equal(await p, 403, label);

async function main() {
  const run = Math.random().toString(36).slice(2, 8), id = `m${run}_ana`, path = `memories/${id}`;
  const post = { authorId: "ana", author: "Ana", role: "participant", stage: "main", day: "d4", caption: "", photo: "https://x/y.jpg", photoPath: `memories/ana/${id}.jpg`, momentId: `m${run}`, late: 0, likes: [], reactions: {}, comments: [] };
  await no(write(null, path, post), "post without an account");
  await no(write(DAN, path, post), "post in someone else's name");
  await no(write(ANA, path, { ...post, momentId: "altul" }), "the id must belong to the moment");
  await no(write(ANA, path, { ...post, role: "organizer" }), "a participant cannot post as organizer");
  await no(write(ANA, path, { ...post, likes: ["dan"] }), "no likes from the start");
  await no(write(ANA, path, { ...post, selfie: "https://x/s.jpg", selfiePath: "memories/dan/x.jpg" }), "someone else's selfie path");
  await no(write(ANA, path, { ...post, late: -1 }), "negative delay");
  await no(write(ANA, path, { ...post, extra: "x" }), "unknown field");
  await no(write(ANA, path, { ...post, festival: "altul" }), "unknown festival");
  await ok(write(ANA, path, { ...post, festival: "beach_please" }), "post at Beach, Please! in December");
  await ok(write(DAN, path, { likes: ["dan"] }, ["likes"]), "like");
  await no(write(DAN, path, { likes: ["dan", "ana"] }, ["likes"]), "like in someone else's name");
  await ok(write(DAN, path, { likes: [] }, ["likes"]), "unlike");
  const wow = { kind: "wow", face: "😮", name: "Dan", at: "acum" };
  await ok(write(DAN, path, { reactions: { dan: wow } }, ["reactions"]), "reaction");
  await no(write(DAN, path, { reactions: { dan: wow, ana: wow } }, ["reactions"]), "reaction in someone else's name");
  await no(write(DAN, path, { reactions: { dan: { ...wow, kind: "altceva" } } }, ["reactions"]), "unknown reaction");
  await ok(write(DAN, path, { reactions: {} }, ["reactions"]), "reaction removed");
  const comment = (uid, text, role = "participant") => ({ id: "c" + text.length, authorId: uid, author: uid, role, text });
  const first = comment("dan", "Super!");
  await ok(write(DAN, path, { comments: [first] }, ["comments"]), "comment");
  await no(write(ANA, path, { comments: [first, comment("dan", "fals")] }, ["comments"]), "comment in someone else's name");
  await no(write(ANA, path, { comments: [{ ...first, text: "schimbat" }, comment("ana", "x")] }, ["comments"]), "changing an older comment");
  await no(write(ANA, path, { comments: [first, comment("ana", "unu"), comment("ana", "doi..")] }, ["comments"]), "two comments at once");
  await no(write(ANA, path, { comments: [first, comment("ana", "eu", "organizer")] }, ["comments"]), "comment as organizer");
  await no(write(ANA, path, { comments: [first, comment("ana", "x".repeat(301))] }, ["comments"]), "comment too long");
  await ok(write(ORG, path, { comments: [first, comment("org", "Multumim", "organizer")] }, ["comments"]), "the organizer comments");
  await no(write(DAN, path, { caption: "alt text" }, ["caption"]), "changing the post");
  await no(remove(DAN, path), "deleting someone else's post");
  await ok(remove(ORG, path), "the organizer removes a post");
  await ok(write(ANA, path, post), "post again");
  await ok(remove(ANA, path), "the author deletes it");
  console.log("Memories rules: post, likes, reactions, comments, delete OK.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
