"use strict";

/* Pagina Ghid: cum ajungi (harta de acces), autobuze, camping, VIP, reguli, siguranță (SOS), întrebări, știri, contact. */

const INFO_TABS = [
  ["acces","Cum ajungi","route"], ["autobuze","Program autobuze","clock"], ["camping","Camping","tree"], ["vip","VIP","crown"], ["reguli","Ce trebuie să știi","check"], ["siguranta","Siguranță","alert"],
  ["faq","Întrebări frecvente","bell"], ["stiri","Știri","layers"], ["contact","Contact","mail"],
];

/* ------------------------------ Ghid ------------------------------ */
/* The access map of each festival, after the official NIBIRU 2026 map (nibiru.net/harta, 2D view) — the same place for
   both festivals: DN39 on the west edge, then the Costinești–Constanța railway; between them, to the north-west, the one
   festival parking (sectors P1–P4) with the bus stop and the heliport; a guarded crossing over the railway to the north-west
   gate; the camping to the north; Costinești station and the taxis to the south-west; the village and the south-east gate
   to the south; Emil Costinescu street, the beach and the sea to the east. Maps, close-ups and clips were made in Claude
   chat (assets/access/manifest.json); x/y are % of each festival's access.webp. Places, prices and occupancy are demo.
   `media` = the close-up photo and clip in assets/access/ (gates have one per festival). */
const accessPoints = (fest, gate) => [
  { id:"bus", label:"Autobuze și heliport", icon:"route", media:"b_bus_heli", ...gate.bus, text:"Autobuzele festivalului și shuttle-ul de la aeroport opresc aici, lângă parcare. Heliportul e chiar alături." },
  { id:"crossing", label:"Trecerea peste calea ferată", compact:true, icon:"route", media:"c_crossing", ...gate.crossing, text:"Pasajul pietonal păzit dintre parcare și poarta de nord-vest. Două minute până la poartă." },
  { id:"gateNW", label:"Poarta de nord-vest", icon:"door", media:"h_gate_nw_"+fest, ...gate.nw, text:"Intrarea dinspre parcare, autobuze și heliport: aici îți scanezi biletul și primești brățara." },
  { id:"train", label:"Gara Costinești", icon:"clock", media:"d_station", ...gate.train, text:"Trenurile de vară din București opresc aici, lângă calea ferată, în sud-vest. ≈ 12 minute pe jos până la poarta de nord-vest." },
  { id:"taxi", label:"Taxi · Kiss & Ride", icon:"compass", media:"e_taxi", ...gate.taxi, text:"Oprirea pentru taxi și ride-share, în fața gării. Noaptea, mașinile așteaptă aici în coloană." },
  { id:"camp", label:"Camping", icon:"tree", media:"f_camping", ...gate.camp, text:"Campingul, în nordul festivalului, la est de calea ferată, cu drum direct spre scene." },
  { id:"beach", label:"Strada Emil Costinescu și plaja", icon:"water", media:"g_beach", ...gate.beach, text:"La est de festival: strada Emil Costinescu, apoi plaja și Marea Neagră." },
  { id:"gateSE", label:"Poarta de sud-est", icon:"door", media:"i_gate_se_"+fest, ...gate.se, text:"Intrarea dinspre satul Costinești și strada Henri Coandă, aproape de plajă." },
];

const accessParking = pos => [
  { id:"p1", name:"P1 · Nord", places:900, used:84, price:"50 lei / zi", walk:"9 min, pe trecerea peste calea ferată", note:"Primul sector al parcării, lângă DN39. Se umple primul: vino înainte de 18:00.", ...pos.p1, c:"#9143ea" },
  { id:"p2", name:"P2 · Centru", places:1100, used:63, price:"50 lei / zi", walk:"7 min, pe trecerea peste calea ferată", note:"Sectorul din mijlocul parcării, cel mai mare.", ...pos.p2, c:"#5dffb0" },
  { id:"p3", name:"P3 · Sud", places:800, used:41, price:"50 lei / zi", walk:"5 min până la poarta de nord-vest", note:"Lângă stația de autobuz și heliport. Bun dacă pleci noaptea.", ...pos.p3, c:"#67e5dc" },
  { id:"p4", name:"P4 · Acces facil", places:120, used:30, price:"gratuit cu legitimație", walk:"2 min, chiar lângă trecere", note:"Locuri pentru persoane cu dizabilități, lângă trecerea spre poarta de nord-vest, cu rampă și asistență.", ...pos.p4, c:"#ffd181" },
];

const ACCESS = {
  beach_please: {
    parking: accessParking({ p1:{x:23.1,y:10}, p2:{x:21.6,y:19.5}, p3:{x:20,y:29.4}, p4:{x:30,y:22.5} }),
    points: accessPoints("bp", { bus:{x:21.9,y:45.4}, crossing:{x:35.6,y:38}, nw:{x:43,y:28}, train:{x:19.4,y:70.8},
      taxi:{x:23.8,y:80.8}, camp:{x:60,y:17.7}, beach:{x:87.5,y:53}, se:{x:79.5,y:70.4} }),
  },
  nibiru: {
    parking: accessParking({ p1:{x:25,y:11}, p2:{x:22.8,y:22.8}, p3:{x:20,y:32.7}, p4:{x:30,y:23.5} }),
    points: accessPoints("nb", { bus:{x:21.2,y:44.2}, crossing:{x:34,y:39}, nw:{x:42.5,y:29}, train:{x:20.3,y:70.8},
      taxi:{x:24.4,y:78.5}, camp:{x:59,y:16.6}, beach:{x:87.5,y:53}, se:{x:81.9,y:68.1} }),
  },
};

let PARKING = ACCESS.beach_please.parking;

let ACCESS_POINTS = ACCESS.beach_please.points;

const ARRIVALS = [
  { icon:"route", title:"Cu mașina", time:"≈ 2 h 30 min din București", text:"Autostrada A2 până la Constanța, apoi DN39 spre Mangalia. Ieși la Costinești și urmează indicatoarele VibeSync spre parcările P1–P4." },
  { icon:"bus", title:"Cu autobuzul festivalului", time:"din 20 în 20 de minute", text:"Linii din Constanța, Eforie și Mangalia–Olimp opresc la terminalul festivalului, la 3 minute de Intrarea A. Vezi programul în tab-ul următor." },
  { icon:"clock", title:"Cu trenul", time:"≈ 3 h 40 min din București Nord", text:"Trenurile de vară opresc în gara Costinești. De la gară sunt 12 minute pe jos pe aleea luminată, sau shuttle gratuit." },
  { icon:"compass", title:"Cu avionul", time:"OTP sau Constanța (CND)", text:"Din aeroportul Otopeni pleacă shuttle-ul festivalului de mai multe ori pe zi. Din aeroportul Constanța faci ≈ 45 de minute cu taxiul." },
];

const BUS_LINES = [
  { id:"L1", name:"Constanța Gară ↔ Festival", color:"#9143ea", every:20, first:"12:00", last:"23:40", back:"până la 05:00, din 15 în 15 min", stops:["Constanța Gară","Tomis Mall","Agigea","Eforie Nord","Terminal Festival"], duration:45 },
  { id:"L2", name:"Mangalia ↔ Olimp ↔ Festival", color:"#5dffb0", every:25, first:"13:00", last:"23:30", back:"până la 04:30, din 20 în 20 min", stops:["Mangalia","Saturn","Venus","Olimp","Terminal Festival"], duration:35 },
  { id:"L3", name:"Eforie Sud ↔ Festival", color:"#ffd181", every:15, first:"14:00", last:"00:00", back:"până la 05:00, din 15 în 15 min", stops:["Eforie Sud","Tuzla","Terminal Festival"], duration:20 },
  { id:"OTP", name:"Shuttle Aeroport Otopeni", color:"#c98bff", fixed:["08:00","10:00","12:00","14:00","16:00","18:00","20:00"], back:"retur zilnic la 11:00 și 15:00", stops:["Aeroport OTP","București Nord","Terminal Festival"], duration:230 },
];

const CAMPING = [
  { icon:"tree", photo:"assets/extra/camp_own.webp", name:"Cort propriu", price:"249 lei / 5 nopți", text:"Locul tău în zona de corturi, acces la dușuri, toalete și încărcare de telefoane." },
  { icon:"door", photo:"assets/extra/camp_ready.webp", name:"Cort montat", price:"549 lei / 2 persoane", text:"Te așteaptă montat, cu saltele și lumină. Vii doar cu sacul de dormit." },
  { icon:"crown", photo:"assets/extra/camp_glamping.webp", name:"Glamping", price:"1.290 lei / 2 persoane", text:"Cort mare cu pat, priză, covor și terasă proprie, lângă barul campingului." },
];

/* Ce găsești în camping: [iconiță, ce, un rând de detaliu]. */
const CAMP_FACILITIES = [
  ["clock","Check-in de la 12:00","Cu biletul de camping și brățara"], ["water","Dușuri calde","Apă caldă non-stop, 60 de cabine"],
  ["check","Toalete curate","Curățate non-stop, cu apă și săpun"], ["food","Bar și mic-dejun","Cafea de la 08:00, mic-dejun până la 12:00"],
  ["signal","Încărcare telefoane","Prize gratuite și power bank-uri de închiriat"], ["bookmark","Dulapuri cu cheie","Pentru acte, bani și electronice"],
  ["eye","Pază 24/7","Echipe de pază și camere în toată zona"], ["cross","Punct medical","Deschis toată noaptea, lângă intrare"],
  ["route","Parcare păzită","Lângă camping, cu brățara de camping"], ["bell","Liniște 05:00–10:00","În zona de corturi, ca să poți dormi"],
];
/* Cum ajungi: celelalte variante, sub cele patru mari. */
const ARRIVAL_EXTRAS = [
  ["compass","Taxi și ride-share","Kiss & Ride, lângă terminalul de autobuze, toată noaptea"], ["tree","Biciclete și trotinete","400 de locuri gratuite lângă Intrarea A"],
  ["door","Acces facil","Poartă dedicată și asistență, lângă P4"], ["route","Pe jos din Costinești","12 minute din gară, pe aleea luminată"],
];

const VIP_TIERS = [
  { name:"VIP", price:"1.499 lei", color:"#c98bff" },
  { name:"Ultra VIP", price:"1.999 lei", color:"#7fd3ff" },
  { name:"Ultra VIP + Golden Circle", price:"2.799 lei", color:"#ffd181" },
];

const VIP_FEATURES = [
  ["Intrare pe Fast Lane", 1, 1, 1],
  ["Platformă ridicată cu vedere la scenă", 1, 1, 1],
  ["Baruri și toalete private", 1, 1, 1],
  ["Masă rezervabilă", 0, 1, 1],
  ["Băuturi de bun venit", 0, 1, 1],
  ["Acces în Golden Circle", 0, 0, 1],
  ["Parcare dedicată", 0, 1, 1],
];

const RULES = [
  { icon:"user", photo:"master", stat:"14+", title:"Vârsta minimă", text:"Intrarea e permisă de la 14 ani. Sub 15 ani, doar însoțit de un părinte sau tutore care are și el bilet, cu acordul semnat." },
  { icon:"ticket", photo:"assets/extra/entry_check.webp", stat:"1 brățară", title:"Biletul și brățara", text:"Biletul se schimbă la intrare pe o brățară personală. Brățara rămâne pe mână toată perioada festivalului; dacă o tai, nu mai e valabilă." },
  { icon:"wallet", photo:"assets/extra/cashless.webp", stat:"0 lei cash", title:"Plata cu brățara", text:"Încarci brățara online sau la punctele de încărcare. Banii rămași se pot rambursa din cont după festival." },
  { icon:"cross", photo:"assets/extra/medical.webp", stat:"SOS", title:"Prim ajutor", text:"Puncte medicale lângă fiecare intrare și un spital de campanie lângă zona VIP. Butonul SOS din site trimite echipa la tine." },
  { icon:"eye", photo:"assets/extra/info_point.webp", stat:"24/7", title:"Siguranță", text:"Control la intrare pentru toată lumea. Camere și echipe de pază în toate zonele, puncte de întâlnire marcate pe hartă." },
  { icon:"tree", photo:"assets/extra/water.webp", stat:"Apă gratuită", title:"Festival curat", text:"Pahare reutilizabile cu garanție, puncte de reciclare la fiecare bar și apă potabilă gratuită la fântânile marcate." },
];

const ALLOWED = [["water","Sticle de plastic goale (le umpli la fântâni)"], ["signal","Power bank până la 20.000 mAh"], ["sparkle","Cremă de soare (fără spray)"], ["layers","Rucsac mic, până la format A4"], ["cross","Medicamente personale, cu rețeta"], ["camera","Aparat foto compact"]];

const FORBIDDEN = [["alert","Sticlă și doze de aluminiu"], ["food","Băuturi și mâncare din afară"], ["alert","Obiecte ascuțite și spray-uri"], ["camera","Drone, selfie stick, trepiede"], ["sparkle","Artificii și lasere"], ["water","Umbrele mari și scaune pliante"]];

/* The way in, step by step, drawn on the "Ce trebuie să știi" tab. */
const ENTRY_STEPS = [["eye","Control la intrare","Rucsac mic, fără obiecte interzise"], ["ticket","Arăți biletul","QR-ul din cont sau tipărit"], ["hand","Primești brățara","O porți tot festivalul"], ["door","Ești înăuntru","Încarcă brățara și mergi la scene"]];

const FAQ_ICONS = { "Bilete":"ticket", "Acces":"door", "Cashless":"wallet", "Transport":"route", "Camping":"tree", "Siguranță":"cross", "Accesibilitate":"user", "Minori":"users", "Obiecte pierdute":"eye" };

const FAQ = [
  ["Bilete", "Pot schimba numele de pe bilet?", "Da. În primele 7 zile de la cumpărare schimbi numele gratuit din cont. După aceea schimbarea costă o taxă mică."],
  ["Bilete", "Pot face upgrade de la General Access?", "Da, din pagina Biletul meu sau din cont. Plătești doar diferența de preț, iar brățara se actualizează automat."],
  ["Bilete", "Pot plăti biletul în rate?", "Da, abonamentele se pot plăti în rate fără dobândă, cu un cont creat pe site."],
  ["Bilete", "Se returnează biletele?", "Biletele nu se returnează, cu excepția cazului în care festivalul e anulat. Le poți însă transfera unui prieten din cont."],
  ["Acces", "De la ce oră se deschid porțile?", "Porțile se deschid la 16:00. Coada e cea mai scurtă în prima oră și după ora 21:00."],
  ["Acces", "Pot ieși și reintra?", "Da, o dată pe zi, până la ora 22:00, cu brățara scanată la ieșire."],
  ["Acces", "Ce intrare folosesc?", "Biletul îți arată intrarea recomandată. Fast Lane e pentru General Access Plus, Golden Circle și VIP."],
  ["Cashless", "Cum încarc brățara?", "Online, din cont, sau la punctele de încărcare de lângă intrări. Poți plăti cu cardul sau cash."],
  ["Cashless", "Ce fac cu banii rămași pe brățară?", "Ceri rambursarea din cont, în cele 14 zile de după festival. Banii vin înapoi pe card."],
  ["Transport", "Unde parchez?", "În parcările P1–P4 de lângă festival. Vezi tab-ul Cum ajungi pentru locurile libere și distanțe."],
  ["Transport", "Există autobuze noaptea?", "Da, liniile festivalului circulă până la 04:30–05:00, din 15 în 15 sau din 20 în 20 de minute."],
  ["Camping", "Unde e campingul?", "La 200 de metri de porți, cu dușuri, toalete, bar, zonă de încărcare a telefoanelor și parcare păzită."],
  ["Camping", "Pot aduce cortul meu?", "Da, sau poți închiria un cort montat deja, cu saltele, la check-in."],
  ["Siguranță", "Ce fac dacă mă pierd de grup?", "Mergi la cel mai apropiat punct de întâlnire marcat pe hartă sau apasă SOS și alege „M-am pierdut de grup”."],
  ["Siguranță", "Ce fac dacă cineva se simte rău?", "Apasă SOS în site sau anunță cel mai apropiat membru al echipei. Echipa medicală vine la locul tău."],
  ["Accesibilitate", "Există acces pentru persoane cu dizabilități?", "Da: parcarea P4, poartă dedicată, platformă cu vedere la scena principală, toalete adaptate și asistență la cerere."],
  ["Minori", "De la ce vârstă pot veni copiii?", "De la 14 ani. Sub 15 ani doar cu un părinte sau tutore cu bilet și acordul semnat la intrare."],
  ["Obiecte pierdute", "Am pierdut ceva. Unde întreb?", "La punctul Lost & Found de lângă Intrarea A sau din formularul de contact, categoria Obiecte pierdute."],
];

/* Știrile, separate pe festival, după cum arată secțiunile oficiale (beach-please.ro/news, nibiru.net/noutati): anunțuri de
   artiști, bilete, ghiduri și culise. Primul e articolul mare de sus. [id, categorie, dată, titlu, un rând, text, poză]
   Poza: un nume din macheta festivalului („main_stage”) sau o cale din assets. Textele sunt scrise pentru demo. */
const NEWS_BY_FESTIVAL = {
  beach_please: [
    ["n1", "Line-up", "2 aprilie 2027", "Don Toliver și Tyla închid Beach, Please! 2027", "Ultima seară a festivalului are doi headlineri pe scena principală.",
      "Don Toliver urcă pe Beach, Please! Stage în ultima seară, iar Tyla cântă înaintea lui. Seara de închidere se termină cu artificii deasupra mării.", "main_stage"],
    ["n2", "Line-up", "26 februarie 2027", "Yeat revine la Beach, Please!", "", "Yeat e headlinerul din Day 2, după ce a fost unul dintre cele mai așteptate concerte ale edițiilor trecute.", "hype_play"],
    ["n3", "Bilete", "19 februarie 2027", "Actualizări de line-up și o nouă creștere de preț", "", "Abonamentele trec în faza următoare de preț. Biletele cumpărate deja rămân la prețul plătit.", "entrance"],
    ["n4", "Line-up", "26 ianuarie 2027", "Playboi Carti, confirmat pentru Day 1", "", "Playboi Carti deschide seria de headlineri internaționali, în prima seară mare a festivalului.", "essence_stage"],
    ["n5", "Line-up", "11 decembrie 2026", "Future și Quavo, în aceeași seară", "", "Day 3 aduce pe scena principală doi dintre cei mai importanți artiști ai trap-ului american.", "arena"],
    ["n6", "Bilete", "11 iunie 2027", "Biletele de o zi sunt disponibile", "", "Poți veni doar în seara artistului tău preferat: biletele de o zi se cumpără din pagina Bilete.", "space_theatre"],
    ["n7", "Camping", "30 mai 2027", "Campingul oficial, refăcut de la zero", "", "Zona de corturi e mai mare, cu dușuri noi, bar, încărcare de telefoane și pază non-stop.", "assets/extra/camp_glamping.webp"],
    ["n8", "Siguranță", "7 iulie 2027", "The Safe Zone, locul de liniște al festivalului", "", "Un spațiu calm, cu echipă de sprijin, apă și loc de odihnă, deschis în fiecare seară lângă punctul medical.", "assets/extra/medical.webp"],
    ["n9", "Bilete", "3 noiembrie 2026", "Black Friday: cele mai mari reduceri ale anului", "", "Abonamentele au avut cel mai mic preț al anului, doar câteva zile, pe site-ul oficial.", "fun_park"],
  ],
  nibiru: [
    ["n1", "News", "20 aprilie 2027", "Sezonul NIBIRU 2027 începe pe 24 iunie", "Peste 70 de zile de festivaluri, concerte și promenadă la Costinești, până pe 5 septembrie.",
      "Al doilea sezon NIBIRU ține de la 24 iunie la 5 septembrie 2027, cu festivaluri în fiecare weekend, concerte la Berărie și promenada deschisă zilnic.", "arena"],
    ["n2", "Line-up", "12 martie 2027", "Galaxia Festival: Ozuna și Armin van Buuren", "", "Galaxia Festival are două seri la NIBIRU Arena, pe 24 și 25 iulie, cu Ozuna și Armin van Buuren ca headlineri.", "central_stage"],
    ["n3", "Line-up", "4 martie 2027", "Nebula X aduce Black Coffee și Solomun", "", "Festivalul de muzică electronică are două nopți la NIBIRU Arena, pe 22 și 23 iulie.", "hype_play"],
    ["n4", "Line-up", "18 februarie 2027", "Rock Days: Vița de Vie, Phoenix și Holograf", "", "Pe 20 iulie, toate scenele NIBIRU sunt pentru rock, de la Lawn Tent la Berărie.", "lawn_tent"],
    ["n5", "News", "10 septembrie 2026", "Primul sezon NIBIRU, în cifre", "", "53 de zile, peste 350 de evenimente, 500 de artiști și peste două milioane de vizitatori la Costinești.", "beach"],
    ["n6", "News", "5 iunie 2027", "Promenada, cu intrare de 1 leu", "", "Pentru o zi la alegere din sezon, intrarea pe Promenadă costă 1 leu, doar pe site-ul oficial.", "fashion_street"],
    ["n7", "Guidelines", "1 iunie 2027", "Cum ajungi la NIBIRU", "", "Autobuze din Constanța, Eforie și Mangalia, trenul până în gara Costinești și parcări lângă porți.", "entrance"],
    ["n8", "Guidelines", "28 mai 2027", "Ce poți aduce în orașul-festival", "", "Rucsac mic, sticle de plastic goale, cremă de soare și power bank. Sticla și dozele rămân acasă.", "assets/extra/entry_check.webp"],
    ["n9", "Behind the scenes", "15 mai 2027", "În culisele Berăriei NIBIRU", "", "Cum se pregătește în fiecare seară cea mai mare berărie de pe litoral, de la scenă la terasă.", "beer_garden"],
  ],
};
/* Culoarea fiecărei categorii (eticheta și linia de pe card) și timpul de citire, după lungimea textului. */
const NEWS_COLORS = { "Line-up":"#b788ec", "Bilete":"#ffd181", "Camping":"#67e5dc", "Siguranță":"#ffb86b", "News":"#8adcff", "Guidelines":"#86eac1", "Behind the scenes":"#f1c573" };
const newsList = fest => (NEWS_BY_FESTIVAL[fest.id] || NEWS_BY_FESTIVAL.beach_please)
  .map(([id, tag, date, title, lead, text, photo]) => ({ id, tag, date, title, lead, text, color:NEWS_COLORS[tag] || "#b788ec",
    read:Math.max(2, Math.round((title+" "+lead+" "+text).split(/\s+/).length/14)),
    photo:photo.startsWith("assets/") ? photo : fest.base+"img/"+photo+"-front.webp" }));

const CONTACTS = [
  { cat:"participant", icon:"user", title:"Suport participanți", text:"Bilete, brățară, acces, orice întrebare din timpul festivalului.", time:"răspuns în ≈ 15 min" },
  { cat:"participant", icon:"wallet", title:"Bilete și rambursări", text:"Nume pe bilet, upgrade, rate, rambursarea soldului cashless.", time:"răspuns în 24 h" },
  { cat:"partner", icon:"sparkle", title:"Parteneri și business", text:"Spații de închiriat, activări de brand, sponsorizări.", time:"răspuns în 2 zile" },
  { cat:"press", icon:"camera", title:"Presă și acreditări", text:"Acreditări foto-video, interviuri, materiale de presă.", time:"răspuns în 24 h" },
  { cat:"artist", icon:"music", title:"Artiști și booking", text:"Propuneri de artiști, rider tehnic, logistică pentru artiști.", time:"răspuns în 3 zile" },
  { cat:"volunteer", icon:"users", title:"Voluntari și cariere", text:"Ture de voluntariat, joburi sezoniere în echipele festivalului.", time:"răspuns în 2 zile" },
  { cat:"vendor", icon:"food", title:"Vendori și standuri", text:"Locuri de mâncare și băuturi, magazine, standuri pop-up.", time:"răspuns în 2 zile" },
];

function infoAccessMap() {
  const fest = typeof pageFestival==="function" ? pageFestival() : { base:"assets/macheta-bp/" };
  const image = fest.base+"img/access.webp";
  const point = ACCESS_POINTS.find(item => item.id===infoState.parking);
  return `<div class="inf-access">
    <div class="inf-access-map"><img src="${image}" alt="Macheta festivalului cu parcările, terminalul de autobuze, taxi, gara și porțile">
      ${ACCESS_POINTS.map(item => `<button type="button" class="inf-pin is-point${item.compact ? " is-compact" : ""}${infoState.parking===item.id ? " is-on" : ""}" data-info="parking" data-id="${item.id}" style="left:${item.x}%;top:${item.y}%" aria-label="${item.label}">${icon(item.icon,13)}<span>${item.label}</span></button>`).join("")}
      ${PARKING.map(lot => `<button type="button" class="inf-pin${infoState.parking===lot.id ? " is-on" : ""}" data-info="parking" data-id="${lot.id}" style="left:${lot.x}%;top:${lot.y}%;--c:${lot.c}"><b>${lot.name.split(" ")[0]}</b></button>`).join("")}
      ${point ? `<p class="inf-map-note">${icon(point.icon,15)}<span><b>${point.label}</b>${point.text}</span></p>` : ""}
    </div>
  </div>`;
}

/* A click on a parking or a place: it lights up on the map and in the list, and the drawer opens with a close-up of
   that spot on the 3D map and what to know about it. */
function markAccess(id) {
  document.querySelectorAll('[data-info="parking"]').forEach(item => item.classList.toggle("is-on", item.dataset.id===id));
}

function openAccess(id) {
  const fest = typeof pageFestival==="function" ? pageFestival() : { base:"assets/macheta-bp/" };
  const lot = PARKING.find(item => item.id===id);
  const point = ACCESS_POINTS.find(item => item.id===id);
  const place = lot || point;
  if (!place) return;
  /* The place's own film on the model (parkings share the parking's), with the spot on the access map beside it. */
  const media = lot ? "a_parking" : place.media;
  const where = `<div class="inf-zoom${media ? " is-small" : ""}" style="--img:${cssUrl(`${fest.base}img/access.webp`)};--x:${place.x}%;--y:${place.y}%;--c:${lot ? lot.c : "#b788ec"}"><i></i></div>`;
  const zoom = media ? `<figure class="inf-clip">
      <video src="assets/access/${media}.mp4" poster="assets/access/${media}.webp" autoplay muted loop playsinline preload="auto" aria-label="Clip: ${infoEsc(lot ? "parcarea festivalului" : place.label)}"></video>
      <figcaption>${icon("play",12)} Pe machetă</figcaption>${where}</figure>` : where;
  if (lot) {
    const free = Math.round(lot.places*(100-lot.used)/100);
    openDialog("Parcare · "+fest.name, infoEsc(lot.name), `${zoom}
      <dl class="inf-facts"><div><dt>Locuri libere</dt><dd>${count(free)} din ${count(lot.places)}</dd></div><div><dt>Preț</dt><dd>${lot.price}</dd></div>
        <div><dt>Până la poartă</dt><dd>${lot.walk}</dd></div><div><dt>Ocupare</dt><dd>${lot.used}%</dd></div></dl>
      <div class="inf-lot-bar" style="--c:${lot.c};--fill:${lot.used}%"><i></i></div>
      <p class="detail-copy" style="margin-top:12px">${lot.note}</p>
      ${dialogActions(button("close-dialog","Închide","secondary-button"))}`, false, true);
  } else {
    openDialog("Pe harta de acces · "+fest.name, infoEsc(point.label), `${zoom}<p class="detail-copy">${point.text}</p>
      ${dialogActions(button("close-dialog","Închide","secondary-button"))}`, false, true);
  }
}

/* Întrebările frecvente: toate, apoi cele din subiectul ales și care se potrivesc cu căutarea. */
const faqAll = () => FAQ.map((item, index) => ({ group:item[0], q:item[1], a:item[2], id:"f"+index }));
function faqListHtml() {
  const query = infoState.faqQuery.trim().toLowerCase();
  const items = faqAll().filter(item => (infoState.faqGroup==="all" || item.group===infoState.faqGroup) && (!query || (item.q+" "+item.a+" "+item.group).toLowerCase().includes(query)));
  return items.map((item, index) => `
        <details class="faq-item${index % 2 ? " is-right" : ""}" style="--i:${Math.min(index, 14)}"${infoState.faqOpen===item.id || query ? " open" : ""} data-id="${item.id}">
          <summary><span class="faq-tag">${icon(FAQ_ICONS[item.group] || "bell",13)}${infoEsc(item.group)}</span><b>${infoEsc(item.q)}</b><i aria-hidden="true"></i></summary>
          <p>${infoEsc(item.a)}</p></details>`).join("") || '<p class="inf-empty">Nu am găsit nimic. Scrie-ne din tab-ul Contact.</p>';
}
/* Alt subiect: doar lista se schimbă (pagina, subiectele și căutarea rămân pe loc). Rândurile vechi ies repede, lista își
   schimbă înălțimea lin, iar cele noi intră pe rând, din stânga și din dreapta. */
function faqSwap() {
  const list = document.querySelector(".faq-list");
  if (!list) return renderGuidePage();
  document.querySelectorAll(".faq-topic").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.id===infoState.faqGroup)));
  const from = list.getBoundingClientRect().height;
  list.closest(".faq")?.classList.remove("is-still");
  list.classList.add("is-leaving");
  setTimeout(() => {
    list.classList.remove("is-leaving");
    list.innerHTML = faqListHtml();
    const to = list.getBoundingClientRect().height;
    if (Math.abs(to-from)>2 && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      list.animate([{ height:from+"px", overflow:"hidden" }, { height:to+"px", overflow:"hidden" }], { duration:480, easing:"cubic-bezier(.16,.84,.24,1)" });
  }, 160);
}

const infoFeatures = list => `<div class="inf-feats" style="--cols:${list.length % 5===0 ? 5 : 4}">${list.map(([symbol, title, text], index) => `<article class="inf-feat" style="--i:${index}">
    <span class="inf-feat-icon">${icon(symbol,19)}</span><b>${title}</b><small>${text}</small></article>`).join("")}</div>`;

function renderGuidePage() {
  if (!INFO_TABS.some(([id]) => id===infoState.tab)) infoState.tab = INFO_TABS[0][0];
  const fest = typeof pageFestival==="function" ? pageFestival() : { id:"beach_please", base:"assets/macheta-bp/" };
  const access = ACCESS[fest.id] || ACCESS.beach_please;
  PARKING = access.parking;
  ACCESS_POINTS = access.points;
  const tabs = `<nav class="inf-tabs" aria-label="Ghidul festivalului">${INFO_TABS.map(([id, label, symbol]) => `<button type="button" class="inf-tab" data-info="tab" data-id="${id}" aria-current="${infoState.tab===id}">${icon(symbol,15)}${label}</button>`).join("")}</nav>`;
  const now = minutes(clock);
  let body = "";
  if (infoState.tab==="acces") {
    const picked = PARKING.find(lot => lot.id===infoState.parking);
    body = `<section class="inf-section">
      <div class="inf-split">
        ${infoAccessMap()}
        <aside class="inf-side">
          <h2>Parcări <em>live</em></h2>
          ${PARKING.map(lot => `<button type="button" class="inf-lot${infoState.parking===lot.id ? " is-on" : ""}" data-info="parking" data-id="${lot.id}" style="--c:${lot.c};--fill:${lot.used}%">
            <span class="inf-lot-top"><b>${lot.name}</b><span>${Math.round(lot.places*(100-lot.used)/100)} libere</span></span>
            <span class="inf-lot-bar"><i></i></span>
            <span class="inf-lot-bottom"><small>${lot.walk}</small><small>${lot.price}</small></span>
          </button>`).join("")}
          ${picked ? `<p class="inf-note" style="--c:${picked.c}">${icon("pin",14)} ${picked.note}</p>` : ""}
        </aside>
      </div>
      <h2 class="inf-h2">Cum <em>ajungi.</em></h2>
      <div class="inf-cards">${ARRIVALS.map((item, index) => `<article class="inf-card" style="--i:${index}"><span class="inf-card-icon">${icon(item.icon,20)}</span><h3>${item.title}</h3><p class="inf-card-time">${item.time}</p><p>${item.text}</p></article>`).join("")}</div>
      <h2 class="inf-h2">Și <em>altfel.</em></h2>
      ${infoFeatures(ARRIVAL_EXTRAS)}
    </section>`;
  } else if (infoState.tab==="autobuze") {
    body = `<section class="inf-section"><div class="inf-buses">${BUS_LINES.map(line => {
      /* „00:00” ca ultimă plecare înseamnă miezul nopții care vine, nu începutul zilei. */
      const end = line.fixed ? 0 : minutes(line.last)+(minutes(line.last)<minutes(line.first) ? 1440 : 0);
      const departures = line.fixed ? line.fixed.map(minutes)
        : Array.from({ length:Math.floor((end-minutes(line.first))/line.every)+1 }, (_, index) => minutes(line.first)+index*line.every);
      const next = departures.filter(time => time>=now).slice(0,4);
      return `<article class="inf-bus" style="--c:${line.color}">
        <header><span class="inf-bus-id">${line.id}</span><div><h3>${line.name}</h3><small>${line.fixed ? "Plecări fixe" : "Din "+line.every+" în "+line.every+" min · "+line.first+"–"+line.last} · ${line.duration} min drum</small></div></header>
        <ol class="inf-stops">${line.stops.map(stop => `<li>${stop}</li>`).join("")}</ol>
        <div class="inf-next"><small>Următoarele plecări</small><div>${next.length ? next.map((time, index) => `<span class="${index===0 ? "is-first" : ""}">${timeAt(time%1440)}${index===0 ? `<em>în ${time-now} min</em>` : ""}</span>`).join("") : "<span>Nu mai sunt plecări azi</span>"}</div></div>
        <p class="inf-back">${icon("reset",13)} Întoarcere: ${line.back}</p>
      </article>`;
    }).join("")}</div></section>`;
  } else if (infoState.tab==="camping") {
    body = `<section class="inf-section">
      <div class="inf-hero has-video" style="--img:${cssUrl(`assets/access/f_camping.webp`)}"><video class="inf-hero-video" src="assets/access/f_camping.mp4" poster="assets/access/f_camping.webp" autoplay muted loop playsinline preload="metadata" aria-hidden="true"></video><div><p class="inf-kicker">${icon("tree",14)} La 200 m de porți</p><h2>Dormi lângă <em>festival.</em></h2><p>Cort propriu, cort montat sau glamping, cu dușuri calde, bar și parcare păzită. Campingul se deschide cu o zi înainte de festival.</p>
        <button type="button" class="primary-button" data-nav="shop">${icon("ticket",15)}Vezi pachetele</button></div></div>
      <div class="inf-cards">${CAMPING.map((item, index) => `<article class="inf-card inf-price-card has-photo" style="--i:${index}"><span class="inf-card-photo" style="background-image:url('${item.photo}')"></span><span class="inf-card-icon">${icon(item.icon,20)}</span><h3>${item.name}</h3><p class="inf-price">${item.price}</p><p>${item.text}</p></article>`).join("")}</div>
      <h2 class="inf-h2">Ce găsești <em>acolo.</em></h2>
      ${infoFeatures(CAMP_FACILITIES)}
    </section>`;
  } else if (infoState.tab==="vip") {
    body = `<section class="inf-section">
      <div class="inf-hero has-video" style="--img:${cssUrl(`${fest.id==="nibiru" ? "assets/extra/vip_nibiru.webp" : fest.base+"img/vip_zone-front.webp"}`)}"><video class="inf-hero-video" src="assets/extra/clip_vip_${fest.id==="nibiru" ? "nibiru" : "bp"}.mp4" poster="${fest.id==="nibiru" ? "assets/extra/vip_nibiru.webp" : fest.base+"img/vip_zone-front.webp"}" autoplay muted loop playsinline preload="metadata" aria-hidden="true"></video><div><p class="inf-kicker">${icon("crown",14)} Locuri limitate</p><h2>Festivalul, <em>de sus.</em></h2><p>Platforme ridicate cu vedere la scena principală, baruri și toalete private, mese rezervabile și intrare pe Fast Lane.</p>
        <button type="button" class="primary-button" data-nav="shop">${icon("crown",15)}Alege pachetul VIP</button></div></div>
      <div class="inf-compare" role="table" aria-label="Pachetele VIP">
        <div class="inf-compare-row is-head" role="row"><span role="columnheader">Ce primești</span>${VIP_TIERS.map((tier, index) => `<span role="columnheader" style="--c:${tier.color}"><i class="inf-tier-photo" style="background-image:url('${[fest.id==="nibiru" ? "assets/extra/vip_nibiru.webp" : fest.base+"img/vip_zone-front.webp", "assets/extra/ultra_vip_"+(fest.id==="nibiru" ? "nibiru" : "bp")+".webp", fest.base+"img/"+(fest.id==="nibiru" ? "arena" : "main_stage")+"-front.webp"][index]}')"></i><b>${tier.name}</b><small>${tier.price}</small></span>`).join("")}</div>
        ${VIP_FEATURES.map(([label, ...marks]) => `<div class="inf-compare-row" role="row"><span role="cell">${label}</span>${marks.map(mark => `<span role="cell" class="${mark ? "is-yes" : "is-no"}">${mark ? icon("check",16) : "—"}</span>`).join("")}</div>`).join("")}
      </div>
    </section>`;
  } else if (infoState.tab==="reguli") {
    body = `<section class="inf-section">
      <ol class="inf-steps">${ENTRY_STEPS.map(([symbol, title, text], index) => `<li style="--i:${index}"><span class="inf-step-icon">${icon(symbol,22)}<em>${index+1}</em></span><b>${title}</b><small>${text}</small></li>`).join("")}</ol>
      <div class="inf-cards is-rules">${RULES.map((rule, index) => `<article class="inf-card inf-rule has-photo" style="--i:${index}"><span class="inf-card-photo" style="background-image:url('${rule.photo==="master" ? fest.base+"img/master.webp" : rule.photo}')"></span><span class="inf-rule-top"><span class="inf-card-icon">${icon(rule.icon,20)}</span><strong>${rule.stat}</strong></span><h3>${rule.title}</h3><p>${rule.text}</p></article>`).join("")}</div>
      <div class="inf-allow">
        <article class="inf-list is-ok"><h3>${icon("check",18)} Ai voie cu</h3><ul>${ALLOWED.map(([symbol, item]) => `<li><span>${icon(symbol,20)}<i>${icon("check",11)}</i></span>${item}</li>`).join("")}</ul></article>
        <article class="inf-list is-no"><h3>${icon("close",18)} Nu ai voie cu</h3><ul>${FORBIDDEN.map(([symbol, item]) => `<li><span>${icon(symbol,20)}<i>${icon("close",11)}</i></span>${item}</li>`).join("")}</ul></article>
      </div>
    </section>`;
  } else if (infoState.tab==="siguranta") {
    /* SOS-ul nu mai stă în bara de sus a site-ului: aici e locul lui, lângă ce trebuie să știi despre siguranță.
       Pe hartă rămâne în context (la punctele de prim ajutor și în uneltele hărții), iar pe telefon e butonul „Siguranță”. */
    const SAFETY = [
      ["cross", "Prim ajutor", "Cabina de pe aleea de est, între "+stages.arena.name+" și plajă, și centrul medical din vest, lângă Zona VIP. Ambulanța stă la centrul medical."],
      ["shield", "Pe telefon: butonul SOS", "E sus pe ecran, în orice pagină. Ții apăsat 2 secunde ca să trimiți, ca să nu plece o alertă din buzunar."],
      ["eyeoff", "Discret", "Pentru hărțuire sau când cineva te urmărește: alerta pleacă fără sunet și vibrație, iar echipa se apropie fără să atragă atenția."],
      ["users", "Te-ai pierdut de grup", "Alege „M-am pierdut de grup”: anunță echipa și, dacă ai o gașcă în aplicație, prietenii tăi văd unde ești."],
      ["signal", "Fără semnal", "Pe telefon apare „Sună la 112”, care merge și cu semnal slab. Echipele festivalului au veste reflectorizante la fiecare poartă."],
      ["route", "După ce ai trimis", "Vezi când pornește echipa spre tine și drumul până la cel mai apropiat punct de prim ajutor. Poți retrage cererea dacă nu mai e nevoie."],
    ];
    body = `<section class="inf-section inf-safety">
      <div class="inf-safety-head">
        <div><h2>Ai nevoie de <em>ajutor?</em></h2>
          <p class="inf-safety-lead">SOS-ul anunță echipa festivalului: alegi ce s-a întâmplat și unde ești, iar echipa pornește spre tine. Nu înlocuiește 112.</p></div>
        <div class="inf-safety-actions">${button("sos","Cere ajutor (SOS)","primary-button","alert")}
          <a class="secondary-button" href="tel:112">${icon("alert",15)}Urgență gravă: 112</a></div>
      </div>
      <div class="inf-safety-grid">${SAFETY.map(([symbol, title, text], index) => `<article class="inf-safety-card" style="--i:${index}">
        <span class="inf-card-icon">${icon(symbol,20)}</span><h3>${title}</h3><p>${text}</p></article>`).join("")}</div>
    </section>`;
  } else if (infoState.tab==="faq") {
    const query = infoState.faqQuery.trim().toLowerCase();
    const all = faqAll();
    const topics = [["all","Toate", all.length], ...[...new Set(all.map(item => item.group))].map(group => [group, group, all.filter(item => item.group===group).length])];
    /* Întrebările: subiectele și căutarea în stânga, lista într-o singură coloană în dreapta. Rândurile intră pe rând,
       unul din stânga, unul din dreapta; la scris în căutare lista se actualizează fără să mai intre din nou. */
    body = `<section class="inf-section faq${infoState.faqStill ? " is-still" : ""}">
      <aside class="faq-side">
        <label class="inf-search">${icon("search",16)}<input id="inf-faq" type="search" placeholder="Caută o întrebare…" value="${infoEsc(infoState.faqQuery)}" autocomplete="off"></label>
        <nav class="faq-topics" aria-label="Subiecte">${topics.map(([id, label, count]) => `<button type="button" class="faq-topic" data-info="faq-group" data-id="${infoEsc(id)}" aria-pressed="${infoState.faqGroup===id}">
          ${icon(id==="all" ? "layers" : FAQ_ICONS[id] || "bell",15)}<span>${infoEsc(label)}</span><small>${count}</small></button>`).join("")}</nav>
        <div class="faq-ask"><span class="inf-card-icon">${icon("mail",20)}</span><b>Nu ai găsit răspunsul?</b><small>Îți răspundem în ≈ 15 minute.</small>
          <button type="button" class="primary-button" data-info="tab" data-id="contact">${icon("send",15)}Scrie-ne</button></div>
      </aside>
      <div class="faq-list">${faqListHtml()}</div>
    </section>`;
  } else if (infoState.tab==="stiri") {
    /* Știrile ca o revistă: articolul principal mare, alături „Pe scurt” (următoarele patru, numerotate), apoi restul în
       carduri cu culoarea categoriei și timpul de citire, apoi abonarea. Cardurile intră lin; pozele apar după ce s-au încărcat. */
    const [lead, ...rest] = newsList(fest);
    const brief = rest.slice(0, 4), more = rest.slice(4);
    const img = (item, cls = "") => `<img class="${cls}" src="${item.photo}" alt="" loading="lazy" onload="this.classList.add('is-loaded')" onerror="this.remove()">`;
    const meta = item => `<small class="nw-meta"><span class="nw-cat">${infoEsc(item.tag)}</span>${infoEsc(item.date)} · ${item.read} min</small>`;
    body = `<section class="inf-section nw">
      <div class="nw-top">
        <button type="button" class="nw-lead" data-info="news" data-id="${lead.id}" style="--c:${lead.color}">${img(lead)}
          <span>${meta(lead)}<b>${infoEsc(lead.title)}</b>${lead.lead ? `<em>${infoEsc(lead.lead)}</em>` : ""}<i>Citește articolul ${icon("chevron",14)}</i></span></button>
        <aside class="nw-brief"><h3>${icon("bolt",15)}Pe scurt</h3><ol>${brief.map((item, index) => `<li style="--i:${index};--c:${item.color}">
          <button type="button" data-info="news" data-id="${item.id}"><span class="nw-num">0${index+1}</span><span class="nw-brief-text">${meta(item)}<b>${infoEsc(item.title)}</b></span>${img(item, "nw-thumb")}</button></li>`).join("")}</ol>
          ${newsLetterHtml()}</aside>
      </div>
      <div class="nw-grid">${more.map((item, index) => `<button type="button" class="nw-card" data-info="news" data-id="${item.id}" style="--i:${index};--c:${item.color}">
        <span class="nw-card-photo">${img(item)}<span class="nw-cat">${infoEsc(item.tag)}</span></span>
        <span class="nw-card-body"><small class="nw-meta">${infoEsc(item.date)} · ${item.read} min</small><b>${infoEsc(item.title)}</b><i>Citește ${icon("chevron",13)}</i></span></button>`).join("")}</div>
    </section>`;
  } else {
    /* Contact, ca paginile de contact ale festivalurilor: în stânga emailul (la vedere), timpul de răspuns și rețelele; în
       dreapta un formular scurt. Mesajul ajunge în panoul organizatorului, la Mesaje. */
    const mail = fest.id==="nibiru" ? "help@nibiru.net" : "help@beach-please.ro";
    const social = (typeof FOOTERS!=="undefined" ? (FOOTERS[fest.id] || FOOTERS.beach_please).social : []).slice(0, 4);
    const picked = CONTACTS.find(item => item.cat+"|"+item.title===infoState.contactCat) || CONTACTS[0];
    const quick = [["Bilete","ticket"],["Acces","door"],["Cashless","wallet"],["Transport","route"]];
    body = `<section class="inf-section ct"><div class="ct-box">
      <div class="ct-info" style="--img:${cssUrl("assets/extra/info_point.webp")}">
        <small class="ct-kicker">Contactează-ne</small>
        <h2>Scrie-<em>ne.</em></h2>
        <p class="ct-live"><i aria-hidden="true"></i>Echipa e online acum · răspuns în ≈ 15 min</p>
        <a class="ct-mail" href="mailto:${mail}"><span class="ct-mail-icon">${icon("mail",18)}</span><span><small>Email</small><b>${mail}</b></span></a>
        <div class="ct-quick"><small>Răspunsuri rapide</small><div>${quick.map(([group, symbol]) => `<button type="button" data-info="faq-jump" data-id="${group}">${icon(symbol,14)}${group}</button>`).join("")}</div></div>
        ${social.length ? `<div class="ct-social">${social.map(([symbol, label, url]) => `<a href="${url}" target="_blank" rel="noopener" aria-label="${label}" title="${label}">${icon(symbol,16)}</a>`).join("")}</div>` : ""}
      </div>
      <form class="ct-form" id="inf-form">
        <div class="ct-row"><label>Nume<span class="ct-field">${icon("user",15)}<input id="inf-name" type="text" autocomplete="name" required placeholder="Prenume Nume"></span></label>
          <label>Email<span class="ct-field">${icon("mail",15)}<input id="inf-email" type="email" autocomplete="email" required placeholder="nume@exemplu.ro"></span></label></div>
        <label>Subiect<span class="ct-field">${icon("layers",15)}<select id="inf-cat">${CONTACTS.map(item => `<option value="${item.cat}|${infoEsc(item.title)}"${item===picked ? " selected" : ""}>${item.title}</option>`).join("")}</select></span></label>
        <label>Mesaj<textarea id="inf-msg" rows="5" required placeholder="Spune-ne cu ce te putem ajuta…"></textarea></label>
        <div class="ct-send"><label class="ct-consent"><input type="checkbox" required><span>Sunt de acord cu procesarea datelor mele</span></label>
          <button type="submit" class="primary-button">${icon("send",15)}Trimite</button></div>
      </form>
    </div></section>`;
  }
  nodes["standalone-content"].innerHTML = `<div class="inf">${tabs}${body}</div>`;
}

function openNews(id) {
  const fest = typeof pageFestival==="function" ? pageFestival() : { id:"beach_please", base:"assets/macheta-bp/" };
  const item = newsList(fest).find(news => news.id===id);
  if (!item) return;
  openDialog(infoEsc(item.tag)+" · "+infoEsc(item.date), infoEsc(item.title), `<img class="inf-drawer-img" src="${item.photo}" alt="">
    <p class="detail-copy">${infoEsc(item.text)}</p>
    ${dialogActions(button("close-dialog","Închide","secondary-button"))}`, false, true);
}

document.addEventListener("input", event => {
  if (event.target.id!=="inf-faq") return;
  infoState.faqQuery = event.target.value;
  /* Lista se actualizează pe loc, fără să intre din nou; câmpul de căutare rămâne neatins. */
  const list = document.querySelector(".faq-list");
  if (list) { list.closest(".faq")?.classList.add("is-still"); list.innerHTML = faqListHtml(); return; }
  const at = event.target.selectionStart;
  infoState.faqStill = true;
  renderGuidePage();
  infoState.faqStill = false;
  const field = document.getElementById("inf-faq");
  field.focus();
  field.setSelectionRange(at, at);
});

document.addEventListener("toggle", event => {
  if (event.target.matches?.(".faq-item") && event.target.open) infoState.faqOpen = event.target.dataset.id;
}, true);

/* Newsletter-ul, jos în coloana „Pe scurt”: după abonare arată adresa (ascunsă pe jumătate) și „Dezabonare”. Demo: adresa
   rămâne doar în acest browser (localStorage „vibesync-newsletter”) și nu pleacă nicăieri, nu se trimite niciun email. */
const NEWSLETTER_KEY = "vibesync-newsletter";
const newsletterMail = () => { try { return localStorage.getItem(NEWSLETTER_KEY) || ""; } catch { return ""; } };
const maskMail = mail => mail.replace(/^(.)(.*)(@.*)$/, (all, first, middle, domain) => first+"•".repeat(Math.min(6, Math.max(2, middle.length)))+domain);
function newsLetterHtml() {
  const mail = newsletterMail();
  return mail
    ? `<div class="nw-letter is-done"><span class="nw-letter-icon">${icon("check",18)}</span><div><b>Te-ai abonat</b><small>${infoEsc(maskMail(mail))}</small></div>
        <button type="button" class="nw-letter-off" data-info="news-unsub">Dezabonare</button></div>`
    : `<form class="nw-letter" id="nw-letter"><div class="nw-letter-head"><span class="nw-letter-icon">${icon("mail",18)}</span><div><small>Newsletter</small><b>Fii primul care află.</b></div></div>
        <div class="nw-letter-row"><input type="email" id="nw-mail" required placeholder="Emailul tău" autocomplete="email" aria-label="Emailul tău">
        <button type="submit" class="primary-button" aria-label="Abonează-te">${icon("chevron",16)}</button></div></form>`;
}
function refreshNewsLetter() {
  const box = document.querySelector(".nw-letter");
  if (box) box.outerHTML = newsLetterHtml();
}
document.addEventListener("submit", event => {
  if (event.target.id!=="nw-letter") return;
  event.preventDefault();
  const mail = event.target.querySelector("#nw-mail").value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return showToast("Emailul nu pare corect.");
  try { localStorage.setItem(NEWSLETTER_KEY, mail); } catch {}
  refreshNewsLetter();
  showToast("Te-ai abonat. Primești line-up-ul și ofertele înaintea tuturor (demo).");
});

/* The contact form: the message lands in the organizer's inbox (organizer-pages.js), like a real ticketing desk. */
document.addEventListener("submit", event => {
  if (event.target.id!=="inf-form") return;
  event.preventDefault();
  const [cat, title] = document.getElementById("inf-cat").value.split("|");
  const name = document.getElementById("inf-name").value.trim();
  const text = document.getElementById("inf-msg").value.trim();
  if (!name || !text) return;
  if (typeof ORG_MESSAGES!=="undefined") {
    ORG_MESSAGES.unshift({ id:"u"+Date.now(), cat, from:name, time:clock, priority:"normal", subject:title, body:text, quick:["Mulțumim, revenim în scurt timp", "Rezolvat, verifică-ți contul"] });
  }
  event.target.reset();
  showToast("Mesaj trimis. Îl vezi și în panoul organizatorului, la Mesaje.");
});

/* Taburile ghidului, parcările de pe harta de acces, știrile, întrebările frecvente și formularul de contact. */
document.addEventListener("click", event => {
  const target = event.target.closest("[data-info]");
  if (!target) return;
  const { info, id } = target.dataset;
  if (info==="tab") { infoState.tab = id; renderGuidePage(); document.querySelector(".inf-tabs")?.scrollIntoView({ block:"nearest" }); return; }
  if (info==="parking") { infoState.parking = id; markAccess(id); return openAccess(id); }
  if (info==="faq-jump") { infoState.faqGroup = id; infoState.faqQuery = ""; infoState.tab = "faq"; renderGuidePage(); document.querySelector(".inf-tabs")?.scrollIntoView({ block:"nearest" }); return; }
  if (info==="faq-group") { if (infoState.faqGroup===id) return; infoState.faqGroup = id; return faqSwap(); }
  if (info==="news") return openNews(id);
  if (info==="news-unsub") { try { localStorage.removeItem(NEWSLETTER_KEY); } catch {} refreshNewsLetter(); return showToast("Nu mai primești newsletter-ul."); }
  if (info==="contact-cat") {
    infoState.contactCat = id+"|"+target.dataset.title;
    const hidden = document.getElementById("inf-cat");
    if (hidden) hidden.value = infoState.contactCat;
    document.querySelectorAll(".ct-subject").forEach(button => button.setAttribute("aria-pressed", String(button===target)));
    document.getElementById("inf-name")?.focus({ preventScroll:true });
  }
});
