"use strict";

// The MIT-licensed r170 build and postprocessing passes live in assets/vendor.
const THREE = globalThis.VibeSyncThree;
const { EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = THREE;

// World layout follows the reference site plan: north is -z, east is +x.
// The beach and the sea run along the east edge, the stages line the south edge.
const festivalPlaces = {
  main: { label: "Beach, Please! Stage", point: [-27, 17, 31], hit: [-27, 30, 16, 7], color: "#ca9aff", icon: "music", stage: true },
  orbit: { label: "Space Theatre", point: [5.3, 12, 31.5], hit: [5.3, 30.5, 10, 5], color: "#67e5dc", icon: "music", stage: true },
  gate: { label: "Intrarea A", point: [-46, 5, -34], hit: [-46, -34, 6, 4], color: "#a9baff", icon: "door" },
  east: { label: "Intrarea B", point: [44, 4.5, 29], hit: [44, 29, 5, 4], color: "#a9baff", icon: "door" },
  gold: { label: "Golden Circle", point: [-27, 1.1, 15], hit: [-27, 14.8, 9, 5.7], color: "#ffd181", icon: "crown", zoom: 1.13 },
  general: { label: "Acces general", point: [-26, 1.1, -1.5], hit: [-26, -1.5, 14, 7.5], color: "#ad91f1", icon: "users", zoom: 1.23 },
  neon: { label: "Hype Play", point: [27.5, 17.5, 25], hit: [27.5, 25, 7.5, 9.5], color: "#c6ff4a", icon: "music", stage: true },
  deck: { label: "Essence Stage", point: [41, 12, -26], hit: [41, -26, 9, 5], color: "#b98aff", icon: "music", stage: true },
  arena: { label: "NIBIRU Arena", point: [15.6, 6, .5], hit: [22.5, .5, 7, 7], color: "#ff9fd8", icon: "music", stage: true },
  chevron: { label: "Berăria NIBIRU", point: [35, 7, 9], hit: [35, 9, 3.5, 4], color: "#e6e0ff", icon: "music", stage: true },
  food: { label: "Food Court", point: [2, 4.8, -18], hit: [2, -18, 13, 7], color: "#f5aa8e", icon: "food", zoom: 1.33 },
  village: { label: "Satul brandurilor", point: [-22.5, 4, -17.5], hit: [-22.5, -17.5, 8.5, 4.5], color: "#d59bff", icon: "sparkle", zoom: 1.3 },
  rest: { label: "Poiana Luminilor", point: [7.2, 4.5, 3.2], hit: [7.2, 3.2, 7, 9], color: "#e7c88f", icon: "tree", zoom: 1.35 },
  vip: { label: "Zona VIP", point: [-46.5, 4.8, 8.5], hit: [-46.5, 8.5, 4, 9.5], color: "#ffb3e6", icon: "crown", zoom: 1.2 },
  water: { label: "Apă potabilă", point: [-7.5, 3.8, -8], hit: [-7.5, -8, 3, 2.5], color: "#8adcff", icon: "water", zoom: 1.54 },
  aid: { label: "Prim ajutor Est", point: [43, 4.6, 4], hit: [43, 4, 4, 3.5], color: "#81e8b5", icon: "cross", zoom: 1.27 },
  aidWest: { label: "Prim ajutor Vest", point: [-49.5, 4.2, -9], hit: [-49.5, -9, 3.6, 3], color: "#81e8b5", icon: "cross", zoom: 1.44 },
};

// Beach, Please! Stage sits at (-27, 29) and faces north, so audience views look south.
const audiencePlaces = {
  gold: { position: [-27, 1.72, 13], target: [-27, 6.3, 29], zoom: .73 },
  front: { position: [-27, 1.72, -4], target: [-27, 5.7, 29], zoom: 1 },
  side: { position: [-12, 1.72, -1], target: [-27, 5.8, 29], zoom: 1.02 },
};
const audienceFacing = Math.PI;

function createFlatFestivalMap(canvas,pins,ground,models) {
  const context = canvas.getContext("2d");
  const roofs = models.filter(shape=>shape.fill && shape.points.length>2 && shape.points[0][1]>.6 && shape.points.every(point=>point[1]===shape.points[0][1]))
    .sort((first,second)=>first.points[0][1]-second.points[0][1]);
  let width=0,height=0,zoom=1,centerX=2,centerZ=1,visible=true,frame=0,drag;
  let options = {memories:[],conditions:festivalModel.zones};
  const scale = () => Math.min(width/149,height/107)*zoom;
  const project = ([x,,z]) => [width/2+(x-centerX)*scale(),height*.51+(z-centerZ)*scale()];

  function paint(points,fill,stroke,closed=true) {
    context.beginPath();
    points.forEach((point,index)=>context[index ? "lineTo" : "moveTo"](...project(point)));
    if (closed) context.closePath();
    if (fill) { context.fillStyle=fill; context.fill(); }
    if (stroke) { context.strokeStyle=stroke; context.stroke(); }
  }

  function draw() {
    frame=0;
    if (!visible || !context || !width || !height) return;
    context.clearRect(0,0,width,height);
    context.lineWidth=1;
    for (const item of ground) paint(item.points,item.fill,item.stroke,!item.open);
    for (const item of roofs) paint(item.points,item.fill);
    for (const [id,place] of Object.entries(festivalPlaces)) {
      const pin = pins[id];
      const [x,y] = project(place.point);
      const selected = options.selected===id;
      const visited = options.memories.includes(id);
      const aid = options.aid===id;
      pin.hidden = x<20 || x>width-20 || y<38 || y>height-25 || (!selected && !aid && !options.picking && place.zoom && zoom<place.zoom);
      pin.style.left=x+"px";
      pin.style.top=y+"px";
      pin.setAttribute("aria-pressed",String(selected));
      pin.classList.toggle("visited",visited);
      pin.classList.toggle("hot",aid);
      const zone = options.conditions[id];
      const color = aid || selected || visited || id==="gold" && options.ticket==="gold" ? place.color : zone && options.crowd ? festivalModel.crowdLevel(zone.crowd).color : "";
      if (color) {
        const [sx,sz,rx,rz] = place.hit;
        paint([[sx-rx,0,sz-rz],[sx+rx,0,sz-rz],[sx+rx,0,sz+rz],[sx-rx,0,sz+rz]],color+"35",color);
      }
    }
    if (options.route) {
      context.lineWidth=3;
      paint(options.route.points.map(([x,z])=>[x,0,z]),null,"#9aefbf",false);
    }
  }

  function refresh() { if (!frame && visible) frame=requestAnimationFrame(draw); }
  function reset() { zoom=1; centerX=2; centerZ=1; refresh(); }
  function setZoom(factor) { zoom=Math.max(.65,Math.min(4,zoom*factor)); refresh(); }
  new ResizeObserver(([{contentRect}])=>{
    width=canvas.width=Math.round(contentRect.width);
    height=canvas.height=Math.round(contentRect.height);
    refresh();
  }).observe(canvas);
  canvas.tabIndex=0;
  canvas.addEventListener("wheel",event=>{
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setZoom(Math.exp(-event.deltaY*.001));
  },{passive:false});
  canvas.addEventListener("pointerdown",event=>{
    canvas.setPointerCapture(event.pointerId);
    drag=[event.clientX,event.clientY];
  });
  canvas.addEventListener("pointermove",event=>{
    if (!drag || !scale()) return;
    centerX-=(event.clientX-drag[0])/scale();
    centerZ-=(event.clientY-drag[1])/scale();
    drag=[event.clientX,event.clientY];
    refresh();
  });
  for (const event of ["pointerup","pointercancel"]) canvas.addEventListener(event,()=>{drag=null;});
  canvas.addEventListener("keydown",event=>{
    if (event.key==="Home") canvas.dispatchEvent(new Event("reset-view"));
    else if (event.key==="+" || event.key==="=") setZoom(1.18);
    else if (event.key==="-") setZoom(.84);
    else return;
    event.preventDefault();
  });
  return {
    supports3d:false, reset, zoom:setZoom, setMode() {}, cinema() { return null; },
    focus(id) { [centerX,centerZ]=festivalPlaces[id].hit; zoom=1.38; refresh(); },
    frameRoute:reset,
    setVisible(value) { visible=value; if (value) refresh(); },
    update(next) { options=next; refresh(); },
  };
}

function createFestivalMap(canvas, markers, makeIcon, selectPlace, onFrame) {
  const pinElements = {};
  const ground = [];
  const models = [];
  const lights = [];
  const hotspots = [];
  const shadows = [];
  const beams = [];
  const pointers = new Map();
  const renderOptions = { selected:"", crowd:false, conditions:festivalModel.zones, memories:[], ticket:"general", route:null, sos:"", aid:"", guided:false, picking:false };
  const baseYaw = Math.PI + .32;
  const overview = { x: 3, y: 1.8, z: 1, yaw: baseYaw, pitch: .86, zoom: .84, perspective: .16, distance: 120, shift: 0, detail: 0 };
  const map2d = { ...overview, yaw: 0, pitch: Math.PI / 2, perspective: 0, zoom: 1 };
  // A camera pose described relative to a stage that faces the direction `angle`.
  const viewOf = (sx, sz, angle, { dx = 0, dz = 0, yaw = 0, ...rest }) => ({
    ...overview, ...rest,
    x: sx + dx*Math.cos(angle) + dz*Math.sin(angle),
    z: sz - dx*Math.sin(angle) + dz*Math.cos(angle),
    yaw: angle + yaw,
  });
  const stageViews = {
    main: viewOf(-27, 29, Math.PI, { dz: 10.5, y: 5.1, yaw: .36, pitch: .39, zoom: 1.22, perspective: .7, distance: 60, shift: 1, detail: 1 }),
    orbit: viewOf(5.3, 30, Math.PI, { dz: 8, y: 3.4, yaw: -.3, pitch: .42, zoom: 1.2, perspective: .7, distance: 44, shift: 1, detail: 1 }),
    neon: viewOf(27.5, 25, Math.PI, { dz: 6, y: 5.4, yaw: .3, pitch: .43, zoom: 1.3, perspective: .72, distance: 45, shift: 1, detail: 1 }),
    deck: viewOf(41, -26, -.51, { dz: 4, y: 2.3, yaw: -.27, pitch: .46, zoom: 1.34, perspective: .72, distance: 43, shift: 1, detail: 1 }),
    arena: viewOf(15.6, .5, Math.PI / 2, { dz: 6, y: 2.2, yaw: .26, pitch: .57, zoom: 1.31, perspective: .75, distance: 39, shift: 1, detail: 1 }),
    chevron: viewOf(35, 9, -Math.PI / 2, { dz: 3, y: 1.9, yaw: -.13, pitch: .55, zoom: 1.35, perspective: .75, distance: 35, shift: 1, detail: 1 }),
  };
  const guideViews = [
    { ...overview, x: -40, y: 2.9, z: -27, yaw: baseYaw + .25, pitch: .56, zoom: 1.38, perspective: .55, distance: 55, detail: 1 },
    { ...stageViews.main, yaw: Math.PI - .25, shift: 0 },
    viewOf(-27, 29, Math.PI, { dz: 14.5, y: 3.2, yaw: .19, pitch: .43, distance: 37, zoom: 1.05, perspective: .7, shift: 0, detail: 1 }),
    { ...stageViews.orbit, yaw: Math.PI + .2, distance: 50, shift: 0 },
  ];
  const camera = { ...overview };
  let goal = { ...overview };
  let transition = null;
  let viewMode = "3d";
  let viewName = "";
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let frame = 0;
  let active = true;
  let gesture = null;
  let seed = 41;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (number, low, high) => Math.max(low, Math.min(high, number));
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Every builder works in local coordinates; `place` moves and turns them into the world.
  let xf = point => point;
  function place(x, z, angle, build) {
    const outer = xf, cos = Math.cos(angle), sin = Math.sin(angle);
    xf = ([px,py,pz]) => outer([x+px*cos+pz*sin, py, z-px*sin+pz*cos]);
    build();
    xf = outer;
  }

  const rect = (x, z, w, d, y = .08) => [[x-w/2, y, z-d/2], [x+w/2, y, z-d/2], [x+w/2, y, z+d/2], [x-w/2, y, z+d/2]];
  const groundPoly = (points, fill, stroke, lineWidth = 1, open = false) => ground.push({ points: points.map(xf), fill, stroke, lineWidth, open });
  const groundLine = (points, stroke, lineWidth = 1) => groundPoly(points, null, stroke, lineWidth, true);
  const face = (points, fill, stroke, lineWidth = 1) => models.push({ points: points.map(xf), fill, stroke, lineWidth });
  const line = (a, b, color, lineWidth = 1) => face([a, b], null, color, lineWidth);
  const box = (x, y, z, w, h, d, top, front, side = front) => {
    const a = rect(x, z, w, d, y);
    const b = rect(x, z, w, d, y + h);
    face(b, top);
    face([a[0], a[1], b[1], b[0]], side);
    face([a[1], a[2], b[2], b[1]], side);
    face([a[2], a[3], b[3], b[2]], front);
    face([a[3], a[0], b[0], b[3]], front);
  };
  const lamp = (x, y, z, color, size, core = 1.2) => lights.push({ point: xf([x, y, z]), color, size, core });
  const glow = (x, y, z, color, size) => hotspots.push({ point: xf([x, y, z]), color, size, core: 0 });
  const beam = (source, left, right, color) => beams.push({ source: xf(source), left: xf(left), right: xf(right), color });

  const primary = { roof: "#332348", front: "#19132b", side: "#251738", edge: "#8660ba", bright: "#b991fe", white: "#e8ccff", dark: "#48296b", deep: "#3b2454", mist: "154,87,255", screen: ["#332147","#512b7c","#693a9d","#9252c6","#bf70f2"] };
  const secondary = { roof: "#2c2346", front: "#17132b", side: "#221b3a", edge: "#46a89c", bright: "#62eadd", white: "#c1fff3", dark: "#3a2a5e", deep: "#2b2546", mist: "53,232,210", screen: ["#183f44","#23595a","#247b72","#3ca69b","#67dacc"] };
  const lime = "#b6ff4a";
  const sand = "#625846";
  const lawn = "#2e4a33";
  const greens = ["#2c4a33","#23402c","#355a3c","#1e3626"];
  const blossoms = ["#7d4fb0","#6a3f9c","#8f5ec4","#5c3488"];
  const pathKerbs = [];
  const pathSurfaces = [];
  const pathMarks = [];

  // The route highlight and the physical footpaths use the same curved centerlines.
  function tracePath(points) {
    const curve = [];
    for (let index=0; index<points.length-1; index++) {
      const a = points[Math.max(0,index-1)], b = points[index], c = points[index+1], d = points[Math.min(points.length-1,index+2)];
      const steps = Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/1.8);
      for (let step=0; step<steps; step++) {
        const t = step/steps;
        curve.push(b.map((value,axis)=>.5*((2*value)+(-a[axis]+c[axis])*t+(2*a[axis]-5*value+4*c[axis]-d[axis])*t*t+(-a[axis]+3*value-3*c[axis]+d[axis])*t*t*t)));
      }
    }
    return [...curve,points.at(-1)];
  }

  // Space Theatre plaza → Beach, Please! Stage audience field, along the avenue west of the central park.

  function addPath(points, thickness, base, stripe, traced = false, kerb = "#4d4538") {
    const curve = traced ? points : tracePath(points);
    const ribbon = (half, y) => {
      const offsets = curve.map(([x,z],index)=>{
        const last = curve[Math.max(0,index-1)], next = curve[Math.min(curve.length-1,index+1)];
        const dx = next[0]-last[0], dz = next[1]-last[1], length = Math.hypot(dx,dz);
        return [[x-dz/length*half,y,z+dx/length*half],[x+dz/length*half,y,z-dx/length*half]];
      });
      return [...offsets.map(pair=>pair[0]),...offsets.map(pair=>pair[1]).reverse()];
    };
    pathKerbs.push({points:ribbon(thickness*.59,.08),fill:kerb});
    pathSurfaces.push({points:ribbon(thickness*.49,.09),fill:base});
    if (!stripe) return;
    curve.slice(0, -1).forEach(([x,z], index) => {
      if (index%3!==0) return;
      const [endX, endZ] = curve[index + 1];
      const dx = endX - x, dz = endZ - z;
      const length = Math.hypot(dx,dz);
      const sx = -dz / length, sz = dx / length;
      const strip = (start, end, half, y) => [
        [x+dx*start+sx*half,y,z+dz*start+sz*half], [x+dx*end+sx*half,y,z+dz*end+sz*half],
        [x+dx*end-sx*half,y,z+dz*end-sz*half], [x+dx*start-sx*half,y,z+dz*start-sz*half],
      ];
      pathMarks.push({points:strip(.1,.65,.085,.13),fill:stripe});
    });
  }

  function oval(x,z,rx,rz,y=.06,sides=18) {
    return Array.from({length:sides},(_,index)=>{
      const angle = index/sides*Math.PI*2;
      return [x+Math.cos(angle)*rx,y,z+Math.sin(angle)*rz];
    });
  }

  function shade(x,z,rx,rz,rings=3) {
    for (let ring=0; ring<rings; ring++) {
      const scale = 1-ring*.19;
      shadows.push({points:oval(x,z,rx*scale,rz*scale,.18,12).map(xf),fill:ring===0 ? "#08081215" : "#07081224"});
    }
  }

  function fence(x, z, w, d, color) {
    const edge = rect(x,z,w,d,.35);
    edge.forEach((point, index) => {
      const next = edge[(index + 1) % edge.length];
      const span = Math.hypot(next[0]-point[0],next[2]-point[2]);
      line([point[0],.89,point[2]],[next[0],.89,next[2]],color,1);
      for (let offset = 0; offset < span - .1; offset += 2.3) {
        const a = offset/span;
        const px = point[0] + (next[0]-point[0])*a;
        const pz = point[2] + (next[2]-point[2])*a;
        line([px,.07,pz],[px,1.04,pz],color,1);
        if (Math.floor(offset / 2.3) % 3 === 0) lamp(px,.65,pz,color,3.4,.65);
      }
    });
  }

  // ---------- Stages ----------

  function stage(x, z, scale, theme) {
    const b = (px, py, pz, w, h, d, ...colors) => box(x+px*scale,py*scale,z+pz*scale,w*scale,h*scale,d*scale,...colors);
    const p = (px,py,pz) => [x+px*scale,py*scale,z+pz*scale];
    const l = (a, end, color, size) => line(p(...a),p(...end),color,size);
    const gl = (px,py,pz,color,size,core) => lamp(...p(px,py,pz),color,size*scale,core);
    shade(x+2,z+3,21*scale,12*scale);
    b(0,.03,.1,30,1.2,13.7,theme.dark,theme.front,theme.roof);
    b(0,1.2,-1,23,1.25,10.1,theme.front,theme.deep,theme.side);
    b(0,1.25,6.1,26,.29,.65,theme.bright,theme.edge,theme.dark);
    b(0,11.95,-5.2,22.5,1.25,.6,theme.roof,theme.side,theme.front);
    b(0,2.2,-5.2,22.5,1.13,.6,theme.roof,theme.side,theme.front);
    for (const side of [-1,1]) b(side*9.95,3.33,-5.2,2.6,8.62,.6,theme.roof,theme.side,theme.front);
    b(0,13,-1.5,25.5,1.4,10.5,theme.roof,theme.dark,theme.side);
    b(0,14.35,-2.4,22,.9,8.7,theme.deep,theme.front,theme.side);
    b(0,15.25,-3.6,16,.56,6,theme.roof,theme.dark,theme.side);
    b(0,12.75,3.9,25.5,.35,.45,theme.bright,theme.edge);
    b(0,14.1,3.9,25.4,.13,.17,theme.edge,theme.edge);
    b(-12.2,2.3,.15,.5,10.7,7.05,theme.edge,theme.dark,theme.side);
    b(12.2,2.3,.15,.5,10.7,7.05,theme.edge,theme.dark,theme.side);
    for (const side of [-1,1]) {
      const tower = side * 13;
      b(side*15.3,.2,-2,1.05,11.8,1.2,"#716885","#3a344b");
      b(tower,.45,1.9,3.2,11.6,4.5,theme.roof,theme.side,theme.front);
      b(tower,12.05,1.9,3.15,.35,4.35,theme.edge,theme.deep);
      b(tower,2.1,4.19,1.65,8.6,.23,theme.dark,theme.dark);
      for (let level = 0; level < 9; level++) {
        l([tower-.88,2.6+level*.96,4.34],[tower+.88,2.6+level*.96,4.34],level%3 ? theme.edge : theme.white,1.2);
      }
      for (let level = 0; level < 5; level++) {
        l([side*11.64,2.5+level*1.9,4.12],[side*12.28,4.3+level*1.9,4.12],theme.edge,.9);
        l([side*12.28,2.5+level*1.9,4.12],[side*11.64,4.3+level*1.9,4.12],theme.edge,.9);
      }
      b(side*8.5,2.45,.9,2,5.8,1.8,theme.roof,theme.front);
      for (let k=0;k<4;k++) l([side*8.5-.7,3.25+k,1.85],[side*8.5+.7,3.25+k,1.85],theme.edge,.8);
      gl(tower,10.6,4.35,theme.bright,8,.85);
      const wing = side*10.18;
      for (let row=0;row<10;row++) {
        face([p(wing-.68,3.2+row*.85,-2.1),p(wing+.68,3.2+row*.85,-2.1),p(wing+.68,3.9+row*.85,-2.1),p(wing-.68,3.9+row*.85,-2.1)],theme.screen[(row+2)%5]);
      }
    }
    for (let k=-12;k<12;k+=1.85) {
      l([k,12.96,4.01],[k+.93,14.06,4.01],"#bdb2cc",1);
      l([k+.93,14.06,4.01],[k+1.85,12.96,4.01],"#81758f",.85);
    }
    for (const z of [-6.5,-3.6,-.7,2.2]) l([-10.2,15.29,z],[10.2,15.29,z],"#625477",.8);
    const screen = (px, py, w, h, color) => face([p(px,py,-4.32),p(px+w,py,-4.32),p(px+w,py+h,-4.32),p(px,py+h,-4.32)],color);
    for (let row=0;row<11;row++) {
      for (let col=0;col<29;col++) {
        const wave = Math.sin(col*.43-row*.62)*.9+Math.cos(col*.2+row*.72);
        const color = theme.screen[clamp(Math.round(2 + wave + (random()-.45)),0,4)];
        screen(-8.5+col*.59,3.46+row*.735,.584,.724,color);
      }
    }
    const signal = [[-6,7.2,-4.23],[-3.6,7.2,-4.23],[-2.2,9,-4.23],[-.7,5.82,-4.23],[1.35,10.08,-4.23],[2.7,7.2,-4.23],[6,7.2,-4.23]];
    signal.slice(0,-1).forEach((point,i) => l(point,signal[i+1],theme.white,2));
    b(0,2.32,1.25,7.5,2.05,2.35,theme.roof,theme.dark,theme.side);
    b(0,2.72,2.48,6.8,.33,.1,theme.bright,theme.edge);
    b(0,4.38,1.12,.65,1,.65,theme.white,theme.deep);
    for(let k=-10;k<=10;k+=2) {
      gl(k,12.48,4.2,k%4 ? theme.white : theme.bright,8,1);
      l([k,12.55,4],[k,13.9,4],theme.edge,.72);
    }
    for(let k=-3;k<=3;k++) gl(k*3.09,1.55,6.54,theme.bright,7,1);
    for (const [index, offset] of [-9,-4,4,9].entries()) {
      beam(p(offset,12.2,4.7), p(offset+(index-1.5)*4-3,0,21+index*1.2), p(offset+(index-1.5)*4+3,0,21+index*1.2), theme.mist);
    }
    glow(...p(0,6.9,1.5), "rgba("+theme.mist+",.27)", 88*scale);
    glow(...p(0,.1,9), "rgba("+theme.mist+",.36)", 69*scale);
  }

  // Stepped side wings that fan outward from a stage, like spread wings.
  function stageWings(scale, theme, steps = 2) {
    for (const side of [-1,1]) for (let step=0; step<steps; step++) {
      place(side*(16.6+step*2.75)*scale, (-1.2+step*1.9)*scale, side*(.34+step*.16), () => {
        const h = (9.4-step*2.6)*scale, w = 2.7*scale, d = 3.6*scale;
        box(0,.05,0,w,h,d,theme.roof,theme.front,theme.side);
        box(0,h+.05,0,w+.2*scale,.3*scale,d+.2*scale,theme.edge,theme.deep);
        for (let row=0; row<Math.floor((h-1.2*scale)/(1.1*scale)); row++) {
          const y = .9*scale+row*1.1*scale;
          face([[-w*.38,y,d/2+.03],[w*.38,y,d/2+.03],[w*.38,y+.75*scale,d/2+.03],[-w*.38,y+.75*scale,d/2+.03]],theme.screen[(row+step+3)%5]);
        }
        lamp(0,h,d/2,theme.bright,7*scale,.9);
      });
    }
  }

  function neonBox(x, z) {
    const W = 15, D = 19, dark = ["#1b1a1f","#121116","#18171c"];
    shade(x+1.5,z+2,11,13);
    box(x,.05,z,W,8,D,...dark);
    box(x+1,8.05,z+1.5,12,5,15,"#1d1c22","#121116","#18171c");
    box(x+1,13.05,z+1.5,12.4,.3,15.4,"#2a2a30",lime);
    const north = z-D/2-.03;
    // stage opening on the north face
    face([[x-2.5,.9,north],[x+5.5,.9,north],[x+5.5,6.2,north],[x-2.5,6.2,north]],"#2a1840","#c13df0",1.2);
    for (let k=-2;k<=5;k+=1.6) lamp(x+k,6,north-.05,"#e27bff",7,.9);
    // checkered band and zigzag graphics
    for (let row=0; row<2; row++) for (let col=0; col<12; col++) {
      if ((row+col)%2) continue;
      const x0 = x-W/2+.3+col*1.2, y0 = 6.5+row*.7;
      face([[x0,y0,north],[x0+1.2,y0,north],[x0+1.2,y0+.7,north],[x0,y0+.7,north]],lime);
    }
    for (let row=0; row<4; row++) for (let col=0; col<3; col++) {
      if ((row+col)%2) continue;
      const x0 = x-W/2+.4+col*1.3, y0 = .9+row*1.3;
      face([[x0,y0,north],[x0+1.3,y0,north],[x0+1.3,y0+1.3,north],[x0,y0+1.3,north]],lime);
    }
    const upperNorth = z+1.5-7.5-.03;
    const zig = Array.from({length:12},(_,k)=>[x-5+k*1.1,9.4+(k%2)*1.8,upperNorth]);
    zig.slice(0,-1).forEach((point,k)=>line(point,zig[k+1],lime,2));
    const west = x-W/2-.03;
    for (let k=0;k<7;k++) line([west,1+k%2*2.6,z-8+k*2.4],[west,1+(k+1)%2*2.6,z-8+(k+1)*2.4],lime,1.8);
    for (let k=0;k<5;k++) face([[west,4.6,z-7+k*3.2],[west,4.6,z-5.4+k*3.2],[west,7.2,z-5.4+k*3.2],[west,7.2,z-7+k*3.2]],k%2 ? "#c13df0" : "#7b3fd0");
    box(x+W/2+.3,1.5,z+3,.6,5,6,"#c13df0","#9a2fd0");
    box(x+W/2+.3,1.5,z-5,.6,3.5,4,"#7b3fd0","#5b2aa0");
    // geodesic dome on the north-west corner
    const dome = [x-5,8.05,z-6.6], radius = 2.5;
    const domePoint = (lat,lon) => [dome[0]+Math.cos(lat)*Math.cos(lon)*radius, dome[1]+Math.sin(lat)*radius, dome[2]+Math.cos(lat)*Math.sin(lon)*radius];
    for (let ring=0; ring<4; ring++) for (let seg=0; seg<10; seg++) {
      const a = ring/4*Math.PI/2, b = (ring+1)/4*Math.PI/2, c = seg/10*Math.PI*2, d = (seg+1)/10*Math.PI*2;
      face([domePoint(a,c),domePoint(a,d),domePoint(b,d),domePoint(b,c)],(ring+seg)%2 ? "#4f7a18" : "#629626","#d8ff6a",.6);
    }
    lamp(dome[0],dome[1]+radius,dome[2],lime,14,1.4);
    glow(dome[0],dome[1]+1,dome[2],"rgba(182,255,74,.35)",60);
    for (let k=-5;k<=7;k+=2) lamp(x+k,13.4,z-6.1,k%4 ? "#e8ffc0" : lime,6,.8);
    glow(x,.2,z-12,"rgba(193,61,240,.3)",70);
    beam([x+1.5,5.5,north],[x-6,0,z-24],[x+1,0,z-24],"182,255,74");
    beam([x+1.5,5.5,north],[x+3,0,z-24],[x+10,0,z-24],"193,61,240");
  }

  function deckStage() {
    shade(0,1,11,6);
    box(0,.05,0,18,1.3,8,"#2a1d40","#1a1228","#22182f");
    box(0,1.35,-3.2,16.5,7.2,1,"#1d1530","#140f22","#1a1328");
    for (let row=0; row<4; row++) for (let col=0; col<12; col++) {
      const x0 = -6.6+col*1.1, y0 = 2.4+row*1.3;
      face([[x0,y0,-2.68],[x0+1.05,y0,-2.68],[x0+1.05,y0+1.25,-2.68],[x0,y0+1.25,-2.68]],(row*3+col)%7===0 ? "#8fd13a" : primary.screen[(row+col)%5]);
    }
    for (const side of [-1,1]) {
      box(side*8.4,1.35,-.6,1.4,8,4.6,"#2a1d40","#1a1228","#22182f");
      line([side*9.2,1.35,3.3],[side*9.2,8.6,3.3],"#6b5a85",1);
      lamp(side*8.4,9.3,1.7,"#b98aff",9,1);
    }
    face([[-9.8,10.6,-4.4],[9.8,10.6,-4.4],[9.8,9.1,3.4],[-9.8,9.1,3.4]],"#24183a","#8c5fd6",.8);
    face([[-9.8,9.1,3.4],[9.8,9.1,3.4],[9.8,8.5,3.4],[-9.8,8.5,3.4]],"#7a3fd0");
    for (const side of [-1,1]) face([[side*9.8,10.6,-4.4],[side*9.8,9.1,3.4],[side*9.8,8.5,3.4],[side*9.8,10,-4.4]],"#1d1530");
    face([[-8.4,10.57,-3.6],[8.4,10.57,-3.6],[8.4,9.37,2.6],[-8.4,9.37,2.6]],"#5f9a2e",lime,.9);
    for (let k=-8;k<=8;k+=2) lamp(k,8.45,3.5,k%4 ? "#e8ccff" : lime,7,.9);
    for (const k of [-6,0,6]) beam([k,8.4,3.4],[k*1.6-3,0,18],[k*1.6+3,0,18],"154,87,255");
    glow(0,4,2,"rgba(154,87,255,.25)",70);
    crowd(0,9.5,14,6,40,["#765b9e","#a587ca","#9fd35a","#8b6d9f"]);
  }

  // Half-round stage with an arched shell; used by NIBIRU Arena and Berăria NIBIRU.
  function semiPlatform(radius) {
    const top = Array.from({length:11},(_,k)=>{
      const t = k/10*Math.PI;
      return [Math.cos(t)*radius,1.1,-1.5+Math.sin(t)*radius*.9];
    });
    top.forEach((point,k)=>{
      const next = top[(k+1)%top.length];
      face([[point[0],.05,point[2]],[next[0],.05,next[2]],[next[0],1.1,next[2]],point],"#24173a");
    });
    face(top,"#3a2458","#8a5ad0",.7);
  }

  function semiStage(radius) {
    shade(0,0,radius*1.1,radius);
    semiPlatform(radius);
    const R = radius*.85;
    const arc = (angle,depth) => [Math.cos(angle)*R,1.1+Math.sin(angle)*R,depth];
    for (let k=0;k<8;k++) {
      const a = k/8*Math.PI, b = (k+1)/8*Math.PI;
      face([arc(a,-1.9),arc(b,-1.9),arc(b,.9),arc(a,.9)],k%2 ? "#5a2f8a" : "#6d3aa6","#9a6ad6",.6);
      line(arc(a,.92),arc(b,.92),"#ff9fd8",2);
      lamp(...arc(a,.95),k%2 ? "#ffd1ef" : "#ff9fd8",8,1);
    }
    glow(0,2,1.5,"rgba(255,120,210,.3)",60);
    beam([0,4,1],[-6,0,11],[0,0,12],"255,120,210");
    beam([0,4,1],[0,0,12],[6,0,11],"154,87,255");
  }

  function chevronStage() {
    shade(0,0,4.5,4);
    semiPlatform(3.4);
    for (const side of [-1,1]) line([side*3,1.1,-1.2],[side*3.3,5.5,-1.4],"#cfc9e0",1.2);
    line([0,1.1,-1.5],[0,6.2,-1.5],"#cfc9e0",1.2);
    for (const side of [-1,1]) face([[0,6.2,2.2],[0,6.5,-.9],[side*4.3,5.6,-2.5],[side*4.3,5.3,.3]],"#ecebf3","#b9b4cc",.7);
    for (let k=-2;k<=2;k++) lamp(k*1.3,5.4,1,k%2 ? "#ffffff" : "#c9b8ff",7,.9);
    glow(0,1.5,2,"rgba(220,210,255,.25)",40);
  }

  // ---------- Small builders ----------

  function canopy(x,z,scale,colors = greens) {
    shadows.push({points:oval(x+.6*scale,z+.8*scale,2.1*scale,1.9*scale,.18,8).map(xf),fill:"#07081224"});
    face([[x-.12*scale,.1,z],[x+.12*scale,.1,z],[x+.12*scale,1.7*scale,z],[x-.12*scale,1.7*scale,z]],"#3a2f2a");
    const turn = random()*Math.PI;
    const ring = (r,y) => Array.from({length:6},(_,k)=>[x+Math.cos(turn+k/6*Math.PI*2)*r,y,z+Math.sin(turn+k/6*Math.PI*2)*r]);
    const skirt = ring(1.7*scale,1.4*scale), mid = ring(2.1*scale,2.7*scale), top = [x,4.1*scale,z];
    skirt.forEach((point,k)=>{
      const next = (k+1)%6;
      face([point,skirt[next],mid[next],mid[k]],colors[k%colors.length]);
      face([mid[k],mid[next],top],colors[(k+2)%colors.length]);
    });
  }

  function palm(x,z,scale=1) {
    shadows.push({points:oval(x+1,z+1,2.2*scale,1.8*scale,.18,8).map(xf),fill:"#07081224"});
    const lean = (random()-.5)*.8, top = [x+lean,6*scale,z+lean*.5];
    face([[x-.18*scale,.1,z],[x+.18*scale,.1,z],[top[0]+.12,top[1],top[2]],[top[0]-.12,top[1],top[2]]],"#5d4a3b");
    for (let k=0;k<7;k++) {
      const a = k/7*Math.PI*2+lean, reach = 2.6*scale;
      const tip = [top[0]+Math.cos(a)*reach,top[1]-1.3*scale,top[2]+Math.sin(a)*reach];
      const sx = -Math.sin(a)*.45*scale, sz = Math.cos(a)*.45*scale;
      face([top,[ (top[0]+tip[0])/2+sx, top[1]-.2*scale, (top[2]+tip[2])/2+sz ],tip,[ (top[0]+tip[0])/2-sx, top[1]-.2*scale, (top[2]+tip[2])/2-sz ]],k%2 ? "#2f6a3a" : "#3c7f45");
    }
  }

  function kiosk(x,z,angle,roof="#7b3fd0",wall="#3b2758") {
    place(x,z,angle,()=>{
      shade(.4,.5,2,1.7,1);
      box(0,.08,0,2.6,2.1,2.2,roof,wall,"#2e2046");
      box(0,2.18,.1,3,.22,2.6,roof,"#4a2f70");
      box(0,1,1.12,2.2,.18,.25,"#e8c9a0","#a8865f");
      lamp(0,1.7,1.25,"#ffd59a",6,.8);
    });
  }

  function stall(x,z,roof,wall) {
    shade(x+.8,z+.95,4.1,3.5);
    box(x,.1,z,5.6,2.65,4,roof,wall,"#453940");
    box(x,2.75,z,6.1,.25,4.4,roof,"#58444d");
    box(x,1.12,z+2.03,4.55,1.03,.12,"#f9cb9b","#be8969");
    box(x,.9,z+2.27,4.9,.24,.52,"#e1a075","#876253");
    for (const dx of [-1.8,0,1.8]) lamp(x+dx,2.18,z+2.7,"#ffd3a1",10,1.08);
  }

  function tent(x,z,accent,muted,scale=1) {
    shade(x+.7,z+.9,3.8*scale,3.4*scale);
    box(x,.05,z,4.8*scale,.3,4.35*scale,"#40354a","#252030");
    const lower = rect(x,z,4.5*scale,4*scale,2.55*scale);
    const peak = [x,4.75*scale,z];
    lower.forEach((point,index) => {
      line([point[0],.2,point[2]],point,"#665575",.95);
      face([point,lower[(index+1)%4],peak], index%2 ? muted : accent);
    });
    lamp(x,2.51*scale,z+2.06*scale,"#ffd69a",6,1.05);
  }

  function pavilion(x,z,radius,height,roof,wall) {
    shade(x+1,z+1,radius*1.4,radius*1.3);
    const ring = y => Array.from({length:10},(_,k)=>[x+Math.cos(k/10*Math.PI*2)*radius,y,z+Math.sin(k/10*Math.PI*2)*radius]);
    const low = ring(.05), high = ring(height), eave = ring(height).map(([px,py,pz])=>[x+(px-x)*1.2,py,z+(pz-z)*1.2]);
    low.forEach((point,k)=>{
      const next = (k+1)%10;
      face([point,low[next],high[next],high[k]],k%2 ? wall : "#2e2046");
      face([eave[k],eave[next],[x,height+radius*.7,z]],k%2 ? roof : "#6a35b8");
    });
    lamp(x,height+radius*.7,z,"#e0b8ff",9,1);
  }

  function picnic(x,z) {
    box(x,.71,z,2.35,.22,1.25,"#aa7c5c","#725442");
    for (const side of [-1,1]) {
      box(x+side*.78,.12,z,.21,.62,1.06,"#6b4e42","#524035");
      box(x,.45,z+side*.95,2.35,.22,.42,"#96694f","#624938");
    }
  }

  function festoon(x1,z1,x2,z2,height=4.5) {
    const at = t => [x1+(x2-x1)*t,height-3.4*t*(1-t),z1+(z2-z1)*t];
    for (const t of [0,1]) {
      const [x,y,z] = at(t);
      box(x,.08,z,.14,y,.14,"#9e8b76","#5c5245");
    }
    for (let step=0;step<12;step++) {
      line(at(step/12),at((step+1)/12),"#b29570",.75);
      lamp(...at((step+.45)/12),"#ffd79a",7,.82);
    }
  }

  function aidBooth(x,z,scale=1) {
    shade(x+.5,z+.7,5.4*scale,4.3*scale);
    box(x,.1,z,8.5*scale,.35,7*scale,"#3c4f59","#343d47");
    box(x,.45,z,7*scale,3.25*scale,5.55*scale,"#285957","#3d6864","#2a4e4e");
    box(x,3.68*scale,z,7.2*scale,.27,5.8*scale,"#74b1a5","#406961");
    box(x,1.85*scale,z+2.81*scale,2.55*scale,.68*scale,.13,"#9affd5","#70c7ad");
    box(x,1.17*scale,z+2.87*scale,.7*scale,2.04*scale,.13,"#9affd5","#70c7ad");
    box(x,3.98*scale,z,2.4*scale,.2,.7*scale,"#9affd5","#70c7ad");
    box(x,3.98*scale,z,.7*scale,.2,2.4*scale,"#9affd5","#70c7ad");
    glow(x,1.4,z+2*scale,"rgba(92,239,192,.29)",33*scale);
  }

  // Lilac gate canopies with parallel queue lanes; local +z points into the festival.
  function gate(lanes, scale=1) {
    const span = 3.2*scale;
    for (let k=0;k<=lanes;k++) {
      const lx = (k-lanes/2)*span;
      groundLine([[lx,.12,-9*scale],[lx,.12,-1.4*scale]],"#d9a3e8aa",1);
      box(lx,.08,0,.3*scale,3.4*scale,.3*scale,"#d9a3e8","#8e5aa0");
    }
    for (let k=0;k<lanes;k++) {
      const cx = (k-(lanes-1)/2)*span;
      box(cx,3.45*scale,0,span*.94,.35*scale,3.4*scale,"#f0b8f0","#b072b8","#c487cc");
      box(cx,.08,.4,.5*scale,1*scale,.5*scale,"#9e98b5","#5d5872");
      lamp(cx,3.3*scale,1.7*scale,"#ffd0ff",7,.9);
    }
    box(0,3.85*scale,1.75*scale,lanes*span,.9*scale,.3*scale,"#f5c4f6","#c487cc");
    glow(0,2.2,0,"rgba(233,150,240,.22)",40*scale);
  }

  function crowd(x,z,w,d,amount,colors) {
    for (let k=0;k<amount;k++) {
      const [cx,,cz] = xf([x+(random()-.5)*w,0,z+(random()-.5)*d]);
      const color = colors[Math.floor(random()*colors.length)];
      const height = 1.16+random()*.53;
      const tilt = (random()-.5)*.25;
      models.push({ points: [[cx,height*.55,cz]], person: { x: cx, z: cz, height, tilt, color } });
    }
  }

  // ---------- Ground, roads, beach and sea ----------

  function roundedOutline(x0,z0,x1,z1,r) {
    const points = [];
    const corner = (cx,cz,start) => {
      for (let k=0;k<=4;k++) {
        const a = start+k/4*Math.PI/2;
        points.push([cx+Math.cos(a)*r,cz+Math.sin(a)*r]);
      }
    };
    const run = (ax,az,bx,bz) => {
      const steps = Math.ceil(Math.hypot(bx-ax,bz-az)/7);
      for (let k=1;k<steps;k++) points.push([ax+(bx-ax)*k/steps,az+(bz-az)*k/steps]);
    };
    corner(x0+r,z0+r,Math.PI); run(x0+r,z0,x1-r,z0);
    corner(x1-r,z0+r,Math.PI*1.5); run(x1,z0+r,x1,z1-r);
    corner(x1-r,z1-r,0); run(x1-r,z1,x0+r,z1);
    corner(x0+r,z1-r,Math.PI/2); run(x0,z1-r,x0,z0+r);
    return points;
  }

  const outline = roundedOutline(-58,-45,66,49,5);
  const footprint = outline.map(([x,z]) => [x,0,z]);
  const parkCorners = [[-50,-41],[-28,-43],[-6,-41],[14,-42],[32,-40],[45,-38],[50,-32],[51,-10],[51,15],[50,36],[45,42],[20,43],[-10,43],[-38,43],[-52,40],[-56,30],[-56,0],[-56,-28],[-50,-41]];
  const park = tracePath(parkCorners).slice(0,-1);
  const flat = (points,y) => points.map(([x,z])=>[x,y,z]);

  groundPoly(footprint,"#24272c","#5f5a55",1.2);
  // east road, sidewalk, beach and sea
  groundPoly(rect(53.8,2,4.2,94,.03),"#1c1d22","#3e3f46",.8);
  groundPoly(rect(-1.5,46.2,111,3.6,.03),"#1c1d22","#3e3f46",.8);
  for (let z=-42;z<44;z+=4) groundLine([[53.8,.05,z],[53.8,.05,z+2]],"#d8d2c066",1);
  for (let x=-54;x<52;x+=4) groundLine([[x,.05,46.2],[x+2,.05,46.2]],"#d8d2c066",1);
  const shore = Array.from({length:21},(_,k)=>[60.6+Math.sin(k*.9)*.7,-45+k*4.7]);
  groundPoly([[56.2,.035,-45],...shore.map(([x,z])=>[x,.035,z]),[56.2,.035,49]],"#a48a55","#c9ad73",.8);
  groundPoly([...shore.map(([x,z])=>[x,.03,z]),[66,.03,49],[66,.03,-45]],"#1d5a70","#5fb7c9",1);
  for (let row=0; row<4; row++) {
    const x = 61.8+row*1.1;
    for (let z=-42+row*2.5; z<46; z+=9) groundLine(Array.from({length:6},(_,k)=>[x+Math.sin(k*1.2)*.25,.06,z+k*.9]),"#8fd8e6"+(row ? "55" : "99"),1);
  }

  // park: sand base with lawns on top
  groundPoly(flat(park,.04),sand,"#81735a",1.2);
  const lawns = [
    [[-41,-12],[-36,-14.5],[-24,-14],[-13,-13],[-10,-10],[-10,22],[-41,22]],
    [[-56,-28],[-48,-31],[-43,-27],[-43,40],[-52,40],[-56,30]],
    [[-50,-41],[-28,-43],[-6,-41],[14,-42],[32,-40],[44,-37.5],[40,-35],[30,-36],[10,-36.5],[-10,-36],[-30,-37.5],[-44,-36]],
    [[-56,30],[-52,40],[-38,43],[-10,43],[20,43],[45,42],[50,36],[48,37.5],[20,38.5],[-10,38],[-40,38.5],[-54,34]],
    [[32,-36],[44,-37.5],[50,-32],[51,15],[50,36],[46,36],[46,24],[38,22],[37,14],[37,-12],[33,-20]],
    [[0,-6],[14.5,-6],[14.5,12.5],[0,12.5]],
  ];
  for (const shape of lawns) groundPoly(flat(shape,.06),lawn,"#3f6044",.8);
  groundPoly(oval(-38,-18,4.5,3.4,.06,14),lawn,"#3f6044",.8);
  for (let count=0;count<260;count++) {
    const x = -55+random()*105, z = -40+random()*82;
    const size = .13+random()*.5;
    const colors = ["#a7a07826","#7b956a28","#121e2535","#90a77628","#bbb08220"];
    groundPoly([[x,.065,z],[x+size*1.9,.065,z-size*.35],[x+size*.6,.065,z+size]],colors[count%colors.length]);
  }

  // paths across the lawns and the marked route
  addPath([[0,-6],[14.5,12.5]],1.9,"#6d6250",null);
  addPath([[14.5,-6],[0,12.5]],1.9,"#6d6250",null);
  addPath([[-43,-26],[-42,-14],[-42,0],[-42,22],[-42,38]],2.2,"#6d6250",null);
  for (const path of festivalModel.paths) addPath(path.points,2.6,"#6d6250","#c9a18c80");
  ground.push(...pathKerbs,...pathSurfaces,...pathMarks);
  for (const [x,z,r] of [[7.25,3.25,2.3],[-33.6,-11.5,2.6],[-6,-25,2.4],[-43,-1,1.8],[30,-20,2.2]]) {
    groundPoly(oval(x,z,r,r,.11,20),"#776a54","#9d8c6c",1);
    groundPoly(oval(x,z,r*.45,r*.45,.12,14),"#4d6b3f","#7d9a5c",.6);
  }

  // Beach, Please! Stage audience field: Golden Circle, general access, neon walkway and FOH tower.
  groundPoly(rect(-27,14.8,18,11.4,.16),"#765c43","#edaf62",1.45);
  groundPoly(rect(-26,-1.5,28,15,.16),"#514766","#aa8ecb",1.35);
  groundPoly(rect(-27,14.8,16.6,10,.18),"#765945","#d19c68",.65);
  groundPoly(rect(-26,-1.5,26.6,13.6,.18),"#524460","#816797",.65);
  for (let x=-38;x<=-14;x+=4) groundLine([[x,.19,-7.8],[x,.19,4.8]],"#705a874c",.55);
  for (let z=-6;z<6;z+=3.2) groundLine([[-39,.19,z],[-13,.19,z]],"#705a8758",.55);
  groundPoly(rect(-27,14.1,1.3,13.4,.2),"#8fd13a","#c6ff4a",1);
  fence(-27,14.8,18,11.4,"#b58556");
  fence(-26,-1.5,28,15,"#795c9c");
  groundPoly(oval(-27,6.5,2,2,.21,16),"#b6ff4a40",lime,1.2);
  box(-27,.1,6.5,2.4,2.1,2.4,"#2b2440","#1a1528");
  box(-27,2.2,6.5,2.9,.22,2.9,lime,"#7fb534");
  lamp(-27,2.6,6.5,lime,9,1);

  // Space Theatre plaza with a raked spiral, framed by palms.
  groundPoly(oval(5.3,19,6.4,5.8,.15,30),"#6f6450","#a8946f",1);
  const spiral = Array.from({length:120},(_,k)=>{
    const t = k/119, angle = t*Math.PI*2*3.2;
    return [5.3+Math.cos(angle)*(.3+t*5.6),.17,19+Math.sin(angle)*(.3+t*5.6)*.9];
  });
  groundLine(spiral,"#cdb88e",1.1);

  // NIBIRU Arena: round sand floor with sunburst lines.
  groundPoly(oval(22.5,.5,6.8,6.8,.12,32),"#76674f","#b49b72",1);
  for (let k=0;k<24;k++) {
    const a = k/24*Math.PI*2;
    groundLine([[22.5+Math.cos(a)*1.2,.14,.5+Math.sin(a)*1.2],[22.5+Math.cos(a)*6.5,.14,.5+Math.sin(a)*6.5]],"#d8c095aa",.9);
  }
  groundPoly(oval(22.5,.5,1.2,1.2,.14,14),"#c9a15c","#f1d39a",.8);

  // Sports court inside the food court.
  groundPoly(rect(-5,-17,6.5,6.5,.15),"#2c5a9e","#e8eefc",1);
  groundLine([[-8.25,.17,-17],[-1.75,.17,-17]],"#e8eefc",.9);
  groundLine(oval(-5,-17,1.2,1.2,.17,16).concat([[-3.8,.17,-17]]),"#e8eefc",.9);

  // ---------- Structures ----------

  place(-27,29,Math.PI,()=>{
    stage(0,0,1,primary);
    stageWings(1,primary);
    for (const side of [-1,1]) {
      palm(side*22.6,2.5,1.1);
      palm(side*24.2,-1.5,1.25);
      palm(side*21.8,-4.5,1.05);
    }
  });
  place(5.3,30,Math.PI,()=>{
    stage(0,0,.76,secondary);
    stageWings(.76,secondary);
  });
  for (const z of [14.2,17.6,21,24.2]) {
    palm(-1.6,z,.95);
    palm(12.2,z,.95);
  }
  kiosk(-4.2,20,Math.PI/2);
  kiosk(-4.2,23.4,Math.PI/2);
  kiosk(14.8,20,-Math.PI/2);
  kiosk(14.8,23.4,-Math.PI/2);

  neonBox(27.5,25);
  pavilion(38,34,3,2.8,"#9a4fe0","#5a2f8a");

  place(41,-26,-.51,deckStage);
  box(46,.05,-15,6,3,6,"#4b2d74","#2c1d46","#38245a");
  for (const [a,b,c] of [[[43,3.05,-18],[49,3.05,-18],[46,5.6,-15]],[[49,3.05,-18],[49,3.05,-12],[46,5.6,-15]],[[49,3.05,-12],[43,3.05,-12],[46,5.6,-15]],[[43,3.05,-12],[43,3.05,-18],[46,5.6,-15]]]) face([a,b,c],"#8c4fe0","#b98aff",.6);
  box(46,.05,-10.6,3.2,2.2,2.4,"#7b3fd0","#3b2758");
  lamp(46,5.7,-15,"#d8b8ff",9,1);

  // Zipline from the Essence Stage towards the middle of the site.
  box(34,.05,-27,.7,11,.7,"#4a4058","#2e283a");
  box(16.5,.05,-8.5,.6,4.2,.6,"#4a4058","#2e283a");
  line([34,11,-27],[16.5,4.2,-8.5],"#ddd4ee",1.2);
  lamp(34,11.1,-27,lime,8,1);
  lamp(16.5,4.3,-8.5,lime,7,1);
  lamp(26,7.6,-18.3,"#ffd59a",6,1);

  place(15.6,.5,Math.PI/2,()=>semiStage(4.8));
  for (let k=0;k<=7;k++) {
    const a = (-100+k*15.7)/180*Math.PI;
    const x = 22.5+Math.cos(a)*9.3, z = .5+Math.sin(a)*9.3;
    kiosk(x,z,Math.atan2(22.5-x,.5-z),k%2 ? "#7b3fd0" : "#9a4fe0");
  }
  place(35,9,-Math.PI/2,chevronStage);

  // Central park: X-shaped paths and purple-blossom trees.
  for (const [x,z] of [[2,-3.5],[4.5,-4.2],[10,-4],[12.6,-3.2],[2.2,10],[5,10.6],[10.2,10.4],[12.6,9.6],[1.6,3.3],[12.9,3.3],[3.3,.2],[11.4,.4],[3.4,6.6],[11.2,6.4]]) canopy(x,z,.55+random()*.15,blossoms);
  for (const [x,z] of [[-39.5,-19],[-37,-17],[-36.4,-19.6],[-39,-16.6],[-41.2,-18]]) canopy(x,z,.5,["#c983d8","#b36cc8","#d99be4","#a25cb8"]);

  // Food court: rows of stalls, picnic tables and string lights.
  for (let k=0;k<13;k++) kiosk(-16+k*3.3,-30.5,0,k%3 ? "#7b3fd0" : "#9a4fe0");
  for (let k=0;k<5;k++) {
    kiosk(-13+k*3.2,-22.8,0,k%2 ? "#7b3fd0" : "#8a45d8");
    kiosk(-13+k*3.2,-11.4,Math.PI,k%2 ? "#8a45d8" : "#7b3fd0");
  }
  for (let k=0;k<4;k++) {
    kiosk(2.6+k*3.1,-19.6,0,k%2 ? "#7b3fd0" : "#9a4fe0");
    kiosk(2.6+k*3.1,-11.6,Math.PI,k%2 ? "#9a4fe0" : "#7b3fd0");
  }
  for (const [x,z] of [[3.5,-15.6],[7,-15.6],[10.5,-15.6],[-11.5,-17],[-24,-26],[-18,-26],[0,-26],[8,-26],[16,-26]]) picnic(x,z);
  for (let k=0;k<11;k++) {
    const a = (-140+k*10)/180*Math.PI;
    const x = 22.5+Math.cos(a)*13.5, z = .5+Math.sin(a)*13.5;
    kiosk(x,z,Math.atan2(22.5-x,.5-z),k%2 ? "#7b3fd0" : "#9a4fe0");
  }
  festoon(1,-19,13,-19,3.8);
  festoon(1,-12,13,-12,3.8);
  festoon(-15,-28.6,0,-28.6);
  festoon(0,-28.6,20,-28.6);
  stall(-7.5,-8,"#3f7f9a","#2b4b5c");
  pavilion(-25,-33,3.8,2.6,"#9a4fe0","#5a2f8a");
  for (const [x,z,a] of [[-30.5,-33,Math.PI/2],[-19.5,-33,-Math.PI/2],[-25,-27.8,0]]) kiosk(x,z,a);

  // Brand activation village.
  for (const [x,z,a,kind] of [
    [-30,-21,0,0],[-26.6,-21.2,0,1],[-23,-21,0,0],[-19.4,-21.3,0,0],[-15.8,-21,0,1],
    [-29.6,-17,Math.PI/2,0],[-25.4,-17.4,0,2],[-21,-17.6,0,0],[-17.2,-17.2,0,2],[-14,-17.4,-Math.PI/2,0],
    [-30,-13.4,Math.PI,1],[-26.2,-13.2,Math.PI,0],[-22.2,-13.6,Math.PI,0],[-18.4,-13.4,Math.PI,1],[-14.8,-13.6,Math.PI,0],
  ]) {
    if (kind===2) tent(x,z,"#8a4fd0","#5a3590",.62);
    else kiosk(x,z,a,kind ? "#c46be8" : "#7b3fd0",kind ? "#5a2f7a" : "#3b2758");
  }

  // VIP area, first aid and the two gates.
  box(-46.5,.06,8.5,8,3.2,19,"#d79be8","#8c5aa0","#a46bb8");
  box(-46.5,3.26,8.5,8.4,.3,19.4,"#f1c0f4","#b072b8");
  for (let k=0;k<6;k++) lamp(-42.3,3.6,.4+k*3.2,"#ffd0ff",7,.9);
  for (const z of [0,6,12,17]) palm(-41,z+1,.8);
  aidBooth(-49.5,-9,.85);
  aidBooth(43,4,.8);
  place(-46,-34,Math.PI/4,()=>gate(4));
  place(44,29,-Math.PI*.75,()=>gate(3,.85));

  // Street lamps along the main avenues.
  for (const [x,z] of [[-38,-25],[-24,-25.5],[-10,-26],[12,-26],[28,-27],[-8,-2],[-8,12],[18,14],[36,-2],[-42,-14],[30,-14],[-2,-8],[-20,22.5],[16,22.5],[36,14]]) {
    box(x,.08,z,.16,4.3,.16,"#716377","#5a4b5a");
    lamp(x,4.35,z,"#ffe0a3",13,1.65);
  }

  // Dense tree border around the park, plus the green belts.
  const blockers = [[-46.5,8.5,5.5,11],[-49.5,-9,5,4.5],[-46,-34,8,7],[44,29,7,7],[41,-26,11,8],[46,-15,4.5,5],[-27,30,24,8.5],[5.3,30,14,6.5],[27.5,25,9,11],[38,34,4,4],[43,4,5,4.5],[35,9,4,5],[34,-27,2,2],[-25,-33,7,6]];
  const blocked = (x,z) => blockers.some(([bx,bz,hw,hd])=>Math.abs(x-bx)<hw && Math.abs(z-bz)<hd);
  let walked = 0;
  park.forEach((point,index)=>{
    const next = park[(index+1)%park.length];
    const length = Math.hypot(next[0]-point[0],next[1]-point[1]);
    let along = walked;
    for (; along<length; along+=1.5) {
      const row = Math.round(along/1.5+index)%2;
      const px = point[0]+(next[0]-point[0])*along/length, pz = point[1]+(next[1]-point[1])*along/length;
      const dx = -3-px, dz = -pz, size = Math.hypot(dx,dz);
      const inset = row ? 4.4 : 1.8;
      const x = px+dx/size*inset+(random()-.5)*1.2, z = pz+dz/size*inset+(random()-.5)*1.2;
      if (!blocked(x,z) && random()>.08) canopy(x,z,.8+random()*.35);
    }
    walked = along-length;
  });
  for (const [x0,x1,z0,z1,amount] of [[-55,-44,-24,38,26],[38,49.5,-12,20,16],[46.5,49.5,20,35,4],[33,49,-35,-20,8]]) {
    for (let count=0;count<amount;count++) {
      const x = x0+random()*(x1-x0), z = z0+random()*(z1-z0);
      if (!blocked(x,z)) canopy(x,z,.7+random()*.35);
    }
  }

  // ---------- Audiences ----------

  crowd(-27,14.8,16,9.6,92,["#d1a778","#ba8ba8","#e9bd84","#c298b0","#e3a569"]);
  crowd(-26,-1.5,26,13,190,["#765b9e","#a587ca","#ba92cb","#8b6d9f","#b493e1","#705887"]);
  crowd(5.3,19.4,9.6,8.4,70,["#5a9c9a","#8cc4bf","#6ac7bd","#477a8a"]);
  crowd(23.5,.5,8,8,34,["#c27bb0","#e7a3d0","#9a6bc0"]);
  crowd(27.5,11.2,9,3.2,28,["#9fd35a","#b8e27a","#8b6d9f"]);
  crowd(0,-25.5,36,2.2,34,["#7b759b","#b490bd","#8581ab","#e3a569"]);
  crowd(-7,4,3,14,16,["#7b759b","#b490bd","#8581ab"]);

  for (const [id, place] of Object.entries(festivalPlaces)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-pin" + (place.stage ? " stage-pin" : "");
    button.dataset.landmark = id;
    button.style.setProperty("--pin-color", place.color);
    button.innerHTML = makeIcon(place.icon, 13) + "<span>" + place.label + "</span>";
    button.addEventListener("click", () => selectPlace(id));
    markers.append(button);
    pinElements[id] = button;
  }

  // =====================================================================
  // WebGL renderer: the scene described above becomes lit, shadowed meshes
  // with bloom, animated LED walls, light beams, lasers, water and crowds.
  // =====================================================================

  const rendererOptions = {antialias:true,alpha:true,powerPreference:"high-performance"};
  const context = canvas.getContext("webgl2",rendererOptions);
  if (!context) return createFlatFestivalMap(canvas,pinElements,ground,models);
  const renderer = new THREE.WebGLRenderer({canvas,context,...rendererOptions});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Buildings and trees never move, so the shadow map is drawn once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#151b18");
  scene.fog = new THREE.FogExp2(0x1b1530, .0019);
  const cam = new THREE.PerspectiveCamera(35, 1, .2, 1400);
  const time = { value: 0 };
  const deg = Math.PI / 180;

  const colorCache = new Map();
  function parseColor(value) {
    if (colorCache.has(value)) return colorCache.get(value);
    let rgb = value, alpha = 1;
    if (value.startsWith("rgba")) {
      const parts = value.slice(5, -1).split(",").map(Number);
      rgb = `rgb(${parts[0]},${parts[1]},${parts[2]})`;
      alpha = parts[3];
    } else if (value.length === 9) {
      rgb = value.slice(0, 7);
      alpha = parseInt(value.slice(7), 16) / 255;
    }
    const result = { color: new THREE.Color(rgb), alpha };
    colorCache.set(value, result);
    return result;
  }

  const radialTexture = (() => {
    const size = 128, c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const gradient = g.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(.35, "rgba(255,255,255,.42)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  })();

  // ---------- Lights ----------
  scene.add(new THREE.HemisphereLight(0x8f86d0, 0x241c2e, 1.7));
  const moon = new THREE.DirectionalLight(0xb8c2ff, 2.1);
  moon.position.set(-55, 95, -70);
  moon.castShadow = true;
  const shadowSize = matchMedia("(max-width: 650px)").matches ? 1024 : 2048;
  moon.shadow.mapSize.set(shadowSize,shadowSize);
  Object.assign(moon.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 20, far: 260 });
  moon.shadow.bias = -.0004;
  moon.shadow.normalBias = .06;
  scene.add(moon, moon.target);
  const stageLights = [];
  for (const [x, y, z, color, power] of [
    [-27, 11, 17, 0xa76bff, 2600], [5.3, 8, 22, 0x4fe8d8, 1300], [27.5, 9, 12, 0xb6ff4a, 1100],
    [21, 6, .5, 0xff7ad0, 900], [37, 9, -21, 0x9a6bff, 1000], [2, 7, -18, 0xffb46b, 900],
  ]) {
    const light = new THREE.PointLight(color, power, 55, 2);
    light.position.set(x, y, z);
    scene.add(light);
    stageLights.push({ light, power, x, z });
  }

  // ---------- Geometry from the scene description ----------
  const glowColors = new Set([
    ...primary.screen.slice(1), ...secondary.screen.slice(1), primary.bright, primary.white, secondary.bright, secondary.white,
    lime, "#8fd13a", "#c6ff4a", "#c13df0", "#9affd5", "#ff9fd8", "#d8ff6a", "#f5c4f6", "#e8c9a0", "#f9cb9b", "#bdb2cc", "#ffd1ef",
  ]);
  // ---------- Build on scroll ----------
  // The landing page assembles the model zone by zone, like a scale model being built.
  // Every vertex knows its zone; buildState holds how far each zone has risen (0 = empty plot, 1 = built).
  const buildOrder = ["main","orbit","neon","arena","deck","food","rest"];
  const buildAreas = [
    ["main",-55,-4,6,44], ["orbit",-4,15,12,44], ["neon",15,56,14,44], ["arena",8,42,-12,14],
    ["deck",24,58,-46,-12], ["food",-38,24,-46,-8],
  ];
  const zoneOf = (x,z) => {
    const area = buildAreas.find(([,x0,x1,z0,z1]) => x>=x0 && x<x1 && z>=z0 && z<z1);
    return buildOrder.indexOf(area ? area[0] : "rest");
  };
  const buildState = { value: new Float32Array(buildOrder.length).fill(1) };
  const built = zone => buildState.value[zone];
  const buildVertex = "attribute float zone;\nuniform float buildState[7];\nvarying float vBuild;\nvarying float vRise;";
  const buildRise = `
    float rise = buildState[int(zone + .5)];
    float level = clamp(transformed.y / 15.0, 0.0, 1.0);
    float grown = clamp(rise * 1.5 - level * .5, 0.0, 1.0);
    grown = grown * grown * (3.0 - 2.0 * grown);
    transformed.y *= grown;
    vBuild = grown; vRise = rise;`;
  // Parts still being built glow lime, like the green construction light in the reel.
  function buildable(material, glowing = false) {
    const previous = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous?.call(material, shader, renderer);
      shader.uniforms.buildState = buildState;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\n" + buildVertex)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + buildRise);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vBuild;\nvarying float vRise;")
        .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vBuild < .02) discard;");
      if (glowing) shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\nfloat building = step(.001, vRise) * (1.0 - step(.999, vRise));\ntotalEmissiveRadiance += vec3(.55, .9, .22) * smoothstep(.0, .3, vBuild) * (1.0 - vBuild) * building * .55;");
    };
    material.customProgramCacheKey = () => "build-" + (glowing ? "lit" : "plain") + material.type;
    return material;
  }

  const solid = { position: [], color: [], zone: [] };
  const glowing = { position: [], color: [], phase: [], zone: [] };
  const lineSet = { position: [], color: [], zone: [] };
  const glowLines = { position: [], color: [], zone: [] };
  const people = [];

  function addLine(target, a, b, value, boost = 1) {
    const { color } = parseColor(value);
    target.position.push(...a, ...b);
    for (let k = 0; k < 2; k++) target.color.push(color.r*boost, color.g*boost, color.b*boost);
    if (target.zone) { const zone = zoneOf((a[0]+b[0])/2,(a[2]+b[2])/2); target.zone.push(zone, zone); }
  }

  for (const shape of models) {
    if (shape.person) { people.push(shape.person); continue; }
    const points = shape.points;
    if (points.length === 2) {
      if (shape.stroke) {
        if (glowColors.has(shape.stroke)) addLine(glowLines, points[0], points[1], shape.stroke, 1.6);
        else addLine(lineSet, points[0], points[1], shape.stroke);
      }
      continue;
    }
    if (shape.fill) {
      const isGlow = glowColors.has(shape.fill);
      const target = isGlow ? glowing : solid;
      const { color } = parseColor(shape.fill);
      const boost = isGlow ? 1.15 : 1;
      const center = points.reduce((sum, p) => [sum[0]+p[0], sum[1]+p[1], sum[2]+p[2]], [0,0,0]).map(v => v/points.length);
      const phase = center[0]*.42 - center[1]*.75 + center[2]*.31;
      const zone = zoneOf(center[0], center[2]);
      for (let k = 1; k < points.length - 1; k++) {
        for (const p of [points[0], points[k], points[k+1]]) {
          target.position.push(...p);
          target.color.push(color.r*boost, color.g*boost, color.b*boost);
          target.zone.push(zone);
          if (isGlow) target.phase.push(phase);
        }
      }
    }
    if (shape.stroke) {
      const isGlow = glowColors.has(shape.stroke);
      points.forEach((p, k) => addLine(isGlow ? glowLines : lineSet, p, points[(k+1) % points.length], shape.stroke, isGlow ? 1.5 : 1));
    }
  }

  function bufferGeometry({ position, color, phase, zone }, colorSize = 3) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, colorSize));
    if (phase) geometry.setAttribute("phase", new THREE.Float32BufferAttribute(phase, 1));
    if (zone) geometry.setAttribute("zone", new THREE.Float32BufferAttribute(zone, 1));
    return geometry;
  }
  const buildDepth = () => buildable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));

  const solidGeometry = bufferGeometry(solid);
  solidGeometry.computeVertexNormals();
  const solidMesh = new THREE.Mesh(solidGeometry, buildable(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: .78, metalness: .08 }), true));
  solidMesh.customDepthMaterial = buildDepth();
  solidMesh.castShadow = true;
  solidMesh.receiveShadow = true;
  scene.add(solidMesh);

  // LED walls and neon trims pulse in a wave that travels across each surface.
  const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  glowMaterial.onBeforeCompile = shader => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float phase;\nvarying float vPhase;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPhase = phase;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vPhase;\nuniform float time;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= .62 + .48 * (.5 + .5 * sin(time * 2.1 + vPhase));");
  };
  buildable(glowMaterial);
  const glowMesh = new THREE.Mesh(bufferGeometry(glowing), glowMaterial);
  glowMesh.customDepthMaterial = buildDepth();
  glowMesh.castShadow = true;
  scene.add(glowMesh);
  scene.add(new THREE.LineSegments(bufferGeometry(lineSet), buildable(new THREE.LineBasicMaterial({ vertexColors: true }))));
  scene.add(new THREE.LineSegments(bufferGeometry(glowLines), buildable(new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false }))));

  // ---------- Ground (painted in order, like layers of a diorama) ----------
  const groundLayers = [{ position: [], color: [] }, { position: [], color: [] }];
  const groundStrokes = { position: [], color: [] };
  let layer = 0, seaPoints = null;
  // Wind every ground triangle so it faces up; the lighting depends on it.
  const upward = (points, [a, b, c]) => {
    const [ax,,az] = points[a], [bx,,bz] = points[b], [cx,,cz] = points[c];
    return (bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0 ? [a, b, c] : [a, c, b];
  };
  for (const shape of ground) {
    const points = shape.points;
    if (shape.fill === "#1d5a70") { seaPoints = points; layer = 1; }
    else if (shape.fill && !shape.open && points.length > 2) {
      let triangles = [];
      try { triangles = THREE.ShapeUtils.triangulateShape(points.map(([x,,z]) => new THREE.Vector2(x, z)), []); } catch { triangles = []; }
      const { color, alpha } = parseColor(shape.fill);
      for (const triangle of triangles) for (const index of upward(points, triangle)) {
        groundLayers[layer].position.push(points[index][0], .02, points[index][2]);
        groundLayers[layer].color.push(color.r, color.g, color.b, alpha);
      }
    }
    if (shape.stroke) {
      const { color, alpha } = parseColor(shape.stroke);
      const count = shape.open ? points.length - 1 : points.length;
      for (let k = 0; k < count; k++) {
        const a = points[k], b = points[(k+1) % points.length];
        groundStrokes.position.push(a[0], .03, a[2], b[0], .03, b[2]);
        groundStrokes.color.push(color.r, color.g, color.b, alpha * .3, color.r, color.g, color.b, alpha * .3);
      }
    }
  }
  const groundMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: .96, side: THREE.DoubleSide });
  groundLayers.forEach((data, index) => {
    const geometry = bufferGeometry(data, 4);
    const normals = new Float32Array(data.position.length);
    for (let k = 1; k < normals.length; k += 3) normals[k] = 1;
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    const mesh = new THREE.Mesh(geometry, groundMaterial);
    mesh.receiveShadow = true;
    mesh.renderOrder = -30 + index * 10;
    scene.add(mesh);
  });
  const strokeMesh = new THREE.LineSegments(bufferGeometry(groundStrokes, 4), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  strokeMesh.renderOrder = -15;
  scene.add(strokeMesh);

  // Animated Black Sea: swells, a foam line along the beach and moonlight glints.
  if (seaPoints) {
    const geometry = new THREE.BufferGeometry();
    const triangles = THREE.ShapeUtils.triangulateShape(seaPoints.map(([x,,z]) => new THREE.Vector2(x, z)), []);
    const position = [];
    for (const triangle of triangles) for (const index of triangle) position.push(seaPoints[index][0], .015, seaPoints[index][2]);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    const water = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: "varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform float time; varying vec3 vPos;
        void main(){
          float swell = sin(vPos.z * .8 + time * 1.2) * .5 + sin(vPos.z * .31 - vPos.x * 1.9 + time * .7) * .5;
          float shore = smoothstep(64.5, 60.2, vPos.x);
          vec3 deep = vec3(.012, .08, .15), shallow = vec3(.04, .32, .40);
          vec3 color = mix(deep, shallow, shore * .85 + swell * .1);
          float foam = smoothstep(.86, 1.0, sin((vPos.x + time * .55) * 3.4 + sin(vPos.z * .45 + time) * 1.6)) * shore;
          float glint = pow(max(0.0, sin(vPos.z * 2.3 + time * 1.7) * sin(vPos.x * 3.1 - time * 1.1)), 12.0);
          color += foam * vec3(.45, .6, .65) + glint * vec3(.35, .38, .55);
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    water.renderOrder = -25;
    scene.add(water);
  }

  // Slab edge: sand over soil, turquoise along the sea, with a soft drop shadow.
  {
    const position = [], color = [];
    const band = (a, b, top, bottom, value) => {
      const { color: c } = parseColor(value);
      const quad = [[a[0],top,a[2]],[b[0],top,b[2]],[b[0],bottom,b[2]],[a[0],top,a[2]],[b[0],bottom,b[2]],[a[0],bottom,a[2]]];
      for (const p of quad) { position.push(...p); color.push(c.r, c.g, c.b); }
    };
    footprint.forEach((point, index) => {
      const next = footprint[(index + 1) % footprint.length];
      const sea = (point[0] + next[0]) / 2 > 60;
      band(point, next, 0, -1.1, sea ? "#1d6378" : "#7a6748");
      band(point, next, -1.1, -1.5, sea ? "#164a5a" : "#4f4433");
      band(point, next, -1.5, -3.2, sea ? "#0f2f3b" : "#3a2c25");
    });
    const geometry = bufferGeometry({ position, color });
    geometry.computeVertexNormals();
    const edge = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .95 }));
    edge.receiveShadow = true;
    scene.add(edge);
    const drop = new THREE.Mesh(new THREE.PlaneGeometry(190, 150), new THREE.MeshBasicMaterial({ map: radialTexture, color: 0x000000, transparent: true, opacity: .75, depthWrite: false }));
    drop.rotation.x = -Math.PI / 2;
    drop.position.set(4, -3.6, 2);
    drop.renderOrder = -60;
    scene.add(drop);
  }

  // ---------- Lamps, light pools and haze ----------
  // Things that switch on once their zone is built: lamps, light pools, beams, lights and crowds.
  const litWhenBuilt = [];
  let lampsBuilt = "";
  {
    const geometry = new THREE.SphereGeometry(1, 10, 8);
    const lampMesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ toneMapped: false }), lights.length);
    const matrix = new THREE.Matrix4(), color = new THREE.Color();
    const lampZones = lights.map(light => zoneOf(light.point[0], light.point[2]));
    const placeLamps = () => {
      const key = buildOrder.map((_, zone) => built(zone) > .92 ? 1 : 0).join("");
      if (key === lampsBuilt) return;
      lampsBuilt = key;
      lights.forEach((light, index) => {
        const radius = clamp(light.core * .14, .07, .3) * (built(lampZones[index]) > .92 ? 1 : 0);
        matrix.makeScale(radius, radius, radius).setPosition(...light.point);
        lampMesh.setMatrixAt(index, matrix);
      });
      lampMesh.instanceMatrix.needsUpdate = true;
    };
    lights.forEach((light, index) => lampMesh.setColorAt(index, color.copy(parseColor(light.color).color).multiplyScalar(2.4)));
    placeLamps();
    litWhenBuilt.push({ update: placeLamps });
    scene.add(lampMesh);
  }
  const poolMaterialFor = (value, opacity) => {
    const { color, alpha } = parseColor(value);
    return new THREE.MeshBasicMaterial({ map: radialTexture, color, transparent: true, opacity: alpha * opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  };
  const showWhenBuilt = object => litWhenBuilt.push({ object, zone: zoneOf(object.position.x, object.position.z) });
  const pool = (x, y, z, radius, material) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.renderOrder = -5;
    scene.add(mesh);
    showWhenBuilt(mesh);
  };
  for (const spot of hotspots) {
    const [x, y, z] = spot.point, radius = spot.size / 4.8;
    if (y < 1.6) pool(x, .06, z, radius * .7, poolMaterialFor(spot.color, .8));
    else {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture, color: parseColor(spot.color).color, transparent: true, opacity: parseColor(spot.color).alpha * .3, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sprite.position.set(x, y, z);
      sprite.scale.setScalar(radius * 1.1);
      scene.add(sprite);
      showWhenBuilt(sprite);
    }
  }
  for (const light of lights) {
    if (light.size >= 12 && light.point[1] > 3) pool(light.point[0], .07, light.point[2], 3.2, poolMaterialFor(light.color, .3));
  }

  // ---------- Stage light beams and lasers ----------
  const beamMeshes = [];
  const beamVertex = "uniform float len; varying float vAlong; varying vec3 vNormalView; varying vec3 vViewDir; void main(){ vAlong = clamp(-position.y / len, 0.0, 1.0); vec4 mv = modelViewMatrix * vec4(position, 1.0); vNormalView = normalize(normalMatrix * normal); vViewDir = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }";
  const beamFragment = "uniform vec3 color; uniform float strength; uniform float time; uniform float seed; varying float vAlong; varying vec3 vNormalView; varying vec3 vViewDir; void main(){ float edge = pow(abs(dot(vNormalView, vViewDir)), 1.6); float fade = pow(1.0 - vAlong, 1.35) * smoothstep(0.0, .04, vAlong); float flicker = .85 + .15 * sin(time * 9.0 + seed * 13.0); gl_FragColor = vec4(color * strength * flicker, edge * fade * .5); }";
  function addBeam(source, target, radius, colorValue, strength, sway) {
    const from = new THREE.Vector3(...source), to = new THREE.Vector3(...target);
    const length = from.distanceTo(to);
    const geometry = new THREE.ConeGeometry(radius, length, 28, 1, true);
    geometry.translate(0, -length / 2, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { color: { value: colorValue }, strength: { value: strength }, len: { value: length }, time, seed: { value: Math.random() } },
      vertexShader: beamVertex, fragmentShader: beamFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(from);
    const base = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
    mesh.quaternion.copy(base);
    mesh.renderOrder = 5;
    scene.add(mesh);
    beamMeshes.push({ mesh, base, sway, phase: Math.random() * 6.28, zone: zoneOf(source[0], source[2]) });
  }
  for (const beam of beams) {
    const [r, g, b] = beam.color.split(",").map(v => Number(v) / 255);
    const left = new THREE.Vector3(...beam.left), right = new THREE.Vector3(...beam.right);
    const center = left.clone().add(right).multiplyScalar(.5);
    addBeam(beam.source, center.toArray(), left.distanceTo(right) / 2 + .6, new THREE.Color(r, g, b), .55, .16);
  }
  // Sky-searching beams behind the big stages.
  for (const [x, z, colorValue] of [[-40, 34, 0xb68cff], [-14, 34, 0xb68cff], [-3, 34, 0x5fe8d8], [14, 34, 0x5fe8d8], [21, 33, 0xb6ff4a], [34, 33, 0xc13df0]]) {
    addBeam([x, 15, z], [x + (Math.random() - .5) * 20, 120, z + 30], 4.5, new THREE.Color(colorValue), .3, .35);
  }
  const lasers = [];
  {
    const geometry = new THREE.CylinderGeometry(.08, .08, 1, 6, 1, true);
    geometry.translate(0, -.5, 0);
    for (let k = 0; k < 8; k++) {
      const main = k < 5;
      const colorValue = main ? (k % 2 ? 0xb6ff4a : 0xd66bff) : 0xb6ff4a;
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(colorValue).multiplyScalar(2.2), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      mesh.position.set(main ? -27 + (k - 2) * 3 : 27.5 + (k - 6) * 3, main ? 13.4 : 13.6, main ? 24 : 16);
      mesh.scale.set(1, 46, 1);
      mesh.renderOrder = 6;
      scene.add(mesh);
      lasers.push({ mesh, phase: k * .9, main, zone: buildOrder.indexOf(main ? "main" : "neon") });
    }
  }

  // ---------- Crowds, phone lights and walkers ----------
  const personGeometry = new THREE.CapsuleGeometry(.24, .62, 3, 7);
  personGeometry.translate(0, .55, 0);
  const crowdMesh = new THREE.InstancedMesh(personGeometry, new THREE.MeshStandardMaterial({ roughness: .7 }), people.length);
  const dancers = people.map((person, index) => {
    const near = ["gold", "general", "arena", "neon"].some(id => {
      const [x, z, w, d] = festivalPlaces[id].hit;
      return Math.abs(person.x - x) < w + 2 && Math.abs(person.z - z) < d + 4;
    }) || Math.hypot(person.x - 5.3, person.z - 19) < 8;
    crowdMesh.setColorAt(index, parseColor(person.color).color.clone().multiplyScalar(1.15));
    return { ...person, jump: near ? .22 + Math.random() * .22 : 0, phase: Math.random() * 6.28, speed: 6 + Math.random() * 2.5, zone: zoneOf(person.x, person.z) };
  });
  scene.add(crowdMesh);
  const phones = dancers.filter((_, index) => index % 9 === 0);
  const phonePositions = new Float32Array(phones.length * 3);
  const phoneGeometry = new THREE.BufferGeometry();
  phoneGeometry.setAttribute("position", new THREE.BufferAttribute(phonePositions, 3));
  const phonePoints = new THREE.Points(phoneGeometry, new THREE.PointsMaterial({ map: radialTexture, color: new THREE.Color(0xfff2d6).multiplyScalar(2.2), size: .45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  scene.add(phonePoints);

  const walkPaths = [
    [[-40,-27.6],[-20,-27.6],[0,-27.6],[30,-27.6]],
    [[-41.3,-24],[-41.3,0],[-41.3,20],[-41.3,36]],
    [[-4,-7.5],[6,-7.5],[16,-7.5],[30,-14]],
    [[-8,-6],[-7,4],[-5,11],[3,14]],
    [[-14,23.5],[-6,24],[16,23.4],[17.5,14],[34,12.5]],
  ].map(points => {
    const curve = tracePath(points);
    const lengths = [0];
    for (let k = 1; k < curve.length; k++) lengths.push(lengths[k-1] + Math.hypot(curve[k][0]-curve[k-1][0], curve[k][1]-curve[k-1][1]));
    return { curve, lengths, total: lengths.at(-1) };
  });
  const walkers = Array.from({ length: 70 }, (_, index) => ({
    path: walkPaths[index % walkPaths.length], offset: Math.random(), speed: (.9 + Math.random() * .8) * (Math.random() < .5 ? 1 : -1), side: (Math.random() - .5) * 1.6,
  }));
  const walkerMesh = new THREE.InstancedMesh(personGeometry, new THREE.MeshStandardMaterial({ roughness: .7 }), walkers.length);
  const walkerColors = ["#b493e1", "#e3a569", "#8cc4bf", "#c298b0", "#9fd35a", "#d1a778"];
  walkers.forEach((_, index) => walkerMesh.setColorAt(index, parseColor(walkerColors[index % walkerColors.length]).color));
  scene.add(walkerMesh);
  function pointOnPath(path, distance) {
    const total = path.total, d = ((distance % (total * 2)) + total * 2) % (total * 2);
    const along = d > total ? total * 2 - d : d;
    let k = 1;
    while (k < path.lengths.length - 1 && path.lengths[k] < along) k++;
    const a = path.curve[k-1], b = path.curve[k], span = path.lengths[k] - path.lengths[k-1] || 1, t = (along - path.lengths[k-1]) / span;
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1;
    return [a[0] + dx * t, a[1] + dz * t, -dz / length, dx / length];
  }

  // ---------- Night sky, stars and fireworks ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 0 } },
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float opacity; varying vec3 vDir; void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 top = vec3(.012, .012, .04); vec3 horizon = vec3(.13, .07, .2); gl_FragColor = vec4(mix(horizon, top, pow(h, .45)), opacity); }",
  }));
  sky.renderOrder = -100;
  scene.add(sky);
  const starGeometry = new THREE.BufferGeometry();
  const starPositions = [];
  for (let k = 0; k < 1400; k++) {
    const a = random() * Math.PI * 2, h = .05 + random() * .95;
    const r = 640, ring = Math.sqrt(1 - h * h);
    starPositions.push(Math.cos(a) * ring * r, h * r, Math.sin(a) * ring * r);
  }
  starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xdcd6ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  scene.add(stars);

  const FIREWORK_PARTICLES = 110, FIREWORKS = 5;
  const fireworkPositions = new Float32Array(FIREWORK_PARTICLES * FIREWORKS * 3).fill(-999);
  const fireworkColors = new Float32Array(FIREWORK_PARTICLES * FIREWORKS * 3);
  const fireworkVelocity = new Float32Array(FIREWORK_PARTICLES * FIREWORKS * 3);
  const fireworkLife = new Float32Array(FIREWORK_PARTICLES * FIREWORKS);
  const fireworkTint = new Float32Array(FIREWORK_PARTICLES * FIREWORKS * 3);
  const fireworkGeometry = new THREE.BufferGeometry();
  fireworkGeometry.setAttribute("position", new THREE.BufferAttribute(fireworkPositions, 3));
  fireworkGeometry.setAttribute("color", new THREE.BufferAttribute(fireworkColors, 3));
  const fireworks = new THREE.Points(fireworkGeometry, new THREE.PointsMaterial({ map: radialTexture, size: 1.5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  fireworks.frustumCulled = false;
  scene.add(fireworks);
  let nextFirework = 1.5, fireworkSlot = 0;
  function launchFirework() {
    const spots = [[-27, 29], [5.3, 30], [27.5, 25], [41, -26]];
    const [sx, sz] = spots[Math.floor(Math.random() * spots.length)];
    const center = [sx + (Math.random() - .5) * 14, 30 + Math.random() * 14, sz + (Math.random() - .5) * 10];
    const tint = new THREE.Color().setHSL([.78, .48, .26, .9, .58][Math.floor(Math.random() * 5)], 1, .62).multiplyScalar(3);
    const start = fireworkSlot * FIREWORK_PARTICLES;
    fireworkSlot = (fireworkSlot + 1) % FIREWORKS;
    for (let k = 0; k < FIREWORK_PARTICLES; k++) {
      const i = start + k, u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u), speed = 7 + Math.random() * 3.5;
      fireworkPositions.set(center, i * 3);
      fireworkVelocity.set([Math.cos(a) * s * speed, u * speed, Math.sin(a) * s * speed], i * 3);
      fireworkTint.set([tint.r, tint.g, tint.b], i * 3);
      fireworkLife[i] = 1.6 + Math.random() * .7;
    }
  }

  // ---------- Bloom ----------
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene,cam);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .45, .86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- Overlays: zones, selections, SOS and the walking route ----------
  const overlays = new THREE.Group(), viewOverlays = new THREE.Group();
  scene.add(overlays, viewOverlays);
  function clearGroup(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.geometry?.dispose();
      child.material?.dispose();
    }
  }
  function overlay(group, points, fill, stroke, y = .3) {
    const triangles = THREE.ShapeUtils.triangulateShape(points.map(([x,,z]) => new THREE.Vector2(x, z)), []);
    const position = [];
    for (const triangle of triangles) for (const index of triangle) position.push(points[index][0], y, points[index][2]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    const { color, alpha } = parseColor(fill);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: alpha, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    mesh.renderOrder = 2;
    group.add(mesh);
    const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points.map(([x,,z]) => new THREE.Vector3(x, y + .02, z))), new THREE.LineBasicMaterial({ color: parseColor(stroke).color.clone().multiplyScalar(2), toneMapped: false, transparent: true, depthWrite: false }));
    outline.renderOrder = 3;
    group.add(outline);
  }

  const routeGroup = new THREE.Group();
  scene.add(routeGroup);
  let routeKey = "";
  function updateRoute(route) {
    const key = route ? route.from+"-"+route.to : "";
    if (key===routeKey) return;
    routeKey = key;
    clearGroup(routeGroup);
    if (!route) return;
    const curve = new THREE.CatmullRomCurve3(route.points.map(([x,z])=>new THREE.Vector3(x,.45,z)));
    const material = new THREE.ShaderMaterial({
      uniforms: { time },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform float time; varying vec2 vUv; void main(){ float phase = fract(vUv.x * 26.0 - time * 1.4); float dash = smoothstep(.35, .5, phase) * (1.0 - smoothstep(.8, .95, phase)); vec3 color = mix(vec3(.05, .80, .36), vec3(.25, 1.0, .63), dash); gl_FragColor = vec4(color * 1.05, .58 + dash * .42); }",
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, .32, 8, false), material);
    tube.renderOrder = 4;
    routeGroup.add(tube);
    for (const [x,z] of [route.points[0],route.points.at(-1)]) {
      const marker = new THREE.Mesh(new THREE.CylinderGeometry(.85,.85,.34,24),new THREE.MeshBasicMaterial({color:0x9af5c2,toneMapped:false}));
      marker.position.set(x, .4, z);
      routeGroup.add(marker);
    }
  }

  function zoneOutline(id) {
    const ovalZones = {
      orbit:[5.3,19,6.9,6.3],
      arena:[22.5,.5,7,7],
      neon:[27.5,13.3,7.4,4.8],
      deck:[37,-21,7,4.8],
      chevron:[31.9,9,3.7,4.2],
    };
    if (ovalZones[id]) return oval(...ovalZones[id],.3,28);
    const [x,z,w,d] = festivalPlaces[id].hit;
    return rect(x,z,w*2,d*2);
  }

  const pickMaterial = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const pickTargets = Object.entries(festivalPlaces).map(([id,place])=>{
    const [x,z,w,d] = id==="arena" ? [15.6,.5,3.2,5.8] : place.hit;
    const surface = place.stage ? place.point[1]*.89 : Math.min(3.3,place.point[1]);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(w*2,surface,d*2),pickMaterial);
    proxy.position.set(x,surface/2,z);
    proxy.userData = {id,zone:false};
    proxy.updateMatrixWorld();
    return proxy;
  });
  for (const id of Object.keys(festivalModel.zones).filter(id=>festivalPlaces[id].stage)) {
    const polygon = zoneOutline(id);
    const triangles = THREE.ShapeUtils.triangulateShape(polygon.map(([x,,z])=>new THREE.Vector2(x,z)),[]);
    const coordinates = triangles.flatMap(indices=>indices.flatMap(index=>polygon[index]));
    const geometry = new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(coordinates,3));
    const proxy = new THREE.Mesh(geometry,pickMaterial);
    proxy.userData = {id,zone:true};
    proxy.updateMatrixWorld();
    pickTargets.push(proxy);
  }
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();

  function rebuildOverlays() {
    clearGroup(overlays);
    clearGroup(viewOverlays);
    const selected = renderOptions.selected;
    if (renderOptions.crowd) {
      for (const [id,zone] of Object.entries(renderOptions.conditions)) {
        const {color} = festivalModel.crowdLevel(zone.crowd);
        overlay(overlays,zoneOutline(id),color+"58",color);
      }
    }
    const selectedZone = selected==="main" ? "gold" : selected;
    for (const id of new Set([selectedZone,renderOptions.ticket==="gold" ? "gold" : ""].filter(id=>id in festivalModel.zones))) {
      const color = festivalPlaces[id].color;
      overlay(overlays,zoneOutline(id),color+"37",color,.34);
    }
    if (renderOptions.sos || renderOptions.memories.length) {
      const locations = renderOptions.sos ? [renderOptions.aid || "aid",renderOptions.sos] : renderOptions.memories;
      for (const id of new Set(locations)) {
        const [x, z, w, d] = festivalPlaces[id].hit;
        overlay(viewOverlays, rect(x, z, w*2.2, d*2.2), renderOptions.sos ? "#80e6b740" : "#c295ff45", festivalPlaces[id].color, .38);
      }
    }
    updateRoute(renderOptions.route);
  }

  // ---------- Camera ----------
  const tmp = new THREE.Vector3();
  const target = new THREE.Vector3();
  const flatCamera = new THREE.OrthographicCamera();
  flatCamera.up.set(0,0,-1);
  let activeCamera = cam;
  let worldScale = 1;
  let atmosphere = 0;

  function applyCamera() {
    const mobile = width <= 650;
    const p = clamp(camera.perspective, 0, 1);
    const aspect = width / Math.max(1, height);
    const tan0 = Math.tan(34 * deg / 2);
    const pitch = Math.min(camera.pitch, 1.5694);
    const fitWidth = (mobile ? 138 : 150) / (2 * tan0 * aspect);
    const fitHeight = (98 * Math.max(.3, Math.sin(pitch)) + 18 * Math.cos(pitch)) / (2 * tan0) * (mobile ? 1.05 : 1.08);
    const base = Math.max(fitWidth, fitHeight) * (1 - p) + camera.distance * p;
    const distance = base / Math.pow(camera.zoom, 1 - p);
    cam.fov = 2 * Math.atan(tan0 / Math.pow(camera.zoom, p)) / deg;
    cam.aspect = aspect;
    target.set(camera.x, camera.y, camera.z);
    cam.position.set(
      camera.x + Math.sin(camera.yaw) * Math.cos(pitch) * distance,
      camera.y + Math.sin(pitch) * distance,
      camera.z + Math.cos(camera.yaw) * Math.cos(pitch) * distance,
    );
    cam.lookAt(target);
    cam.near = Math.max(.15, distance * .004);
    cam.far = 1600;
    const originX = width * .5 - (mobile ? 0 : Math.min(width * .12, 180) * camera.shift);
    const mobilePadding = mobile ? Math.max(0, width - 460) * .12 * (1 - camera.shift) : 0;
    const originY = height * ((mobile ? .49 : .53) - (mobile ? .15 * camera.shift : .008 * camera.shift)) + mobilePadding;
    cam.setViewOffset(width, height, width * .5 - originX, height * .5 - originY, width, height);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const halfHeight = Math.tan(cam.fov*deg/2)*distance;
    worldScale = height/(2*halfHeight);
    activeCamera = cam;
    if (viewMode==="2d" && camera.pitch>1.566 && p<.01) {
      Object.assign(flatCamera,{left:-halfHeight*aspect,right:halfHeight*aspect,top:halfHeight,bottom:-halfHeight,near:1,far:500});
      flatCamera.position.set(camera.x,140,camera.z);
      flatCamera.lookAt(camera.x,0,camera.z);
      flatCamera.setViewOffset(width,height,width*.5-originX,height*.5-originY,width,height);
      flatCamera.updateMatrixWorld();
      activeCamera = flatCamera;
    }
    renderPass.camera = activeCamera;
    atmosphere = clamp((.57 - camera.pitch) * 1.45, 0, .85) * p;
    sky.material.uniforms.opacity.value = atmosphere;
    stars.material.opacity = atmosphere * 1.1;
  }

  function project(point) {
    tmp.set(point[0], point[1], point[2]).applyMatrix4(activeCamera.matrixWorldInverse);
    const depth = -tmp.z;
    tmp.set(point[0], point[1], point[2]).project(activeCamera);
    const size = height / (2 * Math.tan(cam.fov * deg / 2) * Math.max(depth, .01));
    return { x: (tmp.x + 1) / 2 * width, y: (1 - tmp.y) / 2 * height, size, distance: depth, depth };
  }

  function pixelsPerUnit() {
    return worldScale;
  }

  // ---------- Per-frame animation ----------
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), position = new THREE.Vector3();
  const swayAxis = new THREE.Vector3(), swayQuat = new THREE.Quaternion();
  const down = new THREE.Vector3(0, -1, 0), laserDirection = new THREE.Vector3();
  let lastTime = 0;

  function animate(t, dt) {
    const still = reduceMotion.matches;
    const show = viewMode !== "2d";
    dancers.forEach((person, index) => {
      const lift = still ? 0 : Math.max(0, Math.sin(t * person.speed + person.phase)) * person.jump;
      const here = clamp((built(person.zone) - .78) / .2, 0, 1);
      const h = person.height / 1.1 * here;
      matrix.compose(position.set(person.x, .05 + lift, person.z), quaternion.identity(), scale.set(here, h, here));
      crowdMesh.setMatrixAt(index, matrix);
    });
    crowdMesh.instanceMatrix.needsUpdate = true;
    walkerMesh.visible = built(buildOrder.length - 1) > .6;
    phones.forEach((person, index) => {
      const on = built(person.zone) > .97 && (still || Math.sin(t * .7 + person.phase * 3) > -.2);
      const lift = still ? 0 : Math.max(0, Math.sin(t * person.speed + person.phase)) * person.jump;
      phonePositions.set(on ? [person.x + .2, person.height + .45 + lift, person.z] : [0, -999, 0], index * 3);
    });
    phoneGeometry.attributes.position.needsUpdate = true;
    walkers.forEach((walker, index) => {
      const [x, z, nx, nz] = pointOnPath(walker.path, (walker.offset * walker.path.total * 2) + (still ? 0 : t * walker.speed));
      const bob = still ? 0 : Math.abs(Math.sin(t * 7 + index)) * .06;
      matrix.compose(position.set(x + nx * walker.side, .05 + bob, z + nz * walker.side), quaternion.identity(), scale.set(1, 1.35, 1));
      walkerMesh.setMatrixAt(index, matrix);
    });
    walkerMesh.instanceMatrix.needsUpdate = true;

    beamMeshes.forEach(({ mesh, base, sway, phase, zone }) => {
      mesh.visible = show && built(zone) > .96;
      if (still) return;
      swayAxis.set(Math.cos(phase), 0, Math.sin(phase)).normalize();
      swayQuat.setFromAxisAngle(swayAxis, Math.sin(t * .55 + phase) * sway);
      mesh.quaternion.copy(swayQuat).multiply(base);
    });
    lasers.forEach(({ mesh, phase, main, zone }) => {
      mesh.visible = show && built(zone) > .98 && (still || Math.sin(t * .35 + (main ? 0 : 2)) > -.3);
      // Lasers fan out over the audience (north) and sweep side to side.
      const sweep = (still ? 0 : Math.sin(t * (main ? .9 : 1.3) + phase) * .75) + (main ? 0 : .5);
      const elevation = .38 + (still ? .15 : (.5 + .5 * Math.sin(t * .6 + phase * 1.7)) * .4);
      laserDirection.set(Math.sin(sweep) * Math.cos(elevation), Math.sin(elevation), -Math.cos(sweep) * Math.cos(elevation));
      mesh.quaternion.setFromUnitVectors(down, laserDirection);
    });

    const finished = buildState.value.every(value => value >= 1);
    fireworks.visible = show;
    if (show && !still && finished) {
      nextFirework -= dt;
      if (nextFirework <= 0) { launchFirework(); nextFirework = 1.6 + Math.random() * 2.6; }
    }
    for (let i = 0; i < fireworkLife.length; i++) {
      if (fireworkLife[i] <= 0) continue;
      fireworkLife[i] -= dt;
      const k = i * 3;
      fireworkVelocity[k + 1] -= 5.5 * dt;
      for (let a = 0; a < 3; a++) {
        fireworkVelocity[k + a] *= 1 - .9 * dt;
        fireworkPositions[k + a] += fireworkVelocity[k + a] * dt;
      }
      const fade = clamp(fireworkLife[i] / 1.4, 0, 1) * (.7 + .3 * Math.sin(t * 30 + i));
      for (let a = 0; a < 3; a++) fireworkColors[k + a] = fireworkTint[k + a] * fade;
      if (fireworkLife[i] <= 0) fireworkPositions[k + 1] = -999;
    }
    fireworkGeometry.attributes.position.needsUpdate = true;
    fireworkGeometry.attributes.color.needsUpdate = true;
  }

  function updatePins() {
    const selected = renderOptions.selected;
    const placed = [];
    const ids = [...new Set([selected, renderOptions.aid, ...Object.keys(festivalPlaces)].filter(Boolean))];
    for (const id of ids) {
      const place = festivalPlaces[id];
      const point = project(place.point);
      const button = pinElements[id];
      if (!button) continue;
      const labelWidth = place.label.length * (width < 600 ? 5.3 : 6.2) + 32;
      const zoom = camera.zoom/overview.zoom + camera.detail*.64 + (renderOptions.crowd ? .19 : 0);
      const eligible = !viewName && !renderOptions.guided && !cinemaPose && point.distance>1 && (!place.zoom || renderOptions.picking || zoom>=place.zoom || id===selected || id===renderOptions.aid);
      const x = clamp(point.x,labelWidth/2+7,width-labelWidth/2-7);
      const slots = place.stage || id==="gate" || id==="east" || id===selected || renderOptions.picking ? [0,26,52] : [0];
      const slot = eligible && point.x>=2 && point.x<=width-2 ? slots.map(lift=>{
        const pinY = point.y-lift;
        return {box:[x-labelWidth*.5,pinY-35,x+labelWidth*.5,pinY-5],lift};
      }).find(({box})=>{
        const underTitle = width<=650 ? box[1]<142 : box[0]<Math.min(width*.31,485) && box[1]<151;
        return !underTitle && box[1]>6 && box[3]<height-40
          && !placed.some(other=>box[0]<other[2] && box[2]>other[0] && box[1]<other[3] && box[3]>other[1]);
      }) : null;
      button.hidden = !slot;
      if (!slot) continue;
      placed.push(slot.box);
      button.style.left = x+"px";
      button.style.top = point.y-slot.lift+"px";
      button.style.setProperty("--pin-stem",(8+slot.lift)+"px");
      button.style.zIndex = id === selected ? "2" : "1";
      button.setAttribute("aria-pressed", String(id === selected));
      button.classList.toggle("visited", renderOptions.memories.includes(id));
      button.classList.toggle("hot", Boolean(renderOptions.sos) && id === renderOptions.aid);
    }
  }

  const interpolate = (a,b,t) => Object.fromEntries(Object.keys(a).map(key=>[key,a[key]+(b[key]-a[key])*t]));
  const ease = t => t*t*(3-2*t);

  function stepCamera(now) {
    if (reduceMotion.matches) {
      Object.assign(camera,goal);
      finishTransition();
    } else if (transition) {
      const t = clamp((now-transition.time)/transition.duration,0,1);
      Object.assign(camera,interpolate(transition.from,goal,ease(t)));
      if (t>=1) finishTransition();
    } else {
      for (const key of Object.keys(goal)) {
        const delta = goal[key]-camera[key];
        if (Math.abs(delta)>.004) camera[key] += delta*.23;
        else camera[key] = goal[key];
      }
    }
  }

  function finishTransition() {
    const arrived = transition?.arrived;
    transition = null;
    arrived?.();
  }

  function frameLoop(now) {
    frame = 0;
    if (!active) return;
    frame = requestAnimationFrame(frameLoop);
    if (cinemaPose) {
      Object.assign(camera, cinemaPose);
      goal = { ...cinemaPose };
      transition = null;
    } else stepCamera(now);
    if (!width || !height) return;
    const t = now / 1000, dt = Math.min(.05, t - lastTime || .016);
    lastTime = t;
    time.value = reduceMotion.matches ? 0 : t;
    animate(t, dt);
    applyCamera();
    routeGroup.visible = Boolean(renderOptions.route) && !viewName;
    viewOverlays.visible = !viewName;
    composer.render(dt);
    updatePins();
    onFrame?.(camera.yaw, id => project(festivalPlaces[id].point), width, height);
  }

  function moveTo(pose,duration=960,arrived) {
    const yaw = camera.yaw+Math.atan2(Math.sin(pose.yaw-camera.yaw),Math.cos(pose.yaw-camera.yaw));
    goal = { ...pose, yaw };
    transition = { from:{...camera},time:performance.now(),duration,arrived };
  }

  const observer = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
  });
  observer.observe(canvas);
  frame = requestAnimationFrame(frameLoop);

  function setMode(mode) {
    if (mode === viewMode) return;
    viewMode = mode;
    viewName = "";
    const base = mode==="2d" ? map2d : overview;
    const { selected,route } = renderOptions;
    if (selected && !route && goal.shift) focus(selected);
    else if (route) frameRoute();
    else moveTo({ ...base,x:goal.x,z:goal.z },750);
  }

  function reset() {
    viewName = "";
    moveTo(viewMode==="2d" ? map2d : overview,1100);
  }

  function focus(id) {
    const [x,z] = festivalPlaces[id].hit;
    viewName = "";
    if (viewMode==="2d") {
      moveTo({...map2d,x,z,zoom:1.6,shift:1,detail:1},760);
    } else if (stageViews[id]) {
      moveTo(stageViews[id],1060);
    } else {
      moveTo({...overview,x,z,y:2.1,zoom:2.1,pitch:.72,perspective:.36,distance:85,shift:1,detail:1},920);
    }
  }

  function perspective(id,arrived) {
    const { position: from, target: to, zoom } = audiencePlaces[id];
    const [x,y,z] = to;
    const [dx,dy,dz] = from.map((value,index)=>value-to[index]);
    viewMode = "3d";
    viewName = id;
    moveTo({x,y,z,yaw:Math.atan2(dx,dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),zoom,perspective:1,distance:Math.hypot(dx,dy,dz),shift:1,detail:1},1160,arrived);
  }

  function guide(position, entering = false) {
    const index = Math.min(Math.floor(position),guideViews.length-1);
    const pose = interpolate(guideViews[index],guideViews[Math.min(index+1,guideViews.length-1)],ease(position-index));
    viewName = "";
    viewMode = "3d";
    if (entering) moveTo(pose,1150);
    else {
      goal = pose;
      transition = null;
    }
  }

  // ---------- Scroll cinema: the landing page builds the model and flies zone by zone ----------
  let cinemaPose = null;
  const tourIds = ["main","orbit","neon","arena","deck","food"];
  const tourViews = {
    main: { ...stageViews.main, shift: -.9 },
    orbit: { ...stageViews.orbit, shift: .9 },
    neon: { ...stageViews.neon, shift: -.9 },
    arena: { ...stageViews.arena, shift: .9 },
    deck: { ...stageViews.deck, shift: -.9 },
    food: { ...overview, x: 0, y: 2.2, z: -21, yaw: baseYaw + .55, pitch: .6, zoom: 1.25, perspective: .7, distance: 60, shift: .9, detail: 1 },
  };
  const establishing = { ...overview, yaw: baseYaw - .75, pitch: 1.02, zoom: .74, perspective: .25, distance: 150, detail: 0, shift: 0 };
  // Keyframe yaws are unwrapped so the camera never spins the long way round.
  const cinemaKeys = [establishing, ...tourIds.map(id => tourViews[id]), { ...overview }];
  for (let k = 1; k < cinemaKeys.length; k++) {
    const previous = cinemaKeys[k-1].yaw, yaw = cinemaKeys[k].yaw;
    cinemaKeys[k] = { ...cinemaKeys[k], yaw: previous + Math.atan2(Math.sin(yaw - previous), Math.cos(yaw - previous)) };
  }
  const INTRO = .08, OUTRO = .16, EACH = (1 - INTRO - OUTRO) / tourIds.length;
  // While the camera rests on a zone it keeps circling it slowly, like the turning model in the reel.
  const drifted = (pose, local) => ({ ...pose, yaw: pose.yaw + (local - .5) * .5 });
  function cinemaPlan(t) {
    const state = new Array(buildOrder.length).fill(0);
    if (t < INTRO) {
      const local = t / INTRO;
      return { state, pose: { ...establishing, yaw: establishing.yaw + local * .35 }, info: { part: "intro", local } };
    }
    if (t < 1 - OUTRO) {
      const index = Math.min(tourIds.length - 1, Math.floor((t - INTRO) / EACH));
      const local = clamp((t - INTRO - index * EACH) / EACH, 0, 1);
      for (let k = 0; k < index; k++) state[k] = 1;
      state[index] = clamp((local - .2) / .6, 0, 1);
      const from = index === 0 ? { ...establishing, yaw: establishing.yaw + .35 } : drifted(cinemaKeys[index], 1);
      const pose = interpolate(from, drifted(cinemaKeys[index + 1], local), ease(clamp(local / .38, 0, 1)));
      return { state, pose, info: { part: "zone", zone: tourIds[index], index, local } };
    }
    const local = clamp((t - (1 - OUTRO)) / OUTRO, 0, 1);
    for (let k = 0; k < tourIds.length; k++) state[k] = 1;
    state[buildOrder.length - 1] = clamp(local / .55, 0, 1);
    const pose = interpolate(drifted(cinemaKeys[tourIds.length], 1), cinemaKeys.at(-1), ease(clamp(local / .7, 0, 1)));
    return { state, pose, info: { part: "outro", local } };
  }
  function refreshBuilt() {
    for (const item of litWhenBuilt) {
      if (item.update) item.update();
      else item.object.visible = built(item.zone) > .92;
    }
    for (const item of stageLights) item.light.intensity = item.power * built(zoneOf(item.x, item.z));
    renderer.shadowMap.needsUpdate = true;
  }
  /* t in 0..1 drives the scroll cinema; null hands the camera back to the visitor with everything built. */
  function cinema(t) {
    if (t === null || t === undefined) {
      if (cinemaPose) {
        goal = { ...camera };
        transition = null;
        cinemaPose = null;
        buildState.value.fill(1);
        refreshBuilt();
      }
      return null;
    }
    const plan = cinemaPlan(clamp(t, 0, 1));
    const changed = plan.state.some((value, index) => value !== buildState.value[index]);
    buildState.value.set(plan.state);
    cinemaPose = plan.pose;
    viewName = "";
    viewMode = "3d";
    if (changed) refreshBuilt();
    if (active && !frame) frame = requestAnimationFrame(frameLoop);
    return plan.info;
  }

  function frameRoute(route = renderOptions.route) {
    viewName = "";
    const base = viewMode==="2d" ? map2d : overview;
    if (!route) return reset();
    const points = [...route.points,festivalPlaces[route.from].hit.slice(0,2),festivalPlaces[route.to].hit.slice(0,2)];
    const xs = points.map(([x])=>x), zs = points.map(([,z])=>z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const zoom = clamp(85/(Math.max(maxX-minX,maxZ-minZ)+26),.92,1.65);
    moveTo({...base,x:(minX+maxX)/2,z:(minZ+maxZ)/2,pitch:viewMode==="2d" ? base.pitch : .74,yaw:viewMode==="2d" ? 0 : baseYaw-.1,zoom,detail:.32},980);
  }

  function zoom(factor) {
    transition = null;
    goal.zoom = clamp(goal.zoom*factor,.57,viewName ? 1.73 : 5);
  }

  function pan(dx,dy) {
    if (viewName) return;
    transition = null;
    const scale = pixelsPerUnit();
    const lateral = dx/scale;
    const forward = dy/(scale*Math.max(.4,Math.sin(goal.pitch)));
    goal.x = clamp(goal.x-lateral*Math.cos(goal.yaw)-forward*Math.sin(goal.yaw),-62,70);
    goal.z = clamp(goal.z+lateral*Math.sin(goal.yaw)-forward*Math.cos(goal.yaw),-53,55);
  }

  function rotate(dx,dy) {
    if (viewMode==="2d") pan(dx,dy);
    else {
      transition = null;
      const yaw = goal.yaw-dx*(viewName ? .003 : .007);
      const pitch = goal.pitch+dy*(viewName ? .003 : .006);
      if (viewName) {
        const { position: from } = audiencePlaces[viewName];
        // Keep the view turned towards the stage, measured from the direction it faces.
        const offset = Math.atan2(Math.sin(yaw-audienceFacing),Math.cos(yaw-audienceFacing));
        goal.yaw = yaw-offset+clamp(offset,-1.06,1.06);
        goal.pitch = clamp(pitch,-.54,.24);
        goal.x = from[0]-Math.sin(goal.yaw)*Math.cos(goal.pitch)*goal.distance;
        goal.y = from[1]-Math.sin(goal.pitch)*goal.distance;
        goal.z = from[2]-Math.cos(goal.yaw)*Math.cos(goal.pitch)*goal.distance;
      } else {
        goal.yaw = yaw;
        goal.pitch = clamp(pitch,.12,1.49);
      }
    }
  }

  function pick(x,y) {
    if (viewName || renderOptions.guided || cinemaPose || !width || !height) return;
    cursor.set(x/width*2-1,1-y/height*2);
    ray.setFromCamera(cursor,activeCamera);
    const hit = ray.intersectObjects(pickTargets,false)[0];
    if (hit) selectPlace(hit.object.userData.id,hit.object.userData.zone);
  }

  canvas.addEventListener("wheel", event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoom(Math.exp(-event.deltaY*.0012));
  }, { passive: false });

  canvas.addEventListener("pointerdown", event => {
    if (![0,1,2].includes(event.button)) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,[event.clientX,event.clientY]);
    if (pointers.size === 1) gesture = { x:event.clientX,y:event.clientY,moved:false,pan:event.button!==0 || event.shiftKey };
    if (pointers.size === 2 && gesture) gesture.moved = true;
  });
  canvas.addEventListener("pointermove", event => {
    const last = pointers.get(event.pointerId);
    if (!last || !gesture) return;
    const next = [event.clientX,event.clientY];
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id])=>id!==event.pointerId)[1];
      const distance = Math.hypot(last[0]-other[0],last[1]-other[1]);
      if (distance > 0) zoom(Math.hypot(next[0]-other[0],next[1]-other[1])/distance);
      pan((next[0]-last[0])*.5,(next[1]-last[1])*.5);
    } else {
      if (Math.hypot(next[0]-gesture.x,next[1]-gesture.y)>4) gesture.moved = true;
      if (gesture.moved) (gesture.pan || event.shiftKey ? pan : rotate)(next[0]-last[0],next[1]-last[1]);
    }
    pointers.set(event.pointerId,next);
  });
  canvas.addEventListener("pointerup", event => {
    if (pointers.size === 1 && gesture && !gesture.moved && event.button===0) {
      const bounds = canvas.getBoundingClientRect();
      pick(event.clientX-bounds.left,event.clientY-bounds.top);
    }
    pointers.delete(event.pointerId);
    if (pointers.size === 0) gesture = null;
  });
  canvas.addEventListener("pointercancel",event => {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) gesture = null;
  });
  canvas.addEventListener("contextmenu",event=>event.preventDefault());
  canvas.tabIndex = 0;
  canvas.addEventListener("keydown",event => {
    const moves = { ArrowLeft: [-24,0], ArrowRight: [24,0], ArrowUp: [0,-18], ArrowDown: [0,18] };
    if (moves[event.key]) (event.shiftKey ? pan : rotate)(...moves[event.key]);
    else if (event.key === "+" || event.key === "=") zoom(1.15);
    else if (event.key === "-") zoom(.87);
    else if (event.key === "Home") canvas.dispatchEvent(new Event("reset-view"));
    else return;
    event.preventDefault();
  });

  rebuildOverlays();

  return {
    supports3d:true, setMode, reset, focus, perspective, zoom, guide, frameRoute, cinema,
    project(id) { return project(festivalPlaces[id].point); },
    setVisible(visible) {
      active = visible;
      if (visible && !frame) frame = requestAnimationFrame(frameLoop);
    },
    update(options) {
      Object.assign(renderOptions,options);
      rebuildOverlays();
    },
  };
}

window.festivalPlaces = festivalPlaces;
window.audiencePlaces = audiencePlaces;
window.createFestivalMap = createFestivalMap;
