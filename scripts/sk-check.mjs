// A3: run the skills' shared check scripts (tools/skills/_shared/scripts, the pinned copy) on this site's content.
// The framework keeps its own structural checks (routes, tokens, link graph shape, dist); the content and network
// rules the skills own run here, from one place, so the two can never disagree.
//
//   node scripts/sk-check.mjs <site> [--draft] [--json]
//
// Framework tokens are resolved first ({{fact:}}, {{site:}}, {{asset:}}; {{image:}} lines removed; {#id} heading
// ids mapped to the heading slug the checks use), so the checks read what a visitor reads.
// Each check's findings/1 JSON is saved under projects/<site>/runs/<run>/test-logs/sk/ with the pinned skills
// version and the input digest (receipts cite these logs — A4). Exit: 0 pass, 1 error-level findings,
// 2 bad input, 3 could not run (no Python).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {requireSiteKey,readJson,writeJson,frontmatter,sha256} from './lib.mjs';
import {loadSite,routeFor,artifactId} from '../src/lib/site-config.mjs';
import {loadFacts,applyTokens} from '../src/lib/facts.mjs';
import {documentTitle} from '../src/lib/titles.mjs';
import {nichePack} from '../src/lib/voice.mjs';

const args=process.argv.slice(2);const draft=args.includes('--draft');const asJson=args.includes('--json');
const key=requireSiteKey(args.find(a=>!a.startsWith('--')),'node scripts/sk-check.mjs <site> [--draft] [--json]');
const site=loadSite(key);const project=path.join('projects',key);const run=path.join(project,'runs',site.currentRun);
const SK=path.resolve('tools','skills','_shared','scripts');
const skVersion=(()=>{try{return readJson('tools/skills/manifest.json').version}catch{return null}})();
if(!fs.existsSync(SK)||!skVersion){console.error('SK CHECK: tools/skills is missing — run node scripts/sync-skills.mjs sync');process.exit(2)}
const python=['python','py','python3'].find(p=>spawnSync(p,['--version'],{encoding:'utf8'}).status===0);
if(!python){console.error('SK CHECK BLOCKED: Python 3.12+ is not installed (the skills\' check scripts need it).');process.exit(3)}

// ---------------------------------------------------------------- resolve content into a temporary folder
const tree=readJson(path.join(project,'site-tree.json')).pages;
let facts={};try{facts=loadFacts(site)}catch{}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),`sk-${key}-`));
const slugify=h=>h.toLowerCase().replace(/[^a-z0-9 -]/g,'').replace(/ +/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
const pages=[];
for(const p of tree){
  if(!fs.existsSync(p.contentFile))continue;
  const {data,body}=frontmatter(p.contentFile);
  const where=`${p.locale} ${p.path}`;const resolve=t=>{try{return applyTokens(String(t??''),facts,site,where)}catch{return String(t??'')}};
  const ids=new Map();
  let text=resolve(body).split(/\r?\n/).filter(l=>!/^\s*\{\{\s*image:[^}]+\}\}\s*$/.test(l)).map(l=>{
    const m=l.match(/^(#{1,6})\s+(.*?)\s*\{#([A-Za-z0-9_-]+)\}\s*$/);if(!m)return l;ids.set(m[3],slugify(m[2]));return `${m[1]} ${m[2]}`;
  }).join('\n');
  text=text.replace(/\]\(#([A-Za-z0-9_-]+)\)/g,(all,id)=>ids.has(id)?`](#${ids.get(id)})`:all);
  const id=artifactId(p,site);const file=path.join(tmp,'pages',`${id}.md`);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,`# ${resolve(data.hero||data.title)}\n\n${text.trim()}\n`);
  pages.push({...p,id,file,data,rawTitle:String(data.title),title:documentTitle(resolve(data.title),site),description:resolve(data.description),hero:resolve(data.hero||data.title),route:routeFor(p.path,p.locale,site)});
}
const def=pages.filter(p=>p.locale===site.defaultLocale);
const network=def.filter(p=>p.role!=='utility');
const rel=f=>path.relative(tmp,f).replaceAll('\\','/');
// site-tree table and map.json for linkgraph (default locale; translations link inside their own locale)
const kids=slug=>def.filter(x=>x.parent===slug).map(x=>x.path);
fs.writeFileSync(path.join(tmp,'site-tree.md'),['| URL slug | Content file | Type |','|---|---|---|',...def.map(p=>`| ${p.path} | ${rel(p.file)} | ${p.role==='utility'?'utility':p.role} |`)].join('\n')+'\n');
writeJson(path.join(tmp,'map.json'),{pages:def.map(p=>({slug:p.path,role:p.role,parent:p.parent,file:rel(p.file),links:{up:p.parent?[p.parent]:[],down:['hub','pillar'].includes(p.role)?kids(p.path):[]}}))});
const csvCell=v=>`"${String(v??'').replaceAll('"','""')}"`;
fs.writeFileSync(path.join(tmp,'seo.csv'),['slug,seo_title,meta_description,h1,focus_keyword',...pages.map(p=>[p.route,p.title,p.description,p.hero,p.canonicalQuery].map(csvCell).join(','))].join('\n')+'\n');
// names_lint reads titles with {{fact:}} tokens removed: a token value comes from facts.json, so it is not baked in.
fs.writeFileSync(path.join(tmp,'titles.txt'),pages.map(p=>p.rawTitle.replace(/\{\{\s*fact:[^}]+\}\}/g,'').replace(/\s{2,}/g,' ').trim()).join('\n')+'\n');

// ---------------------------------------------------------------- run the checks
const voice=site.voice||{};const pack=nichePack(voice.track);
const trackArg=voice.thirdPartyBrand?'third-party-brand':{'tools-utilities':'tool','local-services':'local-service'}[pack]||'own-brand';
const owners=[...new Set(Object.values(facts).map(f=>f.owner))];
const ownerFile=owners.length===1?def.find(p=>p.translationKey===owners[0])?.file:null;
const allowFile=path.join(project,'sk-allow.txt');const allow=fs.existsSync(allowFile)?['--allow',path.resolve(allowFile)]:[];
// Check settings that are not site decisions live in projects/<site>/sk-config.json (not a pipeline input, so setting
// them never stales accepted work): hubBrand (R30). site.seo.hubBrand in site.config.json also works.
const skConfig=(()=>{try{return readJson(path.join(project,'sk-config.json'))}catch{return{}}})();
const hubBrand=skConfig.hubBrand||site.seo?.hubBrand;
const checks=[
  {id:'placeholders',args:[...pages.map(p=>p.file),'--stage',draft?'draft':'publish']},
  {id:'heading_lint',args:pages.map(p=>p.file)},
  {id:'voice_lint',args:[...def.filter(p=>p.role!=='utility').map(p=>p.file),'--track',trackArg,...allow],skip:!network.length},
  {id:'volatile_facts',args:[...def.map(p=>p.file),...(pack?['--pack',pack]:[]),...(ownerFile?['--owner-all',ownerFile]:[]),...allow]},
  {id:'overlap',args:[...network.map(p=>p.file),'--skeleton'],skip:network.length<2},
  {id:'linkgraph',args:['--site-tree',path.join(tmp,'site-tree.md'),'--map',path.join(tmp,'map.json'),...(hubBrand?['--hub-brand',hubBrand]:[])],skip:!def.length},
  {id:'meta_lint',args:[path.join(tmp,'seo.csv'),'--max-title','1000']}, // title length is checked by validate-source (A8, with reviewed waivers)
  {id:'names_lint',args:['--list',path.join(tmp,'titles.txt')]},
];
// Rules the framework treats as errors although the script reports a warning (operator decisions).
const PROMOTE=new Set(['LINK-CROSS-CLUSTER']); // decision 1: no spoke links across clusters
const logDir=path.join(run,'test-logs','sk');fs.mkdirSync(logDir,{recursive:true});
const inputDigest=sha256(pages.map(p=>p.id+'\0'+sha256(fs.readFileSync(p.file))).sort().join('\n'));
const back=f=>{const p=pages.find(x=>path.resolve(x.file)===path.resolve(String(f||'')));return p?p.contentFile:String(f||'').replace(tmp.replaceAll('\\','/'),'<resolved>')};
const summary=[];let errors=0;let blocked=0;
for(const c of checks){
  if(c.skip){summary.push({id:c.id,status:'skipped'});continue}
  const r=spawnSync(python,['-X','utf8',path.join(SK,c.id+'.py'),...c.args,'--json'],{encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,SKILLS_NO_HANDOFF:'1',PYTHONIOENCODING:'utf-8'}});
  let env=null;try{env=JSON.parse(r.stdout)}catch{}
  if(!env){summary.push({id:c.id,status:r.status===3?'blocked':'error',exit:r.status,message:(r.stderr||r.stdout).trim().split('\n').pop()});if(r.status===3)blocked++;else errors++;continue}
  // Three output shapes: findings/1 envelopes; older {errors:[...],warnings:[...]} string lists (linkgraph); and
  // report-only JSON (overlap, meta_lint) whose verdict is the exit code. The exit code always counts.
  const fromText=(sev,s)=>{const m=String(s).match(/^\[([A-Z0-9-]+)\]\s*(\S+?):\s*(.*)$/)||String(s).match(/^()(\S+?):\s*(.*)$/);return{severity:sev,rule:m?.[1]||c.id.toUpperCase(),file:null,page:m?.[2]||null,line:null,message:m?m[3]:String(s)}};
  let findings=Array.isArray(env.findings)?env.findings:[...(env.errors||[]).map(s=>fromText('error',s)),...(env.warnings||[]).map(s=>fromText('warning',s))];
  const pageOf=name=>pages.find(p=>path.basename(p.file)===name)?.contentFile||name;
  if(c.id==='meta_lint'&&Array.isArray(env))findings=env.flatMap(row=>[...(row.errors||[]).map(m=>({severity:'error',rule:'META',file:pages.find(p=>p.route===row.slug)?.contentFile||row.slug,line:null,message:m})),...(row.warnings||[]).map(m=>({severity:'warning',rule:'META',file:pages.find(p=>p.route===row.slug)?.contentFile||row.slug,line:null,message:m}))]);
  if(c.id==='overlap'&&env.pairs)findings=[
    ...env.pairs.filter(x=>x.shared>0).map(x=>({severity:'error',rule:'OVERLAP-PAIR',file:pageOf(x.a),line:null,message:`shares ${x.shared} six-word run(s) with ${path.relative('.',pageOf(x.b)).replaceAll('\\','/')}, e.g. "${(x.examples||[])[0]||''}"`})),
    ...(env.external||[]).map(x=>({severity:'error',rule:'OVERLAP-EXTERNAL',file:pageOf(x.page||x.a),line:null,message:JSON.stringify(x).slice(0,200)})),
    ...(env.repeats||[]).filter(x=>x.repeated>0).map(x=>({severity:'error',rule:'OVERLAP-REPEAT',file:pageOf(x.page),line:null,message:`repeats ${x.repeated} six-word run(s) inside the page, e.g. "${(x.examples||[])[0]||''}"`})),
    ...(env.skeletons||[]).map(x=>({severity:'warning',rule:'OVERLAP-SKELETON',file:pageOf((x.pages||[])[0]),line:null,message:`template sentence "${x.skeleton}" on ${(x.pages||[]).join(', ')}, e.g. "${x.example||''}"`}))];
  findings=findings.map(f=>{
    const promote=PROMOTE.has(f.rule)&&f.severity==='warning'&&def.find(p=>p.path===f.page)?.role==='spoke';
    return{...f,severity:promote?'error':f.severity,file:f.file?back(f.file):(def.find(p=>p.path===f.page)?.contentFile||f.page)};
  });
  // The footer links every utility page (legal, about, contact) from every page, so linkgraph's body-only orphan
  // finding is wrong for them.
  const utility=new Set(def.filter(p=>p.role==='utility').map(p=>p.path));
  findings=findings.filter(f=>!(c.id==='linkgraph'&&utility.has(f.page)&&/orphan/.test(f.message)));
  if(r.status===1&&c.id!=='linkgraph'&&!findings.some(f=>f.severity==='error'))findings.push({severity:'error',rule:c.id.toUpperCase()+'-FAIL',file:null,line:null,message:`${c.id} failed; details in its log`});
  const e=findings.filter(f=>f.severity==='error').length;const w=findings.filter(f=>f.severity==='warning').length;errors+=e;
  writeJson(path.join(logDir,`${c.id}.json`),{schema:'sk-check/1',site:key,check:c.id,skillsVersion:skVersion,inputDigest,mode:draft?'draft':'strict',exit:r.status,status:e?'fail':'pass',errors:e,warnings:w,findings,detail:Array.isArray(env.findings)?env.detail??null:env});
  summary.push({id:c.id,status:e?'fail':'pass',errors:e,warnings:w,findings});
}
writeJson(path.join(logDir,'summary.json'),{schema:'sk-check/1',site:key,skillsVersion:skVersion,inputDigest,mode:draft?'draft':'strict',checks:summary.map(({findings,...s})=>s)});
if(args.includes('--keep'))console.log('kept resolved inputs: '+tmp);else fs.rmSync(tmp,{recursive:true,force:true});

if(asJson)console.log(JSON.stringify({site:key,skillsVersion:skVersion,errors,checks:summary},null,1));
else for(const s of summary){
  console.log(`${s.status.toUpperCase().padEnd(7)} ${s.id}${s.errors!==undefined?` — ${s.errors} error(s), ${s.warnings} warning(s)`:''}${s.message?` — ${s.message}`:''}`);
  for(const f of (s.findings||[]).filter(f=>f.severity==='error').slice(0,25))console.log(`  - [${f.rule}] ${path.relative('.',f.file||'').replaceAll('\\','/')}${f.line?':'+f.line:''} ${f.message}`);
}
if(!hubBrand&&def.some(p=>p.role==='hub'))console.log('note: site.seo.hubBrand is not set, so R30 (every inbound hub anchor carries the brand) was not checked.');
if(blocked&&!errors){console.error(`SK CHECK BLOCKED: ${blocked} check(s) could not run.`);process.exit(3)}
// sk-config.json {"mode":"report","reason":"..."} records findings without failing day-to-day tests (a site whose
// content is still being fixed). Release always enforces: release-check runs this script with --enforce.
const report=skConfig.mode==='report'&&!args.includes('--enforce');
if(report&&String(skConfig.reason||'').trim().length<20){console.error('sk-config.json mode "report" needs a reason of 20+ characters');process.exit(2)}
if(errors&&report){console.log(`SK CHECK REPORTED (not enforced until release: ${skConfig.reason}): ${key} — ${errors} error-level finding(s). Logs: ${path.relative('.',logDir).replaceAll('\\','/')}`);process.exit(0)}
if(errors){console.error(`SK CHECK FAIL: ${key} — ${errors} error-level finding(s) (skills ${skVersion}). Logs: ${path.relative('.',logDir).replaceAll('\\','/')}`);process.exit(1)}
console.log(`SK CHECK PASS: ${key} — ${summary.filter(s=>s.status==='pass').length} skill checks (skills ${skVersion}).`);
