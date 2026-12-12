"use strict";

/* Calculele Trusei de festival, fără pagină și fără rețea: le folosesc telefonul (trusa-telefon.js), Harta vie (harta-vie.js),
   aplicația Android (prin aceeași pagină) și testele (backend/teste/trusa.test.cjs).
   Ce e estimare rămâne estimare: fiecare funcție spune în comentariu pe ce se bazează. */
const vsKit = (() => {
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const RAD = Math.PI / 180;
  const mean = list => list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0;

  /* ---------- distanță, direcție, busolă ---------- */
  function distance(a, b) {
    const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(clamp(h, 0, 1)));
  }
  function bearing(a, b) {
    const y = Math.sin((b.lon - a.lon) * RAD) * Math.cos(b.lat * RAD);
    const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lon - a.lon) * RAD);
    return (Math.atan2(y, x) / RAD + 360) % 360;
  }
  const turn = (from, to) => ((to - from + 540) % 360) - 180;
  /* Locul salvat = media măsurătorilor, cu greutate mai mare pentru cele precise. */
  function averageFix(list) {
    const good = list.filter(p => [p.lat, p.lon, p.accuracy].every(Number.isFinite) && p.accuracy > 0);
    if (!good.length) return null;
    const weights = good.map(p => 1 / p.accuracy ** 2), total = weights.reduce((a, b) => a + b, 0);
    return { lat: good.reduce((s, p, i) => s + p.lat * weights[i], 0) / total, lon: good.reduce((s, p, i) => s + p.lon * weights[i], 0) / total,
      accuracy: Math.min(...good.map(p => p.accuracy)), samples: good.length };
  }
  const metersText = value => value >= 1000 ? (value / 1000).toFixed(1).replace(".", ",") + " km" : Math.round(value) + " m";
  /* Diferența de înălțime din presiune (hPa), formula barometrică: ~8,3 m pe hPa la nivelul mării. */
  const heightBetween = (pressureBase, pressureNow) => 44330 * (1 - (pressureNow / pressureBase) ** 0.190295);

  /* Distanța din puterea semnalului Bluetooth (model log-distance): ±50% în mulțime, bună pentru „cald / rece”. */
  const rssiDistance = (rssi, atOneMeter = -62, loss = 2.4) => clamp(10 ** ((atOneMeter - rssi) / (10 * loss)), .3, 80);
  function smoother(noise = 6, drift = .6) {
    let value = null, variance = 0;
    return sample => {
      if (value === null) { value = sample; variance = noise ** 2; return value; }
      variance += drift ** 2;
      const gain = variance / (variance + noise ** 2);
      value += gain * (sample - value); variance *= 1 - gain;
      return value;
    };
  }
  /* Locul cuiva din pozițiile și distanțele telefoanelor din jur (cel puțin 3, cu GPS): cele mai mici pătrate, ponderate. */
  function trilaterate(peers) {
    const list = peers.filter(p => [p.lat, p.lon, p.distance].every(Number.isFinite) && p.distance > 0);
    if (!list.length) return null;
    const origin = { lat: mean(list.map(p => p.lat)), lon: mean(list.map(p => p.lon)) };
    const kx = 111320 * Math.cos(origin.lat * RAD), ky = 110540;
    const points = list.map(p => ({ x: (p.lon - origin.lon) * kx, y: (p.lat - origin.lat) * ky, d: p.distance, w: 1 / (p.distance * .5 + (p.accuracy || 8)) ** 2 }));
    const near = [...points].sort((a, b) => a.d - b.d)[0];
    const geo = (x, y, accuracy) => ({ lat: origin.lat + y / ky, lon: origin.lon + x / kx, accuracy, peers: list.length });
    if (points.length < 3) return geo(near.x, near.y, near.d + 10);
    let x = near.x + .5, y = near.y + .5;
    for (let step = 0; step < 60; step++) {
      let a = 1e-9, b = 0, c = 1e-9, gx = 0, gy = 0;
      for (const p of points) {
        const dx = x - p.x, dy = y - p.y, r = Math.max(.1, Math.hypot(dx, dy)), e = r - p.d, ux = dx / r, uy = dy / r;
        a += p.w * ux * ux; b += p.w * ux * uy; c += p.w * uy * uy; gx += p.w * ux * e; gy += p.w * uy * e;
      }
      const det = a * c - b * b;
      if (Math.abs(det) < 1e-12) break;
      const sx = (c * gx - b * gy) / det, sy = (a * gy - b * gx) / det;
      x -= clamp(sx, -20, 20); y -= clamp(sy, -20, 20);
      if (Math.hypot(sx, sy) < .01) break;
    }
    const residual = Math.sqrt(mean(points.map(p => (Math.hypot(x - p.x, y - p.y) - p.d) ** 2)));
    return geo(x, y, Math.max(3, residual * 1.5));
  }

  /* ---------- filtrul Kalman extins: poziția din pași, distanțe radio și GPS ----------
     Starea e [est, nord] în metri față de un punct de pornire, cu incertitudinea ei (2×2).
       step(lungime, direcție)   un pas (Pedestrian Dead Reckoning), între două măsurători
       range(ancoră, d, σ)       distanța măsurată până la un telefon sau o boxă (corecție neliniară)
       fix(punct, σ)             un GPS sau rezultatul trilaterației
     O distanță mult în afara așteptării (reflexie în mulțime) e ignorată: poarta e de 3 sigma. */
  function tracker(origin) {
    const kx = 111320 * Math.cos(origin.lat * RAD), ky = 110540;
    let x = 0, y = 0, a = 400, b = 0, c = 400, rejected = 0;
    const local = p => ({ x: (p.lon - origin.lon) * kx, y: (p.lat - origin.lat) * ky });
    function correct(hx, hy, error, sigma, gate = 3) {
      const px = a * hx + b * hy, py = b * hx + c * hy, s = hx * px + hy * py + sigma ** 2;
      if (error ** 2 > gate ** 2 * s) { rejected++; return false; }
      const gx = px / s, gy = py / s;
      x += gx * error; y += gy * error;
      a -= gx * px; b -= gx * py; c -= gy * py;
      return true;
    }
    return {
      step(length, heading, sigma = .25) { x += Math.sin(heading * RAD) * length; y += Math.cos(heading * RAD) * length; a += sigma ** 2; c += sigma ** 2; },
      wait(seconds) { a += .05 * seconds; c += .05 * seconds; },
      range(anchor, distance, sigma = 3) { const p = local(anchor), dx = x - p.x, dy = y - p.y, r = Math.max(.2, Math.hypot(dx, dy)); return correct(dx / r, dy / r, distance - r, sigma); },
      fix(point, sigma = 8) { const p = local(point); correct(1, 0, p.x - x, sigma, 6); return correct(0, 1, p.y - y, sigma, 6); },
      get place() { return { lat: origin.lat + y / ky, lon: origin.lon + x / kx, accuracy: Math.sqrt(Math.max(a, c)), rejected }; },
    };
  }
  /* Pașii din accelerometru: un vârf peste medie, cel mult 3 pe secundă; lungimea după cât de tare e pasul (Weinberg). */
  function stepDetector() {
    let average = 9.81, high = 0, low = 99, armed = false, last = 0;
    return (a, at) => {
      average += .02 * (a - average); high = Math.max(high, a); low = Math.min(low, a);
      if (a > average + 1.1) armed = true;
      if (!armed || a > average || at - last < 330) return 0;
      const length = clamp(.42 * Math.max(.1, high - low) ** .25, .35, .95);
      armed = false; last = at; high = 0; low = 99;
      return length;
    };
  }
  /* Un rând de măsurători către aceleași telefoane: trilaterația dă punctul de plecare, filtrul îl strânge cu fiecare rând. */
  function locate(rounds) {
    const all = rounds.flat(), start = trilaterate(all);
    if (!start) return null;
    const near = new Set(all.map(p => p.lat + ":" + p.lon)).size;
    if (near < 3) return { ...start, peers: near };
    const filter = tracker(start);
    filter.fix(start, Math.max(4, start.accuracy));
    for (const round of rounds) for (const p of round) filter.range(p, p.distance, p.distance * .35 + (p.accuracy || 8) * .4);
    const place = filter.place;
    return { lat: place.lat, lon: place.lon, accuracy: Math.max(1.5, place.accuracy), peers: near };
  }

  /* ---------- cădere: plutire scurtă, apoi izbitură, apoi nemișcare ---------- */
  function fallDetector({ still = 8000 } = {}) {
    let freeSince = 0, freeEnd = 0, impact = 0, moving = 0;
    return (a, at) => {   /* a = accelerația totală, cu gravitația (m/s²) */
      if (impact) {
        if (at - impact > 1500 && Math.abs(a - 9.81) > 3.5) moving++;
        if (moving > 6) { impact = 0; moving = 0; }
        else if (at - impact > still) { impact = 0; moving = 0; return true; }
        return false;
      }
      if (a < 3.5) { freeSince ||= at; if (at - freeSince >= 220) freeEnd = at; }
      else {
        freeSince = 0;
        if (a > 24 && freeEnd && at - freeEnd < 1000) { impact = at; freeEnd = 0; moving = 0; }
      }
      return false;
    };
  }

  /* ---------- energia dansului, din accelerometru ---------- */
  function hypeMeter({ window: span = 2000, cooldown = 45000 } = {}) {
    let samples = [], history = [], lastPeak = -Infinity, lastSecond = 0;
    return (a, at) => {   /* a = accelerația fără gravitație (m/s²) */
      samples.push([at, a]);
      while (samples.length && at - samples[0][0] > span) samples.shift();
      const energy = Math.round(clamp(Math.sqrt(mean(samples.map(([, v]) => v * v))) / 11 * 100, 0, 100));
      let peak = false;
      if (at - lastSecond >= 1000) {
        lastSecond = at;
        const base = mean(history), spread = Math.sqrt(mean(history.map(v => (v - base) ** 2)));
        if (history.length >= 8 && energy >= 55 && energy > base + Math.max(12, 1.6 * spread) && at - lastPeak > cooldown) { peak = true; lastPeak = at; }
        history.push(energy);
        if (history.length > 90) history.shift();
      }
      return { energy, peak };
    };
  }
  /* Odihnă și apă: minute de mișcare intensă de la ultima pauză; pe căldură, pragul scade. */
  function fatigue({ activeMinutes = 0, sinceWater = 0, heat = 24 } = {}) {
    const limit = heat >= 32 ? 20 : heat >= 27 ? 30 : 40;
    const score = Math.round(clamp(activeMinutes / limit * 70 + sinceWater / 120 * 30, 0, 100));
    return { score, limit, level: score >= 85 ? "acum" : score >= 55 ? "curand" : "bine" };
  }

  /* ---------- sunet: bătăi, claritate, aliniere ---------- */
  /* Bătaia: basul dintr-un spectru (0–255 pe bandă) sare peste media ultimei secunde. */
  function beatDetector() {
    let history = [], last = -Infinity;
    return (bass, at) => {
      const base = mean(history);
      const hit = history.length > 12 && bass > 40 && bass > base * 1.22 + 4 && at - last > 260;
      history.push(bass);
      if (history.length > 45) history.shift();
      if (hit) last = at;
      return hit;
    };
  }
  function bandLevel(spectrum, rate, fft, from, to) {
    const step = rate / fft, start = Math.max(1, Math.floor(from / step)), end = Math.min(spectrum.length - 1, Math.ceil(to / step));
    let sum = 0;
    for (let i = start; i <= end; i++) sum += spectrum[i];
    return sum / Math.max(1, end - start + 1);
  }
  /* Cât de bine se aude: voce și instrumente peste bas, fără sunet tăiat. Compară doar măsurători de pe același telefon. */
  function soundScore({ rms, clipped, low, mid, high, snr = null }) {
    const level = Math.round(clamp(20 * Math.log10(Math.max(rms, 1e-5)) + 100, 30, 120));
    const balance = clamp((mid * 1.1 + high * .6) / Math.max(1, low), 0, 1.4) / 1.4;
    const loud = level < 70 ? level / 70 : level > 96 ? clamp(1 - (level - 96) / 20, 0, 1) : 1;
    const base = balance * 65 + loud * 35, clear = snr === null ? base : base * .75 + clamp(snr / 14, 0, 1) * 25;
    return { level, score: Math.round(clamp(clear - clipped * 400, 0, 100)), ears: level >= 100 ? "dopuri" : level >= 92 ? "atentie" : "ok" };
  }
  /* Conturul sonor al unei filmări, la `hz` valori pe secundă: cât crește volumul de la o fereastră la alta. */
  function onsetEnvelope(samples, rate, hz = 100) {
    const size = Math.max(1, Math.round(rate / hz)), out = new Float32Array(Math.floor(samples.length / size));
    let before = 0;
    for (let i = 0; i < out.length; i++) {
      let sum = 0;
      for (let j = i * size, end = j + size; j < end; j++) sum += samples[j] * samples[j];
      const level = Math.log1p(1000 * Math.sqrt(sum / size));
      out[i] = i ? Math.max(0, level - before) : 0;
      before = level;
    }
    return out;
  }
  /* Cu cât e decalată filmarea b față de a (în pași): corelația normalizată maximă. */
  function align(a, b, maxLag = 6000, minOverlap = 200) {
    const center = list => { const m = mean([...list]); return Float32Array.from(list, v => v - m); };
    const x = center(a), y = center(b);
    let best = { lag: 0, score: -1 };
    for (let lag = -Math.min(maxLag, y.length - minOverlap); lag <= Math.min(maxLag, x.length - minOverlap); lag++) {
      const start = Math.max(0, lag), end = Math.min(x.length, y.length + lag);
      if (end - start < minOverlap) continue;
      let xy = 0, xx = 0, yy = 0;
      for (let i = start; i < end; i++) { const p = x[i], q = y[i - lag]; xy += p * q; xx += p * p; yy += q * q; }
      const score = xy / Math.sqrt(xx * yy + 1e-9);
      if (score > best.score) best = { lag, score };
    }
    return best;
  }
  /* Filmarea cu sunetul cel mai curat: puțin tăiat, suficient de tare. */
  function cleanest(tracks) {
    return tracks.map((samples, index) => {
      let clipped = 0, sum = 0;
      for (let i = 0; i < samples.length; i += 4) { const v = Math.abs(samples[i]); if (v > .985) clipped++; sum += v * v; }
      const n = Math.max(1, samples.length / 4), rms = Math.sqrt(sum / n);
      return { index, score: Math.min(1, rms / .12) - clipped / n * 25 };
    }).sort((p, q) => q.score - p.score)[0]?.index ?? 0;
  }

  /* ---------- show sincronizat: aceeași culoare pe toate telefoanele, din ceas ----------
     Cel mult 2 schimbări mari pe secundă, sub pragul de 3 Hz recomandat pentru epilepsia fotosensibilă. */
  const SHOW = {
    val: { name: "Val", beat: 900, colors: ["#b6ff3b", "#22d3ee", "#a855f7", "#ff4d8d"] },
    puls: { name: "Puls", beat: 600, colors: ["#b6ff3b", "#0a0a0c"] },
    apus: { name: "Apus", beat: 1800, colors: ["#ff7a45", "#ff4d8d", "#7c3aed", "#f6c981"] },
  };
  function showFrame(now, kind = "val", seat = 0) {
    const show = SHOW[kind] || SHOW.val, beat = Math.max(500, show.beat);
    const time = now - (kind === "val" ? (seat % 8) * beat / 8 : 0);
    const step = Math.floor(time / beat), part = time / beat - step, n = show.colors.length;
    return { color: show.colors[((step % n) + n) % n], next: show.colors[(((step + 1) % n) + n) % n], mix: part, beat: step,
      torch: kind !== "apus" && step % 2 === 0 && part < .3 };
  }

  /* ---------- setlist, geamăn muzical, scena secretă ---------- */
  /* Un rând pentru fiecare concert la care ai fost, cu energia cea mai mare; `log` = [{show, t, energy, peak}]. */
  function setlist(log, shows) {
    const rows = new Map();
    for (const item of log) {
      const show = shows.find(entry => entry.id === item.show);
      if (!show) continue;
      const row = rows.get(show.id) || { ...show, energy: 0, peaks: 0, from: item.t, to: item.t };
      row.energy = Math.max(row.energy, item.energy || 0); row.peaks += item.peak ? 1 : 0;
      row.from = Math.min(row.from, item.t); row.to = Math.max(row.to, item.t);
      rows.set(show.id, row);
    }
    return [...rows.values()].sort((a, b) => a.start.localeCompare(b.start));
  }
  /* Amprenta de festival: câte o greutate pe concert și pe gen muzical, plus energia. Asemănarea = cosinusul dintre amprente. */
  function fingerprint(profile, genreOf = () => "") {
    const vector = {};
    for (const id of new Set(profile.shows || [])) { vector["c:" + id] = 1; const genre = genreOf(id); if (genre) vector["g:" + genre] = (vector["g:" + genre] || 0) + .5; }
    return vector;
  }
  function cosine(a, b) {
    let dot = 0, aa = 0, bb = 0;
    for (const [key, value] of Object.entries(a)) { aa += value * value; dot += value * (b[key] || 0); }
    for (const value of Object.values(b)) bb += value * value;
    return aa && bb ? dot / Math.sqrt(aa * bb) : 0;
  }
  function twinScore(mine, other, genreOf) {
    const theirs = new Set(other.shows || []), common = [...new Set(mine.shows || [])].filter(id => theirs.has(id));
    const taste = cosine(fingerprint(mine, genreOf), fingerprint(other, genreOf));
    const energy = 1 - Math.min(100, Math.abs((mine.energy || 0) - (other.energy || 0))) / 100;
    return { score: taste > 0 ? Math.round(100 * taste * (.75 + .25 * energy)) : 0, common };
  }
  /* Crowd Vibe Score: E = (w1·ρ/ρmax + w2·σa/σmax + w3·(L − Lmin)/(Lmax − Lmin)) × 100. Ce nu e măsurat (null) iese din
     sumă, iar greutățile rămase se împart din nou, ca o scenă fără microfoane să nu pară tăcută. */
  const VIBE = { density: .4, motion: .35, sound: .25, maxDensity: 4.5, maxMotion: 11, minDb: 60, maxDb: 105 };
  function vibeScore({ density = null, motion = null, db = null }) {
    const parts = [[VIBE.density, density === null ? null : density / VIBE.maxDensity], [VIBE.motion, motion === null ? null : motion / VIBE.maxMotion],
      [VIBE.sound, db === null ? null : (db - VIBE.minDb) / (VIBE.maxDb - VIBE.minDb)]].filter(([, v]) => v !== null && Number.isFinite(v));
    const total = parts.reduce((sum, [w]) => sum + w, 0);
    return total ? Math.round(100 * parts.reduce((sum, [w, v]) => sum + w * clamp(v, 0, 1), 0) / total) : 0;
  }
  /* Moment de vârf al mulțimii: cel puțin `need` telefoane de la aceeași scenă, cu energie mare, în același minut. */
  function crowdPeaks(reports, now, { need = 3, high = 75, fresh = 60e3 } = {}) {
    const count = {};
    for (const r of reports) if (r.value >= high && now - r.at <= fresh) count[r.stage] = (count[r.stage] || 0) + 1;
    return Object.entries(count).filter(([, n]) => n >= need).map(([stage, people]) => ({ stage, people }));
  }
  function squadUnlock(members, spot, now, { need = 3, fresh = 20 * 60e3 } = {}) {
    const here = members.filter(m => m.sharing !== false && m.spot === spot && now - m.at <= fresh);
    return { here: here.map(m => m.name), need, open: here.length >= need };
  }
  /* Bara dintre scene: media rapoartelor din ultimele minute; fără rapoarte, estimare din ocupare. */
  function stageEnergy(reports, stages, now, fallback = {}, fresh = 15 * 60e3) {
    const rows = stages.map(stage => {
      const values = reports.filter(r => r.stage === stage && now - r.at <= fresh && Number.isFinite(r.value)).map(r => clamp(r.value, 0, 100));
      return { stage, people: values.length, live: values.length > 0, energy: Math.round(values.length ? mean(values) : clamp(fallback[stage] || 0, 0, 100)) };
    });
    const total = rows.reduce((sum, row) => sum + row.energy, 0) || 1;
    return rows.map(row => ({ ...row, share: Math.round(row.energy / total * 100) })).sort((a, b) => b.energy - a.energy);
  }

  /* ---------- nota comună: se unește fără conflicte, fără internet ----------
     Fiecare cheltuială e un rând care nu se mai schimbă (id unic); ștergerea e tot un rând („del”). Sumele sunt în bani. */
  const validEntry = e => Boolean(e) && typeof e.id === "string" && /^[a-f0-9]{16,32}$/.test(e.id) && Number.isFinite(e.at)
    && (typeof e.del === "string" || (typeof e.payer === "string" && e.payer.length > 0 && e.payer.length <= 30 && Number.isSafeInteger(e.amount) && e.amount > 0 && e.amount <= 10_000_000
      && Array.isArray(e.for) && e.for.length > 0 && e.for.length <= 20 && e.for.every(n => typeof n === "string" && n && n.length <= 30) && typeof e.what === "string" && e.what.length <= 40));
  function mergeBill(...lists) {
    const all = new Map();
    for (const entry of lists.flat()) if (validEntry(entry) && !all.has(entry.id)) all.set(entry.id, entry);
    return [...all.values()].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  }
  function activeBill(entries) {
    const byId = new Map(entries.map(e => [e.id, e]));
    /* Doar cine a scris cheltuiala (aceeași cheie) o poate șterge. */
    const gone = new Set(entries.filter(e => e.del && (byId.get(e.del)?.pub || "") === (e.pub || "")).map(e => e.del));
    return entries.filter(e => !e.del && !gone.has(e.id));
  }
  function balances(entries) {
    const sum = new Map(), add = (name, value) => sum.set(name, (sum.get(name) || 0) + value);
    for (const e of activeBill(entries)) {
      const names = [...new Set(e.for)].sort(), part = Math.floor(e.amount / names.length);
      add(e.payer, e.amount);
      names.forEach((name, i) => add(name, -(part + (i < e.amount - part * names.length ? 1 : 0))));
    }
    return sum;
  }
  /* Cine cui dă, cu cât mai puține transferuri. */
  function settle(entries) {
    const list = [...balances(entries)].filter(([, v]) => v !== 0);
    const debt = list.filter(([, v]) => v < 0).map(([n, v]) => [n, -v]).sort((a, b) => b[1] - a[1]);
    const credit = list.filter(([, v]) => v > 0).map(([n, v]) => [n, v]).sort((a, b) => b[1] - a[1]);
    const out = [];
    for (let i = 0, j = 0; i < debt.length && j < credit.length;) {
      const value = Math.min(debt[i][1], credit[j][1]);
      out.push({ from: debt[i][0], to: credit[j][0], amount: value });
      debt[i][1] -= value; credit[j][1] -= value;
      if (!debt[i][1]) i++;
      if (!credit[j][1]) j++;
    }
    return out;
  }
  const entryText = e => JSON.stringify(e.del ? [e.id, e.at, e.del] : [e.id, e.at, e.payer, e.amount, e.for, e.what]);
  const lei = value => (value / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") + " lei";

  /* ---------- cod QR în mai multe cadre ---------- */
  function frames(text, size = 110) {
    const letters = [...text], id = letters.reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261).toString(36).slice(0, 5);
    const count = Math.max(1, Math.ceil(letters.length / size));
    return Array.from({ length: count }, (_, i) => `VS1|${id}|${i}|${count}|${letters.slice(i * size, (i + 1) * size).join("")}`);
  }
  function collector() {
    const sets = new Map();
    return value => {
      const match = /^VS1\|([a-z0-9]{1,5})\|(\d{1,3})\|(\d{1,3})\|([\s\S]*)$/.exec(value);
      if (!match) return null;
      const [, id, i, count, part] = match, total = Number(count);
      if (total < 1 || total > 200 || Number(i) >= total) return null;
      const key = id + ":" + total;
      if (!sets.has(key)) sets.set(key, new Map());
      const set = sets.get(key);
      set.set(Number(i), part);
      return { got: set.size, total, text: set.size === total ? Array.from({ length: total }, (_, k) => set.get(k)).join("") : null };
    };
  }

  /* ---------- criptare: mesajul din nisip și camera gășcii ---------- */
  const b64 = bytes => btoa(Array.from(new Uint8Array(bytes), v => String.fromCharCode(v)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64 = text => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const hexId = (bytes = 16) => [...crypto.getRandomValues(new Uint8Array(bytes))].map(v => v.toString(16).padStart(2, "0")).join("");
  async function keyFrom(secret, salt, rounds = 60000) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  /* Pătratul de ~30 m în care ești; cheia mesajului se face din el, deci se deschide doar acolo (sau în pătratele vecine).
     E un joc, nu un seif: cine știe zona poate încerca pătratele pe rând, de aceea pagina cere să nu pui secrete. */
  const CELL = .0003, AROUND = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const cellOf = p => [Math.floor(p.lat / CELL), Math.floor(p.lon / CELL * .72)];
  async function buryMessage(text, place, { from = "", hint = "", after = 0, photo = "" } = {}) {
    const salt = crypto.getRandomValues(new Uint8Array(8)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await keyFrom("nisip|" + cellOf(place).join(":"), salt);
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(String(text).slice(0, 280)));
    return b64(new TextEncoder().encode(JSON.stringify({ v: 1, f: String(from).slice(0, 30), h: String(hint).slice(0, 60), a: after, ...(photo ? { p: photo } : {}), s: b64(salt), i: b64(iv), d: b64(data) })));
  }
  function readCapsule(code) {
    try {
      const c = JSON.parse(new TextDecoder().decode(unb64(code)));
      return c?.v === 1 && [c.s, c.i, c.d].every(x => typeof x === "string") ? { from: String(c.f || "").slice(0, 30), hint: String(c.h || "").slice(0, 60), after: Number(c.a) || 0, photo: /^[\w-]{10,40}$/.test(c.p || "") ? c.p : "", raw: c } : null;
    } catch { return null; }
  }
  /* Poza unui mesaj, criptată la fel, cu locul: „sare.iv.date”. */
  async function sealAt(text, place) {
    const salt = crypto.getRandomValues(new Uint8Array(8)), iv = crypto.getRandomValues(new Uint8Array(12));
    return [salt, iv, await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom("nisip|" + cellOf(place).join(":"), salt), new TextEncoder().encode(text))].map(b64).join(".");
  }
  async function unsealAt(box, place) {
    const [salt, iv, data] = String(box).split(".").map(unb64), [y, x] = cellOf(place);
    for (const [dy, dx] of AROUND) {
      try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await keyFrom(`nisip|${y + dy}:${x + dx}`, salt), data)); }
      catch { /* nu e pătratul ăsta */ }
    }
    return null;
  }
  async function digMessage(code, place, now = Date.now()) {
    const capsule = readCapsule(code);
    if (!capsule) return { ok: false, reason: "stricat" };
    if (capsule.after && now < capsule.after) return { ok: false, reason: "devreme", after: capsule.after };
    const [y, x] = cellOf(place), salt = unb64(capsule.raw.s), iv = unb64(capsule.raw.i), data = unb64(capsule.raw.d);
    for (const [dy, dx] of AROUND) {
      try { return { ok: true, text: new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await keyFrom(`nisip|${y + dy}:${x + dx}`, salt), data)) }; }
      catch { /* nu e pătratul ăsta */ }
    }
    return { ok: false, reason: "departe" };
  }
  /* Mesajele gășcii prin rețeaua de telefoane: le citește doar cine știe codul gășcii, nu și telefoanele prin care trec. */
  const rooms = new Map();
  function roomKey(code) {
    if (!rooms.has(code)) rooms.set(code, keyFrom("gasca|" + code, new TextEncoder().encode("vibesync-mesh")));
    return rooms.get(code);
  }
  async function roomTag(code) { return b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("eticheta|" + code))).slice(0, 10); }
  async function seal(code, value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { i: b64(iv), d: b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await roomKey(code), new TextEncoder().encode(JSON.stringify(value)))) };
  }
  async function unseal(code, box) {
    try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.i) }, await roomKey(code), unb64(box.d)))); }
    catch { return null; }
  }

  /* ---------- Harta vie: mulțime, grilă hexagonală, evacuare ---------- */
  function seeded(seed) {
    let s = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) || 1;
    return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  }
  /* Câtă lume trage fiecare loc la o oră: concertele de atunci (cu salvările lor) și puțină lume la mâncare și plajă. */
  function pullAt(time, shows, spots, toMinutes) {
    const t = toMinutes(time), pull = {};
    for (const [id, spot] of Object.entries(spots)) pull[id] = spot.kind === "stage" ? .12 : spot.kind === "food" ? .5 : spot.kind === "place" ? .28 : .05;
    for (const show of shows) {
      if (show.status === "cancelled" || show.cancelled || !pull[show.stage]) continue;
      const start = toMinutes(show.start), end = toMinutes(show.end);
      if (t >= start - 10 && t < end) pull[show.stage] += (t < start ? .5 : 1) * (.5 + Math.min(2.6, (show.saves || 500) / 800));
    }
    return pull;
  }
  function crowd(count, pull, spots, seed = "vibesync") {
    const random = seeded(seed), ids = Object.keys(pull), total = ids.reduce((sum, id) => sum + pull[id], 0) || 1;
    return Array.from({ length: count }, () => {
      let draw = random() * total, id = ids[ids.length - 1];
      for (const key of ids) { draw -= pull[key]; if (draw < 0) { id = key; break; } }
      const angle = random() * Math.PI * 2, spread = (spots[id].kind === "stage" ? 5.2 : 3.4) * Math.pow(random(), .75) * (1 + random() * .5);
      return { x: clamp(spots[id].x + Math.cos(angle) * spread, 1, 99), y: clamp(spots[id].y + Math.sin(angle) * spread * 1.5, 2, 98), at: id };
    });
  }
  /* Praguri în persoane pe metru pătrat: sub 2 verde, 2–4,5 galben, de la 4,5 roșu (risc de blocaj). */
  const densityRisk = density => density >= 4.5 ? "mare" : density >= 2 ? "mediu" : "mic";
  function hexGrid(points, { size = 2.4, ratio = 1920 / 1086, people = 1, meters = 6 } = {}) {
    const area = 3 * Math.sqrt(3) / 2 * (size * meters) ** 2;
    const cells = new Map(), w = Math.sqrt(3) * size, h = 1.5 * size;
    for (const p of points) {
      const px = p.x * ratio, py = p.y;
      let best = null;
      const row = Math.round(py / h);
      for (let r = row - 1; r <= row + 1; r++) {
        const shift = r & 1 ? w / 2 : 0, c = Math.round((px - shift) / w), cx = c * w + shift, cy = r * h, d = (px - cx) ** 2 + (py - cy) ** 2;
        if (!best || d < best.d) best = { d, key: r + ":" + c, x: cx / ratio, y: cy };
      }
      if (!cells.has(best.key)) cells.set(best.key, { key: best.key, x: best.x, y: best.y, n: 0 });
      cells.get(best.key).n++;
    }
    return [...cells.values()].map(c => { const density = c.n * people / area; return { ...c, density, risk: densityRisk(density) }; });
  }
  /* Aleile dintre locuri (aceleași chei la ambele festivaluri); ieșirile: poarta din dreapta și cea din stânga sus. */
  const LINKS = ["main-aidWest", "main-chevron", "main-arena", "aidWest-fun", "chevron-fun", "chevron-food", "chevron-arena", "food-fun", "food-orbit", "food-arena", "food-deck",
    "arena-orbit", "arena-neon", "orbit-neon", "orbit-fashion", "fashion-deck", "fashion-beach", "fashion-neon", "deck-beach", "neon-aidEast", "aidEast-gate", "neon-gate", "beach-gate"].map(link => link.split("-"));
  const EXITS = ["gate", "fun"];
  const span = (a, b) => Math.hypot((a.x - b.x) * 1920 / 1086, a.y - b.y);
  function nearLine(p, a, b) {
    const k = 1920 / 1086, ax = a.x * k, bx = b.x * k, px = p.x * k, dx = bx - ax, dy = b.y - a.y;
    const t = clamp(((px - ax) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(px - ax - t * dx, p.y - a.y - t * dy);
  }
  /* Cel mai scurt drum; `weight(a, b)` scumpește o alee (de exemplu una prin zona roșie), `blocked` o închide. */
  function shortest(spots, from, targets, blocked = () => false, weight = () => 1) {
    const cost = { [from]: 0 }, prev = {}, open = new Set(Object.keys(spots));
    while (open.size) {
      let current = null;
      for (const id of open) if (cost[id] !== undefined && (current === null || cost[id] < cost[current])) current = id;
      if (current === null) return null;
      if (targets.includes(current)) { const path = [current]; while (prev[path[0]]) path.unshift(prev[path[0]]); return { to: current, length: cost[current], path }; }
      open.delete(current);
      for (const [a, b] of LINKS) {
        const next = a === current ? b : b === current ? a : null;
        if (!next || !open.has(next) || !spots[next] || blocked(current, next)) continue;
        const value = cost[current] + span(spots[current], spots[next]) * weight(current, next);
        if (value < (cost[next] ?? Infinity)) { cost[next] = value; prev[next] = current; }
      }
    }
    return null;
  }
  /* Testul de haos: un incident blochează aleile din jur; fiecare loc primește altă ieșire, iar echipa medicală drumul ei.
     Cine e chiar în zona incidentului poate doar să se îndepărteze de el. Timpul e o simulare: mersul (1,1 m/s, 1% din
     hartă ≈ 6 m) plus trecerea oamenilor prin ieșire (`flow` oameni pe minut). */
  const pathLength = (spots, path) => path.slice(1).reduce((sum, id, i) => sum + span(spots[path[i]], spots[id]), 0);
  /* Echipa medicală: drumul cel mai scurt care ocolește celulele roșii (o alee prin ele costă de 4 ori mai mult). */
  function medicRoute(spots, incident, cells = [], meters = 6) {
    const red = cells.filter(c => c.risk === "mare");
    const closest = Object.keys(spots).filter(id => id !== "aidEast" && id !== "aidWest").sort((a, b) => span(incident, spots[a]) - span(incident, spots[b]))[0];
    const weight = (a, b) => red.some(c => nearLine(c, spots[a], spots[b]) < 2.4) ? 4 : 1;
    const best = ["aidEast", "aidWest"].map(id => shortest(spots, id, [closest], undefined, weight)).filter(Boolean).sort((a, b) => a.length - b.length)[0];
    if (!best) return null;
    return { path: best.path, from: best.path[0], to: closest, minutes: Math.max(1, Math.round((pathLength(spots, best.path) + span(spots[closest], incident)) * meters / 130)) };
  }
  function evacuate(spots, people, incident, { radius = 9, flow = 900, meters = 6, cells = [] } = {}) {
    const blocked = (a, b) => Boolean(incident) && nearLine(incident, spots[a], spots[b]) < radius
      && !(span(incident, spots[a]) < radius && span(incident, spots[b]) >= radius);
    const exits = EXITS.filter(id => !incident || span(incident, spots[id]) >= radius), routes = [], load = Object.fromEntries(EXITS.map(id => [id, 0]));
    for (const [id, count] of Object.entries(people).sort((a, b) => b[1] - a[1])) {
      if (!spots[id] || !count) continue;
      const options = exits.map(exit => shortest(spots, id, [exit], blocked)).filter(Boolean)
        .map(route => ({ ...route, minutes: route.length * meters / 66 + (load[route.to] + count) / flow }));
      const best = options.sort((a, b) => a.minutes - b.minutes)[0];
      if (!best) { routes.push({ from: id, people: count, trapped: true }); continue; }
      load[best.to] += count;
      routes.push({ from: id, people: count, to: best.to, path: best.path, minutes: Math.max(1, Math.round(best.minutes)) });
    }
    return { routes, load, minutes: Math.max(0, ...routes.map(r => r.minutes || 0)), trapped: routes.filter(r => r.trapped).length,
      medic: incident ? medicRoute(spots, incident, cells, meters) : null };
  }
  /* Legea lui Little: așteptarea = oamenii din coadă împărțiți la câți sunt serviți pe minut. */
  const littleWait = (queue, perMinute) => perMinute > 0 && queue >= 0 ? queue / perMinute : null;

  return { clamp, distance, bearing, turn, averageFix, metersText, heightBetween, rssiDistance, smoother, trilaterate, tracker, stepDetector, locate, fallDetector, hypeMeter, fatigue,
    beatDetector, bandLevel, soundScore, onsetEnvelope, align, cleanest, SHOW, showFrame, setlist, fingerprint, cosine, twinScore, VIBE, vibeScore, crowdPeaks, squadUnlock, stageEnergy,
    validEntry, mergeBill, activeBill, balances, settle, entryText, lei, frames, collector, b64, unb64, hexId, buryMessage, readCapsule, digMessage, sealAt, unsealAt,
    roomTag, seal, unseal, pullAt, crowd, densityRisk, hexGrid, LINKS, EXITS, span, shortest, medicRoute, evacuate, littleWait };
})();
if (typeof module !== "undefined") module.exports = vsKit;
