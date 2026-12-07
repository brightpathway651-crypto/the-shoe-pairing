// What a logo can give a site: a colour suggestion measured from its pixels, favicons and a sharing picture.
// Suggestions never change the Design Profile; a person decides. Existing files and settings are not overwritten.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {writeJson} from './lib.mjs';

const sharpLib=()=>createRequire(createRequire(path.resolve('package.json')).resolve('astro/package.json'))('sharp');
const hex=([r,g,b])=>'#'+[r,g,b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase();
const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
const onWhite=c=>1.05/(lum(c)+.05);
const saturation=([r,g,b])=>{const mx=Math.max(r,g,b),mn=Math.min(r,g,b);return mx?(mx-mn)/mx:0};
const hue=([r,g,b])=>{const mx=Math.max(r,g,b),d=mx-Math.min(r,g,b);if(!d)return 0;const h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return(h*60+360)%360};
/** Darkened until white text on it (and it on white) reads at 4.5:1. */
const readable=c=>{let x=[...c];for(let i=0;i<30&&onWhite(x)<4.5;i++)x=x.map(v=>v*.95);return x};

/** The logo's colours, most used first, near-duplicates merged. */
export async function logoColors(file){
  const {data}=await sharpLib()(file,{density:300}).resize({width:400,height:400,fit:'inside'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const bins=new Map();let total=0;
  for(let i=0;i<data.length;i+=4){
    const [r,g,b,a]=[data[i],data[i+1],data[i+2],data[i+3]];if(a<250||(r>238&&g>238&&b>238))continue;
    const k=`${r>>4},${g>>4},${b>>4}`;const e=bins.get(k)||{n:0,r:0,g:0,b:0};e.n++;e.r+=r;e.g+=g;e.b+=b;bins.set(k,e);total++;
  }
  const out=[];
  for(const e of [...bins.values()].sort((a,b)=>b.n-a.n)){
    const c=[e.r/e.n,e.g/e.n,e.b/e.n];const near=out.find(o=>Math.hypot(...o.rgb.map((v,i)=>v-c[i]))<60);
    if(near)near.n+=e.n;else out.push({rgb:c,n:e.n});
  }
  return out.sort((a,b)=>b.n-a.n).slice(0,6).map(o=>({hex:hex(o.rgb),rgb:o.rgb,share:Math.round(o.n/(total||1)*100)}));
}
/** Roles from the measured colours: action, progress, ink. */
export function suggestRoles(colors){
  const vivid=colors.filter(c=>saturation(c.rgb)>.45&&c.share>=3);
  const accent=vivid[0]||colors[0];
  const second=vivid.find(c=>c!==accent&&Math.min(Math.abs(hue(c.rgb)-hue(accent.rgb)),360-Math.abs(hue(c.rgb)-hue(accent.rgb)))>50);
  const ink=colors.filter(c=>saturation(c.rgb)<.35).sort((a,b)=>lum(a.rgb)-lum(b.rgb))[0];
  const accentUse=accent?readable(accent.rgb):null;
  return{accent:accentUse&&hex(accentUse),accent2:accentUse&&hex(accentUse.map(v=>v*.78)),secondary:second?hex(readable(second.rgb)):null,heading:ink&&lum(ink.rgb)<.2?ink.hex:'#1F2430'};
}

export async function brandExtras({key,source,org,out,name}){
  const sharp=sharpLib();const done=[];
  const colors=await logoColors(source);
  if(colors.length){
    const file=path.join('projects',key,'design','brand-colors.suggested.json');
    fs.mkdirSync(path.dirname(file),{recursive:true});
    writeJson(file,{status:'suggestion',source:path.basename(source),note:'Measured from the logo. Copy the roles you accept into the Design Profile color and bands settings.',measured:colors.map(({hex:h,share})=>({hex:h,share})),roles:suggestRoles(colors)});
    done.push(`colour suggestion → ${file.replaceAll('\\','/')}`);
  }
  const clear={r:0,g:0,b:0,alpha:0};const raster=()=>sharp(source,{density:300});
  fs.mkdirSync(out,{recursive:true});
  const icons=org.icons||(org.icons={});
  if(!icons.ico&&!icons.svg){await raster().resize(64,64,{fit:'contain',background:clear}).png().toFile(path.join(out,'favicon.png'));icons.ico='/brand/favicon.png';done.push('favicon')}
  if(!icons.apple){await raster().resize(140,140,{fit:'contain',background:'#ffffff'}).flatten({background:'#ffffff'}).extend({top:20,bottom:20,left:20,right:20,background:'#ffffff'}).png().toFile(path.join(out,'apple-touch-icon.png'));icons.apple='/brand/apple-touch-icon.png';done.push('touch icon')}
  if(!org.shareImage){
    const mark=await raster().resize(760,420,{fit:'inside'}).png().toBuffer();
    await sharp({create:{width:1200,height:630,channels:4,background:'#ffffff'}}).composite([{input:mark,gravity:'centre'}]).png().toFile(path.join(out,'share.png'));
    org.shareImage={src:'/brand/share.png',width:1200,height:630,alt:`${name} logo`.length>=10?`${name} logo`:`${name} brand logo`};done.push('sharing picture');
  }
  return done;
}
