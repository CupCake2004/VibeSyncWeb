"use strict";

/* Cozile live: cât stai la bar, la mâncare, la toalete, la apă, la reîncărcarea cashless, la merch și la intrări.
   De unde vine valoarea, în ordinea încrederii:
     1. organizator / senzor (queues/<loc>, cel mult 20 de minute vechime);
     2. participanții: „Cât ai stat la coadă?” (queueReports/<loc>_<uid>), mediana rapoartelor din ultimele 20 de minute;
     3. estimarea demo a locului (marcată „estimare”).
   Cea mai bună alegere de lângă tine = drumul până acolo + coada.
   Funcții pure: le folosesc telefonul (backend/cozi/cozi-telefon.js), panoul organizatorului, api-ul și testele
   (backend/teste/cozi.test.cjs). x și y sunt procente pe macheta festivalului, ca în backend/harta/spots.js. */
const vsQueues = (() => {
  const KINDS = {
    bar: { name: "Bar", plural: "Baruri", icon: "music" },
    food: { name: "Mâncare", plural: "Mâncare", icon: "food" },
    toilet: { name: "Toalete", plural: "Toalete", icon: "door" },
    water: { name: "Apă gratuită", plural: "Apă gratuită", icon: "water" },
    topup: { name: "Cashless", plural: "Reîncărcare cashless", icon: "wallet" },
    merch: { name: "Merch", plural: "Merch", icon: "sparkle" },
    gate: { name: "Intrare", plural: "Intrări", icon: "ticket" },
  };
  const FRESH = 20 * 60 * 1000;
  const CHOICES = [[3, "Sub 5 min"], [8, "5–10 min"], [15, "10–20 min"], [25, "Peste 20 min"]];
  /* Locurile cu coadă (pozițiile sunt demonstrative, pe macheta fiecărui festival). */
  const BEACH = [
    { id: "bar-main", kind: "bar", name: "Barul de la Beach, Please! Stage", x: 29, y: 57, base: 9 },
    { id: "bar-arena", kind: "bar", name: "Barul Beach Arena", x: 50, y: 54, base: 6 },
    { id: "bar-essence", kind: "bar", name: "Barul Essence", x: 73, y: 25, base: 4 },
    { id: "food-corner", kind: "food", name: "Food Corner", x: 56, y: 31, base: 11 },
    { id: "food-south", kind: "food", name: "Food trucks de pe faleză", x: 84, y: 40, base: 6 },
    { id: "wc-west", kind: "toilet", name: "Toaletele de vest", x: 19, y: 75, base: 6 },
    { id: "wc-center", kind: "toilet", name: "Toaletele din centru", x: 46, y: 44, base: 9 },
    { id: "wc-east", kind: "toilet", name: "Toaletele de est", x: 81, y: 59, base: 3 },
    { id: "water-center", kind: "water", name: "Apă gratuită, centru", x: 42, y: 61, base: 2 },
    { id: "topup", kind: "topup", name: "Reîncărcare cashless", x: 62, y: 51, base: 5 },
    { id: "merch", kind: "merch", name: "Merch oficial", x: 67, y: 45, base: 8 },
    { id: "gate-fast", kind: "gate", name: "Intrarea Fast Lane", x: 88, y: 76, base: 9 },
    { id: "gate-north", kind: "gate", name: "Intrarea de nord", x: 26, y: 10, base: 4 },
  ];
  const NIBIRU = BEACH.map(place => ({ ...place, ...({
    "food-corner": { x: 38, y: 28 }, "bar-main": { x: 28, y: 56, name: "Barul de la scena principală" }, "bar-arena": { name: "Barul NIBIRU Arena" }, "gate-fast": { x: 86.5, y: 78, name: "Intrarea principală" },
    "food-south": { x: 83, y: 44 }, "wc-center": { x: 47, y: 44 }, "bar-essence": { x: 72, y: 25 },
  })[place.id] }));
  const places = festival => festival === "nibiru" ? NIBIRU : BEACH;

  const ms = value => value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : new Date(value || 0).getTime();
  const median = list => {
    const sorted = [...list].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
  };
  function hash(text) {
    let value = 2166136261;
    for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
    return value;
  }
  /* Estimarea demo: valoarea de bază a locului, care se mișcă puțin la fiecare 10 minute (ca să pară vie, dar
     aceeași pe toate telefoanele) și crește cu fluxul de public (demand: light | normal | peak). */
  function guess(place, now, demand = "normal") {
    const bucket = Math.floor(now / 600000);
    const wobble = hash(place.id + ":" + bucket) % 5 - 2;
    const factor = demand === "peak" ? 1.5 : demand === "light" ? .6 : 1;
    return Math.max(0, Math.round(place.base * factor + wobble));
  }

  /* official: { loc: { minutes, updatedAt, source } }; reports: [{ place, minutes, at }]. */
  function estimate({ festival = "beach_please", official = {}, reports = [], now = Date.now(), demand = "normal" } = {}) {
    return places(festival).map(place => {
      const set = official[place.id];
      if (set && Number.isFinite(set.minutes) && now - ms(set.updatedAt) <= FRESH) {
        return { ...place, minutes: set.minutes, source: set.source === "sensor" ? "sensor" : "organizer", reports: 0, updatedAt: ms(set.updatedAt) };
      }
      const recent = reports.filter(item => item.place === place.id && Number.isFinite(item.minutes) && now - ms(item.at) <= FRESH && ms(item.at) <= now + 60000);
      if (recent.length) {
        return { ...place, minutes: median(recent.map(item => item.minutes)), source: "participants", reports: recent.length,
          updatedAt: Math.max(...recent.map(item => ms(item.at))) };
      }
      return { ...place, minutes: guess(place, now, demand), source: "estimare", reports: 0, updatedAt: 0 };
    });
  }
  /* Minute de mers între două puncte de pe machetă (macheta are cam 1,2 km lățime; lățimea e de 1,77 ori înălțimea). */
  const walk = (from, to) => from && to ? Math.max(1, Math.round(Math.hypot((to.x - from.x) * 1.77, to.y - from.y) * .12)) : 0;
  /* Cele mai bune locuri de un fel, de lângă tine: drumul + coada, cel mai mic primul. */
  function nearest(list, from, kind) {
    return list.filter(place => !kind || place.kind === kind)
      .map(place => ({ ...place, walk: walk(from, place), total: walk(from, place) + place.minutes }))
      .sort((a, b) => a.total - b.total || a.minutes - b.minutes);
  }
  function level(minutes) {
    return minutes <= 5 ? { id: "low", label: "Mică", color: "#86eac1" }
      : minutes <= 12 ? { id: "mid", label: "Medie", color: "#f6c981" } : { id: "high", label: "Mare", color: "#ff9ba7" };
  }
  const sourceText = item => item.source === "organizer" ? "de la organizator" : item.source === "sensor" ? "de la senzori"
    : item.source === "participants" ? `din ${item.reports} ${item.reports === 1 ? "raport" : "rapoarte"} ale participanților` : "estimare";

  return { KINDS, CHOICES, FRESH, places, estimate, nearest, walk, level, sourceText, median };
})();

if (typeof module !== "undefined") module.exports = vsQueues;
