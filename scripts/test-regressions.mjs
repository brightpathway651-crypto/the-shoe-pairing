// Regression + adversarial suite. Every test runs in a throwaway copy; the repository is never modified.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawnSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';

const ROOT=process.cwd();
const NODE_MODULES=fs.realpathSync(path.join(ROOT,'node_modules'));
const RUN='projects/example/runs/2026-11-09-initial';
const temps=[];const passed=[];

// All sandboxes live under one suite folder that holds node_modules once; Node and Vite find it by walking up
// the directory tree, so the sandboxes themselves need no link. The folder links node_modules (a junction/symlink,
// cheap) and, where the environment forbids creating links (some Windows sandboxes), falls back to a real copy.
const suite=fs.mkdtempSync(path.join(os.tmpdir(),'caf-test-'));let moduleMode='link';
try{fs.symlinkSync(NODE_MODULES,path.join(suite,'node_modules'),'junction')}
catch{try{fs.symlinkSync(NODE_MODULES,path.join(suite,'node_modules'),'dir')}
  catch(e){moduleMode='copy';console.warn(`node_modules link not permitted here (${e.code}); copying dependencies once for the test run…`);fs.cpSync(NODE_MODULES,path.join(suite,'node_modules'),{recursive:true,dereference:true})}}
function sandbox(){
  const dir=fs.mkdtempSync(path.join(suite,'s-'));temps.push(dir);
  for(const name of ['projects','sites','workflow','src','scripts','public','package.json','.gitignore','astro.config.mjs','tsconfig.json','pnpm-lock.yaml'])if(fs.existsSync(name))fs.cpSync(name,path.join(dir,name),{recursive:true,filter:src=>!/[\\/](screenshots|accepted\.json|transitions\.jsonl|test-logs|tests\.json)$/.test(src)});
  return dir;
}
process.on('exit',()=>cleanup());
function cleanup(){
  // Detach the link first so removing the suite can never follow it into the real node_modules.
  const link=path.join(suite,'node_modules');
  if(moduleMode==='link'){try{fs.unlinkSync(link)}catch{try{fs.rmdirSync(link)}catch{}}let gone=true;try{fs.lstatSync(link);gone=false}catch{}if(!gone){console.warn(`left ${suite} in place: could not detach node_modules link safely`);return}}
  fs.rmSync(suite,{recursive:true,force:true});
}
const run=(dir,script,args=[],env={})=>spawnSync(process.execPath,['scripts/'+script+'.mjs',...args],{cwd:dir,encoding:'utf8',env:{...process.env,...env}});
const ok=(r,msg)=>assert.equal(r.status,0,`${msg}\n${r.stdout}\n${r.stderr}`);
const fails=(r,re,msg)=>{assert.notEqual(r.status,0,`${msg}: expected failure\n${r.stdout}`);assert.match(r.stdout+r.stderr,re,msg)};
const rd=(dir,f)=>fs.readFileSync(path.join(dir,f),'utf8');
const wr=(dir,f,t)=>{fs.mkdirSync(path.dirname(path.join(dir,f)),{recursive:true});fs.writeFileSync(path.join(dir,f),t)};
const sha=t=>createHash('sha256').update(t).digest('hex');
const git=(dir,...args)=>{const r=spawnSync('git',['-c','user.name=Test','-c','user.email=test@test','-c','commit.gpgsign=false',...args],{cwd:dir,encoding:'utf8'});if(r.status!==0)throw Error(`git ${args.join(' ')}: ${r.stderr}`);return r.stdout.trim()};
function test(name,fn){fn();passed.push(name)}
async function asyncTest(name,fn){await fn();passed.push(name)}
const lib=await import(new URL('./lib.mjs',import.meta.url));
const {checkReceipt,checkDesignReceipt}=await import(new URL('./receipts.mjs',import.meta.url));
const {loadEvidence}=await import(new URL('./evidence.mjs',import.meta.url));
const {verifyCapture}=await import(new URL('./screenshots.mjs',import.meta.url));
const sectionsLib=await import(new URL('../src/lib/sections.mjs',import.meta.url));const {splitSections,faqEntries,jsonLd}=sectionsLib;
const navLib=await import(new URL('../src/lib/nav.mjs',import.meta.url));
const designLib=await import(new URL('../src/lib/design.mjs',import.meta.url));const {resolveDesign,designVars,heroVariantFor}=designLib;
const factsLib=await import(new URL('../src/lib/facts.mjs',import.meta.url));const {applyFacts}=factsLib;
const {artifactId}=await import(new URL('../src/lib/site-config.mjs',import.meta.url));
const {checkRedirects,compileRedirects}=await import(new URL('./redirects.mjs',import.meta.url));
const {importMeasurement}=await import(new URL('./import-measurements.mjs',import.meta.url));
const {compare}=await import(new URL('./compare-measurements.mjs',import.meta.url));

// Test records declare support for every task of the example site; dedicated tests narrow this.
const DEFAULT_SUPPORTS=[...[0,1,6,7].map(n=>`site/${n}`),...['home','es--home','ar--home'].flatMap(k=>[2,3,4,5,8].map(n=>`${k}/${n}`)),...['about','es--about','ar--about'].flatMap(k=>[4,5].map(n=>`${k}/${n}`))];
function addEvidence(dir,id='E-001',extra={}){
  const snap=`snapshots/${id}.html`;const body=`<html><body>${'Observed SERP snapshot for the canonical query. '.repeat(8)}</body></html>`;
  wr(dir,`${RUN}/evidence/${snap}`,body);
  const rec={id,type:'primary',source:'https://developers.google.com/search/docs',retrievedAt:new Date(Date.now()-864e5).toISOString(),confidence:'confirmed',limitations:'Snapshot of one page; does not establish ranking order.',snapshot:snap,sha256:sha(body),supports:DEFAULT_SUPPORTS,...extra};
  fs.appendFileSync(path.join(dir,RUN,'evidence/evidence.jsonl'),JSON.stringify(rec)+'\n');return rec;
}
const evCounters=new Map();
/** Complete a receipt with a distinct, registered evidence record per section (one record cannot carry a whole phase). */
function completeReceipt(dir,file){
  const ids=[];
  let t=rd(dir,file).replace('status: not-started','status: complete').replace('date: null','date: '+new Date().toISOString().slice(0,10));
  t=t.replace(/^NOT_[A-Z]+ — (.*)$/gm,(m,rest)=>{const n=(evCounters.get(dir)??200)+1;evCounters.set(dir,n);const id=`E-${n}`;ids.push(id);return `Recorded: ${rest} [${id}]`}).replace(/^Publishable: no.*$/m,'Publishable: yes');
  wr(dir,file,t);for(const id of ids)addEvidence(dir,id);
}

// ---------------------------------------------------------------- scaffolding
test('scaffold preserves edited receipts and writes no early page body',()=>{
  const d=sandbox();const receipt=`${RUN}/site/phase-0-exit.md`;const marked=rd(d,receipt)+'\nResearch notes in progress\n';wr(d,receipt,marked);
  ok(run(d,'new-site',['example','--evidence-only']),'evidence-only scaffold');assert.equal(rd(d,receipt),marked);
  ok(run(d,'new-site',['fresh-system','Fresh System']),'new site');
  assert.equal(fs.existsSync(path.join(d,'src/content/pages/fresh-system/en/home.md')),false,'new site must not pre-write Phase 4 content');
  assert.match(rd(d,'projects/fresh-system/runs/'+fs.readdirSync(path.join(d,'projects/fresh-system/runs'))[0]+'/pages/home/phase-2-exit.md'),/^page: "\/"$/m,'page receipts carry their route');
  ok(run(d,'validate-source',['example']),'site isolation: example still validates');
});
test('draft permits planned routes; strict does not',()=>{
  const d=sandbox();ok(run(d,'new-site',['fresh-system','Fresh System']),'scaffold');
  wr(d,'src/content/pages/fresh-system/en/home.md',`---\nsite: fresh-system\nlocale: en\npath: /\ntranslationKey: home\ntitle: Fresh System\ndescription: Draft fixture.\nhero: Fresh System\nrole: hub\nparent: null\ncanonicalQuery: fresh system\nstatus: draft\nnavOrder: 0\n---\n[Planned page](/future/)\n`);
  const tf='projects/fresh-system/site-tree.json';const tree=JSON.parse(rd(d,tf));tree.pages.push({translationKey:'future',path:'/future/',locale:'en',role:'spoke',parent:'/',canonicalQuery:'future system page',contentFile:'src/content/pages/fresh-system/en/future.md'});wr(d,tf,JSON.stringify(tree));
  ok(run(d,'validate-source',['fresh-system','--draft']),'draft');
  fails(run(d,'validate-source',['fresh-system']),/site-tree route pending content \/future\//,'strict');
});

// ---------------------------------------------------------------- translations + parser
test('stale translation, missing locale and cross-language links fail',()=>{
  let d=sandbox();fs.appendFileSync(path.join(d,'src/content/pages/example/en/home.md'),'Changed source');fails(run(d,'validate-source',['example']),/stale translation/,'stale');
  d=sandbox();const tf=`${RUN}/../../site-tree.json`;
  wr(d,'src/content/pages/example/ar/about.md',rd(d,'src/content/pages/example/ar/about.md').replace('translationKey: about','translationKey: isolated'));
  const tree=JSON.parse(rd(d,'projects/example/site-tree.json'));tree.pages.find(p=>p.locale==='ar'&&p.translationKey==='about').translationKey='isolated';wr(d,'projects/example/site-tree.json',JSON.stringify(tree));
  fails(run(d,'validate-source',['example']),/missing ar translation/,'missing ar');
  d=sandbox();fs.appendFileSync(path.join(d,'src/content/pages/example/es/home.md'),'[English](/about/)');fails(run(d,'validate-source',['example']),/wrong-language link/,'cross-language');
});
test('T5: validator reads YAML exactly like Astro (block scalars stale v2 translations)',()=>{
  const d=sandbox();const en='src/content/pages/example/en/home.md';
  wr(d,en,rd(d,en).replace(/^hero: .*$/m,'hero: >\n  Original hero'));
  for(const l of ['es','ar']){const f=`src/content/pages/example/${l}/home.md`;wr(d,f,rd(d,f).replace(/^sourceHash: .*$/m,'sourceHash: '+'0'.repeat(64)+'\nsourceHashVersion: 2'))}
  const expected=(run(d,'validate-source',['example']).stderr.match(/review against ([a-f0-9]{64})/)||[])[1];assert.ok(expected,'expected hash reported');
  for(const l of ['es','ar']){const f=`src/content/pages/example/${l}/home.md`;wr(d,f,rd(d,f).replace('0'.repeat(64),expected))}
  ok(run(d,'validate-source',['example']),'fresh v2 translations');
  wr(d,en,rd(d,en).replace('  Original hero','  Completely changed hero'));
  fails(run(d,'validate-source',['example']),/stale translation/,'hero change must stale translations');
});
test('B0: UTF-8 BOM content parses',()=>{
  const d=sandbox();const f='src/content/pages/example/en/about.md';wr(d,f,'﻿'+rd(d,f));ok(run(d,'validate-source',['example']),'BOM file');
});

// ---------------------------------------------------------------- site tree + link graph
test('T4: site-tree must agree with frontmatter',()=>{
  const d=sandbox();const tree=JSON.parse(rd(d,'projects/example/site-tree.json'));tree.pages.find(p=>p.locale==='en'&&p.path==='/about/').role='pillar';wr(d,'projects/example/site-tree.json',JSON.stringify(tree));
  fails(run(d,'validate-source',['example']),/frontmatter role="utility" disagrees with site-tree.json "pillar"/,'tree drift');
});
function graphSite(d,{hubLinksPillar=false,siblingLink=true,orphan=false,extraBody=''}={}){
  const site=JSON.parse(rd(d,'sites/example/site.config.json'));site.i18n.scope='priority';wr(d,'sites/example/site.config.json',JSON.stringify(site));
  const tree=JSON.parse(rd(d,'projects/example/site-tree.json'));
  const fm=(p,k,role,parent,body)=>`---\nsite: example\nlocale: en\npath: ${p}\ntranslationKey: ${k}\ntitle: ${k} title\ndescription: ${k} description\nhero: ${k} hero\nrole: ${role}\nparent: ${parent}\ncanonicalQuery: ${k} query\nstatus: draft\nnavOrder: 95\n---\n${body}\n`;
  const pages=[['p','/p/','pillar','/','[home](/) [spoke a](/p/a/) [spoke b](/p/b/)'],['a','/p/a/','spoke','/p/','[pillar](/p/) [home](/)'+(siblingLink?' [sibling](/p/b/)':'')+extraBody],['b','/p/b/','spoke','/p/','[pillar](/p/) [home](/)']];
  if(orphan)pages.push(['c','/p/c/','spoke','/p/','[pillar](/p/) [home](/)']);
  for(const [k,p,role,parent,body] of pages){wr(d,`src/content/pages/example/en/${k}.md`,fm(p,k,role,parent,body));tree.pages.push({translationKey:k,path:p,locale:'en',role,parent,canonicalQuery:`${k} query`,contentFile:`src/content/pages/example/en/${k}.md`})}
  wr(d,'projects/example/site-tree.json',JSON.stringify(tree));
  if(hubLinksPillar){const f='src/content/pages/example/en/home.md';wr(d,f,rd(d,f)+'\nSee [the pillar](/p/).\n');
    const h=sha(rd(d,f).replaceAll('\r\n','\n'));for(const l of ['es','ar']){const g=`src/content/pages/example/${l}/home.md`;wr(d,g,rd(d,g).replace(/^sourceHash: .*$/m,'sourceHash: '+h))}}
}
test('T3: sibling-spoke links, missing hub→pillar links and orphans fail',()=>{
  let d=sandbox();graphSite(d);const r=run(d,'validate-source',['example']);
  fails(r,/spoke links sibling spoke \/p\/b\//,'sibling spoke');assert.match(r.stderr,/hub does not link its pillar \/p\//);
  d=sandbox();graphSite(d,{siblingLink:false});ok(run(d,'validate-source',['example','--draft']),'draft tolerates an unfinished graph');
  d=sandbox();graphSite(d,{hubLinksPillar:true,siblingLink:false,orphan:true});fails(run(d,'validate-source',['example']),/pillar does not link its spoke \/p\/c\//,'pillar must link every spoke');
  d=sandbox();graphSite(d,{hubLinksPillar:true,siblingLink:false});ok(run(d,'validate-source',['example']),'a correct graph passes');
});
test('T10: placeholder, relative and broken same-origin links fail',()=>{
  for(const [body,re] of [[' [Download](#)',/placeholder link/],[' [rel](p/b/)',/relative link/],[' [abs](https://example.invalid/nope/)',/unresolved internal link \/nope\//],[' <a href="/nope/">raw</a>',/unresolved internal link \/nope\//]]){
    const d=sandbox();graphSite(d,{hubLinksPillar:true,siblingLink:false,extraBody:body});fails(run(d,'validate-source',['example']),re,body);
  }
});
test('T11: route bans are per-site configuration, not engine rules',()=>{
  const d=sandbox();const site=JSON.parse(rd(d,'sites/example/site.config.json'));site.routing={forbiddenPathPatterns:['^/about/$']};wr(d,'sites/example/site.config.json',JSON.stringify(site));
  fails(run(d,'validate-source',['example']),/forbiddenPathPatterns/,'configured ban');
  assert.doesNotMatch(rd(ROOT,'scripts/validate-source.mjs'),/alternatives/,'no niche rule hardcoded');
});
test('T6: production cannot be approved by env var or config flag',()=>{
  const d=sandbox();const site=JSON.parse(rd(d,'sites/example/site.config.json'));site.production=true;site.approval={approved:true,commit:'abc'};wr(d,'sites/example/site.config.json',JSON.stringify(site));
  fails(run(d,'validate-source',['example'],{OWNER_APPROVED_COMMIT:'anything'}),/approval\.ownerKey/,'env ignored');
});

// ---------------------------------------------------------------- receipts + evidence
test('T1/T7/T8: receipts need resolvable evidence and unambiguous verdicts',()=>{
  const template=rd(ROOT,'workflow/templates/phase-0-exit.md');
  const naked=template.replace('status: not-started','status: complete').replace('date: null','date: 2026-11-01').replace(/^NOT_[A-Z]+ — .*$/gm,'Evidence file: https://example.com/x');
  assert.match(checkReceipt({text:naked,template,phase:0}).problems.join('\n'),/cites no evidence ID/,'naked URL rejected');
  const cited=naked.replaceAll('Evidence file: https://example.com/x','Measured result [E-001]');
  assert.match(checkReceipt({text:cited,template,phase:0}).problems.join('\n'),/unknown evidence E-001/,'unknown ID rejected');
  assert.deepEqual(checkReceipt({text:cited,template,phase:0,records:new Map([['E-001',{}]])}).problems,[],'resolvable IDs accepted');
  const t8=rd(ROOT,'workflow/templates/phase-8-exit.md');
  const p8=t8.replace('status: not-started','status: complete').replace('date: null','date: 2026-11-01').replace('page: null','page: "/"').replace(/^NOT_[A-Z]+ — .*$/gm,'PASS — shown work [E-001]').replace(/^Publishable: no.*$/m,'Publishable: no — Gate 7 failed\nPublishable: yes');
  assert.match(checkReceipt({text:p8,template:t8,phase:8,route:'/',records:new Map([['E-001',{}]])}).problems.join('\n'),/exactly one "Publishable: yes"/,'contradictory verdict');
  const p8fail=p8.replace('Publishable: no — Gate 7 failed\n','').replace('PASS — shown work [E-001]','PASS — looked fine [E-001]\nFAIL — 6-word match found');
  assert.match(checkReceipt({text:p8fail,template:t8,phase:8,route:'/',records:new Map([['E-001',{}]])}).problems.join('\n'),/contains a FAIL line/,'gate FAIL line');
  const exit=rd(ROOT,'workflow/templates/design-exit.md').replace('STATUS: not-started','STATUS: complete').replaceAll('NOT_TESTED','yes');
  assert.match(checkDesignReceipt(exit,{requireVerdict:true}).join('\n'),/Visual review verdict: not-started/,'design verdict');
});
test('evidence registry rejects placeholders, tampering, future dates and missing limitations',()=>{
  const d=sandbox();addEvidence(d,'E-001');
  addEvidence(d,'E-002',{source:'https://example.com/fake'});
  const rec=addEvidence(d,'E-003');fs.appendFileSync(path.join(d,RUN,'evidence',rec.snapshot),'tampered');
  addEvidence(d,'E-004',{retrievedAt:new Date(Date.now()+864e6).toISOString()});
  addEvidence(d,'E-005',{limitations:''});
  const {records,problems}=loadEvidence(path.join(d,RUN));const all=problems.join('\n');
  assert.ok(records.has('E-001'));assert.doesNotMatch(all,/E-001/);
  for(const [id,re] of [['E-002',/reserved\/placeholder/],['E-003',/sha256 does not match/],['E-004',/future/],['E-005',/limitations/]])assert.match(all,new RegExp(`${id}[^\n]*${re.source}`),id);
});

// ---------------------------------------------------------------- git chronology
test('T1/T2: pipeline acceptance needs Git, real evidence and commit-ordered artifacts',()=>{
  const d=sandbox();addEvidence(d,'E-001');
  const p0=`${RUN}/site/phase-0-exit.md`,p1=`${RUN}/site/phase-1-exit.md`;
  wr(d,p0,rd(d,p0).replace('status: not-started','status: complete').replace('date: null','date: 2026-11-09').replace(/^NOT_[A-Z]+ — .*$/gm,'Evidence file: https://example.com/x'));
  fails(run(d,'pipeline',['example','accept','site/0']),/cites no evidence ID/,'naked URL receipt');
  wr(d,p0,rd(ROOT,'workflow/templates/phase-0-exit.md'));completeReceipt(d,p0);completeReceipt(d,p1);
  fails(run(d,'pipeline',['example','accept','site/0']),/requires a Git repository/,'no git');
  git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','both receipts at once');
  ok(run(d,'pipeline',['example','accept','site/0']),'accept site/0');
  fails(run(d,'pipeline',['example','accept','site/1']),/Chronology violation/,'artifact committed before its dependency was accepted');
  const later=new Date(Date.now()+60000);fs.utimesSync(path.join(d,p1),later,later);
  fails(run(d,'pipeline',['example','accept','site/1']),/Chronology violation/,'touch does not change history');
  // Editing a receipt that was already complete before its dependency's acceptance does not launder it.
  fs.appendFileSync(path.join(d,p1),'\nRevised after Phase 0 acceptance [E-001]\n');git(d,'add','-A');git(d,'commit','-qm','edit pre-completed phase 1');
  fails(run(d,'pipeline',['example','accept','site/1']),/Chronology violation/,'a later edit does not move the completion date');
  // The honest path: revert it to the template and genuinely finish it after Phase 0 was accepted.
  wr(d,p1,rd(ROOT,'workflow/templates/phase-1-exit.md'));git(d,'add','-A');git(d,'commit','-qm','reset phase 1 to template');
  completeReceipt(d,p1);
  fails(run(d,'pipeline',['example','accept','site/1']),/Commit the task artifacts/,'uncommitted artifact');
  git(d,'add','-A');git(d,'commit','-qm','phase 1 completed after phase 0 acceptance');
  ok(run(d,'pipeline',['example','accept','site/1']),'accept site/1');
  // Revision: upstream work is revised and re-accepted; an already-accepted downstream task may be re-accepted only after
  // genuinely new work on its own outputs is committed past that re-acceptance (logged git+revision), never on stale files.
  git(d,'add','-A');git(d,'commit','-qm','record acceptances');
  fs.appendFileSync(path.join(d,p0),'\nRevised Phase 0 [E-001]\n');fs.appendFileSync(path.join(d,p1),'\nRevised Phase 1 together with Phase 0 [E-001]\n');git(d,'add','-A');git(d,'commit','-qm','revise phases 0 and 1 together');
  ok(run(d,'pipeline',['example','accept','site/0']),'re-accept revised site/0');
  fails(run(d,'pipeline',['example','accept','site/1']),/Chronology violation/,'downstream revised in the same commit as the upstream: no new work after re-acceptance');
  git(d,'add','-A');git(d,'commit','-qm','record re-acceptance');fs.appendFileSync(path.join(d,p1),'\nRe-reviewed after the Phase 0 revision was accepted [E-001]\n');git(d,'add','-A');git(d,'commit','-qm','revise phase 1 after re-acceptance');
  ok(run(d,'pipeline',['example','accept','site/1']),'re-accept revised site/1 with new work');
  const rev=rd(d,`${RUN}/transitions.jsonl`).trim().split('\n').map(JSON.parse).filter(x=>x.task==='site/1').pop();assert.equal(rev.chronology,'git+revision','revision is recorded');assert.ok(rev.revision.files.length>0);
  fails(run(d,'pipeline',['example','accept','home/3']),/Next permitted task: home\/2/,'phase order');
  fs.appendFileSync(path.join(d,RUN,'evidence/snapshots/E-001.html'),'changed');
  const status=JSON.parse(run(d,'pipeline',['example','next']).stdout);assert.equal(status.accepted,0,'changed evidence invalidates acceptance');
});

// ---------------------------------------------------------------- screenshots + sections
test('T9: hand-made PNGs and stale captures are rejected',()=>{
  const d=sandbox();const shots=path.join(d,'shots');fs.mkdirSync(shots);const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),Buffer.alloc(32)]);
  fs.writeFileSync(path.join(shots,'desktop.png'),png);fs.writeFileSync(path.join(shots,'mobile.png'),png);
  const cwd=process.cwd();process.chdir(d);
  try{
    assert.match(verifyCapture(shots,'example','/').join('\n'),/capture\.json missing/,'no manifest');
    wr(d,'dist/example/index.html','<html>built</html>');
    fs.writeFileSync(path.join(shots,'capture.json'),JSON.stringify({tool:'scripts/capture-screenshots.mjs',site:'example',route:'/',capturedAt:new Date().toISOString(),build:{sha256:'0'.repeat(64)},viewports:{desktop:{width:1440,sha256:sha(png)},mobile:{width:390,sha256:sha(png)}}}));
    const all=verifyCapture(shots,'example','/').join('\n');
    assert.match(all,/different build/,'stale build');assert.match(all,/not a valid PNG/,'magic bytes alone');
  }finally{process.chdir(cwd)}
});
test('B1/B2: section plans match H2 text exactly after entity decoding',()=>{
  const html='<p>i</p><h2 id="a">Use it for any site type</h2><p>x</p><h2 id="b">Q&#x26;A for teams</h2><p>y</p>';
  assert.match(splitSections(html,{status:'draft',sections:[{heading:'Use',composition:'prose'},{heading:'Q&A for teams',composition:'faq'}]}).problems.join('\n'),/does not equal/,'substring rejected');
  assert.deepEqual(splitSections(html,{status:'draft',sections:[{heading:'Use it for any site type',composition:'prose'},{heading:'Q&A for teams',composition:'faq'}]}).problems,[],'escaped & accepted');
});

// ---------------------------------------------------------------- P1: lint, facts, page types, schema, design, i18n
const fmPage=(over={})=>{const d={site:'example',locale:'en',path:'/x/',translationKey:'x',title:'X title',description:'X description',hero:'X hero',role:'utility',parent:null,canonicalQuery:'x query',status:'draft',navOrder:95,...over};
  return '---\n'+Object.entries(d).map(([k,v])=>`${k}: ${typeof v==='object'&&v!==null?JSON.stringify(v):v===null?'null':v}`).join('\n')+'\n---\n';};
function addPage(d,over,body,key='x'){
  const site=JSON.parse(rd(d,'sites/example/site.config.json'));site.i18n.scope='priority';wr(d,'sites/example/site.config.json',JSON.stringify(site));
  wr(d,`src/content/pages/example/en/${key}.md`,fmPage({translationKey:key,path:`/${key}/`,...over})+body+'\n[home](/)\n');
  const tree=JSON.parse(rd(d,'projects/example/site-tree.json'));const m={...{role:'utility',parent:null,canonicalQuery:'x query'},...over};
  tree.pages.push({translationKey:key,path:over.path||`/${key}/`,locale:'en',role:m.role,parent:m.parent,canonicalQuery:m.canonicalQuery,contentFile:`src/content/pages/example/en/${key}.md`});wr(d,'projects/example/site-tree.json',JSON.stringify(tree));
}
const setSite=(d,fn)=>{const s=JSON.parse(rd(d,'sites/example/site.config.json'));fn(s);wr(d,'sites/example/site.config.json',JSON.stringify(s))};
const setFacts=(d,facts)=>wr(d,'projects/example/facts.json',JSON.stringify({schemaVersion:1,status:'current',facts}));
test('content lint: "unofficial" fails on third-party-brand network pages; reviewed exceptions are explicit',()=>{
  let d=sandbox();setSite(d,s=>{s.voice={track:'download',thirdPartyBrand:true}});
  const f='src/content/pages/example/en/home.md';const h0=rd(d,f);wr(d,f,h0+'\nThe unofficial build lives here.\n');
  const h=sha(rd(d,f).replaceAll('\r\n','\n'));for(const l of ['es','ar']){const g=`src/content/pages/example/${l}/home.md`;wr(d,g,rd(d,g).replace(/^sourceHash: .*$/m,'sourceHash: '+h))}
  fails(run(d,'validate-source',['example']),/\[unofficial\]/,'unofficial');
  d=sandbox();setSite(d,s=>{s.voice={track:'editorial',thirdPartyBrand:false}});const lint=run(d,'lint-content',['example']);ok(lint,'own-brand site');
  d=sandbox();setSite(d,s=>{delete s.voice});fails(run(d,'validate-source',['example']),/declare voice\.track/,'voice must be declared');
});
test('single-source facts: raw values and non-owner tokens fail; owner tokens render',()=>{
  let d=sandbox();addEvidence(d,'E-001');setFacts(d,{current_version:{value:'3.4.5',owner:'x',evidence:'E-001',label:{en:'Version'}}});
  addPage(d,{},'Current release {{fact:current_version}}.');ok(run(d,'validate-source',['example']),'owner token');
  d=sandbox();addEvidence(d,'E-001');setFacts(d,{current_version:{value:'3.4.5',owner:'x',evidence:'E-001'}});addPage(d,{},'Current release 3.4.5.');
  fails(run(d,'validate-source',['example']),/raw value "3\.4\.5"/,'raw value');
  d=sandbox();addEvidence(d,'E-001');setFacts(d,{current_version:{value:'3.4.5',owner:'home',evidence:'E-001'}});addPage(d,{},'Release {{fact:current_version}}.');
  fails(run(d,'validate-source',['example']),/only its owner page \(home\)/,'non-owner token');
  d=sandbox();addEvidence(d,'E-001');setFacts(d,{current_version:{value:'3.4.5',owner:'home',evidence:'E-001'}});addPage(d,{},'Build 3.4.5 added the map. <!-- fact-allow: current_version — historical build number, not the current release -->');
  let r=run(d,'validate-source',['example']);ok(r,'reviewed historical exception');assert.match(r.stderr,/raw values of fact current_version allowed in body \(reviewed exception/);
  d=sandbox();addEvidence(d,'E-001');setFacts(d,{current_version:{value:'3.4.5',owner:'home',evidence:'E-001'}});addPage(d,{},'Build 3.4.5. <!-- fact-allow: current_version — x -->');
  fails(run(d,'validate-source',['example']),/raw value "3\.4\.5"/,'exception needs a real reason');
  d=sandbox();setFacts(d,{current_version:{value:'3.4.5',owner:'x',evidence:'E-404'}});addPage(d,{},'Release {{fact:current_version}}.');
  fails(run(d,'validate-source',['example']),/not in the current run's evidence registry/,'fact evidence must resolve');
});
test('page types: download/tool anatomy, doorway CTA and review-schema guard',()=>{
  let d=sandbox();addPage(d,{pageType:'download'},'Body.');fails(run(d,'validate-source',['example']),/needs a facts-table centerpiece and a primaryAction/,'download anatomy');
  d=sandbox();addEvidence(d,'E-001');setFacts(d,{current_version:{value:'3.4.5',owner:'x',evidence:'E-001'}});
  addPage(d,{pageType:'download',centerpiece:{type:'facts',facts:['current_version']},primaryAction:{label:'Get it',href:'/'}},'Body.');
  fails(run(d,'validate-source',['example']),/doorway pattern/,'CTA to generic parent');
  d=sandbox();addPage(d,{pageType:'tool',centerpiece:{type:'tool',tool:'solver'}},'Body.');fails(run(d,'validate-source',['example']),/src\/tools\/example\/solver\.html is missing/,'tool file');
  wr(d,'src/tools/example/solver.html','<form><label>Input <input name="n"></label><button>Solve</button><output></output></form>');ok(run(d,'validate-source',['example']),'tool present');
  d=sandbox();addPage(d,{structuredData:[{'@type':'SoftwareApplication',name:'X',aggregateRating:{'@type':'AggregateRating',ratingValue:'4.8',ratingCount:'1200'}}]},'Body.');
  fails(run(d,'validate-source',['example']),/never fabricate aggregateRating/,'rating without evidence');
});
test('locales need native navigation labels; Design Profile conflicts are reported',()=>{
  let d=sandbox();setSite(d,s=>{delete s.i18n.locales[2].navLabel});fails(run(d,'validate-source',['example']),/locale ar needs a native "navLabel"/,'labels');
  d=sandbox();const dp=JSON.parse(rd(d,'projects/example/design/design-profile.json'));Object.assign(dp,{status:'complete',source:'brand guide [E-001]',font:{family:'Georgia, serif',loadedByFramework:false}});dp.color.accent='#aa0000';wr(d,'projects/example/design/design-profile.json',JSON.stringify(dp));
  const r=run(d,'validate-source',['example']);ok(r,'complete profile');assert.match(r.stderr,/differs from the completed Design Profile \(accent\)/,'conflict warning');
});
test('design tokens, facts and FAQ schema come from data, not hardcoded values',()=>{
  const d=sandbox();const cwd=process.cwd();process.chdir(d);
  try{
    const dp=JSON.parse(rd(d,'projects/example/design/design-profile.json'));Object.assign(dp,{status:'complete',font:{family:'Georgia, serif'}});dp.color.accent='#aa0000';dp.scale.h1=[60,44,30];wr(d,'projects/example/design/design-profile.json',JSON.stringify(dp));
    const vars=designVars(resolveDesign({key:'example',design:{accent:'#2457f5',font:'system-ui'}}));
    assert.match(vars,/--accent:#aa0000/);assert.match(vars,/--font:Georgia, serif/);assert.match(vars,/--h1-d:3\.75rem/);
  }finally{process.chdir(cwd)}
  assert.equal(applyFacts('v{{fact:a}}',{a:{value:'1.2.3'}}),'v1.2.3');assert.throws(()=>applyFacts('{{fact:missing}}',{}),/Unknown fact token/);
  assert.deepEqual(faqEntries('<h2>FAQ</h2><h3>Is it free?</h3><p>Yes &amp; open.</p><h3>Empty?</h3>'),[{question:'Is it free?',answer:'Yes & open.'}]);
  assert.doesNotMatch(jsonLd({a:'</script><script>x'}),/<\/script>/);
});
test('artifactId comes from translationKey (ASCII, stable across slug changes)',()=>{
  const s={defaultLocale:'en'};
  assert.equal(artifactId({translationKey:'about',path:'/البنية/',locale:'ar'},s),'ar--about');assert.equal(artifactId({translationKey:'home',path:'/',locale:'en'},s),'home');
});

// ---------------------------------------------------------------- P2: lock, redirects, budgets, packaging, smoke
test('acceptance lock: live holder blocks, dead holder needs --break-lock',()=>{
  const d=sandbox();const lock=path.join(d,RUN,'.pipeline.lock');
  fs.writeFileSync(lock,JSON.stringify({pid:process.pid,host:os.hostname(),startedAt:new Date().toISOString(),task:'site/0'}));
  fails(run(d,'pipeline',['example','accept','site/0']),/Run is locked by pid/,'live lock');
  const dead=spawnSync(process.execPath,['-e','console.log(process.pid)'],{encoding:'utf8'}).stdout.trim();
  fs.writeFileSync(lock,JSON.stringify({pid:Number(dead),host:os.hostname(),startedAt:new Date().toISOString(),task:'site/0'}));
  fails(run(d,'pipeline',['example','accept','site/0']),/Stale lock .* --break-lock/,'stale lock reported, not removed');
  assert.ok(fs.existsSync(lock),'stale lock kept without --break-lock');
  const r=run(d,'pipeline',['example','accept','site/0','--break-lock']);
  assert.doesNotMatch(r.stderr,/Run is locked|Stale lock/,'lock removed, normal validation runs');assert.match(r.stderr,/not acceptable/);
  assert.equal(fs.existsSync(lock),false,'lock released on exit');
});
test('redirects: loops, chains, shadowed routes and unresolved targets fail; providers get native rules',()=>{
  const routes=new Set(['/','/about/','/es/']);const origin='https://example.invalid';
  const p=x=>checkRedirects(x,{routes,origin}).problems.join('\n');
  assert.match(p([{from:'/a/',to:'/b/',reason:'r'},{from:'/b/',to:'/a/',reason:'r'}]),/redirect loop/);
  assert.match(p([{from:'/a/',to:'/b/',reason:'r'},{from:'/b/',to:'/about/',reason:'r'}]),/redirect chain: \/a\/ → \/b\/ → \/about\//);
  assert.match(p([{from:'/about/',to:'/',reason:'r'}]),/would shadow published content/);
  assert.match(p([{from:'/x/',to:'/nowhere/',reason:'r'}]),/not a built route/);
  assert.match(p([{from:'/x/',to:'/about/'}]),/record the reason/);
  const {rules}=checkRedirects([{from:'/old-about/',to:'/about/',status:301,reason:'renamed'}],{routes,origin});
  assert.equal(compileRedirects(rules,'cloudflare-pages',origin),'/old-about/ /about/ 301\n');
  assert.match(compileRedirects(rules,'hostinger',origin),/RedirectMatch 301 \^\/old-about\/\$ https:\/\/example\.invalid\/about\//);
  assert.deepEqual(compileRedirects(rules,'vercel',origin),[{source:'/old-about/',destination:'/about/',statusCode:301}]);
  const d=sandbox();wr(d,'projects/example/redirects.json',JSON.stringify({schemaVersion:1,redirects:[{from:'/a/',to:'/b/',reason:'r'},{from:'/b/',to:'/a/',reason:'r'}]}));
  fails(run(d,'validate-source',['example']),/redirect loop/,'validate-source runs redirect checks');
});
let built=null;
test('built output: budgets, third-party requests and image dimensions; packaging refuses stale or draft builds',()=>{
  const d=sandbox();built=d;
  wr(d,'projects/example/redirects.json',JSON.stringify({schemaVersion:1,redirects:[{from:'/old-about/',to:'/about/',status:301,reason:'renamed in Phase 1'}]}));
  ok(run(d,'run-astro',['build','example']),'strict build');ok(run(d,'validate-dist',['example']),'clean dist');
  const index=path.join(d,'dist/example/index.html');const clean=fs.readFileSync(index,'utf8');
  fs.writeFileSync(index,clean.replace('</body>','<script src="https://cdn.tracker.example/t.js"></script><img src="/a.png" alt=""></body>'));
  const r=run(d,'validate-dist',['example']);fails(r,/third-party request to https:\/\/cdn\.tracker\.example/,'third-party');assert.match(r.stderr,/<img> without width\/height/);
  fs.writeFileSync(index,clean.replace('</body>','<script>console.log(1)</script></body>'));fails(run(d,'validate-dist',['example']),/js \d+ bytes exceeds budget 0/,'js budget');
  fs.writeFileSync(index,clean);
  const f='src/content/pages/example/en/about.md';const before=rd(d,f);wr(d,f,before+'\nChanged after build.\n');
  fails(run(d,'package-deploy',['example','cloudflare-pages']),/dist is stale/,'stale dist');wr(d,f,before);
  ok(run(d,'run-astro',['build','example','--draft']),'draft build');fails(run(d,'package-deploy',['example','cloudflare-pages']),/draft build/,'draft dist');
  ok(run(d,'run-astro',['build','example']),'strict rebuild');ok(run(d,'package-deploy',['example','cloudflare-pages']),'package');
  const pkgDir=path.join(d,'deploy/packages/example');const pkg=path.join(pkgDir,fs.readdirSync(pkgDir)[0]);
  assert.equal(fs.readFileSync(path.join(pkg,'_redirects'),'utf8'),'/old-about/ /about/ 301\n');
  const m=JSON.parse(fs.readFileSync(path.join(pkg,'deployment-manifest.json'),'utf8'));
  const sbom=JSON.parse(fs.readFileSync(path.join(pkg,'sbom.cdx.json'),'utf8'));assert.equal(sbom.bomFormat,'CycloneDX');assert.ok(sbom.components.some(c=>c.purl.startsWith('pkg:npm/astro@')),'SBOM lists astro');
  assert.ok(m.files.some(f=>f.path==='sbom.cdx.json'),'SBOM is checksummed in the manifest');
  assert.match(m.source.digest,/^[a-f0-9]{64}$/);assert.equal(m.build.mode,'strict');assert.equal(m.headers['X-Robots-Tag'],'noindex, nofollow, noarchive');
  built={d,pkg};
});
await asyncTest('smoke check: served site matches the approved package; tampering is caught',async()=>{
  const {d,pkg}=built;
  const headers=Object.fromEntries(fs.readFileSync(path.join(pkg,'_headers'),'utf8').split('\n').slice(1).filter(Boolean).map(l=>l.trim().split(/:\s+/)));
  const redirects=fs.readFileSync(path.join(pkg,'_redirects'),'utf8').split('\n').filter(Boolean).map(l=>l.split(' '));
  let tamper=false;
  const server=http.createServer((req,res)=>{
    const p=decodeURIComponent(new URL(req.url,'http://x').pathname);const r=redirects.find(x=>x[0]===p);
    if(r){res.writeHead(Number(r[2]),{location:r[1]});return res.end()}
    let file=path.join(pkg,p);if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
    if(!fs.existsSync(file)){res.writeHead(404,headers);return res.end('missing')}
    let body=fs.readFileSync(file);if(tamper&&p==='/')body=Buffer.concat([body,Buffer.from('<!-- injected -->')]);
    res.writeHead(200,headers);res.end(body);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
  const smoke=()=>new Promise(resolve=>{const c=spawn(process.execPath,['scripts/smoke-check.mjs','example',base,'--package',pkg],{cwd:d});let out='';c.stdout.on('data',x=>out+=x);c.stderr.on('data',x=>out+=x);c.on('exit',code=>resolve({code,out}))});
  try{
    let r=await smoke();assert.equal(r.code,0,r.out);assert.match(r.out,/SMOKE PASS/);
    tamper=true;r=await smoke();assert.notEqual(r.code,0);assert.match(r.out,/FAIL \/ — served bytes match package/);
  }finally{server.close()}
});

// ---------------------------------------------------------------- backlog SYS-001/003/005/009/011/013
test('SYS-001: record schemas give field-level errors and enforce versions',()=>{
  let d=sandbox();setSite(d,s=>{s.approval.ownerKy='typo';s.origin='http://insecure.example'});
  const r=run(d,'validate-source',['example']);fails(r,/site\.config\.json: approval — Unrecognized key/,'unknown key');assert.match(r.stderr,/site\.config\.json: origin/);
  d=sandbox();const tree=JSON.parse(rd(d,'projects/example/site-tree.json'));tree.schemaVersion=9;wr(d,'projects/example/site-tree.json',JSON.stringify(tree));
  fails(run(d,'validate-source',['example']),/schemaVersion 9 is newer/,'future version');
  d=sandbox();wr(d,'projects/example/facts.json',JSON.stringify({status:'current',facts:{BadKey:{value:'1',owner:'home',evidence:'E-1'}}}));
  fails(run(d,'validate-source',['example']),/facts\.json: facts\.BadKey/,'fact key format');
});
test('SYS-003: upstream decisions are fingerprinted; transition history is append-only',()=>{
  const d=sandbox();addEvidence(d,'E-001');const p0=`${RUN}/site/phase-0-exit.md`;wr(d,p0,rd(ROOT,'workflow/templates/phase-0-exit.md'));completeReceipt(d,p0);
  git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','phase 0');ok(run(d,'pipeline',['example','accept','site/0']),'accept');
  git(d,'add','-A');git(d,'commit','-qm','journal');
  setSite(d,s=>{s.description='Changed positioning after acceptance.'});
  assert.equal(JSON.parse(run(d,'pipeline',['example','next']).stdout).accepted,0,'site config change stales Phase 0');
  setSite(d,s=>{s.description='A draft site proving the clean Astro routing and release-gate system.'});
  const tf=`${RUN}/transitions.jsonl`;wr(d,tf,rd(d,tf).replace(/"digest":"[a-f0-9]+"/,'"digest":"'+'f'.repeat(64)+'"'));git(d,'add','-A');git(d,'commit','-qm','rewrite history');
  fails(run(d,'release-check',['example']),/transitions\.jsonl was rewritten/,'rewrite detected');
});
test('SYS-011: tests.json PASS entries need evidence logs and current sources',()=>{
  const d=sandbox();git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','init');
  wr(d,`${RUN}/tests.json`,JSON.stringify({site:'example',sourceDigest:'0'.repeat(64),entries:[{id:'build',status:'PASS',evidence:`${RUN}/test-logs/missing.log`}]}));
  const r=run(d,'release-check',['example']);fails(r,/tests\.json was produced from different sources/,'stale ledger');assert.match(r.stderr,/build PASS has no evidence log/);
});
test('SYS-013: measurements need market/device/window; only comparable windows are compared',()=>{
  const d=sandbox();const csv=path.join(d,'gsc.csv');fs.writeFileSync(csv,'Top queries,Clicks,Impressions,CTR,Position\n"clean astro",12,400,3%,8.1\nastro framework,3,120,2.5%,11\n');
  const a=importMeasurement({source:'gsc',file:csv,market:'US',device:'mobile',from:'2026-09-01',to:'2026-09-28'});assert.deepEqual(a.problems,[]);assert.equal(a.record.kind,'field');assert.equal(a.record.rows[0].query,'clean astro');
  assert.match(importMeasurement({source:'gsc',file:csv,device:'mobile',from:'2026-09-01',to:'2026-09-28'}).problems.join(),/--market is required/);
  const lab=path.join(d,'lab.csv');fs.writeFileSync(lab,'url,metric,value,runs\n/,LCP,1800,1\n');
  assert.match(importMeasurement({source:'lab',file:lab,market:'US',device:'mobile',from:'2026-09-01',to:'2026-09-01'}).problems.join(),/runs ≥ 3/);
  const b=importMeasurement({source:'gsc',file:csv,market:'US',device:'mobile',from:'2026-09-29',to:'2026-10-26'}).record;
  assert.equal(compare(a.record,b).comparable,true);
  assert.match(compare(a.record,{...b,device:'desktop'}).problems.join(),/device differs/);
  assert.match(compare(a.record,{...b,window:{from:'2026-09-15',to:'2026-10-12',days:28}}).problems.join(),/overlap/);
});
await asyncTest('SYS-009: external link check records redirects and fails on broken links',async()=>{
  const server=http.createServer((req,res)=>{if(req.url==='/moved'){res.writeHead(301,{location:'/ok'});return res.end()}res.writeHead(req.url==='/ok'?200:404);res.end('x')});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
  const d=sandbox();addPage(d,{},`[ok](${base}/ok) [moved](${base}/moved) [gone](${base}/gone)`);
  const r=await new Promise(resolve=>{const c=spawn(process.execPath,['scripts/check-external-links.mjs','example'],{cwd:d});let out='';c.stdout.on('data',x=>out+=x);c.stderr.on('data',x=>out+=x);c.on('exit',code=>resolve({code,out}))});
  server.close();
  assert.equal(r.code,1,r.out);assert.match(r.out,/BROKEN .*\/gone \(HTTP 404\)/);assert.match(r.out,/REDIRECTED .*\/moved → .*\/ok/);
  const reportDir=path.join(d,RUN,'link-checks');const report=JSON.parse(fs.readFileSync(path.join(reportDir,fs.readdirSync(reportDir)[0]),'utf8'));
  assert.ok(report.results.every(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.recheckBy)),'recheck dates recorded');
});
test('SYS-005: browser checks catch contrast, alt, labels, heading order and focus (needs local Chrome/Edge)',()=>{
  const {d}=built;const browser=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find(p=>fs.existsSync(p));
  if(!browser){console.warn('SKIP SYS-005 browser checks: no Chrome/Edge found');return}
  ok(run(d,'run-astro',['build','example']),'build');
  const index=path.join(d,'dist/example/index.html');
  fs.writeFileSync(index,fs.readFileSync(index,'utf8').replace('</main>','<p style="color:#bbb;background:#fff">faint text</p><img src="/x.png" width="1" height="1"><h4>skipped</h4><input type="text"><style>a:focus-visible{outline:none}</style></main>'));
  // The headless browser occasionally fails to start on a busy CI runner: retry once, then show why.
  const manifest=path.join(d,RUN,'design/pages/home/screenshots/capture.json');let cap;
  for(let i=0;i<3&&!fs.existsSync(manifest);i++)cap=run(d,'capture-screenshots',['example','--route','/']);
  assert.ok(fs.existsSync(manifest),'browser capture did not run after 3 attempts:\n'+cap?.stdout+cap?.stderr);
  const cwd=process.cwd();process.chdir(d);
  try{const p=verifyCapture(path.join(d,RUN,'design/pages/home/screenshots'),'example','/').join('\n');
    for(const re of [/contrast 1\.\d+:1/,/img without alt/,/input without label/,/heading level skips from h2 to h4/,/no visible focus indicator/,/axe image-alt \(critical\)/,/axe label \(critical\)/,/axe color-contrast \(serious\)/])assert.match(p,re);
  }finally{process.chdir(cwd)}
});

test('explicit heading ids {#id} render as element ids; unresolved fragments fail the built-output check',()=>{
  const {explicitHeadingIds}=sectionsLib;
  const r=explicitHeadingIds('<h2 id="auto-slug">File details {#file-details}</h2><p>x</p><h3>Plain</h3>');
  assert.equal(r.html,'<h2 id="file-details">File details</h2><p>x</p><h3>Plain</h3>');assert.deepEqual(r.problems,[]);
  assert.match(explicitHeadingIds('<h2>A {#a}</h2><h2>B {#a}</h2>').problems.join(),/duplicate explicit heading id #a/);
  let d=sandbox();addPage(d,{},'## Is it safe? {#is-it-safe}\n\nYes.\n\n[jump](#is-it-safe) [other page](/x/#is-it-safe)');
  ok(run(d,'run-astro',['build','example']),'build');const html=rd(d,'dist/example/x/index.html');
  assert.match(html,/<h2 id="?is-it-safe"?>Is it safe\?<\/h2>/,'id rendered, suffix removed');assert.doesNotMatch(html,/\{#is-it-safe\}/);
  ok(run(d,'validate-dist',['example']),'fragments resolve');
  d=sandbox();addPage(d,{},'## Section\n\n[jump](#missing) [hub](/#nope)');ok(run(d,'run-astro',['build','example']),'build');
  const v=run(d,'validate-dist',['example']);fails(v,/fragment #missing does not resolve/,'same-page fragment');assert.match(v.stderr,/fragment \/#nope does not resolve to an element id on \//);
});
test('download links resolve only through files registered in the asset manifest ({{asset:id}}, never a typed URL)',()=>{
  const raw='[Download the APK](/downloads/app.apk)';const token='[Download the APK]({{asset:app-apk}})';
  let d=sandbox();addPage(d,{},raw);fails(run(d,'validate-source',['example']),/unresolved internal link \/downloads\/app\.apk/,'unregistered file is broken');
  const asset={id:'app-apk',kind:'apk',mime:'application/vnd.android.package-archive',bytes:1024,sha256:'a'.repeat(64),provider:'site',path:'downloads/app.apk',status:'draft',source:'https://developer.android.com/'};
  const manifest=a=>JSON.stringify({schemaVersion:1,status:'current',assets:[a]});
  d=sandbox();addPage(d,{},raw);wr(d,'projects/example/assets/manifest.json',manifest(asset));
  fails(run(d,'validate-source',['example']),/link hard-codes a download URL \(\/downloads\/app\.apk\); write \{\{asset:app-apk\}\}/,'a registered file must be linked by token');
  d=sandbox();addPage(d,{},token);wr(d,'projects/example/assets/manifest.json',manifest(asset));
  ok(run(d,'validate-source',['example']),'token resolves');ok(run(d,'validate-assets',['example']),'manifest valid (draft asset still unverified)');
  ok(run(d,'run-astro',['build','example']),'build');ok(run(d,'validate-dist',['example']),'built link resolves');assert.match(rd(d,'dist/example/x/index.html'),/href="\/downloads\/app\.apk"/,'token rendered as the root-relative file');
  d=sandbox();addPage(d,{pageType:'download',primaryAction:{label:'Download',href:'/downloads/app.apk'}},'Body.');wr(d,'projects/example/assets/manifest.json',manifest({...asset,status:'retired'}));
  fails(run(d,'validate-source',['example']),/primaryAction target \/downloads\/app\.apk does not exist/,'retired asset no longer resolves');
});
test('site tokens: {{site:email}} and {{site:domain}} follow origin; raw own-domain addresses fail',()=>{
  const {applySite}=factsLib;
  const site={origin:'https://one.example/',organization:{contactLocalPart:'hi'}};
  assert.equal(applySite('{{site:email}} {{site:domain}} {{site:origin}}',site),'hi@one.example one.example https://one.example');
  assert.equal(applySite('mailto:%7B%7Bsite:email%7D%7D',site),'mailto:hi@one.example','Markdown-encoded token in a link target');
  assert.equal(applySite('{{site:email}}',{...site,origin:'https://two.example'}),'hi@two.example','a domain change is one config edit');
  assert.throws(()=>applySite('{{site:email}}',{origin:'https://one.example'}),/needs organization\.contactLocalPart/);
  let d=sandbox();setSite(d,s=>{s.organization={...s.organization,contactLocalPart:'hi'}});
  addPage(d,{},'Write to [us](mailto:{{site:email}}).');ok(run(d,'validate-source',['example']),'token passes');
  ok(run(d,'run-astro',['build','example']),'build');assert.match(rd(d,'dist/example/x/index.html'),/mailto:hi@example\.invalid/);
  assert.match(rd(d,'dist/example/index.html'),/"email":"hi@example\.invalid"/,'Organization schema carries the derived email');
  d=sandbox();setSite(d,s=>{s.organization={...s.organization,contactLocalPart:'hi'}});addPage(d,{},'Write to hi@example.invalid.');
  fails(run(d,'validate-source',['example']),/raw address hi@example\.invalid .* at the site's own domain/,'raw own-domain address');
  d=sandbox();addPage(d,{},'Write to {{site:email}}.');fails(run(d,'validate-source',['example']),/needs organization\.contactLocalPart/,'token without local part');
});
test('pillar→pillar links are reported for review, not failed (governing skill Part D forbids only sibling spokes)',()=>{
  const d=sandbox();graphSite(d,{hubLinksPillar:true,siblingLink:false});
  const tree=JSON.parse(rd(d,'projects/example/site-tree.json'));tree.pages.push({translationKey:'q',path:'/q/',locale:'en',role:'pillar',parent:'/',canonicalQuery:'q query',contentFile:'src/content/pages/example/en/q.md'});wr(d,'projects/example/site-tree.json',JSON.stringify(tree));
  wr(d,'src/content/pages/example/en/q.md',fmPage({translationKey:'q',path:'/q/',role:'pillar',parent:'/',canonicalQuery:'q query'})+'Back to [home](/) and the [other pillar](/p/).\n');
  const f='src/content/pages/example/en/home.md';wr(d,f,rd(d,f)+'\nAlso [pillar q](/q/).\n');
  for(const l of ['es','ar']){const g=`src/content/pages/example/${l}/home.md`;wr(d,g,rd(d,g).replace(/^sourceHash: .*$/m,'sourceHash: '+sha(rd(d,f).replaceAll('\r\n','\n'))))}
  const r=run(d,'validate-source',['example']);ok(r,'pillar→pillar passes');assert.match(r.stderr,/pillar links pillar \/p\//);
});
test('Core/Outer funnel: a Core hub need not link an Outer pillar and must not link it in content',()=>{
  const outer=(d,hubBody)=>{
    const site=JSON.parse(rd(d,'sites/example/site.config.json'));site.i18n.scope='priority';wr(d,'sites/example/site.config.json',JSON.stringify(site));
    const tree=JSON.parse(rd(d,'projects/example/site-tree.json'));const home=tree.pages.find(p=>p.locale==='en'&&p.path==='/');home.section='core';
    tree.pages.push({translationKey:'o',path:'/o/',locale:'en',role:'pillar',parent:'/',canonicalQuery:'o query',contentFile:'src/content/pages/example/en/o.md',section:'outer'});wr(d,'projects/example/site-tree.json',JSON.stringify(tree));
    const f='src/content/pages/example/en/home.md';wr(d,f,rd(d,f).replace(/^canonicalQuery:.*$/m,m=>m+'\nsection: core')+hubBody);
    for(const l of ['es','ar']){const g=`src/content/pages/example/${l}/home.md`;wr(d,g,rd(d,g).replace(/^sourceHash: .*$/m,'sourceHash: '+sha(rd(d,f).replaceAll('\r\n','\n'))))}
    wr(d,'src/content/pages/example/en/o.md',fmPage({translationKey:'o',path:'/o/',role:'pillar',parent:'/',canonicalQuery:'o query',section:'outer'})+'Funnel to the [download hub](/).\n');
    const about='src/content/pages/example/en/about.md';wr(d,about,rd(d,about)+'\nSee also [the outer pillar](/o/).\n'); // inbound link from a page that has no section
    for(const l of ['es','ar']){const g=`src/content/pages/example/${l}/about.md`;wr(d,g,rd(d,g).replace(/^sourceHash: .*$/m,'sourceHash: '+sha(rd(d,about).replaceAll('\r\n','\n'))))} // keep the translations fresh
  };
  let d=sandbox();outer(d,'');ok(run(d,'validate-source',['example']),'Outer pillar without a hub body link passes');
  d=sandbox();outer(d,'\nSee [the outer pillar](/o/).\n');fails(run(d,'validate-source',['example']),/Core page links Outer page \/o\//,'Core→Outer link fails');
  d=sandbox();outer(d,'');const t=JSON.parse(rd(d,'projects/example/site-tree.json'));t.pages.find(p=>p.path==='/o/').section='core';wr(d,'projects/example/site-tree.json',JSON.stringify(t));
  fails(run(d,'validate-source',['example']),/frontmatter section="outer" disagrees with site-tree.json "core"/,'tree and frontmatter must agree');
});

// ---------------------------------------------------------------- second audit (ChatGPT): gates, evidence linkage, assets, i18n, dist
const {checkTranslation}=await import(new URL('./translation-checks.mjs',import.meta.url));
const FAKE_PNG=(w,h)=>{const b=Buffer.alloc(40);Buffer.from('89504e470d0a1a0a','hex').copy(b);b.writeUInt32BE(13,8);b.write('IHDR',12,'ascii');b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return b};
function acceptSite0(d){
  addEvidence(d,'E-001');const p0=`${RUN}/site/phase-0-exit.md`;wr(d,p0,rd(ROOT,'workflow/templates/phase-0-exit.md'));
  // distinct evidence per section so the single-record rule is satisfied
  let n=0;wr(d,p0,rd(d,p0).replace('status: not-started','status: complete').replace('date: null','date: 2026-11-09').replace(/^NOT_[A-Z]+ — (.*)$/gm,(m,rest)=>`Recorded: ${rest} [E-00${++n}]`));
  for(let i=2;i<=n;i++)addEvidence(d,`E-00${i}`);
  git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','phase 0');ok(run(d,'pipeline',['example','accept','site/0']),'accept site/0');
  return p0;
}
test('phase-gate is the ordered pipeline, not a status-word check',()=>{
  const d=sandbox();addEvidence(d,'E-001');const p0=`${RUN}/site/phase-0-exit.md`;wr(d,p0,rd(d,p0).replace('status: not-started','status: complete').replace('date: null','date: 2026-11-09').replace(/^NOT_[A-Z]+ — .*$/gm,'Evidence file: https://example.com/x'));
  fails(run(d,'phase-gate',['example','0']),/PHASE GATE BLOCKED .*not accepted/,'receipt with status complete but no evidence/Git is not a pass');
  const d2=sandbox();acceptSite0(d2);
  ok(run(d2,'phase-gate',['example','0']),'accepted phase 0 passes');fails(run(d2,'phase-gate',['example','1']),/PHASE GATE BLOCKED/,'phase 1 not accepted');
});
test('evidence must declare support for the task citing it; one record cannot carry a whole receipt',()=>{
  const template=rd(ROOT,'workflow/templates/phase-0-exit.md');let n=0;
  const text=template.replace('status: not-started','status: complete').replace('date: null','date: 2026-11-01').replace(/^NOT_[A-Z]+ — (.*)$/gm,(m,rest)=>`Recorded: ${rest} [E-00${++n}]`);
  const rec=(supports)=>({supports});const all=(supports)=>new Map(Array.from({length:n},(_,i)=>[`E-00${i+1}`,rec(supports)]));
  assert.deepEqual(checkReceipt({text,template,phase:0,records:all(['site/0']),taskId:'site/0'}).problems,[],'declared support accepted');
  assert.match(checkReceipt({text,template,phase:0,records:all(['site/1']),taskId:'site/0'}).problems.join('\n'),/does not declare support for site\/0/,'unrelated record rejected');
  assert.match(checkReceipt({text,template,phase:0,records:all(undefined),taskId:'site/0'}).problems.join('\n'),/does not declare support/,'no supports field = no linkage');
  const one=template.replace('status: not-started','status: complete').replace('date: null','date: 2026-11-01').replace(/^NOT_[A-Z]+ — (.*)$/gm,(m,rest)=>`Recorded: ${rest} [E-001]`);
  assert.match(checkReceipt({text:one,template,phase:0,records:new Map([['E-001',rec(['site/0'])]]),taskId:'site/0'}).problems.join('\n'),/single evidence record cannot support a whole phase/,'repeated one-ID shortcut');
  const t2=rd(ROOT,'workflow/templates/phase-2-exit.md').replace('status: not-started','status: complete').replace('date: null','date: 2026-11-01').replace('page: null','page: "/es/"');let m=0;
  const es=t2.replace(/^NOT_[A-Z]+ — (.*)$/gm,(x,rest)=>`Recorded: ${rest} [E-00${++m}]`);const recs=new Map(Array.from({length:m},(_,i)=>[`E-00${i+1}`,{supports:['es--home/2'],locale:'en'}]));
  assert.match(checkReceipt({text:es,template:rd(ROOT,'workflow/templates/phase-2-exit.md'),phase:2,route:'/es/',records:recs,taskId:'es--home/2',locale:'es',defaultLocale:'en'}).problems.join('\n'),/must cite at least one evidence record collected for that locale/,'translated page needs locale-specific research');
  recs.get('E-001').locale='es';
  assert.doesNotMatch(checkReceipt({text:es,template:rd(ROOT,'workflow/templates/phase-2-exit.md'),phase:2,route:'/es/',records:recs,taskId:'es--home/2',locale:'es',defaultLocale:'en'}).problems.join('\n'),/for that locale/,'locale-tagged evidence accepted');
});
test('utility pages are tasks too (Phase 4 content + Phase 5 design/screenshots)',()=>{
  const d=sandbox();const s=JSON.parse(run(d,'pipeline',['example','status']).stdout);const ids=s.tasks.map(t=>t.id);
  for(const id of ['about/4','about/5','es--about/4','es--about/5','ar--about/4','ar--about/5'])assert.ok(ids.includes(id),`${id} is a pipeline task`);
  assert.ok(!ids.some(i=>/about\/(2|3|8)$/.test(i)),'utility pages skip SERP research and the seven gates');
});
test('imported pre-existing work needs an explicit, evidenced waiver that release surfaces',()=>{
  const d=sandbox();const q0=`${RUN}/site/phase-0-exit.md`,q1=`${RUN}/site/phase-1-exit.md`;let n=0;
  // both receipts completed in ONE commit (pre-existing work), with distinct evidence per section
  for(const f of [q0,q1])wr(d,f,rd(d,f).replace('status: not-started','status: complete').replace('date: null','date: 2026-11-09').replace(/^NOT_[A-Z]+ — (.*)$/gm,(m,rest)=>`Recorded: ${rest} [E-${String(++n).padStart(3,'0')}]`));
  for(let i=1;i<=n;i++)addEvidence(d,`E-${String(i).padStart(3,'0')}`);
  addEvidence(d,'E-090',{type:'operator-input',source:'operator:owner'});
  git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','everything at once');ok(run(d,'pipeline',['example','accept','site/0']),'accept site/0');
  fails(run(d,'pipeline',['example','accept','site/1']),/Chronology violation[\s\S]*imported\.json/,'violation explains the waiver path');
  wr(d,`${RUN}/imported.json`,JSON.stringify({schemaVersion:1,artifacts:[{path:q1,evidence:'E-090',reason:'short'}]}));
  fails(run(d,'validate-source',['example']),/imported\.json: artifacts\.0\.reason/,'a waiver needs a real reason');
  fails(run(d,'pipeline',['example','accept','site/1']),/Chronology violation/,'a too-short reason does not waive');
  wr(d,`${RUN}/imported.json`,JSON.stringify({schemaVersion:1,artifacts:[{path:q1,evidence:'E-090',reason:'Receipt written during the original research; imported unchanged.'}]}));
  ok(run(d,'pipeline',['example','accept','site/1']),'waiver accepted');
  const t=rd(d,`${RUN}/transitions.jsonl`).trim().split('\n').map(JSON.parse).find(x=>x.task==='site/1');assert.equal(t.chronology,'git+imported');assert.equal(t.waived[0].evidence,'E-090');
});
test('assets: bytes, hash, type and scan are verified, not just declared',()=>{
  const d=sandbox();const apk=Buffer.concat([Buffer.from('504b0304','hex'),Buffer.alloc(996,7)]);const base={id:'app',kind:'apk',mime:'application/vnd.android.package-archive',bytes:apk.length,sha256:sha(apk),provider:'site',path:'downloads/app.apk',status:'draft',source:'https://example.org/provenance'};
  const put=(asset,file=apk)=>{wr(d,'projects/example/assets/manifest.json',JSON.stringify({schemaVersion:1,status:'current',assets:[asset]}));const target=path.join(d,'public/downloads/app.apk');if(file){fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,file)}else fs.rmSync(target,{force:true})};
  put(base);const r=run(d,'validate-assets',['example']);ok(r,'verified draft');assert.match(r.stdout,/1 asset\(s\) verified/);
  put(base,Buffer.concat([apk,Buffer.from('x')]));fails(run(d,'validate-assets',['example']),/file is 1001 bytes, manifest says 1000/,'size mismatch');
  put({...base,sha256:'0'.repeat(64)});fails(run(d,'validate-assets',['example']),/SHA-256 of the file does not match/,'hash mismatch');
  put(base,Buffer.alloc(1000,1));fails(run(d,'validate-assets',['example']),/not a valid zip container/,'wrong file type (magic bytes)');
  put({...base,mime:'application/pdf'});fails(run(d,'validate-assets',['example']),/mime application\/pdf does not match extension \.apk/,'mime vs extension');
  put({...base,status:'approved'},null);fails(run(d,'validate-assets',['example']),/approved asset has no readable file .* no remoteVerification/,'approved but never verified');
  put({...base,status:'approved'});fails(run(d,'validate-assets',['example']),/needs a scan record/,'approved executable needs a scan');
  const scan={engine:'VirusTotal',reportUrl:`https://www.virustotal.com/gui/file/${base.sha256}`,detections:0,total:70,scannedAt:'2026-11-07',sha256:base.sha256};
  put({...base,status:'approved',scan});ok(run(d,'validate-assets',['example']),'approved with matching scan');
  put({...base,status:'approved',scan:{...scan,sha256:'1'.repeat(64)}});fails(run(d,'validate-assets',['example']),/scan\.sha256 differs/,'scan of a different file');
  put({...base,status:'approved',scan:{...scan,reportUrl:'https://www.virustotal.com/gui/file/'+'2'.repeat(64)}});fails(run(d,'validate-assets',['example']),/exact SHA-256/,'VirusTotal report for another hash');
  // remote-hosted file: verified through a registered evidence record instead of local bytes
  addEvidence(d,'E-050',{type:'measurement',context:'downloaded from R2 and hashed with sha256sum'});
  const site=JSON.parse(rd(d,'sites/example/site.config.json'));site.assets={providers:{r2:{baseUrl:'https://cdn.example.org/files/'}}};wr(d,'sites/example/site.config.json',JSON.stringify(site));
  put({...base,provider:'r2',path:'app.apk',status:'approved',scan,remoteVerification:{evidence:'E-050',verifiedAt:'2026-11-07',method:'downloaded and sha256sum compared'}},null);ok(run(d,'validate-assets',['example']),'remote verification via evidence');
});
test('{{asset:id}} keeps downloads hosting-independent; hard-coded download URLs fail',()=>{
  const d=sandbox();const apk=Buffer.concat([Buffer.from('504b0304','hex'),Buffer.alloc(96,3)]);
  const manifest=(provider,p)=>wr(d,'projects/example/assets/manifest.json',JSON.stringify({schemaVersion:1,status:'current',assets:[{id:'app',kind:'apk',mime:'application/vnd.android.package-archive',bytes:apk.length,sha256:sha(apk),provider,path:p,status:'draft',source:'https://example.org/provenance'}]}));
  manifest('site','downloads/app.apk');addPage(d,{},'[Get the app]({{asset:app}}) now.');ok(run(d,'validate-source',['example']),'token link accepted');
  const cwd=process.cwd();process.chdir(d);
  try{const site=JSON.parse(rd(d,'sites/example/site.config.json'));site.assets={providers:{r2:{baseUrl:'https://cdn.example.org/files/'}}};
    assert.equal(factsLib.applyAssets('go {{asset:app}}',site),'go /downloads/app.apk','site-hosted → root-relative');
    manifest('r2','app.apk');assert.equal(factsLib.applyAssets('go {{asset:app}}',site),'go https://cdn.example.org/files/app.apk','moved to R2 with one manifest edit');
    assert.equal(factsLib.applyAssets('[x](%7B%7Basset:app%7D%7D)',site),'[x](https://cdn.example.org/files/app.apk)','Markdown percent-encoding handled');
    assert.throws(()=>factsLib.applyAssets('{{asset:nope}}',site),/Unknown asset token/);
  }finally{process.chdir(cwd)}
  manifest('site','downloads/app.apk');const d2=sandbox();wr(d2,'projects/example/assets/manifest.json',rd(d,'projects/example/assets/manifest.json'));addPage(d2,{},'[Get the app](/downloads/app.apk) now.');
  fails(run(d2,'validate-source',['example']),/link hard-codes a download URL \(\/downloads\/app\.apk\); write \{\{asset:app\}\}/,'hard-coded path');
  addPage(d,{},'[Get the app]({{asset:missing}})','y');fails(run(d,'validate-source',['example']),/\{\{asset:missing\}\} is not an active asset/,'unknown asset id');
});
test('translations: punctuation-only copies, leakage, near-copies and lost protected terms fail',()=>{
  const site={defaultLocale:'en',i18n:{rejectIdenticalTranslations:true}};
  const src={data:{title:'Clean Astro Framework',description:'A generic foundation with deterministic routing.',hero:'One engine'},body:'Routes are validated separately from content. A successful build is not a release.\n\nUse Astro Studio daily.'};
  const row=(locale,over={},body)=>({file:'t.md',data:{locale,title:'T',description:'D',hero:'H',...over},body:body??'x'});
  assert.match(checkTranslation(src,row('es',{title:'Clean Astro Framework!!'},'ROUTES are validated separately from content; a successful build is NOT a release 2026!\n\nUse Astro Studio daily.'),site).join('\n'),/title is identical[\s\S]*body is identical/,'punctuation/digit/case change');
  assert.match(checkTranslation(src,row('fr',{},'Routes are validated separately from content. A successful build is not a release.\n\nUse Astro Studio daily. Extra words here.'),site).join('\n'),/near-copy/,'near copy in a Latin-script locale');
  const long=src.body.repeat(1);const arLeak=checkTranslation(src,row('ar',{},'Routes are validated separately from content and a successful build is not a release because routes are validated separately from content again and again for every page of the site'),site);
  assert.match(arLeak.join('\n'),/untranslated leakage/,'Latin text in an Arabic locale');
  assert.match(checkTranslation(src,row('es',{},'Las rutas se validan por separado del contenido. Una compilación correcta no es una publicación. Usa el estudio a diario.'),site,['Astro Studio']).join('\n'),/protected term "Astro Studio"/,'protected term dropped');
  assert.deepEqual(checkTranslation(src,row('es',{title:'Marco Astro limpio',description:'Una base genérica con rutas deterministas.',hero:'Un motor'},'Las rutas se validan por separado del contenido. Una compilación correcta no es una publicación.\n\nUsa Astro Studio a diario.'),site,['Astro Studio']),[],'a real translation passes');
  assert.deepEqual(checkTranslation(src,row('es',{title:'Clean Astro Framework'},src.body),{...site,i18n:{rejectIdenticalTranslations:false}}),[],'disabled by config');
  const d=sandbox();const f='src/content/pages/example/es/home.md';wr(d,f,rd(d,f).replace(/^title: .*$/m,'title: Clean Astro Framework!'));
  fails(run(d,'validate-source',['example']),/es[\\/]home\.md: title is identical to the source/,'wired into validate-source');
});
test('designVariant is rendered; an unknown variant fails the build',()=>{
  const {d}=built;ok(run(d,'run-astro',['build','example']),'build');
  const home=fs.readFileSync(path.join(d,'dist/example/index.html'),'utf8'),about=fs.readFileSync(path.join(d,'dist/example/about/index.html'),'utf8');
  assert.match(home,/data-variant="action"/);assert.match(about,/data-variant="reference"/);
  const d2=sandbox();const f='src/content/pages/example/en/home.md';wr(d2,f,rd(d2,f).replace('designVariant: action','designVariant: bogus'));
  const h=sha(rd(d2,f).replaceAll('\r\n','\n'));for(const l of ['es','ar']){const g=`src/content/pages/example/${l}/home.md`;wr(d2,g,rd(d2,g).replace(/^sourceHash: .*$/m,'sourceHash: '+h))}
  fails(run(d2,'run-astro',['build','example']),/designVariant/,'schema rejects an unknown variant');
});
test('schemaVersion is required on every record; migrate stamps it',()=>{
  const d=sandbox();const f='projects/example/facts.json';const facts=JSON.parse(rd(d,f));delete facts.schemaVersion;wr(d,f,JSON.stringify(facts));
  fails(run(d,'validate-source',['example']),/facts\.json: schemaVersion is required/,'missing version');
  const r=run(d,'migrate',['example']);ok(r,'migrate');assert.match(r.stdout,/stamped schemaVersion 1/);ok(run(d,'validate-source',['example']),'valid after migrate');
  assert.equal(JSON.parse(rd(d,f)).schemaVersion,1);
});
test('dist validation refuses a stale build; security and JSON-LD checks catch unsafe or malformed output',()=>{
  const {d}=built;const index=path.join(d,'dist/example/index.html');const clean=fs.readFileSync(index,'utf8');
  ok(run(d,'validate-dist',['example']),'fresh build validates');
  const inject=html=>{fs.writeFileSync(index,clean.replace('</body>',html+'</body>'));const r=run(d,'validate-dist',['example']);fs.writeFileSync(index,clean);return r.stderr};
  assert.match(inject('<button onclick="alert(1)">x</button>'),/inline event handler onclick=/);
  assert.match(inject('<form action="https://collect.example.net/x"><input aria-label="a"></form>'),/<form action=.*submits to https:\/\/collect\.example\.net/);
  assert.match(inject('<div style="background:url(https://cdn.tracker.example/p.png)"></div>'),/CSS url\(\) requests https:\/\/cdn\.tracker\.example/);
  assert.match(inject('<meta http-equiv="refresh" content="0;url=/">'),/meta refresh found/);
  assert.match(inject('<script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"X","applicationCategory":"GameApplication","operatingSystem":"Android","url":"/rel"}</script>'),/missing offers\.price/);
  assert.match(inject('<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"X","url":"/rel"}</script>'),/url must be an absolute https URL/);
  assert.match(inject('<script type="application/ld+json">{"@type":"FAQPage","mainEntity":[{"name":"Q"}]}</script>'),/missing "@context"[\s\S]*every Question needs name and acceptedAnswer\.text/);
  const f='src/content/pages/example/en/about.md';const before=rd(d,f);wr(d,f,before+'\nChanged after the build.\n');
  fails(run(d,'validate-dist',['example']),/dist is stale — sources changed/,'stale dist never validates');wr(d,f,before);
});
test('screenshots: a hand-written manifest must get every measured fact right',()=>{
  const d=sandbox();const dir=path.join(d,'shots');fs.mkdirSync(dir);
  const html='<html lang="en" dir="ltr"><body>built</body></html>';wr(d,'dist/example/index.html',html);
  const desk=FAKE_PNG(1440,900),mob=FAKE_PNG(390,844);fs.writeFileSync(path.join(dir,'desktop.png'),desk);fs.writeFileSync(path.join(dir,'mobile.png'),mob);
  const vp=(buf,w,h,extra={})=>({width:w,height:h,sha256:sha(buf),horizontalOverflowPx:0,...extra});
  const write=m=>fs.writeFileSync(path.join(dir,'capture.json'),JSON.stringify({tool:'scripts/capture-screenshots.mjs',site:'example',route:'/',capturedAt:new Date().toISOString(),build:{sha256:sha(html)},viewports:m,checks:{a11y:{violations:[]},axe:{version:'4.14.0',violations:[],blockImpacts:['serious','critical']},keyboard:{stops:3,violations:[]},locales:[],primaryAction:null}}));
  const cwd=process.cwd();process.chdir(d);
  try{
    write({desktop:vp(desk,1440,900),mobile:vp(mob,390,844)});
    const p=verifyCapture(dir,'example','/').join('\n');assert.match(p,/exactly 1 H1/);assert.match(p,/scrollWidth\/clientWidth/);
    const good={h1:1,clientWidth:1440,scrollWidth:1440,lang:'en',dir:'ltr'};
    write({desktop:vp(desk,1440,900,good),mobile:vp(mob,390,844,{...good,clientWidth:390,scrollWidth:390})});assert.deepEqual(verifyCapture(dir,'example','/'),[],'fully consistent manifest passes');
    write({desktop:vp(desk,1440,500,good),mobile:vp(mob,390,844,{...good,clientWidth:390,scrollWidth:390})});assert.match(verifyCapture(dir,'example','/').join('\n'),/tall, capture\.json says 500/,'height must match the PNG');
    write({desktop:vp(desk,1440,900,{...good,lang:'ar'}),mobile:vp(mob,390,844,{...good,clientWidth:390,scrollWidth:390})});assert.match(verifyCapture(dir,'example','/').join('\n'),/recorded lang=ar/,'render must describe the built HTML');
    write({desktop:vp(desk,1440,900,{...good,scrollWidth:2000}),mobile:vp(mob,390,844,{...good,clientWidth:390,scrollWidth:390})});assert.match(verifyCapture(dir,'example','/').join('\n'),/overflow figure is inconsistent/,'overflow must follow the measurements');
  }finally{process.chdir(cwd)}
});
test('release: empty watch-list, placeholder RUN.md and malformed decisions block; generated test output never dirties the tree',()=>{
  const d=sandbox();wr(d,`${RUN}/decisions.jsonl`,'{"at":"2026-11-09","decision":"x"}\nnot json\n');
  const r=run(d,'release-check',['example']);fails(r,/monitoring-watchlist\.md has no complete row .* for \//,'empty watch-list');
  assert.match(r.stderr,/RUN\.md still contains NOT_RESEARCHED/);assert.match(r.stderr,/decisions\.jsonl:1 needs at, decision and reason/);assert.match(r.stderr,/decisions\.jsonl:2 is not valid JSON/);
  wr(d,'projects/example/monitoring-watchlist.md',rd(d,'projects/example/monitoring-watchlist.md').trimEnd()+'\n| / | Impressions rise for the brand query | 2027-01-10 | Flat impressions at 8 weeks means the entity call was wrong | revert hub title | open |\n');
  assert.doesNotMatch(run(d,'release-check',['example']).stderr,/monitoring-watchlist\.md has no complete row .* for \/(?!\w)/,'a complete row satisfies the hub');
  git(d,'init','-q');spawnSync('git',['check-ignore','-q',`${RUN}/tests.json`],{cwd:d});
  for(const f of ['tests.json','test-logs/build.log','link-checks/a.json','smoke/a.json'])assert.equal(spawnSync('git',['check-ignore','-q',`${RUN}/${f}`],{cwd:d}).status,0,`${f} is git-ignored (so test-all cannot dirty the tree before a production package)`);
});

// ---------------------------------------------------------------- design system (inspired by the designer skill)
test('design helpers: TOC, volume thresholds, FAQ accordions, scrollable tables, section weight, hero tone precedence',()=>{
  const chunks=['<h2 id="a">First &amp; best</h2><p>x</p>','<h2>No id</h2>','<h2 id="b">Second</h2>'];
  assert.deepEqual(sectionsLib.tocEntries(chunks),[{id:'a',text:'First & best'},{id:'b',text:'Second'}],'TOC from rendered ids; headings without an id are skipped');
  assert.equal(sectionsLib.fitsComposition('cards','<ul><li>a</li><li>b</li></ul>'),false,'2 cards stay a plain list');
  assert.equal(sectionsLib.fitsComposition('cards','<ul><li>a</li><li>b</li><li>c</li></ul>'),true,'3 cards are a grid');
  assert.equal(sectionsLib.fitsComposition('steps','<ol><li>a</li></ol>'),false);
  assert.equal(sectionsLib.fitsComposition('faq','<h3>Q</h3><p>A</p>'),false,'one Q&A is not an accordion');
  assert.equal(sectionsLib.fitsComposition('prose','x'),true);
  const faq='<h2>FAQ</h2><p>Intro.</p><h3>Q1?</h3><p>A1.</p><h3>Q2?</h3><p>A2.</p>';const acc=sectionsLib.faqToDetails(faq);
  assert.equal((acc.match(/<details class="qa">/g)||[]).length,2);assert.match(acc,/<summary><h3>Q1\?<\/h3><\/summary><div class="qa-body"><p>A1\.<\/p><\/div>/);assert.match(acc,/^<h2>FAQ<\/h2><p>Intro\.<\/p>/,'intro kept; answers stay in the HTML');
  assert.equal(sectionsLib.faqToDetails('<h2>F</h2><h3>Q</h3><p>A</p>'),'<h2>F</h2><h3>Q</h3><p>A</p>','a single pair is left alone');
  const t='<table><thead><tr><th>Change</th><th>Detail</th></tr></thead><tbody><tr><td>x</td><td>y</td></tr></tbody></table>';
  assert.match(sectionsLib.wrapTables(t),/^<div class="table-scroll" tabindex="0" role="group" aria-label="Change · Detail"><table>/,'table wrapped and named from its own headers');
  assert.equal(sectionsLib.weightOf(40),'short');assert.equal(sectionsLib.weightOf(150),'standard');assert.equal(sectionsLib.weightOf(400),'long');
  const d={heroVariant:null};
  assert.equal(heroVariantFor({designVariant:'compact',centerpiece:{type:'facts'},primaryAction:{}},{hero:{tone:'confidence'}},{heroVariant:'reference'}),'compact','page frontmatter wins');
  assert.equal(heroVariantFor({},{hero:{tone:'Confidence'}},{heroVariant:'reference'}),'action','section-plan tone next');
  assert.equal(heroVariantFor({},{},{heroVariant:'reference'}),'reference','then the Design Profile');
  assert.equal(heroVariantFor({centerpiece:{type:'facts'},primaryAction:{label:'a',href:'/'}},{},d),'action','facts + action lead side by side');
  assert.equal(heroVariantFor({centerpiece:{type:'facts'}},{},d),'standard','no action → standard');
  assert.equal(heroVariantFor({designVariant:'bogus'},{hero:{tone:'neutral'}},d),'reference','invalid variant ignored');
});
test('design system renders: sticky header menu, TOC, accordions, stat band, thresholds; framework script stays inside budget',()=>{
  const d=sandbox();addEvidence(d,'E-001');
  wr(d,'projects/example/facts.json',JSON.stringify({schemaVersion:1,status:'current',facts:{v:{value:'1.0',owner:'x',evidence:'E-001',label:{en:'Version'}},s:{value:'8 MB',owner:'x',evidence:'E-001',label:{en:'Size'}},o:{value:'Android',owner:'x',evidence:'E-001',label:{en:'System'}}}}));
  for(const [k,n] of [['n1',10],['n2',11],['n3',12]])addPage(d,{navOrder:n,title:`Nav ${k}`,canonicalQuery:`nav ${k} query`},'Body.',k); // example already has Home → 4 header links → menu button
  const body='Intro with [home](/).\n\n## One\n\nText one.\n\n## Two\n\n| Change | Detail |\n|---|---|\n| a | b |\n\n## Three\n\n- a\n- b\n- c\n\n## Questions\n\n### Q1?\n\nA1.\n\n### Q2?\n\nA2.\n';
  addPage(d,{navOrder:5,centerpiece:{type:'stats',facts:['v','s','o']},primaryAction:{label:'Go',href:'/'}},body,'x');
  wr(d,`${RUN}/design/pages/x/section-plan.json`,JSON.stringify({schemaVersion:1,status:'draft',sections:[{heading:'One',composition:'prose'},{heading:'Two',composition:'table'},{heading:'Three',composition:'cards'},{heading:'Questions',composition:'faq'}]}));
  ok(run(d,'run-astro',['build','example']),'build');ok(run(d,'validate-dist',['example']),'dist validates (framework script is outside the site js budget)');
  const html=rd(d,'dist/example/x/index.html');
  assert.match(html,/<button class="menu-btn"[^>]*aria-expanded="false"[^>]*aria-controls="site-menu"/,'menu button with ARIA');assert.match(html,/<script data-fw="menu">/,'tiny framework script');
  const fw=(html.match(/<script data-fw="menu">([\s\S]*?)<\/script>/)||[])[1]||'';assert.ok(fw.length>100&&fw.length<1600,`menu script is ${fw.length} bytes`);
  assert.match(html,/<details class="toc"><summary>On this page<\/summary>/,'TOC with ≥4 sections');assert.match(html,/href="#one"/);
  assert.equal((html.match(/<details class="qa">/g)||[]).length,2,'FAQ accordions');assert.match(html,/class="table-scroll"/);
  assert.match(html,/data-composition="cards"[^>]*data-fit="yes"/,'3 cards fit');assert.match(html,/<dl class="stats"/,'3 short facts → stat band');assert.match(html,/data-variant="action"/,'facts + action → side-by-side hero');
  assert.match(html,/aria-current="page"[^>]*>Nav|aria-current="page"/,'current page marked in the header');
  // volume thresholds: 2 stats fall back to the key-facts card; 2 cards stay a plain list
  const f='src/content/pages/example/en/x.md';wr(d,f,rd(d,f).replace('"facts":["v","s","o"]','"facts":["v","s"]').replace('- c\n',''));
  ok(run(d,'run-astro',['build','example']),'rebuild');const h2=rd(d,'dist/example/x/index.html');
  assert.doesNotMatch(h2,/<dl class="stats"/,'2 stats → card');assert.match(h2,/<table class="facts"/);assert.match(h2,/data-composition="cards"[^>]*data-fit="no"/,'2 cards stay plain');
});

// ---------------------------------------------------------------- images and heading hierarchy
function tinyWebp(w,h){const b=Buffer.alloc(30);b.write('RIFF',0,'latin1');b.writeUInt32LE(22,4);b.write('WEBPVP8X',8,'latin1');b.writeUInt32LE(10,16);b.writeUIntLE(w-1,24,3);b.writeUIntLE(h-1,27,3);return b}
test('subsections group H3 content into blocks; consecutive figures become a gallery row',()=>{
  const prose='<h2>A</h2><p>lead</p><h3>One</h3><p>a</p><h3>Two</h3><p>b</p><h3>Three</h3><p>c</p>';const g=sectionsLib.groupSubsections(prose);
  assert.match(g,/<div class="subs" data-layout="grid" data-count="3">/,'3 short simple groups → grid');assert.equal((g.match(/<div class="sub">/g)||[]).length,3);assert.match(g,/^<h2>A<\/h2><p>lead<\/p>/,'lead kept before the blocks');
  assert.match(sectionsLib.groupSubsections('<h2>A</h2><h3>One</h3><p>a</p><h3>Two</h3><table></table>'),/data-layout="stack"/,'a table keeps the stack layout');
  assert.equal(sectionsLib.groupSubsections('<h2>A</h2><h3>One</h3><p>a</p>'),'<h2>A</h2><h3>One</h3><p>a</p>','one H3 is left alone');
  const f='<figure class="shot"><img/></figure>\n<figure class="shot"><img/></figure>';assert.match(sectionsLib.groupFigures(f),/^<div class="shots" data-count="2">/);
  assert.equal(sectionsLib.groupFigures('<figure class="shot"><img/></figure>'),'<figure class="shot"><img/></figure>','a single figure is not wrapped');
});
test('{{image:id}} renders a sized figure; typed images, unknown ids, wrong bytes, weak alt and inline tokens fail',()=>{
  const d=sandbox();addEvidence(d,'E-001');
  const file=tinyWebp(540,1170);wr(d,'public/example/images/shot.webp','');fs.writeFileSync(path.join(d,'public/example/images/shot.webp'),file);
  const rec=over=>({id:'shot',path:'/images/shot.webp',width:540,height:1170,bytes:file.length,sha256:createHash('sha256').update(file).digest('hex'),mime:'image/webp',kind:'screenshot',status:'approved',evidence:'E-001',alt:{en:'Android settings screen with the install unknown apps switch turned on'},caption:{en:'Switch on Allow from this source.'},...over});
  const manifest=over=>wr(d,'projects/example/images/manifest.json',JSON.stringify({schemaVersion:1,status:'current',images:[rec(over)]}));
  const body=t=>addPage(d,{},`Intro.\n\n## Part\n\n${t}\n\nAfter.\n`,'x');
  manifest();body('{{image:shot}}');ok(run(d,'validate-source',['example']),'registered image accepted');
  ok(run(d,'run-astro',['build','example']),'build');const html=rd(d,'dist/example/x/index.html');
  assert.match(html,/<figure class="shot" data-image="shot" data-orientation="portrait"><img src="\/images\/shot\.webp" width="540" height="1170" alt="Android settings screen[^"]*" loading="lazy" decoding="async"\/><figcaption>Switch on Allow from this source\.<\/figcaption>/,'figure with real dimensions, alt and caption');
  ok(run(d,'validate-dist',['example']),'dist validates (width/height present)');
  // brand-style hero: registered image, accent phrase of the H1, second button, section eyebrow
  addPage(d,{title:'Hero page',canonicalQuery:'hero page query',hero:'Download the Brand app',heroImage:'shot',heroAccent:'Brand app',secondaryAction:{label:'Read more',href:'/'},designVariant:'standard'},'Intro.\n\n## Part\n\n{{image:shot}}\n','hp');
  wr(d,`${RUN}/design/pages/hp/section-plan.json`,JSON.stringify({schemaVersion:1,status:'draft',sections:[{heading:'Part',composition:'prose',eyebrow:'Details'}]}));
  ok(run(d,'validate-source',['example']),'hero page validates');ok(run(d,'run-astro',['build','example']),'build hero page');const hh=rd(d,'dist/example/hp/index.html');
  assert.match(hh,/<h1[^>]*>Download the <span class="accent"[^>]*>Brand app<\/span><\/h1>/,'accent phrase');assert.match(hh,/<figure class="media" data-orientation="portrait"[^>]*><img src="\/images\/shot\.webp" width="540" height="1170" alt="Android settings[^"]*" fetchpriority="high"/,'hero image from the manifest');
  assert.match(hh,/<meta property="og:image" content="https:\/\/example\.invalid\/images\/shot\.webp"\/?>/,'hero image doubles as the social/schema image');assert.match(hh,/<meta property="og:image:alt" content="Android settings screen/,'with its manifest alt');
  assert.match(hh,/class="cta-alt" href="\/"[^>]*>Read more/,'secondary action');assert.match(hh,/<p class="sec-eyebrow">Details<\/p>/,'section eyebrow');
  const hf='src/content/pages/example/en/hp.md';wr(d,hf,rd(d,hf).replace('heroAccent: "Brand app"','heroAccent: "Nope"').replace(/heroAccent: .*/,'heroAccent: "Nope"'));fails(run(d,'validate-source',['example']),/heroAccent "Nope" is not a phrase/,'accent must be in the heading');
  wr(d,hf,rd(d,hf).replace('heroAccent: "Nope"','heroAccent: "Brand app"').replace('heroImage: shot','heroImage: ghost').replace('heroImage: "shot"','heroImage: "ghost"'));fails(run(d,'validate-source',['example']),/heroImage "ghost" is not an active image/,'unknown hero image');
  fs.rmSync(path.join(d,'src/content/pages/example/en/hp.md'));const tr=JSON.parse(rd(d,'projects/example/site-tree.json'));tr.pages=tr.pages.filter(p=>p.translationKey!=='hp');wr(d,'projects/example/site-tree.json',JSON.stringify(tr));fs.rmSync(path.join(d,`${RUN}/design/pages/hp`),{recursive:true,force:true});
  body('![shot](/images/shot.webp)');fails(run(d,'validate-source',['example']),/typed image/,'Markdown image rejected');
  body('{{image:nope}}');fails(run(d,'validate-source',['example']),/\{\{image:nope\}\} is not an active image/,'unknown id');
  body('See {{image:shot}} here.');fails(run(d,'validate-source',['example']),/must stand alone on its own line/,'inline token');
  body('{{image:shot}}');manifest({width:600});fails(run(d,'validate-source',['example']),/file is 540×1170, manifest says 600×1170/,'dimension mismatch');
  manifest({alt:{en:'screenshot'}});fails(run(d,'validate-source',['example']),/alt \(en\) must describe the image in 20–160 characters/,'weak alt');
  manifest({evidence:'E-099'});fails(run(d,'validate-source',['example']),/evidence/,'unknown evidence');
  fs.writeFileSync(path.join(d,'public/example/images/shot.webp'),Buffer.from('not an image at all, just text bytes here'));manifest();fails(run(d,'validate-source',['example']),/not a readable WebP|SHA-256/,'wrong bytes');
});
test('linked images: manifest href wraps the image in an anchor (figure, hero); non-http href fails',()=>{
  const d=sandbox();addEvidence(d,'E-001');
  const file=tinyWebp(540,1170);wr(d,'public/example/images/shot.webp','');fs.writeFileSync(path.join(d,'public/example/images/shot.webp'),file);
  const rec=over=>({id:'shot',path:'/images/shot.webp',width:540,height:1170,bytes:file.length,sha256:createHash('sha256').update(file).digest('hex'),mime:'image/webp',kind:'screenshot',status:'approved',evidence:'E-001',alt:{en:'Android settings screen with the install unknown apps switch turned on'},...over});
  const manifest=over=>wr(d,'projects/example/images/manifest.json',JSON.stringify({schemaVersion:1,status:'current',images:[rec(over)]}));
  const body=t=>addPage(d,{},`Intro.\n\n## Part\n\n${t}\n\nAfter.\n`,'x');
  const pin='https://www.pinterest.com/pin/267119821647267173/';
  manifest({href:pin});body('{{image:shot}}');
  ok(run(d,'validate-source',['example']),'linked image accepted');
  ok(run(d,'run-astro',['build','example']),'build');
  const html=rd(d,'dist/example/x/index.html');
  assert.match(html,/<figure class="shot" data-image="shot"[^>]*><a href="https:\/\/www\.pinterest\.com\/pin\/267119821647267173\/"><img src="\/images\/shot\.webp"/,'linked figure wraps the image in an anchor');
  manifest();addPage(d,{canonicalQuery:'y query',title:'Y title'},`Intro.\n\n## Part\n\n{{image:shot}}\n\nAfter.\n`,'y');
  ok(run(d,'run-astro',['build','example']),'rebuild');
  assert.doesNotMatch(rd(d,'dist/example/y/index.html'),/<figure class="shot"[^>]*><a href=/,'unlinked figure has no anchor');
  addPage(d,{title:'Hero page',canonicalQuery:'hero page query',hero:'Download the Brand app',heroImage:'shot',heroAccent:'Brand app',designVariant:'standard'},'Intro.\n\n## Part\n\n{{image:shot}}\n','hp');
  wr(d,`${RUN}/design/pages/hp/section-plan.json`,JSON.stringify({schemaVersion:1,status:'draft',sections:[{heading:'Part',composition:'prose',eyebrow:'Details'}]}));
  manifest({href:pin});
  ok(run(d,'validate-source',['example']),'hero page validates');
  ok(run(d,'run-astro',['build','example']),'build hero page');
  const hh=rd(d,'dist/example/hp/index.html');
  assert.match(hh,/<figure class="media"[^>]*><a href="https:\/\/www\.pinterest\.com\/pin\/267119821647267173\/"[^>]*><img src="\/images\/shot\.webp"/,'hero image links to the pin');
  manifest({href:'javascript:alert(1)'});
  fails(run(d,'run-astro',['build','example']),/non-http\(s\) link href/,'javascript: href rejected');
});

// ---------------------------------------------------------------- signed approval
test('release approval is a signed tag by the pinned owner key',()=>{
  const d=sandbox();git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','init');
  let r=run(d,'release-check',['example'],{OWNER_APPROVED_COMMIT:git(d,'rev-parse','HEAD')});
  fails(r,/owner approval tag approve\/example\/[0-9a-f]{40} is missing/,'env var ignored');
  const keygen=spawnSync('ssh-keygen',['-q','-t','ed25519','-N','','-C','owner@test','-f',path.join(d,'owner_key')],{encoding:'utf8'});
  if(keygen.status!==0){console.warn('SKIP signed-tag positive path: ssh-keygen unavailable');return}
  spawnSync('ssh-keygen',['-q','-t','ed25519','-N','','-C','agent@test','-f',path.join(d,'agent_key')]);
  const fingerprint=spawnSync('ssh-keygen',['-lf',path.join(d,'owner_key.pub')],{encoding:'utf8'}).stdout.split(' ')[1];
  wr(d,'allowed_signers',`owner@test namespaces="git" ${rd(d,'owner_key.pub').trim()}\nagent@test namespaces="git" ${rd(d,'agent_key.pub').trim()}\n`);
  const site=JSON.parse(rd(d,'sites/example/site.config.json'));site.approval={ownerKey:fingerprint,allowedSignersFile:'allowed_signers'};wr(d,'sites/example/site.config.json',JSON.stringify(site,null,2));
  fs.appendFileSync(path.join(d,'.gitignore'),'owner_key\nagent_key\n');git(d,'add','-A');git(d,'commit','-qm','pin owner key');
  const HEAD=git(d,'rev-parse','HEAD');const tag=key=>{git(d,'-c','gpg.format=ssh','-c',`user.signingkey=${path.join(d,key+'.pub')}`,'tag','-f','-s',`approve/example/${HEAD}`,'-m','approve')};
  tag('agent_key');r=run(d,'release-check',['example']);fails(r,/not by approval\.ownerKey/,'wrong signer');
  tag('owner_key');r=run(d,'release-check',['example']);
  assert.doesNotMatch(r.stderr,/approval tag|does not verify|not by approval\.ownerKey/,'owner-signed tag accepted\n'+r.stderr);
});

test('A2: pinned skills — an edited file or a version drift fails; no installed skills uses the pinned copy',()=>{
  const d=sandbox();fs.cpSync('tools',path.join(d,'tools'),{recursive:true});
  const home=path.join(d,'home');wr(d,'home/_shared/VERSION',JSON.parse(rd(d,'tools/skills/manifest.json')).version+'\n');
  ok(run(d,'sync-skills',['check'],{SKILLS_HOME:home}),'unedited pinned copy at the installed version passes');
  ok(run(d,'sync-skills',['check'],{SKILLS_HOME:path.join(d,'nowhere')}),'no installed skills: pinned copy is used');
  wr(d,'home/_shared/VERSION','99.0.0\n');
  fails(run(d,'sync-skills',['check'],{SKILLS_HOME:home}),/installed skills are 99\.0\.0/,'version drift fails');
  wr(d,'home/_shared/VERSION',JSON.parse(rd(d,'tools/skills/manifest.json')).version+'\n');
  fs.appendFileSync(path.join(d,'tools/skills/_shared/scripts/voice_lint.py'),'\nhand edit\n');
  fails(run(d,'sync-skills',['check'],{SKILLS_HOME:home}),/edited by hand: _shared\/scripts\/voice_lint\.py/,'hand edit fails');
});
test('A2: voice tracks are the niche packs of the pinned skills; the old names stay as aliases',()=>{
  const d=sandbox();fs.cpSync('tools',path.join(d,'tools'),{recursive:true});
  setSite(d,s=>{s.voice.track='ecommerce'});
  assert.doesNotMatch(run(d,'validate-source',['example','--draft']).stderr,/declare voice\.track/,'a niche pack name is a valid track');
  setSite(d,s=>{s.voice.track='not-a-pack'});
  fails(run(d,'validate-source',['example']),/declare voice\.track/,'an unknown track fails');
});

test('X1/X2: a broken page in another site does not affect this site\'s build',()=>{
  const d=sandbox();wr(d,'src/content/pages/othersite/en/broken.md','---\ntitle: 5\nrole: nonsense\n---\nhalf written');
  ok(run(d,'run-astro',['build','fixtures']),'fixtures builds while another site has a broken page');
  ok(run(d,'validate-dist',['fixtures']),'fixtures dist validates');
});
await asyncTest('X3: two sites build at the same time from empty caches',async()=>{
  const d=sandbox();
  const build=key=>new Promise(resolve=>{const c=spawn(process.execPath,['scripts/run-astro.mjs','build',key],{cwd:d});let out='';c.stdout.on('data',x=>out+=x);c.stderr.on('data',x=>out+=x);c.on('exit',code=>resolve({code,out}))});
  const [a,b]=await Promise.all([build('example'),build('fixtures')]);
  assert.equal(a.code,0,'example parallel build\n'+a.out);assert.equal(b.code,0,'fixtures parallel build\n'+b.out);
  assert.ok(fs.existsSync(path.join(d,'node_modules/.vite-example'))||fs.existsSync(path.join(d,'node_modules/.astro-example')),'per-site cache folders are used');
});
test('X4: uncommitted work in another site does not block this site\'s release; engine changes do',()=>{
  const d=sandbox();git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','base');
  wr(d,'src/content/pages/fixtures/en/wip.md','work in progress');wr(d,'projects/fixtures/notes.md','wip');
  assert.doesNotMatch(run(d,'release-check',['example']).stderr,/clean working tree/,'other-site work is ignored');
  wr(d,'scripts/new-engine-file.mjs','// change');
  assert.match(run(d,'release-check',['example']).stderr,/clean working tree for the engine and example[^\n]*scripts\/new-engine-file\.mjs/,'engine change blocks');
});
test('B7: scripts need an explicit site; no silent default',()=>{
  const d=sandbox();
  for(const s of ['validate-dist','validate-assets','lint-content','release-check','test-all','phase-gate','pipeline','package-deploy'])
    fails(run(d,s,[]),/Name the site explicitly/,`${s} without a site`);
  fails(run(d,'run-astro',['build']),/Name the site explicitly/,'run-astro without a site');
  fails(run(d,'validate-dist',['nosuchsite']),/unknown site "nosuchsite"/,'unknown site');
});

test('B5: batch re-acceptance needs Git and leaves never-accepted tasks to the ordered accept (end-to-end proof: samplesite, 22 tasks in one batch)',()=>{
  const d=sandbox();
  fails(run(d,'pipeline',['example','accept-batch']),/requires a Git repository/,'no git');
  git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','base');
  const r=run(d,'pipeline',['example','accept-batch']);ok(r,'nothing accepted: nothing to do');assert.match(r.stdout,/nothing to re-accept/,'pending tasks are left to the ordered accept');
});

await asyncTest('A8: title suffix follows the site option, never doubles the brand; long or duplicate titles fail',async()=>{
  const {documentTitle}=await import(new URL('../src/lib/titles.mjs',import.meta.url));
  const s=m=>({name:'Brand.org',seo:m?{titleSuffix:m}:undefined});
  assert.equal(documentTitle('Install guide',s()),'Install guide','default never');
  assert.equal(documentTitle('Install guide',s('always')),'Install guide | Brand.org','always');
  assert.equal(documentTitle('About Brand.org',s('always')),'About Brand.org','brand never twice');
  assert.equal(documentTitle('x'.repeat(55),s('fit')),'x'.repeat(55),'fit drops the suffix past 60');
  assert.equal(documentTitle('Short',s('fit')),'Short | Brand.org','fit keeps it when it fits');
  let d=sandbox();const f='src/content/pages/example/en/about.md';
  wr(d,f,rd(d,f).replace(/^title: .*$/m,'title: "'+'A very long title that keeps going well past the sixty character limit'+'"'));
  fails(run(d,'validate-source',['example']),/title is \d+ characters, over 60/,'long title');
  wr(d,f,rd(d,f).replace(/^title: (.*)$/m,'title: $1\ntitleLengthWaiver: "The official product name is this long."'));
  const w=run(d,'validate-source',['example']);assert.match(w.stderr,/\(waived: The official product name/,'waiver shown');assert.doesNotMatch(w.stderr,/over 60/,'reviewed waiver');
});

test('A3: sk-check runs the skills checks on token-resolved content; jargon, R30 and report mode',()=>{
  const d=sandbox();fs.cpSync('tools',path.join(d,'tools'),{recursive:true});
  ok(run(d,'sk-check',['example']),'example passes the skills checks');
  const home='src/content/pages/example/en/home.md';const before=rd(d,home);
  wr(d,home,before+'\nEvery hub page in the topical map links here.\n');
  fails(run(d,'sk-check',['example']),/SK CHECK FAIL[\s\S]*|VOICE-/,'pipeline jargon in the body fails');
  assert.match(run(d,'sk-check',['example']).stdout,/\[VOICE-[A-Z-]+\][^\n]*home\.md/,'finding points at the source file');
  wr(d,home,before);
  wr(d,'projects/example/sk-config.json',JSON.stringify({schemaVersion:1,hubBrand:'Zebra Brand'}));
  fails(run(d,'sk-check',['example']),/SK CHECK FAIL/,'R30: an inbound hub anchor without the brand fails');
  wr(d,'projects/example/sk-config.json',JSON.stringify({schemaVersion:1,hubBrand:'Zebra Brand',mode:'report',reason:'Content predates the bridge; fix list in the logs.'}));
  const r=run(d,'sk-check',['example']);ok(r,'report mode records without failing');assert.match(r.stdout,/SK CHECK REPORTED/);
  fails(run(d,'sk-check',['example','--enforce']),/SK CHECK FAIL/,'release enforces');
  wr(d,'projects/example/sk-config.json',JSON.stringify({schemaVersion:1,mode:'report',reason:'short'}));
  fails(run(d,'sk-check',['example']),/needs a reason/,'report mode needs a real reason');
  assert.ok(fs.existsSync(path.join(d,RUN,'test-logs/sk/summary.json')),'logs written with the skills version');
});

test('A4: Phase 8 measured gates must cite their sk-check log; typed numbers not in the log are rejected',()=>{
  const t8=rd(ROOT,'workflow/templates/phase-8-exit.md');
  const p8=t8.replace('status: not-started','status: complete').replace('date: null','date: 2026-11-01').replace('page: null','page: "/"').replace(/^NOT_[A-Z]+ — .*$/gm,'PASS — shown work [E-001]').replace(/^Publishable: no.*$/m,'Publishable: yes');
  const probs=(text,recs)=>checkReceipt({text,template:t8,phase:8,route:'/',records:recs}).problems.join('\n');
  const plain=new Map([['E-001',{}]]);
  for(const [g,c] of [['Gate 2','overlap'],['Gate 3','voice_lint'],['Gate 4','linkgraph'],['Gate 7','volatile_facts']])assert.match(probs(p8,plain),new RegExp(`${g}[^\\n]*must cite the ${c} log`),`${g} needs its log`);
  const dir=fs.mkdtempSync(path.join(suite,'a4-'));fs.mkdirSync(path.join(dir,'test-logs/sk'),{recursive:true});
  const recs=new Map([['E-001',{}]]);let n=10;
  const text=Object.entries({'Gate 2':'overlap','Gate 3':'voice_lint','Gate 4':'linkgraph','Gate 7':'volatile_facts'}).reduce((t,[g,c])=>{
    const f=path.join(dir,'test-logs/sk',c+'.json');fs.writeFileSync(f,JSON.stringify({check:c,errors:0,warnings:3,pairs:[{shared:3}]}));
    const id=`E-0${n++}`;recs.set(id,{type:'internal-artifact',source:'repo:'+f.replaceAll('\\','/')});
    return t.replace(new RegExp(`(## ${g}[^\\n]*\\n)PASS — shown work \\[E-001\\]`),`$1PASS — 3 warnings, 0 errors in the log [E-001] [${id}]`);
  },p8);
  assert.doesNotMatch(probs(text,recs),/must cite|not found in the cited/,'logged numbers pass');
  const typed=text.replace(/(## Gate 2[^\n]*\n)PASS — 3 warnings/,'$1PASS — overlap 0.3% (hand count), 3 warnings');
  assert.match(probs(typed,recs),/Gate 2[^\n]*states 0\.3, not found in the cited overlap log/,'a typed number is rejected');
});

test('A5: import-content brings in only Phase-8-done skills pages, with provenance, and the site still validates',()=>{
  const d=sandbox();const sp=path.join(d,'skills-project');
  const page=(slug,id,p8,draft)=>{fs.mkdirSync(path.join(sp,'pages',id,'p4-draft'),{recursive:true});fs.mkdirSync(path.join(sp,'pages',id,'p3-brief'),{recursive:true});
    fs.writeFileSync(path.join(sp,'pages',id,'workorder.json'),JSON.stringify({schema:'workorder/1',slug,phases:{'8':{status:p8,finished:'2026-11-20'}}}));
    fs.writeFileSync(path.join(sp,'pages',id,'p4-draft','draft.md'),draft);
    fs.writeFileSync(path.join(sp,'pages',id,'p3-brief','seo.csv'),`slug,seo_title,meta_description,h1,focus_keyword\n${slug},"Set up the thing step by step","How to set up the thing in four steps, what each step does and how to tell it worked.","How to set up the thing",set up thing\n`)};
  wr(d,'skills-project/map.json',JSON.stringify({pages:[{slug:'/setup/',role:'pillar',parent:'/',canonical_query:'set up thing'},{slug:'/later/',role:'spoke',parent:'/setup/',canonical_query:'later thing'},{slug:'/held/',role:'spoke',parent:'/setup/',canonical_query:'held thing'}]}));
  page('/setup/','setup','done','# How to set up the thing\n\nSetting up the thing takes four steps and about ten minutes.\n\n## Step one\n\nOpen the settings and switch the option on.\n');
  page('/later/','later','in_progress','# Later\n\nNot audited yet.\n');
  page('/held/','held','done','# Held\n\nTested on: {{HELD-01 device list}}.\n');
  const r=run(d,'import-content',['example','--from',sp]);ok(r,'import');
  assert.match(r.stdout,/IMPORTED \/setup\/ → src\/content\/pages\/example\/en\/setup\.md/);
  assert.match(r.stdout,/REFUSED \/later\/: Phase 8 is in_progress/,'not audited → refused');
  assert.match(r.stdout,/REFUSED \/held\/: 1 open operator input/,'open input → refused');
  assert.match(rd(d,'src/content/pages/example/en/setup.md'),/^title: "Set up the thing step by step"$/m,'SEO title from the brief');
  assert.match(rd(d,'src/content/pages/example/en/setup.md'),/^hero: "How to set up the thing"$/m,'H1 becomes the hero');
  assert.ok(JSON.parse(rd(d,'projects/example/site-tree.json')).pages.some(p=>p.path==='/setup/'&&p.role==='pillar'),'site-tree row');
  assert.match(rd(d,`${RUN}/imported.json`),/setup\.md/,'declared as imported work');
  // The example site requires es/ar translations and a finished link graph; those are the only open items — the
  // imported page's frontmatter, evidence record and imported.json waiver are valid.
  const v=run(d,'validate-source',['example','--draft']);
  const lines=v.stderr.split(/\r?\n/).filter(l=>/\.md:|\.json:/.test(l));
  assert.ok(lines.length&&lines.every(l=>/missing (es|ar) translation|does not link its pillar|orphan page|missing parent link/.test(l)),'only translation and link-graph work remains\n'+v.stderr);
});

await asyncTest('G1: page types, roles, hero variants and compositions live only in the registry',async()=>{
  const reg=await import(new URL('../src/lib/registry.mjs',import.meta.url));
  const lists=[reg.PAGE_TYPES,reg.PAGE_ROLES,reg.HERO_VARIANTS,reg.COMPOSITIONS].map(l=>l.map(x=>`'${x}'`).join(','));
  const files=[...lib.walk(path.join(ROOT,'src')),...lib.walk(path.join(ROOT,'scripts'))].filter(f=>/\.(mjs|ts|astro)$/.test(f)&&!/registry\.mjs$|test-regressions\.mjs$/.test(f));
  for(const f of files){const t=fs.readFileSync(f,'utf8');for(const l of lists)assert.ok(!t.includes(l),`${path.relative(ROOT,f)} keeps its own copy of a registry list`)}
});

test('nav: pages outside the header menu are still in the footer, with short names; long menus collapse on tablets',()=>{
  const d=sandbox();
  addPage(d,{navOrder:120,role:'spoke',parent:'/',title:'Audio guide | Example Site',canonicalQuery:'audio q'},'Body.','audio');
  addPage(d,{navOrder:5,title:'Legal note',canonicalQuery:'note q'},'Body.','note');
  ok(run(d,'run-astro',['build','example','--draft']),'build');
  const html=rd(d,'dist/example/audio/index.html');const footer=html.slice(html.lastIndexOf('<footer'));const header=html.slice(html.indexOf('<header'),html.indexOf('</header>'));
  assert.match(footer,/href="\/audio\/"[^>]*>Audio guide</,'a page outside the menu is in the footer, without the site suffix');
  assert.match(footer,/href="\/note\/"/,'a utility page is in the footer whatever its navOrder');
  assert.doesNotMatch(header,/href="\/audio\/"/,'header menu unchanged');
  assert.match(html,/<li aria-current="page"[^>]*>Audio guide<\/li>/,'breadcrumb uses the short name');
  assert.match(fs.readFileSync('src/components/Header.astro','utf8'),/@media\(max-width:63\.99rem\)\{\s*\.bar/,'tablet widths get the Menu button');
});
await asyncTest('schema: a page keeps its own skills JSON-LD; framework types, open values and hidden FAQ text stay out',async()=>{
  const {pageSchema}=await import(new URL('./page-schema.mjs',import.meta.url));
  const d=sandbox();
  const faq=(q,a)=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}});
  wr(d,'skills/p5-schema/x.jsonld.json',JSON.stringify({'@graph':[
    {'@type':'Organization',url:'https://real.test/'},{'@type':'BreadcrumbList'},
    {'@type':'WebApplication','@id':'https://real.test/a/#app',name:'App',screenshot:'{{LOGO_URL}}'},
    {'@type':['WebPage','FAQPage'],datePublished:'{{PUBLISH_DATE}}',mainEntity:[faq('Is it free?','Yes, it is free.'),faq('Is it hidden?','This is not on the page.')]},
    {'@type':'Article',headline:'x'}]}));
  const r=pageSchema(path.join(d,'skills'),{text:'# A\n\n### Is it free?\n\nYes, it is **free**.\n',tool:false,pagePath:'/a/'});
  assert.deepEqual(r.nodes.map(n=>n['@type']),['WebApplication','FAQPage']);
  assert.equal(r.nodes[0]['@id'],'{{site:origin}}/a/#app','the address follows the site config');
  assert.ok(!('screenshot' in r.nodes[0]),'open value left out');
  assert.deepEqual(r.nodes[1].mainEntity.map(q=>q.name),['Is it free?']);
  assert.match(r.notes.join(' '),/1 of 2 entries/);
  assert.deepEqual(pageSchema(path.join(d,'none'),{text:'',tool:true,pagePath:'/'}),{nodes:[],notes:[]},'a project without schema adds nothing');
});
await asyncTest('css: a page drops only the rules whose composition it does not render',async()=>{
  const {pruneRules,minifyCss}=await import(new URL('./prune-css.mjs',import.meta.url));
  assert.equal(minifyCss('/* note */\n.a  {  margin: 0px ;  }\n'),'.a{margin:0}','site stylesheets are minified');
  const has={cls:c=>c==='b-steps',attr:(n,v)=>v==='band'};
  const css='@font-face{font-family:x}.b-steps li{a:1}.b-media img{b:2}.b-media p,.x{c:3}:not(.b-media){d:4}[data-variant=band] h1{e:5}[data-variant="split"] h1{f:6}@media (min-width:1px){.b-media{g:7}}.q::after{content:"}"}';
  assert.equal(pruneRules(css,has),'@font-face{font-family:x}.b-steps li{a:1}.x{c:3}:not(.b-media){d:4}[data-variant=band] h1{e:5}.q::after{content:"}"}');
});
test('tool anchor: tool.json "anchor" is a plain id and Hero puts it on the tool wrapper',()=>{
  assert.match(fs.readFileSync('src/components/Hero.astro','utf8'),/id=\{toolModule\.anchor\}/);
  assert.match(fs.readFileSync('src/lib/tools.mjs','utf8'),/anchor must be a plain id/);
  assert.match(fs.readFileSync('docs/lessons.md','utf8'),/validate-dist/,'lessons are kept');
});
test('back to top, ads.txt, sitemap and robots are built for every site',()=>{
  const d=sandbox();ok(run(d,'run-astro',['build','fixtures']),'build fixtures');
  const html=rd(d,'dist/fixtures/index.html');
  assert.match(html,/<button class="to-top"[^>]*aria-label="Back to top"[^>]*hidden/,'button, hidden until scrolled');
  assert.match(html,/<script data-fw="top">/);
  for(const f of ['ads.txt','sitemap.xml','robots.txt','404.html'])assert.ok(fs.existsSync(path.join(d,'dist/fixtures',f)),f);
});
test('tool import: px type becomes rem and a self-framed tool is not framed twice; a lone home link draws no menu',()=>{
  const d=sandbox();
  wr(d,'own.html','<div id="calc" role="group"><style>#calc{border:1px solid #ccc;font-size:20px}</style><h3 class="t">Tool</h3><h3>More</h3><output style="font-size:13px"></output><script>document.querySelector("output").textContent=1</script></div>');
  ok(run(d,'import-tool',['fixtures','own','--from','own.html']),'import');
  const html=rd(d,'src/tools/fixtures/own/tool.html');
  assert.match(html,/<h2 class="t">Tool<\/h2><h3>More<\/h3>/,'only the tool title becomes h2');
  assert.match(html,/font-size:1\.25rem/);assert.match(html,/font-size:0\.8125rem/);assert.doesNotMatch(html,/font-size:\d+px/);
  assert.equal(JSON.parse(rd(d,'src/tools/fixtures/own/tool.json')).surface,'own');
  assert.match(fs.readFileSync('src/components/Header.astro','utf8'),/const bare=nav\.length<2&&alternates\.length<2/);
});
test('tool page: sticky-safe hero, split panes, ordered headings and a second brand colour',()=>{
  const hero=fs.readFileSync('src/components/Hero.astro','utf8');
  assert.match(hero,/overflow:clip\}/,'a tool\'s sticky bar can stick');assert.match(hero,/\[data-split\]>\[data-pane\]/);
  assert.doesNotMatch(fs.readFileSync('src/components/Sections.astro','utf8'),/toolIntro/,'content headings stay where the draft puts them');
  assert.match(fs.readFileSync('scripts/design-check.mjs','utf8'),/heading levels must not skip/);
  const v=designLib.designVars({...resolveDesign({key:'no-such-site'}),secondary:'#123456'});
  assert.match(v,/--secondary:#123456/);assert.doesNotMatch(designLib.designVars(resolveDesign({key:'no-such-site'})),/--secondary/);
});
await asyncTest('tool kit: a wtb tool takes the site colours and two panes; other tools are untouched',async()=>{
  const {fitToolKit}=await import(new URL('./tool-kit.mjs',import.meta.url));
  const html='<div id="a" class="wtb-tool">\n<style>#a{--wtb-accent:#000000;--wtb-green:#111111}</style>\n<h3 class="wtb-title">T</h3>\n<div class="wtb-group"></div>\n  <div class="wtb-peek"></div>\n  <div class="wtb-result">r</div>\n<p class="wtb-status">s</p>\n</div>';
  const r=fitToolKit(html,{accent:'#d6360b',secondary:'#147a42',heading:'#32363e'});
  assert.ok(r.split&&r.coloured);assert.match(r.markup,/--wtb-accent:#d6360b/);assert.match(r.markup,/--wtb-green:#147a42/);
  assert.match(r.markup,/class="wtb-tool" data-split/);assert.equal((r.markup.match(/data-pane="(in|out)"/g)||[]).length>=2,true);
  assert.ok(r.markup.indexOf('wtb-peek')>r.markup.indexOf('data-pane="in"')&&r.markup.indexOf('wtb-peek')<r.markup.indexOf('<div data-pane="out"'),'peek stays between the panes');
  assert.equal(fitToolKit('<form id="x"></form>',{accent:'#d6360b'}).markup,'<form id="x"></form>');
});
await asyncTest('menu follows the topical map: spokes under their pillar, long lists grouped, nothing dropped',async()=>{
  const {siteTree,menuItems}=await import(new URL('../src/lib/nav.mjs',import.meta.url));
  const p=(path,role,parent,pageType,n=100)=>({data:{path,role,parent,pageType,navOrder:n}});
  const pages=[p('/','hub',null,'tool',0),p('/a/','pillar','/'),p('/a/x/','spoke','/a/'),p('/a/x/y/','spoke','/a/x/'),...[1,2,3,4,5,6,7].map(i=>p(`/t${i}/`,'pillar','/','tool')),p('/m/','pillar','/'),p('/legal/','utility','/')];
  const t=siteTree(pages);assert.deepEqual(t.pillars[0].children.map(c=>c.data.path),['/a/x/','/a/x/y/']);
  const items=menuItems(pages);assert.ok(items.length<=7);
  const shown=items.flatMap(i=>[...(i.page?[i.page.data.path]:[]),...(i.children||[]).map(c=>c.data.path)]);
  for(const x of pages.filter(x=>x.data.role!=='utility'))assert.ok(shown.includes(x.data.path),x.data.path);
  assert.equal(menuItems([p('/','utility',null,'',0),p('/n/','utility',null,'',10)]).length,2,'a site without a map keeps the flat menu');
});
await asyncTest('brand and pictures: logo roles, picture placement without touching wording, site check wiring',async()=>{
  const {suggestRoles}=await import(new URL('./brand-kit.mjs',import.meta.url));
  const c=(hex,rgb,share)=>({hex,rgb,share});
  const r=suggestRoles([c('#D4360A',[212,54,10],60),c('#15783B',[21,120,59],20),c('#32363E',[50,54,62],20)]);
  assert.equal(r.accent,'#D4360A');assert.equal(r.secondary,'#15783B');assert.equal(r.heading,'#32363E');
  const d=sandbox();const cwd=process.cwd();
  wr(d,'src/content/pages/s/en/p.md','---\npath: /p/\n---\n## One\n\nFirst.\n\n## Two\n\nSecond.\n\nThird.\n');
  const {placePictures}=await import(new URL('./place-pictures.mjs',import.meta.url));
  process.chdir(d);try{placePictures('s','en',[{page:'/p/',id:'h',hero:true},{page:'/p/',id:'f',hero:false}])}finally{process.chdir(cwd)}
  const out=rd(d,'src/content/pages/s/en/p.md');
  assert.match(out,/heroImage: h\n---/);assert.match(out,/## Two\n\nSecond\.\n\n\{\{image:f\}\}\n\nThird\./);
  assert.match(fs.readFileSync('scripts/check-all.mjs','utf8'),/site-check\.mjs/);
});
await asyncTest('illustrations: general motifs in site colours; a picture lands in the named section only',async()=>{
  const {MOTIFS}=await import(new URL('./illustration-motifs.mjs',import.meta.url));
  for(const [name,draw] of Object.entries(MOTIFS)){const svg=draw({a:'#111111',b:'#222222',k:'#333333',t:'#444444',l:'#555555'});assert.ok(svg.length>40&&!/<text|undefined|NaN/.test(svg),name)}
  const d=sandbox();const cwd=process.cwd();
  wr(d,'src/content/pages/s/en/p.md','---\npath: /p/\n---\n## One\n\nA.\n\n## Copy the link {#copy}\n\nB.\n\nC.\n\n## Three\n\nD.\n');
  const {placePictures}=await import(new URL('./place-pictures.mjs',import.meta.url));
  process.chdir(d);let log;try{log=placePictures('s','en',[{page:'/p/',id:'x',after:'Copy the link'},{page:'/p/',id:'y',after:'Missing'}])}finally{process.chdir(cwd)}
  assert.match(rd(d,'src/content/pages/s/en/p.md'),/B\.\n\n\{\{image:x\}\}\n\nC\.\n\n## Three\n\nD\./);
  assert.match(log.join(' '),/NOT PLACED y/);
  wr(d,'src/content/pages/s/en/p.md','---\npath: /p/\n---\n## Copy the link\n\nB.\n\n{{image:art-link-p}}\n\nC.\n');
  process.chdir(d);try{placePictures('s','en',[{page:'/p/',id:'shot-real',after:'Copy the link'}])}finally{process.chdir(cwd)}
  const swapped=rd(d,'src/content/pages/s/en/p.md');assert.doesNotMatch(swapped,/art-link-p/,'the drawing gives way');assert.match(swapped,/\{\{image:shot-real\}\}/);
});
test('B1: breadcrumbs follow the hub > pillar > spoke chain, visible and in BreadcrumbList',()=>{
  const d=sandbox();ok(run(d,'run-astro',['build','fixtures']),'build fixtures');
  const html=rd(d,'dist/fixtures/guides/download/index.html');
  assert.match(html,/<nav class="crumbs wrap" aria-label="Breadcrumb"><ol><li><a href="\/">[^<]+<\/a><\/li><li><a href="\/guides\/">[^<]+<\/a><\/li><li aria-current="page">/,'visible chain');
  const crumb=JSON.parse(html.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"BreadcrumbList".*?)<\/script>/)[1]);
  assert.deepEqual(crumb.itemListElement.map(x=>new URL(x.item).pathname),['/','/guides/','/guides/download/'],'schema matches the visible chain');
  assert.doesNotMatch(rd(d,'dist/fixtures/index.html'),/class="crumbs/,'no breadcrumb on the hub');
});
await asyncTest('T4/B2: scheduled release and real dates decide indexability, sitemap and hreflang',async()=>{
  const r=await import(new URL('../src/lib/release.mjs',import.meta.url));
  const site={production:true};
  assert.equal(r.isIndexable(site,{status:'approved'},'2026-12-01'),true,'approved, no schedule');
  assert.equal(r.isIndexable(site,{status:'approved',releaseAt:'2026-12-05'},'2026-12-01'),false,'scheduled for later: noindex');
  assert.equal(r.isIndexable(site,{status:'approved',releaseAt:'2026-12-05'},'2026-12-05'),true,'released on its date without a new approval');
  assert.equal(r.isIndexable({production:false},{status:'approved'},'2026-12-05'),false,'staging never indexes');
  assert.equal(r.isIndexable(site,{status:'draft'},'2026-12-05'),false,'draft never indexes');
  assert.equal(r.publishedOn({releaseAt:new Date('2026-12-05'),published:'2026-11-01'}),'2026-12-05','datePublished = releaseAt');
  assert.equal(r.modifiedOn({releaseAt:'2026-12-05',updated:'2027-01-10'}),'2027-01-10','dateModified = updated');
  assert.equal(r.modifiedOn({releaseAt:'2026-12-05'}),'2026-12-05','lastmod falls back to the release date');
  const page=rd(ROOT,'src/pages/[...path].astro');assert.match(page,/translationKey===entry\.data\.translationKey&&indexable\(p\)/,'hreflang alternates use the same indexability rule');
});

test('T5/B6: Workers package (wrangler, cache and security headers), deploy-button approval, 404 inside the layout',()=>{
  const d=sandbox();ok(run(d,'run-astro',['build','fixtures']),'build');
  const r=run(d,'package-deploy',['fixtures','cloudflare-workers']);ok(r,'package');
  const pkg=r.stdout.match(/PACKAGE READY \(not deployed\): (.+)/)[1].trim();
  const w=JSON.parse(fs.readFileSync(path.join(pkg,'wrangler.jsonc'),'utf8'));
  assert.equal(w.assets.directory,'./site');assert.equal(w.assets.not_found_handling,'404-page');assert.equal(w.workers_dev,true,'staging: workers.dev, no custom domain');
  const h=fs.readFileSync(path.join(pkg,'site','_headers'),'utf8');
  assert.match(h,/\/_astro\/\*\n  Cache-Control: public, max-age=31536000, immutable/,'hashed files cached for a year');
  assert.match(h,/X-Robots-Tag: noindex/,'staging is noindex by header too');
  assert.ok(JSON.parse(fs.readFileSync(path.join(pkg,'deployment-manifest.json'),'utf8')).files.some(f=>f.path==='site/index.html'),'manifest lists the served files');
  const nf=rd(d,'dist/fixtures/404.html');assert.match(nf,/<header/,'404 has the site header');assert.match(nf,/noindex/,'404 is noindex');assert.match(nf,/class="notfound-links"/,'404 lists guides');
  setSite(d,s=>{s.approval={mode:'deploy-button',ownerKey:null}});git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','base');
  const rc=run(d,'release-check',['example']);
  assert.doesNotMatch(rc.stderr,/approval\.ownerKey|approval tag/,'deploy-button mode needs no signed tag');
  setSite(d,s=>{s.approval={ownerKey:null}});git(d,'commit','-qam','signed-tag mode');
  assert.match(run(d,'release-check',['example']).stderr,/approval\.ownerKey/,'default mode still requires the signed tag');
});
test('P8/G5: CI tests only the sites a change touches; engine changes test every site',()=>{
  const d=sandbox();git(d,'init','-q');git(d,'add','-A');git(d,'commit','-qm','base');const base=git(d,'rev-parse','HEAD');
  wr(d,'src/content/pages/example/en/about.md',rd(d,'src/content/pages/example/en/about.md')+'\nMore.\n');git(d,'commit','-qam','site change');
  assert.deepEqual(JSON.parse(run(d,'ci-sites',[base]).stdout).sort(),['example','fixtures'],'site change: that site + fixtures');
  const mid=git(d,'rev-parse','HEAD');wr(d,'scripts/lib.mjs',rd(d,'scripts/lib.mjs')+'\n// engine\n');git(d,'commit','-qam','engine change');
  assert.equal(JSON.parse(run(d,'ci-sites',[mid]).stdout).length,fs.readdirSync(path.join(d,'sites')).length,'engine change: every site');
});

test('A7: ads, consent and analytics from config — reserved slots, no slot above the H1 or beside a CTA, policy names every provider',()=>{
  const d=sandbox();
  const pp='src/content/pages/fixtures/en/privacy-policy.md';const policy=rd(d,pp);
  wr(d,pp,policy.replace('Google AdSense','an ad network'));
  fails(run(d,'validate-source',['fixtures']),/loads Google AdSense, but the privacy policy does not name it/,'undisclosed provider fails');
  wr(d,pp,policy+'\nWe also use Microsoft Clarity.\n');
  assert.match(run(d,'validate-source',['fixtures']).stderr,/names Microsoft Clarity, but .*monetization\.json does not load it/,'over-promising policy warns');
  wr(d,pp,policy);ok(run(d,'run-astro',['build','fixtures']),'build with ads');ok(run(d,'validate-dist',['fixtures']),'dist passes with ads');
  const dl=rd(d,'dist/fixtures/guides/download/index.html');
  assert.ok(dl.indexOf('class="ad-slot"')>dl.indexOf('<h1'),'slot below the H1');
  assert.match(dl,/<aside class="ad-slot"[^>]*style="--ad-h:280px;--ad-h-d:250px"/,'height reserved');
  assert.doesNotMatch(rd(d,'dist/fixtures/privacy-policy/index.html'),/class="ad-slot"/,'no ads on legal pages');
  assert.match(rd(d,'dist/fixtures/ads.txt'),/pub-0000000000000000, DIRECT/,'ads.txt from config');
  const idx=path.join(d,'dist/fixtures/guides/download/index.html');
  fs.writeFileSync(idx,dl.replace('<h1','<aside class="ad-slot" data-ad-slot-id="x"></aside><h1'));
  const v=run(d,'validate-dist',['fixtures']);fails(v,/ad slot without a reserved height/,'unreserved slot fails');assert.match(v.stderr,/ad slot above the H1/,'slot above H1 fails');
  fs.writeFileSync(idx,dl.replace('<script async src="https://pagead2','<script async src="https://evil.example/x.js"></script><script async src="https://pagead2'));
  fails(run(d,'validate-dist',['fixtures']),/third-party request to https:\/\/evil\.example/,'unconfigured origin still blocked');
});

test('A6: brand font is self-hosted and preloaded; Feather icons fill card tiles; unknown icon names fail',()=>{
  const d=sandbox();fs.cpSync('public/fixtures',path.join(d,'public/fixtures'),{recursive:true});
  ok(run(d,'brand-font',['fixtures','poppins','--apply']),'brand font copied');
  assert.ok(fs.existsSync(path.join(d,'public/fixtures/fonts/poppins-latin-700-normal.woff2'))&&fs.existsSync(path.join(d,'public/fixtures/fonts/LICENSE-poppins.txt')),'font files and licence copied');
  const plan=`projects/fixtures/runs/2026-11-09-fixture/design/pages/download/section-plan.json`;const p=JSON.parse(rd(d,plan));
  p.sections[0].composition='cards';p.sections[0].icons=['download','shield','smartphone'];wr(d,plan,JSON.stringify(p));
  const page='src/content/pages/fixtures/en/download.md';
  wr(d,page,rd(d,page).replace(/(## [^\n]+\n)/,'$1\n- **Get the file** from the download button.\n- **Check the hash** against the table.\n- **Install it** on the phone.\n\n'));
  ok(run(d,'run-astro',['build','fixtures']),'build');const html=rd(d,'dist/fixtures/guides/download/index.html');
  assert.match(html,/<link rel="preload" href="\/fonts\/poppins-latin-700-normal\.woff2" as="font" type="font\/woff2" crossorigin/,'heading weight preloaded');
  assert.match(html,/@font-face\{font-family:"Poppins";src:url\(\/fonts\/poppins-latin-400-normal\.woff2\)[^}]*font-display:swap\}/,'self-hosted face with swap');
  assert.match(html,/<span class="tile" data-icon="download" aria-hidden="true"><svg class="icon"/,'Feather icon in the card tile');
  ok(run(d,'validate-dist',['fixtures']),'dist passes with font and icons');
  p.sections[0].icons=['download','not-an-icon'];wr(d,plan,JSON.stringify(p));
  fails(run(d,'validate-source',['fixtures']),/icon "not-an-icon" is not a Feather icon name/,'unknown icon fails');
});

test('T1: module tools — packed with hashed names, JS only on the tool page within its budget, lazy files on demand, labels per locale',()=>{
  const d=sandbox();ok(run(d,'run-astro',['build','fixtures']),'build packs the tool');
  const m=JSON.parse(rd(d,'public/fixtures/tools/unit-converter/manifest.json'));
  assert.match(m.entry,/^\/tools\/unit-converter\/tool\.[0-9a-f]{10}\.js$/,'hashed entry');
  assert.match(rd(d,'public/fixtures/tools/unit-converter/'+path.basename(m.entry)),new RegExp(`\\./${path.basename(m.lazy['table.js']).replace('.','\\.')}`),'lazy import rewritten to the hashed file');
  const hub=rd(d,'dist/fixtures/index.html');assert.match(hub,new RegExp(`<script type="module" src="${m.entry}">`),'entry on the tool page');
  assert.ok(!hub.includes(path.basename(m.lazy['table.js'])),'lazy file not in the HTML');
  assert.doesNotMatch(rd(d,'dist/fixtures/guides/index.html'),/\/tools\//,'no tool script on other pages');
  ok(run(d,'validate-dist',['fixtures']),'dist passes');
  const spec='src/tools/fixtures/unit-converter/tool.json';const s=JSON.parse(rd(d,spec));
  wr(d,spec,JSON.stringify({...s,budget:{initial:100}}));ok(run(d,'run-astro',['build','fixtures','--draft']),'rebuild');
  fails(run(d,'validate-dist',['fixtures']),/tool unit-converter loads \d+ bytes of JavaScript, over its budget 100/,'over budget fails');
  wr(d,spec,JSON.stringify({...s,strings:{}}));fails(run(d,'validate-source',['fixtures']),/strings for locale "en" are missing/,'labels needed for every page language');
  wr(d,spec,JSON.stringify(s));wr(d,'src/tools/fixtures/unit-converter/tool.html','<form></form><script>alert(1)</script>');
  fails(run(d,'validate-source',['fixtures']),/markup must not contain <script>/,'code stays out of the markup');
});

test('G5/T2: the general Worker template passes its own tests (signed links, rate limit, report, config, CORS)',()=>{
  const r=spawnSync(process.execPath,['workers/template/test.mjs'],{cwd:ROOT,encoding:'utf8'});
  assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/WORKER TEMPLATE PASS: \d+ tests/);
});

test('G5/T3: the general monitoring Worker passes its own tests (checks, alert rules, channels, weekly summary)',()=>{
  const r=spawnSync(process.execPath,['workers/monitor/test.mjs'],{cwd:ROOT,encoding:'utf8'});
  assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/MONITOR TEMPLATE PASS: \d+ tests/);
});

test('T1b: import-tool turns a self-contained HTML tool into a module tool; refuses what would break; menu stays small',()=>{
  const d=sandbox();
  const frag='<div id="calculator"><style>.x{color:#000}</style><label for="a">A</label><input id="a" type="number" value="2"><output id="o"></output><script>(function(){var a=document.getElementById("a");document.getElementById("o").textContent=a.value*2})();</script></div>';
  wr(d,'tool.html.src','<!doctype html><html><body><!-- SHIPPABLE FRAGMENT STARTS HERE -->'+frag+'<!-- SHIPPABLE FRAGMENT ENDS HERE --></body></html>');
  ok(run(d,'import-tool',['fixtures','doubler','--from','tool.html.src']),'import');
  const dir='src/tools/fixtures/doubler/';
  assert.doesNotMatch(rd(d,dir+'tool.html'),/<script|<body/,'markup only');assert.match(rd(d,dir+'tool.html'),/id="calculator"[\s\S]*<style>/,'anchor id and style kept');
  assert.match(rd(d,dir+'tool.js'),/textContent=a\.value\*2/,'code moved');assert.ok(JSON.parse(rd(d,dir+'tool.json')).budget.initial>0);
  wr(d,'bad.html','<div><script src="https://cdn.test/x.js"></script></div>');fails(run(d,'import-tool',['fixtures','bad','--from','bad.html']),/external script/,'external script refused');
  wr(d,'bad2.html','<div><button onclick="go()">x</button><script>function go(){}</script></div>');fails(run(d,'import-tool',['fixtures','bad2','--from','bad2.html']),/on\*= handlers/,'inline handler refused');
  const f='src/content/pages/example/en/about.md';
  wr(d,f,rd(d,f).replace(/^navOrder: .*$/m,'navOrder: 10').replace(/^title: .*$/m,'title: A very long page title for the menu'));
  fails(run(d,'validate-source',['example']),/header menu with a long title; set a short navLabel/,'long menu label');
});

test('decision 2: a deploy-button production site is not asked for a signing key; signed-tag mode still is',()=>{
  const d=sandbox();setSite(d,s=>{s.production=true;s.approval={mode:'deploy-button',ownerKey:null}});
  assert.doesNotMatch(run(d,'validate-source',['example']).stderr,/requires approval\.ownerKey/,'deploy button needs no key');
  setSite(d,s=>{s.approval={ownerKey:null}});
  fails(run(d,'validate-source',['example']),/requires approval\.ownerKey/,'signed-tag mode still needs it');
});

// ---------------------------------------------------------------- band layout (section library, src/lib/compose.mjs)
const compose=await import(new URL('../src/lib/compose.mjs',import.meta.url));
test('bands: section library picks compositions from the content shape; neighbours never share a composition or band',()=>{
  const C=compose;
  assert.deepEqual(C.blocks('<p>a</p>\n<ul><li>x<ul><li>y</li></ul></li></ul>\n<h3 id="q">Q?</h3>').map(b=>b.tag),['p','ul','h3'],'nested lists stay one block');
  assert.equal(C.candidates('<h2>How to do it</h2><p>x</p><ol><li>a</li><li>b</li><li>c</li></ol>')[0],'steps');
  assert.equal(C.candidates('<h2>Example</h2><table><thead><tr><th>A</th><th>Size</th></tr></thead><tbody><tr><td>x</td><td>3.8 MB</td></tr><tr><td>y</td><td>120 ml</td></tr></tbody></table>')[0],'figures','numbers in the last column → figures');
  assert.equal(C.candidates('<h2>When it fails</h2><table><thead><tr><th>Problem</th><th>What happens</th></tr></thead><tbody><tr><td>x</td><td>It stops</td></tr></tbody></table>')[0],'cases');
  assert.equal(C.candidates('<h2>What you get</h2><ul><li><strong>A</strong> one</li><li><strong>B</strong> two</li><li><strong>C</strong> three</li></ul>')[0],'cards');
  assert.equal(C.candidates('<h2>Devices</h2><h3>iPhone</h3><p>a</p><h3>Android</h3><p>b</p>')[0],'groups');
  assert.equal(C.candidates('<h2>FAQ</h2><h3>Why?</h3><p>a</p><h3>How?</h3><p>b</p>')[0],'faq');
  assert.equal(C.candidates('<h2>Data</h2><p>Short statement of two sentences.</p>')[0],'statement');
  const plan=C.planBands(['<h2>A</h2><p>x</p>','<h2>B</h2><p>y</p>','<h2>C</h2><p>z</p>','<h2>D</h2><p>w</p>'],{pictures:2});
  plan.forEach((s,i)=>{if(i){assert.notEqual(s.composition,plan[i-1].composition,`composition repeats at ${i}`);assert.notEqual(s.band,plan[i-1].band,`band repeats at ${i}`)}});
  assert.ok(plan.filter(s=>s.band==='ink').length<=1,'one ink band at most');assert.ok(plan.some(s=>s.composition==='media'),'a picture section when the site has pictures');
  assert.equal(C.planBands(['<h2>A</h2><p>x</p>'],{plan:{status:'draft',sections:[{heading:'A',composition:'reading'}]}})[0].composition,'reading','a section plan wins');
  // words are only wrapped: every word of the section is still there
  const sec='<h2 id="s">What you can track</h2><p>Lead line.</p><ul><li><strong>Pots</strong> with width.</li><li><strong>Beds</strong> in metres.</li><li><strong>Trays</strong> for seeds.</li></ul><p>After note.</p>';
  const out=C.renderBand(sec,{composition:'cards',band:'white'},{svg:n=>`<svg aria-hidden="true" data-n="${n}"></svg>`,sections:{marks:'icon',faq:'grid',split:'brand'}});
  const words=h=>sectionsLib.decodeHtmlText(h).split(/\s+/).filter(Boolean).sort().join(' ');
  assert.equal(words(out),words(sec),'no word added or lost');assert.match(out,/<ul class="b-cards" role="list">/,'list semantics kept');assert.match(out,/<div class="b-lead"><p>Lead line\.<\/p><\/div>/);
  const faq=C.renderBand('<h2 id="f">FAQ</h2><h3 id="a">One?</h3><p>Yes.</p><h3 id="b">Two?</h3><p>No.</p>',{composition:'faq',band:'white'},{svg:()=>'',sections:{marks:'none',faq:'grid'}});
  assert.match(faq,/<div class="b-q"><h3 id="a">One\?<\/h3><p>Yes\.<\/p><\/div>/,'visible questions: real h3, answer shown');assert.doesNotMatch(faq,/<details|<summary/,'nothing hidden');
  const cases=C.renderBand('<h2 id="c">Fails</h2><table><thead><tr><th>Problem</th><th>What happens</th></tr></thead><tbody><tr><td>x</td><td>y</td></tr></tbody></table>',{composition:'cases',band:'page'},{svg:()=>'',sections:{marks:'none'}});
  assert.match(cases,/<th role="columnheader">Problem<\/th>/);assert.match(cases,/<td role="cell" data-label="What happens">y<\/td>/,'phone card labels come from the header cells');
});
test('bands: closing line, intro panel, hidden notes, accent words and device icons come from the content only',()=>{
  const C=compose;
  const r=C.extractClosing('<h2>FAQ</h2><h3>Q?</h3><p>A.</p>\n<p>Paste a link into the <a href="/#tool">box</a> to see it.</p>');
  assert.equal(r.closing,'Paste a link into the <a href="/#tool">box</a> to see it.');assert.doesNotMatch(r.chunk,/Paste a link/,'moved, not copied');
  assert.equal(C.extractClosing('<h2>X</h2><p>Only line <a href="/#t">here</a>.</p>').closing,null,'a section that is only the line keeps it');
  assert.equal(C.extractClosing('<h2>X</h2><p>a</p><p>See <a href="/other/">other</a>.</p>').closing,null,'a plain link is not a closing line');
  const i=C.splitIntro('<p>First.</p><p>Second.</p><p><strong>What to enter:</strong></p><ul><li>a</li></ul>',{lead:true});
  assert.equal(i.lead,'First.');assert.match(i.panel,/<div class="ip-text"><p>Second\.<\/p><\/div><div class="ip-boxes"><div class="ip-box"><p><strong>What to enter:<\/strong><\/p>\n?<ul>/,'label + list in its own box');
  assert.match(C.splitIntro('<hr data-x><p>No login · Sizes shown</p>').panel,/^<div class="intro-panel"><ul class="ip-facts" role="list"><li>No login<\/li><li>Sizes shown<\/li><\/ul><\/div>$/,'a short dotted line becomes pills; stray rules are dropped');
  assert.equal(C.hideOpenNotes('<p>No login · Last tested: {{LAST_TESTED_DATE}}</p><p>[VERIFY: phone test]</p><p>Size {{fact:size}} ok [VERIFY: x]</p>'),'<p>No login</p><p>Size {{fact:size}} ok</p>','notes and empty labels hidden; fact tokens kept');
  assert.equal(C.autoAccent('How to save a Pinterest video'),'Pinterest video');assert.equal(C.autoAccent('Worked example: one pin, the files you get'),'files you get');assert.equal(C.autoAccent('FAQ'),'FAQ');
  assert.match(C.accentH2('<h2 id="x">Don’t lose it</h2>',"Don't lose"),/<span class="accent">Don’t lose<\/span>/,'accent matches typographic quotes');
  assert.equal(C.accentH2('<h2>Abc</h2>','zzz'),'<h2>Abc</h2>','a phrase not in the heading is never added');
  assert.equal(C.wordIcon('iPhone and iPad'),'device-ios');assert.equal(C.wordIcon('Android phones'),'device-android');assert.equal(C.wordIcon('Computers'),'device-laptop');
  assert.deepEqual(C.itemIcons(['Alpha','Beta']),['check-circle','star'],'neutral marks differ when the words name nothing');
});
test('bands: a whole site is designed from its normal inputs (profile, brand, pictures, imported drafts) with no page work',()=>{
  const d=sandbox();const F='workflow/fixtures/design-site';
  ok(run(d,'new-site',['waterly','Waterly','--profile',`${F}/profile.json`]),'new site with a band Design Profile');
  assert.equal(JSON.parse(rd(d,'sites/waterly/site.config.json')).design,undefined,'profile wins: no stale design{} in the site config');
  ok(run(d,'import-brand',['waterly','--from',`${F}/brand`,'--theme','#2f6b3f']),'brand files');
  ok(run(d,'import-pictures',['waterly','--from',`${F}/pictures`]),'pictures converted and registered');
  const man=JSON.parse(rd(d,'projects/waterly/images/manifest.json'));const hero=man.images.find(x=>x.id==='phone-result');
  assert.equal(hero.mime,'image/webp');assert.equal(hero.width,520);assert.equal(hero.variants[0].width,320);assert.equal(hero.slot,'phone');
  const prof=JSON.parse(rd(d,'projects/waterly/design/design-profile.json'));assert.equal(prof.pictures.hero,'phone-result');assert.deepEqual(prof.pictures.sections,['phone-empty','phone-dark']);
  ok(run(d,'import-content',['waterly','--from',`${F}/skills`,'--allow-open-inputs']),'drafts imported');
  ok(run(d,'run-astro',['build','waterly','--draft']),'draft build');
  ok(run(d,'design-check',['waterly']),'design gate passes on every page');
  const html=rd(d,'dist/waterly/index.html');
  assert.equal((html.match(/<h1\b/g)||[]).length,1,'one h1');
  assert.match(html,/<section class="hero"[^>]*data-variant="split"/,'split hero');
  assert.match(html,/<figure class="hero-pic"[^>]*><img class="pic" data-slot="phone" data-image="phone-result" src="\/images\/phone-result-520\.webp" srcset="\/images\/phone-result-320\.webp 320w, \/images\/phone-result-520\.webp 520w" sizes="\(max-width: 40rem\) 200px, 264px" width="520" height="1080" alt="Phone showing the calculator result[^"]*" fetchpriority="high"/,'hero picture: slot, srcset, size, alt from the manifest, high priority');
  assert.match(html,/<p class="lede"[^>]*>Know the water before you pour\./,'intro first paragraph leads the hero');
  assert.match(html,/class="wrap hero-panel"/,'rest of the intro in a panel');
  for(const c of ['steps','figures','cards','split','groups','media','cases','reading','statement','faq'])assert.match(html,new RegExp(`<section class="band" data-band="[a-z]+" data-composition="${c}"`),`composition ${c} rendered`);
  assert.match(html,/data-composition="steps"[^>]*aria-labelledby="how-to-work-out-a-watering-schedule"/,'section named by its own heading');
  assert.match(html,/<img class="pic" data-slot="phone" data-image="phone-(empty|dark)"[^>]*loading="lazy"/,'section picture from the pool, lazy');
  assert.match(html,/data-icon="device-ios"/,'device icon from the heading words');assert.match(html,/<span class="accent">/,'accent words');
  assert.match(html,/<p class="b-closing"[^>]*>Enter a pot size in the <a href="\/#calculator">Waterly calculator<\/a>/,'closing block from the content');
  assert.doesNotMatch(html,/VERIFY|LAST_TESTED|Last tested/,'internal notes hidden');
  assert.match(html,/<a class="brand brand-wide" href="\/"[^>]*><img src="\/brand\/logo\.svg" width="168" height="40" alt="Waterly"/,'wide logo in the header');
  assert.match(html,/<link rel="icon" href="\/brand\/favicon\.svg" type="image\/svg\+xml"/,'favicon');assert.match(html,/<footer data-style="brand"/,'brand footer');
  assert.match(html,/\.pic\[data-slot="phone"\]\{width:clamp\(12\.5rem,52vw,16\.5rem\)\}/,'slot sizes from the profile');
  // every word of the hub draft (minus internal notes) reaches the page
  const draft=rd(d,`${F}/skills/pages/hub/p4-draft/draft.md`).replace(/<!--[\s\S]*?-->/g,'').replace(/[ \t]*\[VERIFY[^\]]*\]/g,'').replace(/ *· *Last tested: *\{\{[^}]*\}\}/g,'').replace(/\]\([^)]*\)/g,']').replace(/^\|?[-| ]+\|$/gm,'').replace(/^\d+\. /gm,'');
  const norm=t=>t.toLowerCase().replace(/&amp;/g,'&').replace(/[’']/g,"'").match(/[a-z0-9']+/g)||[];
  const have=new Map();for(const w of norm(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g,'').replace(/<[^>]+>/g,' ')))have.set(w,(have.get(w)||0)+1);
  const miss=norm(draft).filter(w=>{if(have.get(w)){have.set(w,have.get(w)-1);return false}return true});
  assert.deepEqual(miss,[],'every draft word is on the page');
  // a section plan overrides the automatic choice; an unknown picture id fails the build
  const runDir='projects/waterly/runs/'+JSON.parse(rd(d,'sites/waterly/site.config.json')).currentRun;
  wr(d,`${runDir}/design/pages/sizing/section-plan.json`,JSON.stringify({schemaVersion:1,status:'draft',sections:[{heading:'How much water a pot holds',composition:'cases'},{heading:'Plant groups',composition:'split'},{heading:'Questions about pot size',composition:'faq'}]}));
  ok(run(d,'run-astro',['build','waterly','--draft']),'rebuild with a plan');assert.match(rd(d,'dist/waterly/sizing/index.html'),/data-composition="cases"/,'plan wins');
  const pf='projects/waterly/design/design-profile.json';const p2=JSON.parse(rd(d,pf));p2.pictures.sections=['ghost'];wr(d,pf,JSON.stringify(p2));
  fails(run(d,'run-astro',['build','waterly','--draft']),/pictures\.sections id "ghost" is not an active image/,'unknown picture id fails');
});
test('bands: the engine holds no site\'s look; tokens and variants are per site',()=>{
  const a=designLib.resolveDesign({key:'no-such-site'});assert.equal(a.sections.faq,'grid');assert.equal(a.footer.style,'ink');assert.equal(a.pageLayout,'article','bands only when a profile asks');
  const css=designLib.bandCss({...a,bands:{...a.bands,brand:'#123456'}});assert.match(css,/--band-brand:#123456/);
  const src=['src/lib/compose.mjs','src/lib/bands.mjs','src/components/Sections.astro','src/components/Hero.astro','src/components/Header.astro','src/components/Footer.astro'].map(x=>fs.readFileSync(x,'utf8')).join('\n');
  assert.doesNotMatch(src,/#0F766E|#2f6b3f|mp4pin|pinterest|waterly/i,'no site colour, name or wording in the engine');
});

test('partial translation: untranslated links become text, facts speak the language, priority scope validates',()=>{
  const {unlinkUntranslated}=sectionsLib;const {localizeFacts}=factsLib;
  const o={locale:'es',defaultLocale:'en',routes:new Set(['/','/about/','/es/'])};
  assert.equal(unlinkUntranslated('<a href="/es/about/#a">Acerca</a> <a href="/es/">Inicio</a> <a href="/es/typo/">x</a>',o),'Acerca <a href="/es/">Inicio</a> <a href="/es/typo/">x</a>');
  const f=localizeFacts({license:{value:'Free',values:{es:'Gratis'}},code:{value:'322'}},'es');
  assert.equal(f.license.value,'Gratis');assert.equal(f.code.value,'322');
  assert.deepEqual(splitSections('<h2>Say “No”</h2><p>x</p>',{sections:[{heading:'Say "No"',composition:'prose'}]}).problems,[],'typed quotes match rendered curly quotes');
  assert.ok(navLib.needsMenu(1,4),'one page in four languages gets the Menu button');assert.ok(!navLib.needsMenu(2,1));
  const d=sandbox();setSite(d,s=>{s.i18n.scope='priority'});
  fs.appendFileSync(path.join(d,'src/content/pages/example/es/home.md'),`${String.fromCharCode(10)}[typo](/es/no-such-page/)${String.fromCharCode(10)}`);
  fails(run(d,'validate-source',['example']),/unresolved internal link .es.no-such-page./,'a mistyped route still fails');
});

test('translated pages take their icons from the source page words',()=>{
  const [h]=compose.iconHints('intro\n\n## Download the video {#is-it-safe}\n\n- **Install** it\n- Save it\n\n### Is it safe?\n');
  assert.match(h,/<h2>Download the video<\/h2><li><strong>Install<\/strong><\/li><li><strong>Save it<\/strong><\/li><h3>Is it safe\?<\/h3>/);
  assert.deepEqual(compose.hintTexts(h,'li',['Instalar','Guardar']),['Install','Save it']);
  assert.deepEqual(compose.hintTexts(h,'li',['uno']),['uno'],'a different shape keeps its own words');
  const out=compose.renderBand('<h2>Descargar</h2><p>x</p>',{composition:'prose'},{svg:n=>n,sections:{marks:'icon'},hint:h});
  assert.match(out,/data-icon="video"/);
});

console.log(`REGRESSION PASS: ${passed.length} tests\n- ${passed.join('\n- ')}`);
