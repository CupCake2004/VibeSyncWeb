"use strict";

/* Harta vie → „De unde vin datele”: care zone au acum măsurători reale (camere cu numărare AI, staff pe teren, senzori
   la porți, organizator) și cum se folosește harta la festival. Cifrele: /api/occupancy (ocupare-api.js, Firestore). */
(() => {
  const box = document.getElementById("hv-data");
  if (!box || typeof vsApi === "undefined") return;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const NAMES = { camera:"📹 cameră AI", staff:"🦺 staff", sensor:"🎟️ senzor", organizer:"✋ organizator" };
  let zones = {}, open = false;
  async function load() {
    try { const response = await vsApi("/api/occupancy"); if (response.ok) zones = await response.json(); } catch {}
    draw();
  }
  function draw() {
    const real = Object.entries(zones).filter(([, zone]) => zone.source !== "estimare");
    const name = id => festivalModel.zones[id]?.name || id;
    box.innerHTML = `<details ${open ? "open" : ""}><summary>De unde vin datele · ${real.length ? `${real.length} zone live` : "acum doar estimare"}</summary>
      ${real.length ? `<ul class="hv-data-list">${real.map(([id, zone]) => `<li><b>${esc(name(id))}</b> ${zone.crowd}% · ${NAMES[zone.source] || esc(zone.source)}</li>`).join("")}</ul>`
        : "<p>Nicio zonă nu are acum o măsurătoare din ultimele 20 de minute.</p>"}
      <p><b>Cum se obțin:</b> camerele de deasupra zonelor numără oamenii cu recunoaștere AI (pagina Organizator → Aglomerație), voluntarii spun din pagina Staff cât e de plin unde sunt, iar porțile și brățările trimit câți au intrat (senzori). Telefoanele participanților adaugă, dacă vor, mișcarea și sunetul.</p>
      <p><b>Cum se folosește la festival:</b> harta stă pe un ecran mare în dispecerat. Când o zonă se înroșește, organizatorul trimite staff acolo, deschide o intrare în plus sau trimite o alertă din pagina Organizator → Alerte. Participanții văd pe telefon unde e mai liber.</p>
    </details>`;
    box.querySelector("details").addEventListener("toggle", event => { open = event.target.open; });
  }
  load();
  setInterval(load, 20000);
  addEventListener("vs-live", event => { if (event.detail?.name === "occupancy") load(); });
})();
