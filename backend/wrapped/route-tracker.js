"use strict";

/* Jurnal personal opt-in: filtrare a măsurătorilor browserului, nu localizare SOS și nu PDR de precizie.
   În stocare rămân exclusiv statistici agregate, fără coordonate GPS. */
const vsRouteCore=(()=>{
  const rad=Math.PI/180, R=6371000;
  const distance=(a,b)=>{const dx=(b.lat-a.lat)*rad,dy=(b.lon-a.lon)*rad;const h=Math.sin(dx/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dy/2)**2;return 2*R*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));};
  const empty=()=>({meters:0,steps:0,coveredMs:0,samples:0,rejected:0,segments:0,accuracySum:0});
  const valid=p=>p&&[p.lat,p.lon,p.accuracy,p.at].every(Number.isFinite)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180&&p.accuracy>0&&p.accuracy<=80&&p.at>0;
  function journey(){
    const totals=empty();let last=null,anchor=null,filtered=null,variance=0;
    function add(p){
      if(!valid(p)||last&&p.at<=last.at){totals.rejected++;return false;}
      const gap=last?p.at-last.at:0;
      if(last&&gap<=45000&&distance(last,p)>Math.max(30,8*gap/1000+last.accuracy+p.accuracy)){totals.rejected++;return false;}
      totals.samples++;totals.accuracySum+=p.accuracy;
      if(!last||gap>45000){last=p;anchor={...p};filtered={...p};variance=p.accuracy**2;totals.segments++;return true;}
      totals.coveredMs+=gap;last=p;
      /* Kalman scalar isotrop aproximativ: eroarea măsurării și zgomotul de proces cresc cu intervalul. */
      variance+=Math.max(9,12*gap/1000);const k=variance/(variance+p.accuracy**2);
      filtered={lat:filtered.lat+k*(p.lat-filtered.lat),lon:filtered.lon+k*((p.lon-filtered.lon+540)%360-180),accuracy:p.accuracy,at:p.at};
      filtered.lon=((filtered.lon+540)%360)-180;variance=Math.max(1,(1-k)*variance);
      const step=distance(anchor,filtered),threshold=Math.max(3,Math.min(24,(anchor.accuracy+p.accuracy)*.25));
      if(step>=threshold){totals.meters+=step;anchor={...filtered};}
      return true;
    }
    let avg=9.81,lastPeak=0,armed=true;
    function motion(a,at){
      if(!a||![a.x,a.y,a.z,at].every(Number.isFinite))return;
      const mag=Math.hypot(a.x,a.y,a.z);avg=.92*avg+.08*mag;const delta=mag-avg;
      if(delta<.5)armed=true;
      if(armed&&delta>1.7&&at-lastPeak>=320){totals.steps++;lastPeak=at;armed=false;}
    }
    return {add,motion,stats:()=>({...totals})};
  }
  function combine(...values){const out=empty();for(const value of values)for(const k of Object.keys(out)){const n=Number(value?.[k]);if(Number.isFinite(n)&&n>=0)out[k]+=n;}return out;}
  return {distance,journey,combine,empty};
})();

if(typeof window!=="undefined") window.vsRouteTracker=(()=>{
  const KEY="vibesync-route-aggregates-v1";
  let run=null, state="oprit", note="", lastPersist=0;
  const key=(festival,owner)=>`${festival}:${owner||"guest"}`;
  const day=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Bucharest",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const get=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{};}catch{return {};}};
  const set=value=>{try{localStorage.setItem(KEY,JSON.stringify(value));return true;}catch{return false;}};
  function persist(){
    if(!run)return;const data=get(), list=data[run.key]||{}, stamp=run.day;
    list[stamp]=vsRouteCore.combine(run.base,run.core.stats());
    data[run.key]=Object.fromEntries(Object.entries(list).sort(([a],[b])=>b.localeCompare(a)).slice(0,30));
    set(data);lastPersist=Date.now();
  }
  function emit(){window.dispatchEvent(new CustomEvent("vs-route-tracker"));}
  function read(festival,owner,dates=null){
    const k=key(festival,owner), list={...(get()[k]||{})};
    if(run?.key===k)list[run.day]=vsRouteCore.combine(run.base,run.core.stats());
    return vsRouteCore.combine(...Object.entries(list).filter(([d])=>!dates||dates.includes(d)).map(([,v])=>v));
  }
  function stop(){if(!run)return; if(run.watch!==null)navigator.geolocation.clearWatch(run.watch);window.removeEventListener("devicemotion",motion);persist();run=null;state="oprit";emit();}
  function motion(event){if(run&&event.accelerationIncludingGravity){run.core.motion(event.accelerationIncludingGravity,Date.now());if(Date.now()-lastPersist>10000)persist();}}
  async function start(festival,owner){
    if(run)return false;
    if(!navigator.geolocation||!window.isSecureContext){state="indisponibil";emit();return false;}
    /* Jurnalul măsoară în orice zi; Wrapped-ul ia din el doar zilele biletului tău (wrapped-film.js, read cu datele lor). */
    const ticket=window.vsPass?.recording?.(festival);note=ticket&&!ticket.ok?"Azi nu e o zi din biletul tău: kilometrii se văd aici, dar nu intră în Wrapped.":"";
    const k=key(festival,owner),d=day();run={key:k,day:d,core:vsRouteCore.journey(),base:get()[k]?.[d],watch:null};
    const active=run;state="se așteaptă GPS";emit();
    try{
      const motionPromise=typeof DeviceMotionEvent!=="undefined" && typeof DeviceMotionEvent.requestPermission==="function"
        ? DeviceMotionEvent.requestPermission().catch(()=>"denied") : Promise.resolve(typeof DeviceMotionEvent!=="undefined"?"granted":"denied");
      active.watch=navigator.geolocation.watchPosition(({coords,timestamp})=>{
        if(run!==active)return;
        if(Date.now()-timestamp>60000)return;
        const accepted=run.core.add({lat:coords.latitude,lon:coords.longitude,accuracy:coords.accuracy,at:timestamp});
        state=accepted?"activ":"semnal GPS slab";if(Date.now()-lastPersist>10000)persist();emit();
      },error=>{if(run!==active)return;state=error.code===1?"permisiune refuzată":"semnal GPS slab";if(error.code===1){stop();state="permisiune refuzată";}emit();},{enableHighAccuracy:true,maximumAge:3000,timeout:15000});
      if(await motionPromise==="granted"&&run===active)window.addEventListener("devicemotion",motion,{passive:true});
    }catch{stop();state="indisponibil";emit();return false;}
    return true;
  }
  function clear(festival,owner){if(run?.key===key(festival,owner))stop();const data=get();delete data[key(festival,owner)];set(data);emit();}
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});window.addEventListener("pagehide",stop);
  return {start,stop,clear,read,active:()=>Boolean(run),state:()=>state,note:()=>note};
})();
if(typeof module!=="undefined")module.exports=vsRouteCore;
