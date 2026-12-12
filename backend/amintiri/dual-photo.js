"use strict";

/* DualPhoto: poza dublă a Momentului VibeSync, ACEEAȘI componentă pe telefon (mobile.html) și pe site (index.html).
   Camera din spate e mare, selfie-ul mic în colțul din stânga sus; o atingere pe cel mic le schimbă între ele.
   Jos-stânga: reacțiile (inițiala cuiva + un emoji). Jos-dreapta: butonul de reacție. Sus-dreapta: ștampila
   „TÂRZIU”. Cu poarta pusă („Postează ca să vezi”), totul e blurat și stă dedesubt până o ridici.
   Postările vechi, fără selfie separat, arată doar poza mare. Stilul: frontend/amintiri/dual-photo.css. */
const vsDual = (() => {
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /* Reacțiile: în Firebase se salvează numele (like, smile…), emoji-ul îl pune aplicația. */
  const FACES = [["like", "👍"], ["smile", "😃"], ["wow", "😲"], ["love", "😍"], ["laugh", "😂"], ["bolt", "⚡"]];
  const emoji = kind => (FACES.find(([id]) => id === kind) || FACES[0])[1];
  const svg = (name, size = 22) => typeof icon === "function" ? icon(name, size) : "";
  /* Avatarul: un cerc colorat cu inițiala (culoarea vine din nume, deci e mereu aceeași). Niciodată o poză: selfie-ul
     de la moment nu devine poză de profil, rămâne doar în poza dublă. */
  function hue(name) {
    let value = 7;
    for (const char of String(name || "")) value = (value * 31 + char.charCodeAt(0)) % 360;
    return value;
  }
  function face(name, extra = "") {
    const letter = esc(String(name || "?").trim().slice(0, 1).toUpperCase() || "?");
    return `<span class="dp-face ${extra}" style="--hue:${hue(name)}" aria-hidden="true"><b>${letter}</b></span>`;
  }
  /* Teancul de reacții: ultimele 5, suprapuse; `fresh` = cine tocmai a reacționat (apare cu un „pop”). */
  function stack(reactions = [], fresh = "") {
    if (!reactions.length) return "";
    const shown = reactions.slice(-5);
    const more = reactions.length - shown.length;
    return `<div class="dp-stack" role="img" aria-label="${reactions.length} ${reactions.length === 1 ? "reacție" : "reacții"}: ${esc(reactions.map(r => r.name + " " + emoji(r.kind)).join(", "))}">
      ${shown.map(r => `<span class="dp-moji${r.uid === fresh ? " is-pop" : ""}">${face(r.name)}<i>${emoji(r.kind)}</i></span>`).join("")}
      ${more > 0 ? `<span class="dp-moji is-more"><span class="dp-face"><b>+${more}</b></span></span>` : ""}</div>`;
  }
  /* Bara de reacții de pe poză (telefonul, ca în designul din Figma): cinci emoji în cercuri punctate și ⚡ în dreapta.
     quick: { mine (reacția ta), fresh (tocmai ai ales-o: „pop”), attrs(kind) (atributele fiecărui buton) }. */
  function quick({ mine = "", fresh = false, attrs }) {
    const button = ([kind, symbol]) => `<button type="button" class="dp-q${kind === "bolt" ? " is-bolt" : ""}${kind === mine ? " is-on" : ""}${kind === mine && fresh ? " is-pop" : ""}"
      ${attrs(kind)} aria-pressed="${kind === mine}" aria-label="Reacționează cu ${symbol}">${symbol}</button>`;
    return `<div class="dp-quick" role="group" aria-label="Reacționează">${FACES.slice(0, 5).map(button).join("")}</div>${button(FACES[5])}`;
  }
  const stamp = (text, extra = "") => `<span class="dp-stamp ${extra}">${esc(text)}</span>`;

  /* post: { photo, selfie, reactions }. opts: gate (HTML peste poza blurată), react (atributele butonului de reacție),
     quick (bara de reacții în locul teancului, vezi quick()), stamp ("TÂRZIU"), fresh (uid), swapped, cls, alt, eager. */
  function html(post, opts = {}) {
    const selfie = post.selfie || "";
    const loading = opts.eager ? "eager" : "lazy";
    const classes = ["dp", selfie && "has-selfie", opts.swapped && "is-swapped", opts.gate && "is-gated", opts.cls].filter(Boolean).join(" ");
    return `<div class="${classes}" data-dp>
      <span class="dp-layer is-back"><img src="${esc(post.photo)}" alt="${esc(opts.alt || "")}" loading="${loading}" decoding="async" draggable="false"></span>
      ${selfie ? `<span class="dp-layer is-front"><img src="${esc(selfie)}" alt="" loading="${loading}" decoding="async" draggable="false"></span>
      <button type="button" class="dp-swap" data-dp-swap aria-label="Schimbă între ele poza din spate și selfie-ul"></button>` : ""}
      ${opts.stamp ? stamp(opts.stamp, opts.slam ? "is-slam" : "") : ""}
      <div class="dp-foot">${opts.quick ? quick(opts.quick) : stack(post.reactions, opts.fresh)}${opts.react && !opts.quick ? `<button type="button" class="dp-react" ${opts.react} aria-label="Reacționează">${svg("smile")}</button>` : ""}</div>
      ${opts.gate ? `<div class="dp-gate">${opts.gate}</div>` : ""}
    </div>`;
  }

  /* Alegerea reacției: șase cercuri cu inițiala ta, fiecare cu emoji-ul lui. attrs(kind) dă atributele fiecărui buton. */
  function picker(myName, current, attrs) {
    return FACES.map(([kind, symbol]) => `<button type="button" class="dp-pick${kind === current ? " is-on" : ""}" ${attrs(kind)} aria-pressed="${kind === current}" aria-label="Reacționează cu ${symbol}">
      ${face(myName, "is-56")}<i aria-hidden="true">${symbol}</i></button>`).join("");
  }

  /* Ridică poarta în loc, fără să redeseneze: blurul scade de la 24 la 0 și mesajul dispare (0,3 s, din CSS). */
  function lift(element) {
    element?.classList.remove("is-gated");
    element?.querySelector?.(".dp.is-gated")?.classList.remove("is-gated");
  }

  /* O atingere pe poza mică le schimbă între ele (pe orice pagină). Faza de captură: evenimentul nu mai ajunge mai departe,
     ca atingerea să nu deschidă și poza mare sau comentariile. */
  if (typeof document !== "undefined") {
    document.addEventListener("click", event => {
      const hit = event.target.closest?.("[data-dp-swap]");
      if (!hit) return;
      event.stopPropagation();
      event.preventDefault();
      hit.closest("[data-dp]")?.classList.toggle("is-swapped");
      try { navigator.userActivation?.hasBeenActive && navigator.vibrate?.(8); } catch { /* fără vibrație */ }
    }, true);
  }

  return { FACES, emoji, face, stack, stamp, html, picker, lift, esc };
})();
