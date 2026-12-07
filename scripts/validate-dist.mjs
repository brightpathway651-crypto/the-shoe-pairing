import {isModuleTool,packedTool} from '../src/lib/tools.mjs';
import {isIndexable} from '../src/lib/release.mjs';
import {loadMonetization,providerOrigins} from '../src/lib/monetization.mjs';
import fs from 'node:fs';import path from 'node:path';import {readJson,frontmatter,classifyHref,siteAssetRoutes,sourceDigest,buildInfoFile,requireSiteKey} from './lib.mjs';import {routeFor} from '../src/lib/site-config.mjs';import {loadRedirects} from './redirects.mjs';import {checkDistAssets} from './asset-checks.mjs';
const key=requireSiteKey(process.argv[2],'node scripts/validate-dist.mjs <site>');const site=readJson(`sites/${key}/site.config.json`);const tree=readJson(`projects/${key}/site-tree.json`);const dist=path.resolve('dist',key);const errors=[];if(!fs.existsSync(dist)){console.error(`${key}: dist missing`);process.exit(1)}
// T4: indexability depends on the build date the dist was made with (releaseAt).
const distBuildDate=(()=>{try{return JSON.parse(fs.readFileSync(path.join('dist','.build',key+'.json'),'utf8')).buildDate}catch{return undefined}})();
const monetization=loadMonetization(site);
/** Structural checks on rendered JSON-LD (not a substitute for the Schema.org validator / Rich Results Test). */
function checkJsonLd(node){
  const p=[];const t=node['@type'];
  if(node['@context']!=='https://schema.org')p.push('missing "@context": "https://schema.org"');
  if(typeof t!=='string'||!t)p.push('missing @type');
  const walk=(v,key)=>{
    if(typeof v==='string'){
      if(/\{\{|\}\}/.test(v))p.push(`unresolved token in ${key}`);
      if(['url','image','logo','item','mainEntityOfPage','sameAs','@id'].includes(key)&&!/^(https:\/\/|#)/.test(v)&&!(key==='@id'&&v.startsWith('/')))p.push(`${key} must be an absolute https URL (found "${v.slice(0,60)}")`);
      if(/^(null|undefined|NaN|TODO|TBD)$/i.test(v.trim()))p.push(`${key} holds placeholder value "${v}"`);
    }else if(Array.isArray(v))v.forEach(x=>walk(x,key));
    else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))walk(x,k);
  };
  walk(node,'');
  const need=(...ks)=>{for(const k of ks)if(node[k]===undefined||node[k]===''||(Array.isArray(node[k])&&!node[k].length))p.push(`missing required property ${k}`)};
  if(t==='Article'){need('headline','url');}
  if(t==='SoftwareApplication'||t==='WebApplication'||t==='MobileApplication'){need('name','applicationCategory');if(t!=='WebApplication')need('operatingSystem');if(!node.offers||node.offers.price===undefined)p.push('missing offers.price (use "0" for a free app)');}
  if(t==='FAQPage'){need('mainEntity');for(const q of node.mainEntity||[])if(!q.name||!q.acceptedAnswer?.text)p.push('every Question needs name and acceptedAnswer.text')}
  if(t==='BreadcrumbList'){need('itemListElement');(node.itemListElement||[]).forEach((li,i)=>{if(li.position!==i+1||!li.name||!li.item)p.push(`ListItem ${i+1} needs position ${i+1}, name and item`)})}
  if(t==='Organization'||t==='WebSite')need('name','url');
  if(node.aggregateRating&&!(node.aggregateRating.ratingValue&&(node.aggregateRating.ratingCount||node.aggregateRating.reviewCount)))p.push('aggregateRating needs ratingValue and ratingCount/reviewCount');
  return p;
}
// Freshness: a dist that no longer matches its sources must never validate. A passing check would describe a build
// nobody can reproduce from the current repository state.
{const info=fs.existsSync(buildInfoFile(key))?readJson(buildInfoFile(key)):null;
 if(!info){console.error(`${key}: no build record (dist/.build/${key}.json) — build with node scripts/run-astro.mjs build ${key}`);process.exit(1)}
 if(info.sourceDigest!==sourceDigest(key)){console.error(`${key}: dist is stale — sources changed since the last build (${info.builtAt}); rebuild before validating`);process.exit(1)}}
const routeFile=route=>route==='/'?path.join(dist,'index.html'):path.join(dist,route.replace(/^\/+|\/+$/g,''),'index.html');const known=new Set(tree.pages.map(p=>routeFor(p.path,p.locale,site)));
const extra=new Set(['/robots.txt','/sitemap.xml','/404.html']);const assetRoutes=siteAssetRoutes(key);
// Element ids per built route, for fragment resolution (#id and /route/#id).
const idCache=new Map();const idsOf=route=>{if(!idCache.has(route)){const f=routeFile(route);idCache.set(route,fs.existsSync(f)?new Set([...fs.readFileSync(f,'utf8').matchAll(/\sid=(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))/g)].map(m=>m[1]??m[2]??m[3])):new Set())}return idCache.get(route)};
// Byte budgets per rendered page (override in site.config.json "budgets"). Defaults suit a static content page;
// a tool page with an inline widget may need a higher, deliberately recorded js budget.
const budgets={html:150000,css:60000,js:0,images:500000,fontPreloads:2,...(site.budgets||{})};
for(const r of loadRedirects(key)){const from='/'+String(r.from).replace(/^\/+|\/+$/g,'')+'/';if(known.has(from.replace(/^\/\/$/,'/')))errors.push(`redirect source ${r.from} collides with a built route`)}
for(const page of tree.pages){
  const route=routeFor(page.path,page.locale,site);const file=routeFile(route);if(!fs.existsSync(file)){errors.push(`${route}: HTML missing`);continue}
  const html=fs.readFileSync(file,'utf8');const canonical=new URL(route,site.origin).href;const count=re=>(html.match(re)||[]).length;
  const status=fs.existsSync(page.contentFile)?frontmatter(page.contentFile).data.status:'missing';
  const expectNoindex=!(fs.existsSync(page.contentFile)&&isIndexable(site,frontmatter(page.contentFile).data,distBuildDate));
  if(count(/<title>/g)!==1)errors.push(`${route}: expected exactly one title`);
  if(count(/<meta name="description"/g)!==1)errors.push(`${route}: expected exactly one meta description`);
  if(count(/<h1\b/g)!==1)errors.push(`${route}: expected exactly one H1`);
  // A7: every ad slot reserves its height, sits after the H1, and never touches a call-to-action band.
  for(const m of html.matchAll(/<aside class="ad-slot"[^>]*>/g)){
    if(!/--ad-h:\d+px/.test(m[0]))errors.push(`${route}: ad slot without a reserved height`);
    if(m.index<html.indexOf('<h1'))errors.push(`${route}: ad slot above the H1`);
    const before=html.slice(0,m.index);const lastSection=before.lastIndexOf('<section');
    const prevCta=lastSection>=0&&/^<section[^>]*data-composition="cta"/.test(before.slice(lastSection))&&before.slice(lastSection).includes('</section>');
    const rest=html.slice(m.index);const close=rest.indexOf('</aside>');const nextCta=/^\s*<section[^>]*data-composition="cta"/.test(rest.slice(close+8));
    if(prevCta||nextCta)errors.push(`${route}: ad slot next to a call-to-action band`);
  }
  if(count(/rel="canonical"/g)!==1||!html.includes(`rel="canonical" href="${canonical}"`))errors.push(`${route}: canonical mismatch`);
  if(expectNoindex&&!html.includes('noindex,nofollow,noarchive'))errors.push(`${route}: noindex missing (production=${!!site.production}, status=${status})`);
  if(!expectNoindex&&html.includes('noindex'))errors.push(`${route}: approved, released production page is noindex`);
  const group=tree.pages.filter(p=>p.translationKey===page.translationKey);const lang=site.i18n?.locales.find(l=>l.code===page.locale);
  const htmlTag=html.match(/<html[^>]*>/)?.[0]||'';
  if(!htmlTag.includes('lang="'+page.locale+'"')||!htmlTag.includes('dir="'+(lang?.dir||'ltr')+'"'))errors.push(route+': wrong document language/direction');
  for(const p of group){const url=new URL(routeFor(p.path,p.locale,site),site.origin).href;
    if(!html.includes('hreflang="'+p.locale+'" href="'+url+'"'))errors.push(route+': missing alternate '+url);
    if(group.length>1&&p.locale===(site.i18n?.xDefaultLocale||site.defaultLocale)&&!html.includes('hreflang="x-default" href="'+url+'"'))errors.push(route+': incorrect fallback');}
  const scripts=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>m[1]);const types=[];for(const json of scripts)try{const node=JSON.parse(json);types.push(node['@type']);errors.push(...checkJsonLd(node).map(m=>`${route}: JSON-LD ${node['@type']}: ${m}`))}catch{errors.push(`${route}: invalid JSON-LD`)}
  const data=fs.existsSync(page.contentFile)?frontmatter(page.contentFile).data:{};
  const baseType=(data.pageType||(page.role==='utility'?'legal':'article'))==='article'?'Article':'WebPage';
  for(const type of ['Organization','WebSite',baseType,'BreadcrumbList'])if(!types.includes(type))errors.push(`${route}: missing ${type} JSON-LD`);
  if(data.pageType==='local-service'&&site.organization?.localBusiness&&!types.includes(site.organization.localBusiness.type))errors.push(`${route}: local-service page is missing ${site.organization.localBusiness.type} JSON-LD`);
  if(/\{\{\s*fact:/.test(html))errors.push(`${route}: unresolved fact token in rendered HTML`);
  if(/"aggregateRating"|"@type":"Review"/.test(html)&&!data.reviewEvidence)errors.push(`${route}: rating/review schema without reviewEvidence`);
  // Every rendered anchor, including nav, CTA buttons and raw HTML from content.
  for(const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1/gi)){
    const href=m[2].replaceAll('&amp;','&');const c=classifyHref(href,site.origin);
    if(c.type==='placeholder')errors.push(`${route}: placeholder link href="${href}"`);
    else if(c.type==='relative'||c.type==='invalid')errors.push(`${route}: ${c.type} link href="${href}"`);
    else if(c.type==='internal'&&!known.has(c.route)&&!extra.has(c.route)&&!assetRoutes.has(c.route))errors.push(`${route}: broken internal link ${href}`);
    const hash=href.includes('#')?decodeURIComponent(href.slice(href.indexOf('#')+1)):'';
    if(hash&&(c.type==='fragment'||(c.type==='internal'&&known.has(c.route)))&&!idsOf(c.type==='fragment'?route:c.route).has(hash))errors.push(`${route}: fragment ${href} does not resolve to an element id on ${c.type==='fragment'?route:c.route}`);
  }
  // Third-party requests, image dimensions and byte budgets (designer performance-integrity.md).
  const allowed=new Set([new URL(site.origin).origin,...(site.security?.allowedOrigins||[]),...providerOrigins(monetization)]);
  for(const m of html.matchAll(/<(script|img|iframe|source|video|audio)\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']|<link\b[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi)){
    const tag=m[0];const url=m[2]||m[3];if(!url||/^(data:|#)/.test(url))continue;
    if(m[3]&&!/rel=["'](?:stylesheet|preload|modulepreload|icon|manifest)["']/i.test(tag))continue;
    let u;try{u=new URL(url,site.origin+'/')}catch{continue}
    if(!allowed.has(u.origin))errors.push(`${route}: third-party request to ${u.origin} (${(m[1]||'link').toLowerCase()}) — add it to security.allowedOrigins only after approval`);
  }
  // Security surface beyond <script>/<img>: CSS url() requests, form targets and inline event handlers.
  for(const m of html.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/gi)){const u=m[1];if(/^(data:|#)/.test(u))continue;try{const o=new URL(u,site.origin+'/').origin;if(!allowed.has(o))errors.push(`${route}: CSS url() requests ${o} — third-party origin not allowlisted`)}catch{}}
  for(const m of html.matchAll(/<form\b[^>]*\baction\s*=\s*["']([^"']*)["']/gi)){try{const o=new URL(m[1],site.origin+'/').origin;if(!allowed.has(o))errors.push(`${route}: <form action="${m[1]}"> submits to ${o} — add it to security.allowedOrigins only after approval`)}catch{}}
  if(!site.security?.allowInlineHandlers)for(const m of html.matchAll(/<[a-z][^>]*\s(on[a-z]+)\s*=/gi))errors.push(`${route}: inline event handler ${m[1]}= (use addEventListener in a script; set security.allowInlineHandlers only for a reviewed exception)`);
  for(const m of html.matchAll(/<meta\b[^>]*http-equiv=["']refresh["'][^>]*>/gi))errors.push(`${route}: meta refresh found — use a real HTTP redirect (redirects.json)`);
  for(const img of html.match(/<img\b[^>]*>/gi)||[])if(!/\bwidth=/.test(img)||!/\bheight=/.test(img))errors.push(`${route}: <img> without width/height (layout shift): ${img.slice(0,80)}`);
  const local=re=>[...html.matchAll(re)].map(x=>x[1]).filter(u=>u.startsWith('/')&&!u.startsWith('//'));
  const fileBytes=u=>{const f=path.join(dist,decodeURI(u.split(/[?#]/)[0]));return fs.existsSync(f)?fs.statSync(f).size:0};
  const inline=re=>[...html.matchAll(re)].reduce((n,x)=>n+Buffer.byteLength(x[1]),0);
  const bytes={html:Buffer.byteLength(html),
    css:inline(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)+local(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["']/gi).reduce((n,u)=>n+fileBytes(u),0),
    // The framework's own progressive-enhancement script (<script data-fw="menu">: mobile menu button) is accounted
    // separately below, so a site's js budget only has to cover the site's own scripts (tools, widgets).
    js:inline(/<script\b(?![^>]*application\/ld\+json)(?![^>]*\bdata-fw=)(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)+local(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi).reduce((n,u)=>n+fileBytes(u),0)};
  // SYS-010: image weight, font preloads and font-display.
  bytes.images=local(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi).reduce((n,u)=>n+fileBytes(u),0);
  const preloads=(html.match(/<link\b[^>]*rel=["']preload["'][^>]*as=["']font["'][^>]*>/gi)||[]).length;
  if(preloads>budgets.fontPreloads)errors.push(`${route}: ${preloads} font preloads exceed budget ${budgets.fontPreloads}`);
  for(const face of html.match(/@font-face\s*{[^}]*}/gi)||[])if(!/font-display\s*:/i.test(face))errors.push(`${route}: @font-face without font-display (invisible text while loading)`);
  const fw=[...html.matchAll(/<script\b[^>]*\bdata-fw=["'][^"']+["'][^>]*>([\s\S]*?)<\/script>/gi)].reduce((n,x)=>n+Buffer.byteLength(x[1]),0);
  if(fw>1600)errors.push(`${route}: framework scripts weigh ${fw} bytes (limit 1600) — the framework should only ship tiny progressive enhancements`);
  // T1: a module tool's page may load its packed entry script up to the tool's own budget (tool.json budget.initial);
  // every other page keeps the site budget (0 JavaScript by default). Lazy files are never referenced in the HTML.
  const cp=fs.existsSync(page.contentFile)?frontmatter(page.contentFile).data.centerpiece:null;
  const tp=cp?.type==='tool'&&isModuleTool(key,cp.tool)?packedTool(key,cp.tool):null;
  if(tp){if(tp.initialBytes>tp.budget)errors.push(`${route}: tool ${cp.tool} loads ${tp.initialBytes} bytes of JavaScript, over its budget ${tp.budget}`);
    for(const lz of Object.values(tp.lazy))if(html.includes(lz))errors.push(`${route}: lazy tool file ${lz} is referenced in the HTML (it must load on demand)`);}
  for(const [k,v] of Object.entries(bytes)){const limit=k==='js'&&tp?budgets.js+tp.budget:budgets[k];if(v>limit)errors.push(`${route}: ${k} ${v} bytes exceeds budget ${limit} (site.budgets.${k})`)}
  for(const m of html.matchAll(/<link\b[^>]*?\bhref="(\/[^"#?]*)"/g))if(!known.has(decodeURI(m[1]))&&!extra.has(m[1])&&!m[1].startsWith('/_astro/')&&!fs.existsSync(path.join(dist,decodeURI(m[1]))))errors.push(`${route}: broken link-tag href ${m[1]}`);
}
errors.push(...checkDistAssets(key,dist));
for(const file of ['robots.txt','sitemap.xml','404.html'])if(!fs.existsSync(path.join(dist,file)))errors.push(`missing ${file}`);const sitemap=fs.existsSync(path.join(dist,'sitemap.xml'))?fs.readFileSync(path.join(dist,'sitemap.xml'),'utf8'):'';const locs=new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1].replaceAll('&amp;','&')));
for(const page of tree.pages){
  const route=routeFor(page.path,page.locale,site);const href=new URL(route,site.origin).href;
  const indexable=fs.existsSync(page.contentFile)&&isIndexable(site,frontmatter(page.contentFile).data,distBuildDate);
  if(indexable&&!locs.has(href))errors.push(`sitemap missing indexable ${route}`);
  if(!indexable&&locs.has(href))errors.push(`sitemap lists non-indexable ${route}`);
}
const robots=fs.existsSync(path.join(dist,'robots.txt'))?fs.readFileSync(path.join(dist,'robots.txt'),'utf8'):'';
if(/^Disallow:\s*\/\s*$/m.test(robots))errors.push('robots.txt blocks crawling — that hides noindex from crawlers; staging relies on noindex + X-Robots-Tag instead');
if(site.production&&(!robots.includes('Allow: /')||!robots.includes(site.origin+'/sitemap.xml')))errors.push('production robots policy is incomplete');
// Quality warnings (reported, never blocking): sharing picture, repeated titles or descriptions, FAQ markup that the
// page does not show.
{
  const norm=s=>String(s).replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&#x27;/g,"'").replace(/&quot;/g,'"').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,'').toLowerCase();
  const seen={title:new Map(),description:new Map()};const warn=[];let noShare=0,pagesRead=0;
  const walkHtml=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walkHtml(path.join(d,e.name)):(e.name==='index.html'?[path.join(d,e.name)]:[]));
  for(const f of walkHtml(dist)){
    const html=fs.readFileSync(f,'utf8');const at='/'+path.relative(dist,f).replaceAll('\\','/').replace(/index\.html$/,'');pagesRead++;
    if(!/<meta property="og:image"/.test(html))noShare++;
    for(const [k,re] of [['title',/<title>([^<]*)<\/title>/],['description',/<meta name="description" content="([^"]*)"/]]){const v=(html.match(re)||[])[1];if(v){if(seen[k].has(v))warn.push(`${at}: same ${k} as ${seen[k].get(v)}`);else seen[k].set(v,at)}}
    const text=norm((html.match(/<main[\s\S]*<\/main>/)||[''])[0]);
    for(const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)){
      let j;try{j=JSON.parse(m[1])}catch{continue}
      for(const n of [].concat(j['@graph']||j))if([].concat(n['@type']).includes('FAQPage'))for(const q of n.mainEntity||[])if(q.name&&!text.includes(norm(q.name)))warn.push(`${at}: FAQ question in schema is not on the page: ${q.name.slice(0,60)}`);
    }
  }
  // the same content picture on many pages is decoration, not information
  {const on=new Map();for(const f of walkHtml(dist))for(const s of new Set([...fs.readFileSync(f,'utf8').matchAll(/<img\b[^>]*\bsrc="(\/images\/[^"]+)"/g)].map(m=>m[1])))on.set(s,(on.get(s)||0)+1);
   for(const [s,n] of on)if(n>3)warn.push(`${s} appears on ${n} pages: give each page its own relevant picture (illustrate.mjs)`)}
  if(noShare)warn.push(`${noShare} of ${pagesRead} page(s) have no sharing picture (og:image): set organization.shareImage (import-brand.mjs makes one)`);
  for(const w of warn)console.warn(`WARN ${w}`);
}
if(errors.length){console.error(errors.join('\n'));process.exit(1)}console.log(`DIST PASS: ${key} — routes, single canonical/title/H1, locale alternates, JSON-LD, every rendered anchor, robots and sitemap checked.`);
