"use strict";

/* Camera Momentului VibeSync, pe telefon: ecran plin peste tot (meniu, bannere, panouri), cu vizorul 3:4 în care se vede
   live camera din spate. Declanșatorul face poza din spate; camera se întoarce singură și face selfie-ul după 3 secunde
   (sau când apeși din nou). Poza făcută e exact cadrul de pe ecran. Apoi „TRIMITE”: poza zboară în feed.
   Dacă browserul nu poate porni camera (pagina nu e pe HTTPS, n-ai dat voie), pozele se fac cu aplicația Cameră.
   „Amintire din galerie”: aceeași cameră, dar poza din spate se alege din galerie, iar selfie-ul e opțional.
   mobile-memories.js o pornește: window.vsPhoneCamera(ctx) → { open, close, fly, tick, action, isOpen }. */
window.vsPhoneCamera = ctx => {
  const { root, esc, ico, stages } = ctx;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const other = side => side === "back" ? "front" : "back";
  const facing = side => side === "back" ? "environment" : "user";
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let cam = null, box = null, stream = null, streamSide = "", countdown = 0, token = 0;

  const layer = side => box.querySelector(".mx-vf .dp-layer.is-" + side);
  const liveSide = () => cam.phase === "live" ? cam.first : other(cam.first);
  const isOpen = () => Boolean(box);

  /* ---------- deschis / închis ---------- */
  function open({ momentId = "", stage = "main", restore = false, error = "", back = "", front = "", caption = "" } = {}) {
    close();
    cam = { momentId, gallery: !momentId, stage, phase: restore ? "captured" : "live", first: "back", big: "back",
      back: restore ? back : "", front: restore ? front : "", caption: restore ? caption : "", flash: false,
      live: false, fallback: false, reason: "", error, count: 0, busy: false };
    box = document.createElement("div");
    box.className = "mx-cam";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", cam.gallery ? "Amintire nouă" : "Camera Momentului VibeSync");
    const placeholder = side => `<span class="mx-cam-wait">${side === "front" ? `${vsDual.face(ctx.name(), "is-36")}<small>selfie</small>` : `${ico("camera", 22)}<small>spate</small>`}</span>`;
    box.innerHTML = `
      <div class="mx-cam-top">
        <div class="mx-cam-left"></div>
        <p class="mx-wordmark">VibeSync<span>.</span></p>
        <div class="mx-cam-right"></div>
      </div>
      <p class="mx-cam-timer"></p>
      <div class="mx-vf">
        <div class="dp has-selfie is-camera">
          <span class="dp-layer is-back"><video muted playsinline autoplay></video><img alt="Poza din spate" hidden>${placeholder("back")}</span>
          <span class="dp-layer is-front"><video muted playsinline autoplay></video><img alt="Selfie" hidden>${placeholder("front")}</span>
          <button type="button" class="dp-swap" data-act="mem-cam-swap" aria-label="Schimbă între ele poza din spate și selfie-ul"></button>
        </div>
        <div class="mx-cam-note" aria-live="polite"></div>
      </div>
      <div class="mx-cam-form"></div>
      <div class="mx-cam-bottom">
        <div class="mx-cam-row">
          <button type="button" class="mx-cam-side" data-act="mem-cam-flash" aria-label="Bliț" aria-pressed="false"></button>
          <span class="mx-shutter-slot"></span>
          <button type="button" class="mx-cam-side" data-act="mem-cam-flip" aria-label="Întoarce camera">${ico("flip", 27)}</button>
        </div>
        <div class="mx-send-row"><button type="button" class="mx-send" data-act="mem-cam-send">TRIMITE ${ico("sendplay", 30)}</button></div>
      </div>
      <div class="mx-cam-flash" aria-hidden="true"></div>`;
    box.addEventListener("change", event => { if (event.target.matches("input[type=file]")) fromFile(event.target); });
    box.addEventListener("input", event => { if (event.target.matches(".mx-cam-caption") && cam) cam.caption = event.target.value; });
    root.append(box);
    document.documentElement.classList.add("mx-cam-open");
    draw();
    if (!restore && !cam.gallery) startStream(cam.first);
    box.querySelector(".mx-cam-close, .mx-cam-retake")?.focus({ preventScroll: true });
  }
  function close() {
    token += 1;
    clearInterval(countdown);
    stopStream();
    box?.remove();
    box = null;
    cam = null;
    document.documentElement.classList.remove("mx-cam-open");
  }

  /* ---------- desenul: se schimbă doar bucățile, video-urile rămân pe loc ---------- */
  function draw() {
    if (!box) return;
    const captured = cam.phase === "captured" || cam.phase === "sending";
    box.classList.toggle("is-captured", captured);
    box.querySelector(".mx-cam-left").innerHTML = captured
      ? '<button type="button" class="mx-cam-retake" data-act="mem-cam-retake">Refă</button>'
      : `<button type="button" class="mx-cam-close" data-act="mem-cam-close" aria-label="Închide camera">${ico("down", 30)}</button>`;
    tick();
    const dp = box.querySelector(".mx-vf .dp");
    dp.classList.toggle("is-swapped", cam.big === "front");
    dp.classList.toggle("has-selfie", !captured || Boolean(cam.front));
    for (const side of ["back", "front"]) {
      const element = layer(side), shot = cam[side];
      const img = element.querySelector("img"), video = element.querySelector("video");
      if (shot && img.getAttribute("src") !== shot) img.src = shot;
      img.hidden = !shot;
      video.hidden = Boolean(shot) || streamSide !== side || !cam.live;
      element.classList.toggle("is-waiting", !shot && (streamSide !== side || !cam.live));
      element.classList.toggle("is-mirror", side === "front");
    }
    note();
    form(captured);
    bottom(captured);
  }
  function note() {
    const element = box.querySelector(".mx-cam-note");
    const side = liveSide();
    const input = (label, which, capture) => `<label class="mx-pill">${label}<input type="file" accept="image/*" data-side="${which}"${capture ? ` capture="${capture}"` : ""} hidden></label>`;
    let html = "", kind = "";
    if (cam.error) { html = `<p class="mx-cam-error" role="alert">${esc(cam.error)}</p>`; kind = "has-error"; }
    else if (cam.phase === "live" && cam.gallery) html = `<div class="mx-cam-panel">${ico("image", 30)}<b>Alege o poză din galerie</b>
      <span>Apoi faci și un selfie, dacă vrei.</span>${input("Alege poza", "back", "")}</div>`;
    else if (cam.phase === "live" && cam.fallback) html = `<div class="mx-cam-panel">${ico("camera", 30)}<b>Camera live nu pornește aici</b>
      <span>${esc(cam.reason)}</span>${input("Fă poza", side, facing(side))}</div>`;
    else if (cam.phase === "second" && cam.fallback) html = `<div class="mx-cam-panel">${ico("user", 30)}<b>Acum un selfie</b>
      <span>Ca să se vadă și cine e acolo.</span>${input("Fă selfie", side, facing(side))}
      ${side === "front" ? '<button type="button" class="mx-link" data-act="mem-cam-skip">Fără selfie</button>' : ""}</div>`;
    else if (cam.phase === "second" && cam.count) html = `<b class="mx-cam-count" aria-label="${cam.count}">${cam.count}</b>`;
    else if (cam.phase === "second" && side === "front") html = '<button type="button" class="mx-cam-skip" data-act="mem-cam-skip">Fără selfie</button>';
    if (!kind && html.includes("mx-cam-panel")) kind = "has-panel";
    element.innerHTML = html;
    element.className = "mx-cam-note " + kind;
  }
  function form(captured) {
    const element = box.querySelector(".mx-cam-form");
    if (!captured) { element.innerHTML = ""; return; }
    if (element.firstChild) return;
    const places = [...Object.entries(stages).map(([id, stage]) => [id, stage.name]), ["other", "Alt loc din festival"]];
    element.innerHTML = `<input class="mx-cam-caption" maxlength="300" placeholder="Adaugă o descriere…" value="${esc(cam.caption)}" autocomplete="off" enterkeyhint="done" aria-label="Descriere">
      <label class="mx-cam-stage">${ico("pin", 14)}<select aria-label="Unde ești?">${places.map(([id, label]) => `<option value="${id}"${id === cam.stage ? " selected" : ""}>${esc(label)}</option>`).join("")}</select></label>`;
    element.querySelector("select").addEventListener("change", event => { if (cam) cam.stage = event.target.value; });
  }
  function bottom(captured) {
    const element = box.querySelector(".mx-cam-bottom");
    element.classList.toggle("is-send", captured);
    const flash = element.querySelector('[data-act="mem-cam-flash"]');
    flash.innerHTML = ico(cam.flash ? "bolt" : "boltoff", 26);
    flash.setAttribute("aria-pressed", String(cam.flash));
    element.querySelector('[data-act="mem-cam-flip"]').disabled = cam.phase !== "live" || cam.gallery;
    const side = liveSide();
    const needsFile = (cam.phase === "live" && (cam.gallery || cam.fallback)) || (cam.phase === "second" && cam.fallback);
    element.querySelector(".mx-shutter-slot").innerHTML = needsFile
      ? `<label class="mx-shutter" aria-label="${side === "front" ? "Fă selfie" : cam.gallery ? "Alege poza" : "Fă poza"}"><span></span>
          <input type="file" accept="image/*" data-side="${side}"${cam.gallery && cam.phase === "live" ? "" : ` capture="${facing(side)}"`} hidden></label>`
      : `<button type="button" class="mx-shutter" data-act="mem-cam-shutter" aria-label="${side === "front" ? "Fă selfie" : "Fă poza"}"${cam.live ? "" : " disabled"}><span></span></button>`;
    element.querySelector(".mx-send").disabled = cam.phase === "sending";
  }
  function tick() {
    if (!box) return;
    const { text, tone } = ctx.timer(cam.momentId);
    const element = box.querySelector(".mx-cam-timer");
    element.textContent = text;
    element.className = "mx-cam-timer " + tone;
  }

  /* ---------- camera live ---------- */
  async function startStream(side) {
    const mine = ++token;
    stopStream();
    cam.live = false;
    cam.fallback = false;
    draw();
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      return noCamera("Camera live merge pe site-ul publicat (HTTPS). Până atunci, faci poza cu aplicația Cameră.");
    }
    let next;
    try {
      next = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing(side) }, width: { ideal: 1920 } } });
    } catch (error) {
      if (mine !== token || !cam) return false;
      return noCamera(error?.name === "NotAllowedError" ? "N-ai dat voie la cameră. Poți face poza cu aplicația Cameră." : "Camera nu a pornit. Poți face poza cu aplicația Cameră.");
    }
    if (mine !== token || !cam) { next.getTracks().forEach(track => track.stop()); return false; }
    stream = next;
    streamSide = side;
    const video = layer(side).querySelector("video");
    video.srcObject = stream;
    await video.play().catch(() => {});
    if (mine !== token || !cam) return false;
    cam.live = true;
    draw();
    return true;
  }
  function noCamera(reason) {
    if (!cam) return false;
    cam.fallback = true;
    cam.reason = reason;
    draw();
    return false;
  }
  function stopStream() {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    streamSide = "";
    box?.querySelectorAll("video").forEach(video => { video.srcObject = null; });
  }

  /* ---------- declanșatorul: disc la 0,85 (0,12 s), sclipire albă 30% (0,10 s), cadrul îngheață ---------- */
  function crop(source, width, height, max, mirror) {
    let sw = width, sh = height;
    if (width / height > 3 / 4) sw = Math.round(height * 3 / 4); else sh = Math.round(width * 4 / 3);
    const out = Math.min(sw, max);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = Math.round(out * 4 / 3);
    const g = canvas.getContext("2d");
    if (mirror) { g.translate(canvas.width, 0); g.scale(-1, 1); }
    g.drawImage(source, (width - sw) / 2, (height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", .86);
  }
  function blink() {
    const element = box?.querySelector(".mx-cam-flash");
    if (!element || reduced.matches) return;
    element.classList.remove("is-blink");
    void element.offsetWidth;
    element.classList.add("is-blink");
  }
  function press(selector) {
    const element = box?.querySelector(selector);
    if (!element) return;
    element.classList.add("is-press");
    setTimeout(() => element.classList.remove("is-press"), 120);
  }
  async function torch(on) {
    const track = stream?.getVideoTracks?.()[0];
    try { if (track?.getCapabilities?.().torch) { await track.applyConstraints({ advanced: [{ torch: on }] }); return true; } } catch {}
    return false;
  }
  async function shutter() {
    if (!cam || cam.busy || !cam.live) return;
    const side = liveSide();
    const element = layer(side), video = element.querySelector("video");
    if (!video.videoWidth) return;
    cam.busy = true;
    clearInterval(countdown);
    cam.count = 0;
    press(".mx-shutter");
    if (cam.flash) {
      /* Bliț: lanterna pentru camera din spate (unde browserul o permite), ecranul alb pentru selfie. */
      if (side === "front") { box.classList.add("is-screenflash"); await wait(260); }
      else if (await torch(true)) await wait(350);
    }
    blink();
    video.pause();
    const shot = crop(video, video.videoWidth, video.videoHeight, side === "front" ? 720 : 1080, side === "front");
    box?.classList.remove("is-screenflash");
    if (cam.flash && side === "back") torch(false);
    const img = element.querySelector("img");
    img.src = shot;
    await img.decode().catch(() => {});
    if (!cam) return;
    cam[side] = shot;
    cam.busy = false;
    ctx.buzz(10);
    afterShot(side);
  }
  async function fromFile(input) {
    const file = input.files?.[0];
    if (!file || !cam) return;
    const side = input.dataset.side === "front" ? "front" : "back";
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!cam) return;
    if (!bitmap) { cam.error = "Poza nu se poate deschide. Încearcă alta."; draw(); cam.error = ""; return; }
    cam[side] = crop(bitmap, bitmap.width, bitmap.height, side === "front" ? 720 : 1200, false);
    cam.error = "";
    blink();
    ctx.buzz(10);
    afterShot(side);
  }
  function afterShot(side) {
    if (cam.phase === "live") {
      cam.phase = "second";
      cam.big = other(side);
      draw();
      startStream(other(side)).then(ok => { if (ok && cam && !cam.gallery && cam.phase === "second") startCountdown(); });
    } else {
      stopStream();
      cam.phase = "captured";
      cam.big = "back";
      draw();
    }
  }
  /* Selfie-ul vine singur după 3 secunde, ca toată lumea să fie prinsă „pe nepregătite”. */
  function startCountdown() {
    cam.count = 3;
    note();
    clearInterval(countdown);
    countdown = setInterval(() => {
      if (!cam || cam.phase !== "second") return clearInterval(countdown);
      cam.count -= 1;
      if (cam.count <= 0) { clearInterval(countdown); cam.count = 0; shutter(); }
      else note();
    }, 700);
  }

  /* ---------- butoanele (le trimite mobile.js prin mobile-memories.js) ---------- */
  function action(act) {
    if (!cam) return;
    switch (act) {
      case "mem-cam-close": return close();
      case "mem-cam-shutter": return shutter();
      case "mem-cam-flash": cam.flash = !cam.flash; ctx.buzz(6); return draw();
      case "mem-cam-flip":
        if (cam.phase !== "live" || cam.gallery) return;
        cam.first = other(cam.first);
        cam.big = cam.first;
        ctx.buzz(6);
        return startStream(cam.first);
      case "mem-cam-swap":
        if (cam.phase !== "captured" || !cam.front) return;
        cam.big = other(cam.big);
        ctx.buzz(6);
        return draw();
      case "mem-cam-skip":
        clearInterval(countdown);
        stopStream();
        cam.front = "";
        cam.count = 0;
        cam.phase = "captured";
        cam.big = "back";
        return draw();
      case "mem-cam-retake":
        Object.assign(cam, { phase: "live", back: "", front: "", big: cam.first, error: "", count: 0 });
        box.querySelectorAll(".mx-vf img").forEach(img => img.removeAttribute("src"));
        draw();
        if (!cam.gallery) startStream(cam.first);
        return;
      case "mem-cam-send": {
        if (cam.phase !== "captured" || !cam.back) return;
        cam.caption = box.querySelector(".mx-cam-caption")?.value.trim() || "";
        cam.phase = "sending";
        press(".mx-send");
        draw();
        const { momentId, back, front, caption, stage } = cam;
        return ctx.onSend({ momentId, back, front, caption, stage });
      }
    }
  }

  /* ---------- zborul: poza dublă pleacă din vizor în locul ei din feed (0,30 s), vizibilă în fiecare cadru,
     iar fundalul negru al camerei coboară 40 px și dispare peste feed-ul deja desenat ---------- */
  function fly(target) {
    if (!box) return Promise.resolve();
    const source = box.querySelector(".mx-vf .dp");
    const from = source.getBoundingClientRect();
    const to = target?.getBoundingClientRect();
    const flyer = source.cloneNode(true);
    flyer.querySelectorAll("video, button, .mx-cam-wait").forEach(element => element.remove());
    flyer.classList.add("mx-flyer");
    Object.assign(flyer.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px" });
    root.append(flyer);
    const leaving = box;
    token += 1;
    clearInterval(countdown);
    stopStream();
    box = null;
    cam = null;
    document.documentElement.classList.remove("mx-cam-open");
    leaving.classList.add("is-leaving");
    const duration = reduced.matches ? 1 : 300;
    setTimeout(() => leaving.remove(), duration + 30);
    const frames = to && to.width
      ? [{ left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px", borderRadius: "22px" },
         { left: to.left + "px", top: to.top + "px", width: to.width + "px", height: to.height + "px", borderRadius: getComputedStyle(target).borderRadius || "16px" }]
      : [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.9)" }];
    const animation = flyer.animate(frames, { duration, easing: "cubic-bezier(.32, .72, .24, 1)", fill: "forwards" });
    return animation.finished.catch(() => {}).then(() => flyer.remove());
  }

  /* Camera se oprește când telefonul iese din aplicație și pornește la loc când revii. */
  document.addEventListener("visibilitychange", () => {
    if (!cam) return;
    if (document.hidden) { clearInterval(countdown); cam.count = 0; stopStream(); cam.live = false; draw(); return; }
    const needsStream = (cam.phase === "live" && !cam.gallery) || cam.phase === "second";
    if (needsStream && !stream && !cam.fallback) startStream(liveSide());
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && cam && cam.phase !== "sending") close(); });

  return { open, close, fly, tick, action, isOpen };
};
