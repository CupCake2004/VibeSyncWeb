"use strict";

/* Backend remindere (Firestore, colecția reminders): reminderele contului tău, ca serverul să trimită push la ora reală.
     POST /api/reminders            { items: [{ id, name, stage, stageName, start, leaveMin, walk, lead }] } — le pune pe ale serii
     POST /api/reminders/test       un reminder de probă peste un minut (pentru demo)
   reminders/<uid>_<concert>: { uid, show, name, stage, stageName, start, walk, lead, at, sent } — at e ora reală (azi, ora
   României) la care trebuie să pleci; funcția tickReminders (backend/functions/src/remindere.js) trimite push-ul și pune
   sent: true. Doar reminderele viitoare se scriu; cele pentru concerte scoase din program se șterg.
   Cu aplicația deschisă, telefonul nu așteaptă serverul: la ora plecării trimite evenimentul "vs-reminder" (vezi schedule). */
(() => {
  const lib = vsApi.lib;
  const { reply, failure, clean } = lib;
  const ID = /^[a-z0-9-]{1,40}$/;
  const timers = new Map();
  const me = () => lib.fb.a.currentUser?.uid || "";
  const today = () => vsMoments.slot(Date.now()).date;

  /* Ora plecării, ca moment real: azi, la ora din program. Ce a trecut deja nu mai primește reminder. */
  const realAt = item => vsReminders.at(today(), item.leaveMin);

  /* Cu aplicația deschisă: la ora plecării pagina primește "vs-reminder" (o notificare apare și fără server). */
  function arm(item) {
    clearTimeout(timers.get(item.id));
    timers.delete(item.id);
    const wait = (item.atMs || realAt(item)) - Date.now();
    if (wait <= 0 || wait > 12 * 3600 * 1000) return;
    timers.set(item.id, setTimeout(() => {
      timers.delete(item.id);
      window.dispatchEvent(new CustomEvent("vs-reminder", { detail: item }));
    }, wait));
  }
  /* Reminderele serii: cele scoase din program își pierd ceasul (cel de probă rămâne). */
  function schedule(items) {
    for (const [key, timer] of timers) if (key !== "test" && !items.some(item => item.id === key)) { clearTimeout(timer); timers.delete(key); }
    items.forEach(arm);
  }

  async function sync(body) {
    const items = (Array.isArray(body.items) ? body.items : []).filter(item => ID.test(String(item.id || "")) && Number.isFinite(item.leaveMin));
    const now = Date.now();
    const future = items.filter(item => realAt(item) > now + 30000);
    schedule(future);
    const uid = me();
    if (!uid) return reply(200, { saved: 0, local: future.length });
    const { collection, query, where, getDocs, writeBatch, doc, Timestamp } = lib.fb.store;
    const batch = writeBatch(lib.fb.db);
    const keep = new Set(future.map(item => `${uid}_${item.id}`));
    try {
      const old = await getDocs(query(collection(lib.fb.db, "reminders"), where("uid", "==", uid)));
      old.docs.forEach(item => { if (!keep.has(item.id) && !item.id.endsWith("_test")) batch.delete(item.ref); });
    } catch { /* prima dată sau fără rețea: doar scriem */ }
    for (const item of future) {
      batch.set(doc(lib.fb.db, "reminders", `${uid}_${item.id}`), {
        uid, show: item.id, name: clean(item.name, 60), stage: clean(item.stage, 20), stageName: clean(item.stageName, 60),
        start: clean(item.start, 5), walk: Math.max(0, Math.round(item.walk || 0)), lead: Math.max(0, Math.round(item.lead || 0)),
        at: Timestamp.fromMillis(realAt(item)), sent: false,
      });
    }
    try { await batch.commit(); }
    catch (error) { return failure(error.code === "permission-denied" ? 403 : 503, "Reminderele nu s-au salvat pe server."); }
    return reply(200, { saved: future.length });
  }

  /* Reminderul de probă: peste un minut, ca să vezi notificarea (și cu aplicația închisă, dacă push-ul e pornit). */
  async function test(body) {
    const atMs = Date.now() + 60000;
    const item = { id: "test", name: clean(body.name, 60) || "Concertul tău", stage: clean(body.stage, 20) || "main",
      stageName: clean(body.stageName, 60) || "scena principală", start: clean(body.start, 5), walk: Math.round(body.walk || 3), lead: 0, atMs, test: true };
    arm(item);
    const uid = me();
    if (uid) {
      const { doc, setDoc, Timestamp } = lib.fb.store;
      try {
        await setDoc(doc(lib.fb.db, "reminders", `${uid}_test`), { uid, show: "test", name: item.name, stage: item.stage,
          stageName: item.stageName, start: item.start, walk: item.walk, lead: 0, at: Timestamp.fromMillis(atMs), sent: false });
      } catch { /* rămâne doar notificarea de pe telefon */ }
    }
    return reply(201, { at: new Date(atMs).toISOString() });
  }

  vsApi.route("reminders", async ({ id, body }) => {
    if (id === "test") return test(body);
    return sync(body);
  });
})();
