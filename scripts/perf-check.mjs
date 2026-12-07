// Speed and weight of every built page as a mid-range phone would feel it: slowed CPU and network, gzip like a real
// host. Reports largest paint (LCP), layout shift (CLS), blocking time, bytes, requests and how long the page scrolls.
//
//   node scripts/perf-check.mjs <site> [--route /x/] [--desktop]
//
// Lab values from this machine, not field data. Limits: LCP 2500 ms, CLS 0.1, blocking 200 ms, 500 kB, 20 screens.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import {spawn} from 'node:child_process';
import {requireSiteKey,walk} from './lib.mjs';

const args=process.argv.slice(2);const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const key=requireSiteKey(args.find((a,i)=>!a.startsWith('--')&&args[i-1]!=='--route'),'node scripts/perf-check.mjs <site>');
const dist=path.resolve('dist',key);if(!fs.existsSync(dist)){console.error(`PERF CHECK: build ${key} first`);process.exit(2)}
const desktop=args.includes('--desktop');const view=desktop?{width:1350,height:940,scale:1}:{width:390,height:844,scale:3};
const LIMIT={lcp:2500,cls:0.1,tbt:200,kb:500,screens:20};
const CHROME=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&fs.existsSync(p));
if(!CHROME){console.error('PERF CHECK: no Chrome or Edge found (set CHROME_PATH)');process.exit(3)}
const TYPE={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2',json:'application/json',txt:'text/plain',xml:'application/xml',webmanifest:'application/manifest+json'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(dist,p);
  if(!f.startsWith(dist)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  const ext=f.split('.').pop();let body=fs.readFileSync(f);const head={'content-type':TYPE[ext]||'application/octet-stream'};
  if(/^(html|css|js|svg|json|txt|xml|webmanifest)$/.test(ext)){body=zlib.gzipSync(body);head['content-encoding']='gzip'}
  r.writeHead(200,head);r.end(body)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'perf-'));
const browser=spawn(CHROME,['--headless=new','--disable-gpu','--no-first-run',`--user-data-dir=${profile}`,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let port;for(let i=0;i<150&&!port;i++){const f=path.join(profile,'DevToolsActivePort');if(fs.existsSync(f))port=fs.readFileSync(f,'utf8').split(/\r?\n/)[0];if(!port)await sleep(100)}
const target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==='page');
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let id=1;const pending=new Map();let bytes=0,requests=0,loadedAt=null;const types={};const kind=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.method==='Network.responseReceived')kind.set(m.params.requestId,m.params.type);
  if(m.method==='Network.loadingFinished'){bytes+=m.params.encodedDataLength;requests++;const t=kind.get(m.params.requestId)||'Other';types[t]=(types[t]||0)+m.params.encodedDataLength}
  if(m.method==='Page.loadEventFired')loadedAt=Date.now();
  const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const i=id++;pending.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}))});
await send('Page.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
await send('Emulation.setDeviceMetricsOverride',{width:view.width,height:view.height,deviceScaleFactor:view.scale,mobile:!desktop});
if(!desktop){await send('Emulation.setCPUThrottlingRate',{rate:4});
  await send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1.6*1024*1024/8,uploadThroughput:750*1024/8})}
await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.__p={lcp:0,cls:0,tbt:0,el:''};
  new PerformanceObserver(l=>{for(const e of l.getEntries()){__p.lcp=e.startTime;__p.el=e.element?(e.element.tagName.toLowerCase()+(e.element.currentSrc?' '+e.element.currentSrc.split('/').pop():'')):''}}).observe({type:'largest-contentful-paint',buffered:true});
  new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)__p.cls+=e.value}).observe({type:'layout-shift',buffered:true});
  new PerformanceObserver(l=>{for(const e of l.getEntries())__p.tbt+=Math.max(0,e.duration-50)}).observe({type:'longtask',buffered:true});`});
const routes=opt('--route')?[opt('--route')]:walk(dist).filter(f=>f.endsWith('index.html')).map(f=>'/'+path.relative(dist,f).replaceAll('\\','/').replace(/index\.html$/,'')).sort();
const rows=[];
for(const route of routes){
  bytes=0;requests=0;loadedAt=null;for(const k of Object.keys(types))delete types[k];
  const start=Date.now();await send('Page.navigate',{url:base+route});
  for(let i=0;i<300&&!loadedAt;i++)await sleep(100);await sleep(1500);
  const first=bytes;
  const v=(await send('Runtime.evaluate',{returnByValue:true,expression:`({lcp:Math.round(__p.lcp),cls:+__p.cls.toFixed(3),tbt:Math.round(__p.tbt),el:__p.el,screens:+(document.documentElement.scrollHeight/innerHeight).toFixed(1),
    big:[...document.images].filter(i=>i.complete&&i.naturalWidth>i.clientWidth*devicePixelRatio*1.6&&i.clientWidth>40&&!/\\.svg/.test(i.currentSrc)).map(i=>i.currentSrc.split('/').pop()+' '+i.naturalWidth+'px for '+i.clientWidth),
    tall:[...document.images].filter(i=>i.clientHeight>innerHeight*.75).map(i=>i.currentSrc.split('/').pop()+' '+i.clientHeight+'px tall')})`})).result.value;
  rows.push({route,...v,load:loadedAt?loadedAt-start:null,kb:Math.round(first/1024),requests,imageKb:Math.round((types.Image||0)/1024)});
}
try{await send('Browser.close')}catch{}ws.close();browser.kill();server.close();await sleep(300);try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{/* Windows keeps a lock for a moment */}
const out=path.resolve('dist','.check',key);fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,`perf-${desktop?'desktop':'mobile'}.json`),JSON.stringify(rows,null,1));
console.log(`PERF CHECK ${key} (${desktop?'desktop':'phone, 4x slower CPU, slow 4G'}; lab values)`);
console.log('route'.padEnd(42)+'LCP ms  CLS    block  load ms  kB(img)  req  screens');
let bad=0;
for(const r of rows){
  const over=[r.lcp>LIMIT.lcp&&'LCP',r.cls>LIMIT.cls&&'CLS',r.tbt>LIMIT.tbt&&'blocking',r.kb>LIMIT.kb&&'weight',!desktop&&r.screens>LIMIT.screens&&'long'].filter(Boolean);
  if(over.length)bad++;
  console.log(r.route.slice(0,40).padEnd(42)+String(r.lcp).padEnd(8)+String(r.cls).padEnd(7)+String(r.tbt).padEnd(7)+String(r.load).padEnd(9)+`${r.kb}(${r.imageKb})`.padEnd(9)+String(r.requests).padEnd(5)+r.screens+(over.length?'  OVER: '+over.join(','):''));
}
for(const r of rows)for(const x of [...r.big,...r.tall])console.log(`WARN ${r.route}: ${x}`);
const max=k=>Math.max(...rows.map(r=>r[k]));
console.log(`worst: LCP ${max('lcp')} ms, CLS ${max('cls')}, blocking ${max('tbt')} ms, ${max('kb')} kB, ${max('screens')} screens; ${bad} of ${rows.length} page(s) over a limit`);
process.exit(0);
