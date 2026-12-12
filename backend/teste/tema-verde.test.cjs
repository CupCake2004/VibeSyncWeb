"use strict";

/* Tema verde (frontend/comun/tema-verde.css și frontend/telefon/tema-verde-telefon.css) e generată din celelalte foi de
   stil de instrumente/tema-verde.py. Dacă cineva schimbă o culoare în CSS și uită să ruleze scriptul, Beach, Please!
   rămâne cu stilul vechi: testul pică și spune ce comandă trebuie rulată. Fără Python pe mașină, testul e sărit. */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..", "..");
/* Pe Windows, „python3” poate fi doar scurtătura spre Microsoft Store: pornește, dar iese cu eroare. De aceea contează codul. */
const python = ["python3", "python"].find(cmd => spawnSync(cmd, ["--version"]).status === 0);

test("the green theme is up to date with the CSS it is generated from", { skip: !python && "Python lipsește" }, () => {
  const run = spawnSync(python, [path.join(root, "instrumente", "tema-verde.py"), "--check"], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 0, (run.stdout + run.stderr).trim());
});
