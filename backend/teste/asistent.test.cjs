"use strict";

/* Vibo (backend/functions/src/asistent.js), cu un Claude fals: răspunsul se citește din JSON, uneltele necunoscute
   se scot, refuzul primește un răspuns blând, iar contul are o limită pe oră. */
const test = require("node:test");
const assert = require("node:assert");
const { askVibo } = require("../functions/src/asistent.js");

function fakeCtx() {
  const docs = {};
  const doc = path => ({ path });
  const tx = { get: async ref => ({ exists: Boolean(docs[ref.path]), data: () => docs[ref.path] }), set: (ref, value) => { docs[ref.path] = value; } };
  return { docs, now: () => 1_800_000_000_000, db: { doc, runTransaction: fn => fn(tx) } };
}
const fakeClient = (reply, stop = "end_turn") => {
  const calls = [];
  return { calls, beta: { messages: { create: async params => { calls.push(params); return { stop_reason: stop, content: [{ type: "text", text: JSON.stringify(reply) }] }; } } } };
};
const tools = [{ id: "cort", title: "Unde mi-e cortul", text: "Salvezi locul" }, { id: "acasa", title: "Ultima conexiune spre casă", text: "Trenul" }];

test("Vibo răspunde și păstrează doar uneltele din listă", async () => {
  const client = fakeClient({ reply: "Salvează cortul acum.", tools: ["cort", "inventat"] });
  const out = await askVibo(fakeCtx(), client, { uid: "u1" }, { messages: [{ role: "user", text: "unde e cortul meu?" }], tools, context: "ora 21:00" });
  assert.equal(out.reply, "Salvează cortul acum.");
  assert.deepEqual(out.tools, ["cort"]);
  assert.equal(client.calls[0].model, "claude-opus-5-5");
  assert.equal(client.calls[0].messages.at(-1).role, "user");
});

test("fără cont nu merge, iar refuzul primește un răspuns blând", async () => {
  await assert.rejects(askVibo(fakeCtx(), fakeClient({ reply: "x", tools: [] }), null, { messages: [{ role: "user", text: "salut" }], tools }), /cont/);
  const out = await askVibo(fakeCtx(), fakeClient({}, "refusal"), { uid: "u1" }, { messages: [{ role: "user", text: "salut" }], tools });
  assert.deepEqual(out.tools, []);
});

test("cel mult 40 de întrebări pe oră", async () => {
  const ctx = fakeCtx(), client = fakeClient({ reply: "ok", tools: [] });
  for (let i = 0; i < 40; i++) await askVibo(ctx, client, { uid: "u2" }, { messages: [{ role: "user", text: "q" }], tools });
  await assert.rejects(askVibo(ctx, client, { uid: "u2" }, { messages: [{ role: "user", text: "q" }], tools }), /multe întrebări/);
});
