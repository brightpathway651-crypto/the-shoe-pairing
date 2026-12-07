// Phase gate = the ordered pipeline (receipts, registered evidence, framework screenshots, Git chronology,
// fingerprints). It no longer re-implements a weaker status check: a PASS here means every task up to the
// requested phase has actually been accepted by scripts/pipeline.mjs.
//   node scripts/phase-gate.mjs <site> [through-phase=8]
import {requireSiteKey} from './lib.mjs';
import {spawnSync} from 'node:child_process';
const [siteArg,throughRaw='8']=process.argv.slice(2);const siteKey=requireSiteKey(siteArg,'node scripts/phase-gate.mjs <site> [phase]');const through=Number(throughRaw);
const r=spawnSync(process.execPath,['scripts/pipeline.mjs',siteKey,'status'],{encoding:'utf8',maxBuffer:64*1024*1024});
if(r.status!==0){console.error(r.stderr||r.stdout);process.exit(1)}
const s=JSON.parse(r.stdout);
const open=s.tasks.filter(t=>t.phase<=through&&!t.accepted);
if(open.length){
  console.error(`PHASE GATE BLOCKED (${siteKey}, through Phase ${through}): ${open.length} task(s) not accepted\n- ${open.slice(0,25).map(t=>t.id).join('\n- ')}${open.length>25?`\n- … ${open.length-25} more`:''}${s.blockers?.length?`\nNext blockers:\n  ${s.blockers.slice(0,8).join('\n  ')}`:''}`);
  process.exit(1);
}
console.log(`PHASE GATE PASS: ${siteKey} — every task through Phase ${through} is accepted by the ordered pipeline (${s.tasks.filter(t=>t.phase<=through).length} task(s)).`);
