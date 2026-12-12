"use strict";

/* Actualizarea pe loc (comun/schimba-pe-loc.js) e încărcată înaintea telefonului, iar redesenarea o încearcă prima: fără ea,
   pozele din Amintiri se reîncarcă la fiecare schimbare. Comportamentul în pagină se verifică în browser. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const read = file => fs.readFileSync(path.join(__dirname, "../..", file), "utf8");

test("the phone loads the in-place update before the app and tries it before a full redraw", () => {
  const page = read("frontend/mobile.html"), app = read("backend/telefon/mobile.js");
  assert.ok(page.indexOf("schimba-pe-loc.js") > 0 && page.indexOf("schimba-pe-loc.js") < page.indexOf("telefon/mobile.js"));
  const render = app.slice(app.indexOf("function render(animate = false)"));
  assert.ok(render.indexOf("patchPage()") > 0 && render.indexOf("patchPage()") < render.indexOf("$main.innerHTML"));
});
