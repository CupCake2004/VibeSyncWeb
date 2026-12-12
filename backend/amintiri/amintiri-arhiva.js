"use strict";

/* Arhiva festivalului: cine a cântat pe fiecare scenă, zi cu zi, pozele și clipurile, panoul unei amintiri. */

const memories = {
  main: { artist: "Sickotoy", time: "19:15–19:55", tracks: ["Deschiderea", "Finalul cu tot publicul"], photo: "assets/festival-memories.webp", alt: "Prietenii văzuți din spate, în fața scenei luminate violet" },
  orbit: { artist: "Alina Eremia", time: "20:10–20:30", tracks: ["Prima piesă", "Refrenul cântat de public"], photo: "assets/orbit-memory.webp", alt: "Scena Orbit și publicul, în lumină turcoaz" },
};

/* Arhiva de după festival: cine a cântat pe fiecare scenă, în fiecare zi, și ce a publicat organizatorul.
   Day 4 (duminică) vine din programul live; celelalte zile sunt date demonstrative. Pozele și clipurile sunt cele din machetă. */
const archiveDays = Object.fromEntries(festivalModel.days.map(day=>[day.id,day.label+", "+day.weekday+" "+day.date]));

const archiveExtra = {
  d0: { main:[["Opening Ceremony","19:00–19:30"],["Ray Harbor","20:00–21:00"]], orbit:[["Sunset Club","19:00–20:00"]], deck:[["Coastline Duo","19:30–20:15"]], chevron:[["Warm-up Crew","20:00–21:00"]] },
  d1: { main:[["Halcyon Drift","20:00–21:00"],["Kairo Bloom","21:30–22:45"]], orbit:[["Lumen Tide","19:30–20:15"],["Velvet Static","20:45–21:30"]],
         neon:[["Glitch Garden","20:00–20:40"]], deck:[["Sable Coast","19:00–19:50"],["Amber Reef","20:30–21:20"]], arena:[["Dune Theory","20:15–21:00"]], chevron:[["Mono Ferris","21:00–22:00"]] },
  d3: { main:[["Iris Lane","20:00–21:00"],["Night Parade","21:30–22:45"]], orbit:[["Soft Coral","19:30–20:15"]],
         neon:[["Byte Club","20:30–21:10"]], deck:[["Salt Air","19:00–19:50"]], arena:[["Kite Season","20:15–21:00"]], chevron:[["Late Ferry","22:00–23:00"]] },
  d2: { main:[["Orion Vale","20:15–21:15"],["Neon Saints","21:45–23:00"]], orbit:[["Cassia Moon","19:45–20:30"],["Tidal Hum","21:00–21:40"]],
         neon:[["Pulse Cartel","20:30–21:10"],["Bitwave Club","21:30–22:15"]], deck:[["Marea Sound","19:30–20:20"]], arena:[["Kora Fields","20:00–20:50"],["Sol Arcade","21:10–22:00"]], chevron:[["Late Ferry","22:00–23:00"]] },
};

const archiveMedia = {
  main:"main_stage", orbit:"space_theatre", neon:"hype_play", deck:"essence_stage", arena:"arena", chevron:"music_spots",
};

function archiveSets(stage,day) {
  if (day===festivalModel.today) return allShows().filter(show=>show.stage===stage && !show.cancelled).sort((a,b)=>a.start.localeCompare(b.start)).map(show=>[show.name,show.start+"–"+show.end,show.genre]);
  return (archiveExtra[day][stage] || []).map(([name,time])=>[name,time,""]);
}

function archiveFiles(stage) {
  const name = archiveMedia[stage];
  const base = "assets/macheta-bp/";
  const extra = stage==="main" ? [["photo","assets/nova-rift.webp","DJ la pupitru, pe Beach, Please! Stage"],["photo","assets/festival-memories.webp","Publicul în fața scenei"]]
    : stage==="orbit" ? [["photo","assets/orbit-stage.webp","Pupitrul de la Space Theatre"],["photo","assets/orbit-memory.webp","Space Theatre în lumină turcoaz"]] : [];
  return [["photo",base+"img/"+name+"-front.webp",stages[stage].name+" văzută din față"],...extra,["clip",base+"clips/"+name+"-build.mp4","Clipul scenei"]];
}

function memoryPanel(id) {
  if (!stages[id]) {
    return `${panelHead("Arhiva festivalului","Alege o scenă","camera")}<p class="detail-copy">Apasă pe o scenă ca să vezi cine a cântat acolo în fiecare zi și ce a publicat organizatorul.</p><div class="zone-list">${Object.keys(stages).map(stage=>`
      <button class="zone-row" type="button" data-place="${stage}"><span class="zone-icon" style="color:${festivalPlaces[stage]?.color}">${icon("music",15)}</span><span class="zone-text"><strong>${stages[stage].name}</strong><small>${Object.keys(archiveDays).reduce((sum,day)=>sum+archiveSets(stage,day).length,0)} concerte în 3 zile</small></span>${icon("chevron",14)}</button>`).join("")}</div>`;
  }
  const day = state.archiveDay;
  const sets = archiveSets(id,day);
  const files = archiveFiles(id);
  const mine = memories[id];
  return `${panelHead("Arhiva festivalului",stages[id].name,"camera",festivalPlaces[id]?.color)}
    <div class="segment archive-days" role="group" aria-label="Alege ziua">${Object.entries(archiveDays).map(([key,label])=>`<button type="button" data-action="archive-day" data-value="${key}" aria-pressed="${key===day}">${label.split(",")[0]}<small>${label.split(", ")[1]}</small></button>`).join("")}</div>
    <h3 class="section-label">Au cântat · ${archiveDays[day]}</h3>
    <ol class="archive-sets">${sets.length ? sets.map(([name,time,genre])=>`<li><time>${time}</time><span><strong>${name}</strong>${genre ? `<small>${genre}</small>` : ""}</span>${mine && mine.artist===name && day===festivalModel.today ? `<em>Ai fost aici</em>` : ""}</li>`).join("") : '<li class="archive-empty">Scena nu a avut concerte în ziua asta.</li>'}</ol>
    <h3 class="section-label">Publicat de organizator</h3>
    <div class="archive-media">${files.map(([type,src,label],index)=>`<button type="button" class="archive-thumb${type==="clip" ? " is-clip" : ""}" data-action="archive-open" data-value="${id}|${index}" aria-label="${type==="clip" ? "Pornește clipul: " : "Deschide poza: "}${label}">
      ${type==="clip" ? `<video src="${src}#t=0.5" muted playsinline preload="metadata"></video><span>${icon("play",16)}</span>` : `<img src="${src}" alt="" loading="lazy">`}</button>`).join("")}</div>
    ${mine ? `<h3 class="section-label">Amintirea ta</h3><button class="memory-photo" type="button" data-action="photo" data-value="${id}" aria-label="Deschide poza grupului"><img src="${mine.photo}" alt="${mine.alt}"><span>${icon("expand",17)}</span></button>` : ""}`;
}

function openArchiveFile(value) {
  const [stage,index] = value.split("|");
  const file = archiveFiles(stage)[Number(index)];
  if (!file) return;
  const [type,src,label] = file;
  openDialog("Arhiva · "+stages[stage].name,label,type==="clip"
    ? `<video controls autoplay playsinline class="gallery-image" src="${src}"></video>`
    : `<img class="gallery-image" src="${src}" alt="${label}">`,true);
}

function openPhoto(id) {
  const memory = memories[id];
  openDialog("Poza grupului",memory.artist+" · "+stages[id].name,`<img class="gallery-image" src="${memory.photo}" alt="${memory.alt}">`,true);
}

function openMemoryClip(id) {
  const memory = memories[id];
  if (memory?.clip) openDialog("Amintiri",memory.artist,`<video controls playsinline preload="metadata" class="gallery-image" src="${memory.clip}"></video>`,true);
}
