"use strict";

/* Ghidul zilelor de la pagina Artiști (Programul are doar seara de azi):
     Beach, Please!  cele 5 zile ale festivalului, Day 0 – Day 4 (7–11 iulie 2027). Azi e Day 4, ultima zi; seara de azi
                     vine din programul live (festivalModel.schedule), cu salvări și modificări.
     NIBIRU          săptămâna următoare din orașul-festival, 19–25 iulie 2027, seară de seară, cu evenimentul fiecărei seri.
   Fiecare artist: [nume, gen, scenă, ora]. Primul din listă e headlinerul serii, următorii patru sunt rândul mare de pe
   afiș, restul rândul mic. Scenele sunt aceleași id-uri ca pe hartă (main, orbit, neon, deck, arena, chevron).
   Numele sunt artiști cunoscuți, ca în restul demo-ului; zilele, scenele și orele sunt demonstrative. */
const festivalWeek = (() => {
  const model = festivalModel;
  const nibiru = model.festival==="nibiru";

  const beachPlease = {
    d0: { event: "Seara de deschidere", acts: [
      ["Central Cee", "UK rap", "main", "23:00"], ["Grasu XXL", "Hip-hop", "main", "21:30"], ["Oscar", "Trap", "arena", "22:15"],
      ["Bvcovia", "Trap", "deck", "21:00"], ["Guess Who", "Hip-hop", "orbit", "22:00"], ["Raku", "Hip-hop", "orbit", "19:30"],
      ["Amuly", "Trap", "chevron", "20:00"], ["Spike", "Hip-hop", "neon", "20:30"], ["Phunk B", "Hip-hop", "neon", "21:45"],
      ["Mitză", "Hip-hop", "main", "19:30"], ["Macanache", "Hip-hop", "arena", "20:00"], ["Cedry2k", "Hip-hop", "arena", "21:00"],
      ["Kazi Ploae", "Hip-hop", "deck", "19:45"], ["El Nino", "Hip-hop", "deck", "22:30"], ["Freakadadisk", "Hip-hop", "orbit", "20:45"],
      ["Babasha", "Trap", "chevron", "21:15"], ["Sami G", "Trap", "chevron", "22:30"] ] },
    d1: { event: "Noaptea lui Playboi Carti", acts: [
      ["Playboi Carti", "Rap", "main", "23:15"], ["Ken Carson", "Rap", "main", "21:45"], ["Destroy Lonely", "Rap", "arena", "22:00"],
      ["Tata Vlad", "Hip-hop", "orbit", "21:00"], ["Marko Glass", "Trap", "deck", "21:30"], ["Sensei", "Hip-hop", "orbit", "19:30"],
      ["Bitza", "Hip-hop", "deck", "20:00"], ["Albert NBN", "Hip-hop", "neon", "20:30"], ["Dani Mocanu", "Trap", "chevron", "22:30"],
      ["Lancey Foux", "Rap", "main", "20:15"], ["Rich Amiri", "Rap", "arena", "20:30"], ["Abi Talent", "Trap", "arena", "19:30"],
      ["Ombladon", "Hip-hop", "orbit", "22:15"], ["Erik Frank", "Trap", "deck", "22:45"], ["Jon Baiat Bun", "Trap", "neon", "21:45"],
      ["Gheboasa", "Trap", "chevron", "20:00"] ] },
    d2: { event: "Noaptea lui Yeat", acts: [
      ["Yeat", "Rap", "main", "23:00"], ["Lil Tecca", "Rap", "main", "21:30"], ["Headie One", "UK rap", "arena", "22:00"],
      ["Alex Velea", "Hip-hop", "deck", "21:15"], ["Shift", "Hip-hop", "orbit", "21:00"], ["Doc", "Hip-hop", "orbit", "19:45"],
      ["Paraziții", "Hip-hop", "arena", "20:30"], ["Nosfe", "Hip-hop", "neon", "20:15"], ["Pacha Man", "Hip-hop", "chevron", "22:30"],
      ["Aitch", "UK rap", "main", "20:00"], ["Digga D", "UK rap", "arena", "23:15"], ["Carbon", "Hip-hop", "deck", "19:45"],
      ["Keed", "Trap", "deck", "22:30"], ["Bogdan DLP", "Hip-hop", "orbit", "22:15"], ["Lil Cagula", "Trap", "neon", "21:30"],
      ["OG Eastbull", "Hip-hop", "chevron", "20:00"] ] },
    d3: { event: "Future și Quavo", acts: [
      ["Future", "Rap", "main", "23:15"], ["Quavo", "Rap", "main", "21:45"], ["Puya", "Hip-hop", "arena", "22:00"],
      ["Connect-R", "Hip-hop", "deck", "21:00"], ["Vescan", "Hip-hop", "orbit", "21:30"], ["Glance", "Hip-hop", "orbit", "19:45"],
      ["K-Lu", "Hip-hop", "chevron", "20:00"], ["Super ED", "Hip-hop", "neon", "20:30"], ["Ruxx", "Trap", "neon", "22:15"],
      ["Unknown T", "UK rap", "main", "20:15"], ["Krept & Konan", "UK rap", "arena", "23:15"], ["Zale", "Trap", "arena", "20:30"],
      ["Cabron", "Hip-hop", "deck", "19:45"], ["Tranda", "Hip-hop", "deck", "22:30"], ["Vlad Flueraru", "Hip-hop", "orbit", "22:45"],
      ["DJ Undoo", "DJ set", "chevron", "21:30"] ] },
  };

  const nibiruWeek = [
    { weekday: "Luni", date: "19 iulie", event: "Seara pe Promenadă", acts: [
      ["Delia", "Pop", "deck", "22:30"], ["Antonia", "Pop", "main", "21:00"], ["Lidia Buble", "Pop", "arena", "21:30"],
      ["Andrei Bănuță", "Pop", "orbit", "21:15"], ["Theo Rose", "Pop", "neon", "22:15"], ["Dharia", "Pop", "orbit", "19:45"],
      ["Mira", "Pop", "chevron", "20:00"], ["Ruby", "Pop", "neon", "20:30"],
      ["Andreea Bălan", "Pop", "deck", "20:45"], ["Vunk", "Pop-rock", "main", "22:45"], ["Nicoleta Nucă", "Pop", "main", "19:30"],
      ["Lora", "Pop", "arena", "20:00"], ["Alexia", "Pop", "arena", "23:00"], ["Ioana Ignat", "Pop", "chevron", "21:30"] ] },
    { weekday: "Marți", date: "20 iulie", event: "Rock Days", acts: [
      ["Vița de Vie", "Rock", "arena", "22:30"], ["Șuie Paparude", "Electro-rock", "main", "21:30"], ["Coma", "Rock", "arena", "21:00"],
      ["Robin and the Backstabbers", "Rock", "deck", "21:15"], ["Byron", "Rock", "orbit", "20:45"], ["Luna Amară", "Rock", "chevron", "20:00"],
      ["Implant pentru Refuz", "Metal", "neon", "21:00"], ["Trooper", "Metal", "neon", "22:15"],
      ["Cargo", "Rock", "main", "23:00"], ["Iris", "Rock", "main", "19:45"], ["Holograf", "Rock", "deck", "22:45"],
      ["Pasărea Colibri", "Folk-rock", "deck", "19:45"], ["The Mono Jacks", "Rock", "orbit", "22:00"], ["Alternosfera", "Rock", "orbit", "19:30"],
      ["Fără Zahăr", "Folk-rock", "chevron", "21:30"], ["Phoenix", "Rock", "arena", "19:30"] ] },
    { weekday: "Miercuri", date: "21 iulie", event: "Retro Party", acts: [
      ["Akcent", "Dance", "arena", "22:30"], ["Edward Maya", "Dance", "main", "21:30"], ["Activ", "Pop", "deck", "21:00"],
      ["Morandi", "Dance", "orbit", "21:15"], ["Fly Project", "Dance", "neon", "22:00"], ["Simplu", "Pop", "orbit", "19:45"],
      ["Hi-Q", "Pop", "chevron", "20:00"], ["DJ Project", "Dance", "neon", "20:30"],
      ["Animal X", "Pop", "arena", "20:30"], ["3rei Sud Est", "Pop", "arena", "21:30"], ["Andreea Bănică", "Dance", "main", "20:00"],
      ["Proconsul", "Pop-rock", "main", "23:00"], ["Blondy", "Pop", "deck", "19:45"], ["Mandinga", "Pop", "deck", "22:30"],
      ["Voltaj", "Pop-rock", "chevron", "21:30"] ] },
    { weekday: "Joi", date: "22 iulie", event: "Nebula X · ziua 1", acts: [
      ["Black Coffee", "Afro house", "arena", "23:30"], ["Shimza", "Afro house", "arena", "22:00"], ["Vintage Culture", "House", "main", "22:30"],
      ["Boris Brejcha", "Techno", "deck", "23:00"], ["Argy", "Techno", "orbit", "21:30"], ["Petre Inspirescu", "Minimal", "orbit", "19:30"],
      ["Priku", "Minimal", "neon", "20:30"], ["Raresh", "Minimal", "chevron", "21:00"],
      ["Themba", "Afro house", "arena", "20:30"], ["Mathame", "Melodic techno", "main", "21:00"], ["Innellea", "Melodic techno", "main", "19:30"],
      ["Kevin de Vries", "Techno", "deck", "21:30"], ["Joris Voorn", "House", "deck", "20:00"], ["Rhadoo", "Minimal", "neon", "22:00"],
      ["Cezar", "Minimal", "chevron", "22:30"] ] },
    { weekday: "Vineri", date: "23 iulie", event: "Nebula X · ziua 2", acts: [
      ["Solomun", "House", "arena", "23:30"], ["Peggy Gou", "House", "main", "22:00"], ["Adriatique", "Melodic techno", "deck", "22:30"],
      ["Amelie Lens", "Techno", "orbit", "21:45"], ["Tale Of Us", "Melodic techno", "arena", "21:00"], ["Sepp", "Techno", "orbit", "19:45"],
      ["Dan Andrei", "Minimal", "neon", "20:30"], ["Barac", "Minimal", "chevron", "21:00"],
      ["Âme", "House", "arena", "19:30"], ["Fisher", "Tech house", "main", "23:30"], ["Honey Dijon", "House", "main", "20:30"],
      ["Mind Against", "Melodic techno", "deck", "21:00"], ["Anyma", "Melodic techno", "deck", "23:45"], ["Charlotte de Witte", "Techno", "orbit", "23:00"],
      ["Sublee", "Minimal", "neon", "22:00"], ["Arapu", "Minimal", "chevron", "22:30"] ] },
    { weekday: "Sâmbătă", date: "24 iulie", event: "Galaxia Festival · ziua 1", acts: [
      ["Ozuna", "Reggaeton", "arena", "23:00"], ["Timmy Trumpet", "EDM", "main", "22:00"], ["Alan Walker", "EDM", "deck", "22:30"],
      ["Lost Frequencies", "Dance", "orbit", "21:30"], ["Elena Gheorghe", "Pop", "neon", "21:15"], ["Matteo", "Dance", "neon", "20:30"],
      ["Minelli", "Pop", "chevron", "20:00"], ["Nicole Cherry", "Pop", "orbit", "19:45"],
      ["Maluma", "Reggaeton", "arena", "21:30"], ["Mahmut Orhan", "Dance", "arena", "20:00"], ["Hugel", "House", "main", "20:30"],
      ["R3HAB", "EDM", "main", "23:30"], ["Tujamo", "House", "deck", "21:00"], ["Xonia", "Pop", "chevron", "21:30"] ] },
    { weekday: "Duminică", date: "25 iulie", event: "Galaxia Festival · ziua 2", acts: [
      ["Armin van Buuren", "Trance", "arena", "23:00"], ["Andra", "Pop", "main", "22:00"], ["Loredana", "Pop", "deck", "21:30"],
      ["Corina", "Pop", "orbit", "21:15"], ["What's Up", "Hip-hop", "neon", "22:15"], ["Mihail", "Pop", "orbit", "19:45"],
      ["Feli", "Pop", "chevron", "20:00"], ["Lariss", "Pop", "neon", "20:30"],
      ["Benny Benassi", "Dance", "arena", "21:30"], ["Sam Feldt", "House", "arena", "20:00"], ["Jason Derulo", "Pop", "main", "23:30"],
      ["Holy Molly", "Dance", "main", "20:30"], ["Raluka", "Pop", "deck", "20:00"], ["Kamelia", "Pop", "deck", "22:45"],
      ["Cleopatra Stratan", "Pop", "chevron", "21:30"] ] },
  ];

  const tierOf = index => index===0 ? "head" : index<5 ? "mid" : "low";
  const actsOf = (dayId, list) => list.map(([name, genre, stage, start], index) =>
    ({ id: dayId+"-"+index, day: dayId, name, genre, stage, start, tier: tierOf(index) }));

  let days;
  if (nibiru) {
    days = nibiruWeek.map((day, index) => ({ id: "w"+index, label: day.weekday, weekday: day.weekday, date: day.date,
      event: day.event, acts: actsOf("w"+index, day.acts) }));
  } else {
    const todayIndex = model.days.findIndex(day => day.id===model.today);
    days = model.days.map((day, index) => {
      if (day.id!==model.today) return { ...day, event: beachPlease[day.id]?.event || "", past: index<todayIndex,
        acts: actsOf(day.id, beachPlease[day.id]?.acts || []) };
      /* Azi: programul live, cel mai salvat concert e headlinerul. */
      const tonight = [...model.schedule].sort((a, b) => (b.saves || 0)-(a.saves || 0));
      return { ...day, event: "Azi", today: true,
        acts: tonight.map((show, index) => ({ id: show.id, day: day.id, name: show.name, genre: show.genre, stage: show.stage,
          start: show.start, tier: tierOf(index), live: true, cancelled: !!show.cancelled })) };
    });
  }
  /* Artiștii puși de organizator (pagina Organizator → Artiști; Firestore program/<festival>.week, prin
     backend/program/program-live.js): o zi trimisă de el înlocuiește lista zilei; azi vine din programul live. */
  const base = days.map(day => ({ event: day.event, acts: day.acts }));
  function applyLive(week = {}) {
    days.forEach((day, index) => {
      if (day.today) {
        const shows = typeof model.showsWith === "function" ? model.showsWith({}) : model.schedule;
        const tonight = shows.filter(show => show.id!=="surprise").sort((a, b) => (b.saves || 0)-(a.saves || 0));
        day.acts = tonight.map((show, order) => ({ id: show.id, day: day.id, name: show.name, genre: show.genre, stage: show.stage,
          start: show.start, tier: tierOf(order), live: true, cancelled: show.status==="cancelled" }));
        return;
      }
      const sent = week && week[day.id];
      const list = sent && Array.isArray(sent.acts) ? sent.acts
        .map(act => Array.isArray(act) ? act : [act?.name, act?.genre, act?.stage, act?.start])
        .filter(([name, , stage, start]) => name && model.stages[stage] && /^([01]\d|2[0-3]):[0-5]\d$/.test(start || "")) : null;
      day.event = sent && typeof sent.event==="string" && sent.event ? sent.event.slice(0, 60) : base[index].event;
      day.acts = list ? actsOf(day.id, list.map(([name, genre, stage, start]) => [String(name).slice(0, 60), String(genre || "").slice(0, 30), stage, start])) : base[index].acts;
    });
  }
  const first = days[0], last = days[days.length-1];
  const sameMonth = first.date.split(" ")[1]===last.date.split(" ")[1];
  const range = sameMonth ? first.date.split(" ")[0]+"–"+last.date : first.date+" – "+last.date;

  return {
    days,
    range,
    get count() { return days.reduce((sum, day) => sum+day.acts.length, 0); },
    applyLive,
    kind: nibiru ? days.length+" seri" : days.length+" zile",
    heading: nibiru ? "Săptămâna <span>următoare</span>" : "Artiștii <span>festivalului</span>",
    find: (dayId, actId) => {
      const day = days.find(item => item.id===dayId);
      return day ? { day, act: day.acts.find(item => item.id===actId) } : {};
    },
  };
})();

if (typeof module!=="undefined") module.exports = festivalWeek;
