"use strict";

/* Backend Amintiri (Firestore + Storage): postările cu poza dublă (camera din spate + selfie), reacțiile FaceMoji
   (fața ta + un emoji), comentariile, ștergerea (autorul sau organizatorul) și Momentul VibeSync: o dată pe oră automat
   (backend/amintiri/momente.js), sau oricând îl pornește organizatorul; 2 minute ca să postezi.
     GET/POST /api/memories      POST /api/memories/<id>/like|react|comment|delete      GET/POST /api/moment
   Fișierele din Storage: memories/<uid>/<postare>.jpg (camera din spate) și memories/<uid>/<postare>-front.jpg (selfie).
   Regulile din backend/firebase/firestore.rules și storage.rules verifică tot ce se scrie.
   Pe server (backend/functions/src/amintiri.js): întârzierea se recalculează cu ora serverului, pozele unei postări
   șterse (și de organizator) dispar din Storage, iar autorul primește push la reacții și comentarii. */
(() => {
  const lib = vsApi.lib;
  const { live, reply, failure, iso, ms, clean, randomId, watch } = lib;
  const MAX_PHOTO = 4_000_000;
  /* Reacțiile FaceMoji: se salvează numele, emoji-ul îl pune aplicația (backend/amintiri/dual-photo.js). */
  const FACES = ["like", "smile", "wow", "love", "laugh", "bolt"];

  /* Cu bilet (passes/<uid>, backend/bilete/permis.js) sau organizator: tot feed-ul. Fără bilet: doar postările tale
     (regulile nu dau mai mult). Când se schimbă permisul, ascultătorul se repornește. */
  let mode = "";
  const watchPosts = async () => {
    const { collection, query, orderBy, limit, where } = lib.fb.store;
    const pass = window.vsPass ? await window.vsPass.check() : true;
    const uid = lib.fb.a.currentUser?.uid || "";
    const next = pass ? "all" : uid ? "own:" + uid : "none";
    if (mode && mode !== next) lib.unwatch("memories");
    mode = next;
    if (next === "none") { live.memories = { docs: [], offline: false, ready: Promise.resolve(), locked: true }; return; }
    await watch("memories", () => next === "all"
      ? query(collection(lib.fb.db, "memories"), orderBy("createdAt", "desc"), limit(300))
      : query(collection(lib.fb.db, "memories"), where("authorId", "==", uid), limit(300)));
    live.memories.locked = next !== "all";
  };
  window.addEventListener("vs-pass", () => { if (mode) watchPosts().catch(() => {}).finally(() => window.dispatchEvent(new CustomEvent("vs-live", { detail: { name: "memories" } }))); });
  const watchMoments = () => {
    const { collection, query, orderBy, limit } = lib.fb.store;
    return watch("moments", () => query(collection(lib.fb.db, "moments"), orderBy("startedAt", "desc"), limit(5)));
  };

  /* ---------------- Momentul VibeSync ---------------- */
  /* moments/<id>: momentele pornite de organizator și, de când rulează Cloud Functions, și cele automate (tickMoment). */
  const fromDoc = item => ({ id: item.id, startedAt: iso(item.startedAt),
    deadline: item.deadline ? iso(item.deadline) : new Date(ms(item.startedAt) + vsMoments.WINDOW).toISOString(),
    source: item.source === "auto" ? "auto" : "organizer" });
  async function currentMoment() {
    await watchMoments();
    const now = Date.now();
    const candidates = [vsMoments.latestAuto(now)];
    const latest = live.moments.docs[0];
    if (latest) candidates.push(fromDoc(latest));
    const moment = candidates.sort((a, b) => ms(b.startedAt) - ms(a.startedAt))[0];
    return { moment: { ...moment, active: now < ms(moment.deadline) }, next: vsMoments.nextWindow(now), serverNow: new Date(now).toISOString() };
  }
  async function momentById(id) {
    const auto = vsMoments.byId(id);
    if (auto) return auto;
    await watchMoments();
    const item = live.moments.docs.find(entry => entry.id === id);
    return item ? fromDoc(item) : null;
  }
  /* Organizatorul pornește momentul prin funcția startMoment (care trimite și notificarea push tuturor);
     fără funcții, se scrie direct documentul, ca înainte. */
  const startMoment = () => lib.server("startMoment", {}, { status: 201, direct: startMomentDirect });
  async function startMomentDirect() {
    const { collection, addDoc, serverTimestamp } = lib.fb.store;
    try {
      await addDoc(collection(lib.fb.db, "moments"), { startedAt: serverTimestamp(), source: "organizer", by: lib.fb.a.currentUser?.uid || "" });
    } catch (error) {
      if (error.code === "permission-denied") return failure(403, "Doar organizatorul pornește momentul.");
      throw error;
    }
    return reply(201, await currentMoment());
  }

  /* ---------------- Amintiri ---------------- */
  function publicPost(item) {
    const reactions = Object.entries(item.reactions || {})
      .filter(([, value]) => value && FACES.includes(value.kind))
      .map(([uid, value]) => ({ uid, kind: value.kind, face: value.face || "", name: value.name || "", at: value.at || "" }))
      .sort((a, b) => a.at.localeCompare(b.at));
    return { id: item.id, authorId: item.authorId, author: item.author, role: item.role, stage: item.stage, day: item.day,
      caption: item.caption, photo: item.photo, selfie: item.selfie || "", momentId: item.momentId || "", late: item.late || 0,
      festival: item.festival || "", createdAt: iso(item.createdAt), likes: item.likes || [], reactions, comments: item.comments || [] };
  }
  const signedIn = () => {
    const account = lib.fb.a.currentUser;
    const user = window.vsAuth?.user;
    return account && user && user.uid === account.uid ? { uid: account.uid, name: clean(user.name, 60), role: user.role } : null;
  };
  const isJpeg = value => {
    const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(value || ""));
    return Boolean(match) && match[1].length * 3 / 4 <= MAX_PHOTO;
  };

  /* Urcă o poză în Storage. Storage nu suprascrie fișiere: dacă a rămas una de la o încercare întreruptă, o șterge întâi. */
  async function put(path, dataUrl) {
    const { ref: fileRef, uploadString, getDownloadURL, deleteObject } = await lib.getStorage();
    const file = fileRef(lib.storage.s, path);
    try {
      await uploadString(file, dataUrl, "data_url", { contentType: "image/jpeg" });
    } catch (error) {
      if (error.code !== "storage/unauthorized") throw error;
      await deleteObject(file).catch(() => {});
      await uploadString(file, dataUrl, "data_url", { contentType: "image/jpeg" });
    }
    return getDownloadURL(file);
  }
  async function remove(path) {
    if (!path) return;
    const { ref: fileRef, deleteObject } = await lib.getStorage();
    await deleteObject(fileRef(lib.storage.s, path)).catch(() => {});
  }
  /* Poza cu selfie-ul lipit în colț (ca înainte), pentru când regulile din Firebase nu știu încă de selfie-ul separat. */
  async function compose(back, selfie) {
    const load = src => new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = src; });
    const [big, small] = await Promise.all([load(back), load(selfie)]);
    const canvas = document.createElement("canvas");
    canvas.width = big.naturalWidth; canvas.height = big.naturalHeight;
    const g = canvas.getContext("2d");
    g.drawImage(big, 0, 0);
    const w = Math.round(canvas.width * .3), h = Math.round(w * small.naturalHeight / small.naturalWidth);
    const x = Math.round(canvas.width * .035), r = Math.round(w * .12);
    g.save(); g.beginPath(); g.roundRect(x, x, w, h, r); g.clip(); g.drawImage(small, x, x, w, h); g.restore();
    g.lineWidth = Math.max(4, Math.round(canvas.width * .006)); g.strokeStyle = "#000";
    g.beginPath(); g.roundRect(x, x, w, h, r); g.stroke();
    return canvas.toDataURL("image/jpeg", .86);
  }

  async function createPost(body) {
    const me = signedIn();
    if (!me) return failure(401, "Intră în cont ca să postezi.");
    if (!isJpeg(body.image)) return failure(400, "Poza trebuie să fie JPEG, sub 4 MB.");
    const withSelfie = Boolean(body.selfie);
    if (withSelfie && !isJpeg(body.selfie)) return failure(400, "Selfie-ul trebuie să fie JPEG, sub 4 MB.");
    /* Feed prietenos (moderare.js): fără nuditate în poze și fără jigniri în text. */
    if (window.vsModeration) {
      const checked = await vsModeration.images([body.image, body.selfie]);
      if (!checked.ok) return failure(422, checked.reason);
      if (body.caption && !vsModeration.text(body.caption).ok) return failure(422, vsModeration.text(body.caption).reason);
    }
    const { doc, collection, setDoc, serverTimestamp } = lib.fb.store;
    const momentId = clean(body.momentId, 20);
    const moment = momentId ? await momentById(momentId) : null;
    /* La un moment, fiecare postează o singură dată: id-ul postării e momentul + contul. */
    const ref = moment ? doc(lib.fb.db, "memories", moment.id + "_" + me.uid) : doc(collection(lib.fb.db, "memories"));
    await watchPosts();
    if (moment && live.memories.docs.some(entry => entry.id === ref.id)) return failure(409, "Ai postat deja la momentul ăsta.");
    const base = `memories/${me.uid}/${ref.id}`;
    const [photo, selfie] = await Promise.all([put(base + ".jpg", body.image), withSelfie ? put(base + "-front.jpg", body.selfie) : ""]);
    const festival = body.festival === "nibiru" || body.festival === "beach_please" ? body.festival : "";
    const post = { ...(festival ? { festival } : {}), authorId: me.uid, author: me.name || "Participant", role: me.role === "organizer" ? "organizer" : "participant",
      stage: clean(body.stage, 20), day: clean(body.day, 4), caption: clean(body.caption, 300), photo, photoPath: base + ".jpg",
      ...(withSelfie ? { selfie, selfiePath: base + "-front.jpg" } : {}),
      momentId: moment ? moment.id : "", late: moment ? Math.max(0, Math.floor((Date.now() - ms(moment.deadline)) / 1000)) : 0,
      createdAt: serverTimestamp(), likes: [], reactions: {}, comments: [] };

    /* Contul poate apărea ca organizator doar în browser (Firebase îl vede participant): atunci pleacă ca participant. */
    const attempt = async data => {
      for (const version of data.role === "organizer" ? [data, { ...data, role: "participant" }] : [data]) {
        try { await setDoc(ref, version); return version; }
        catch (error) { if (error.code !== "permission-denied") throw error; }
      }
      return null;
    };
    let saved = await attempt(post);
    if (!saved) {
      /* Regulile publicate în Firebase sunt cele vechi (fără selfie separat și reacții): poza pleacă la fel ca înainte,
         cu selfie-ul lipit în colț. După `firebase deploy --only firestore:rules`, merge varianta nouă. */
      const legacy = { ...post };
      delete legacy.selfie; delete legacy.selfiePath; delete legacy.reactions; delete legacy.festival;
      if (withSelfie) {
        await remove(base + ".jpg");
        legacy.photo = await put(base + ".jpg", await compose(body.image, body.selfie));
        remove(base + "-front.jpg");
      }
      saved = await attempt(legacy);
      if (!saved) return failure(403, "Firebase nu a primit postarea. Ieși din cont, intră din nou și încearcă iar.");
    }
    const item = live.memories.docs.find(entry => entry.id === ref.id);
    return reply(201, publicPost(item || { id: ref.id, ...saved, createdAt: new Date() }));
  }

  async function postAction(id, action, body) {
    const me = signedIn();
    if (!me) return failure(401, "Intră în cont ca să postezi.");
    await watchPosts();
    const item = live.memories.docs.find(entry => entry.id === id);
    if (!item) return failure(404, "Postarea nu există.");
    const { doc, updateDoc, deleteDoc, arrayUnion, arrayRemove, deleteField } = lib.fb.store;
    const ref = doc(lib.fb.db, "memories", id);
    try {
      if (action === "like") {
        await updateDoc(ref, { likes: (item.likes || []).includes(me.uid) ? arrayRemove(me.uid) : arrayUnion(me.uid) });
      } else if (action === "react") {
        /* FaceMoji: o singură reacție pe cont; alta o înlocuiește, kind gol o șterge. */
        const kind = FACES.includes(body.kind) ? body.kind : "";
        const face = /^https:\/\/firebasestorage\.googleapis\.com\/\S+$/.test(String(body.face || "")) ? String(body.face).slice(0, 1000) : "";
        if (!kind && !(item.reactions || {})[me.uid]) return reply(200, publicPost(item));
        await updateDoc(ref, { [`reactions.${me.uid}`]: kind
          ? { kind, face, name: me.name || "Participant", at: new Date().toISOString() } : deleteField() });
      } else if (action === "comment") {
        const text = clean(body.text, 300);
        if (!text) return failure(400, "Scrie un comentariu.");
        const verdict = window.vsModeration?.text(text);
        if (verdict && !verdict.ok) return failure(422, verdict.reason);
        await updateDoc(ref, { comments: arrayUnion({ id: randomId(8), authorId: me.uid, author: me.name || "Participant",
          role: me.role === "organizer" ? "organizer" : "participant", text, at: new Date().toISOString() }) });
      } else if (action === "report") {
        /* Raportează: ajunge la organizator (pagina Organizator → Implicare), care poate șterge postarea. */
        const { setDoc, serverTimestamp } = lib.fb.store;
        await setDoc(doc(lib.fb.db, "memoryReports", id + "_" + me.uid), { post: id, by: me.uid, reason: clean(body.reason, 60) || "nepotrivit", at: serverTimestamp() });
        return reply(200, { reported: id });
      } else if (action === "delete") {
        /* Autorul își șterge postarea; organizatorul poate șterge orice postare (moderare). */
        if (me.uid !== item.authorId && me.role !== "organizer") return failure(403, "Poți șterge doar postările tale.");
        await deleteDoc(ref);
        if (me.uid === item.authorId) await Promise.all([remove(item.photoPath), remove(item.selfiePath)]);
        return reply(200, { deleted: id });
      } else {
        return failure(404, "Nu există.");
      }
    } catch (error) {
      if (error.code === "permission-denied") return failure(403, action === "delete"
        ? "Poți șterge doar postările tale. Contul de organizator trebuie să aibă rolul în Firebase."
        : action === "react" ? "Reacțiile FaceMoji pornesc după ce se publică regulile noi în Firebase." : "Nu ai voie să faci asta.");
      throw error;
    }
    const next = live.memories.docs.find(entry => entry.id === id);
    return reply(200, publicPost(next || item));
  }

  vsApi.route("moment", async ({ method }) => method === "GET" ? reply(200, await currentMoment()) : startMoment());
  vsApi.route("memories", async ({ method, id, action, body }) => {
    if (method === "GET") {
      try { await watchPosts(); } catch (error) { if (error.code === "permission-denied") return failure(403, "Feed-ul e doar pentru cei cu bilet."); throw error; }
      const list = [...live.memories.docs].sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      return live.memories.offline && !list.length ? failure(503, "Fără legătură cu Firebase.") : reply(200, list.map(publicPost));
    }
    return id ? postAction(id, action, body) : createPost(body);
  });
})();
