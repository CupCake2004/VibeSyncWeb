"use strict";

/* Backend Gașca mea (Firestore, colecția squads): un grup de prieteni la festival, făcut dintr-un cod de 6 caractere
   (sau din codul QR care îl conține: mobile.html#gasca=COD). În gașcă:
     - fiecare își arată locul (dacă vrea): locul ales pe hartă cu „Sunt aici”, nu GPS-ul;
     - „M-am pierdut de gașcă” anunță pe loc pe toți ceilalți; cine a pornit „Notificări de la gașcă” primește și push,
       cu aplicația închisă (funcția onSquadUpdated din backend/functions/src/gasca.js);
     - pozele prietenilor apar primele în Amintiri, cu eticheta „Gașca ta”.
   Datele:
     squads/<COD>                 { name, owner, members: [uid…] (cel mult 12), createdAt, ping: null | { id, uid, name, spot, spotName, at } }
     squads/<COD>/members/<uid>   { name, spot, spotName, sharing, at }
     users/<uid>.squad            codul gașcii tale (ca s-o găsești și pe alt telefon)
     users/<uid>.squadAlerts      true = vrei push când cineva din gașcă se pierde (alegerea ține de cont, nu de telefon)
   Căile: GET /api/squad · POST /api/squad (fă o gașcă) · POST /api/squad/<COD>/join|leave|where|ping|found|alerts
   Regulile din backend/firebase/firestore.rules: doar membrii văd locurile; fiecare se pune sau se scoate doar pe el. */
(() => {
  const lib = vsApi.lib;
  const { reply, failure, clean } = lib;
  const KEY = "vibesync-squad";
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   /* fără 0/O și 1/I, ca să nu se încurce la dictat */
  const MAX = 12;
  const CODE = /^[A-Z2-9]{6}$/;
  const squad = { code: "", data: null, members: [], ready: false, error: "", stop: [], alerts: false };

  const me = () => {
    const account = lib.fb?.a?.currentUser, user = window.vsAuth?.user;   /* null cât Firebase încă pornește */
    return account && user && user.uid === account.uid ? { uid: account.uid, name: clean(user.name, 40) || "Prieten" } : null;
  };
  /* Codul scris de mână: litere mari, fără spații sau liniuțe („k7m-2qx” → „K7M2QX”). */
  const normalize = value => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const store = () => lib.fb.store;
  const squadRef = code => store().doc(lib.fb.db, "squads", code);
  const memberRef = (code, uid) => store().doc(lib.fb.db, "squads", code, "members", uid);
  const emit = () => window.dispatchEvent(new CustomEvent("vs-live", { detail: { name: "squad" } }));
  const readLocal = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
  const writeLocal = code => { try { code ? localStorage.setItem(KEY, code) : localStorage.removeItem(KEY); } catch {} };

  function stopListening() {
    squad.stop.forEach(stop => { try { stop(); } catch {} });
    squad.stop = [];
  }
  /* Ascultă gașca și locurile membrilor; orice schimbare ajunge în aplicație ca evenimentul "vs-live" (squad). */
  function listen(code) {
    if (squad.code === code && squad.stop.length) return;
    stopListening();
    Object.assign(squad, { code, data: null, members: [], ready: !code });
    writeLocal(code);
    if (!code) return emit();
    const { onSnapshot, collection } = store();
    squad.stop.push(onSnapshot(squadRef(code), snap => {
      squad.data = snap.exists() ? snap.data({ serverTimestamps: "estimate" }) : null;
      squad.ready = true;
      /* Ai fost scos sau gașca nu mai există: rămâi fără gașcă. */
      if (!snap.exists() || !(squad.data.members || []).includes(me()?.uid)) { forget(); return; }
      emit();
    }, () => { squad.ready = true; emit(); }));
    squad.stop.push(onSnapshot(collection(lib.fb.db, "squads", code, "members"), snap => {
      squad.members = snap.docs.map(item => ({ uid: item.id, ...item.data({ serverTimestamps: "estimate" }) }));
      emit();
    }, () => {}));
  }
  function forget() {
    stopListening();
    Object.assign(squad, { code: "", data: null, members: [], ready: true });
    writeLocal("");
    emit();
  }
  /* Codul gașcii tale: din telefon sau, pe un telefon nou, din contul tău (users/<uid>.squad). */
  let finding = null;
  async function ensure() {
    const who = me();
    if (!who) { if (squad.code) forget(); return null; }
    if (squad.code) return squad.code;
    finding ||= (async () => {
      let code = readLocal();
      if (!code) {
        try { code = (await store().getDoc(store().doc(lib.fb.db, "users", who.uid))).data()?.squad || ""; } catch { code = ""; }
      }
      if (CODE.test(code)) listen(code); else squad.ready = true;
      return squad.code;
    })().finally(() => { finding = null; });
    return finding;
  }
  const remember = async code => {
    const who = me();
    if (!who) return;
    try { await store().setDoc(store().doc(lib.fb.db, "users", who.uid), { squad: code }, { merge: true }); } catch { /* rămâne pe telefon */ }
  };
  /* „Notificări de la gașcă”: din cont (users/<uid>.squadAlerts), cu o copie pe telefon cât încă se citește contul. */
  const ALERTS = "vibesync-squad-alerts:";
  let alertsFor = "";
  const writeAlerts = (uid, on) => { try { localStorage.setItem(ALERTS + uid, on ? "1" : "0"); } catch {} };
  async function loadAlerts() {
    const who = me();
    if (!who) { alertsFor = ""; squad.alerts = false; return; }
    if (alertsFor === who.uid) return;
    alertsFor = who.uid;
    try { squad.alerts = localStorage.getItem(ALERTS + who.uid) === "1"; } catch { squad.alerts = false; }
    try {
      const value = (await store().getDoc(store().doc(lib.fb.db, "users", who.uid))).data()?.squadAlerts;
      if (typeof value === "boolean") { squad.alerts = value; writeAlerts(who.uid, value); }
    } catch { /* fără rețea: rămâne copia de pe telefon */ }
  }
  const ms = value => value?.toMillis ? value.toMillis() : value ? new Date(value).getTime() : 0;

  function publicSquad() {
    const who = me();
    if (!squad.code || !squad.data) return null;
    const docs = new Map(squad.members.map(item => [item.uid, item]));
    const members = (squad.data.members || []).map(uid => {
      const item = docs.get(uid) || {};
      /* share = alegerea lui (arată sau nu locul); sharing = chiar se vede un loc acum. */
      return { uid, name: item.name || "Prieten", me: uid === who?.uid, share: item.sharing !== false, sharing: item.sharing !== false && Boolean(item.spot),
        spot: item.sharing === false ? "" : item.spot || "", spotName: item.sharing === false ? "" : item.spotName || "", at: ms(item.at),
        trail: item.sharing === false ? [] : trailOf(item) };
    });
    const ping = squad.data.ping && squad.data.ping.uid ? { ...squad.data.ping, at: ms(squad.data.ping.at), mine: squad.data.ping.uid === who?.uid } : null;
    return { code: squad.code, name: squad.data.name || "Gașca mea", owner: squad.data.owner, members, ping, max: MAX, alerts: squad.alerts };
  }

  /* ---------------- scrierile ---------------- */
  async function create(body) {
    const who = me();
    if (!who) return failure(401, "Intră în cont ca să-ți faci gașca.");
    const name = clean(body.name, 40) || `Gașca lui ${who.name.split(" ")[0]}`;
    if (squad.code) await leave(squad.code);
    const { writeBatch, serverTimestamp, getDoc } = store();
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = [...crypto.getRandomValues(new Uint8Array(6))].map(byte => ALPHABET[byte % ALPHABET.length]).join("");
      if ((await getDoc(squadRef(code)).catch(() => null))?.exists()) continue;
      const batch = writeBatch(lib.fb.db);
      batch.set(squadRef(code), { name, owner: who.uid, members: [who.uid], createdAt: serverTimestamp(), ping: null });
      batch.set(memberRef(code, who.uid), { name: who.name, spot: clean(body.spot, 20), spotName: clean(body.spotName, 60), sharing: true, at: serverTimestamp() });
      try { await batch.commit(); }
      catch (error) { return failure(error.code === "permission-denied" ? 403 : 500, "Gașca nu s-a putut face. Încearcă din nou."); }
      listen(code);
      remember(code);
      return reply(201, { code });
    }
    return failure(500, "Nu am găsit un cod liber. Încearcă din nou.");
  }
  async function join(code, body) {
    const who = me();
    if (!who) return failure(401, "Intră în cont ca să intri în gașcă.");
    code = normalize(code);
    if (!CODE.test(code)) return failure(400, "Codul are 6 caractere, de exemplu K7M2QX.");
    const { getDoc, writeBatch, arrayUnion, serverTimestamp } = store();
    const snap = await getDoc(squadRef(code)).catch(() => null);
    if (!snap?.exists()) return failure(404, "Nu există nicio gașcă cu codul ăsta.");
    const data = snap.data();
    if (!(data.members || []).includes(who.uid)) {
      if ((data.members || []).length >= MAX) return failure(409, `Gașca e plină (cel mult ${MAX} oameni).`);
      if (squad.code && squad.code !== code) await leave(squad.code);
      const batch = writeBatch(lib.fb.db);
      batch.update(squadRef(code), { members: arrayUnion(who.uid) });
      batch.set(memberRef(code, who.uid), { name: who.name, spot: clean(body.spot, 20), spotName: clean(body.spotName, 60), sharing: true, at: serverTimestamp() });
      try { await batch.commit(); }
      catch { return failure(403, "Nu ai putut intra în gașcă. Încearcă din nou."); }
    }
    listen(code);
    remember(code);
    return reply(200, { code, name: data.name });
  }
  async function leave(code) {
    const who = me();
    if (!who || !code) return reply(200, { code: "" });
    const { writeBatch, arrayRemove } = store();
    const batch = writeBatch(lib.fb.db);
    batch.delete(memberRef(code, who.uid));
    batch.update(squadRef(code), { members: arrayRemove(who.uid) });
    try { await batch.commit(); } catch { /* gașca a dispărut deja */ }
    forget();
    remember("");
    return reply(200, { code: "" });
  }
  /* Traseul pentru Wrapped: „loc|ora” la fiecare „Sunt aici”, cât îți arăți locul (cel mult TRAIL). Oprit = șters. */
  const TRAIL = 200;
  const trailOf = item => (Array.isArray(item?.trail) ? item.trail : []).map(entry => {
    const [spot, time] = String(entry).split("|");
    return { spot, t: Number(time) || 0 };
  }).filter(entry => entry.spot && entry.t);
  async function where(code, body) {
    const who = me();
    if (!who || code !== squad.code) return failure(409, "Nu ești în gașca asta.");
    const { setDoc, serverTimestamp } = store();
    const sharing = body.sharing !== false, spot = sharing ? clean(body.spot, 20) : "";
    const before = squad.members.find(item => item.uid === who.uid);
    const trail = sharing ? [...(Array.isArray(before?.trail) ? before.trail : []), ...(spot ? [`${spot}|${Date.now()}`] : [])].slice(-TRAIL) : [];
    const data = { name: who.name, spot, spotName: sharing ? clean(body.spotName, 60) : "", sharing, at: serverTimestamp() };
    try { await setDoc(memberRef(code, who.uid), { ...data, trail }); }
    catch (error) {
      /* Regulile vechi (încă nepublicate) nu știu de trail: locul pleacă oricum, fără traseu. */
      if (error?.code !== "permission-denied") return failure(403, "Locul nu s-a putut trimite.");
      try { await setDoc(memberRef(code, who.uid), data); } catch { return failure(403, "Locul nu s-a putut trimite."); }
    }
    return reply(200, { sharing });
  }
  async function ping(code, body) {
    const who = me();
    if (!who || code !== squad.code) return failure(409, "Nu ești într-o gașcă.");
    const { updateDoc, serverTimestamp } = store();
    const before = squad.data?.ping?.id;
    const ping = { id: lib.randomId(8), uid: who.uid, name: who.name, spot: clean(body.spot, 20), spotName: clean(body.spotName, 60) };
    try {
      await updateDoc(squadRef(code), { ping: { ...ping, at: serverTimestamp() } });
    } catch { return failure(403, "Alerta nu a plecat. Încearcă din nou."); }
    if (squad.code === code && squad.data && squad.data.ping?.id === before) squad.data = { ...squad.data, ping: { ...ping, at: Date.now() } };
    return reply(200, { sent: true });
  }
  async function found(code, body) {
    if (!me() || code !== squad.code) return failure(409, "Nu ești în gașca asta.");
    const ref = squadRef(code), pingId = clean(body.pingId, 20) || squad.data?.ping?.id;
    try {
      const closed = await store().runTransaction(lib.fb.db, async tx => {
        const ping = (await tx.get(ref)).data()?.ping;
        if (!ping) return true;
        if (ping.id !== pingId) return false;
        tx.update(ref, { ping: null });
        return true;
      });
      if (!closed) return failure(409, "A apărut altă alertă. Verifică alerta nouă.");
    } catch { return failure(403, "Nu s-a putut închide alerta."); }
    if (squad.code === code && squad.data?.ping?.id === pingId) squad.data = { ...squad.data, ping: null };
    return reply(200, { ping: null });
  }

  /* Pornește sau oprește push-ul pentru alertele gășcii. Voia de la telefon (vsPush.enable) o cere gasca.js, din tap. */
  async function setAlerts(code, body) {
    const who = me();
    if (!who || code !== squad.code) return failure(409, "Nu ești în gașca asta.");
    const on = body.on === true;
    try { await store().setDoc(store().doc(lib.fb.db, "users", who.uid), { squadAlerts: on }, { merge: true }); }
    catch { return failure(403, "Alegerea nu s-a putut salva. Încearcă din nou."); }
    squad.alerts = on;
    writeAlerts(who.uid, on);
    emit();
    return reply(200, { alerts: on });
  }

  vsApi.route("squad", async ({ method, id, action, body }) => {
    if (method === "GET") {
      await Promise.all([ensure(), loadAlerts()]);
      return reply(200, { squad: publicSquad(), ready: squad.ready });
    }
    if (!me()) return failure(401, "Intră în cont.");
    await ensure();
    const code = normalize(id);
    if (!id) return create(body);
    if (action === "join") return join(code, body);
    if (action === "leave") return leave(code);
    if (action === "where") return where(code, body);
    if (action === "ping") return ping(code, body);
    if (action === "found") return found(code, body);
    if (action === "alerts") return setAlerts(code, body);
    return failure(404, "Nu există.");
  });

  /* Ce folosesc și alte module (Amintiri: pozele prietenilor primele). */
  window.vsSquad = {
    current: publicSquad,
    friendIds: () => new Set(squad.code && squad.data ? (squad.data.members || []).filter(uid => uid !== me()?.uid) : []),
    normalize,
  };
  window.vsAuth?.onChange(user => { alertsFor = ""; if (!user) forget(); else if (!squad.code) lib.start().then(ensure).catch(() => {}); });
})();
