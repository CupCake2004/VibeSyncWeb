"use strict";

/* Reminderele dinaintea concertelor, pe server: tickReminders rulează în fiecare minut, ia reminderele a căror oră a
   venit (reminders/<uid>_<concert>, scrise de telefon prin backend/remindere/remindere-api.js) și trimite push la
   dispozitivele contului: „⏰ Pleacă acum spre …”. Fiecare reminder pleacă o singură dată (sent: true).
   Un reminder întârziat cu mai mult de 15 minute (funcțiile au fost oprite) nu mai pleacă: ar fi doar zgomot. */
const STALE = 15 * 60 * 1000;
const toMs = value => value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : new Date(value || 0).getTime();

async function tickReminders(ctx) {
  const now = ctx.now();
  const due = await ctx.db.collection("reminders").where("sent", "==", false).where("at", "<=", ctx.ts(now)).limit(300).get();
  let sent = 0, skipped = 0;
  for (const item of due.docs) {
    const data = item.data();
    const late = now - toMs(data.at);
    if (late <= STALE) {
      const test = data.show === "test";
      await ctx.push.user(data.uid, {
        title: `⏰ Pleacă acum spre ${data.stageName || "scenă"}`,
        body: test ? "Așa arată reminderul: îl primești la ora la care trebuie să pleci."
          : `${data.name} începe la ${data.start}. Ai ${data.walk || 0} min de mers${data.lead ? ` și ${data.lead} min rezervă` : ""}.`,
        link: "/frontend/mobile.html", tag: "reminder-" + data.show, ttl: 20 * 60, data: { show: data.show, start: data.start || "" },
      });
      sent += 1;
    } else skipped += 1;
    await item.ref.update({ sent: true, sentAt: ctx.ts(now) });
  }
  return { sent, skipped };
}

module.exports = { tickReminders };
