"use strict";

/* Wrapped-ul de festival: drumul tău pe machetă. Se face din trei lucruri:
     - locurile tale („Sunt aici” pe hartă), ținute doar pe telefonul tău (backend/wrapped/wrapped-jurnal.js);
     - pozele tale de la Momentul VibeSync (fiecare are scena și ora);
     - traseele gășcii: doar ale prietenilor care își arată locul (squads/<COD>/members/<uid>.trail) și pozele lor.
   De aici iese povestea: zilele, drumurile dintre locuri pe aleile machetei, câți kilometri ai mers, unde ai stat cel
   mai mult, cât ați fost împreună cu gașca, unde v-ați pierdut și unde v-ați regăsit, plus un titlu.
   Funcții pure: le folosesc telefonul, site-ul și testele (backend/teste/wrapped.test.cjs).
   Filmul (macheta filmată de sus, camera, clipul vertical) e în wrapped-film.js. */
const vsWrapped = (() => {
  const T = typeof vsMoments !== "undefined" ? vsMoments : require("../amintiri/momente.js");
  const P = typeof vsPeriods !== "undefined" ? vsPeriods : require("../amintiri/perioade.js");
  const MIN = 60e3, HOUR = 60 * MIN;
  const DAY_SHIFT = 6 * HOUR;      /* ziua de festival începe la 06:00: ora 01:30 ține de seara de dinainte */
  const STAY_MAX = 3 * HOUR;       /* fără nimic nou 3 ore, nu mai socotim că ai stat tot acolo */
  const STAY_LAST = 40 * MIN;      /* cât socotim la ultimul loc al serii */
  const M_X = 8.2, M_Y = 7.2;      /* metri pe 1% din lățimea / înălțimea machetei (festivalul are cam 820 × 720 m) */
  const WALK = 70;                 /* metri pe minut, pe jos prin mulțime */
  const NEAR = 45;                 /* la mai puțin de 45 m, doi oameni sunt „împreună” */
  const MAX_DAYS = 7;
  const STEP = 5 * MIN;            /* cât de des comparăm locurile tale cu ale gășcii */

  /* Aleile machetei: câteva răscruci pe drumurile care se văd pe imagine (procente, ca locurile din harta/spots.js).
     Fiecare loc se leagă de cele mai apropiate două răscruci, deci drumul ocolește clădirile, ca pe jos. */
  const HUBS = {
    beach_please: { promW: [27, 78], promC: [52.8, 79], promE: [73.8, 79], plaza: [52.8, 59], garden: [54, 42], gardenTop: [54, 34],
      topW: [38.8, 23], topE: [66, 23], beachN: [80.8, 32], beachS: [82.3, 68.7], lawnW: [28.3, 56], lawn: [40.8, 41], east: [68, 48] },
    nibiru: { promW: [31, 82], promC: [54, 80], promE: [72, 80], plaza: [53, 60], garden: [55, 44.6], gardenTop: [52, 34],
      topW: [39, 20.7], topE: [67.7, 21], beachN: [82, 33], beachS: [84, 70], lawnW: [28.6, 47.4], lawn: [45.8, 35], east: [75.5, 51.5] },
  };
  const LINKS = [["promW", "promC"], ["promC", "promE"], ["promC", "plaza"], ["plaza", "garden"], ["garden", "gardenTop"],
    ["gardenTop", "topE"], ["gardenTop", "topW"], ["topW", "topE"], ["topE", "beachN"], ["beachN", "beachS"], ["beachS", "promE"],
    ["lawnW", "lawn"], ["lawn", "garden"], ["lawn", "topW"], ["lawnW", "promW"], ["garden", "east"], ["east", "beachN"],
    ["east", "promE"], ["plaza", "lawnW"]];
  const meters = (a, b) => Math.hypot((a[0] - b[0]) * M_X, (a[1] - b[1]) * M_Y);
  const ms = value => typeof value === "number" ? value : Date.parse(value ?? "") || 0;
  const dayOf = t => T.slot(t - DAY_SHIFT).date;
  const festOf = t => P.festivalOn(dayOf(t));
  const pct = (part, whole) => whole ? Math.round(part / whole * 100) : 0;

  /* ---------- drumul dintre două locuri ---------- */
  /* Curba Catmull-Rom prin punctele drumului: trece prin fiecare răscruce, dar fără colțuri. */
  function smooth(points, steps = 8) {
    if (points.length < 3) return points.map(point => [...point]);
    const out = [];
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i - 1] || points[i], p1 = points[i], p2 = points[i + 1], p3 = points[i + 2] || p2;
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(k => .5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
          + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)));
      }
    }
    out.push([...points[points.length - 1]]);
    return out.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  }

  const graphs = new Map();
  function graph(festival, places) {
    const key = festival + ":" + Object.entries(places).map(([id, place]) => `${id}@${place.x},${place.y}`).join(";");
    if (graphs.has(key)) return graphs.get(key);
    const hubs = HUBS[festival] || HUBS.beach_please;
    const nodes = new Map(Object.entries(hubs).map(([id, point]) => ["~" + id, point]));
    const edges = new Map([...nodes.keys()].map(id => [id, new Set()]));
    const link = (a, b) => { edges.get(a).add(b); edges.get(b).add(a); };
    LINKS.forEach(([a, b]) => link("~" + a, "~" + b));
    const hubIds = [...nodes.keys()];
    for (const [id, place] of Object.entries(places)) {
      const point = [Number(place.x), Number(place.y)];
      nodes.set(id, point);
      edges.set(id, new Set());
      [...hubIds].sort((a, b) => meters(point, nodes.get(a)) - meters(point, nodes.get(b))).slice(0, 2).forEach(hub => link(id, hub));
    }
    const result = { nodes, edges, paths: new Map() };
    graphs.set(key, result);
    return result;
  }
  /* Cel mai scurt drum pe alei (Dijkstra pe răscruci; prin alte locuri nu se trece). Două locuri foarte apropiate: direct. */
  function walk(festival, places, from, to) {
    if (from === to || !places[from] || !places[to]) return null;
    const g = graph(festival, places), key = from + ">" + to;
    if (g.paths.has(key)) return g.paths.get(key);
    let ids = [from, to];
    if (meters(g.nodes.get(from), g.nodes.get(to)) > 90) {
      const dist = new Map([[from, 0]]), prev = new Map(), open = new Set([from]), done = new Set();
      while (open.size) {
        const current = [...open].reduce((best, id) => dist.get(id) < dist.get(best) ? id : best);
        open.delete(current);
        done.add(current);
        if (current === to) break;
        if (current !== from && !current.startsWith("~")) continue;
        for (const next of g.edges.get(current)) {
          if (done.has(next)) continue;
          const d = dist.get(current) + meters(g.nodes.get(current), g.nodes.get(next));
          if (d < (dist.get(next) ?? Infinity)) { dist.set(next, d); prev.set(next, current); open.add(next); }
        }
      }
      const path = [to];
      while (prev.has(path[0])) path.unshift(prev.get(path[0]));
      if (path[0] === from) ids = path;
    }
    const raw = ids.map(id => g.nodes.get(id));
    const result = { points: smooth(raw), meters: Math.round(raw.slice(1).reduce((sum, point, i) => sum + meters(raw[i], point), 0)) };
    g.paths.set(key, result);
    return result;
  }

  /* ---------- un om: din poze și locuri, zilele lui ---------- */
  function eventsOf({ festival, uid, posts = [], here = [], places }) {
    const list = [];
    for (const post of posts) {
      if (!post || post.authorId !== uid || post.pending) continue;
      const t = ms(post.createdAt);
      if (t && P.ofPost(post, dayOf(t)) === festival) list.push({ t, spot: places[post.stage] ? post.stage : "", post });
    }
    for (const item of here) {
      const t = ms(item?.t), spot = item?.s || item?.spot;
      if (t && places[spot] && festOf(t) === festival) list.push({ t, spot });
    }
    list.sort((a, b) => a.t - b.t);
    /* O poză fără loc (scena „altceva”) stă unde erai atunci; înainte de primul loc știut, unde ai ajuns după. */
    let last = "";
    for (const item of list) { if (item.spot) last = item.spot; else item.spot = last; }
    let next = "";
    for (let i = list.length - 1; i >= 0; i--) { if (list[i].spot) next = list[i].spot; else list[i].spot = next; }
    return list.filter(item => item.spot);
  }
  /* Zilele de festival: opririle (același loc la rând = o oprire) și drumul spre fiecare. */
  function track(events, festival, places) {
    const days = new Map();
    for (const event of events) {
      const date = dayOf(event.t);
      if (!days.has(date)) days.set(date, []);
      days.get(date).push(event);
    }
    return [...days.keys()].sort().slice(-MAX_DAYS).map(date => {
      const stops = [];
      for (const event of days.get(date)) {
        const last = stops[stops.length - 1];
        if (last && last.spot === event.spot) {
          last.last = event.t;
          if (event.post) last.posts.push(event.post);
        } else stops.push({ spot: event.spot, from: event.t, last: event.t, posts: event.post ? [event.post] : [], leg: null });
      }
      stops.forEach((stop, i) => {
        const next = stops[i + 1];
        const leg = next ? walk(festival, places, stop.spot, next.spot) : null;
        const walkMs = leg ? Math.max(2, Math.round(leg.meters / WALK)) * MIN : 0;
        stop.until = next ? Math.max(stop.last, Math.min(next.from - walkMs, stop.last + STAY_MAX)) : stop.last + STAY_LAST;
        stop.stay = Math.max(0, stop.until - stop.from);
        if (next && leg) next.leg = { ...leg, from: stop.spot, to: next.spot, leave: Math.max(stop.until, next.from - walkMs), arrive: next.from };
      });
      return { date, stops };
    });
  }
  function spotAt(days, t) {
    for (const day of days) for (const stop of day.stops) if (t >= stop.from && t <= stop.until) return stop.spot;
    return "";
  }

  /* ---------- cifrele ---------- */
  function statsOf(days, places, names) {
    const per = new Map(), seen = new Set();
    let walked = 0, onSite = 0, photos = 0, moments = 0;
    for (const day of days) for (const stop of day.stops) {
      per.set(stop.spot, (per.get(stop.spot) || 0) + stop.stay);
      seen.add(stop.spot);
      onSite += stop.stay + (stop.leg ? stop.leg.arrive - stop.leg.leave : 0);
      if (stop.leg) walked += stop.leg.meters;
      photos += stop.posts.length;
      moments += stop.posts.filter(post => post.momentId).length;
    }
    const total = [...per.values()].reduce((sum, value) => sum + value, 0);
    const [topId, topMs] = [...per].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || ["", 0];
    return {
      meters: walked, km: Math.round(walked / 100) / 10, spots: seen.size,
      stages: [...seen].filter(id => places[id]?.kind === "stage").length,
      photos, moments, days: days.length, hours: Math.round(onSite / HOUR),
      perSpot: Object.fromEntries(per),
      topSpot: topId ? { id: topId, name: names[topId] || places[topId]?.name || topId, ms: topMs, share: pct(topMs, total),
        kind: places[topId]?.kind || "" } : null,
    };
  }

  /* ---------- gașca: cât ați fost împreună, unde v-ați pierdut și unde v-ați regăsit ---------- */
  function squadOf(mine, friends, lost, places) {
    const known = friends.filter(friend => friend.days.length);
    if (!known.length || !mine.length) return null;
    const at = id => [Number(places[id].x), Number(places[id].y)];
    const together = (a, b) => Boolean(a && b) && (a === b || meters(at(a), at(b)) <= NEAR);
    let mineMs = 0, anyMs = 0;
    const per = new Map(known.map(friend => [friend.uid, 0])), perDay = new Map(), splits = [];
    for (const day of mine) {
      const start = day.stops[0].from, end = day.stops[day.stops.length - 1].until;
      const state = new Map(known.map(friend => [friend.uid, { run: 0, apart: null, spot: "" }]));
      for (let t = start; t <= end; t += STEP) {
        const me = spotAt([day], t);
        if (!me) continue;
        mineMs += STEP;
        let any = false;
        for (const friend of known) {
          const them = spotAt(friend.days, t), with_ = together(me, them), s = state.get(friend.uid);
          if (with_) {
            any = true;
            per.set(friend.uid, per.get(friend.uid) + STEP);
            if (s.apart) {
              if (t - s.apart.t >= 20 * MIN) splits.push({ uid: friend.uid, name: friend.name, day: day.date, lost: s.apart, found: { t, spot: me }, gap: t - s.apart.t });
              s.apart = null; s.run = 0;
            }
            s.run += 1; s.spot = me;
          } else if (them) {
            if (!s.apart && s.run >= 4) s.apart = { t, spot: s.spot };
            if (!s.apart) s.run = 0;
          }
        }
        if (any) { anyMs += STEP; perDay.set(day.date, (perDay.get(day.date) || 0) + STEP); }
      }
    }
    /* „M-am pierdut de gașcă” apăsat de cineva bate orice despărțire ghicită din locuri. */
    let highlight = null;
    for (const ping of lost) {
      const t = ms(ping.t), date = dayOf(t), day = mine.find(item => item.date === date);
      if (!day || !places[ping.s]) continue;
      const friend = known.find(item => item.uid === ping.uid);
      const end = day.stops[day.stops.length - 1].until;
      /* Regăsirea vine după ce chiar ați fost despărțiți (alerta poate pleca înainte ca locurile să se schimbe). */
      let apart = false;
      for (let probe = t; probe <= end; probe += STEP) {
        const me = spotAt([day], probe);
        const back = friend ? together(me, spotAt(friend.days, probe)) : known.some(item => together(me, spotAt(item.days, probe)));
        if (!back) { apart = true; continue; }
        if (apart) {
          highlight = { uid: ping.uid || "", name: friend ? friend.name : "", day: date, lost: { t, spot: ping.s }, found: { t: probe, spot: me },
            gap: probe - t, ping: true };
          break;
        }
      }
    }
    highlight ||= splits.sort((a, b) => b.gap - a.gap)[0] || null;
    const bestDay = [...perDay].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || mine[mine.length - 1].date;
    return {
      together: pct(anyMs, mineMs),
      friends: known.map(friend => ({ uid: friend.uid, name: friend.name, color: friend.color, together: pct(per.get(friend.uid), mineMs), days: friend.days })),
      day: highlight?.day || bestDay,
      highlight,
    };
  }

  /* ---------- titlul ---------- */
  const TITLES = [
    { id: "squad", emoji: "🫂", name: "Inseparabilii", text: "Ați fost împreună aproape tot festivalul.", test: w => (w.squad?.together || 0) >= 70 },
    { id: "loyal", emoji: "👑", name: "Inima scenei", text: "Ai avut scena ta și n-ai lăsat-o singură.",
      test: w => w.stats.topSpot?.kind === "stage" && w.stats.topSpot.share >= 45 },
    { id: "nomad", emoji: "🧭", name: "Nomadul festivalului", text: "Ai bătut festivalul în lung și-n lat.", test: w => w.stats.km >= 10 },
    { id: "explorer", emoji: "🗺️", name: "Exploratorul", text: "Ai trecut pe la aproape tot ce era de văzut.", test: w => w.stats.spots >= 7 },
    { id: "soul", emoji: "🎶", name: "Suflet de festival", text: "Ai fost acolo și ai lăsat urme peste tot.", test: () => true },
  ];

  /* places: { id: { x, y, kind, name } } (harta/spots.js, festivalul ales); names: numele scenelor (festival.js).
     log: { here: [{ s, t }], events: [{ k: "lost", uid, name, s, t }] } (wrapped-jurnal.js).
     friends: [{ uid, name, trail: [{ s | spot, t }] }] (gașca, fără tine). posts: toate postările (ale tale și ale gășcii). */
  function build({ festival, uid = "", name = "", posts = [], log = {}, friends = [], places = {}, names = {}, demo = false } = {}) {
    const fest = P.get(festival), id = fest.id;
    const events = eventsOf({ festival: id, uid, posts, here: log.here || [], places });
    const year = events.length ? dayOf(events[events.length - 1].t).slice(0, 4) : String(P.edition(id));
    const inYear = list => list.filter(event => dayOf(event.t).startsWith(year));
    const days = track(inYear(events), id, places);
    const dates = new Set(days.map(day => day.date));
    const tracks = friends.filter(friend => friend && friend.uid && friend.uid !== uid).map((friend, index) => {
      const here = (friend.trail || []).map(item => ({ s: item.s || item.spot, t: item.t }));
      const list = inYear(eventsOf({ festival: id, uid: friend.uid, posts, here, places })).filter(event => dates.has(dayOf(event.t)));
      return { uid: friend.uid, name: String(friend.name || "Prieten").trim() || "Prieten", color: index, days: track(list, id, places) };
    });
    const lost = (log.events || []).filter(event => event && event.k === "lost" && festOf(ms(event.t)) === id);
    const wrapped = {
      festival: id, festivalName: fest.name, year, name: String(name || "").trim(), demo: Boolean(demo),
      days, stats: statsOf(days, places, names), squad: squadOf(days, tracks, lost, places),
      places: Object.fromEntries(Object.entries(places).map(([key, place]) => [key, { x: Number(place.x), y: Number(place.y),
        kind: place.kind || "", name: names[key] || place.name || key }])),
    };
    const title = TITLES.find(item => item.test(wrapped));
    wrapped.title = { id: title.id, emoji: title.emoji, name: title.name, text: title.text };
    wrapped.empty = days.reduce((sum, day) => sum + day.stops.length, 0) < 2;
    return wrapped;
  }

  /* ---------- exemplul (pentru cine n-are încă un festival de povestit și pentru demo) ----------
     Cinci seri la Beach, Please! (trei la NIBIRU), cu trei prieteni: Ana se abate o dată la mâncare, Vlad se pierde
     joi la Hype Play și vă regăsiți la concertul de la miezul nopții, Ioana vine din a doua zi. */
  const PLAN = [
    [["gate", "17:40"], ["food", "18:15"], ["beach", "19:05", 1], ["orbit", "20:20", 1], ["main", "21:40", 1], ["main", "23:10"], ["gate", "00:50"]],
    [["gate", "16:50"], ["fun", "17:20", 1], ["fashion", "18:30"], ["arena", "20:05", 1], ["neon", "21:30"], ["main", "22:45", 1], ["chevron", "00:30"]],
    [["gate", "18:00"], ["beach", "18:40"], ["deck", "20:00", 1], ["food", "21:20"], ["neon", "22:10", 1], ["main", "23:30", 1], ["gate", "01:40"]],
    [["gate", "17:10"], ["chevron", "18:00"], ["orbit", "19:30", 1], ["arena", "21:00"], ["main", "22:30", 1], ["beach", "00:40", 1]],
    [["gate", "16:30"], ["food", "17:00"], ["fun", "18:10"], ["deck", "19:40", 1], ["main", "21:50", 1], ["main", "23:40", 1], ["gate", "01:30"]],
  ];
  const FRIENDS = [
    { uid: "demo-ana", name: "Ana", skip: [], detours: { 1: [["food", "19:30"], ["arena", "20:35"]] } },
    { uid: "demo-vlad", name: "Vlad", skip: [], detours: { 2: [["deck", "22:35"], ["main", "23:30"]] }, lost: [2, "22:40", "deck"] },
    { uid: "demo-ioana", name: "Ioana", skip: [0], detours: { 3: [["main", "19:20"], ["arena", "21:00"]] } },
  ];
  /* Imaginea fiecărui loc de pe machetă: pozele exemplului (ca poza să se potrivească cu locul) și pozele din topul
     locurilor din film. */
  const PLACE_PHOTOS = {
    beach_please: { base: "assets/macheta-bp/img/", zones: { main: "main_stage", orbit: "space_theatre", neon: "hype_play", deck: "essence_stage",
      arena: "arena", chevron: "music_spots", food: "food_corner", fashion: "fashion_street", fun: "fun_park", beach: "lidl_zipline", gate: "entrance" } },
    nibiru: { base: "assets/macheta/img/", zones: { main: "main_stage", orbit: "space_theatre", neon: "hype_play", deck: "essence_stage",
      arena: "arena", chevron: "beer_garden", food: "food_corner", fashion: "fashion_street", fun: "fun_park", beach: "beach", gate: "entrance" } },
  };
  function placePhoto(festival, spot) {
    const set = PLACE_PHOTOS[festival], zone = set?.zones[spot];
    return zone ? `${set.base}${zone}-front.webp` : "";
  }
  function at(date, time) {
    const [hour, minute] = time.split(":").map(Number);
    return T.hourStart(hour < 6 ? P.shift(date, 1) : date, hour) + minute * MIN;
  }
  function demo({ festival, uid = "demo-me", name = "", places = {}, names = {} } = {}) {
    const fest = P.get(festival), id = fest.id;
    const year = P.edition(id);
    const dates = P.days(id) || [`${year}-08-14`, `${year}-08-15`, `${year}-08-16`];
    const plan = PLAN.slice(0, Math.min(dates.length, PLAN.length)).map(day => day.filter(([spot]) => places[spot]));
    const here = [], posts = [];
    plan.forEach((day, d) => day.forEach(([spot, time, shot]) => {
      const t = at(dates[d], time);
      here.push({ s: spot, t });
      if (!shot) return;
      posts.push({ id: `demo-${d}-${spot}-${time}`, authorId: uid, author: name, stage: spot, momentId: T.idFor(T.slot(t)), late: 0,
        createdAt: new Date(t).toISOString(), photo: placePhoto(id, spot) || P.photoFor(id, `${d}-${spot}`),
        selfie: "", caption: "", reactions: [], comments: [] });
    }));
    const friends = FRIENDS.map(friend => {
      const trail = [];
      plan.forEach((day, d) => {
        if (friend.skip.includes(d)) return;
        const detour = (friend.detours[d] || []).filter(([spot]) => places[spot]);
        const from = detour.length ? at(dates[d], detour[0][1]) : Infinity, to = detour.length ? at(dates[d], detour[detour.length - 1][1]) : -Infinity;
        day.forEach(([spot, time]) => { const t = at(dates[d], time); if (t < from || t > to) trail.push({ s: spot, t: t + 2 * MIN }); });
        detour.forEach(([spot, time]) => trail.push({ s: spot, t: at(dates[d], time) }));
      });
      return { uid: friend.uid, name: friend.name, trail: trail.sort((a, b) => a.t - b.t) };
    });
    const events = FRIENDS.filter(friend => friend.lost && places[friend.lost[2]] && dates[friend.lost[0]])
      .map(friend => ({ k: "lost", id: "demo-" + friend.uid, uid: friend.uid, name: friend.name, s: friend.lost[2], t: at(dates[friend.lost[0]], friend.lost[1]) }));
    return build({ festival: id, uid, name, posts, log: { here, events }, friends, places, names, demo: true });
  }

  return { build, demo, walk, smooth, spotAt, dayOf, meters, placePhoto, TITLES, HUBS };
})();

if (typeof module !== "undefined") module.exports = vsWrapped;
