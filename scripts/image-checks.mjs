// Real verification of registered images (projects/<site>/images/manifest.json): the bytes were read, the container
// and pixel size were parsed, and alt text/provenance are present. Draft images may stay unverified; approved may not.
import fs from 'node:fs';
import path from 'node:path';
import {readJson,sha256File} from './lib.mjs';
import {loadEvidence} from './evidence.mjs';

export const MAX_IMAGE_BYTES=300_000;
const KIND=['screenshot','photo','illustration','diagram','logo'];

/** width/height from the file header (WebP VP8/VP8L/VP8X, PNG, JPEG); null when not parseable. */
export function imageSize(file){
  const b=fs.readFileSync(file);
  if(b.length>=30&&b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP'){
    const t=b.toString('latin1',12,16);
    if(t==='VP8X')return{type:'webp',width:1+b.readUIntLE(24,3),height:1+b.readUIntLE(27,3)};
    if(t==='VP8L'){const n=b.readUInt32LE(21);return{type:'webp',width:1+(n&0x3fff),height:1+((n>>14)&0x3fff)}}
    if(t==='VP8 ')return{type:'webp',width:b.readUInt16LE(26)&0x3fff,height:b.readUInt16LE(28)&0x3fff};
  }
  if(b.length>=24&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return{type:'png',width:b.readUInt32BE(16),height:b.readUInt32BE(20)};
  if(b[0]===0xff&&b[1]===0xd8){let i=2;while(i+9<b.length){if(b[i]!==0xff){i++;continue}const m=b[i+1];if(m>=0xc0&&m<=0xcf&&![0xc4,0xc8,0xcc].includes(m))return{type:'jpeg',height:b.readUInt16BE(i+5),width:b.readUInt16BE(i+7)};i+=2+b.readUInt16BE(i+2)}}
  return null;
}
const MIME={webp:'image/webp',png:'image/png',jpeg:'image/jpeg'};

export function checkImages(siteKey){
  const errors=[];const notes=[];
  const site=readJson(`sites/${siteKey}/site.config.json`);
  const file=path.resolve('projects',siteKey,'images','manifest.json');
  if(!fs.existsSync(file))return{errors,notes,count:0};
  const manifest=readJson(file);
  const evidence=loadEvidence(path.resolve('projects',siteKey,'runs',site.currentRun));
  const locales=(site.i18n?.locales||[]).map(l=>l.code);const ids=new Set();const alts=new Map();
  if(manifest.status!=='current')errors.push('image manifest status must be current');
  for(const img of manifest.images||[]){
    const e=m=>errors.push(`image ${img.id||'(no id)'}: ${m}`);
    if(!/^[a-z0-9][a-z0-9-]*$/.test(img.id||''))e('id must be lowercase letters, digits and hyphens (it is used as {{image:id}})');
    if(ids.has(img.id))e('duplicate id');ids.add(img.id);
    if(!KIND.includes(img.kind))e(`kind must be one of ${KIND.join(', ')}`);
    if(!['draft','approved','retired'].includes(img.status))e('invalid status');
    if(!img.path||/^(?:https?:)?\/\//i.test(img.path)||img.path.includes('..'))e('path must be a site-relative file under public/<site>/');
    if(!Number.isInteger(img.width)||!Number.isInteger(img.height)||img.width<1||img.height<1)e('width and height must be positive integers');
    if(!/^[a-f0-9]{64}$/.test(img.sha256||''))e('sha256 must be a real 64-character lowercase digest');
    if(img.evidence?!evidence.records.has(img.evidence):img.status==='approved')e('evidence must cite the registered operator-input/internal-artifact record that proves who made the image and that the operator may publish it');
    // alt text: the default locale always; every other locale when one is given (content on that locale needs it)
    const alt=typeof img.alt==='string'?{[site.defaultLocale]:img.alt}:img.alt||{};
    if(!String(alt[site.defaultLocale]||'').trim())e(`alt text is required for the default locale (${site.defaultLocale})`);
    for(const [loc,text] of Object.entries(alt)){
      if(!locales.includes(loc))e(`alt has unknown locale ${loc}`);
      const t=String(text).trim();
      if(t.length<20||t.length>160)e(`alt (${loc}) must describe the image in 20–160 characters (is ${t.length})`);
      if(/^(image|picture|photo|screenshot) of\b/i.test(t))e(`alt (${loc}) starts with "image of"-style filler; describe what the image shows`);
      const key=`${loc}:${t.toLowerCase()}`;if(alts.has(key))e(`alt (${loc}) duplicates image ${alts.get(key)}; each image needs its own description`);else alts.set(key,img.id);
    }
    if(typeof img.alt==='object'&&img.caption&&typeof img.caption==='object')for(const loc of Object.keys(img.caption))if(!locales.includes(loc))e(`caption has unknown locale ${loc}`);
    // bytes
    const abs=path.resolve('public',siteKey,String(img.path||'').replace(/^\/+/,''));
    if(!fs.existsSync(abs)){if(img.status==='approved')e(`file public/${siteKey}${img.path} is missing`);continue}
    const size=fs.statSync(abs).size;const dims=imageSize(abs);
    if(!dims)e('file is not a readable WebP/PNG/JPEG container');
    else{
      if(dims.width!==img.width||dims.height!==img.height)e(`file is ${dims.width}×${dims.height}, manifest says ${img.width}×${img.height}`);
      if(img.mime!==MIME[dims.type])e(`mime ${img.mime} does not match the file (${MIME[dims.type]})`);
      if(dims.type!=='webp')e('content images (photos, screenshots, illustrations) ship as WebP; convert with scripts/import-pictures.mjs');
    }
    if(size!==img.bytes)e(`file is ${size} bytes, manifest says ${img.bytes}`);
    if(size>MAX_IMAGE_BYTES)e(`file is ${Math.round(size/1000)} kB; keep an image under ${MAX_IMAGE_BYTES/1000} kB (compress or resize)`);
    if(sha256File(abs)!==img.sha256)e('SHA-256 of the file does not match the manifest');
    // width variants (picture system): smaller WebP copies of the same picture, same aspect ratio, verified bytes
    for(const v of img.variants||[]){
      const vabs=path.resolve('public',siteKey,String(v.path||'').replace(/^\/+/,''));
      if(!fs.existsSync(vabs)){e(`variant ${v.width}w file public/${siteKey}/${String(v.path).replace(/^\/+/,'')} is missing`);continue}
      const vd=imageSize(vabs);
      if(!vd||vd.type!=='webp')e(`variant ${v.width}w is not a readable WebP`);
      else{if(vd.width!==v.width)e(`variant says ${v.width}w, file is ${vd.width} px wide`);if(Math.abs(vd.height/vd.width-img.height/img.width)>0.02)e(`variant ${v.width}w has a different aspect ratio`)}
      if(fs.statSync(vabs).size!==v.bytes||sha256File(vabs)!==v.sha256)e(`variant ${v.width}w bytes or SHA-256 do not match the manifest`);
      if(v.width>=img.width)e(`variant ${v.width}w must be smaller than the main file (${img.width}px)`);
    }
  }
  return{errors,notes,count:(manifest.images||[]).length};
}
