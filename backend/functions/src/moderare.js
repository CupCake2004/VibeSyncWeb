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
   doar serverul; regulile îl închid). Fără document, moderarea de pe server e oprită și rămâne cea de pe telefon.
   moderationChecks/<postare>: ce s-a verificat deja. status/moderation = { on, provider, checkedAt } e public: aplicația
   scrie „Moderat cu Sightengine” doar cât verificarea chiar merge.
   Planul gratuit dă o cerere pe secundă, 500 de operații pe zi și 2.000 pe lună; o poză costă 3 (câte una de model), deci o
   postare cu selfie costă 6. La un festival adevărat e nevoie de un plan plătit. */
const { requireOrganizer, iso } = require("./comun");
const SAMPLE = "https://hackstage2026.web.app/frontend/assets/bereal/1-spate.jpg";
const PROVIDER = "Sightengine";
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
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

async function keys(ctx) {
  const config = await ctx.db.doc("config/moderation").get();
  const { sightengineUser: user, sightengineSecret: secret } = config.exists ? config.data() : {};
  /* Spațiile, rândurile noi și ghilimelele lipite din greșeală nu fac parte din chei. */
  const tidy = value => String(value ?? "").replace(/[\s"'„”]/g, "");
  const pair = { user: tidy(user), secret: tidy(secret) };
  if (!pair.user || !pair.secret) return null;
  /* API user e un număr, API secret nu: dacă au fost puse invers, le folosim cum trebuie. */
  return !/^\d+$/.test(pair.user) && /^\d+$/.test(pair.secret) ? { user: pair.secret, secret: pair.user } : pair;
}
/* Ce pare greșit la chei, după forma lor. Nu arată niciodată valorile. */
function keyHint({ user, secret }) {
  if (user.includes("@")) return "La sightengineUser e o adresă de e-mail. Acolo vine API user, un număr din pagina cu cheile API.";
  if (user === secret) return "În ambele câmpuri e aceeași valoare. La sightengineUser vine API user, un număr.";
  if (!/^\d+$/.test(user)) return `La sightengineUser e un text cu litere, de ${user.length} caractere. API user e de obicei un număr.`;
  return `API user arată bine (un număr de ${user.length} cifre), iar API secret are ${secret.length} caractere. Copiază-le din nou pe amândouă, din același cont; dacă ai generat un secret nou, cel vechi nu mai merge.`;
}

/* O poză. O luăm noi din Storage și o trimitem ca fișier: când Sightengine o descărca singur de la adresa ei, uneori îi expira
   timpul și poza rămânea neverificată. Limita de cereri (429) și erorile trecătoare se încearcă din nou, din ce în ce mai rar.
   Cheile merg în corpul cererii, nu în adresă, ca să nu ajungă în jurnale. */
const RETRY = /timeout|timed out|could not download|internal|temporar|fetch failed|network/i;
async function check(ctx, url, request = fetch, wait = pause) {
  const account = await keys(ctx);
  if (!account || !url) return null;
  for (let tries = 0; ; tries++) {
    try {
      const photo = await request(url);
      if (photo.status !== 200) throw new Error("Poza nu s-a putut citi din Storage (" + photo.status + ")");
      const body = new FormData();
      body.set("models", "offensive-2.0,nudity-2.1,gore-2.0");
      body.set("api_user", account.user);
      body.set("api_secret", account.secret);
      body.set("media", await photo.blob(), "poza.jpg");
      const response = await request("https://api.sightengine.com/1.0/check.json", { method: "POST", body });
      if (response.status === 429) throw Object.assign(new Error("Sightengine primește prea multe cereri deodată"), { again: 6 });
      const result = await response.json();
      if (result.status !== "success") throw new Error(result.error?.message || "Sightengine nu a răspuns");
      return verdict(result);
    } catch (error) {
      if (tries >= (error.again || (RETRY.test(error.message) ? 2 : 0))) throw error;
      await wait(1100 * (tries + 1));
    }
  }
}
const setStatus = (ctx, on) => ctx.db.doc("status/moderation").set({ on, provider: PROVIDER, checkedAt: ctx.ts(ctx.now()) });

/* O postare: poza din spate și selfie-ul. Dacă una e blocată, postarea dispare, iar autorul primește o notificare. */
async function moderatePost(ctx, id, data, request = fetch, wait = pause) {
  for (const url of [data.photo, data.selfie].filter(Boolean)) {
    let result = null;
    try { result = await check(ctx, url, request, wait); }
    catch (error) { console.error("Moderare: verificarea pozei nu a mers", id, error.message); return null; }
    if (!result) return null;
    if (result.blocked) {
      await ctx.db.doc(`memories/${id}`).delete();
      await ctx.db.collection("moderationLog").doc().set({ post: id, author: data.authorId || "", name: data.author || "", why: result.why, score: result.score, at: ctx.ts(ctx.now()) });
      if (data.authorId) await ctx.push.user(data.authorId, { title: "Poza ta a fost scoasă din feed", body: `Filtrul automat a găsit: ${result.why}. Dacă e o greșeală, scrie-le organizatorilor.`,
        link: "/frontend/mobile.html", tag: "moderare-" + id, ttl: 6 * 3600 }).catch(() => {});
      return result;
    }
  }
  await ctx.db.doc(`moderationChecks/${id}`).set({ at: ctx.ts(ctx.now()) });
  return { blocked: false };
}

/* Trece prin filtru postările care n-au fost verificate încă (făcute cât moderarea era oprită sau cât Sightengine nu răspundea). */
async function sweep(ctx, query, max, request, wait) {
  const waiting = [];
  for (const post of (await query.get()).docs) if (!(await ctx.db.doc(`moderationChecks/${post.id}`).get()).exists) waiting.push(post);
  let checked = 0, removed = 0, failed = 0;
  for (const post of waiting.slice(0, max)) {
    const result = await moderatePost(ctx, post.id, post.data(), request, wait);
    if (!result) { if (++failed >= 3) break; continue; }   /* o poză care dă greș nu le oprește pe celelalte */
    checked++; if (result.blocked) removed++;
  }
  return { checked, removed, left: waiting.length - checked };
}

/* Automat, la 10 minute: fiecare postare e verificată imediat ce apare (onMemoryCreated); aici se prind, fără niciun buton,
   cele din ultima zi la care verificarea n-a mers din prima. */
async function tickModeration(ctx, request = fetch, wait = pause) {
  if (!(await keys(ctx))) return null;
  const recent = ctx.db.collection("memories").where("createdAt", ">", ctx.ts(ctx.now() - 24 * 3600 * 1000)).orderBy("createdAt", "desc").limit(40);
  return sweep(ctx, recent, 20, request, wait);
}

/* Butonul din Organizator → Implicare: merg cheile? Apoi verifică pe loc tot ce a rămas, cel mult 12 la o apăsare. */
async function checkModeration(ctx, auth, body, request = fetch, wait = pause) {
  await requireOrganizer(ctx, auth, "Doar organizatorul verifică moderarea.");
  const blocked = async () => (await ctx.db.collection("moderationLog").orderBy("at", "desc").limit(10).get()).docs
    .map(item => ({ id: item.id, name: item.data().name || "", why: item.data().why, at: iso(item.data().at) }));
  if (!(await keys(ctx))) { await setStatus(ctx, false); return { on: false, reason: "keys", checked: 0, removed: 0, left: 0, blocked: await blocked() }; }
  try { await check(ctx, SAMPLE, request, wait); }
  catch (error) {
    await setStatus(ctx, false);
    const reason = /incorrect api/i.test(error.message) ? `${error.message}. ${keyHint(await keys(ctx))}` : error.message;
    return { on: false, reason, checked: 0, removed: 0, left: 0, blocked: await blocked() };
  }
  await setStatus(ctx, true);
  const result = await sweep(ctx, ctx.db.collection("memories").orderBy("createdAt", "desc").limit(100), 12, request, wait);
  return { on: true, reason: "", ...result, blocked: await blocked() };
}

module.exports = { moderatePost, checkModeration, tickModeration, verdict, check, LIMITS };
