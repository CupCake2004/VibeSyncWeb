"use strict";

/* Notificările push (Firebase Cloud Messaging, web push).
   Fiecare telefon sau browser care a dat voie la notificări își trimite tokenul prin registerPush; tokenul se ține la
   users/<uid>/devices/<id> și se abonează la subiecte:
     festival     toți: Momentul VibeSync, concertul-surpriză
     organizers   doar organizatorii: alertele SOS
   Notificările unui singur cont (o reacție sau un comentariu la poza ta) merg la toate dispozitivele lui. */
const crypto = require("node:crypto");
const { Fail, caller, isOrganizer } = require("./comun");

const TOPICS = { all: "festival", organizers: "organizers" };
const deviceId = token => crypto.createHash("sha256").update(token).digest("hex").slice(0, 40);

/* Mesajul FCM pentru web: titlul și textul, poza mare (image, opțională: Android și Chrome o arată sub text), linkul pe
   care îl deschide un tap și cât timp mai are sens (ttl, în secunde). urgent: livrare imediată și cu telefonul în repaus
   (Urgency: high), ca la alerta „m-am pierdut de gașcă”; altfel, doar notificările scurte (ttl ≤ 10 min) sunt urgente. */
function message({ title, body, link = "", image = "", tag = "", ttl = 3600, urgent = false, data = {} }, site) {
  const url = link ? new URL(link, site).toString() : site;
  const picture = image ? new URL(image, site).toString() : "";
  return {
    notification: picture ? { title, body, imageUrl: picture } : { title, body },
    data: { link: url, tag, ...(picture ? { image: picture } : {}),
      ...Object.fromEntries(Object.entries(data).map(([key, value]) => [key, String(value)])) },
    webpush: {
      headers: { TTL: String(ttl), Urgency: urgent || ttl <= 600 ? "high" : "normal" },
      notification: { icon: new URL("/frontend/assets/mark.svg", site).toString(), image: picture || undefined, tag: tag || undefined, renotify: Boolean(tag) },
      fcmOptions: url.startsWith("https://") ? { link: url } : undefined,
    },
  };
}

/* Ce folosesc celelalte funcții: ctx.push.topic(...) și ctx.push.user(...). messaging = getMessaging() din Admin. */
function makePush({ db, messaging, site }) {
  async function topic(name, note) {
    try { await messaging.send({ ...message(note, site), topic: name }); }
    catch (error) { console.error("Push către subiectul", name, "nu a plecat:", error.message); }
  }
  async function user(uid, note) {
    const snap = await db.collection(`users/${uid}/devices`).get();
    const devices = snap.docs.map(item => ({ ref: item.ref, token: item.data().token })).filter(item => item.token);
    if (!devices.length) return 0;
    const result = await messaging.sendEachForMulticast({ ...message(note, site), tokens: devices.map(item => item.token) });
    /* Tokenurile care nu mai există (aplicație ștearsă, permisiune retrasă) se scot, ca să nu mai încercăm. */
    await Promise.all(result.responses.map((response, index) => !response.success
      && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(response.error?.code || "")
      ? devices[index].ref.delete() : null));
    return result.successCount;
  }
  return { topic, user, subscribe: (tokens, name) => messaging.subscribeToTopic(tokens, name),
    unsubscribe: (tokens, name) => messaging.unsubscribeFromTopic(tokens, name) };
}

/* registerPush: { token, enabled } — salvează sau scoate tokenul și îl abonează la subiectele contului. */
async function registerPush(ctx, auth, body) {
  const who = caller(auth);
  const token = String(body?.token || "");
  if (!/^[\w:.-]{20,4096}$/.test(token)) throw new Fail("invalid-argument", "Tokenul de notificări nu e valid.");
  const ref = ctx.db.doc(`users/${who.uid}/devices/${deviceId(token)}`);
  const organizer = await isOrganizer(ctx, who);
  const topics = organizer ? [TOPICS.all, TOPICS.organizers] : [TOPICS.all];
  if (body.enabled === false) {
    await Promise.all([TOPICS.all, TOPICS.organizers].map(name => ctx.push.unsubscribe([token], name).catch(() => {})));
    await ref.delete();
    return { enabled: false, topics: [] };
  }
  /* Tokenul se salvează primul: notificările unui cont (alerta gășcii, reacțiile) merg direct pe el. Abonarea la
     subiecte (Momentul, SOS) poate eșua separat; o încercăm din nou la următorul registerPush. */
  await ref.set({ token, topics, platform: String(body.platform || "web").slice(0, 20), updatedAt: ctx.fv.serverTimestamp() });
  const subscribed = await Promise.all(topics.map(name => ctx.push.subscribe([token], name).then(() => true, error => {
    console.error("Abonarea la subiectul", name, "a eșuat:", error.message);
    return false;
  })));
  return { enabled: true, topics: topics.filter((name, index) => subscribed[index]) };
}

module.exports = { TOPICS, deviceId, message, makePush, registerPush };
