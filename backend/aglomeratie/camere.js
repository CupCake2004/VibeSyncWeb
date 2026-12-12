"use strict";

/* Camere cu numărare AI (pagina Organizator → Aglomerație).
   O cameră (camera laptopului, o cameră IP deschisă în browser sau o filmare încărcată de organizator) e analizată cadru cu
   cadru de COCO-SSD, un model de recunoaștere a obiectelor antrenat și pe „person”, care rulează în browser cu TensorFlow.js:
   imaginea nu pleacă nicăieri, doar numărul. Din câți oameni vede și câți încap în cadru când zona e plină iese procentul
   zonei; la fiecare 10 secunde (media ultimelor cadre) se scrie în Firestore: occupancy/<festival>_<zonă>, source "camera"
   (organizator-hub.js → vsOrgCamera.send). De acolo merge în Pulsul festivalului, Festival Intelligence și pe harta vie.
   Un live de pe YouTube (o cameră publică) se vede în playerul oficial YouTube, într-o fereastră din colț, de la ora aleasă și
   câte 30 de secunde în buclă. Filmarea nu se descarcă și nu se copiază: organizatorul dă voie browserului să „vadă” fila
   asta, iar modelul numără oamenii doar din fereastra playerului (getDisplayMedia + cropTo: Chrome sau Edge, pe calculator).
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
  /* Live-ul propus: trecerea de pietoni Abbey Road (EarthCam), cu 9 ore și 40 de minute în urmă. */
  const YOUTUBE = { link: "https://www.youtube.com/watch?v=zMCea32gpmg", back: "9:40", seconds: 30 };
  const SEND_EVERY = 10_000;
  const KEY = "vibesync-camera";
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const cam = { zone: saved.zone || "general", capacity: saved.capacity || 40, threshold: saved.threshold || 0.45, send: saved.send !== false, small: Boolean(saved.small),
    link: saved.link || YOUTUBE.link, back: saved.back ?? YOUTUBE.back, youtube: null,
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
  const remember = () => { try { localStorage.setItem(KEY, JSON.stringify({ zone: cam.zone, capacity: cam.capacity, threshold: cam.threshold, send: cam.send, small: cam.small, link: cam.link, back: cam.back })); } catch {} };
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
        <label class="check"><input type="checkbox" id="cam-small" ${cam.small ? "checked" : ""}> Oameni mici în cadru (camera e departe)</label>
        <label class="check"><input type="checkbox" id="cam-send" ${cam.send ? "checked" : ""}> Trimite ocuparea live la 10 secunde</label>
        <div class="row">
          ${cam.running ? `<button type="button" class="btn is-red" data-cam="stop">Oprește</button>` : `
          <button type="button" class="btn is-primary" data-cam="webcam">Camera</button>
          <label class="btn">Filmarea mea<input type="file" accept="video/*" id="cam-file" hidden></label>
          <label class="field" style="flex:1 1 100%">Camerele live din festival<select id="cam-live"><option value="">Alege o cameră…</option>${CAMERAS.map(item => `<option value="${item.id}">${esc(item.name)}</option>`).join("")}</select></label>`}
        </div>
        ${cam.running ? "" : `<form class="cam-yt" id="cam-yt-form" novalidate>
          <label class="field">Un live de pe YouTube<input name="link" type="url" value="${esc(cam.link)}" spellcheck="false" autocomplete="off"></label>
          <label class="field">În urmă (ore:min)<input name="back" value="${esc(cam.back)}" inputmode="numeric" autocomplete="off"></label>
          <button type="submit" class="btn">Numără din YouTube</button></form>`}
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
  /* ---------- live de pe YouTube ---------- */
  const youtubeId = link => /(?:youtu\.be\/|[?&]v=|\/live\/|\/embed\/)([\w-]{11})/.exec(String(link))?.[1] || "";
  const secondsBack = text => {
    const match = /^\s*-?(\d{1,2})(?:[:.,](\d{1,2}))?\s*$/.exec(String(text));
    return match ? Number(match[1]) * 3600 + Number(match[2] || 0) * 60 : String(text).trim() ? -1 : 0;
  };
  async function youtubeApi() {
    if (window.YT?.Player) return;
    await new Promise((resolve, reject) => {
      window.onYouTubeIframeAPIReady = resolve;
      const script = Object.assign(document.createElement("script"), { src: "https://www.youtube.com/iframe_api", async: true });
      script.onerror = () => reject(new Error("YouTube nu răspunde. Verifică internetul."));
      document.head.append(script);
    });
  }
  /* Fereastra playerului stă fixă în colț, în afara paginii care se redesenează: decupajul rămâne legat de ea. */
  function openPlayer() {
    const box = document.createElement("section");
    box.className = "cam-yt-box";
    box.setAttribute("aria-label", "Live-ul de pe YouTube");
    box.innerHTML = '<div class="cam-yt-frame"><div></div></div><p>Sursa: playerul YouTube. Lasă fereastra la vedere cât numără.</p>';
    document.body.append(box);
    return box;
  }
  async function play(box, id, back) {
    await youtubeApi();
    const player = await new Promise((resolve, reject) => {
      const made = new YT.Player(box.querySelector(".cam-yt-frame > div"), { width: "100%", height: "100%", host: "https://www.youtube-nocookie.com", videoId: id,
        playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0 },
        events: { onReady: () => { made.mute(); made.playVideo(); resolve(made); }, onError: () => reject(new Error("Filmarea nu se poate deschide în afara YouTube. Încearcă alt link.")) } });
    });
    for (let tries = 0; tries < 40 && !(player.getDuration() > 0); tries++) await new Promise(done => setTimeout(done, 250));
    /* La un live, „în urmă” se socotește de la momentul de acum; la o filmare obișnuită, de la început. */
    const start = Math.max(0, player.getVideoData?.().isLive ? player.getDuration() - back : back);
    if (back) player.seekTo(start, true);
    const timer = back ? setInterval(() => { const at = player.getCurrentTime(); if (at > start + YOUTUBE.seconds || at < start - 5) player.seekTo(start, true); }, 1000) : 0;
    return { box, player, timer };
  }
  async function startYouTube(link, back) {
    const id = youtubeId(link), seconds = secondsBack(back);
    if (!id) return status("", "Lipește un link de YouTube, de exemplu https://www.youtube.com/watch?v=…");
    if (seconds < 0) return status("", "Scrie cu cât timp în urmă, în ore și minute: 9:40. Gol înseamnă chiar acum.");
    if (!navigator.mediaDevices?.getDisplayMedia || !window.CropTarget) return status("", "Numărarea din YouTube merge doar în Chrome sau Edge, pe calculator.");
    stopMedia();
    const box = openPlayer();
    let stream = null;
    try {
      cam.error = "";
      /* Voia se cere direct din apăsare; abia apoi se încarcă modelul și playerul. */
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 12 } }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include" });
      const track = stream.getVideoTracks()[0];
      const target = await CropTarget.fromElement(box.querySelector(".cam-yt-frame"));
      try { await track.cropTo(target); } catch { throw new Error("Alege chiar fila asta, VibeSync · Organizator, când întreabă browserul."); }
      cam.youtube = { box, player: null, timer: 0 };
      cam.youtube = await play(box, id, seconds);
      await model();
      cam.stream = stream;
      track.addEventListener("ended", () => { if (cam.stream === stream) stop(); });
      cam.small = true; cam.threshold = Math.min(cam.threshold, .3);   /* oameni de departe: la 45% se pierd mulți */
      cam.running = true; cam.counts = []; cam.lastSent = 0;
      remember(); draw(); attach();
      window.vsOrgCamera?.log?.(`Cameră AI pornită pe ${zoneName()} (live YouTube)`);
      status("Numără oamenii din live…");
    } catch (error) {
      stream?.getTracks().forEach(item => item.stop());
      cam.youtube ||= { box, player: null, timer: 0 };
      stopMedia();
      cam.running = false;
      status("", error.name === "NotAllowedError" ? "Browserul are nevoie de voie ca să vadă fila asta. Apasă din nou și alege „Permite”." : error.message || "Live-ul nu a pornit.");
      draw();
    }
  }

  /* ---------- numărarea ---------- */
  /* Modelul micșorează cadrul la 300 px, deci oamenii de departe dispar. Cu „Oameni mici”, cadrul se caută și pe bucăți (3 × 2,
     suprapuse), iar același om găsit de două ori se numără o singură dată. */
  const piece = document.createElement("canvas");
  async function people(video) {
    const person = list => list.filter(item => item.class === "person");
    const found = person(await cam.model.detect(video, 60, cam.threshold));
    if (!cam.small) return found;
    const W = video.videoWidth, H = video.videoHeight, w = Math.round(W * .4), h = Math.round(H * .6);
    piece.width = w; piece.height = h;
    const g = piece.getContext("2d", { willReadFrequently: true });
    for (const y of [0, H - h]) for (const x of [0, Math.round((W - w) / 2), W - w]) {
      g.drawImage(video, x, y, w, h, 0, 0, w, h);
      for (const item of person(await cam.model.detect(piece, 40, cam.threshold))) found.push({ ...item, bbox: [item.bbox[0] + x, item.bbox[1] + y, item.bbox[2], item.bbox[3]] });
    }
    const kept = [];
    for (const item of found.sort((a, b) => b.score - a.score)) if (!kept.some(other => same(item.bbox, other.bbox))) kept.push(item);
    return kept;
  }
  function same([ax, ay, aw, ah], [bx, by, bw, bh]) {
    const x = Math.min(ax + aw, bx + bw) - Math.max(ax, bx), y = Math.min(ay + ah, by + bh) - Math.max(ay, by);
    return x > 0 && y > 0 && x * y > .5 * Math.min(aw * ah, bw * bh);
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
      const found = await people(video);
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
    if (cam.youtube) {
      clearInterval(cam.youtube.timer);
      try { cam.youtube.player?.destroy(); } catch { /* playerul n-a apucat să pornească */ }
      cam.youtube.box.remove();
      cam.youtube = null;
    }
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
  document.addEventListener("submit", event => {
    if (event.target.id !== "cam-yt-form") return;
    event.preventDefault();
    const { link, back } = Object.fromEntries(new FormData(event.target));
    Object.assign(cam, { link: link.trim(), back: back.trim() });
    remember();
    startYouTube(cam.link, cam.back);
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
    if (field.id === "cam-small") { cam.small = field.checked; cam.counts = []; }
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
