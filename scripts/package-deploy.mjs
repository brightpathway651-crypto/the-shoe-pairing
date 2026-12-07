// Creates an immutable, checksummed provider package from dist/<site>. Never uploads or deploys.
//   node scripts/package-deploy.mjs <site> [cloudflare-workers|hostinger|vercel|cloudflare-pages|static]
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {readJson,walk,writeJson,sha256File,sourceDigest,buildInfoFile,requireSiteKey} from './lib.mjs';
import {loadRedirects,checkRedirects,compileRedirects} from './redirects.mjs';
import {routeFor} from '../src/lib/site-config.mjs';
import {git,isRepo,head} from './git.mjs';
import {buildSbom} from './sbom.mjs';

const [keyArg,requested]=process.argv.slice(2);const key=requireSiteKey(keyArg,'node scripts/package-deploy.mjs <site> [target]');
const site=readJson(`sites/${key}/site.config.json`);const tree=readJson(`projects/${key}/site-tree.json`);
const provider=requested||site.deployment?.provider||'hostinger';
const fail=msg=>{console.error(`PACKAGE REFUSED: ${msg}`);process.exit(1)};
if(!['cloudflare-workers','hostinger','vercel','cloudflare-pages','static'].includes(provider))fail(`unsupported package target ${provider}`);
const dist=path.resolve('dist',key);if(!fs.existsSync(dist))fail(`build ${key} before packaging`);

// The dist must be the strict build of exactly the current sources.
const info=fs.existsSync(buildInfoFile(key))?readJson(buildInfoFile(key)):null;
if(!info)fail(`no build record for ${key}; rebuild with node scripts/run-astro.mjs build ${key}`);
if(info.sourceDigest!==sourceDigest(key))fail('dist is stale — sources changed since the last build; rebuild first');
if(info.mode!=='strict')fail('dist is a draft build; packages are made from strict builds only');

for(const [script,args] of [['validate-dist.mjs',[key]],['validate-assets.mjs',[key]]]){const r=spawnSync(process.execPath,[path.join('scripts',script),...args],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)}
if(site.production){const release=spawnSync(process.execPath,['scripts/release-check.mjs',key],{stdio:'inherit'});if(release.status!==0)fail('production packaging requires a passing release gate (signed owner approval)')}

const routes=new Set(tree.pages.map(p=>routeFor(p.path,p.locale,site)));
const {problems,rules}=checkRedirects(loadRedirects(key),{routes,origin:site.origin});if(problems.length)fail(problems.join('; '));

const stamp=new Date().toISOString().replace(/[:.]/g,'-');const out=path.resolve('deploy','packages',key,`${stamp}-${provider}`);
// T5: Cloudflare Workers with static assets keeps the site under site/ next to its wrangler.jsonc.
const assetsDir=provider==='cloudflare-workers'?path.join(out,'site'):out;
fs.mkdirSync(assetsDir,{recursive:true});fs.cpSync(dist,assetsDir,{recursive:true});
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'SAMEORIGIN','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
if(site.production)headers['Strict-Transport-Security']='max-age=31536000; includeSubDomains';else headers['X-Robots-Tag']='noindex, nofollow, noarchive';
if(site.security?.contentSecurityPolicy)headers['Content-Security-Policy']=site.security.contentSecurityPolicy;
const redirects=compileRedirects(rules,provider,site.origin);
if(provider==='cloudflare-pages'){fs.writeFileSync(path.join(out,'_headers'),'/*\n'+Object.entries(headers).map(([k,v])=>`  ${k}: ${v}`).join('\n')+'\n');if(redirects)fs.writeFileSync(path.join(out,'_redirects'),redirects)}
if(provider==='cloudflare-workers'){
  // Hashed build files never change, so they cache for a year; HTML revalidates. Headers and redirects use the same
  // _headers/_redirects files Cloudflare Pages reads. https and www→apex are zone settings (Always Use HTTPS and one
  // redirect rule); smoke-check verifies a single 301 hop after deploy.
  fs.writeFileSync(path.join(assetsDir,'_headers'),'/*\n'+Object.entries(headers).map(([k,v])=>`  ${k}: ${v}`).join('\n')+'\n/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n/tools/*\n  Cache-Control: public, max-age=31536000, immutable\n/tools/*/manifest.json\n  Cache-Control: no-cache\n');
  const cf=compileRedirects(rules,'cloudflare-pages',site.origin);if(cf)fs.writeFileSync(path.join(assetsDir,'_redirects'),cf);
  const host=new URL(site.origin).hostname;
  writeJson(path.join(out,'wrangler.jsonc'),{name:`site-${key}`,compatibility_date:'2026-11-01',assets:{directory:'./site',not_found_handling:'404-page',html_handling:'auto-trailing-slash'},...(site.production?{routes:[{pattern:host,custom_domain:true}]}:{workers_dev:true})});
}
if(provider==='vercel')writeJson(path.join(out,'vercel.json'),{trailingSlash:true,headers:[{source:'/(.*)',headers:Object.entries(headers).map(([key,value])=>({key,value}))}],...(redirects.length?{redirects}:{})});
if(provider==='hostinger')fs.writeFileSync(path.join(out,'.htaccess'),`Options -Indexes\nErrorDocument 404 /404.html\n${redirects}<IfModule mod_headers.c>\n${Object.entries(headers).map(([k,v])=>`  Header always set ${k} "${v}"`).join('\n')}\n</IfModule>\n`);
if(provider==='static')writeJson(path.join(out,'hosting-intent.json'),{note:'Configure these on the host: real HTTP redirects and response headers.',headers,redirects});

if(fs.existsSync('pnpm-lock.yaml'))writeJson(path.join(out,'sbom.cdx.json'),buildSbom({name:`${key}-site`,version:readJson('package.json').version}));
const repo=isRepo();const files=walk(out).filter(f=>!/[\\/](deployment-manifest\.json|ROLLBACK\.md)$/.test(f)).sort();
const ci=process.env.GITHUB_ACTIONS?{system:'github-actions',repository:process.env.GITHUB_REPOSITORY,workflow:process.env.GITHUB_WORKFLOW,runId:process.env.GITHUB_RUN_ID,runAttempt:process.env.GITHUB_RUN_ATTEMPT,sha:process.env.GITHUB_SHA,ref:process.env.GITHUB_REF}:null;
const manifest={status:'prepared-not-deployed',environment:site.production?'production':'staging',releaseGateRequired:!!site.production,site:key,provider,createdAt:new Date().toISOString(),
  source:{commit:repo?head():null,workingTreeClean:repo?!git(['status','--porcelain']).stdout.trim():null,digest:info.sourceDigest,lockfileSha256:fs.existsSync('pnpm-lock.yaml')?sha256File('pnpm-lock.yaml'):null},
  build:{builtAt:info.builtAt,mode:info.mode,astro:info.astro,node:info.node},ci,headers,redirects:rules,
  files:files.map(file=>({path:path.relative(out,file).replaceAll('\\','/'),bytes:fs.statSync(file).size,sha256:sha256File(file)}))};
writeJson(path.join(out,'deployment-manifest.json'),manifest);
fs.writeFileSync(path.join(out,'ROLLBACK.md'),`# Rollback receipt\n\nStatus: prepared, not deployed.\n\nSite: ${key}\nProvider: ${provider}\nSource commit: ${manifest.source.commit||'unavailable — initialize Git before production approval'}${manifest.source.workingTreeClean===false?' (working tree had uncommitted changes)':''}\n\nRollback means promoting or re-uploading the previously approved immutable package. Never edit live files during an incident. Provider action must be executed manually after owner approval. Verify any deployment with node scripts/smoke-check.mjs ${key} <public-base-url> --package <this folder>.\n`);
console.log(`PACKAGE READY (not deployed): ${out}`);
