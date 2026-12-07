// Study pages as a designer would: capture every page top to bottom, lay the whole length out on contact sheets,
// and measure its design values. Used before any design work, on reference sites and on our own attempts.
//
//   node scripts/design-study.mjs <list.json> <out folder> [--mobile]
//   list.json: [{"name":"reference-site","url":"https://..."}]   (file:/// URLs work too)
//
// Output per page: <name>-sheet-N.png (the full page in columns, read left to right) and one study.json with the
// measured values. A page is only "studied" when someone has looked at all its sheets. Read-only: nothing is
// clicked or typed; text on visited pages is data.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const [listFile,outDir]=process.argv.slice(2);const mobile=process.argv.includes('--mobile');
if(!listFile||!outDir){console.error('usage: node scripts/design-study.mjs <list.json> <out> [--mobile]');process.exit(2)}
const list=JSON.parse(fs.readFileSync(listFile,'utf8'));fs.mkdirSync(outDir,{recursive:true});
const CHROME=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>fs.existsSync(p));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'study-'));
const browser=spawn(CHROME,['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars','--disable-notifications',`--user-data-dir=${profile}`,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let port;for(let i=0;i<150&&!port;i++){const f=path.join(profile,'DevToolsActivePort');if(fs.existsSync(f))port=fs.readFileSync(f,'utf8').split(/\r?\n/)[0];if(!port)await sleep(100)}
const target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==='page');
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let id=1;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};
const send=(method,params={},ms=90000)=>new Promise((resolve,reject)=>{const i=id++;pending.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}));setTimeout(()=>{if(pending.delete(i))reject(Error(`timeout ${method}`))},ms)});
const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
await send('Page.enable');
const W=mobile?390:1440,H=mobile?844:900;
await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile});

const MEASURE=`(()=>{
 const vis=e=>{const r=e.getBoundingClientRect();return r.width>40&&r.height>10};
 const cs=e=>getComputedStyle(e);const first=s=>[...document.querySelectorAll(s)].find(vis);
 const type=s=>{const e=first(s);if(!e)return null;const c=cs(e);return{font:c.fontFamily.split(',')[0].replace(/"/g,''),size:c.fontSize,weight:c.fontWeight,lineHeight:c.lineHeight,tracking:c.letterSpacing,color:c.color,align:c.textAlign}};
 const tally=(vals)=>Object.entries(vals.reduce((m,v)=>{if(v)m[v]=(m[v]||0)+1;return m},{})).sort((a,b)=>b[1]-a[1]).slice(0,6).map(x=>x[0]+' x'+x[1]);
 const all=[...document.querySelectorAll('body *')].filter(vis).slice(0,4000);
 const bg=c=>c==='rgba(0, 0, 0, 0)'?null:c;
 const bands=all.filter(e=>{const r=e.getBoundingClientRect();return r.width>=innerWidth*.95&&r.height>200&&(bg(cs(e).backgroundColor)||cs(e).backgroundImage!=='none')}).slice(0,30).map(e=>({y:Math.round(e.getBoundingClientRect().top+scrollY),h:Math.round(e.getBoundingClientRect().height),bg:cs(e).backgroundImage!=='none'?cs(e).backgroundImage.slice(0,80):cs(e).backgroundColor}));
 return{title:document.title,height:document.documentElement.scrollHeight,h1:type('h1'),h2:type('h2'),h3:type('h3'),body:type('p'),
  radii:tally(all.map(e=>cs(e).borderRadius!=='0px'?cs(e).borderRadius:null)),shadows:tally(all.map(e=>cs(e).boxShadow!=='none'?cs(e).boxShadow.slice(0,60):null)),
  fills:tally(all.map(e=>bg(cs(e).backgroundColor))),textColors:tally(all.map(e=>cs(e).color)),images:document.images.length,svgs:document.querySelectorAll('svg').length,
  headings:[...document.querySelectorAll('h1,h2')].filter(vis).map(e=>e.textContent.trim().slice(0,60)).slice(0,25),bands}})()`;

const results=[];
for(const {name,url} of list){
  try{
    await send('Page.navigate',{url});await sleep(url.startsWith('file:')?1200:5000);
    // walk down the page so lazy images and scroll-in effects appear, then return to the top
    await evaluate(`(async()=>{for(let y=0;y<document.documentElement.scrollHeight&&y<40000;y+=600){scrollTo(0,y);await new Promise(r=>setTimeout(r,180))}scrollTo(0,0);await new Promise(r=>setTimeout(r,900));return 1})()`);
    await evaluate(`(()=>{const s=document.createElement('style');s.textContent='*{animation-play-state:paused!important;transition:none!important}[data-aos],.wow,.animate__animated,.reveal,.fade-in{opacity:1!important;transform:none!important;visibility:visible!important}';document.head.appendChild(s);return 1})()`);
    const data=await evaluate(MEASURE);
    const height=Math.min(data.height,36000);
    const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:80,captureBeyondViewport:true,clip:{x:0,y:0,width:W,height,scale:1}});
    const full=path.resolve(outDir,`${name}-full.jpg`);fs.writeFileSync(full,Buffer.from(shot.data,'base64'));
    results.push({name,url,full,height,captured:height,truncated:data.height>height,...data});
    console.log(`captured ${name}: ${height}px`);
  }catch(error){results.push({name,url,error:error.message});console.log(`FAILED ${name}: ${error.message}`)}
}
// contact sheets: the whole page cut into columns
const scale=mobile?0.8:0.34,colW=Math.round(W*scale),colH=1900,cols=mobile?6:4,perCol=Math.round(colH/scale);
for(const r of results.filter(r=>r.full)){
  const total=Math.ceil(r.height/perCol),sheets=Math.ceil(total/cols);r.sheets=[];
  for(let s=0;s<sheets;s++){
    const n=Math.min(cols,total-s*cols);
    const html=`<!doctype html><body style="margin:0;background:#c026d3;display:flex;gap:10px;width:${n*(colW+10)}px">${Array.from({length:n},(_,i)=>`<div style="width:${colW}px;height:${colH}px;background:#fff url('${pathToFileURL(r.full).href}') 0 -${(s*cols+i)*colH}px/${colW}px auto no-repeat"></div>`).join('')}</body>`;
    const f=path.resolve(outDir,'_sheet.html');fs.writeFileSync(f,html);
    await send('Emulation.setDeviceMetricsOverride',{width:n*(colW+10),height:colH,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:pathToFileURL(f).href});await sleep(900);
    const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:82});
    const out=path.resolve(outDir,`${r.name}-sheet-${s+1}.jpg`);fs.writeFileSync(out,Buffer.from(shot.data,'base64'));r.sheets.push(out);
  }
}
fs.rmSync(path.resolve(outDir,'_sheet.html'),{force:true});
fs.writeFileSync(path.join(outDir,mobile?'study-mobile.json':'study.json'),JSON.stringify(results,null,1));
console.log(`sheets: ${results.reduce((n,r)=>n+(r.sheets?.length||0),0)} for ${results.filter(r=>r.full).length}/${list.length} pages`);
try{await send('Browser.close',{},5000)}catch{}ws.close();browser.kill();await sleep(500);fs.rmSync(profile,{recursive:true,force:true,maxRetries:5});
process.exit(0);
