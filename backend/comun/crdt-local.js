"use strict";

/* Panou local de rendez-vous. CRDT de tip grow-only set cu înregistrări imutabile și selecție
   deterministă a ultimelor 32. Este exclusiv o agendă P2P opt-in, nu modifică Firestore și nu transportă SOS. */
const vsLocalCRDT = (() => {
  const LIMIT=32, MAX_AGE=2*60*60*1000, FUTURE=2*60*1000;
  const room=value=>String(value||"").trim().toUpperCase().replace(/[^A-Z0-9-]/g,"").slice(0,20);
  const validRoom=value=>typeof value==="string" && /^[A-Z0-9-]{4,20}$/.test(value);
  const validRecord=item=>item && typeof item.id==="string" && /^[a-f0-9]{32}$/.test(item.id)
    && Number.isSafeInteger(item.at) && item.at>0 && typeof item.text==="string" && item.text.trim().length>0 && item.text.length<=240;
  const compare=(a,b)=>b.at-a.at || (a.id<b.id?-1:a.id>b.id?1:0) || (a.text<b.text?-1:a.text>b.text?1:0);
  function merge(a,b,now=Date.now()) {
    const map=new Map();
    for(const item of [...(Array.isArray(a)?a:[]),...(Array.isArray(b)?b:[])]) {
      if(!validRecord(item) || item.at<now-MAX_AGE || item.at>now+FUTURE)continue;
      const next={id:item.id,at:item.at,text:item.text}, previous=map.get(item.id);
      if(!previous || compare(next,previous)<0)map.set(item.id,next);
    }
    return [...map.values()].sort(compare).slice(0,LIMIT);
  }
  function packet(value) {
    return value?.kind==="board" && validRoom(value.room) && Array.isArray(value.records)
      && value.records.length<=LIMIT && value.records.every(validRecord);
  }
  function read(code) {
    if(!validRoom(code))return [];
    try {const result=merge([],JSON.parse(localStorage.getItem("vibesync-crdt-"+code)));localStorage.setItem("vibesync-crdt-"+code,JSON.stringify(result));return result;}catch{return [];}
  }
  function write(code,records) {
    if(!validRoom(code))return false;
    try {localStorage.setItem("vibesync-crdt-"+code,JSON.stringify(merge([],records)));return true;}catch{return false;}
  }
  function clear(code){try{localStorage.removeItem("vibesync-crdt-"+code);}catch{}}
  const id=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(v=>v.toString(16).padStart(2,"0")).join("");
  const note=text=>({id:id(),at:Date.now(),text:String(text).trim().slice(0,240)});
  return {room,validRoom,validRecord,merge,packet,read,write,clear,note,LIMIT,MAX_AGE};
})();
if(typeof module!=="undefined")module.exports=vsLocalCRDT;
