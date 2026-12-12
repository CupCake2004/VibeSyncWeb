"use strict";

/* Amintirile mele (telefon), pentru festivalul ales: numele (fără poză de profil, doar inițiala), seria de momente prinse
   la rând, apoi zilele. La Beach, Please! sunt exact 5 căsuțe, 7–11 iulie (doar atunci se postează acolo); la NIBIRU,
   calendarul lunii, cu zilele Beach, Please! marcate. O zi cu poze arată ultima poză și câte ai pus; o atingere deschide
   ziua, oră cu oră (24 de pătrățele, câte unul pentru fiecare moment). O atingere pe o poză o deschide pe tot ecranul
   (tragi în jos ca s-o închizi). Doar tu vezi pagina asta.
   mobile-memories.js o folosește: window.vsPhoneProfile(ctx) → { view, month, openDay, openViewer, closeViewer, isOpen };
   ctx.mine() dă deja doar pozele tale de la festivalul ales. */
window.vsPhoneProfile = ctx => {
  const { root, esc, ico, openSheet, closeSheet } = ctx;
  const T = vsMoments, P = vsPeriods;
  const FEST = P.get(ctx.festival);
  const WEEK = window.vsLang?.on ? ["M", "T", "W", "T", "F", "S", "S"] : ["L", "M", "M", "J", "V", "S", "D"];
  const state = { month: "" };
  let viewer = null;

  const posts = () => ctx.mine().filter(post => !post.pending);
  const today = () => T.slot(ctx.serverNow()).date;
  function byDay() {
    const days = new Map();
    for (const post of posts()) {
      const { date } = T.hourOf(post);
      if (!days.has(date)) days.set(date, []);
      days.get(date).push(post);
    }
    return days;
  }
  function shift(month, step) {
    const [year, number] = month.split("-").map(Number);
    const date = new Date(Date.UTC(year, number - 1 + step, 1));
    return `${date.getUTCFullYear()}-${T.pad(date.getUTCMonth() + 1)}`;
  }
  const monthLabel = month => {
    const text = new Intl.DateTimeFormat("ro-RO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(month + "-15T12:00:00Z"));
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  /* O căsuță de zi: cu poză (se deschide ziua), goală, sau a celuilalt festival (doar marcată). */
  function dayTile(date, now, items, { weekday = "", other = "" } = {}) {
    const { day, month } = P.label(date);
    const cls = date === now ? " is-today" : date > now ? " is-future" : "";
    const top = weekday ? `<small>${esc(weekday)}</small>` : "";
    if (other) return `<span class="mx-day is-other${cls}" title="${esc(other)}" aria-label="${day} ${month}: ${esc(other)}">${top}<b>${day}</b></span>`;
    if (!items) return `<span class="mx-day${cls}" aria-label="${day} ${month}: nicio poză">${top}<b>${day}</b></span>`;
    return `<button type="button" class="mx-day has-photo${cls}" data-act="mem-day" data-id="${date}" aria-label="${day} ${month}: ${items.length} ${items.length === 1 ? "poză" : "poze"}">
      <img src="${esc(items[0].photo)}" alt="" loading="lazy">${top}<b>${day}</b>${items.length > 1 ? `<i>${items.length}</i>` : ""}</button>`;
  }
  /* Beach, Please!: cele 5 zile ale festivalului, una lângă alta. */
  function fixedDays(dates, now, days) {
    return `<div class="mx-cal-head"><h2 id="mx-cal-title">Zilele ${esc(FEST.name)}</h2><span class="mx-cal-range">${esc(P.rangeText(FEST.id))} ${dates[0].slice(0, 4)}</span></div>
      <div class="mx-grid is-fixed">${dates.map(date => dayTile(date, now, days.get(date), { weekday: P.label(date).weekday })).join("")}</div>
      <p class="mx-cal-note">La ${esc(FEST.name)} se postează doar în zilele astea.</p>`;
  }
  /* NIBIRU: luna întreagă; zilele altui festival (Beach, Please!) sunt marcate și nu se deschid. */
  function monthDays(now, days) {
    const month = state.month || now.slice(0, 7);
    const [year, number] = month.split("-").map(Number);
    const blanks = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
    const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
    const tiles = [];
    for (let day = 1; day <= length; day++) {
      const date = `${month}-${T.pad(day)}`;
      const owner = P.festivalOn(date);
      tiles.push(dayTile(date, now, days.get(date), { other: owner !== FEST.id ? P.get(owner).name : "" }));
    }
    return `<div class="mx-cal-head">
        <h2 id="mx-cal-title">Amintirile tale</h2>
        <div class="mx-cal-nav">
          <button type="button" data-act="mem-month" data-id="-1" aria-label="Luna trecută">${ico("back", 16)}</button>
          <span>${esc(monthLabel(month))}</span>
          <button type="button" data-act="mem-month" data-id="1" aria-label="Luna următoare"${month >= now.slice(0, 7) ? " disabled" : ""}>${ico("chevron", 16)}</button>
        </div>
      </div>
      <div class="mx-week" aria-hidden="true">${WEEK.map(day => `<span>${day}</span>`).join("")}</div>
      <div class="mx-grid">${'<span class="mx-day is-blank"></span>'.repeat(blanks)}${tiles.join("")}</div>`;
  }

  function view() {
    const me = ctx.user();
    if (!me) return `<button type="button" class="m-back" data-act="mem-feed">${ico("back", 16)}Amintiri</button>
      <article class="mx-signin"><b>Intră în cont</b><p>Amintirile tale apar aici după ce postezi.</p><button type="button" class="mx-pill" data-act="mem-login">Intră în cont</button></article>`;
    const list = posts();
    const moments = list.filter(post => post.momentId);
    const onTime = moments.filter(post => !post.late).length;
    const streak = ctx.streak();
    const now = today();
    const days = byDay();
    const fixed = P.days(FEST.id, now);
    return `<div class="mx mx-profile">
      <button type="button" class="m-back" data-act="mem-feed">${ico("back", 16)}Amintiri</button>
      <header class="mx-p-head">
        ${vsDual.face(me.name, "is-96")}
        <h1>${esc(me.name)}</h1>
        <p>${me.role === "organizer" ? "Organizator" : "Participant"} · ${esc(FEST.name)}</p>
        <p class="mx-p-streak">🔥 ${streak} ${streak === 1 ? "moment" : "momente"} la rând</p>
      </header>
      <dl class="mx-p-stats">
        <div><dt>Momente</dt><dd>${moments.length}</dd></div>
        <div><dt>La timp</dt><dd>${onTime}</dd></div>
        <div><dt>Amintiri</dt><dd>${list.length}</dd></div>
      </dl>
      ${typeof vsWrappedFilm !== "undefined" ? vsWrappedFilm.card({ festival: FEST.id, attr: 'data-act="mem-wrapped"' }) : ""}
      ${list.length ? `<button type="button" class="rc-card" data-act="mem-recap"><span aria-hidden="true">✨</span>
        <span><b>Recapul tău de la ${esc(FEST.name)}</b><small>Momentele, scena ta, ora ta și titlul tău. Gata de distribuit.</small></span><i aria-hidden="true">→</i></button>` : ""}
      <section class="mx-cal" aria-labelledby="mx-cal-title">${fixed ? fixedDays(fixed, now, days) : monthDays(now, days)}</section>
      <p class="mx-foot">Doar tu vezi Amintirile tale.</p>
      <button type="button" class="m-btn is-ghost" data-act="mem-signout">${ico("logout", 17)}Ieși din cont</button>
    </div>`;
  }
  function month(step) {
    const now = today().slice(0, 7);
    const next = shift(state.month || now, step);
    state.month = next > now ? now : next;
  }

  /* Ziua, oră cu oră: fiecare oră are un moment; pătrățelul arată poza ta de atunci sau rămâne gol. */
  function openDay(date) {
    const items = byDay().get(date) || [];
    const hours = new Map();
    for (const post of items) {
      const { hour } = T.hourOf(post);
      if (!hours.has(hour)) hours.set(hour, []);
      hours.get(hour).push(post);
    }
    const now = T.slot(ctx.serverNow());
    const tiles = Array.from({ length: 24 }, (_, hour) => {
      const list = hours.get(hour);
      const future = date > now.date || (date === now.date && hour > now.hour);
      if (!list) return `<span class="mx-hourtile${future ? " is-future" : ""}"><b>${T.pad(hour)}</b></span>`;
      const post = list[0];
      return `<button type="button" class="mx-hourtile has-photo" data-act="mem-view" data-id="${esc(post.id)}" aria-label="Ora ${T.pad(hour)}: deschide poza">
        <img src="${esc(post.photo)}" alt="" loading="lazy">${post.selfie ? `<img class="is-inset" src="${esc(post.selfie)}" alt="" loading="lazy">` : ""}
        <b>${T.time(post.createdAt)}</b>${list.length > 1 ? `<i>${list.length}</i>` : ""}</button>`;
    }).join("");
    const caught = items.filter(post => post.momentId).length;
    const title = T.day(T.hourStart(date, 12));
    openSheet(`<div class="mx-sheet is-day">
      <button type="button" class="m-handle" data-act="close" aria-label="Închide"></button>
      <div class="m-sheet-head"><div><span class="m-label">Ziua ta, oră cu oră</span><h2 class="m-big" style="margin-top:6px">${esc(title.charAt(0).toUpperCase() + title.slice(1))}</h2></div>
        <button type="button" class="m-close" data-act="close" aria-label="Închide">${ico("close", 18)}</button></div>
      <p class="m-meta">${caught} ${caught === 1 ? "moment prins" : "momente prinse"} din 24${items.length > caught ? ` · ${items.length - caught} în afara momentelor` : ""}</p>
      <div class="mx-hours">${tiles}</div>
    </div>`);
  }

  /* Poza pe tot ecranul; o tragi în jos ca s-o închizi. */
  function openViewer(id) {
    const post = posts().find(item => item.id === id);
    if (!post) return;
    closeSheet();
    closeViewer();
    viewer = document.createElement("div");
    viewer.className = "mx-viewer";
    viewer.setAttribute("role", "dialog");
    viewer.setAttribute("aria-modal", "true");
    viewer.setAttribute("aria-label", "Amintirea ta");
    const when = `${T.day(post.createdAt, { weekday: "long", day: "numeric", month: "long" })} · ${T.time(post.createdAt)}`;
    viewer.innerHTML = `<div class="mx-viewer-top"><button type="button" class="mx-glass" data-act="mem-viewer-close" aria-label="Închide">${ico("down", 24)}</button>
        <span>${esc(when)}</span></div>
      <div class="mx-viewer-photo">${vsDual.html(post, { eager: true, stamp: post.late >= T.LATE_STAMP ? "Târziu" : "" })}</div>
      <p class="mx-viewer-text">${post.caption ? esc(post.caption) : "Fără descriere"}<small>${post.momentId ? "Momentul VibeSync · " + T.lateText(post.late) : "Amintire în afara momentului"}</small></p>`;
    root.append(viewer);
    viewer.querySelector("button").focus({ preventScroll: true });
    const photo = viewer.querySelector(".mx-viewer-photo");
    let startY = null, dy = 0;
    photo.addEventListener("pointerdown", event => { if (!event.target.closest("[data-dp-swap]")) { startY = event.clientY; dy = 0; } });
    photo.addEventListener("pointermove", event => {
      if (startY === null) return;
      dy = Math.max(0, event.clientY - startY);
      photo.style.transform = `translateY(${dy}px) scale(${1 - Math.min(dy, 300) / 1500})`;
      viewer.style.setProperty("--fade", String(1 - Math.min(dy, 300) / 400));
    });
    const end = () => {
      if (startY === null) return;
      startY = null;
      if (dy > 110) return closeViewer(true);
      photo.style.transition = "transform .25s cubic-bezier(.3, 1.3, .5, 1)";
      photo.style.transform = "";
      viewer.style.removeProperty("--fade");
      setTimeout(() => { photo.style.transition = ""; }, 260);
    };
    photo.addEventListener("pointerup", end);
    photo.addEventListener("pointercancel", end);
  }
  function closeViewer(swiped = false) {
    if (!viewer) return;
    const element = viewer;
    viewer = null;
    element.classList.add(swiped ? "is-swiped" : "is-leaving");
    setTimeout(() => element.remove(), 220);
  }
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeViewer(); });

  return { view, month, openDay, openViewer, closeViewer, isOpen: () => Boolean(viewer) };
};
