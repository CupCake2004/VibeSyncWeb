"use strict";

/* Harta vie (frontend/harta-vie.html): simulatorul de mulțime, pe un ecran mare, peste fotografia machetei (Three.js r170 din
   backend/harta/vendor). Fotografia stă dreaptă, ca un tablou; când te apropii, se înclină puțin. Trei moduri, fiecare cu o
   singură concluzie scrisă mare și cu legenda lui:
     1. Mulțimea: câți oameni sunt la fiecare scenă, oră cu oră, după program; opțional, lumini și sunet spațial după muzică;
     2. Locuri periculoase: pete în oameni/m² (galben de la 2, roșu de la 4,5) și scena spre care se poate trimite lumea;
     3. Un incident: apeși pe hartă, iar drumurile spre ieșiri, drumul echipei medicale și triangularea se recalculează.
   Adresa poate porni direct un mod și o oră: harta-vie.html?ora=22:45#danger, #incident. Tastele 1, 2, 3 schimbă modul, spațiul pornește seara.
   Calculele sunt în backend/trusa/nucleu.js. Mulțimea e simulată (1.500 de puncte); energia, sunetul, pozele și SOS-urile
   sunt reale când vin din Firebase. */
(() => {
  const T = globalThis.VibeSyncThree, K = vsKit, M = festivalModel, { spots, image } = festivalSpots, NIBIRU = M.festival === "nibiru";
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const STAGES = Object.keys(M.stages), START = M.minutes("19:00"), END = M.minutes("23:50"), PEOPLE = 60000, COUNT = 1500, EACH = PEOPLE / COUNT;
  const W = 192, H = 108.6, METERS = 6 / 1.086, ZONE = 9;   /* o unitate din scenă ≈ 5,5 m; zona închisă: 9% din înălțimea hărții */
  const GOOD = "#54e08a", WARN = "#ffb020", BAD = "#ff3b55", CYAN = "#67e5dc";
  const at = (x, y, up = 0) => new T.Vector3((x / 100 - .5) * W, up, (y / 100 - .5) * H), spot = (id, up = 0) => at(spots[id].x, spots[id].y, up);
  const state = { mode: "people", time: M.minutes(new URLSearchParams(location.search).get("ora") || "") || M.minutes(M.clock), play: false, sound: false, trail: false, incident: null, example: false, plan: null, found: null, reports: [], levels: [], sos: [], photos: {} };
  const shows = () => M.showsWith({}, null);
  let pull = {}, cells = [];
  document.documentElement.classList.toggle("is-nibiru", NIBIRU);

  /* ================= scena ================= */
  const canvas = $("hv-canvas"), holder = canvas.parentElement;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); }
  catch { holder.classList.add("no-3d"); holder.style.backgroundImage = `url(${image})`; $("hv-say").innerHTML = "<h2>Browserul nu pornește partea 3D</h2><p>Deschide pagina în Chrome sau Edge.</p>"; return; }
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 16 / 9, 1, 900);
  scene.background = new T.Color("#0b0a0d"); camera.up.set(0, 0, -1);
  const composer = new T.EffectComposer(renderer), bloom = new T.UnrealBloomPass(new T.Vector2(1, 1), .1, .5, .8);
  composer.renderTarget1.samples = composer.renderTarget2.samples = 4;
  composer.addPass(new T.RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new T.OutputPass());

  /* Fotografia machetei. `dark` și `gray` o sting în modurile 2 și 3, ca petele și drumurile să se vadă clar; `heat` e câți
     oameni sunt pe metru pătrat (0–8), desenat în culorile riscului, cu detaliile fotografiei dedesubt. */
  const HX = 192, HY = 108, heatNow = new Float32Array(HX * HY), heatNext = new Float32Array(HX * HY), heatData = new Uint8Array(HX * HY * 4);
  const heat = new T.DataTexture(heatData, HX, HY, T.RGBAFormat, T.UnsignedByteType); heat.minFilter = heat.magFilter = T.LinearFilter;
  const photo = new T.TextureLoader().load(image); photo.colorSpace = T.SRGBColorSpace; photo.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new T.ShaderMaterial({
    uniforms: { map: { value: photo }, heat: { value: heat }, heatOn: { value: 0 }, bass: { value: 0 }, dark: { value: .8 }, gray: { value: 0 },
      good: { value: new T.Color(GOOD) }, warn: { value: new T.Color(WARN) }, bad: { value: new T.Color(BAD) },
      stage: { value: STAGES.map(id => new T.Vector2(spots[id].x / 100 * W, spots[id].y / 100 * H)) }, power: { value: STAGES.map(() => 0) }, tint: { value: STAGES.map(id => new T.Color(spots[id].color)) },
      wave: { value: new T.Vector4(0, 0, -1, 0) }, waveTint: { value: new T.Color(BAD) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D map, heat; uniform float heatOn, bass, dark, gray; uniform vec3 good, warn, bad; uniform vec2 stage[6]; uniform float power[6]; uniform vec3 tint[6]; uniform vec4 wave; uniform vec3 waveTint; varying vec2 vUv;
      void main(){
        vec3 base = texture2D(map, vUv).rgb; vec2 p = vec2(vUv.x * ${W.toFixed(1)}, (1.0 - vUv.y) * ${H.toFixed(1)});
        float shine = dot(base, vec3(.3, .55, .15)); base = mix(base, vec3(shine), gray); vec3 light = vec3(dark);
        for (int i = 0; i < 6; i++) { float d = distance(p, stage[i]); light += tint[i] * power[i] * bass * 2.2 * exp(-d * d / 170.0) * (.3 + shine * 1.7); }
        vec3 color = base * light;
        float h = texture2D(heat, vUv).r * 8.0, a = smoothstep(.3, 1.0, h), b = smoothstep(1.75, 2.25, h), c = smoothstep(4.1, 4.6, h);
        color = mix(color, mix(mix(good, warn, b), bad, c) * (.3 + shine * 2.2), (a * .2 + b * .42 + c * .16) * heatOn);
        float ring = wave.z > 0.0 ? (1.0 - smoothstep(0.0, 2.6, abs(distance(p, wave.xy) - wave.z))) * wave.w : 0.0;
        gl_FragColor = vec4(color + waveTint * ring * .8, 1.0);
      }` });
  const floor = new T.Mesh(new T.PlaneGeometry(W, H), ground); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  function pulse(x, y, color) { if (!calm.matches) { ground.uniforms.waveTint.value.set(color); ground.uniforms.wave.value.set(x / 100 * W, y / 100 * H, .1, 1); } }

  /* Razele scenelor, în planul fotografiei: se aprind doar cu muzica pornită. */
  const beamGeometry = new T.CylinderGeometry(1.7, .12, 30, 18, 1, true); beamGeometry.translate(0, 15, 0); beamGeometry.rotateX(-Math.PI / 2);
  const beams = STAGES.flatMap((id, s) => Array.from({ length: 5 }, (_, i) => {
    const material = new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { tint: { value: new T.Color(spots[id].color) }, level: { value: 0 } },
      vertexShader: "varying float h; void main(){ h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 tint; uniform float level; varying float h; void main(){ gl_FragColor = vec4(tint, level * pow(clamp(1.0 - h, 0.0, 1.0), 1.7) * .4); }" });
    const mesh = new T.Mesh(beamGeometry, material); mesh.position.copy(at(spots[id].x, spots[id].y - 3, 2)); scene.add(mesh);
    return { mesh, material, id, s, i };
  }));

  /* Oamenii: puncte albe; cine merge spre altă scenă (sau spre ieșire) e colorat. */
  const people = Array.from({ length: COUNT }, () => ({ x: 50, y: 50, tx: 50, ty: 50, at: "", s: Math.random(), r: Math.random(), way: null }));
  const dotGeometry = new T.BufferGeometry(), dotPlace = new Float32Array(COUNT * 3), dotSeed = Float32Array.from(people, p => p.s), dotMove = new Float32Array(COUNT);
  dotGeometry.setAttribute("position", new T.BufferAttribute(dotPlace, 3)); dotGeometry.setAttribute("seed", new T.BufferAttribute(dotSeed, 1)); dotGeometry.setAttribute("moving", new T.BufferAttribute(dotMove, 1));
  const MOVE = NIBIRU ? "#c99bff" : "#b6ff3b";
  const dotMaterial = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, bass: { value: 0 }, size: { value: 1 }, alpha: { value: 1 }, tint: { value: new T.Color(MOVE) } },
    vertexShader: `attribute float seed, moving; uniform float time, bass, size; varying float m;
      void main(){ m = moving; vec3 p = position; p.z -= (1.0 - moving) * bass * 1.6 * abs(sin(time * 6.28 + seed * 2.2)) * (.4 + seed); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = size * (520.0 + 170.0 * seed + 260.0 * moving) / -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: "uniform vec3 tint; uniform float alpha; varying float m; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(mix(vec3(1.0), tint, m) * (1.0 - smoothstep(.26, .4, d)), (1.0 - smoothstep(.4, .5, d)) * alpha * (.82 + .18 * m)); }" });
  const crowdPoints = new T.Points(dotGeometry, dotMaterial); crowdPoints.frustumCulled = false; crowdPoints.renderOrder = 5; scene.add(crowdPoints);

  const extra = new T.Group(), chaos = new T.Group(), trail = new T.Group(); scene.add(extra, chaos, trail);
  const empty = group => { for (const item of [...group.children]) { group.remove(item); item.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); } };
  const disc = (place, inner, outer, color, opacity) => { const m = new T.Mesh(new T.RingGeometry(inner, outer, 72), new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.copy(place); return m; };

  /* Un drum: bandă lată, cu săgeți care curg spre capăt. Două drumuri spre aceeași ieșire se suprapun fără dungi (săgețile
     se numără de la ieșire înapoi, iar culorile se amestecă după maxim). */
  const dashes = [];
  function road(points, color, width, { speed = 1, over = false } = {}) {
    if (points.length < 2) return null;
    const place = new Float32Array(points.length * 6), uv = new Float32Array(points.length * 4), index = []; let left = 0;
    for (let i = points.length - 1; i >= 0; i--) {
      if (i < points.length - 1) left += points[i].distanceTo(points[i + 1]);
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * width, nz = dx / l * width, up = over ? .8 : .5;
      place.set([points[i].x + nx, up, points[i].z + nz, points[i].x - nx, up, points[i].z - nz], i * 6); uv.set([left, -1, left, 1], i * 4);
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    }
    const geometry = new T.BufferGeometry(); geometry.setAttribute("position", new T.BufferAttribute(place, 3)); geometry.setAttribute("uv", new T.BufferAttribute(uv, 2)); geometry.setIndex(index);
    const material = new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, uniforms: { tint: { value: new T.Color(color) }, time: { value: 0 }, width: { value: width } },
      ...(over ? {} : { blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor }),
      vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 tint; uniform float time, width; varying vec2 v; void main(){ float side = abs(v.y), edge = 1.0 - smoothstep(.78, 1.0, side), f = fract((v.x - side * width) / 5.0 + time); float arrow = smoothstep(.0, .1, f) * (1.0 - smoothstep(.45, .55, f)); gl_FragColor = vec4(tint * (.38 + .62 * arrow) * edge, edge); }` });
    material.speed = speed; dashes.push(material);
    const mesh = new T.Mesh(geometry, material); mesh.renderOrder = over ? 3 : 2; mesh.frustumCulled = false; return mesh;
  }

  /* ---------- drumurile, desenate pe aleile din fotografie ----------
     nucleu.js lucrează cu linii drepte între locuri; aici fiecare legătură primește punctele aleii ei (x, y în % din
     fotografie), iar zona închisă e ocolită pe margine. */
  const DOOR = { gate: { x: 88.5, y: 77.5 }, fun: { x: 13.3, y: 18.5 } };
  const VIA = { "main-arena": [[35, 76.5], [45, 77.5]], "arena-neon": [[60, 76], [66, 77.5]], "arena-orbit": [[55, 53], [60, 50]], "orbit-neon": [[64, 54], [65, 63]], "fashion-deck": [[72, 28]], "fashion-beach": [[77, 40], [82, 48]], "deck-beach": [[80, 32], [84, 42]],
    "neon-aidEast": [[68, 77.5], [79, 76]], "aidEast-gate": [[84, 74]], "neon-gate": [[69, 77.5], [80, 78]], "beach-gate": [[86, 58], [87.5, 69]], "aidWest-fun": [[12.5, 30]], "main-aidWest": NIBIRU ? [[25, 50], [13.5, 47]] : [[27, 50], [21, 38]],
    ...(NIBIRU
      ? { "main-chevron": [[35, 75], [38, 62], [28.8, 47.7], [26.4, 34.5]], "chevron-fun": [[17.5, 26]], "chevron-food": [[26.4, 34.5], [28, 30]], "chevron-arena": [[26.4, 34.5], [28.8, 47.7], [42.7, 57.4], [46, 64], [47, 76.5]], "food-fun": [[28, 21.5], [20, 20.5]], "food-orbit": [[45.5, 34], [49.5, 44], [57, 50]], "food-arena": [[45.5, 34], [46, 60], [47, 76.5]], "food-deck": [[45.5, 31], [48, 22.5], [66, 22.5], [73, 25]] }
      : { "main-chevron": [[35, 75], [38, 62], [30, 55.5], [34, 47]], "chevron-fun": [[30, 33], [25, 21]], "chevron-food": [[44, 41], [46, 33.5], [50, 30]], "chevron-arena": [[43, 46], [46, 58], [47, 76.5]], "food-fun": [[47, 23], [30, 21.5]], "food-arena": [[47, 36], [46, 60], [47, 76.5]], "food-deck": [[62, 24], [72, 25]] }) };
  function alley(ids, end) {
    const dots = [], via = (a, b) => VIA[a + "-" + b] || [...(VIA[b + "-" + a] || [])].reverse();
    ids.forEach((id, i) => {
      const next = ids[i + 1], before = ids[i - 1], inner = before && next && via(before, id).length && via(id, next).length;
      if (i === ids.length - 1 && end) dots.push(end.clone()); else if (i === ids.length - 1 && DOOR[id]) dots.push(at(DOOR[id].x, DOOR[id].y)); else if (!inner) dots.push(spot(id));
      if (next) dots.push(...via(id, next).map(([x, y]) => at(x, y)));
    });
    const clean = dots.filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > 1); if (clean.length < 2) return clean;
    const curve = new T.CatmullRomCurve3(clean, false, "catmullrom", .22); return curve.getSpacedPoints(Math.max(8, Math.round(curve.getLength() / 1.3)));
  }
  function around(points, center, radius) {
    const inside = points.map(p => p.distanceTo(center) < radius), out = [];
    for (let i = 0; i < points.length; i++) {
      if (!inside[i]) { out.push(points[i]); continue; }
      let j = i; while (j + 1 < points.length && inside[j + 1]) j++;
      if (!i || j === points.length - 1) { out.push(...points.slice(i, j + 1)); i = j; continue; }   /* cine e în zonă pleacă din ea */
      const a = points[i - 1], b = points[j + 1], from = Math.atan2(a.z - center.z, a.x - center.x), turn = ((Math.atan2(b.z - center.z, b.x - center.x) - from) % 6.2832 + 9.4248) % 6.2832 - 3.1416, steps = Math.max(4, Math.round(Math.abs(turn) * radius / 1.3));
      for (let k = 0; k <= steps; k++) { const angle = from + turn * k / steps; out.push(new T.Vector3(center.x + Math.cos(angle) * radius, 0, center.z + Math.sin(angle) * radius)); }
      i = j;
    }
    return out.filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > .4);
  }
  const tape = points => { let total = 0; const along = points.map((p, i) => i ? (total += p.distanceTo(points[i - 1])) : 0); return { points, along, total }; };

  /* ---------- camera: tragi ca să te miști, rotița sau două degete ca să te apropii ---------- */
  const view = { look: new T.Vector3(), dist: 0, to: null }, half = Math.tan(19 * Math.PI / 180);
  const whole = () => Math.min(H / 2 / half, W / 2 / half / camera.aspect) * .985;
  function limit() {
    const far = whole(); view.dist = K.clamp(view.dist || far, far * .3, far);
    const h = view.dist * half, w = h * camera.aspect, x = Math.max(0, W / 2 - w), z = Math.max(0, H / 2 - h); view.look.x = K.clamp(view.look.x, -x, x); view.look.z = K.clamp(view.look.z, -z, z);
    $("hv-home").hidden = view.dist > far * .97;
  }
  function placeCamera(gone = 0) {
    if (view.to) { const k = calm.matches ? 1 : 1 - Math.exp(-gone * 4.5); view.look.lerp(view.to.look, k); view.dist += (view.to.dist - view.dist) * k; if (view.look.distanceTo(view.to.look) < .2 && Math.abs(view.dist - view.to.dist) < .3) view.to = null; limit(); }
    const tilt = .5 * (1 - view.dist / whole());
    camera.position.set(view.look.x, Math.cos(tilt) * view.dist, view.look.z + Math.sin(tilt) * view.dist); camera.lookAt(view.look);
  }
  const flyTo = id => { view.to = id ? { look: spot(id), dist: whole() * .42 } : { look: new T.Vector3(), dist: whole() }; };
  const fingers = new Map(); let drag = 0, pinch = 0;
  canvas.addEventListener("pointerdown", e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); drag = 0; pinch = 0; });
  canvas.addEventListener("pointermove", e => {
    const before = fingers.get(e.pointerId); if (!before) return;
    const dx = e.clientX - before[0], dy = e.clientY - before[1]; fingers.set(e.pointerId, [e.clientX, e.clientY]); drag += Math.abs(dx) + Math.abs(dy);
    if (drag > 6) view.to = null;
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.dist *= pinch / d; pinch = d; }
    else if (drag > 6) { const unit = view.dist * half * 2 / canvas.clientHeight; view.look.x -= dx * unit; view.look.z -= dy * unit; }
    limit();
  });
  const release = e => { const tap = drag < 6 && fingers.size === 1 && e.type === "pointerup"; fingers.delete(e.pointerId); pinch = 0; if (tap) press(e); };
  canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release); canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("wheel", e => { e.preventDefault(); view.to = null; const under = pointAt(e), step = 1 + Math.sign(e.deltaY) * .09; if (under && step < 1) view.look.lerp(under, .09); view.dist *= step; limit(); }, { passive: false });
  const ray = new T.Raycaster();
  function pointAt(event) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2), camera);
    return ray.intersectObject(floor)[0]?.point.setY(0);
  }
  function press(event) {
    const hit = state.mode === "incident" && pointAt(event); if (!hit) return;
    state.example = false; incident({ x: (hit.x / W + .5) * 100, y: (hit.z / H + .5) * 100 });
  }

  /* ---------- etichetele de pe hartă: doar nume și numere ---------- */
  const labels = new Map(), layer = $("hv-labels");
  function tag(key, x, y, style, name, text = "", onclick = null) {
    let item = labels.get(key);
    if (!item) { const b = document.createElement("button"); b.type = "button"; b.innerHTML = "<span><b></b><small></small></span>"; layer.append(b); item = { b }; labels.set(key, item); }
    item.b.className = "hv-label " + style; item.b.onclick = onclick; item.b.tabIndex = onclick ? 0 : -1; item.place = at(x, y); item.used = true;
    const title = item.b.querySelector("b"), small = item.b.querySelector("small"); if (title.textContent !== name) title.textContent = name; if (small.textContent !== text) small.textContent = text; small.hidden = !text;
  }
  function paintLabels() {
    for (const item of labels.values()) item.used = false;
    const crowd = peopleBySpot(), top = fullest();
    for (const id of STAGES) {
      const { x, y, name } = spots[id], n = crowd[id], dense = densityAt(id), fly = () => flyTo(id);
      if (state.mode === "people") tag(id, x, y - 9, id === top ? "is-top" : n < 3000 ? "is-quiet" : "", name, n < 3000 ? "" : men(n), fly);
      else if (state.mode === "danger") tag(id, x, y - 9, dense >= 4.5 ? "is-bad is-top" : dense >= 2 ? "is-warn" : "is-quiet", name, dense >= 4.5 ? "Prea plin" : dense >= 2 ? "Înghesuială" : "", fly);
      else tag(id, x, y - 5, "is-quiet", name, "", fly);
    }
    if (state.mode === "incident" && state.plan) {
      const { plan, incident: place } = state;
      tag("incident", place.x, place.y, "is-bad is-top", "Incident");
      for (const id of K.EXITS) if (plan.load[id]) tag("exit:" + id, DOOR[id].x + (id === "gate" ? -1 : 3), DOOR[id].y + (id === "gate" ? 7.5 : -8), "is-good is-top", "Ieșire", men(plan.load[id]));
      if (plan.medic) tag("medic", spots[plan.medic.from].x, spots[plan.medic.from].y - 5, "is-medic", "Echipa medicală", mins(plan.medic.minutes));
    }
    for (const [key, item] of labels) if (!item.used && !key.startsWith("photo:")) { item.b.remove(); labels.delete(key); }
  }
  const projected = new T.Vector3();
  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const { b, place } of labels.values()) {
      projected.copy(place).project(camera);
      const out = Math.abs(projected.x) > 1.02 || Math.abs(projected.y) > 1.04; b.style.visibility = out ? "hidden" : "visible"; if (out) continue;
      const sideX = b.offsetWidth / 2 + 6, sideY = b.offsetHeight / 2 + 6;   /* eticheta nu iese din ramă */
      b.style.transform = `translate(-50%, -50%) translate(${K.clamp((projected.x + 1) / 2 * w, sideX, w - sideX).toFixed(1)}px, ${K.clamp((1 - projected.y) / 2 * h, sideY, h - sideY).toFixed(1)}px)`;
    }
  }

  /* ================= datele ================= */
  function crowdAt(minute) {
    const pulls = K.pullAt(M.timeAt(minute), shows(), spots, M.minutes), list = K.crowd(COUNT, pulls, spots, M.festival);
    return { pulls, list, cells: K.hexGrid(list, { people: EACH }) };
  }
  function setTime(value, jump = false) {
    state.time = K.clamp(Math.round(value), START, END);
    const now = crowdAt(state.time); pull = now.pulls; cells = now.cells;
    now.list.forEach((p, i) => { Object.assign(people[i], { tx: p.x, ty: p.y, at: p.at }); if (jump || calm.matches) Object.assign(people[i], { x: p.x, y: p.y }); });
    paintHeat(); if (state.incident) incident(state.incident, true); else paintPanel();
  }
  /* Fiecare celulă din grilă devine o pată rotundă; unde se ating, rămâne valoarea mai mare. */
  function paintHeat() {
    heatNext.fill(0); const r = 2.4 / 100 * HY, reach = r * 2.1;
    for (const c of cells) {
      const cx = c.x / 100 * HX, cy = (1 - c.y / 100) * HY;
      for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(HY - 1, cy + reach); y++) for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(HX - 1, cx + reach); x++) {
        const k = K.clamp(1 - (Math.hypot(x + .5 - cx, y + .5 - cy) / r - .75) / 1.35, 0, 1), value = c.density * k * k * (3 - 2 * k), i = y * HX + x; if (value > heatNext[i]) heatNext[i] = value;
      }
    }
  }
  const densityAt = id => Math.max(0, ...cells.filter(c => K.span(c, spots[id]) < 7).map(c => c.density));
  const recent = (list, key, value, minutes) => list.filter(r => r[key] === value && Date.now() - r.at < minutes * 60e3);
  const average = (list, key) => list.length ? list.reduce((sum, r) => sum + r[key], 0) / list.length : null;
  /* Crowd Vibe Score pe scenă, arătat doar când telefoanele de acolo trimit mișcare sau sunet. */
  function vibe(id) {
    const moves = recent(state.reports, "stage", id, 15), sounds = recent(state.levels, "spot", id, 30);
    return { phones: moves.length + sounds.length, score: K.vibeScore({ density: densityAt(id), motion: moves.length ? average(moves, "value") * .11 : null, db: average(sounds, "level") }) };
  }
  function peopleBySpot() {
    const total = Object.values(pull).reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(Object.entries(pull).filter(([id]) => ["stage", "food"].includes(spots[id].kind)).map(([id, v]) => [id, Math.round(v / total * PEOPLE / 100) * 100]));
  }
  const fullest = () => STAGES.reduce((best, id) => (pull[id] || 0) > (pull[best] || 0) ? id : best);
  const liveShows = () => shows().filter(show => show.status !== "cancelled" && M.minutes(show.start) <= state.time && state.time < M.minutes(show.end));
  const nearestSpot = (place, ids) => ids.reduce((best, id) => K.span(place, spots[id]) < K.span(place, spots[best]) ? id : best);
  /* Cât de plin e cel mai plin loc, din 5 în 5 minute: colorează bara de timp și găsește ora cea mai aglomerată. */
  let night = null;
  const wholeNight = () => night ||= Array.from({ length: Math.floor((END - START) / 5) + 1 }, (_, i) => ({ t: START + i * 5, density: Math.max(...crowdAt(START + i * 5).cells.map(c => c.density)) }));

  /* ---------- incidentul ---------- */
  const SEA = { lat: 43.9478, lon: 28.6336 }, geo = p => ({ lat: SEA.lat + p.z * METERS / 110540, lon: SEA.lon + p.x * METERS / (111320 * Math.cos(SEA.lat * Math.PI / 180)) });
  /* Triangularea demonstrativă: 4–8 telefoane virtuale, la 5–15 m de incident (mai multe unde e lume mai multă), măsoară
     distanța cu o eroare de 1 m plus 12% din ea, iar K.locate (WLS + Kalman extins) calculează locul. */
  function triangulate(place) {
    const target = at(place.x, place.y), crowd = Math.max(0, ...cells.filter(c => K.span(c, place) < 4).map(c => c.density)), noise = s => s * (Math.random() + Math.random() + Math.random() - 1.5) * 1.6;
    const count = K.clamp(Math.round(4 + crowd), 4, 8);
    const near = Array.from({ length: count }, (_, i) => { const angle = (i + Math.random() * .6) / count * 6.283, d = (5 + Math.random() * 10) / METERS; return { v: target.clone().add(new T.Vector3(Math.cos(angle) * d, 0, Math.sin(angle) * d)), d }; });
    const rounds = Array.from({ length: 8 }, () => near.map(p => ({ ...geo(p.v), accuracy: 2, distance: Math.max(.4, p.d * METERS + noise(1 + p.d * METERS * .12)) })));
    const found = K.locate(rounds);
    return found && { near, error: K.distance(found, geo(target)), phones: near.length };
  }
  function incident(place, keep = false) {
    state.incident = place; state.plan = K.evacuate(spots, peopleBySpot(), place, { cells, radius: ZONE });
    if (!keep) { state.found = triangulate(place); pulse(place.x, place.y, BAD); }
    drawChaos(); paintPanel();
  }
  function clearIncident() { state.incident = state.plan = state.found = null; drawChaos(); }
  function drawChaos() {
    empty(chaos); dashes.length = 0; for (const p of people) p.way = null; drawTrail(); if (state.sound || state.sos.length) drawSos();
    if (!state.incident) return;
    const center = at(state.incident.x, state.incident.y), r = ZONE * 1.086, ways = {};
    for (const item of state.plan.routes) if (item.path) {
      const points = around(alley(item.path), center, r + 2.2), mesh = road(points, GOOD, .95 + item.people / 45000); if (!mesh) continue;
      chaos.add(mesh); ways[item.from] = tape(points);
    }
    for (const p of people) p.way = ways[p.at] || null;
    chaos.add(disc(center.clone().setY(.6), 0, r, BAD, .3), disc(center.clone().setY(.65), r - .7, r, "#ff8494", 1));
    for (const { v } of state.found?.near || []) chaos.add(disc(v.clone().setY(.7), 0, .75, CYAN, 1));
    if (state.plan.medic) { const mesh = road(alley(state.plan.medic.path, center), "#ffffff", 1, { speed: 2, over: true }); if (mesh) chaos.add(mesh); }
  }
  /* SOS-urile adevărate (doar pentru contul de organizator): locul, plus drumul echipei care ocolește zonele roșii. */
  function drawSos() {
    empty(extra);
    if (state.sound) for (const s of soundRows()) { const color = s.score >= 70 ? GOOD : s.score >= 45 ? WARN : BAD; extra.add(disc(spot(s.id, .9), 0, 5 + s.score / 16, color, .35), disc(spot(s.id, .95), 4.5 + s.score / 16, 5 + s.score / 16, color, .95)); }
    for (const s of state.sos) { if (!spots[s.spot]) continue; extra.add(disc(spot(s.spot, 1), 2.6, 3.4, BAD, 1)); const m = K.medicRoute(spots, spots[s.spot], cells), mesh = m && road(alley(m.path, spot(s.spot)), "#ffffff", .9, { speed: 2, over: true }); if (mesh) extra.add(mesh); }
  }
  const soundRows = () => Object.keys(spots).map(id => ({ id, list: recent(state.levels, "spot", id, 45) })).filter(r => r.list.length).map(r => ({ id: r.id, score: Math.round(average(r.list, "score")), n: r.list.length })).sort((a, b) => b.score - a.score);

  /* ---------- traseul tău și pozele ---------- */
  const myTrail = () => { try { return (JSON.parse(localStorage.getItem("vibesync-drum-v1"))?.here || []).filter(p => spots[p.s]).slice(-40); } catch { return []; } };
  function drawTrail() {
    empty(trail); for (const [key, { b }] of labels) if (key.startsWith("photo:")) { b.remove(); labels.delete(key); }
    if (!state.trail || state.mode !== "people") return;
    const stops = myTrail().map(p => spot(p.s)).filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > 1);
    const mesh = stops.length > 1 && road(new T.CatmullRomCurve3(stops, false, "catmullrom", .15).getSpacedPoints(stops.length * 30), "#e3c4ff", .8, { speed: .8, over: true }); if (mesh) trail.add(mesh);
    for (const [id, list] of Object.entries(state.photos)) { if (!spots[id]) continue; const b = document.createElement("div"); b.className = "hv-label hv-photo"; b.innerHTML = list.slice(0, 3).map(p => `<img src="${esc(p)}" alt="" loading="lazy">`).join(""); layer.append(b); labels.set("photo:" + id, { b, place: at(spots[id].x, spots[id].y + 5) }); }
  }
  function trailText() {
    const path = myTrail(); let length = 0; for (let i = 1; i < path.length; i++) length += K.span(spots[path[i - 1].s], spots[path[i].s]) * 6;
    const count = Object.values(state.photos).reduce((n, l) => n + l.length, 0);
    return path.length ? `${path.length} opriri, aproximativ ${K.metersText(length)} între ele. ${count} poze din Amintiri pe hartă.` : `Niciun traseu pe acest dispozitiv: apasă „Sunt aici” pe harta din telefon. ${count} poze din Amintiri pe hartă.`;
  }

  /* ================= sunetul spațial ================= */
  const audio = { kind: "", bass: 0, high: 0, stop: () => {}, move: () => {}, read: null };
  /* O buclă de 2 secunde pentru fiecare scenă, făcută din formule: tobă, bas pe nota ei, hi-hat. */
  function loopBuffer(context, index) {
    const rate = context.sampleRate, buffer = context.createBuffer(1, rate * 2, rate), out = buffer.getChannelData(0), note = [55, 73.4, 65.4, 82.4, 61.7, 98][index];
    for (let i = 0; i < out.length; i++) {
      const t = i / rate, beat = t % .5, half = (t + .25) % .5, step = Math.floor(t * 4) % 8;
      const kick = Math.sin(2 * Math.PI * (48 * beat + 9 * (1 - Math.exp(-beat * 28)))) * Math.exp(-beat * 9);
      const bassline = Math.sin(2 * Math.PI * note * [1, 1, 1.5, 1, 1.334, 1, 1.5, 2][step] * t) * Math.min(1, beat * 14) * .35;
      const hat = (Math.random() * 2 - 1) * Math.exp(-half * 70) * .16;
      out[i] = (kick * .8 + bassline + hat) * .6;
    }
    return buffer;
  }
  async function sound(kind, file) {
    audio.stop(); Object.assign(audio, { stop: () => {}, move: () => {}, read: null, kind: "" });
    if (!kind || kind === "off") return paintSound();
    const context = new (window.AudioContext || window.webkitAudioContext)(), analyser = context.createAnalyser(), data = new Uint8Array(1024), stops = [], sources = [];
    analyser.fftSize = 2048; analyser.smoothingTimeConstant = .7;
    const panner = place => { const p = new PannerNode(context, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 26, rolloffFactor: 1.5, positionX: place.x, positionY: place.y, positionZ: place.z }); p.connect(analyser); return p; };
    if (kind === "mic") {
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
      catch { context.close(); $("hv-note").textContent = "Nu am voie la microfon. Dă-i voie din bara browserului."; return paintSound(); }
      context.createMediaStreamSource(stream).connect(analyser); stops.push(() => stream.getTracks().forEach(track => track.stop()));   /* doar ascultă, nu redă */
    } else {
      analyser.connect(context.destination);
      if (kind === "demo") STAGES.forEach((id, i) => { const source = context.createBufferSource(), gain = context.createGain(); source.buffer = loopBuffer(context, i); source.loop = true; source.connect(gain).connect(panner(spot(id, 4))); source.start(); sources.push({ id, gain }); stops.push(() => source.stop()); });
      else {
        /* Piesa se aude din scena spre care te uiți (sau din cea principală). */
        const player = new Audio(URL.createObjectURL(file)); player.loop = true; const place = panner(spot(nearestStage(), 4));
        context.createMediaElementSource(player).connect(place); await player.play().catch(() => {}); stops.push(() => { player.pause(); URL.revokeObjectURL(player.src); });
      }
    }
    await context.resume().catch(() => {});
    const ear = context.listener, forward = new T.Vector3();
    Object.assign(audio, { kind, stop: () => { stops.forEach(fn => { try { fn(); } catch { /* deja oprit */ } }); context.close().catch(() => {}); },
      read: () => { analyser.getByteFrequencyData(data); return { bass: K.bandLevel(data, context.sampleRate, 2048, 35, 140) / 255, high: K.bandLevel(data, context.sampleRate, 2048, 1500, 7000) / 255 }; },
      move: () => {
        camera.getWorldDirection(forward); const p = camera.position;
        if (ear.positionX) { ear.positionX.value = p.x; ear.positionY.value = p.y; ear.positionZ.value = p.z; ear.forwardX.value = forward.x; ear.forwardY.value = forward.y; ear.forwardZ.value = forward.z; } else { ear.setPosition(p.x, p.y, p.z); ear.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0); }
        for (const s of sources) s.gain.gain.value += (K.clamp((pull[s.id] || 0) / 2.4, 0, 1) - s.gain.gain.value) * .05;
      } });
    $("hv-note").textContent = kind === "mic" ? "Lumina urmează sala. Nimic nu se înregistrează." : "Apasă pe numele unei scene ca să te apropii: se aude mai tare.";
    paintSound();
  }
  const nearestStage = () => STAGES.map(id => [id, spot(id).distanceTo(view.look)]).sort((a, b) => a[1] - b[1])[0][0];
  function paintSound() { document.querySelectorAll("[data-sound]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.sound === audio.kind))); $("hv-music").setAttribute("aria-pressed", String(Boolean(audio.kind))); $("hv-music").textContent = audio.kind ? "Stinge luminile și muzica" : "Aprinde luminile pe muzică"; }

  /* ================= cadrul ================= */
  const LOOK = { people: { dark: .82, gray: 0, heatOn: 0, alpha: 1 }, danger: { dark: .45, gray: .6, heatOn: 1, alpha: 0 }, incident: { dark: .46, gray: .35, heatOn: 0, alpha: 1 } };
  let before = performance.now(), width = 0, height = 0;
  function resize() {
    const w = holder.clientWidth, h = holder.clientHeight; if (!w || !h || (w === width && h === height)) return;
    const full = !width || view.dist > whole() * .97;
    width = w; height = h; const ratio = Math.min(2, devicePixelRatio || 1);
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix(); dotMaterial.uniforms.size.value = ratio * Math.max(.75, h / 620); if (full) view.dist = whole(); limit();
  }
  const along = new T.Vector3();
  /* Locul unui om care iese: pleacă din mulțime, intră pe drum și merge până la ieșire; apoi pornește altul în locul lui. */
  function walk(p, t) {
    const { points, along: marks, total } = p.way, rest = 26, s = (t * 9 + p.r / .45 * (total + rest)) % (total + rest) - rest;
    if (s <= 0) return false;
    let low = 0, high = marks.length - 1; while (high - low > 1) { const mid = (low + high) >> 1; if (marks[mid] <= s) low = mid; else high = mid; }
    const a = points[low], b = points[high], k = K.clamp((s - marks[low]) / (marks[high] - marks[low] || 1), 0, 1), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, off = (p.s - .5) * 2, join = K.clamp(s / 9, 0, 1);
    along.set(a.x + dx * k - dz / l * off, 0, a.z + dz * k + dx / l * off); along.x += ((p.x / 100 - .5) * W - along.x) * (1 - join); along.z += ((p.y / 100 - .5) * H - along.z) * (1 - join);
    return true;
  }
  function frame(now) {
    const gone = (now - before) / 1000, dt = Math.min(.05, gone); before = now;
    const heard = audio.read?.() || { bass: 0, high: 0 };
    /* Lumina coboară lin după fiecare bătaie: pulsează, nu clipește. */
    audio.bass = Math.max(heard.bass, audio.bass * .93); audio.high += (heard.high - audio.high) * .15; audio.move();
    const on = Boolean(audio.kind), bass = on ? audio.bass : 0, t = now / 1000, u = ground.uniforms, look = LOOK[state.mode], ease = calm.matches ? 1 : 1 - Math.exp(-gone * 6);
    for (const key of ["dark", "gray", "heatOn"]) u[key].value += (look[key] - u[key].value) * ease;
    dotMaterial.uniforms.alpha.value += (look.alpha - dotMaterial.uniforms.alpha.value) * ease; crowdPoints.visible = dotMaterial.uniforms.alpha.value > .02;
    if (u.heatOn.value > .01) { for (let i = 0; i < heatNow.length; i++) { heatNow[i] += (heatNext[i] - heatNow[i]) * ease; heatData[i * 4] = Math.min(255, heatNow[i] * 31.9); } heat.needsUpdate = true; }
    u.bass.value = bass; STAGES.forEach((id, i) => { u.power.value[i] = K.clamp((pull[id] || 0) / 2.4, 0, 1); });
    const wave = u.wave.value; if (wave.z > 0) { wave.z += dt * 46; wave.w = Math.max(0, 1 - wave.z / 70); if (!wave.w) wave.z = -1; }
    for (const b of beams) {
      const power = K.clamp((pull[b.id] || 0) / 2.4, 0, 1), sway = calm.matches ? 0 : t;
      b.mesh.visible = on && power > .1; b.material.uniforms.level.value = power * (.25 + .8 * audio.high + .6 * audio.bass); b.mesh.rotation.y = (2 - b.i) * .3 + Math.sin(sway * .8 + b.i * 1.9 + b.s * 2) * .2;
    }
    const exits = state.mode === "incident";
    for (let i = 0; i < COUNT; i++) {
      const p = people[i], dx = p.tx - p.x, dy = p.ty - p.y, far = Math.hypot(dx * 1.77, dy), o = i * 3;
      if (far > .05) { const speed = Math.min(far, (3.2 + p.s * 3.6) * dt * (state.play ? 2.6 : 1.4)); p.x += dx / far * speed; p.y += dy / far * speed; }
      if (exits && p.way && p.r < .45 && !calm.matches && walk(p, t)) { dotMove[i] = 1; dotPlace[o] = along.x; dotPlace[o + 2] = along.z; }
      else { dotMove[i] = exits ? 0 : K.clamp(far / 2.5, 0, 1); dotPlace[o] = (p.x / 100 - .5) * W; dotPlace[o + 2] = (p.y / 100 - .5) * H; }
      dotPlace[o + 1] = 1;
    }
    dotGeometry.attributes.position.needsUpdate = dotGeometry.attributes.moving.needsUpdate = true;
    dotMaterial.uniforms.time.value = t; dotMaterial.uniforms.bass.value = bass;
    if (!calm.matches) for (const d of dashes) d.uniforms.time.value += dt * d.speed;
    bloom.strength = .06 + bass * .45;
    placeCamera(gone); composer.render(); placeLabels();
    if (!document.hidden) requestAnimationFrame(frame);
  }

  /* ================= textele ================= */
  const number = value => Math.round(value).toLocaleString("ro-RO"), de = n => n % 100 === 0 || n % 100 >= 20 ? "de " : "";
  const men = n => `${number(n)} ${de(n)}oameni`, mins = n => n === 1 ? "1 minut" : `${n} ${de(n)}minute`, per = value => value.toFixed(1).replace(".", ",");
  const key = (sign, text, small = "") => `<li><i ${sign}></i><div>${text}${small ? `<small>${small}</small>` : ""}</div></li>`;
  const list = $("hv-list"), put = (node, html) => { if (node.dataset.html !== html) { node.dataset.html = html; node.innerHTML = html; } };

  function paintPeople() {
    const crowd = peopleBySpot(), live = liveShows(), top = fullest(), show = live.find(s => s.stage === top), most = Math.max(...STAGES.map(id => crowd[id]));
    put($("hv-say"), `<h2>La ${M.timeAt(state.time)}, cei mai mulți oameni sunt la ${esc(spots[top].name)}</h2><p>${show ? `Cântă <b translate="no">${esc(show.name)}</b>, până la ${show.end}.` : "Publicul se adună pentru concertul următor."}</p>`);
    if (!list.querySelector(".hv-stages")) list.innerHTML = `<ul class="hv-stages">${STAGES.map(id => `<li data-id="${id}"><b>${esc(spots[id].name)}<small></small></b><strong></strong><u></u><em hidden></em></li>`).join("")}</ul>`;
    const order = [...STAGES].sort((a, b) => crowd[b] - crowd[a]);
    for (const row of list.querySelectorAll("li")) {
      const id = row.dataset.id, score = vibe(id); row.style.order = order.indexOf(id); row.style.setProperty("--w", crowd[id] / most * 100);
      const artist = live.find(s => s.stage === id)?.name, small = row.querySelector("small"); small.translate = !artist; small.textContent = artist || "pauză"; row.querySelector("strong").textContent = number(crowd[id]);
      const em = row.querySelector("em"); em.hidden = !score.phones; if (score.phones) em.textContent = `Atmosferă ${score.score} din 100, de la ${score.phones === 1 ? "1 telefon" : score.phones + " telefoane"}`;
    }
    put($("hv-legend"), `<h3>Ce vezi pe hartă</h3><ul class="hv-key is-small">${key('class="k-dot" style="--c:#fff"', `1 punct = ${EACH} de oameni`)}${key(`class="k-dot" style="--c:${MOVE}"`, "Colorat = merg spre altă scenă")}</ul>`);
  }
  /* Un metru pătrat cu oamenii din el: așa se înțelege ce înseamnă 2 sau 4,5 oameni/m². */
  const SCALE = [[BAD, [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]], "Roșu: pericol", "Peste 4,5 oameni. Nu te mai poți mișca singur."], [WARN, [[28, 30], [72, 30], [50, 72]], "Galben: înghesuială", "Între 2 și 4,5 oameni. Se merge greu."], [GOOD, [[50, 50]], "Verde: e loc", "Sub 2 oameni. Te miști ușor."]];
  function paintDanger() {
    const rows = STAGES.map(id => ({ id, d: densityAt(id) })).sort((a, b) => b.d - a.d), red = rows.filter(r => r.d >= 4.5), amber = rows.filter(r => r.d >= 2 && r.d < 4.5), name = r => esc(spots[r.id].name);
    const worst = wholeNight().reduce((a, b) => b.density > a.density + .05 ? b : a), later = Math.abs(worst.t - state.time) > 4 && worst.density > rows[0].d + .3;
    const live = new Set(liveShows().map(s => s.stage)), free = rows.filter(r => r.d < 2 && r.id !== rows[0].id).sort((a, b) => live.has(b.id) - live.has(a.id) || K.span(spots[a.id], spots[rows[0].id]) - K.span(spots[b.id], spots[rows[0].id]))[0];
    const advice = free ? ` Organizatorul poate trimite lumea spre <b>${name(free)}</b>, unde e loc.` : "";
    put($("hv-say"), (red.length ? `<h2>Pericol la ${red.map(name).join(" și la ")}</h2><p><b>${per(red[0].d)} oameni pe metru pătrat</b>, la ${M.timeAt(state.time)}.${advice}</p>`
      : amber.length ? `<h2>Niciun pericol la ${M.timeAt(state.time)}, dar e înghesuială la ${name(amber[0])}</h2><p><b>${per(amber[0].d)} oameni pe metru pătrat.</b>${advice}</p>`
      : `<h2>La ${M.timeAt(state.time)} e loc peste tot</h2><p>Niciun loc nu trece de 2 oameni pe metru pătrat.</p>`)
      + (later ? `<button type="button" id="hv-worst">Vezi ora cea mai aglomerată: ${M.timeAt(worst.t)}</button>` : ""));
    if ($("hv-worst")) $("hv-worst").onclick = () => { state.play = false; paintPlay(); setTime(worst.t); };
    put($("hv-legend"), `<h3>Câți oameni stau pe un metru pătrat</h3><ul class="hv-key">${SCALE.map(([color, dots, text, small]) => `<li><i class="k-square" style="--c:${color}">${dots.map(([x, y]) => `<u style="left:${x}%;top:${y}%"></u>`).join("")}</i><div><b>${text}</b><small>${small}</small></div></li>`).join("")}</ul>`);
  }
  const EXIT = { gate: "poarta din dreapta", fun: "poarta din stânga" };
  function paintIncident() {
    const plan = state.plan; if (!plan) return;
    const near = spots[nearestSpot(state.incident, Object.keys(spots).filter(id => !id.startsWith("aid")))].name, exits = K.EXITS.filter(id => plan.load[id]).sort((a, b) => plan.load[b] - plan.load[a]);
    put($("hv-say"), `<h2>${exits.length ? `Scenele se golesc în ${mins(plan.minutes)}` : "Nicio ieșire nu mai e liberă"}</h2><p>${state.example ? "Exemplu: i" : "I"}ncident lângă ${esc(near)}. <b>Apasă oriunde pe hartă</b> ca să-l muți, iar drumurile se refac.</p>`);
    put($("hv-legend"), `<h3>Ce vezi pe hartă</h3><ul class="hv-key">${key('class="k-zone"', "<b>Zona închisă</b>", "Nimeni nu mai trece pe aici.")}
      ${exits.map(id => key(`class="k-road" style="--c:${GOOD}"`, `<b>${men(plan.load[id])}</b>`, `ies prin ${EXIT[id]}`)).join("")}
      ${plan.medic ? key('class="k-road" style="--c:#fff"', `<b>Echipa medicală: ${mins(plan.medic.minutes)}</b>`, `pleacă de la ${esc(spots[plan.medic.from].name)}`) : ""}
      ${state.found ? key(`class="k-dot" style="--c:${CYAN}"`, `<b>${state.found.phones} telefoane din jur</b>`, `găsesc locul cu o eroare de ${per(state.found.error)} m, în simulare`) : ""}
      ${plan.trapped ? key(`class="k-dot" style="--c:${BAD}"`, `<b>${plan.trapped === 1 ? "Un loc rămâne" : plan.trapped + " locuri rămân"} fără drum liber</b>`) : ""}</ul>`);
  }
  function paintPanel() {
    $("hv-clock").textContent = M.timeAt(state.time); $("hv-time").value = state.time; $("hv-time").setAttribute("aria-valuetext", M.timeAt(state.time));
    ({ people: paintPeople, danger: paintDanger, incident: paintIncident })[state.mode](); paintLabels();
    $("hv-trail-text").textContent = state.trail ? trailText() : "";
    const best = soundRows()[0]; $("hv-sound-text").textContent = state.sound ? (best ? `Cel mai bine se aude la ${spots[best.id].name} (${best.score} din 100).` : "Nicio măsurătoare în ultimele 45 de minute.") : "";
    $("hv-sos").hidden = !state.sos.length; $("hv-sos").innerHTML = state.sos.length ? `<h3>SOS activ</h3><ul>${state.sos.map(s => { const m = spots[s.spot] && K.medicRoute(spots, spots[s.spot], cells); return `<li><b>${esc(s.spotName)}</b> ${m ? `echipa ajunge în ~${m.minutes} min, ocolind zonele roșii` : ""}</li>`; }).join("")}</ul>` : "";
  }

  /* ---------- comenzi ---------- */
  function setMode(mode) {
    if (!LOOK[mode]) mode = "people";
    state.mode = mode; document.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    canvas.classList.toggle("is-aim", mode === "incident"); $("hv-more").hidden = list.hidden = mode !== "people"; extra.visible = mode === "people" || state.sos.length > 0;
    dotMaterial.uniforms.tint.value.set(mode === "incident" ? "#c9ffdc" : MOVE);
    if (mode !== "people" && audio.kind) sound("off");
    /* Bara de timp arată în modul 2 când e periculos: galben sau roșu pe orele cu înghesuială. */
    const tones = mode === "danger" ? wholeNight().map(n => `${n.density >= 4.5 ? BAD : n.density >= 2 ? WARN : "#3a3641"} ${((n.t - START) / (END - START) * 100).toFixed(1)}%`) : null;
    $("hv-time").style.setProperty("--track", tones ? `linear-gradient(90deg, ${tones.join(", ")})` : "#3a3641");
    if (mode === "incident") { state.play = false; paintPlay(); state.example = true; const p = spots[fullest()]; incident({ x: p.x + (50 - p.x) * .5, y: p.y + (50 - p.y) * .3 }); }
    else { clearIncident(); paintPanel(); }
    if (view.dist) flyTo("");
    history.replaceState(null, "", location.pathname + location.search + (mode === "people" ? "" : "#" + mode));
  }
  document.querySelectorAll("[data-mode]").forEach(b => { b.onclick = () => setMode(b.dataset.mode); });
  addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || /^(SELECT|INPUT|TEXTAREA)$/.test(event.target.tagName)) return;
    const mode = { 1: "people", 2: "danger", 3: "incident" }[event.key]; if (mode) setMode(mode);
    if (event.key === " " && !/^(BUTTON|SUMMARY)$/.test(event.target.tagName)) { event.preventDefault(); $("hv-play").click(); }
  });
  const toggle = (id, name, after) => { const b = $(id), paint = () => b.setAttribute("aria-pressed", String(state[name])); paint(); b.onclick = () => { state[name] = !state[name]; paint(); after(); paintPanel(); }; };
  toggle("hv-acoustic", "sound", drawSos); toggle("hv-trail", "trail", () => { drawChaos(); if (state.trail) loadPhotos(); });
  Object.assign($("hv-time"), { min: START, max: END, step: 1 }).oninput = event => { state.play = false; paintPlay(); setTime(Number(event.target.value)); };
  $("hv-hours").innerHTML = ["19:00", "20:00", "21:00", "22:00", "23:00"].map(h => `<span style="left:${((M.minutes(h) - START) / (END - START) * 100).toFixed(1)}%">${h}</span>`).join("");
  const paintPlay = () => { $("hv-play").textContent = state.play ? "Pauză" : "Pornește seara"; $("hv-say").setAttribute("aria-live", state.play ? "off" : "polite"); };
  $("hv-play").onclick = () => { if (state.mode === "incident") setMode("people"); state.play = !state.play; if (state.play && state.time >= END) setTime(START); paintPlay(); };
  setInterval(() => { if (!state.play || document.hidden) return; if (state.time >= END) { state.play = false; return paintPlay(); } setTime(state.time + 1); }, 450);
  $("hv-music").onclick = () => { $("hv-note").textContent = ""; sound(audio.kind ? "off" : "demo"); };
  document.querySelectorAll("[data-sound]").forEach(b => { b.onclick = () => { $("hv-note").textContent = ""; if (audio.kind === b.dataset.sound) sound("off"); else if (b.dataset.sound === "file") $("hv-file").click(); else sound(b.dataset.sound); }; });
  $("hv-file").onchange = event => { if (event.target.files[0]) sound("file", event.target.files[0]); event.target.value = ""; };
  $("hv-fest").value = NIBIRU ? "nibiru" : "beach_please";
  $("hv-fest").onchange = event => { try { localStorage.setItem("vibesync-festival", event.target.value); } catch { /* rămâne festivalul de acum */ } location.reload(); };
  $("hv-full").onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
  $("hv-home").onclick = () => flyTo("");
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { before = performance.now(); requestAnimationFrame(frame); } });
  new ResizeObserver(resize).observe(holder);

  /* ---------- datele live ---------- */
  const get = async path => { try { const r = await vsApi(path); return r.ok ? await r.json() : null; } catch { return null; } };
  const told = new Map();
  async function loadLive() {
    const [energy, levels] = [await get("/api/energy"), await get("/api/sound")];
    if (energy) state.reports = energy.list; if (levels) state.levels = levels.list;
    /* Când mai multe telefoane de la aceeași scenă sar deodată, de acolo pleacă o undă. */
    for (const peak of K.crowdPeaks(state.reports, Date.now())) if (Date.now() - (told.get(peak.stage) || 0) > 60e3) { told.set(peak.stage, Date.now()); pulse(spots[peak.stage].x, spots[peak.stage].y, spots[peak.stage].color); $("hv-peak").textContent = `Moment de vârf la ${spots[peak.stage].name}: ${peak.people} telefoane deodată`; $("hv-peak").hidden = false; setTimeout(() => { $("hv-peak").hidden = true; }, 6000); }
    if (window.vsAuth?.user?.role === "organizer") { const list = await get("/api/sos"); state.sos = (list || []).filter(s => ["nou", "echipa-trimisa"].includes(s.status) && (!s.festival || s.festival === M.festival)); }
    if (state.sound || state.sos.length) drawSos();
    paintPanel();
  }
  async function loadPhotos() {
    const list = await get("/api/memories"); if (!list) return;
    state.photos = {}; for (const post of list) if (post.photo && spots[post.stage]) (state.photos[post.stage] ||= []).push(post.photo);
    if (state.trail) drawChaos(); paintPanel();
  }
  let queued = 0;
  window.addEventListener("vs-live", event => { if (!["energy", "soundReports", "sos"].includes(event.detail?.name)) return; clearTimeout(queued); queued = setTimeout(loadLive, 400); });

  resize(); setTime(state.time, true); paintPlay(); paintSound(); setMode(location.hash.slice(1)); placeCamera(); requestAnimationFrame(frame);
  window.vsAuth?.ready?.then(loadLive); setInterval(loadLive, 30000);
  window.vsHartaVie = { flyTo, incident, state, setTime, setMode };
})();
