export {COMPOSITIONS} from './registry.mjs';
import {COMPOSITIONS} from './registry.mjs';

const ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
export function decodeHtmlText(html){
  return String(html).replace(/<[^>]+>/g,'').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,e)=>{
    if(e[0]==='#')return String.fromCodePoint(e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):parseInt(e.slice(1),10));
    return ENTITIES[e.toLowerCase()]??m;
  }).replace(/\s+/g,' ').trim();
}
/** JSON for <script type="application/ld+json">, safe against "</script>" in content. */
export const jsonLd=value=>JSON.stringify(value).replace(/</g,'\\u003c');

/**
 * Question/answer pairs from one rendered FAQ section: each <h3> is a question, the content up to the next <h3> its answer.
 * @param {string} chunkHtml
 * @returns {{question:string,answer:string}[]}
 */
export function faqEntries(chunkHtml){
  /** @type {{question:string,answer:string}[]} */
  const out=[];
  for(const part of String(chunkHtml).split(/(?=<h3(?:\s|>))/i).slice(1)){
    const m=part.match(/^<h3\b[^>]*>([\s\S]*?)<\/h3>([\s\S]*)$/i);
    const q=m?{question:decodeHtmlText(m[1]),answer:decodeHtmlText(m[2])}:null;
    if(q&&q.question&&q.answer)out.push(q);
  }
  return out;
}
/**
 * Wrap every rendered table in a horizontally scrollable card so a wide table (long hashes, many columns) can never
 * widen the page; the table itself is untouched.
 */
export const wrapTables=html=>String(html).replace(/<table\b[\s\S]*?<\/table>/gi,t=>{
  // The scroll region is named from the table's own header cells (so the name is in the page's language), keyboard-focusable.
  const heads=[...t.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].slice(0,3).map(m=>decodeHtmlText(m[1])).filter(Boolean);
  const name=heads.length?` role="group" aria-label="${heads.join(' · ').replace(/"/g,'&quot;')}"`:'';
  return `<div class="table-scroll" tabindex="0"${name}>${t}</div>`;
});
/** Table-of-contents entries from rendered section chunks (id attribute + visible heading text). */
export function tocEntries(chunks){
  /** @type {{id:string,text:string}[]} */ const out=[];
  for(const c of chunks){
    const m=String(c).match(/^<h2\b([^>]*)>([\s\S]*?)<\/h2>/i);if(!m)continue;
    const id=(m[1].match(/\sid=(?:"([^"]+)"|'([^']+)')/)||[]);const v=id[1]||id[2];
    if(v)out.push({id:v,text:decodeHtmlText(m[2])});
  }
  return out;
}
export const wordCount=html=>decodeHtmlText(html).split(/\s+/).filter(Boolean).length;
/** Section weight (designer SKILL §8C): short sections get tighter padding, long ones more room — rhythm is contrast. */
export const weightOf=n=>n<80?'short':n>250?'long':'standard';
export const itemCount=html=>(String(html).match(/<li\b/gi)||[]).length;
/**
 * Volume thresholds (designer SKILL §8B): a card grid or numbered-step treatment needs ≥3 items and an accordion ≥2
 * Q&A pairs; below that the content keeps its plain form instead of a composition that would look broken.
 * @param {string} composition @param {string} html
 */
export function fitsComposition(composition,html){
  if(composition==='cards'||composition==='steps')return itemCount(html)>=3;
  if(composition==='faq')return (String(html).match(/<h3\b/gi)||[]).length>=2;
  return true;
}
/**
 * FAQ sections render as native accordions: each <h3> (question) becomes the <summary> of a <details>, its answer the
 * body. The words are unchanged and every answer stays in the initial HTML (crawlable, works without JavaScript).
 * Fewer than two Q&A pairs stay as plain headings.
 * @param {string} chunkHtml
 */
export function faqToDetails(chunkHtml){
  const parts=String(chunkHtml).split(/(?=<h3(?:\s|>))/i);
  if(parts.length<3)return String(chunkHtml);
  const [head,...qs]=parts;
  return head+qs.map(p=>{const m=p.match(/^(<h3\b[^>]*>[\s\S]*?<\/h3>)([\s\S]*)$/i);return m?`<details class="qa"><summary>${m[1]}</summary><div class="qa-body">${m[2]}</div></details>`:p}).join('');
}
/**
 * Subsections: a plain (prose) section with ≥2 <h3> groups each H3 with its content into a `.sub` block so sub-headings
 * read as a second level of the hierarchy, not as bold lines in one long run of text. With ≥3 short, simple groups
 * (≤110 words, no table/list/image) the blocks sit in a grid; otherwise they stack with a hairline and an accent marker.
 * Words are unchanged. @param {string} chunkHtml
 */
export function groupSubsections(chunkHtml,{listsInGrid=false}={}){
  const html=String(chunkHtml);const first=html.search(/<h3(?:\s|>)/i);
  if(first<0)return html;
  const head=html.slice(0,first);const subs=html.slice(first).split(/(?=<h3(?:\s|>))/i).filter(Boolean);
  if(subs.length<2)return html;
  const simple=subs.length>=3&&subs.every(s=>wordCount(s)<=110&&!(listsInGrid?/<(table|figure|div)\b/i:/<(table|ol|ul|figure|div)\b/i).test(s));
  return head+`<div class="subs" data-layout="${simple?'grid':'stack'}" data-count="${subs.length}">`+subs.map(s=>`<div class="sub">${s}</div>`).join('')+'</div>';
}
/** Two or more consecutive figures become one gallery row (phone screenshots sit side by side instead of stacking tall). */
export const groupFigures=html=>String(html).replace(/(?:<figure class="shot"[\s\S]*?<\/figure>\s*){2,}/g,m=>`<div class="shots" data-count="${(m.match(/<figure /g)||[]).length}">${m.trim()}</div>`);
/**
 * Explicit heading ids: Markdown `## Heading {#custom-id}` renders with the literal suffix in Astro's
 * Markdown processor. Rewrite each such heading to carry id="custom-id" and drop the suffix, so
 * fragments like /#file-details resolve and section-plan headings match the visible text.
 * @param {string} html rendered Markdown HTML
 * @returns {{html:string, ids:string[], problems:string[]}}
 */
export function explicitHeadingIds(html){
  /** @type {string[]} */ const ids=[];/** @type {string[]} */ const problems=[];
  const out=String(html).replace(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi,(m,level,attrs,inner)=>{
    const found=inner.match(/\s*\{#([A-Za-z][\w-]*)\}\s*$/);
    if(!found)return m;
    const id=found[1];if(ids.includes(id))problems.push(`duplicate explicit heading id #${id}`);ids.push(id);
    return `<h${level}${attrs.replace(/\s+id=("[^"]*"|'[^']*'|[^\s>]+)/i,'')} id="${id}">${inner.slice(0,found.index)}</h${level}>`;
  });
  return{html:out,ids,problems};
}
/** Partial translation: a link to a page this language does not have yet shows as plain text. Content keeps the real
 *  target (/es/install/), so the link returns by itself once that page exists. Only when the default-language page
 *  exists, so a mistyped route still fails the checks. */
export const unlinkUntranslated=(html,{locale,defaultLocale,routes})=>locale===defaultLocale?String(html):String(html).replace(/<a\b[^>]*?\shref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g,(m,href,text)=>{
  const route=href.split(/[?#]/)[0],prefix=`/${locale}/`;
  return route.startsWith(prefix)&&!routes.has(route)&&routes.has(route.slice(prefix.length-1))?text:m;
});
// Markdown renders typed quotes as curly ones, so a plan heading may be written either way.
const normalize=text=>String(text).normalize('NFC').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim();

/**
 * Split rendered Markdown HTML at each <h2> and match it one-for-one, in order,
 * against the section plan. Headings must be exactly equal after HTML-entity
 * decoding (no substring matches, no escaping false failures).
 */
export function splitSections(bodyHtml,plan){
  const chunks=String(bodyHtml).split(/(?=<h2(?:\s|>))/i);
  const intro=String(bodyHtml).trimStart().startsWith('<h2')?'':chunks.shift();
  const headings=chunks.map(c=>decodeHtmlText((c.match(/^<h2\b[^>]*>([\s\S]*?)<\/h2>/i)||[])[1]??''));
  const problems=[];
  if(plan&&plan.status!=='missing'){
    const sections=plan.sections||[];
    if(sections.length!==chunks.length)problems.push(`section plan has ${sections.length} entries but the page has ${chunks.length} H2 headings`);
    sections.forEach((s,i)=>{
      if(!COMPOSITIONS.includes(s.composition))problems.push(`section ${i+1} uses unsupported composition "${s.composition}"`);
      if(i<headings.length&&normalize(s.heading)!==normalize(headings[i]))problems.push(`section ${i+1} heading "${s.heading}" does not equal H2 "${headings[i]}"`);
    });
  }
  return{intro,chunks,headings,problems};
}

// ---------------------------------------------------------------------------------------------------------------
// A6 design helpers. They only wrap or mark existing words; they never add copy.
// ---------------------------------------------------------------------------------------------------------------
const initialsOf=text=>{const w=decodeHtmlText(text).replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(Boolean);return(w.length>1?w[0][0]+w[1][0]:(w[0]||'').slice(0,2)).toUpperCase()};
/** Card tiles: each card (a list item in a `cards` section, or a sub-heading block in a grid) gets a decorative tile
 * with the initials of its own title (aria-hidden: screen readers read the title itself). */
/** @param {string} html @param {string[]} [icons] @param {((name:string)=>string)|null} [svg] */
export function addCardTiles(html,icons=[],svg=null,{items=true}={}){
  // With section-plan `icons` (Feather names, in card order) a card gets that icon; otherwise its title's initials.
  let n=0;const tile=title=>{const i=icons[n++];return i&&svg?`<span class="tile" data-icon="${i}" aria-hidden="true">${svg(i)}</span>`:`<span class="tile" aria-hidden="true">${initialsOf(title)}</span>`};
  let out=!items?String(html):String(html).replace(/<li>(\s*<strong>([\s\S]*?)<\/strong>)/g,(m,lead,title)=>`<li class="has-tile">${tile(title)}${lead}`);
  out=out.replace(/<div class="sub">(\s*<h3\b[^>]*>([\s\S]*?)<\/h3>)/g,(m,lead,title)=>`<div class="sub has-tile">${tile(title)}${lead}`);
  return out;
}
/** Accent word: the section plan's `accent` (words already in the H2) is wrapped so it takes the accent colour. */
export function accentHeading(html,accent){
  if(!accent)return html;
  return String(html).replace(/(<h2\b[^>]*>)([\s\S]*?)(<\/h2>)/,(m,a,inner,c)=>{const i=inner.toLowerCase().indexOf(String(accent).toLowerCase());return i<0?m:a+inner.slice(0,i)+'<span class="accent">'+inner.slice(i,i+accent.length)+'</span>'+inner.slice(i+accent.length)+c});
}

// ---------------------------------------------------------------------------------------------------------------
// Automatic composition: a page without a section plan (every imported page) must still be designed, not dumped.
// The shape of the content picks the layout; words are never changed. A written section plan always wins.
// ---------------------------------------------------------------------------------------------------------------
/** @param {string} chunk rendered HTML of one H2 section @returns {'prose'|'steps'|'cards'|'table'|'faq'} */
export function autoCompose(chunk){
  const html=String(chunk);const heading=decodeHtmlText((html.match(/^<h2\b[^>]*>([\s\S]*?)<\/h2>/i)||[])[1]??'');
  const subs=[...html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi)].map(m=>decodeHtmlText(m[1]));
  if(subs.length>=2&&(/\bfaq\b|frequently asked|common questions/i.test(heading)||(subs.length>=3&&subs.every(q=>/[?؟]$/.test(q)))))return'faq';
  if(/<table\b/i.test(html))return'table';
  if(subs.length)return'prose';
  const ol=html.match(/<ol\b[\s\S]*?<\/ol>/gi)||[];const ul=html.match(/<ul\b[\s\S]*?<\/ul>/gi)||[];
  if(ol.length===1&&!ul.length&&itemCount(ol[0])>=3&&itemCount(ol[0])<=6)return'steps';
  if(ul.length===1&&!ol.length){const n=itemCount(ul[0]);if(n>=3&&n<=9&&(ul[0].match(/<li>\s*<strong>/gi)||[]).length===n)return'cards'}
  return'prose';
}
const ICON_WORDS=[[/mp3|m4a|audio|sound|music/i,'music'],[/gif|animat/i,'film'],[/video|mp4|clip/i,'video'],[/photo|image|picture|screenshot/i,'image'],
  [/private|login|password|secure|privacy/i,'lock'],[/delet|remov/i,'trash-2'],[/iphone|ipad|android|samsung|phone|mobile/i,'smartphone'],[/computer|windows|mac\b|desktop|laptop/i,'monitor'],
  [/link|url/i,'link'],[/zip|board|list|many|bulk/i,'layers'],[/download|save/i,'download'],[/quality|size|resolution|\bhd\b|4k/i,'maximize'],[/price|cost|fee|pay|money/i,'dollar-sign'],[/time|date|year|day/i,'clock']];
/** Icon for each sub-heading block of a grid. @param {string} chunk */
export const subIcons=chunk=>[...String(chunk).matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi)].map(m=>{const t=decodeHtmlText(m[1]);return(ICON_WORDS.find(([re])=>re.test(t))||[0,'check-circle'])[1]});
/** Icon name for a section, from its H2 words. @param {string} chunk */
export const headingIcon=chunk=>{const t=decodeHtmlText((String(chunk).match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)||[])[1]??'');return(/\bfaq\b|question/i.test(t)?[0,'help-circle']:/how|step/i.test(t)?[0,'list']:ICON_WORDS.find(([re])=>re.test(t))||[0,'check-circle'])[1]};
/** One icon name per card, picked from the card's own title words. @param {string} chunk */
export const autoIcons=chunk=>[...String(chunk).matchAll(/<li>\s*<strong>([\s\S]*?)<\/strong>/gi)].map(m=>{const t=decodeHtmlText(m[1]);return(ICON_WORDS.find(([re])=>re.test(t))||[0,'check-circle'])[1]});
/** Opening block: two or more "Label:" + list pairs read as side-by-side panels instead of loose centred bullets. */
export const introPanels=html=>String(html).replace(/(?:<p>[^<]{1,60}:<\/p>\s*<ul>[\s\S]*?<\/ul>\s*){1,}/g,m=>`<div class="io">${m.replace(/<p>[^<]{1,60}:<\/p>\s*<ul>[\s\S]*?<\/ul>/g,p=>`<div class="io-card">${p}</div>`)}</div>`);
