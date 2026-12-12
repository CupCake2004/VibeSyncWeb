"use strict";

/* Alertele meteo pe server: organizatorul trimite alerta (furtună, vânt, caniculă, ploaie, UV) și toți participanții primesc
   push; o singură alertă e activă (cea veche se retrage în aceeași scriere). Datele: weatherAlerts/<id>.
   Textele propuse și prognoza sunt în aplicație (backend/meteo/meteo.js); aici se verifică doar ce vine. */
const { Fail, clean, requireOrganizer, STAGES, iso } = require("./comun");
const { TOPICS } = require("./push");

const KINDS = { storm: "⛈️", wind: "💨", heat: "🥵", rain: "🌧️", uv: "☀️", other: "📣" };
const LEVELS = ["info", "atentie", "pericol"];

function publicAlert(id, item) {
  return { id, kind: item.kind, level: item.level, title: item.title, text: item.text || "", stages: item.stages || [], sentAt: iso(item.sentAt) };
}

async function sendWeatherAlert(ctx, auth, body) {
  const who = await requireOrganizer(ctx, auth, "Doar organizatorul trimite alerte meteo.");
  const kind = KINDS[body?.kind] ? body.kind : "other";
  const level = LEVELS.includes(body?.level) ? body.level : "atentie";
  const title = clean(body?.title, 60);
  if (!title) throw new Fail("invalid-argument", "Scrie titlul alertei.");
  const text = clean(body?.text, 240);
  const stages = [...new Set((Array.isArray(body?.stages) ? body.stages : []).filter(id => STAGES.includes(id)))];
  const active = await ctx.db.collection("weatherAlerts").where("active", "==", true).get();
  const batch = ctx.db.batch();
  active.docs.forEach(item => batch.update(item.ref, { active: false }));
  const ref = ctx.db.collection("weatherAlerts").doc();
  const item = { kind, level, title, text, stages, active: true, sentAt: ctx.ts(ctx.now()), by: who.uid };
  batch.set(ref, item);
  await batch.commit();
  await ctx.push.topic(TOPICS.all, { title: `${KINDS[kind]} ${title}`, body: text || "Deschide VibeSync pentru detalii.",
    link: "/frontend/mobile.html", tag: "weather-" + ref.id, ttl: 3 * 3600, data: { weatherId: ref.id, level } });
  return { alert: publicAlert(ref.id, item) };
}

async function retractWeatherAlert(ctx, auth, body) {
  await requireOrganizer(ctx, auth, "Doar organizatorul retrage alertele meteo.");
  const id = clean(body?.id, 40);
  const ref = ctx.db.doc(`weatherAlerts/${id}`);
  const snap = id ? await ref.get() : null;
  if (!snap?.exists) throw new Fail("not-found", "Alerta nu există.");
  await ref.update({ active: false });
  return { alert: null };
}

module.exports = { sendWeatherAlert, retractWeatherAlert, publicAlert };
