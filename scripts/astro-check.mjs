// Runs `astro check` (TypeScript/.astro diagnostics) for one site. @astrojs/check and typescript are
// pinned dev dependencies; a missing install is a failure, never a silent pass.
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {createRequire} from 'node:module';
import {requireSiteKey,withBuildLock} from './lib.mjs';
const site=requireSiteKey(process.argv[2],'node scripts/astro-check.mjs <site>');const require=createRequire(path.resolve('package.json'));
const installed=['@astrojs/check','typescript'].every(p=>fs.existsSync(path.resolve('node_modules',p,'package.json')));
if(!installed){console.error('ASTRO CHECK FAILED: @astrojs/check/typescript are not installed — run pnpm install --frozen-lockfile');process.exit(1)}
// Use @astrojs/check's own CLI: `astro check` cannot see devDependencies from inside pnpm's isolated store
// and would prompt to install them.
const cli=path.resolve('node_modules','@astrojs','check','bin','astro-check.js');
const releaseLock=withBuildLock(`check ${site}`);
// A fresh checkout (CI) has no generated types under .astro/: generate them first, or every collection type is 'any'.
const astroCli=path.join(path.dirname(require.resolve('astro/package.json')),'bin','astro.mjs');
const sync=spawnSync(process.execPath,[astroCli,'sync'],{stdio:'inherit',env:{...process.env,SITE_KEY:site,ASTRO_TELEMETRY_DISABLED:'1'}});
if(sync.status!==0){releaseLock();process.exit(sync.status??1)}
const r=spawnSync(process.execPath,[cli,'--root','.'],{stdio:'inherit',env:{...process.env,SITE_KEY:site,ASTRO_TELEMETRY_DISABLED:'1'}});
if(r.status===0)console.log(`ASTRO CHECK PASS: ${site}`);
releaseLock();process.exit(r.status??1);
