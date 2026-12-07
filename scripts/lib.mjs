import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

export const root=path.resolve('.');
export const readJson=file=>JSON.parse(stripBom(fs.readFileSync(path.resolve(file),'utf8')));
export const writeJson=(file,value)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n')};
export const stripBom=text=>text.charCodeAt(0)===0xfeff?text.slice(1):text;
export const sha256=data=>createHash('sha256').update(data).digest('hex');
export const sha256File=file=>sha256(fs.readFileSync(file));
export function walk(dir,ext){if(!fs.existsSync(dir))return[];return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name),ext):(!ext||e.name.endsWith(ext)?[path.join(dir,e.name)]:[]))}
export const slugId=value=>value==='/'?'home':String(value).replace(/^\/+|\/+$/g,'').replace(/[^a-z0-9]+/gi,'-')||'home';
export const isInside=(parent,child)=>{const rel=path.relative(path.resolve(parent),path.resolve(child));return rel===''||(!rel.startsWith('..')&&!path.isAbsolute(rel))};

// ---------------------------------------------------------------------------
// Frontmatter: use the exact parser Astro's content layer uses, so validators,
// translation hashes and the rendered site all read the same values (BOM, block
// scalars, quoting, dates). Resolved through the installed `astro` package.
// ---------------------------------------------------------------------------
let astroParseFrontmatter=null;let parserError=null;
try{
  const projectRequire=createRequire(path.join(root,'package.json'));
  const astroDir=fs.realpathSync(path.dirname(projectRequire.resolve('astro/package.json')));
  const astroRequire=createRequire(path.join(astroDir,'package.json'));
  const helperDir=astroRequire.resolve.paths('@astrojs/internal-helpers').map(p=>path.join(p,'@astrojs','internal-helpers')).find(p=>fs.existsSync(path.join(p,'package.json')));
  if(!helperDir)throw Error('@astrojs/internal-helpers not found next to astro');
  const pkg=JSON.parse(fs.readFileSync(path.join(helperDir,'package.json'),'utf8'));
  const exp=pkg.exports?.['./frontmatter'];const rel=typeof exp==='string'?exp:(exp?.import||exp?.default);
  astroParseFrontmatter=(await import(pathToFileURL(path.join(helperDir,rel)).href)).parseFrontmatter;
}catch(error){parserError=error}

export function frontmatter(file){
  if(!astroParseFrontmatter)throw Error(`Astro's frontmatter parser is unavailable (${parserError?.message}). Run a clean dependency install (pnpm install --frozen-lockfile) before validating content.`);
  const raw=fs.readFileSync(file,'utf8');
  if(!/^﻿?---\r?\n/.test(raw))throw Error(`${file}: missing frontmatter (file must start with ---)`);
  let parsed;try{parsed=astroParseFrontmatter(raw,{frontmatter:'remove'})}catch(error){throw Error(`${file}: invalid YAML frontmatter — ${error.message}`)}
  const data={};for(const [k,v] of Object.entries(parsed.frontmatter||{}))data[k]=v instanceof Date?v.toISOString().slice(0,10):v;
  return{data,body:parsed.content.replace(/^﻿/,'').replace(/^\r?\n/,''),raw};
}

// ---------------------------------------------------------------------------
// Build provenance: digest of every input that shapes dist/<site>.
// ---------------------------------------------------------------------------
export function buildInputs(siteKey){
  const site=readJson(path.join(root,'sites',siteKey,'site.config.json'));
  const project=path.join(root,'projects',siteKey);
  const files=[...walk(path.join(root,'src')),...walk(path.join(root,'src','tools',siteKey)),
    path.join(root,'sites',siteKey,'site.config.json'),path.join(root,'astro.config.mjs'),path.join(root,'package.json'),path.join(root,'pnpm-lock.yaml'),
    ...['site-tree.json','facts.json','redirects.json','design/design-profile.json'].map(f=>path.join(project,f)),
    ...walk(path.join(project,'runs',String(site.currentRun),'design','pages'),'section-plan.json')];
  const pagesRoot=path.join(root,'src','content','pages')+path.sep;const toolsRoot=path.join(root,'src','tools')+path.sep;
  const otherSite=f=>[pagesRoot,toolsRoot].some(r=>f.startsWith(r)&&!f.startsWith(r+siteKey+path.sep));
  return[...new Set(files)].filter(f=>fs.existsSync(f)&&fs.statSync(f).isFile()&&!otherSite(f)).sort();
}
export function sourceDigest(siteKey){
  return sha256(buildInputs(siteKey).map(f=>path.relative(root,f).replaceAll('\\','/')+'\0'+sha256(fs.readFileSync(f).toString('utf8').replaceAll('\r\n','\n'))).join('\n'));
}
export const buildInfoFile=siteKey=>path.join(root,'dist','.build',`${siteKey}.json`);

// ---------------------------------------------------------------------------
// Receipts
// ---------------------------------------------------------------------------
export const blockingTokens=()=>readJson(path.join(root,'workflow','artifact-manifest.json')).blockingTokens;
export function phaseStatus(file){
  if(!fs.existsSync(file))return{ok:false,reason:'missing'};
  const text=stripBom(fs.readFileSync(file,'utf8'));
  const m=text.match(/^status:\s*([^\r\n]+)/im);
  const blocked=blockingTokens().find(x=>text.includes(x));
  if(!m||m[1].trim().toLowerCase()!=='complete')return{ok:false,reason:`status=${m?.[1]?.trim()||'missing'}`};
  if(blocked)return{ok:false,reason:`contains ${blocked}`};
  return{ok:true,reason:'complete'};
}
/** Split a Markdown receipt into `## Heading` → body (CRLF-safe, first occurrence only). */
export function receiptSections(text){
  const sections=new Map();const lines=stripBom(text).replace(/\r\n/g,'\n').split('\n');let current=null;let buffer=[];
  const flush=()=>{if(current!==null&&!sections.has(current))sections.set(current,buffer.join('\n').trim())};
  for(const line of lines){const h=line.match(/^## (.+?)\s*$/);if(h){flush();current=h[1];buffer=[]}else if(current!==null)buffer.push(line)}
  flush();return sections;
}
const BAD_FIELD_VALUE=/^(not[- ]started|not[- ]run|pending|in[- ]progress|iterate|fail(ed)?|no|blocked|tbd|todo|unknown)\b/i;
/** Bullet fields like `- Visual review verdict: designed` must not hold an unfinished value. */
export function badBulletFields(text){
  const bad=[];for(const line of stripBom(text).split(/\r?\n/)){const m=line.match(/^\s*-\s+([^:]+):\s*(.*)$/);if(!m)continue;const value=m[2].trim();if(!value||BAD_FIELD_VALUE.test(value))bad.push(`${m[1].trim()}: ${value||'(empty)'}`)}
  return bad;
}

// ---------------------------------------------------------------------------
// Links (Markdown inline, autolinks and raw HTML anchors)
// ---------------------------------------------------------------------------
export function extractLinks(source){
  const links=[];const text=String(source).replace(/```[\s\S]*?```/g,'');
  for(const m of text.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]*)>?(?:\s+["'][^"']*["'])?\s*\)/g))if(!m[1])links.push({href:m[3],text:m[2].trim(),kind:'markdown'});
  for(const m of text.matchAll(/<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi))links.push({href:m[2],text:m[3].replace(/<[^>]+>/g,'').trim(),kind:'html'});
  for(const m of text.matchAll(/<(https?:\/\/[^>\s]+)>/g))links.push({href:m[1],text:m[1],kind:'autolink'});
  return links;
}
/** Classify an href relative to a site origin. */
export function classifyHref(href,origin){
  const value=String(href??'').trim();
  if(value===''||value==='#'||/^javascript:/i.test(value))return{type:'placeholder'};
  if(value.startsWith('#'))return{type:'fragment'};
  if(/^(mailto|tel|sms):/i.test(value))return{type:'contact'};
  let url;try{url=new URL(value,origin+'/')}catch{return{type:'invalid'}}
  if(url.origin!==new URL(origin).origin)return{type:'external',url:url.href};
  if(!value.startsWith('/')&&!/^https?:/i.test(value))return{type:'relative',route:decodeURI(url.pathname)};
  return{type:'internal',route:decodeURI(url.pathname),absolute:/^https?:/i.test(value)};
}
/**
 * Download routes served from the site origin: assets registered in projects/<site>/assets/manifest.json
 * with provider "site" and a non-retired status. A link to one of these resolves even though Astro does
 * not build it (large binaries ship with the deployment, not the static build).
 * @returns {Map<string,object>} route ("/downloads/x.apk") → asset record
 */
export function siteAssetRoutes(siteKey){
  const file=path.join(root,'projects',siteKey,'assets','manifest.json');const out=new Map();
  if(!fs.existsSync(file))return out;
  for(const asset of readJson(file).assets||[])if(asset.provider==='site'&&asset.status!=='retired'&&asset.path)out.set('/'+String(asset.path).replace(/^\/+/,''),asset);
  return out;
}

// ---------------------------------------------------------------------------
// Site key (B7): every script names its site; there is no default site.
// ---------------------------------------------------------------------------
export function requireSiteKey(value,usage){
  const sites=fs.existsSync(path.join(root,'sites'))?fs.readdirSync(path.join(root,'sites'),{withFileTypes:true}).filter(x=>x.isDirectory()&&fs.existsSync(path.join(root,'sites',x.name,'site.config.json'))).map(x=>x.name):[];
  if(!value||value.startsWith('--')){console.error(`usage: ${usage}\nName the site explicitly. Sites: ${sites.join(', ')||'none'}`);process.exit(2)}
  if(!sites.includes(value)){console.error(`unknown site "${value}". Sites: ${sites.join(', ')||'none'}`);process.exit(2)}
  return value;
}

// Engine version (X4): digest of the shared machinery only (src without per-site content and tools, scripts,
// templates, build config). Two builds with the same engineDigest were made by the same engine.
export function engineFiles(){
  const perSite=[path.join(root,'src','content','pages')+path.sep,path.join(root,'src','tools')+path.sep];
  return[...walk(path.join(root,'src')).filter(f=>!perSite.some(p=>f.startsWith(p))),...walk(path.join(root,'scripts')),
    ...walk(path.join(root,'workflow')),...['astro.config.mjs','package.json','pnpm-lock.yaml','tsconfig.json'].map(f=>path.join(root,f))]
    .filter(f=>fs.existsSync(f)&&fs.statSync(f).isFile()).sort();
}
export function engineDigest(){
  return sha256(engineFiles().map(f=>path.relative(root,f).replaceAll(path.sep,'/')+'\0'+sha256(fs.readFileSync(f).toString('utf8').replaceAll('\r\n','\n'))).join('\n'));
}
/** Paths that belong to another site; changes there never block this site (X4). */
export function otherSitePath(rel,siteKey){
  const p=rel.split(path.sep).join('/').split(String.fromCharCode(92)).join('/').replace(/^"|"$/g,'');
  const m=p.match(/^(?:src\/content\/pages|src\/tools|sites|projects|public|dist)\/([^/]+)/);
  return !!m&&m[1]!==siteKey;
}

// X3: Astro writes shared files under .astro/ (content store, asset imports) that cannot be moved per site, so two
// builds at the same time would race. Builds and checks take this lock in turn; a waiting build waits, never crashes.
// A lock whose process is gone is taken over.
export function withBuildLock(label){
  const dir=path.join(root,'.astro');fs.mkdirSync(dir,{recursive:true});
  const lock=path.join(dir,'build.lock');const deadline=Date.now()+15*60*1000;let said=false;
  const alive=pid=>{try{process.kill(pid,0);return true}catch(e){return e.code==='EPERM'}};
  for(;;){
    try{fs.writeFileSync(lock,JSON.stringify({pid:process.pid,label,at:new Date().toISOString()}),{flag:'wx'});break}
    catch(e){
      if(e.code!=='EEXIST')throw e;
      let holder=null;try{holder=JSON.parse(fs.readFileSync(lock,'utf8'))}catch{}
      if(holder&&!alive(holder.pid)){try{fs.unlinkSync(lock)}catch{}continue}
      if(Date.now()>deadline)throw new Error(`build lock held too long by ${holder?.label||'unknown'} (pid ${holder?.pid})`);
      if(!said){console.log(`waiting for another build (${holder?.label||'unknown'}) to finish…`);said=true}
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500);
    }
  }
  const release=()=>{try{const h=JSON.parse(fs.readFileSync(lock,'utf8'));if(h.pid===process.pid)fs.unlinkSync(lock)}catch{}};
  process.on('exit',release);
  return release;
}
