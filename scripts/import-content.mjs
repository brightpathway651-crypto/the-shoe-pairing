// A5: import finished pages from a skills project folder (seo-aeo-ranking-system per-page runs) into a site.
//
// --tools auto: each draft's tool marker (<!-- widget: tool-name... -->) is imported as that page's own tool.
//
//   node scripts/import-content.mjs <site> --from <skills project folder> [--page /slug/ ...] [--tool <module tool name>] [--tools auto] [--stubs] [--allow-open-inputs] [--dry-run]
//
// Reads the project's map.json (role, parent, canonical query, section), each page's work order
// (pages/<id>/workorder.json), its Phase 4 draft (pages/<id>/p4-draft/draft.md) and its SEO row
// (pages/<id>/p3-brief/seo.csv). A page is imported only when its work order shows Phase 8 done, so content always
// arrives after the skills' own gates. Pages on HOLD, or whose draft still holds an open operator input
// ({{ID description}}), are refused unless --allow-open-inputs (they then import as drafts that cannot release).
//
// The page's Phase 5 JSON-LD (pages/<id>/p5-schema) comes along as structuredData: see scripts/page-schema.mjs.
//
// Writes src/content/pages/<site>/<locale>/<file>.md (status: draft), adds or updates the rows in
// projects/<site>/site-tree.json, and records provenance: the draft is snapshotted as an operator-input evidence
// record and declared in imported.json, so the pipeline shows it as imported pre-existing work, never as new work.
import fs from 'node:fs';
import path from 'node:path';
import {requireSiteKey,readJson,writeJson,sha256} from './lib.mjs';
import {loadSite,artifactId} from '../src/lib/site-config.mjs';
import {PAGE_ROLES} from '../src/lib/registry.mjs';
import {pageSchema} from './page-schema.mjs';
import {spawnSync} from 'node:child_process';

const args=process.argv.slice(2);
const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const many=n=>args.flatMap((a,i)=>a===n?[args[i+1]]:[]);
const key=requireSiteKey(args.find((a,i)=>!a.startsWith('--')&&!args[i-1]?.startsWith('--')),'node scripts/import-content.mjs <site> --from <skills project folder> [--page /slug/] [--allow-open-inputs] [--dry-run]');
const stubs=args.includes('--stubs');
const autoTools=opt('--tools')==='auto';const done=new Map();
const from=opt('--from');const only=many('--page');const tool=opt('--tool');const dry=args.includes('--dry-run');const allowOpen=args.includes('--allow-open-inputs');
const fail=m=>{console.error(`IMPORT FAILED: ${m}`);process.exit(1)};
if(!from||!fs.existsSync(path.join(from,'map.json')))fail('--from must be a skills project folder with map.json');
const site=loadSite(key);const project=path.join('projects',key);const run=path.join(project,'runs',site.currentRun);
const locale=site.defaultLocale;

const map=readJson(path.join(from,'map.json'));const rows=Array.isArray(map)?map:map.pages||[];
const pageId=slug=>{const s=String(slug).replace(/^\/+|\/+$/g,'');return s?s.replaceAll('/','__'):'hub'};
const roleOf=r=>{const x=String(r||'').toLowerCase();return PAGE_ROLES.includes(x)?x:(/legal|about|contact|policy|terms/.test(x)?'utility':'spoke')};
const parseCsv=text=>{const out=[];let row=[],cell='',q=false;for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'&&text[i+1]==='"'){cell+='"';i++}else if(c==='"')q=false;else cell+=c}else if(c==='"')q=true;else if(c===',')(row.push(cell),cell='');else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(x=>x!==''))out.push(row);row=[]}else cell+=c}if(cell||row.length){row.push(cell);out.push(row)}const [h,...b]=out;return b.map(r=>Object.fromEntries(h.map((k,i)=>[k.trim().toLowerCase(),r[i]??''])))};
const yaml=v=>v===null||v===undefined?'null':typeof v==='number'?String(v):JSON.stringify(String(v));
const OPEN_INPUT=/\{\{(?!\s*(?:fact|site|asset|image):)[^}]+\}\}|\[VERIFY\b[^\]]*\]/g;

const tree=fs.existsSync(path.join(project,'site-tree.json'))?readJson(path.join(project,'site-tree.json')):{schemaVersion:1,status:'current',site:key,pages:[]};
const imported=fs.existsSync(path.join(run,'imported.json'))?readJson(path.join(run,'imported.json')):{schemaVersion:1,artifacts:[]};
const evFile=path.join(run,'evidence','evidence.jsonl');
const evLines=fs.existsSync(evFile)?fs.readFileSync(evFile,'utf8').split(/\r?\n/).filter(Boolean):[];
let nextId=Math.max(0,...evLines.map(l=>{try{return Number(JSON.parse(l).id.slice(2))}catch{return 0}}))+1;
// Header menu: the hub and the first five pillars, with short labels from the slug; everything else stays out of the
// menu (navOrder 90+), so a large import never fills the screen with long titles. Reorder by hand if needed.
const menu=rows.filter(r=>roleOf(r.role)==='pillar').slice(0,5).map(r=>r.slug);
// Words most menu pages share (the brand or topic name) say nothing in a menu label, so they are dropped.
const wordsOf=slug=>String(slug).replace(/\//g,' ').trim().split(/[-\s]+/).filter(Boolean);
const shared=new Set(menu.length>2?menu.flatMap(s=>[...new Set(wordsOf(s))]).filter((w,_,all)=>all.filter(x=>x===w).length>menu.length/2):[]);
// A label never starts or ends on a joining word and is cut between words, never inside one.
const JOIN=/^(not|to|the|a|an|of|for|and|or|is|your|in|on)$/;
const shortLabel=slug=>{const words=String(slug).replace(/\//g,' ').trim().split(/[-\s]+/).filter(w=>w&&w!=='calculator'&&!shared.has(w));const no=words.indexOf('not');const part=no>0?words.slice(no,no+2):words.slice(0,3);while(part.length>1&&JOIN.test(part[0])&&part[0]!=='not')part.shift();while(part.length>1&&(JOIN.test(part.at(-1))||part.join(' ').length>24))part.pop();const s=part.map(w=>/^(gif|mp3|mp4|m4a|pdf|zip|apk|faq|url|seo|hd)$/i.test(w)?w.toUpperCase():/^ios$/i.test(w)?'iOS':/^pc$/i.test(w)?'PC':w).join(' ');return s?((s.startsWith('iOS')?s:s[0].toUpperCase()+s.slice(1))).slice(0,40):null};
// Every page gets a short label (footer, breadcrumb); only the menu pages get a header navOrder.
// the map may name a page's short menu label (menu_label); otherwise it is made from the address
const labelOf=r=>String(r.menu_label||r.menuLabel||'').trim().slice(0,40)||shortLabel(r.slug);
const navFields=(r,role,i)=>role==='hub'?{navOrder:0}:{navOrder:menu.includes(r.slug)?(menu.indexOf(r.slug)+1)*10:100+i,...(labelOf(r)?{navLabel:labelOf(r)}:{})};
const report=[];const refused=[];const evAdd=[];
function writeStub(r,i){
  const translationKey=pageId(r.slug).replaceAll('__','-').toLowerCase().replace(/[^a-z0-9-]/g,'-');
  const contentFile=`src/content/pages/${key}/${locale}/${translationKey}.md`;
  const title=labelOf(r)||translationKey;const query=`${site.name} ${translationKey.replaceAll('-',' ')}`.toLowerCase();
  const fm={site:key,locale,path:r.slug,translationKey,title,description:`${title} page of ${site.name}: not written yet.`,hero:title,role:'utility',parent:'/',canonicalQuery:query,status:'draft',navOrder:200+i,navLabel:title};
  if(!dry&&!fs.existsSync(contentFile)){
    fs.mkdirSync(path.dirname(contentFile),{recursive:true});
    fs.writeFileSync(contentFile,`---\n${Object.entries(fm).map(([k,v])=>`${k}: ${yaml(v)}`).join('\n')}\n---\nPlaceholder. This page has not been written yet.\n`);
    const row={translationKey,path:r.slug,locale,role:'utility',parent:'/',canonicalQuery:query,contentFile};
    const at=tree.pages.findIndex(p=>p.path===r.slug&&p.locale===locale);if(at>=0)tree.pages[at]=row;else tree.pages.push(row);
  }
  console.log(`PLACEHOLDER ${r.slug} → ${contentFile}`);
}
const selected=rows.filter(r=>!only.length||only.includes(r.slug));
if(only.length&&selected.length!==only.length)fail(`not in map.json: ${only.filter(s=>!rows.some(r=>r.slug===s)).join(', ')}`);
for(const [i,r] of selected.entries()){
  const id=pageId(r.slug);const dir=path.join(from,'pages',id);
  const wo=fs.existsSync(path.join(dir,'workorder.json'))?readJson(path.join(dir,'workorder.json')):null;
  // --stubs: a legal or footer page with no draft yet becomes a clearly marked placeholder, so links work in a preview
  if(!wo&&stubs&&roleOf(r.role)==='utility'){writeStub(r,i);continue}
  if(!wo){refused.push(`${r.slug}: no work order (pages/${id}/workorder.json) — run the page through the skills first`);continue}
  if(wo.phases?.['8']?.status!=='done'){refused.push(`${r.slug}: Phase 8 is ${wo.phases?.['8']?.status||'not started'} in the skills — import only audited pages`);continue}
  if(r.hold&&!allowOpen){refused.push(`${r.slug}: on HOLD in map.json (${r.hold})`);continue}
  const draftFile=path.join(dir,'p4-draft','draft.md');if(!fs.existsSync(draftFile)){refused.push(`${r.slug}: no p4-draft/draft.md`);continue}
  const draft=fs.readFileSync(draftFile,'utf8').replace(/^\uFEFF/,'');
  const open=[...new Set((draft.match(OPEN_INPUT)||[]))];
  if(open.length&&!allowOpen){refused.push(`${r.slug}: ${open.length} open operator input(s), e.g. ${open[0]} — supply them in the skills project, or --allow-open-inputs to import as a draft`);continue}
  const seoFile=path.join(dir,'p3-brief','seo.csv');const seo=fs.existsSync(seoFile)?(parseCsv(fs.readFileSync(seoFile,'utf8')).find(x=>x.slug===r.slug)||{}):{};
  const h1=(draft.match(/^#\s+(.+)$/m)||[])[1]?.trim();
  const body=draft.replace(/^#\s+.+\r?\n+/m,'').trim();
  const title=seo.seo_title||seo.title||h1;const description=seo.meta_description||seo.description||'';
  if(!title||!description||!h1){refused.push(`${r.slug}: missing ${!h1?'H1 ':''}${!title?'SEO title ':''}${!description?'meta description':''} (draft H1 and p3-brief/seo.csv)`);continue}
  const translationKey=id==='hub'?'home':id.replaceAll('__','-').toLowerCase().replace(/[^a-z0-9-]/g,'-');
  const contentFile=`src/content/pages/${key}/${locale}/${translationKey}.md`;
  const role=roleOf(r.role);
  const fm={site:key,locale,path:r.slug,translationKey,title,description,hero:h1,role,parent:r.parent??null,canonicalQuery:r.canonical_query||r.canonicalQuery||seo.focus_keyword||translationKey.replaceAll('-',' '),...(r.section?{section:r.section}:{}),status:'draft',...navFields(r,role,i)};
  // A draft marked <!-- TOOL ... --> is a tool page: with --tool <name> the site's module tool is its centerpiece.
  let pageTool=tool&&(role==='hub'||/<!--\s*TOOL\b/.test(draft))?tool:null;
  const folder=autoTools?(draft.match(/<!--\s*(?:widget|tool)\b:?\s*(tool(?:-[a-z0-9]+)*)\b/i)||[])[1]:null;
  if(folder){
    // the readable source, never the packed or WordPress copy (their script is a data URI)
    const at=path.join(from,folder);const file=fs.existsSync(at)&&fs.readdirSync(at).find(f=>f.endsWith('.html')&&!/\.(packed|wp-block)\.html$/.test(f)&&fs.readFileSync(path.join(at,f),'utf8').includes('SHIPPABLE FRAGMENT'));
    if(!file){refused.push(`${r.slug}: tool marker names ${folder}, but it has no readable tool file`);continue}
    pageTool=folder==='tool'?'calc':folder.replace(/^tool-/,'calc-');
    if(!done.has(pageTool)&&!dry){
      const res=spawnSync(process.execPath,['scripts/import-tool.mjs',key,pageTool,'--from',path.join(at,file)],{encoding:'utf8'});
      if(res.status!==0){refused.push(`${r.slug}: tool ${folder} did not import: ${(res.stderr||res.stdout).trim().split('\n').pop()}`);continue}
      done.set(pageTool,true);
      const spec=path.join('src','tools',key,pageTool,'tool.json');const j=readJson(spec);j.anchor=(draft.match(/<!--\s*(?:widget|tool)\b[^>]*?\bid="([a-z0-9-]+)"/i)||[])[1]||j.anchor;writeJson(spec,j);
    }
  }
  if(pageTool)Object.assign(fm,{pageType:'tool'});
  const centerpiece=pageTool?`\ncenterpiece: ${JSON.stringify({type:'tool',tool:pageTool})}`:'';
  // each page keeps its own Phase 5 structured data (what the framework does not already build)
  const schema=pageSchema(dir,{text:`${h1}\n${body}`,tool:fm.pageType==='tool',pagePath:r.slug});
  const structured=schema.nodes.length?`\nstructuredData: ${JSON.stringify(schema.nodes)}`:'';
  const text=`---\n${Object.entries(fm).map(([k,v])=>`${k}: ${yaml(v)}`).join('\n')}${centerpiece}${structured}\n---\n${body}\n`;
  // provenance: snapshot of the imported draft as operator-input evidence, declared in imported.json
  const ev={id:`E-${String(nextId++).padStart(3,'0')}`,type:'operator-input',source:'operator:skills-pipeline',retrievedAt:new Date().toISOString(),confidence:'confirmed',
    limitations:`Page drafted and audited by the skills pipeline (Phase 8 done ${wo.phases['8'].finished||wo.phases['8'].date||''}); imported, not re-researched here.`,
    snapshot:`snapshots/import-${translationKey}.md`,sha256:sha256(draft),supports:[`${artifactId({translationKey,locale},site)}/4`],locale};
  report.push({slug:r.slug,contentFile,role,open:open.length,schema:schema.nodes.map(n=>[].concat(n['@type']).join('+')),schemaNotes:schema.notes,evidence:ev.id});
  if(dry)continue;
  fs.mkdirSync(path.dirname(contentFile),{recursive:true});fs.writeFileSync(contentFile,text);
  fs.mkdirSync(path.join(run,'evidence','snapshots'),{recursive:true});fs.writeFileSync(path.join(run,'evidence',ev.snapshot),draft);evAdd.push(ev);
  const rowOut={translationKey,path:r.slug,locale,role,parent:r.parent??null,canonicalQuery:fm.canonicalQuery,contentFile,...(r.section?{section:r.section}:{})};
  const at=tree.pages.findIndex(p=>p.path===r.slug&&p.locale===locale);if(at>=0)tree.pages[at]=rowOut;else tree.pages.push(rowOut);
  imported.artifacts=imported.artifacts.filter(a=>a.path!==contentFile);
  imported.artifacts.push({path:contentFile,evidence:ev.id,reason:'Page written and audited through Phase 8 by the skills pipeline; imported unchanged by import-content.mjs.'});
}
if(!dry&&report.length){
  writeJson(path.join(project,'site-tree.json'),tree);writeJson(path.join(run,'imported.json'),imported);
  fs.mkdirSync(path.dirname(evFile),{recursive:true});fs.appendFileSync(evFile,evAdd.map(e=>JSON.stringify(e)).join('\n')+'\n');
  fs.appendFileSync(path.join(project,'imports.jsonl'),JSON.stringify({at:new Date().toISOString(),from:path.resolve(from).replaceAll('\\','/'),pages:report})+'\n');
}
for(const x of report)console.log(`${dry?'WOULD IMPORT':'IMPORTED'} ${x.slug} → ${x.contentFile} (${x.role}${x.open?`, ${x.open} open input(s): draft only`:''}, evidence ${x.evidence})${x.schema.length?` schema: ${x.schema.join(', ')}`:''}`);
for(const x of report)for(const n of x.schemaNotes)console.log(`SCHEMA ${x.slug}: ${n}`);
for(const x of refused)console.log(`REFUSED ${x}`);
if(!report.length)fail('nothing imported');
// Drafts often link to the tool itself (#some-id) with no heading of that name: record it as the tool's anchor.
const toolJson=tool&&path.join('src','tools',key,tool,'tool.json');
if(!dry&&toolJson&&fs.existsSync(toolJson)){
  const slug=t=>t.toLowerCase().replace(/\{#[^}]*\}/g,'').replace(/[^\p{L}\p{N}\s-]/gu,'').trim().replace(/\s+/g,'-');
  const pages=new Map(report.map(x=>[x.slug,fs.readFileSync(x.contentFile,'utf8')]));
  const ids=new Map([...pages].map(([s,t])=>[s,new Set([...t.matchAll(/^#{2,6}\s+(.+)$/gm)].flatMap(m=>[slug(m[1]),(m[1].match(/\{#([^}]+)\}/)||[])[1]]))]));
  const missing=new Set();
  for(const [from,text] of pages)for(const m of text.matchAll(/\]\((\/[^)#\s]*)?#([^)\s]+)\)/g)){
    const target=m[1]||from;if(/^pageType: "tool"/m.test(pages.get(target)||'')&&!ids.get(target)?.has(m[2]))missing.add(m[2]);
  }
  const spec=readJson(toolJson);
  if(missing.size===1&&!spec.anchor){spec.anchor=[...missing][0];writeJson(toolJson,spec);console.log(`TOOL ANCHOR: pages link to #${spec.anchor}; recorded in ${toolJson.replaceAll('\\','/')}`)}
  else for(const id of missing)if(id!==spec.anchor)console.log(`TOOL ANCHOR: #${id} is linked but no heading or tool anchor provides it`);
}
console.log(`Next: node scripts/validate-source.mjs ${key} --draft, then sk-check and the Phase 5 design work for each page.`);
