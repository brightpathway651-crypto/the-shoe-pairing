// Product pictures for a site: converts the operator's picture files to WebP at the widths a page needs, registers them
// in projects/<site>/images/manifest.json (real width/height/bytes/SHA-256, alt text, slot, width variants) and, when
// the list says so, names them in the Design Profile as the hero picture or the section-picture pool. Pictures belong
// to the site (public/<site>/images/), never to the engine.
//
//   node scripts/import-pictures.mjs <site> --from <folder with pictures.json> [--dry-run]
//
// pictures.json (written by the operator; alt text is never invented here):
//   { "evidence": "E-012",                       optional: operator-input record proving the pictures may be published
//     "slots": { "phone": { "width": [200, 264] } },   optional: display sizes merged into the Design Profile
//     "pictures": [ { "file": "phone-result.png", "id": "phone-result", "slot": "phone", "kind": "screenshot",
//                     "widths": [320, 600], "alt": { "en": "…" }, "use": "hero" | "section", "role": "hub" } ] }
// The largest width is the main file; smaller widths are its variants. Status is draft until the operator approves.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {requireSiteKey,readJson,writeJson,sha256File} from './lib.mjs';
import {MAX_IMAGE_BYTES} from './image-checks.mjs';

import {placePictures} from './place-pictures.mjs';
const args=process.argv.slice(2);

const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const key=requireSiteKey(args.find((a,i)=>!a.startsWith('--')&&!args[i-1]?.startsWith('--')),'node scripts/import-pictures.mjs <site> --from <folder with pictures.json>');
const fail=m=>{console.error(`IMPORT PICTURES FAILED: ${m}`);process.exit(1)};
const from=opt('--from');const list=from&&path.join(from,'pictures.json');
if(!list||!fs.existsSync(list))fail('--from must be a folder with pictures.json');
const spec=readJson(list);const dry=args.includes('--dry-run');
// sharp ships with Astro (image service); resolve it through Astro so no extra install is needed
let sharp;try{sharp=createRequire(createRequire(path.resolve('package.json')).resolve('astro/package.json'))('sharp')}catch{fail('sharp (installed with astro) could not be loaded — run pnpm install')}
const site=readJson(path.join('sites',key,'site.config.json'));
const manFile=path.join('projects',key,'images','manifest.json');
const manifest=fs.existsSync(manFile)?readJson(manFile):{schemaVersion:1,status:'current',images:[]};
const profFile=path.join('projects',key,'design','design-profile.json');
const outDir=path.join('public',key,'images');
const report=[];const hero={};const pool=[];const onPages=[];
for(const p of spec.pictures||[]){
  const where=`picture ${p.id||p.file}`;
  if(!/^[a-z0-9][a-z0-9-]*$/.test(p.id||''))fail(`${where}: id must be lowercase letters, digits and hyphens`);
  const src=path.join(from,p.file||'');if(!p.file||!fs.existsSync(src))fail(`${where}: file ${p.file} not found in ${from}`);
  const alt=typeof p.alt==='string'?{[site.defaultLocale]:p.alt}:p.alt||{};
  if(!String(alt[site.defaultLocale]||'').trim())fail(`${where}: alt text for ${site.defaultLocale} is required (describe what the picture shows)`);
  const meta=await sharp(src).metadata();
  const widths=[...new Set((p.widths?.length?p.widths:[Math.min(meta.width,1200)]).map(Number))].filter(w=>w>0&&w<=meta.width).sort((a,b)=>a-b);
  if(!widths.length)fail(`${where}: widths must be at most the source width (${meta.width}px)`);
  const files=[];
  for(const w of widths){
    const name=`${p.id}-${w}.webp`;const target=path.join(outDir,name);
    const buf=await sharp(src).resize({width:w}).webp({quality:Number(p.quality)||82,effort:5}).toBuffer();
    if(buf.length>MAX_IMAGE_BYTES)fail(`${where}: ${w}px WebP is ${Math.round(buf.length/1000)} kB (limit ${MAX_IMAGE_BYTES/1000} kB); use a smaller width or lower quality`);
    const d=await sharp(buf).metadata();
    if(!dry){fs.mkdirSync(outDir,{recursive:true});fs.writeFileSync(target,buf)}
    files.push({width:d.width,height:d.height,path:`images/${name}`,bytes:buf.length,sha256:dry?'0'.repeat(64):sha256File(target)});
  }
  const main=files.at(-1);
  const rec={id:p.id,path:main.path,width:main.width,height:main.height,bytes:main.bytes,sha256:main.sha256,mime:'image/webp',kind:p.kind||'screenshot',status:'draft',alt,
    ...(p.caption?{caption:p.caption}:{}),...(spec.evidence||p.evidence?{evidence:p.evidence||spec.evidence}:{}),...(p.slot?{slot:p.slot}:{}),
    ...(files.length>1?{variants:files.slice(0,-1).map(({width,path:pp,bytes,sha256})=>({width,path:pp,bytes,sha256}))}:{})};
  manifest.images=(manifest.images||[]).filter(x=>x.id!==p.id);manifest.images.push(rec);
  if(p.use==='section')pool.push(p.id);
  // "page": "/slug/" puts the picture on that page: "use": "hero" as its hero, otherwise one figure in the text
  if(p.page)onPages.push({page:p.page,id:p.id,hero:p.use==='hero',after:p.after});
  else if(p.use==='hero')hero[p.role||'default']=p.id;
  report.push(`${p.id}: ${files.map(f=>`${f.width}w ${Math.round(f.bytes/1000)} kB`).join(', ')}${p.use?` (${p.use}${p.role?` ${p.role}`:''})`:''}`);
}
if(!dry){
  writeJson(manFile,manifest);
  if(fs.existsSync(profFile)&&(Object.keys(hero).length||pool.length||spec.slots)){
    const prof=readJson(profFile);prof.pictures={...(prof.pictures||{})};
    if(spec.slots)prof.pictures.slots={...(prof.pictures.slots||{}),...spec.slots};
    if(Object.keys(hero).length)prof.pictures.hero=Object.keys(hero).length===1&&hero.default?hero.default:{...(typeof prof.pictures.hero==='object'?prof.pictures.hero:{}),...hero};
    if(pool.length)prof.pictures.sections=pool;
    writeJson(profFile,prof);
  }
}
if(!dry)for(const line of placePictures(key,site.defaultLocale,onPages))console.log(line);
for(const r of report)console.log(`${dry?'WOULD IMPORT':'IMPORTED'} ${r}`);
console.log(`${report.length} picture(s) → public/${key}/images/, registered in ${manFile} as draft${spec.evidence?` (evidence ${spec.evidence})`:''}.`);
