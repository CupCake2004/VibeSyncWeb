"use strict";

/* Perioadele festivalurilor: CÂND e ediția fiecăruia și ce poză are notificarea Momentului VibeSync.
     Beach, Please!   ediția e pe 7–11 iulie, în fiecare an (5 zile).
     NIBIRU           tot restul anului (stațiunea e deschisă tot anul).
   Se postează oricând, la festivalul ales în aplicație: poza îl ține minte (câmpul `festival`). Pozele vechi, fără câmp,
   aparțin festivalului din perioada în care au fost făcute (ziua lor, ora României): vezi ofPost(). Același fișier îl folosesc telefonul, site-ul, serverul (copiat în backend/functions/shared de
   scripts/copy-shared.cjs) și testele din backend/teste/perioade.test.cjs. Datele sunt „AAAA-LL-ZZ”, ca în momente.js. */
const vsPeriods = (() => {
  const shots = (base, names) => names.map(name => `assets/${base}/img/${name}-front.webp`);
  /* Festivalul cu `from`/`to` („LL-ZZ”, în fiecare an) are zilele lui; cel fără ele (NIBIRU) ține tot restul anului. */
  const FESTIVALS = {
    beach_please: { id: "beach_please", name: "Beach, Please!", from: "07-07", to: "07-11",
      photos: shots("macheta-bp", ["main_stage", "arena", "essence_stage", "space_theatre", "hype_play", "fun_park", "dinner_sky"]) },
    nibiru: { id: "nibiru", name: "NIBIRU",
      photos: shots("macheta-nibiru", ["central_stage", "arena", "beach", "planets", "beer_garden", "space_theatre", "fun_park"]) },
  };
  const DEFAULT = "nibiru";
  /* În engleză (backend/limba/limba.js), zilele și lunile vin direct traduse: „Joi” scurt și „Joi” întreg arată la fel. */
  const english = typeof vsLang !== "undefined" && vsLang.on;
  const MONTHS = english ? ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    : ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"];
  const WEEKDAYS = english ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["Dum", "Lun", "Mar", "Mie", "Joi", "Vin", "Sâm"];

  const pad = value => String(value).padStart(2, "0");
  const parts = date => date.split("-").map(Number);
  const valid = date => /^\d{4}-\d{2}-\d{2}$/.test(String(date || ""));
  const get = id => FESTIVALS[id] || FESTIVALS[DEFAULT];
  const within = (festival, date) => Boolean(festival.from) && date.slice(5) >= festival.from && date.slice(5) <= festival.to;
  const todayUtc = () => new Date().toISOString().slice(0, 10);
  function shift(date, step) {
    const [year, month, day] = parts(date);
    const next = new Date(Date.UTC(year, month - 1, day + step));
    return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
  }
  function hash(text) {
    let value = 2166136261;
    for (const char of String(text)) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
    return value;
  }

  /* Festivalul unei zile: cel care o are în perioada lui, altfel NIBIRU. */
  function festivalOn(date) {
    if (!valid(date)) return DEFAULT;
    return Object.values(FESTIVALS).find(festival => within(festival, date))?.id || DEFAULT;
  }
  /* Al cui festival e o poză: cel ales când a fost postată; la pozele vechi, cel din ziua lor. */
  const ofPost = (post, date) => FESTIVALS[post?.festival] ? post.festival : festivalOn(date);
  /* Se vede poza la festivalul ales? Cele demo (conturile „demo-…”, puse de echipă) se văd la amândouă. */
  const shows = (post, date, id) => String(post?.authorId || "").startsWith("demo-") || ofPost(post, date) === id;
  /* Anul ediției de arătat: ultima care a început până azi (pe 6 decembrie 2026: 2026, cu pozele ei; din 7 iulie 2027: 2027). */
  function edition(id, today = todayUtc()) {
    const festival = get(id), date = valid(today) ? today : todayUtc(), year = Number(date.slice(0, 4));
    return !festival.from || date.slice(5) >= festival.from ? year : year - 1;
  }
  /* Zilele fixe ale ediției (Beach, Please!: 5 zile) sau null, dacă festivalul ține tot restul anului. */
  function days(id, today) {
    const festival = get(id);
    if (!festival.from) return null;
    const year = edition(id, today), last = `${year}-${festival.to}`, list = [];
    for (let date = `${year}-${festival.from}`; date <= last && list.length < 60; date = shift(date, 1)) list.push(date);
    return list;
  }
  /* Ziua scrisă scurt, pentru căsuțe: { weekday: "Mar", day: 7, month: "iulie" }. */
  function label(date) {
    const [year, month, day] = parts(date);
    return { weekday: WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()], day, month: MONTHS[month - 1] };
  }
  /* „7–11 iulie” (sau „tot anul”, pentru NIBIRU). */
  function rangeText(id) {
    const festival = get(id);
    if (!festival.from) return "tot anul";
    const from = label(`2000-${festival.from}`), to = label(`2000-${festival.to}`);
    return from.month === to.month ? `${from.day}–${to.day} ${to.month}` : `${from.day} ${from.month} – ${to.day} ${to.month}`;
  }
  /* Poza notificării: alta în fiecare oră (aceeași pe toate telefoanele), din pozele festivalului. */
  function photoFor(id, key) {
    const photos = get(id).photos;
    return photos[hash(key) % photos.length];
  }

  /* Punctul de la final, fără să-l dubleze după „Beach, Please!”: sentence("… la Beach, Please!") nu mai adaugă „.”. */
  const sentence = text => /[.!?…]$/.test(text) ? text : text + ".";

  return { FESTIVALS, DEFAULT, get, festivalOn, ofPost, shows, edition, days, label, rangeText, photoFor, shift, sentence };
})();

if (typeof module !== "undefined") module.exports = vsPeriods;
