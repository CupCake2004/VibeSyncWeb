"use strict";

/* Pulsul festivalului: ocuparea zonelor, cea mai ocupată scenă, scene active, concerte și ocupare medie.
   Cifrele vin din backend (ocupare-api.js, /api/pulse); până răspunde, se calculează local. */

/* Pulsul festivalului: ocuparea zonelor, cea mai ocupată scenă, scenele active, concertele serii și ocuparea medie.
   Cifrele vin din api.js (/api/pulse: programul serii + ocuparea live din Firestore); până răspunde, se calculează local
   din aceleași date, ca pagina să nu aștepte. */
function localPulse(venue,shows) {
  const concerts = shows.filter(show=>!show.cancelled);
  const liveStages = [...new Set(concerts.filter(show=>show.status==="live").map(show=>show.stage))];
  const values = Object.values(venue).map(zone=>zone.crowd);
  const busiestStage = Object.keys(stages).map(id=>[id,Math.max(...stages[id].zones.map(zone=>venue[zone]?.crowd || 0))]).sort((a,b)=>b[1]-a[1])[0];
  const next = concerts.filter(show=>minutes(show.start)>minutes(clock)).sort((a,b)=>a.start.localeCompare(b.start))[0];
  return { activeStages:liveStages.length, totalStages:Object.keys(stages).length, liveStages, concertsTonight:concerts.length,
    averageOccupancy:Math.round(values.reduce((sum,value)=>sum+value,0)/values.length),
    busiestStage:{stage:busiestStage[0],crowd:busiestStage[1]}, next:next && {name:next.name,stage:next.stage,start:next.start}, live:false };
}

/* Ce trimit telefoanele din Trusă: mișcarea („Energia ta”) și nivelul sonor („Unde se aude bine”). Intră în Crowd Vibe
   Score doar cât sunt proaspete (15, respectiv 30 de minute). */
const pulseSignals = { at:0, energy:[], sound:[] };
function pulseAverage(list, key, value, field, fresh) {
  const good = list.filter(item => item[key]===value && Date.now()-item.at<=fresh && Number.isFinite(item[field]));
  return good.length ? good.reduce((sum, item) => sum+item[field], 0)/good.length : null;
}
function currentSignals() {
  const motion = {}, db = {};
  for (const id of Object.keys(stages)) {
    const energy = pulseAverage(pulseSignals.energy, "stage", id, "value", 15*60e3), level = pulseAverage(pulseSignals.sound, "spot", id, "level", 30*60e3);
    if (energy!==null) motion[id] = energy/100*vsKit.VIBE.maxMotion;
    if (level!==null) db[id] = level;
  }
  return { motion, db };
}
async function loadPulseSignals() {
  if (Date.now()-pulseSignals.at<30e3 || typeof vsApi!=="function") return;
  pulseSignals.at = Date.now();
  const read = async path => { try { const r = await vsApi(path); return r.ok ? (await r.json()).list : []; } catch { return []; } };
  const [energy, sound] = [await read("/api/energy"), await read("/api/sound")];
  const changed = JSON.stringify([energy, sound])!==JSON.stringify([pulseSignals.energy, pulseSignals.sound]);
  Object.assign(pulseSignals, { energy, sound });
  if (changed && nodes["pulse-content"]?.isConnected && nodes["pulse-content"].firstChild) renderFestivalPulse(conditions(), allShows());
}
function forecastSnapshot(venue, shows) {
  if (typeof vsIntelligence === "undefined") return null;
  const M = festivalModel;
  const spots = typeof festivalSpots !== "undefined" ? festivalSpots.spots : {};
  return vsIntelligence.simulate({ festival:M.festival, zones:venue, stages:M.stages, spots, shows, clock:M.clock, signals:currentSignals() });
}

const RISK_LABEL = { mic:["Liber","#86eac1"], mediu:["Aglomerat","#f6c981"], mare:["Risc de blocaj","#ff9ba7"] };
const perSquare = value => value.toFixed(1).replace(".", ",");
function intelligenceCard(venue, shows) {
  loadPulseSignals();
  const model = forecastSnapshot(venue, shows);
  if (!model) return "";
  const rank = Object.entries(model.zones).sort((a,b)=>b[1].vibe-a[1].vibe);
  const rec = model.recommendation, { red, yellow, soon, measured } = model.factors;
  return `<article class="pulse-card pulse-ai">
    <div class="pulse-ai-head"><div><h3>Festival Intelligence</h3><small>Crowd Vibe Score · ${esc(pageFestivalName())} · acum și peste ${model.horizon} minute</small></div><strong>${model.score}<small>/100</small></strong></div>
    <p class="pulse-note">Peste ${model.horizon} minute: ${soon}/100 · ${red ? red+(red===1 ? " zonă cu risc de blocaj" : " zone cu risc de blocaj") : "nicio zonă cu risc de blocaj"}${yellow ? `, ${yellow} ${yellow===1 ? "aglomerată" : "aglomerate"}` : ""}.</p>
    <div class="pulse-ai-table"><span>Zonă</span><span>Vibe</span><span>Ocupare</span><span>Oameni/m²</span>${rank.map(([id,z])=>`<span>${esc(venue[id].name)}</span><b>${z.vibe}</b><b>${z.now}% → ${z.forecast}%</b><b style="color:${RISK_LABEL[z.riskSoon][1]}" title="${RISK_LABEL[z.riskSoon][0]}">${perSquare(z.density)} → ${perSquare(z.densitySoon)}</b>`).join("")}</div>
    ${rec ? `<p class="pulse-ai-suggestion"><strong>Unde e mai liber:</strong> ${esc(venue[rec.to].name)}, cu ${rec.difference} puncte sub ${esc(venue[rec.from].name)}. Organizatorul poate trimite o ofertă Happy Hour.</p>` : ""}
    <details class="pulse-ai-how"><summary>Cum se calculează</summary>
      <p><b>Crowd Vibe Score</b> = (0,40 · ρ/4,5 + 0,35 · σ/11 + 0,25 · (L − 60)/45) × 100, unde ρ = oameni pe m², σ = cât de tare se mișcă telefoanele, L = decibelii. ${measured ? "Acum intră și date de la telefoane." : "Acum nu trimite niciun telefon mișcare sau sunet, deci contează doar densitatea."}</p>
      <p><b>Riscul:</b> verde sub 2 oameni/m², galben de la 2, roșu de la 4,5. Ocuparea de 100% înseamnă 5 oameni/m².</p>
      <p><b>Coada:</b> Legea lui Little, T = oamenii din rând împărțiți la câți sunt serviți pe minut.</p></details>
    <p class="pulse-note">${icon("signal",13)} Ocuparea de pornire: ${pulseSources()} Prognoza simulează ${model.agents} de oameni virtuali pornind de la ea. Nu se folosește pentru decizii medicale sau de siguranță.</p>
  </article>`;
}
/* De unde vin cifrele de acum: camerele cu numărare AI, staff-ul de pe teren, senzorii de la porți sau organizatorul
   (pagina Organizator → Aglomerație). Zonele fără date proaspete (20 de minute) rămân la estimare. */
const PULSE_SOURCE = { camera:"camere AI", staff:"staff pe teren", sensor:"senzori la porți", organizer:"organizator" };
function pulseSources() {
  const zones = Object.values(live.pulse?.zones || {});
  const real = zones.filter(zone => zone.source && zone.source!=="estimare" && !zone.cached);
  if (!real.length) return "Estimare: acum nu vine nicio măsurătoare live (camere, staff sau senzori).";
  const by = {};
  for (const zone of real) by[zone.source] = (by[zone.source] || 0)+1;
  return `Date reale în ${real.length} din ${zones.length} zone: ${Object.entries(by).map(([source, n]) => `${PULSE_SOURCE[source] || source} (${n})`).join(", ")}; restul, estimare.`;
}
const pageFestivalName = () => festivalModel.festival==="nibiru" ? "NIBIRU" : "Beach, Please!";

function renderFestivalPulse(venue,shows) {
  const local = localPulse(venue,shows);
  /* The backend's numbers when they match the current schedule; the zone bars always use the same occupancy as the rest. */
  const data = live.pulse ? {...local,...live.pulse,busiestStage:local.busiestStage} : local;
  const busiest = data.busiestStage;
  const crowds = [["general",stages.main.name+" · General"],["gold","Golden Circle"],["orbit",stages.orbit.name],["neon",stages.neon.name],["arena",stages.arena.name]];
  const available = shows.filter(show=>!show.cancelled);
  const first = Math.floor(minutes(available[0].start)/30)*30;
  const last = Math.ceil(minutes(available.at(-1).start)/30)*30;
  const timeline = Array.from({length:(last-first)/30+1},(_,index)=>first+index*30);
  const samples = timeline.map((time,index)=>[100*index/(timeline.length-1), 91-80*available.filter(show=>minutes(show.start)<=time).length/available.length]);
  const top = samples.map(([x,y])=>x+"% "+y+"%").join(",");
  const bottom = [...samples].reverse().map(([x,y])=>x+"% "+(y+3)+"%").join(",");
  const liveSet = new Set(data.liveStages || []);
  nodes["pulse-content"].innerHTML = `
    <div class="pulse-inner">
      <div class="pulse-heading">
        <div><p class="entry-kicker"><span></span> La ora ${clock}</p><h2 id="festival-pulse-title" tabindex="-1">Pulsul <em>festivalului.</em></h2></div>
      </div>
      <div class="pulse-grid">
        <article class="pulse-card pulse-crowd">
          <h3>Ocuparea zonelor</h3>
          <div class="pulse-bars">${crowds.map(([id,name])=>`<div class="pulse-bar">
            <span>${name}</span><strong>${venue[id].crowd}%</strong><span class="pulse-track" aria-hidden="true"><span style="--fill:${venue[id].crowd}%;--bar-color:${crowdLevel(venue[id].crowd).color}"></span></span>
          </div>`).join("")}</div>
          <p class="pulse-note">${icon("signal",13)} ${pulseSources()} Se actualizează automat.</p>
        </article>
        <article class="pulse-card pulse-peak">
          <h3>Cea mai ocupată scenă</h3>
          <div class="pulse-ring" style="--progress:${busiest.crowd}%"><strong>${busiest.crowd}<small>%</small></strong></div>
          <p>${stages[busiest.stage].name}</p>
          <small class="pulse-peak-sub">${crowdLevel(busiest.crowd).label} · zona de public din fața scenei</small>
        </article>
        <article class="pulse-card pulse-live">
          <h3>Scene active</h3>
          <p class="pulse-stat">${data.activeStages}<small> din ${data.totalStages} scene</small></p>
          <div class="pulse-dots" aria-hidden="true">${Object.keys(stages).map(id=>`<i class="${liveSet.has(id) ? "is-on" : ""}" style="--tone:${festivalPlaces[id].color}"></i>`).join("")}</div>
          ${data.next ? `<p class="pulse-next"><span>Urmează la <time>${data.next.start}</time></span><strong>${esc(data.next.name)} · ${stages[data.next.stage].name}</strong></p>` : ""}
        </article>
        <article class="pulse-card pulse-sets">
          <h3>Concerte în seara asta</h3>
          <p class="pulse-stat">${data.concertsTonight}<small> concerte</small></p>
          <div class="metric-line" role="img" aria-label="Concertele serii, de la ${timeAt(first)} la ${timeAt(last)}" style="--series-area:polygon(0 100%,${top},100% 100%);--series-line:polygon(${top},${bottom})"></div>
          <div class="metric-scale" aria-hidden="true"><span>${timeAt(first)}</span><span>${timeAt(last)}</span></div>
        </article>
        <article class="pulse-card pulse-avg">
          <h3>Ocupare medie</h3>
          <p class="pulse-stat">${data.averageOccupancy}<small>%</small></p>
          <div class="metric-average" role="meter" aria-label="Ocupare medie a zonelor" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${data.averageOccupancy}"><span style="--bar:${data.averageOccupancy}%"></span></div>
          <div class="metric-scale" aria-hidden="true"><span>0%</span><span>100%</span></div>
        </article>
        ${intelligenceCard(venue,shows)}
      </div>
    </div>`;
}
window.addEventListener("vs-live", event => { if (["energy","soundReports"].includes(event.detail?.name)) { pulseSignals.at = 0; loadPulseSignals(); } });
