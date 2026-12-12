"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { simulate, QuadTree, queueMinutes } = require("../aglomeratie/intelligence.js");
const { makeContext } = require("./firestore-fals.cjs");
const { sosReport, sosCancel } = require("../functions/src/sos.js");
const radar = require("../gasca/radar.js");
const peers = require("../comun/peer-local.js");
const crdt = require("../comun/crdt-local.js");
const motion = require("../wrapped/route-tracker.js");
const xr=require("../gasca/webxr-radar.js");
const {balance}=require("../aglomeratie/intelligence.js");
const sosLab=require("../sos/localizare.js");
const fs=require("node:fs"), vm=require("node:vm"), path=require("node:path");
const {createHash}=require("node:crypto");
const token="d".repeat(64), cancelHash=createHash("sha256").update(token).digest("hex");

const input = { festival:"nibiru", zones:{general:{crowd:82},orbit:{crowd:30},arena:{crowd:60}},
  stages:{main:{zones:["general"]},orbit:{zones:["orbit"]},arena:{zones:["arena"]}},
  spots:{main:{x:20,y:60},orbit:{x:60,y:30},arena:{x:50,y:50}}, clock:"19:55",
  shows:[{stage:"main",start:"19:00",end:"20:00",saves:2000},{stage:"orbit",start:"20:00",end:"21:00",saves:2000}] };
test("synthetic crowd preserves agents, is deterministic, bounds forecasts and score", () => {
  const a=simulate(input), b=simulate(input);
  assert.deepEqual(a,b);
  assert.equal(Object.values(a.zones).reduce((sum,z)=>sum+z.agents,0),1200);
  assert.equal(a.source,"simulation"); assert.equal(a.horizon,15);
  assert.ok(a.score>=0 && a.score<=100);
  for (const z of Object.values(a.zones)) assert.ok(z.forecast>=0 && z.forecast<=100 && z.localAgents>=0);
  assert.equal(simulate({...input,count:5000}).agents,2000);
  assert.equal(simulate({...input,count:10}).agents,500);
  assert.equal(queueMinutes(30,6),5); assert.equal(queueMinutes(5,0),null);
});
test("the score is the Crowd Vibe formula, with the density thresholds and phone signals", () => {
  const K=require("../trusa/nucleu.js"), a=simulate(input);
  assert.equal(a.zones.general.density,4.1); assert.equal(a.zones.general.risk,"mediu"); assert.equal(a.zones.orbit.risk,"mic");
  assert.equal(a.zones.general.vibe,K.vibeScore({density:4.1}));
  const total=Object.values(a.zones).reduce((sum,z)=>sum+z.agents,0);
  assert.equal(a.score,Math.round(Object.values(a.zones).reduce((sum,z)=>sum+z.vibe*z.agents,0)/total));
  const loud=simulate({...input,signals:{motion:{main:11},db:{main:105}}});
  assert.equal(loud.zones.general.vibe,K.vibeScore({density:4.1,motion:11,db:105})); assert.ok(loud.zones.general.vibe>a.zones.general.vibe);
  assert.equal(loud.zones.orbit.vibe,a.zones.orbit.vibe); assert.equal(a.factors.measured,false); assert.equal(loud.factors.measured,true);
  assert.equal(simulate({...input,zones:{...input.zones,general:{crowd:95}}}).zones.general.risk,"mare");
});
test("quadtree subdivisions preserve all points and bound radius queries", () => {
  const tree=new QuadTree();
  for(let i=0;i<100;i++) assert.ok(tree.insert({x:i+.1,y:i+.1}));
  assert.equal(tree.count(50,50,200),100);
  assert.equal(tree.count(50,50,1.5),2);
  assert.equal(tree.insert({x:100,y:2}),false);
});
test("squad radar marks stale locations and uses map-relative direction", () => {
  const p={x:50,y:50}; const r=radar.locate(p,{x:60,y:50},1000,700000);
  assert.equal(r.direction,"dreapta"); assert.equal(r.stale,true); assert.equal(radar.locate(p,p,1000,1001).minutes,0);
});
test("local mesh packets are bounded and reject malformed IDs or hops", () => {
  const packet={id:"f".repeat(32),text:"Salut",ttl:3};
  assert.equal(peers.valid(packet),true); assert.equal(peers.valid({...packet,ttl:4}),false);
  assert.equal(peers.valid({...packet,id:"bad"}),false); assert.equal(peers.valid({...packet,text:"x".repeat(241)}),false);
});
test("CRDT merge is commutative, associative, idempotent, bounded and filters stale records",()=>{
  const now=10_000_000, r=(id,at,text)=>({id:id.repeat(32),at,text});
  const a=[r("a",now-100,"A"),r("b",now-50,"B")],b=[r("b",now-50,"B"),r("c",now-10,"C")],c=[r("d",now-20,"D")];
  const m=(x,y)=>crdt.merge(x,y,now);
  assert.deepEqual(m(a,b),m(b,a));assert.deepEqual(m(m(a,b),c),m(a,m(b,c)));assert.deepEqual(m(a,a),m(a,[]));
  assert.deepEqual(m([r("e",now-crdt.MAX_AGE-1,"expired")],[]),[]);
  assert.equal(crdt.packet({kind:"board",room:"NB-ABCD",records:a}),true);
  assert.equal(crdt.packet({kind:"board",room:"bad room",records:a}),false);
});
test("GPS route filter rejects jumps, does not bridge tracking gaps and only counts meaningful movement",()=>{
  const route=motion.journey(),p=(lat,at,accuracy=4)=>({lat,lon:28.64,at,accuracy});
  route.add(p(43.95,1000));route.add(p(43.950001,2000));assert.equal(route.stats().meters,0);
  assert.equal(route.add(p(44.95,3000)),false);
  route.add(p(43.95009,11000));route.add(p(43.95018,21000));
  assert.ok(route.stats().meters>5);const before=route.stats().meters;
  route.add(p(43.96,100000));assert.equal(route.stats().meters,before);assert.equal(route.stats().segments,2);
  assert.equal(route.add(p(43.96,101000,500)),false);
});
test("motion step heuristic suppresses repeated acceleration peaks",()=>{
  const route=motion.journey();route.motion({x:0,y:0,z:9.81},1000);route.motion({x:0,y:0,z:13},1500);
  route.motion({x:0,y:0,z:13},1550);route.motion({x:0,y:0,z:9.81},1900);route.motion({x:0,y:0,z:13},2200);
  assert.equal(route.stats().steps,2);
});
test("WebXR preview anchor is two meters in front of the initial local pose",()=>{
  const pose=[1,0,0,0,0,1,0,0,0,0,1,0,3,4,5,1];const result=xr.anchor(pose);
  assert.deepEqual([...result.slice(12,15)],[3,4,3]);
});
test("Dynamic Happy Hour simulation avoids restricted destinations and bounds the proposed lot",()=>{
  const z=(forecast,agents,x)=>({forecast,agents,localAgents:agents,x,y:50,queueEstimate:4});
  const r=balance({general:z(92,600,20),gold:z(10,20,25),vip:z(1,10,30),orbit:z(40,200,70)},1200);
  assert.equal(r.to,"orbit");assert.equal(r.from,"general");assert.ok(r.quota>=1&&r.quota<=20);
});
test("weighted multilateration solves a synthetic non-coplanar scene and rejects degenerate geometry",()=>{
  const result=sosLab.demo();assert.equal(result.ok,true);assert.equal(result.source,"synthetic");assert.ok(result.error<1);
  const anchors=[{x:0,y:0,z:0},{x:10,y:0,z:0},{x:0,y:10,z:0},{x:10,y:10,z:0}].map(a=>({...a,distance:7,sigma:.2}));
  assert.deepEqual(sosLab.estimate(anchors),{ok:false,reason:"geometry"});
});
test("SOS retries reuse the receipt without duplicating a report or push", async () => {
  const t=makeContext(), body={type:"aid",spot:"main",festival:"nibiru",requestId:"a".repeat(32)};
  const first=await sosReport(t.ctx,body), again=await sosReport(t.ctx,body);
  assert.equal(first.id,again.id); assert.equal(first.reportId,again.reportId); assert.equal(again.count,1);
  assert.equal(t.sent.topics.length,1); assert.equal(t.data("sosRequests/"+body.requestId).incidentId,first.id);
});
test("SOS festivals have separate incidents; GPS belongs only to private locations", async () => {
  const t=makeContext();
  const p={lat:43.95,lon:28.64,accuracy:8,capturedAt:t.ctx.now()};
  const a=await sosReport(t.ctx,{type:"aid",spot:"main",festival:"beach_please",requestId:"b".repeat(32),cancelHash,location:p});
  const b=await sosReport(t.ctx,{type:"aid",spot:"main",festival:"nibiru",requestId:"c".repeat(32)});
  assert.notEqual(a.id,b.id); assert.equal(a.festival,"beach_please");
  assert.equal(a.location,undefined); assert.equal(t.data("sos/"+a.id).lat,undefined);
  assert.equal(t.data("sosLocations/"+a.reportId).accuracy,8);
  await assert.rejects(sosCancel(t.ctx,{incidentId:a.id,reportId:a.reportId}),error=>error.code==="permission-denied");
  await assert.rejects(sosCancel(t.ctx,{incidentId:a.id,reportId:a.reportId,cancelToken:"f".repeat(64)}),error=>error.code==="permission-denied");
  await sosCancel(t.ctx,{incidentId:a.id,reportId:a.reportId,cancelToken:token});
  assert.equal(t.data("sosLocations/"+a.reportId),undefined);
  const retry=await sosCancel(t.ctx,{incidentId:a.id,reportId:a.reportId,cancelToken:token});
  assert.equal(retry.status,"anulat");
  assert.equal((await sosReport(t.ctx,{type:"aid",spot:"main",festival:"beach_please",requestId:a.reportId,cancelHash})).status,"anulat");
});
test("offline SOS queue survives page reload using its storage fallback", async () => {
  const storage=new Map(), load=()=>{
    const sandbox={window:{isSecureContext:false,addEventListener(){}},document:{readyState:"complete"},navigator:{},
      localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}, crypto:require("node:crypto").webcrypto,TextEncoder};
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../comun/offline.js"),"utf8"),sandbox);
    return sandbox.window.vsOffline;
  };
  const a=load(), id=a.id(), record={requestId:id,festival:"nibiru",createdAt:100};
  const secret=a.cancelToken(); assert.match(secret,/^[a-f0-9]{64}$/); assert.equal(await a.cancelHash(secret),createHash("sha256").update(secret).digest("hex"));
  assert.equal(await a.save(record),true); assert.equal((await load().latest("nibiru")).requestId,id);
  assert.equal(await load().latest("beach_please"),null); await load().remove(id);
  assert.equal(await load().latest("nibiru"),null);
});
test("service worker caches shells but excludes data and large media", () => {
  const context=vm.createContext({self:{location:{origin:"https://vibesync.test"},addEventListener(){}},URL});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../../sw.js"),"utf8"),context);
  assert.equal(vm.runInContext('pageFor("/mobile.html")',context),"/frontend/mobile.html");
  assert.equal(vm.runInContext('isStatic(new URL("https://vibesync.test/backend/comun/api.js"))',context),true);
  assert.equal(vm.runInContext('isStatic(new URL("https://vibesync.test/frontend/assets/film.mp4"))',context),false);
  assert.equal(vm.runInContext('isStatic(new URL("https://firestore.googleapis.com/v1/projects/secret"))',context),false);
});
