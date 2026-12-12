"use strict";

/* Backend aglomerație (Firestore, colecția occupancy) și Pulsul festivalului.
     GET /api/occupancy      POST /api/occupancy/<zonă>      GET /api/pulse */
(() => {
  const lib = vsApi.lib;
  const { live, reply, failure, iso, ms, watch, model } = lib;
  const watchOccupancy = () => {
    const { collection } = lib.fb.store;
    return watch("occupancy", () => collection(lib.fb.db, "occupancy"));
  };

  /* ---------------- Ocuparea zonelor ----------------
     occupancy/<zonă>: { crowd (0–100), updatedAt, source: "organizer" | "sensor", by }.
     În realitate valorile vin de la contoarele de la intrările în zone (brățări RFID scanate la porțile zonei, camere care
     numără, senzori Wi-Fi/BLE), printr-o funcție de server cu Admin SDK; în prototip le poate pune organizatorul din panou.
     Zonele fără valoare live rămân la estimarea din festival.js (source: "estimare"). */
  async function occupancyNow() {
    let docs = [];
    try { await watchOccupancy(); docs = live.occupancy?.docs || []; } catch { docs = []; }
    const base = model()?.zones || {};
    const festival = model()?.festival || "beach_please";
    const result = {};
    for (const [id, zone] of Object.entries(base)) {
      const item = docs.find(entry => entry.id === festival + "_" + id && Number.isInteger(entry.crowd))
        || (festival === "beach_please" ? docs.find(entry => entry.id === id && Number.isInteger(entry.crowd)) : null);
      const age=item?Date.now()-ms(item.updatedAt):Infinity;
      const fresh=item&&!live.occupancy?.offline&&Number.isFinite(age)&&age>=-60000&&age<=20*60*1000;
      result[id] = fresh ? { crowd: item.crowd, source: item.source || "organizer", updatedAt: iso(item.updatedAt), cached:false }
        : { crowd: zone.crowd, source: "estimare", updatedAt: "", ...(item?{lastCrowd:item.crowd,lastUpdatedAt:iso(item.updatedAt),cached:true}: {}) };
    }
    return result;
  }
  /* Prin funcția setOccupancy (senzorii scriu prin occupancySensor); direct, dacă funcțiile nu răspund. */
  async function setOccupancy(zone, body) {
    if (!(model()?.zones || {})[zone]) return failure(404, "Zona nu există.");
    const festival = model()?.festival || "beach_please";
    const saved = await lib.server("setOccupancy", { zone, crowd: body.crowd, festival }, { direct: () => setOccupancyDirect(zone, body) });
    return saved.ok ? reply(200, await occupancyNow()) : saved;
  }
  async function setOccupancyDirect(zone, body) {
    const crowd = Math.round(Number(body.crowd));
    if (!Number.isFinite(crowd) || crowd < 0 || crowd > 100) return failure(400, "Ocuparea e între 0 și 100.");
    const { doc, setDoc, serverTimestamp } = lib.fb.store;
    try {
      await setDoc(doc(lib.fb.db, "occupancy", (model()?.festival || "beach_please") + "_" + zone), { crowd, updatedAt: serverTimestamp(), source: "organizer", by: lib.fb.a.currentUser?.uid || "" });
    } catch (error) {
      if (error.code === "permission-denied") return failure(403, "Doar organizatorul actualizează ocuparea.");
      throw error;
    }
    return reply(200, await occupancyNow());
  }

  /* ---------------- Pulsul festivalului ----------------
     Calculat dintr-un singur loc pentru site, telefon și panou: programul serii (cu modificările trimise în body.updates și
     concertul-surpriză activ) și ocuparea live. body.demand ("light" | "normal" | "peak") e doar pentru simularea din panou. */
  async function pulse(body) {
    const M = model();
    if (!M) return failure(500, "Lipsește programul festivalului.");
    await (lib.surprise?.watch() || Promise.resolve()).catch(() => {});
    const occupancy = await occupancyNow();
    const shift = body.demand === "peak" ? 14 : body.demand === "light" ? -25 : 0;
    const zones = Object.fromEntries(Object.entries(occupancy).map(([id, item]) =>
      [id, { ...item, crowd: Math.max(0, Math.min(100, item.crowd + (item.source === "estimare" ? shift : 0))) }]));
    const shows = M.showsWith(body.updates && typeof body.updates === "object" ? body.updates : {}, (lib.surprise?.current() || null));
    const concerts = shows.filter(show => !show.cancelled);
    const liveStages = [...new Set(concerts.filter(show => show.status === "live").map(show => show.stage))];
    const values = Object.values(zones).map(item => item.crowd);
    const average = values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
    const [busiestId] = Object.entries(zones).sort(([, a], [, b]) => b.crowd - a.crowd)[0] || [""];
    /* Zona de public a fiecărei scene: cea mai plină dintre ele (scena principală are General și Golden Circle). */
    const stageOfZone = id => Object.keys(M.stages).find(stage => M.stages[stage].zones.includes(id)) || "";
    const busiestStage = Object.keys(M.stages).map(stage => [stage, Math.max(...M.stages[stage].zones.map(id => zones[id]?.crowd || 0))])
      .sort((a, b) => b[1] - a[1])[0];
    const next = concerts.filter(show => M.minutes(show.start) > M.minutes(M.clock)).sort((a, b) => a.start.localeCompare(b.start))[0] || null;
    return reply(200, {
      clock: M.clock,
      activeStages: liveStages.length, totalStages: Object.keys(M.stages).length, liveStages,
      concertsTonight: concerts.length, finished: concerts.filter(show => show.status === "finished").length,
      averageOccupancy: average,
      busiest: { zone: busiestId, stage: stageOfZone(busiestId), crowd: zones[busiestId]?.crowd || 0 },
      busiestStage: { stage: busiestStage[0], crowd: busiestStage[1] },
      next: next && { id: next.id, name: next.name, stage: next.stage, start: next.start },
      zones, live: Object.values(occupancy).some(item => item.source !== "estimare" && !item.cached),
      surprise: (lib.surprise?.current() || null),
    });
  }


  vsApi.route("occupancy", async ({ method, id, body }) => method === "GET" ? reply(200, await occupancyNow()) : setOccupancy(id, body));
  vsApi.route("pulse", async ({ body }) => pulse(body));
})();
