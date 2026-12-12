"use strict";

/* VibeSync, motion layer (vibe-plus.css):
   - cards light up under the pointer (.vp-glow, --mx/--my);
   - the main buttons lean slightly towards the pointer;
   - the surprise-concert countdown ticks down every minute.
   Everything stops with prefers-reduced-motion. */
(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const glowing = ".pulse-card, .access-card, .feature-panel, .story-board, .pg-live-card, .tk-tier, .stage-column, .compare-card, .chg-card, .up-card, .mm-card, .pg-detail, .secondary-section";
  const magnetic = ".primary-button, .entry-button, .chg-btn, .up-more, .interlude-button, .my-ticket-chip";

  let frame = 0, last = null;
  document.addEventListener("pointermove", event => {
    last = event;
    if (frame || reduced.matches) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const target = last.target;
      if (!(target instanceof Element)) return;
      const card = target.closest(glowing);
      if (card) {
        card.classList.add("vp-glow");
        const box = card.getBoundingClientRect();
        card.style.setProperty("--mx", (last.clientX-box.left)+"px");
        card.style.setProperty("--my", (last.clientY-box.top)+"px");
      }
      const pull = target.closest(magnetic);
      document.querySelectorAll(".vp-pulled").forEach(other => {
        if (other===pull) return;
        other.classList.remove("vp-pulled");
        other.style.translate = "";
      });
      if (pull) {
        const box = pull.getBoundingClientRect();
        const dx = (last.clientX-(box.left+box.width/2))/box.width;
        const dy = (last.clientY-(box.top+box.height/2))/box.height;
        pull.classList.add("vp-pulled");
        pull.style.translate = (dx*6).toFixed(1)+"px "+(dy*5).toFixed(1)+"px";
      }
    });
  }, { passive:true });

  document.addEventListener("pointerleave", () => {
    document.querySelectorAll(".vp-pulled").forEach(item => { item.classList.remove("vp-pulled"); item.style.translate = ""; });
  });

  /* The surprise concert: minutes left, counted down live while the page is open. */
  setInterval(() => {
    for (const node of document.querySelectorAll("[data-countdown]")) {
      const left = Math.max(0, Number(node.dataset.countdown)-1);
      node.dataset.countdown = left;
      node.textContent = left;
    }
  }, 60000);
})();
