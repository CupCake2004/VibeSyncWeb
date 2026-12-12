"use strict";

/* Programul Momentului VibeSync: O DATĂ PE ORĂ, la un minut ales la întâmplare, toți primesc alerta și au 2 minute
   să posteze poza dublă (camera din spate + selfie). Minutul e același pe toate telefoanele: se calculează din dată și
   oră (ora României), fără server. Organizatorul mai poate porni un moment oricând (amintiri-api.js → Firestore).
   Tot aici sunt formatele comune (1:47, „12 min târziu”, „acum 5 min”), ca telefonul și site-ul să scrie la fel.
   Funcții pure: le folosesc amintiri-api.js, telefonul, site-ul și testele din backend/teste/momente.test.cjs. */
const vsMoments = (() => {
  const ZONE = "Europe/Bucharest";
  const WINDOW = 2 * 60 * 1000;          /* 2 minute ca să faci poza */
  const HOUR = 3600 * 1000;
  const LATE_STAMP = 10 * 60;            /* de la 10 minute întârziere, poza primește ștampila „TÂRZIU” */
  const LEGACY_HOURS = [14, 23];         /* momentele vechi, de o dată pe zi (id „auto-AAAA-LL-ZZ”) */

  const pad = value => String(value).padStart(2, "0");
  const iso = at => new Date(at).toISOString();
  const wallParts = at => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(at)).map(part => [part.type, part.value]));
  function zoneOffset(at) {
    const p = wallParts(at);
    return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(at / 1000) * 1000;
  }
  /* Ziua și ora din România pentru un moment de timp: { date: "2026-12-04", hour: 21 }. */
  function slot(at) {
    const p = wallParts(at);
    return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
  }
  /* Începutul unei ore din România (de exemplu 2026-12-04, ora 21) ca timestamp. */
  function hourStart(date, hour) {
    const [year, month, day] = date.split("-").map(Number);
    const wall = Date.UTC(year, month - 1, day, hour);
    return wall - zoneOffset(wall - zoneOffset(wall));
  }
  function hash(text) {
    let value = 2166136261;
    for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
    return value;
  }
  const idFor = ({ date, hour }) => `auto-${date}-${pad(hour)}`;

  /* Momentul automat al unei ore: începe între :00 și :58, ca cele 2 minute să încapă în aceeași oră. */
  function autoMoment(date, hour) {
    const start = hourStart(date, hour) + (hash(`vibesync-moment-${date}-${pad(hour)}`) % (3600 - WINDOW / 1000)) * 1000;
    return { id: idFor({ date, hour }), startedAt: iso(start), deadline: iso(start + WINDOW), source: "auto" };
  }
  /* Momentele vechi, de o dată pe zi: le mai citim ca să calculăm corect întârzierea postărilor de atunci. */
  function legacyMoment(date) {
    const wall = hourStart(date, LEGACY_HOURS[0]);
    const start = wall + (hash("vibesync-moment-" + date) % ((LEGACY_HOURS[1] - LEGACY_HOURS[0]) * 3600)) * 1000;
    return { id: "auto-" + date, startedAt: iso(start), deadline: iso(start + WINDOW), source: "auto" };
  }
  function byId(id) {
    const match = /^auto-(\d{4}-\d{2}-\d{2})(?:-(\d{2}))?$/.exec(String(id || ""));
    if (!match) return null;
    return match[2] ? autoMoment(match[1], +match[2]) : legacyMoment(match[1]);
  }
  /* Ultimul moment automat care a început: cel din ora asta, dacă a venit, altfel cel din ora trecută. */
  function latestAuto(now) {
    const here = slot(now);
    const current = autoMoment(here.date, here.hour);
    if (Date.parse(current.startedAt) <= now) return current;
    const before = slot(hourStart(here.date, here.hour) - 1);
    return autoMoment(before.date, before.hour);
  }
  /* Intervalul în care vine următorul moment automat (nu dezvăluim minutul, doar ora). */
  function nextWindow(now) {
    const here = slot(now);
    const start = hourStart(here.date, here.hour);
    const current = autoMoment(here.date, here.hour);
    return Date.parse(current.startedAt) > now
      ? { from: iso(now), to: iso(start + HOUR) }
      : { from: iso(start + HOUR), to: iso(start + 2 * HOUR) };
  }
  /* Seria: câte momente automate la rând ai prins (la timp sau târziu). Dacă n-ai postat încă la ultimul moment,
     seria se numără de la cel dinainte: n-o pierzi până nu trece și momentul ăsta. */
  function streak(momentIds, now) {
    const posted = new Set(momentIds);
    let at = Date.parse(latestAuto(now).startedAt);
    if (!posted.has(idFor(slot(at)))) at -= HOUR;
    let count = 0;
    while (posted.has(idFor(slot(at))) && count < 5000) { count += 1; at -= HOUR; }
    return count;
  }

  /* ---------- formatele comune (mereu în română, mereu ora României) ---------- */
  const clock = seconds => Math.floor(Math.max(0, seconds) / 60) + ":" + pad(Math.max(0, seconds) % 60);
  /* O dată greșită (lipsă, text oarecare) nu are voie să strice tot feed-ul: iese text gol. */
  const valid = at => { const date = new Date(at ?? NaN); return Number.isNaN(date.getTime()) ? null : date; };
  const time = at => valid(at) ? new Intl.DateTimeFormat("ro-RO", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(valid(at)) : "";
  const day = (at, options = { weekday: "long", day: "numeric", month: "long" }) => valid(at) ? new Intl.DateTimeFormat("ro-RO", { timeZone: ZONE, ...options }).format(valid(at)) : "";
  function lateText(seconds) {
    if (!seconds) return "la timp";
    if (seconds < 3600) return Math.max(1, Math.round(seconds / 60)) + " min târziu";
    return Math.round(seconds / 3600) + " h târziu";
  }
  function ago(at, now) {
    const seconds = Math.max(0, (now - Date.parse(at)) / 1000);
    if (seconds < 60) return "acum";
    if (seconds < 3600) return Math.floor(seconds / 60) + " min";
    if (seconds < 86400) return Math.floor(seconds / 3600) + " h";
    return day(at, { day: "numeric", month: "short" });
  }
  /* Cum scriem când vine următorul moment: „oricând până la 16:00” sau „între 16:00 și 17:00”. */
  function nextText(next, now) {
    if (!next) return "";
    return Date.parse(next.from) <= now ? `oricând până la ${time(next.to)}` : `între ${time(next.from)} și ${time(next.to)}`;
  }
  /* Ora (din România) din care face parte o postare: momentul ei, dacă e automat, altfel ora la care a fost pusă. */
  function hourOf(post) {
    const moment = byId(post.momentId);
    return slot(Date.parse(moment ? moment.startedAt : post.createdAt));
  }

  return { ZONE, WINDOW, HOUR, LATE_STAMP, slot, hourStart, idFor, autoMoment, byId, latestAuto, nextWindow, streak,
    clock, time, day, lateText, ago, nextText, hourOf, pad };
})();

if (typeof module !== "undefined") module.exports = vsMoments;
