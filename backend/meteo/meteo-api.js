"use strict";

/* Backend vreme și alerte meteo.
     GET  /api/weather                    { forecast, alert } — prognoza (Open-Meteo, ținută 10 minute) și alerta activă
     POST /api/weather                    organizatorul trimite o alertă { kind, level, title, text, stages }
     POST /api/weather/<id>/retract       organizatorul o retrage
   weatherAlerts/<id>: { kind, level, title, text, stages: [scene oprite], active, sentAt, by }. O singură alertă e activă.
   Trimiterea trece prin funcțiile sendWeatherAlert / retractWeatherAlert (cu push la toți); dacă nu răspund, se scrie
   direct în Firestore, cu regulile din firestore.rules. Calculul și textele: backend/meteo/meteo.js. */
(() => {
  const lib = vsApi.lib;
  const { live, reply, failure, iso, clean, watch } = lib;
  const KEY = "vibesync-weather";
  const TTL = 10 * 60 * 1000;
  const STAGES = ["main", "orbit", "neon", "deck", "arena", "chevron"];
  let cache = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } })();
  let pending = null;

  const watchAlerts = () => {
    const { collection, query, orderBy, limit } = lib.fb.store;
    return watch("weatherAlerts", () => query(collection(lib.fb.db, "weatherAlerts"), orderBy("sentAt", "desc"), limit(5)));
  };
  const publicAlert = item => item ? { id: item.id, kind: item.kind, level: item.level, title: item.title, text: item.text || "",
    stages: item.stages || [], sentAt: iso(item.sentAt) } : null;
  const currentAlert = () => publicAlert((live.weatherAlerts?.docs || []).find(item => item.active));

  /* Prognoza: din memorie dacă are sub 10 minute, altfel de la Open-Meteo (doar coordonatele festivalului). */
  async function forecast() {
    const hour = (() => { const slot = vsMoments.slot(Date.now()); return `${slot.date}T${vsMoments.pad(slot.hour)}`; })();
    if (cache && Date.now() - cache.at < TTL) return vsWeather.parse(cache.data, hour);
    const signal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined;
    pending ||= fetch(vsWeather.url(), { cache: "no-store", signal }).then(response => response.ok ? response.json() : Promise.reject(response.status))
      .then(data => { cache = { at: Date.now(), data }; try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch {} return data; })
      .finally(() => { pending = null; });
    try { return vsWeather.parse(await pending, hour); }
    catch { return cache ? { ...vsWeather.parse(cache.data, hour), stale: true } : null; }
  }

  window.vsWeatherForecast = forecast;

  function check(body) {
    const kind = vsWeather.KINDS[body.kind] ? body.kind : "other";
    const level = vsWeather.LEVELS[body.level] ? body.level : "atentie";
    const title = clean(body.title, 60) || vsWeather.KINDS[kind].title;
    const text = clean(body.text, 240);
    const stages = (Array.isArray(body.stages) ? body.stages : []).filter(id => STAGES.includes(id)).slice(0, 6);
    return { kind, level, title, text, stages };
  }
  const send = body => lib.server("sendWeatherAlert", check(body), { status: 201, direct: () => sendDirect(check(body)) });
  const retract = id => lib.server("retractWeatherAlert", { id }, { direct: () => retractDirect(id) });
  async function sendDirect(alert) {
    const { collection, doc, writeBatch, serverTimestamp } = lib.fb.store;
    await watchAlerts().catch(() => {});
    const batch = writeBatch(lib.fb.db);
    for (const item of (live.weatherAlerts?.docs || []).filter(entry => entry.active)) batch.update(doc(lib.fb.db, "weatherAlerts", item.id), { active: false });
    const ref = doc(collection(lib.fb.db, "weatherAlerts"));
    batch.set(ref, { ...alert, active: true, sentAt: serverTimestamp(), by: lib.fb.a.currentUser?.uid || "" });
    try { await batch.commit(); }
    catch (error) {
      if (error.code === "permission-denied") return failure(403, "Doar organizatorul trimite alerte meteo.");
      throw error;
    }
    return reply(201, { alert: currentAlert() || { id: ref.id, ...alert, sentAt: new Date().toISOString() } });
  }
  async function retractDirect(id) {
    const { doc, updateDoc } = lib.fb.store;
    try { await updateDoc(doc(lib.fb.db, "weatherAlerts", id), { active: false }); }
    catch (error) { return failure(error.code === "permission-denied" ? 403 : 404, "Alerta nu s-a putut retrage."); }
    return reply(200, { alert: null });
  }

  vsApi.route("weather", async ({ method, id, action, body }) => {
    if (method === "GET") {
      const [weather] = await Promise.all([forecast(), watchAlerts().catch(() => {})]);
      return reply(200, { forecast: weather, alert: currentAlert(), risks: vsWeather.risks(weather) });
    }
    return id && action === "retract" ? retract(id) : send(body);
  });
})();
