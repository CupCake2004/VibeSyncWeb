"use strict";

/* Vibo (backend/functions/src/asistent.js), cu un model fals: răspunsul se curăță, rândul „DESCHIDE:” păstrează doar
   ce e în listă, contul are o limită pe oră, iar clientul DeepInfra trimite cererea corect. */
const test = require("node:test");
const assert = require("node:assert");
const { askVibo, makeClient, MODEL } = require("../functions/src/asistent.js");

function fakeCtx() {
  const docs = {};
  const tx = { get: async ref => ({ exists: Boolean(docs[ref.path]), data: () => docs[ref.path] }), set: (ref, value) => { docs[ref.path] = value; } };
  return { now: () => 1_800_000_000_000, db: { doc: path => ({ path }), runTransaction: fn => fn(tx) } };
}
const fakeClient = text => { const calls = []; return { calls, chat: async messages => { calls.push(messages); return text; } }; };
const actions = [{ id: "cort", title: "Unde mi-e cortul", text: "Salvezi locul" }, { id: "pagina:harta", title: "Harta", text: "Harta festivalului" }];
const ask = (client, uid = "u1") => askVibo(fakeCtx(), client, uid ? { uid } : null, { messages: [{ role: "user", text: "unde e cortul meu?" }], actions, context: "ora 21:00" });

test("Vibo răspunde și deschide doar ce e în listă", async () => {
  const client = fakeClient("Salvează **cortul** acum, apoi te duce săgeata.\nDESCHIDE: cort, inventat, pagina:harta");
  const out = await ask(client);
  assert.equal(out.reply, "Salvează cortul acum, apoi te duce săgeata.");
  assert.deepEqual(out.tools, ["cort", "pagina:harta"]);
  assert.match(client.calls[0][0].content, /pagina:harta/);
});

test("fără cont nu merge; fără rândul DESCHIDE nu deschide nimic", async () => {
  await assert.rejects(ask(fakeClient("x"), null), /cont/);
  assert.deepEqual((await ask(fakeClient("Bună! Cu ce te ajut?"))).tools, []);
});

test("cel mult 40 de întrebări pe oră", async () => {
  const ctx = fakeCtx(), client = fakeClient("ok");
  const once = () => askVibo(ctx, client, { uid: "u2" }, { messages: [{ role: "user", text: "q" }], actions });
  for (let i = 0; i < 40; i++) await once();
  await assert.rejects(once(), /multe întrebări/);
});

test("clientul DeepInfra trimite modelul și cheia", async () => {
  let sent = null;
  const client = makeClient("cheie-de-test", async (url, init) => { sent = { url, init }; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "Salut" } }] }) }; });
  assert.equal(await client.chat([{ role: "user", content: "hei" }]), "Salut");
  assert.match(sent.url, /deepinfra/);
  assert.equal(JSON.parse(sent.init.body).model, MODEL);
  assert.equal(sent.init.headers.Authorization, "Bearer cheie-de-test");
});
