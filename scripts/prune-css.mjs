// After a build: each page gets only the framework CSS its own markup can match. The engine's stylesheet carries every
// composition it knows; a page uses a few. Deliberately narrow: a rule is dropped only when its selector needs a
// server-rendered composition marker (.b-* class, data-composition/variant/... value) that the page does not have and
// that none of the page's scripts mentions. A site's own stylesheets (tool CSS) keep every rule and are only minified.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

// lightningcss ships with astro; minify only, no targets, so no rule is rewritten for older browsers
const {transform}=createRequire(createRequire(import.meta.url).resolve('astro/package.json'))('lightningcss');
export const minifyCss=css=>transform({filename:'site.css',code:Buffer.from(css),minify:true,errorRecovery:true}).code.toString();

// composition classes plus the engine's other server-rendered parts; a page without one needs none of its rules
const CLASS=/\.(b-[A-Za-z0-9_-]+|tool-intro|tool-note|icon-chips|has-sub|group-name|cluster|hero-pic|hero-panel|intro-panel|eyebrow|cta-alt|proof|stats|facts|badge|chips|notfound[a-z-]*)(?![A-Za-z0-9_-])/g;
const ATTR=/\[(data-(?:composition|variant|style|band|layout|wide|fit|tone))=["']?([A-Za-z0-9_-]+)["']?\]/g;
const GROUP=/^@(media|supports|container|layer)\b/i;

/** Split a stylesheet into top-level parts: {head, body} for blocks, {text} for statements. Strings may hold braces. */
function parts(css){
  const out=[];let start=0,depth=0,open=-1,quote='';
  for(let i=0;i<css.length;i++){
    const c=css[i];
    if(c==='\\'){i++;continue}
    if(quote){if(c===quote)quote='';continue}
    if(c==='"'||c==="'")quote=c;
    else if(c==='/'&&css[i+1]==='*'){const end=css.indexOf('*/',i+2);i=end<0?css.length:end+1}
    else if(c==='{'){if(depth++===0)open=i}
    else if(c==='}'){if(--depth===0){out.push({head:css.slice(start,open).trim(),body:css.slice(open+1,i)});start=i+1}}
    else if(c===';'&&depth===0){out.push({text:css.slice(start,i+1).trim()});start=i+1}
  }
  if(css.slice(start).trim())out.push({text:css.slice(start).trim()});
  return out;
}
/** A selector list split at its top-level commas. */
function selectors(head){
  const out=[];let depth=0,last=0;
  for(let i=0;i<head.length;i++){const c=head[i];if(c==='('||c==='[')depth++;else if(c===')'||c===']')depth--;else if(c===','&&!depth){out.push(head.slice(last,i));last=i+1}}
  out.push(head.slice(last));return out;
}
// markers inside :not()/:is()/:has() do not have to exist, so bracketed arguments are ignored
const outer=s=>{let t=s,prev;do{prev=t;t=t.replace(/\([^()]*\)/g,'')}while(t!==prev);return t};

export function pruneRules(css,has){
  return parts(css).map(p=>{
    if(p.text!==undefined)return p.text;
    if(GROUP.test(p.head)){const inner=pruneRules(p.body,has);return inner?`${p.head}{${inner}}`:''}
    if(p.head.startsWith('@'))return `${p.head}{${p.body}}`;
    const keep=selectors(p.head).filter(s=>{const o=outer(s);
      return [...o.matchAll(CLASS)].every(m=>has.cls(m[1]))&&[...o.matchAll(ATTR)].every(m=>has.attr(m[1],m[2]))});
    return keep.length?`${keep.join(',')}{${p.body}}`:'';
  }).join('');
}

const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);

// Astro's scoping attribute is 23 characters and repeats on most selectors; a short one means the same.
function shortenScopes(dist){
  const files=walk(dist).filter(f=>/\.(html|css)$/.test(f));
  const found=[...new Set(files.flatMap(f=>fs.readFileSync(f,'utf8').match(/data-astro-cid-[a-z0-9]+/g)||[]))].sort();
  const short=new Map(found.map((name,i)=>[name,`data-z${i.toString(36)}`]));
  for(const f of files){const text=fs.readFileSync(f,'utf8');const next=text.replace(/data-astro-cid-[a-z0-9]+/g,m=>short.get(m));if(next!==text)fs.writeFileSync(f,next)}
}

export function pruneCss(dist){
  if(!fs.existsSync(dist))return{pages:0,saved:0};
  const local=url=>{const f=path.join(dist,url.split(/[?#]/)[0]);return url.startsWith('/')&&!url.startsWith('//')&&fs.existsSync(f)?fs.readFileSync(f,'utf8'):''};
  const sheets=new Map();const used=new Set();const originals=new Set();let pages=0,saved=0;
  for(const file of walk(dist).filter(f=>f.endsWith('.css')&&!path.relative(dist,f).startsWith('_astro'))){
    const css=fs.readFileSync(file,'utf8');const small=minifyCss(css);
    if(small.length<css.length){fs.writeFileSync(file,small);saved+=css.length-small.length}
  }
  for(const file of walk(dist).filter(f=>f.endsWith('.html'))){
    let html=fs.readFileSync(file,'utf8');
    const markup=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
    const classes=new Set([...markup.matchAll(/\sclass="([^"]*)"/g)].flatMap(m=>m[1].split(/\s+/)));
    const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map(m=>m[2]+local((m[1].match(/\bsrc="([^"]+)"/)||[])[1]||'')).join('\n');
    const has={cls:c=>classes.has(c)||scripts.includes(c),attr:(n,v)=>markup.includes(`${n}="${v}"`)||scripts.includes(v)};
    let changed=false;
    // inline stylesheets (a tool's own <style>) ship minified too
    // only in the body: the head's styles are the engine's own and already short
    const body=Math.max(0,html.indexOf('<body'));
    const slim=html.slice(0,body)+html.slice(body).replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g,(m,a,css,b)=>{const small=minifyCss(css);return small.length<css.length?a+small+b:m});
    if(slim!==html){saved+=html.length-slim.length;html=slim;changed=true}
    html=html.replace(/(<link\b[^>]*\bhref=")(\/_astro\/[^"]+\.css)("[^>]*>)/g,(tag,before,href,after)=>{
      if(!sheets.has(href))sheets.set(href,local(href));
      const css=sheets.get(href);const next=css&&minifyCss(pruneRules(css,has));
      if(!next||next.length>=css.length){used.add(href);return tag}
      const url=href.replace(/\.css$/,`.${createHash('sha256').update(next).digest('hex').slice(0,8)}.css`);
      fs.writeFileSync(path.join(dist,url),next);used.add(url);originals.add(href);saved+=css.length-next.length;changed=true;
      return before+url+after;
    });
    if(changed){fs.writeFileSync(file,html);pages++}
  }
  for(const href of originals)if(!used.has(href))fs.rmSync(path.join(dist,href),{force:true});
  shortenScopes(dist);
  return{pages,saved};
}
