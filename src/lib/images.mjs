// Registered images: projects/<site>/images/manifest.json
// { "schemaVersion":1, "status":"current", "images":[{ "id":"install-unknown-apps-toggle", "path":"/images/x.webp",
//   "width":540,"height":1170,"bytes":35000,"sha256":"…","mime":"image/webp","kind":"screenshot",
//   "alt":{"en":"…"}, "caption":{"en":"…"}, "evidence":"E-020", "status":"approved" }] }
// Content places an image with `{{image:id}}` alone on its own line. The engine renders a <figure> with the real
// width/height (no layout shift), lazy loading and the alt/caption for the page's locale. A typed <img>/Markdown
// image is rejected, so dimensions, alt text and provenance live in exactly one place.
import fs from 'node:fs';
import path from 'node:path';

export const IMAGE_TOKEN=/\{\{\s*image:([a-z0-9][a-z0-9-]*)\s*\}\}/g;
export const imageTokens=text=>[...String(text??'').matchAll(IMAGE_TOKEN)].map(m=>m[1]);
/** @typedef {{id:string,status:string,path:string,width:number,height:number,bytes?:number,sha256?:string,mime?:string,kind?:string,alt:Record<string,string>,caption?:Record<string,string>,evidence?:string,href?:string}} ImageRecord */
/** @returns {ImageRecord[]} */
export function loadImages(site){
  const file=path.resolve('projects',site.key,'images','manifest.json');
  if(!fs.existsSync(file))return[];
  return JSON.parse(fs.readFileSync(file,'utf8').replace(/^﻿/,'')).images||[];
}
export const imageText=(map,locale,defaultLocale)=>typeof map==='string'?map:(map?.[locale]||map?.[defaultLocale]||'');
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
// srcset for a content figure with width variants (sizes: the figure column, never wider than the file)
const variantSet=img=>{const v=[...(img.variants||[])].sort((a,b)=>a.width-b.width);return v.length?` srcset="${[...v,{width:img.width,path:img.path}].map(x=>`${srcOf(x)} ${x.width}w`).join(', ')}" sizes="(max-width: 40rem) 90vw, ${Math.min(img.width,img.height>img.width?304:640)}px"`:''};
const srcOf=img=>'/'+String(img.path).replace(/^\/+/,'');
/** An image record may carry an optional `href` (manifest `href`, an absolute http(s) URL): the rendered
    image links to it, so a reader clicking the image lands on that URL. Anything else is rejected. */
const linkWrap=(img,inner,where)=>{
  const href=img.href?String(img.href):'';
  if(!href)return inner;
  if(!/^https?:\/\//.test(href))throw Error(`image ${img.id} in ${where} has a non-http(s) link href`);
  return `<a href="${esc(href)}">${inner}</a>`;
};

/** `<p>{{image:id}}</p>` (rendered Markdown) → <figure>. A token anywhere else is an error. */
export function applyImages(html,site,locale,where='content'){
  if(typeof html!=='string'||!site)return html;
  if(!/\{\{\s*image:/.test(html))return html;
  const images=loadImages(site);
  const render=id=>{
    const img=images.find(x=>x.id===id);
    if(!img)throw Error(`Unknown image token {{image:${id}}} in ${where}; register it in projects/${site.key}/images/manifest.json`);
    if(img.status==='retired')throw Error(`{{image:${id}}} in ${where} points at a retired image`);
    const alt=imageText(img.alt,locale,site.defaultLocale);
    if(!alt)throw Error(`{{image:${id}}} in ${where} has no alt text for locale ${locale}`);
    const cap=imageText(img.caption,locale,site.defaultLocale);
    const imgTag=`<img src="${srcOf(img)}"${variantSet(img)} width="${img.width}" height="${img.height}" alt="${esc(alt)}" loading="lazy" decoding="async"/>`;
    return `<figure class="shot" data-image="${img.id}" data-orientation="${img.height>img.width?'portrait':'landscape'}">${linkWrap(img,imgTag,where)}${cap?`<figcaption>${esc(cap)}</figcaption>`:''}</figure>`;
  };
  let out=html.replace(/<p>\s*\{\{\s*image:([a-z0-9][a-z0-9-]*)\s*\}\}\s*<\/p>/g,(m,id)=>render(id));
  if(/\{\{\s*image:/.test(out))throw Error(`{{image:id}} must stand alone on its own line in ${where}`);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Picture slots (band system): a registered image renders at a fixed display size named by its slot (Design Profile
// pictures.slots, defaults in bands.mjs), as WebP with its width variants (manifest `variants`), real width/height,
// lazy below the first screen and fetchpriority=high only for the hero. Alt text always comes from the manifest.
// ---------------------------------------------------------------------------------------------------------------
/** Slot of an image: its manifest `slot`, else its orientation. */
export const slotOf=img=>img.slot||(img.height>img.width*1.1?'portrait':img.width>img.height*1.1?'landscape':'square');
/**
 * @param {ImageRecord & {slot?:string,variants?:{width:number,path:string}[]}} img
 * @param {{locale:string,defaultLocale:string,slots:Record<string,{width:number[]}>,eager?:boolean}} o
 */
export function pictureTag(img,o){
  const slot=slotOf(img);const w=(o.slots[slot]||o.slots.portrait||{width:[240,320]}).width;
  const alt=imageText(img.alt,o.locale,o.defaultLocale);
  if(!alt)throw Error(`image ${img.id} has no alt text for locale ${o.locale}`);
  const vars=[...(img.variants||[])].sort((a,b)=>a.width-b.width);
  const all=vars.some(v=>v.width===img.width)?vars:[...vars,{width:img.width,path:img.path}];
  const srcset=all.length>1?` srcset="${all.map(v=>`${srcOf(v)} ${v.width}w`).join(', ')}" sizes="(max-width: 40rem) ${w[0]}px, ${w[1]}px"`:'';
  return linkWrap(img,`<img class="pic" data-slot="${esc(slot)}" data-image="${esc(img.id)}" src="${srcOf(img)}"${srcset} width="${img.width}" height="${img.height}" alt="${esc(alt)}" ${o.eager?'fetchpriority="high"':'loading="lazy"'} decoding="async"/>`,'picture');
}
/** Active images by id (retired ones are never placed). */
export const activeImage=(site,id)=>loadImages(site).find(x=>x.id===id&&x.status!=='retired')||null;
