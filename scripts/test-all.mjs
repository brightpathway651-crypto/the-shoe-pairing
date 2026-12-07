// Full verification for one site. Writes runs/<run>/tests.json (SYS-011): every PASS points at a log file
// with the command's output, so the ledger cannot report PASS without evidence.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {readJson,writeJson,sourceDigest,requireSiteKey} from './lib.mjs';

const key=requireSiteKey(process.argv[2],'node scripts/test-all.mjs <site>');
const site=readJson(`sites/${key}/site.config.json`);
const run=path.join('projects',key,'runs',site.currentRun);const logs=path.join(run,'test-logs');fs.mkdirSync(logs,{recursive:true});
const entries=[];
function step(id,args,{expectBlocked=false}={}){
  const r=spawnSync(process.execPath,args,{encoding:'utf8',maxBuffer:64*1024*1024});
  process.stdout.write(r.stdout);process.stderr.write(r.stderr);
  const log=path.join(logs,`${id}.log`);fs.writeFileSync(log,`$ node ${args.join(' ')}\nexit ${r.status}\n\n${r.stdout}\n${r.stderr}`);
  const blocked=expectBlocked&&r.status!==0&&r.stderr.startsWith('RELEASE BLOCKED:');
  const status=r.status===0?'PASS':blocked?'EXPECTED_BLOCKED':'FAIL';
  entries.push({id,command:`node ${args.join(' ')}`,status,exit:r.status,evidence:path.relative('.',log).replaceAll('\\','/')});
  return status;
}
const finish=code=>{writeJson(path.join(run,'tests.json'),{schemaVersion:1,site:key,generatedAt:new Date().toISOString(),sourceDigest:sourceDigest(key),entries});process.exit(code)};
for(const [id,args] of [['skills',['scripts/sync-skills.mjs','check']],['routing',['scripts/test-routing.mjs']],['regressions',['scripts/test-regressions.mjs']],['source',['scripts/validate-source.mjs',key]],['sk',['scripts/sk-check.mjs',key]],['assets',['scripts/validate-assets.mjs',key]],['build',['scripts/run-astro.mjs','build',key]],['dist',['scripts/validate-dist.mjs',key]]])
  if(step(id,args)!=='PASS')finish(1);
// A blocked release is "expected" only for a non-production site. On a production site (production: true) the
// release gate must open, so a RELEASE BLOCKED result is a failure, never a pass.
const release=step('release',['scripts/release-check.mjs',key],{expectBlocked:!site.production});
if(release==='FAIL')finish(1);
console.log(release==='PASS'?'Release gate is open.':'EXPECTED: release remains blocked until registered evidence, framework-captured screenshots and a signed owner approval tag exist.');
finish(0);
