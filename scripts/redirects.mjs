// Redirect registry: projects/<site>/redirects.json
// { "redirects": [ { "from": "/old/", "to": "/new/", "status": 301, "reason": "merged into /new/ (Phase 1)" } ] }
// Validated for loops, chains, shadowed routes and unresolved targets, then compiled into the
// provider's native format so hosts emit real HTTP redirects (not meta-refresh pages).
import fs from 'node:fs';
import path from 'node:path';
import {readJson} from './lib.mjs';

export const PERMANENT=[301,308];export const TEMPORARY=[302,307];
const norm=p=>{const s='/'+String(p).replace(/^\/+|\/+$/g,'');return s==='/'?'/':s+'/'};
export function loadRedirects(siteKey){const f=path.resolve('projects',siteKey,'redirects.json');return fs.existsSync(f)?(readJson(f).redirects||[]):[]}

/** @returns {{problems:string[], rules:{from,to,status,external}[]}} */
export function checkRedirects(redirects,{routes,origin}){
  const problems=[];const rules=[];const seen=new Map();
  redirects.forEach((r,i)=>{
    const where=`redirects.json #${i+1}`;
    if(typeof r.from!=='string'||!r.from.startsWith('/')){problems.push(`${where}: from must be a root-relative path`);return}
    const from=norm(r.from);
    if(seen.has(from))problems.push(`${where}: duplicate source ${from}`);
    if(routes.has(from))problems.push(`${where}: ${from} is a live route — a redirect would shadow published content`);
    const status=r.status??301;
    if(![...PERMANENT,...TEMPORARY].includes(status))problems.push(`${where}: status must be 301, 308, 302 or 307`);
    if(TEMPORARY.includes(status)&&!String(r.reason||'').trim())problems.push(`${where}: temporary redirects need a reason`);
    if(!String(r.reason||'').trim())problems.push(`${where}: record the reason (the Phase 1 merge/move decision)`);
    let to,external=false;
    if(/^https?:\/\//i.test(r.to||'')){const u=new URL(r.to);if(u.origin===new URL(origin).origin)to=norm(decodeURI(u.pathname));else{to=u.href;external=true;if(u.protocol!=='https:')problems.push(`${where}: external target must be https`)}}
    else if(typeof r.to==='string'&&r.to.startsWith('/'))to=norm(r.to);
    else{problems.push(`${where}: to must be a root-relative path or https URL`);return}
    if(!external&&!routes.has(to)&&!redirects.some(x=>x.from&&norm(x.from)===to))problems.push(`${where}: target ${to} is not a built route`);
    seen.set(from,{from,to,status,external});rules.push(seen.get(from));
  });
  for(const rule of rules){
    if(rule.external)continue;
    if(seen.has(rule.to)){
      const chain=[rule.from];let cur=rule.to;
      while(seen.has(cur)&&!chain.includes(cur)){chain.push(cur);cur=seen.get(cur).to}
      problems.push(chain.includes(cur)?`redirect loop: ${[...chain,cur].join(' → ')}`:`redirect chain: ${[...chain,cur].join(' → ')} — point ${rule.from} straight at ${cur} (one hop)`);
    }
  }
  return{problems,rules};
}

const reEscape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function compileRedirects(rules,provider,origin){
  const target=r=>r.external?r.to:encodeURI(r.to);
  if(provider==='hostinger')return rules.length?`<IfModule mod_alias.c>\n${rules.map(r=>`  RedirectMatch ${r.status} ^${reEscape(r.from)}$ ${r.external?r.to:new URL(encodeURI(r.to),origin).href}`).join('\n')}\n</IfModule>\n`:'';
  if(provider==='vercel')return rules.map(r=>({source:encodeURI(r.from),destination:target(r),statusCode:r.status}));
  if(provider==='cloudflare-pages')return rules.map(r=>`${encodeURI(r.from)} ${target(r)} ${r.status}`).join('\n')+(rules.length?'\n':'');
  return rules.map(r=>({from:r.from,to:r.to,status:r.status}));
}
