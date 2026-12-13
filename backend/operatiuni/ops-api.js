"use strict";

/* Datele comune ale celor patru aplicații (participant, Android, staff, organizator), în Firebase:
     ops/<festival>_<fel>   ce publică organizatorul: stare (panoul oficial), transport (shuttle și parcare), bis (votul),
                            ture (planul staff-ului), resurse (apă și stocuri), lumini (avertizări), jurnal (operațiuni)
     opsVotes/<vot>_<uid>   un vot pe cont pentru bis
     opsRequests/<id>       cereri de la participanți și staff: assist (asistență la intrare), signal (proba de semnal),
                            squadpick (prioritățile găștii), scan (o scanare de bilet la poartă), handover (predarea turei),
                            check (verificările la deschidere), count (intrările numărate la poartă)
   Regulile: backend/firebase/firestore.rules. Ultima valoare primită se păstrează pe telefon, ca să se vadă și fără semnal.
   Tot aici: distanța de mers între două locuri de pe machetă (walk), folosită de uneltele de drum. */
window.vsOps = (() => {
  const festival = () => { try { return localStorage.getItem("vibesync-festival") === "nibiru" ? "nibiru" : "beach_please"; } catch { return "beach_please"; } };
  const fb = async () => { await window.vsAuth?.ready; const base = window.vsAuth?.firebase; if (!base) throw new Error("Nu ai conexiune la serverul festivalului."); return base; };
  const uid = () => window.vsAuth?.user?.uid || "";
  const keep = (key, value) => { try { localStorage.setItem("vs-ops-" + key, JSON.stringify(value)); } catch {} };
  const kept = key => { try { return JSON.parse(localStorage.getItem("vs-ops-" + key)); } catch { return null; } };
  const ms = value => value?.toMillis ? value.toMillis() : Number(value) || 0;
  const plain = data => data ? JSON.parse(JSON.stringify(data, (key, value) => value?.toMillis ? value.toMillis() : value)) : null;

  /* Ce a publicat organizatorul: fn(date, deCând) imediat din memorie, apoi la fiecare schimbare. */
  function watch(kind, fn) {
    const key = festival() + "_" + kind;
    const old = kept(key);
    if (old) fn(old.data, old.at, true);
    let stop = () => {}, dead = false, heard = Boolean(old);
    /* Fără răspuns în 5 secunde (fără semnal), pagina arată ce știe: nimic anunțat. */
    const quiet = setTimeout(() => { if (!heard && !dead) fn(null, 0, true); }, 5000);
    fb().then(base => {
      if (dead) return;
      const { doc, onSnapshot } = base.store;
      stop = onSnapshot(doc(base.db, "ops", key), snap => {
        heard = true;
        const data = plain(snap.data()) || null, at = data?.at || 0;
        keep(key, { data, at });
        fn(data, at, false);
      }, () => { if (!heard) { heard = true; fn(null, 0, true); } });
    }).catch(() => { if (!heard) { heard = true; fn(null, 0, true); } });
    return () => { dead = true; clearTimeout(quiet); stop(); };
  }
  async function publish(kind, data) {
    const base = await fb(), { doc, setDoc, serverTimestamp } = base.store;
    await setDoc(doc(base.db, "ops", festival() + "_" + kind), { ...data, festival: festival(), by: uid(), at: serverTimestamp() });
  }
  async function vote(id, choice) {
    if (!uid()) throw new Error("Intră în cont ca să votezi.");
    const base = await fb(), { doc, setDoc, serverTimestamp } = base.store;
    await setDoc(doc(base.db, "opsVotes", id + "_" + uid()), { vote: id, choice, uid: uid(), at: serverTimestamp() });
  }
  function votes(id, fn) {
    let stop = () => {}, dead = false;
    fb().then(base => {
      if (dead || !uid()) return;
      const { collection, query, where, onSnapshot } = base.store;
      stop = onSnapshot(query(collection(base.db, "opsVotes"), where("vote", "==", id)), snap => {
        const count = {}; let mine = "";
        snap.docs.forEach(item => { const v = item.data(); count[v.choice] = (count[v.choice] || 0) + 1; if (v.uid === uid()) mine = v.choice; });
        fn(count, mine);
      }, () => {});
    }).catch(() => {});
    return () => { dead = true; stop(); };
  }
  async function request(kind, data) {
    if (!uid()) throw new Error("Intră în cont ca să trimiți.");
    const base = await fb(), { collection, addDoc, serverTimestamp } = base.store;
    const ref = await addDoc(collection(base.db, "opsRequests"), { ...data, kind, uid: uid(), festival: festival(), status: "nou", at: serverTimestamp() });
    return ref.id;
  }
  /* Cererile de un fel; mine = doar ale mele (participantul nu le vede pe ale altora la asistență). */
  function requests(kind, fn, { mine = false } = {}) {
    let stop = () => {}, dead = false;
    fb().then(base => {
      if (dead || !uid()) return;
      const { collection, query, where, onSnapshot } = base.store;
      const parts = [where("kind", "==", kind), where("festival", "==", festival())];
      if (mine) parts.push(where("uid", "==", uid()));
      stop = onSnapshot(query(collection(base.db, "opsRequests"), ...parts), snap => {
        fn(snap.docs.map(item => ({ id: item.id, ...plain(item.data()), at: ms(item.data().at) })).sort((a, b) => b.at - a.at));
      }, () => fn(null));
    }).catch(() => fn(null));
    return () => { dead = true; stop(); };
  }
  async function setRequest(id, changes) {
    const base = await fb(), { doc, updateDoc, serverTimestamp } = base.store;
    await updateDoc(doc(base.db, "opsRequests", id), { ...changes, by: uid(), handledAt: serverTimestamp() });
  }

  /* Mersul pe jos între două locuri de pe machetă (1920 × 1086 px ≈ 900 × 510 m), 75 m pe minut, plus aglomerația. */
  const spots = () => (typeof festivalSpots !== "undefined" ? festivalSpots.spots : {}) || {};
  function meters(a, b) {
    const one = spots()[a], two = spots()[b];
    if (!one || !two) return 0;
    return Math.hypot((one.x - two.x) * 9, (one.y - two.y) * 5.1);
  }
  function walk(a, b, crowd = 0) {
    if (a === b) return 0;
    const model = typeof festivalModel !== "undefined" ? festivalModel : null;
    const route = model?.stages[a] && model.stages[b] ? model.routeBetween(a, b) : null;
    const base = route ? route.base : Math.max(1, Math.round(meters(a, b) / 75));
    return base + Math.round(crowd / 25);
  }
  const ago = at => { const m = Math.round((Date.now() - ms(at)) / 60000); return !at ? "" : m < 1 ? "acum" : m < 60 ? `acum ${m} min` : `acum ${Math.round(m / 60)} h`; };

  return { festival, watch, publish, vote, votes, request, requests, setRequest, walk, meters, spots, ago, ms, uid };
})();
