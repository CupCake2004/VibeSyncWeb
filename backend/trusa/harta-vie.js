"use strict";

/* Harta vie (frontend/harta-vie.html): festivalul în 3D, pe un ecran mare, peste fotografia machetei (Three.js r170 din
   backend/harta/vendor, cu shadere proprii și bloom).
     - Mașina timpului: mulțimea curge de la o scenă la alta după program; liniile arată direcția și viteza;
     - Lumini după muzică: ritm demonstrativ, o piesă sau microfonul; sunetul e spațial (HRTF), se aude din scena lui;
     - Lupta scenelor: Crowd Vibe Score din densitate, mișcarea telefoanelor și nivelul sonor;
     - Risc: hexagoane în persoane/m² (sub 2 verde, 2–4,5 galben, de la 4,5 roșu);
     - Testul de haos: apeși pe hartă, iar evacuarea, triangularea și drumul echipei medicale se recalculează;
     - Traseul tău și pozele serii, pe locurile lor.
   Calculele sunt în backend/trusa/nucleu.js. Mulțimea e simulată (1.500 de agenți); energia, sunetul, pozele și SOS-urile
   sunt reale când vin din Firebase. */
(() => {
  const T = globalThis.VibeSyncThree, K = vsKit, M = festivalModel, { spots, image } = festivalSpots;
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const STAGES = Object.keys(M.stages), START = M.minutes("19:00"), END = M.minutes("23:50"), PEOPLE = 60000, COUNT = 1500, EACH = PEOPLE / COUNT;
  const W = 192, H = 108.6, METERS = 6 / 1.086;   /* o unitate din scenă ≈ 5,5 m */
  const at = (x, y, up = 0) => new T.Vector3((x / 100 - .5) * W, up, (y / 100 - .5) * H), spot = (id, up = 0) => at(spots[id].x, spots[id].y, up);
  const state = { time: M.minutes(M.clock), play: false, people: true, risk: false, sound: false, trail: false, chaos: false, incident: null, plan: null, found: null, reports: [], levels: [], sos: [], photos: {} };
  const shows = () => M.showsWith({}, null);
  let pull = {}, cells = [], rows = [];
  document.documentElement.classList.toggle("is-nibiru", M.festival === "nibiru");

  /* ================= scena 3D ================= */
  const canvas = $("hv-canvas"), holder = canvas.parentElement;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); }
  catch { holder.classList.add("no-3d"); holder.style.backgroundImage = `url(${image})`; $("hv-note").textContent = "Browserul nu pornește partea 3D. Vezi fotografia și statisticile."; return; }
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 16 / 9, 1, 900);
  scene.background = new T.Color("#08080b"); scene.fog = new T.Fog("#08080b", 230, 460);
  const composer = new T.EffectComposer(renderer), bloom = new T.UnrealBloomPass(new T.Vector2(1, 1), .5, .55, .72);
  composer.addPass(new T.RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new T.OutputPass());

  /* Terenul: fotografia machetei, luminată de scene. Fiecare scenă aruncă lumină în jur, după muzică; un inel pornește la
     momentele de vârf și la incidente. */
  const photo = new T.TextureLoader().load(image); photo.colorSpace = T.SRGBColorSpace; photo.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new T.ShaderMaterial({
    uniforms: { map: { value: photo }, time: { value: 0 }, bass: { value: 0 }, dark: { value: .62 },
      stage: { value: STAGES.map(id => new T.Vector2(spots[id].x / 100 * W, spots[id].y / 100 * H)) }, power: { value: STAGES.map(() => 0) }, tint: { value: STAGES.map(id => new T.Color(spots[id].color)) },
      wave: { value: new T.Vector4(0, 0, -1, 0) }, waveTint: { value: new T.Color("#b6ff3b") } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D map; uniform float time, bass, dark; uniform vec2 stage[6]; uniform float power[6]; uniform vec3 tint[6]; uniform vec4 wave; uniform vec3 waveTint; varying vec2 vUv;
      void main(){
        vec3 base = texture2D(map, vUv).rgb; vec2 p = vec2(vUv.x * ${W.toFixed(1)}, (1.0 - vUv.y) * ${H.toFixed(1)});
        float shine = dot(base, vec3(.3, .55, .15)); vec3 light = vec3(dark);
        for (int i = 0; i < 6; i++) { float d = distance(p, stage[i]); light += tint[i] * power[i] * (.35 + 1.9 * bass) * exp(-d * d / 190.0) * (.35 + shine * 1.6); }
        vec3 color = base * light;
        float ring = wave.z > 0.0 ? (1.0 - smoothstep(0.0, 3.2, abs(distance(p, wave.xy) - wave.z))) * wave.w : 0.0;
        float edge = smoothstep(0.0, .035, vUv.x) * smoothstep(0.0, .035, 1.0 - vUv.x) * smoothstep(0.0, .05, vUv.y) * smoothstep(0.0, .05, 1.0 - vUv.y);
        gl_FragColor = vec4(mix(vec3(.0023), color + waveTint * ring, edge), 1.0);
      }` });
  const floor = new T.Mesh(new T.PlaneGeometry(W, H), ground); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  function pulse(x, y, color) { if (!calm.matches) { ground.uniforms.waveTint.value.set(color); ground.uniforms.wave.value.set(x / 100 * W, y / 100 * H, .1, 1); } }

  /* Razele scenelor: conuri care se sting spre vârf. */
  const beamGeometry = new T.CylinderGeometry(2.1, .12, 34, 18, 1, true); beamGeometry.translate(0, 17, 0);
  const beams = STAGES.flatMap((id, s) => Array.from({ length: 5 }, (_, i) => {
    const material = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { tint: { value: new T.Color(spots[id].color) }, level: { value: 0 } },
      vertexShader: "varying float h; void main(){ h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 tint; uniform float level; varying float h; void main(){ gl_FragColor = vec4(tint, level * pow(clamp(1.0 - h, 0.0, 1.0), 1.7) * .55); }" });
    const mesh = new T.Mesh(beamGeometry, material); mesh.position.copy(spot(id, .6)); scene.add(mesh);
    return { mesh, material, id, s, i };
  }));

  /* Oamenii: puncte cu săritură pe bas (shader) și, pentru cei care merg, o linie în direcția de mers. */
  const people = Array.from({ length: COUNT }, () => ({ x: 50, y: 50, tx: 50, ty: 50, s: Math.random() }));
  const dotGeometry = new T.BufferGeometry(), dotPlace = new Float32Array(COUNT * 3), dotSeed = Float32Array.from(people, p => p.s), dotMove = new Float32Array(COUNT);
  dotGeometry.setAttribute("position", new T.BufferAttribute(dotPlace, 3)); dotGeometry.setAttribute("seed", new T.BufferAttribute(dotSeed, 1)); dotGeometry.setAttribute("moving", new T.BufferAttribute(dotMove, 1));
  const dotMaterial = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, bass: { value: 0 }, size: { value: 1 } },
    vertexShader: `attribute float seed, moving; uniform float time, bass, size; varying float m;
      void main(){ m = moving; vec3 p = position; p.y += .35 + (1.0 - moving) * bass * 1.5 * abs(sin(time * 6.28 + seed * 2.2)) * (.4 + seed); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = size * (95.0 + 40.0 * seed) / -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: "varying float m; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(mix(vec3(.92, .9, .95), vec3(1.0, .82, .42), m), (1.0 - smoothstep(.2, .5, d)) * .9); }" });
  const crowdPoints = new T.Points(dotGeometry, dotMaterial); crowdPoints.frustumCulled = false; scene.add(crowdPoints);
  const flowGeometry = new T.BufferGeometry(), flowPlace = new Float32Array(COUNT * 6); flowGeometry.setAttribute("position", new T.BufferAttribute(flowPlace, 3));
  const flow = new T.LineSegments(flowGeometry, new T.LineBasicMaterial({ color: "#ffd27a", transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false })); flow.frustumCulled = false; scene.add(flow);

  /* Hexagoanele de risc și cercurile „cum se aude”. */
  const hexes = new T.InstancedMesh(new T.CylinderGeometry(2.4, 2.4, 1, 6), new T.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false }), 700); hexes.count = 0; hexes.frustumCulled = false; hexes.visible = false; scene.add(hexes);
  const RISK = { mare: new T.Color("#ff2d4e"), mediu: new T.Color("#ffb020"), mic: new T.Color("#2fbf71") };
  const extra = new T.Group(), chaos = new T.Group(), trail = new T.Group(); scene.add(extra, chaos, trail);
  const empty = group => { for (const item of [...group.children]) { group.remove(item); item.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); } };
  const disc = (place, inner, outer, color, opacity) => { const m = new T.Mesh(new T.RingGeometry(inner, outer, 56), new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.copy(place); return m; };
  const dashes = [];
  /* Un drum: tub cu liniuțe care curg în sensul mersului. */
  function route(points, color, radius, speed = 1) {
    /* Două puncte lipite ar strica tubul (direcție zero), iar bloom-ul ar întinde pata pe tot ecranul. */
    points = points.filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > 1);
    if (points.length < 2) return null;
    const curve = new T.CatmullRomCurve3(points, false, "catmullrom", .15), length = curve.getLength();
    const material = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tint: { value: new T.Color(color) }, time: { value: 0 }, count: { value: length / 4 } },
      vertexShader: "varying float u; void main(){ u = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 tint; uniform float time, count; varying float u; void main(){ float f = fract(u * count - time); float dash = smoothstep(.0, .12, f) * (1.0 - smoothstep(.56, .68, f)); gl_FragColor = vec4(tint * (.35 + dash), .35 + dash * .65); }" });
    material.speed = speed; dashes.push(material);
    return new T.Mesh(new T.TubeGeometry(curve, Math.max(12, Math.round(length)), radius, 7), material);
  }

  /* ---------- camera: tragi ca să rotești, rotița sau două degete ca să te apropii ---------- */
  const view = { az: 0, polar: .7, dist: 156, look: new T.Vector3(0, 0, 2), to: null };
  const limit = () => { view.az = K.clamp(view.az, -.75, .75); view.polar = K.clamp(view.polar, .18, 1.22); view.dist = K.clamp(view.dist, 34, 240); view.look.x = K.clamp(view.look.x, -80, 80); view.look.z = K.clamp(view.look.z, -44, 48); };
  function placeCamera() {
    if (view.to) { const k = calm.matches ? 1 : .055; view.look.lerp(view.to.look, k); view.dist += (view.to.dist - view.dist) * k; view.polar += (view.to.polar - view.polar) * k; view.az += (view.to.az - view.az) * k; if (view.look.distanceTo(view.to.look) < .2 && Math.abs(view.dist - view.to.dist) < .3) view.to = null; }
    camera.position.set(view.look.x + Math.sin(view.az) * Math.sin(view.polar) * view.dist, Math.cos(view.polar) * view.dist, view.look.z + Math.cos(view.az) * Math.sin(view.polar) * view.dist);
    camera.lookAt(view.look);
  }
  const flyTo = id => { view.to = id ? { look: spot(id, 3), dist: 58, polar: 1.02, az: 0 } : { look: new T.Vector3(0, 0, 2), dist: 156, polar: .7, az: 0 }; $("hv-home").hidden = !id; };
  const fingers = new Map(); let drag = 0, pinch = 0;
  canvas.addEventListener("pointerdown", e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); drag = 0; pinch = 0; });
  canvas.addEventListener("pointermove", e => {
    const before = fingers.get(e.pointerId); if (!before) return;
    const dx = e.clientX - before[0], dy = e.clientY - before[1]; fingers.set(e.pointerId, [e.clientX, e.clientY]); drag += Math.abs(dx) + Math.abs(dy);
    if (drag > 6) view.to = null;
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.dist *= pinch / d; pinch = d; }
    else if (e.shiftKey || e.buttons === 2) { view.look.x -= dx * view.dist / 900; view.look.z -= dy * view.dist / 900; }
    else if (drag > 6) { view.az -= dx / 420; view.polar -= dy / 420; }
    limit();
  });
  const release = e => { const tap = drag < 6 && fingers.size === 1 && e.type === "pointerup"; fingers.delete(e.pointerId); pinch = 0; if (tap) press(e); };
  canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release); canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("wheel", e => { e.preventDefault(); view.to = null; view.dist *= 1 + Math.sign(e.deltaY) * .08; limit(); }, { passive: false });
  const ray = new T.Raycaster();
  function press(event) {
    if (!state.chaos) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2), camera);
    const hit = ray.intersectObject(floor)[0]; if (!hit) return;
    incident({ x: (hit.point.x / W + .5) * 100, y: (hit.point.z / H + .5) * 100 });
  }

  /* ---------- etichetele ---------- */
  const labels = {}, layer = $("hv-labels");
  for (const id of [...STAGES, "gate", "fun", "aidEast", "aidWest"]) {
    const b = document.createElement("button"); b.type = "button"; b.className = "hv-label" + (STAGES.includes(id) ? "" : " is-extra"); b.style.setProperty("--c", spots[id].color);
    b.innerHTML = `<span>${esc(spots[id].name)}</span>`; b.onclick = () => flyTo(id); layer.append(b); labels[id] = { b, place: spot(id, STAGES.includes(id) ? 9 : 4) };
  }
  const projected = new T.Vector3();
  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const { b, place } of Object.values(labels)) {
      projected.copy(place).project(camera);
      const out = projected.z > 1 || Math.abs(projected.x) > 1.02 || Math.abs(projected.y) > 1.02;
      b.style.visibility = out ? "hidden" : "visible";
      if (!out) b.style.transform = `translate(-50%, -50%) translate(${((projected.x + 1) / 2 * w).toFixed(1)}px, ${((1 - projected.y) / 2 * h).toFixed(1)}px)`;
    }
  }

  /* ================= datele ================= */
  function setTime(value, jump = false) {
    state.time = K.clamp(Math.round(value), START, END);
    pull = K.pullAt(M.timeAt(state.time), shows(), spots, M.minutes);
    const next = K.crowd(COUNT, pull, spots, M.festival);
    next.forEach((p, i) => { people[i].tx = p.x; people[i].ty = p.y; if (jump || calm.matches) { people[i].x = p.x; people[i].y = p.y; } });
    cells = K.hexGrid(next, { people: EACH });
    paintHexes();
    if (state.incident) incident(state.incident, true);
    paintPanel();
  }
  function paintHexes() {
    const m = new T.Matrix4(), q = new T.Quaternion(); let n = 0;
    for (const c of cells.slice(0, 700)) { const tall = .4 + c.density * 1.7; m.compose(at(c.x, c.y, tall / 2), q, new T.Vector3(.95, tall, .95)); hexes.setMatrixAt(n, m); hexes.setColorAt(n, RISK[c.risk]); n++; }
    hexes.count = n; hexes.instanceMatrix.needsUpdate = true; if (hexes.instanceColor) hexes.instanceColor.needsUpdate = true;
  }
  const densityAt = id => Math.max(0, ...cells.filter(c => K.span(c, spots[id]) < 7).map(c => c.density));
  const recent = (list, key, value, minutes) => list.filter(r => r[key] === value && Date.now() - r.at < minutes * 60e3);
  const average = (list, key) => list.length ? list.reduce((sum, r) => sum + r[key], 0) / list.length : null;
  /* Crowd Vibe Score pe scenă: densitatea din model, mișcarea și sunetul din telefoane, când există. */
  function vibes() {
    return STAGES.map(id => {
      const moves = recent(state.reports, "stage", id, 15), sounds = recent(state.levels, "spot", id, 30);
      return { id, phones: moves.length + sounds.length, score: K.vibeScore({ density: densityAt(id), motion: moves.length ? average(moves, "value") * .11 : null, db: average(sounds, "level") }) };
    }).sort((a, b) => b.score - a.score);
  }
  function peopleBySpot() {
    const total = Object.values(pull).reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(Object.entries(pull).filter(([id]) => ["stage", "food"].includes(spots[id].kind)).map(([id, v]) => [id, Math.round(v / total * PEOPLE / 100) * 100]));
  }

  /* ---------- testul de haos ---------- */
  const EXIT = { gate: "poarta din dreapta", fun: "poarta din stânga, lângă parcul de distracții" };
  const SEA = { lat: 43.9478, lon: 28.6336 }, geo = p => ({ lat: SEA.lat + p.z * METERS / 110540, lon: SEA.lon + p.x * METERS / (111320 * Math.cos(SEA.lat * Math.PI / 180)) });
  /* Triangularea demonstrativă: 4–8 telefoane virtuale, la 5–15 m de incident (mai multe unde e lume mai multă), măsoară
     distanța cu o eroare de 1 m plus 12% din ea, iar K.locate (WLS + Kalman extins) calculează locul. */
  function triangulate(place) {
    const target = at(place.x, place.y), crowd = Math.max(0, ...cells.filter(c => K.span(c, place) < 4).map(c => c.density)), noise = s => s * (Math.random() + Math.random() + Math.random() - 1.5) * 1.6;
    const count = K.clamp(Math.round(4 + crowd), 4, 8);
    const near = Array.from({ length: count }, (_, i) => { const angle = (i + Math.random() * .6) / count * 6.283, d = (5 + Math.random() * 10) / METERS; return { v: target.clone().add(new T.Vector3(Math.cos(angle) * d, 0, Math.sin(angle) * d)), d }; });
    const rounds = Array.from({ length: 8 }, () => near.map(p => ({ ...geo(p.v), accuracy: 2, distance: Math.max(.4, p.d * METERS + noise(1 + p.d * METERS * .12)) })));
    const found = K.locate(rounds);
    return found && { near, error: K.distance(found, geo(target)), phones: near.length, reach: Math.round(Math.max(...near.map(p => p.d)) * METERS) };
  }
  function incident(place, keep = false) {
    state.incident = place; state.plan = K.evacuate(spots, peopleBySpot(), place, { cells });
    if (!keep) { state.found = triangulate(place); pulse(place.x, place.y, "#ff2d4e"); }
    drawChaos(); paintPanel();
    if (!keep) $("hv-plan").scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" });
  }
  function drawChaos() {
    empty(chaos); dashes.length = 0; drawTrail();
    if (!state.incident) return;
    const center = at(state.incident.x, state.incident.y, .7), r = 9 * 1.086;
    chaos.add(disc(center, 0, r, "#ff2d4e", .28), disc(center, r - .5, r, "#ff6b84", .95));
    const pillar = new T.Mesh(new T.CylinderGeometry(.35, .35, 40, 12, 1, true), new T.MeshBasicMaterial({ color: "#ff2d4e", transparent: true, opacity: .75 })); pillar.position.copy(center).setY(20); chaos.add(pillar);
    for (const { v, d } of state.found?.near || []) { chaos.add(disc(v.clone().setY(.8), Math.max(.1, d - .05), d + .05, "#67e5dc", .5)); const dot = new T.Mesh(new T.SphereGeometry(.42, 12, 10), new T.MeshBasicMaterial({ color: "#67e5dc" })); dot.position.copy(v).setY(.8); chaos.add(dot); }
    for (const item of state.plan.routes) if (item.path) { const tube = route(item.path.map(id => spot(id, 1.1)), "#b6ff3b", .28 + item.people / 30000, 1); if (tube) chaos.add(tube); }
    if (state.plan.medic) { const tube = route([...state.plan.medic.path.map(id => spot(id, 2.2)), center.clone().setY(2.2)], "#ffffff", .5, 2.2); if (tube) chaos.add(tube); }
  }
  /* SOS-urile adevărate (doar pentru contul de organizator): locul, plus drumul echipei care ocolește zonele roșii. */
  function drawSos() {
    empty(extra);
    if (state.sound) for (const s of soundRows()) { const color = s.score >= 70 ? "#2fbf71" : s.score >= 45 ? "#ffb020" : "#ff5a6e"; extra.add(disc(spot(s.id, .9), 0, 5 + s.score / 16, color, .4), disc(spot(s.id, .95), 4.7 + s.score / 16, 5 + s.score / 16, color, .95)); }
    for (const s of state.sos) { if (!spots[s.spot]) continue; extra.add(disc(spot(s.spot, 1), 2.6, 3.3, "#ff2d4e", 1)); const m = K.medicRoute(spots, spots[s.spot], cells); const tube = m && route(m.path.map(id => spot(id, 1.8)), "#ff9ba7", .4, 1.8); if (tube) extra.add(tube); }
  }
  const soundRows = () => Object.keys(spots).map(id => ({ id, list: recent(state.levels, "spot", id, 45) })).filter(r => r.list.length).map(r => ({ id: r.id, score: Math.round(average(r.list, "score")), n: r.list.length })).sort((a, b) => b.score - a.score);

  /* ---------- traseul tău și pozele ---------- */
  const myTrail = () => { try { return (JSON.parse(localStorage.getItem("vibesync-drum-v1"))?.here || []).filter(p => spots[p.s]).slice(-40); } catch { return []; } };
  function drawTrail() {
    empty(trail); layer.querySelectorAll(".hv-photo").forEach(x => x.remove()); for (const key of Object.keys(labels)) if (key.startsWith("photo:")) delete labels[key];
    if (!state.trail) return;
    const path = myTrail(), points = path.map(p => spot(p.s, 2.6)).filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > 1);
    const tube = route(points, "#c98bff", .45, .8); if (tube) trail.add(tube);
    for (const [id, list] of Object.entries(state.photos)) { if (!spots[id]) continue; const b = document.createElement("div"); b.className = "hv-label hv-photo"; b.innerHTML = list.slice(0, 3).map(p => `<img src="${esc(p)}" alt="" loading="lazy">`).join(""); layer.append(b); labels["photo:" + id] = { b, place: spot(id, 17) }; }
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
    $("hv-note").textContent = kind === "mic" ? "Lumina urmează sala. Nimic nu se înregistrează." : "Apasă pe numele unei scene ca să zbori la ea: sunetul se schimbă. Cel mai bine se aude în căști.";
    paintSound();
  }
  const nearestStage = () => STAGES.map(id => [id, spot(id).distanceTo(view.look)]).sort((a, b) => a[1] - b[1])[0][0];
  function paintSound() { document.querySelectorAll("[data-sound]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.sound === (audio.kind || "off")))); }

  /* ================= cadrul ================= */
  let before = performance.now(), width = 0, height = 0;
  function resize() {
    const w = holder.clientWidth, h = holder.clientHeight; if (!w || !h || (w === width && h === height)) return;
    width = w; height = h; const ratio = Math.min(1.75, devicePixelRatio || 1);
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
    camera.aspect = w / h; camera.fov = w / h < 1.2 ? 56 : 38; camera.updateProjectionMatrix(); dotMaterial.uniforms.size.value = ratio * h / 560;
  }
  function frame(now) {
    const dt = Math.min(.05, (now - before) / 1000); before = now;
    const heard = audio.read?.() || { bass: 0, high: 0 };
    /* Lumina coboară lin după fiecare bătaie: pulsează, nu clipește. */
    audio.bass = Math.max(heard.bass, audio.bass * .93); audio.high += (heard.high - audio.high) * .15; audio.move();
    const on = Boolean(audio.kind), bass = on ? audio.bass : .16, t = now / 1000;
    Object.assign(ground.uniforms.time, { value: t }); ground.uniforms.bass.value = bass;
    STAGES.forEach((id, i) => { ground.uniforms.power.value[i] = K.clamp((pull[id] || 0) / 2.4, 0, 1); });
    const wave = ground.uniforms.wave.value; if (wave.z > 0) { wave.z += dt * 46; wave.w = Math.max(0, 1 - wave.z / 90); if (!wave.w) wave.z = -1; }
    for (const b of beams) {
      const power = K.clamp((pull[b.id] || 0) / 2.4, 0, 1), sway = calm.matches ? 0 : t;
      b.material.uniforms.level.value = power < .1 ? 0 : power * (on ? .18 + .75 * audio.high + .5 * audio.bass : .16);
      b.mesh.rotation.set(Math.sin(sway * .7 + b.i * 1.3 + b.s) * .3 - .12, 0, (b.i - 2) * .3 + Math.sin(sway * .9 + b.i * 1.9 + b.s * 2) * .22);
    }
    let lines = 0;
    for (let i = 0; i < COUNT; i++) {
      const p = people[i], dx = p.tx - p.x, dy = p.ty - p.y, far = Math.hypot(dx * 1.77, dy);
      if (far > .05) { const speed = Math.min(far, (3.2 + p.s * 3.6) * dt * (state.play ? 2.6 : 1.4)); p.x += dx / far * speed; p.y += dy / far * speed; }
      const moving = K.clamp(far / 2.5, 0, 1), o = i * 3; dotMove[i] = moving;
      dotPlace[o] = (p.x / 100 - .5) * W; dotPlace[o + 1] = 0; dotPlace[o + 2] = (p.y / 100 - .5) * H;
      if (moving > .6) { const q = lines * 6, k = 2.4 / far; flowPlace.set([dotPlace[o], .5, dotPlace[o + 2], dotPlace[o] - dx * k * 1.92, .5, dotPlace[o + 2] - dy * k * 1.086], q); lines++; }
    }
    dotGeometry.attributes.position.needsUpdate = dotGeometry.attributes.moving.needsUpdate = flowGeometry.attributes.position.needsUpdate = true; flowGeometry.setDrawRange(0, lines * 2);
    dotMaterial.uniforms.time.value = t; dotMaterial.uniforms.bass.value = on ? audio.bass : 0;
    if (!calm.matches) for (const d of dashes) d.uniforms.time.value += dt * d.speed;
    bloom.strength = .38 + bass * .5;
    placeCamera(); composer.render(); placeLabels();
    if (!document.hidden) requestAnimationFrame(frame);
  }

  /* ================= panoul ================= */
  const number = value => Math.round(value).toLocaleString("ro-RO");
  function paintPanel() {
    $("hv-clock").textContent = M.timeAt(state.time); $("hv-time").value = state.time;
    const live = shows().filter(show => show.status !== "cancelled" && M.minutes(show.start) <= state.time && state.time < M.minutes(show.end));
    $("hv-now").innerHTML = live.map(show => `<li><b>${esc(show.name)}</b><span>${esc(M.stages[show.stage].name)} · până la ${show.end}</span></li>`).join("") || "<li><span>Pauză între concerte</span></li>";
    rows = vibes(); const total = rows.reduce((sum, r) => sum + r.score, 0) || 1, phones = rows.reduce((sum, r) => sum + r.phones, 0);
    $("hv-tug").innerHTML = rows.filter(r => r.score / total > .03).map((r, i) => `<li style="--c:${spots[r.id].color};flex-grow:${r.score}"${r.score / total < .13 ? ' class="is-thin"' : ""} title="${esc(M.stages[r.id].name)}: ${r.score} din 100"><b>${r.score}</b><span>${esc(M.stages[r.id].name)}</span></li>`).join("");
    $("hv-source").textContent = phones ? `Densitate simulată, plus mișcarea și sunetul de la ${phones} ${phones === 1 ? "telefon" : "telefoane"}.` : "Acum doar din densitatea simulată. Devine live când telefoanele trimit Energia ta și Unde se aude bine.";
    const high = cells.filter(c => c.risk === "mare").length, medium = cells.filter(c => c.risk === "mediu").length, top = Math.max(0, ...cells.map(c => c.density));
    $("hv-risk").textContent = `${high} hexagoane roșii (peste 4,5 oameni/m²), ${medium} galbene (2–4,5). Cel mai plin: ${top.toFixed(1).replace(".", ",")} oameni/m².`;
    $("hv-trail-text").textContent = state.trail ? trailText() : "";
    const best = soundRows()[0]; $("hv-sound-text").textContent = state.sound ? (best ? `Cel mai bine se aude la ${spots[best.id].name} (${best.score} din 100).` : "Nicio măsurătoare în ultimele 45 de minute.") : "";
    $("hv-sos").hidden = !state.sos.length; $("hv-sos").innerHTML = state.sos.length ? `<h2>SOS activ</h2><ul>${state.sos.map(s => { const m = spots[s.spot] && K.medicRoute(spots, spots[s.spot], cells); return `<li><b>${esc(s.spotName)}</b> ${m ? `echipa ajunge în ~${m.minutes} min, ocolind zonele roșii` : ""}</li>`; }).join("")}</ul>` : "";
    const plan = state.plan, box = $("hv-plan"); $("hv-chaos").setAttribute("aria-pressed", String(state.chaos)); layer.classList.toggle("is-chaos", Boolean(plan));
    if (!state.chaos) { box.innerHTML = "<p>Pune un incident pe hartă și vezi cum se schimbă drumurile de ieșire.</p>"; return; }
    if (!plan) { box.innerHTML = "<p><b>Apasă pe hartă</b> unde se întâmplă incidentul.</p>"; return; }
    const exits = K.EXITS.filter(id => plan.load[id]);
    box.innerHTML = `<p class="hv-big">${plan.minutes} min</p><p>până ies ${number(Object.values(plan.load).reduce((a, b) => a + b, 0))} de oameni</p>
      <ul>${exits.map(id => `<li><i style="--c:#b6ff3b"></i><b>${number(plan.load[id])}</b> spre ${EXIT[id]}</li>`).join("")}${plan.medic ? `<li><i style="--c:#fff"></i><b>Echipa medicală</b> ajunge în ${plan.medic.minutes} min, de la ${esc(spots[plan.medic.from].name)}</li>` : ""}
      ${state.found ? `<li><i style="--c:#67e5dc"></i><b>${state.found.phones} telefoane</b> (până la ${state.found.reach} m) găsesc locul cu o eroare de ${state.found.error.toFixed(1).replace(".", ",")} m</li>` : ""}${plan.trapped ? `<li class="is-bad"><b>${plan.trapped}</b> ${plan.trapped === 1 ? "zonă rămâne" : "zone rămân"} fără drum liber</li>` : ""}</ul>
      <button type="button" id="hv-clear">Șterge incidentul</button>`;
    $("hv-clear").onclick = () => { state.incident = state.plan = state.found = null; drawChaos(); paintPanel(); };
  }

  /* ---------- comenzi ---------- */
  const toggle = (id, key, after = () => {}) => { const b = $(id), paint = () => b.setAttribute("aria-pressed", String(state[key])); paint(); b.onclick = () => { state[key] = !state[key]; paint(); after(); paintPanel(); }; };
  toggle("hv-people", "people", () => { crowdPoints.visible = flow.visible = state.people; });
  toggle("hv-hex", "risk", () => { hexes.visible = state.risk; });
  toggle("hv-acoustic", "sound", drawSos); toggle("hv-trail", "trail", () => { drawChaos(); if (state.trail) loadPhotos(); });
  $("hv-chaos").onclick = () => { state.chaos = !state.chaos; if (!state.chaos) { state.incident = state.plan = state.found = null; drawChaos(); } canvas.classList.toggle("is-aim", state.chaos); paintPanel(); };
  Object.assign($("hv-time"), { min: START, max: END, step: 1 }).oninput = event => { state.play = false; paintPlay(); setTime(Number(event.target.value)); };
  const paintPlay = () => { $("hv-play").textContent = state.play ? "Pauză" : "Pornește seara"; };
  $("hv-play").onclick = () => { state.play = !state.play; if (state.play && state.time >= END) setTime(START); paintPlay(); };
  setInterval(() => { if (!state.play || document.hidden) return; if (state.time >= END) { state.play = false; return paintPlay(); } setTime(state.time + 1); }, 450);
  document.querySelectorAll("[data-sound]").forEach(b => { b.onclick = () => { $("hv-note").textContent = ""; b.dataset.sound === "file" ? $("hv-file").click() : sound(b.dataset.sound); }; });
  $("hv-file").onchange = event => { if (event.target.files[0]) sound("file", event.target.files[0]); event.target.value = ""; };
  $("hv-fest").value = M.festival === "nibiru" ? "nibiru" : "beach_please";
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

  resize(); setTime(state.time, true); paintPlay(); paintSound(); placeCamera(); requestAnimationFrame(frame);
  window.vsAuth?.ready?.then(loadLive); setInterval(loadLive, 30000);
  window.vsHartaVie = { flyTo, incident, state, setTime };
})();
