"use strict";
/* Run only with the local Firestore emulator, never the production project. */
const assert=require("node:assert/strict");
const host=process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const project="demo-vibesync";
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) throw new Error("Local emulator required.");
const base=`http://${host}/v1/projects/${project}/databases/(default)/documents`;
const name=path=>`projects/${project}/databases/(default)/documents/${path}`;
const s=stringValue=>({stringValue}), i=integerValue=>({integerValue:String(integerValue)}), n=doubleValue=>({doubleValue}), b=booleanValue=>({booleanValue});
const write=(path,fields,stamps=[])=>({update:{name:name(path),fields},updateTransforms:stamps.map(fieldPath=>({fieldPath,setToServerValue:"REQUEST_TIME"})),currentDocument:{exists:false}});
const id=require("node:crypto").randomBytes(16).toString("hex"), incident="test-"+id.slice(0,20);
async function main(){
  const report=`sos/${incident}/reports/${id}`;
  const writes=[
    write(`sos/${incident}`,{spot:s("main"),spotName:s("Test emulator"),festival:s("nibiru"),festivalTime:s("20:00"),status:s("nou"),stagePause:b(false),count:i(1),counts:{mapValue:{fields:{aid:i(1),lost:i(0),security:i(0)}}},forOther:i(0),lastReport:s(id),cancelled:s("")},["createdAt","updatedAt","lastReportAt"]),
    write(report,{type:s("aid"),who:s("self"),method:s("gps")},["at"]),
    write(`sosOpen/nibiru_main`,{incidentId:s(incident)}),
    write(`sosRequests/${id}`,{incidentId:s(incident),reportId:s(id)},["at"]),
    write(`sosCancelKeys/${id}`,{incidentId:s(incident),hash:s("a".repeat(64))},["at"]),
    write(`sosLocations/${id}`,{incidentId:s(incident),lat:n(43.95),lon:n(28.64),accuracy:n(10),capturedAt:i(Date.now())},["createdAt"]),
  ];
  const response=await fetch(base+":commit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({writes})});
  assert.equal(response.status,200,await response.text());
  const receipt=await fetch(`${base}/sosRequests/${id}`); assert.equal(receipt.status,200);
  assert.equal((await fetch(`${base}/sos`)).status,403);
  assert.equal((await fetch(`${base}/sos/${incident}`)).status,200);
  assert.equal((await fetch(`${base}/${report}`)).status,403);
  assert.equal((await fetch(`${base}/sosCancelKeys/${id}`)).status,403);
  assert.equal((await fetch(`${base}/sos/${incident}/reports/${id}`,{method:"DELETE"})).status,403);
  const gps=await fetch(`${base}/sosLocations/${id}`); assert.equal(gps.status,403);
  const gpsList=await fetch(`${base}/sosLocations`); assert.equal(gpsList.status,403);
  const duplicate=await fetch(base+":commit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({writes})});
  assert.ok(duplicate.status>=400); console.log("SOS emulator: anonymous atomic create, receipt, private GPS, duplicate rejection OK.");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
