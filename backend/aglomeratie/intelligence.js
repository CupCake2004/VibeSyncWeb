"use strict";

/* Motor de scenarii, nu senzor și nu sistem de certificare a siguranței mulțimii. Folosește ocuparea
   curentă + programul și simulează agenți sintetici, separat de valorile oficiale. */
const vsIntelligence = (() => {
  const clamp = (value, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, value));
  const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
  const min = value => { const [h, m] = String(value || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
  const hash = value => [...String(value)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  function random(seed) {
    let s = hash(seed) || 1;
    return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  }
  function choose(weights, rng) {
    let draw = rng() * weights.reduce((sum, w) => sum + w, 0);
    for (let i = 0; i < weights.length; i++) { draw -= weights[i]; if (draw < 0) return i; }
    return weights.length - 1;
  }
  /* Quadtree pentru densitate relativă în planul machetei, cu subdiviziune adaptivă. */
  class QuadTree {
    constructor(x = 0, y = 0, w = 100, h = 100, depth = 0) { Object.assign(this, { x, y, w, h, depth, points: [], children: null }); }
    contains(p) { return p.x >= this.x && p.x < this.x + this.w && p.y >= this.y && p.y < this.y + this.h; }
    insert(p) {
      if (!this.contains(p)) return false;
      if (!this.children && (this.points.length < 20 || this.depth >= 5)) { this.points.push(p); return true; }
      if (!this.children) {
        const w = this.w / 2, h = this.h / 2;
        this.children = [new QuadTree(this.x, this.y, w, h, this.depth+1), new QuadTree(this.x+w, this.y, w, h, this.depth+1),
          new QuadTree(this.x, this.y+h, w, h, this.depth+1), new QuadTree(this.x+w, this.y+h, w, h, this.depth+1)];
        for (const old of this.points.splice(0)) this.children.some(child => child.insert(old));
      }
      return this.children.some(child => child.insert(p));
    }
    count(x, y, radius) {
      if (x+radius < this.x || x-radius >= this.x+this.w || y+radius < this.y || y-radius >= this.y+this.h) return 0;
      return this.children ? this.children.reduce((n, child) => n+child.count(x,y,radius),0) :
        this.points.filter(p => Math.hypot(p.x-x,p.y-y) <= radius).length;
    }
  }
  const CAPACITY_WEIGHTS = { general: 3.5, gold: 1.7, vip: .55, arena: 1.55, orbit: 1.25, neon: 1, deck: 1, chevron: .65 };
  const queueMinutes = (people, throughput) => throughput > 0 && people >= 0 ? Math.max(0, Math.round(people / throughput)) : null;
  function balance(zones,agents){
    const rows=Object.entries(zones).filter(([id,z])=>!['gold','vip'].includes(id)&&Number.isFinite(z.forecast));
    if(rows.length<2)return null;
    const pressure=z=>z.forecast*.65+Math.min(100,z.localAgents/Math.max(1,agents)*350)*.25+Math.min(100,(z.queueEstimate||0)*5)*.10;
    const sorted=[...rows].sort((a,b)=>pressure(b[1])-pressure(a[1]));const [from,origin]=sorted[0];
    const target=sorted.filter(([id,z])=>id!==from&&origin.forecast-z.forecast>=15&&z.forecast<70)
      .sort((a,b)=>(pressure(a[1])+Math.hypot(a[1].x-origin.x,a[1].y-origin.y)*.12)-(pressure(b[1])+Math.hypot(b[1].x-origin.x,b[1].y-origin.y)*.12))[0];
    if(!target)return null;
    const [to,dest]=target,quota=Math.max(1,Math.min(20,Math.floor(origin.agents*.05),Math.floor((70-dest.forecast)*Math.max(1,dest.agents)/Math.max(1,dest.forecast))));
    return {from,to,difference:origin.forecast-dest.forecast,quota,queue:dest.queueEstimate,localAgents:dest.localAgents,source:"simulation"};
  }
  /* Formulele comune (Crowd Vibe Score, pragurile de risc) sunt în backend/trusa/nucleu.js, aceleași ca în Harta vie. */
  const kit = () => typeof vsKit !== "undefined" ? vsKit : require("../trusa/nucleu.js");
  /* Ocuparea de 100% înseamnă o zonă cu 5 oameni/m²: pragul roșu (4,5) cade la 90%, cel galben (2) la 40%. */
  const FULL = 5;
  /* signals: ce trimit telefoanele, pe scenă: { motion: { main: m/s² }, db: { main: dB } }. Ce lipsește nu intră în scor. */
  function simulate({ festival = "beach_please", zones = {}, stages = {}, spots = {}, shows = [], clock = "19:45", count = 1200, horizon = 15, signals = {} } = {}) {
    const ids = Object.keys(zones), n = ids.length;
    if (!n) return { agents: 0, zones: {}, score: 0, factors: {}, recommendation: null };
    count = Math.round(clamp(num(count), 500, 2000));
    horizon = Math.round(clamp(num(horizon), 1, 30));
    const t = min(clock), rng = random(`${festival}:${clock}:${ids.map(id => zones[id].crowd).join(":")}:${count}`);
    const stageFor = id => Object.keys(stages).find(key => stages[key].zones?.includes(id)) || (id === "vip" ? "main" : id);
    const location = id => {
      const p = spots[id] || spots[stageFor(id)] || { x: 50, y: 50 };
      return { x: clamp(num(p.x) + (id === "gold" ? -2 : id === "general" ? 3 : id === "vip" ? -7 : 0), 1, 99), y: clamp(num(p.y), 1, 99) };
    };
    const caps = ids.map(id => CAPACITY_WEIGHTS[id] || 1);
    const current = ids.map(id => clamp(num(zones[id].crowd)));
    const positions = ids.map(location);
    const activity = at => ids.map(id => {
      const stage = stageFor(id);
      return shows.filter(show => !show.cancelled && show.stage === stage && min(show.start) <= at && min(show.end) > at)
        .reduce((a, show) => a + 0.7 + Math.min(2.5, num(show.saves) / 800), 0);
    });
    const before = activity(t), after = activity(t + horizon);
    const initialWeights = caps.map((cap,i) => cap * Math.max(.02, current[i]/100));
    const initialTotal = initialWeights.reduce((a,b)=>a+b,0);
    const initial = Array(n).fill(0), future = Array(n).fill(0), tree = new QuadTree();
    for (let a = 0; a < count; a++) {
      const origin = choose(initialWeights, rng); initial[origin]++;
      let dest = origin;
      const move = clamp(.13 + horizon*.012 + (before[origin] > after[origin] ? .25 : 0), 0, .8);
      if (rng() < move) {
        const weights = ids.map((id,i) => caps[i] * (.15 + after[i]) * (1.15-current[i]/100) /
          (1 + Math.hypot(positions[i].x-positions[origin].x,positions[i].y-positions[origin].y)/35));
        dest = choose(weights,rng);
      }
      future[dest]++;
      const p = positions[dest];
      tree.insert({ x: clamp(p.x+(rng()-.5)*13, .01, 99.99), y: clamp(p.y+(rng()-.5)*13, .01, 99.99) });
    }
    const result = Object.fromEntries(ids.map((id,i) => {
      const predicted = Math.round(clamp(100 * future[i] * initialTotal / (count * caps[i])));
      const localAgents = tree.count(positions[i].x, positions[i].y, 8);
      const stage = stageFor(id), K = kit(), density = current[i] / 100 * FULL, soon = predicted / 100 * FULL;
      const motion = signals.motion?.[stage] ?? null, db = signals.db?.[stage] ?? null;
      /* Coada, după Legea lui Little: T = Nq / λ (oamenii din zona de coadă, împărțiți la câți sunt serviți pe minut). */
      return [id, { density, densitySoon: soon, risk: K.densityRisk(density), riskSoon: K.densityRisk(soon),
        vibe: K.vibeScore({ density, motion, db }), vibeSoon: K.vibeScore({ density: soon, motion, db }), measured: { motion: motion !== null, sound: db !== null }, now: current[i], forecast: predicted, delta: predicted-current[i], agents: future[i], localAgents,
        x: positions[i].x, y: positions[i].y, stage, queueEstimate: queueMinutes(Math.round(future[i]*.055), Math.max(1, caps[i]*3)) }];
    }));
    /* Nota festivalului: media scorurilor zonelor, cu greutate după câți oameni sunt în fiecare. */
    const list = Object.values(result), total = list.reduce((sum, z) => sum + z.agents, 0) || 1;
    const weighted = key => Math.round(list.reduce((sum, z) => sum + z[key] * z.agents, 0) / total);
    const score = weighted("vibe"), factors = { soon: weighted("vibeSoon"), red: list.filter(z => z.riskSoon === "mare").length, yellow: list.filter(z => z.riskSoon === "mediu").length,
      measured: list.some(z => z.measured.motion || z.measured.sound) };
    const recommendation=balance(result,count);
    return { agents: count, horizon, zones: result, score, factors, recommendation, source: "simulation" };
  }
  return { simulate, QuadTree, queueMinutes, balance };
})();

if (typeof module !== "undefined") module.exports = vsIntelligence;
