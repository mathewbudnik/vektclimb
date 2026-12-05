import { chromium } from '/Users/mathewbudnik/vektclimb/node_modules/playwright/index.mjs';
import fs from 'fs';const d=process.argv[2];
const b=await chromium.launch();
for(const th of ['light','dark']){const p=await b.newPage({viewport:{width:1290,height:1040}});const er=[];p.on('pageerror',e=>er.push(e.message));await p.goto('file://'+process.cwd()+'/mini.html#'+th);
await p.evaluate(()=>render(3.35));await p.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth));await p.screenshot({path:`mini-${th}.png`});fs.mkdirSync(`${d}/${th}`,{recursive:true});
await p.evaluate(()=>render(1.65));await p.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth));await p.screenshot({path:`levelup-${th}.png`});
for(let i=0;i<126;i++){await p.evaluate(t=>render(t),i/28);await p.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth));await p.screenshot({path:`${d}/${th}/${String(i).padStart(3,'0')}.png`})}console.log(th,er)}
await b.close()
