// Captures desktop + mobile screenshots of the built site with a local headless
// Chromium (Chrome or Edge) driven over the DevTools protocol (true device
// emulation, no extra npm dependency) and writes screenshots/capture.json that
// binds each PNG to the exact built HTML it shows, plus measured layout facts.
//   node scripts/capture-screenshots.mjs <site> [--route /path/] [--locale es] [--file]
// Set CHROME_PATH to choose a browser binary. Nothing is uploaded or deployed.
// --file loads pages straight from dist/<site> over file:// instead of the
// 127.0.0.1 static server: Chrome 158 blocks navigation from about:blank to the
// local server (ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS) on this VM and no
// flag disables it; file:// navigation works. Root-relative asset URLs
// (/_astro/*.css, /images/*, /fonts/*, /tools/*) resolve to file:///… under
// file://, so the Fetch domain intercepts them and serves the matching file
// from dist/<site> with the correct MIME type — transport-layer only, the page
// HTML is never modified. Viewports, device emulation, measured facts,
// axe/keyboard checks and the capture.json binding are identical in both modes,
// and capture.json records the transport ("file+intercept") so a render is
// never misdescribed. (Engine change Dec 10, 2026 — Jaffar chose the file://
// route; fixture-tested on the fixtures site before use on any real site.
// Interception added Dec 11, 2026 after fixture PNGs rendered unstyled.)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readJson,writeJson,sha256File,siteAssetRoutes,requireSiteKey} from './lib.mjs';
import {loadSite,routeFor,artifactId} from '../src/lib/site-config.mjs';
import {VIEWPORTS,CAPTURE_TOOL,pngSize,distFileFor} from './screenshots.mjs';

const args=process.argv.slice(2);const key=args.find(a=>!a.startsWith('--')&&!args[args.indexOf(a)-1]?.startsWith('--'))||'';
requireSiteKey(key,'node scripts/capture-screenshots.mjs <site> [--route /x/]');
const opt=name=>{const i=args.indexOf(name);return i>=0?args[i+1]:undefined};
const site=loadSite(key);const tree=readJson(`projects/${key}/site-tree.json`);
const dist=path.resolve('dist',key);if(!fs.existsSync(dist)){console.error(`Build ${key} first (node scripts/run-astro.mjs build ${key} [--draft])`);process.exit(1)}
if(typeof WebSocket!=='function'){console.error('Node 22+ with global WebSocket is required');process.exit(1)}

const candidates=[process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  path.join(process.env.LOCALAPPDATA||'','Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/microsoft-edge'].filter(Boolean);
const browserPath=candidates.find(p=>fs.existsSync(p));
if(!browserPath){console.error('No Chrome/Chromium/Edge found. Set CHROME_PATH.');process.exit(1)}

// --- static server for dist/<site> (http mode only) ---------------------------
// --file skips the server entirely: pages load over file:// from dist/<site>.
const useFile=args.includes('--file');
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.woff2':'font/woff2','.xml':'application/xml','.txt':'text/plain','.ico':'image/x-icon'};
let server=null;let base=null;
if(!useFile){
  server=http.createServer((req,res)=>{
    let p;try{p=decodeURIComponent(new URL(req.url,'http://x').pathname)}catch{res.writeHead(400);return res.end()}
    let file=path.join(dist,p);if(!file.startsWith(dist)){res.writeHead(403);return res.end()}
    if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
    if(!fs.existsSync(file)){res.writeHead(404,{'content-type':types['.html']});return res.end(fs.existsSync(path.join(dist,'404.html'))?fs.readFileSync(path.join(dist,'404.html')):'')}
    res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}`;
}
// In file mode a site-root-relative href ("/guides/x/") must resolve against
// dist/<site>, not the filesystem root (new URL() on a file:// base would do
// the latter). Relative hrefs resolve against the page file itself.
function resolveLocal(href,pageUrl){
  if(/^https?:\/\//i.test(href))return null; // external — not a local file
  if(href.startsWith('/'))return path.join(dist,decodeURI(href));
  return fileURLToPath(new URL(href,pageUrl));
}

// --- minimal DevTools protocol client -----------------------------------------
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'caf-shot-'));
const browser=spawn(browserPath,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--hide-scrollbars',`--user-data-dir=${profile}`,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function devtoolsPort(){for(let i=0;i<150;i++){const f=path.join(profile,'DevToolsActivePort');if(fs.existsSync(f)){const port=fs.readFileSync(f,'utf8').split(/\r?\n/)[0];if(port)return port}await sleep(100)}throw Error('browser did not open a DevTools port')}
const port=await devtoolsPort();
const version=(await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).Browser;
const target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==='page');
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let nextId=1;const pending=new Map();const waiters=[];const methodHandlers=new Map();
const onMethod=(method,fn)=>{if(!methodHandlers.has(method))methodHandlers.set(method,[]);methodHandlers.get(method).push(fn)};
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}else if(m.method){for(const w of waiters.filter(w=>w.method===m.method)){waiters.splice(waiters.indexOf(w),1);w.resolve(m.params)}const hs=methodHandlers.get(m.method);if(hs)for(const h of hs){try{h(m.params)}catch(err){console.error(err)}}}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=nextId++;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
const once=(method,ms=30000)=>new Promise((resolve,reject)=>{const w={method,resolve};waiters.push(w);setTimeout(()=>{if(waiters.includes(w)){waiters.splice(waiters.indexOf(w),1);reject(Error(`timeout waiting for ${method}`))}},ms)});
await send('Page.enable');

// --- file-mode request interception (file:// only) ---------------------------
// A file:// page resolves root-relative asset URLs (/_astro/*.css, /images/*,
// /fonts/*, /tools/*) to file:///… — outside dist/<site> — so the browser
// would 404 them and render unstyled. The Fetch domain pauses every request;
// root-relative ones are served from the matching file under dist/<site> with
// the correct MIME type, everything else (page files under dist, external
// https://, data:) continues untouched. A paused request is always answered
// (continue / fulfill / fail), so enabling Fetch can never hang a navigation.
// The page HTML is never modified — interception is transport-layer only.
if(useFile){
  onMethod('Fetch.requestPaused',async({requestId,request})=>{
    try{
      if(!request.url.startsWith('file://')){await send('Fetch.continueRequest',{requestId});return}
      const fsPath=decodeURIComponent(new URL(request.url).pathname);
      if(fsPath===dist||fsPath.startsWith(dist+path.sep)){await send('Fetch.continueRequest',{requestId});return}
      const candidate=path.join(dist,fsPath.replace(/^\/+/,''));
      if(!candidate.startsWith(dist+path.sep)){await send('Fetch.failRequest',{requestId,errorReason:'Failed'});return}
      if(fs.existsSync(candidate)&&fs.statSync(candidate).isFile()){
        await send('Fetch.fulfillRequest',{requestId,responseCode:200,
          responseHeaders:[{name:'Content-Type',value:types[path.extname(candidate)]||'application/octet-stream'}],
          body:fs.readFileSync(candidate).toString('base64')});
      }else{
        await send('Fetch.fulfillRequest',{requestId,responseCode:404,
          responseHeaders:[{name:'Content-Type',value:'text/plain; charset=utf-8'}],
          body:Buffer.from('Not found: '+fsPath).toString('base64')});
      }
    }catch{try{await send('Fetch.failRequest',{requestId,errorReason:'Failed'})}catch{}}
  });
  await send('Fetch.enable');
}

async function capture(url,file,vp,mobile){
  await send('Emulation.setDeviceMetricsOverride',{width:vp.width,height:vp.height,deviceScaleFactor:1,mobile});
  await send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
  const loaded=once('Page.loadEventFired');await send('Page.navigate',{url});await loaded;
  await send('Runtime.evaluate',{expression:'document.fonts?document.fonts.ready.then(()=>true):true',awaitPromise:true});await sleep(150);
  const facts=(await send('Runtime.evaluate',{returnByValue:true,expression:`({scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,lang:document.documentElement.lang,dir:document.documentElement.dir,h1:document.querySelectorAll('h1').length,title:document.title})`})).result.value;
  // A6/B4 design gates measured in the real render: layout shift and largest paint (lab values, this machine), tap
  // targets on touch screens, and grid containers whose empty area shows through (an unfilled cell).
  await sleep(800);
  const gates=(await send('Runtime.evaluate',{returnByValue:true,awaitPromise:true,expression:DESIGN_GATES})).result.value;
  const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
  fs.writeFileSync(file,Buffer.from(shot.data,'base64'));
  return{...facts,horizontalOverflowPx:Math.max(0,facts.scrollWidth-facts.clientWidth),cls:gates.cls,lcp:gates.lcp,tapTargets:mobile?gates.tapTargets:[],emptyGrid:gates.emptyGrid};
}

const DESIGN_GATES=`new Promise(resolve=>{
  const out={cls:0,lcp:null,tapTargets:[],emptyGrid:[]};
  try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)out.cls+=e.value}).observe({type:'layout-shift',buffered:true})}catch(e){}
  try{new PerformanceObserver(l=>{const e=l.getEntries().pop();if(e)out.lcp={ms:Math.round(e.startTime),element:(e.element&&(e.element.tagName.toLowerCase()+(e.element.className?'.'+String(e.element.className).split(' ')[0]:'')))||null}}).observe({type:'largest-contentful-paint',buffered:true})}catch(e){}
  const visible=el=>{const r=el.getBoundingClientRect();const s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
  // WCAG 2.5.8: 24x24 CSS px minimum, except links inside a sentence (inline text links).
  for(const el of document.querySelectorAll('a[href],button,summary,input,select,[role=button]')){
    if(!visible(el))continue;const r=el.getBoundingClientRect();
    const inline=el.tagName==='A'&&getComputedStyle(el).display==='inline'&&el.closest('p,li,td,dd,figcaption');
    if(!inline&&(r.width<24||r.height<24))out.tapTargets.push((el.textContent||el.getAttribute('aria-label')||el.tagName).trim().slice(0,30)+' '+Math.round(r.width)+'x'+Math.round(r.height));
  }
  const bg=el=>getComputedStyle(el).backgroundColor;const clear=c=>!c||c==='transparent'||/rgba\\([^)]*,\\s*0\\)$/.test(c);
  for(const g of document.querySelectorAll('*')){
    const s=getComputedStyle(g);if(!/grid/.test(s.display)||g.children.length<2||!visible(g))continue;
    const kids=[...g.children].filter(visible);if(!kids.length)continue;
    const gb=bg(g);if(clear(gb)||kids.every(k=>bg(k)===gb))continue;
    const R=g.getBoundingClientRect();const area=R.width*R.height;const used=kids.reduce((n,k)=>{const r=k.getBoundingClientRect();return n+r.width*r.height},0);
    if(area>0&&used/area<0.9)out.emptyGrid.push((g.className||g.tagName).toString().slice(0,40)+' '+Math.round(100-100*used/area)+'% uncovered');
  }
  setTimeout(()=>{out.cls=Math.round(out.cls*1000)/1000;resolve(out)},300);
})`;
const AXE_SOURCE=fs.readFileSync(createRequire(path.resolve('package.json')).resolve('axe-core/axe.min.js'),'utf8');
const BLOCK_IMPACTS=site.a11y?.blockImpacts||['serious','critical'];
// --- in-browser checks (SYS-005): an automated floor, never a WCAG conformance claim ---------------
const AUDIT=`(()=>{
  const v=[];const vis=e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
  const name=e=>(e.getAttribute('aria-label')||[...(e.getAttribute('aria-labelledby')||'').split(' ')].map(id=>document.getElementById(id)?.textContent||'').join(' ')||e.textContent||[...e.querySelectorAll('img[alt]')].map(i=>i.alt).join(' ')||e.getAttribute('title')||'').trim();
  if(!document.documentElement.lang)v.push('html has no lang');
  if(document.querySelectorAll('main').length!==1)v.push('expected exactly one <main>');
  if(document.querySelectorAll('h1').length!==1)v.push('expected exactly one <h1>');
  let last=0;for(const h of document.querySelectorAll('h1,h2,h3,h4,h5,h6')){const n=+h.tagName[1];if(last&&n>last+1)v.push('heading level skips from h'+last+' to h'+n+': '+h.textContent.trim().slice(0,40));last=n}
  for(const i of document.querySelectorAll('img'))if(!i.hasAttribute('alt'))v.push('img without alt: '+i.src.slice(-40));
  for(const i of document.querySelectorAll('img'))if(i.complete&&i.getAttribute('src')&&!i.naturalWidth&&i.loading!=='lazy')v.push('broken image: '+i.src.slice(-60));
  for(const e of document.querySelectorAll('a[href],button,[role=button]'))if(!name(e))v.push(e.tagName.toLowerCase()+' without accessible name'+(e.getAttribute('href')?' → '+e.getAttribute('href'):''));
  for(const f of document.querySelectorAll('input:not([type=hidden]),select,textarea'))if(!(f.labels&&f.labels.length)&&!f.getAttribute('aria-label')&&!f.getAttribute('aria-labelledby'))v.push(f.tagName.toLowerCase()+' without label');
  // Computed colours come as rgb()/rgba() or, for color-mix(), as color(srgb r g b / a) with 0-1 components.
  const rgb=c=>{const m=c.match(/[\\d.]+/g);if(!m)return null;const n=m.map(Number);if(/^color\\(/.test(c)){const s=n.slice(0,3).map(x=>x*255);return n.length>3?[...s,n[3]]:s}return n};
  const lum=([r,g,b])=>{const f=x=>{x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
  let unverified=0;const seen=new Set();
  for(const e of document.querySelectorAll('p,li,a,h1,h2,h3,h4,h5,h6,td,th,label,dt,dd,figcaption,button,summary,strong,span')){
    if(!vis(e)||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;
    const s=getComputedStyle(e);const fg=rgb(s.color);let image=false;const layers=[];
    for(let a=e;a;a=a.parentElement){const st=getComputedStyle(a);const c=rgb(st.backgroundColor);if(c&&(c.length<4||c[3]>0)){layers.push(c);if(c.length<4||c[3]>=1)break}if(st.backgroundImage&&st.backgroundImage!=='none'){image=true;break}}
    if(image){unverified++;continue}
    // composite translucent layers top-down over the first opaque one (or white)
    let bg=[255,255,255];for(const c of layers.reverse()){const a=c.length<4?1:c[3];bg=[0,1,2].map(i=>c[i]*a+bg[i]*(1-a))}
    const L1=lum(fg),L2=lum(bg);const ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
    const size=parseFloat(s.fontSize);const large=size>=24||(size>=18.66&&+s.fontWeight>=700);
    if(ratio<(large?3:4.5)){const k=e.tagName+e.textContent.trim().slice(0,30);if(!seen.has(k)){seen.add(k);v.push('contrast '+ratio.toFixed(2)+':1 on '+e.tagName.toLowerCase()+' "'+e.textContent.trim().slice(0,30)+'"')}}
  }
  return{violations:v.slice(0,50),unverifiedContrast:unverified};
})()`;
const FOCUS_STATE=`(()=>{const e=document.activeElement;if(!e||e===document.body)return null;const s=getComputedStyle(e);const r=e.getBoundingClientRect();
  return{tag:e.tagName.toLowerCase(),cls:e.className||'',text:(e.textContent||'').trim().slice(0,40),href:e.getAttribute('href'),visible:r.width>0&&r.height>0,indicator:(s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0)||(s.boxShadow&&s.boxShadow!=='none')||s.textDecorationLine.includes('underline')}})()`;
async function browserChecks(url){
  await send('Emulation.setDeviceMetricsOverride',{width:VIEWPORTS.desktop.width,height:VIEWPORTS.desktop.height,deviceScaleFactor:1,mobile:false});
  const loaded=once('Page.loadEventFired');await send('Page.navigate',{url});await loaded;await sleep(150);
  const a11y=(await send('Runtime.evaluate',{expression:AUDIT,returnByValue:true})).result.value;
  // axe-core (WCAG 2.x A/AA rules). Impacts listed in site.a11y.blockImpacts block acceptance; "incomplete" items need manual review.
  await send('Runtime.evaluate',{expression:AXE_SOURCE});
  const axeResult=(await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},resultTypes:['violations','incomplete']}).then(r=>({version:axe.version,violations:r.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.length,targets:v.nodes.slice(0,3).map(n=>n.target.join(' '))})),incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))}))`})).result.value;
  const steps=[];const kbd=[];
  for(let i=0;i<40;i++){
    for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    const f=(await send('Runtime.evaluate',{expression:FOCUS_STATE,returnByValue:true})).result.value;if(!f)break;
    if(steps.length&&steps[0].text===f.text&&steps[0].href===f.href)break;steps.push(f);
    if(!f.visible)kbd.push(`focused ${f.tag} "${f.text}" is not visible`);else if(!f.indicator)kbd.push(`focused ${f.tag} "${f.text}" has no visible focus indicator`);
  }
  if(!steps.length)kbd.push('no element receives keyboard focus');else if(!String(steps[0].cls).includes('skip'))kbd.push('first Tab stop is not the skip link');
  const links=(await send('Runtime.evaluate',{returnByValue:true,expression:`({langs:[...document.querySelectorAll('header a[hreflang]')].map(a=>({hreflang:a.hreflang,href:a.getAttribute('href')})),cta:document.querySelector('a.cta')?.getAttribute('href')||null})`})).result.value;
  const locales=[];
  for(const l of links.langs){
    if(url.startsWith('file://')){
      const fp=resolveLocal(l.href,url);
      if(fp===null){locales.push({...l,status:0,lang:undefined,ok:false});continue}
      let target=fp;if(fs.existsSync(target)&&fs.statSync(target).isDirectory())target=path.join(target,'index.html');
      const ok=fs.existsSync(target);const html=ok?fs.readFileSync(target,'utf8'):'';
      const lang=(html.match(/<html[^>]*\blang="([^"]+)"/)||[])[1];
      locales.push({...l,status:ok?200:404,lang,ok:ok&&lang===l.hreflang});
      continue;
    }
    const r=await fetch(new URL(l.href,url));const html=await r.text();const lang=(html.match(/<html[^>]*\blang="([^"]+)"/)||[])[1];locales.push({...l,status:r.status,lang,ok:r.status===200&&lang===l.hreflang});
  }
  let cta=null;
  if(links.cta){const target=new URL(links.cta,url);
    if(url.startsWith('file://')){
      const fp=resolveLocal(links.cta,url);
      if(fp===null)cta={href:links.cta,ok:true,note:'external target not fetched — verify in the smoke check after deployment'};
      else{
        const rel=path.relative(dist,fp).split(path.sep).join('/');
        const asset=siteAssetRoutes(key).get('/'+rel);
        if(asset)cta={href:links.cta,ok:true,asset:asset.id,sha256:asset.sha256,note:'registered download (assets/manifest.json); shipped with the deployment, not the static build — verify it is served in the smoke check'};
        else{let f=fp;if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');const ok=fs.existsSync(f);cta={href:links.cta,status:ok?200:404,ok}}
      }
    }else{const asset=target.origin===new URL(url).origin?siteAssetRoutes(key).get(decodeURI(target.pathname)):null;
    if(asset)cta={href:links.cta,ok:true,asset:asset.id,sha256:asset.sha256,note:'registered download (assets/manifest.json); shipped with the deployment, not the static build — verify it is served in the smoke check'};
    else if(target.origin===new URL(url).origin){const r=await fetch(target,{redirect:'manual'});cta={href:links.cta,status:r.status,ok:r.status===200}}else cta={href:links.cta,ok:true,note:'external target not fetched — verify in the smoke check after deployment'}}
  }
  return{a11y,axe:{...axeResult,blockImpacts:BLOCK_IMPACTS},keyboard:{stops:steps.length,violations:kbd},locales,primaryAction:cta,note:'Automated floor only; manual WCAG review remains required.'};
}

const run=path.resolve('projects',key,'runs',site.currentRun);
const wanted=opt('--route')?'/'+opt('--route').replace(/^\/+|\/+$/g,'')+'/':null;
// Every page is captured — utility pages (legal, about, contact) get the same render and accessibility checks.
const pages=tree.pages.filter(p=>(!wanted||routeFor(p.path,p.locale,site)===wanted.replace(/^\/\/$/,'/'))&&(!opt('--locale')||p.locale===opt('--locale')));
let failed=0;
if(!pages.length){console.error(`CAPTURE FAILED: no page matches ${[wanted,opt('--locale')].filter(Boolean).join(' ')||'(empty site tree)'}`);failed++}
try{
  for(const page of pages){
    const route=routeFor(page.path,page.locale,site);const html=distFileFor(key,route);
    if(!fs.existsSync(html)){console.error(`SKIP ${route}: not in dist`);failed++;continue}
    const pageUrl=useFile?pathToFileURL(html).href:base+encodeURI(route);
    const dir=path.join(run,'design','pages',artifactId(page,site),'screenshots');fs.mkdirSync(dir,{recursive:true});
    const viewports={};
    for(const [name,vp] of Object.entries(VIEWPORTS)){
      const file=path.join(dir,`${name}.png`);fs.rmSync(file,{force:true});
      const facts=await capture(pageUrl,file,vp,name==='mobile');
      const size=pngSize(file);
      if(!size||size.width!==vp.width)throw Error(`${route} ${name}: browser returned ${size?.width}px instead of ${vp.width}px`);
      viewports[name]={width:size.width,height:size.height,file:`${name}.png`,sha256:sha256File(file),...facts};
      if(facts.horizontalOverflowPx>0)console.warn(`OVERFLOW ${route} ${name}: page is ${facts.scrollWidth}px wide in a ${facts.clientWidth}px viewport`);
    }
    const checks=await browserChecks(pageUrl);
    for(const x of [...checks.axe.violations.filter(v=>BLOCK_IMPACTS.includes(v.impact)).map(v=>`axe ${v.id} (${v.impact}) ×${v.nodes}: ${v.help}`),...checks.a11y.violations,...checks.keyboard.violations,...checks.locales.filter(l=>!l.ok).map(l=>`language link ${l.href} → HTTP ${l.status}, lang=${l.lang}`),...(checks.primaryAction&&!checks.primaryAction.ok?[`primary action ${checks.primaryAction.href} → HTTP ${checks.primaryAction.status}`]:[])])console.warn(`CHECK ${route}: ${x}`);
    writeJson(path.join(dir,'capture.json'),{schemaVersion:1,tool:CAPTURE_TOOL,transport:useFile?'file+intercept':'http',site:key,route,capturedAt:new Date().toISOString(),browser:{name:path.basename(browserPath),version},build:{file:path.relative('.',html).replaceAll('\\','/'),sha256:sha256File(html)},viewports,checks,note:'Viewport (above-the-fold) captures with device emulation. Visual review is still a judgement recorded in design-exit.md.'+(useFile?' File mode: root-relative asset requests (/_astro/*, /images/*, /fonts/*, /tools/*) were intercepted via the CDP Fetch domain and served from dist/'+key+' with the correct MIME type; the page HTML was not modified.':'')});
    console.log(`CAPTURED ${route} → ${path.relative('.',dir)}`);
  }
}catch(error){console.error(error.message);failed++}
finally{try{await send('Browser.close')}catch{}ws.close();browser.kill();if(server)server.close();await sleep(300);try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{/* Windows can still hold a browser file; a leftover temp profile must not fail a finished capture */}}
if(failed)process.exit(1);
