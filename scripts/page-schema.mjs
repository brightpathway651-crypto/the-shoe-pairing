// Each site's own structured data: read the page's Phase 5 JSON-LD from its skills project and keep the nodes the
// framework does not build itself (it owns Organization, WebSite, WebPage/Article and BreadcrumbList). Nothing here
// knows a niche. Open operator values are left out, and FAQ/HowTo text that the page does not show is not published.
import fs from 'node:fs';
import path from 'node:path';

const OWN=['Organization','WebSite','BreadcrumbList'];
const OPEN=/\{\{(?!\s*(?:site|fact|asset|image):)[^}]*\}\}|\[VERIFY\b/;
const types=n=>[].concat(n?.['@type']||[]);
const plain=s=>String(s??'').replace(/<!--[\s\S]*?-->/g,' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/<[^>]+>/g,' ')
  .replace(/^\s*(?:#{1,6}|[-+*]|\d+[.)]|>)\s+/gm,'').replace(/[*_`|\\]/g,'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim().toLowerCase();

/** Properties still waiting for an operator value are dropped (never published as a placeholder). */
function prune(v,dropped,key=''){
  if(typeof v==='string'){if(OPEN.test(v)){dropped.add(key);return undefined}return v}
  if(Array.isArray(v)){const a=v.map(x=>prune(x,dropped,key)).filter(x=>x!==undefined);return a.length?a:undefined}
  if(v&&typeof v==='object'){const o=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,prune(x,dropped,k)]).filter(([,x])=>x!==undefined));return Object.keys(o).some(k=>k!=='@type')?o:undefined}
  return v;
}

/** pageDir: the skills page folder; text: H1 + body as published; tool: the page is a tool page (so it is not an Article). */
export function pageSchema(pageDir,{text,tool,pagePath}){
  const dir=path.join(pageDir,'p5-schema');const nodes=[];const notes=[];
  if(!fs.existsSync(dir))return{nodes,notes};
  const files=fs.readdirSync(dir).filter(f=>/\.jsonld(\.json)?$/.test(f));
  const graph=[];
  // some runs keep the block inside the phase's exit note instead of a .jsonld file
  const exit=path.join(dir,'exit.md');
  if(!files.length&&fs.existsSync(exit)){
    for(const m of fs.readFileSync(exit,'utf8').matchAll(/^```(?:json|jsonld)?\s*\n([\s\S]*?)^```/gm)){
      if(!m[1].includes('"@type"'))continue;
      try{const j=JSON.parse(m[1]);graph.push(...[].concat(j['@graph']||j));break}catch{notes.push('exit.md holds a schema block that is not valid JSON')}
    }
    if(!graph.length&&!notes.length)notes.push('no .jsonld file and no schema block in exit.md');
  }
  for(const f of files){
    try{const j=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8').replace(/^\uFEFF/,''));graph.push(...[].concat(j['@graph']||j))}
    catch(e){notes.push(`${f} is not valid JSON (${e.message.slice(0,60)})`)}
  }
  // the skills' own site address becomes {{site:origin}}, so the node follows site.config.json
  const home=graph.find(n=>types(n).includes('Organization'))?.url?.replace(/\/+$/,'');
  const here=v=>home?JSON.parse(JSON.stringify(v).replaceAll(home,'{{site:origin}}')):v;
  const shown=plain(text);const visible=s=>shown.includes(plain(s));
  const dropped=new Set();
  for(const raw of graph){
    const t=types(raw);let node=raw;
    if(t.some(x=>OWN.includes(x)))continue;
    if(t.includes('FAQPage')){
      const all=[].concat(raw.mainEntity||[]);const kept=all.filter(q=>q?.name&&visible(q.name)&&visible(q.acceptedAnswer?.text));
      if(kept.length<all.length)notes.push(`FAQ: ${all.length-kept.length} of ${all.length} entries are not on the page word for word and were left out`);
      if(!kept.length)continue;
      node={'@type':'FAQPage','@id':`{{site:origin}}${pagePath}#faq`,...(raw.inLanguage?{inLanguage:raw.inLanguage}:{}),mainEntity:kept};
    }else if(t.includes('WebPage'))continue;
    else if(t.includes('Article')&&!tool)continue;
    else if(t.includes('HowTo')){
      const steps=[].concat(raw.step||[]);
      if(!steps.length||!steps.every(s=>visible(s.text||s.name))){notes.push('HowTo: its steps are not on the page word for word, so it was left out');continue}
    }
    const {breadcrumb,datePublished,dateModified,'@context':_c,...rest}=node;
    const clean=prune(here(rest),dropped);if(clean)nodes.push(clean);
  }
  if(dropped.size)notes.push(`open values left out of the schema: ${[...dropped].join(', ')}`);
  return{nodes,notes};
}
