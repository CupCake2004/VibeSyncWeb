"use strict";

/* Limba aplicației: română (implicit) sau engleză.
   Textele rămân scrise în română în cod. În engleză, vsLang le traduce direct în pagină:
   - un MutationObserver urmărește textul și atributele citite de om sau de cititorul de ecran (placeholder, aria-label,
     title, alt) din tot documentul și le înlocuiește cu traducerea din dicționar (backend/limba/en.js), înainte să se
     deseneze pagina;
   - dicționarul are fraze întregi („Gașca mea” → „My squad”) și tipare cu goluri („Pleci la {t}” → „Leave at {t}”); ce
     intră în goluri se traduce și el (un loc, o zi). {n} prinde un număr, {t} o oră (20:05), orice alt nume prinde text;
   - o frază negăsită se împarte pe „ · ”, pe propoziții și pe „: ”, ca bucățile să se caute separat; emoji-urile din față
     și punctuația de la sfârșit se păstrează;
   - alert/confirm/prompt și notificările locale (Notification) trec prin aceeași traducere.
   Ce nu se traduce: ce e în [translate="no"] / .notranslate, câmpurile de scris (textarea, contenteditable), textele scrise
   de oameni care nu sunt în dicționar (comentarii, nume) și notificările push trimise de server.
   Alegerea se ține în localStorage „vibesync-lang” și se schimbă din butoanele vsLang.switcher() (pe telefon în
   Mai multe și pe ecranul de login, pe site în header); schimbarea reîncarcă pagina. Stilul: frontend/limba/limba.css.
   În consolă, vsLang.missing() arată frazele găsite în pagină care nu au încă traducere. */
const vsLang = (() => {
  const KEY = "vibesync-lang";
  const lang = (() => { try { return localStorage.getItem(KEY) === "en" ? "en" : "ro"; } catch { return "ro"; } })();
  const on = lang === "en";
  const words = new Map();
  const headings = new Map();
  const patterns = [];
  const cache = new Map();
  const produced = new Set();
  const missing = new Set();
  const ATTRS = ["placeholder", "aria-label", "title", "alt"];
  const LETTER = /[A-Za-zĂÂÎȘȚăâîșț]/;
  const BLOCK = '[translate="no"],.notranslate,textarea,script,style,[contenteditable=""],[contenteditable="true"]';
  const norm = text => String(text ?? "").replace(/\s+/g, " ").trim();
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  /* Zilele și lunile din datele scrise de browser („joi, 9 iulie”). */
  const DATE = { luni: "Monday", marți: "Tuesday", miercuri: "Wednesday", joi: "Thursday", vineri: "Friday", sâmbătă: "Saturday",
    duminică: "Sunday", ianuarie: "January", februarie: "February", martie: "March", aprilie: "April", mai: "May", iunie: "June",
    iulie: "July", august: "August", septembrie: "September", octombrie: "October", noiembrie: "November", decembrie: "December",
    ian: "Jan", feb: "Feb", mar: "Mar", apr: "Apr", iun: "Jun", iul: "Jul", aug: "Aug", sept: "Sep", oct: "Oct", nov: "Nov", dec: "Dec" };
  delete DATE.mai; /* „Mai” singur e aproape mereu „Mai multe / Mai târziu”, nu luna mai */

  function add(dict) {
    for (const [ro, en] of Object.entries(dict)) words.set(norm(ro), en);
    cache.clear();
    refresh();
  }
  /* Titlurile cu un cuvânt evidențiat („Harta <em>festivalului</em>”): în engleză se schimbă ordinea, deci se traduc
     întregi, cu tot cu marcaj. Cheia e textul titlului, valoarea e HTML-ul nou. Doar h1–h3. */
  function addHeadings(dict) {
    for (const [ro, en] of Object.entries(dict)) {
      headings.set(norm(ro), en);
      /* același titlu ca text simplu (pentru aria-label și pentru titlurile scrise fără marcaj) */
      const plain = norm(en.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, ""));
      if (!words.has(norm(ro))) words.set(norm(ro), plain);
    }
    cache.clear();
    refresh();
  }
  /* Textul unui titlu, cu <br> citit ca spațiu („Festivalul tău,<br>sincronizat.” → „Festivalul tău, sincronizat.”). */
  function plainText(el) {
    let out = "";
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) out += node.nodeType === 3 ? node.nodeValue : node.tagName === "BR" ? " " : "";
    return norm(out);
  }
  const NUMBER = /^n\d*$/, TIME = /^t\d*$/;
  /* „Pleci la {t}”: {n…} = număr, {t…} = oră, restul = orice text (tradus și el). */
  function addPatterns(dict) {
    for (let [ro, en] of Object.entries(dict)) {
      /* Punctul de la sfârșit nu face parte din tipar: lookup() îl scoate înainte și îl pune la loc după. */
      ro = norm(ro).replace(/[.!?…:]+$/, "");
      en = en.replace(/[.!?…:]+$/, "");
      const names = [];
      const source = norm(ro).split(/(\{\w+\})/).map(part => {
        const name = /^\{(\w+)\}$/.exec(part)?.[1];
        if (!name) return escape(part);
        names.push(name);
        return NUMBER.test(name) ? "([−+-]?\\d+(?:[.,]\\d+)?)" : TIME.test(name) ? "(\\d{1,2}:\\d{2})" : "(.+?)";
      }).join("");
      patterns.push({ re: new RegExp("^" + source + "$"), names, to: en, weight: norm(ro).replace(/\{\w+\}/g, "").length });
    }
    patterns.sort((a, b) => b.weight - a.weight); /* întâi tiparele cu mai mult text fix: sunt mai precise */
    cache.clear();
    refresh();
  }

  function lookup(s) {
    if (words.has(s)) return words.get(s);
    /* „Gata.” se caută și ca „Gata”, cu punctul pus la loc (și invers). Întâi fără punct, ca tiparele să nu-l înghită. */
    const end = /^(.+?)([.!?…:]+)$/.exec(s);
    if (end) {
      const core = lookup(end[1]);
      if (core !== null) return /[.!?…:]$/.test(core) ? core : core + end[2];
    } else {
      for (const mark of [".", "!", ":"]) if (words.has(s + mark)) return words.get(s + mark).replace(/[.!:]$/, "");
    }
    for (const { re, names, to } of patterns) {
      const match = re.exec(s);
      if (!match) continue;
      return to.replace(/\{(\w+)\}/g, (all, name) => {
        const value = match[names.indexOf(name) + 1];
        return value === undefined ? all : NUMBER.test(name) || TIME.test(name) ? value : tr(value);
      });
    }
    return null;
  }
  /* Bucăți: fiecare se traduce singură; dacă nu s-a schimbat nimic, fraza rămâne cum era. */
  function join(parts, glue) {
    const out = parts.map(part => tr(part));
    return out.some((part, i) => part !== norm(parts[i])) ? out.join(glue) : null;
  }
  /* Nume care se termină în punct sau „!”: nu sunt sfârșit de propoziție („Beach, Please! Stage”). */
  const KEEP = ["Beach, Please!", "B.U.G. Mafia", "B.E.N.Z."];
  const keep = s => KEEP.reduce((out, name, i) => out.split(name).join(`\u0001${i}\u0001`), s);
  const back = s => s.replace(/\u0001(\d+)\u0001/g, (all, i) => KEEP[i]);
  function pieces(s) {
    const quoted = /^„(.+?)([.!?…]?)”([.!?…]?)$/.exec(s);
    if (quoted) { const inner = tr(quoted[1] + quoted[2]); return inner !== norm(quoted[1] + quoted[2]) ? `"${inner}"${quoted[3]}` : null; }
    if (/^[^:]{2,40}: \S/.test(s) && !s.includes(" · ")) { const at = s.indexOf(": "); return join([s.slice(0, at), s.slice(at + 2)], ": "); }
    const edge = /^([^A-Za-zĂÂÎȘȚăâîșț0-9„"(+−-]*)(.*?)([\s.:!?…,;)"”]*)$/.exec(s);
    if (edge && (edge[1] || edge[3]) && edge[2] && edge[2].length < s.length) {
      const core = tr(edge[2]);
      if (core !== edge[2]) return edge[1] + core + edge[3];
    }
    if (s.includes(" · ")) return join(s.split(" · "), " · ");
    const sentences = keep(s).split(/(?<=[.!?…])\s+(?=[„"A-ZĂÂÎȘȚ0-9⚡⚠])/).map(back);
    if (sentences.length > 1) return join(sentences, " ");
    if (s.includes(" → ")) return join(s.split(" → "), " → ");
    const paren = /^(.+?) \(([^()]+)\)$/.exec(s);
    if (paren) { const out = join([paren[1], paren[2]], "\u0000"); return out && out.replace("\u0000", " (") + ")"; }
    const date = s.split(/([\s,.]+)/);
    if (date.some(part => DATE[part.toLowerCase()]) && date.every(part => !LETTER.test(part) || DATE[part.toLowerCase()])) {
      return date.map(part => DATE[part.toLowerCase()] || part).join("");
    }
    return null;
  }
  function tr(text) {
    const s = norm(text);
    if (!on || !s || !LETTER.test(s) || produced.has(s)) return s;
    if (cache.has(s)) return cache.get(s);
    cache.set(s, s); /* oprește bucla dacă o bucată se întoarce la aceeași frază */
    let out = lookup(s) ?? pieces(s);
    if (out === null) { missing.add(s); out = s; }
    cache.set(s, out);
    if (out !== s) produced.add(out);
    return out;
  }

  /* ---------- pagina ---------- */
  const mine = new WeakMap();
  function text(node) {
    const value = node.nodeValue;
    if (!value || mine.get(node) === value || !LETTER.test(value)) return;
    if (node.parentElement?.closest(BLOCK)) return;
    const s = value.trim();
    const out = tr(s);
    if (out === norm(s)) return;
    const next = value.slice(0, value.indexOf(s)) + out + value.slice(value.indexOf(s) + s.length);
    mine.set(node, next);
    node.nodeValue = next;
  }
  function attrs(el, only) {
    for (const name of only ? [only] : ATTRS) {
      const value = el.getAttribute?.(name);
      if (!value || !LETTER.test(value)) continue;
      const out = tr(value);
      if (out !== norm(value)) el.setAttribute(name, out);
    }
  }
  const HEADING = /^H[1-3]$/;
  /* Titlurile cardurilor de pe telefon (<b>Gașca <span>mea</span></b>) se traduc întregi, ca un titlu: altfel fiecare
     bucată s-ar traduce singură („Squad mea”). */
  const TITLE = ".m-tile > b, .k-item b, .m-title";
  function heading(el) {
    if (!(HEADING.test(el.tagName) || el.matches?.(TITLE)) || !headings.size) return false;
    const html = headings.get(plainText(el));
    if (html === undefined) return false;
    el.innerHTML = html;
    el.querySelectorAll("*").forEach(child => attrs(child));
    for (const node of el.childNodes) if (node.nodeType === 3 && norm(node.nodeValue)) produced.add(norm(node.nodeValue));
    el.querySelectorAll("*").forEach(child => { const value = norm(child.textContent); if (value) produced.add(value); });
    produced.add(norm(el.textContent));
    return true;
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) return root.parentElement && heading(root.parentElement) ? undefined : text(root);
    if (root.nodeType !== 1 || root.closest(BLOCK)) return;
    attrs(root);
    if (heading(root)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.nodeType === 1 && (node.matches(BLOCK) || heading(node)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) node.nodeType === 3 ? text(node) : attrs(node);
  }
  /* Pagina redesenată pe loc (schimba-pe-loc.js) schimbă doar textele dintr-un titlu. Titlul se traduce tot întreg, altfel
     „Gașca <em>mea</em>” ar ajunge „Squad mea”. */
  function changed(node) {
    const title = node.parentElement?.closest("h1,h2,h3," + TITLE);
    if (!title || title.closest(BLOCK) || !heading(title)) text(node);
  }
  let queued = false;
  function refresh() {
    if (!on || queued || typeof document === "undefined") return;
    queued = true;
    queueMicrotask(() => { queued = false; walk(document.documentElement); });
  }

  if (on && typeof document !== "undefined") {
    document.documentElement.lang = "en";
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "childList") record.addedNodes.forEach(walk);
        else if (record.type === "characterData") changed(record.target);
        else attrs(record.target, record.attributeName);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    document.addEventListener("DOMContentLoaded", refresh);

    for (const name of ["alert", "confirm", "prompt"]) {
      const native = window[name];
      if (typeof native === "function") window[name] = (message, ...rest) => native.call(window, tr(message), ...rest);
    }
    if (typeof window.Notification === "function") {
      const Native = window.Notification;
      const Translated = function Notification(title, options = {}) {
        return new Native(tr(title), { ...options, ...(options.body ? { body: tr(options.body) } : {}) });
      };
      Object.defineProperty(Translated, "permission", { get: () => Native.permission });
      Translated.requestPermission = (...args) => Native.requestPermission(...args);
      Translated.prototype = Native.prototype;
      window.Notification = Translated;
    }
  }

  /* Butoanele RO / EN. Apăsarea salvează alegerea și reîncarcă pagina. */
  function switcher(extra = "") {
    return `<div class="vs-lang ${extra}" role="group" aria-label="Limba · Language" translate="no">${[["ro", "RO", "Română"], ["en", "EN", "English"]]
      .map(([id, short, name]) => `<button type="button" data-lang="${id}" aria-pressed="${id === lang}" title="${name}">${short}</button>`).join("")}</div>`;
  }
  function set(next) {
    if (next === lang) return;
    try { localStorage.setItem(KEY, next === "en" ? "en" : "ro"); } catch {}
    location.reload();
  }
  if (typeof document !== "undefined") {
    /* Pe site, butoanele stau în header (#lang-control din index.html). */
    const mount = () => { const slot = document.getElementById("lang-control"); if (slot && !slot.firstChild) slot.innerHTML = switcher(); };
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", mount) : mount();
    document.addEventListener("click", event => {
      const button = event.target.closest?.("[data-lang]");
      if (!button) return;
      event.preventDefault();
      set(button.dataset.lang);
    });
  }

  return {
    lang, on, add, patterns: addPatterns, headings: addHeadings, switcher, set,
    t: text => on ? tr(text) : text,
    pick: (ro, en) => on ? en : ro,
    locale: on ? "en-GB" : "ro-RO",
    missing: () => [...missing].sort(),
  };
})();

/* și ca window.vsLang, pentru codul care verifică `window.vsLang?.on` */
if (typeof window !== "undefined") window.vsLang = vsLang;
if (typeof module !== "undefined") module.exports = vsLang;
