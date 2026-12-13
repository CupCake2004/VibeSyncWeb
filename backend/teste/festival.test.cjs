"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const festival = require("../comun/festival.js");

const seeded = festival.showsWith();
const luna = seeded.find(show=>show.id==="luna");

test("the announced 20:40 move gives the attendee a 20:37 arrival",()=>{
  const draft = festival.describeProposal(luna,{stage:"main",start:"20:40"},festival.showsWith({},festival.surprise),festival.zones,true);
  assert.equal(draft.valid,true);
  assert.equal(draft.saved,1249);
  const shows = festival.showsWith({luna:draft.next});
  const after = shows.find(show=>show.id==="luna");
  assert.equal(after.status,"late");
  const plan = festival.alternativeFor({before:luna,after},shows);
  assert.deepEqual([plan.show.id,plan.departure,plan.arrival,plan.buffer,plan.route.minutes],["echo","20:30","20:37",3,7]);
  assert.equal(plan.route.from,"orbit");
  assert.equal(plan.route.to,"main");
});

test("the comparison finds conflicts with booked and surprise sets",()=>{
  const result = festival.describeProposal(luna,{stage:"orbit",start:"20:20"},festival.showsWith({},festival.surprise));
  assert.equal(result.valid,false);
  assert.deepEqual(result.collisions.map(show=>show.id),["echo","surprise","soft"]);
  assert.ok(result.affected>0 && result.affected<=result.saved);
});

test("the same planner offers a live alternative for a cancelled show",()=>{
  const after = seeded.find(show=>show.id==="noir");
  const plan = festival.alternativeFor({before:{...after,cancelled:false},after},seeded);
  assert.equal(plan.cancelled,true);
  assert.equal(plan.show.name,"B.U.G. Mafia");
  assert.equal(plan.route.from,"orbit");
  assert.equal(plan.route.to,"main");
});

test("higher occupancy affects travel time over the same physical paths",()=>{
  const normal = festival.routeBetween("orbit","main");
  const peak = {...festival.zones,orbit:{...festival.zones.orbit,crowd:70},general:{...festival.zones.general,crowd:100}};
  const busy = festival.routeBetween("orbit","main",peak);
  assert.ok(busy.minutes>normal.minutes);
  assert.deepEqual(busy.points,normal.points);
  for (const from of Object.keys(festival.stages)) for (const to of Object.keys(festival.stages)) {
    if (from!==to) assert.ok(festival.routeBetween(from,to).points.length>=2);
  }
});

test("the surprise concert is in the program only after the organizer sends it",()=>{
  assert.equal(seeded.some(show=>show.id==="surprise"),false);
  const sent = festival.showsWith({},{artist:"Puya",stage:"orbit",start:"20:32",end:"20:47",genre:"Hip-hop"}).find(show=>show.id==="surprise");
  assert.equal(sent.name,"Puya");
  assert.equal(sent.stage,"orbit");
  assert.equal(sent.status,"upcoming");
  assert.equal(festival.showsWith({},{artist:"X",stage:"nowhere",start:"20:00",end:"20:10"}).some(show=>show.id==="surprise"),false);
});

test("what the organizer cancels or moves live reaches the list of changes, once per show",()=>{
  festival.setLiveProgram({ luna:{ cancelled:true }, echo:{ start:"21:30", end:"22:00", stage:"neon" } });
  const changes = festival.changesIn(festival.showsWith());
  const byId = Object.fromEntries(changes.map(change=>[change.after.id,change]));
  assert.deepEqual(Object.keys(byId).sort(),["echo","luna","noir"]);
  assert.equal(byId.luna.key,"initial-luna");
  assert.equal(byId.luna.before.cancelled,false);
  assert.equal(byId.echo.key,"live-echo-21:30-neon");
  assert.equal(byId.echo.before.start,"20:10");
  assert.deepEqual(festival.changesIn(festival.showsWith(),new Set(["luna","echo"])).map(change=>change.after.id),["noir"]);
  festival.setLiveProgram({});
  assert.deepEqual(festival.changesIn(festival.showsWith()).map(change=>change.after.id),["noir"]);
});
