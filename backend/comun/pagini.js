"use strict";

/* Ajutoare comune paginilor: festivalul ales în header (pageFestival), starea paginilor Program / Amintiri,
   starea paginilor Artiști / Ghid și funcțiile de escape pentru HTML. */

const pageState = { show:"", moment:"main", memView:"feed", archiveStage:"main" };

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
