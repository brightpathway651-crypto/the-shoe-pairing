// Single-source facts: projects/<site>/facts.json
// { "status": "current", "facts": { "current_version": { "value": "3.4.5", "owner": "<translationKey>",
//   "evidence": "E-001", "label": { "en": "Version", "es": "Versión" } } } }
// Content writes {{fact:current_version}}; the value is substituted at build time, so one edit
// updates every location. Body/hero tokens are allowed only on the owner page; title and
// description may carry them (SERP freshness), per voice-software-downloads.md §5 rule 4.
import fs from 'node:fs';
import path from 'node:path';
import {siteVars} from './site-config.mjs';
import {loadAssets,assetUrl} from './assets.mjs';

export const FACT_TOKEN=/\{\{\s*fact:([a-z][a-z0-9_]*)\s*\}\}/g;
export function loadFacts(site){
  const file=path.resolve('projects',site.key,'facts.json');
  if(!fs.existsSync(file))return{};
  return JSON.parse(fs.readFileSync(file,'utf8').replace(/^﻿/,'')).facts||{};
}
export function applyFacts(text,facts,where='content'){
  if(typeof text!=='string')return text;
  return text.replace(FACT_TOKEN,(m,key)=>{
    if(!facts[key])throw Error(`Unknown fact token {{fact:${key}}} in ${where}; define it in facts.json`);
    return String(facts[key].value);
  });
}
/** A fact whose wording differs by language carries values:{es:"…"}; numbers and hashes need no entry. */
export const localizeFacts=(facts,locale)=>Object.fromEntries(Object.entries(facts).map(([k,f])=>[k,{...f,value:f.values?.[locale]??f.value}]));
export const factTokens=text=>[...String(text??'').matchAll(FACT_TOKEN)].map(m=>m[1]);
export const factLabel=(fact,key,locale,defaultLocale)=>fact.label?.[locale]||fact.label?.[defaultLocale]||key;
export const SITE_TOKEN=/\{\{\s*site:(origin|domain|email)\s*\}\}/g;
/** Resolve {{site:origin|domain|email}} from the site's origin (and organization.contactLocalPart). */
export function applySite(text,site,where='content'){
  if(typeof text!=='string'||!site)return text;
  const vars=siteVars(site);
  text=text.replace(/%7B%7Bsite:(origin|domain|email)%7D%7D/gi,'{{site:$1}}'); // Markdown percent-encodes a token inside a link target
  return text.replace(SITE_TOKEN,(m,k)=>{if(vars[k]==null)throw Error(`{{site:${k}}} in ${where} needs organization.contactLocalPart in site.config.json`);return vars[k]});
}
export const ASSET_TOKEN=/\{\{\s*asset:([a-z0-9][a-z0-9-]*)\s*\}\}/g;
/** Resolve {{asset:id}} from projects/<site>/assets/manifest.json — never type a download URL in content. */
export function applyAssets(text,site,where='content'){
  if(typeof text!=='string'||!site)return text;
  text=text.replace(/%7B%7Basset:([a-z0-9-]+)%7D%7D/gi,'{{asset:$1}}'); // Markdown percent-encodes a token inside a link target
  if(!ASSET_TOKEN.test(text)){ASSET_TOKEN.lastIndex=0;return text}ASSET_TOKEN.lastIndex=0;
  const assets=loadAssets(site);
  return text.replace(ASSET_TOKEN,(m,id)=>{const a=assets.find(x=>x.id===id);if(!a)throw Error(`Unknown asset token {{asset:${id}}} in ${where}; register it in projects/${site.key}/assets/manifest.json`);if(a.status==='retired')throw Error(`{{asset:${id}}} in ${where} points at a retired asset`);return assetUrl(site,a)});
}
export const assetTokens=text=>[...String(text??'').matchAll(ASSET_TOKEN)].map(m=>m[1]);
/** Resolve fact, site and asset tokens in one pass. */
export const applyTokens=(text,facts,site,where)=>applyAssets(applySite(applyFacts(text,facts,where),site,where),site,where);
/** structuredData with {{fact:key}} and {{site:*}} resolved inside string values (a value is never typed twice). */
export function resolveStructuredData(nodes,facts,site,where='structuredData'){
  if(!nodes)return nodes;
  const walk=v=>typeof v==='string'?applyTokens(v,facts,site,where):Array.isArray(v)?v.map(walk):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,walk(x)])):v;
  return walk(nodes);
}
/** page frontmatter with title/description/hero tokens resolved */
export const resolvePageData=(data,facts,site)=>({...data,structuredData:resolveStructuredData(data.structuredData,facts,site,`${data.locale} ${data.path} structuredData`),title:applyTokens(data.title,facts,site,`${data.locale} ${data.path} title`),description:applyTokens(data.description,facts,site,`${data.locale} ${data.path} description`),hero:applyTokens(data.hero,facts,site,`${data.locale} ${data.path} hero`),...(data.eyebrow?{eyebrow:applyTokens(data.eyebrow,facts,site,`${data.locale} ${data.path} eyebrow`)}:{}),...(data.primaryAction?{primaryAction:{...data.primaryAction,label:applyTokens(data.primaryAction.label,facts,site,`${data.locale} ${data.path} primaryAction`),href:applyTokens(data.primaryAction.href,facts,site,`${data.locale} ${data.path} primaryAction`)}}:{}),...(data.secondaryAction?{secondaryAction:{...data.secondaryAction,label:applyTokens(data.secondaryAction.label,facts,site,`${data.locale} ${data.path} secondaryAction`),href:applyTokens(data.secondaryAction.href,facts,site,`${data.locale} ${data.path} secondaryAction`)}}:{})});
