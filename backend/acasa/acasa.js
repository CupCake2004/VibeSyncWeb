"use strict";

/* Pagina principală: intrarea, „Ce urmează pe scene”, banda cu scenele, panourile de sub hartă și footer-ul
   festivalului (linkurile oficiale Beach, Please! / NIBIRU). */

function renderEntry() {
  nodes.workspace.closest("main").classList.toggle("has-entry",state.entry);
  /* The landing page tells each thing once: what is next in the program, the stages, the festival in numbers, the surprise.
     Each block links to its full page instead of repeating it. */
  for (const section of ["festival-entry","festival-story","festival-interlude","festival-pulse","festival-footer"]) {
    nodes[section].hidden = !state.entry;
  }
  nodes["festival-links"].hidden = true;
  nodes["festival-numbers"].hidden = true;
  if (!state.entry) return;
  const venue = conditions();
  const shows = allShows();
  const concerts = shows.filter(show=>!show.cancelled).length;
  nodes["entry-details"].textContent = festivalModel.dayName(festivalModel.today,true)+" · "+Object.keys(stages).length+" scene · "+concerts+" concerte";
  renderFestivalStory(venue,shows);
  renderInterlude(shows);
  renderFestivalPulse(venue,shows);
  renderFestivalFooter();
}

/* The model photo of a stage, for the festival picked in the header (comun/pagini.js knows where its pictures are). */
function stageImage(id) {
  const fest = typeof pageFestival==="function" ? pageFestival() : { id:"beach_please", base:"assets/macheta-bp/" };
  const names = fest.id==="nibiru"
    ? { main:"lawn_tent", orbit:"space_theatre", neon:"hype_play", deck:"central_stage", arena:"arena", chevron:"beer_garden" }
    : { main:"main_stage", orbit:"space_theatre", neon:"hype_play", deck:"essence_stage", arena:"arena", chevron:"music_spots" };
  return fest.base+"img/"+(names[id] || "master")+"-front.webp";
}

/* What comes next: the four next concerts as cards, then one link to the full program. Beside them, the latest change.
   Each card: the hour, the artist, under it the stage next to its coloured dot, and the music genre as a tag. */
function renderFestivalStory(venue,shows) {
  const now = minutes(clock);
  const next = shows.filter(show=>!show.cancelled && minutes(show.start)>now).slice(0,4);
  const change = notificationItems().find(item=>!item.invite);
  nodes["story-content"].innerHTML = `<div class="story-inner">
    <div class="pulse-heading">
      <div><p class="entry-kicker"><span></span> Programul serii</p><h2 id="festival-story-title" tabindex="-1">Ce urmează <em>pe scene.</em></h2></div>
    </div>
    <div class="up-layout">
      <div class="up-list">
        ${next.map(show=>{
          const saved = state.saved.has(show.id);
          const wait = minutes(show.start)-now;
          return `<article class="up-card${show.surprise ? " is-surprise" : ""}" style="--tone:${festivalPlaces[show.stage].color}">
            <div class="up-time"><strong>${show.start}</strong><small>în ${wait<60 ? wait+" min" : Math.floor(wait/60)+" h "+(wait%60 ? wait%60+" min" : "")}</small></div>
            <button type="button" class="up-main" data-place="${show.stage}">
              <strong>${esc(show.name)}</strong><span class="up-stage"><i aria-hidden="true"></i>${stages[show.stage].name}</span>
            </button>
            <span class="genre-tag">${show.surprise ? icon("sparkle",12)+"Concert-surpriză" : esc(show.genre)}</span>
            ${show.status!=="upcoming" ? statusPill(show.status) : `<span class="up-saves">${count(show.saves)} salvări</span>`}
            <button type="button" class="icon-button bookmark up-save" data-action="save" data-value="${show.id}" aria-pressed="${saved}" aria-label="${saved ? "Elimină din programul meu" : "Salvează în programul meu"}: ${esc(show.name)}">${icon("bookmark",15)}</button>
          </article>`;
        }).join("")}
        <button type="button" class="up-more" data-nav="program"><span>Vezi programul complet</span><small>${shows.filter(show=>!show.cancelled).length} concerte · ${Object.keys(stages).length} scene</small>${icon("chevron",16)}</button>
      </div>
      <div class="up-side">
        <p class="up-side-label">${icon("bell",14)} Modificare de program</p>
        ${change ? changeCard(change) : '<p class="empty">Programul merge conform planului.</p>'}
      </div>
    </div>
  </div>`;
}

/* The bright band: the six stages as photo cards, all in view at once, each with what plays there now. */
function renderInterlude(shows) {
  const now = minutes(clock);
  const cards = Object.entries(stages).map(([id,stage])=>{
    const list = shows.filter(show=>show.stage===id && !show.cancelled);
    const live = list.find(show=>show.status==="live");
    const next = list.find(show=>minutes(show.start)>now);
    const show = live || next;
    return `<button type="button" class="il-card" data-place="${id}" style="--tone:${festivalPlaces[id].color}">
      <img src="${stageImage(id)}" alt="" loading="lazy" onerror="this.remove()">
      <span class="il-body"><small>${live ? '<i aria-hidden="true"></i> Live acum' : show ? "De la "+show.start : "Pauză"}</small>
        <strong>${stage.name}</strong><em>${show ? show.name : stage.description}</em></span>
    </button>`;
  }).join("");
  let strip = nodes["festival-interlude"].querySelector(".il-strip");
  if (!strip) {
    strip = document.createElement("div");
    strip.className = "il-strip";
    nodes["festival-interlude"].querySelector("h2").after(strip);
  }
  strip.innerHTML = `<div class="il-track">${cards}</div>`;
}

/* Partea de jos, ca pe site-urile oficiale: descrierea festivalului, rețelele, coloanele de linkuri și rândul legal.
   Linkurile duc la paginile oficiale ale festivalului ales în header. */
const FOOTERS = {
  beach_please: {
    logo: "Beach, Please!",
    text: "Cel mai mare festival de hip-hop din lume. 7–11 iulie 2027, la Nibiru, Costinești, România. Întrebări?",
    mail: "help@beach-please.ro",
    social: [["instagram","Instagram","https://www.instagram.com/beachplease"],["tiktok","TikTok","https://www.tiktok.com/@beachplease"],
      ["youtube","YouTube","https://www.youtube.com/@BEACHPLEASEfestival"],["facebook","Facebook","https://www.facebook.com/beachpleasero"]],
    columns: [
      ["Festival",[["Bilete","https://tickets.beach-please.ro/en"],["Line-up","https://beach-please.ro/line-up"],["VIP","https://beach-please.ro/vip"],
        ["Camping","https://beach-please.ro/camping"],["Upgrade sau check-in","https://account.beach-please.ro/"]]],
      ["De știut",[["Cum ajungi","https://beach-please.ro/guide"],["Program autobuze","https://beach-please.ro/buses"],["Reguli","https://beach-please.ro/rules"],
        ["Întrebări frecvente","https://beach-please.ro/faq"],["Acord parental","https://beach-please.ro/parental-consent.pdf"]]],
      ["Descoperă",[["Aplicația Beach, Please!","https://beach-please.ro/get-the-app"],["Ediții anterioare","https://beach-please.ro/previous-editions"],
        ["Despre","https://beach-please.ro/about"],["Știri","https://beach-please.ro/news"],["Parteneri","https://beach-please.ro/partners"],["Nibiru","https://nibiru.net/"]]],
      ["Lucrează cu noi",[["Acreditare media","https://beach-please.ro/media-accreditation"],["Acreditare presă","https://beach-please.ro/press-accreditation"],
        ["Voluntari","https://beach-please.ro/volunteers"],["Persoane cu dizabilități","https://beach-please.ro/persoane-dizabilitati"]]],
    ],
    legal: [["Regulament","https://beach-please.ro/rules"],["Politica de confidențialitate","https://beach-please.ro/privacy"],
      ["Cookies","https://beach-please.ro/cookies"],["Politica de rambursare","https://beach-please.ro/refund-policy"]],
    copyright: "Copyright 2026 © Beach, Please! Festival",
  },
  nibiru: {
    logo: "NIBIRU",
    text: "Stațiunea NIBIRU din Costinești: festivaluri, concerte și promenada de lângă mare, deschise tot anul. Întrebări?",
    mail: "", contact: "https://nibiru.net/contact",
    social: [["youtube","YouTube","https://www.youtube.com/@NIBIRU.Universe"],["instagram","Instagram","https://www.instagram.com/nibiru.universe/"],
      ["tiktok","TikTok","https://www.tiktok.com/@nibiru"],["facebook","Facebook","https://www.facebook.com/people/Nibiru-Universe/61578988103775/"],
      ["linkedin","LinkedIn","https://www.linkedin.com/company/nibiruuniverse"]],
    columns: [
      ["Universul NIBIRU",[["Evenimente","https://nibiru.net/events"],["Promenada Nibiru","https://nibiru.net/promenada"],
        ["Nibiru Arena","https://nibiru.net/location/nibiru-arena"],["Berăria Nibiru","https://nibiru.net/location/the-beer-garden"]]],
      ["Despre NIBIRU",[["Despre","https://nibiru.net/despre"],["Întrebări frecvente","https://nibiru.net/intrebari-frecvente"],["Cum ajungi la Nibiru","https://nibiru.net/cum-ajungi"],
        ["Persoane cu dizabilități","https://nibiru.net/pers-dizabilitati"],["Știri","https://nibiru.net/noutati"]]],
      ["Contact",[["Contactează-ne","https://nibiru.net/contact"],["Business Contact","https://nibiru.net/contact/business"],["Cariere","https://nibiru.net/cariere"],
        ["Acreditare presă","https://presa.nibiru.net/"]]],
      ["Legal",[["Regulament oficial","https://nibiru.net/legal/regulament"],["Regulamente campanii","https://nibiru.net/legal/regulament-campanie"],
        ["Acord parental","https://nibiru.net/legal/acord-parental"],["ANPC","https://anpc.ro/"]]],
    ],
    legal: [["Politica de confidențialitate","https://nibiru.net/legal/politica-de-confidentialitate"],["Politica cookies","https://nibiru.net/legal/cookies"],
      ["Politica de returnare","https://nibiru.net/legal/politica-de-rambursare"]],
    copyright: "© 2026 Nibiru. Toate drepturile rezervate.",
  },
};

function renderFestivalFooter() {
  const fest = typeof pageFestival==="function" ? pageFestival() : { id:"beach_please" };
  const data = FOOTERS[fest.id] || FOOTERS.beach_please;
  const link = (label,href,extra="") => `<a href="${href}" target="_blank" rel="noopener"${extra}>${label}</a>`;
  /* The footer fills the whole screen at the end of the page: the festival's name (colours that keep flowing,
     like an RGB keyboard) with a short line and the two main actions; the four columns of official links; contact
     and socials on a strip of their own; then the legal rows at the very bottom. The panel is darker than the page
     but see-through, so the site's purple threads (comun/backdrop.js) keep running behind it and fade out at the end. */
  const contact = data.mail
    ? link(`${icon("mail",18)}<span><small>Scrie-ne</small><b>${esc(data.mail)}</b></span>`,"mailto:"+data.mail,' class="ft-contact-link"')
    : link(`${icon("mail",18)}<span><small>Scrie-ne</small><b>Contactează-ne</b></span>`,data.contact,' class="ft-contact-link"');
  nodes["festival-footer"].innerHTML = `
    <div class="ft">
      <div class="ft-inner">
        <div class="ft-hero">
          <div>
            <p class="ft-kicker">Ne vedem la festival</p>
            <p class="ft-word" data-text="${esc(data.logo)}">${esc(data.logo)}</p>
            <p class="ft-text">${esc(data.text.replace(/\s*Întrebări\?\s*$/,""))}</p>
          </div>
          <div class="ft-hero-actions">
            <button type="button" class="primary-button" data-nav="shop">${icon("ticket",16)}Bilete</button>
            <button type="button" class="secondary-button" data-nav="program">${icon("calendar",16)}Programul serii</button>
          </div>
        </div>
        <nav class="ft-columns" aria-label="Linkuri ${esc(data.logo)}">${data.columns.map(([title,links])=>`
          <div><h3>${title}</h3><ul>${links.map(([label,href])=>`<li>${link(label,href)}</li>`).join("")}</ul></div>`).join("")}</nav>
        <div class="ft-contact">
          ${contact}
          <div class="ft-social"><small>Urmărește-ne</small>${data.social.map(([symbol,label,href])=>`<a href="${href}" target="_blank" rel="noopener" aria-label="${label}">${icon(symbol,18)}</a>`).join("")}</div>
        </div>
        <div class="ft-end">
          <div class="ft-legal">
            <span>${esc(data.copyright)}</span>
            ${data.legal.map(([label,href])=>link(label,href)).join("")}
            <span class="ft-eps">Ticketing powered by ${link("Event Platform Systems","https://event-platform-systems.ro/")}</span>
          </div>
          <div class="ft-bottom">
            <div class="ft-badges">${link("Soluționarea alternativă a litigiilor","https://anpc.ro/ce-este-sal/",' class="ft-badge"')}${link("Soluționarea online a litigiilor","https://ec.europa.eu/consumers/odr",' class="ft-badge"')}</div>
            <p class="ft-made"><i aria-hidden="true"></i>Făcut de români care au crezut că se poate.</p>
            <button type="button" class="text-button ft-top-link" data-action="scroll-to-section" data-value="festival-entry-title">Înapoi sus <span aria-hidden="true">↑</span></button>
          </div>
        </div>
      </div>
    </div>`;
}

function renderSecondary() {
  if (state.page==="memories") {
    nodes["secondary-content"].innerHTML = `<section class="secondary-section"><div class="section-head"><h2>${icon("calendar")}Cine a cântat · ${archiveDays[state.archiveDay]}</h2>
      <div class="segment archive-days" role="group" aria-label="Alege ziua">${Object.entries(archiveDays).map(([key,label])=>`<button type="button" data-action="archive-day" data-value="${key}" aria-pressed="${key===state.archiveDay}">${label.split(",")[0]}<small>${label.split(", ")[1]}</small></button>`).join("")}</div></div>
      <div class="archive-grid">${Object.keys(stages).map(stage=>`<button type="button" class="archive-card" data-place="${stage}" style="--tone:${festivalPlaces[stage]?.color}">
        <img src="${archiveFiles(stage)[0][1]}" alt="" loading="lazy"><span><strong>${stages[stage].name}</strong>
        <small>${archiveSets(stage,state.archiveDay).map(set=>set[0]).join(" · ") || "Fără concerte"}</small></span></button>`).join("")}</div></section>`;
    return;
  }
  if (state.role==="organizer") {
    nodes["secondary-content"].innerHTML = `${typeof orgSummary==="function" ? orgSummary() : ""}
      <section class="secondary-section" id="comparison" aria-labelledby="compare-heading"><div class="section-head"><h2 id="compare-heading" tabindex="-1">${icon("sliders")}Compară variantele</h2></div><div class="compare-details">${state.variants.map(variantCard).join("")}</div></section>
      <section class="secondary-section"><div class="section-head"><h2>${icon("signal")}Ocuparea zonelor</h2><label class="select-label demand-select">Flux public<select id="demand">${[["light","Redus"],["normal","Obișnuit"],["peak","De vârf"]].map(([id,label])=>`<option value="${id}" ${state.demand===id ? "selected" : ""}>${label}</option>`).join("")}</select></label></div><div class="show-grid">${Object.entries(zones).map(([id,zone])=>`<div class="stage-column"><h3>${zone.name}</h3>${occupancy(id)}${button("locate-zone","Vezi zona","text-button","map",id)}</div>`).join("")}</div></section>
      ${changesPanel()}
      <section class="secondary-section"><div class="section-head"><h2>${icon("calendar")}Programul pe scene</h2></div>${organizerSchedule()}</section>`;
    return;
  }
  /* Two things the rest of the page does not have: the surprise concert and the evening's memories. The program and the
     ticket have their own blocks. */
  const fest = typeof pageFestival==="function" ? pageFestival() : { base:"assets/macheta-bp/" };
  const photos = [fest.base+"img/entrance-front.webp","assets/festival-memories.webp",fest.base+"img/food_corner-front.webp","assets/orbit-memory.webp"];
  nodes["secondary-content"].innerHTML = `<div class="festival-guide guide-duo">
    ${surprisePanel()}
    <section class="feature-panel guide-memories" aria-labelledby="gm-title">
      <div class="guide-label">${icon("camera",17)} Seara voastră</div>
      <h2 id="gm-title">Harta <em>amintirilor.</em></h2>
      <p>Pozele grupului, piesele salvate și drumul vostru prin festival, pe machetă.</p>
      <div class="gm-stack" aria-hidden="true">${photos.map((photo,index)=>`<img src="${photo}" alt="" loading="lazy" style="--i:${index}" onerror="this.remove()">`).join("")}</div>
      <button type="button" class="secondary-button" data-nav="memories">${icon("camera",16)}Deschide amintirile</button>
    </section>
  </div>`;
}
