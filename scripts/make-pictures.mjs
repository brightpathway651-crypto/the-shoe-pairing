// Screenshots of a built site's tools, ready for import-pictures: one picture of each tool's result.
//
//   node scripts/make-pictures.mjs <site> --out <folder> [--selector .wtb-result]
//
// A tool may name what to capture in tool.json "shot" (a CSS selector); otherwise the kit result block, else the tool.
// Writes <folder>/shot-<tool>.png and <folder>/pictures.json. Review the alt texts and add "page" to place a picture:
//   { "id":"shot-calc", ..., "page":"/some-page/" }   then: node scripts/import-pictures.mjs <site> --from <folder>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {requireSiteKey,walk} from './lib.mjs';
import {toolSpec,moduleTools} from '../src/lib/tools.mjs';

const args=process.argv.slice(2);const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const key=requireSiteKey(args.find((a,i)=>!a.startsWith('--')&&!args[i-1]?.startsWith('--')),'node scripts/make-pictures.mjs <site> --out <folder>');
const fail=m=>{console.error(`MAKE PICTURES FAILED: ${m}`);process.exit(1)};
const out=opt('--out');if(!out)fail('--out <folder> is required');
const dist=path.resolve('dist',key);if(!fs.existsSync(dist))fail(`build ${key} first`);
const CHROME=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&fs.existsSync(p));
if(!CHROME)fail('no Chrome or Edge found (set CHROME_PATH)');
const sharp=createRequire(createRequire(path.resolve('package.json')).resolve('astro/package.json'))('sharp');

// the first built page of every module tool
const tools=new Map();
for(const f of walk(dist).filter(f=>f.endsWith('index.html')).sort((a,b)=>a.length-b.length)){
  const m=fs.readFileSync(f,'utf8').match(/data-tool="([^"]+)"/);
  if(m&&!tools.has(m[1]))tools.set(m[1],'/'+path.relative(dist,f).replaceAll('\\','/').replace(/index\.html$/,''));
}
if(!tools.size)fail('no page of this site has a tool');
const known=new Set(moduleTools(key));
const TYPE={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2',json:'application/json'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(dist,p);
  if(!f.startsWith(dist)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':TYPE[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'pics-'));
const browser=spawn(CHROME,['--headless=new','--disable-gpu','--no-first-run','--hide-scrollbars',`--user-data-dir=${profile}`,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let port;for(let i=0;i<150&&!port;i++){const f=path.join(profile,'DevToolsActivePort');if(fs.existsSync(f))port=fs.readFileSync(f,'utf8').split(/\r?\n/)[0];if(!port)await sleep(100)}
if(!port)fail('the browser did not start');
const target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==='page');
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let id=1;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const i=id++;pending.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}))});
await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:2,mobile:false});
fs.mkdirSync(out,{recursive:true});const pictures=[];
for(const [name,url] of tools){
  const selector=opt('--selector')||(known.has(name)&&toolSpec(key,name).shot)||'.wtb-result';
  await send('Page.navigate',{url:base+url});await sleep(2200);
  const box=(await send('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const h=document.querySelector('.site-header');if(h)h.style.display='none';
    const e=document.querySelector(${JSON.stringify(selector)})||document.querySelector('[data-centerpiece=tool]');if(!e)return null;
    const c=e.closest('[data-pane]')||e;c.scrollIntoView();const r=c.getBoundingClientRect();return{x:r.left+scrollX,y:r.top+scrollY,w:r.width,h:Math.min(r.height,r.width*.82),radius:parseFloat(getComputedStyle(c).borderTopLeftRadius)||0,title:document.querySelector('h1')?.textContent.trim()||''}})()`})).result.value;
  if(!box){console.log(`SKIPPED ${name}: nothing to capture on ${url}`);continue}
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:box.x,y:box.y,width:box.w,height:box.h,scale:1}});
  let png=Buffer.from(shot.data,'base64');const {width,height}=await sharp(png).metadata();
  if(box.radius)png=await sharp(png).ensureAlpha().composite([{input:Buffer.from(`<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${box.radius*2}" fill="#fff"/></svg>`),blend:'dest-in'}]).png().toBuffer();
  fs.writeFileSync(path.join(out,`shot-${name}.png`),png);
  const alt=`Screenshot of the result shown by the tool on the page "${box.title}"`.slice(0,160);
  pictures.push({file:`shot-${name}.png`,id:`shot-${name}`,slot:'landscape',kind:'screenshot',widths:[...new Set([560,Math.min(1100,width)])].filter(w=>w<=width),alt});
  console.log(`CAPTURED ${name} from ${url}`);
}
try{await send('Browser.close')}catch{}ws.close();browser.kill();server.close();await sleep(300);try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{/* Windows keeps a lock for a moment */}
fs.writeFileSync(path.join(out,'pictures.json'),JSON.stringify({pictures},null,2)+'\n');
console.log(`${pictures.length} picture(s) → ${out}; check the alt texts, add "page" where each belongs, then import-pictures.mjs ${key} --from ${out}`);
process.exit(0);
