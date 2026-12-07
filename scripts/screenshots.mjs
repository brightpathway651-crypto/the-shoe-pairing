// Shared verification for framework-captured screenshots (see capture-screenshots.mjs).
import fs from 'node:fs';
import path from 'node:path';
import {sha256File,readJson} from './lib.mjs';

export const VIEWPORTS={desktop:{width:1440,height:900},mobile:{width:390,height:844}};
export const CAPTURE_TOOL='scripts/capture-screenshots.mjs';
const PNG_MAGIC=Buffer.from('89504e470d0a1a0a','hex');

export function pngSize(file){
  const b=fs.readFileSync(file);
  if(b.length<24||!b.subarray(0,8).equals(PNG_MAGIC)||b.toString('ascii',12,16)!=='IHDR')return null;
  return{width:b.readUInt32BE(16),height:b.readUInt32BE(20)};
}
export const distFileFor=(siteKey,route)=>route==='/'?path.resolve('dist',siteKey,'index.html'):path.resolve('dist',siteKey,route.replace(/^\/+|\/+$/g,''),'index.html');

/** Problems with a page's screenshots; empty array means they were captured by the framework from the current build. */
export function verifyCapture(screenshotDir,siteKey,route){
  const problems=[];const manifest=path.join(screenshotDir,'capture.json');
  if(!fs.existsSync(manifest))return[`${manifest} missing — run node scripts/capture-screenshots.mjs ${siteKey} (hand-supplied PNGs are not accepted)`];
  let c;try{c=readJson(manifest)}catch{return[`${manifest} is not valid JSON`]}
  if(c.tool!==CAPTURE_TOOL)problems.push(`${manifest}: not produced by ${CAPTURE_TOOL}`);
  if(c.site!==siteKey||c.route!==route)problems.push(`${manifest}: captured ${c.site} ${c.route}, expected ${siteKey} ${route}`);
  const at=Date.parse(c.capturedAt);if(Number.isNaN(at)||at>Date.now()+5*60e3)problems.push(`${manifest}: invalid capturedAt`);
  const dist=distFileFor(siteKey,route);
  if(!fs.existsSync(dist))problems.push(`${dist} missing — build the site before verifying screenshots`);
  else if(c.build?.sha256!==sha256File(dist))problems.push(`screenshots of ${route} were taken from a different build than the current dist — rebuild and re-capture`);
  for(const [name,vp] of Object.entries(VIEWPORTS)){
    const v=c.viewports?.[name];const png=path.join(screenshotDir,`${name}.png`);
    if(!v||!fs.existsSync(png)){problems.push(`${route}: ${name}.png missing`);continue}
    if(v.sha256!==sha256File(png)){problems.push(`${route}: ${name}.png does not match capture.json`);continue}
    const size=pngSize(png);
    if(!size)problems.push(`${route}: ${name}.png is not a valid PNG`);
    else if(size.width!==vp.width||v.width!==vp.width)problems.push(`${route}: ${name}.png is ${size.width}px wide, expected ${vp.width}px`);
    if(size&&(size.height!==v.height||size.height<vp.height))problems.push(`${route}: ${name}.png is ${size.height}px tall, capture.json says ${v.height} (viewport ${vp.height})`);
    if(typeof v.horizontalOverflowPx!=='number')problems.push(`${route}: ${name} capture has no measured overflow`);
    else if(v.horizontalOverflowPx>0)problems.push(`${route}: horizontal overflow of ${v.horizontalOverflowPx}px at ${vp.width}px (${name})`);
    // The measured facts must be present and internally consistent; a hand-written manifest has to get all of them right.
    if(v.h1!==1)problems.push(`${route}: ${name} render must record exactly 1 H1 (found ${v.h1===undefined?'no measurement':v.h1})`);
    if(typeof v.clientWidth!=='number'||typeof v.scrollWidth!=='number')problems.push(`${route}: ${name} capture has no scrollWidth/clientWidth measurement`);
    else{
      if(v.clientWidth!==vp.width)problems.push(`${route}: ${name} viewport was ${v.clientWidth}px, expected ${vp.width}px (device emulation)`);
      if(Math.max(0,v.scrollWidth-v.clientWidth)!==v.horizontalOverflowPx)problems.push(`${route}: ${name} overflow figure is inconsistent with scrollWidth/clientWidth`);
    }
    if(fs.existsSync(dist)){
      const tag=fs.readFileSync(dist,'utf8').match(/<html[^>]*>/)?.[0]||'';
      const lang=(tag.match(/\blang="([^"]*)"/)||[])[1],dir=(tag.match(/\bdir="([^"]*)"/)||[])[1];
      if(v.lang!==lang||(dir&&v.dir!==dir))problems.push(`${route}: ${name} render recorded lang=${v.lang} dir=${v.dir}, built HTML has lang=${lang} dir=${dir}`);
    }
  }
  const k=c.checks;
  if(!k)problems.push(`${route}: capture has no browser checks — re-capture with the current capture script`);
  else{
    for(const x of k.a11y?.violations||[])problems.push(`${route}: accessibility — ${x}`);
    if(!k.axe||typeof k.axe.version!=='string'||!Array.isArray(k.axe.violations))problems.push(`${route}: capture has no axe-core results — re-capture (axe-core is a dev dependency)`);
    else for(const v of k.axe.violations||[])if((k.axe.blockImpacts||['serious','critical']).includes(v.impact))problems.push(`${route}: axe ${v.id} (${v.impact}) on ${v.nodes} node(s) — ${v.help}`);
    if(!(k.keyboard?.stops>=1))problems.push(`${route}: capture recorded no keyboard tab stops`);
    if(!Array.isArray(k.locales))problems.push(`${route}: capture has no language-link measurement`);
    for(const x of k.keyboard?.violations||[])problems.push(`${route}: keyboard — ${x}`);
    for(const l of k.locales||[])if(!l.ok)problems.push(`${route}: language link ${l.href} → HTTP ${l.status}, lang=${l.lang} (expected ${l.hreflang})`);
    if(k.primaryAction&&!k.primaryAction.ok)problems.push(`${route}: primary action ${k.primaryAction.href} → HTTP ${k.primaryAction.status}`);
  }
  return problems;
}
