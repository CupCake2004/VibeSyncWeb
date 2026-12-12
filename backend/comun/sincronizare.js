"use strict";

/* Datele live: cere concertul-surpriză și Pulsul festivalului de la backend (api.js) și redesenează doar ce s-a schimbat. */

let liveTimer = 0;

async function refreshLive() {
  if (typeof vsApi!=="function") return;
  const before = JSON.stringify([live.surprise,live.pulse]);
  try {
    const [surprise,pulse] = await Promise.all([
      vsApi("/api/surprise").then(response=>response.ok ? response.json() : Promise.reject(response.status)),
      vsApi("/api/pulse",{body:{updates:state.updates,demand:state.demand}}).then(response=>response.ok ? response.json() : null),
    ]);
    live.surprise = surprise.surprise;
    live.pulse = pulse;
    live.offline = false;
  } catch {
    live.offline = true;
    live.pulse = null;
  }
  const first = !live.loaded;
  live.loaded = true;
  announceSurprise(first);
  if (!first && before===JSON.stringify([live.surprise,live.pulse])) return;
  if (state.page==="program" || (state.role==="organizer" && state.page==="dashboard")) renderStandalone();
  else if (state.entry) { renderFestivalStory(conditions(),allShows()); renderFestivalPulse(conditions(),allShows()); renderSecondary(); }
  else if (state.page==="map") { renderSecondary(); if (state.forecast || state.crowd) renderMap(); }
}
