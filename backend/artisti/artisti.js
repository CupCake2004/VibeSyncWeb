"use strict";

/* Pagina Artiști: ghidul zilelor (Programul are seara de azi). La Beach, Please! cele 5 zile ale festivalului, la NIBIRU
   săptămâna următoare; datele vin din backend/artisti/saptamana.js. Fiecare zi e un afiș, cu filtre de scenă și gen. */

/* ------------------------------ Artiști ------------------------------ */
/* Descrierea fiecărui artist din seara de azi vine din programul festivalului ales (backend/comun/festival.js → lineups). */
const artistBio = show => show.bio || "Concert pregătit special pentru festival.";

/* The stage colours of the map, without the pink ones (pink is kept for the current page in the menu only). */
const INFO_TONES = { arena:"#ffb86b", vip:"#ffd181" };

const infoTone = id => INFO_TONES[id] || festivalPlaces[id]?.color || "#b788ec";

/* Ziua aleasă: prima zi care urmează (azi e în Program); în ultima zi a festivalului rămâne azi, nu o zi trecută. */
function artistDay() {
  const days = festivalWeek.days;
  if (!days.some(day => day.id===infoState.artistDay)) infoState.artistDay = (days.find(day => !day.today && !day.past) || days.find(day => day.today) || days[0]).id;
  return days.find(day => day.id===infoState.artistDay);
}

/* Seara de azi se ia din programul live: un concert mutat sau anulat de organizator apare așa și aici. */
function artistDayActs(day) {
  if (!day.today) return day.acts;
  const live = new Map(allShows().map(show => [show.id, show]));
  return day.acts.map(act => {
    const show = live.get(act.id);
    return show ? { ...act, stage: show.stage, start: show.start, cancelled: show.status==="cancelled" } : act;
  });
}

/* Afișul zilei: headlinerul cu litere mari, următorii patru pe rândul mare, restul pe rândul mic; în fiecare rând în
   ordinea orei. Sub fiecare nume doar ora (punctul are culoarea scenei, ca la butoanele de scenă de deasupra). */
function artistPoster(day, list) {
  const byTime = group => [...group].sort((a, b) => a.start.localeCompare(b.start));
  const tiers = [["head", list.slice(0, 1)], ["mid", byTime(list.slice(1, 5))], ["low", byTime(list.slice(5))]].filter(([, group]) => group.length);
  let order = 0;
  const act = (item, tier) => `<button type="button" class="inf-act${item.cancelled ? " is-cancelled" : ""}" ${day.today ? `data-info="artist" data-id="${item.id}"` : `data-info="week-act" data-day="${day.id}" data-id="${item.id}"`} style="--c:${infoTone(item.stage)};--k:${order++}">
      <strong>${infoEsc(item.name)}${state.saved.has(item.id) ? `<span class="inf-act-saved" aria-label="salvat">${icon("bookmark",13)}</span>` : ""}</strong>
      <small><i aria-hidden="true"></i>${item.cancelled ? "Anulat" : item.start}${tier==="head" ? `<span>${infoEsc(stages[item.stage].name)}</span>` : ""}</small>
    </button>`;
  const lead = list[0];
  return `<section class="inf-poster" aria-label="Afișul zilei" style="--img:${cssUrl(typeof stageImage==="function" ? stageImage(lead.stage) : "")};--c:${infoTone(lead.stage)}">
      ${tiers.map(([tier, group]) => `<div class="inf-poster-tier is-${tier}">${group.map(item => act(item, tier)).join("")}</div>`).join("")}
    </section>`;
}

/* Când schimbi scena, genul sau ziua, afișul nu sare la noua înălțime (un singur artist e mult mai scund decât toată
   seara): crește sau scade lin de la înălțimea veche la cea nouă, iar numele apar pe rând. */
function artistSwap(from) {
  const next = document.querySelector(".wk .inf-poster, .wk .inf-empty");
  if (!next || !from) return;
  next.classList.add("is-swapping");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const to = next.getBoundingClientRect().height;
  if (Math.abs(to-from)>2) next.animate([{ height: from+"px", overflow: "hidden" }, { height: to+"px", overflow: "hidden" }],
    { duration: 520, easing: "cubic-bezier(.16,.84,.24,1)" });
}

function renderArtistsPage() {
  const before = document.querySelector(".wk .inf-poster, .wk .inf-empty")?.getBoundingClientRect().height || 0;
  const day = artistDay();
  const acts = artistDayActs(day);
  const genres = [...new Set(acts.map(act => act.genre))].sort();
  if (!genres.includes(infoState.artistGenre)) infoState.artistGenre = "all";
  const list = acts.filter(act => (infoState.artistStage==="all" || act.stage===infoState.artistStage) && (infoState.artistGenre==="all" || act.genre===infoState.artistGenre));
  const [weekday, date] = [day.weekday, day.date];
  nodes["standalone-content"].innerHTML = `<div class="inf wk">
    <nav class="wk-days" role="tablist" aria-label="Ziua">${festivalWeek.days.map(item => `<button type="button" role="tab" class="wk-tab${item.today ? " is-today" : ""}${item.past ? " is-past" : ""}"
        data-info="artist-day" data-id="${item.id}" aria-selected="${item.id===day.id}"><b>${infoEsc(item.label)}</b><span>${infoEsc(item.date)}</span>${item.today ? "<i>Azi</i>" : ""}</button>`).join("")}</nav>
    <header class="wk-head">
      <div><p class="wk-event"><i aria-hidden="true"></i>${infoEsc(day.today ? "Seara de azi" : day.event)}</p>
        <h2 class="inf-h2">${infoEsc(weekday)}, <em>${infoEsc(date)}.</em></h2></div>
      ${day.today ? `<button type="button" class="primary-button wk-program" data-nav="program">${icon("clock",15)}Orarul de azi, în Program</button>`
        : day.past ? '<span class="wk-past">A fost</span>' : ""}
    </header>
    <div class="wk-filters">
      <div class="inf-chips" role="group" aria-label="Scena">${[["all","Toate scenele"],...Object.entries(stages).map(([id, stage]) => [id, stage.name])].map(([id, label]) =>
        `<button type="button" class="inf-chip" data-info="artist-stage" data-id="${id}" aria-pressed="${infoState.artistStage===id}" style="--c:${id==="all" ? "var(--accent)" : infoTone(id)}">${id==="all" ? "" : '<i aria-hidden="true"></i>'}${infoEsc(label)}</button>`).join("")}</div>
      <select id="inf-genre" class="wk-genre${infoState.artistGenre==="all" ? "" : " is-active"}" aria-label="Gen muzical">${["all",...genres].map(genre => `<option value="${infoEsc(genre)}"${infoState.artistGenre===genre ? " selected" : ""}>${genre==="all" ? "Toate genurile" : infoEsc(genre)}</option>`).join("")}</select>
    </div>
    ${list.length ? artistPoster(day, list) : '<p class="inf-empty">Niciun artist pentru filtrul ales.</p>'}
  </div>`;
  artistSwap(before);
}

/* Cardul unui artist din altă zi: aceeași formă compactă ca la seara de azi, cu ziua, data, ora și cine mai cântă atunci. */
function openWeekAct(dayId, actId) {
  const { day, act } = festivalWeek.find(dayId, actId);
  if (!act) return;
  const tone = infoTone(act.stage);
  const others = day.acts.filter(item => item.id!==act.id).slice(0, 3);
  openDialog(infoEsc(stages[act.stage].name)+" · "+act.start, infoEsc(act.name), `
    <div class="inf-drawer-hero" style="--c:${tone};background-image:url('${typeof stageImage==="function" ? stageImage(act.stage) : ""}')"></div>
    <div class="inf-card-body">
      <p class="inf-drawer-genre"><span class="genre-tag">${infoEsc(act.genre)}</span><span class="wk-card-event">${infoEsc(day.event)}</span></p>
      <dl class="inf-facts is-row"><div><dt>Ziua</dt><dd>${infoEsc(day.label)}</dd></div><div><dt>Data</dt><dd>${infoEsc(day.date)}</dd></div><div><dt>Ora</dt><dd>${act.start}</dd></div></dl>
      ${others.length ? `<div class="inf-similar is-row"><span>Tot atunci</span>${others.map(item => `<button type="button" class="inf-similar-item" data-info="week-act" data-day="${day.id}" data-id="${item.id}" style="--c:${infoTone(item.stage)}"><b>${infoEsc(item.name)}</b><small>${item.start}</small></button>`).join("")}</div>` : ""}
      ${dialogActions(`<button type="button" class="secondary-button" data-place="${act.stage}">${icon("pin",15)}Scena pe machetă</button>`)}
    </div>`, false, true);
  nodes.dialog.classList.add("is-artist");
  nodes.dialog.style.setProperty("--c", tone);
}

function openArtist(id) {
  const show = allShows().find(item => item.id===id);
  if (!show) return;
  const saved = state.saved.has(show.id);
  const tone = infoTone(show.stage);
  const walk = typeof festivalModel!=="undefined" ? festivalModel.routeBetween("main", show.stage, conditions()) : null;
  const same = allShows().filter(item => item.genre===show.genre && item.id!==show.id && item.id!=="surprise").slice(0,3);
  openDialog(infoEsc(stages[show.stage].name)+" · "+show.start+"–"+show.end, infoEsc(show.name), `
    <div class="inf-drawer-hero" style="--c:${tone};background-image:url('${typeof stageImage==="function" ? stageImage(show.stage) : ""}')"></div>
    <div class="inf-card-body">
      <p class="inf-drawer-genre"><span class="genre-tag">${infoEsc(show.genre)}</span>${statusPill(show.status)}</p>
      <p class="detail-copy">${infoEsc(artistBio(show))}</p>
      <dl class="inf-facts is-row"><div><dt>Ora</dt><dd>${show.start}–${show.end}</dd></div>
        <div><dt>Pe jos</dt><dd>${walk ? walk.minutes+" min" : "e aici"}</dd></div><div><dt>Salvat de</dt><dd>${count(show.saves || 0)}</dd></div></dl>
      ${same.length ? `<div class="inf-similar is-row"><span>Seamănă cu</span>${same.map(item => `<button type="button" class="inf-similar-item" data-info="artist" data-id="${item.id}" style="--c:${infoTone(item.stage)}"><b>${infoEsc(item.name)}</b><small>${item.start}</small></button>`).join("")}</div>` : ""}
      ${dialogActions(button("save", saved ? "Salvat" : "Salvează", saved ? "secondary-button" : "primary-button", "bookmark", show.id), `<button type="button" class="secondary-button" data-place="${show.stage}">${icon("pin",15)}Pe machetă</button>`)}
    </div>`, false, true);
  nodes.dialog.classList.add("is-artist");
  nodes.dialog.style.setProperty("--c", tone);
}

/* Zilele, filtrele de scenă și gen; un artist se deschide în cardul lui. */
document.addEventListener("click", event => {
  const target = event.target.closest("[data-info]");
  if (!target) return;
  const { info, id } = target.dataset;
  if (info==="artist-day") { infoState.artistDay = id; return renderArtistsPage(); }
  if (info==="artist-stage") { infoState.artistStage = id; return renderArtistsPage(); }
  if (info==="artist") return openArtist(id);
  if (info==="week-act") return openWeekAct(target.dataset.day, id);
});
document.addEventListener("change", event => {
  if (event.target.id==="inf-genre") { infoState.artistGenre = event.target.value; renderArtistsPage(); }
});
