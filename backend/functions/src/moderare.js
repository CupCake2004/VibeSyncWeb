"use strict";

/* Moderarea pozelor pe server (feed-ul Amintiri), după ce o postare apare în Firestore.
   Pe telefon, NSFWJS oprește deja nuditatea înainte de postare (backend/amintiri/moderare.js). Aici, pe server, poza e
   trimisă la Sightengine (https://sightengine.com), care recunoaște:
     - offensive-2.0  simboluri de ură: nazism (svastică, SS), supremacism alb, KKK, steagul confederat, terorism,
                      gestul obscen (degetul mijlociu);
     - nudity-2.1     nuditate și conținut sexual;
     - gore-2.0       sânge și violență.
   Ce trece de prag se șterge pe loc (postarea și pozele din Storage) și rămâne o urmă în moderationLog, pentru organizator.
   Cheile NU stau în cod: în Firestore, la config/moderation = { sightengineUser, sightengineSecret } (documentul îl citește
   doar serverul; regulile îl închid). Fără document, moderarea de pe server e oprită și rămâne cea de pe telefon. */
const LIMITS = { offensive: 0.5, nudity: 0.6, gore: 0.6 };

function verdict(result) {
  const offensive = result?.offensive || {};
  const hate = Math.max(0, ...["nazi", "asian_swastika", "confederate", "supremacist", "terrorist", "middle_finger"].map(key => Number(offensive[key]) || 0),
    Number(offensive.prob) || 0);
  const nudity = result?.nudity || {};
  const sexual = Math.max(0, ...["sexual_activity", "sexual_display", "erotica"].map(key => Number(nudity[key]) || 0));
  const gore = Number(result?.gore?.prob) || 0;
  if (hate >= LIMITS.offensive) return { blocked: true, why: "simbol de ură sau gest obscen", score: hate };
  if (sexual >= LIMITS.nudity) return { blocked: true, why: "nuditate", score: sexual };
  if (gore >= LIMITS.gore) return { blocked: true, why: "violență", score: gore };
  return { blocked: false };
}

async function check(ctx, url, request = fetch) {
  const config = await ctx.db.doc("config/moderation").get();
  const { sightengineUser: user, sightengineSecret: secret } = config.exists ? config.data() : {};
  if (!user || !secret || !url) return null;
  const query = new URLSearchParams({ models: "offensive-2.0,nudity-2.1,gore-2.0", url, api_user: user, api_secret: secret });
  const response = await request("https://api.sightengine.com/1.0/check.json?" + query);
  const result = await response.json();
  if (result.status !== "success") throw new Error(result.error?.message || "Sightengine nu a răspuns");
  return verdict(result);
}

/* O postare nouă: poza din spate și selfie-ul. Dacă una e blocată, postarea dispare. */
async function moderatePost(ctx, id, data, request = fetch) {
  for (const url of [data.photo, data.selfie].filter(Boolean)) {
    let result = null;
    try { result = await check(ctx, url, request); }
    catch (error) { console.error("Moderare: verificarea pozei nu a mers", id, error.message); return null; }
    if (!result) return null;
    if (result.blocked) {
      await ctx.db.doc(`memories/${id}`).delete();
      await ctx.db.collection("moderationLog").add({ post: id, author: data.authorId || "", why: result.why, score: result.score, at: ctx.ts(ctx.now()) });
      return result;
    }
  }
  return { blocked: false };
}

module.exports = { moderatePost, verdict, check, LIMITS };
