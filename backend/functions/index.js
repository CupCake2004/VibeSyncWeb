"use strict";

/* Cloud Functions VibeSync (Firebase Functions v2, Node 22, regiunea europe-west1, lângă Firestore eur3).
   Logica stă în src/ și primește baza de date prin `ctx`, ca testele (backend/teste/functii.test.cjs) s-o poată rula
   fără Firebase. Aici doar se leagă funcțiile de Firebase.

   Chemate din aplicație (httpsCallable, prin vsApi.lib.call din backend/comun/api.js):
     startMoment            organizatorul pornește Momentul VibeSync
     sosReport  sosCancel   cererea de ajutor și retragerea ei (merg și fără cont)
     sosUpdate              organizatorul: trimite echipa, închide, pauză pe scenă
     sendSurprise  retractSurprise  setOccupancy        panoul organizatorului
     sendProgramNotice      notificarea „schimbare în program”, separată de alertele meteo
     sendWeatherAlert  retractWeatherAlert              alertele meteo, cu push la toți
     registerPush           dispozitivul primește notificări push
     syncRole               rolul de organizator pentru adresele din ORGANIZER_EMAILS
     checkModeration        organizatorul: merge moderarea pozelor? și verifică postările rămase
     addStaff               organizatorul pune un cont în echipa de pe teren, după e-mail
     askVibo                Vibo, asistentul din aplicație (Gemma 3 4B la DeepInfra; src/asistent.js)
     createCheckout  confirmCheckout  myAccount  refundWallet  setTicketHolder
                            plățile cu Stripe (sandbox, src/plata.js): bilete, upgrade, brățara, contul
   HTTP:      occupancySensor (senzorii de la porțile zonelor)
   Programate: tickMoment și tickReminders (în fiecare minut), tickModeration (la 10 minute: pozele rămase neverificate), cleanup (zilnic, 05:00)
   Firestore: onMemoryCreated / onMemoryUpdated / onMemoryDeleted, onUserWritten,
              onSquadUpdated (Gașca mea: push la „m-am pierdut” și când intră cineva) */
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const { getStorage } = require("firebase-admin/storage");
const { getAuth } = require("firebase-admin/auth");
const { setGlobalOptions } = require("firebase-functions/v2");
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onDocumentCreated, onDocumentUpdated, onDocumentDeleted, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { defineString, defineSecret } = require("firebase-functions/params");

const { makePush, registerPush } = require("./src/push");
const momente = require("./src/momente");
const amintiri = require("./src/amintiri");
const sos = require("./src/sos");
const organizator = require("./src/organizator");
const conturi = require("./src/conturi");
const asistent = require("./src/asistent");
const moderare = require("./src/moderare");
const gasca = require("./src/gasca");
const remindere = require("./src/remindere");
const meteo = require("./src/meteo");
const plata = require("./src/plata");

const REGION = "europe-west1";
setGlobalOptions({ region: REGION, maxInstances: 20 });

/* Parametri la deploy (firebase deploy îi cere prima dată și îi salvează în backend/functions/.env.<proiect>). */
const ORGANIZER_EMAILS = defineString("ORGANIZER_EMAILS", { default: "admin@vibesync.local",
  description: "Adresele care primesc rolul de organizator, despărțite prin virgulă" });
const STAFF_EMAILS = defineString("STAFF_EMAILS", { default: "staff@vibesync.local",
  description: "Conturile de staff care intră în echipă fără codul echipei (contul demo)" });
const SITE_URL = defineString("SITE_URL", { default: "https://hackstage2026.web.app",
  description: "Adresa publică a site-ului (linkurile din notificări)" });
/* Cheia secretă Stripe, de test (sk_test_…): firebase functions:secrets:set STRIPE_SECRET_KEY.
   În emulator se citește din backend/functions/.secret.local (STRIPE_SECRET_KEY=sk_test_…), care nu intră în git. */
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
/* Cheia DeepInfra pentru Vibo, asistentul din aplicație: firebase functions:secrets:set DEEPINFRA_API_KEY. */
const DEEPINFRA_API_KEY = defineSecret("DEEPINFRA_API_KEY");
/* Stripe întoarce cumpărătorul doar pe site (SITE_URL și domeniul firebaseapp al proiectului) sau pe localhost. */
const siteOrigins = () => {
  const site = new URL(SITE_URL.value()).origin;
  return [site, site.replace(/\.web\.app$/, ".firebaseapp.com")];
};

initializeApp();
let shared = null;
function ctx() {
  if (shared) return shared;
  const db = getFirestore();
  shared = {
    db, auth: getAuth(), bucket: getStorage().bucket(),
    fv: { serverTimestamp: () => FieldValue.serverTimestamp(), increment: n => FieldValue.increment(n), delete: () => FieldValue.delete() },
    ts: ms => Timestamp.fromMillis(ms), now: () => Date.now(),
    push: makePush({ db, messaging: getMessaging(), site: SITE_URL.value() }),
  };
  return shared;
}

/* Erorile cunoscute ajung în aplicație cu mesajul lor; restul, ca „internal”, iar detaliile rămân în jurnal. */
const KNOWN = new Set(["invalid-argument", "failed-precondition", "not-found", "permission-denied", "unauthenticated", "already-exists"]);
const callable = (handler, options = {}) => onCall({ cors: true, ...options }, async request => {
  try { return await handler(request); }
  catch (error) {
    if (KNOWN.has(error.code)) throw new HttpsError(error.code, error.message);
    console.error(error);
    throw new HttpsError("internal", "Serverul nu a putut face asta acum.");
  }
});

exports.startMoment = callable(({ auth }) => momente.startMoment(ctx(), auth));
exports.sosReport = callable(({ data }) => sos.sosReport(ctx(), data));
exports.sosCancel = callable(({ data }) => sos.sosCancel(ctx(), data));
exports.sosUpdate = callable(({ auth, data }) => sos.sosUpdate(ctx(), auth, data));
exports.sendSurprise = callable(({ auth, data }) => organizator.sendSurprise(ctx(), auth, data));
exports.sendProgramNotice = callable(({ auth, data }) => organizator.sendProgramNotice(ctx(), auth, data));
exports.retractSurprise = callable(({ auth, data }) => organizator.retractSurprise(ctx(), auth, data));
exports.sendWeatherAlert = callable(({ auth, data }) => meteo.sendWeatherAlert(ctx(), auth, data));
exports.retractWeatherAlert = callable(({ auth, data }) => meteo.retractWeatherAlert(ctx(), auth, data));
exports.setOccupancy = callable(({ auth, data }) => organizator.setOccupancy(ctx(), auth, data));
exports.registerPush = callable(({ auth, data }) => registerPush(ctx(), auth, data));
exports.checkModeration = callable(({ auth, data }) => moderare.checkModeration(ctx(), auth, data), { timeoutSeconds: 180 });
exports.addStaff = callable(({ auth, data }) => conturi.addStaff(ctx(), auth, data));
exports.syncRole = callable(({ auth }) => conturi.syncRole(ctx(), auth, ORGANIZER_EMAILS.value(), STAFF_EMAILS.value()));
const stripe = () => plata.makeStripe(STRIPE_SECRET_KEY.value());
const paying = { secrets: [STRIPE_SECRET_KEY] };
exports.createCheckout = callable(({ auth, data }) => plata.createCheckout(ctx(), stripe(), auth, data, siteOrigins()), paying);
exports.confirmCheckout = callable(({ auth, data }) => plata.confirmCheckout(ctx(), stripe(), auth, data), paying);
exports.myAccount = callable(({ auth }) => plata.myAccount(ctx(), stripe(), auth), paying);
exports.refundWallet = callable(({ auth }) => plata.refundWallet(ctx(), stripe(), auth), paying);
exports.setTicketHolder = callable(({ auth, data }) => plata.setTicketHolder(ctx(), auth, data));
exports.askVibo = callable(({ auth, data }) => asistent.askVibo(ctx(), asistent.makeClient(DEEPINFRA_API_KEY.value()), auth, data), { secrets: [DEEPINFRA_API_KEY], timeoutSeconds: 60 });

exports.occupancySensor = onRequest({ cors: false }, async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Doar POST." });
  try { res.json(await organizator.occupancySensor(ctx(), req.get("x-vibesync-key"), req.body)); }
  catch (error) {
    const status = { "permission-denied": 403, "invalid-argument": 400, "not-found": 404 }[error.code];
    if (!status) console.error(error);
    res.status(status || 500).json({ error: status ? error.message : "Eroare de server." });
  }
});

exports.tickMoment = onSchedule({ schedule: "* * * * *", timeZone: "Europe/Bucharest", retryCount: 0 }, () => momente.tickMoment(ctx()));
exports.tickReminders = onSchedule({ schedule: "* * * * *", timeZone: "Europe/Bucharest", retryCount: 0 }, () => remindere.tickReminders(ctx()));
exports.tickModeration = onSchedule({ schedule: "every 10 minutes", timeZone: "Europe/Bucharest", timeoutSeconds: 300, retryCount: 0 }, () => moderare.tickModeration(ctx()));
exports.cleanup = onSchedule({ schedule: "0 5 * * *", timeZone: "Europe/Bucharest" }, () => conturi.cleanup(ctx()));

/* Moderarea așteaptă la rând când Sightengine limitează cererile, deci are timp mai mult decât celelalte. */
exports.onMemoryCreated = onDocumentCreated({ document: "memories/{id}", timeoutSeconds: 180 }, event =>
  event.data && amintiri.onMemoryCreated(ctx(), event.params.id, event.data.data()));
exports.onMemoryUpdated = onDocumentUpdated("memories/{id}", event =>
  amintiri.onMemoryUpdated(ctx(), event.params.id, event.data.before.data(), event.data.after.data()));
exports.onMemoryDeleted = onDocumentDeleted("memories/{id}", event =>
  event.data && amintiri.onMemoryDeleted(ctx(), event.params.id, event.data.data()));
exports.onSquadUpdated = onDocumentUpdated("squads/{code}", event =>
  gasca.onSquadUpdated(ctx(), event.params.code, event.data.before.data(), event.data.after.data()));
exports.onUserWritten = onDocumentWritten("users/{uid}", event =>
  conturi.onUserWritten(ctx(), event.params.uid, event.data.before.exists ? event.data.before.data() : null,
    event.data.after.exists ? event.data.after.data() : null));
