// One deterministic quality command: diagnostics, tests, build, dist and content lint for every site.
import {spawnSync} from 'node:child_process';
import {siteKeys} from '../src/lib/site-config.mjs';
const run=args=>{const r=spawnSync(process.execPath,args,{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)};
// Every site, including the capability fixture site (sites/fixtures).
for(const key of siteKeys()){
  console.log(`\n=== ${key} ===`);
  run(['scripts/astro-check.mjs',key]);run(['scripts/test-all.mjs',key]);run(['scripts/lint-content.mjs',key]);run(['scripts/design-check.mjs',key]);if(process.argv.includes('--visual'))run(['scripts/site-check.mjs',key,'--skip-build']);
}
console.log('CHECK PASS: all sites.');
