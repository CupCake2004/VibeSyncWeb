"use strict";

/* Lista explicită funcționează pe Windows și pe Linux indiferent de expandarea wildcard-urilor. */
const fs=require("node:fs"), path=require("node:path"), {spawnSync}=require("node:child_process");
require("./copy-shared.cjs");
const dir=path.resolve(__dirname,"../../teste");
const tests=fs.readdirSync(dir).filter(name=>name.endsWith(".test.cjs")).sort().map(name=>path.join(dir,name));
if(!tests.length)throw new Error("Nu există teste.");
const run=spawnSync(process.execPath,["--test",...tests],{stdio:"inherit"});
if(run.error)throw run.error;
process.exitCode=run.status??1;
