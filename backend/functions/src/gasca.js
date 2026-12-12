"use strict";

/* Gașca mea pe server: notificările push către prietenii din gașcă (backend/gasca/gasca-api.js scrie datele).
   onSquadUpdated (squads/<COD>):
     - alertă nouă „m-am pierdut” (ping cu id nou) → push la toți ceilalți membri, cu locul ales;
     - cineva a intrat în gașcă → push la ceilalți („Ana a intrat în gașca ta”). */
const { STAGE_NAMES } = require("./comun");

async function onSquadUpdated(ctx, code, before, after) {
  if (!after) return { sent: 0 };
  const members = after.members || [];
  let sent = 0;
  const ping = after.ping;
  if (ping?.id && ping.id !== before?.ping?.id) {
    const where = ping.spotName || STAGE_NAMES[ping.spot] || "festival";
    for (const uid of members.filter(item => item !== ping.uid)) {
      sent += await ctx.push.user(uid, { title: "🆘 Gașca ta", body: `${ping.name || "Un prieten"} s-a pierdut. Ultimul loc: ${where}.`,
        link: "/frontend/mobile.html", tag: "squad-" + ping.id, ttl: 2 * 3600, data: { squad: code, ping: ping.id } });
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

module.exports = { onSquadUpdated };
