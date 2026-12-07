// External link and evidence-source freshness (SYS-009). Read-only GETs, no credentials.
//   node scripts/check-external-links.mjs <site> [--recheck-days 90]
// Follows up to 5 redirects by hand and records the chain, final URL, status and a recheck date.
// Exits 1 when a content link or primary action is broken; evidence sources that moved or failed
// are reported for re-collection (the registry is never edited automatically).
import fs from 'node:fs';
import path from 'node:path';
import {frontmatter,walk,extractLinks,classifyHref,writeJson,requireSiteKey} from './lib.mjs';
import {loadSite} from '../src/lib/site-config.mjs';
import {loadEvidence} from './evidence.mjs';

const args=process.argv.slice(2);const key=args.find(a=>!a.startsWith('--')&&!args[args.indexOf(a)-1]?.startsWith('--'))||'';
requireSiteKey(key,'node scripts/check-external-links.mjs <site>');
const days=Number(args[args.indexOf('--recheck-days')+1])||90;
const site=loadSite(key);const run=path.resolve('projects',key,'runs',site.currentRun);
const targets=new Map();const add=(url,from,kind)=>{if(!targets.has(url))targets.set(url,{url,kind,from:[]});targets.get(url).from.push(from)};
for(const file of walk(path.resolve('src/content/pages',key),'.md')){
  const {data,body}=frontmatter(file);const rel=path.relative('.',file).replaceAll('\\','/');
  for(const l of extractLinks(body)){const c=classifyHref(l.href,site.origin);if(c.type==='external')add(c.url,rel,'content')}
  if(data.primaryAction){const c=classifyHref(data.primaryAction.href,site.origin);if(c.type==='external')add(c.url,rel+' (primaryAction)','content')}
}
for(const [id,r] of loadEvidence(run).records)if(/^https?:/.test(r.source||''))add(r.source,id,'evidence');

async function check(url){
  const chain=[];let current=url;
  for(let hop=0;hop<=5;hop++){
    const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),15000);
    try{
      const res=await fetch(current,{redirect:'manual',signal:ctrl.signal,headers:{'user-agent':'clean-astro-link-check'}});
      res.body?.cancel?.();
      if(res.status>=300&&res.status<400&&res.headers.get('location')){chain.push({url:current,status:res.status});current=new URL(res.headers.get('location'),current).href;continue}
      return{status:res.status,finalUrl:current,chain};
    }catch(error){return{status:0,error:error.name==='AbortError'?'timeout':error.message,finalUrl:current,chain}}finally{clearTimeout(t)}
  }
  return{status:0,error:'more than 5 redirects',finalUrl:current,chain};
}
const results=[];
for(const t of targets.values()){
  const r=await check(t.url);const checkedAt=new Date();
  const ok=r.status>=200&&r.status<400;const moved=r.chain.length>0;
  results.push({...t,...r,ok,moved,checkedAt:checkedAt.toISOString(),recheckBy:new Date(checkedAt.getTime()+days*864e5).toISOString().slice(0,10)});
}
const out=path.join(run,'link-checks',`${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
writeJson(out,{site:key,checkedAt:new Date().toISOString(),recheckDays:days,results});
let broken=0;
for(const r of results){
  if(!r.ok){console.error(`${r.kind==='content'?'BROKEN':'EVIDENCE SOURCE FAILED'} ${r.url} (${r.error||'HTTP '+r.status}) ← ${r.from.join(', ')}`);if(r.kind==='content')broken++}
  else if(r.moved)console.warn(`${r.kind==='content'?'REDIRECTED':'EVIDENCE SOURCE MOVED'} ${r.url} → ${r.finalUrl} ← ${r.from.join(', ')}${r.kind==='evidence'?' — re-collect the snapshot':''}`);
}
console.log(`LINKS ${broken?'FAIL':'DONE'}: ${results.length} external URL(s), ${broken} broken content link(s) — report ${path.relative('.',out)}`);
// exitCode (not process.exit) lets pending sockets close — avoids a libuv assertion on Windows.
if(broken)process.exitCode=1;
