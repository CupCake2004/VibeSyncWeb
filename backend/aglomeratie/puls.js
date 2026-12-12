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
          <p class="pulse-note">${icon("signal",13)} ${data.live ? "Date live de la intrările în zone." : "Estimare pe baza intrărilor în zone."} Se actualizează automat.</p>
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
      </div>
    </div>`;
}
