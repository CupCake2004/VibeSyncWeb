"use strict";

/* Camere cu numărare AI (pagina Organizator → Aglomerație).
   O cameră (camera laptopului, o cameră IP deschisă în browser sau o filmare încărcată de organizator) e analizată cadru cu
   cadru de COCO-SSD, un model de recunoaștere a obiectelor antrenat și pe „person”, care rulează în browser cu TensorFlow.js:
   imaginea nu pleacă nicăieri, doar numărul. Din câți oameni vede și câți încap în cadru când zona e plină iese procentul
   zonei; la fiecare 10 secunde (media ultimelor cadre) se scrie în Firestore: occupancy/<festival>_<zonă>, source "camera"
   (organizator-hub.js → vsOrgCamera.send). De acolo merge în Pulsul festivalului, Festival Intelligence și pe harta vie.
   Biblioteca (≈ 6 MB) se încarcă doar când pornești o cameră. */
window.vsCamera = (() => {
  const TF = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
  const COCO = "https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js";
  /* Camerele „live” din dispecerat: fiecare e un flux video care rulează în buclă (la festival, adresa camerei IP; aici,
     filmări de la festival). Un clip nou: pune-l în frontend/assets/camere/ și adaugă-l în listă. */
  const CAMERAS = [
    { id: "cam1", name: "Camera 1 · publicul din fața scenei", src: "assets/perspective-preview/beach-please-frontal-general.mp4", zone: "general" },
    { id: "cam2", name: "Camera 2 · aproape de scenă", src: "assets/perspective-preview/beach-please-front-aproape.mp4", zone: "gold" },
    { id: "cam3", name: "Camera 3 · festivalul de sus", src: "assets/festival-film.mp4", zone: "general" },
  ];
  const SEND_EVERY = 10_000;
  const KEY = "vibesync-camera";
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const cam = { zone: saved.zone || "general", capacity: saved.capacity || 40, threshold: saved.threshold || 0.45, send: saved.send !== false,
    running: false, model: null, stream: null, raf: 0, counts: [], lastSent: 0, sent: 0, status: "", error: "", count: 0, objectUrl: "" };
  let root = null;

  function load(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const script = Object.assign(document.createElement("script"), { src, async: true, crossOrigin: "anonymous" });
      script.onload = resolve;
      script.onerror = () => reject(new Error("Biblioteca de recunoaștere nu s-a încărcat (verifică internetul)."));
      document.head.append(script);
    });
  }
  async function model() {
    if (cam.model) return cam.model;
    status("Se încarcă modelul de recunoaștere a oamenilor (o singură dată)…");
    await load(TF); await load(COCO);
    cam.model = await window.cocoSsd.load({ base: "lite_mobilenet_v2" });
    return cam.model;
  }
  const remember = () => { try { localStorage.setItem(KEY, JSON.stringify({ zone: cam.zone, capacity: cam.capacity, threshold: cam.threshold, send: cam.send })); } catch {} };
  function status(text, error = "") {
    cam.status = text; cam.error = error;
    const el = root?.querySelector("#cam-status");
    if (el) { el.textContent = error || text; el.className = error ? "error" : "muted"; }
  }

  function view() {
    const zones = window.vsOrgCamera?.zones() || [];
    const crowd = Math.min(100, Math.round(cam.count / cam.capacity * 100));
    return `<div class="cam">
      <div class="cam-view" id="cam-view">
        <video id="cam-video" playsinline muted loop></video><canvas id="cam-canvas"></canvas>
        ${cam.running ? `<div class="cam-count"><b id="cam-n">${cam.count}</b>oameni · <span id="cam-p">${crowd}</span>%</div>`
          : `<div class="cam-empty">Alege o cameră live din festival, camera acestui calculator sau o filmare de-a ta.</div>`}
      </div>
      <div class="card" style="padding:14px">
        <label class="field">Zona pe care o vede camera<select id="cam-zone">${zones.map(([id, name]) => `<option value="${id}"${id === cam.zone ? " selected" : ""}>${esc(name)}</option>`).join("")}</select></label>
        <label class="field">Câți oameni încap în cadru când zona e plină (100%)<input id="cam-capacity" type="number" min="5" max="2000" value="${cam.capacity}"></label>
        <label class="field">Cât de sigur să fie modelul: <b id="cam-th">${Math.round(cam.threshold * 100)}%</b><input id="cam-threshold" type="range" min="0.2" max="0.8" step="0.05" value="${cam.threshold}"></label>
        <label class="check"><input type="checkbox" id="cam-send" ${cam.send ? "checked" : ""}> Trimite ocuparea live la 10 secunde</label>
        <div class="row">
          ${cam.running ? `<button type="button" class="btn is-red" data-cam="stop">Oprește</button>` : `
          <button type="button" class="btn is-primary" data-cam="webcam">Camera</button>
          <label class="btn">Filmarea mea<input type="file" accept="video/*" id="cam-file" hidden></label>
          <label class="field" style="flex:1 1 100%">Camerele live din festival<select id="cam-live"><option value="">Alege o cameră…</option>${CAMERAS.map(item => `<option value="${item.id}">${esc(item.name)}</option>`).join("")}</select></label>`}
        </div>
        <p id="cam-status" class="${cam.error ? "error" : "muted"}">${esc(cam.error || cam.status || "Recunoașterea rulează pe calculatorul tău. Imaginea nu se trimite nicăieri, doar numărul de oameni.")}</p>
        ${cam.sent ? `<p class="muted">Trimis de ${cam.sent} ori în sesiunea asta.</p>` : ""}
      </div></div>`;
  }
  function draw() { const box = root?.querySelector("#cam-root"); if (box) box.innerHTML = view(); }
  function mount(main) { root = main; draw(); if (cam.running) attach(); }
  function unmount() { stop(); root = null; }

  /* După o redesenare a paginii, aceeași sursă continuă în elementul video nou. */
  function attach() {
    const video = root.querySelector("#cam-video");
    if (cam.stream) video.srcObject = cam.stream; else if (cam.objectUrl) video.src = cam.objectUrl;
    video.play().catch(() => {});
    cancelAnimationFrame(cam.raf);
    loop();
  }

  async function startWith(source, file) {
    try {
      cam.error = "";
      await model();
      stopMedia();
      if (source === "webcam") {
        cam.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
      } else {
        cam.objectUrl = source === "file" ? URL.createObjectURL(file) : (CAMERAS.find(item => item.id === source) || CAMERAS[0]).src;
      }
      cam.running = true; cam.counts = []; cam.lastSent = 0;
      draw(); attach();
      window.vsOrgCamera?.log?.(`Cameră AI pornită pe ${zoneName()}`);
      status("Numără oamenii din cadru…");
    } catch (error) {
      cam.running = false;
      status("", error.name === "NotAllowedError" ? "Browserul nu are voie la cameră. Dă-i voie din bara de adrese." : error.message || "Camera nu a pornit.");
      draw();
    }
  }
  const zoneName = () => (window.vsOrgCamera?.zones() || []).find(([id]) => id === cam.zone)?.[1] || cam.zone;

  let busy = false;
  async function loop() {
    cam.raf = requestAnimationFrame(loop);
    if (busy || !root) return;
    const video = root.querySelector("#cam-video"), canvas = root.querySelector("#cam-canvas");
    if (!video || video.readyState < 2 || !video.videoWidth) return;
    busy = true;
    try {
      const found = (await cam.model.detect(video, 60, cam.threshold)).filter(item => item.class === "person");
      paint(canvas, video, found);
      cam.counts.push(found.length);
      if (cam.counts.length > 30) cam.counts.shift();
      cam.count = Math.round(cam.counts.reduce((sum, n) => sum + n, 0) / cam.counts.length);
      const crowd = Math.min(100, Math.round(cam.count / cam.capacity * 100));
      const n = root.querySelector("#cam-n"), p = root.querySelector("#cam-p");
      if (n) n.textContent = cam.count; if (p) p.textContent = crowd;
      if (cam.send && Date.now() - cam.lastSent > SEND_EVERY && cam.counts.length >= 5) {
        cam.lastSent = Date.now();
        window.vsOrgCamera?.send(cam.zone, crowd, cam.count)
          .then(() => { cam.sent++; status(`Trimis la ${new Date().toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}: ${zoneName()} ${crowd}% (${cam.count} oameni).`); })
          .catch(error => status("", "Nu s-a trimis: " + error.message));
      }
    } catch (error) { console.warn("Camera:", error); }
    busy = false;
  }
  /* Chenarele peste oameni, la scara imaginii afișate. */
  function paint(canvas, video, found) {
    const box = canvas.getBoundingClientRect();
    canvas.width = box.width * devicePixelRatio; canvas.height = box.height * devicePixelRatio;
    const ctx = canvas.getContext("2d");
    const scale = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const ox = (canvas.width - video.videoWidth * scale) / 2, oy = (canvas.height - video.videoHeight * scale) / 2;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2 * devicePixelRatio; ctx.strokeStyle = "#b6ff3b"; ctx.fillStyle = "rgba(182,255,59,.12)";
    for (const { bbox: [x, y, w, h] } of found) {
      ctx.fillRect(ox + x * scale, oy + y * scale, w * scale, h * scale);
      ctx.strokeRect(ox + x * scale, oy + y * scale, w * scale, h * scale);
    }
  }
  function stopMedia() {
    cam.stream?.getTracks().forEach(track => track.stop());
    cam.stream = null;
    if (cam.objectUrl?.startsWith("blob:")) URL.revokeObjectURL(cam.objectUrl);
    cam.objectUrl = "";
  }
  function stop() {
    cancelAnimationFrame(cam.raf);
    stopMedia();
    if (cam.running) window.vsOrgCamera?.log?.(`Cameră AI oprită (${zoneName()})`);
    cam.running = false; cam.count = 0;
    if (root) draw();
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-cam]");
    if (!button) return;
    if (button.dataset.cam === "stop") return stop();
    startWith(button.dataset.cam);
  });
  document.addEventListener("change", event => {
    const field = event.target;
    if (field.id === "cam-file" && field.files[0]) return startWith("file", field.files[0]);
    if (field.id === "cam-live" && field.value) {
      const camera = CAMERAS.find(item => item.id === field.value);
      if (camera?.zone) { cam.zone = camera.zone; remember(); }
      return startWith(field.value);
    }
    if (field.id === "cam-zone") { cam.zone = field.value; cam.counts = []; }
    if (field.id === "cam-capacity") cam.capacity = Math.max(5, Math.min(2000, Number(field.value) || 40));
    if (field.id === "cam-send") cam.send = field.checked;
    remember();
  });
  document.addEventListener("input", event => {
    if (event.target.id !== "cam-threshold") return;
    cam.threshold = Number(event.target.value);
    const label = root?.querySelector("#cam-th"); if (label) label.textContent = Math.round(cam.threshold * 100) + "%";
    remember();
  });

  return { mount, unmount, stop };
})();
