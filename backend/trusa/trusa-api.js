"use strict";

/* Backend Trusa de festival (Firestore). Regulile sunt în backend/firebase/firestore.rules, secțiunea „Trusa de festival”.
     walks/<id>                    Drum sigur: { festival, to, from, leaveAt, note, owner, members: [uid] (cel mult 8), names: {uid: prenume}, arrived: [uid], createdAt }
     walks/<id>/places/<uid>       locul pe drum, doar pentru cei din grup, cât țin drumul: { lat, lon, accuracy, at }
     lostItems/<id>                Pierdute și găsite: { festival, kind: "lost" | "found", what, spot, spotName, note, uid, name, open, createdAt }
     lostItems/<id>/messages/<id>  mesaj între cine a pus anunțul și cine a răspuns: { pair: [uid, uid], uid, name, text, at } (îl citesc doar ei doi)
     twins/<uid>                   Geamănul muzical, doar dacă vrei: { festival, name, shows: [id], energy, spot, at }
     twins/<uid>/waves/<uid>       „Salut”: { name, at }. Abia când amândoi s-au salutat apare propunerea de întâlnire
     capsules/<id>                 Mesaj în nisip cu poză: { owner, data (criptat cu locul), at }
     energy/<fest>_<scenă>_<uid>   cât se dansează: { festival, stage, value 0–100, at }
     soundReports/<fest>_<loc>_<uid>  cum se aude: { festival, spot, level, score, at }
     vouchers/<id>                 Happy Hour trimis de organizator: { festival, from, to, toName, title, percent, code, until, active, sentAt, by }
     vouchers/<id>/claims/<uid>    { at }: cine l-a luat
     beacons/<id>                  telefonul tău în rețeaua Bluetooth: { owner, label, lost, at }; <id>/sightings/<uid> = unde l-a auzit alt telefon
   Căile: /api/walks, /api/lost, /api/lostmail, /api/twins, /api/capsules, /api/energy, /api/sound, /api/vouchers, /api/beacons. */
(() => {
  const lib = vsApi.lib;
  const { live, reply, failure, watch, clean, ms } = lib;
  const festival = () => { try { return localStorage.getItem("vibesync-festival") === "nibiru" ? "nibiru" : "beach_please"; } catch { return "beach_please"; } };
  const me = () => {
    const account = lib.fb?.a?.currentUser, user = window.vsAuth?.user;
    return account && user && user.uid === account.uid ? { uid: account.uid, name: (clean(user.name, 40).split(" ")[0] || "Prieten").slice(0, 30) } : null;
  };
  const store = () => lib.fb.store;
  const ref = (...path) => store().doc(lib.fb.db, ...path);
  const col = (...path) => store().collection(lib.fb.db, ...path);
  const recent = (name, field, count) => watch(name, () => store().query(col(name), store().orderBy(field, "desc"), store().limit(count)));
  const docs = name => (live[name]?.docs || []).filter(item => item.festival === festival());
  const whole = (value, high) => Number.isFinite(Number(value)) ? Math.round(Math.max(0, Math.min(high, Number(value)))) : null;
  const place = value => /^[a-zA-Z]{2,20}$/.test(value || "") ? value : "";
  const LOGIN = "Intră în cont ca să folosești funcția asta.";
  /* Orice scriere: fără drept → 403, fără rețea → 503, cu un mesaj clar. */
  async function write(action, message = "Nu s-a putut salva. Încearcă din nou.") {
    try { await action(); return null; }
    catch (error) { return failure(error.code === "permission-denied" ? 403 : 503, message); }
  }

  /* ---------------- Drum sigur ---------------- */
  const walkOf = item => ({ ...item, leaveAt: ms(item.leaveAt), mine: item.owner === me()?.uid, joined: (item.members || []).includes(me()?.uid),
    people: (item.members || []).map(uid => ({ name: item.names?.[uid] || "Cineva", arrived: (item.arrived || []).includes(uid), me: uid === me()?.uid })) });
  vsApi.route("walks", async ({ method, id, action, body }) => {
    const who = me();
    if (!who) return failure(401, "Intră în cont: la drum sigur vin doar oameni cu cont.");
    const { serverTimestamp, setDoc, updateDoc, arrayUnion, arrayRemove, deleteField, Timestamp, getDocs } = store();
    if (method === "GET" && id) {
      try { return reply(200, (await getDocs(col("walks", id, "places"))).docs.map(d => ({ uid: d.id, me: d.id === who.uid, ...d.data(), at: ms(d.data().at) }))); }
      catch { return failure(503, "Locurile nu s-au putut încărca."); }
    }
    if (action === "place") {
      const { lat, lon, accuracy } = body;
      if (![lat, lon, accuracy].every(Number.isFinite)) return failure(400, "Lipsește locul.");
      return await write(() => setDoc(ref("walks", id, "places", who.uid), { lat, lon, accuracy: Math.round(accuracy), at: serverTimestamp() })) || reply(200, {});
    }
    if (method === "GET") {
      try { await recent("walks", "leaveAt", 60); } catch { return failure(503, "Grupurile nu s-au putut încărca."); }
      return reply(200, docs("walks").map(walkOf).filter(w => w.leaveAt > Date.now() - 45 * 60e3 && w.people.length).sort((a, b) => a.leaveAt - b.leaveAt));
    }
    if (!id) {
      const leaveAt = Number(body.leaveAt), to = clean(body.to, 40);
      if (!to) return failure(400, "Alege unde mergeți.");
      if (!(leaveAt > Date.now() - 60e3 && leaveAt < Date.now() + 12 * 3600e3)) return failure(400, "Alege o oră din următoarele 12 ore.");
      const bad = await write(() => setDoc(store().doc(col("walks")), { festival: festival(), to, from: clean(body.from, 60), leaveAt: Timestamp.fromMillis(leaveAt),
        note: clean(body.note, 120), owner: who.uid, members: [who.uid], names: { [who.uid]: who.name }, arrived: [], createdAt: serverTimestamp() }));
      return bad || reply(201, {});
    }
    const changes = {
      join: () => ({ members: arrayUnion(who.uid), ["names." + who.uid]: who.name }),
      leave: () => ({ members: arrayRemove(who.uid), ["names." + who.uid]: deleteField() }),
      arrived: () => ({ arrived: arrayUnion(who.uid) }),
    }[action];
    if (!changes) return failure(404, "Nu există.");
    return await write(() => updateDoc(ref("walks", id), changes()), action === "join" ? "Grupul e plin sau a plecat deja." : undefined) || reply(200, {});
  });

  /* ---------------- Pierdute și găsite ---------------- */
  vsApi.route("lost", async ({ method, id, action, body }) => {
    const who = me();
    if (method === "GET") {
      try { await recent("lostItems", "createdAt", 120); } catch { return failure(503, "Lista nu s-a putut încărca."); }
      return reply(200, docs("lostItems").filter(item => item.open).map(item => ({ ...item, at: ms(item.createdAt), mine: item.uid === who?.uid })));
    }
    if (!who) return failure(401, LOGIN);
    const { serverTimestamp, setDoc, updateDoc } = store();
    if (!id) {
      const what = clean(body.what, 60);
      if (what.length < 3) return failure(400, "Scrie ce ai pierdut sau găsit.");
      return await write(() => setDoc(store().doc(col("lostItems")), { festival: festival(), kind: body.kind === "found" ? "found" : "lost", what,
        spot: clean(body.spot, 20), spotName: clean(body.spotName, 60), note: clean(body.note, 160), uid: who.uid, name: who.name, open: true, createdAt: serverTimestamp() })) || reply(201, {});
    }
    if (action === "close") return await write(() => updateDoc(ref("lostItems", id), { open: false })) || reply(200, {});
    if (action === "message") {
      const text = clean(body.text, 200), other = String(body.to || "");
      if (!text || !other || other === who.uid) return failure(400, "Scrie un mesaj.");
      return await write(() => setDoc(store().doc(col("lostItems", id, "messages")), { pair: [other, who.uid], uid: who.uid, name: who.name, text, at: serverTimestamp() })) || reply(201, {});
    }
    return failure(404, "Nu există.");
  });
  /* Mesajele mele la anunțuri (trimise și primite), pe anunț. */
  vsApi.route("lostmail", async ({ id }) => {
    const who = me();
    if (!who || !id) return reply(200, []);
    const { getDocs, query, where, limit } = store();
    try {
      const snap = await getDocs(query(col("lostItems", id, "messages"), where("pair", "array-contains", who.uid), limit(100)));
      return reply(200, snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).map(m => ({ ...m, at: ms(m.at), mine: m.uid === who.uid, other: m.pair.find(uid => uid !== who.uid) })).sort((a, b) => a.at - b.at));
    } catch { return failure(503, "Mesajele nu s-au putut încărca."); }
  });

  /* ---------------- Geamănul muzical ---------------- */
  vsApi.route("twins", async ({ method, id, action, body }) => {
    const who = me();
    if (!who) return failure(401, LOGIN);
    const { getDocs, query, where, limit, setDoc, deleteDoc, serverTimestamp } = store();
    if (action === "wave") return await write(() => setDoc(ref("twins", id, "waves", who.uid), { name: who.name, at: serverTimestamp() })) || reply(201, {});
    if (method === "DELETE") return await write(() => deleteDoc(ref("twins", who.uid))) || reply(200, []);
    if (method === "POST") {
      const bad = await write(() => setDoc(ref("twins", who.uid), { festival: festival(), name: who.name, shows: (body.shows || []).map(String).slice(0, 40),
        energy: Math.round(Math.max(0, Math.min(100, Number(body.energy) || 0))), spot: place(body.spot), at: serverTimestamp() }));
      if (bad) return bad;
    }
    try {
      const waves = new Set((await getDocs(col("twins", who.uid, "waves"))).docs.map(d => d.id));
      const snap = await getDocs(query(col("twins"), where("festival", "==", festival()), limit(200)));
      return reply(200, snap.docs.filter(d => d.id !== who.uid).map(d => ({ uid: d.id, ...d.data(), at: ms(d.data().at), wavedAtMe: waves.has(d.id) })));
    } catch { return failure(503, "Nu am putut căuta acum."); }
  });

  /* ---------------- Mesaj în nisip cu poză: serverul ține doar textul criptat, nu și locul care îl deschide ---------------- */
  vsApi.route("capsules", async ({ method, id, body }) => {
    const { setDoc, getDoc, serverTimestamp } = store();
    if (method === "GET") {
      try { const snap = await getDoc(ref("capsules", id)); return snap.exists() ? reply(200, { data: snap.data().data }) : failure(404, "Mesajul nu mai există."); }
      catch { return failure(503, "Ai nevoie de internet ca să deschizi un mesaj cu poză."); }
    }
    const who = me();
    if (!who) return failure(401, "Pentru un mesaj cu poză ai nevoie de cont.");
    const data = String(body.data || "");
    if (data.length < 20 || data.length > 600000) return failure(400, "Poza e prea mare.");
    const target = store().doc(col("capsules"));
    return await write(() => setDoc(target, { owner: who.uid, data, at: serverTimestamp() })) || reply(201, { id: target.id });
  });

  /* ---------------- Energia scenelor și sunetul ---------------- */
  const measured = (area, collection, build) => vsApi.route(area, async ({ method, body }) => {
    if (method === "GET") {
      let offline = false;
      try { await recent(collection, "at", 300); } catch { offline = true; }
      return reply(200, { offline, list: docs(collection).map(item => ({ ...item, at: ms(item.at) })) });
    }
    const who = me();
    if (!who) return failure(401, LOGIN);
    const data = build(body);
    if (!data) return failure(400, "Măsurătoare invalidă.");
    const place = data.stage || data.spot;
    return await write(() => store().setDoc(ref(collection, `${festival()}_${place}_${who.uid}`), { festival: festival(), ...data, at: store().serverTimestamp() })) || reply(201, {});
  });
  measured("energy", "energy", body => place(body.stage) && whole(body.value, 100) !== null ? { stage: body.stage, value: whole(body.value, 100) } : null);
  measured("sound", "soundReports", body => place(body.spot) && whole(body.score, 100) !== null ? { spot: body.spot, level: whole(body.level, 130), score: whole(body.score, 100) } : null);

  /* ---------------- Happy Hour ---------------- */
  vsApi.route("vouchers", async ({ method, id, action, body }) => {
    const { setDoc, updateDoc, serverTimestamp, Timestamp, getDocs } = store();
    if (method === "GET") {
      try { await recent("vouchers", "sentAt", 20); } catch { return failure(503, "Ofertele nu s-au putut încărca."); }
      return reply(200, docs("vouchers").map(v => ({ ...v, until: ms(v.until), sentAt: ms(v.sentAt) })).filter(v => v.active && v.until > Date.now()));
    }
    const who = me();
    if (!who) return failure(401, LOGIN);
    if (!id) {
      const percent = whole(body.percent, 50), minutes = whole(body.minutes, 120);
      if (!place(body.from) || !/^[a-zA-Z0-9-]{2,30}$/.test(body.to || "") || body.from === body.to || !percent || !minutes) return failure(400, "Alege zona aglomerată, barul liber, reducerea și durata.");
      const code = "VIBE" + lib.randomId(4).toUpperCase();
      return await write(() => setDoc(store().doc(col("vouchers")), { festival: festival(), from: body.from, to: body.to, toName: clean(body.toName, 60),
        title: clean(body.title, 80) || `-${percent}% la ${clean(body.toName, 50)}`, percent, code, until: Timestamp.fromMillis(Date.now() + minutes * 60e3), active: true,
        sentAt: serverTimestamp(), by: who.uid }), "Doar organizatorul trimite oferte.") || reply(201, { code });
    }
    if (action === "retract") return await write(() => updateDoc(ref("vouchers", id), { active: false })) || reply(200, {});
    if (action === "claim") return await write(() => setDoc(ref("vouchers", id, "claims", who.uid), { at: serverTimestamp() }), "Oferta a expirat.") || reply(200, {});
    if (action === "count") {
      try { return reply(200, { count: (await getDocs(col("vouchers", id, "claims"))).size }); } catch { return failure(403, "Doar organizatorul vede asta."); }
    }
    return failure(404, "Nu există.");
  });

  /* ---------------- Telefonul pierdut, auzit prin Bluetooth ----------------
     Telefonul tău are un cod Bluetooth întâmplător. Dacă îl declari pierdut, telefoanele cu aplicația care îl aud scriu
     unde l-au auzit; locul îl vezi doar tu. */
  vsApi.route("beacons", async ({ method, id, action, body }) => {
    const who = me();
    if (!who) return failure(401, LOGIN);
    const { getDocs, query, where, limit, setDoc, updateDoc, serverTimestamp } = store();
    const valid = /^[a-f0-9]{16}$/.test(id || "");
    try {
      if (method === "GET" && id === "lost") return reply(200, (await getDocs(query(col("beacons"), where("lost", "==", true), limit(300)))).docs.map(d => d.id));
      if (method === "GET") {
        const mine = await getDocs(query(col("beacons"), where("owner", "==", who.uid), limit(5)));
        return reply(200, await Promise.all(mine.docs.map(async d => ({ id: d.id, ...d.data(),
          sightings: (await getDocs(col("beacons", d.id, "sightings"))).docs.map(s => ({ ...s.data(), at: ms(s.data().at) })).sort((a, b) => b.at - a.at) }))));
      }
    } catch { return failure(503, "Nu am putut citi acum. Verifică internetul."); }
    if (!valid) return failure(400, "Cod invalid.");
    if (action === "seen") {
      const { lat, lon, accuracy } = body;
      if (![lat, lon, accuracy].every(Number.isFinite)) return failure(400, "Lipsește locul.");
      return await write(() => setDoc(ref("beacons", id, "sightings", who.uid), { lat, lon, accuracy: Math.round(accuracy), at: serverTimestamp() })) || reply(201, {});
    }
    if (action === "lost") return await write(() => updateDoc(ref("beacons", id), { lost: Boolean(body.lost), at: serverTimestamp() })) || reply(200, {});
    return await write(() => setDoc(ref("beacons", id), { owner: who.uid, label: clean(body.label, 40) || "Telefonul meu", lost: false, at: serverTimestamp() })) || reply(201, {});
  });
})();
