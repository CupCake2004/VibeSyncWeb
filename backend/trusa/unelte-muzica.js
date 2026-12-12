"use strict";

/* Trusa de festival: muzică și mulțime. Show sincronizat · Simte basul · Energia ta · Setlistul serii · Unde se aude bine ·
   Replay multi-unghi. Cadrul comun: trusa-telefon.js; calculele: nucleu.js. Microfonul doar măsoară: nimic nu se înregistrează. */
window.vsKitTools = window.vsKitTools || {};
(() => {
  const K = vsKit, TOOLS = window.vsKitTools;
  const STAGES = ["main", "orbit", "neon", "deck", "arena", "chevron"];
  const mix = (a, b, t) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`; };

  /* ---------- Show sincronizat ---------- */
  TOOLS.show = { title: "Show sincronizat", icon: "sparkle", group: "muzica", tone: "#b6ff3b", offline: true, text: "Toate telefoanele luminează odată, pe aceeași culoare",
    open(h) {
      let kind = "muzica", seat = 0, useTorch = false, stops = [];
      const stop = () => { for (const fn of stops.splice(0)) fn(); h.element.classList.remove("is-live"); };
      h.cleanup(stop);
      const draw = () => h.draw(`<p class="m-lead">${kind === "muzica" ? "Microfonul prinde fiecare bătaie: ecranul, lanterna și vibrația merg pe ritm. Nimic nu se înregistrează." : "Alegeți toți același show și apăsați Pornește. Culorile vin din ceasul telefonului, deci merg la fel la toți, fără internet."}</p>
        <div class="m-chips" role="group" aria-label="Show"><button type="button" class="m-chip" data-k="kind" data-id="muzica" aria-pressed="${kind === "muzica"}">După muzică</button>${Object.entries(K.SHOW).map(([id, s]) => `<button type="button" class="m-chip" data-k="kind" data-id="${id}" aria-pressed="${id === kind}">${s.name}</button>`).join("")}</div>
        ${kind === "val" ? `<label class="k-range">Locul tău în rând: <b id="k-seat">${seat + 1}</b><input type="range" min="0" max="7" value="${seat}" data-k-input="seat"><small>De la stânga la dreapta, ca valul să treacă prin voi.</small></label>` : ""}
        <label class="k-switch"><span><b>Aprinde și lanterna</b><small>În Chrome pe Android și în aplicația Android</small></span><input type="checkbox" data-k="torch" ${useTorch ? "checked" : ""}></label>
        <article class="m-card is-alert"><p class="m-name">Atenție la lumini</p><p class="m-meta">Lumina se schimbă de cel mult 2 ori pe secundă. Dacă tu sau cineva de lângă tine are epilepsie fotosensibilă, nu porni show-ul.</p></article>
        <button type="button" class="m-btn" data-k="go">Am înțeles, pornește</button>`);
      h.act({
        kind: b => { kind = b.dataset.id; draw(); }, torch: b => { useTorch = b.checked; },
        go: async () => {
          let light = null;
          if (useTorch) { try { light = await h.torch(); } catch (e) { h.toast(e.message); } }
          if (!h.alive()) { light?.stop(); return; }
          h.element.classList.add("is-live");
          h.draw('<button type="button" class="k-stage" data-k="stop" aria-label="Oprește show-ul"><span>Ridică telefonul. Atinge ca să oprești.</span></button>');
          const face = h.$(".k-stage"); let frame = 0, lit = null, ear = null, beatAt = 0, color = 0;
          if (kind === "muzica") { try { ear = await h.mic(); } catch (e) { stop(); draw(); throw e; } if (!h.alive()) return ear.stop(); stops.push(ear.stop); }
          const data = ear && new Uint8Array(ear.analyser.frequencyBinCount), beat = K.beatDetector(), COLORS = K.SHOW.val.colors;
          /* Bătaia din 20 Hz–4 kHz, cu greutate pe bas; cel mult 2 schimbări pe secundă, chiar dacă piesa e mai rapidă. */
          const musicLoop = () => {
            const now = performance.now(); ear.analyser.getByteFrequencyData(data);
            const level = K.bandLevel(data, ear.rate, ear.size, 20, 140) * .75 + K.bandLevel(data, ear.rate, ear.size, 140, 4000) * .25;
            if (beat(level, now) && now - beatAt >= 500) { beatAt = now; color++; h.vibrate(60, .8); light?.set(true); lit = true; }
            const fade = Math.min(1, (now - beatAt) / 480);
            if (lit && fade > .35) { lit = false; light?.set(false); }
            face.style.background = mix(COLORS[color % COLORS.length], "#0a0a0c", fade * .75);
            frame = requestAnimationFrame(musicLoop);
          };
          const loop = () => {
            const s = K.showFrame(Date.now(), kind, seat);
            face.style.background = mix(s.color, s.next, kind === "apus" ? s.mix : Math.max(0, (s.mix - .7) / .3));
            if (light && s.torch !== lit) { lit = s.torch; light.set(lit); }
            frame = requestAnimationFrame(loop);
          };
          if (ear) musicLoop(); else loop();
          stops.push(() => cancelAnimationFrame(frame), () => light?.stop(), await h.awake());
          if (h.native?.on) { h.native.ask("screen", { level: 1 }).catch(() => {}); stops.push(() => h.native.ask("screen", { level: -1 }).catch(() => {})); }
        },
        stop: () => { stop(); draw(); },
      });
      h.body.addEventListener("input", event => { if (event.target.dataset.kInput === "seat") { seat = Number(event.target.value); h.$("#k-seat").textContent = seat + 1; } });
      draw();
    } };

  /* ---------- Simte basul ---------- */
  TOOLS.bas = { title: "Simte basul", icon: "equalizer", group: "muzica", tone: "#ff4d8d", offline: true, text: "Basul devine vibrație, și pentru cine nu aude",
    open(h) {
      let stops = [], sense = 1;
      const stop = () => { for (const fn of stops.splice(0)) fn(); };
      h.cleanup(stop);
      const draw = on => h.draw(on ? `<div class="k-bass"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><p class="k-huge" id="k-hit" aria-hidden="true">•</p>
          <label class="k-range">Cât de tare reacționează<input type="range" min="0.4" max="2" step="0.1" value="${sense}" data-k-input="sense"></label>
          <button type="button" class="m-btn is-ghost" data-k="stop">Oprește</button><p class="m-meta">Ține telefonul în palmă sau la piept.</p>`
        : `<p class="m-lead">Microfonul ascultă doar frecvențele joase și le transformă în vibrații, la fiecare bătaie.</p>
          <button type="button" class="m-btn" data-k="go">Pornește</button>
          <p class="m-meta">${h.native?.on ? "Vibrația e mai puternică sau mai slabă după cât de tare e basul." : "În browser, basul puternic înseamnă vibrație mai lungă. În aplicația Android se schimbă și puterea ei. Pe iPhone, browserul nu poate vibra."} Nimic nu se înregistrează.</p>`);
      h.act({
        go: async () => {
          const m = await h.mic(); if (!h.alive()) return m.stop();
          stops.push(m.stop, await h.awake()); draw(true);
          const data = new Uint8Array(m.analyser.frequencyBinCount), bars = [...h.body.querySelectorAll(".k-bass i")], dot = h.$("#k-hit"), beat = K.beatDetector();
          const edges = [30, 60, 90, 140, 250, 500, 1500, 4000, 9000]; let frame = 0, sentAt = 0;
          const loop = () => {
            m.analyser.getByteFrequencyData(data);
            bars.forEach((bar, i) => { bar.style.transform = `scaleY(${Math.max(.03, K.bandLevel(data, m.rate, m.size, edges[i], edges[i + 1]) / 255)})`; });
            const bass = K.bandLevel(data, m.rate, m.size, 20, 120) * sense;
            /* În aplicația Android, motorul haptic urmează anvelopa basului (20–120 Hz) la fiecare 60 ms, nu doar bătăile. */
            if (h.native?.on) { const now = performance.now(), power = K.clamp((bass - 45) / 190, 0, 1); if (now - sentAt > 60 && power > .06) { sentAt = now; h.vibrate(75, power); } }
            if (beat(bass, performance.now())) { const power = K.clamp(bass / 230, .25, 1); if (!h.native?.on) h.vibrate(40 + 70 * power, power); dot.style.setProperty("--hit", power); dot.classList.remove("is-hit"); void dot.offsetWidth; dot.classList.add("is-hit"); }
            frame = requestAnimationFrame(loop);
          };
          loop(); stops.push(() => cancelAnimationFrame(frame));
        },
        stop: () => { stop(); draw(false); },
      });
      h.body.addEventListener("input", event => { if (event.target.dataset.kInput === "sense") sense = Number(event.target.value); });
      draw(false);
    } };

  /* ---------- Energia ta: seismograful mulțimii ---------- */
  TOOLS.energie = { title: "Energia ta", icon: "bolt", group: "muzica", tone: "#f6c981", text: "Prinde momentele când sari și votează pentru scena ta",
    open(h) {
      const here = STAGES.includes(h.phone.here()) ? h.phone.here() : "main";
      let stage = here, send = h.store.get("energie-trimite", false), running = null, energy = 0, best = 0, trace = [], sentAt = 0, rows = [];
      const peaks = () => h.store.get("seara-" + h.phone.festival, []).filter(item => item.peak).slice(-6).reverse();
      const loadRows = async () => { try { const { list } = await h.api("/api/energy"); rows = K.stageEnergy(list, STAGES, Date.now()).filter(r => r.live); } catch { rows = []; } };
      const draw = () => h.draw(`<label class="k-field">Scena la care ești<select data-k-input="stage">${STAGES.map(id => `<option value="${id}" ${id === stage ? "selected" : ""}>${h.esc(h.phone.spotName(id))}</option>`).join("")}</select></label>
        <div class="k-ring" id="k-ring" style="--p:${energy}"><b id="k-now">${energy}</b><span>energia ta acum</span></div>
        <svg class="k-trace" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><path id="k-line"/></svg>
        <button type="button" class="m-btn ${running ? "is-ghost" : ""}" data-k="run">${running ? "Oprește" : "Pornește și bagă telefonul în buzunar"}</button>
        <label class="k-switch"><span><b>Votează pentru scena ta</b><small>Trimite doar energia și scena, o dată pe minut</small></span><input type="checkbox" data-k="send" ${send ? "checked" : ""}></label>
        ${peaks().length ? `<h2 class="m-label">Momentele tale de vârf</h2><div class="m-stack">${peaks().map(p => { const show = h.phone.shows().find(s => s.id === p.show); return `<article class="m-card"><div class="m-row"><p class="m-name">${h.esc(show?.name || "Concert")}</p><span class="m-time">${new Date(p.t).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}</span></div><p class="m-meta">energie ${p.energy} din 100</p></article>`; }).join("")}</div>` : ""}
        ${rows.length ? `<h2 class="m-label">Lupta scenelor, ultimele 15 minute</h2>${rows.map(r => `<div class="k-fight"><span>${h.esc(h.phone.spotName(r.stage))}</span><i style="--w:${r.energy}%"></i><b>${r.energy}</b></div>`).join("")}` : ""}
        <p class="m-meta">Merge cât ecranul e aprins și aplicația deschisă.</p>`);
      const stop = () => { running?.(); running = null; };
      h.cleanup(stop);
      h.act({
        run: async () => {
          if (running) { stop(); return draw(); }
          const meter = K.hypeMeter(); let shown = 0; energy = 0; trace = [];
          const off = await h.motion(({ move, at }) => {
            const r = meter(move, at); energy = r.energy; best = Math.max(best, energy);
            if (r.peak) { h.logShow(stage, energy, true); h.vibrate(30); h.toast("Moment de vârf!"); draw(); }
            if (at - shown < 250) return;
            shown = at; trace.push(energy); if (trace.length > 120) trace.shift();
            const ring = h.$("#k-ring"); if (!ring) return;
            ring.style.setProperty("--p", energy); h.$("#k-now").textContent = energy;
            h.$("#k-line").setAttribute("d", trace.map((v, i) => `${i ? "L" : "M"}${i} ${39 - v * .37}`).join(""));
          });
          const awake = await h.awake(); sentAt = Date.now() - 45000;
          const timer = setInterval(async () => {
            if (best) h.logShow(stage, best);
            if (send && h.user() && best && Date.now() - sentAt > 55000) { sentAt = Date.now(); const value = best; best = 0; await h.api("/api/energy", { method: "POST", body: { stage, value } }).catch(() => {}); await loadRows(); if (h.alive()) draw(); }
          }, 5000);
          running = () => { off(); awake(); clearInterval(timer); };
          draw();
        },
        send: b => { if (b.checked && !h.user()) { b.checked = false; return h.login("Intră în cont ca votul tău să conteze o singură dată."); } send = b.checked; h.store.set("energie-trimite", send); },
      });
      h.body.addEventListener("change", event => { if (event.target.dataset.kInput === "stage") stage = event.target.value; });
      draw(); loadRows().then(() => h.alive() && draw());
    } };

  /* ---------- Setlistul serii ---------- */
  TOOLS.setlist = { title: "Setlistul serii", icon: "music", group: "muzica", tone: "#a78bfa", offline: true, text: "La ce concerte ai fost și unde ai dansat cel mai tare",
    open(h) {
      const list = () => K.setlist(h.store.get("seara-" + h.phone.festival, []), h.phone.shows());
      const draw = () => {
        const rows = list(), top = [...rows].sort((a, b) => b.energy - a.energy)[0];
        h.draw(`${top?.energy ? `<article class="m-card is-hero"><span class="m-label">Aici ai dansat cel mai tare</span><p class="m-big">${h.esc(top.name)}</p><p class="m-meta">energie ${top.energy} din 100${top.peaks ? ` · ${top.peaks === 1 ? "un moment de vârf" : top.peaks + " momente de vârf"}` : ""}</p></article>` : '<p class="m-lead">Apasă „Sunt aici” pe hartă la fiecare scenă, sau pornește Energia ta. Lista se face singură.</p>'}
          <ol class="k-set">${rows.map(r => `<li><span class="m-time">${r.start}</span><span><b>${h.esc(r.name)}</b><small>${h.esc(h.phone.spotName(r.stage))} · ${h.esc(r.genre)}</small></span>
            <a class="m-btn is-small is-ghost" href="https://open.spotify.com/search/${encodeURIComponent(r.name)}" target="_blank" rel="noopener">Ascultă</a></li>`).join("")}</ol>
          ${rows.length ? `<button type="button" class="m-btn" data-k="share">${h.ico("share", 17)}Trimite lista</button><button type="button" class="k-link" data-k="clear">Golește lista</button>` : ""}
          <p class="m-meta">Concertele se iau din program și din locul tău pe hartă. Aplicația nu recunoaște piesele după sunet.</p>`);
      };
      h.act({ share: () => h.share("Seara mea la festival", "Seara mea la festival:\n" + list().map(r => `${r.start} ${r.name}${r.energy ? ` (energie ${r.energy})` : ""}`).join("\n")),
        clear: () => { h.store.set("seara-" + h.phone.festival, []); draw(); } });
      draw();
    } };

  /* ---------- Unde se aude bine ---------- */
  TOOLS.sunet = { title: "Unde se aude bine", icon: "panorama", group: "muzica", tone: "#22d3ee", text: "Măsoară sunetul din loc în loc și arată cel mai bun punct",
    open(h) {
      let result = null, shared = [], measuring = false;
      const mine = () => h.store.get("sunet-" + h.phone.festival, {});
      const load = async () => { try { shared = (await h.api("/api/sound")).list; } catch { shared = []; } };
      const rows = () => {
        const out = new Map();
        for (const item of shared) if (Date.now() - item.at < 45 * 60e3) { const row = out.get(item.spot) || []; row.push(item.score); out.set(item.spot, row); }
        for (const [spot, item] of Object.entries(mine())) if (!out.has(spot) && Date.now() - item.at < 12 * 3600e3) out.set(spot, [item.score]);
        return [...out].map(([spot, s]) => ({ spot, score: Math.round(s.reduce((a, b) => a + b, 0) / s.length), n: s.length })).sort((a, b) => b.score - a.score);
      };
      const draw = () => h.draw(`<p class="m-lead">Stai cu telefonul în mână, spre scenă, 5 secunde. Mută-te și compară.</p>
        ${result ? `<div class="k-ring" style="--p:${result.score}"><b>${result.score}</b><span>${result.score >= 70 ? "Se aude clar" : result.score >= 45 ? "Merge" : "Se aude înfundat"}</span></div>
          <p class="m-meta">Aproximativ ${result.level} dB (microfonul nu e calibrat).</p>
          ${result.ears !== "ok" ? `<article class="m-card is-alert"><p class="m-name">${result.ears === "dopuri" ? "E foarte tare aici" : "E tare aici"}</p><p class="m-meta">Pune-ți dopuri de urechi sau ia o pauză mai departe de boxe.</p></article>` : ""}` : ""}
        <button type="button" class="m-btn" data-k="go" ${measuring ? "disabled" : ""}>${measuring ? "Ascult…" : `Măsoară la ${h.esc(h.phone.spotName(h.phone.here()))}`}</button>
        ${rows().length ? `<h2 class="m-label">Cel mai bine se aude</h2>${rows().map(r => `<div class="k-fight"><span>${h.esc(h.phone.spotName(r.spot))}</span><i style="--w:${r.score}%"></i><b>${r.score}</b></div>`).join("")}` : ""}
        <p class="m-meta">Scorul compară vocea și instrumentele cu basul. Nimic nu se înregistrează${h.user() ? "; se trimite doar scorul" : ". Intră în cont ca măsurătorile tale să-i ajute și pe alții"}.</p>`);
      h.act({ go: async () => {
        const m = await h.mic(4096); h.cleanup(m.stop);
        measuring = true; draw();
        const freq = new Uint8Array(m.analyser.frequencyBinCount), wave = new Float32Array(m.size), sum = { rms: 0, clipped: 0, low: 0, mid: 0, high: 0 }, levels = []; let n = 0;
        for (const end = Date.now() + 5000; Date.now() < end && h.alive(); n++) {
          await new Promise(r => setTimeout(r, 80));
          m.analyser.getByteFrequencyData(freq); m.analyser.getFloatTimeDomainData(wave);
          let e = 0, c = 0; for (const v of wave) { e += v * v; if (Math.abs(v) > .985) c++; }
          sum.rms += e / wave.length; levels.push(Math.sqrt(e / wave.length)); sum.clipped += c / wave.length;
          sum.low += K.bandLevel(freq, m.rate, m.size, 40, 200); sum.mid += K.bandLevel(freq, m.rate, m.size, 400, 3000); sum.high += K.bandLevel(freq, m.rate, m.size, 3000, 9000);
        }
        m.stop(); measuring = false;
        if (!h.alive() || !n) return;
        /* Semnal față de zgomot: cât de mult se ridică muzica peste fundalul dintre bătăi (ecoul îl umple și scade diferența). */
        levels.sort((a, b) => a - b);
        const snr = 20 * Math.log10(levels[Math.floor(n * .9)] / Math.max(1e-5, levels[Math.floor(n * .1)]));
        result = K.soundScore({ snr, rms: Math.sqrt(sum.rms / n), clipped: sum.clipped / n, low: sum.low / n, mid: sum.mid / n, high: sum.high / n });
        const spot = h.phone.here();
        h.store.set("sunet-" + h.phone.festival, { ...mine(), [spot]: { score: result.score, at: Date.now() } });
        draw();
        if (h.user()) { await h.api("/api/sound", { method: "POST", body: { spot, level: result.level, score: result.score } }).catch(() => {}); await load(); if (h.alive()) draw(); }
      } });
      draw(); load().then(() => h.alive() && !measuring && draw());
    } };

  /* ---------- Replay multi-unghi ---------- */
  TOOLS.replay = { title: "Replay multi-unghi", icon: "play", group: "muzica", tone: "#ff9fd8", offline: true, text: "Filmările prietenilor, potrivite după sunet, cu schimbat de unghi",
    open(h) {
      let clips = [], view = 0, sound = 0, playing = false, tick = 0;
      let audio = null, clean = true;
      const stop = () => { cancelAnimationFrame(tick); player.record?.stop(); audio?.context.close().catch(() => {}); audio = null; clips.forEach(c => { c.video?.pause(); URL.revokeObjectURL(c.url); }); clips = []; };
      h.cleanup(stop);
      const intro = (note = "") => h.draw(`<p class="m-lead">Alege 2–4 filmări din același moment al concertului. Telefonul le potrivește după sunet și tu alegi unghiul.</p>
        <label class="m-btn">Alege filmările<input type="file" accept="video/*" multiple hidden data-k-input="files"></label><p class="m-meta" role="status">${note || "Rămân pe telefonul tău: nu se urcă nicăieri. Cele mai bune sunt sub 3 minute."}</p>`);
      const samples = async file => {
        const context = new OfflineAudioContext(1, 1, 8000), buffer = await context.decodeAudioData(await file.arrayBuffer()), out = buffer.getChannelData(0).slice();
        return out.subarray(0, 8000 * 240);
      };
      async function load(files) {
        stop();
        const list = [...files].filter(f => f.type.startsWith("video/")).slice(0, 4);
        if (list.length < 2) return intro("Alege cel puțin 2 filmări.");
        intro("Ascult filmările…");
        const tracks = [];
        for (const file of list) { try { tracks.push(await samples(file)); } catch { return intro(`„${h.esc(file.name)}” nu are sunet pe care să-l pot citi. Alege altă filmare.`); } if (!h.alive()) return; }
        const envelopes = tracks.map(t => K.onsetEnvelope(t, 8000)), lags = [{ lag: 0, score: 1 }];
        for (let i = 1; i < envelopes.length; i++) { intro(`Potrivesc filmarea ${i + 1} din ${envelopes.length}…`); await new Promise(r => setTimeout(r, 30)); if (!h.alive()) return; lags.push(K.align(envelopes[0], envelopes[i], 9000)); }
        const first = Math.min(...lags.map(l => l.lag));
        clips = list.map((file, i) => ({ name: file.name, url: URL.createObjectURL(file), start: (lags[i].lag - first) / 100, sure: lags[i].score > .25, length: tracks[i].length / 8000 }));
        sound = K.cleanest(tracks); view = 0; player();
      }
      const length = () => Math.max(...clips.map(c => c.start + c.length));
      function player() {
        h.draw(`<div class="k-replay">${clips.map((c, i) => `<video playsinline preload="auto" src="${c.url}" data-i="${i}" ${i === view ? "" : "hidden"}></video>`).join("")}</div>
          <input type="range" class="k-seek" min="0" max="${length().toFixed(2)}" step="0.05" value="0" aria-label="Momentul" data-k-input="seek">
          <div class="m-chips" role="group" aria-label="Unghiul">${clips.map((c, i) => `<button type="button" class="m-chip" data-k="angle" data-i="${i}" aria-pressed="${i === view}">Unghiul ${i + 1}</button>`).join("")}</div>
          <button type="button" class="m-btn" data-k="play">${h.ico("play", 17)}Pornește</button>
          <label class="k-switch"><span><b>Curăță sunetul</b><small>Taie basul care bubuie și echilibrează volumul</small></span><input type="checkbox" data-k="clean" ${clean ? "checked" : ""}></label>
          <button type="button" class="m-btn is-ghost" data-k="montage">${h.ico("sparkle", 17)}Fă montajul și salvează-l</button>
          <p class="m-meta">Sunetul vine din filmarea ${sound + 1}, cea mai curată.${clips.some(c => !c.sure) ? " Una dintre filmări nu se potrivește sigur: poate e din alt moment." : ""}</p>
          <button type="button" class="k-link" data-k="again">Alege alte filmări</button>`);
        clips.forEach((c, i) => { c.video = h.$(`video[data-i="${i}"]`); c.video.muted = i !== sound; });
        /* Sunetul curățat: trece-bandă (90 Hz – 12 kHz), apoi compresie, ca vocea să nu mai fie acoperită de sub-bas. */
        const wire = () => {
          if (audio) return;
          const context = new (window.AudioContext || window.webkitAudioContext)(), source = context.createMediaElementSource(clips[sound].video);
          const low = Object.assign(context.createBiquadFilter(), { type: "highpass" }), high = Object.assign(context.createBiquadFilter(), { type: "lowpass" }), press = context.createDynamicsCompressor(), out = context.createGain(), tape = context.createMediaStreamDestination();
          low.frequency.value = 90; high.frequency.value = 12000; press.threshold.value = -28; press.ratio.value = 4; press.attack.value = .004; press.release.value = .2;
          low.connect(high).connect(press).connect(out); out.connect(context.destination); out.connect(tape);
          audio = { context, tape, set: on => { source.disconnect(); source.connect(on ? low : out); } };
          audio.set(clean);
        };
        player.clean = on => { clean = on; audio?.set(on); };
        let now = 0, last = performance.now();
        /* Un singur ceas pentru toate: fiecare filmare pornește la secunda ei și se trage înapoi dacă rămâne în urmă. */
        const loop = () => {
          const t = performance.now(); if (playing) now = Math.min(length(), now + (t - last) / 1000); last = t;
          for (const c of clips) {
            const at = now - c.start, inside = at >= 0 && at < c.length - .05;
            if (playing && inside) { if (c.video.paused) { c.video.currentTime = at; c.video.play().catch(() => {}); } else if (Math.abs(c.video.currentTime - at) > .18) c.video.currentTime = at; }
            else if (!c.video.paused) c.video.pause();
          }
          const bar = h.$(".k-seek"); if (bar && playing) bar.value = now;
          if (playing && now >= length()) { playing = false; label(); now = 0; }
          tick = requestAnimationFrame(loop);
        };
        const label = () => { const b = h.$('[data-k="play"]'); if (b) b.lastChild.textContent = playing ? "Pauză" : "Pornește"; };
        player.seek = value => { now = value; clips.forEach(c => { const at = now - c.start; if (at >= 0 && at < c.length) c.video.currentTime = at; }); };
        player.toggle = () => { wire(); audio.context.resume().catch(() => {}); playing = !playing; last = performance.now(); label(); };
        /* Montajul: se redă o dată de la capăt, unghiul se schimbă singur la 3–5 secunde, iar imaginea și sunetul se înregistrează. */
        player.montage = async button => {
          if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) throw new Error("Browserul ăsta nu poate salva montajul.");
          wire(); await audio.context.resume();
          const type = ["video/mp4;codecs=avc1,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm"].find(t => MediaRecorder.isTypeSupported(t)) || "";
          const first = clips[0].video, canvas = Object.assign(document.createElement("canvas"), { width: Math.min(1080, first.videoWidth || 720), height: Math.min(1920, first.videoHeight || 1280) }), pen = canvas.getContext("2d");
          const stream = canvas.captureStream(30); stream.addTrack(audio.tape.stream.getAudioTracks()[0]);
          const recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 6e6 }), parts = [];
          recorder.ondataavailable = e => e.data.size && parts.push(e.data);
          let on = true, cutAt = 0;
          player.record = { stop: () => { on = false; } };
          button.disabled = true; now = 0; last = performance.now(); playing = true; label(); recorder.start(1000);
          await new Promise(resolve => {
            const paint = () => {
              if (!on || !playing || !h.alive()) return resolve();
              const inside = clips.map((c, i) => i).filter(i => now >= clips[i].start && now < clips[i].start + clips[i].length - .2);
              if (now >= cutAt || !inside.includes(view)) { const others = inside.filter(i => i !== view); if (others.length) choose(others[Math.floor(Math.random() * others.length)]); cutAt = now + 3 + Math.random() * 2; }
              const v = clips[view].video, k = Math.max(canvas.width / (v.videoWidth || 1), canvas.height / (v.videoHeight || 1)), w = v.videoWidth * k, t = v.videoHeight * k;
              pen.drawImage(v, (canvas.width - w) / 2, (canvas.height - t) / 2, w, t);
              button.lastChild.textContent = `Se face montajul… ${Math.round(now / length() * 100)}%`;
              requestAnimationFrame(paint);
            };
            paint();
          });
          player.record = null; playing = false; label();
          await new Promise(resolve => { recorder.onstop = resolve; recorder.stop(); });
          if (!h.alive() || !on) return;
          button.disabled = false; button.lastChild.textContent = "Fă montajul și salvează-l";
          const file = new File(parts, "montaj-vibesync." + (type.includes("mp4") ? "mp4" : "webm"), { type: (type || "video/webm").split(";")[0] });
          if (h.native?.on) return h.native.shareFile(file);
          if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: "Montaj VibeSync" }); return; } catch { /* se descarcă */ } }
          const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); h.toast("Montajul e salvat.");
        };
        playing = false; loop();
      }
      const choose = index => { view = index; clips.forEach((c, i) => { c.video.hidden = i !== view; }); h.body.querySelectorAll('[data-k="angle"]').forEach((x, i) => x.setAttribute("aria-pressed", String(i === view))); };
      h.act({ play: () => player.toggle(), again: () => { stop(); intro(); }, clean: b => player.clean(b.checked), montage: b => player.montage(b), angle: b => choose(Number(b.dataset.i)) });
      h.body.addEventListener("change", event => { if (event.target.dataset.kInput === "files") load(event.target.files); });
      h.body.addEventListener("input", event => { if (event.target.dataset.kInput === "seek") player.seek(Number(event.target.value)); });
      intro();
    } };
})();
