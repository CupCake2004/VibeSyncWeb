"use strict";

/* Trusa de festival · Poze și comunicare (unelte noi). Totul rulează pe telefon, fără upload:
   estomparea pozei, alegerea celor mai bune cadre și cardul de comunicare fără voce. */
(() => {
  const T = window.vsKitTools = window.vsKitTools || {};
  const pickFiles = (multiple = false) => new Promise(resolve => { const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", multiple }); input.onchange = () => resolve([...input.files]); input.click(); });
  const loadImage = file => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = URL.createObjectURL(file); });
  const saveCanvas = async (h, canvas, name) => {
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", .9)), file = new File([blob], name, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); h.toast("Poza e salvată.");
  };

  T.estompare = { title: "Ascunde fețe în poză", icon: "eyeoff", group: "lab", tone: "#ff8fbd", text: "Treci cu degetul peste fețe sau brățări și ele devin pixeli; apoi salvezi poza",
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

  T.selectie = { title: "Cea mai bună poză", icon: "image", group: "lab", tone: "#f1c573", text: "Din mai multe poze făcute la rând, o alege pe cea mai clară",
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
