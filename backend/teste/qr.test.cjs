"use strict";

/* Codul QR de pe pagina Momentelor (backend/amintiri/qr.js). Că se citește cu adevărat s-a verificat cu cititorul
   de coduri din macOS (CoreImage), pentru versiunile 1–10; aici se verifică structura, ca să nu se strice la o schimbare. */
const assert = require("node:assert/strict");
const test = require("node:test");
const qr = require("../amintiri/qr.js");

/* Colțul de căutare: pătrat negru 7×7, inel alb, pătrat negru 3×3 în mijloc. */
function finderAt(code, left, top) {
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3));
    if (code.dark(left + x, top + y) !== (ring !== 2)) return false;
  }
  return true;
}

test("the smallest version that fits is used, and the size follows it", () => {
  const cases = [["hi", 1], ["https://vibesync.ro/mobile.html#moment", 3], ["x".repeat(84), 5], ["u".repeat(213), 10]];
  for (const [text, version] of cases) {
    const code = qr.matrix(text);
    assert.equal(code.version, version, text.slice(0, 20));
    assert.equal(code.size, version * 4 + 17);
  }
});

test("the three finder corners and the timing lines are in place", () => {
  const code = qr.matrix("http://localhost:5173/frontend/mobile.html#moment");
  const last = code.size - 7;
  assert.ok(finderAt(code, 0, 0) && finderAt(code, last, 0) && finderAt(code, 0, last));
  for (let i = 8; i < code.size - 8; i++) {
    assert.equal(code.dark(i, 6), i % 2 === 0);
    assert.equal(code.dark(6, i), i % 2 === 0);
  }
  assert.equal(code.dark(8, code.size - 8), true);   /* modulul negru fix */
});

test("the same text always gives the same code, and diacritics are UTF-8", () => {
  const a = qr.matrix("Momentul VibeSync: ăîșțâ"), b = qr.matrix("Momentul VibeSync: ăîșțâ");
  for (let y = 0; y < a.size; y++) for (let x = 0; x < a.size; x++) assert.equal(a.dark(x, y), b.dark(x, y));
  /* 29 de octeți în UTF-8 (nu 24 de litere): nu mai încap în versiunea 2 (maxim 26), cum încape textul fără diacritice. */
  assert.equal(a.version, 3);
  assert.equal(qr.matrix("Momentul VibeSync: aistta").version, 2);
});

test("text that does not fit in version 10 is refused, and the SVG has the white margin", () => {
  assert.throws(() => qr.matrix("z".repeat(214)), /prea lung/);
  const svg = qr.svg("hi", { label: "Test <QR>" });
  assert.match(svg, /viewBox="0 0 29 29"/);
  assert.match(svg, /aria-label="Test &lt;QR&gt;"/);
});
