import {execFileSync} from 'node:child_process';
import {defineConfig} from 'astro/config';
import {loadSite} from './src/lib/site-config.mjs';

import {activeSiteKey} from './src/lib/site-key.mjs';
const siteKey=activeSiteKey();
const site=loadSite(siteKey);

if(site.production)execFileSync(process.execPath,['scripts/release-check.mjs',siteKey],{stdio:'inherit'});
export default defineConfig({
  site:site.origin,
  // Per-site static files (logos, favicons): public/<site-key>/ — never shared between sites.
  publicDir:`./public/${siteKey}`,
  output:'static',
  outDir:`./dist/${siteKey}`,
  trailingSlash:'always',
  build:{format:'directory'},
  compressHTML:true,
  // X3: per-site caches, so two sites can build at the same time without racing on one cache folder.
  cacheDir:`./node_modules/.astro-${siteKey}`,
  vite:{cacheDir:`./node_modules/.vite-${siteKey}`}
});
