"use strict";

/* Amintirile pe server. Postarea o scrie telefonul direct (pozele urcă în Storage, documentul în memories/), cu regulile
   din firestore.rules; după aceea serverul face ce nu poate fi lăsat pe seama telefonului:
   - onMemoryCreated: calculează întârzierea cu ora serverului (telefonul poate avea ceasul greșit), numără pozele
     momentului și ține seria contului la users/<uid>.stats.
   - onMemoryUpdated: anunță autorul când cineva reacționează sau comentează la poza lui.
   - onMemoryDeleted: șterge și pozele din Storage, inclusiv când postarea o șterge organizatorul (moderare). */
const vsMoments = require("../shared/momente.js");
const { toMs } = require("./comun");
const { momentDeadline } = require("./momente");

const EMOJI = { like: "👍", smile: "😃", wow: "😲", love: "😍", laugh: "😂", bolt: "⚡" };

async function onMemoryCreated(ctx, id, data) {
  /* Întâi moderarea pe server (moderare.js): o poză cu simboluri de ură, nuditate sau violență nu mai rămâne în feed. */
  const moderated = await require("./moderare").moderatePost(ctx, id, data).catch(() => null);
  if (moderated?.blocked) return;
  const work = [];
  if (data.momentId) {
    const moment = await momentDeadline(ctx, data.momentId);
    if (moment) {
      const late = Math.max(0, Math.floor((toMs(data.createdAt) - moment.deadlineMs) / 1000));
      if (late !== data.late) work.push(ctx.db.doc(`memories/${id}`).update({ late }));
      const ref = ctx.db.doc(`moments/${data.momentId}`);
      /* Momentul automat poate să nu aibă încă document (dacă tickMoment n-a rulat): îl scriem întreg. */
      work.push(moment.source === "auto"
        ? ref.set({ startedAt: ctx.ts(Date.parse(moment.startedAt)), deadline: ctx.ts(moment.deadlineMs), source: "auto",
          posts: ctx.fv.increment(1) }, { merge: true })
        : ref.update({ posts: ctx.fv.increment(1) }));
    }
  }
  work.push(updateStats(ctx, data.authorId));
  await Promise.all(work);
}

/* Seria și numărul de momente prinse, calculate din postările contului (aceeași regulă ca pe telefon). */
async function updateStats(ctx, uid) {
  if (!uid) return;
  const snap = await ctx.db.collection("memories").where("authorId", "==", uid).select("momentId").get();
  const ids = snap.docs.map(item => item.data().momentId).filter(Boolean);
  await ctx.db.doc(`users/${uid}`).set({ stats: { moments: new Set(ids).size, streak: vsMoments.streak(ids, ctx.now()),
    updatedAt: ctx.fv.serverTimestamp() } }, { merge: true });
}

async function onMemoryUpdated(ctx, id, before, after) {
  const author = after.authorId;
  const notes = [];
  const was = before.reactions || {};
  for (const [uid, reaction] of Object.entries(after.reactions || {})) {
    if (uid === author || !reaction || was[uid]?.kind === reaction.kind) continue;
    notes.push({ title: `${reaction.name || "Cineva"} a reacționat ${EMOJI[reaction.kind] || ""}`.trim(),
      body: after.caption ? `la „${after.caption.slice(0, 80)}”` : "la poza ta din VibeSync" });
  }
  for (const comment of (after.comments || []).slice((before.comments || []).length)) {
    if (comment.authorId === author) continue;
    notes.push({ title: `${comment.author || "Cineva"} a comentat`, body: String(comment.text || "").slice(0, 140) });
  }
  /* Mai multe deodată (rar): o singură notificare, cu ultima. */
  const note = notes.at(-1);
  if (note) await ctx.push.user(author, { ...note, link: "/frontend/mobile.html", tag: "post-" + id, ttl: 6 * 3600, data: { postId: id } });
  return notes.length;
}

async function onMemoryDeleted(ctx, id, data) {
  const own = `memories/${data.authorId}/${id}`;
  const paths = [data.photoPath, data.selfiePath].filter(path => typeof path === "string" && path.startsWith(own));
  const work = paths.map(path => ctx.bucket.file(path).delete({ ignoreNotFound: true }).catch(error => console.warn(path, error.message)));
  if (data.momentId) work.push(ctx.db.doc(`moments/${data.momentId}`).update({ posts: ctx.fv.increment(-1) }).catch(() => {}));
  work.push(updateStats(ctx, data.authorId));
  await Promise.all(work);
  return paths;
}

module.exports = { onMemoryCreated, onMemoryUpdated, onMemoryDeleted, updateStats };
