"use strict";

/* Ajutoare comune paginilor: festivalul ales în header (pageFestival), starea paginilor Program / Amintiri,
   starea paginilor Artiști / Ghid și funcțiile de escape pentru HTML. */

const pageState = { show:"", archiveStage:"main" };

/* The festival picked in the header, and where its places sit on its model (x/y in % of the model photo). */
function pageFestival() {
  let id = "beach_please";
  try { id = localStorage.getItem("vibesync-festival") || id; } catch {}
  return id==="nibiru"
    ? { id, name:"NIBIRU", base:"assets/macheta-nibiru/", main:{ x:54, y:61, label:"NIBIRU Arena", place:"arena" },
        second:{ x:77, y:19, label:"Central Stage", place:"deck" },
        spots:{ gate:[88.5, 76.3], food:[38, 28], wheel:[31, 14], gateText:"la poarta cu astronautul",
          gateWhere:"Poarta cu astronautul, în colțul de sud-est al machetei." } }
    : { id:"beach_please", name:"Beach, Please!", base:"assets/macheta-bp/", main:{ x:23, y:67, label:"Beach, Please! Stage", place:"main" },
        second:{ x:78, y:19, label:"Essence Stage", place:"orbit" },
        spots:{ gate:[88, 76], food:[56, 31], wheel:[31, 15], gateText:"la poarta Fast Lane",
          gateWhere:"Poarta Fast Lane, în colțul de jos-dreapta al machetei, spre strada Henri Coandă." } };
}

const pageEsc = value => String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

const infoState = { tab:"acces", artistDay:"", artistStage:"all", artistGenre:"all", faqQuery:"", faqGroup:"all", faqOpen:"", newsTag:"all", parking:"" };

const infoEsc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

const accEsc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

/* O imagine pusă într-o variabilă CSS (style="--img:…") trebuie dată cu adresa completă: altfel browserul o caută lângă
   fișierul CSS care o folosește (de exemplu frontend/cont/assets/…), nu lângă pagină. */
const cssUrl = path => `url('${new URL(path, document.baseURI).href}')`;

/* Titlul și rândul de sub titlu ale fiecărei pagini a participantului: aceleași pe site (interfata.js, renderIntro)
   și pe telefon (telefon/mobile.js). Partea evidențiată e în <span> sau <em>. */
/* Rândul mic de deasupra titlului: festivalul ales și locul lui. */
const PAGE_EYEBROW = (typeof festivalModel !== "undefined" && festivalModel.festival === "nibiru" ? "NIBIRU" : "Beach, Please!") + " · Costinești";
/* Numele și zilele festivalului ales (Beach, Please! sau NIBIRU), din festivalModel: biletul nu mai scrie Beach, Please!
   când e ales NIBIRU. Ex.: „7–11 iulie 2027 · Day 0–Day 4”. */
function festivalDates() {
  const days = festivalModel.days, first = days[0], last = days[days.length-1];
  const month = first.date.split(" ")[1]===last.date.split(" ")[1];
  return (month ? first.date.split(" ")[0]+"–"+last.date : first.date+" – "+last.date)+" "+festivalModel.year+" · "+first.label+"–"+last.label;
}
const festivalName = () => festivalModel.festival==="nibiru" ? "NIBIRU" : "Beach, Please!";
function pageIntro(page) {
  const dayChip = `<span class="pg-day">${festivalModel.dayName().split(" · ").map((part, index)=>index ? `<em>${part}</em>` : `<b>${part}</b>`).join("")}</span>`;
  const stageCount = Object.keys(festivalModel.stages).length;
  const week = typeof festivalWeek!=="undefined" ? festivalWeek : null;
  const offers = typeof ticketOffers!=="undefined" ? ticketOffers : null;
  const pages = {
    map: ["Harta <em>festivalului</em>", "Alege o scenă sau pornește în tur."],
    program: ["Programul <span>festivalului</span>", `${dayChip}<span class="pg-day-meta">${stageCount} scene</span>`],
    ticket: ["Biletul <span>meu</span>", festivalName()+" · "+festivalDates()],
    memories: ["Harta <span>amintirilor</span>", ""],
    artists: [week ? week.heading : "Artiștii <span>festivalului</span>",
      week ? `<span class="pg-day"><b>${week.kind}</b><em>${week.range}</em></span><span class="pg-day-meta">${week.count} de artiști · ${stageCount} scene</span>` : ""],
    shop: ["Alege-ți <span>biletul</span>",
      offers ? `<span class="pg-day"><b>${offers.pass.label}</b><em>${offers.pass.when.split(" · ")[0]}</em></span><span class="pg-day-meta">sau ${offers.day.label.toLowerCase()} · plata în 8 rate fără dobândă</span>` : ""],
    guide: ["Ghidul <span>festivalului</span>", ""],
    account: ["Contul <span>meu</span>", "Biletele, brățara cashless, comenzile și notificările tale"],
  };
  const [heading, subtitle] = pages[page] || pages.map;
  return { eyebrow: PAGE_EYEBROW, heading, subtitle };
}

/* The model photo of a stage, for the festival picked in the header (pageFestival knows where its pictures are). */
function stageImage(id) {
  const fest = pageFestival();
  const names = fest.id==="nibiru"
    ? { main:"lawn_tent", orbit:"space_theatre", neon:"hype_play", deck:"central_stage", arena:"arena", chevron:"beer_garden" }
    : { main:"main_stage", orbit:"space_theatre", neon:"hype_play", deck:"essence_stage", arena:"arena", chevron:"music_spots" };
  return fest.base+"img/"+(names[id] || "master")+"-front.webp";
}
