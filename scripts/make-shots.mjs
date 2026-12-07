// Real screenshots of a running page, following a recipe, so a site shows what its tool really does. Reusable for any
// site: type a value, press a button, wait for the result, capture a region at phone (or desktop) size.
//
//   node scripts/make-shots.mjs <site> --url http://127.0.0.1:PORT --out <folder> [--only <id>]
//
// Recipe: projects/<site>/design/shots.json
// {"shots":[{"id":"shot-home","page":"/","width":420,"frame":"phone","alt":"...",
//   "fill":{"selector":"input","value":"..."},"click":"Download","wait":"MB",
//   "from":"main h1","to":".icon-chips","hide":[".site-header",".crumbs",".hero-pic"],
//   "mask":".result img","open":"details","maxHeight":900,"place":{"page":"/guide/","use":"hero"}}]}
// "mask" replaces other people's pictures (a looked-up video's thumbnail) with neutral artwork in the site's colours.
// Writes <folder>/<id>.png and <folder>/pictures.json (add "page"/"use" to place), then import-pictures.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {requireSiteKey,readJson} from './lib.mjs';

const args=process.argv.slice(2);const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const key=requireSiteKey(args.find((a,i)=>!a.startsWith('--')&&!args[i-1]?.startsWith('--')),'node scripts/make-shots.mjs <site> --url <running site> --out <folder>');
const fail=m=>{console.error(`MAKE SHOTS FAILED: ${m}`);process.exit(1)};
const base=(opt('--url')||'').replace(/\/$/,'');const out=opt('--out');if(!base||!out)fail('--url and --out are required');
const recipeFile=path.join('projects',key,'design','shots.json');if(!fs.existsSync(recipeFile))fail(`write ${recipeFile} first`);
const shots=readJson(recipeFile).shots.filter(s=>!opt('--only')||s.id===opt('--only'));
const profile=readJson(path.join('projects',key,'design','design-profile.json'));const accent=profile.color?.accent||'#2457F5',tint=profile.bands?.tint||'#EEF2F7',ink=profile.color?.heading||'#1F2430';
const art='data:image/svg+xml;base64,'+Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960" viewBox="0 0 540 960"><rect width="540" height="960" fill="${tint}"/><circle cx="390" cy="250" r="90" fill="${accent}" opacity=".35"/><path d="M0 760l170-260 120 150 90-100 160 210v200H0z" fill="${accent}"/><path d="M0 860l150-150 150 120 110-80 130 110v100H0z" fill="${ink}"/></svg>`).toString('base64');
const CHROME=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&fs.existsSync(p));
if(!CHROME)fail('no Chrome or Edge found (set CHROME_PATH)');
const sharp=createRequire(createRequire(path.resolve('package.json')).resolve('astro/package.json'))('sharp');
const profileDir=fs.mkdtempSync(path.join(os.tmpdir(),'shots-'));
const browser=spawn(CHROME,['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars',`--user-data-dir=${profileDir}`,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let port;for(let i=0;i<150&&!port;i++){const f=path.join(profileDir,'DevToolsActivePort');if(fs.existsSync(f))port=fs.readFileSync(f,'utf8').split(/\r?\n/)[0];if(!port)await sleep(100)}
if(!port)fail('the browser did not start');
const target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==='page');
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let id=1;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const i=id++;pending.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}))});
const run=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
await send('Page.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
fs.mkdirSync(out,{recursive:true});const pictures=[];let failed=0;
const J=JSON.stringify;
for(const s of shots){
  const width=s.width||(s.frame==='phone'?420:1200);
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:2,mobile:s.frame==='phone'});
  await send('Page.navigate',{url:base+s.page});await sleep(2500);
  if(s.fill){
    const ok=await run(`(async()=>{for(let n=0;n<40&&!document.querySelector(${J(s.fill.selector)});n++)await new Promise(r=>setTimeout(r,300));const i=document.querySelector(${J(s.fill.selector)});if(!i)return false;i.value=${J(s.fill.value)};i.dispatchEvent(new Event('input',{bubbles:true}));
      ${s.click?`const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${J(s.click)});if(!b)return false;b.click();`:''}return true})()`);
    if(!ok){console.log(`FAILED ${s.id}: field or button not found`);failed++;continue}
  }
  if(s.wait){
    const seen=await run(`(async()=>{for(let n=0;n<120;n++){await new Promise(r=>setTimeout(r,500));if(document.body.innerText.includes(${J(s.wait)}))return true}return false})()`);
    if(!seen){console.log(`FAILED ${s.id}: "${s.wait}" never appeared`);failed++;continue}
  }
  await sleep(s.settle??4000);
  if(s.open)await run(`(async()=>{document.querySelectorAll(${J(s.open)}).forEach(d=>d.open=true);await new Promise(r=>setTimeout(r,1500))})()`);
  const box=await run(`(async()=>{
    for(const sel of ${J(s.hide||['.site-header'])})for(const e of document.querySelectorAll(sel))e.style.display='none';
    document.querySelectorAll('.to-top').forEach(e=>e.remove());
    ${s.mask?`for(const img of document.querySelectorAll(${J(s.mask)})){img.removeAttribute('srcset');img.src=${J(art)};await img.decode().catch(()=>{})}`:''}
    document.activeElement&&document.activeElement.blur();scrollTo(0,0);await new Promise(r=>setTimeout(r,500));
    const a=document.querySelector(${J(s.from||'main')}),b=document.querySelector(${J(s.to||s.from||'main')});if(!a||!b)return null;
    const bg=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/rgba\\(.*, 0\\)|transparent/.test(c))return c}return'#fff'};
    return{top:a.getBoundingClientRect().top+scrollY-20,bottom:b.getBoundingClientRect().bottom+scrollY+20,bg:bg(a.parentElement||a),text:document.body.innerText.length}})()`);
  if(!box){console.log(`FAILED ${s.id}: region not found`);failed++;continue}
  const height=Math.round(Math.min(box.bottom-box.top,s.maxHeight||2400));
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:Math.max(0,box.top),width,height,scale:1}});
  let png=Buffer.from(shot.data,'base64');
  if(s.frame==='phone'){
    // a plain phone body around the real screen
    const meta=await sharp(png).metadata();const W=meta.width,H=meta.height,B=22,top=56;
    const screen=await sharp(png).composite([{input:Buffer.from(`<svg width="${W}" height="${H}"><rect width="${W}" height="${H}" rx="56" fill="#fff"/></svg>`),blend:'dest-in'}]).png().toBuffer();
    const rgb=box.bg;
    const body=Buffer.from(`<svg width="${W+B*2}" height="${H+top+B*2}"><rect width="100%" height="100%" rx="78" fill="#0F172A"/><rect x="${B}" y="${B}" width="${W}" height="${H+top}" rx="56" fill="${rgb}"/><rect x="${(W+B*2)/2-90}" y="${B+12}" width="180" height="34" rx="17" fill="#0F172A"/></svg>`);
    png=await sharp(body).composite([{input:screen,left:B,top:B+top}]).png().toBuffer();
  }
  fs.writeFileSync(path.join(out,`${s.id}.png`),png);
  const {width:w}=await sharp(png).metadata();
  const widths=(s.widths||(s.frame==='phone'?[320,600]:[560,1120])).filter(x=>x<=w);
  pictures.push({file:`${s.id}.png`,id:s.id,slot:s.slot||(s.frame==='phone'?'phone':'landscape'),kind:'screenshot',widths,alt:s.alt,...(s.place?{page:s.page,...s.place}:{})});
  console.log(`CAPTURED ${s.id} (${w}px wide) from ${s.page}`);
}
try{await send('Browser.close')}catch{}ws.close();browser.kill();await sleep(300);try{fs.rmSync(profileDir,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{/* Windows keeps a lock for a moment */}
fs.writeFileSync(path.join(out,'pictures.json'),JSON.stringify({pictures},null,2)+'\n');
console.log(`${pictures.length} shot(s) → ${out}; then: node scripts/import-pictures.mjs ${key} --from ${out}`);
process.exit(failed?1:0);
