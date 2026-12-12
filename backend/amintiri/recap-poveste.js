"use strict";

/* Recapul pe tot ecranul, ca o poveste: câteva cadre (momentele, scena ta, ora ta, poza cu cele mai multe reacții,
   titlul tău), cu bare de progres sus. O atingere în dreapta merge mai departe, în stânga înapoi; ținut apăsat se
   oprește. Ultimul cadru are „Salvează imaginea” și „Distribuie”: imaginea (1080 × 1920, ca un story) se desenează aici,
   pe un canvas. Același cod pe telefon (Amintirile mele) și pe site (Ce ai făcut).
   Calculul e în recap.js (vsRecap.build). Stilul: frontend/amintiri/recap.css. */
const vsRecapStory = (() => {
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = (name, size = 18) => typeof icon === "function" ? icon(name, size) : "";
  const ACCENT = { beach_please: "#c6ff00", nibiru: "#b788ec" };
  const accent = recap => ACCENT[recap.festival] || ACCENT.nibiru;
  const plural = (n, one, many) => n === 1 ? `1 ${one}` : `${n} ${n % 100 >= 20 || (n > 0 && n % 100 === 0) ? "de " : ""}${many}`;
  /* Imaginea și textul de distribuit nu trec prin pagină, deci se traduc aici (backend/limba/limba.js). */
  const L = text => window.vsLang ? vsLang.t(text) : text;
  const SLIDE_MS = 5200;
  let open = null;

  function slides(recap) {
    if (recap.empty) return [`<div class="rc-slide is-intro">
        <p class="rc-kicker">Recapul tău · ${esc(recap.festivalName)}</p>
        <h2>Încă nu avem ce povesti.</h2>
        <p class="rc-text">Recapul se face singur din pozele tale de la Momentul VibeSync. Prinde primul moment și revino aici.</p>
        <div class="rc-actions"><button type="button" class="rc-btn" data-rc="close">Am înțeles</button></div></div>`];
    const list = [];
    const face = typeof vsDual !== "undefined" ? vsDual.face(recap.name || "?", "is-96") : "";
    list.push(`<div class="rc-slide is-intro">
        ${face}
        <p class="rc-kicker">Recapul tău</p>
        <h2>${esc(recap.festivalName)} <em>${esc(recap.year)}</em></h2>
        <p class="rc-text">${recap.name ? esc(recap.name.split(" ")[0]) + ", uite" : "Uite"} cum a arătat festivalul prin ochii tăi.</p></div>`);
    list.push(`<div class="rc-slide">
        <p class="rc-kicker">Momente VibeSync</p>
        <p class="rc-huge">${recap.moments}</p>
        <h2>${recap.moments === 1 ? "moment prins" : "momente prinse"}</h2>
        <p class="rc-text">${recap.moments ? `${plural(recap.onTime, "la timp", "la timp")} · ${recap.onTimePct}% din ele` : "Ai pus amintiri din galerie."}
          ${recap.total > recap.moments ? `<br>+ ${plural(recap.total - recap.moments, "amintire", "amintiri")} din galerie` : ""}</p>
        ${recap.bestStreak > 1 ? `<p class="rc-chip">🔥 Cea mai lungă serie: ${recap.bestStreak} momente la rând</p>` : ""}</div>`);
    if (recap.topStage) list.push(`<div class="rc-slide">
        <p class="rc-kicker">Scena ta</p>
        <h2 class="rc-big">${esc(recap.topStage.name)}</h2>
        <p class="rc-text">${plural(recap.topStage.count, "poză", "poze")} de acolo${recap.stagesVisited > 1 ? ` · ai trecut pe la ${recap.stagesVisited} scene` : ""}</p>
        ${recap.saved ? `<p class="rc-chip">${svg("bookmark", 15)} ${plural(recap.saved, "concert salvat", "concerte salvate")} în program</p>` : ""}</div>`);
    if (recap.topHour !== null) {
      const peak = Math.max(...recap.perHour, 1);
      list.push(`<div class="rc-slide">
        <p class="rc-kicker">Ora ta</p>
        <p class="rc-huge">${vsRecap.hourText(recap.topHour)}</p>
        <p class="rc-text">Atunci ai ridicat cel mai des telefonul.</p>
        <div class="rc-hours" aria-hidden="true">${recap.perHour.map((value, hour) =>
          `<i style="--h:${Math.round(value / peak * 100)}%"${hour === recap.topHour ? ' class="is-top"' : ""}></i>`).join("")}</div>
        <div class="rc-hours-axis" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div></div>`);
    }
    if (recap.topPost && (recap.topPost.reactions || recap.topPost.comments)) {
      const photo = typeof vsDual !== "undefined" ? vsDual.html({ ...recap.topPost, reactions: [] }, { eager: true, cls: "rc-photo" })
        : `<img class="rc-photo" src="${esc(recap.topPost.photo)}" alt="">`;
      list.push(`<div class="rc-slide is-photo">
        <p class="rc-kicker">Poza ta preferată de ceilalți</p>
        ${photo}
        <p class="rc-text">${plural(recap.topPost.reactions, "reacție", "reacții")} · ${plural(recap.topPost.comments, "comentariu", "comentarii")}</p></div>`);
    }
    list.push(`<div class="rc-slide is-final">
        <p class="rc-emoji">${recap.title.emoji}</p>
        <p class="rc-kicker">Titlul tău la ${esc(recap.festivalName)}</p>
        <h2>${esc(recap.title.name)}</h2>
        <p class="rc-text">${esc(recap.title.text)}</p>
        <dl class="rc-stats">
          <div><dt>Momente</dt><dd>${recap.moments}</dd></div>
          <div><dt>La timp</dt><dd>${recap.onTimePct}%</dd></div>
          <div><dt>Serie</dt><dd>🔥 ${recap.bestStreak}</dd></div>
          <div><dt>Reacții</dt><dd>${recap.reactions}</dd></div>
        </dl>
        <div class="rc-actions">
          <button type="button" class="rc-btn" data-rc="share">${svg("share", 17)}Distribuie</button>
          <button type="button" class="rc-btn is-ghost" data-rc="save">${svg("down", 17)}Salvează imaginea</button>
        </div></div>`);
    return list;
  }

  /* ---------- povestea ---------- */
  function show(recap, { onClose } = {}) {
    close();
    const list = slides(recap);
    const element = document.createElement("div");
    element.className = "rc";
    element.style.setProperty("--rc-accent", accent(recap));
    element.setAttribute("role", "dialog");
    element.setAttribute("aria-modal", "true");
    element.setAttribute("aria-label", "Recapul tău de festival");
    element.innerHTML = `<div class="rc-bars" aria-hidden="true">${list.map(() => "<span><i></i></span>").join("")}</div>
      <button type="button" class="rc-close" data-rc="close" aria-label="Închide recapul">${svg("close", 20)}</button>
      <div class="rc-stage" aria-live="polite"></div>`;
    document.body.append(element);
    const state = { index: 0, timer: 0, started: 0, paused: false, left: SLIDE_MS };
    open = { element, state, recap, onClose, list };
    const stage = element.querySelector(".rc-stage");
    const bars = [...element.querySelectorAll(".rc-bars i")];

    function go(index) {
      state.index = Math.max(0, Math.min(list.length - 1, index));
      stage.innerHTML = list[state.index];
      stage.firstElementChild?.classList.add("is-in");
      bars.forEach((bar, i) => {
        bar.style.transition = "none";
        bar.style.width = i < state.index ? "100%" : "0%";
      });
      state.left = SLIDE_MS;
      run();
    }
    function run() {
      clearTimeout(state.timer);
      const bar = bars[state.index];
      const last = state.index === list.length - 1;
      if (last) { bar.style.transition = "none"; bar.style.width = "100%"; return; }
      void bar.offsetWidth;
      bar.style.transition = `width ${state.left}ms linear`;
      bar.style.width = "100%";
      state.started = performance.now();
      state.timer = setTimeout(() => go(state.index + 1), state.left);
    }
    function pause() {
      if (state.paused || state.index === list.length - 1) return;
      state.paused = true;
      clearTimeout(state.timer);
      state.left = Math.max(300, state.left - (performance.now() - state.started));
      const bar = bars[state.index];
      bar.style.width = getComputedStyle(bar).width;
      bar.style.transition = "none";
    }
    function resume() { if (state.paused) { state.paused = false; run(); } }

    let downAt = 0, downX = 0;
    element.addEventListener("pointerdown", event => {
      if (event.target.closest("button, a")) return;
      downAt = performance.now(); downX = event.clientX;
      pause();
    });
    element.addEventListener("pointerup", event => {
      if (event.target.closest("button, a") || !downAt) return;
      const held = performance.now() - downAt;
      downAt = 0;
      resume();
      if (held > 350) return;     /* ținut apăsat = doar pauză */
      const back = downX < element.clientWidth / 3;
      go(state.index + (back ? -1 : 1));
    });
    element.addEventListener("click", async event => {
      const button = event.target.closest("[data-rc]");
      if (!button) return;
      const what = button.dataset.rc;
      if (what === "close") return close();
      button.disabled = true;
      try { what === "share" ? await share(recap) : await save(recap); }
      finally { button.disabled = false; }
    });
    open.keys = event => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") go(state.index + 1);
      if (event.key === "ArrowLeft") go(state.index - 1);
    };
    document.addEventListener("keydown", open.keys);
    open.go = go;
    go(0);
    element.querySelector(".rc-close").focus({ preventScroll: true });
  }
  function close() {
    if (!open) return;
    const { element, state, keys, onClose } = open;
    clearTimeout(state.timer);
    document.removeEventListener("keydown", keys);
    open = null;
    element.classList.add("is-leaving");
    setTimeout(() => element.remove(), 200);
    onClose?.();
  }

  /* ---------- imaginea (1080 × 1920, ca un story) ---------- */
  const loadImage = src => new Promise(resolve => {
    if (!src) return resolve(null);
    const image = new Image();
    /* Pozele din Firebase Storage se pot desena doar cu CORS; fără el, imaginea iese fără poză, dar iese. */
    if (!src.startsWith("data:")) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
  function wrap(context, text, x, y, width, lineHeight, maxLines = 3) {
    const words = String(text).split(/\s+/);
    let line = "", lines = 0;
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (context.measureText(test).width > width && line) {
        context.fillText(line, x, y); y += lineHeight; line = word;
        if (++lines >= maxLines - 1) { line = words.slice(words.indexOf(word)).join(" "); break; }
      } else line = test;
    }
    if (line) context.fillText(line, x, y);
    return y + lineHeight;
  }
  function rounded(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y); context.arcTo(x + w, y, x + w, y + h, r); context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r); context.arcTo(x, y, x + w, y, r); context.closePath();
  }
  async function image(recap) {
    const W = 1080, H = 1920, color = accent(recap);
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext("2d");
    const font = (weight, size) => `${weight} ${size}px "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    c.fillStyle = "#08080b"; c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(W * .8, H * .12, 40, W * .8, H * .12, W);
    glow.addColorStop(0, color + "66"); glow.addColorStop(1, "#08080b00");
    c.fillStyle = glow; c.fillRect(0, 0, W, H);
    const low = c.createRadialGradient(W * .1, H * .95, 20, W * .1, H * .95, W * .9);
    low.addColorStop(0, color + "33"); low.addColorStop(1, "#08080b00");
    c.fillStyle = low; c.fillRect(0, 0, W, H);

    const X = 96;
    c.fillStyle = color; c.font = font(800, 34); c.fillText("VIBESYNC · RECAP", X, 150);
    c.fillStyle = "#ffffff"; c.font = font(800, 92);
    c.fillText(`${recap.festivalName} ${recap.year}`, X, 262);
    c.font = font(500, 40); c.fillStyle = "#ffffffb3";
    c.fillText(recap.name ? recap.name : L("Festivalul meu"), X, 330);

    c.font = font(400, 150); c.fillText(recap.title.emoji, X - 8, 540);
    c.fillStyle = "#ffffff"; c.font = font(800, 84);
    let y = wrap(c, L(recap.title.name), X, 650, W - 2 * X, 92, 2);
    c.font = font(400, 40); c.fillStyle = "#ffffffcc";
    y = wrap(c, L(recap.title.text), X, y + 4, W - 2 * X, 52, 2);

    const top = recap.topPost && await loadImage(recap.topPost.photo);
    const stats = [["Momente", String(recap.moments)], ["La timp", recap.onTimePct + "%"], ["Serie", "🔥 " + recap.bestStreak], ["Reacții", String(recap.reactions)]];
    let gy = y + 40;
    stats.forEach(([label, value], index) => {
      const gx = X + (index % 2) * ((W - 2 * X) / 2 + 12), row = Math.floor(index / 2);
      const bx = gx, by = gy + row * 196, bw = (W - 2 * X) / 2 - 12, bh = 172;
      c.fillStyle = "#ffffff12"; rounded(c, bx, by, bw, bh, 36); c.fill();
      c.fillStyle = "#ffffff99"; c.font = font(600, 32); c.fillText(L(label).toUpperCase(), bx + 36, by + 58);
      c.fillStyle = index === 0 ? color : "#ffffff"; c.font = font(800, 76); c.fillText(value, bx + 36, by + 140);
    });
    gy += 2 * 196 + 20;
    c.font = font(600, 40); c.fillStyle = "#ffffff";
    const lines = [];
    if (recap.topStage) lines.push(["Scena mea", recap.topStage.name]);
    if (recap.topHour !== null) lines.push(["Ora mea", vsRecap.hourText(recap.topHour)]);
    lines.forEach(([label, value], index) => {
      c.fillStyle = "#ffffff99"; c.font = font(600, 32); c.fillText(L(label).toUpperCase(), X, gy + index * 100 + 30);
      c.fillStyle = "#ffffff"; c.font = font(700, 48); c.fillText(value, X, gy + index * 100 + 82);
    });
    gy += lines.length * 100 + 30;
    if (top) {
      const size = Math.min(H - gy - 210, W - 2 * X);
      if (size > 200) {
        /* Poza umple dreptunghiul (ca object-fit: cover), tăiată pe mijloc. */
        const w = W - 2 * X, h = size, scale = Math.max(w / top.width, h / top.height);
        const sw = w / scale, sh = h / scale;
        c.save(); rounded(c, X, gy, w, h, 40); c.clip();
        c.drawImage(top, (top.width - sw) / 2, (top.height - sh) / 2, sw, sh, X, gy, w, h);
        c.restore();
      }
    }
    c.fillStyle = color; c.font = font(800, 36); c.fillText("#MomentulVibeSync", X, H - 110);
    c.fillStyle = "#ffffff80"; c.font = font(500, 30); c.fillText(L("O dată pe oră, tot festivalul ridică telefonul."), X, H - 62);
    return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  }
  const fileName = recap => `recap-${recap.festival}-${recap.year}.png`;
  function toast(text) {
    const element = document.createElement("div");
    element.className = "rc-toast"; element.setAttribute("role", "status"); element.textContent = L(text);
    (open?.element || document.body).append(element);
    setTimeout(() => element.remove(), 2600);
  }
  async function save(recap) {
    const blob = await image(recap).catch(() => null);
    if (!blob) return toast("Imaginea nu s-a putut face pe acest dispozitiv.");
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement("a"), { href: url, download: fileName(recap) });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast("Imaginea a fost salvată.");
  }
  async function share(recap) {
    const blob = await image(recap).catch(() => null);
    const text = window.vsLang?.on
      ? `${recap.title.emoji} ${L(recap.title.name)} at ${recap.festivalName} ${recap.year}: ${recap.moments} VibeSync moments, ${recap.onTimePct}% on time. #MomentulVibeSync`
      : `${recap.title.emoji} ${recap.title.name} la ${recap.festivalName} ${recap.year}: ${recap.moments} momente VibeSync, ${recap.onTimePct}% la timp. #MomentulVibeSync`;
    const file = blob && new File([blob], fileName(recap), { type: "image/png" });
    try {
      if (file && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], title: L("Recapul meu VibeSync"), text });
      if (navigator.share) return await navigator.share({ title: L("Recapul meu VibeSync"), text });
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
    if (blob) return save(recap);
    try { await navigator.clipboard.writeText(text); toast("Textul recapului a fost copiat."); } catch { toast("Distribuirea nu merge pe acest dispozitiv."); }
  }

  return { show, close, image, share, save, isOpen: () => Boolean(open) };
})();
