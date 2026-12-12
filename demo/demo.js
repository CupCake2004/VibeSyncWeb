"use strict";

/* Datele și ajutoarele comune ale paginilor din demo/. Totul stă aici și în browser (localStorage):
   nu se încarcă nimic din restul aplicației și nu se vorbește cu niciun server. */
window.VS = (() => {
  const festival = {
    name: "Beach, Please!",
    place: "Costinești",
    dates: "7–11 iulie 2027",
    evening: "Duminică, 11 iulie 2027",
  };

  const stages = {
    main: { name: "Beach, Please! Stage", about: "Scena principală, pe câmpul din vest", color: "#c98bff" },
    orbit: { name: "Space Theatre", about: "Piața rotundă cu scena futuristă", color: "#66dfcf" },
    neon: { name: "Hype Play", about: "Clădirea neagră cu neon și cupola geodezică", color: "#d2fa8e" },
    deck: { name: "Essence Stage", about: "A doua scenă, lângă plajă și tiroliană", color: "#b4a3ff" },
    arena: { name: "Beach Arena", about: "Structura circulară cu nisip și palmieri", color: "#ff9fc4" },
    chevron: { name: "Eclipse Music Spot", about: "Music spot-ul mic de pe peluză, cu DJ toată seara", color: "#f1c573" },
  };

  /* Concertele unei seri, în ordinea orei. */
  const schedule = [
    { id: "vesper", artist: "RAVA", genre: "Trap", stage: "deck", start: "19:00", end: "19:52" },
    { id: "solene", artist: "Killa Fonic", genre: "Trap", stage: "arena", start: "19:05", end: "19:58" },
    { id: "mira", artist: "Nemzzz", genre: "UK rap", stage: "orbit", start: "19:10", end: "19:55" },
    { id: "nova", artist: "Ian", genre: "Trap", stage: "main", start: "19:15", end: "19:55" },
    { id: "pixel", artist: "HVNDS", genre: "Hip-hop", stage: "neon", start: "19:20", end: "19:54" },
    { id: "luna", artist: "Tyla", genre: "Amapiano", stage: "main", start: "20:00", end: "20:45" },
    { id: "echo", artist: "M.G.L.", genre: "Trap", stage: "orbit", start: "20:10", end: "20:30" },
    { id: "satin", artist: "DJ Moon", genre: "DJ set", stage: "chevron", start: "20:35", end: "21:05" },
    { id: "soft", artist: "Lino Golden", genre: "Hip-hop", stage: "orbit", start: "20:55", end: "21:25" },
    { id: "atlas", artist: "Azteca", genre: "Trap", stage: "deck", start: "21:00", end: "21:35" },
    { id: "aurora", artist: "Șatra B.E.N.Z.", genre: "Trap", stage: "arena", start: "21:05", end: "21:35" },
    { id: "chromatic", artist: "CANDYBOII", genre: "Trap", stage: "neon", start: "21:10", end: "21:35" },
    { id: "noir", artist: "Deliric", genre: "Hip-hop", stage: "orbit", start: "21:40", end: "22:15", cancelled: true },
    { id: "neon-vale", artist: "B.U.G. Mafia", genre: "Hip-hop", stage: "main", start: "21:45", end: "22:30" },
    { id: "valence", artist: "Nane", genre: "Hip-hop", stage: "chevron", start: "22:05", end: "22:35" },
    { id: "motans", artist: "Don Toliver", genre: "Hip-hop", stage: "main", start: "22:45", end: "23:45" },
  ];

  const tickets = [
    { id: "general", name: "General Access", price: 899, unit: "5 zile", color: "#9143ea", perks: ["Toate scenele, 5 zile", "Intrarea A", "Cashless pe brățară"] },
    { id: "gaplus", name: "General Access Plus", price: 949, unit: "5 zile", color: "#5dffb0", hot: true, perks: ["Tot ce are General Access", "Intrare pe Fast Lane", "Coadă mai scurtă"] },
    { id: "gold", name: "Golden Circle", price: 1499, unit: "5 zile", color: "#ffd181", soldOut: true, perks: ["Zona din fața scenei principale", "Cea mai bună vedere", "Intrare pe Fast Lane"] },
    { id: "vip", name: "VIP", price: 1499, unit: "5 zile", color: "#c98bff", perks: ["Platforme ridicate", "Baruri și toalete private", "Fast Lane"] },
    { id: "camp", name: "Camping", price: 249, unit: "5 nopți", color: "#67e5dc", perks: ["5 nopți lângă festival", "Dușuri, bar, pază", "Se adaugă la orice bilet"] },
  ];

  /* localStorage, cu valori implicite dacă browserul nu-l permite. */
  const PREFIX = "vibesync-demo-";
  const store = {
    get(key, fallback) {
      try { const raw = localStorage.getItem(PREFIX + key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch {}
    },
  };

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lei = value => value.toLocaleString("ro-RO") + " lei";
  const initials = name => (name || "").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "?";

  let toastTimer = 0;
  function toast(message) {
    let el = document.querySelector(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.append(el);
    }
    el.textContent = message;
    requestAnimationFrame(() => el.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  /* Concertele salvate (id-uri) și biletele rezervate, folosite de Program, Bilete și Profil. */
  const saved = () => store.get("saved", []);
  function toggleSaved(id) {
    const list = saved();
    const next = list.includes(id) ? list.filter(item => item !== id) : [...list, id];
    store.set("saved", next);
    return next.includes(id);
  }
  const myTickets = () => store.get("tickets", []);

  /* Profilul, cu numele de început până îl schimbă cineva în pagina Profil. */
  const DEFAULT_PROFILE = { name: "Participant Demo", email: "participant@demo.ro", phone: "" };
  const profile = () => ({ ...DEFAULT_PROFILE, ...store.get("profile", {}) });

  return { festival, stages, schedule, tickets, store, esc, lei, initials, toast, saved, toggleSaved, myTickets, profile };
})();
