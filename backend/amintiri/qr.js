"use strict";

/* Cod QR, fără bibliotecă: text (UTF-8, modul „byte”), corecție de erori M (~15%), versiunile 1–10 (până la 213 octeți,
   destul pentru orice link al site-ului). Urmează standardul ISO/IEC 18004: biți de date, Reed–Solomon pe GF(256),
   blocuri întrețesute, tiparele fixe, cea mai bună dintre cele 8 măști și biții de format/versiune.
     vsQR.matrix(text) → { size, dark(x, y) }      vsQR.svg(text, { label }) → <svg> cu marginea albă de 4 module
   Pagina de Momente îl folosește ca să deschidă camera de pe telefon (mobile.html#moment). */
const vsQR = (() => {
  /* Corecția M pentru versiunile 1–10: câți octeți de corecție are fiecare bloc și câte blocuri sunt. */
  const ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const FORMAT_M = 0;   /* biții nivelului M în informația de format */

  /* Câte module rămân pentru date (după tiparele fixe), pentru o versiune. */
  function rawModules(version) {
    let result = (16 * version + 128) * version + 64;
    if (version >= 2) {
      const align = Math.floor(version / 7) + 2;
      result -= (25 * align - 10) * align - 55;
      if (version >= 7) result -= 36;
    }
    return result;
  }
  const dataCodewords = version => Math.floor(rawModules(version) / 8) - ECC_PER_BLOCK[version] * BLOCKS[version];

  /* ---------- Reed–Solomon pe GF(2^8), polinomul 0x11D ---------- */
  function multiply(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
  }
  function divisor(degree) {
    const result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = multiply(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = multiply(root, 0x02);
    }
    return result;
  }
  function remainder(data, div) {
    const result = new Array(div.length).fill(0);
    for (const byte of data) {
      const factor = byte ^ result.shift();
      result.push(0);
      div.forEach((coefficient, i) => { result[i] ^= multiply(coefficient, factor); });
    }
    return result;
  }

  /* ---------- datele: mod byte, lungimea, textul, terminator, octeți de umplere ---------- */
  function utf8(text) {
    if (typeof TextEncoder !== "undefined") return [...new TextEncoder().encode(text)];
    return [...Buffer.from(text, "utf8")];
  }
  function encode(bytes, version) {
    const bits = [];
    const push = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
    push(0b0100, 4);
    push(bytes.length, version <= 9 ? 8 : 16);
    bytes.forEach(byte => push(byte, 8));
    const capacity = dataCodewords(version) * 8;
    push(0, Math.min(4, capacity - bits.length));
    push(0, (8 - bits.length % 8) % 8);
    const words = [];
    for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
    for (let pad = 0xec; words.length < dataCodewords(version); pad ^= 0xec ^ 0x11) words.push(pad);
    return words;
  }
  function interleave(data, version) {
    const blocks = BLOCKS[version], eccLength = ECC_PER_BLOCK[version];
    const raw = Math.floor(rawModules(version) / 8);
    const short = blocks - raw % blocks;
    const shortLength = Math.floor(raw / blocks);
    const div = divisor(eccLength);
    const list = [];
    for (let i = 0, k = 0; i < blocks; i++) {
      const chunk = data.slice(k, k + shortLength - eccLength + (i < short ? 0 : 1));
      k += chunk.length;
      const ecc = remainder(chunk, div);
      if (i < short) chunk.push(0);
      list.push(chunk.concat(ecc));
    }
    const result = [];
    for (let i = 0; i < list[0].length; i++) {
      list.forEach((block, j) => { if (i !== shortLength - eccLength || j >= short) result.push(block[i]); });
    }
    return result;
  }

  /* ---------- desenul: tiparele fixe, apoi datele în zig-zag ---------- */
  function build(version, codewords, mask) {
    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => new Array(size).fill(false));
    const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, dark) => { grid[y][x] = dark; fixed[y][x] = true; };

    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, distance = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, distance !== 2 && distance !== 4);
      }
    }
    if (version >= 2) {
      const count = Math.floor(version / 7) + 2;
      const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
      const positions = [6];
      for (let position = size - 7; positions.length < count; position -= step) positions.splice(1, 0, position);
      positions.forEach((x, i) => positions.forEach((y, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === count - 1) || (i === count - 1 && j === 0)) return;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }));
    }
    drawFormat(set, size, mask);
    if (version >= 7) {
      let rest = version;
      for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
      const bits = version << 12 | rest;
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) === 1, a = size - 11 + i % 3, b = Math.floor(i / 3);
        set(a, b, dark);
        set(b, a, dark);
      }
    }

    let index = 0;
    const total = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vertical = 0; vertical < size; vertical++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vertical : vertical;
          if (fixed[y][x] || index >= total) continue;
          grid[y][x] = ((codewords[index >>> 3] >>> (7 - (index & 7))) & 1) === 1;
          index += 1;
        }
      }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!fixed[y][x] && MASKS[mask](x, y)) grid[y][x] = !grid[y][x];
    }
    return { size, grid };
  }
  function drawFormat(set, size, mask) {
    const data = FORMAT_M << 3 | mask;
    let rest = data;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const bits = (data << 10 | rest) ^ 0x5412;
    const bit = i => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  }
  const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    x => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0,
    (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
  ];

  /* Penalizarea standard: șiruri lungi de aceeași culoare, pătrate 2×2, tipare care seamănă cu colțurile, echilibrul
     dintre negru și alb. Câștigă masca cu cea mai mică penalizare. */
  function penalty({ size, grid }) {
    let score = 0;
    const line = get => {
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && get(i) === get(i - 1)) { run += 1; continue; }
        if (run >= 5) score += 3 + run - 5;
        run = 1;
      }
      const pattern = [true, false, true, true, true, false, true];
      for (let i = 0; i + 7 <= size; i++) {
        if (!pattern.every((dark, k) => get(i + k) === dark)) continue;
        const before = i >= 4 && [1, 2, 3, 4].every(k => !get(i - k));
        const after = i + 11 <= size && [7, 8, 9, 10].every(k => !get(i + k));
        if (before || after) score += 40;
      }
    };
    for (let y = 0; y < size; y++) line(x => grid[y][x]);
    for (let x = 0; x < size; x++) line(y => grid[y][x]);
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const dark = grid[y][x];
      if (dark === grid[y][x + 1] && dark === grid[y + 1][x] && dark === grid[y + 1][x + 1]) score += 3;
    }
    const darkCount = grid.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
    const total = size * size;
    score += (Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1) * 10;
    return score;
  }

  function matrix(text) {
    const bytes = utf8(String(text));
    let version = 1;
    while (version <= 10 && 4 + (version <= 9 ? 8 : 16) + bytes.length * 8 > dataCodewords(version) * 8) version += 1;
    if (version > 10) throw new Error("Textul e prea lung pentru codul QR.");
    const codewords = interleave(encode(bytes, version), version);
    let best = null, bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const candidate = build(version, codewords, mask);
      const score = penalty(candidate);
      if (score < bestScore) { best = candidate; bestScore = score; }
    }
    return { size: best.size, version, dark: (x, y) => best.grid[y][x] };
  }

  /* Un singur <path> cu toate modulele negre, pe alb, cu marginea liniștită de 4 module pe care o cer cititoarele. */
  function svg(text, { label = "Cod QR" } = {}) {
    const code = matrix(text);
    const quiet = 4, full = code.size + quiet * 2;
    let path = "";
    for (let y = 0; y < code.size; y++) {
      for (let x = 0; x < code.size; x++) {
        if (!code.dark(x, y)) continue;
        let run = 1;
        while (x + run < code.size && code.dark(x + run, y)) run += 1;
        path += `M${x + quiet} ${y + quiet}h${run}v1h-${run}z`;
        x += run - 1;
      }
    }
    const safe = String(label).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    return `<svg class="qr" viewBox="0 0 ${full} ${full}" role="img" aria-label="${safe}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect width="${full}" height="${full}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  }

  return { matrix, svg };
})();

if (typeof module !== "undefined") module.exports = vsQR;
