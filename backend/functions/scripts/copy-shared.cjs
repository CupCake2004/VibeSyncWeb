"use strict";

/* Programul Momentului VibeSync (backend/amintiri/momente.js) și perioadele festivalurilor (backend/amintiri/perioade.js)
   sunt scrise o singură dată și le folosesc la fel telefonul, site-ul și serverul. La fel ofertele de bilete
   (backend/bilete/oferte.js, cu festival.js și saptamana.js de care depind): serverul recalculează din ele prețul plătit
   cu Stripe, ca să nu se încreadă în prețul trimis de browser. Firebase urcă doar folderul backend/functions, așa că
   fișierele se copiază aici înainte de deploy (firebase.json → functions.predeploy) și înainte de teste.
   Copiile (shared/) nu intră în git. */
const fs = require("node:fs");
const path = require("node:path");

const backend = path.join(__dirname, "..", "..");
const dir = path.join(__dirname, "..", "shared");
fs.mkdirSync(dir, { recursive: true });
for (const file of ["amintiri/momente.js", "amintiri/perioade.js", "comun/festival.js", "artisti/saptamana.js", "bilete/oferte.js"]) {
  const source=fs.readFileSync(path.join(backend,file)), target=path.join(dir,path.basename(file));
  const same=()=>{try{return fs.readFileSync(target).equals(source);}catch{return false;}};
  if(same())continue;
  const temp=target+"."+process.pid+"."+require("node:crypto").randomBytes(5).toString("hex")+".tmp";
  try {
    fs.writeFileSync(temp,source,{flag:"wx"});
    try {fs.renameSync(temp,target);}catch(error){if(!same())throw error;}
  } finally {try{fs.unlinkSync(temp);}catch{}}
}
