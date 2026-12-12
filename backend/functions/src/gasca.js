"use strict";

/* Gașca mea pe server: notificările push către prietenii din gașcă (backend/gasca/gasca-api.js scrie datele).
   onSquadUpdated (squads/<COD>):
     - alertă nouă „m-am pierdut” (ping cu id nou) → push la ceilalți membri care au pornit opțiunea din Gașca mea
       (users/<uid>.squadAlerts == true), cu numele și locul de pe machetă; un tap deschide harta cu drumul până acolo
       (mobile.html#harta=<loc>);
     - cineva a intrat în gașcă → push la ceilalți („Ana a intrat în gașca ta”). */
const { STAGE_NAMES } = require("./comun");

/* Linkul din notificare: harta telefonului, cu drumul până la locul ales (doar id-uri de loc curate). */
const mapLink = spot => /^[\w-]{1,20}$/.test(spot || "") ? "/frontend/mobile.html#harta=" + spot : "/frontend/mobile.html";
/* A pornit omul notificările pentru alertele gășcii? (comutatorul din Gașca mea scrie users/<uid>.squadAlerts) */
const wantsAlerts = async (ctx, uid) => {
  const snap = await ctx.db.doc(`users/${uid}`).get();
  return snap.exists && snap.data().squadAlerts === true;
};

async function onSquadUpdated(ctx, code, before, after) {
  if (!after) return { sent: 0 };
  const members = after.members || [];
  let sent = 0;
  const ping = after.ping;
  if (ping?.id && ping.id !== before?.ping?.id) {
    const where = ping.spotName || STAGE_NAMES[ping.spot] || "festival";
    for (const uid of members.filter(item => item !== ping.uid)) {
      if (!(await wantsAlerts(ctx, uid))) continue;
      sent += await ctx.push.user(uid, { title: `🆘 ${ping.name || "Un prieten"} s-a pierdut de gașcă`,
        body: `Ultimul loc: ${where}. Atinge ca să vezi drumul pe hartă.`, link: mapLink(ping.spot), tag: "squad-" + ping.id,
        ttl: 2 * 3600, urgent: true, data: { squad: code, ping: ping.id, spot: ping.spot || "" } });
    }
  }
  const joined = members.filter(uid => !(before?.members || []).includes(uid));
  if (joined.length && before) {
    const names = await Promise.all(joined.map(async uid => {
      const snap = await ctx.db.doc(`squads/${code}/members/${uid}`).get();
      return snap.exists ? snap.data().name : "Un prieten";
    }));
    for (const uid of members.filter(item => !joined.includes(item))) {
      sent += await ctx.push.user(uid, { title: "👋 Gașca ta crește", body: `${names.join(", ")} ${joined.length === 1 ? "a intrat" : "au intrat"} în ${after.name || "gașca ta"}.`,
        link: "/frontend/mobile.html", tag: "squad-join-" + code, ttl: 6 * 3600, data: { squad: code } });
    }
  }
  return { sent };
}

module.exports = { onSquadUpdated, mapLink };
