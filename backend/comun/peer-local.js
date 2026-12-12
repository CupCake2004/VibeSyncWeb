"use strict";

/* Prototip WebRTC local. Asocierea este manuală (ofertă/răspuns), fără server STUN/TURN.
   Funcționează numai dacă dispozitivele pot stabili un canal ICE; nu este transportul SOS. */
const vsPeerLocal = (() => {
  const valid = p => p && /^[a-f0-9]{32}$/.test(p.id) && typeof p.text === "string" && p.text.length > 0 && p.text.length <= 240
    && Number.isInteger(p.ttl) && p.ttl >= 0 && p.ttl <= 3;
  const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(v=>v.toString(16).padStart(2,"0")).join("");
  function mesh(onReceive, onChange, board={}) {
    const peers = new Map(), seen = new Map();
    let pending = null;
    const online = () => [...peers.values()].filter(p=>p.channel?.readyState === "open");
    const sendState=(state,except)=>{if(!state)return;for(const p of online())if(p.id!==except)try{p.channel.send(JSON.stringify(state));}catch{}};
    function remember(id) { seen.set(id,Date.now()); while (seen.size>500) seen.delete(seen.keys().next().value); }
    function forward(packet, except) { for (const p of online()) if (p.id!==except) try { p.channel.send(JSON.stringify(packet)); } catch {} }
    function channel(peer, ch) {
      peer.channel = ch; ch.onopen = ()=>{onChange();const state=board.current?.();if(state)try{ch.send(JSON.stringify(state));}catch{}};ch.onclose=onChange;
      ch.onmessage = event => {
        if (typeof event.data!=="string" || event.data.length>24000) return;
        let packet; try { packet=JSON.parse(event.data); } catch { return; }
        if (packet?.kind==="board") {
          if(typeof vsLocalCRDT==="undefined" || !vsLocalCRDT.packet(packet))return;
          const merged=board.receive?.(packet);if(merged)sendState(merged,peer.id);return;
        }
        if(event.data.length>1500)return;
        if (!valid(packet) || seen.has(packet.id)) return;
        remember(packet.id); onReceive(packet.text);
        if (packet.ttl>0) forward({...packet,ttl:packet.ttl-1},peer.id);
      };
    }
    function make(id) {
      if (typeof RTCPeerConnection!=="function") throw new Error("WebRTC indisponibil în acest browser.");
      if (peers.has(id) || peers.size>=6) throw new Error("Număr maxim de conexiuni locale sau asociere existentă.");
      const pc=new RTCPeerConnection({iceServers:[]}), peer={id,pc,channel:null}; peers.set(id,peer);
      pc.ondatachannel=event=>channel(peer,event.channel);
      pc.onconnectionstatechange=()=>{ if (["failed","closed"].includes(pc.connectionState)) { pc.close(); peers.delete(id); } onChange(); };
      return peer;
    }
    async function gather(pc) {
      if (pc.iceGatheringState==="complete") return;
      await new Promise(resolve=>{ const done=()=>{clearTimeout(timer);pc.removeEventListener("icegatheringstatechange",change);resolve();};
        const change=()=>{if(pc.iceGatheringState==="complete")done();}; const timer=setTimeout(done,5000); pc.addEventListener("icegatheringstatechange",change); });
    }
    const code=(peer)=>JSON.stringify({id:peer.id,desc:{type:peer.pc.localDescription.type,sdp:peer.pc.localDescription.sdp}});
    function parse(value,type) { let data; try{data=JSON.parse(value);}catch{throw new Error("Cod de asociere invalid.");}
      if (!data || !/^[a-f0-9]{32}$/.test(data.id) || data.desc?.type!==type || typeof data.desc.sdp!=="string" || data.desc.sdp.length>120000) throw new Error("Cod de asociere invalid."); return data; }
    const drop=peer=>{peer.pc.close();peers.delete(peer.id);if(pending===peer.id)pending=null;onChange();};
    async function offer() {
      if (pending && peers.has(pending)) drop(peers.get(pending));
      const peer=make(newId()); pending=peer.id;
      try { channel(peer,peer.pc.createDataChannel("vibesync-local")); await peer.pc.setLocalDescription(await peer.pc.createOffer()); await gather(peer.pc); return code(peer); }
      catch(error){drop(peer);throw error;}
    }
    async function answer(value) {
      const data=parse(value,"offer"), peer=make(data.id);
      try { await peer.pc.setRemoteDescription(data.desc); await peer.pc.setLocalDescription(await peer.pc.createAnswer());await gather(peer.pc);return code(peer); }
      catch(error){drop(peer);throw error;}
    }
    async function finish(value) {
      const data=parse(value,"answer"), peer=peers.get(data.id);
      if (!peer || pending!==data.id) throw new Error("Nu există oferta corespunzătoare.");
      await peer.pc.setRemoteDescription(data.desc);pending=null;onChange();
    }
    function send(text) { const p={id:newId(),text:String(text).trim().slice(0,240),ttl:3};if(!valid(p)||!online().length)return false; remember(p.id);forward(p);return true; }
    const close=()=>{for(const p of peers.values())p.pc.close();peers.clear();pending=null;seen.clear();onChange();};
    return {offer,answer,finish,send,close,syncBoard:()=>sendState(board.current?.()),count:()=>online().length};
  }
  return {mesh,valid};
})();
if(typeof module!=="undefined")module.exports=vsPeerLocal;
