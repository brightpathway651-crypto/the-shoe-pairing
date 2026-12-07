// Section library for the band layout (Design Profile layout.page "bands"). Every function takes the rendered HTML
// of the page's own Markdown and only wraps, groups or moves whole blocks of it: words are never added, cut or
// rewritten. Section look comes from the content's shape (or a section plan that overrides it); colours, type, radius
// and variants come from the site's Design Profile. Nothing here belongs to one site or niche.
import {decodeHtmlText,wordCount,itemCount,faqToDetails,groupSubsections,groupFigures} from './sections.mjs';

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');

// ---------------------------------------------------------------------------------------------------------------
// Internal notes: an imported draft can still carry [VERIFY …] notes and open {{INPUT}} placeholders. They are
// never shown: "Label: {{INPUT}}" disappears with its label, a paragraph left empty disappears. (lint-content and the
// release gate still refuse such a page; this only keeps a draft preview honest-looking.)
// ---------------------------------------------------------------------------------------------------------------
const OPEN='\\{\\{(?!\\s*(?:fact|site|asset|image):)[^}]*\\}\\}';
export function hideOpenNotes(html){
  return String(html)
    .replace(/<!--[\s\S]*?-->/g,'')
    .replace(new RegExp(`[ \\t]*(?:[·|•–—][ \\t]*)?[\\p{L}][\\p{L}\\p{N} ]{0,30}:[ \\t]*${OPEN}`,'gu'),'')
    .replace(/[ \t]*\[VERIFY\b[^\]]*\]/g,'')
    .replace(new RegExp(`[ \\t]*${OPEN}`,'g'),'')
    .replace(/(<p>)\s*[·|•–—]\s*/g,'$1').replace(/\s*[·|•–—]\s*(<\/p>)/g,'$1')
    .replace(/<p>\s*<\/p>\s*/g,'');
}

// ---------------------------------------------------------------------------------------------------------------
// Blocks: the top-level elements of a rendered section (p, ul, ol, table, h3, figure, div …).
// ---------------------------------------------------------------------------------------------------------------
/** @returns {{tag:string,html:string}[]} */
export function blocks(html){
  const s=String(html).replace(/<!--[\s\S]*?-->/g,'');const out=[];let i=0;const open=/<([a-z][a-z0-9]*)\b[^>]*>/gi;
  while(i<s.length){
    open.lastIndex=i;const m=open.exec(s);if(!m)break;
    const tag=m[1].toLowerCase();const start=m.index;
    if(/^(img|hr|br|input)$/.test(tag)||m[0].endsWith('/>')){out.push({tag,html:m[0]});i=open.lastIndex;continue}
    const t=new RegExp(`<(/?)${tag}\\b[^>]*>`,'gi');t.lastIndex=start;let depth=0,end=s.length,x;
    while((x=t.exec(s))){if(x[1])depth--;else if(!x[0].endsWith('/>'))depth++;if(depth===0){end=t.lastIndex;break}}
    out.push({tag,html:s.slice(start,end)});i=end;
  }
  return out;
}
const join=b=>b.map(x=>x.html).join('\n');
const textOf=b=>decodeHtmlText(b.html);

// ---------------------------------------------------------------------------------------------------------------
// Icons from words (decorative, aria-hidden). Device shapes first (generic outlines, never company logos).
// ---------------------------------------------------------------------------------------------------------------
const DEVICE=[[/\b(iphone|ipad|ios)\b/i,'device-ios'],[/\b(android|samsung|pixel)\b/i,'device-android'],[/\b(computers?|desktops?|laptops?|windows|mac|macos|pcs?|chromebooks?)\b/i,'device-laptop']];
const WORDS=[[/\b(mp3|m4a|audio|sound|music|song)/i,'music'],[/\bgifs?\b|animat/i,'film'],[/video|mp4|clip|movie/i,'video'],[/photo|image|picture|screenshot|wallpaper/i,'image'],
  [/private|login|password|secure|security|privacy|safe/i,'lock'],[/permission|law|legal|copyright|rights|licen[cs]e/i,'shield'],[/error|fail|broken|not working|won.t|cannot|can.t|problem|fix/i,'alert-circle'],
  [/delet|remov/i,'trash-2'],[/phone|mobile|tablet/i,'smartphone'],[/link|url|copy/i,'link'],[/board|list|many|bulk|batch|collection/i,'layers'],[/install|app\b|apps\b/i,'package'],
  [/download|save|export/i,'download'],[/quality|size|resolution|\bhd\b|4k|pixel/i,'maximize'],[/price|cost|fee|pay|money|budget/i,'dollar-sign'],[/time|date|year|day|schedule|hour/i,'clock'],
  [/store|stor(ed|age)|server|cloud|keep/i,'database'],[/question|faq|ask/i,'help-circle'],[/how|step|guide/i,'list'],[/example|test|measur|result|number|figure|data/i,'bar-chart-2'],
  [/map|place|where|location|city/i,'map-pin'],[/speed|fast|quick/i,'zap'],[/health|food|recipe/i,'heart'],[/tool|calculat|convert/i,'sliders']];
const NEUTRAL=['check-circle','star','compass','target','award','feather'];
export const deviceIcon=text=>(DEVICE.find(([re])=>re.test(text))||[])[1]||null;
export const wordIcon=(text,fallback='check-circle')=>deviceIcon(text)||(WORDS.find(([re])=>re.test(text))||[])[1]||fallback;
// Chips answer a visitor's doubts, so their words map to their own marks ("No login" is about the account).
const CHIP_WORDS=[[/log ?in|sign ?up|account|register/i,'user-x'],[/watermark/i,'droplet'],[/\bfree\b|no cost/i,'gift'],[/\bapp\b|install/i,'smartphone'],
  [/size|quality|resolution|\bhd\b|original/i,'maximize'],[/private|secure|safe|stored|privacy/i,'shield']];
export const chipIcon=text=>(CHIP_WORDS.find(([re])=>re.test(text))||[])[1]||wordIcon(text,'check-circle');
/** One icon per item; items whose words name nothing get distinct neutral marks instead of one repeated tick. */
export function itemIcons(texts){let n=0;return texts.map(t=>{const i=wordIcon(t,'');return i||NEUTRAL[n++%NEUTRAL.length]})}

// Icons are chosen by default-language words, so a translated page borrows them from its source page: per H2, the
// source heading, sub-headings and list-item titles as bare markup the pickers can read. Never shown to a visitor.
export function iconHints(markdown){
  const out=[];const plain=s=>s.replace(/\{#[^}]*\}\s*$/,'').replace(/\{\{[^}]*\}\}/g,' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/[*_`<>]/g,'').trim();
  for(const line of String(markdown||'').split(/\r?\n/)){let m;
    if((m=line.match(/^##\s+(.*)$/)))out.push(`<h2>${plain(m[1])}</h2>`);
    else if(!out.length)continue;
    else if((m=line.match(/^###\s+(.*)$/)))out[out.length-1]+=`<h3>${plain(m[1])}</h3>`;
    else if((m=line.match(/^(?:[-*+]|\d+[.)])\s+(.*)$/)))out[out.length-1]+=`<li><strong>${plain((m[1].match(/\*\*(.+?)\*\*/)||[0,m[1]])[1])}</strong></li>`;
  }
  return out;
}
/** Texts to pick icons from: the source page's, when it has the same number of them, else the page's own. */
export function hintTexts(hint,tag,own){
  const found=[...String(hint||'').matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`,'g'))].map(m=>m[1].replace(/<\/?strong>/g,''));
  return found.length===own.length?found:own;
}

// ---------------------------------------------------------------------------------------------------------------
// Accent phrase: words already in the heading (the section plan's `accent` wins; "auto" takes the last two or three
// words without a leading small word). Never adds a word.
// ---------------------------------------------------------------------------------------------------------------
const SMALL=/^(a|an|the|to|of|for|and|or|in|on|at|by|with|from|is|are|be|you|your|it|its|this|that|what|how|why|when|which|who|do|does|can|my|our|their|not|no|as|vs\.?|y|el|la|de|en|und|der|die|das|le|les|des|di|da|do|ke|dan|yang)$/i;
export function autoAccent(heading){
  const words=decodeHtmlText(heading).replace(/[?!.:;,]+$/,'').split(/\s+/).filter(Boolean);
  if(words.length<2)return words.length===1&&words[0].length<=12?words[0]:null;
  let pick=words.slice(-3);while(pick.length>1&&SMALL.test(pick[0].replace(/[^\p{L}.]/gu,'')))pick=pick.slice(1);
  if(pick.length===1&&words.length>=2&&SMALL.test(pick[0]))return null;
  // never the whole heading: an accent marks part of it
  if(pick.length===words.length)pick=pick.slice(-1);
  const p=pick.join(' ');return p.length<=28?p:pick.slice(-2).join(' ');
}
/** Wrap the first occurrence of `phrase` inside the H2's own text. */
export function accentH2(h2html,phrase){
  if(!phrase)return h2html;
  return String(h2html).replace(/(<h2\b[^>]*>)([\s\S]*?)(<\/h2>)/,(m,a,inner,c)=>{
    if(/<[a-z]/i.test(inner))return m;
    const variants=[phrase,phrase.replace(/'/g,'’'),phrase.replace(/’/g,"'")];
    for(const v of variants){const i=inner.toLowerCase().indexOf(esc(v).toLowerCase());if(i>=0){const L=esc(v).length;return a+inner.slice(0,i)+'<span class="accent">'+inner.slice(i,i+L)+'</span>'+inner.slice(i+L)+c}}
    return m;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Shape of a section → composition candidates, in order of preference.
// ---------------------------------------------------------------------------------------------------------------
const QUESTION=/[?؟]\s*$/;
/** Is the last column of a table mostly figures (sizes, counts, prices)? */
export function numericLastColumn(tableHtml){
  const rows=[...String(tableHtml).matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map(r=>[...r[0].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(c=>decodeHtmlText(c[1])));
  const last=rows.filter(r=>r.length).map(r=>r.at(-1));
  if(!last.length)return false;
  return last.filter(v=>/^(?:about |~|≈|up to )?[$€£]?\d[\d.,:×x ]*\s*(?:%|[a-z]{1,5}\b)?\.?$/i.test(v)).length/last.length>=0.6;
}
/** @param {string} chunk rendered H2 section @param {{hasPicture?:boolean}} [o] @returns {string[]} */
export function candidates(chunk,o={}){
  const html=String(chunk);const b=blocks(html).slice(1);const heading=decodeHtmlText((html.match(/^<h2\b[^>]*>([\s\S]*?)<\/h2>/i)||[])[1]??'');
  const h3=b.filter(x=>x.tag==='h3').map(textOf);
  const words=wordCount(html);
  if(h3.length>=2&&(/\bfaq\b|frequently asked|questions\b/i.test(heading)||h3.filter(q=>QUESTION.test(q)).length>=Math.max(2,Math.ceil(h3.length*.6))))return['faq'];
  const tables=b.filter(x=>x.tag==='table');
  if(tables.length===1&&!h3.length)return numericLastColumn(tables[0].html)?['figures','cases']:['cases','figures'];
  if(b.some(x=>x.tag==='figure'))return['media','prose'];
  const ol=b.filter(x=>x.tag==='ol'),ul=b.filter(x=>x.tag==='ul');
  if(h3.length>=2){const groups=join(b).split(/(?=<h3\b)/i).slice(1);if(groups.every(g=>wordCount(g)<=150)&&groups.length<=6)return['groups','reading','split']}
  if(!h3.length&&ol.length===1&&!ul.length){const n=itemCount(ol[0].html);if(n>=3&&n<=6)return['steps','split','prose']}
  if(!h3.length&&ul.length===1&&!ol.length){const n=itemCount(ul[0].html);const items=[...ul[0].html.matchAll(/<li>([\s\S]*?)<\/li>/gi)].map(m=>wordCount(m[1]));
    if(n>=3&&n<=9&&(items.every(w=>w<=45)||(ul[0].html.match(/<li>\s*<strong>/gi)||[]).length===n))return['cards','split','media','prose']}
  if(words>260||(words>180&&b.filter(x=>x.tag==='p').length>=4))return['reading','media','split','prose'];
  if(words<=80&&b.every(x=>x.tag==='p'))return['statement','split','media','prose'];
  return['split','media','reading','prose'];
}
const BAND_PREF={steps:'page',figures:'tint',cards:'white',split:'page',groups:'tint',media:'white',cases:'page',reading:'white',statement:'ink',faq:'white',prose:'white',table:'tint',evidence:'tint',cta:'brand'};
/**
 * Plan a whole page: one composition per section (a written section plan wins), never the same composition or band
 * on two neighbouring sections, at most one ink band, a picture at least every `every` sections when the site has
 * section pictures.
 * @param {string[]} chunks @param {{plan?:any,pictures?:number,every?:number}} o
 * @returns {{composition:string,band:string}[]}
 */
export function planBands(chunks,o={}){
  const planned=o.plan&&o.plan.status!=='missing'?o.plan.sections||[]:[];
  let pics=o.pictures||0;const every=o.every||3;let since=every-1;let ink=0;const out=[];
  chunks.forEach((chunk,i)=>{
    const prev=out[i-1];
    // a plan's choice wins, except plain 'prose' (the old default: the content decides) and a repeat of the neighbour
    let comp=planned[i]?.composition;if(comp==='prose'||comp===prev?.composition)comp=undefined;
    if(!comp){
      let c=candidates(chunk).filter(x=>x!=='media'||pics>0||/<figure\b/.test(chunk));
      if(ink)c=c.filter(x=>x!=='statement');
      if(pics>0&&since>=every-1&&c.includes('media')&&!/<figure\b/.test(chunk)&&['split','prose'].includes(c[0]))c=['media',...c.filter(x=>x!=='media')];
      comp=c.find(x=>x!==prev?.composition)||c[0]||'prose';
    }
    if(comp==='media'&&!/<figure\b/.test(chunk))pics--;
    since=comp==='media'?0:since+1;
    let band=BAND_PREF[comp]||'white';
    if(band==='ink'&&ink)band='page';if(band==='ink')ink++;
    out.push({composition:comp,band});
  });
  // neighbouring bands must differ: keep the preferred band where possible, else the first free neutral band
  for(let i=0;i<out.length;i++){
    const prev=out[i-1]?.band,next=out[i+1]?.band;
    if(out[i].band===prev||(out[i].band==='brand'&&i===0)){out[i].band=['white','tint','page'].find(b=>b!==prev&&b!==next)||'white'}
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Renderers. Each returns the inner HTML of one band; the H2 keeps its id, lists keep list semantics, tables keep
// their header cells.
// ---------------------------------------------------------------------------------------------------------------
const tile=(svg,name)=>`<span class="b-tile" data-icon="${name}" aria-hidden="true">${svg(name)}</span>`;
// long text never sits centred: a lead or note block over 60 words reads from the start edge
const long=h=>wordCount(h)>60||/<(ul|ol|table)\b/i.test(h)?' data-long':'';
const lead=b=>b?`<div class="b-lead"${long(b.html)}>${b.html}</div>`:'';
const notes=bs=>bs.length?`<div class="b-notes"${long(join(bs))}>${join(bs)}</div>`:'';
const listRole=(html,cls)=>String(html).replace(/^<(ul|ol)\b([^>]*)>/i,`<$1$2 class="${cls}" role="list">`);
/** Take the paragraphs before the first block of `tags` as lead(s), the block, and everything after it as notes. */
function around(bs,tags){
  const at=bs.findIndex(x=>tags.includes(x.tag));
  if(at<0)return{before:bs,main:null,after:[]};
  return{before:bs.slice(0,at),main:bs[at],after:bs.slice(at+1)};
}
function tableBlock(tableHtml,kind){
  const t=String(tableHtml);
  const heads=[...t.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(m=>decodeHtmlText(m[1]));
  let body=t;
  if(kind==='cases'){
    // phones: each row reads as a card; the header text labels each cell (the table keeps explicit roles so the
    // changed display does not remove table semantics)
    body=body.replace(/<table\b/i,'<table role="table"').replace(/<thead\b/i,'<thead role="rowgroup"').replace(/<tbody\b/i,'<tbody role="rowgroup"').replace(/<tr\b/gi,'<tr role="row"').replace(/<th\b/gi,'<th role="columnheader"')
      .replace(/<tr role="row">([\s\S]*?)<\/tr>/gi,(m,cells)=>{let n=0;return `<tr role="row">${cells.replace(/<td\b([^>]*)>/gi,(x,a)=>`<td role="cell"${a} data-label="${esc(heads[n++]||'')}">`)}</tr>`});
  }
  const name=heads.slice(0,3).join(' · ');
  return `<div class="b-table" data-kind="${kind}" tabindex="0" role="group"${name?` aria-label="${esc(name)}"`:''}>${body}</div>`;
}
/**
 * @param {string} chunk rendered H2 section (after accent)
 * @param {{composition:string,band:string}} spec
 * @param {{svg:(name:string)=>string,sections:Record<string,string>,picture?:string|null,side?:'start'|'end',icon?:string,hint?:string}} ctx
 */
export function renderBand(chunk,spec,ctx){
  // any table not already given a composition is wrapped too (header cells kept, scrolls inside its card); restyled
  // bullet lists keep list semantics
  return groupFigures(bandInner(chunk,spec,ctx)).replace(LOOSE_TABLE,(m,wrap,t)=>wrap?m:tableBlock(t,numericLastColumn(t)?'figures':'cases')).replace(/<ul>/g,'<ul role="list">');
}
function bandInner(chunk,spec,ctx){
  const all=blocks(chunk);const h2=all[0]?.tag==='h2'?all[0].html:'';const bs=h2?all.slice(1):all;
  const mark=ctx.sections.marks==='icon'?tile(ctx.svg,ctx.icon||wordIcon(hintTexts(ctx.hint,'h2',[decodeHtmlText(h2)])[0],'check-circle')):'';
  const head=(withLead=true)=>{const first=withLead&&bs[0]?.tag==='p'?bs[0]:null;return{html:`<div class="b-head">${mark}${h2}${lead(first)}</div>`,rest:first?bs.slice(1):bs}};
  switch(spec.composition){
    case 'steps':{const {html,rest}=head();const a=around(rest,['ol']);
      return html+notes(a.before)+(a.main?listRole(a.main.html,`b-steps`):'')+notes(a.after)}
    case 'cards':{const {html,rest}=head();const a=around(rest,['ul','ol']);
      if(!a.main)return html+join(rest);
      const items=[...a.main.html.matchAll(/<li>([\s\S]*?)<\/li>/gi)];const icons=itemIcons(hintTexts(ctx.hint,'li',items.map(m=>decodeHtmlText((m[1].match(/<strong>([\s\S]*?)<\/strong>/)||[0,m[1]])[1]))));
      let n=0;const list=listRole(a.main.html,'b-cards').replace(/<li>/g,()=>`<li>${tile(ctx.svg,icons[n++])}<div>`).replace(/<\/li>/g,'</div></li>');
      return html+notes(a.before)+list+notes(a.after)}
    case 'groups':{const {html,rest}=head();const first=rest.findIndex(x=>x.tag==='h3');
      const pre=first<0?rest:rest.slice(0,first);const groups=[];for(const x of first<0?[]:rest.slice(first)){if(x.tag==='h3')groups.push({h:x,body:[]});else groups.at(-1).body.push(x)}
      // paragraphs after the last group's list close the section, not that group
      let tail=[];const last=groups.at(-1);if(last){const li=last.body.map(x=>x.tag).lastIndexOf('ul')>=0?last.body.map(x=>x.tag).lastIndexOf('ul'):last.body.map(x=>x.tag).lastIndexOf('ol');if(li>=0&&li<last.body.length-1&&groups.length>1)tail=last.body.splice(li+1)}
      const names=hintTexts(ctx.hint,'h3',groups.map(g=>textOf(g.h)));
      return html+notes(pre)+`<div class="b-groups" data-count="${groups.length}"${groups.some(g=>g.body.some(x=>/<table\b/i.test(x.html||'')))?' data-wide="yes"':''}>`+groups.map((g,i)=>`<div class="b-card"><div class="b-card-head">${tile(ctx.svg,wordIcon(names[i],'check-circle'))}${g.h.html}</div>${join(g.body)}</div>`).join('')+'</div>'+notes(tail)}
    case 'figures':case 'cases':case 'table':{const {html,rest}=head();const a=around(rest,['table']);
      const kind=spec.composition==='table'?(a.main&&numericLastColumn(a.main.html)?'figures':'cases'):spec.composition;
      return html+notes(a.before)+(a.main?tableBlock(a.main.html,kind):'')+notes(a.after)}
    case 'split':{const variant=ctx.sections.split;
      return `<div class="b-split" data-variant="${variant}"><div class="b-split-side">${mark}${h2}</div><div class="b-split-body">${join(bs)}</div></div>`}
    case 'media':{const own=bs.find(x=>x.tag==='figure');const pic=own?own.html:ctx.picture?`<figure class="b-pic">${ctx.picture}</figure>`:'';
      const text=bs.filter(x=>x!==own);
      return `<div class="b-media" data-side="${ctx.side||'end'}"><div class="b-media-text">${mark}${h2}${join(text)}</div>${pic?`<div class="b-media-pic">${pic}</div>`:''}</div>`}
    case 'reading':return `<div class="b-reading"><div class="b-reading-head">${mark}${h2}</div><div class="b-reading-body">${groupSubsections(join(bs))}</div></div>`;
    case 'statement':case 'evidence':{const {html,rest}=head(false);return html+`<div class="b-statement">${join(rest)}</div>`}
    case 'faq':{const {html,rest}=head();const first=rest.findIndex(x=>x.tag==='h3');const pre=first<0?rest:rest.slice(0,first);
      if(ctx.sections.faq==='accordion')return html+faqToDetails('<!--q-->'+join(rest)).replace('<!--q-->','');
      const qs=[];for(const x of first<0?[]:rest.slice(first)){if(x.tag==='h3')qs.push({q:x,a:[]});else qs.at(-1).a.push(x)}
      return html+notes(pre)+`<div class="b-qa">`+qs.map(q=>`<div class="b-q">${q.q.html}${join(q.a)}</div>`).join('')+'</div>'}
    case 'cta':{const {html,rest}=head(false);return html+`<div class="b-statement">${join(rest)}</div>`}
    default:{const {html,rest}=head();return html+`<div class="b-body">${groupSubsections(join(rest))}</div>`}
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Page frame pieces: the intro split (hero lead + notes panel) and the closing line.
// ---------------------------------------------------------------------------------------------------------------
/**
 * Intro → hero lead (its first paragraph, when the profile asks for it) and an intro panel: paragraphs on one side,
 * "Label:" + list pairs on the other.
 */
export function splitIntro(introHtml,{lead=false}={}){
  let bs=blocks(introHtml);let first=null;
  if(lead){const i=bs.findIndex(x=>x.tag==='p');if(i>=0){first=bs[i].html.replace(/^<p>|<\/p>$/g,'');bs=bs.filter((_,j)=>j!==i)}}
  // the card after the hero: running text, then each "Label:" + list as its own box, then a short "a · b · c" line as
  // fact pills. Only the markup changes; every word stays.
  const text=[],boxes=[];let facts='';
  for(let i=0;i<bs.length;i++){const x=bs[i];
    if(!['p','ul','ol','h3','table','blockquote','figure'].includes(x.tag))continue;
    if(x.tag==='p'&&/:\s*(?:<\/strong>)?\s*<\/p>$/.test(x.html)&&wordCount(x.html)<=10&&['ul','ol'].includes(bs[i+1]?.tag)){boxes.push([x,bs[i+1]]);i++;continue}
    if(['ul','ol'].includes(x.tag)&&boxes.length){boxes.at(-1).push(x);continue}
    const inner=x.html.replace(/^<p>|<\/p>$/g,'');
    if(x.tag==='p'&&!facts&&/ · /.test(inner)&&!/<a\b/i.test(inner)&&wordCount(x.html)<=24){facts=`<ul class="ip-facts" role="list">${inner.split(' · ').map(t=>`<li>${t.trim()}</li>`).join('')}</ul>`;continue}
    text.push(x);
  }
  const parts=[
    text.length?`<div class="ip-text">${join(text)}</div>`:'',
    boxes.length?`<div class="ip-boxes">${boxes.map(b=>`<div class="ip-box">${join(b)}</div>`).join('')}</div>`:'',
    facts,
  ].filter(Boolean);
  const panel=parts.length?`<div class="intro-panel">${parts.join('')}</div>`:'';
  return{lead:first,panel};
}
/**
 * The page's own closing line: the last paragraph of the last section when it is short (≤45 words), links into a
 * page anchor or the home page (the tool or main action), and is not the section's only content.
 * @returns {{chunk:string,closing:string|null}}
 */
export function extractClosing(chunk){
  const bs=blocks(chunk);const last=bs.at(-1);
  if(!last||last.tag!=='p'||bs.length<3||wordCount(last.html)>45)return{chunk,closing:null};
  if(!/<a\b[^>]*href="(?:[^"]*#[^"]+|\/)"/i.test(last.html))return{chunk,closing:null};
  const at=String(chunk).lastIndexOf(last.html);
  return{chunk:String(chunk).slice(0,at).trimEnd(),closing:last.html.replace(/^<p>|<\/p>$/g,'')};
}
/** Inner HTML, id and figure presence of a rendered section (helpers for the component). */
export const headingText=h2=>(String(h2).match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)||[])[1]||'';
export const headingId=h2=>(String(h2).match(/\sid="([^"]+)"/)||[])[1];
export const hasFigure=html=>/<figure\b/i.test(String(html));
const LOOSE_TABLE=/(<div class="b-table"[^>]*>)?(<table\b[\s\S]*?<\/table>)/g;
