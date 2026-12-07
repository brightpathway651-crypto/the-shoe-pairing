import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {loadSite,artifactId,routeFor} from '../src/lib/site-config.mjs';
import {readJson,sha256,requireSiteKey} from './lib.mjs';
import {loadEvidence,evidenceDigest} from './evidence.mjs';
import {checkReceipt,checkDesignReceipt} from './receipts.mjs';
import {loadFacts,factTokens} from '../src/lib/facts.mjs';
import {verifyCapture} from './screenshots.mjs';
import {isRepo,head,dirtyPaths,isTracked,firstCommit,completionCommit,isAncestor,lastCommitTouching} from './git.mjs';

const argv=process.argv.slice(2);const breakLock=argv.includes('--break-lock');
const [siteArg,command='next',requested]=argv.filter(a=>a!=='--break-lock');const siteKey=requireSiteKey(siteArg,'node scripts/pipeline.mjs <site> [next|status|accept TASK]');
const site=loadSite(siteKey);
const project=path.join('projects',siteKey);
const run=path.join(project,'runs',site.currentRun);

// Exclusive per-run lock for acceptance: state is read only after the lock is held, so two
// agents cannot both accept the same revision. A dead holder's lock is reported, never
// silently removed; --break-lock removes it only when the holder is provably gone or stale.
const lockFile=path.join(run,'.pipeline.lock');
const LOCK_TTL_MS=10*60e3;
function holderAlive(lock){if(lock.host!==os.hostname())return Date.now()-Date.parse(lock.startedAt)<LOCK_TTL_MS;try{process.kill(lock.pid,0);return true}catch(e){return e.code==='EPERM'}}
if(command==='accept'||command==='accept-batch'){
  for(let attempt=0;;attempt++){
    try{const fd=fs.openSync(lockFile,'wx');fs.writeSync(fd,JSON.stringify({pid:process.pid,host:os.hostname(),startedAt:new Date().toISOString(),task:requested}));fs.closeSync(fd);break}
    catch(error){
      if(error.code!=='EEXIST'||attempt>0)throw error;
      let lock={};try{lock=JSON.parse(fs.readFileSync(lockFile,'utf8'))}catch{}
      const alive=holderAlive(lock);
      if(alive)throw Error(`Run is locked by pid ${lock.pid} on ${lock.host} since ${lock.startedAt} (accepting ${lock.task}). Wait for it to finish, then re-run.`);
      if(!breakLock)throw Error(`Stale lock from pid ${lock.pid} on ${lock.host} (${lock.startedAt}); that process is gone. Re-run with --break-lock to remove it.`);
      fs.unlinkSync(lockFile);console.warn(`Removed stale lock from pid ${lock.pid}.`);
    }
  }
  process.on('exit',()=>{try{const lock=JSON.parse(fs.readFileSync(lockFile,'utf8'));if(lock.pid===process.pid)fs.unlinkSync(lockFile)}catch{}});
}
const treeFile=path.join(project,'site-tree.json');
const allPages=readJson(treeFile).pages;
const pages=allPages.filter(page=>page.role!=='utility');
const utilityPages=allPages.filter(page=>page.role==='utility');
const order=site.i18n.locales.map(l=>l.code).filter(l=>l!==site.defaultLocale);
order.unshift(site.defaultLocale);
pages.sort((a,b)=>order.indexOf(a.locale)-order.indexOf(b.locale));

const ENGINE_VERSION=readJson('package.json').version;
const siteFacts=loadFacts(site);
/** digest of the facts a page actually uses — a fact value change stales only the pages that state it */
function usedFactsDigest(page){
  if(!fs.existsSync(page.contentFile))return 'no-content';
  const used=[...new Set(factTokens(fs.readFileSync(page.contentFile,'utf8')))].sort();
  return 'facts:'+sha256(JSON.stringify(used.map(k=>[k,siteFacts[k]??null])));
}
// Each task has `outputs` (artifacts this phase produces — chronology applies)
// and `inputs` (accepted upstream material it depends on — fingerprinted only).
const tasks=[];
function enqueue(phase,page){
  const scope=page?artifactId(page,site):'site';
  const outputs=[path.join(run,page?'pages/'+scope:'site','phase-'+phase+'-exit.md')];
  const inputs=[];const facts=[];
  if(page){facts.push(JSON.stringify(page));if(phase===4)outputs.push(page.contentFile);if(phase>4)inputs.push(page.contentFile)}
  if(page&&phase===4&&page.locale!==site.defaultLocale){outputs.push(path.join(run,'pages',scope,'translation-record.md'));inputs.push(path.join(project,'i18n','glossary.md'))}
  if(!page&&phase===1)inputs.push(treeFile);
  // SYS-003: decisions that shape every later phase are fingerprinted inputs, so changing them stales downstream acceptance.
  if(!page&&phase===0)inputs.push(path.join('sites',siteKey,'site.config.json'),path.join(project,'input-map.md'));
  if(phase===5)inputs.push(path.join(project,'design','design-profile.json'));
  facts.push('engine:'+ENGINE_VERSION);
  if(page&&phase>=4)facts.push({toString:()=>usedFactsDigest(page)});
  if(phase===5){
    const design=path.join(run,'design','pages',scope);
    outputs.push(...['section-plan.json','anatomy.md','design-exit.md','screenshots/capture.json','screenshots/desktop.png','screenshots/mobile.png'].map(f=>path.join(design,f)));
  }
  tasks.push({id:scope+'/'+phase,phase,page,route:page?routeFor(page.path,page.locale,site):null,outputs,inputs,facts});
}
enqueue(0);enqueue(1);
for(const locale of order){
  const localized=pages.filter(page=>page.locale===locale);
  // Build the complete locale graph before final page audits, so Phase 8 tests real internal links.
  for(const page of localized)for(const phase of [2,3,4,5])enqueue(phase,page);
  // Utility pages (legal, about, contact) skip SERP research but are still written, designed and technically verified:
  // Phase 4 (content + claims register + lint) and Phase 5 (design, screenshots, axe, schema).
  for(const page of utilityPages.filter(p=>p.locale===locale))for(const phase of [4,5])enqueue(phase,page);
  if(locale===site.defaultLocale){enqueue(6);enqueue(7)}
  for(const page of localized)enqueue(8,page);
}

const evidence=loadEvidence(run);
function problemsFor(task){
  const problems=[];const receipt=task.outputs[0];
  if(!fs.existsSync(receipt))return[`${receipt}: missing`];
  if(evidence.problems.length)problems.push(...evidence.problems.map(p=>`evidence registry: ${p}`));
  const r=checkReceipt({text:fs.readFileSync(receipt,'utf8'),template:fs.readFileSync('workflow/templates/phase-'+task.phase+'-exit.md','utf8'),phase:task.phase,route:task.route,records:evidence.records,taskId:task.id,locale:task.page?.locale??null,defaultLocale:site.defaultLocale});
  problems.push(...r.problems.map(p=>`${receipt}: ${p}`));
  for(const file of [...task.outputs,...task.inputs]){if(!fs.existsSync(file)||!fs.statSync(file).size)problems.push(`missing or empty ${file}`)}
  for(const file of [...task.outputs,...task.inputs].filter(f=>/(translation-record|glossary)\.md$/.test(f)&&fs.existsSync(f)))
    problems.push(...checkDesignReceipt(fs.readFileSync(file,'utf8')).map(p=>`${file}: ${p}`));
  if(task.phase===5){
    const design=path.join(run,'design','pages',artifactId(task.page,site));
    for(const f of ['anatomy.md','design-exit.md']){
      const file=path.join(design,f);
      if(fs.existsSync(file))problems.push(...checkDesignReceipt(fs.readFileSync(file,'utf8'),{requireVerdict:f==='design-exit.md'}).map(p=>`${file}: ${p}`));
    }
    problems.push(...verifyCapture(path.join(design,'screenshots'),siteKey,task.route));
  }
  task.cited=r.cited;
  return problems;
}
function fingerprint(task){
  const problems=problemsFor(task);
  if(problems.length)throw Object.assign(Error(`${task.id} is not acceptable:\n- ${problems.join('\n- ')}`),{problems});
  const hash=[];
  for(const file of [...task.outputs,...task.inputs])hash.push(sha256(fs.readFileSync(file)));
  hash.push(evidenceDigest(evidence.records,task.cited),...task.facts.map(f=>sha256(String(f))));
  return sha256(hash.join('\n'));
}

const journal=path.join(run,'accepted.json');
const accepted=fs.existsSync(journal)?readJson(journal):{};
const transitionFile=path.join(run,'transitions.jsonl');
const transitions=fs.existsSync(transitionFile)?fs.readFileSync(transitionFile,'utf8').split(/\r?\n/).filter(Boolean).flatMap(line=>{try{return[JSON.parse(line)]}catch{return[]}}):[];
let index=0;let blockers=null;
while(index<tasks.length){
  const t=tasks[index];
  try{if(accepted[t.id]!==fingerprint(t)){blockers=accepted[t.id]?['accepted artifacts or their evidence changed since acceptance — re-accept']:['not accepted yet'];break}}
  catch(error){blockers=error.problems||[error.message];break}
  index++;
}
const next=tasks[index];
if(command==='verify'&&next)throw Error('Pipeline pending: '+next.id);
if(command==='status'){
  console.log(JSON.stringify({site:siteKey,accepted:index,total:tasks.length,tasks:tasks.map((t,i)=>({id:t.id,phase:t.phase,accepted:i<index})),next:next?next.id:null,blockers:next?blockers:null},null,2));
  process.exit(0);
}
const waived=[];let revisedFiles=[];let earlier=null;
const importedFile=path.join(run,'imported.json');
const importedFiles=fs.existsSync(importedFile)?(readJson(importedFile).artifacts||[]):[];
if(command==='accept'){
  if(!next||next.id!==requested)throw Error('Next permitted task: '+(next?.id||'none'));
  const digest=fingerprint(next);
  if(!isRepo())throw Error('Acceptance requires a Git repository: chronology is proven from commit history, not file times. Run git init, commit, then accept.');
  const files=[...next.outputs,...next.inputs];
  const untracked=files.filter(f=>fs.existsSync(f)&&!isTracked(f));
  const dirty=dirtyPaths(files);
  if(untracked.length||dirty.length)throw Error(`Commit the task artifacts before accepting:\n- ${[...untracked,...dirty].join('\n- ')}`);
  if(index>0){
    const previous=tasks[index-1];
    const prior=[...transitions].reverse().find(x=>x.task===previous.id&&x.digest===accepted[previous.id]);
    if(!prior?.commit)throw Error(`No Git-backed acceptance recorded for ${previous.id}. Re-accept the pipeline from site/0 under Git.`);
    // A receipt counts from the commit in which it first read "complete" (a scaffolded template does not);
    // any other output (content, section plan, screenshots) counts from the commit that first added it.
    // Editing a file after its dependency was accepted therefore cannot launder work done before it.
    earlier=[...transitions].reverse().find(x=>x.task===next.id)||null;const revised=[];revisedFiles=revised;
    const receiptLike=/(phase-\d+-exit|anatomy|design-exit|translation-record)\.md$/;
    for(const file of next.outputs){
      const commit=receiptLike.test(file)?completionCommit(file):firstCommit(file);
      if(!commit)throw Error(`${file} has no commit in which it is complete — commit the finished artifact before accepting.`);
      if(!isAncestor(commit,prior.commit))continue;
      const w=importedFiles.find(a=>path.resolve(a.path)===path.resolve(file));
      const rec=w&&evidence.records.get(w.evidence);
      if(w&&rec&&['operator-input','internal-artifact'].includes(rec.type)&&String(w.reason||'').trim().length>=20){waived.push({file:path.relative('.',file).replaceAll('\\','/'),evidence:w.evidence});continue}
      // A revision: this task was accepted before, its upstream was since revised and re-accepted, and real new work on this task's own outputs
      // (e.g. fresh framework-captured screenshots of the revised build) was committed after that re-acceptance. Recorded as git+revision.
      if(earlier&&next.outputs.some(f=>{const l=lastCommitTouching(f);return l&&!isAncestor(l,prior.commit)})){revised.push(path.relative('.',file).replaceAll('\\','/'));continue}
      throw Error(`Chronology violation: ${file} first became complete in ${commit.slice(0,10)}, at or before the acceptance of ${previous.id} (${prior.commit.slice(0,10)}). Produce it after its dependency was accepted. If this is deliberately imported pre-existing work, declare it in ${path.relative('.',importedFile)} with an evidence record of its source and a reason — the waiver is recorded in the transition log and shown at release.`);
    }
  }
  const result=Object.fromEntries(tasks.slice(0,index).map(t=>[t.id,accepted[t.id]]));
  result[next.id]=digest;
  const tmp=journal+'.'+process.pid;
  fs.writeFileSync(tmp,JSON.stringify(result,null,2)+'\n');
  try{fs.renameSync(tmp,journal)}catch(error){if(error.code!=='EPERM'&&error.code!=='EEXIST')throw error;fs.copyFileSync(tmp,journal);fs.unlinkSync(tmp)}
  fs.appendFileSync(transitionFile,JSON.stringify({at:new Date().toISOString(),task:next.id,digest,commit:head(),chronology:waived.length?'git+imported':revisedFiles.length?'git+revision':'git',...(waived.length?{waived}:{}),...(revisedFiles.length?{revision:{of:earlier?.digest,files:revisedFiles}}:{})})+'\n');
  index++;blockers=null;
}
// B5: batch re-acceptance after an engine-only change. An engine change (CSS, components, layout) stales the
// framework-captured screenshots of every Phase 5 task at once; nothing the pipeline judged — receipts, content,
// section plans, Design Profile, evidence — changed. This command proves that from Git and re-accepts all such tasks
// in one step, instead of one task (and one commit) at a time:
//  - every task was accepted before, and every task that no longer matches its acceptance is a Phase 5 task;
//  - for each of them, every file other than its screenshots is unchanged since that task's last acceptance commit;
//  - its screenshots were re-captured and committed after that acceptance (fresh framework captures of the new build);
//  - every other check still passes (fingerprint() runs the full receipt and capture verification).
// Any content, receipt or evidence change is refused here: those go through the normal ordered `accept`.
if(command==='accept-batch'){
  if(!isRepo())throw Error('Batch re-acceptance requires a Git repository.');
  const stale=[];const refused=[];
  for(const t of tasks){
    if(!accepted[t.id])continue; // still pending in the ordered pipeline — not this command's business
    let digest;try{digest=fingerprint(t)}catch(error){refused.push(`${t.id}: ${(error.problems||[error.message]).join('; ')}`);continue}
    if(digest===accepted[t.id])continue;
    if(t.phase!==5){refused.push(`${t.id}: Phase ${t.phase} changed since acceptance — only engine-only Phase 5 changes can be batch re-accepted`);continue}
    const last=[...transitions].reverse().find(x=>x.task===t.id&&x.digest===accepted[t.id]);
    if(!last?.commit){refused.push(`${t.id}: no Git-backed acceptance recorded`);continue}
    const files=[...t.outputs,...t.inputs];
    const shots=files.filter(f=>/[\\/]screenshots[\\/]/.test(f));
    const dirty=dirtyPaths(files);if(dirty.length){refused.push(`${t.id}: uncommitted ${dirty.join(', ')}`);continue}
    const changed=files.filter(f=>!shots.includes(f)).filter(f=>{const l=lastCommitTouching(f);return l&&!isAncestor(l,last.commit)});
    if(changed.length){refused.push(`${t.id}: not engine-only — changed since acceptance: ${changed.map(f=>path.relative('.',f).replaceAll('\\','/')).join(', ')}`);continue}
    // capture.json binds the PNGs to the exact built HTML; it is rewritten on every capture. The PNGs themselves may be
    // byte-identical when the engine change is not visible (for example a <title> change), so they need not change.
    const manifest=shots.find(f=>/capture\.json$/.test(f));const l=manifest&&lastCommitTouching(manifest);
    if(!l||isAncestor(l,last.commit)){refused.push(`${t.id}: screenshots were not re-captured and committed after its last acceptance`);continue}
    stale.push({t,digest,of:last.digest,files:shots.map(f=>path.relative('.',f).replaceAll('\\','/'))});
  }
  if(refused.length)throw Error(`Batch re-acceptance refused:\n- ${refused.join('\n- ')}`);
  if(!stale.length){console.log(JSON.stringify({batch:0,message:'nothing to re-accept: every accepted task still matches'},null,2));process.exit(0)}
  const {engineDigest}=await import('./lib.mjs');const engine=engineDigest();const commit=head();const at=new Date().toISOString();
  const result={...accepted};for(const s of stale)result[s.t.id]=s.digest;
  const tmp=journal+'.'+process.pid;fs.writeFileSync(tmp,JSON.stringify(result,null,2)+'\n');
  try{fs.renameSync(tmp,journal)}catch(error){if(error.code!=='EPERM'&&error.code!=='EEXIST')throw error;fs.copyFileSync(tmp,journal);fs.unlinkSync(tmp)}
  fs.appendFileSync(transitionFile,stale.map(s=>JSON.stringify({at,task:s.t.id,digest:s.digest,commit,chronology:'git+engine-batch',engineDigest:engine,revision:{of:s.of,files:s.files}})).join('\n')+'\n');
  console.log(JSON.stringify({batch:stale.length,tasks:stale.map(s=>s.t.id),commit,engineDigest:engine,next:'commit accepted.json and transitions.jsonl'},null,2));
  process.exit(0);
}
const pending=tasks[index];
console.log(JSON.stringify({accepted:index,total:tasks.length,next:pending?{id:pending.id,phase:pending.phase,route:pending.route,produce:pending.outputs,dependsOn:pending.inputs}:null,blockers:pending?blockers:null},null,2));
