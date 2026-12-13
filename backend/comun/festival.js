"use strict";

const festivalModel = (() => {
  /* Ora festivalului. În aplicația de telefon (mobile.html și staff.html pun VIBESYNC_REAL_TIME) e ora reală a României: în
     fiecare minut pagina primește evenimentul „vs-clock”, iar concertele trec singure din „urmează” în „live” și „încheiat”.
     Pe site, la organizator, pe server și în teste rămâne ora demonstrativă, 19:45. */
  const realTime = typeof window !== "undefined" && window.VIBESYNC_REAL_TIME === true;
  const romania = realTime ? new Intl.DateTimeFormat("en-GB", { hour:"2-digit", minute:"2-digit", hourCycle:"h23", timeZone:"Europe/Bucharest" }) : null;
  let clock = realTime ? romania.format(new Date()) : "19:45";
  if (realTime) {
    const tick = () => {
      const next = romania.format(new Date());
      if (next === clock) return;
      clock = next;
      window.dispatchEvent(new CustomEvent("vs-clock", { detail: clock }));
    };
    setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
  }
  const stages = {
    main: { name:"Beach, Please! Stage", description:"Scenă principală", image:"assets/nova-rift.webp", photo:"DJ la pupitrul de mixaj, în lumină violetă", zones:["gold","general"] },
    orbit: { name:"Space Theatre", description:"Piața rotundă cu scena futuristă", image:"assets/orbit-stage.webp", photo:"Pupitrul de la Space Theatre, în lumină turcoaz", zones:["orbit"] },
    neon: { name:"Hype Play", description:"Clădirea neagră cu neon și cupola geodezică", zones:["neon"] },
    deck: { name:"Essence Stage", description:"A doua scenă, pe diagonală, lângă plajă și tiroliană", zones:["deck"] },
    arena: { name:"Beach Arena", description:"Structura circulară cu nisip și palmieri", zones:["arena"] },
    chevron: { name:"Eclipse Music Spot", description:"Music spot-ul mic de pe peluză, cu DJ toată seara", zones:["chevron"] },
  };
  /* NIBIRU are scenele lui: același loc pe machetă (aceleași id-uri, deci harta, culorile și programul merg la fel),
     dar numele și descrierea NIBIRU. Festivalul ales vine din selectorul de sus (localStorage „vibesync-festival”);
     la schimbarea lui pagina se reîncarcă, deci ajunge să citim o dată, aici. */
  let chosenFestival = "beach_please";
  try { chosenFestival = localStorage.getItem("vibesync-festival") || chosenFestival; } catch {}
  if (chosenFestival === "nibiru") Object.assign(stages, {
    main: { ...stages.main, name:"Lawn Tent", description:"Cortul mare cu dungi de pe peluză", image:"assets/macheta-nibiru/img/lawn_tent-front.webp", photo:"Cortul cu dungi de pe peluză, plin de lume" },
    orbit: { ...stages.orbit, description:"Cupola Space Theatre din centrul orașului-festival" },
    neon: { ...stages.neon, description:"Clădirea neagră Hype Play, cu neon" },
    deck: { ...stages.deck, name:"Central Stage", description:"Scena centrală NIBIRU, în nord, aproape de plajă" },
    arena: { ...stages.arena, name:"NIBIRU Arena", description:"Arena circulară, scena cea mare a NIBIRU" },
    chevron: { ...stages.chevron, name:"Berăria NIBIRU", description:"Berăria cu DJ toată seara, lângă scena mare" },
  });
  const tickets = {
    general: { name:"Acces general", price:229, entry:"Intrarea A" },
    gold: { name:"Golden Circle", price:349, entry:"Intrarea A" },
    vip: { name:"VIP", price:649, entry:"Intrarea A" },
  };
  const zones = {
    gold: { ...tickets.gold, crowd:64, description:"Acces în zona delimitată din fața Beach, Please! Stage, pe ambele părți ale aleii neon." },
    general: { ...tickets.general, crowd:82, description:"Câmpul principal de public, în spatele Golden Circle." },
    orbit: { name:"Public Space Theatre", price:229, entry:"Intrarea B", crowd:37, description:"Piața cu spirală de nisip, cu acces inclus în biletul general." },
    neon: { name:"Public Hype Play", price:229, entry:"Intrarea B", crowd:57, description:"Zona de public din fața clădirii cu dom verde." },
    deck: { name:"Public Essence Stage", price:229, entry:"Intrarea A", crowd:36, description:"Zona de public de pe promenada din nord-est." },
    arena: { name:chosenFestival==="nibiru" ? "Public NIBIRU Arena" : "Public Beach Arena", price:229, entry:"Intrarea B", crowd:68, description:"Arena cu nisip în raze, cu acces din piațeta centrală." },
    chevron: { name:"Public Eclipse Music Spot", price:229, entry:"Intrarea B", crowd:29, description:"Zona mică de public din jurul music spot-ului Eclipse." },
    vip: { ...tickets.vip, name:"Zona VIP", crowd:42, description:"Terasa înălțată din vest, lângă câmpul Beach, Please! Stage, cu bar și toalete separate. Include și Golden Circle." },
  };
  /* Programul serii (Day 4), separat pe festival. Sloturile (id, scenă, oră) sunt aceleași la amândouă, ca să meargă la fel
     salvările, modificările trimise de organizator, notificările și testele; artistul, genul, câți l-au salvat și
     descrierea sunt ale fiecărui festival. Orele sunt demonstrative. */
  const slots = [
    { id:"vesper", stage:"deck", start:"19:00", end:"19:52" },
    { id:"solene", stage:"arena", start:"19:05", end:"19:58" },
    { id:"mira", stage:"orbit", start:"19:10", end:"19:55" },
    { id:"nova", stage:"main", start:"19:15", end:"19:55" },
    { id:"pixel", stage:"neon", start:"19:20", end:"19:54" },
    { id:"luna", stage:"main", start:"20:00", end:"20:45" },
    { id:"echo", stage:"orbit", start:"20:10", end:"20:30" },
    { id:"satin", stage:"chevron", start:"20:35", end:"21:05" },
    { id:"soft", stage:"orbit", start:"20:55", end:"21:25" },
    { id:"atlas", stage:"deck", start:"21:00", end:"21:35" },
    { id:"aurora", stage:"arena", start:"21:05", end:"21:35" },
    { id:"chromatic", stage:"neon", start:"21:10", end:"21:35" },
    { id:"noir", stage:"orbit", start:"21:40", end:"22:15", cancelled:true },
    { id:"neon-vale", stage:"main", start:"21:45", end:"22:30" },
    { id:"valence", stage:"chevron", start:"22:05", end:"22:35" },
    { id:"motans", stage:"main", start:"22:45", end:"23:45" },
  ];
  /* [artist, gen, câți l-au salvat, descriere] pentru fiecare slot. */
  const lineups = {
    beach_please: {
      vesper: ["RAVA", "Trap", 918, "Trap nou, cu refrene scurte, la apus lângă mare."],
      solene: ["Killa Fonic", "Trap", 1103, "Trap cu energie mare, pentru prima parte a serii la Beach Arena."],
      mira: ["Nemzzz", "UK rap", 740, "Rap britanic, cu flow rapid și beat-uri reci."],
      nova: ["Ian", "Trap", 1380, "Deschide scena principală cu piesele pe care publicul le știe pe de rost."],
      pixel: ["HVNDS", "Hip-hop", 686, "Hip-hop cu beat-uri grele, în clădirea cu neon de la Hype Play."],
      luna: ["Tyla", "Amapiano", 1248, "Amapiano și pop sud-african, cu dansatori pe scenă."],
      echo: ["M.G.L.", "Trap", 624, "Set scurt de trap, între două concerte mari."],
      satin: ["DJ Moon", "DJ set", 543, "DJ set pe music spot-ul de pe peluză, aproape de public."],
      soft: ["Lino Golden", "Hip-hop", 415, "Hip-hop cu trupă live și invitați surpriză."],
      atlas: ["Azteca", "Trap", 1314, "Trap cu refrene strigate de public, la Essence Stage, lângă mare."],
      aurora: ["Șatra B.E.N.Z.", "Trap", 854, "Manele-trap cu tot publicul în picioare, la Beach Arena."],
      chromatic: ["CANDYBOII", "Trap", 532, "Trap de club, cu lasere, în clădirea neagră de la Hype Play."],
      noir: ["Deliric", "Hip-hop", 330, "Hip-hop. Concertul din seara asta a fost anulat."],
      "neon-vale": ["B.U.G. Mafia", "Hip-hop", 1938, "Hip-hop românesc clasic pe scena principală, înainte de headliner."],
      valence: ["Nane", "Hip-hop", 762, "Hip-hop pentru ultimii rămași pe peluză."],
      motans: ["Don Toliver", "Hip-hop", 2140, "Headlinerul serii pe scena principală, cu tot show-ul de lumini și artificii."],
    },
    nibiru: {
      vesper: ["Irina Rimes", "Pop", 918, "Pop cu voce caldă și piese cântate în cor de public, la Central Stage."],
      solene: ["Stefania", "Pop", 1103, "Pop dansant, pentru prima parte a serii la NIBIRU Arena."],
      mira: ["Subcarpați", "Hip-hop alternativ", 740, "Hip-hop alternativ cu folclor, percuție live și multă energie pe scenă."],
      nova: ["Sickotoy", "Dance", 1380, "Dance și remixuri la pupitru, cu show de lumini în Lawn Tent."],
      pixel: ["DJ Asto", "House", 686, "House la pupitru, în clădirea cu neon de la Hype Play."],
      luna: ["Smiley", "Pop", 1248, "Pop cu trupa live; concertul cel mai salvat din prima parte a serii."],
      echo: ["Alina Eremia", "R&B", 624, "R&B și pop cu voce live, perfect pentru pauza dintre două concerte mari."],
      satin: ["Vama", "Pop-rock", 543, "Pop-rock cu piese cântate de toată berăria."],
      soft: ["Om la Lună", "Rock alternativ", 415, "Rock alternativ cu chitare și trupă completă."],
      atlas: ["Carla's Dreams", "Pop", 1314, "Pop cu piese pe care le știe toată lumea, la Central Stage."],
      aurora: ["Inna", "Dance", 1854, "Dance cu hiturile care au plecat din România în toată lumea, la NIBIRU Arena."],
      chromatic: ["Alexandra Stan", "Dance", 532, "Dance și pop de club, cu lasere, în clădirea neagră de la Hype Play."],
      noir: ["Shimza", "Afro house", 330, "Afro house. Setul din seara asta a fost anulat."],
      "neon-vale": ["The Motans", "Pop-rock", 1938, "Pop-rock cu toată trupa, înainte de headliner."],
      valence: ["Zdob și Zdub", "Rock", 762, "Rock cu fanfară, pentru ultimii rămași la berărie."],
      motans: ["DJ Snake", "EDM", 2140, "Headlinerul serii în Lawn Tent: EDM, lasere și artificii până la final."],
    },
  };
  const lineup = lineups[chosenFestival] || lineups.beach_please;
  const schedule = slots.map(slot => {
    const [name, genre, saves, bio] = lineup[slot.id];
    return { ...slot, name, genre, saves, bio };
  });
  /* Concertul-surpriză nu mai e în program din oficiu: îl trimite organizatorul din panou (api.js → Firestore),
     iar participanții îl primesc ca notificare și îl văd în program. Acestea sunt doar valorile propuse în formular. */
  const surprise = chosenFestival==="nibiru"
    ? { id:"surprise", artist:"Andra", stage:"orbit", start:"20:32", end:"20:47", genre:"Pop" }
    : { id:"surprise", artist:"Puya", stage:"orbit", start:"20:32", end:"20:47", genre:"Hip-hop" };
  const genres = [...new Set(schedule.map(show=>show.genre))];

  // The same waypoints draw the permanent paths and the recommended route.
  const paths = [
    { from:"main", to:"junction", minutes:2, points:[[-18,-1],[-11,1],[-6.5,5]] },
    { from:"junction", to:"orbit", minutes:2, points:[[-6.5,5],[-3,11],[3,14],[5.3,15]] },
    { from:"junction", to:"arena", minutes:2, points:[[-6.5,5],[0,3.2],[7.25,3.25],[15.6,3]] },
    { from:"arena", to:"chevron", minutes:2, points:[[15.6,3],[17.8,7.2],[24,8.7],[31.6,8],[34,7.5]] },
    { from:"orbit", to:"neon", minutes:2, points:[[5.3,15],[11,16.2],[20,15.5],[27.5,14.5]] },
    { from:"chevron", to:"neon", minutes:1, points:[[34,7.5],[36,12],[32,14],[27.5,14.5]] },
    { from:"arena", to:"deck", minutes:3, points:[[15.6,3],[17,-7],[25,-15],[30,-20],[37,-23]] },
    { from:"deck", to:"chevron", minutes:4, points:[[37,-23],[43,-18],[46,-9],[43,0],[34,7.5]] },
  ];

  const minutes = time => {
    const parsed = /^([0-2]\d):([0-5]\d)$/.exec(time);
    return parsed && Number(parsed[1])<24 ? Number(parsed[1])*60+Number(parsed[2]) : NaN;
  };
  const timeAt = value => String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");

  /* Zona ca loc, pentru staff și organizator: „Acces general” e un bilet, pe teren e „Câmpul principal”. */
  const placeName = id => id==="general" ? "Câmpul principal" : String(zones[id]?.name || id || "").replace(/^Public /, "");

  function audienceZone(stage) {
    return stage==="main" ? "general" : stage;
  }

  function crowdLevel(value) {
    return value>75 ? {label:"Ridicată",color:"#ff9ba7"} : value>50 ? {label:"Moderată",color:"#f6c981"} : {label:"Redusă",color:"#86eac1"};
  }

  function routeBetween(from,to,conditions=zones) {
    if (from===to || !stages[from] || !stages[to]) return null;
    const best = new Map([[from,{base:0,points:[]}]]);
    const pending = new Set(paths.flatMap(path=>[path.from,path.to]));
    while (pending.size) {
      const current = [...pending].filter(id=>best.has(id)).sort((one,two)=>best.get(one).base-best.get(two).base)[0];
      if (!current || current===to) break;
      pending.delete(current);
      for (const path of paths) {
        if (path.from!==current && path.to!==current) continue;
        const next = path.from===current ? path.to : path.from;
        const base = best.get(current).base+path.minutes;
        if (!pending.has(next) || base>=(best.get(next)?.base ?? Infinity)) continue;
        const points = path.from===current ? path.points : [...path.points].reverse();
        best.set(next,{base,points:[...best.get(current).points,...points.slice(best.get(current).points.length ? 1 : 0)]});
      }
    }
    const route = best.get(to);
    if (!route) return null;
    const delay = Math.round((conditions[audienceZone(from)].crowd+conditions[audienceZone(to)].crowd)/45);
    return {from,to,base:route.base,minutes:route.base+delay,delay,points:route.points};
  }

  /* Programul live pus de organizator din pagina Organizator (Firestore, program/<festival>, backend/program/program-live.js):
     pentru fiecare concert artistul, genul, scena, orele sau anularea; concertele noi au id-ul „x-…”. Se aplică peste
     programul de bază, la toți (site, telefon, panou), înaintea modificărilor demo din browser (updates). */
  let liveShows = {};
  const SHOW_KEYS = ["name","genre","stage","start","end","cancelled","bio"];
  function setLiveProgram(shows) {
    const next = {};
    for (const [id, item] of Object.entries(shows && typeof shows === "object" ? shows : {})) {
      if (!item || typeof item !== "object" || !/^[\w-]{1,30}$/.test(id)) continue;
      const clean = Object.fromEntries(SHOW_KEYS.filter(key => key in item).map(key => [key, key==="cancelled" ? Boolean(item[key]) : String(item[key]).slice(0, 300)]));
      if (clean.stage && !stages[clean.stage]) delete clean.stage;
      if (clean.start && !Number.isFinite(minutes(clean.start))) delete clean.start;
      if (clean.end && !Number.isFinite(minutes(clean.end))) delete clean.end;
      next[id] = clean;
    }
    liveShows = next;
  }
  const liveProgram = () => liveShows;

  /* live = concertul-surpriză trimis de organizator ({artist, stage, start, end, genre}) sau null. */
  function showsWith(updates = {}, live = null) {
    const statusOf = show => show.cancelled ? "cancelled" : show.end<=clock ? "finished" : show.start<=clock ? "live" : "upcoming";
    /* Concertele adăugate de organizator (id „x-…”), cu toate câmpurile puse. */
    const added = Object.entries(liveShows).filter(([id, item]) => id.startsWith("x-") && item.name && stages[item.stage] && item.start && item.end && item.start<item.end)
      .map(([id, item]) => ({ id, genre:"", bio:"", saves:0, ...item, added:true }));
    const result = [...schedule, ...added].map(original=>{
      const show = {...original,...(original.added ? {} : liveShows[original.id]),...updates[original.id]};
      const status = show.cancelled ? "cancelled" : show.end<=clock ? "finished" : show.start<=clock ? "live"
        : show.start>original.start ? "late" : show.start!==original.start || show.stage!==original.stage ? "moved" : "upcoming";
      return {...show,status};
    });
    if (live && stages[live.stage] && minutes(live.start)<minutes(live.end)) {
      const show = {id:"surprise",name:live.artist || "Concert-surpriză",stage:live.stage,start:live.start,end:live.end,genre:live.genre || "Concert-surpriză",saves:0,surprise:true};
      result.push({...show,status:statusOf(show)});
    }
    return result.sort((first,second)=>first.start.localeCompare(second.start));
  }

  /* Ce a schimbat organizatorul față de programul anunțat: concertele anulate și cele mutate (oră sau scenă). Din ele se
     fac „Modificări de program” și notificările, pe site și pe telefon. skip = concertele care au deja o modificare în listă. */
  function changesIn(shows,skip = new Set()) {
    const list = [];
    for (const original of schedule) {
      const after = shows.find(show=>show.id===original.id);
      if (!after || skip.has(after.id)) continue;
      const before = {...original,name:after.name,genre:after.genre,cancelled:false,status:"upcoming"};
      if (after.cancelled) list.push({key:"initial-"+after.id,before,after});
      else if (after.start!==original.start || after.stage!==original.stage)
        list.push({key:["live",after.id,after.start,after.stage].join("-"),before,after});
    }
    return list;
  }

  function proposalFor(original,proposal) {
    if (proposal.cancelled) return {stage:original.stage,start:original.start,end:original.end,cancelled:true};
    const start = minutes(proposal.start);
    const end = start+minutes(original.end)-minutes(original.start);
    if (!stages[proposal.stage] || !Number.isFinite(start) || start<=minutes(clock) || end>=24*60) return null;
    return {stage:proposal.stage,start:proposal.start,end:timeAt(end),cancelled:false};
  }

  const overlap = (first,second) => first.start<second.end && second.start<first.end;
  function sampleSaved(person,show) {
    let digest = person+2166136261;
    for (const character of show.id) digest = Math.imul(digest^character.charCodeAt(0),16777619)>>>0;
    return digest%3000<show.saves;
  }

  function describeProposal(original,proposal,shows,conditions=zones,isSaved=false) {
    const next = proposalFor(original,proposal);
    if (!next) return { valid:false, reason:"Alege o oră viitoare și o scenă." };
    const unchanged = next.stage===original.stage && next.start===original.start && next.cancelled===Boolean(original.cancelled);
    const available = shows.filter(show=>show.id!==original.id && show.status!=="cancelled");
    const collisions = next.cancelled ? [] : available.filter(show=>show.stage===next.stage && overlap(next,show));
    const saved = original.saves+Number(isSaved);
    const addedConflicts = next.cancelled ? [] : available.filter(show=>{
      const clashes = candidate => {
        if (overlap(candidate,show)) return true;
        const gap = candidate.end<=show.start ? minutes(show.start)-minutes(candidate.end) : minutes(candidate.start)-minutes(show.end);
        return gap < (routeBetween(candidate.stage,show.stage,conditions)?.minutes || 0);
      };
      return clashes(next) && (original.cancelled || !clashes(original));
    });
    let affected = next.cancelled ? saved : Number(isSaved && addedConflicts.length>0);
    if (!next.cancelled) {
      for (let person=0; person<original.saves;person++) {
        if (addedConflicts.some(show=>sampleSaved(person,show))) affected++;
      }
    }
    const notice = next.cancelled ? original.name+" de la "+original.start+" a fost anulat."
      : original.name+" se mută la "+next.start+" pe "+stages[next.stage].name+".";
    const reason = unchanged ? "Varianta păstrează programul curent." : collisions.length ? "Alege un interval liber pe scena propusă." : "";
    return { next,collisions,addedConflicts,saved,affected,notice,reason,valid:!reason };
  }

  function alternativeFor(change,shows,conditions=zones) {
    const {before,after} = change;
    const alternatives = shows.filter(show=>show.id!==after.id && show.id!=="surprise" && show.status!=="cancelled" && show.end>clock && show.stage!==after.stage);
    if (after.cancelled) {
      const show = alternatives.filter(item=>item.start>=clock && overlap(item,before)).sort((a,b)=>
        Math.abs(minutes(a.start)-minutes(before.start))-Math.abs(minutes(b.start)-minutes(before.start))
      )[0];
      const route = show ? routeBetween(before.stage,show.stage,conditions) : null;
      return show && {show,route,source:after.id,cancelled:true};
    }
    if (after.start<=before.start) return null;
    const candidates = [];
    for (const show of alternatives) {
      if (show.start<before.start) continue;
      const route = routeBetween(show.stage,after.stage,conditions);
      if (!route) continue;
      const arrival = minutes(show.end)+route.minutes;
      if (arrival<=minutes(after.start)) candidates.push({show,route,arrival,departure:show.end,buffer:minutes(after.start)-arrival});
    }
    const plan = candidates.sort((a,b)=>a.buffer-b.buffer || a.show.start.localeCompare(b.show.start))[0];
    return plan && {...plan,arrival:timeAt(plan.arrival),source:after.id,cancelled:false};
  }

  /* Zilele: Beach, Please! are Day 0 – Day 4 (7–11 iulie 2027); NIBIRU, orașul-festival de după, are cinci seri în
     sezonul lui (14–18 iulie 2027). Simularea live are loc în Day 4, ultima zi. */
  const days = chosenFestival==="nibiru" ? [
    { id:"d0", label:"Day 0", weekday:"Miercuri", date:"14 iulie" },
    { id:"d1", label:"Day 1", weekday:"Joi", date:"15 iulie" },
    { id:"d2", label:"Day 2", weekday:"Vineri", date:"16 iulie" },
    { id:"d3", label:"Day 3", weekday:"Sâmbătă", date:"17 iulie" },
    { id:"d4", label:"Day 4", weekday:"Duminică", date:"18 iulie" },
  ] : [
    { id:"d0", label:"Day 0", weekday:"Miercuri", date:"7 iulie" },
    { id:"d1", label:"Day 1", weekday:"Joi", date:"8 iulie" },
    { id:"d2", label:"Day 2", weekday:"Vineri", date:"9 iulie" },
    { id:"d3", label:"Day 3", weekday:"Sâmbătă", date:"10 iulie" },
    { id:"d4", label:"Day 4", weekday:"Duminică", date:"11 iulie" },
  ];
  const today = "d4";
  const year = 2027;
  const dayName = (id=today, withYear=false) => {
    const day = days.find(item=>item.id===id) || days.find(item=>item.id===today);
    return day.label+" · "+day.weekday+", "+day.date+(withYear ? " "+year : "");
  };

  return {get clock() { return clock; },realTime,festival:chosenFestival,stages,tickets,zones,schedule,lineups,slots,surprise,genres,paths,minutes,timeAt,crowdLevel,audienceZone,placeName,routeBetween,showsWith,changesIn,setLiveProgram,liveProgram,describeProposal,alternativeFor,days,today,year,dayName};
})();

if (typeof module!=="undefined") module.exports = festivalModel;
