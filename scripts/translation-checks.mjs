// Machine-enforced translation quality floor (multilingual SKILL gates). Native-speaker review is still a human
// step recorded in translation-record.md — these checks only stop the cheap failures:
//   • body/metadata that is the source with punctuation, digits or case changed (rejectIdenticalTranslations)
//   • near-copies (token overlap) and untranslated leakage in non-Latin-script languages
//   • protected terms (glossary "keep") that vanished from the translation
import fs from 'node:fs';
import path from 'node:path';

const strip=t=>String(t)
  .replace(/```[\s\S]*?```/g,' ').replace(/`[^`]*`/g,' ').replace(/<!--[\s\S]*?-->/g,' ')
  .replace(/\{\{[^}]*\}\}/g,' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/https?:\/\/\S+/g,' ').replace(/<[^>]+>/g,' ');
export const normalize=t=>strip(t).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\p{N}\s]+/gu,' ').trim();
const tokens=(t,protectedTerms)=>{let s=normalize(t);for(const term of protectedTerms)s=s.split(normalize(term)).join(' ');return new Set(s.split(' ').filter(w=>w.length>=3))};
export function jaccard(a,b){if(!a.size&&!b.size)return 1;let i=0;for(const x of a)if(b.has(x))i++;return i/(a.size+b.size-i)}

/** Protected terms from projects/<site>/i18n/glossary.md: rows whose Treatment column says "keep". */
export function loadGlossary(siteKey){
  const file=path.resolve('projects',siteKey,'i18n','glossary.md');
  if(!fs.existsSync(file))return{keep:[],rows:0};
  const keep=[];let rows=0;
  for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
    if(!/^\|/.test(line)||/^\|\s*-/.test(line)||/^\|\s*Term\s*\|/i.test(line))continue;
    const c=line.split('|').slice(1,-1).map(x=>x.trim());if(c.length<2||!c[0])continue;
    rows++;if(/\bkeep\b/i.test(c[1]))keep.push(c[0]);
  }
  return{keep,rows};
}
const scriptOf=code=>{try{return new Intl.Locale(code).maximize().script||'Latn'}catch{return'Latn'}};
const letters=s=>[...s].filter(ch=>/\p{L}/u.test(ch));

/**
 * @param {{data:object,body:string}} source default-locale page
 * @param {{data:object,body:string,file:string}} row translated page
 * @param {{i18n:object}} site
 * @param {string[]} protectedTerms glossary "keep" terms
 * @returns {string[]} problems
 */
export function checkTranslation(source,row,site,protectedTerms=[]){
  const problems=[];const where=row.file;const locale=row.data.locale;
  const identical=site.i18n?.rejectIdenticalTranslations!==false;
  if(identical){
    for(const f of ['title','description','hero'])if(source.data[f]&&row.data[f]&&normalize(source.data[f])===normalize(row.data[f]))problems.push(`${where}: ${f} is identical to the source after ignoring punctuation, digits and case`);
    if(normalize(source.body)===normalize(row.body))problems.push(`${where}: body is identical to the source after ignoring punctuation, digits and case (not a translation)`);
    const sim=jaccard(tokens(source.body,protectedTerms),tokens(row.body,protectedTerms));
    if(sim>=0.8&&scriptOf(locale)===scriptOf(site.defaultLocale))problems.push(`${where}: ${(sim*100).toFixed(0)}% of its words also appear in the source — near-copy, not a localization`);
  }
  // Untranslated leakage: a non-Latin-script locale must not be mostly Latin letters.
  const script=scriptOf(locale);
  if(script!=='Latn'){
    let text=strip(row.body);for(const t of protectedTerms)text=text.split(t).join(' ');
    const ls=letters(text);const latin=ls.filter(ch=>/\p{Script=Latin}/u.test(ch)).length;
    if(ls.length>=80&&latin/ls.length>0.35)problems.push(`${where}: ${(100*latin/ls.length).toFixed(0)}% of its letters are Latin script in a ${script} locale — untranslated leakage (protected glossary terms are excluded)`);
  }
  // Terminology consistency: a protected term used in the source must survive in the translation.
  for(const term of protectedTerms){
    if(source.body.includes(term)&&!row.body.includes(term)&&!String(row.data.title||'').includes(term))problems.push(`${where}: protected term "${term}" appears in the source but not in the translation (glossary: keep)`);
  }
  return problems;
}
