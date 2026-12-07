// Read-only post-deploy smoke check (GET only; no credentials; never changes anything).
//   node scripts/smoke-check.mjs <site> <base-url> [--package deploy/packages/<site>/<stamp>-<provider>]
// Verifies every planned route returns 200 with the right canonical and indexing state,
// security headers are served, robots/sitemap/404 behave, redirects are single real hops,
// and — with --package — the served bytes equal the approved package's checksums.
import fs from 'node:fs';
import path from 'node:path';
import {readJson,writeJson,sha256} from './lib.mjs';
import {loadSite,routeFor} from '../src/lib/site-config.mjs';
import {loadRedirects} from './redirects.mjs';

const args=process.argv.slice(2);const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const [key,baseRaw]=args.filter((a,i)=>!a.startsWith('--')&&!args[i-1]?.startsWith('--'));
if(!key||!baseRaw){console.error('Usage: node scripts/smoke-check.mjs <site> <base-url> [--package <dir>]');process.exit(1)}
const base=baseRaw.replace(/\/+$/,'');const site=loadSite(key);const tree=readJson(`projects/${key}/site-tree.json`);
const pkg=opt('--package');const manifest=pkg?readJson(path.join(pkg,'deployment-manifest.json')):null;
const expectedHeaders=manifest?.headers||{'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
const checks=[];const record=(target,name,ok,detail='')=>checks.push({target,check:name,ok:!!ok,detail});
async function get(url){
  const controller=new AbortController();const t=setTimeout(()=>controller.abort(),15000);
  try{const res=await fetch(url,{redirect:'manual',signal:controller.signal,headers:{'user-agent':'clean-astro-smoke-check'}});const body=Buffer.from(await res.arrayBuffer());return{status:res.status,headers:res.headers,body}}
  catch(error){return{status:0,headers:new Headers(),body:Buffer.alloc(0),error:error.message}}finally{clearTimeout(t)}
}
const fileFor=route=>route==='/'?'index.html':route.replace(/^\/+|\/+$/g,'')+'/index.html';

for(const page of tree.pages){
  const route=routeFor(page.path,page.locale,site);const r=await get(base+encodeURI(route));
  record(route,'status 200',r.status===200,r.error||`HTTP ${r.status}`);if(r.status!==200)continue;
  const html=r.body.toString('utf8');const canonical=new URL(route,site.origin).href;
  record(route,'canonical',html.includes(`rel="canonical" href="${canonical}"`),canonical);
  const noindex=/noindex/i.test(r.headers.get('x-robots-tag')||'')||/<meta name="robots" content="[^"]*noindex/i.test(html);
  record(route,site.production?'indexable':'noindex on staging',site.production?!noindex:noindex,`x-robots-tag=${r.headers.get('x-robots-tag')||'none'}`);
  for(const [h,v] of Object.entries(expectedHeaders))record(route,`header ${h}`,(r.headers.get(h)||'').toLowerCase()===String(v).toLowerCase(),r.headers.get(h)||'missing');
  if(manifest){const f=manifest.files.find(x=>x.path===fileFor(route)||x.path==='site/'+fileFor(route));record(route,'served bytes match package',f&&f.sha256===sha256(r.body),f?'':'route missing from package manifest')}
}
const robots=await get(base+'/robots.txt');record('/robots.txt','status 200',robots.status===200,`HTTP ${robots.status}`);
if(robots.status===200){const t=robots.body.toString('utf8');record('/robots.txt','does not block crawling',!/^Disallow:\s*\/\s*$/m.test(t));if(site.production)record('/robots.txt','advertises sitemap',t.includes(`${site.origin}/sitemap.xml`))}
const sitemap=await get(base+'/sitemap.xml');record('/sitemap.xml','status 200 + urlset',sitemap.status===200&&sitemap.body.toString('utf8').includes('<urlset'),`HTTP ${sitemap.status}`);
const missing=await get(base+'/__smoke-check-missing-'+Date.now()+'/');record('/<missing>','returns 404',missing.status===404,`HTTP ${missing.status}`);
for(const rd of loadRedirects(key)){
  const r=await get(base+encodeURI(rd.from));const status=rd.status??301;
  record(rd.from,`redirect ${status}`,r.status===status,`HTTP ${r.status}`);
  const loc=r.headers.get('location');if(!loc){record(rd.from,'Location header',false,'missing');continue}
  const target=new URL(loc,base+'/');const expected=/^https?:/i.test(rd.to)?new URL(rd.to):new URL(encodeURI(rd.to),base+'/');
  record(rd.from,'Location target',decodeURI(target.pathname)===decodeURI(expected.pathname)&&(target.origin===expected.origin||target.origin===new URL(site.origin).origin),loc);
  if(target.origin===new URL(base).origin){const hop=await get(target.href);record(rd.from,'one hop to 200',hop.status===200,`target HTTP ${hop.status}`)}
}

const failed=checks.filter(c=>!c.ok);
const out=path.resolve('projects',key,'runs',site.currentRun,'smoke',`${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
writeJson(out,{site:key,base,checkedAt:new Date().toISOString(),package:pkg?path.relative('.',pkg).replaceAll('\\','/'):null,packageCommit:manifest?.source?.commit??null,passed:checks.length-failed.length,failed:failed.length,checks});
for(const c of failed)console.error(`FAIL ${c.target} — ${c.check}${c.detail?` (${c.detail})`:''}`);
console.log(`SMOKE ${failed.length?'FAIL':'PASS'}: ${checks.length-failed.length}/${checks.length} checks — report ${path.relative('.',out)}`);
// exitCode (not process.exit) lets pending sockets close — avoids a libuv assertion on Windows.
if(failed.length)process.exitCode=1;
