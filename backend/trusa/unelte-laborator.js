"use strict";

/* Trusa de festival · Creație, știință și comunicare (unelte noi). Totul rulează pe telefon, fără upload:
   estomparea pozei, alegerea celor mai bune cadre, cerul de deasupra scenei, samplerul, dubla fantă, gravitația și
   cardul de comunicare fără voce. */
(() => {
  const T = window.vsKitTools = window.vsKitTools || {};
  const pickFiles = (multiple = false) => new Promise(resolve => { const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", multiple }); input.onchange = () => resolve([...input.files]); input.click(); });
  const loadImage = file => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = URL.createObjectURL(file); });
  const saveCanvas = async (h, canvas, name) => {
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", .9)), file = new File([blob], name, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); h.toast("Poza e salvată.");
  };

  T.estompare = { title: "Ascunde fețe înainte să postezi", icon: "eyeoff", group: "lab", tone: "#ff8fbd", text: "Treci cu degetul peste fețe, brățări sau numere; poza se schimbă doar pe telefon",
    open(h) {
      h.draw(`<p class="m-lead">Alege o poză, apoi trage cu degetul peste ce vrei să ascunzi.</p><button type="button" class="m-btn" data-k="pick">Alege poza</button><div class="k-canvas"></div>`);
      h.act({ pick: async () => {
        const [file] = await pickFiles(); if (!file) return;
        const img = await loadImage(file), scale = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas"), x = c.getContext("2d");
        c.width = img.width * scale; c.height = img.height * scale; x.drawImage(img, 0, 0, c.width, c.height);
        const box = h.$(".k-canvas"); box.innerHTML = ""; box.append(c); c.style.cssText = "width:100%;border-radius:14px;touch-action:none";
        const block = Math.max(10, Math.round(c.width / 40));
        const pixelate = (px, py) => { const r = block * 2; for (let i = px - r; i < px + r; i += block) for (let j = py - r; j < py + r; j += block) { const d = x.getImageData(Math.max(0, i), Math.max(0, j), 1, 1).data; x.fillStyle = `rgb(${d[0]},${d[1]},${d[2]})`; x.fillRect(i - i % block, j - j % block, block, block); } };
        let down = false; const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
        c.onpointerdown = e => { down = true; c.setPointerCapture(e.pointerId); pixelate(...at(e)); }; c.onpointermove = e => down && pixelate(...at(e)); c.onpointerup = () => { down = false; };
        box.insertAdjacentHTML("beforeend", '<div class="k-two"><button type="button" class="m-btn" data-k="save">Salvează poza</button><button type="button" class="m-btn is-ghost" data-k="pick">Altă poză</button></div>');
        h.act({ save: () => saveCanvas(h, c, "vibesync-ascuns.jpg") });
      } });
    } };

  T.selectie = { title: "Cele mai bune cadre", icon: "image", group: "lab", tone: "#f1c573", text: "Alegi o rafală de poze; telefonul le ordonează după claritate și lumină, fără să le trimită",
    open(h) {
      h.draw(`<p class="m-lead">Alege 2–30 de poze din aceeași rafală.</p><button type="button" class="m-btn" data-k="pick">Alege pozele</button><div class="k-grid"></div>`);
      const measure = img => { const c = document.createElement("canvas"), w = 220, ht = Math.round(220 * img.height / img.width); c.width = w; c.height = ht; const x = c.getContext("2d"); x.drawImage(img, 0, 0, w, ht);
        const d = x.getImageData(0, 0, w, ht).data, g = new Float32Array(w * ht); let sum = 0, dark = 0, light = 0;
        for (let i = 0; i < w * ht; i++) { const v = (d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114) / 255; g[i] = v; sum += v; if (v < .03) dark++; if (v > .97) light++; }
        let lap = 0, m = 0, n = 0; for (let y = 1; y < ht - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; lap += l * l; m += l; n++; }
        const sharp = lap / n - (m / n) ** 2, mean = sum / (w * ht), clip = (dark + light) / (w * ht);
        return { sharp, exposure: 1 - Math.abs(mean - .45) * 2 - clip * 3 }; };
      h.act({ pick: async () => {
        const files = (await pickFiles(true)).slice(0, 30); if (!files.length) return;
        const items = []; for (const f of files) { const img = await loadImage(f); items.push({ f, img, ...measure(img) }); }
        const maxS = Math.max(...items.map(i => i.sharp)) || 1; items.forEach(i => { i.score = Math.round(70 * i.sharp / maxS + 30 * Math.max(0, i.exposure)); }); items.sort((a, b) => b.score - a.score);
        h.$(".k-grid").innerHTML = items.map((i, n) => `<figure class="k-shot ${n ? "" : "is-best"}"><img src="${i.img.src}" alt=""><figcaption>${n ? "" : "Cea mai bună · "}${i.score}/100 · ${i.sharp / maxS > .8 ? "clară" : i.sharp / maxS > .5 ? "puțin mișcată" : "mișcată"}${i.exposure < .3 ? ", lumină slabă" : ""}</figcaption></figure>`).join("");
      } });
    } };

  T.cer = { title: "Cerul de deasupra scenei", icon: "sparkle", group: "lab", tone: "#8adcff", text: "Unde sunt Luna și planetele acum, de la Costinești; îndreaptă telefonul spre ele",
    open(h) {
      const LAT = 43.95 * Math.PI / 180, LON = 28.64, rad = Math.PI / 180, rev = x => ((x % 360) + 360) % 360;
      /* Elemente orbitale simplificate (Paul Schlyter), precizie de câteva grade, cât să știi încotro să privești. */
      const EL = { Mercur: [48.3313, 3.24587e-5, 7.0047, 5e-8, 29.1241, 1.01444e-5, .387098, .205635, 5.59e-10, 168.6562, 4.0923344368], Venus: [76.6799, 2.4659e-5, 3.3946, 2.75e-8, 54.891, 1.38374e-5, .72333, .006773, -1.302e-9, 48.0052, 1.6021302244], Marte: [49.5574, 2.11081e-5, 1.8497, -1.78e-8, 286.5016, 2.92961e-5, 1.523688, .093405, 2.516e-9, 18.6021, .5240207766], Jupiter: [100.4542, 2.76854e-5, 1.303, -1.557e-7, 273.8777, 1.64505e-5, 5.20256, .048498, 4.469e-9, 19.895, .0830853001], Saturn: [113.6634, 2.3898e-5, 2.4886, -1.081e-7, 339.3939, 2.97661e-5, 9.55475, .055546, -9.499e-9, 316.967, .0334442282] };
      const kepler = (M, e) => { let E = M + e * Math.sin(M) * (1 + e * Math.cos(M)); for (let i = 0; i < 5; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return E; };
      const helio = (el, d) => { const [N0, N1, i0, i1, w0, w1, a, e0, e1, M0, M1] = el, N = (N0 + N1 * d) * rad, i = (i0 + i1 * d) * rad, w = (w0 + w1 * d) * rad, e = e0 + e1 * d, M = rev(M0 + M1 * d) * rad, E = kepler(M, e);
        const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E), v = Math.atan2(yv, xv), r = Math.hypot(xv, yv);
        return [r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(i)), r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(i)), r * Math.sin(v + w) * Math.sin(i)]; };
      const sky = date => { const d = (date - Date.UTC(1999, 11, 31)) / 864e5, ecl = (23.4393 - 3.563e-7 * d) * rad;
        const ws = (282.9404 + 4.70935e-5 * d) * rad, es = .016709 - 1.151e-9 * d, Ms = rev(356.047 + .9856002585 * d) * rad, Es = kepler(Ms, es), xs = Math.cos(Es) - es, ys = Math.sqrt(1 - es * es) * Math.sin(Es), vs = Math.atan2(ys, xs), rs = Math.hypot(xs, ys), lon = vs + ws;
        const sun = [rs * Math.cos(lon), rs * Math.sin(lon), 0], gmst = rev(280.46061837 + 360.98564736629 * (d - 1.5) ), lst = rev(gmst + LON) * rad;
        const altaz = ([x, y, z]) => { const xe = x, ye = y * Math.cos(ecl) - z * Math.sin(ecl), ze = y * Math.sin(ecl) + z * Math.cos(ecl), ra = Math.atan2(ye, xe), dec = Math.atan2(ze, Math.hypot(xe, ye)), H = lst - ra;
          const alt = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * Math.cos(dec) * Math.cos(H));
          return { alt: alt / rad, az: rev(az / rad) }; };
        const out = Object.entries(EL).map(([name, el]) => { const p = helio(el, d); return { name, ...altaz([p[0] + sun[0], p[1] + sun[1], p[2]]) }; });
        const Mm = rev(115.3654 + 13.0649929509 * d) * rad, Nm = (125.1228 - .0529538083 * d) * rad, wm = (318.0634 + .1643573223 * d) * rad, Em = kepler(Mm, .0549), xm = 60.2666 * (Math.cos(Em) - .0549), ym = 60.2666 * Math.sqrt(1 - .0549 ** 2) * Math.sin(Em), vm = Math.atan2(ym, xm), im = 5.1454 * rad;
        const moon = [Math.cos(Nm) * Math.cos(vm + wm) - Math.sin(Nm) * Math.sin(vm + wm) * Math.cos(im), Math.sin(Nm) * Math.cos(vm + wm) + Math.cos(Nm) * Math.sin(vm + wm) * Math.cos(im), Math.sin(vm + wm) * Math.sin(im)];
        return [{ name: "Luna", ...altaz(moon) }, ...out].sort((a, b) => b.alt - a.alt); };
      const side = az => ["nord", "nord-est", "est", "sud-est", "sud", "sud-vest", "vest", "nord-vest"][Math.round(az / 45) % 8];
      let facing = null;
      const draw = () => { const list = sky(Date.now());
        h.draw(`<p class="m-lead">Acum, ${new Date().toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}, de la Costinești.</p>
          ${list.map(o => `<article class="m-card ${o.alt > 0 ? "is-hero" : ""}"><div class="m-row"><b>${o.name}</b><span class="m-time">${o.alt > 0 ? `${Math.round(o.alt)}° deasupra orizontului` : "sub orizont"}</span></div><p class="m-meta">Spre ${side(o.az)} (${Math.round(o.az)}°)${facing !== null && o.alt > 0 ? ` · ${Math.abs(((o.az - facing + 540) % 360) - 180) < 20 ? "<b>e în fața ta</b>" : `întoarce-te ${((o.az - facing + 360) % 360) < 180 ? "la dreapta" : "la stânga"}`}` : ""}</p></article>`).join("")}
          <button type="button" class="m-btn is-ghost" data-k="compass">Folosește busola</button><p class="m-meta">Calcul astronomic pe telefon, precizie de 1–2 grade.</p>`); };
      h.act({ compass: async () => { h.cleanup(await h.heading(deg => { facing = deg; draw(); })); } });
      const timer = setInterval(draw, 60000); h.cleanup(() => clearInterval(timer));
      draw();
    } };

  T.sampler = { title: "Samplerul festivalului", icon: "equalizer", group: "lab", tone: "#c98bff", text: "Opt sunete și un ritm de 16 pași; îți salvezi variantele pe telefon",
    open(h) {
      const ac = new (window.AudioContext || window.webkitAudioContext)(), out = ac.createGain(); out.gain.value = .6; out.connect(ac.destination);
      const env = (node, t, a, d, peak = 1) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.001, t + a + d); node.connect(g); g.connect(out); return g; };
      const noise = () => { const b = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; return s; };
      const osc = (type, f, t) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); return o; };
      const PADS = [["Kick", t => { const o = osc("sine", 150, t); o.frequency.exponentialRampToValueAtTime(40, t + .2); env(o, t, .002, .35); o.start(t); o.stop(t + .4); }],
        ["Snare", t => { const n = noise(); env(n, t, .001, .18, .6); n.start(t); n.stop(t + .2); }], ["Hi-hat", t => { const n = noise(), f = ac.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 7000; n.connect(f); env(f, t, .001, .05, .4); n.start(t); n.stop(t + .08); }],
        ["Clap", t => [0, .012, .024].forEach(k => { const n = noise(), f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1500; n.connect(f); env(f, t + k, .001, .1, .5); n.start(t + k); n.stop(t + k + .12); })],
        ["Bas", t => { const o = osc("sawtooth", 55, t), f = ac.createBiquadFilter(); f.frequency.value = 300; o.connect(f); env(f, t, .01, .3, .5); o.start(t); o.stop(t + .35); }],
        ["Acord", t => [261.6, 329.6, 392].forEach(fr => { const o = osc("triangle", fr, t); env(o, t, .02, .5, .2); o.start(t); o.stop(t + .55); })],
        ["Lead", t => { const o = osc("square", 659.3, t); env(o, t, .01, .2, .15); o.start(t); o.stop(t + .25); }], ["Riser", t => { const o = osc("sawtooth", 200, t); o.frequency.exponentialRampToValueAtTime(1600, t + .8); env(o, t, .6, .2, .2); o.start(t); o.stop(t + 1); }]];
      let grid = h.store.get("sampler", PADS.map(() => Array(16).fill(false))), step = 0, timer = 0, bpm = 124;
      const draw = () => h.draw(`<div class="k-pads">${PADS.map(([n], i) => `<button type="button" class="k-pad" data-k="pad" data-id="${i}">${n}</button>`).join("")}</div>
        <div class="k-seq">${grid.map((row, r) => `<div class="k-seq-row"><small>${PADS[r][0]}</small>${row.map((on, c) => `<button type="button" class="k-step ${on ? "is-on" : ""} ${c === step && timer ? "is-now" : ""}" data-k="cell" data-id="${r}-${c}" aria-label="${PADS[r][0]} pasul ${c + 1}" aria-pressed="${on}"></button>`).join("")}</div>`).join("")}</div>
        <div class="k-two"><button type="button" class="m-btn" data-k="play">${timer ? "Oprește" : "Pornește ritmul"}</button><button type="button" class="m-btn is-ghost" data-k="clear">Golește</button></div><p class="m-meta">${bpm} BPM · ritmul se salvează singur pe telefon.</p>`);
      const tick = () => { const t = ac.currentTime + .02; grid.forEach((row, r) => row[step] && PADS[r][1](t)); step = (step + 1) % 16; h.$(".k-seq") && h.$(".k-seq").querySelectorAll(".k-step").forEach(b => b.classList.toggle("is-now", +b.dataset.id.split("-")[1] === step)); };
      h.act({ pad: b => { ac.resume(); PADS[+b.dataset.id][1](ac.currentTime + .01); }, cell: b => { const [r, c] = b.dataset.id.split("-").map(Number); grid[r][c] = !grid[r][c]; h.store.set("sampler", grid); b.classList.toggle("is-on"); b.setAttribute("aria-pressed", grid[r][c]); },
        play: () => { ac.resume(); if (timer) { clearInterval(timer); timer = 0; } else timer = setInterval(tick, 60000 / bpm / 4); draw(); }, clear: () => { grid = PADS.map(() => Array(16).fill(false)); h.store.set("sampler", grid); draw(); } });
      h.cleanup(() => { clearInterval(timer); ac.close(); });
      draw();
    } };

  const sim = (h, html) => { h.draw(html); const c = h.$("canvas"), dpr = Math.min(2, devicePixelRatio || 1); c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; const x = c.getContext("2d"); x.scale(dpr, dpr); return { c, x, w: c.clientWidth, ht: c.clientHeight }; };

  T.fanta = { title: "Dubla fantă", icon: "layers", group: "lab", tone: "#8adcff", text: "Particulele trec una câte una prin două fante; vezi cum apare modelul de interferență",
    open(h) {
      const { x, w, ht } = sim(h, `<canvas class="k-sim" style="width:100%;height:260px"></canvas><label class="k-range">Distanța dintre fante<input type="range" min="2" max="12" value="5" data-k="d"></label><label class="k-range">Lungimea de undă (culoarea)<input type="range" min="400" max="700" value="530" data-k="l"></label><div class="k-two"><button type="button" class="m-btn" data-k="burst">Trimite 500</button><button type="button" class="m-btn is-ghost" data-k="clear">Golește</button></div><p class="m-meta" id="k-count">0 particule</p>`);
      let d = 5, lam = 530, count = 0, hist = new Float32Array(w);
      const I = u => { const k = Math.PI * d * u / (lam / 100), b = Math.PI * 1.2 * u / (lam / 100); const s = b ? Math.sin(b) / b : 1; return Math.cos(k) ** 2 * s * s; };
      const color = () => `hsl(${Math.round(270 - (lam - 400) * .9)},90%,65%)`;
      const shoot = n => { x.fillStyle = color(); for (let i = 0; i < n; i++) { let px; do { px = Math.random() * w; } while (Math.random() > I((px - w / 2) / w * 6)); x.globalAlpha = .7; x.fillRect(px, Math.random() * (ht - 60), 1.5, 1.5); hist[Math.floor(px)]++; count++; }
        x.globalAlpha = 1; x.clearRect(0, ht - 56, w, 56); const max = Math.max(...hist) || 1; x.beginPath(); for (let i = 0; i < w; i++) x.lineTo(i, ht - 4 - 50 * hist[i] / max); x.strokeStyle = color(); x.stroke(); h.$("#k-count").textContent = count + " particule"; };
      const clear = () => { x.clearRect(0, 0, w, ht); hist = new Float32Array(w); count = 0; h.$("#k-count").textContent = "0 particule"; };
      h.body.addEventListener("change", e => { if (e.target.dataset.k === "d") d = +e.target.value; if (e.target.dataset.k === "l") lam = +e.target.value; clear(); });
      const timer = setInterval(() => h.alive() && shoot(6), 60); h.cleanup(() => clearInterval(timer));
      h.act({ burst: () => shoot(500), clear });
    } };

  T.gravitatie = { title: "Gravitația pe ecran", icon: "sparkle", group: "lab", tone: "#f1c573", text: "Atingi ecranul ca să pui stele; alegi masa și urmărești orbitele și ciocnirile",
    open(h) {
      const { c, x, w, ht } = sim(h, `<canvas class="k-sim" style="width:100%;height:320px;touch-action:none"></canvas><label class="k-range">Masa corpului nou<input type="range" min="1" max="60" value="8" data-k="m"></label><div class="k-two"><button type="button" class="m-btn is-ghost" data-k="clear">Golește</button><button type="button" class="m-btn is-ghost" data-k="system">Sistem solar mic</button></div><p class="m-meta">Trage ca să dai viteză. Corpurile care se ating se unesc.</p>`);
      let mass = 8, bodies = [], start = null;
      const system = () => { bodies = [{ x: w / 2, y: ht / 2, vx: 0, vy: 0, m: 400 }]; [50, 85, 125].forEach((r, i) => { const v = Math.sqrt(400 / r) * .9; bodies.push({ x: w / 2 + r, y: ht / 2, vx: 0, vy: v * (i % 2 ? -1 : 1), m: 2 + i }); }); };
      system();
      h.body.addEventListener("change", e => { if (e.target.dataset.k === "m") mass = +e.target.value; });
      const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.onpointerdown = e => { start = pos(e); c.setPointerCapture(e.pointerId); };
      c.onpointerup = e => { if (!start) return; const [ex, ey] = pos(e); bodies.push({ x: start[0], y: start[1], vx: (ex - start[0]) / 40, vy: (ey - start[1]) / 40, m: mass }); start = null; };
      let raf = 0; const step = () => {
        for (let k = 0; k < 4; k++) { for (const a of bodies) { let ax = 0, ay = 0; for (const b of bodies) { if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y, r2 = dx * dx + dy * dy + 25; const f = b.m / (r2 * Math.sqrt(r2)); ax += f * dx; ay += f * dy; } a.vx += ax * .25; a.vy += ay * .25; } for (const a of bodies) { a.x += a.vx * .25; a.y += a.vy * .25; } }
        for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) { const a = bodies[i], b = bodies[j], r = Math.cbrt(a.m) + Math.cbrt(b.m); if (Math.hypot(a.x - b.x, a.y - b.y) < r) { const m = a.m + b.m; Object.assign(a, { x: (a.x * a.m + b.x * b.m) / m, y: (a.y * a.m + b.y * b.m) / m, vx: (a.vx * a.m + b.vx * b.m) / m, vy: (a.vy * a.m + b.vy * b.m) / m, m }); bodies.splice(j--, 1); } }
        bodies = bodies.filter(b => b.x > -w && b.x < 2 * w && b.y > -ht && b.y < 2 * ht);
        x.fillStyle = "rgba(6,6,5,.25)"; x.fillRect(0, 0, w, ht); for (const b of bodies) { x.beginPath(); x.arc(b.x, b.y, Math.max(1.5, Math.cbrt(b.m)), 0, 7); x.fillStyle = b.m > 100 ? "#f1c573" : "#bce683"; x.fill(); }
        if (h.alive()) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step); h.cleanup(() => cancelAnimationFrame(raf));
      h.act({ clear: () => { bodies = []; }, system });
    } };

  T.comunicare = { title: "Card de comunicare", icon: "hand", group: "acces", tone: "#bce683", text: "Arăți personalului o pictogramă și un mesaj scurt, mare, în mai multe limbi; merge fără semnal",
    open(h) {
      const LANGS = { ro: "Română", en: "English", de: "Deutsch", hu: "Magyar" };
      const CARDS = [["🆘", { ro: "Am nevoie de ajutor", en: "I need help", de: "Ich brauche Hilfe", hu: "Segítségre van szükségem" }], ["🩺", { ro: "Am nevoie de un medic", en: "I need a medic", de: "Ich brauche einen Arzt", hu: "Orvosra van szükségem" }],
        ["🦻", { ro: "Nu aud. Scrieți-mi, vă rog", en: "I can't hear. Please write it down", de: "Ich höre nicht. Bitte schreiben Sie", hu: "Nem hallok. Kérem, írja le" }], ["💧", { ro: "Unde găsesc apă?", en: "Where can I find water?", de: "Wo gibt es Wasser?", hu: "Hol találok vizet?" }],
        ["🚻", { ro: "Unde e toaleta?", en: "Where is the toilet?", de: "Wo ist die Toilette?", hu: "Hol van a mosdó?" }], ["🧭", { ro: "M-am pierdut de prieteni", en: "I lost my friends", de: "Ich habe meine Freunde verloren", hu: "Elvesztettem a barátaimat" }],
        ["⚠️", { ro: "Am o alergie", en: "I have an allergy", de: "Ich habe eine Allergie", hu: "Allergiás vagyok" }], ["😵", { ro: "Mi-e rău", en: "I feel sick", de: "Mir ist schlecht", hu: "Rosszul vagyok" }],
        ["🔇", { ro: "Am nevoie de un loc liniștit", en: "I need a quiet place", de: "Ich brauche einen ruhigen Ort", hu: "Csendes helyre van szükségem" }], ["🗣️", { ro: "Nu vorbesc româna", en: "I don't speak Romanian", de: "Ich spreche kein Rumänisch", hu: "Nem beszélek románul" }]];
      let lang = h.store.get("card-lang", "ro"), big = null;
      const draw = () => h.draw(big !== null ? `<button type="button" class="k-bigcard" data-k="small"><span>${CARDS[big][0]}</span><b>${h.esc(CARDS[big][1][lang])}</b>${lang !== "ro" ? `<small>${h.esc(CARDS[big][1].ro)}</small>` : ""}</button><p class="m-meta">Atinge cardul ca să te întorci.</p>`
        : `<div class="m-chips">${Object.entries(LANGS).map(([id, n]) => `<button type="button" class="m-chip" data-k="lang" data-id="${id}" aria-pressed="${id === lang}">${n}</button>`).join("")}</div>
          <div class="k-cards">${CARDS.map(([e, t], i) => `<button type="button" class="k-cardbtn" data-k="big" data-id="${i}"><span>${e}</span>${h.esc(t[lang])}</button>`).join("")}</div>`);
      h.act({ lang: b => { lang = b.dataset.id; h.store.set("card-lang", lang); draw(); }, big: b => { big = +b.dataset.id; h.awake().then(stop => h.cleanup(stop)).catch(() => {}); draw(); }, small: () => { big = null; draw(); } });
      draw();
    } };
})();
