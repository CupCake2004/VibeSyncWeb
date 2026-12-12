"use strict";

/* Entrances for everything below the model (and the other pages), like the scroll reels: every block arrives its own way —
   from the left, the right, above, below, from all directions at once, word by word, letter by letter, through an opening
   circle or a wipe, bars that grow, numbers that count up. It plays every time: a block that leaves the screen (scrolling
   up or down) goes away with a short exit, and arrives again when it comes back. Blocks are found by selector, so the
   parts the app re-renders keep working; a block re-rendered while it is on screen just stays there. */
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("rv-ready");

  /* [selector, entrance, one after another] — the first rule that matches an element wins. */
  const rules = [
    /* Headings: word by word out of a mask; the big interlude line letter by letter, falling from above. */
    ["#festival-interlude h2", "letters"],
    [".pulse-heading h2, .section-head h2, .guide-program > h2, .ticket-options > h2", "words"],
    [".pulse-heading .entry-kicker, .guide-label", "left"],
    [".pulse-heading > p", "blur"],
    /* Planul serii: the rows alternate sides, and what is inside the boards builds itself. */
    [".story-row:not(.story-row-reversed) > .story-copy", "left"],
    [".story-row:not(.story-row-reversed) > .story-board", "right"],
    [".story-row-reversed > .story-copy", "right"],
    [".story-row-reversed > .story-board", "left"],
    [".timeline-track > .timeline-set", "grow", true],
    [".crowd-columns > .crowd-column", "rise-up", true],
    [".update-main, .update-result", "down", true],
    [".interlude-button", "pop"],
    /* Ce urmează: the next sets slide in one after another, the change card opens like a lens. */
    [".up-list > .up-card", "left", true],
    [".up-more", "wipe"],
    [".up-side > .chg-card", "iris"],
    [".chg-grid > .chg-card", "assemble", true],
    [".il-strip", "up"],
    [".guide-duo > .feature-panel", "assemble", true],
    [".sp-seat-row > i", "pop", true],
    [".links-inner > .story-board", "down"],
    /* Pulsul festivalului: the cards fly in from every side at once and click together. */
    [".pulse-grid > .pulse-card", "assemble", true],
    [".pulse-bars > .pulse-bar", "right", true],
    [".pulse-walk li", "left", true],
    /* O seară în cifre: cards flip up one after another, the numbers count. */
    [".number-grid > .number-card", "flip", true],
    [".metric-histogram > button", "rise-up", true],
    /* Alege-ți locul: the calculator opens like a lens, the offers rise from below one after another. */
    [".access-quote", "iris"],
    [".access-grid > .access-card", "rise", true],
    /* Footer: the festival's description from the left, the columns of links rise one after another, the legal row last. */
    [".ft-hero-actions", "right"],
    [".ft-contact", "up"],
    [".ft-columns > div", "rise", true],
    /* The legal rows at the very bottom stay still: moving them would make the page longer at its end. */
    /* Program: the surprise concert and the changes. */
    [".pg-notices > *", "rise", true],
    /* Program (program/program.js): now-on-stage cards from every side, the timeline rows sliding in one after another,
       the picked set from the right, your route step by step. */
    [".pg-head h2", "words"],
    [".pg-head p", "blur"],
    [".pg-live > .pg-live-card", "up", true],   /* simple: they sit in a row that scrolls sideways */
    [".pg-rows > .pg-row", "left", true],
    /* .pg-detail is not animated: it sticks while the page scrolls, and an exit animation pushed it down out of view. */
    [".pg-steps > li", "cascade", true],
    /* Biletul meu: the ticket grows out of nothing, the day step by step, the gate opens like a lens, the tiers flip up. */
    [".tk-card-wrap", "pop"],
    [".tk-steps > li", "left", true],
    [".tk-gate", "iris"],
    [".tk-tiers > .tk-tier", "flip", true],
    /* Harta amintirilor: the model zooms in, the photos pop onto it one by one, the card from the right, the strip rises. */
    [".mm-map", "zoom"],
    [".mm-map > .mm-pin", "pop", true],
    [".mm-card", "right"],
    [".mm-strip > li", "rise", true],
    /* Artiști: the filters drop in, the artists fly in from every side. */
    [".inf-chips > *", "down", true],
    [".inf-artists > .inf-artist", "assemble", true],
    [".inf-now-grid > .inf-now-card", "zoom", true],
    [".inf-now-head > p", "left"],
    /* Bilete: the offers flip up one after another. */
    [".shop-bar", "down"],
    [".shop-grid > .shop-card", "flip", true],
    [".shop-compare", "rise"],
    [".shop-compare-row:not(.is-head)", "left", true],
    [".inf-strip > div", "cascade", true],
    /* Ghid: tabs drop in, the access map zooms in, the parkings slide from the right, cards rise, buses arrive from the sides. */
    /* .inf-tabs: no reveal. The row sticks to the top while you scroll, and the reveal (which reads the place in the page,
       not the sticky one) hid the buttons and brought them back one by one, seconds later. */
    [".inf-access-map", "zoom"],
    [".inf-side > .inf-lot", "right", true],
    [".inf-h2", "words"],
    [".inf-cards > .inf-card", "rise", true],
    [".inf-buses > .inf-bus", "assemble", true],
    [".inf-hero", "iris"],
    [".inf-exp-card", "pop", true],
    [".inf-steps > li", "pop", true],
    [".inf-list li", "cascade", true],
    [".inf-topics > .inf-topic", "down", true],
    [".inf-faq-group", "rise", true],
    [".inf-ask", "zoom"],
    /* Contul meu: the menu from the left, the profile banner drops, the rest cascades. */
    /* .acc-nav: no reveal either, it sticks to the top too (see .inf-tabs above). */
    [".acc-hero", "iris"],
    [".acc-stats > *", "flip", true],
    [".acc-profile", "down"],
    [".acc-form > *", "cascade", true],
    [".acc-ticket, .acc-order", "rise", true],
    /* Organizer. */
    [".org-hero", "iris"],
    [".org-istat", "down", true],
    [".org-kpi", "flip", true],
    [".org-panel", "rise", true],
    [".org-sum", "right", true],
    [".org-message", "left", true],
    /* Other pages: organizer and the old lists. */
    [".filters > .filter", "down", true],
    [".schedule-list > *, .guide-shows > *", "cascade", true],
    [".schedule-invite", "wipe"],
    [".festival-guide > .feature-panel", "assemble", true],
    [".ticket", "zoom"],
    [".ticket-options", "right"],
    [".zone-list > *", "cascade", true],
    [".memory-timeline > *", "assemble", true],
    [".organizer-schedule > .stage-column, .show-grid > .stage-column", "flip", true],
  ];
  /* Where "from every side" comes from, card after card: x, y (px) and a little turn (deg). */
  const sides = [[-140, 20, -7], [0, -120, 5], [140, 10, 7], [-60, 120, -4], [90, 110, 6], [-120, -80, 4], [120, -90, -5], [0, 140, -3]];
  /* Numbers that count up when their block arrives. */
  const counters = ".number-card > strong, .pulse-ring strong, .pulse-stat, .pulse-bar strong, .crowd-object > span, .sp-count strong";

  const handled = new WeakSet();
  const items = [];               // every animated block, in or out
  const shown = new Map();        // block key → was it on screen (so a re-rendered block does not replay while you look at it)
  const scopeOf = el => el.closest("section[id], footer[id], #standalone-content, #secondary-content") || document.body;

  function scan() {
    queued = 0;
    rules.forEach(([selector, effect, stagger], r) => {
      for (const el of document.querySelectorAll(selector)) {
        if (handled.has(el) || el.closest("#journey")) continue;
        handled.add(el);
        const scope = scopeOf(el);
        scope.classList.add("rv-scope");
        el.rvKey = r+":"+(scope.id || "body")+":"+[...scope.querySelectorAll(selector)].indexOf(el);
        const index = stagger ? [...el.parentElement.children].filter(child => child.matches(selector)).indexOf(el) : 0;
        prepare(el, effect, Math.max(0, index));
        if (shown.get(el.rvKey)) {     // re-rendered while on screen: just be there
          el.classList.add("rv-in", "rv-instant");
          requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("rv-instant")));
        }
        items.push(el);
      }
    });
    measured = 0;
  }

  /* Where each block sits on the page, ignoring its own animation (offsetTop does not see transforms), so a block that
     slides out of its place can never flicker in and out at the edge of the screen. */
  const position = new WeakMap();
  let measured = 0;
  function measure() {
    measured = performance.now();
    for (const el of items) {
      if (!el.offsetParent && getComputedStyle(el).position!=="fixed") { position.set(el, null); continue; }
      let top = 0;
      for (let node = el; node; node = node.offsetParent) top += node.offsetTop;
      position.set(el, { top, bottom: top+el.offsetHeight });
    }
  }
  /* On every scroll: blocks that come onto the screen arrive, blocks that leave it (above or below) go away, so going back
     up or down plays the entrances again. A little overlap between the two lines keeps them from flickering. */
  function update() {
    if (!measured || performance.now()-measured>600) measure();
    const height = innerHeight, y = scrollY;
    for (let i = items.length-1; i>=0; i--) {
      const el = items[i];
      if (!el.isConnected) { items.splice(i, 1); continue; }
      const box = position.get(el);
      if (!box) continue;
      const top = box.top-y, bottom = box.bottom-y;
      const isIn = el.classList.contains("rv-in");
      if (!isIn && top<height*.9 && bottom>height*.1) show(el);
      else if (isIn && (top>height*.97 || bottom<height*.03)) hide(el);
    }
  }

  function prepare(el, effect, index) {
    if (effect==="words" || effect==="letters") split(el, effect);
    el.style.setProperty("--rv-i", Math.min(index, 12));
    if (effect==="assemble") {
      const [x, y, turn] = sides[index % sides.length];
      el.style.setProperty("--rv-x", x+"px");
      el.style.setProperty("--rv-y", y+"px");
      el.style.setProperty("--rv-r", turn+"deg");
    }
    el.dataset.rv = effect;
  }

  function show(el) {
    shown.set(el.rvKey, true);
    el.classList.remove("rv-out");
    el.classList.add("rv-in");
    for (const number of [...(el.matches(counters) ? [el] : []), ...el.querySelectorAll(counters)]) count(number);
  }
  function hide(el) {
    shown.set(el.rvKey, false);
    el.classList.remove("rv-in");
    el.classList.add("rv-out");
  }

  /* Wrap every word (or letter) in a span, keeping <em>, <br> and the rest; screen readers get the plain text. */
  function split(el, effect) {
    if (el.dataset.rvSplit) return;
    el.dataset.rvSplit = "1";
    const plain = el.cloneNode(true);
    plain.querySelectorAll("br").forEach(br => br.replaceWith(" "));
    el.setAttribute("aria-label", plain.textContent.replace(/\s+/g, " ").trim());
    let n = 0;
    const walk = node => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType===1) { if (child.tagName!=="BR" && child.tagName!=="SVG" && child.tagName!=="svg") walk(child); continue; }
        if (child.nodeType!==3 || !child.nodeValue.trim()) continue;
        const frag = document.createDocumentFragment();
        for (const part of child.nodeValue.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(" "); continue; }
          const word = document.createElement("span");
          word.className = "rv-w";
          word.setAttribute("aria-hidden", "true");
          if (effect==="words") {
            const inner = document.createElement("span");
            inner.textContent = part;
            inner.style.setProperty("--n", n++);
            word.append(inner);
          } else {
            for (const letter of part) {
              const c = document.createElement("span");
              c.className = "rv-c";
              c.textContent = letter;
              c.style.setProperty("--n", n++);
              word.append(c);
            }
          }
          frag.append(word);
        }
        child.replaceWith(frag);
      }
    };
    walk(el);
  }

  /* 0 → the number on the card, keeping what follows it (%, "din 6 scene"…). */
  function count(el) {
    const text = [...el.childNodes].find(node => node.nodeType===3 && /\d/.test(node.nodeValue));
    if (!text || text.rvCounting) return;
    const match = text.nodeValue.match(/^(\D*)(\d+)(.*)$/s);
    if (!match) return;
    const [, before, digits, after] = match, end = Number(digits), begin = performance.now();
    text.rvCounting = true;
    const tick = now => {
      const k = Math.min(1, (now-begin)/1100);
      text.nodeValue = before+Math.round(end*(1-Math.pow(1-k, 3)))+after;
      if (k<1) requestAnimationFrame(tick); else text.rvCounting = false;
    };
    requestAnimationFrame(tick);
  }

  /* Scroll-linked motion: the two lines of the interlude slide against each other while it crosses the screen,
     and the boards of "Planul serii" drift a little slower than the text next to them. */
  let ticking = 0;
  function drift() {
    ticking = 0;
    const height = innerHeight;
    const interlude = document.getElementById("festival-interlude");
    if (interlude && !interlude.hidden) {
      const box = interlude.getBoundingClientRect();
      if (box.bottom>0 && box.top<height) interlude.style.setProperty("--rv-p", ((height-box.top)/(height+box.height)).toFixed(4));
    }
    for (const board of document.querySelectorAll(".story-row > .story-board")) {
      const box = position.get(board);   // its place on the page, not where the drift has moved it
      if (!box) continue;
      const top = box.top-scrollY, bottom = box.bottom-scrollY;
      if (bottom<0 || top>height) continue;
      board.style.setProperty("--rv-drift", (((top+bottom)/2-height/2)*-.06).toFixed(1)+"px");
    }
  }
  const frame = () => { ticking = 0; update(); drift(); };
  addEventListener("scroll", () => { if (!ticking) ticking = requestAnimationFrame(frame); }, { passive:true });
  addEventListener("resize", () => { measured = 0; if (!ticking) ticking = requestAnimationFrame(frame); });

  /* The app re-renders sections as the demo changes: look for new blocks after every change. */
  let queued = 0;
  new MutationObserver(() => { if (!queued) queued = requestAnimationFrame(() => { scan(); frame(); }); })
    .observe(document.querySelector("main") || document.body, { childList:true, subtree:true });
  scan();
  frame();
  addEventListener("load", () => { measured = 0; frame(); });
})();
