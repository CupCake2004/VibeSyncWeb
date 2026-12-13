"use strict";

/* Traducerea în engleză (backend/limba): fraze întregi, tipare cu goluri, bucăți despărțite prin „ · ” și propoziții. */
const assert = require("node:assert/strict");
const test = require("node:test");

globalThis.localStorage = { getItem: key => key === "vibesync-lang" ? "en" : null, setItem() {} };
globalThis.vsLang = require("../limba/limba.js");
require("../limba/en.js");
require("../limba/en-trusa.js");
const t = vsLang.t;

test("whole phrases and phrases with gaps", () => {
  assert.equal(vsLang.lang, "en");
  assert.equal(t("Gașca mea"), "My squad");
  assert.equal(t("  Mai   multe "), "More");
  assert.equal(t("Pleci la 20:05"), "Leave at 20:05");
  assert.equal(t("Spre Food Corner: 4 min de mers de la Scena principală"), "To Food Corner: 4 min walk from Main stage");
  assert.equal(t("Încă 3 persoane au raportat aici."), "3 more people reported here.");
  assert.equal(t("Intri în gașca cu codul K7M2QX?"), "Join the squad with code K7M2QX?");
});

test("the more specific pattern wins and the final dot is optional", () => {
  assert.equal(t("4 min de mers de la Food Corner + 5 min rezervă."), "4 min walk from Food Corner + 5 min to spare.");
  assert.equal(t("Smiley începe la 20:00. 4 min de mers de la Food Corner + 5 min rezervă."), "Smiley starts at 20:00. 4 min walk from Food Corner + 5 min to spare.");
  assert.equal(t("Gașca e gata. Trimite codul prietenilor"), "Your squad is ready. Send the code to your friends");
});

test("pieces: separators, emoji in front, dates; unknown text stays and is listed", () => {
  assert.equal(t("Parțial noros · se simt 29° · Costinești"), "Partly cloudy · feels like 29° · Costinești");
  assert.equal(t("⚡ E momentul VibeSync!"), "⚡ It's VibeSync time!");
  assert.equal(t("joi, 9 iulie"), "Thursday, 9 July");
  assert.equal(t("7–11 iulie"), "7–11 July");
  assert.equal(t("Smiley"), "Smiley");
  assert.ok(vsLang.missing().includes("Smiley"));
  assert.equal(t("My squad"), "My squad");                       /* ce e deja tradus nu se mai caută */
  assert.ok(!vsLang.missing().includes("My squad"));
});

test("names that end in '!' don't end a sentence", () => {
  assert.equal(t("Începe la 20:40 pe Beach, Please! Stage, nu la 20:00. Ai timp să prinzi 20 de minute la Space Theatre și să revii pentru început."),
    "It starts at 20:40 on Beach, Please! Stage, not at 20:00. You have time to catch 20 minutes at Space Theatre and get back for the start.");
});

test("quoted phrases keep their quotes", () => {
  assert.equal(t("Participanții văd: „Nu este niciun concert-surpriză disponibil momentan.”"), "Attendees see: \"There's no surprise show right now.\"");
});

test("numbers, the schedule and the festival names that were left in Romanian", () => {
  assert.equal(t("144 libere"), "144 free");
  assert.equal(t("1.248 au salvat concertul"), "1.248 saved the show");
  assert.equal(t("2 zile 14 h"), "2 days 14 h");
  assert.equal(t("Urmează Smiley la 20:00"), "Up next: Smiley at 20:00");
  assert.equal(t("Nimeni n-a postat pe 7 iulie."), "Nobody posted on 7 July.");
  assert.equal(t("Aplicația Beach, Please!"), "The Beach, Please! app");
  assert.equal(t("Acum e perioada NIBIRU; aici sunt pozele de la Beach, Please!"), "It's NIBIRU season now; here are the photos from Beach, Please!");
});

test("the toolkit, Vibo and planning texts (en-trusa.js)", () => {
  assert.equal(t("Întreabă-l pe Vibo"), "Ask Vibo");
  assert.equal(t("Asistentul festivalului: drum, program, cort, tren, ajutor"), "Your festival assistant: directions, schedule, tent, train, help");
  assert.equal(t("Momentul VibeSync · o dată pe oră · postează o amintire"), "The VibeSync Moment · once an hour · post a memory");
  assert.equal(t("Fă o poză acum"), "Take a photo now");
  assert.equal(t("Acces general 82%"), "General access 82%");
  assert.equal(t("Ține apăsat 2 secunde ca să trimiți · prim ajutor la Beach, Please! Stage"), "Hold for 2 seconds to send · first aid at Beach, Please! Stage");
  assert.equal(t("Mergi la B.U.G. Mafia"), "Go to B.U.G. Mafia");
});
