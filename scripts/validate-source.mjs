import fs from 'node:fs';
import path from 'node:path';
import {frontmatter,readJson,walk,sha256,extractLinks,classifyHref,isInside,root,siteAssetRoutes} from './lib.mjs';
import {siteKeys,loadSite,artifactId,routeFor} from '../src/lib/site-config.mjs';
import {lintPage} from './lint-content.mjs';
import {loadEvidence} from './evidence.mjs';
import {loadRedirects,checkRedirects} from './redirects.mjs';
import {validateSiteRecords} from './schemas.mjs';
import {loadFacts,factTokens,assetTokens,applyTokens} from '../src/lib/facts.mjs';
import {documentTitle,TITLE_MAX} from '../src/lib/titles.mjs';
import {hasIcon} from '../src/lib/icons.mjs';
import {isModuleTool,checkTool} from '../src/lib/tools.mjs';
import {loadMonetization,activeProviders,PROVIDERS} from '../src/lib/monetization.mjs';
import {loadAssets,assetHref} from '../src/lib/assets.mjs';
import {loadImages,imageTokens,imageText} from '../src/lib/images.mjs';
import {checkImages} from './image-checks.mjs';
import {checkTranslation,loadGlossary} from './translation-checks.mjs';
import {loadProfile} from '../src/lib/design.mjs';
import {voiceTracks} from '../src/lib/voice.mjs';
const VOICE_TRACKS=voiceTracks();
import {PAGE_TYPES} from '../src/lib/registry.mjs';

const visibleSourceHash=(data,body)=>sha256(JSON.stringify({title:data.title,description:data.description,hero:data.hero,body:body.replaceAll('\r\n','\n')}));
const args=process.argv.slice(2);const draft=args.includes('--draft');const requested=args.find(x=>!x.startsWith('--'));const keys=requested?[requested]:siteKeys();
const errors=[];const warnings=[];
const required=['site','locale','path','translationKey','title','description','hero','role','parent','canonicalQuery','status','navOrder'];
const TREE_FIELDS=['translationKey','path','locale','role','parent','canonicalQuery','section'];
/** strict → error, draft → warning (for completeness rules that a partially built graph cannot meet yet) */
const completeness=msg=>(draft?warnings:errors).push(msg);

for(const key of keys){
  const site=loadSite(key);
  const contentRoot=path.resolve('src/content/pages',key);
  const files=walk(contentRoot,'.md');
  const rows=[];
  const glossary=loadGlossary(key);
  const assetRoutes=siteAssetRoutes(key);
  const assetList=loadAssets(site);
  /** absolute provider URLs of non-site assets → asset id (a hard-coded one defeats hosting independence) */
  const assetHrefs=new Map(assetList.filter(a=>a.provider!=='site'&&a.path).flatMap(a=>{try{return[[assetHref(site,a),a.id]]}catch{return[]}}));

  let evidenceCache=null;const evidence0=()=>evidenceCache??=loadEvidence(path.resolve('projects',key,'runs',site.currentRun));

  // --- versioned record schemas (SYS-001) --------------------------------------
  errors.push(...validateSiteRecords(key));

  // --- site configuration ---------------------------------------------------
  if(!/^https:\/\//.test(site.origin))errors.push(`${key}: origin must be HTTPS`);
  if(loadProfile(site)?.status!=='complete'&&(!site.design||!site.design.font||!site.design.accent||!site.design.maxWidth))completeness(`${key}: no design tokens — complete projects/${key}/design/design-profile.json (preferred) or set design{} in site.config.json`);
  if(site.production&&site.approval?.mode!=='deploy-button'&&!site.approval?.ownerKey)errors.push(`${key}: production requires approval.ownerKey (the owner's signing key); approval is verified from a signed Git tag by release-check, never from config flags or environment variables`);
  if(!site.i18n.locales.some(l=>l.code===site.defaultLocale))errors.push(`${key}: default locale is not configured`);
  if(!site.i18n.locales.some(l=>l.code===site.i18n.xDefaultLocale))errors.push(`${key}: x-default locale is not configured`);
  for(const locale of site.i18n.locales){if(!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(locale.code))errors.push(`${key}: invalid locale code ${locale.code}`);if(!['ltr','rtl'].includes(locale.dir))errors.push(`${key}: invalid direction for ${locale.code}`)}
  const forbidden=(site.routing?.forbiddenPathPatterns||[]).map(p=>new RegExp(p,'i'));
  if(!files.length)errors.push(`${key}: no content files`);

  // --- content files ----------------------------------------------------------
  for(const file of files){
    let parsed;try{parsed=frontmatter(file)}catch(error){errors.push(error.message);continue}
    const {data,body}=parsed;
    for(const k of required)if(data[k]===undefined||data[k]==='')errors.push(`${file}: missing ${k}`);
    if(data.site!==key)errors.push(`${file}: site key mismatch`);
    if(!site.i18n.locales.some(l=>l.code===data.locale))errors.push(`${file}: unsupported locale ${data.locale}`);
    if(!String(data.path).startsWith('/'))errors.push(`${file}: path must start with /`);
    for(const re of forbidden)if(re.test(String(data.path)))errors.push(`${file}: path matches this site's forbiddenPathPatterns (${re.source})`);
    rows.push({file,data,body,route:routeFor(data.path,data.locale,site),links:[]});
  }

  // --- site tree: one source of truth for routes and intent ------------------
  const treeFile=path.resolve('projects',key,'site-tree.json');
  const tree=fs.existsSync(treeFile)?readJson(treeFile):null;
  const planned=new Map();
  if(!tree)errors.push(`${key}: missing projects/${key}/site-tree.json`);
  else{
    if(tree.site!==key)errors.push(`${key}: site-tree.json site=${tree.site}`);
    const seenRoute=new Set(),seenKey=new Set(),seenFile=new Set();
    for(const p of tree.pages){
      const route=routeFor(p.path,p.locale,site);const id=`${key} site-tree ${p.locale} ${p.path}`;
      if(seenRoute.has(route))errors.push(`${id}: duplicate (locale,path)`);seenRoute.add(route);
      if(seenKey.has(p.locale+'|'+p.translationKey))errors.push(`${id}: duplicate (locale,translationKey) ${p.translationKey}`);seenKey.add(p.locale+'|'+p.translationKey);
      planned.set(route,p);
      const abs=path.resolve(p.contentFile||'');
      if(!p.contentFile||!isInside(contentRoot,abs)){errors.push(`${id}: contentFile must be inside src/content/pages/${key}/`);continue}
      if(seenFile.has(abs))errors.push(`${id}: contentFile used by two rows`);seenFile.add(abs);
      if(p.parent!==null&&p.parent!==undefined&&!tree.pages.some(q=>q.locale===p.locale&&routeFor(q.path,q.locale,site)===routeFor(p.parent,p.locale,site)))errors.push(`${id}: parent ${p.parent} does not resolve to a row in the same locale`);
      const row=rows.find(r=>path.resolve(r.file)===abs);
      if(!row){completeness(`${key}: site-tree route pending content ${route} (${p.contentFile})`);continue}
      for(const f of TREE_FIELDS){
        const a=['path','parent'].includes(f)&&p[f]!=null?routeFor(p[f],p.locale,site):p[f];
        const b=['path','parent'].includes(f)&&row.data[f]!=null?routeFor(row.data[f],row.data.locale,site):row.data[f];
        if(String(a??'null').trim()!==String(b??'null').trim())errors.push(`${row.file}: frontmatter ${f}="${row.data[f]}" disagrees with site-tree.json "${p[f]}"`);
      }
    }
    for(const row of rows)if(!seenFile.has(path.resolve(row.file)))errors.push(`${row.file}: content file has no site-tree.json row`);
  }

  // --- routes, canonical queries, translations ---------------------------------
  const routes=new Map(),queries=new Map();
  for(const row of rows){
    if(routes.has(row.route))errors.push(`${key}: duplicate route ${row.route}`);routes.set(row.route,row);
    const q=row.data.locale+':'+String(row.data.canonicalQuery).trim().toLowerCase();
    if(queries.has(q))errors.push(`${key}: duplicate canonical query "${q}"`);queries.set(q,row);
  }
  if(new Set(rows.map(r=>artifactId(r.data,site))).size!==rows.length)errors.push(key+': ambiguous evidence path');
  for(const row of rows){
    const group=rows.filter(p=>p.data.translationKey===row.data.translationKey);
    if(new Set(group.map(p=>p.data.locale)).size!==group.length)errors.push(row.file+': duplicate translation');
    if(site.i18n.scope==='full'||site.i18n.requiredTranslationKeys.includes(row.data.translationKey))
      for(const lang of site.i18n.locales)if(!group.some(p=>p.data.locale===lang.code))completeness(row.file+': missing '+lang.code+' translation');
    const source=group.find(p=>p.data.locale===site.defaultLocale);
    if(!source||!row.body.trim())errors.push(row.file+': missing translation source or empty body');
    if(source&&source!==row){
      if(source.body.trim()===row.body.trim()||source.data.description===row.data.description)errors.push(row.file+': untranslated copy');
      errors.push(...checkTranslation(source,row,site,glossary.keep));
      const hash=row.data.sourceHashVersion===2?visibleSourceHash(source.data,source.body):sha256(fs.readFileSync(source.file,'utf8').replace(/^﻿/,'').replaceAll('\r\n','\n'));
      if(row.data.sourceHash!==hash)errors.push(row.file+': stale translation; review against '+hash);
    }
  }

  // --- voice, locale labels, Design Profile ------------------------------------
  if(!VOICE_TRACKS.includes(site.voice?.track)||typeof site.voice?.thirdPartyBrand!=='boolean')completeness(`${key}: declare voice.track (${VOICE_TRACKS.join('|')}) and voice.thirdPartyBrand (true when the site is built around a brand it does not own) — a Phase 0 decision that drives neutrality checks`);
  if(site.i18n.locales.length>1)for(const l of site.i18n.locales)for(const f of ['home','skip','navLabel','languageLabel','menuLabel','tocLabel'])if(!l[f])errors.push(`${key}: locale ${l.code} needs a native "${f}" label`);
  const profile=loadProfile(site);
  if(profile?.status==='complete'){
    for(const [k,v] of Object.entries(profile.color||{}))if(!/^#[0-9a-f]{3,8}$/i.test(v))errors.push(`${key}: design-profile color.${k} is not a hex color`);
    if(!profile.font?.family||/NOT_/.test(profile.font.family))errors.push(`${key}: design-profile font.family is not set`);
    const conflicts=['heading','body','accent','accent2','background','surface'].filter(k=>site.design?.[k]&&profile.color?.[k]&&site.design[k].toLowerCase()!==profile.color[k].toLowerCase());
    if(conflicts.length)warnings.push(`${key}: site.config design{} differs from the completed Design Profile (${conflicts.join(', ')}); the profile wins — remove or align design{}`);
  }

  const lb=site.organization?.localBusiness;
  if(lb&&!evidence0().records.has(lb.evidence))completeness(`${key}: organization.localBusiness cites ${lb.evidence}, which is not in the current run's evidence registry (NAP must be real and evidenced)`);

  // --- single-source facts -------------------------------------------------------
  const facts=loadFacts(site);const evidence=evidence0();
  const keysInSite=new Set(rows.map(r=>r.data.translationKey));
  for(const [name,fact] of Object.entries(facts)){
    if(!/^[a-z][a-z0-9_]*$/.test(name))errors.push(`${key}: fact key "${name}" must be snake_case`);
    if(typeof fact.value!=='string'||!fact.value.trim())errors.push(`${key}: fact ${name} needs a string value`);
    if(!keysInSite.has(fact.owner))completeness(`${key}: fact ${name} owner "${fact.owner}" is not a page translationKey`);
    if(!/^E-\d{3,}$/.test(fact.evidence||''))errors.push(`${key}: fact ${name} must cite an evidence ID`);
    else if(!evidence.records.has(fact.evidence))completeness(`${key}: fact ${name} cites ${fact.evidence}, which is not in the current run's evidence registry`);
  }
  // A7: the privacy policy names every provider the build loads (undisclosed tracking fails); a provider the policy
  // names but the build does not load is a warning (the policy promises more than the site does).
  {let mon;try{mon=loadMonetization(site)}catch(e){errors.push(`sites/${key}/monetization.json: ${e.message}`)}
    if(mon){const active=activeProviders(mon);const privacy=rows.filter(r=>/privacy/.test(String(r.data.translationKey))&&r.data.locale===site.defaultLocale);
      if(active.length&&!privacy.length)completeness(`${key}: the site loads ${active.map(k=>PROVIDERS[k].name).join(', ')} but has no privacy-policy page (translationKey containing "privacy")`);
      for(const r of privacy){const text=(r.data.title+' '+r.body);
        for(const k of active)if(!PROVIDERS[k].policyNames.some(n=>text.includes(n)))errors.push(`${r.file}: the site loads ${PROVIDERS[k].name}, but the privacy policy does not name it`);
        for(const [k,p] of Object.entries(PROVIDERS))if(!active.includes(k)&&p.policyNames.slice(0,1).some(n=>text.includes(n)))warnings.push(`${r.file}: the privacy policy names ${p.name}, but sites/${key}/monetization.json does not load it`);
      }}}
  // A6: section-plan icons must be names in the installed icon set (Feather).
  {const dir=path.join('projects',key,'runs',site.currentRun,'design','pages');
    if(fs.existsSync(dir))for(const id of fs.readdirSync(dir)){const f=path.join(dir,id,'section-plan.json');if(!fs.existsSync(f))continue;
      let plan;try{plan=JSON.parse(fs.readFileSync(f,'utf8').replace(/^﻿/,''))}catch{continue}
      for(const [n,sec] of (plan.sections||[]).entries())for(const i of sec.icons||[])if(!hasIcon(i))errors.push(`${f}: section ${n+1} icon "${i}" is not a Feather icon name`);}}
  // Header menu (navOrder < 90): more than 8 entries, or entries without a short label, take over the screen.
  {const nav=rows.filter(r=>Number(r.data.navOrder)<90&&r.data.locale===site.defaultLocale);
    if(nav.length>8)completeness(`${key}: ${nav.length} pages are in the header menu (navOrder under 90); keep 8 or fewer`);
    for(const r of nav)if(r.data.path!=='/'&&!r.data.navLabel&&[...String(r.data.title)].length>30)completeness(`${r.file}: in the header menu with a long title; set a short navLabel (or navOrder 90+)`);}
  // A8: the rendered <title> stays within TITLE_MAX characters and is unique per locale; a necessary long title carries
  // a reviewed `titleLengthWaiver` (20+ characters) in its frontmatter. Descriptions are checked by meta_lint in sk-check.
  {const seen=new Map();let facts={};try{facts=loadFacts(site)}catch{}
    for(const row of rows){
      let t;try{t=documentTitle(applyTokens(row.data.title,facts,site,'title'),site)}catch{t=row.data.title}
      const len=[...t].length;const waiver=String(row.data.titleLengthWaiver||'').trim();
      if(len>TITLE_MAX){if(waiver.length>=20)warnings.push(`${row.file}: title is ${len} characters (waived: ${waiver})`);else completeness(`${row.file}: title is ${len} characters, over ${TITLE_MAX} ("${t}") — shorten it, or add titleLengthWaiver with the reason`)}
      const k=row.data.locale+String.fromCharCode(0)+t.toLowerCase();if(seen.has(k))errors.push(`${row.file}: title duplicates ${seen.get(k)} ("${t}")`);else seen.set(k,row.file);
    }}
  for(const row of rows){
    const visible={title:row.data.title,description:row.data.description,hero:row.data.hero,body:row.body};
    for(const [field,text] of Object.entries(visible)){
      // Domain-derived values come from origin: a raw address at the site's own domain, or a token without contactLocalPart, fails.
      for(const m of String(text??'').matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g))if(m[1].toLowerCase()===new URL(site.origin).hostname.toLowerCase())errors.push(`${row.file}: raw address ${m[0]} in ${field} at the site's own domain — write {{site:email}} so a domain change is one config edit`);
      if(/\{\{\s*site:email\s*\}\}/.test(String(text??''))&&!site.organization?.contactLocalPart)errors.push(`${row.file}: {{site:email}} in ${field} needs organization.contactLocalPart in site.config.json`);
      for(const name of factTokens(text)){
        if(!facts[name]){errors.push(`${row.file}: unknown fact token {{fact:${name}}} in ${field}`);continue}
        if(['hero','body'].includes(field)&&facts[name].owner!==row.data.translationKey)errors.push(`${row.file}: {{fact:${name}}} in ${field} — only its owner page (${facts[name].owner}) states it in visible copy; link to the owner instead`);
      }
      // Reviewed exception, like lint-allow: <!-- fact-allow: key — reason --> in the body lets a historical value
      // that merely equals a current fact (an old build's version, a past minimum) stand in this page's body.
      const factAllowed=field==='body'?new Map([...String(row.body).matchAll(/<!--\s*fact-allow:\s*([a-z][a-z0-9_]*)\s*[—-]\s*([^>]{10,}?)\s*-->/g)].map(m=>[m[1],m[2]])):new Map();
      for(const [name,fact] of Object.entries(facts)){
        const value=String(fact.values?.[row.data.locale]??fact.value??'');if(value.length<3)continue;
        if(factAllowed.has(name)){if(fact.owner===row.data.translationKey)errors.push(`${row.file}: fact-allow for ${name} on its owner page — use {{fact:${name}}}`);else warnings.push(`${row.file}: raw values of fact ${name} allowed in body (reviewed exception: ${factAllowed.get(name)})`);continue}
        if(new RegExp(`(?<![\\w.])${value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\w])`).test(String(text??'').replace(/\{\{[^}]*\}\}/g,'')))errors.push(`${row.file}: raw value "${value}" of fact ${name} in ${field} — write {{fact:${name}}} so one edit updates every page`);
      }
    }
    const bodyUses=factTokens(row.body).length;if(bodyUses>2)warnings.push(`${row.file}: ${bodyUses} fact tokens in body (voice rule: ≤2 instances on the owner page)`);
  }

  // --- page type, centerpiece, primary action, schema, dates ---------------------
  for(const row of rows){
    const d=row.data;const c=d.centerpiece;
    if(d.pageType&&!PAGE_TYPES.includes(d.pageType))errors.push(`${row.file}: unknown pageType ${d.pageType}`);
    if(!/^[a-z0-9][a-z0-9-]*$/.test(String(d.translationKey)))errors.push(`${row.file}: translationKey must be lowercase ASCII (a-z, 0-9, -)`);
    if(c?.type==='tool'){
      if(isModuleTool(key,c.tool))errors.push(...checkTool(key,c.tool,[d.locale,site.defaultLocale].filter((v,i,a)=>a.indexOf(v)===i)).map(p=>`${row.file}: ${p}`));
      else if(!fs.existsSync(path.resolve('src/tools',key,`${c.tool}.html`)))errors.push(`${row.file}: tool centerpiece src/tools/${key}/${c.tool}/tool.json (module) or src/tools/${key}/${c.tool}.html is missing (inline tool)`);
    }
    if(c?.type==='stats'){const vals=(c.facts||[]).map(n=>String(facts[n]?.value??''));if(vals.length<3)warnings.push(`${row.file}: a stats centerpiece needs ≥3 facts (found ${vals.length}); it renders as a key-facts card instead`);else if(vals.some(v=>v.length>24))warnings.push(`${row.file}: stats values must be short (≤24 characters); long values (hashes, sentences) render as a key-facts card instead`)}
    if(c?.type==='facts'||c?.type==='stats')for(const name of c.facts||[]){if(!facts[name])errors.push(`${row.file}: centerpiece fact ${name} is not defined`);else if(facts[name].owner!==d.translationKey)errors.push(`${row.file}: centerpiece shows fact ${name} owned by ${facts[name].owner}`)}
    if(d.pageType==='tool'&&c?.type!=='tool')completeness(`${row.file}: pageType tool needs a working tool centerpiece above the fold (voice-tools-utilities.md §3)`);
    if(d.pageType==='download'&&(!['facts','stats'].includes(c?.type)||!d.primaryAction))completeness(`${row.file}: pageType download needs a facts-table centerpiece and a primaryAction above the fold (voice-software-downloads.md §6)`);
    if(d.primaryAction){
      const tokenIds=assetTokens(d.primaryAction.href.replace(/%7B%7B/gi,'{{').replace(/%7D%7D/gi,'}}'));
      for(const id of tokenIds)if(!assetList.some(x=>x.id===id&&x.status!=='retired'))errors.push(`${row.file}: primaryAction uses {{asset:${id}}}, which is not an active asset in assets/manifest.json`);
      const a=tokenIds.length?{type:'asset-token'}:classifyHref(d.primaryAction.href,site.origin);
      if(['placeholder','relative','invalid'].includes(a.type))errors.push(`${row.file}: primaryAction href "${d.primaryAction.href}" is ${a.type}`);
      if(a.type==='internal'&&assetRoutes.has(a.route))errors.push(`${row.file}: primaryAction hard-codes a download URL (${a.route}); write {{asset:${assetRoutes.get(a.route).id}}} so a hosting change is one manifest edit`);
      if(a.type==='external'&&assetHrefs.has(a.url))errors.push(`${row.file}: primaryAction hard-codes a provider download URL; write {{asset:${assetHrefs.get(a.url)}}}`);
      if(a.type==='internal'&&!assetRoutes.has(a.route)){ // a registered site download is a valid target
        if(!routes.has(a.route)&&!planned.has(a.route))errors.push(`${row.file}: primaryAction target ${a.route} does not exist`);
        const target=routes.get(a.route)?.data||planned.get(a.route);if(target&&target.locale!==d.locale)errors.push(`${row.file}: primaryAction links another language`);
        const generic=[routeFor('/',d.locale,site),d.parent!=null?routeFor(d.parent,d.locale,site):null];
        if(['download','tool','listing'].includes(d.pageType)&&generic.includes(a.route))errors.push(`${row.file}: primaryAction routes a specific-promise page to its generic parent ${a.route} — doorway pattern (Gate 4); the CTA must deliver what the H1 names`);
      }
      row.links.push(...(a.type==='internal'?[{route:a.route,text:d.primaryAction.label}]:[]));
    }
    if(d.secondaryAction){
      const href=d.secondaryAction.href.replace(/%7B%7B/gi,'{{').replace(/%7D%7D/gi,'}}');const ids=assetTokens(href);
      for(const id of ids)if(!assetList.some(x=>x.id===id&&x.status!=='retired'))errors.push(`${row.file}: secondaryAction uses {{asset:${id}}}, which is not an active asset`);
      const a=ids.length?{type:'asset-token'}:classifyHref(href,site.origin);
      if(['placeholder','relative','invalid'].includes(a.type))errors.push(`${row.file}: secondaryAction href "${d.secondaryAction.href}" is ${a.type}`);
      if(a.type==='internal'&&!assetRoutes.has(a.route)){if(!routes.has(a.route)&&!planned.has(a.route))errors.push(`${row.file}: secondaryAction target ${a.route} does not exist`);row.links.push({route:a.route,text:d.secondaryAction.label})}
    }
    if(d.heroImage){const img=loadImages(site).find(x=>x.id===d.heroImage&&x.status!=='retired');if(!img)errors.push(`${row.file}: heroImage "${d.heroImage}" is not an active image in images/manifest.json`);else if(!imageText(img.alt,d.locale,site.defaultLocale))errors.push(`${row.file}: heroImage ${d.heroImage} has no alt text for locale ${d.locale}`)}
    if(d.heroAccent&&!String(d.hero).includes(d.heroAccent))errors.push(`${row.file}: heroAccent "${d.heroAccent}" is not a phrase of the hero heading`);
    for(const node of d.structuredData||[]){
      if(!node['@type'])errors.push(`${row.file}: structuredData entry without @type`);
      for(const m of JSON.stringify(node).matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g))if(m[1].toLowerCase()===new URL(site.origin).hostname.toLowerCase())errors.push(`${row.file}: raw address ${m[0]} in structuredData — write {{site:email}}`);
      for(const name of factTokens(JSON.stringify(node)))if(!facts[name])errors.push(`${row.file}: unknown fact token {{fact:${name}}} in structuredData`);
      for(const [name,fact] of Object.entries(facts)){const value=String(fact.value||'');if(value.length>=3&&JSON.stringify(node).replace(/\{\{[^}]*\}\}/g,'').includes(value))errors.push(`${row.file}: raw value "${value}" of fact ${name} in structuredData — write {{fact:${name}}}`)}
      const text=JSON.stringify(node);
      if(/"aggregateRating"|"review"|"Review"/.test(text)&&(!d.reviewEvidence||!evidence.records.has(d.reviewEvidence)))errors.push(`${row.file}: rating/review markup needs reviewEvidence citing real reviews in the evidence registry (phase-5: never fabricate aggregateRating)`);
    }
    if(d.image&&!/^(\/|https:\/\/)/.test(d.image.src))errors.push(`${row.file}: image.src must be root-relative or https`);
    const pub=d.published&&Date.parse(d.published),upd=d.updated&&Date.parse(d.updated);
    if((pub&&pub>Date.now()+864e5)||(upd&&upd>Date.now()+864e5))errors.push(`${row.file}: published/updated date is in the future`);
    if(pub&&upd&&upd<pub)errors.push(`${row.file}: updated is earlier than published`);
  }

  // --- redirects -------------------------------------------------------------------
  for(const p of checkRedirects(loadRedirects(key),{routes:new Set([...routes.keys(),...planned.keys()]),origin:site.origin}).problems)errors.push(`${key}: ${p}`);

  // --- content lint (banned-words.md / risk-and-neutrality.md) -----------------
  let lintWarnings=0;
  for(const row of rows)for(const f of lintPage({data:row.data,body:row.body,site})){
    // A draft preview (--draft) of a draft page may still hold the skills' open notes ([VERIFY …]); the engine hides them
    // on the page (src/lib/compose.mjs hideOpenNotes) and a strict build or release still refuses them.
    if(f.level==='error'&&draft&&f.rule==='placeholder'&&row.data.status==='draft')warnings.push(`${row.file}: [placeholder] ${f.hits.length} open note(s) hidden in this draft preview; a strict build refuses them`);
    else if(f.level==='error')errors.push(`${row.file}: [${f.rule}] ${f.hits.join(', ')} — ${f.why}`);else lintWarnings++;
  }
  if(lintWarnings)warnings.push(`${key}: ${lintWarnings} content-lint warning(s) — run node scripts/lint-content.mjs ${key}`);

  // --- images: {{image:id}} only; bytes, size, alt text and provenance verified (scripts/image-checks.mjs) -----
  const imageList=loadImages(site);
  for(const m of checkImages(key).errors)errors.push(`${key}: ${m}`);
  for(const row of rows){
    if(/!\[[^\]]*\]\([^)]*\)|<img\b/i.test(row.body))errors.push(`${row.file}: a typed image (Markdown ![](…) or <img>) — register the file in images/manifest.json and write {{image:id}} on its own line`);
    for(const id of imageTokens(row.body)){
      const img=imageList.find(x=>x.id===id&&x.status!=='retired');
      if(!img)errors.push(`${row.file}: {{image:${id}}} is not an active image in images/manifest.json`);
      else if(!imageText(img.alt,row.data.locale,site.defaultLocale))errors.push(`${row.file}: {{image:${id}}} has no alt text for locale ${row.data.locale}`);
      else if(img.status==='draft'&&site.production)errors.push(`${row.file}: {{image:${id}}} is still a draft image`);
    }
    if(imageTokens(row.body).length>12)warnings.push(`${row.file}: more than 12 images on one page — check page weight`);
    for(const line of row.body.split(/\r?\n/))if(/\{\{\s*image:/.test(line)&&!/^\s*\{\{\s*image:[a-z0-9-]+\s*\}\}\s*$/.test(line))errors.push(`${row.file}: {{image:id}} must stand alone on its own line (found "${line.trim().slice(0,60)}")`);
  }

  // --- links
  for(const row of rows){
    for(const link of extractLinks(row.body)){
      // {{asset:id}} (also percent-encoded inside a Markdown link target): must name an active registered asset.
      const decoded=link.href.replace(/%7B%7B/gi,'{{').replace(/%7D%7D/gi,'}}');
      if(assetTokens(decoded).length){for(const id of assetTokens(decoded))if(!assetList.some(x=>x.id===id&&x.status!=='retired'))errors.push(`${row.file}: {{asset:${id}}} is not an active asset in assets/manifest.json`);continue}
      const c=classifyHref(link.href,site.origin);
      if(c.type==='internal'&&assetRoutes.has(c.route)){errors.push(`${row.file}: link hard-codes a download URL (${c.route}); write {{asset:${assetRoutes.get(c.route).id}}} so a hosting change is one manifest edit`);continue}
      if(c.type==='external'&&assetHrefs.has(c.url)){errors.push(`${row.file}: link hard-codes a provider download URL; write {{asset:${assetHrefs.get(c.url)}}}`);continue}
      if(c.type==='placeholder'){errors.push(`${row.file}: placeholder link "${link.href}" (${link.text||'no text'})`);continue}
      if(c.type==='invalid'){errors.push(`${row.file}: invalid link "${link.href}"`);continue}
      if(c.type==='relative'){errors.push(`${row.file}: relative link "${link.href}" — use a root-relative route`);continue}
      if(c.type!=='internal')continue;
      if(assetRoutes.has(c.route))continue; // registered download (assets/manifest.json, provider site)
      if(c.absolute)warnings.push(`${row.file}: same-origin absolute link ${link.href} — prefer ${c.route}`);
      const target=routes.get(c.route)?.data||planned.get(c.route);
      if(!routes.has(c.route)){
        const prefix=`/${row.data.locale}/`;
        if(site.i18n.scope!=='full'&&row.data.locale!==site.defaultLocale&&c.route.startsWith(prefix)&&routes.has(c.route.slice(prefix.length-1)))warnings.push(`${row.file}: ${c.route} is not translated yet; shown as plain text`);
        else if(draft&&planned.has(c.route))warnings.push(`${row.file}: planned internal target not built yet ${c.route}`);
        else errors.push(`${row.file}: unresolved internal link ${c.route}${c.route.endsWith('/')?'':' (routes use trailing slashes)'}`);
      }
      if(target&&target.locale!==row.data.locale)errors.push(`${row.file}: wrong-language link ${c.route}`);
      row.links.push({route:c.route,text:link.text});
    }
  }

  // --- link graph (SEO skill Phase 1 Part D, Phase 8 Gate 4, self-audit §4) -----
  const parentRoute=row=>row.data.parent==null?null:routeFor(row.data.parent,row.data.locale,site);
  const linksTo=(row,route)=>row.links.some(l=>l.route===route);
  for(const row of rows){
    const role=row.data.role;const locale=row.data.locale;
    const same=rows.filter(r=>r.data.locale===locale);
    const hub=same.find(r=>r.data.role==='hub');
    if(same.filter(r=>r.data.role==='hub').length>1&&role==='hub')errors.push(`${row.file}: more than one hub in locale ${locale}`);
    if(['pillar','spoke'].includes(role)){
      const parent=parentRoute(row);
      if(!parent)errors.push(`${row.file}: ${role} must declare a parent`);
      else if(!linksTo(row,parent))errors.push(`${row.file}: ${role} missing parent link ${parent}`);
    }
    for(const link of row.links){
      const target=routes.get(link.route);if(!target||target===row)continue;
      if(row.data.section==='core'&&target.data.section==='outer')errors.push(`${row.file}: Core page links Outer page ${link.route} in content — Outer funnels toward Core, never the reverse (Phase 1 Step 4)`);
      // Part D of the governing skill forbids only spoke→sibling-spoke; a pillar→pillar link is allowed where a reader needs it, so it is reported for review, not failed.
      if(role==='pillar'&&target.data.role==='pillar')warnings.push(`${row.file}: pillar links pillar ${link.route} — keep only where the reader needs the other cluster at that moment`);
      if(role==='spoke'&&target.data.role==='spoke'){
        if(parentRoute(target)===parentRoute(row))errors.push(`${row.file}: spoke links sibling spoke ${link.route} — route it through the parent pillar`);
        else warnings.push(`${row.file}: spoke links spoke in another cluster ${link.route}`);
      }
    }
    if(role==='spoke'&&hub&&parentRoute(row)!==hub.route&&!linksTo(row,hub.route))warnings.push(`${row.file}: spoke has no link to the hub ${hub.route}`);
    if(['hub','pillar'].includes(role))
      for(const child of same.filter(r=>parentRoute(r)===row.route&&['pillar','spoke'].includes(r.data.role)&&!(row.data.section==='core'&&r.data.section==='outer')))
        if(!linksTo(row,child.route))completeness(`${row.file}: ${role} does not link its ${child.data.role} ${child.route}`);
    if(!['hub','utility'].includes(role)&&!same.some(r=>r!==row&&linksTo(r,row.route)))completeness(`${row.file}: orphan page — no in-content link points to ${row.route}`);
    const anchors=new Map();for(const l of row.links){const k=l.route+'\u0000'+l.text.toLowerCase();anchors.set(k,(anchors.get(k)||0)+1)}
    for(const [k,n] of anchors)if(n>2)warnings.push(`${row.file}: anchor "${k.split('\u0000')[1]}" → ${k.split('\u0000')[0]} used ${n} times (R32: vary anchors)`);
  }
}

if(warnings.length)console.warn(warnings.join('\n'));
if(errors.length){console.error(errors.join('\n'));process.exit(1)}
console.log(`SOURCE PASS: ${keys.length} site(s), ${draft?'draft':'strict'} mode; Astro-parsed frontmatter, site-tree sync, routes, unique queries, translations, internal links and link graph checked.`);
