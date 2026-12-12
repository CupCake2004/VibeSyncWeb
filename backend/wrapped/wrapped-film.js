"use strict";

/* Filmul Wrapped-ului: festivalul tău spus ca un șir de carduri pe tot ecranul (vertical, 9:16), în stilul Spotify
   Wrapped: culori pline, cifre uriașe cu ecou, forme care respiră, benzi de text care curg și grăunțe fine peste tot.
   Totul merge pe același ritm (o bătaie = 500 ms, ca la 120 BPM): textul urcă rând cu rând, cifrele cresc și bat pe ritm,
   iar cardurile se schimbă cu trei tranziții (un cerc de jos, o stea care se rotește, cardul nou care urcă peste cel vechi).
     1. Intrarea          2. Serile tale (câte seri, câte ore, o bară pe seară)
     3. Drumul tău pe machetă: macheta dreaptă, cât tot ecranul, iar camera merge lin după linie; linia se desenează cu
        viteză constantă, seară după seară, pozele apar unde le-ai făcut; la final macheta se strânge într-o carte poștală
        pe culoarea festivalului, cu tot festivalul și toate drumurile pe ea
     4. Kilometrii        5. Locul tău nr. 1 (cu suspans: „a fost…”, apoi poza)          6. Top 5 locuri
     7. Pozele tale
     8. Gașca pe machetă: macheta cât tot ecranul, camera urmărește povestea (unde erați, unde v-ați pierdut, unde v-ați
        regăsit); cine iese din cadru apare la margine, cu o săgeată spre el
     9. Cât ați fost împreună                      10. Titlul tău (cu suspans)
    11. Cardul de distribuit: rezumatul, care rămâne pe ecran la final (și e imaginea, dacă nu se poate face clipul).
   Macheta nu se întoarce niciodată: e lată (16:9), așa că sau umple ecranul și camera se mișcă pe ea, sau stă întreagă
   pe o carte pe toată lățimea.
   Totul se desenează pe canvas dintr-o singură funcție de timp (render), așa că același film rulează pe ecran și se
   înregistrează ca clip (MediaRecorder). Cardurile fără date (fără poze, fără gașcă) se sar.
   Datele: backend/wrapped/wrapped.js (vsWrapped). Stilul: frontend/wrapped/wrapped.css.
   Pornire: vsWrappedFilm.start({ festival, posts, user, onRecap }) pe telefon și pe site (Amintiri). */
const vsWrappedFilm = (() => {
  const H = 1920, MIN = 60e3, HOUR = 60 * MIN, BEAT = 500, WIPE = 520, M = 84;
  const ACCENT = { beach_please: "#c6ff00", nibiru: "#b788ec" };
  const COLORS = ["#ff8fd0", "#67e5dc", "#ffd166", "#9db4ff", "#ff9f7a", "#b6f37a", "#f7a8ff", "#8af0b5", "#ffb86b", "#a3c4ff", "#ff6f91"];
  /* Culoarea fiecărei seri pe machetă (prima seară are culoarea festivalului). */
  const NIGHTS = ["#ff4fa3", "#49d6ff", "#ffb13b", "#19d3b0", "#ff7a59", "#9db4ff", "#ffe45c"];
  const LOST = "#ff6f91", FOUND = "#86eac1", INK = "#08070c";
  /* Culorile cardurilor: fundal, text, culoarea de accent. Gol = culoarea festivalului. */
  const PAL = {
    night: ["#0b0a12", "#ffffff", ""], accent: ["", INK, INK], pink: ["#ff3d9a", "#17040e", "#ffe45c"],
    blue: ["#2a35ff", "#ffffff", ""], orange: ["#ff6a1f", "#190800", "#fff0d6"], teal: ["#12cca7", "#03140f", INK],
    violet: ["#5a1ed6", "#ffffff", ""],
  };
  /* Textul de pe canvas nu trece prin pagină, deci se traduce aici (backend/limba/limba.js). */
  const L = text => window.vsLang ? vsLang.t(text) : text;
  const svg = (name, size = 18) => typeof icon === "function" ? icon(name, size) : "";
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeInOut = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  const expoOut = t => t >= 1 ? 1 : 1 - 2 ** (-10 * t);
  const expoInOut = t => t <= 0 ? 0 : t >= 1 ? 1 : t < .5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2;
  const backOut = t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
  /* Cât a crescut o cifră: 0 → 1 în 1,4 s, repede la început și lin la final. */
  const grow = (local, at, length = 1400) => expoOut(clamp((local - at) / length));
  const font = (weight, size) => `${weight} ${Math.round(size)}px "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const english = () => Boolean(window.vsLang?.on);
  const num = (value, digits = 0) => Number(value || 0).toLocaleString(english() ? "en-GB" : "ro-RO",
    { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const clock = t => vsMoments.time(t);
  const dateText = date => L(vsMoments.day(Date.parse(date + "T12:00:00Z")));
  const weekday = date => new Date(date + "T12:00:00Z").toLocaleDateString(english() ? "en-GB" : "ro-RO",
    { weekday: "short", timeZone: "UTC" }).replace(/\.$/, "");
  const first = name => String(name || "").trim().split(/\s+/)[0] || "";
  const initial = name => (String(name || "").trim()[0] || "?").toUpperCase();
  const plural = (n, one, many) => n === 1 ? `1 ${one}`
    : `${num(n)} ${!english() && (n % 100 >= 20 || (n > 0 && n % 100 === 0)) ? "de " : ""}${many}`;
  const span = ms => { const h = Math.floor(ms / HOUR), m = Math.round(ms / MIN) % 60; return h ? `${h} h ${m} min` : `${m} min`; };
  /* Un număr între 0 și 1, mereu același pentru același text: rotirea pozelor, confetti. */
  const hash = value => { let h = 2166136261; for (const ch of String(value)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
  const night = (f, d) => d ? NIGHTS[(d - 1) % NIGHTS.length] : f.accent;
  function palette(f, name) {
    const [bg, ink, pop] = PAL[name], soft = f.festival !== "beach_please" && (name === "violet" || name === "blue");
    return { bg: bg || f.accent, ink, pop: pop || (soft ? "#ffe45c" : f.accent) };
  }

  /* ---------- drumul unui segment: lungime, punct la o fracțiune, bucata parcursă ---------- */
  const legCache = new WeakMap();
  function measure(leg) {
    if (legCache.has(leg)) return legCache.get(leg);
    const cum = [0];
    for (let i = 1; i < leg.points.length; i++) {
      const [ax, ay] = leg.points[i - 1], [bx, by] = leg.points[i];
      cum.push(cum[i - 1] + Math.hypot((bx - ax) * 8.2, (by - ay) * 7.2));
    }
    const result = { cum, len: cum[cum.length - 1] || 1 };
    legCache.set(leg, result);
    return result;
  }
  function partial(leg, f) {
    const { cum, len } = measure(leg), goal = clamp(f) * len, out = [leg.points[0]];
    for (let i = 1; i < leg.points.length; i++) {
      if (cum[i] <= goal) { out.push(leg.points[i]); continue; }
      const k = (goal - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), a = leg.points[i - 1], b = leg.points[i];
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      break;
    }
    return out;
  }
  const along = (leg, f) => { const list = partial(leg, f); return list[list.length - 1]; };
  const spot = (w, id) => { const place = w.places[id]; return place ? [place.x, place.y] : [50, 50]; };

  /* ---------- scenariul ---------- */
  /* Topul locurilor: unde ai stat cel mai mult, cu imaginea locului de pe machetă. */
  const topOf = w => Object.entries(w.stats.perSpot || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5)
    .map(([id, ms]) => ({ id, ms, name: L(w.places[id]?.name || id), photo: vsWrapped.placePhoto?.(w.festival, id) || "" }));
  /* Creionul de pe machetă merge cu viteză constantă: fiecare segment primește timp după câți metri are, iar fiecare
     seară începe cu o scurtă clipă în care apare primul loc. */
  function penScript(w, dur) {
    const from = 650, to = dur - 1800, LEAD = 240, legs = [], days = [], arrivals = [];
    let meters = 0;
    w.days.forEach(day => day.stops.forEach((stop, i) => { if (i && stop.leg) meters += stop.leg.meters; }));
    const per = meters ? Math.max(0, to - from - w.days.length * LEAD) / meters : 0;
    let at = from;
    w.days.forEach((day, d) => {
      days.push({ d, start: at });
      arrivals.push({ d, i: 0, at });
      at += LEAD;
      day.stops.forEach((stop, i) => {
        if (!i) return;
        if (stop.leg) {
          const length = stop.leg.meters * per;
          legs.push({ d, i, leg: stop.leg, meters: stop.leg.meters, start: at, end: at + length });
          at += length;
        }
        arrivals.push({ d, i, at });
      });
    });
    return { legs, days, arrivals, from, to: at };
  }
  function penAt(f, local) {
    const pen = f.pen;
    let d = 0, head = null, walked = 0;
    for (const day of pen.days) if (local >= day.start) d = day.d;
    for (const seg of pen.legs) {
      const q = clamp((local - seg.start) / ((seg.end - seg.start) || 1));
      walked += seg.meters * q;
      if (q > 0 && q < 1) head = along(seg.leg, q);
    }
    if (!head) {
      const last = pen.arrivals.filter(item => item.at <= local).pop() || pen.arrivals[0];
      head = last ? spot(f.w, f.w.days[last.d].stops[last.i].spot) : [50, 50];
    }
    return { d, head, walked };
  }
  /* Seara gășcii: toți deodată, pe ceasul festivalului. Un drum se vede cel puțin 25 de minute din seară, ca să se
     vadă mersul (altfel nouă ore în șase secunde înseamnă salturi). */
  function squadScript(w) {
    const date = w.squad?.day, mine = w.days.find(day => day.date === date);
    if (!mine) return null;
    const members = [{ name: w.name || L("Tu"), me: true, color: "", day: mine },
      ...w.squad.friends.map(friend => ({ name: friend.name, me: false, color: COLORS[friend.color % COLORS.length], uid: friend.uid,
        day: friend.days.find(day => day.date === date) })).filter(member => member.day)];
    if (members.length < 2) return null;
    for (const member of members) {
      member.times = member.day.stops.map((stop, j) => {
        if (!j || !stop.leg) return null;
        const arrive = stop.from, length = Math.max(stop.leg.arrive - stop.leg.leave, 25 * MIN);
        return { leave: Math.max(member.day.stops[j - 1].from, arrive - length), arrive };
      });
    }
    const from = Math.min(...members.map(member => member.day.stops[0].from)) - 10 * MIN;
    const to = Math.max(...members.map(member => member.day.stops[member.day.stops.length - 1].until));
    const points = members.flatMap(member => member.day.stops.map(stop => spot(w, stop.spot)));
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    /* Ceasul serii nu merge uniform: seara trece repede până v-ați pierdut, apoi încetinește cât sunteți despărțiți
       (ca să se vadă unde s-a pierdut și cum v-ați regăsit), apoi iar repede până la final. */
    const hl = w.squad.highlight?.day === date ? w.squad.highlight : null;
    const knots = hl && from < hl.lost.t && hl.lost.t < hl.found.t && hl.found.t < to
      ? [[800, from], [3000, hl.lost.t], [5400, hl.found.t], [6700, to]] : [[800, from], [6700, to]];
    return { date, members, from, to, knots, center: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] };
  }
  function film(w, assets) {
    const f = { w, assets, festival: w.festival, accent: ACCENT[w.festival] || ACCENT.nibiru };
    f.top = topOf(w);
    f.photos = w.days.flatMap(day => day.stops.flatMap(stop => stop.posts));
    f.hours = w.days.map(day => day.stops.length ? (day.stops[day.stops.length - 1].until - day.stops[0].from) / HOUR : 0);
    f.squad = w.squad ? squadScript(w) : null;
    /* Sub un minut în total, cât încape într-un story. */
    const list = [["intro", 3500], ["days", 3800], ["road", 10500], ["km", 3800]];
    if (w.stats.topSpot) list.push(["first", 5200]);
    if (f.top.length >= 2) list.push(["top", 5200]);
    if (f.photos.length) list.push(["photos", 4200]);
    if (f.squad) list.push(["squad", 8500]);
    if (w.squad?.friends.length) list.push(["together", 4200]);
    list.push(["title", 5000], ["summary", 5500]);
    let at = 0;
    f.scenes = list.map(([id, dur]) => { const scene = { id, dur, start: at }; at += dur; return scene; });
    f.total = at;
    f.pen = penScript(w, 9500);
    return f;
  }
  function sceneAt(f, t) {
    return f.scenes.find(scene => t < scene.start + scene.dur) || f.scenes[f.scenes.length - 1];
  }

  /* Unde e un om din gașcă la o oră din seară. */
  function memberAt(f, member, ft) {
    const stops = member.day.stops;
    if (ft < stops[0].from - 5 * MIN) return null;
    for (let j = 0; j < stops.length; j++) {
      const here = { pos: spot(f.w, stops[j].spot), moving: false }, next = stops[j + 1], time = member.times[j + 1];
      if (!next) return ft > stops[j].until + 15 * MIN ? null : here;
      if (!time) { if (ft < next.from) return here; continue; }
      if (ft < time.leave) return here;
      if (ft < time.arrive) return { pos: along(next.leg, easeInOut((ft - time.leave) / (time.arrive - time.leave))), moving: true };
    }
    return null;
  }
  /* Din momentul cardului în ora din seară și înapoi, pe bucăți (vezi knots în squadScript). */
  function piece(knots, value, from, to) {
    if (value <= knots[0][from]) return knots[0][to];
    for (let i = 1; i < knots.length; i++) {
      const [a, b] = [knots[i - 1], knots[i]];
      if (value <= b[from]) return lerp(a[to], b[to], (value - a[from]) / ((b[from] - a[from]) || 1));
    }
    return knots[knots.length - 1][to];
  }
  const squadTime = (s, local) => piece(s.knots, local, 0, 1);
  const squadLocal = (s, ft) => piece(s.knots, ft, 1, 0);

  /* ---------- macheta ----------
     Macheta e lată (16:9), clipul e vertical (9:16), iar macheta nu se întoarce niciodată. Cât tot ecranul (cover) se
     vede cam un sfert din festival, așa că acolo camera merge după poveste; ca să se vadă tot festivalul, macheta devine
     o carte poștală pe toată lățimea, pe culoarea cardului (fit).
     scale = câți pixeli de cadru are un pixel din imaginea machetei; (cx, cy) = locul din machetă (în procente) pus în
     mijlocul cadrului, cât se poate fără să iasă marginea machetei în cadru. */
  const coverScale = (f, W, box = [0, 0, W, H]) => Math.max(box[2] / f.assets.map.width, box[3] / f.assets.map.height);
  const fitScale = (f, W, box = [0, 0, W, H]) => box[2] / f.assets.map.width;
  function view(f, W, scale, cx = 50, cy = 50, box = [0, 0, W, H]) {
    const I = f.assets.map, [bx, by, bw, bh] = box, dw = I.width * scale, dh = I.height * scale;
    const ox = dw >= bw ? clamp(bx + bw / 2 - cx / 100 * dw, bx + bw - dw, bx) : bx + (bw - dw) / 2;
    const oy = dh >= bh ? clamp(by + bh / 2 - cy / 100 * dh, by + bh - dh, by) : by + (bh - dh) / 2;
    const p = (u, v) => [ox + u / 100 * dw, oy + v / 100 * dh];
    /* Se desenează doar bucata din cadru, nu toată imaginea (care e de câteva ori mai mare decât ecranul). */
    p.draw = c => {
      const x0 = Math.max(bx, ox), y0 = Math.max(by, oy), x1 = Math.min(bx + bw, ox + dw), y1 = Math.min(by + bh, oy + dh);
      if (x1 <= x0 || y1 <= y0) return;
      c.imageSmoothingQuality = "medium";   /* the map is already shrunk to about the frame's size (see shrink) */
      c.drawImage(I, (x0 - ox) / scale, (y0 - oy) / scale, (x1 - x0) / scale, (y1 - y0) / scale, x0, y0, x1 - x0, y1 - y0);
    };
    p.z = dw / bw;   /* 1 = toată macheta pe lățime; ~3,8 = cât tot ecranul */
    return p;
  }
  /* Camera lină, fără stare: media capului liniei într-o fereastră de ~1 s în jurul momentului. */
  function follow(f, local) {
    let x = 0, y = 0;
    for (let k = -4; k <= 4; k++) { const [hx, hy] = penAt(f, local + k * 120).head; x += hx / 9; y += hy / 9; }
    return [x, y];
  }
  /* Camera gășcii urmărește povestea: întâi pe tine, apoi locul unde v-ați pierdut, apoi locul unde v-ați regăsit.
     Media pe ~1,4 s face din fiecare schimbare o panoramare lină. */
  function squadFocus(f, local) {
    const s = f.squad, w = f.w, hl = w.squad.highlight?.day === s.date ? w.squad.highlight : null;
    const lostAt = hl ? squadLocal(s, hl.lost.t) : Infinity, foundAt = hl ? squadLocal(s, hl.found.t) : Infinity;
    const at = t => {
      if (t >= foundAt - 400) return spot(w, hl.found.spot);
      if (t >= lostAt - 400) return spot(w, hl.lost.spot);
      return memberAt(f, s.members[0], squadTime(s, t))?.pos || s.center;
    };
    let x = 0, y = 0;
    for (let k = -7; k <= 7; k++) { const [px, py] = at(local + k * 100); x += px / 15; y += py / 15; }
    return [x, y];
  }

  /* ---------- desen: forme ---------- */
  let VW = 1080;   /* lățimea virtuală a cadrului care se desenează acum */
  function fill(c, W, color) { c.fillStyle = color; c.fillRect(0, 0, W, H); }
  function shade(c, W, top, bottom, alphaTop = .9, alphaBottom = .9) {
    if (top) {
      const g = c.createLinearGradient(0, 0, 0, top);
      g.addColorStop(0, `rgba(6,6,9,${alphaTop})`); g.addColorStop(1, "rgba(6,6,9,0)");
      c.fillStyle = g; c.fillRect(0, 0, W, top);
    }
    if (bottom) {
      const g = c.createLinearGradient(0, H - bottom, 0, H);
      g.addColorStop(0, "rgba(6,6,9,0)"); g.addColorStop(1, `rgba(6,6,9,${alphaBottom})`);
      c.fillStyle = g; c.fillRect(0, H - bottom, W, bottom);
    }
  }
  function offsetLine(points, d) {
    return points.map(([x, y], i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      return [x - dy / len * d, y + dx / len * d];
    });
  }
  function line(c, p, points, { color, width, alpha = 1, offset = 0, glow = true, core = true }) {
    if (!points || points.length < 2) return;
    let screen = points.map(([u, v]) => p(u, v));
    if (offset) screen = offsetLine(screen, offset);
    const trace = () => { c.beginPath(); screen.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); };
    c.save();
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = color;
    if (glow) { c.globalAlpha = alpha * .25; c.lineWidth = width * 3.2; trace(); c.stroke(); }
    c.globalAlpha = alpha; c.lineWidth = width; trace(); c.stroke();
    if (core) { c.globalAlpha = alpha * .85; c.strokeStyle = "#ffffff"; c.lineWidth = Math.max(1.5, width * .3); trace(); c.stroke(); }
    c.restore();
  }
  function rounded(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function cover(c, image, x, y, w, h, zoom = 1) {
    const scale = Math.max(w / image.width, h / image.height) * zoom, sw = w / scale, sh = h / scale;
    c.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
  }
  function pin(c, x, y, r, color, alpha = 1) {
    c.save();
    c.globalAlpha = alpha;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = "#fff"; c.fill();
    c.lineWidth = r * .5; c.strokeStyle = color; c.stroke();
    c.restore();
  }
  function face(c, x, y, r, name, color, { me = false, accent = "#fff", ring = "#ffffff" } = {}) {
    c.save();
    c.beginPath(); c.arc(x, y, r + Math.max(4, r * .1), 0, Math.PI * 2); c.fillStyle = me ? accent : ring; c.fill();
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = me ? INK : color; c.fill();
    c.restore();
    text(c, initial(name), x, y + r * .36, { size: r * 1.05, weight: 800, color: me ? accent : INK, align: "center" });
  }
  /* O poză ca un polaroid: rama albă, poza, o mică rotire. */
  function polaroid(c, image, x, y, w, angle = 0, scale = 1, alpha = 1, accent = "#fff") {
    if (scale <= 0 || alpha <= 0) return;
    const h = w * 1.18, pad = w * .06;
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y); c.rotate(angle); c.scale(scale, scale);
    /* Umbra e un dreptunghi închis, ușor deplasat: shadowBlur ar costa prea mult pe telefon, la fiecare cadru. */
    rounded(c, -w / 2 + w * .02, -h / 2 + w * .05, w, h, w * .05); c.fillStyle = "rgba(0,0,0,.32)"; c.fill();
    rounded(c, -w / 2, -h / 2, w, h, w * .04); c.fillStyle = "#fbfaf6"; c.fill();
    const iw = w - pad * 2;
    c.save(); rounded(c, -w / 2 + pad, -h / 2 + pad, iw, iw, w * .02); c.clip();
    if (image) cover(c, image, -w / 2 + pad, -h / 2 + pad, iw, iw);
    else { c.fillStyle = accent; c.fillRect(-w / 2 + pad, -h / 2 + pad, iw, iw); }
    c.restore();
    c.restore();
  }
  function bubble(c, x, y, title, sub, color, alpha, W) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha = alpha;
    c.font = font(800, 38);
    const w = Math.max(c.measureText(title).width, (c.font = font(600, 30), c.measureText(sub).width)) + 64, h = 112;
    /* Deasupra locului; dacă ar intra sub textul de sus, dedesubt. */
    const below = y - h - 40 < 340, bx = clamp(x - w / 2, 36, W - 36 - w), by = below ? y + 40 : y - h - 40;
    rounded(c, bx, by, w, h, 26); c.fillStyle = "rgba(10,10,14,.92)"; c.fill();
    c.lineWidth = 3; c.strokeStyle = color; c.stroke();
    c.beginPath();
    if (below) { c.moveTo(x - 14, by + 1); c.lineTo(x, by - 22); c.lineTo(x + 14, by + 1); }
    else { c.moveTo(x - 14, by + h - 1); c.lineTo(x, by + h + 22); c.lineTo(x + 14, by + h - 1); }
    c.closePath();
    c.fillStyle = color; c.fill();
    c.restore();
    text(c, title, bx + 32, by + 50, { size: 38, weight: 800, alpha });
    text(c, sub, bx + 32, by + 92, { size: 30, weight: 600, color, alpha });
  }
  function pill(c, label, x, y, { size = 30, color = "#fff", back = "rgba(10,10,14,.88)", line = "", alpha = 1 } = {}) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha = alpha;
    c.font = font(800, size);
    const w = c.measureText(label).width + size * 1.6, h = size * 2;
    rounded(c, x, y - h * .68, w, h, h / 2); c.fillStyle = back; c.fill();
    if (line) { c.lineWidth = 3; c.strokeStyle = line; c.stroke(); }
    c.restore();
    text(c, label, x + size * .8, y, { size, weight: 800, color, alpha });
  }

  /* ---------- desen: text ---------- */
  function text(c, value, x, y, { size = 40, weight = 700, color = "#fff", align = "left", alpha = 1 } = {}) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha *= alpha;
    c.font = font(weight, size); c.fillStyle = color; c.textAlign = align; c.textBaseline = "alphabetic";
    c.fillText(value, x, y);
    c.restore();
  }
  function measureText(c, value, size, weight) {
    c.save(); c.font = font(weight, size); const width = c.measureText(value).width; c.restore();
    return width;
  }
  /* Mărimea la care un text încape pe lățimea dată (cel mult cât s-a cerut). */
  const fit = (c, value, width, size, weight) => Math.min(size, size * width / Math.max(1, measureText(c, value, size, weight)));
  function split(c, value, width, size, weight) {
    c.save(); c.font = font(weight, size);
    const out = [];
    let current = "";
    for (const word of String(value).split(/\s+/)) {
      const test = current ? current + " " + word : word;
      if (c.measureText(test).width > width && current) { out.push(current); current = word; } else current = test;
    }
    if (current) out.push(current);
    c.restore();
    return out;
  }
  /* Textul urcă rând cu rând dintr-o fereastră (ca o perdea), la același ritm peste tot. Întoarce linia de bază a
     ultimului rând, ca textul următor să se așeze sub el. */
  function rise(c, value, x, y, { size = 60, weight = 800, color = "#fff", align = "left", at = 0, local = 0, width = 0, max = 3,
    lh = 0, stagger = 90, alpha = 1 } = {}) {
    if (width) {
      const widest = Math.max(...String(value).split(/\s+/).map(word => measureText(c, word, size, weight)));
      if (widest > width) size *= width / widest;
    }
    lh ||= size * 1.02;
    const list = width ? split(c, value, width, size, weight).slice(0, max) : [String(value)];
    list.forEach((item, i) => {
      const k = expoOut(clamp((local - at - i * stagger) / 720));
      if (k <= 0) return;
      const ly = y + i * lh;
      c.save();
      c.beginPath(); c.rect(0, ly - size * 1.05, VW, size * 1.4); c.clip();
      text(c, item, x, ly + (1 - k) * size * 1.3, { size, weight, color, align, alpha });
      c.restore();
    });
    return y + (list.length - 1) * lh;
  }
  const kicker = (c, value, x, y, color, local, align = "left") =>
    rise(c, value, x, y, { size: 36, weight: 900, color, at: 120, local, align });

  /* ---------- desen: motivele care se mișcă (viteză constantă, pe bătaie) ---------- */
  const beat = local => (1 - (local % BEAT) / BEAT) ** 3;   /* 1 pe bătaie, apoi coboară */
  function rings(c, x, y, color, local) {
    c.save(); c.strokeStyle = color; c.lineWidth = 14;
    for (let i = 0; i < 6; i++) {
      const q = (local / (BEAT * 4) + i / 6) % 1;
      c.globalAlpha = (1 - q) * .5;
      c.beginPath(); c.arc(x, y, 70 + q * 1150, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }
  function stripes(c, W, local, color) {
    c.save(); c.fillStyle = color;
    const step = 120, shift = (local * .05) % step;
    c.translate(W / 2, H / 2); c.rotate(-Math.PI / 4);
    for (let x = -H - step; x < H + step; x += step) c.fillRect(x + shift, -H, step / 2.6, H * 2);
    c.restore();
  }
  function dots(c, W, local, color) {
    c.save(); c.fillStyle = color;
    const step = 96, shift = (local * .03) % step;
    for (let y = -step; y < H + step; y += step) for (let x = -step; x < W + step; x += step) {
      c.beginPath(); c.arc(x + shift, y + shift, 10, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  /* Urme de pași care urcă pe card, câte una la 150 ms. */
  function footsteps(c, W, local, color) {
    c.save(); c.fillStyle = color;
    const every = 150, life = 4200, last = Math.floor(local / every);
    for (let n = Math.max(0, last - life / every); n <= last; n++) {
      const age = local - n * every, s = n * 46, x = W * .5 + Math.sin(s / 300) * W * .3, y = H + 120 - (s % (H + 300));
      const dx = Math.cos(s / 300) * W * .3 / 300 * 46, angle = Math.atan2(-46, dx) + Math.PI / 2, side = n % 2 ? 1 : -1;
      c.save(); c.globalAlpha = .2 * (1 - age / life);
      c.translate(x + Math.cos(angle) * 24 * side, y + Math.sin(angle) * 24 * side); c.rotate(angle);
      c.beginPath(); c.ellipse(0, 0, 15, 26, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    c.restore();
  }
  function confetti(c, W, local, colors, from = 0) {
    const k = clamp((local - from) / 300);
    if (k <= 0) return;
    c.save();
    for (let i = 0; i < 46; i++) {
      const speed = .16 + hash(i + 99) * .14, y = (hash(i + 7) * (H + 200) + (local - from) * speed) % (H + 200) - 100;
      const x = hash(i) * W + Math.sin(local / 700 + i) * 18;
      c.save(); c.globalAlpha = k * .95; c.translate(x, y); c.rotate(local * .003 * (hash(i + 3) - .5) + i);
      c.fillStyle = colors[i % colors.length];
      if (i % 3) c.fillRect(-12, -6, 24, 12); else { c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.fill(); }
      c.restore();
    }
    c.restore();
  }

  /* ---------- stilul Spotify: forme care respiră, benzi de text, ecouri, grăunțe ---------- */
  /* O formă moale care respiră și se unduiește încet: fundalul fiecărui card e mereu viu. */
  function blob(c, x, y, r, color, local, seed = 0, wobble = .12) {
    c.beginPath();
    for (let i = 0; i <= 56; i++) {
      const a = i / 56 * Math.PI * 2;
      const rr = r * (1 + wobble * (Math.sin(a * 3 + local / 900 + seed) * .6 + Math.sin(a * 5 - local / 1400 + seed * 2.3) * .4));
      if (i) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath(); c.fillStyle = color; c.fill();
  }
  /* O bandă înclinată cu text care curge mereu în aceeași direcție; intră în cadru din lateral (k: 0 → 1). */
  function band(c, W, y, angle, label, local, { size = 56, back = "#fff", ink = INK, speed = .14, k = 1 } = {}) {
    if (k <= 0) return;
    c.save();
    c.translate(W / 2 + (1 - k) * W * 1.5 * (angle < 0 ? -1 : 1), y); c.rotate(angle);
    const h = size * 1.75, half = W * 1.25;
    c.fillStyle = back; c.fillRect(-half, -h / 2, half * 2, h);
    c.font = font(900, size); c.fillStyle = ink; c.textBaseline = "middle";
    const unit = c.measureText(label).width || 1;
    for (let x = -half - (local * speed) % unit; x < half; x += unit) c.fillText(label, x, size * .06);
    c.restore();
  }
  /* Ecoul cifrelor mari: contururi care urcă în spatele cifrei, tot mai stinse. */
  function echo(c, value, x, y, { size, color, at = 0, local = 0, count = 3, gap = size * .13, align = "left" } = {}) {
    c.save();
    c.font = font(900, size); c.textAlign = align; c.lineWidth = Math.max(2, size * .012); c.strokeStyle = color;
    for (let i = count; i >= 1; i--) {
      const k = expoOut(clamp((local - at - 150 - i * 90) / 800));
      if (k <= 0) continue;
      c.globalAlpha = k * (1 - i / (count + 1)) * .8;
      c.strokeText(value, x, y - i * gap * k);
    }
    c.restore();
  }
  /* Cifra „bate” ușor pe fiecare bătaie, în jurul punctului dat. */
  function punch(c, x, y, local, amount = .03) {
    const s = 1 + amount * beat(local);
    c.translate(x, y); c.scale(s, s); c.translate(-x, -y);
  }
  /* O stea cu 8 colțuri: tranziția și explozia de la titlu. */
  function star(c, x, y, r, spin) {
    c.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = spin + i / 16 * Math.PI * 2, rr = i % 2 ? r * .72 : r;
      if (i) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  }
  /* Grăunțe fine peste tot filmul, ca la un print: un pătrat de zgomot făcut o dată, mutat la fiecare cadru. */
  const grains = new WeakMap();
  function grain(c, W, t) {
    let pattern = grains.get(c);
    if (pattern === undefined) {
      pattern = null;
      if (typeof document !== "undefined") {
        const n = document.createElement("canvas"), size = 160;
        n.width = n.height = size;
        const g = n.getContext("2d"), data = g.createImageData(size, size);
        let seed = 7;
        for (let i = 0; i < data.data.length; i += 4) {
          seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
          const v = seed >>> 31 ? 255 : 0;
          data.data[i] = data.data[i + 1] = data.data[i + 2] = v; data.data[i + 3] = ((seed >>> 16) & 255) * .08;
        }
        g.putImageData(data, 0, 0);
        pattern = c.createPattern(n, "repeat");
      }
      grains.set(c, pattern);
    }
    if (!pattern) return;
    const step = Math.floor(t / 70), ox = hash(step) * 160, oy = hash(step + 1e6) * 160;
    c.save(); c.translate(-ox, -oy); c.fillStyle = pattern; c.fillRect(ox, oy, W, H); c.restore();
  }

  /* ---------- cardurile ---------- */
  function drawIntro(c, f, local, W) {
    const w = f.w, pal = palette(f, "night");
    fill(c, W, pal.bg);
    const cx = W * .74, cy = H * .72;
    rings(c, cx, cy, f.accent, local);
    blob(c, cx, cy, 130 + beat(local) * 24, f.accent, local, 1, .09);
    band(c, W, H - 350, -.1, `VIBESYNC WRAPPED ✦ ${String(w.festivalName).toUpperCase()} ${w.year} ✦ `, local,
      { size: 50, back: f.accent, ink: INK, k: expoOut(clamp((local - 900) / 800)) });
    kicker(c, "VIBESYNC WRAPPED", M, 300, f.accent, local);
    let y = rise(c, w.festivalName, M, 470, { size: 150, weight: 900, width: W - 2 * M, max: 2, lh: 146, at: 260, local });
    y = rise(c, String(w.year), M, y + 150, { size: 150, weight: 900, color: f.accent, at: 420, local });
    const hello = first(w.name) ? `${first(w.name)}, ${L("hai să-ți refacem festivalul.")}` : L("Hai să-ți refacem festivalul.");
    y = rise(c, hello, M, y + 100, { size: 52, weight: 700, width: W - 2 * M, max: 2, lh: 64, at: 700, local, color: "rgba(255,255,255,.88)" });
    if (w.demo) pill(c, L("EXEMPLU · așa va arăta Wrapped-ul tău"), M, y + 110, { size: 28, line: f.accent, alpha: clamp((local - 1000) / 300) });
    rise(c, `${plural(w.stats.days, L("zi"), L("zile"))} · ${num(w.stats.km, 1)} km · ${plural(w.stats.photos, L("poză"), L("poze"))}`,
      M, H - 170, { size: 40, weight: 700, color: "rgba(255,255,255,.75)", at: 1100, local });
  }

  function drawDays(c, f, local, W) {
    const w = f.w, pal = palette(f, "accent"), n = w.days.length;
    fill(c, W, pal.bg);
    blob(c, W * .9, 430, 260, "rgba(8,7,12,.07)", local, 1);
    blob(c, W * .06, 1080, 190, "rgba(8,7,12,.06)", local, 4);
    kicker(c, L("SERILE TALE"), M, 240, pal.ink, local);
    const count = String(Math.round(n * grow(local, 250, 900))), size = 420, top = 760;
    echo(c, String(n), M, top, { size, color: pal.ink, at: 200, local });
    c.save();
    if (local > 1300) punch(c, M + size * .28, top - size * .36, local);
    rise(c, count, M, top, { size, weight: 900, color: pal.ink, at: 200, local });
    c.restore();
    rise(c, L(n === 1 ? "seară" : "seri"), M + measureText(c, String(n), size, 900) + 36, top,
      { size: 120, weight: 900, color: pal.ink, at: 380, local });
    rise(c, `${plural(w.stats.hours, L("oră"), L("ore"))} ${L("de festival")}`, M, top + 120, { size: 64, weight: 800, color: pal.ink, at: 700, local });
    /* O bară pe seară, înaltă cât ai stat; săltăreață pe bătaie, ca un egalizator. */
    const gap = n > 5 ? 14 : 24, bw = (W - 2 * M - gap * (n - 1)) / n, base = H - 230, peak = Math.max(1, ...f.hours);
    w.days.forEach((day, d) => {
      const at = 800 + d * 160, k = backOut(clamp((local - at) / 650)), height = Math.max(46, f.hours[d] / peak * 540) * k;
      const top = base - height - (local > at + 650 ? beat(local - d * 90) * 16 : 0), x = M + d * (bw + gap);
      if (k <= 0) return;
      c.fillStyle = pal.ink; rounded(c, x, top, bw, base - top, Math.min(26, bw / 2)); c.fill();
      text(c, `${Math.round(f.hours[d])} h`, x + bw / 2, top - 22, { size: Math.min(38, bw * .34), weight: 800, color: pal.ink, align: "center", alpha: clamp(k) });
      text(c, weekday(day.date), x + bw / 2, base + 62, { size: Math.min(36, bw * .3), weight: 800, color: pal.ink, align: "center", alpha: clamp(k) });
    });
  }

  function drawRoad(c, f, local, W, dur) {
    const w = f.w, pen = f.pen, now = penAt(f, local), done = expoOut(clamp((local - pen.to) / 700)), I = f.assets.map;
    /* 1) Macheta cât tot ecranul, camera lin după linie. 2) Când drumul e gata, macheta se strânge într-o carte poștală
       pe culoarea festivalului: tot festivalul, cu toate serile. Înălțimea machetei și a cărții scad împreună, deci nu
       apare nicio bandă goală pe drum. */
    /* Pe site filmul e orizontal (W > H): macheta încape întreagă, deci rămâne așa până la final, fără carte poștală. */
    const land = W > H;
    const m = land ? 0 : expoInOut(clamp((local - pen.to - 150) / 1100)), pal = palette(f, "accent"), ink = pal.ink;
    const cw = W - 2 * M, card = [M, 470, cw, cw * I.height / I.width], box = [0, 0, W, H].map((v, i) => lerp(v, card[i], m));
    const [fx, fy] = follow(f, Math.min(local, pen.to));
    if (m > 0) {
      fill(c, W, pal.bg);
      stripes(c, W, local, "rgba(8,7,12,.06)");
      blob(c, W * .92, H * .78, 300, "rgba(8,7,12,.07)", local, 3);
    }
    c.save();
    const mx = box[0] + box[2] / 2, my = box[1] + box[3] / 2;
    c.translate(mx, my); c.rotate(-.04 * m); c.translate(-mx, -my);
    if (m > 0) { rounded(c, box[0] + 16 * m, box[1] + 24 * m, box[2], box[3], 40 * m); c.fillStyle = `rgba(8,7,12,${.4 * m})`; c.fill(); }
    c.save();
    rounded(c, box[0], box[1], box[2], box[3], 40 * m); c.clip();
    const p = view(f, W, lerp(coverScale(f, W), fitScale(f, W, card), m), lerp(fx, 50, m), lerp(fy, 50, m), box);
    p.draw(c);
    c.fillStyle = `rgba(6,6,9,${lerp(.28, .16, m)})`; c.fillRect(box[0], box[1], box[2], box[3]);
    const width = land ? 9 : 4 + 2 * p.z;
    for (const seg of pen.legs) {
      const q = clamp((local - seg.start) / ((seg.end - seg.start) || 1));
      if (q <= 0) continue;
      const current = seg.d === now.d;
      line(c, p, partial(seg.leg, q), { color: night(f, seg.d), width: current ? width * 1.2 : width,
        alpha: current ? 1 : lerp(.55, 1, done), glow: current || done > 0, core: current });
    }
    /* Locurile atinse și pozele, ca polaroiduri înfipte unde le-ai făcut. */
    for (const item of pen.arrivals) {
      if (item.at > local) continue;
      const stop = w.days[item.d].stops[item.i], [x, y] = p(...spot(w, stop.spot));
      pin(c, x, y, land ? 9 : 4 + 1.5 * p.z, night(f, item.d), item.d === now.d ? 1 : .75);
    }
    for (const item of pen.arrivals) {
      const stop = w.days[item.d].stops[item.i], post = stop.posts[0];
      if (!post || item.at > local) continue;
      const [x, y] = p(...spot(w, stop.spot)), k = backOut(clamp((local - item.at) / 420)), size = land ? 110 : 36 + 28 * p.z;
      const angle = (hash(post.id) - .5) * .5;
      c.save(); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 3; c.globalAlpha = clamp(k);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + size * .45, y - size * .75); c.stroke(); c.restore();
      polaroid(c, f.assets.photos.get(post.photo), x + size * .55, y - size * 1.25, size, angle, k, 1, night(f, item.d));
      if (stop.posts.length > 1 && k >= 1 && m < .5) pill(c, `+${stop.posts.length - 1}`, x + size * .95, y - size * 1.85, { size: 22, back: night(f, item.d), color: INK, alpha: 1 - m * 2 });
    }
    /* Capul liniei: tu, cu un inel pe fiecare bătaie. */
    const [hx, hy] = p(...now.head), ring = (local % BEAT) / BEAT;
    if (local < pen.to + 200) {
      c.save(); c.beginPath(); c.arc(hx, hy, 26 + ring * 34, 0, Math.PI * 2);
      c.strokeStyle = night(f, now.d); c.globalAlpha = .7 * (1 - ring); c.lineWidth = 6; c.stroke(); c.restore();
    }
    if (m < 1) { c.save(); c.globalAlpha = 1 - m; face(c, hx, hy, land ? 22 : 14 + 3 * p.z, w.name || "Tu", "#fff", { me: true, accent: night(f, now.d) }); c.restore(); }
    c.restore();
    if (m > 0) { rounded(c, box[0], box[1], box[2], box[3], 40 * m); c.lineWidth = 12 * m; c.strokeStyle = "#ffffff"; c.stroke(); }
    c.restore();
    /* Ce scrie sus și jos cât se desenează drumul; se stinge când macheta devine carte. */
    const hud = 1 - clamp(m * 2.5);
    if (hud > 0) {
      c.save(); c.globalAlpha = hud;
      shade(c, W, 380, 520, .94, .96);
      const day = w.days[now.d], start = pen.days[now.d]?.start || 0;
      kicker(c, L("DRUMUL TĂU"), M, 150, f.accent, local);
      const label = `${L("Ziua")} ${now.d + 1} · ${dateText(day.date)}`;
      rise(c, label, M, 222, { size: fit(c, label, W - 2 * M, 50, 800), weight: 800, at: now.d ? start : 220, local });
      w.days.forEach((item, d) => {
        const x = M + 12 + d * 40, on = d === now.d, seen = d <= now.d;
        c.save(); c.globalAlpha = hud * (seen ? 1 : .3); c.beginPath(); c.arc(x, 278, on ? 13 : 9, 0, Math.PI * 2); c.fillStyle = night(f, d); c.fill();
        if (on) { c.lineWidth = 3; c.strokeStyle = "#fff"; c.stroke(); }
        c.restore();
      });
      const shown = pen.arrivals.filter(item => item.at <= local).reduce((sum, item) => sum + w.days[item.d].stops[item.i].posts.length, 0);
      text(c, `${num(now.walked / 1000, 1)} km`, M, H - 190, { size: fit(c, "00,0 km", W * .55, 140, 900), weight: 900, color: f.accent });
      text(c, L("pe jos prin festival"), M, H - 128, { size: 38, weight: 700, color: "rgba(255,255,255,.8)" });
      text(c, num(shown), W - M, H - 190, { size: 96, weight: 900, align: "right" });
      text(c, shown === 1 ? L("poză") : L("poze"), W - M, H - 128, { size: 38, weight: 700, color: "rgba(255,255,255,.8)", align: "right" });
      c.restore();
    }
    /* Cartea poștală: titlul deasupra, cifrele dedesubt, o bandă care curge jos. */
    if (m > 0) {
      const T = pen.to + 650, st = w.stats;
      kicker(c, L("TOT FESTIVALUL TĂU"), M, 230, ink, local - T + 120);
      const title = `${plural(w.days.length, L("seară"), L("seri"))} ${L("pe machetă")}`;
      rise(c, title, M, 360, { size: fit(c, title, W - 2 * M, 104, 900), weight: 900, color: ink, at: T + 80, local });
      const rows = [`${num(st.spots)} ${st.spots === 1 ? L("loc") : L("locuri")}`, `${num(st.photos)} ${st.photos === 1 ? L("poză") : L("poze")}`];
      rows.forEach((row, i) => {
        const y = card[1] + card[3] + 250 + i * 150;
        echo(c, row, M, y, { size: fit(c, row, W - 2 * M, 128, 900), color: ink, at: T + 300 + i * 150, local, count: 2 });
        rise(c, row, M, y, { size: fit(c, row, W - 2 * M, 128, 900), weight: 900, color: ink, at: T + 300 + i * 150, local });
      });
      band(c, W, H - 230, -.08, `${L("DRUMUL TĂU")} ✦ ${String(w.festivalName).toUpperCase()} ${w.year} ✦ `, local,
        { size: 46, back: INK, ink: pal.bg, k: expoOut(clamp((local - T - 500) / 800)) });
    }
  }

  function drawKm(c, f, local, W) {
    const w = f.w, pal = palette(f, "pink"), meters = w.stats.meters;
    fill(c, W, pal.bg);
    footsteps(c, W, local, pal.ink);
    blob(c, W * .95, 300, 230, "rgba(23,4,14,.08)", local, 2);
    kicker(c, L("AI MERS"), M, 240, pal.ink, local);
    const final = num(w.stats.km, 1), size = fit(c, final, W - 2 * M, 360, 900), base = 330 + size * .95;
    echo(c, final, M, base, { size, color: pal.ink, at: 200, local });
    c.save();
    if (local > 1500) punch(c, M + size, base - size * .36, local, .025);
    rise(c, num(w.stats.km * grow(local, 250), 1), M, base, { size, weight: 900, color: pal.ink, at: 200, local });
    c.restore();
    let y = rise(c, L("kilometri pe jos"), M, base + 140, { size: 76, weight: 900, color: pal.ink, at: 450, local });
    rise(c, L("estimat după aleile de pe machetă"), M, y + 64, { size: 34, weight: 600, color: pal.ink, at: 600, local, alpha: .7 });
    /* Pe înțelesul tuturor: pași și terenuri de fotbal. */
    const steps = Math.round(meters / .75 / 100) * 100, pitches = Math.max(1, Math.round(meters / 105));
    rounded(c, M, H - 760, W - 2 * M, 5, 2.5); c.fillStyle = pal.ink; c.globalAlpha = clamp((local - 900) / 300); c.fill(); c.globalAlpha = 1;
    if(w.stats.motion?.samples>=3 || w.stats.motion?.steps>0){
      const sensor=w.stats.motion;
      y=rise(c,L("JURNAL PERSONAL · SENZORI"),M,H-675,{size:42,weight:800,color:pal.ink,at:900,local});
      if(sensor.samples>=3)y=rise(c,`${num(sensor.meters/1000,2)} km · ${L("GPS filtrat")}`,M,y+125,{size:fit(c,`${num(sensor.meters/1000,2)} km · ${L("GPS filtrat")}`,W-2*M,85,900),weight:900,color:pal.ink,at:1000,local});
      if(sensor.steps>0)y=rise(c,`≈ ${num(sensor.steps)} ${L("pași estimați")}`,M,y+94,{size:62,weight:800,color:pal.ink,at:1150,local});
      rise(c,L("Doar intervalele înregistrate pe telefon"),M,y+82,{size:37,weight:600,color:pal.ink,at:1350,local,width:W-2*M,max:2,lh:44});return;
    }
    y = rise(c, `≈ ${num(steps)}`, M, H - 560, { size: fit(c, `≈ ${num(steps)}`, W - 2 * M, 160, 900), weight: 900, color: pal.ink, at: 1000, local });
    y = rise(c, L("pași"), M, y + 76, { size: 60, weight: 900, color: pal.ink, at: 1100, local });
    rise(c, english() ? `as long as ${plural(pitches, "football pitch", "football pitches")} end to end`
      : `cât ${plural(pitches, "teren de fotbal", "terenuri de fotbal")} puse cap la cap`,
    M, y + 90, { size: 46, weight: 700, color: pal.ink, at: 1300, local, width: W - 2 * M, max: 2, lh: 56 });
  }

  function drawTop(c, f, local, W) {
    const pal = palette(f, "blue"), rows = f.top;
    fill(c, W, pal.bg);
    stripes(c, W, local, "rgba(255,255,255,.06)");
    blob(c, W * .9, 330, 210, "rgba(255,255,255,.07)", local, 5);
    kicker(c, L("LOCURILE TALE DE TOP"), M, 260, pal.pop, local);
    rise(c, L("Unde ai stat cel mai mult"), M, 370, { size: 80, weight: 900, width: W - 2 * M, max: 2, lh: 84, at: 260, local });
    const y0 = 600, rh = Math.min(240, (H - 150 - y0) / rows.length), thumb = Math.min(rh - 44, 172);
    rows.forEach((row, i) => {
      const at = 650 + i * (BEAT / 2), k = expoOut(clamp((local - at) / 700));
      if (k <= 0) return;
      const x = M + (1 - k) * W, y = y0 + i * rh, tx = x + 96, nx = tx + thumb + 32, width = W - M - (M + 96 + thumb + 32);
      /* Când toată lista e pe ecran, bătaia coboară pe numere, de la 1 la 5, ca un egalizator. */
      const hot = local > 650 + rows.length * BEAT / 2 + 700 && Math.floor(local / BEAT) % rows.length === i;
      c.save();
      if (hot) punch(c, x + 30, y + thumb * .45, local, .16);
      text(c, String(i + 1), x, y + thumb * .78, { size: 110, weight: 900, color: hot ? "#ffffff" : pal.pop });
      c.restore();
      const image = f.assets.photos.get(row.photo);
      c.save(); rounded(c, tx, y, thumb, thumb, 24); c.clip();
      if (image) cover(c, image, tx, y, thumb, thumb); else { c.fillStyle = pal.pop; c.fillRect(tx, y, thumb, thumb); }
      c.restore();
      const size = 46, lines = split(c, row.name, width, size, 900).slice(0, 2), lh = 50;
      const top = y + thumb / 2 - ((lines.length - 1) * lh + 52) / 2 + 34;
      lines.forEach((item, j) => text(c, item, nx, top + j * lh, { size, weight: 900 }));
      text(c, span(row.ms), nx, top + (lines.length - 1) * lh + 52, { size: 36, weight: 600, color: "rgba(255,255,255,.78)" });
    });
  }

  /* Locul nr. 1, cu suspans: întâi „a fost…” pe culoarea festivalului, apoi poza locului intră printr-un cerc. */
  function drawFirst(c, f, local, W, dur) {
    const T = 1150, pal = palette(f, "accent"), k = expoInOut(clamp((local - T) / 700));
    if (k < 1) {
      fill(c, W, pal.bg);
      blob(c, W / 2, H * .46, 320 + beat(local) * 34, "rgba(8,7,12,.1)", local, 2, .18);
      kicker(c, L("LOCUL TĂU NR. 1"), M, 300, pal.ink, local);
      rise(c, L("Locul unde ai stat cel mai mult a fost…"), M, 520, { size: 100, weight: 900, color: pal.ink, width: W - 2 * M, max: 4, lh: 104, at: 200, local });
    }
    if (local < T) return;
    const r = k * Math.hypot(W, H) * .62;
    c.save();
    if (k < 1) { c.beginPath(); c.arc(W / 2, H * .46, r, 0, Math.PI * 2); c.clip(); }
    firstReveal(c, f, local - T, W, dur - T);
    c.restore();
    if (k < 1) { c.save(); c.beginPath(); c.arc(W / 2, H * .46, r, 0, Math.PI * 2); c.lineWidth = 22; c.strokeStyle = f.accent; c.stroke(); c.restore(); }
  }
  function firstReveal(c, f, local, W, dur) {
    const top = f.w.stats.topSpot, image = f.assets.photos.get(f.top[0]?.photo);
    fill(c, W, "#0b0a12");
    if (image) cover(c, image, 0, 0, W, H, 1.14 - .12 * clamp(local / dur));
    else { const p = view(f, W, coverScale(f, W) * 1.2, ...spot(f.w, top.id)); p.draw(c); }
    c.save(); c.globalAlpha = .16; fill(c, W, f.accent); c.restore();
    shade(c, W, 520, 1150, .7, .97);
    /* Un „1” mare, conturat, care plutește. */
    c.save(); c.globalAlpha = clamp((local - 200) / 400);
    c.font = font(900, 600); c.textAlign = "right"; c.lineWidth = 10; c.strokeStyle = f.accent;
    c.strokeText("1", W - M + 20, 720 + Math.sin(local / (BEAT * 2) * Math.PI) * 10);
    c.restore();
    /* Așezat de jos în sus, ca numele (oricât de lung) să nu împingă restul afară din cadru. */
    const lines = split(c, L(top.name), W - 2 * M, 104, 900).slice(0, 3), lh = 102, last = H - 330, firstLine = last - (lines.length - 1) * lh;
    kicker(c, L("LOCUL TĂU NR. 1"), M, firstLine - 140, f.accent, local);
    rise(c, L(top.name), M, firstLine, { size: 104, weight: 900, width: W - 2 * M, max: 3, lh, at: 300, local });
    rise(c, `${span(top.ms)} ${L("acolo")}`, M, H - 220, { size: 58, weight: 800, color: f.accent, at: 700, local });
    rise(c, `${top.share}% ${L("din timpul tău la festival")}`, M, H - 150, { size: 40, weight: 600, color: "rgba(255,255,255,.85)", at: 850, local });
  }

  function drawPhotos(c, f, local, W) {
    const w = f.w, pal = palette(f, "orange"), n = f.photos.length;
    fill(c, W, pal.bg);
    dots(c, W, local, "rgba(25,8,0,.08)");
    blob(c, W * .92, 330, 220, "rgba(25,8,0,.07)", local, 6);
    kicker(c, L("MOMENTELE TALE"), M, 260, pal.ink, local);
    const size = 280, count = String(Math.round(n * grow(local, 200, 1000)));
    rise(c, count, M, 520, { size, weight: 900, color: pal.ink, at: 150, local });
    rise(c, n === 1 ? L("poză") : L("poze"), M + measureText(c, String(n), size, 900) + 30, 520, { size: 110, weight: 900, color: pal.ink, at: 320, local });
    const moments = english() ? `${num(w.stats.moments)} VibeSync ${w.stats.moments === 1 ? "moment" : "moments"}`
      : `${plural(w.stats.moments, "moment", "momente")} VibeSync`;
    rise(c, w.stats.moments ? moments : L("făcute la festival"),
      M, 610, { size: 48, weight: 800, color: pal.ink, at: 520, local });
    /* Pozele cad pe card una câte una și se așază ca într-un teanc. */
    const list = f.photos.slice(0, 9), cell = (W - 2 * M) / 3, size2 = cell * .92, step = size2 * 1.18 * .86;
    list.forEach((post, i) => {
      const at = 600 + i * 170, k = backOut(clamp((local - at) / 520));
      if (local < at) return;
      const col = i % 3, row = Math.floor(i / 3), x = M + cell * col + cell / 2, y = 800 + row * step + size2 * .59;
      const angle = (hash(post.id) - .5) * .32;
      polaroid(c, f.assets.photos.get(post.photo), x, y - (1 - k) * 260, size2, angle, lerp(1.25, 1, clamp(k)), clamp(k * 2), f.accent);
    });
    /* Un bliț scurt când aterizează fiecare poză. */
    list.forEach((post, i) => {
      const age = local - (600 + i * 170) - 300;
      if (age > 0 && age < 220) { c.save(); c.globalAlpha = .16 * (1 - age / 220); fill(c, W, "#ffffff"); c.restore(); }
    });
  }

  function drawSquad(c, f, local, W, dur) {
    const s = f.squad, w = f.w, ft = squadTime(s, local), n = s.members.length;
    /* Macheta cât tot ecranul, cu o apropiere lentă; camera merge după povestea serii (squadFocus). */
    const p = view(f, W, coverScale(f, W) * (1 + .05 * clamp(local / dur)), ...squadFocus(f, local));
    p.draw(c);
    fill(c, W, "rgba(6,6,9,.3)");
    const width = 4 + 1.6 * p.z, hl = w.squad.highlight?.day === s.date ? w.squad.highlight : null;
    s.members.forEach((member, m) => {
      const color = member.me ? f.accent : member.color, offset = (m - (n - 1) / 2) * 9;
      member.day.stops.forEach((stop, j) => {
        const time = member.times[j];
        if (!time) return;
        const k = ft >= time.arrive ? 1 : ft <= time.leave ? 0 : easeInOut((ft - time.leave) / (time.arrive - time.leave));
        if (k > 0) line(c, p, partial(stop.leg, k), { color, width, offset, alpha: member.me ? 1 : .92, core: member.me });
      });
    });
    /* Unde v-ați pierdut și unde v-ați regăsit. */
    const lostAt = hl ? squadLocal(s, hl.lost.t) : Infinity, foundAt = hl ? squadLocal(s, hl.found.t) : Infinity;
    if (hl) {
      const [lx, ly] = p(...spot(w, hl.lost.spot)), [gx, gy] = p(...spot(w, hl.found.spot));
      if (local >= lostAt && lx > -200 && lx < W + 200) {
        const ring = ((local - lostAt) % (BEAT * 2)) / (BEAT * 2);
        c.save(); c.beginPath(); c.arc(lx, ly, 18 + ring * 60, 0, Math.PI * 2); c.strokeStyle = LOST; c.globalAlpha = 1 - ring; c.lineWidth = 6; c.stroke(); c.restore();
        pin(c, lx, ly, 10, LOST);
        const who = hl.ping && hl.name ? `${hl.name} ${L("s-a pierdut aici")}` : L("Aici v-ați pierdut");
        bubble(c, lx, ly, who, clock(hl.lost.t), LOST, clamp((local - lostAt) / 300) * (local >= foundAt ? .55 : 1), W);
      }
      if (local >= foundAt) {
        const age = local - foundAt;
        for (let r = 0; r < 3; r++) {
          const k = clamp((age - r * 160) / 900);
          if (k <= 0 || k >= 1) continue;
          c.save(); c.beginPath(); c.arc(gx, gy, 20 + k * 120, 0, Math.PI * 2); c.strokeStyle = FOUND; c.globalAlpha = 1 - k; c.lineWidth = 7; c.stroke(); c.restore();
        }
        pin(c, gx, gy, 10, FOUND);
        bubble(c, gx, gy, L("Aici v-ați regăsit"), clock(hl.found.t), FOUND, clamp(age / 300), W);
      }
    }
    /* Fețele: fiecare la locul lui, ușor rotite în jurul punctului ca să nu se acopere. Cine iese din cadru stă la
       margine, cu o săgeată spre locul lui. */
    s.members.forEach((member, m) => {
      const where = memberAt(f, member, ft);
      if (!where) return;
      const angle = m / n * Math.PI * 2 - Math.PI / 2, r = n > 1 ? 30 : 0;
      let [x, y] = p(...where.pos);
      x += Math.cos(angle) * r; y += Math.sin(angle) * r;
      const ex = clamp(x, 70, W - 70), ey = clamp(y, 400, H - 300);
      if (ex !== x || ey !== y) {
        const dir = Math.atan2(y - ey, x - ex), color = member.me ? f.accent : member.color;
        c.save(); c.translate(ex, ey); c.rotate(dir);
        c.beginPath(); c.moveTo(48, 0); c.lineTo(30, -13); c.lineTo(30, 13); c.closePath(); c.fillStyle = color; c.fill();
        c.restore();
        face(c, ex, ey, 22, member.name, member.color, { me: member.me, accent: f.accent });
        return;
      }
      face(c, x, y, member.me ? 26 : 22, member.name, member.color, { me: member.me, accent: f.accent });
    });
    shade(c, W, 380, 400, .94, .97);
    kicker(c, L("GAȘCA TA"), M, 150, f.accent, local);
    rise(c, dateText(s.date), M, 222, { size: 50, weight: 800, at: 220, local });
    text(c, clock(ft), W - M, 222, { size: 66, weight: 900, align: "right" });
    let lx = M;
    s.members.forEach(member => {
      const label = member.me ? L("Tu") : first(member.name), tw = measureText(c, label, 30, 700);
      if (lx + tw + 70 > W - 40) return;
      c.save(); c.beginPath(); c.arc(lx + 12, 272, 12, 0, Math.PI * 2); c.fillStyle = member.me ? f.accent : member.color; c.fill(); c.restore();
      text(c, label, lx + 34, 283, { size: 30, weight: 700, color: "rgba(255,255,255,.85)" });
      lx += tw + 70;
    });
    /* Povestea serii, mare, jos: întâi toți, apoi cine s-a pierdut, apoi unde v-ați regăsit. */
    const phase = local >= foundAt ? 2 : local >= lostAt ? 1 : 0, at = [260, lostAt, foundAt][phase];
    const name = id => L(w.places[id]?.name || id);
    const [title, sub] = phase === 2 ? [L("V-ați regăsit."), `${name(hl.found.spot)} · ${clock(hl.found.t)}`]
      : phase === 1 ? [hl.ping && hl.name ? `${hl.name} ${L("s-a pierdut.")}` : L("V-ați pierdut."), `${name(hl.lost.spot)} · ${clock(hl.lost.t)}`]
        : [L("O seară, toți deodată."), `${s.members.length} ${L("pe machetă")}`];
    rise(c, title, M, H - 160, { size: fit(c, title, W - 2 * M, 72, 900), weight: 900, at, local, color: phase === 1 ? LOST : phase === 2 ? FOUND : "#fff" });
    rise(c, sub, M, H - 96, { size: 38, weight: 700, at: at + 120, local, color: "rgba(255,255,255,.82)" });
  }

  function drawTogether(c, f, local, W) {
    const pal = palette(f, "teal"), sq = f.w.squad, friends = sq.friends.slice(0, 6);
    fill(c, W, pal.bg);
    const cx = W / 2, cy = H - 560, R = Math.min(W * .34, 310);
    rings(c, cx, cy, "rgba(3,20,15,.22)", local);
    kicker(c, L("GAȘCA TA"), M, 230, pal.ink, local);
    const size = fit(c, "100%", W - 2 * M, 340, 900), base = 300 + size * .95;
    echo(c, `${sq.together}%`, M, base, { size, color: pal.ink, at: 200, local });
    c.save();
    if (local > 1500) punch(c, M + size * .9, base - size * .36, local, .025);
    rise(c, `${Math.round(sq.together * grow(local, 250))}%`, M, base, { size, weight: 900, color: pal.ink, at: 200, local });
    c.restore();
    rise(c, L("din festival, împreună"), M, base + 100, { size: 66, weight: 900, color: pal.ink, at: 450, local, width: W - 2 * M, max: 2, lh: 72 });
    /* Gașca în jurul tău, rotindu-se încet (o tură la 14 s). */
    friends.forEach((friend, i) => {
      const k = backOut(clamp((local - 800 - i * 160) / 600)), a = i / friends.length * Math.PI * 2 - Math.PI / 2 + local / 14000 * Math.PI * 2;
      if (k <= 0) return;
      const x = cx + Math.cos(a) * R * clamp(k), y = cy + Math.sin(a) * R * clamp(k);
      c.save(); c.strokeStyle = "rgba(3,20,15,.25)"; c.lineWidth = 6; c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.restore();
      face(c, x, y, 76 * clamp(k), friend.name, COLORS[friend.color % COLORS.length]);
      text(c, `${first(friend.name)} · ${friend.together}%`, x, y + 126, { size: 32, weight: 800, color: pal.ink, align: "center", alpha: clamp(k) });
    });
    face(c, cx, cy, 96 * backOut(clamp((local - 600) / 600)), f.w.name || L("Tu"), "#fff", { me: true, accent: f.accent });
  }

  /* Titlul, cu suspans: „Și titlul tău de festival e…”, apoi o explozie (o stea care crește, cadrul tremură scurt),
     emoji-ul, confetti și numele titlului. */
  function drawTitle(c, f, local, W) {
    const pal = palette(f, "violet"), title = f.w.title, cy = 820, T = 1300, after = local - T;
    if (after > 0 && after < 420) { const q = after / 420, a = 16 * (1 - q); c.translate(Math.sin(after * .13) * a, Math.cos(after * .17) * a); }
    fill(c, W, pal.bg);
    /* Explozia: o stea în culoarea de accent crește peste tot ecranul, apoi una violet o acoperă din mijloc. */
    if (after > 0 && after < 900) {
      star(c, W / 2, cy, expoOut(clamp(after / 450)) * H * .95, after * .002); c.fillStyle = pal.pop; c.fill();
      star(c, W / 2, cy, expoOut(clamp((after - 230) / 520)) * H * .95, -after * .002 + .2); c.fillStyle = pal.bg; c.fill();
    }
    /* Raze care se rotesc încet în spatele emoji-ului (mai repede cât e suspansul). */
    c.save(); c.translate(W / 2, cy); c.rotate(local * .00015 + (1 - expoOut(clamp(after / 1500))) * local * .0003); c.fillStyle = "rgba(255,255,255,.07)";
    for (let i = 0; i < 18; i += 2) {
      const a = i / 18 * Math.PI * 2, b = (i + 1) / 18 * Math.PI * 2;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, H, a, b); c.closePath(); c.fill();
    }
    c.restore();
    if (after < 0) blob(c, W / 2, 700, 380 + beat(local) * 30, "rgba(255,255,255,.08)", local, 3, .12);
    kicker(c, L("TITLUL TĂU DE FESTIVAL"), W / 2, 300, pal.pop, local, "center");
    if (after < 300) {
      c.save(); c.globalAlpha = 1 - clamp(after / 300);
      rise(c, L("Și titlul tău de festival e…"), W / 2, 760, { size: 104, weight: 900, width: W - 2 * M, max: 3, lh: 108, at: 200, local, align: "center" });
      c.restore();
    }
    if (after < 0) return;
    confetti(c, W, local, [pal.pop, "#ffffff", "#ff4fa3", "#49d6ff", f.accent], T);
    const k = backOut(clamp((after - 80) / 600));
    if (k > 0) {
      c.save(); c.translate(W / 2, cy); c.scale(k, k);
      c.beginPath(); c.arc(0, 0, 190 + beat(local) * 12, 0, Math.PI * 2); c.fillStyle = "#ffffff"; c.fill();
      c.restore();
      text(c, title.emoji, W / 2, cy + 72 * k, { size: 200 * k, align: "center" });
    }
    const y = rise(c, L(title.name), W / 2, 1250, { size: 130, weight: 900, width: W - 2 * M, max: 2, lh: 126, at: T + 450, local, align: "center" });
    rise(c, L(title.text), W / 2, y + 100, { size: 48, weight: 600, width: W - 2 * M, max: 2, lh: 60, at: T + 750, local, align: "center", alpha: .9 });
  }

  function drawSummary(c, f, local, W) {
    const w = f.w, st = w.stats, pal = palette(f, "accent"), ink = pal.ink;
    fill(c, W, pal.bg);
    kicker(c, "VIBESYNC WRAPPED", M, 200, ink, local);
    rise(c, `${w.festivalName} ${w.year}`, M, 290, { size: fit(c, `${w.festivalName} ${w.year}`, W - 2 * M, 72, 900), weight: 900, color: ink, at: 200, local });
    /* Macheta ta cu toate drumurile, pe toată lățimea. */
    const mw = W - 2 * M, mh = mw * f.assets.map.height / f.assets.map.width, ty = 340, k = expoOut(clamp((local - 300) / 700));
    if (k > 0) {
      const box = [M, ty, mw, mh];
      c.save(); c.globalAlpha = k; c.translate(0, (1 - k) * 80);
      rounded(c, M, ty, mw, mh, 28); c.save(); c.clip();
      const p = view(f, W, fitScale(f, W, box), 50, 50, box);
      p.draw(c); c.fillStyle = "rgba(6,6,9,.25)"; c.fillRect(M, ty, mw, mh);
      for (const seg of f.pen.legs) line(c, p, seg.leg.points, { color: night(f, seg.d), width: 4.5, glow: false, core: false });
      c.restore();
      rounded(c, M, ty, mw, mh, 28); c.lineWidth = 6; c.strokeStyle = ink; c.stroke();
      c.restore();
    }
    /* Sub machetă: topul locurilor în stânga, cifrele în dreapta. */
    const top = ty + mh + 90, cw = (W - 2 * M) / 2, x2 = M + cw + 20, w1 = cw - 20;
    rise(c, L("TOP LOCURI"), M, top, { size: 30, weight: 900, color: ink, at: 450, local });
    let y = top + 70;
    f.top.forEach((row, i) => {
      const lines = split(c, row.name, w1 - 44, 34, 800).slice(0, 2);
      rise(c, String(i + 1), M, y, { size: 34, weight: 900, color: ink, at: 550 + i * 90, local });
      lines.forEach((item, j) => rise(c, item, M + 44, y + j * 40, { size: 34, weight: 800, color: ink, at: 550 + i * 90, local }));
      y += lines.length * 40 + 30;
    });
    /* Cifrele, două câte două. */
    const cells = [[num(st.km, 1), L("km pe jos")], [num(st.photos), st.photos === 1 ? L("poză") : L("poze")],
      [num(st.spots), st.spots === 1 ? L("loc") : L("locuri")],
      w.squad ? [`${w.squad.together}%`, L("împreună")] : [num(st.hours), st.hours === 1 ? L("oră") : L("ore")]];
    cells.forEach(([value, label], i) => {
      const y0 = top + 60 + i * 132;
      rise(c, value, x2, y0, { size: fit(c, value, w1, 84, 900), weight: 900, color: ink, at: 800 + i * 90, local });
      rise(c, label, x2, y0 + 40, { size: 30, weight: 700, color: ink, at: 860 + i * 90, local });
    });
    const ty2 = Math.max(y, top + 60 + 3 * 132 + 40) + 70;
    rise(c, L("TITLUL MEU"), M, ty2, { size: 30, weight: 900, color: ink, at: 1150, local });
    rise(c, `${w.title.emoji} ${L(w.title.name)}`, M, ty2 + 96, { size: fit(c, `${w.title.emoji} ${L(w.title.name)}`, W - 2 * M, 84, 900), weight: 900, color: ink, at: 1200, local });
    rise(c, "#VibeSyncWrapped", M, H - 150, { size: 44, weight: 900, color: ink, at: 1350, local });
    rise(c, L("Drumul meu pe macheta festivalului"), M, H - 96, { size: 30, weight: 700, color: ink, at: 1400, local, alpha: .7 });
  }

  const DRAW = { intro: drawIntro, days: drawDays, road: drawRoad, km: drawKm, top: drawTop, first: drawFirst, photos: drawPhotos,
    squad: drawSquad, together: drawTogether, title: drawTitle, summary: drawSummary };
  function scene(c, f, item, local, W) {
    c.save();
    DRAW[item.id](c, f, clamp(local, 0, item.dur), W, item.dur);
    c.restore();
  }
  /* Valul dintre carduri: un cerc care crește de jos, cu o margine în culoarea festivalului. */
  function wipe(c, W, k) {
    c.beginPath(); c.arc(W / 2, H + 80, expoInOut(k) * Math.hypot(W, H) * 1.08, 0, Math.PI * 2);
  }
  /* Cum intră fiecare card: cercul de jos, steaua care se rotește sau cardul nou care urcă peste cel vechi (teancul). */
  const ENTER = { days: "push", road: "circle", km: "push", first: "star", top: "push", photos: "circle", squad: "circle",
    together: "star", title: "push", summary: "star" };

  /* Un cadru din film, la momentul t (ms), pe un canvas cu lățimea virtuală W (înălțimea e mereu 1920). */
  /* Macheta la exact înălțimea cadrului pe ecran (cover = toată înălțimea), făcută o dată pe mărime: desenarea ei la
     fiecare cadru devine o copiere 1:1, fără redimensionare. Se refac doar dacă se schimbă mărimea ferestrei. */
  function mapFor(f, scale) {
    const full = f.assets.mapFull || f.assets.map, target = Math.min(full.height, Math.round(H * scale));
    if (!f.assets.mapFull) f.assets.mapFull = full;
    if (f.assets.mapHeight === target || typeof document === "undefined") return;
    const out = document.createElement("canvas");
    out.height = target; out.width = Math.round(full.width * target / full.height);
    const g = out.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(full, 0, 0, out.width, out.height);
    f.assets.map = out; f.assets.mapHeight = target;
  }
  /* ---------- pe site: filmul orizontal ----------
     Cardurile cu macheta (drumul tău, gașca) ocupă tot cadrul, cu toată macheta la vedere. Celelalte carduri stau într-o
     coloană verticală în dreapta (PW lățime, ca pe telefon), iar în stânga e macheta mare, cu drumurile tale colorate după
     ce s-au desenat. Macheta din stânga se face o singură dată (overview), apoi doar se copiază. Între carduri: o trecere lină. */
  const PW = 1080, FULL = new Set(["road", "squad"]);
  function overview(f, Wl, scale, routes) {
    const key = `${Wl}|${scale}|${routes}`;
    if (f.ov?.key === key) return f.ov.canvas;
    const lw = Wl - PW, canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(lw * scale)); canvas.height = Math.round(H * scale);
    const c = canvas.getContext("2d"), before = VW;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    VW = lw;
    fill(c, lw, INK);
    const I = f.assets.map, mw = lw - 2 * M, mh = Math.min(mw * I.height / I.width, H - 360), ww = mh * I.width / I.height;
    const box = [M + (mw - ww) / 2, (H - mh) / 2 + 50, ww, mh];
    c.save(); rounded(c, box[0], box[1], box[2], box[3], 36); c.clip();
    const p = view(f, lw, fitScale(f, lw, box), 50, 50, box);
    p.draw(c);
    c.fillStyle = "rgba(6,6,9,.2)"; c.fillRect(box[0], box[1], box[2], box[3]);
    if (routes) {
      for (const seg of f.pen.legs) line(c, p, seg.leg.points, { color: night(f, seg.d), width: 8, glow: true, core: false });
      for (const item of f.pen.arrivals) { const [x, y] = p(...spot(f.w, f.w.days[item.d].stops[item.i].spot)); pin(c, x, y, 8, night(f, item.d)); }
    }
    c.restore();
    rounded(c, box[0], box[1], box[2], box[3], 36); c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,.14)"; c.stroke();
    text(c, routes ? L("DRUMUL TĂU PE MACHETĂ") : String(f.w.festivalName).toUpperCase(), box[0], box[1] - 44, { size: 40, weight: 900, color: f.accent });
    VW = before;
    f.ov = { key, canvas };
    return canvas;
  }
  function renderLand(c, f, t, Wl, scale) {
    t = clamp(t, 0, f.total);
    mapFor(f, scale);
    const road = f.scenes.find(item => item.id === "road"), routes = road ? t >= road.start + road.dur : true;
    const item = sceneAt(f, t), index = f.scenes.indexOf(item), local = t - item.start;
    const draw = (sc, at) => {
      if (FULL.has(sc.id)) { VW = Wl; c.setTransform(scale, 0, 0, scale, 0, 0); scene(c, f, sc, at, Wl); return; }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(overview(f, Wl, scale, routes), 0, 0);
      VW = PW;
      c.setTransform(scale, 0, 0, scale, (Wl - PW) * scale, 0);
      c.save(); c.beginPath(); c.rect(0, 0, PW, H); c.clip(); scene(c, f, sc, at, PW); c.restore();
    };
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    if (index > 0 && local < WIPE) {
      const prev = f.scenes[index - 1];
      draw(prev, prev.dur);
      c.save(); c.globalAlpha = expoInOut(local / WIPE); draw(item, local); c.restore();
    } else draw(item, local);
    c.setTransform(scale, 0, 0, scale, 0, 0); c.globalAlpha = 1;
    grain(c, Wl, t);
  }

  function render(c, f, t, W, scale) {
    t = clamp(t, 0, f.total);
    VW = W;
    mapFor(f, scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    fill(c, W, INK);
    const item = sceneAt(f, t), index = f.scenes.indexOf(item), local = t - item.start;
    if (index > 0 && local < WIPE) {
      const prev = f.scenes[index - 1], k = local / WIPE, e = expoInOut(k), kind = ENTER[item.id] || "circle";
      if (kind === "push") {
        c.save(); const s = 1 - .1 * e; c.translate(W / 2, H * .4); c.scale(s, s); c.translate(-W / 2, -H * .4);
        scene(c, f, prev, prev.dur, W); c.restore();
        c.fillStyle = `rgba(0,0,0,${.55 * e})`; c.fillRect(0, 0, W, H);
        c.save(); c.translate(0, (1 - e) * H); rounded(c, 0, 0, W, H, 64 * (1 - e)); c.clip(); scene(c, f, item, local, W); c.restore();
      } else {
        scene(c, f, prev, prev.dur, W);
        const shape = () => kind === "star" ? star(c, W / 2, H / 2, e * Math.hypot(W, H) * .8, k * 1.3) : wipe(c, W, k);
        c.save(); shape(); c.clip(); scene(c, f, item, local, W); c.restore();
        c.save(); shape(); c.lineWidth = 24; c.strokeStyle = f.accent; c.globalAlpha = 1 - k * .6; c.stroke(); c.restore();
      }
    } else scene(c, f, item, local, W);
    grain(c, W, t);
  }

  /* ---------- imaginile ---------- */
  const loadImage = src => new Promise(resolve => {
    if (!src) return resolve(null);
    const image = new Image();
    /* Pozele din Firebase Storage se pot desena doar cu CORS; fără el, poza lipsește din film, dar filmul merge. */
    if (!src.startsWith("data:")) image.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 9000);
    image.onload = () => { clearTimeout(timer); resolve(image); };
    image.onerror = () => { clearTimeout(timer); resolve(null); };
    image.src = src;
  });
  /* O imagine mare (macheta BP are 4096 × 2316, pozele de pe telefon câțiva megapixeli) se micșorează o singură dată, la
     încărcare, la cât se vede pe ecran. Altfel fiecare cadru (60 pe secundă) o micșora din nou, la calitate maximă, și
     cardurile cu macheta (drumul tău, gașca) se blocau. Devine ImageBitmap, ca să stea gata desenată în placa video. */
  async function shrink(image, maxW, maxH) {
    if (!image || typeof document === "undefined") return image;
    const k = Math.min(1, maxW / image.width, maxH / image.height);
    let out = image;
    if (k < 1) {
      out = document.createElement("canvas");
      out.width = Math.round(image.width * k); out.height = Math.round(image.height * k);
      const g = out.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(image, 0, 0, out.width, out.height);
    }
    if (typeof createImageBitmap === "function") { try { return await createImageBitmap(out); } catch {} }
    return out;
  }
  async function load(w, url) {
    const fonts = document.fonts?.load ? Promise.all([document.fonts.load(font(900, 100)), document.fonts.load(font(800, 100))]).catch(() => null) : null;
    /* Macheta: cât tot ecranul (cover) ocupă toată înălțimea cadrului, deci 1600 px pe înălțime ajung și pentru clip. */
    let map = await shrink(await loadImage(url), 4096, 1600);
    if (!map) {
      map = document.createElement("canvas");
      map.width = 1920; map.height = 1086;
      const c = map.getContext("2d");
      c.fillStyle = "#14141c"; c.fillRect(0, 0, map.width, map.height);
      c.strokeStyle = "rgba(255,255,255,.07)";
      for (let x = 0; x < map.width; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, map.height); c.stroke(); }
      for (let y = 0; y < map.height; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(map.width, y); c.stroke(); }
    }
    const urls = new Set();
    w.days.forEach(day => day.stops.forEach(stop => stop.posts.forEach(post => { if (post.photo) urls.add(post.photo); })));
    topOf(w).forEach(row => { if (row.photo) urls.add(row.photo); });
    const photos = new Map(await Promise.all([...urls].slice(0, 80).map(async src => [src, await shrink(await loadImage(src), 900, 900)])));
    await fonts;
    return { map, photos };
  }

  /* ---------- clipul vertical ---------- */
  const TYPES = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  const canRecord = () => typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined"
    && typeof HTMLCanvasElement.prototype.captureStream === "function";
  async function record(f, holder, progress, cancelled) {
    const canvas = document.createElement("canvas");
    canvas.width = 720; canvas.height = 1280; canvas.className = "wr-rec-canvas";
    /* Sub bare și sub panoul cu procentul: se vede clipul întreg, exact cum iese. */
    holder.querySelector(".wr-canvas").after(canvas);
    const c = canvas.getContext("2d"), scale = 720 / 1080;
    render(c, f, 0, 1080, scale);
    const stream = canvas.captureStream(30);
    const type = TYPES.find(item => MediaRecorder.isTypeSupported?.(item)) || "";
    const recorder = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6e6 } : { videoBitsPerSecond: 6e6 });
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
    const stopped = new Promise(resolve => { recorder.onstop = resolve; });
    recorder.start(500);
    const total = f.total + 700;
    /* Clipul se face în timp real: dacă ieși din aplicație, telefonul nu mai desenează și filmul ar avea salturi.
       Atunci înregistrarea se oprește și îți spunem s-o reiei. */
    let left = false, watch = 0;
    const away = () => { if (document.hidden) left = true; };
    document.addEventListener("visibilitychange", away);
    await new Promise(resolve => {
      const start = performance.now();
      const tick = () => {
        if (cancelled() || left) return resolve();
        const t = Math.min(total, performance.now() - start);
        render(c, f, t, 1080, scale);
        progress(t / total);
        if (t >= total) resolve(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      /* rAF nu mai vine cât pagina e ascunsă: verificăm și cu un ceas obișnuit. */
      watch = setInterval(() => { if (left || cancelled()) resolve(); }, 250);
    });
    clearInterval(watch);
    document.removeEventListener("visibilitychange", away);
    if (!left) progress(1);
    /* Unele telefoane nu anunță niciodată sfârșitul înregistrării: după 4 s mergem mai departe cu ce s-a strâns. */
    try { recorder.requestData?.(); recorder.stop(); } catch {}
    await Promise.race([stopped, new Promise(resolve => setTimeout(resolve, 4000))]);
    stream.getTracks().forEach(track => track.stop());
    canvas.remove();
    if (left) return "left";
    if (cancelled() || !chunks.length) return null;
    return new Blob(chunks, { type: (recorder.mimeType || type || "video/webm").split(";")[0] });
  }
  async function poster(f) {
    const canvas = document.createElement("canvas");
    canvas.width = 1080; canvas.height = 1920;
    render(canvas.getContext("2d"), f, f.total, 1080, 1);
    return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  }

  /* ---------- playerul pe tot ecranul ---------- */
  let open = null;
  const SUMMARY = {
    intro: f => `${f.w.festivalName} ${f.w.year}.`,
    days: f => `${plural(f.w.stats.days, L("zi"), L("zile"))}, ${plural(f.w.stats.hours, L("oră"), L("ore"))} ${L("de festival")}.`,
    road: f => `${L("Drumul tău")}: ${num(f.w.stats.km, 1)} km, ${plural(f.w.stats.photos, L("poză"), L("poze"))}.`,
    km: f => `${num(f.w.stats.km, 1)} ${L("kilometri pe jos")}.`,
    top: f => `${L("Unde ai stat cel mai mult")}: ${f.top.map(row => row.name).join(", ")}.`,
    first: f => `${L("Locul tău")}: ${L(f.w.stats.topSpot?.name || "")}, ${span(f.w.stats.topSpot?.ms || 0)}.`,
    photos: f => plural(f.photos.length, L("poză"), L("poze")) + ".",
    squad: f => `${L("GAȘCA TA")}: ${dateText(f.squad.date)}.`,
    together: f => `${f.w.squad?.together || 0}% ${L("din festival, împreună")}.`,
    title: f => `${f.w.title.emoji} ${L(f.w.title.name)}. ${L(f.w.title.text)}`,
    summary: f => `#VibeSyncWrapped · ${f.w.festivalName} ${f.w.year}`,
  };
  function toast(message) {
    const element = document.createElement("div");
    element.className = "wr-toast"; element.setAttribute("role", "status"); element.textContent = L(message);
    (open?.frame || document.body).append(element);
    setTimeout(() => element.remove(), 2800);
  }
  function endPanel() {
    if (!open) return;
    const { blob } = open, video = blob && blob.type.startsWith("video");
    const recap = open.onRecap ? `<button type="button" class="wr-btn is-ghost" data-wr="recap">${svg("sparkle", 17)}Recapul pozelor</button>` : "";
    open.end.innerHTML = blob ? `
        <p class="wr-end-note">${video ? "Clipul e gata." : "Clipul nu se poate face în acest browser. Ai imaginea finală."}</p>
        <button type="button" class="wr-btn" data-wr="share">${svg("share", 18)}${video ? "Distribuie clipul" : "Distribuie imaginea"}</button>
        <div class="wr-row"><button type="button" class="wr-btn is-ghost" data-wr="save">${svg("down", 17)}Salvează</button>
          <button type="button" class="wr-btn is-ghost" data-wr="replay">${svg("reset", 17)}Din nou</button></div>`
      : `<button type="button" class="wr-btn" data-wr="make">${svg("play", 18)}Fă clipul de distribuit</button>
        <div class="wr-row"><button type="button" class="wr-btn is-ghost" data-wr="replay">${svg("reset", 17)}Din nou</button>${recap}</div>`;
    open.end.hidden = false;
    open.element.classList.add("is-ended");
  }
  function rewind(state) {
    state.ended = false; state.end.hidden = true;
    state.element.classList.remove("is-ended");
  }
  function show(w, { image, onClose, onRecap } = {}) {
    close();
    const element = document.createElement("div");
    element.className = "wr";
    element.style.setProperty("--wr-accent", ACCENT[w.festival] || ACCENT.nibiru);
    element.setAttribute("role", "dialog");
    element.setAttribute("aria-modal", "true");
    element.setAttribute("aria-label", "Wrapped-ul tău de festival");
    element.innerHTML = `<div class="wr-frame">
        <canvas class="wr-canvas" aria-hidden="true"></canvas>
        <div class="wr-bars" aria-hidden="true"></div>
        <button type="button" class="wr-close" data-wr="close" aria-label="Închide Wrapped-ul">${svg("close", 20)}</button>
        <p class="wr-loading" role="status"><i aria-hidden="true"></i>Se pregătește macheta…</p>
        <p class="wr-sr" aria-live="polite"></p>
        <div class="wr-end" hidden></div>
        <div class="wr-rec" hidden><p><b>Se face clipul</b> <span>0%</span></p><span class="wr-rec-bar"><i></i></span>
          <button type="button" class="wr-btn is-ghost is-small" data-wr="cancel">Oprește</button></div>
      </div>`;
    document.body.append(element);
    const state = { element, frame: element.querySelector(".wr-frame"), canvas: element.querySelector(".wr-canvas"),
      end: element.querySelector(".wr-end"), rec: element.querySelector(".wr-rec"), bars: element.querySelector(".wr-bars"),
      w, onClose, onRecap, t: 0, last: 0, paused: false, ended: false, raf: 0, blob: null, recording: false, scene: "" };
    open = state;
    document.documentElement.classList.add("wr-open");
    const keys = event => {
      if (open !== state || state.recording) return;
      if (event.key === "Escape") close();
      else if (event.key === "ArrowRight") jump(1);
      else if (event.key === "ArrowLeft") jump(-1);
      else if (event.key === " " && !event.target.closest?.("button")) { event.preventDefault(); state.paused = !state.paused; }
    };
    state.keys = keys;
    document.addEventListener("keydown", keys);
    element.addEventListener("click", event => action(event.target.closest("[data-wr]")?.dataset.wr));
    let downAt = 0, downX = 0;
    state.canvas.addEventListener("pointerdown", event => { downAt = performance.now(); downX = event.clientX; state.held = true; });
    state.canvas.addEventListener("pointerup", event => {
      state.held = false;
      if (!downAt || state.recording) return;
      const held = performance.now() - downAt;
      downAt = 0;
      if (held > 350) return;     /* ținut apăsat = doar pauză */
      const box = state.canvas.getBoundingClientRect();
      jump(downX - box.left < box.width / 3 ? -1 : 1);
    });
    state.canvas.addEventListener("pointercancel", () => { state.held = false; downAt = 0; });
    element.querySelector(".wr-close").focus({ preventScroll: true });
    load(w, image).then(assets => {
      if (open !== state) return;
      state.film = film(w, assets);
      state.bars.innerHTML = state.film.scenes.map(() => "<span><i></i></span>").join("");
      element.querySelector(".wr-loading").remove();
      state.raf = requestAnimationFrame(frame);
    });
  }
  function jump(step) {
    const state = open;
    if (!state?.film) return;
    const f = state.film, scene = sceneAt(f, state.t), index = f.scenes.indexOf(scene);
    if (step > 0) {
      if (state.ended) return;
      state.t = index + 1 < f.scenes.length ? f.scenes[index + 1].start : f.total;
    } else {
      const back = state.t - scene.start > 900 || index === 0 ? scene : f.scenes[index - 1];
      state.t = back.start;
      if (state.ended) rewind(state);
    }
    state.paused = false;
  }
  function frame(now) {
    const state = open;
    if (!state?.film) return;
    const dt = state.last ? Math.min(80, now - state.last) : 0;
    state.last = now;
    if (!state.recording) {
      if (!state.paused && !state.held) state.t = Math.min(state.film.total, state.t + dt);
      const box = state.frame.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const land = !document.documentElement.classList.contains("is-phone") && box.width > box.height * 1.2;
      const W = land ? Math.round(H * box.width / Math.max(1, box.height)) : Math.round(clamp(H * box.width / Math.max(1, box.height), 860, 1080));
      const scale = Math.min(box.height * dpr, H) / H, cw = Math.round(W * scale), ch = Math.round(H * scale);
      if (state.canvas.width !== cw || state.canvas.height !== ch) { state.canvas.width = cw; state.canvas.height = ch; }
      if (land) renderLand(state.canvas.getContext("2d"), state.film, state.t, W, scale);
      else render(state.canvas.getContext("2d"), state.film, state.t, W, scale);
      const f = state.film, scene = sceneAt(f, state.t);
      [...state.bars.querySelectorAll("i")].forEach((bar, i) => {
        const item = f.scenes[i];
        bar.style.width = `${clamp((state.t - item.start) / item.dur) * 100}%`;
      });
      if (scene.id !== state.scene) {
        state.scene = scene.id;
        state.element.querySelector(".wr-sr").textContent = L(SUMMARY[scene.id]?.(f) || "");
      }
      if (state.t >= f.total && !state.ended) { state.ended = true; endPanel(); }
    }
    state.raf = requestAnimationFrame(frame);
  }
  async function action(what) {
    const state = open;
    if (!what || !state) return;
    if (what === "close") return close();
    if (what === "cancel") { state.cancel = true; return; }
    if (what === "replay") { state.t = 0; rewind(state); state.paused = false; return; }
    if (what === "recap") { const next = state.onRecap; close(); return next?.(); }
    if (what === "make") return make(state);
    if (what === "save") return save(state);
    if (what === "share") return share(state);
  }
  async function make(state) {
    if (state.recording || !state.film) return;
    if (!canRecord()) {
      state.blob = await poster(state.film).catch(() => null);
      if (!state.blob) toast("Imaginea nu s-a putut face pe acest dispozitiv.");
      return endPanel();
    }
    state.recording = true; state.cancel = false;
    state.end.hidden = true; state.rec.hidden = false; state.canvas.hidden = true;
    const label = state.rec.querySelector("p span"), bar = state.rec.querySelector(".wr-rec-bar i");
    let blob = null;
    try {
      blob = await record(state.film, state.frame, k => { label.textContent = `${Math.round(k * 100)}%`; bar.style.width = `${k * 100}%`; },
        () => open !== state || state.cancel);
    } catch { blob = null; }
    if (open !== state) return;
    state.recording = false; state.rec.hidden = true; state.canvas.hidden = false;
    if (blob === "left") { toast("Clipul s-a oprit pentru că ai ieșit din aplicație. Apasă din nou ca să-l faci."); return endPanel(); }
    if (!blob && !state.cancel) { state.blob = await poster(state.film).catch(() => null); toast("Clipul nu s-a putut face. Ai imaginea finală."); }
    else if (blob) state.blob = blob;
    endPanel();
  }
  const fileName = (state, blob) => `vibesync-wrapped-${state.w.festival}-${state.w.year}.${blob.type.includes("mp4") ? "mp4" : blob.type.includes("png") ? "png" : "webm"}`;
  function save(state) {
    if (!state.blob) return;
    const url = URL.createObjectURL(state.blob);
    const link = Object.assign(document.createElement("a"), { href: url, download: fileName(state, state.blob) });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    toast(state.blob.type.startsWith("video") ? "Clipul a fost salvat." : "Imaginea a fost salvată.");
  }
  async function share(state) {
    if (!state.blob) return;
    const w = state.w, file = new File([state.blob], fileName(state, state.blob), { type: state.blob.type });
    const message = english()
      ? `${w.title.emoji} ${L(w.title.name)} at ${w.festivalName} ${w.year}: ${num(w.stats.km, 1)} km on foot, ${w.stats.photos} photos. #VibeSyncWrapped`
      : `${w.title.emoji} ${w.title.name} la ${w.festivalName} ${w.year}: ${num(w.stats.km, 1)} km pe jos, ${plural(w.stats.photos, "poză", "poze")}. #VibeSyncWrapped`;
    try {
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], title: L("Wrapped-ul meu VibeSync"), text: message });
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
    save(state);
  }
  function close() {
    if (!open) return;
    const state = open;
    open = null;
    cancelAnimationFrame(state.raf);
    document.removeEventListener("keydown", state.keys);
    document.documentElement.classList.remove("wr-open");
    state.element.classList.add("is-leaving");
    setTimeout(() => state.element.remove(), 220);
    state.onClose?.();
  }

  /* ---------- de unde vin datele: festivalul ales, pozele, jurnalul de pe telefon și gașca ---------- */
  function gather({ festival, posts = [], user = null }) {
    if (typeof vsWrapped === "undefined" || typeof festivalSpots === "undefined") return null;
    const set = festivalSpots.festivals?.[festival] || { spots: festivalSpots.spots, image: festivalSpots.image };
    const names = Object.fromEntries(Object.entries(set.spots).map(([id, place]) => [id, place.name || id]));
    const squad = window.vsSquad?.current?.();
    const friends = (squad?.members || []).filter(member => !member.me).map(member => ({ uid: member.uid, name: member.name, trail: member.trail || [] }));
    /* Doar zilele biletului cumpărat (backend/bilete/permis.js → vsPass.covers), și pentru pozele și locurile mai vechi. */
    const inTicket = at => !user || !window.vsPass?.covers || window.vsPass.covers(festival, vsWrapped.dayOf(at)) !== false;
    const all = window.vsWrappedLog?.read?.() || { here: [], events: [] };
    const log = { here: all.here.filter(item => inTicket(item.t)), events: all.events.filter(item => inTicket(item.t)) };
    posts = posts.filter(post => post.authorId !== user?.uid || inTicket(Date.parse(post.createdAt)));
    let wrapped = vsWrapped.build({ festival, uid: user?.uid || "", name: user?.name || "", posts, log, friends, places: set.spots, names });
    if(!wrapped.empty && window.vsRouteTracker) wrapped.stats.motion=vsRouteTracker.read(festival,user?.uid||"guest",wrapped.days.map(d=>d.date));
    if (wrapped.empty) wrapped = vsWrapped.demo({ festival, uid: user?.uid || "demo-me", name: user?.name || "", places: set.spots, names });
    return { wrapped, image: set.image };
  }
  function start(options = {}) {
    const data = gather(options);
    if (data) show(data.wrapped, { image: data.image, onClose: options.onClose, onRecap: options.onRecap });
    return data?.wrapped || null;
  }
  /* Cardul de intrare, cu macheta festivalului în spate. attr = atributul butonului (data-act="…" sau data-pg="…"). */
  function card({ festival, attr, ready = false, cls = "" }) {
    const fest = vsPeriods.get(festival), set = typeof festivalSpots !== "undefined" ? festivalSpots.festivals?.[fest.id] : null;
    const map = set ? new URL(set.image, location.href).href.replace(/'/g, "%27") : "";
    return `<button type="button" class="wr-card${fest.id === "beach_please" ? " is-bp" : ""}${cls ? " " + cls : ""}" ${attr} style="--wr-map:url('${map}')">
      <span><span class="wr-kicker">Wrapped · ${fest.name}</span>
        <b>${ready ? `Wrapped-ul tău de la ${fest.name} e gata` : "Drumul tău pe machetă"}</b>
        <small>Festivalul tău, card cu card: serile, drumul pe machetă, locurile tale de top, pozele și gașca. Se înregistrează doar în zilele biletului tău.</small></span>
      <span class="wr-go" aria-hidden="true">${svg("play", 22)}</span></button>`;
  }

  return { start, show, close, render, film, gather, card, isOpen: () => Boolean(open) };
})();
