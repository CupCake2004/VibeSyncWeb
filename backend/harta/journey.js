"use strict";

/* Landing page as one realistic video journey (like the architectural-tour reels):
   the empty table → the whole festival builds itself → the model with clickable zones →
   zone after zone: the camera moves in, the zone builds, a card names it and gives the details.
   Scrolling scrubs pre-extracted frames on a canvas, so it runs forwards and backwards. */
(() => {
  if (document.documentElement.classList.contains("is-phone")) return; /* varianta de telefon nu folosește efectul */
  const section = document.getElementById("journey");
  const entry = document.getElementById("festival-entry");
  if (!section) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Festivals: each one has its own map, films and names ----------
     Picked in the header (big / medium / small). Each festival has its own folder (master image, frames, manifest.json)
     and its own list of zones below; the x/y positions come from that festival's manifest.json. */
  const festivals = {
    beach_please: { name:"Beach, Please!", size:"mari", where:"Costinești · 7–11 iulie 2027", base:"assets/macheta-bp/", labels:"bp" },
    nibiru: { name:"NIBIRU", size:"mari", where:"Costinești · deschis tot anul", base:"assets/macheta-nibiru/", labels:"nb" },
  };
  let festivalId = "beach_please";
  try { festivalId = localStorage.getItem("vibesync-festival") || festivalId; } catch {}
  if (!festivals[festivalId]) festivalId = "beach_please";
  const festival = festivals[festivalId];
  const base = festival.base;
  /* Organizer and memories show this festival's model where the old 3D map was (journey.css). */
  document.documentElement.style.setProperty("--macheta-master", cssUrl(base+"img/master.webp"));   // adresă completă (comun/pagini.js)

  /* Beach, Please!, after the official festival map: its own model and films (assets/macheta-bp/), zones in the order of
     the walk, a loop round the site where each zone is next to the one before. x/y = position on the model image, in %
     (from assets/macheta-bp/manifest.json). Nothing that exists only at NIBIRU: the NIBIRU names left here (Arena,
     Space Theatre) are on the official Beach, Please! map. */
  const beachZones = [
    { id:"main_stage", x:23, y:67, bp:"A · Beach, Please! Stage", title:"Beach, Please! <em>Stage.</em>",
      info:"Scena principală, la capătul peluzei mari: ecranul uriaș, turnurile de lumini și tot publicul în fața ei." },
    { id:"arena", x:54, y:62, bp:"C · Beach Arena", title:"Beach <em>Arena.</em>",
      info:"A doua scenă mare, jos în mijlocul machetei, între palmieri, cu câte o zonă VIP pe fiecare latură." },
    { id:"hype_play", x:72.5, y:66, bp:"E · Hype Play", title:"Hype <em>Play.</em>",
      info:"Clădirea colorată cu semnul „hype”: jocuri, tobogane și platforme, lângă intrarea de jos." },
    { id:"entrance", x:88, y:76, bp:"Intrare · Fast Lane", title:"Pe aici <em>intri.</em>",
      info:"Intrarea Fast Lane dinspre strada Henri Coandă, cu check-in, bilete și top-up. A doua intrare e sus, în stânga." },
    { id:"lidl_zipline", x:85.5, y:30, bp:"J · Lidl Tower · Lidl Store", title:"Lidl Tower și <em>tiroliana.</em>",
      info:"Turnul Lidl, de unde pornește tiroliana peste festival, și magazinul Lidl de lângă strada Emil Costinescu." },
    { id:"essence_stage", x:78, y:19, bp:"B · Essence Stage", title:"Essence <em>Stage.</em>",
      info:"Scena pe schelă metalică din colțul de sus, lângă plajă și turnul Lidl." },
    { id:"the_fool", x:67.5, y:52.5, bp:"D · The Fool Stand-Up Comedy", title:"The <em>Fool.</em>",
      info:"Cortul rotund verde cu negru unde e stand-up toată ziua." },
    { id:"space_theatre", x:63, y:41, labelLeft:true, bp:"I · NIBIRU Space Theatre · U · Kent", title:"Space <em>Theatre.</em>",
      info:"Cupola mov din mijlocul festivalului, cu piața din fața ei și standul Kent." },
    { id:"fashion_street", x:70, y:40, bp:"Fashion · 1–26 · K · L · M", title:"Fashion <em>Street.</em>",
      info:"26 de magazine și standuri, plus Internet Cafe Aryo Gaming, Soundwaves Tattoo și Afro Braids by Nazra.", lists:["fashion"] },
    { id:"food_corner", x:56, y:31, bp:"Food Corner · 1–48 · Cafe/Bar 49–56", title:"Food <em>Corner.</em>",
      info:"48 de locuri de mâncare și 8 cafenele și baruri, pe arcul din centru și pe rândul de sus.", lists:["food","cafe_bar"] },
    { id:"sports", x:48, y:27, bp:"N · Basket by BT · O · Padel by Lidl · P · Roller Rink", title:"Zona de <em>sport.</em>",
      info:"Terenul de baschet BT, terenurile de padel Lidl și patinoarul rotund de role Energy Games." },
    { id:"fun_park", x:31, y:15, bp:"F · Amusement Park · H · Ferris Wheel", title:"Parcul de <em>distracții.</em>",
      info:"Roata panoramică și caruselele, în colțul de sus, lângă intrarea Fast Lane din stânga." },
    { id:"music_spots", x:35, y:37, bp:"Q · Eclipse · R · Domeniile Mitroi · S · The Bus", title:"Music <em>spots.</em>",
      info:"Trei locuri mici cu muzică pe peluză: Eclipse Music Spot, Domeniile Mitroi și autobuzul The Bus." },
    { id:"dinner_sky", x:23, y:46, bp:"G · Dinner in the Sky", title:"Dinner in the <em>Sky.</em>",
      info:"Masa ridicată cu macaraua deasupra festivalului, între norii roz din stânga machetei." },
    { id:"vip_zone", x:14.5, y:45, bp:"VIP Zone", title:"Zona <em>VIP.</em>",
      info:"Clădirea lungă mov din stânga, cu terase și baruri. Spitalul festivalului e chiar lângă ea." },
  ];
  /* The zones of the first model (before the official map). Only NIBIRU still uses them, as the base for its own zones. */
  const firstZones = [
    { id:"main_stage", x:22.5, y:65, bp:"A · Beach, Please! Stage", nb:"Doar la festival", title:"Beach, Please! <em>Stage.</em>",
      info:"Scena principală, ridicată pe marginea peluzei mari: turnuri de cadre LED, ecranul central, pasarela în public și platforma VIP laterală." },
    { id:"food_corner", x:38, y:28, bp:"Food Corner · 1–48 · Cafenele 49–56", nb:"Food Corner 1–48 · Cafenea/Bar 49–56", title:"Food <em>Corner.</em>",
      info:"48 de restaurante și 8 cafenele și baruri, în containere colorate, cu terase.", lists:["food_corner","cafenea_bar"] },
    { id:"fashion_street", x:60, y:34, bp:"Fashion Street · 1–27", nb:"Fashion Street 1–27", title:"Fashion <em>Street.</em>",
      info:"27 de magazine și standuri în containere pe două niveluri, de-a lungul străzilor curbe.", lists:["fashion_street"] },
    { id:"arena", x:54, y:61, bp:"C · NIBIRU Arena", nb:"A · NIBIRU Arena", title:"NIBIRU <em>Arena.</em>",
      info:"Structura circulară cu nisip și palmieri, între peluză și Hype Play, cu scenă și flancuri laterale." },
    { id:"hype_play", x:70, y:63, bp:"E · Hype Play", nb:"E · Hype Play", title:"Hype <em>Play.</em>",
      info:"Zona de joacă: clădirea neagră cu neon, platforme înalte, tobogane tubulare și cupola geodezică." },
    { id:"the_fool", x:68, y:52, bp:"D · The Fool Stand-Up Comedy", nb:"D · The Fool Stand-Up Comedy", title:"The <em>Fool.</em>",
      info:"Amfiteatrul de stand-up, cu gradene și pânze de umbrire." },
    { id:"space_theatre", x:65, y:40, bp:"I · Space Theatre + V · Piațeta", nb:"I · NIBIRU Space Theatre · V · Piațeta NIBIRU", title:"Space <em>Theatre.</em>",
      info:"Piața rotundă cu scena futuristă și piațeta verde de lângă ea." },
    { id:"essence_stage", x:77, y:19, bp:"B · Essence Stage", nb:"B · NIBIRU Central Stage", title:"Essence <em>Stage.</em>",
      info:"A doua scenă, așezată pe diagonală lângă zona Lidl și plajă. De lângă ea pornește tiroliana." },
    { id:"lidl_zipline", x:84, y:30, bp:"Lidl + Tiroliana", nb:"E · Magazin Lidl · J · Tiroliana Lidl", title:"Lidl și <em>tiroliana.</em>",
      info:"Magazinul Lidl modular de lângă faleză și tiroliana care traversează incinta." },
    { id:"beach", x:91, y:50, bp:"Plaja + faleza", nb:"Plaja + faleza", title:"Plaja și <em>faleza.</em>",
      info:"Faleza și plaja de lângă Marea Neagră, la câțiva pași de scene." },
    { id:"sports", x:46, y:27, bp:"Sport: baschet, padel, roller", nb:"O · Baschet by BT · P · Padel by Lidl · Q · Roller Rink", title:"Zona de <em>sport.</em>",
      info:"Teren de baschet, terenuri de padel și patinoar de role." },
    { id:"fun_park", x:31, y:14, bp:"F · Parc de distracții + roata", nb:"F · Parc de distracții · H · Roată panoramică", title:"Parcul de <em>distracții.</em>",
      info:"Roata panoramică, pendulul și caruselul, în colțul din spate al machetei." },
    { id:"beer_garden", x:22.4, y:28, bp:"Berăria NIBIRU by Ursus", nb:"C · Berăria NIBIRU by Ursus", title:"Berăria <em>NIBIRU.</em>",
      info:"Terasa cu mese lungi, ghirlande de lumini și o scenă mică." },
    { id:"planets", x:33, y:43, bp:"G · Muzeul Planetelor", nb:"G · Muzeul Planetelor", title:"Muzeul <em>Planetelor.</em>",
      info:"Sferele uriașe ale planetelor, așezate pe peluză de-a lungul aleilor curbe." },
    { id:"entrance", x:88.5, y:76.3, bp:"Intrarea · NIBIRU Festival City", nb:"Acces rapid · Poarta principală", title:"Pe aici <em>intri.</em>",
      info:"Poarta NIBIRU Festival City, cu astronautul uriaș. Acces rapid și din nord, dinspre calea ferată." },
  ];
  /* NIBIRU: its own model and films (assets/macheta-nibiru/), walked in the same order. Where the festival has the
     Beach, Please! Stage, NIBIRU has the big striped tent on the lawn, and the Essence Stage is the NIBIRU Central Stage.
     Names and x/y from assets/macheta-nibiru/manifest.json. */
  const shared = Object.fromEntries(firstZones.map(zone => [zone.id, zone]));
  const nibiruZones = [
    { id:"lawn_tent", x:22.5, y:67, nb:"Peluza mare · cortul", title:"Cortul de pe <em>peluză.</em>",
      info:"Cortul mare cu dungi roz și albe de pe peluza mare, cum apare pe harta oficială NIBIRU." },
    { ...shared.food_corner, x:38, y:28, nb:"Food Corner 1–48 · Cafenea/Bar 49–56" },
    { ...shared.fashion_street, x:60, y:34, nb:"Fashion Street 1–27" },
    { ...shared.arena, x:54, y:61, nb:"A · NIBIRU Arena" },
    { ...shared.hype_play, x:70, y:63, nb:"E · Hype Play" },
    { ...shared.the_fool, x:68, y:52, nb:"D · The Fool Stand-Up Comedy" },
    { ...shared.space_theatre, x:65, y:40, labelLeft:true, nb:"I · NIBIRU Space Theatre · V · Piațeta NIBIRU", title:"NIBIRU Space <em>Theatre.</em>" },
    { id:"central_stage", x:77, y:19, nb:"B · NIBIRU Central Stage", title:"NIBIRU Central <em>Stage.</em>",
      info:"Scena centrală NIBIRU, așezată pe diagonală lângă zona Lidl și plajă. De lângă ea pornește tiroliana." },
    { ...shared.lidl_zipline, x:84, y:30, nb:"J · Tiroliana Lidl · Magazin Lidl" },
    { ...shared.beach, x:91, y:50, nb:"Plaja + faleza" },
    { ...shared.sports, x:46, y:27, nb:"O · Baschet by BT · P · Padel by Lidl · Q · Roller Rink" },
    { ...shared.fun_park, x:31, y:14, nb:"F · Parc de distracții · H · Roată panoramică" },
    { ...shared.beer_garden, x:22.4, y:28, nb:"C · Berăria NIBIRU by Ursus" },
    { ...shared.planets, x:33, y:43, nb:"G · Muzeul Planetelor" },
    { ...shared.entrance, x:88.5, y:76.3, nb:"Intrare · NIBIRU" },
  ];
  const zones = festivalId==="nibiru" ? nibiruZones : beachZones;
  const byId = Object.fromEntries(zones.map(zone => [zone.id, zone]));
  /* The same place under the other festival's name (links elsewhere on the site still say main_stage, essence_stage). */
  const alias = { main_stage:"lawn_tent", lawn_tent:"main_stage", essence_stage:"central_stage", central_stage:"essence_stage",
    planets:"dinner_sky", dinner_sky:"planets", beer_garden:"music_spots", music_spots:"beer_garden", beach:"lidl_zipline" };
  const pick = id => byId[id] || byId[alias[id]];
  const listNames = { food_corner:"Food Corner", cafenea_bar:"Cafenele și baruri", fashion_street:"Fashion Street",
    food:"Food Corner", cafe_bar:"Cafe / bar", fashion:"Fashion" };

  /* ---------- Timeline, in screen heights ----------
     Zones follow each other directly: built zone → next empty plot → it builds, without going back to the whole model.
     The walk starts at the zone the visitor flies into (the one under the cursor) and goes round all of them from there. */
  const L = { hero:.6, intro:3.2, overview:1, zoomin:.35, pass:.4, build:1.1, hold:.5, zoomout:.35, outro:.9 };
  const segments = [];
  let total = 0, order = [], entryZone = -1;
  const add = (type, zone, from) => { segments.push({ type, zone, from, start: total, length: L[type] }); total += L[type]; };
  function walk(first = 0) {
    if (first===entryZone) return;
    entryZone = first;
    order = zones.map((_, index) => (first+index) % zones.length);
    segments.length = 0;
    total = 0;
    add("hero"); add("intro"); add("overview");
    order.forEach((index, k) => { add(k===0 ? "zoomin" : "pass", index, order[k-1]); add("build", index); add("hold", index); });
    add("zoomout", order.at(-1)); add("outro");
  }
  walk(0);
  let aimed = -1;      // on the whole model: the zone under the cursor (wheel up flies into it)
  let leaving = null;  // the fly-out from a zone back to the whole model, while it plays
  const segmentOf =(type, zone) => segments.find(item => item.type===type && item.zone===zone);

  /* ---------- DOM ---------- */
  const stage = section.querySelector(".journey-stage");
  const canvas = section.querySelector(".journey-canvas");
  const context = canvas.getContext("2d");
  const spots = section.querySelector(".journey-spots");
  const card = section.querySelector(".journey-card");
  const rail = section.querySelector(".journey-rail");
  const loading = section.querySelector(".journey-loading");
  const bar = section.querySelector(".journey-bar");
  const search = section.querySelector(".journey-search input");
  const results = section.querySelector(".journey-results");
  let legend = null;
  const mode = festival.labels;
  const label = zone => mode==="bp" ? zone.bp : zone.nb;
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

  spots.innerHTML = zones.map((zone, index) =>
    `<button type="button" class="journey-spot" data-journey-zone="${index}" style="--x:${zone.x};--y:${zone.y}"><i aria-hidden="true"></i><span></span></button>`).join("");
  rail.innerHTML = zones.map((zone, index) =>
    `<button type="button" data-journey-zone="${index}"><i aria-hidden="true"></i><span></span></button>`).join("");
  /* The labels on the model are the short names (the full official name is on the zone's card), so neighbours do not overlap. */
  function relabel() {
    spots.querySelectorAll(".journey-spot span").forEach((span, index) => { span.textContent = plain(zones[index]); });
    rail.querySelectorAll("span").forEach((span, index) => { span.textContent = zones[index].title.replace(/<[^>]+>/g,"").replace(/\.$/,""); });
    shownCard = null;
  }

  /* ---------- Images and frame sequences ---------- */
  const stills = new Map();
  function still(name) {
    if (!stills.has(name)) {
      const image = new Image();
      image.decoding = "async";
      image.onload = schedule;
      image.src = base+"img/"+name+".webp";
      image.decode?.().catch(() => {});   // decoded ahead, so the first melt into it does not stutter
      stills.set(name, image);
    }
    return stills.get(name);
  }
  const sequences = new Map();
  let active = 0;
  const pending = [];
  /* Big screens get the 1920×1080 frames, phones and small windows the lighter 1280×720 set (falls back to the big one). */
  const sharp = innerWidth*Math.min(devicePixelRatio || 1, 1.75) > 1400;
  const frameSets = sharp ? ["frames/"] : ["frames-720/", "frames/"];
  /* Each film's frame list (asked once, shared by the player and the background download). */
  const manifests = new Map();
  function manifestOf(name) {
    if (!manifests.has(name)) {
      const load = sets => fetch(base+sets[0]+name+"/manifest.json").then(response => {
        if (!response.ok) throw new Error(response.status);
        return response.json().then(info => ({ dir:sets[0], info }));
      }).catch(error => { if (sets.length>1) return load(sets.slice(1)); throw error; });
      manifests.set(name, load(frameSets));
    }
    return manifests.get(name);
  }
  const frameUrl = (dir, name, index, info) => base+dir+name+"/"+String(index).padStart(3,"0")+".webp"+(info.version ? "?v="+info.version : "");

  function sequence(name) {
    if (sequences.has(name)) return sequences.get(name);
    const entry = { name, count:0, frames:[], loaded:0, failed:false, wanted:true, dir:frameSets[0] };
    sequences.set(name, entry);
    manifestOf(name).then(({ dir, info }) => {
      entry.dir = dir;
      entry.info = info;
      entry.count = info.count;
      entry.frames = new Array(info.count).fill(null);
      const seen = new Set();
      for (let step = 16; step >= 1; step = Math.floor(step/2)) {
        for (let index = 0; index < info.count; index += step) if (!seen.has(index)) { seen.add(index); pending.push([entry,index]); }
      }
      pump();
    }).catch(() => { entry.failed = true; schedule(); });
    return entry;
  }
  function pump() {
    while (active < 10 && pending.length) {
      const [entry, index] = pending.shift();
      if (!entry.wanted || entry.frames[index]) continue;
      active++;
      const image = new Image();
      image.decoding = "async";
      image.src = frameUrl(entry.dir, entry.name, index, entry.info);   // a re-made film has a version, so no stale cached frames
      /* Decode before use, so drawing a frame while scrolling never waits on decoding (that was the stutter). */
      image.decode().then(() => { entry.frames[index] = image; entry.loaded++; schedule(); })
        .catch(() => {}).finally(() => { active--; pump(); });
    }
  }

  /* The loaded frame closest to `index`, and how many frames away it is (0 = the exact one). */
  function nearest(entry, index) {
    if (!entry || !entry.count) return { image:null, gap:0 };
    for (let offset = 0; offset < entry.count; offset++) {
      if (entry.frames[index-offset]) return { image:entry.frames[index-offset], gap:offset };
      if (entry.frames[index+offset]) return { image:entry.frames[index+offset], gap:offset };
    }
    return { image:null, gap:entry.count };
  }
  /* Keep only what is near: the intro, and the current zone, the next and the previous one on the walk (loaded in that
     order). On the whole model: the zone under the cursor, so flying into it starts with its film already there. */
  function prepare(segment) {
    const keep = new Set();
    if (segment.zone===undefined || segment.type==="zoomin") keep.add("intro");
    const k = order.indexOf(segment.zone);
    const near = segment.zone===undefined ? (aimed>=0 ? [aimed] : []) : [order[k], order[k+1], order[k-1]];
    for (const index of near) {
      if (index===undefined) continue;
      keep.add(zones[index].id+"-build");
      still(zones[index].id+"-empty");
      still(zones[index].id+"-front");
    }
    for (const entry of [...sequences.values()]) if (!keep.has(entry.name)) { entry.wanted = false; sequences.delete(entry.name); }
    for (const name of keep) sequence(name);
  }

  /* ---------- Drawing ---------- */
  function cover(image) {
    const width = image.naturalWidth, height = image.naturalHeight;
    const scale = Math.max(canvas.width/width, canvas.height/height);
    return { x:(canvas.width-width*scale)/2, y:(canvas.height-height*scale)/2, width:width*scale, height:height*scale };
  }
  /* Draw an image cover-fitted (or into `fit`), zoomed by `zoom` around its point (fx, fy), pulled `pull` of the way to the centre. */
  function paint(image, alpha = 1, zoom = 1, fx = .5, fy = .5, pull = 0, fit = null) {
    if (!image || !image.complete || !image.naturalWidth || alpha<=0) return false;
    const box = fit || cover(image);
    const px = box.x+fx*box.width, py = box.y+fy*box.height;
    const tx = px+(canvas.width/2-px)*pull, ty = py+(canvas.height/2-py)*pull;
    context.globalAlpha = alpha;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, tx-(px-box.x)*zoom, ty-(py-box.y)*zoom, box.width*zoom, box.height*zoom);
    context.globalAlpha = 1;
    return true;
  }
  const ease = t => t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
  const clamp01 = t => Math.min(1, Math.max(0, t));

  /* Every stop ends on the sharp 2K photo, not on the softer video frame. align.json (made offline) says where each photo
     sits inside its video frame (the photos are ~1.7% smaller and a few pixels higher), so the photo is laid exactly over
     the frame and the melt shows no ghosting — the picture only gets sharper. */
  let align = {};
  fetch(base+"align.json").then(response => response.ok ? response.json() : {}).then(data => { align = data; schedule(); }).catch(() => {});
  function frameBox() {   // where a 16:9 video frame is drawn on the canvas (cover-fitted)
    const scale = Math.max(canvas.width/16, canvas.height/9);
    return { x:(canvas.width-16*scale)/2, y:(canvas.height-9*scale)/2, width:16*scale, height:9*scale };
  }
  function fitted(name) {
    const rect = align[name];
    if (!rect) return null;
    const box = frameBox();
    return { x:box.x+rect[0]*box.width, y:box.y+rect[1]*box.height, width:rect[2]*box.width, height:rect[3]*box.height };
  }
  /* The sharp photo laid over its video frame (false while the photo or align.json is still loading). */
  const photo = (name, alpha = 1, zoom = 1) => Boolean(fitted(name)) && paint(still(name), alpha, zoom, .5, .5, 0, fitted(name));
  const mix = (a, b, k) => ({ x:a.x+(b.x-a.x)*k, y:a.y+(b.y-a.y)*k, width:a.width+(b.width-a.width)*k, height:a.height+(b.height-a.height)*k });

  function frameAt(name, t) {
    const entry = sequences.get(name) || sequence(name);
    return { ...nearest(entry, Math.round(t*(entry.count-1))), entry };
  }

  let current = 0, target = 0, frame = 0, lastSegment = null, shownCard = null;
  function draw() {
    frame = 0;
    if (section.hidden) return;
    /* Ease the position towards the scroll, so the film glides instead of jumping. */
    current += (target-current)*(reduced.matches ? 1 : .14);
    if (Math.abs(target-current) < .0004) current = target;
    const value = Math.min(total-1e-4, Math.max(0, current));
    const segment = segments.find(item => value>=item.start && value<item.start+item.length) || segments.at(-1);
    const t = clamp01((value-segment.start)/segment.length);
    const zone = zones[segment.zone];
    context.fillStyle = "#0b0e0c";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const master = still("master");
    let progress = null, showSpots = false;

    if (leaving) {
      /* Wheel down in a zone: straight back out to the whole model. What was on screen fades away
         while the model zooms out from that zone, like the end of the tour. */
      const k = reduced.matches ? 1 : ease(clamp01((performance.now()-leaving.start)/750));
      const at = zones[leaving.zone];
      paint(master, 1, 2.7-1.7*k, at.x/100, at.y/100, 1-k);
      context.globalAlpha = 1-clamp01(k/.45);
      context.drawImage(leaving.snapshot, 0, 0, canvas.width, canvas.height);
      context.globalAlpha = 1;
      section.classList.toggle("shows-model", k>.85);
      section.classList.remove("shows-card", "is-holding");
      loading.hidden = true;
      placeSpots();
      if (k>=1) {
        leaving = null;
        zoneProgress = 0;
        restedAt = performance.now();
        current = target = Math.min(pageValue, pageEnd-.002);
        aim();
      } else frame = requestAnimationFrame(draw);
      return;
    }

    if (segment.type==="hero" || segment.type==="intro") {
      const result = frameAt("intro", segment.type==="hero" ? 0 : t);
      if (!paint(result.image)) paint(still("empty_base"));
      /* The empty table starts as the sharp photo and melts into the film as it starts to move;
         the film's last moments melt into the sharp photo of the finished model. */
      const start = segment.type==="hero" ? 1 : 1-clamp01(t/.05);
      if (start>0) photo("empty_base", start);
      if (segment.type==="intro" && t>.84) photo("master", ease(clamp01((t-.84)/.16)));
      if (segment.type==="intro") progress = result;   // the hero shows the sharp photo, nothing to wait for
    } else if (segment.type==="overview" || segment.type==="outro") {
      /* The model photo starts exactly where the film left it, then settles into its own framing (where the spots are). */
      const settle = segment.type==="outro" ? 1 : ease(clamp01(t/.3));
      const from = fitted("master");
      if (settle<1) paint(frameAt("intro", 1).image);   // under the photo's edges while it settles
      if (!(from && master.naturalWidth && paint(master, 1, 1, .5, .5, 0, mix(from, cover(master), settle)))) paint(master);
      showSpots = segment.type==="outro" || t>.3;
    } else if (segment.type==="zoomin") {
      const k = ease(t);
      paint(master, 1, 1+k*1.7, zone.x/100, zone.y/100, k);
      if (k>.55) paint(frameAt(zone.id+"-build", 0).image || still(zone.id+"-empty"), (k-.55)/.45, 1.12-.12*k);
    } else if (segment.type==="pass") {
      /* Straight from the finished zone to the next empty plot: the last frame drifts away as the next one settles in. */
      const k = ease(t);
      const previous = zones[segment.from];
      paint(frameAt(previous.id+"-build", 1).image || still(previous.id+"-front"), 1, 1+k*.16, .5, .5);
      photo(previous.id+"-front", 1, 1+k*.16);
      paint(frameAt(zone.id+"-build", 0).image || still(zone.id+"-empty"), k, 1.16-.16*k, .5, .5);
    } else if (segment.type==="build") {
      const result = frameAt(zone.id+"-build", t);
      if (!paint(result.image)) paint(still(t<.5 ? zone.id+"-empty" : zone.id+"-front"));
      /* The film's last, nearly still moments melt into the sharp photo laid exactly over it. */
      if (t>.82) photo(zone.id+"-front", ease(clamp01((t-.82)/.18)));
      progress = result;
    } else if (segment.type==="hold") {
      /* The sharp photo, in exactly the film's framing, so nothing moves at the end (the film's frame stays under it). */
      if (!paint(frameAt(zone.id+"-build", 1).image)) paint(still(zone.id+"-front"));
      photo(zone.id+"-front");
    } else if (segment.type==="zoomout") {
      const k = ease(t);
      paint(master, 1, 2.7-1.7*k, zone.x/100, zone.y/100, 1-k);
      const fade = 1-clamp01(k/.45);
      if (!photo(zone.id+"-front", fade)) paint(frameAt(zone.id+"-build", 1).image || still(zone.id+"-front"), fade);
      showSpots = k>.85;
    }

    section.classList.toggle("shows-model", showSpots);
    section.style.setProperty("--journey-progress", (value/total).toFixed(4));
    section.style.setProperty("--hero-show", segment.type==="hero" ? (1-t*.6).toFixed(3) : segment.type==="intro" ? Math.max(0,.4-t*4).toFixed(3) : "0");
    entry?.classList.toggle("is-faded", !(segment.type==="hero" || (segment.type==="intro" && t<.1)));
    /* Frames load roughly first (every 16th, 8th, 4th…), so the film can already be scrubbed while the rest comes in.
       The note only shows when the frame on screen is visibly far from the one asked for. */
    const film = progress?.entry;
    const waiting = film && !film.failed && film.count && progress.gap>2;
    loading.hidden = !waiting;
    if (waiting) loading.textContent = "Se încarcă filmul " + Math.round(film.loaded/film.count*100) + "%";
    placeSpots();
    if (segment!==lastSegment) { lastSegment = segment; prepare(segment); narrate(segment); }
    describe(segment, t);
    if (current!==target) frame = requestAnimationFrame(draw);
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(draw); }

  function placeSpots() {
    const master = still("master");
    if (!master.naturalWidth) return;
    const box = cover(master);
    const ratio = canvas.width/stage.clientWidth;
    for (const button of spots.children) {
      const zone = zones[button.dataset.journeyZone];
      const x = (box.x+zone.x/100*box.width)/ratio, y = (box.y+zone.y/100*box.height)/ratio;
      button.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      button.classList.toggle("label-left", x>stage.clientWidth*.74 || Boolean(zone.labelLeft));
    }
  }

  /* The rail under the model marks the zone you are in. (The line of text over the model was taken out: it covered the map.) */
  function narrate(segment) {
    rail.querySelectorAll("button").forEach((button, index) => button.setAttribute("aria-current", String(index===segment.zone)));
  }

  function describe(segment, t) {
    const visible = (segment.type==="build" && t>.55) || segment.type==="hold" || (segment.type==="zoomout" && t<.25);
    section.classList.toggle("shows-card", visible);
    section.classList.toggle("is-holding", segment.type==="hold");
    if (!visible || shownCard===segment.zone) return;
    shownCard = segment.zone;
    const zone = zones[segment.zone];
    const lists = (zone.lists || []).map(key => {
      const items = (legend?.nibiru || legend)?.[key];
      if (!items) return "";
      return `<details><summary>${listNames[key]} <span>${Object.keys(items).length}</span></summary>
        <ol>${Object.entries(items).map(([number, name]) => `<li value="${esc(number)}">${esc(name)}</li>`).join("")}</ol></details>`;
    }).join("");
    card.innerHTML = `
      <h2>${zone.title}</h2>
      <p class="entry-kicker"><span></span> ${String(segment.zone+1).padStart(2,"0")} / ${zones.length} <span class="entry-divider">/</span> ${esc(mode==="bp" ? "Beach, Please!" : "NIBIRU")}</p>
      <p class="journey-alt">${esc(label(zone))}</p>
      <p>${esc(zone.info)}</p>
      ${mode==="bp" && zone.id==="main_stage" ? `
        <div class="journey-sightline">
          ${map.supports3d ? button("view","Cum se vede de aici?","primary-button","eye","gold")
            : '<button type="button" class="primary-button" data-stage-view="beach-please">Cum se vede de aici?</button>'}
          <button type="button" class="text-button" data-stage-view="neversea">Compară cu Neversea</button>
        </div>` : ""}
      <div class="journey-turn" role="group" aria-label="Treci la altă zonă">
        <button type="button" data-step="-1" ${segment.zone===0 ? "disabled" : ""}>${icon("back",14)}${segment.zone>0 ? esc(plain(zones[segment.zone-1])) : "Zona anterioară"}</button>
        <button type="button" data-step="1" ${segment.zone===zones.length-1 ? "disabled" : ""}>${segment.zone<zones.length-1 ? esc(plain(zones[segment.zone+1])) : "Zona următoare"}${icon("chevron",14)}</button>
      </div>
      ${lists}
`;
  }
  const plain = zone => zone.title.replace(/<[^>]+>/g,"").replace(/\.$/,"");

  /* ---------- Scroll and the wheel ----------
     The page scroll plays the hero, the intro (the city builds itself) and lands on the whole model.
     On the model the wheel works like zooming a map: wheel UP flies into the zones, one after another;
     wheel DOWN flies back out, and once back on the whole model it continues down the page. */
  const overviewSegment = segmentOf("overview");
  const zoneBase = overviewSegment.start+overviewSegment.length;   // where the zones start on the film
  const zoneEnd = total-zoneBase;                                  // through the last zone, back to the whole model
  const pageEnd = zoneBase;                                        // the page scroll only covers hero, intro, model
  let zoneProgress = 0, pageValue = 0, glide = 0;

  let top = 0;
  function measure() {
    const header = document.querySelector(".site-header");
    top = header && getComputedStyle(header).position==="sticky" ? header.offsetHeight : 0;
    section.style.setProperty("--journey-top", top+"px");
    section.style.setProperty("--journey-length", pageEnd);
    /* Resizing a canvas wipes it, so only resize when the size really changed, and always redraw after. */
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    const width = Math.round(stage.clientWidth*ratio), height = Math.round(stage.clientHeight*ratio);
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width = width;
      canvas.height = height;
    }
    schedule();
  }
  const unit = () => stage.clientHeight;
  const onOverview = () => pageValue>=overviewSegment.start+overviewSegment.length*.25;
  function aim() {
    target = zoneProgress>0 ? zoneBase+zoneProgress : Math.min(pageValue, pageEnd-.002);
    bar.style.transform = `scaleX(${(target/total).toFixed(4)})`;
    section.classList.toggle("in-zones", zoneProgress>0);
    schedule();
  }
  function read() {
    const travel = section.offsetHeight-unit();
    const value = travel>0 ? Math.min(1, Math.max(0, (top-section.getBoundingClientRect().top)/travel)) : 0;
    pageValue = value*pageEnd;
    if (zoneProgress>0 && !onOverview()) { stopGlide(); zoneProgress = 0; }
    /* When the model came into view (a fresh wheel down after that goes on to the next section). */
    const onModel = onOverview() && pageValue<pageEnd-.02;
    if (onModel && !wasOnModel) restedAt = performance.now();
    wasOnModel = onModel;
    aim();
  }
  let wasOnModel = false;
  function scrollToPosition(position, smooth = true) {
    const travel = section.offsetHeight-unit();
    const y = scrollY+section.getBoundingClientRect().top-top+travel*(Math.min(position,pageEnd)/pageEnd);
    scrollTo({ top:y, behavior: smooth && !reduced.matches ? "smooth" : "auto" });
  }
  function toOverview() {
    if (!onOverview() || pageValue>=pageEnd-.02) scrollToPosition(overviewSegment.start+overviewSegment.length*.6, false);
    read();
  }
  function setZones(value) {
    zoneProgress = Math.max(0, value);
    /* After the last zone the film is back on the whole model, exactly like the start: loop round. */
    if (zoneProgress>=zoneEnd-.005) { zoneProgress = 0; current = target = Math.min(pageValue, pageEnd-.002); }
    aim();
  }
  function stopGlide() { cancelAnimationFrame(glide); glide = 0; }
  function glideZones(to, duration = 1500) {
    stopGlide();
    const from = zoneProgress, begin = performance.now();
    if (reduced.matches) { setZones(to); return; }
    const tick = now => {
      const k = Math.min(1, (now-begin)/duration);
      setZones(from+(to-from)*(k<.5 ? 2*k*k : 1-Math.pow(-2*k+2,2)/2));
      glide = k<1 ? requestAnimationFrame(tick) : 0;
    };
    glide = requestAnimationFrame(tick);
  }
  const holdAt = index => { const hold = segmentOf("hold", index); return hold.start+hold.length*.3-zoneBase; };

  /* Jumping to a zone flies in from the whole model to that zone, then the film plays it in. */
  function goToZone(index) {
    leaving = null;
    toOverview();
    walk(index);
    const before = segmentOf("zoomin", index);
    zoneProgress = before.start-zoneBase+.001;
    current = target = before.start;
    aim();
    glideZones(holdAt(index), 1300);
  }
  /* ◀ ▶ glide to the neighbouring zone: the film plays through the pass and the build on the way. When that zone is not
     next to this one on the current walk, the walk is re-drawn around them first (the picture does not change). */
  function step(direction) {
    const index = lastSegment?.zone;
    if (index===undefined) return;
    const next = index+direction;
    if (next<0 || next>=zones.length) return;
    if (order[order.indexOf(index)+direction]!==next) {
      stopGlide();
      walk(direction>0 ? index : next);
      zoneProgress = holdAt(index);
      current = target = zoneBase+zoneProgress;
      aim();
    }
    glideZones(holdAt(next), 1700);
  }

  /* The zone nearest to a point on the screen (the cursor, or where a finger touched the model). */
  function zoneAt(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    let best = 0, distance = Infinity;
    zones.forEach((zone, index) => {
      const point = pointOf(zone.x, zone.y);
      if (!point) return;
      const d = Math.hypot(point.x-(clientX-rect.left), point.y-(clientY-rect.top));
      if (d<distance) { distance = d; best = index; }
    });
    return best;
  }
  /* On the model, the zone under the cursor lights up, the hint names it and its film starts loading. */
  function aimAt(index) {
    if (index===aimed) return;
    aimed = index;
    spots.querySelectorAll(".journey-spot").forEach((spot, i) => spot.classList.toggle("is-aimed", i===index));
    if (lastSegment?.type==="overview") { prepare(lastSegment); narrate(lastSegment); }
  }
  stage.addEventListener("mousemove", event => {
    if (zoneProgress===0 && !leaving && section.classList.contains("shows-model")) aimAt(zoneAt(event.clientX, event.clientY));
  });
  stage.addEventListener("mouseleave", () => aimAt(-1));

  /* Wheel down in a zone: one move flies straight back out to the whole model (no rewinding through every zone). */
  function leave() {
    if (leaving) return;
    stopGlide();
    const snapshot = document.createElement("canvas");
    snapshot.width = canvas.width;
    snapshot.height = canvas.height;
    snapshot.getContext("2d").drawImage(canvas, 0, 0);
    leaving = { zone: lastSegment?.zone ?? entryZone, start: performance.now(), snapshot };
    section.classList.remove("in-zones");
    schedule();
  }
  /* Wheel down while resting on the model: glide on to the next section in one move, instead of several dead notches. */
  let restedAt = 0, lastWheel = 0, onward = 0;
  function onwards() {
    const from = scrollY, to = scrollY+section.getBoundingClientRect().bottom-top, begin = performance.now();
    if (reduced.matches) { scrollTo(0, to); return; }
    const tick = now => {
      const k = Math.min(1, (now-begin)/650);
      scrollTo(0, from+(to-from)*(1-Math.pow(1-k, 3)));
      onward = k<1 ? requestAnimationFrame(tick) : 0;
    };
    onward = requestAnimationFrame(tick);
  }

  addEventListener("wheel", event => {
    if (section.hidden || event.ctrlKey || event.target.closest?.(".journey-card, .journey-panel, .journey-results")) return;
    const now = performance.now(), pause = now-lastWheel;
    lastWheel = now;
    const delta = event.deltaY*(event.deltaMode===1 ? 16 : event.deltaMode===2 ? unit() : 1);
    if (onward || leaving) { event.preventDefault(); return; }   // a glide is playing: let it finish
    if (zoneProgress>0) {
      event.preventDefault();
      if (delta>2) { leave(); return; }
      stopGlide();
      setZones(zoneProgress-delta/unit()*.9);
      return;
    }
    if (!onOverview() || pageValue>=pageEnd-.02) return;           // hero and intro: the page scrolls as usual
    if (delta<0) {
      /* Wheel up on the model flies into the zone under the cursor and walks on from there. */
      event.preventDefault();
      stopGlide();
      walk(zoneAt(event.clientX, event.clientY));
      setZones(-delta/unit()*.9);
    } else if (delta>0 && (pause>350 || now-restedAt>900) && now-restedAt>250) {
      /* A fresh wheel down while looking at the model: on to the next section. (Still scrolling down from the intro
         in one go just carries on through, so the model is never skipped.) */
      event.preventDefault();
      onwards();
    }
  }, { passive:false });

  /* Phones: swiping up on the model flies into the zone under the finger; swiping down in a zone flies back out. */
  let touchY = null, touchX = null;
  stage.addEventListener("touchstart", event => { touchY = event.touches[0].clientY; touchX = event.touches[0].clientX; }, { passive:true });
  stage.addEventListener("touchmove", event => {
    if (touchY===null || event.target.closest(".journey-card, .journey-panel, .journey-results")) return;
    const y = event.touches[0].clientY, dy = touchY-y;
    if (leaving) { event.preventDefault(); return; }
    if (zoneProgress>0 && dy<-6) { event.preventDefault(); touchY = null; leave(); return; }
    if (!(zoneProgress>0 || (onOverview() && pageValue<pageEnd-.02 && dy>0))) { touchY = y; return; }
    event.preventDefault();
    stopGlide();
    if (zoneProgress===0) walk(zoneAt(touchX, touchY));
    touchY = y;
    if (dy>0) setZones(zoneProgress+dy/unit()*1.4);
  }, { passive:false });
  stage.addEventListener("touchend", () => { touchY = null; }, { passive:true });

  addEventListener("scroll", read, { passive:true });
  addEventListener("resize", () => { measure(); read(); });
  section.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.journeyZone!==undefined) goToZone(Number(button.dataset.journeyZone));
    else if (button.dataset.step) step(Number(button.dataset.step));
    else if (button.dataset.journey==="skip") { stopGlide(); zoneProgress = 0; aim(); document.getElementById("festival-story-title")?.scrollIntoView({ behavior:"smooth" }); }
    else if (button.dataset.journeyResult) { results.hidden = true; search.value = ""; goToZone(Number(button.dataset.journeyResult)); }
  });

  /* Search the real legend: restaurants, cafés, shops, places and partners. */
  const zoneForPlace = { A:"arena", B:"essence_stage", C:"beer_garden", D:"the_fool", E:"hype_play", F:"fun_park", G:"planets", H:"fun_park", I:"space_theatre", J:"lidl_zipline", O:"sports", P:"sports", Q:"sports", V:"space_theatre" };
  const zoneForStage = { A:"main_stage", B:"essence_stage", C:"arena", D:"the_fool" };
  const zoneForExperience = { E:"hype_play", F:"fun_park", G:"dinner_sky", H:"fun_park", I:"space_theatre", J:"lidl_zipline",
    K:"fashion_street", L:"fashion_street", M:"fashion_street" };
  let index = [];
  function buildIndex() {
    /* Each festival's manifest.json has its own legend: Beach, Please! lists its stages and music spots, NIBIRU its places A–V. */
    const lg = legend.nibiru || legend;
    const each = (items, fn) => { if (items && typeof items==="object") for (const [k, v] of Object.entries(items)) if (typeof v==="string") fn(k, v); };
    const push = (name, where, zone) => index.push({ name, where, zone: zone && pick(zone) ? zones.indexOf(pick(zone)) : -1 });
    each(lg.food_corner, (n, v) => push(v, "Food Corner "+n, "food_corner"));
    each(lg.cafenea_bar, (n, v) => push(v, "Cafenea / bar "+n, "food_corner"));
    each(lg.fashion_street, (n, v) => push(v, "Fashion Street "+n, "fashion_street"));
    each(lg.locatii, (k, v) => push(v, "NIBIRU · "+k, zoneForPlace[k]));
    each(legend.scene_si_music_spots || legend.beach_please?.stages_music, (k, v) => push(v, "Beach, Please! · "+k, zoneForStage[k]));
    /* Beach, Please! after the official map: its own legend keys and letters. */
    each(lg.food, (n, v) => push(v, "Food Corner "+n, "food_corner"));
    each(lg.cafe_bar, (n, v) => push(v, "Cafe / bar "+n, "food_corner"));
    each(lg.fashion, (n, v) => push(v, "Fashion "+n, "fashion_street"));
    each(lg.scene, (k, v) => push(v, "Scena "+k, zoneForStage[k]));
    each(lg.music_spots, (k, v) => push(v, "Music spot "+k, "music_spots"));
    each(lg.experiente, (k, v) => push(v, "Experiență "+k, zoneForExperience[k]));
    each(lg.sport, (k, v) => push(v, "Sport "+k, "sports"));
    const partnerZone = mode==="bp" ? { B:"lidl_zipline", U:"space_theatre" } : { D:"lidl_zipline", E:"lidl_zipline" };
    each(lg.parteneri, (k, v) => push(v, "Partener · "+k, partnerZone[k] || null));
  }
  search.addEventListener("input", () => {
    const query = search.value.trim().toLowerCase();
    if (!query) { results.hidden = true; return; }
    const found = index.filter(item => item.name.toLowerCase().includes(query)).slice(0, 12);
    results.innerHTML = found.length ? found.map(item =>
      `<button type="button" ${item.zone>=0 ? `data-journey-result="${item.zone}"` : "disabled"}>${esc(item.name)}<small>${esc(item.where)}${item.zone<0 ? " · fără zonă pe machetă" : ""}</small></button>`).join("")
      : "<p>Nimic găsit.</p>";
    results.hidden = false;
  });

  /* The tools that sat on the model (Acum pe scene, Traseu, Aglomerație, SOS) were taken out: each one has its place on the
     site — what plays now and your route on the Program page, the crowds in "Pulsul festivalului", SOS in the header. */

  /* The model is the festival map: "Hartă", "Intră pe hartă" and places elsewhere on the page open it here. */
  const placeZone = { main:"main_stage", gold:"main_stage", general:"main_stage", vip:"main_stage", orbit:"essence_stage", arena:"arena", neon:"hype_play",
    deck:"space_theatre", chevron: mode==="bp" ? "music_spots" : "the_fool", food:"food_corner", village:"fashion_street", rest:"planets", water:"food_corner", gate:"entrance", east:"entrance", aid:"entrance",
    aidWest: mode==="bp" ? "vip_zone" : "main_stage" };
  function onModel(then) {
    if (section.hidden && typeof switchPage==="function") switchPage("home");
    requestAnimationFrame(() => requestAnimationFrame(() => { measure(); then(); }));
  }
  document.addEventListener("click", event => {
    const button = event.target.closest('[data-nav="map"], [data-place]');
    if (!button || (section.contains(button) && !entry?.contains(button))) return;
    if (typeof state!=="undefined" && state.role!=="participant") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (button.dataset.nav==="map") {
      onModel(() => {
        stopGlide();
        zoneProgress = 0;
        toOverview();
        current = target;
      });
    } else {
      const place = button.dataset.place;   // a stage/place id, or "z:<zone id>" for a zone of the model directly
      const zone = pick(place.startsWith("z:") ? place.slice(2) : placeZone[place]) || pick("essence_stage") || zones[0];
      onModel(() => goToZone(zones.indexOf(zone)));
    }
  }, true);

  /* ---------- Festival picker in the header: every festival in one list, with its model. Picking one rebuilds the interface. ---------- */
  const picker = document.querySelector(".festival-picker");
  if (picker) {
    const current = picker.querySelector(".festival-current");
    const menu = picker.querySelector(".festival-menu");
    const list = picker.querySelector(".festival-list");
    picker.querySelector(".festival-current-name").textContent = festival.name;
    const renderList = () => {
      list.innerHTML = Object.entries(festivals).map(([id, item], index) => `
        <button type="button" class="festival-option" data-festival="${id}" aria-current="${id===festivalId}" style="--i:${index}">
          <img src="${item.base}img/master.webp" alt="" loading="lazy">
          <span><strong>${esc(item.name)}</strong><small>${esc(item.where)}</small></span>${id===festivalId ? '<i aria-hidden="true">✓</i>' : '<i aria-hidden="true">→</i>'}
        </button>`).join("");
    };
    const toggle = open => {
      menu.hidden = !open;
      current.setAttribute("aria-expanded", String(open));
      if (open) renderList();
    };
    current.addEventListener("click", () => toggle(menu.hidden));
    picker.addEventListener("click", event => {
      const option = event.target.closest("[data-festival]");
      if (!option) return;
      if (option.dataset.festival===festivalId) { toggle(false); return; }
      try { localStorage.setItem("vibesync-festival", option.dataset.festival); } catch {}
      history.scrollRestoration = "manual";
      scrollTo(0, 0);
      location.reload();
    });
    document.addEventListener("click", event => { if (!menu.hidden && !picker.contains(event.target)) toggle(false); });
    document.addEventListener("keydown", event => { if (event.key==="Escape" && !menu.hidden) { toggle(false); current.focus(); } });
  }
  /* The whole page speaks about the chosen festival. */
  const kicker = entry?.querySelector(".entry-kicker");
  if (kicker) kicker.innerHTML = `<span></span> ${esc(festival.name)} <span class="entry-divider">/</span> Costinești`;
  document.title = "VibeSync · " + festival.name;

  /* "Explorează festivalul" and "Descoperă festivalul" on the hero start the film. */
  document.addEventListener("click", event => {
    const button = event.target.closest('[data-action="start-tour"], .entry-scroll');
    if (!button || !entry?.contains(button) || section.hidden) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    scrollToPosition(L.hero + L.intro * .35);
  }, true);

  fetch(base+"manifest.json").then(response => response.json()).then(data => { legend = data.legend; buildIndex(); }).catch(() => {});

  /* The journey belongs to the landing page, like the hero. */
  const sync = () => {
    section.hidden = !entry || entry.hidden;
    if (!section.hidden) { measure(); read(); }
  };
  if (entry) new MutationObserver(sync).observe(entry, { attributes:true, attributeFilter:["hidden"] });
  relabel();
  sync();
  still("master"); still("empty_base");
  /* The background download and its service worker were taken out (they made the site heavier): remove any worker and
     storage a browser kept from that version, so frames load straight from the site again. The two workers the app still
     uses stay: sw.js (offline) and firebase-messaging-sw.js (push); without the second, this browser stops getting alerts. */
  const KEEP = ["/sw.js", "/firebase-messaging-sw.js"];
  const script = item => { const worker = item.active || item.waiting || item.installing; return worker ? new URL(worker.scriptURL).pathname : ""; };
  navigator.serviceWorker?.getRegistrations?.().then(list => list.filter(item => !KEEP.includes(script(item))).forEach(item => item.unregister())).catch(() => {});
  window.caches?.keys().then(names => names.filter(name => name.startsWith("vibesync-media-")).forEach(name => caches.delete(name))).catch(() => {});
})();
