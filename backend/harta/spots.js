"use strict";

/* Locurile de pe machetă, comune pentru varianta de telefon și pagina organizatorului.
   Fiecare festival are macheta lui: Beach, Please! folosește macheta făcută după harta oficială
   (assets/macheta-bp/img/master.webp), NIBIRU macheta de până acum (assets/macheta/img/master.webp).
   x și y sunt procente pe imaginea machetei (1920 × 1086). Cheile scenelor sunt cele din festival.js.
   Punctele de prim ajutor au poziții demonstrative. */
const festivalSpots = (() => {
  let festival = "beach_please";
  try { festival = localStorage.getItem("vibesync-festival") || festival; } catch {}
  const beachPlease = {
    main:    {x:23,   y:67, kind:"stage", color:"#c6ff00", name:"Beach, Please! Stage"},
    orbit:   {x:63,   y:41, kind:"stage", color:"#67e5dc", name:"Space Theatre"},
    neon:    {x:72.5, y:66, kind:"stage", color:"#56ff50", name:"Hype Play"},
    deck:    {x:78,   y:19, kind:"stage", color:"#9effa0", name:"Essence Stage"},
    arena:   {x:54,   y:62, kind:"stage", color:"#ff9fd8", name:"Beach Arena"},
    chevron: {x:38,   y:38, kind:"stage", color:"#f1c573", name:"Eclipse Music Spot"},
    food:    {x:56,   y:31, kind:"food",  color:"#f5aa8e", name:"Food Corner", info:"48 de locuri de mâncare și 8 cafenele și baruri, pe arcul din centru și pe rândul de sus."},
    fashion: {x:70,   y:40, kind:"place", color:"#d59bff", name:"Fashion Street", info:"26 de magazine și standuri, plus Aryo Gaming, Soundwaves Tattoo și Afro Braids by Nazra."},
    fun:     {x:31,   y:15, kind:"place", color:"#e7c88f", name:"Parcul de distracții", info:"Roata panoramică și caruselele, lângă intrarea Fast Lane din stânga."},
    beach:   {x:92,   y:46, kind:"place", color:"#8adcff", name:"Plaja și faleza", info:"Plaja de lângă Marea Neagră, la câțiva pași de Essence Stage și de turnul Lidl."},
    gate:    {x:88,   y:76, kind:"useful", color:"#a9baff", name:"Intrarea Fast Lane", info:"Poarta Fast Lane dinspre strada Henri Coandă. A doua intrare e sus, în stânga."},
    aidEast: {x:84,   y:72, kind:"useful", color:"#ffffff", name:"Prim ajutor Est", info:"Punct de prim ajutor lângă intrarea Fast Lane (poziție demonstrativă)."},
    aidWest: {x:14.8, y:28, kind:"useful", color:"#ffffff", name:"Spitalul festivalului", info:"Spitalul de lângă zona VIP, cu ambulanța la ușă."},
  };
  const nibiru = {
    main:    {x:22.5, y:65, kind:"stage", color:"#c6ff00", name:"Lawn Tent"},
    orbit:   {x:66,   y:46, kind:"stage", color:"#67e5dc", name:"Space Theatre"},
    neon:    {x:70,   y:63, kind:"stage", color:"#56ff50", name:"Hype Play"},
    deck:    {x:77,   y:19, kind:"stage", color:"#9effa0", name:"Central Stage"},
    arena:   {x:54,   y:61, kind:"stage", color:"#ff9fd8", name:"NIBIRU Arena"},
    chevron: {x:16,   y:33, kind:"stage", color:"#f1c573", name:"Berăria NIBIRU"},
    food:    {x:38,   y:28, kind:"food",  color:"#f5aa8e", name:"Food Corner", info:"48 de restaurante și 8 cafenele și baruri, în containere colorate, cu terase."},
    fashion: {x:60,   y:34, kind:"place", color:"#d59bff", name:"Fashion Street", info:"27 de magazine și standuri, pe două niveluri, de-a lungul străzilor curbe."},
    fun:     {x:31,   y:14, kind:"place", color:"#e7c88f", name:"Parcul de distracții", info:"Roata panoramică, pendulul și caruselul."},
    beach:   {x:91,   y:50, kind:"place", color:"#8adcff", name:"Plaja și faleza", info:"Faleza și plaja de lângă Marea Neagră, la câțiva pași de scene."},
    gate:    {x:86.5, y:78, kind:"useful", color:"#a9baff", name:"Intrarea principală", info:"Poarta NIBIRU Festival City. Acces rapid și din nord."},
    aidEast: {x:82,   y:66, kind:"useful", color:"#ffffff", name:"Prim ajutor Est", info:"Punct de prim ajutor lângă intrare (poziție demonstrativă)."},
    aidWest: {x:10,   y:52, kind:"useful", color:"#ffffff", name:"Prim ajutor Vest", info:"Punct de prim ajutor lângă scena principală (poziție demonstrativă)."},
  };
  const isNibiru = festival === "nibiru";
  const spots = isNibiru ? nibiru : beachPlease;
  const image = isNibiru ? "assets/macheta/img/master.webp" : "assets/macheta-bp/img/master.webp";
  const aid = ["aidEast", "aidWest"];
  /* Cel mai apropiat punct de prim ajutor, după distanța pe imagine (lățimea e de 1,77 ori înălțimea). */
  function nearestAid(id) {
    const from = spots[id] || spots.main;
    const distance = key => Math.hypot((spots[key].x - from.x) * 1.77, spots[key].y - from.y);
    return aid.reduce((best, key) => distance(key) < distance(best) ? key : best);
  }
  /* Ambele machete, pentru ce arată un festival anume oricare ar fi cel ales acum (Wrapped-ul din backend/wrapped/). */
  const festivals = {
    beach_please: {spots:beachPlease, image:"assets/macheta-bp/img/master.webp"},
    nibiru: {spots:nibiru, image:"assets/macheta/img/master.webp"},
  };
  return {spots, aid, nearestAid, image, ratio:1086 / 1920, festivals};
})();
if (typeof module !== "undefined") module.exports = festivalSpots;
