import fs from 'node:fs';
import path from 'node:path';

export function siteKeys(){
  const root=path.resolve('sites');
  if(!fs.existsSync(root))return [];
  return fs.readdirSync(root,{withFileTypes:true}).filter(x=>x.isDirectory()&&fs.existsSync(path.join(root,x.name,'site.config.json'))).map(x=>x.name);
}

export function loadSite(key){
  const file=path.resolve('sites',key,'site.config.json');
  if(!fs.existsSync(file))throw new Error(`Unknown SITE_KEY ${key}. Available: ${siteKeys().join(', ')}`);
  const site=JSON.parse(fs.readFileSync(file,'utf8'));
  if(site.key!==key)throw new Error(`Site key mismatch: folder=${key}, config=${site.key}`);
  if(!site.i18n)site.i18n={enabled:false,locales:[{code:site.defaultLocale,name:site.defaultLocale,nativeName:site.defaultLocale,dir:'ltr'}],xDefaultLocale:site.defaultLocale,strategy:'subdirectory',scope:'full',requiredTranslationKeys:[],rejectIdenticalTranslations:true};
  return site;
}

export function routeFor(pagePath,locale,site){
  const clean=pagePath==='/'?'':`/${String(pagePath).replace(/^\/+|\/+$/g,'')}`;
  const prefix=locale===site.defaultLocale?'':`/${locale}`;
  return `${prefix}${clean}/`.replace(/\/+/g,'/');
}

export function localeConfig(site,code){return site.i18n.locales.find(x=>x.code===code)||{code,name:code,nativeName:code,dir:'ltr'}}
export function slugId(value){return value==='/'?'home':String(value).replace(/^\/+|\/+$/g,'').replace(/[^\p{L}\p{N}]+/gu,'-')||'home'}
/** Evidence/design folder id: stable across slug changes and ASCII-safe (see site-tree-format.md). */
export function artifactId(page,site){const base=String(page.translationKey).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'page';return page.locale===site.defaultLocale?base:`${page.locale}--${base}`}
export function loadDesignPlan(site,page){const file=path.resolve('projects',site.key,'runs',site.currentRun,'design','pages',artifactId(page,site),'section-plan.json');if(!fs.existsSync(file))return{status:'missing',hero:{composition:'standard',tone:'neutral',centerpiece:'heading'},sections:[]};return JSON.parse(fs.readFileSync(file,'utf8'))}

/**
 * Domain-derived values, computed from `origin` so a domain change is one config edit:
 * {{site:origin}}, {{site:domain}} and {{site:email}} (organization.contactLocalPart@domain).
 */
export function siteVars(site){
  const host=new URL(site.origin).hostname;const local=site.organization?.contactLocalPart;
  return{origin:site.origin.replace(/\/$/,''),domain:host,email:local?`${local}@${host}`:null};
}
