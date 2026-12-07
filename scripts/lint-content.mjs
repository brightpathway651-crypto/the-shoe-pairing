// Content lint from tools/skills/seo-aeo-ranking-system/references/banned-words.md and risk-and-neutrality.md.
// Errors: placeholders, and "unofficial" self-description on a third-party-brand site's network pages.
// Warnings: everything else (a precise/necessary use can be legitimate — the necessary-use exception).
// Suppress a reviewed finding with an HTML comment in the page body:
//   <!-- lint-allow: unofficial — categorical fact about the subject, not the site -->
// English rules only; other locales are reviewed through their translation records.
//   node scripts/lint-content.mjs <site>
import {legacyTrack} from '../src/lib/voice.mjs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {frontmatter,walk,requireSiteKey} from './lib.mjs';

const w=list=>new RegExp(`\\b(?:${list.join('|')})\\b`,'gi');
const RULES=[
  {id:'placeholder',level:'error',re:/\[(?:TBD|TODO|fill in)\]|\[VERIFY\b[^\]]*\]|\blorem ipsum\b|\bTODO\b|\bX\.X(?:\.X)?\b|\bXX ?MB\b/gi,why:'placeholder text in content'},
  {id:'unofficial',level:'error',when:c=>c.thirdParty&&c.network,re:/\bunofficial\b/gi,why:'never self-describe as "unofficial" on network pages (risk-and-neutrality.md)'},
  {id:'relationship',level:'warning',when:c=>c.thirdParty&&c.network,re:w(['third[- ]party','fan site','fan project','not affiliated','not associated','not endorsed','redistributor','mirror site','community resource','user-maintained','for the official version']),why:'relationship/disclaimer language belongs on the disclaimer page'},
  {id:'first-person',level:'warning',when:c=>c.thirdParty&&c.network&&c.track==='download',re:/\b(?:I|we|our|us|ours|me|my|mine)\b/g,why:'download-track neutrality default: no first-person ownership/experience claims'},
  {id:'self-narration',level:'warning',re:/\b(?:this (?:page|article|guide|section|post) (?:covers|explains|will|is about|stays)|in this (?:article|guide|post|section)|at a summary level|covered here in brief)\b/gi,why:'source voice: never narrate the page itself'},
  {id:'observer-voice',level:'warning',re:/\b(?:reports indicate|sources suggest|ha(?:s|ve) been (?:observed|documented|reported)|a pattern confirmed by|in reported cases)\b/gi,why:'source voice: state facts directly, not as an observer'},
  {id:'edit-history',level:'warning',re:/\b(?:last updated|recently updated|last checked|last verified|this page was (?:updated|revised)|as of (?:\d{4}|january|february|march|april|may|june|july|august|september|october|november|december|today|now))\b/gi,why:'freshness belongs in dateModified, not body copy (unless a stable one-time verification)'},
  {id:'deferral',level:'warning',re:/\b(?:check this yourself|verify (?:this )?on the official site|confirm before trusting)\b/gi,why:'authority-surrendering deferral'},
  {id:'filler',level:'warning',re:w(['amazing','revolutionary','revolutionize','cutting-edge','groundbreaking','game-changer','delve','delving','embark','tapestry','realm','seamless','seamlessly','robust','leverage','utilize','utilise','unleash','elevate','comprehensive','meticulous','pivotal','testament','in today\'s digital age','when it comes to','it\'s important to note','it is important to note','at the end of the day','without further ado','in conclusion','it is worth noting','as mentioned above','let\'s take a look','whether you\'re a beginner','have you ever wondered','are you wondering','if you\'re looking for','in the world of']),why:'zero-payload or AI-default filler'},
  {id:'hedging',level:'warning',re:w(['it seems','arguably','perhaps','possibly','might be','could be','appears to be','some might say']),why:'state the verified fact or attribute it to a named source'},
  {id:'vague-quantifier',level:'warning',re:w(['several','numerous','countless','plenty of','a number of','various']),why:'replace with a number, range or named examples'},
];

/** visible text of a page: frontmatter copy + body without code, URLs, tags and comments */
function visibleText(data,body){
  const text=String(body).replace(/```[\s\S]*?```/g,' ').replace(/`[^`]*`/g,' ').replace(/<!--[\s\S]*?-->/g,' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/<[^>]+>/g,' ');
  return [data.title,data.description,data.hero,text].filter(Boolean).join('\n');
}
export function lintPage({data,body,site}){
  const voice=site.voice||{};
  const ctx={thirdParty:voice.thirdPartyBrand===true,track:legacyTrack(voice.track||'editorial'),network:data.role!=='utility'};
  const allowed=new Set([...String(body).matchAll(/<!--\s*lint-allow:\s*([a-z-]+)\s*[—-]\s*\S[^>]*-->/gi)].map(m=>m[1].toLowerCase()));
  const findings=[];
  if(!String(data.locale||'').toLowerCase().startsWith('en'))return findings;
  const text=visibleText(data,body);
  for(const rule of RULES){
    if(rule.when&&!rule.when(ctx))continue;
    if(allowed.has(rule.id)&&rule.id!=='placeholder')continue;
    const hits=[...new Set([...text.matchAll(rule.re)].map(m=>m[0].toLowerCase()))];
    if(hits.length)findings.push({level:rule.level,rule:rule.id,hits,why:rule.why});
  }
  return findings;
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const {loadSite}=await import('../src/lib/site-config.mjs');
  const key=requireSiteKey(process.argv[2],'node scripts/lint-content.mjs <site>');const site=loadSite(key);let errors=0,warnings=0;
  for(const file of walk(path.resolve('src/content/pages',key),'.md')){
    const {data,body}=frontmatter(file);
    for(const f of lintPage({data,body,site})){f.level==='error'?errors++:warnings++;console.log(`${f.level.toUpperCase()} ${path.relative('.',file)} [${f.rule}] ${f.hits.join(', ')} — ${f.why}`)}
  }
  console.log(`LINT ${errors?'FAIL':'DONE'}: ${key} — ${errors} error(s), ${warnings} warning(s). English pages only; review warnings, they are not automatic failures.`);
  if(errors)process.exit(1);
}
