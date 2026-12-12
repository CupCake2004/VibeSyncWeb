"use strict";

/* Amintiri pe telefon: Momentul VibeSync, ca BeReal, O DATĂ PE ORĂ.
   La un minut surpriză din fiecare oră (backend/amintiri/momente.js) toți primesc alerta: 2 minute ca să facă poza dublă,
   camera din spate și selfie-ul. Pozele celorlalți de la moment stau blurate până o pui pe a ta. Reacțiile sunt emoji,
   cu inițiala ta (selfie-ul nu devine poză de profil). Totul stă în Firebase (Firestore + Storage), prin api.js.
   Fiecare festival își are perioada (backend/amintiri/perioade.js): la Beach, Please! se postează doar pe 7–11 iulie, la
   NIBIRU în rest. Ecranul arată pozele festivalului ales în header; în afara perioadei lui nu se postează, iar alerta
   momentului duce la festivalul de acum.
   Fișierele: mobile-memories.js (feed-ul, poarta, alerta, reacțiile, comentariile), memories-camera.js (camera),
   memories-profile.js (Amintirile mele: seria și calendarul oră cu oră). Poza dublă: backend/amintiri/dual-photo.js.
   Stilul: frontend/telefon/amintiri-telefon.css și frontend/amintiri/dual-photo.css.
   mobile.js apelează window.vsPhoneMemories(phone). */
window.vsPhoneMemories = phone => {
  const { root, esc, ico, openSheet, closeSheet, toast, render, isTab, stages } = phone;
  const M = festivalModel, T = vsMoments, P = vsPeriods;
  const FEST = P.get(phone.festival).id;
  const mem = { posts: [], loaded: false, offline: false, moment: null, next: null, offset: 0, tab: "now", view: "feed",
    alerted: readAlerted(), pending: null, landing: false, roll: null, fresh: null, lastAuto: "", login: "in", after: "" };

  function readAlerted() { try { return JSON.parse(localStorage.getItem("vibesync-moment-alerted")) || []; } catch { return []; } }
  function saveAlerted() { try { localStorage.setItem("vibesync-moment-alerted", JSON.stringify(mem.alerted.slice(-40))); } catch {} }
  const user = () => window.vsAuth?.user || null;
  const friends = () => window.vsSquad?.friendIds() || new Set();
  const serverNow = () => Date.now() + mem.offset;
  const secondsLeft = () => mem.moment?.active ? Math.max(0, Math.round((Date.parse(mem.moment.deadline) - serverNow()) / 1000)) : 0;
  const lateFor = id => mem.moment?.id === id ? Math.max(0, Math.floor((serverNow() - Date.parse(mem.moment.deadline)) / 1000)) : 0;
  const stageName = id => stages[id]?.name || "Alt loc";
  /* Perioadele: festivalul de acum (după ora serverului) și dacă la festivalul ales se poate posta azi. */
  const today = () => T.slot(serverNow()).date;
  const nowFest = () => P.get(P.festivalOn(today()));
  const postingOpen = () => P.canPost(FEST, today());
  const inFest = post => P.festivalOn(T.hourOf(post).date) === FEST;
  const momentPhoto = id => P.photoFor(nowFest().id, id || "");
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const buzz = (pattern = 10) => { try { navigator.userActivation?.hasBeenActive && navigator.vibrate?.(pattern); } catch { /* fără vibrație */ } };
  /* 1 comentariu, 2 comentarii, 20 de comentarii */
  const plural = (n, one, many) => n === 1 ? `1 ${one}` : `${n} ${n % 100 >= 20 || (n > 0 && n % 100 === 0) ? "de " : ""}${many}`;

  /* ---------- postările: ale tuturor, ale mele, poarta ---------- */
  const allPosts = () => mem.pending ? [mem.pending, ...mem.posts] : mem.posts;
  const findPost = id => allPosts().find(post => post.id === id);
  const mine = () => { const me = user(); return me ? allPosts().filter(post => post.authorId === me.uid) : []; };
  const postedTo = id => Boolean(id) && mine().some(post => post.momentId === id);
  const myMomentPost = () => mem.moment ? mine().find(post => post.momentId === mem.moment.id) || null : null;
  const streak = () => T.streak(mine().map(post => post.momentId).filter(Boolean), serverNow());
  /* Poarta: pozele celorlalți de la momentul de acum stau blurate până o pui pe a ta. */
  const gated = post => Boolean(mem.moment && post.momentId === mem.moment.id && post.authorId !== user()?.uid
    && (mem.landing || !postedTo(mem.moment.id)));

  /* ---------- date din Firebase ---------- */
  async function loadMoment() {
    try {
      const response = await vsApi("/api/moment", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      mem.offset = Date.parse(data.serverNow) - Date.now();
      const before = mem.moment;
      mem.moment = data.moment;
      mem.next = data.next || null;
      mem.lastAuto = T.latestAuto(serverNow()).id;
      if (mem.moment?.active && !mem.alerted.includes(mem.moment.id) && !postedTo(mem.moment.id)) alarm();
      if (before?.id !== mem.moment?.id || before?.active !== mem.moment?.active) refresh();
    } catch { /* fără rețea: reîncearcă la pasul următor */ }
  }
  async function loadPosts() {
    try {
      const response = await vsApi("/api/memories", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const posts = await response.json();
      const changed = JSON.stringify(posts) !== JSON.stringify(mem.posts) || mem.offline || !mem.loaded;
      Object.assign(mem, { posts, loaded: true, offline: false });
      return changed;
    } catch {
      const changed = !mem.offline;
      Object.assign(mem, { loaded: true, offline: true });
      return changed;
    }
  }
  function refresh() {
    const typing = document.activeElement?.matches?.("input, textarea, select");
    const busy = typing || root.querySelector(".m-sheet") || camera.isOpen() || mem.landing || profile.isOpen();
    if (isTab("memories") && !busy) render();
    else phone.renderTabs();
  }

  /* ---------- alerta momentului: banner, sunet, vibrație, notificare (unde se poate) ---------- */
  let audio = null;
  root.addEventListener("pointerdown", () => {   /* sunetul și vibrația au nevoie de o primă atingere în pagină */
    try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch {}
  }, { passive: true });
  function beep() {
    if (!audio) return;
    try {
      [0, .18, .36].forEach((delay, index) => {
        const osc = audio.createOscillator(), gain = audio.createGain();
        osc.frequency.value = [880, 1175, 1568][index];
        gain.gain.setValueAtTime(.0001, audio.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(.25, audio.currentTime + delay + .02);
        gain.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + delay + .16);
        osc.connect(gain).connect(audio.destination);
        osc.start(audio.currentTime + delay);
        osc.stop(audio.currentTime + delay + .18);
      });
    } catch {}
  }
  let titleTimer = 0;
  function alarm() {
    mem.alerted.push(mem.moment.id);
    saveAlerted();
    buzz([250, 120, 250, 120, 400]);
    beep();
    /* Aceeași notificare ca push-ul de pe server (backend/functions/src/momente.js): textul festivalului și poza orei. */
    if ("Notification" in window && Notification.permission === "granted") {
      try { new Notification("⚡ E momentul VibeSync! ⚡", { body: P.sentence(`Ai 2 minute să arăți ce vezi acum la ${nowFest().name}`),
        icon: "assets/app/icon-192.png", image: momentPhoto(mem.moment.id), tag: mem.moment.id }); } catch {}
    }
    const original = document.title;
    clearInterval(titleTimer);
    titleTimer = setInterval(() => {
      document.title = document.title.startsWith("⚡") ? original : "⚡ E momentul VibeSync!";
      if (!mem.moment?.active || !document.hidden) { clearInterval(titleTimer); document.title = original; }
    }, 1000);
    if (!camera.isOpen()) banner();
  }
  /* Bannerul coboară de sus (arc), stă 4 secunde sau până îl împingi în sus; o atingere deschide camera. */
  let bannerTimer = 0;
  function banner() {
    root.querySelector(".mx-banner")?.remove();
    const element = document.createElement("div");
    element.className = "mx-banner";
    element.setAttribute("role", "alert");
    element.innerHTML = `<button type="button" class="mx-banner-card" data-act="mem-banner">
      <img src="assets/app/icon-192.png" alt="" width="34" height="34">
      <span class="mx-banner-text">
        <span class="mx-banner-top"><b>VibeSync</b><small>acum</small></span>
        <strong>⚡ E momentul VibeSync! ⚡</strong>
        <span>${mem.moment?.source === "organizer" ? "Organizatorii au pornit momentul: " : ""}${esc(P.sentence(`Ai 2 minute să arăți ce vezi acum la ${nowFest().name}`))}</span>
      </span>
      <img class="mx-banner-photo" src="${esc(momentPhoto(mem.moment?.id))}" alt="" width="52" height="52"></button>`;
    root.append(element);
    const card = element.firstElementChild;
    let startY = null, dy = 0;
    card.addEventListener("pointerdown", event => { startY = event.clientY; dy = 0; });
    card.addEventListener("pointermove", event => {
      if (startY === null) return;
      dy = Math.min(0, event.clientY - startY);
      card.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (startY === null) return;
      startY = null;
      if (dy < -24) dismissBanner(); else card.style.transform = "";
    };
    card.addEventListener("pointerup", end);
    card.addEventListener("pointercancel", end);
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(dismissBanner, 4000);
  }
  function dismissBanner() {
    const element = root.querySelector(".mx-banner:not(.is-leaving)");
    if (!element) return;
    element.classList.add("is-leaving");
    setTimeout(() => element.remove(), 280);
  }

  /* ---------- ecranul Amintiri ---------- */
  /* Cifrele seriei se rostogolesc (214 → 215), nu sar. */
  function rollDigits(value) {
    const to = String(value);
    if (!mem.roll || mem.roll.to !== value) return to;
    const from = String(mem.roll.from).padStart(to.length, " ");
    return [...to].map((digit, index) => digit === from[index] ? digit
      : `<span class="mx-roll"><span class="mx-roll-in"><span aria-hidden="true">${from[index].trim() || "&nbsp;"}</span><span>${digit}</span></span></span>`).join("");
  }
  /* În afara perioadei festivalului ales nu se postează: explicăm de ce și ducem la festivalul de acum. */
  function closedNote() {
    const here = P.get(FEST), now = nowFest();
    const title = P.days(FEST) ? `La ${here.name} se postează doar pe ${P.rangeText(FEST)}.`
      : P.sentence(`Pe ${P.rangeText(now.id)} pozele se pun la ${now.name}`);
    /* Festivalul s-a încheiat: dacă ai poze de acolo, recapul tău e gata. */
    const recap = user() && mine().some(inFest) ? `<button type="button" class="rc-card" data-act="mem-recap"><span aria-hidden="true">✨</span>
      <span><b>Recapul tău de la ${esc(here.name)} e gata</b><small>Momentele, scena ta, ora ta și titlul tău.</small></span><i aria-hidden="true">→</i></button>` : "";
    /* … și Wrapped-ul: drumul tău pe machetă, cu gașca. */
    const wrapped = user() && typeof vsWrappedFilm !== "undefined" ? vsWrappedFilm.card({ festival: FEST, attr: 'data-act="mem-wrapped"', ready: true }) : "";
    return `<div class="mx-closed" role="note">${ico("calendar", 22)}
      <b>${esc(title)}</b><span>Acum e perioada ${esc(now.name)}: momentele de acum se postează acolo.</span>
      <button type="button" class="mx-pill" data-act="mem-fest" data-id="${now.id}">Treci la ${esc(now.name)}</button></div>${wrapped}${recap}`;
  }
  /* Wrapped-ul de la festivalul ales (backend/wrapped/): toate pozele (și ale gășcii), jurnalul locurilor de pe telefon. */
  function openWrapped() {
    if (typeof vsWrappedFilm === "undefined") return;
    vsWrappedFilm.start({ festival: FEST, posts: allPosts().filter(post => !post.pending), user: user(),
      onRecap: user() && mine().some(inFest) ? openRecap : null });
  }
  /* Recapul tău de la festivalul ales (backend/amintiri/recap.js + recap-poveste.js). */
  function openRecap() {
    const me = user();
    if (!me || typeof vsRecap === "undefined") return;
    let saved = 0;
    try { saved = (JSON.parse(localStorage.getItem("vibesync-festival-demo-v1"))?.saved || []).length; } catch {}
    vsRecapStory.show(vsRecap.build({ posts: mine(), uid: me.uid, name: me.name, festival: FEST, saved, stages }));
  }
  function status() {
    const moment = mem.moment, own = myMomentPost();
    if (own && !mem.landing) return `<button type="button" class="mx-status is-done" data-act="mem-profile">${own.late ? "Postat · " + T.lateText(own.late) : "Postat la timp ⚡"} · 🔥 <span class="mx-num">${rollDigits(streak())}</span></button>`;
    if (moment?.active) return `<button type="button" class="mx-status is-live" data-act="mem-capture">⚠️ Momentul VibeSync · <b data-mem-countdown>${T.clock(secondsLeft())}</b> rămase</button>`;
    if (moment) return `<button type="button" class="mx-status is-late" data-act="mem-capture">Târziu · postează oricum</button>`;
    return `<button type="button" class="mx-status" data-act="mem-new">Momentul VibeSync · o dată pe oră · postează o amintire</button>`;
  }
  function slot() {
    const me = user();
    if (!me) return `<article class="mx-signin"><b>Intră în cont</b><p>Ca să postezi la Momentul VibeSync și să vezi ce au pus ceilalți.</p>
      <button type="button" class="mx-pill" data-act="mem-login">Intră în cont</button></article>`;
    const own = myMomentPost();
    if (!own) return "";
    const count = own.comments.length;
    return `<figure class="mx-mine${mem.landing ? " is-landing" : ""}" data-mine data-post="${esc(own.id)}">
      ${vsDual.html(own, { cls: "is-small", eager: true, stamp: own.late >= T.LATE_STAMP && !own.pending ? "Târziu" : "", fresh: mem.fresh?.post === own.id ? mem.fresh.uid : "" })}
      <figcaption><span>Momentul tău</span><b>${own.caption ? esc(own.caption) : "Fără descriere"}</b>
        ${own.pending ? "<small>Se trimite…</small>" : `<button type="button" class="mx-add" data-act="mem-comments" data-id="${esc(own.id)}">${count ? "Vezi " + plural(count, "comentariu", "comentarii") : "Adaugă un comentariu…"}</button>`}</figcaption>
    </figure>`;
  }
  const gateHtml = () => `${ico("eyeoff", 30)}<b>Postează ca să vezi</b><span>Ca să vezi momentele celorlalți, pune-l pe al tău.</span>
    <button type="button" class="mx-pill" data-act="mem-capture">Postează momentul</button>`;
  function postCard(post) {
    const me = user();
    const hidden = gated(post);
    const canDelete = me && !post.pending && (me.uid === post.authorId || me.role === "organizer");
    const meta = [stageName(post.stage), post.momentId ? T.lateText(post.late) : T.ago(post.createdAt, serverNow())].join(" · ");
    const count = post.comments.length;
    const fresh = mem.fresh?.post === post.id ? mem.fresh.uid : "";
    return `<article class="mx-post${hidden ? " is-gated" : ""}" data-post="${esc(post.id)}">
      <header class="mx-post-head">${vsDual.face(post.author, "is-36")}
        <span class="mx-who"><b>${esc(post.author)}${post.role === "organizer" ? ' <em class="m-official">Oficial</em>' : ""}${friends().has(post.authorId) ? ' <em class="mx-squad">Gașca ta</em>' : ""}</b><small>${esc(meta)}</small></span>
        ${canDelete ? `<button type="button" class="mx-more" data-act="mem-delete" data-id="${esc(post.id)}" aria-label="Șterge postarea">${ico("more", 22)}</button>` : ""}
      </header>
      ${vsDual.html(post, { gate: hidden ? gateHtml() : "", stamp: post.late >= T.LATE_STAMP ? "Târziu" : "", alt: post.caption || "Poză de la festival",
        quick: post.pending ? null : { mine: me ? post.reactions.find(reaction => reaction.uid === me.uid)?.kind || "" : "", fresh: fresh === me?.uid,
          attrs: kind => `data-act="mem-face" data-id="${esc(post.id)}" data-kind="${kind}" data-toggle="1"` } })}
      <div class="mx-post-body">
        ${post.reactions.length ? `<div class="mx-reacts">${vsDual.stack(post.reactions, fresh)}<small>${plural(post.reactions.length, "reacție", "reacții")}</small></div>` : ""}
        ${post.caption ? `<p class="mx-caption">${esc(post.caption)}</p>` : ""}
        ${count ? `<button type="button" class="mx-link" data-act="mem-comments" data-id="${esc(post.id)}">Vezi ${plural(count, "comentariu", "comentarii")}</button>` : ""}
        ${post.pending ? "" : `<button type="button" class="mx-add" data-act="mem-comments" data-id="${esc(post.id)}" data-focus="1">Adaugă un comentariu…</button>`}
      </div>
    </article>`;
  }
  function hourLabel({ date, hour }) {
    const today = T.slot(serverNow()).date;
    const yesterday = T.slot(T.hourStart(today, 0) - 1).date;
    const day = date === today ? "Azi" : date === yesterday ? "Ieri" : T.day(T.hourStart(date, hour), { weekday: "short", day: "numeric", month: "short" });
    return `${day} · ${T.pad(hour)}:00`;
  }
  function feed() {
    if (!mem.loaded) return '<p class="mx-empty">Se încarcă…</p>';
    if (mem.offline) return '<p class="mx-empty">Nu există legătură cu Firebase. Verifică internetul.<br><button type="button" class="mx-link" data-act="mem-retry">Încearcă din nou</button></p>';
    const own = myMomentPost();
    if (mem.tab === "now" && postingOpen()) {
      /* Pozele gășcii tale (backend/gasca) vin primele. */
      const mates = friends();
      const list = mem.moment ? allPosts().filter(post => post.momentId === mem.moment.id && post !== own)
        .sort((a, b) => Number(mates.has(b.authorId)) - Number(mates.has(a.authorId))) : [];
      if (list.length) return list.map(postCard).join("");
      const text = !mem.moment ? "Încă nu a fost niciun moment azi. Pune o amintire până vine primul."
        : own ? "Ești primul la momentul ăsta. Pozele celorlalți apar aici."
        : `Încă nimeni n-a postat la momentul de la ${T.time(mem.moment.startedAt)}. Fii primul.`;
      const cta = !user() || own ? "" : mem.moment
        ? '<button type="button" class="mx-pill is-small" data-act="mem-capture">Postează momentul</button>'
        : '<button type="button" class="mx-pill is-small" data-act="mem-new">Postează o amintire</button>';
      return `<div class="mx-empty is-first"><p>${text}</p>${cta}
        <button type="button" class="mx-link" data-act="mem-tab" data-id="all">Vezi momentele trecute, oră cu oră</button></div>`;
    }
    const list = allPosts().filter(post => post !== own && inFest(post))
      .map(post => ({ post, slot: T.hourOf(post) }))
      .sort((a, b) => T.hourStart(b.slot.date, b.slot.hour) - T.hourStart(a.slot.date, a.slot.hour) || Date.parse(b.post.createdAt) - Date.parse(a.post.createdAt));
    /* Festivalul închis și fără poze: cardul de sus (closedNote) spune deja tot, deci nu-l repetăm aici. */
    if (!list.length) return postingOpen() ? '<p class="mx-empty">Încă nu e nicio poză. Fii primul!</p>' : "";
    let key = "", html = "";
    for (const { post, slot: hour } of list) {
      const next = hour.date + "-" + hour.hour;
      if (next !== key) { key = next; html += `<h2 class="mx-hour">${hourLabel(hour)}</h2>`; }
      html += postCard(post);
    }
    return html;
  }
  function view() {
    if (!mem.loaded) loadPosts().then(refresh);
    if (mem.view === "profile") return profile.view();
    const me = user();
    const count = mem.moment ? allPosts().filter(post => post.momentId === mem.moment.id).length : 0;
    const open = postingOpen();
    const info = mem.moment && count ? `${plural(count, "poză", "poze")} la momentul de la ${T.time(mem.moment.startedAt)}` : "";
    /* Sus, ca pe site (Amintiri · Pozele festivalului): festivalul, câte poze și câți oameni, perioada; alături gașca și
       amintirile tale. Dedesubt, ce e doar pe telefon: momentul de acum, poza ta și pozele celorlalți. */
    const festPosts = allPosts().filter(post => !post.pending && inFest(post));
    const people = new Set(festPosts.map(post => post.authorId)).size;
    return `<div class="mx">
      <header class="ph-top mx-top">
        <div class="ph-intro"><p class="pg-kicker">Amintiri · ${esc(P.get(FEST).name)}</p>
          <h2>Pozele <em>festivalului.</em></h2>
          <div class="ph-stats">${mem.loaded && !mem.offline ? `<span><b>${festPosts.length}</b>${festPosts.length === 1 ? "poză" : "poze"}</span><span><b>${people}</b>${people === 1 ? "om" : "oameni"}</span>` : ""}
            ${P.days(FEST) ? `<span class="is-range">${ico("calendar", 14)}${esc(P.rangeText(FEST))}</span>` : ""}</div>
        </div>
        <div class="mx-top-actions">
          <button type="button" class="mx-icon" data-act="mem-squad" aria-label="Gașca mea">${ico("users", 20)}</button>
          ${me ? `<button type="button" class="mx-me" data-act="mem-profile" aria-label="Amintirile mele">${vsDual.face(me.name, "is-32")}</button>` : ""}
        </div>
      </header>
      ${open ? `<div class="mx-tabs" role="tablist" aria-label="Ce poze vezi" style="--i:${mem.tab === "now" ? 0 : 1}">
        <button type="button" role="tab" data-act="mem-tab" data-id="now" aria-selected="${mem.tab === "now"}">Acum</button>
        <button type="button" role="tab" data-act="mem-tab" data-id="all" aria-selected="${mem.tab === "all"}">Oră cu oră</button>
        <span class="mx-tabs-line" aria-hidden="true"></span>
      </div>
      <div class="mx-status-row">${status()}${info ? `<p class="mx-next">${info}</p>` : ""}${mem.next ? `<p class="mx-next">Următorul moment: ${T.nextText(mem.next, serverNow())}</p>` : ""}</div>
      ${slot()}` : closedNote()}
      <section class="mx-feed" aria-label="Postări">${feed()}</section>
    </div>`;
  }
  /* Taburile nu redesenează pagina: linia de sub ele alunecă, iar lista se schimbă pe loc. */
  function setTab(tab) {
    if (!["now", "all"].includes(tab)) return;
    mem.tab = tab;
    const tabs = root.querySelector(".mx-tabs");
    if (!tabs) return render();
    tabs.style.setProperty("--i", tab === "now" ? 0 : 1);
    tabs.querySelectorAll("[role=tab]").forEach(button => button.setAttribute("aria-selected", String(button.dataset.id === tab)));
    root.querySelector(".mx-feed").innerHTML = feed();
    buzz(6);
  }
  /* O singură postare redesenată (după o reacție sau un comentariu), fără să se miște restul paginii. */
  function refreshPost(id) {
    const post = findPost(id);
    if (!post) return;
    const selector = `[data-post="${CSS.escape(id)}"]`;
    const article = root.querySelector(".mx-post" + selector);
    if (article) article.outerHTML = postCard(post);
    if (root.querySelector("[data-mine]" + selector)) root.querySelector("[data-mine]" + selector).outerHTML = slot();
  }

  /* ---------- comentarii (panou mare, negru) ---------- */
  function commentRow(comment, extra = "") {
    return `<li class="mx-c-row ${extra}">${vsDual.face(comment.author, "is-32")}
      <div><p><b>${esc(comment.author)}</b>${comment.role === "organizer" ? ' <em class="m-official">Oficial</em>' : ""}<small>${comment.at ? T.ago(comment.at, serverNow()) : ""}</small></p>
      <span>${esc(comment.text)}</span></div></li>`;
  }
  function openComments(id, focus) {
    const post = findPost(id);
    if (!post || post.pending) return;
    if (gated(post)) return startCapture(true);
    const me = user();
    openSheet(`<div class="mx-sheet is-comments">
      <button type="button" class="m-handle" data-act="close" aria-label="Închide"></button>
      <div class="mx-c-top">${vsDual.html(post, { cls: "is-mini" })}
        <div><b>${esc(post.author)}</b><p>${esc(post.caption || "Fără descriere")}</p>
        <small>${esc(stageName(post.stage))}${post.momentId ? " · " + T.lateText(post.late) : ""}</small></div></div>
      <ul class="mx-c-list" aria-live="polite">${post.comments.map(comment => commentRow(comment)).join("") || '<li class="mx-c-empty">Niciun comentariu încă. Scrie primul!</li>'}</ul>
      ${me ? `<form class="mx-c-bar" data-id="${esc(post.id)}"><input name="text" maxlength="300" placeholder="Adaugă un comentariu…" autocomplete="off" enterkeyhint="send" aria-label="Comentariu">
          <button type="submit" aria-label="Trimite comentariul">${ico("arrowup", 34)}</button></form>`
        : '<button type="button" class="m-btn" data-act="mem-login">Intră în cont ca să comentezi</button>'}
    </div>`);
    if (focus) root.querySelector(".mx-c-bar input")?.focus();
  }
  async function sendComment(form) {
    const input = form.elements.text, text = input.value.trim(), me = user();
    if (!text || !me) return;
    const list = form.parentElement.querySelector(".mx-c-list");
    list.querySelector(".mx-c-empty")?.remove();
    list.insertAdjacentHTML("beforeend", commentRow({ authorId: me.uid, author: me.name, role: me.role, text, at: new Date(serverNow()).toISOString() }, "is-new"));
    const row = list.lastElementChild;
    row.scrollIntoView({ block: "nearest" });
    input.value = "";
    buzz();
    try {
      const post = await send(`/api/memories/${form.dataset.id}/comment`, { text });
      if (post) { replace(post); refreshPost(post.id); }
    } catch (problem) { row.remove(); input.value = text; toast(problem.message); }
  }

  /* ---------- reacțiile: bara de pe poză (ca în Figma), un emoji pe atingere; același emoji îl scoate ---------- */
  async function react(id, kind, toggle = false) {
    closeSheet();
    const me = user(), post = findPost(id);
    if (!me) { mem.after = ""; return openLogin("in"); }
    if (!post || post.pending || gated(post)) return;
    const before = post.reactions;
    if (toggle && before.find(reaction => reaction.uid === me.uid)?.kind === kind) kind = "";
    const others = before.filter(reaction => reaction.uid !== me.uid);
    post.reactions = kind ? [...others, { uid: me.uid, kind, name: me.name, at: new Date().toISOString() }] : others;
    mem.fresh = kind ? { post: id, uid: me.uid } : null;
    refreshPost(id);
    mem.fresh = null;
    buzz(12);
    try {
      const next = await send(`/api/memories/${id}/react`, { kind });
      if (next) replace(next);
    } catch (problem) { post.reactions = before; refreshPost(id); toast(problem.message); }
  }

  /* ---------- cont ---------- */
  function openLogin(tab = mem.login) {
    mem.login = tab;
    openSheet(`${phone.sheetHead(tab === "in" ? "Intră în cont" : "Cont nou", "Contul tău")}
      <div class="m-chips" role="group">${[["in", "Am cont"], ["up", "Cont nou"]].map(([id, label]) => `<button type="button" class="m-chip" data-act="mem-login-tab" data-id="${id}" aria-pressed="${id === tab}">${label}</button>`).join("")}</div>
      <form class="m-form" id="m-login">
        ${tab === "up" ? '<label class="m-field">Nume<input name="name" autocomplete="name" required></label>' : ""}
        <label class="m-field">${tab === "in" ? "Email sau utilizator" : "Email"}<input name="email" type="${tab === "in" ? "text" : "email"}" autocomplete="${tab === "in" ? "username" : "email"}" autocapitalize="none" spellcheck="false" required></label>
        <label class="m-field">Parolă<input name="password" type="password" autocomplete="${tab === "in" ? "current-password" : "new-password"}" required></label>
        ${window.vsRememberBox ? vsRememberBox() : ""}
        <p class="m-error" role="alert" hidden></p>
        <button type="submit" class="m-btn">${tab === "in" ? "Intră" : "Creează contul"}</button>
      </form>`, true);
    root.querySelector("#m-login input")?.focus();
  }

  /* ---------- captura: camera (memories-camera.js), apoi zborul pozei în „Momentul tău” ---------- */
  function startCapture(fromMoment) {
    /* La festivalul ales nu e perioada lui: alerta momentului duce la festivalul de acum, direct la cameră. */
    if (!postingOpen()) {
      if (fromMoment) return phone.switchFestival(nowFest().id, "#moment");
      toast(P.days(FEST) ? `La ${P.get(FEST).name} se postează doar pe ${P.rangeText(FEST)}.` : P.sentence(`Acum se postează la ${nowFest().name}`));
      return;
    }
    if (!user()) { mem.after = fromMoment ? "capture" : "new"; return openLogin("in"); }
    const moment = mem.moment;
    if (fromMoment && moment && postedTo(moment.id)) { toast("Ai postat deja la momentul ăsta."); return; }
    closeSheet();
    dismissBanner();
    profile.closeViewer();
    if (!isTab("memories")) phone.goTo("memories");
    if (mem.view !== "feed") { mem.view = "feed"; render(); }
    camera.open({ momentId: fromMoment && moment ? moment.id : "", stage: stages[phone.here()] ? phone.here() : "main" });
  }
  function timerFor(momentId) {
    if (!momentId) return { text: "Amintire nouă", tone: "" };
    if (mem.moment?.id === momentId && mem.moment.active) {
      const left = secondsLeft();
      return { text: T.clock(left), tone: left <= 30 ? "is-hurry" : "" };
    }
    return { text: "TÂRZIU · " + T.lateText(lateFor(momentId)), tone: "is-late" };
  }
  /* SEND: poza zboară din vizor în locul ei (0,30 s), fundalul camerei coboară 40 px și dispare; la 0,15 s se ridică
     poarta, la 0,45 s se rostogolește seria. Poza urcă în Firebase în paralel; dacă nu merge, camera se redeschide. */
  async function sendCapture(cap) {
    const me = user();
    if (!me) { camera.close(); return openLogin("in"); }
    const started = performance.now();
    const before = streak();
    const late = cap.momentId ? lateFor(cap.momentId) : 0;
    mem.pending = { id: "pending-" + Date.now(), pending: true, authorId: me.uid, author: me.name, role: me.role, stage: cap.stage,
      day: M.today, caption: cap.caption, photo: cap.back, selfie: cap.front, momentId: cap.momentId, late,
      createdAt: new Date(serverNow()).toISOString(), likes: [], reactions: [], comments: [] };
    const intoSlot = Boolean(cap.momentId) && cap.momentId === mem.moment?.id;
    mem.landing = intoSlot;
    mem.view = "feed";
    if (!intoSlot) mem.tab = "all";
    render();
    window.scrollTo(0, 0);
    let target = root.querySelector("[data-mine] .dp");
    if (!intoSlot) {
      target = root.querySelector(`.mx-post[data-post="${mem.pending.id}"] .dp`);
      target?.closest(".mx-post")?.classList.add("is-landing");
      target?.scrollIntoView({ block: "center" });
    }
    const flight = camera.fly(target);
    if (intoSlot) {
      setTimeout(liftGate, 150);
      setTimeout(() => rollStreak(before), 450);
    }
    flight.then(() => {
      root.querySelectorAll(".is-landing").forEach(element => element.classList.remove("is-landing"));
      buzz([14, 70, 22]);
      if (intoSlot && late >= T.LATE_STAMP) setTimeout(() => target?.insertAdjacentHTML("beforeend", vsDual.stamp("Târziu", "is-slam")), 100);
    });
    try {
      const post = await send("/api/memories", { image: cap.back, selfie: cap.front || "", caption: cap.caption, stage: cap.stage, day: M.today, momentId: cap.momentId });
      if (!post) throw new Error("Intră în cont ca să postezi.");
      /* Pozele din Firebase se încarcă întâi în fundal, ca înlocuirea să nu clipească. */
      await Promise.all([post.photo, post.selfie].filter(Boolean).map(src => { const image = new Image(); image.src = src; return image.decode().catch(() => {}); }));
      await flight;
      await wait(Math.max(0, 700 - (performance.now() - started)));
      mem.posts = [post, ...mem.posts.filter(item => item.id !== post.id)];
      mem.pending = null;
      mem.landing = false;
      if (isTab("memories") && !root.querySelector(".m-sheet") && !camera.isOpen()) render();
      toast(intoSlot ? (post.late ? "Postat. Acum vezi și momentele celorlalți." : "⚡ La timp! Acum vezi și momentele celorlalți.") : "Amintirea ta e publicată.");
      /* După primul moment: cere voie la notificări, ca alerta următorului moment să vină și cu aplicația închisă. */
      if (intoSlot && window.vsPush?.supported() && Notification.permission === "default") window.vsPush.enable();
    } catch (problem) {
      await flight.catch(() => {});
      mem.pending = null;
      mem.landing = false;
      render();
      camera.open({ ...cap, restore: true, error: problem.message || "Nu a mers. Încearcă din nou." });
    }
  }
  function liftGate() {
    mem.landing = false;
    root.querySelectorAll(".mx-post.is-gated").forEach(article => {
      const post = findPost(article.dataset.post);
      if (post && !gated(post)) vsDual.lift(article);
    });
  }
  function rollStreak(from) {
    const to = streak();
    mem.roll = from !== to ? { from, to } : null;
    const element = root.querySelector(".mx-status");
    if (element) element.outerHTML = status();
    root.querySelector(".mx-status")?.classList.add("is-pop");
    setTimeout(() => { mem.roll = null; }, 700);
  }

  async function send(path, body) {
    const me = user();
    if (!me) { openLogin("in"); return null; }
    const response = await vsApi(path, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, userId: me.uid, author: me.name, role: me.role }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Nu a mers. Încearcă din nou.");
    return data;
  }
  const replace = post => { mem.posts = mem.posts.map(item => item.id === post.id ? post : item); };
  async function removePost(id) {
    if (!confirm("Ștergi postarea? Pozele se șterg definitiv.")) return;
    try {
      if (await send(`/api/memories/${id}/delete`, {})) {
        mem.posts = mem.posts.filter(post => post.id !== id);
        render();
        toast("Postarea a fost ștearsă.");
      }
    } catch (problem) { toast(problem.message); }
  }

  /* ---------- camera și Amintirile mele ---------- */
  const camera = window.vsPhoneCamera({ root, esc, ico, toast, buzz, stages,
    name: () => user()?.name || "", timer: timerFor, onSend: sendCapture });
  const profile = window.vsPhoneProfile({ root, esc, ico, openSheet, closeSheet, user, streak, serverNow, festival: FEST,
    mine: () => mine().filter(inFest) });

  /* ---------- evenimente ---------- */
  root.addEventListener("submit", async event => {
    const form = event.target;
    if (form.id === "m-login") {
      event.preventDefault();
      const data = new FormData(form), error = form.querySelector(".m-error"), submit = form.querySelector(".m-btn");
      error.hidden = true; submit.disabled = true;
      try {
        const keep = { remember: !form.elements.remember || form.elements.remember.checked };
        const me = mem.login === "in" ? await vsAuth.signIn(data.get("email"), data.get("password"), keep)
          : await vsAuth.signUp(data.get("name"), data.get("email"), data.get("password"), keep);
        closeSheet();
        toast("Bun venit, " + me.name + "!");
        const next = mem.after; mem.after = "";
        if (next) startCapture(next === "capture"); else render();
      } catch (problem) { error.textContent = problem.message; error.hidden = false; submit.disabled = false; }
    } else if (form.classList.contains("mx-c-bar")) {
      event.preventDefault();
      sendComment(form);
    }
  });

  async function click(act, target) {
    const id = target.dataset.id;
    if (act.startsWith("mem-cam-")) return camera.action(act, target);
    switch (act) {
      case "mem-capture": return startCapture(true);
      case "mem-new": return startCapture(false);
      case "mem-banner":
        if (target.closest(".mx-banner.is-leaving")) return;
        dismissBanner();
        return startCapture(true);
      case "mem-tab": return setTab(id);
      case "mem-fest": return phone.switchFestival(id);
      case "mem-retry": mem.loaded = false; return render();
      case "mem-profile": mem.view = "profile"; window.scrollTo(0, 0); return render();
      case "mem-feed": mem.view = "feed"; window.scrollTo(0, 0); return render();
      case "mem-month": profile.month(Number(id)); return render();
      case "mem-day": return profile.openDay(id);
      case "mem-view": return profile.openViewer(id);
      case "mem-viewer-close": return profile.closeViewer();
      case "mem-login": return openLogin("in");
      case "mem-login-tab": return openLogin(id);
      case "mem-signout": await vsAuth.signOut(); mem.view = "feed"; toast("Ai ieșit din cont."); return render();
      case "mem-comments": return openComments(id, target.dataset.focus === "1");
      case "mem-face": return react(id, target.dataset.kind || "", target.dataset.toggle === "1");
      case "mem-squad": return phone.openSquad?.();
      case "mem-delete": return removePost(id);
      case "mem-recap": return openRecap();
      case "mem-wrapped": return openWrapped();
      case "mem-notify":
        try { await Notification.requestPermission(); } catch {}
        return render();
    }
  }

  /* Numărătoarea inversă se actualizează fără să redeseneze pagina. Momentul nou (din oră în oră) se prinde la secundă. */
  setInterval(() => {
    const left = secondsLeft();
    root.querySelectorAll("[data-mem-countdown]").forEach(element => { element.textContent = T.clock(left); });
    camera.tick();
    if (mem.moment?.active && left === 0) { mem.moment.active = false; refresh(); }
    if (mem.lastAuto && T.latestAuto(serverNow()).id !== mem.lastAuto) loadMoment();
  }, 1000);
  setInterval(() => { if (!document.hidden) loadMoment(); }, 15000);
  setInterval(async () => { if (!document.hidden && isTab("memories") && await loadPosts()) refresh(); }, 8000);
  /* Ce se schimbă în Firestore (o poză nouă, o reacție, un moment pornit de organizator) ajunge imediat. */
  let liveTimer = 0;
  window.addEventListener("vs-live", event => {
    const name = event.detail?.name;
    if (name === "moments") loadMoment();
    if (name !== "memories") return;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(async () => { if (await loadPosts()) refresh(); }, 350);
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadMoment(); });
  window.vsAuth?.onChange(() => { if (isTab("memories")) render(); });
  /* mobile.html#moment (codul QR de pe site): direct în Amintiri; dacă momentul e live, camera se deschide singură.
     Merge și când aplicația e deja deschisă (se schimbă doar #moment din adresă). */
  function fromLink() {
    if (location.hash !== "#moment") return false;
    history.replaceState(null, "", location.pathname + location.search);
    return true;
  }
  const captureFromLink = () => { if (user() && mem.moment?.active && !postedTo(mem.moment.id) && !camera.isOpen()) startCapture(true); };
  /* Notificarea e a festivalului de acum: dacă în header e ales celălalt, aplicația trece singură pe cel de acum. */
  const toNowFest = () => { if (postingOpen()) return false; phone.switchFestival(nowFest().id, "#moment"); return true; };
  const deepLink = fromLink() && !toNowFest();
  if (deepLink) setTimeout(() => phone.goTo("memories"), 0);
  window.addEventListener("hashchange", () => { if (fromLink() && !toNowFest()) { phone.goTo("memories"); loadMoment().then(captureFromLink); } });
  loadPosts().then(loadMoment).then(() => { if (deepLink) captureFromLink(); });

  /* posts: pozele, pentru „Ce ai făcut” (pagina de pe site, amintiri/amintiri.js), care le pune pe machetă. */
  return { view, click, posts: () => allPosts().filter(post => !post.pending), alertDot: () => Boolean(mem.moment?.active && !postedTo(mem.moment.id)) };
};
