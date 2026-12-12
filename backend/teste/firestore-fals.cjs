"use strict";

/* O bază de date Firestore în memorie, cât le trebuie testelor pentru Cloud Functions (backend/functions/src).
   Are documentele, colecțiile, interogările simple (where / orderBy / limit / select), tranzacțiile, scrierile în lot,
   increment și serverTimestamp. Plus Storage, Auth și push false, care țin minte ce li s-a cerut. */

const INC = Symbol("increment"), NOW = Symbol("serverTimestamp"), DEL = Symbol("delete");

function makeContext(start = Date.parse("2026-12-04T19:00:00Z")) {
  const store = new Map();            /* cale → date */
  let clock = start, autoId = 0;
  const now = () => clock;
  const value = item => item instanceof Date ? item.getTime() : item;
  const clone = data => structuredClone(data);

  function resolve(current, patch) {
    const out = { ...(current || {}) };
    for (const [key, item] of Object.entries(patch)) {
      if (item && item[INC] !== undefined) out[key] = (out[key] || 0) + item[INC];
      else if (item && item[NOW]) out[key] = new Date(clock);
      else if (item && item[DEL]) delete out[key];
      else if (item && typeof item === "object" && !(item instanceof Date) && !Array.isArray(item) && out[key] && typeof out[key] === "object" && patch.__merge) out[key] = resolve(out[key], { ...item, __merge: true });
      else out[key] = item;
    }
    delete out.__merge;
    return out;
  }
  const fail = (code, message) => Object.assign(new Error(message), { code });

  function snapshot(path) {
    const data = store.get(path);
    return { id: path.split("/").at(-1), ref: doc(path), exists: data !== undefined, data: () => data && clone(data) };
  }
  const writes = {
    set(path, data, options = {}) { store.set(path, resolve(options.merge ? store.get(path) : {}, options.merge ? { ...data, __merge: true } : data)); },
    update(path, data) { if (!store.has(path)) throw fail(5, "NOT_FOUND: " + path); store.set(path, resolve(store.get(path), data)); },
    create(path, data) { if (store.has(path)) throw fail(6, "ALREADY_EXISTS: " + path); store.set(path, resolve({}, data)); },
    delete(path) { store.delete(path); },
  };

  function doc(path) {
    return {
      id: path.split("/").at(-1), path,
      get: async () => snapshot(path),
      set: async (data, options) => writes.set(path, data, options),
      update: async data => writes.update(path, data),
      create: async data => writes.create(path, data),
      delete: async () => writes.delete(path),
      collection: name => collection(`${path}/${name}`),
    };
  }

  function query(match, steps = []) {
    const run = () => {
      let docs = [...store.keys()].filter(match).map(snapshot);
      for (const step of steps) docs = step(docs);
      return docs;
    };
    const ops = { "==": (a, b) => a === b, "<": (a, b) => a < b, ">": (a, b) => a > b, "<=": (a, b) => a <= b, ">=": (a, b) => a >= b };
    return {
      where: (field, op, wanted) => query(match, [...steps, docs => docs.filter(item => {
        const data = item.data();
        return field in data && ops[op](value(data[field]), value(wanted));
      })]),
      orderBy: (field, dir = "asc") => query(match, [...steps, docs => docs.filter(item => field in item.data())
        .sort((a, b) => (value(a.data()[field]) - value(b.data()[field])) * (dir === "desc" ? -1 : 1))]),
      limit: n => query(match, [...steps, docs => docs.slice(0, n)]),
      select: (...fields) => query(match, [...steps, docs => docs.map(item => ({ ...item,
        data: () => Object.fromEntries(fields.filter(field => field in item.data()).map(field => [field, item.data()[field]])) }))]),
      get: async () => { const docs = run(); return { docs, empty: !docs.length, size: docs.length }; },
    };
  }
  function collection(path) {
    const depth = path.split("/").length + 1;
    return {
      ...query(key => key.startsWith(path + "/") && key.split("/").length === depth),
      doc: id => doc(`${path}/${id || "auto" + String(++autoId).padStart(4, "0")}`),
    };
  }
  const collectionGroup = name => query(key => key.split("/").at(-2) === name);

  async function runTransaction(work) {
    const queue = [];
    const tx = {
      get: async ref => snapshot(ref.path),
      set: (ref, data, options) => queue.push(() => writes.set(ref.path, data, options)),
      update: (ref, data) => queue.push(() => writes.update(ref.path, data)),
      create: (ref, data) => queue.push(() => writes.create(ref.path, data)),
      delete: ref => queue.push(() => writes.delete(ref.path)),
    };
    const result = await work(tx);
    queue.forEach(apply => apply());
    return result;
  }
  function batch() {
    const queue = [];
    return {
      set: (ref, data, options) => queue.push(() => writes.set(ref.path, data, options)),
      update: (ref, data) => queue.push(() => writes.update(ref.path, data)),
      delete: ref => queue.push(() => writes.delete(ref.path)),
      commit: async () => queue.forEach(apply => apply()),
    };
  }

  const sent = { topics: [], users: [], subscribed: [], unsubscribed: [] };
  const deleted = [];
  const claims = {};
  const ctx = {
    db: { doc, collection, collectionGroup, runTransaction, batch },
    fv: { increment: n => ({ [INC]: n }), serverTimestamp: () => ({ [NOW]: true }), delete: () => ({ [DEL]: true }) },
    ts: ms => new Date(ms),
    now,
    push: {
      topic: async (topic, note) => { sent.topics.push({ topic, ...note }); },
      user: async (uid, note) => { sent.users.push({ uid, ...note }); return 1; },
      subscribe: async (tokens, topic) => { sent.subscribed.push({ tokens, topic }); },
      unsubscribe: async (tokens, topic) => { sent.unsubscribed.push({ tokens, topic }); },
    },
    bucket: { file: path => ({ delete: async () => { deleted.push(path); } }) },
    auth: {
      setCustomUserClaims: async (uid, value) => { claims[uid] = value; },
      getUserByEmail: async email => {
        const found = [...store].find(([path, data]) => /^users\/[^/]+$/.test(path) && data.email === email);
        if (!found) throw Object.assign(new Error("no user"), { code: "auth/user-not-found" });
        return { uid: found[0].split("/")[1], displayName: "" };
      },
      getUser: async uid => ({ uid, customClaims: claims[uid] || {} }),
    },
  };
  return { ctx, store, sent, deleted, claims, setNow: ms => { clock = ms; }, data: path => store.get(path) };
}

module.exports = { makeContext };
