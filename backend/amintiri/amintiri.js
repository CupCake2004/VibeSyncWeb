"use strict";

/* Pagina Amintiri pe calculator: doar se privește. Are pozele festivalului (memories-feed.js + momente-site.js), pe zile și
   pe ore, și Wrapped (backend/wrapped/). Pozele se fac doar pe telefon (mobile.html), la Momentul VibeSync. */
function renderMemoriesPage() {
  const tabs = `<div class="segment mm-tabs" role="tablist" aria-label="Ce vrei să vezi">
      <button type="button" role="tab" aria-selected="true">${icon("image",15)} Pozele festivalului</button>
      <button type="button" data-pg="wrapped">${icon("play",15)} Wrapped</button></div>`;
  renderFeed(tabs);
}

/* Wrapped, feed-ul comunității și arhiva pe scene. */
document.addEventListener("click", event => {
  const button = event.target.closest("[data-pg]");
  if (!button) return;
  const { pg, id } = button.dataset;
  if (pg==="wrapped") {
    if (typeof vsWrappedFilm==="undefined") return;
    const user = window.vsAuth?.user;
    const posts = typeof feedState!=="undefined" ? feedState.posts : [];
    vsWrappedFilm.start({ festival:pageFestival().id, posts, user,
      onClose: () => button.isConnected && button.focus({ preventScroll:true }) });
  } else if (pg==="archive-stage") {
    pageState.archiveStage = id;
    renderStandalone();
    document.querySelector(`.ar-pin[data-id="${id}"]`)?.focus({ preventScroll:true });
  }
});
