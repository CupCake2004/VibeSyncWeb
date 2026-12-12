"use strict";

/* Pagina Amintiri pe calculator: doar se privește. Două taburi:
     - Pozele festivalului (memories-feed.js + momente-site.js): pozele de la festivalul ales, pe zile și pe ore;
     - Ce ai făcut: seara ta pe machetă, din concertele salvate și pozele tale (făcute pe telefon).
   Pozele se fac doar pe telefon (mobile.html), la Momentul VibeSync. */

/* ===================================================== Harta amintirilor ===================================================== */
function memoryMoments(fest) {
  return [
    { id:"gate", time:"18:40", title:"Am ajuns", where:"Intrarea", x:fest.spots.gate[0], y:fest.spots.gate[1], photo:fest.base+"img/entrance-front.webp",
      text:`Prima poză de grup, ${fest.spots.gateText}. Brățările scanate în două minute.`, place:"gate" },
    { id:"main", time:"19:15", title:"Sickotoy", where:fest.main.label, x:fest.main.x, y:fest.main.y, photo:"assets/festival-memories.webp",
      text:"Concertul de deschidere, din fața scenei, cu tot grupul.", tracks:["Deschiderea", "Finalul cu tot publicul"], place:fest.main.place, concert:true },
    { id:"food", time:"20:00", title:"Pauză la Food Corner", where:"Food Corner", x:fest.spots.food[0], y:fest.spots.food[1], photo:fest.base+"img/food_corner-front.webp",
      text:"Mâncare și limonadă între două concerte, pe terasa containerelor.", place:"food" },
    { id:"orbit", time:"20:10", title:"Alina Eremia", where:fest.second.label, x:fest.second.x, y:fest.second.y, photo:"assets/orbit-memory.webp",
      text:"Apusul și primele lumini pe scena a doua.", tracks:["Prima piesă", "Refrenul cântat de public"], place:fest.second.place, concert:true },
    { id:"wheel", time:"21:30", title:"Roata panoramică", where:"Parcul de distracții", x:fest.spots.wheel[0], y:fest.spots.wheel[1], photo:fest.base+"img/fun_park-front.webp",
      text:"Tot festivalul de sus, cu luminile aprinse.", place:"z:fun_park" },
  ];
}

/* Poza unei scene (pentru concertele salvate): cea a machetei, dacă există, altfel cea din arhiva scenei. */
const stagePhoto = stage => typeof stageImage==="function" ? stageImage(stage) : archiveFiles(stage)[0][1];

/* Ce ai făcut (seara ta), din datele tale din backend: concertele salvate în Program și pozele făcute de tine pe telefon
   la festivalul ales (Firebase), puse pe machetă în ordinea orei. Până ai ceva al tău, se vede un exemplu, marcat așa. */
function myEvening() {
  const user = window.vsAuth?.user;
  const spots = festivalSpots.spots;
  const clock = iso => new Date(iso).toLocaleTimeString("ro-RO", { hour:"2-digit", minute:"2-digit" });
  const saved = allShows().filter(show => state.saved.has(show.id) && spots[show.stage]).map(show => ({
    id:"s-"+show.id, time:show.start, title:show.name, where:stages[show.stage].name, x:spots[show.stage].x, y:spots[show.stage].y,
    photo:stagePhoto(show.stage), text:`Concert salvat în programul tău · ${show.start}–${show.end}`, place:show.stage, concert:true }));
  const festival = pageFestival().id;
  const posts = (typeof feedState!=="undefined" && user ? feedState.posts : []).filter(post => post.authorId===user.uid && spots[post.stage]
    && vsPeriods.ofPost(post, vsMoments.hourOf(post).date)===festival).map(post => ({
    id:"p-"+post.id, time:clock(post.createdAt), title:post.caption || "Poza ta", where:stages[post.stage]?.name || "Festival",
    x:spots[post.stage].x, y:spots[post.stage].y, photo:post.photo, text:post.caption || "Poză făcută de tine la Momentul VibeSync.", place:post.stage, post:post.id }));
  return [...saved, ...posts].sort((a, b) => a.time.localeCompare(b.time));
}

function renderMemoriesPage() {
  const fest = pageFestival();
  if (!["feed","mine"].includes(pageState.memView)) pageState.memView = "feed";
  const tabs = `<div class="segment mm-tabs" role="tablist" aria-label="Ce vrei să vezi">
      <button type="button" role="tab" data-pg="mem-view" data-id="feed" aria-selected="${pageState.memView==="feed"}">${icon("image",15)} Pozele festivalului</button>
      <button type="button" role="tab" data-pg="mem-view" data-id="mine" aria-selected="${pageState.memView==="mine"}">${icon("route",15)} Ce ai făcut</button></div>`;
  if (pageState.memView==="feed" && typeof renderFeed==="function") return renderFeed(tabs);
  if (typeof feedState!=="undefined" && !feedState.loaded) loadFeed().then(() => { if (state.page==="memories" && pageState.memView==="mine") renderStandalone(); });
  const own = myEvening();
  const example = own.length===0;
  const list = example ? memoryMoments(fest) : own;
  pageState.eveningList = list;
  const picked = list.find(item=>item.id===pageState.moment) || list[0];
  const mapImage = example ? fest.base+"img/master.webp" : festivalSpots.image;
  /* The walk of the evening, as a smooth line through the places, in order (x/y in % of the model photo). */
  const points = list.map(item=>[item.x, item.y]);
  let path = points.length ? `M${points[0][0]} ${points[0][1]}` : "";
  for (let i = 0; i<points.length-1; i++) {
    const [p0, p1, p2, p3] = [points[i-1] || points[i], points[i], points[i+1], points[i+2] || points[i+1]];
    const c1 = [p1[0]+(p2[0]-p0[0])/6, p1[1]+(p2[1]-p0[1])/6], c2 = [p2[0]-(p3[0]-p1[0])/6, p2[1]-(p3[1]-p1[1])/6];
    path += ` C${c1[0].toFixed(2)} ${c1[1].toFixed(2)} ${c2[0].toFixed(2)} ${c2[1].toFixed(2)} ${p2[0]} ${p2[1]}`;
  }
  let metres = 0;
  for (let i = 1; i<points.length; i++) metres += Math.hypot((points[i][0]-points[i-1][0])*7, (points[i][1]-points[i-1][1])*4.6);
  const concerts = list.filter(item=>item.concert).length;
  /* Recapul tău de la festivalul ales (backend/amintiri/recap.js), din pozele tale de pe telefon. */
  const user = window.vsAuth?.user;
  const recapReady = !example && user && list.some(item => item.post);
  const km = (Math.round(metres/100)/10).toLocaleString("ro-RO");
  /* Absolută: o adresă relativă într-o variabilă CSS se citește față de foaia de stil care o folosește, nu față de pagină. */
  const filmMap = new URL(typeof festivalSpots!=="undefined" && festivalSpots.festivals?.[fest.id] ? festivalSpots.festivals[fest.id].image : mapImage, location.href).href.replace(/'/g, "%27");
  /* „Ce ai făcut”: sus titlul serii și cifrele ei; apoi harta cu drumul și momentul ales; apoi momentele în ordine; jos
     filmul serii (Wrapped, backend/wrapped/) cu ce intră în el, și recapul ca imagine. */
  nodes["standalone-content"].innerHTML = `<div class="mm">${tabs}
    <header class="mm-head">
      <h2 class="mm-title" id="mm-title">${example ? "Exemplu de <em>seară.</em>" : "Seara <em>ta.</em>"}</h2>
      <div class="mm-stats">
        <span><b>${list.length}</b><small>${list.length===1 ? "moment" : "momente"}</small></span>
        <span><b>${concerts}</b><small>${concerts===1 ? "concert" : "concerte"}</small></span>
        <span><b>≈ ${km}</b><small>km pe jos</small></span>
      </div>
    </header>
    ${example ? `<div class="mm-example">${icon("sparkle",16)}<span><b>Exemplu de seară.</b> A ta se face singură din concertele pe care le salvezi în Program și din pozele pe care le faci pe telefon, la Momentul VibeSync.</span>
      <button type="button" class="secondary-button" data-nav="program">${icon("calendar",15)}Salvează concerte</button></div>` : ""}
    <section class="mm-board">
      <div class="mm-map" style="background-image:url('${mapImage}')">
        <svg class="mm-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="mm-path-glow" d="${path}"/><path d="${path}"/></svg>
        ${list.map((item, index) => `<button type="button" class="mm-pin${item.id===picked.id ? " is-picked" : ""}" data-pg="moment" data-id="${item.id}"
            style="left:${item.x}%;top:${item.y}%;--tilt:${[-6, 4, -3, 5, -4][index % 5]}deg" aria-label="${item.time} · ${pageEsc(item.title)}">
            <img src="${item.photo}" alt=""><span>${item.time}</span><b>${index+1}</b></button>`).join("")}
      </div>
      <aside class="mm-card" aria-live="polite">
        <button type="button" class="mm-photo" data-pg="moment-photo" data-id="${picked.id}" aria-label="Deschide poza mare"><img src="${picked.photo}" alt="${pageEsc(picked.title)}">${icon("expand",16)}</button>
        <p class="pg-kicker">${picked.time} · ${pageEsc(picked.where)}</p>
        <h3>${pageEsc(picked.title)}</h3>
        <p>${pageEsc(picked.text)}</p>
        ${picked.tracks ? `<div class="mm-tracks">${picked.tracks.map(track=>`<span>${icon("music",13)}${pageEsc(track)}</span>`).join("")}</div>` : ""}
        ${picked.post ? `<button type="button" class="text-button" data-feed="open" data-id="${pageEsc(picked.post)}">${icon("expand",15)} Vezi poza, cu reacțiile</button>` : ""}
        <button type="button" class="text-button" data-place="${picked.place}">${icon("pin",15)} Vezi locul pe machetă</button>
      </aside>
    </section>
    <ol class="mm-strip">${list.map((item, index) => `<li><button type="button" class="mm-moment${item.id===picked.id ? " is-picked" : ""}" data-pg="moment" data-id="${item.id}">
        <img src="${item.photo}" alt="" loading="lazy"><span><time>${item.time}</time><strong>${pageEsc(item.title)}</strong><small>${pageEsc(item.where)}</small></span><b>${index+1}</b></button></li>`).join("")}</ol>
    <section class="mm-film" aria-labelledby="mm-film-title">
      <button type="button" class="mm-film-poster" data-pg="wrapped" style="--wr-map:url('${filmMap}')" aria-label="Pornește filmul serii">
        <span class="mm-film-badge">Wrapped</span><span class="mm-film-play">${icon("play",26)}</span><span class="mm-film-fest">${pageEsc(fest.name)}</span></button>
      <div class="mm-film-text">
        <small class="mm-film-kicker">Filmul serii tale · ≈ 1 min</small>
        <h3 id="mm-film-title">Seara ta, ca un <em>film.</em></h3>
        <p>Se face singur, card cu card, din:</p>
        <ul class="mm-film-steps">
          <li>${icon("calendar",16)}<span><b>Concertele salvate</b><small>drumul tău pe machetă, scenă cu scenă</small></span></li>
          <li>${icon("camera",16)}<span><b>Pozele tale</b><small>de la Momentul VibeSync, unde le-ai făcut</small></span></li>
          <li>${icon("users",16)}<span><b>Gașca ta</b><small>unde ați fost împreună și unde v-ați regăsit</small></span></li>
        </ul>
        <div class="mm-film-actions"><button type="button" class="primary-button" data-pg="wrapped">${icon("play",15)}Pornește filmul</button>
          ${recapReady ? `<button type="button" class="secondary-button" data-pg="recap">${icon("sparkle",15)}Recapul ca imagine</button>` : ""}</div>
      </div>
    </section>
  </div>`;
}

/* Harta amintirilor: momentele serii, arhiva pe scene și feed-ul comunității. */
document.addEventListener("click", event => {
  const button = event.target.closest("[data-pg]");
  if (!button) return;
  const { pg, id } = button.dataset;
  if (pg==="moment") {
    pageState.moment = id;
    renderStandalone();
    document.querySelector(`.mm-pin[data-id="${id}"]`)?.focus({ preventScroll:true });
  } else if (pg==="moment-photo") {
    const moment = (pageState.eveningList || memoryMoments(pageFestival())).find(item=>item.id===id);
    if (moment) openDialog(moment.time+" · "+pageEsc(moment.where), pageEsc(moment.title), `<img class="gallery-image" src="${moment.photo}" alt="${pageEsc(moment.title)}">`, true);
  } else if (pg==="recap") {
    const user = window.vsAuth?.user;
    if (!user || typeof vsRecap==="undefined") return;
    const posts = (typeof feedState!=="undefined" ? feedState.posts : []).filter(post => post.authorId===user.uid);
    vsRecapStory.show(vsRecap.build({ posts, uid:user.uid, name:user.name, festival:pageFestival().id, saved:state.saved.size, stages }),
      { onClose: () => button.focus({ preventScroll:true }) });
  } else if (pg==="wrapped") {
    if (typeof vsWrappedFilm==="undefined") return;
    const user = window.vsAuth?.user;
    const posts = typeof feedState!=="undefined" ? feedState.posts : [];
    const recap = () => document.querySelector('[data-pg="recap"]')?.click();
    vsWrappedFilm.start({ festival:pageFestival().id, posts, user,
      onRecap: user && document.querySelector('[data-pg="recap"]') ? recap : null,
      onClose: () => button.isConnected && button.focus({ preventScroll:true }) });
  } else if (pg==="mem-view") {
    pageState.memView = ["mine","feed"].includes(id) ? id : "feed";
    renderStandalone();
    document.querySelector(`.mm-tabs [data-id="${pageState.memView}"]`)?.focus({ preventScroll:true });
  } else if (pg==="archive-stage") {
    pageState.archiveStage = id;
    renderStandalone();
    document.querySelector(`.ar-pin[data-id="${id}"]`)?.focus({ preventScroll:true });
  }
});
