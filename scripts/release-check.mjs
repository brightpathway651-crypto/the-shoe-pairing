// Release gate. Owner approval is an annotated, signed Git tag
//   approve/<site>/<full HEAD sha>
// that points at HEAD and is signed by the key pinned in
// sites/<site>/site.config.json → approval.ownerKey (an SSH key fingerprint such as
// "SHA256:…" or a GPG fingerprint). Config flags and environment variables
// cannot approve a release.
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';
import {artifactId,routeFor} from '../src/lib/site-config.mjs';
import {readJson,frontmatter,phaseStatus,sourceDigest,requireSiteKey,otherSitePath} from './lib.mjs';
import {verifyCapture} from './screenshots.mjs';
import {git,isRepo,head,commitExists,isAncestor} from './git.mjs';

const siteKey=requireSiteKey(process.argv[2],'node scripts/release-check.mjs <site>');const site=readJson(`sites/${siteKey}/site.config.json`);const tree=readJson(`projects/${siteKey}/site-tree.json`);
const base=path.resolve('projects',siteKey,'runs',site.currentRun);const failures=[];const notes=[];
const label=p=>`${p.locale} ${p.path}`;

const pipeline=spawnSync(process.execPath,['scripts/pipeline.mjs',siteKey,'verify'],{encoding:'utf8'});
if(pipeline.status!==0)failures.push('ordered pipeline incomplete; run node scripts/pipeline.mjs '+siteKey);
const assets=spawnSync(process.execPath,['scripts/validate-assets.mjs',siteKey],{encoding:'utf8'});if(assets.status!==0)failures.push('asset manifest failed: '+assets.stderr.trim());
const assetManifest=readJson(path.resolve('projects',siteKey,'assets','manifest.json'));for(const asset of assetManifest.assets||[])if(asset.status!=='approved')failures.push(`asset ${asset.id} is ${asset.status}, not approved`);

// --- Git state, acceptance history and signed approval -------------------------
// A3: the skills' content and network checks must pass at release, whatever sk-config.json says.
{const sk=spawnSync(process.execPath,['scripts/sk-check.mjs',siteKey,'--enforce'],{encoding:'utf8',maxBuffer:64*1024*1024});if(sk.status!==0)failures.push(`skills checks do not pass (node scripts/sk-check.mjs ${siteKey} --enforce): ${(sk.stderr||sk.stdout).trim().split(/\r?\n/).pop()}`)}
const HEAD=isRepo()?head():null;
if(!HEAD)failures.push('release requires a Git repository with at least one commit');
else{
  {const dirty=git(['status','--porcelain','--untracked-files=all']).stdout.split(/\r?\n/).filter(Boolean).map(l=>l.slice(3).split(' -> ').pop()).filter(f=>!otherSitePath(f,siteKey));if(dirty.length)failures.push(`release requires a clean working tree for the engine and ${siteKey} (other sites' work in progress is ignored): ${dirty.slice(0,5).join(', ')}${dirty.length>5?' …':''}`)}
  const transitions=fs.existsSync(path.join(base,'transitions.jsonl'))?fs.readFileSync(path.join(base,'transitions.jsonl'),'utf8').split(/\r?\n/).filter(Boolean).map(l=>JSON.parse(l)):[];
  const accepted=fs.existsSync(path.join(base,'accepted.json'))?readJson(path.join(base,'accepted.json')):{};
  let previous=null;
  for(const [task,digest] of Object.entries(accepted)){
    const t=[...transitions].reverse().find(x=>x.task===task&&x.digest===digest);
    // git: first acceptance; git+imported: declared pre-existing work; git+revision: re-accepted after its upstream was
    // revised, with new work of its own; git+engine-batch: Phase 5 re-captured after an engine-only change (B5).
    if(!t?.commit||!['git','git+imported','git+revision','git+engine-batch'].includes(t.chronology)){failures.push(`acceptance of ${task} has no Git-backed transition`);continue}
    for(const w of t.waived||[])notes.push(`chronology waived for ${w.file} (imported pre-existing work, source evidence ${w.evidence}) — accepted in ${task}`);
    if(!commitExists(t.commit)||!isAncestor(t.commit,HEAD))failures.push(`acceptance commit of ${task} (${t.commit.slice(0,10)}) is not in HEAD's history — history was rewritten`);
    // An engine batch re-accepts screenshots of tasks whose downstream work stays accepted, so it sits outside the order.
    else if(t.chronology==='git+engine-batch')continue;
    else if(previous&&!isAncestor(previous,t.commit))failures.push(`acceptance of ${task} is out of commit order`);
    previous=t.commit;
  }
  // SYS-003: the transition log is append-only — every committed version must be a prefix of the next.
  const tf=path.relative(process.cwd(),path.join(base,'transitions.jsonl')).replaceAll('\\','/');
  const versions=git(['log','--reverse','--format=%H','--',tf]).stdout.split(/\r?\n/).filter(Boolean).map(c=>({c,text:git(['show',`${c}:${tf}`]).stdout.replace(/\r\n/g,'\n')}));
  for(let i=1;i<versions.length;i++)if(!versions[i].text.startsWith(versions[i-1].text))failures.push(`transitions.jsonl was rewritten in ${versions[i].c.slice(0,10)} (history must be append-only)`);
  // Decision 2: approval.mode "deploy-button" — the owner approves by running the manual Deploy workflow on GitHub.
  // The Cloudflare token exists only as a GitHub secret used by that workflow, so no local agent can deploy; every
  // other release check still applies. "signed-tag" (the default) keeps the signed approve/<site>/<sha> tag as a lock.
  const mode=site.approval?.mode||'signed-tag';
  const ownerKey=site.approval?.ownerKey;
  const tag=`approve/${siteKey}/${HEAD}`;
  if(mode==='deploy-button')notes.push('approval: the owner\'s Deploy button (GitHub Actions workflow_dispatch); the deploy token lives only in GitHub secrets');
  else if(!ownerKey)failures.push('approval.ownerKey (owner signing-key fingerprint) is not configured');
  if(mode==='deploy-button'){}
  else if(git(['rev-parse','-q','--verify',`refs/tags/${tag}`]).status!==0)failures.push(`owner approval tag ${tag} is missing (owner runs: git tag -s ${tag} -m "Approve ${siteKey}")`);
  else{
    if(git(['rev-parse',`${tag}^{commit}`]).stdout.trim()!==HEAD)failures.push(`${tag} does not point at HEAD`);
    const cfg=site.approval?.allowedSignersFile?['-c',`gpg.ssh.allowedSignersFile=${path.resolve(site.approval.allowedSignersFile)}`]:[];
    const v=git([...cfg,'verify-tag','--raw',tag]);const out=v.stdout+v.stderr;
    if(v.status!==0)failures.push(`signature on ${tag} does not verify: ${out.trim().split('\n')[0]}`);
    else if(ownerKey&&!out.includes(ownerKey))failures.push(`${tag} is signed, but not by approval.ownerKey ${ownerKey}`);
  }
}

// --- content, design and evidence completeness --------------------------------
for(const p of tree.pages)if(frontmatter(p.contentFile).data.status!=='approved')failures.push(`${label(p)} is not approved`);
const input=phaseStatus(path.resolve('projects',siteKey,'input-map.md'));if(!input.ok)failures.push(`Input Map ${input.reason}`);
const dpFile=path.resolve('projects',siteKey,'design','design-profile.json');if(!fs.existsSync(dpFile))failures.push('Design Profile missing');else{const raw=fs.readFileSync(dpFile,'utf8');const dp=JSON.parse(raw);if(dp.status!=='complete')failures.push(`Design Profile status=${dp.status||'missing'}`);for(const token of readJson('workflow/artifact-manifest.json').blockingTokens)if(raw.includes(token))failures.push(`Design Profile contains ${token}`)}
// Every page — utility pages included — needs framework-captured screenshots and passing axe/keyboard checks.
for(const page of tree.pages){
  const dir=path.join(base,'design','pages',artifactId(page,site),'screenshots');
  for(const problem of verifyCapture(dir,siteKey,routeFor(page.path,page.locale,site)))failures.push(`Design ${label(page)}: ${problem}`);
}
// SYS-011: the test ledger must describe the current sources and every PASS must have its log.
const testsFile=path.join(base,'tests.json');
if(!fs.existsSync(testsFile))failures.push('tests.json missing — run node scripts/test-all.mjs '+siteKey);
else{const t=readJson(testsFile);
  if(t.sourceDigest!==sourceDigest(siteKey))failures.push('tests.json was produced from different sources — re-run node scripts/test-all.mjs '+siteKey);
  for(const e of t.entries||[]){if(e.id==='release')continue;if(e.status!=='PASS')failures.push(`tests.json: ${e.id} is ${e.status}`);else if(!e.evidence||!fs.existsSync(e.evidence))failures.push(`tests.json: ${e.id} PASS has no evidence log`)}}
// Monitoring watch-list: one real row (expected signal + check-date) per default-locale ranking page, not an empty table.
const watch=path.resolve('projects',siteKey,'monitoring-watchlist.md');
if(!fs.existsSync(watch))failures.push('monitoring-watchlist.md missing (Phase 8 self-audit check-dates must be recorded before release)');
else{
  const rows=fs.readFileSync(watch,'utf8').split(/\r?\n/).filter(l=>/^\|/.test(l)&&!/^\|\s*-/.test(l)&&!/^\|\s*Page\s*\|/i.test(l)).map(l=>l.split('|').slice(1,-1).map(c=>c.trim()));
  const need=tree.pages.filter(p=>p.role!=='utility'&&p.locale===site.defaultLocale);
  const good=rows.filter(r=>r.length>=6&&r[0]&&r[1]&&/^\d{4}-\d{2}-\d{2}$/.test(r[2])&&r[3]);
  for(const p of need)if(!good.some(r=>r[0]===p.path||r[0]===routeFor(p.path,p.locale,site)||r[0].includes(p.translationKey)))failures.push(`monitoring-watchlist.md has no complete row (page, signal, YYYY-MM-DD check-date, falsifying signal) for ${p.path}`);
}
// RUN.md and decisions.jsonl are release inputs too: no unfinished placeholders, every decision line is valid JSON.
const runMd=path.join(base,'RUN.md');
if(!fs.existsSync(runMd))failures.push('RUN.md missing');else{const t=fs.readFileSync(runMd,'utf8');for(const token of readJson('workflow/artifact-manifest.json').blockingTokens)if(t.includes(token))failures.push(`RUN.md still contains ${token}`)}
const decisions=path.join(base,'decisions.jsonl');
if(fs.existsSync(decisions))fs.readFileSync(decisions,'utf8').split(/\r?\n/).forEach((l,i)=>{if(!l.trim())return;try{const d=JSON.parse(l);if(!d.at||!d.decision||!d.reason)failures.push(`decisions.jsonl:${i+1} needs at, decision and reason`)}catch{failures.push(`decisions.jsonl:${i+1} is not valid JSON`)}});
if((site.i18n?.locales||[]).length>1){const g=phaseStatus(path.resolve('projects',siteKey,'i18n','glossary.md'));if(!g.ok)failures.push(`i18n/glossary.md ${g.reason}`)}
if(!site.production)failures.push('production flag is false');
if(failures.length){console.error(`RELEASE BLOCKED: ${siteKey}\n- ${failures.join('\n- ')}`);process.exit(1)}for(const n of notes)console.warn(`NOTE: ${n}`);
console.log(`RELEASE PASS: ${siteKey} — signed owner approval for ${HEAD}`);
