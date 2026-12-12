"use strict";

/* Reminderele dinaintea concertelor: pentru fiecare concert salvat în programul tău, când trebuie să pleci ca să ajungi
   la timp. Ora plecării = începutul concertului − drumul (de unde ești sau de la concertul tău de dinainte, cu
   aglomerația) − câte minute de rezervă vrei (0, 5, 10 sau 15).
     vsReminders.plan({...})        lista reminderelor serii, cu „due” (e ora să pleci) — funcție pură, testată în Node
     vsReminders.at(date, minute)   momentul real (ms) al unei ore din România, pentru notificarea push
   Pe telefon (mobile.js) apar în Notificări („Pleacă acum spre…”) și în Program (clopoțelul de lângă concert).
   Cu un cont, reminderele se scriu și în Firestore (reminders/<uid>_<concert>), iar serverul (tickReminders) trimite
   push la ora reală; cu aplicația deschisă, telefonul arată notificarea singur. */
const vsReminders = (() => {
  const LEADS = [0, 5, 10, 15];
  const DEFAULT_LEAD = 5;
  const T = typeof vsMoments !== "undefined" ? vsMoments : (typeof require === "function" ? require("../amintiri/momente.js") : null);
  const toMin = time => { const m = /^(\d{2}):(\d{2})$/.exec(String(time || "")); return m ? +m[1] * 60 + +m[2] : NaN; };
  const toTime = value => String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");

  /* shows: concertele serii (cu status); saved / muted: id-uri; here: scena ta; walk(from, to): minute de mers;
     lead: minute de rezervă; clock: ora festivalului („19:45”). */
  function plan({ shows = [], saved = [], muted = [], here = "", walk = () => 0, lead = DEFAULT_LEAD, clock = "00:00" } = {}) {
    const mine = new Set(saved), off = new Set(muted);
    const now = toMin(clock);
    const list = shows.filter(show => mine.has(show.id) && show.status !== "cancelled" && show.status !== "finished")
      .sort((a, b) => toMin(a.start) - toMin(b.start));
    return list.filter(show => toMin(show.start) > now).map(show => {
      /* De unde pleci: de la ultimul concert salvat care se termină înainte de ăsta, altfel de unde ești acum. */
      const before = list.filter(other => other.id !== show.id && toMin(other.end) <= toMin(show.start))
        .sort((a, b) => toMin(b.end) - toMin(a.end))[0];
      const from = before && toMin(before.end) > now ? before.stage : here;
      const minutes = from && from !== show.stage ? Math.max(0, Math.round(walk(from, show.stage) || 0)) : 0;
      const leaveMin = Math.max(0, toMin(show.start) - minutes - lead);
      return { id: show.id, name: show.name, stage: show.stage, start: show.start, from, walk: minutes, lead,
        leave: toTime(leaveMin), leaveMin, muted: off.has(show.id), due: !off.has(show.id) && leaveMin <= now };
    });
  }
  /* Momentul real al orei `minute` (de la miezul nopții) din ziua `date` (ora României). */
  const at = (date, minute) => T.hourStart(date, Math.floor(minute / 60)) + (minute % 60) * 60000;

  return { plan, at, LEADS, DEFAULT_LEAD, toMin, toTime };
})();

if (typeof module !== "undefined") module.exports = vsReminders;
