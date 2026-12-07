import {spawnSync,spawn} from 'node:child_process';
import path from 'node:path';
import {createRequire} from 'node:module';
import {sourceDigest,buildInfoFile,writeJson,requireSiteKey,engineDigest,withBuildLock} from './lib.mjs';
const raw=process.argv.slice(2);const command=raw.shift()||'build';const draft=raw.includes('--draft');const site=requireSiteKey(raw.find(x=>!x.startsWith('--')),'node scripts/run-astro.mjs build|preview <site> [--draft]');const astroArgs=raw.filter(x=>x!=='--draft'&&x!==site);
const require=createRequire(import.meta.url);
const cli=path.join(path.dirname(require.resolve('astro/package.json')),'bin','astro.mjs');
const astroVersion=require('astro/package.json').version;
if(command==='build'){
  // T1: pack the site's module tools (hashed files in public/<site>/tools/) before validation and build.
  const {moduleTools,packTool}=await import('../src/lib/tools.mjs');for(const t of moduleTools(site))packTool(site,t);
  const check=spawnSync(process.execPath,['scripts/validate-source.mjs',site,...(draft?['--draft']:[])],{stdio:'inherit'});
  if(check.status!==0)process.exit(1);
}
const digest=command==='build'?sourceDigest(site):null;
const releaseLock=command==="preview"?()=>{}:withBuildLock(`${command} ${site}`);
// T4: one build date for the whole build (pages with releaseAt after it stay noindex); recorded with the build.
const BUILD_DATE=process.env.BUILD_DATE||new Date().toISOString().slice(0,10);
const child=spawn(process.execPath,[cli,command,...astroArgs],{stdio:'inherit',env:{...process.env,SITE_KEY:site,BUILD_DATE}});
child.on('exit',async code=>{
  // each page keeps only the framework CSS its markup can use (scripts/prune-css.mjs)
  if(command==='build'&&code===0){const {pruneCss}=await import('./prune-css.mjs');pruneCss(path.join('dist',site))}
  // Record what this dist was built from, so packaging can refuse a stale or draft build.
  if(command==='build'&&code===0)writeJson(buildInfoFile(site),{site,mode:draft?'draft':'strict',builtAt:new Date().toISOString(),buildDate:BUILD_DATE,sourceDigest:digest,engineDigest:engineDigest(),astro:astroVersion,node:process.version});
  releaseLock();process.exit(code??1);
});
