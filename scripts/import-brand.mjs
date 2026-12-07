// Brand files for a site: the approved logo lockups, favicon and app icons, copied (never redrawn) into
// public/<site>/brand/ and recorded in sites/<site>/site.config.json organization{}:
//   logoWide   the horizontal logo shown in the header (alt = the site name)
//   logoOnDark the light version for dark or brand-coloured bands (footer)
//   logoMark   the mark alone (small uses)
//   logo       the square app icon, used as the Organization logo in structured data
//   icons      favicon.ico / favicon.svg / apple-touch-icon / web app manifest (+ theme colour)
//
//   node scripts/import-brand.mjs <site> --from <brand folder> [--theme #hex] [--dry-run]
//   node scripts/import-brand.mjs <site> --logo a.svg [--logo-on-dark b.svg] [--mark m.svg] [--favicon-ico f.ico]
//        [--favicon-svg f.svg] [--apple a.png] [--icon-192 i.png] [--icon-512 i.png] [--theme #hex]
// With --from the files are found by their usual names anywhere below the folder (logo.svg, logo-white.svg, mark.svg,
// favicon.ico, favicon.svg, apple-touch-icon.png, icon-192.png, icon-512.png); a flag always wins.
import fs from 'node:fs';
import path from 'node:path';
import {requireSiteKey,readJson,writeJson,walk} from './lib.mjs';
import {imageSize} from './image-checks.mjs';
import {brandExtras} from './brand-kit.mjs';

const args=process.argv.slice(2);
const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const key=requireSiteKey(args.find((a,i)=>!a.startsWith('--')&&!args[i-1]?.startsWith('--')),'node scripts/import-brand.mjs <site> --from <brand folder> | --logo <file> …');
const fail=m=>{console.error(`IMPORT BRAND FAILED: ${m}`);process.exit(1)};
const cfgFile=path.join('sites',key,'site.config.json');if(!fs.existsSync(cfgFile))fail(`no site ${key}`);
const from=opt('--from');if(from&&!fs.existsSync(from))fail(`--from ${from} does not exist`);
const files=from?walk(from):[];
// usual names, first match by shortest path (a package folder can hold copies in sub-folders)
const find=(...names)=>files.filter(f=>names.includes(path.basename(f).toLowerCase())).sort((a,b)=>a.length-b.length)[0];
const pick={
  logo:opt('--logo')||find('logo.svg','logo.png','logo-horizontal.svg'),
  logoOnDark:opt('--logo-on-dark')||find('logo-white.svg','logo-on-dark.svg','logo-dark.svg','logo-white.png'),
  mark:opt('--mark')||find('mark.svg','mark.png','logo-mark.svg'),
  ico:opt('--favicon-ico')||find('favicon.ico'),svg:opt('--favicon-svg')||find('favicon.svg'),
  apple:opt('--apple')||find('apple-touch-icon.png'),i192:opt('--icon-192')||find('icon-192.png','android-chrome-192x192.png'),i512:opt('--icon-512')||find('icon-512.png','android-chrome-512x512.png'),
};
if(!pick.logo)fail('no logo file (logo.svg or --logo)');
for(const [k,f] of Object.entries(pick))if(f&&!fs.existsSync(f))fail(`${k}: ${f} does not exist`);
const theme=opt('--theme');if(theme&&!/^#[0-9a-fA-F]{3,8}$/.test(theme))fail('--theme must be a hex colour');
/** width/height of an SVG (width/height attributes, else viewBox) or a raster file */
function dims(file){
  if(/\.svg$/i.test(file)){const t=fs.readFileSync(file,'utf8');const tag=(t.match(/<svg\b[^>]*>/i)||[''])[0];
    const num=n=>{const m=tag.match(new RegExp(`\\s${n}="([\\d.]+)(?:px)?"`));return m?Number(m[1]):null};
    const vb=(tag.match(/viewBox="([^"]+)"/)||[])[1]?.split(/[\s,]+/).map(Number);
    const w=num('width')??vb?.[2],h=num('height')??vb?.[3];if(!w||!h)fail(`${file}: no width/height or viewBox`);
    if(/<script\b|\son\w+=|javascript:/i.test(t))fail(`${file}: an SVG with scripts or event handlers is refused`);
    return{width:Math.round(w),height:Math.round(h)}}
  const d=imageSize(file);if(!d)fail(`${file}: not a readable PNG/JPEG/WebP`);return{width:d.width,height:d.height};
}
const out=path.join('public',key,'brand');const dry=args.includes('--dry-run');
const copy=(file,name)=>{if(!file)return null;const target=path.join(out,name+path.extname(file).toLowerCase());if(!dry){fs.mkdirSync(out,{recursive:true});fs.copyFileSync(file,target)}return '/brand/'+path.basename(target)};
const sized=(file,name)=>file?{src:copy(file,name),...dims(file)}:undefined;
const cfg=readJson(cfgFile);const org=cfg.organization||(cfg.organization={});
org.logoWide=sized(pick.logo,'logo');
if(pick.logoOnDark)org.logoOnDark=sized(pick.logoOnDark,'logo-on-dark');
if(pick.mark)org.logoMark=sized(pick.mark,'mark');
const icons={};
if(pick.ico)icons.ico=copy(pick.ico,'favicon');if(pick.svg)icons.svg=copy(pick.svg,'favicon');if(pick.apple)icons.apple=copy(pick.apple,'apple-touch-icon');
const i192=copy(pick.i192,'icon-192'),i512=copy(pick.i512,'icon-512');
if(i512)org.logo=i512;
if(i192||i512){
  const manifest={name:cfg.name,short_name:cfg.name,start_url:'/',display:'standalone',...(theme?{theme_color:theme,background_color:'#ffffff'}:{}),icons:[i192&&{src:i192,sizes:'192x192',type:'image/png'},i512&&{src:i512,sizes:'512x512',type:'image/png'}].filter(Boolean)};
  if(!dry)writeJson(path.join(out,'site.webmanifest'),manifest);icons.manifest='/brand/site.webmanifest';
}
if(theme)icons.themeColor=theme;
if(Object.keys(icons).length)org.icons=icons;
for(const k of ['logoWide','logoOnDark','logoMark'])if(org[k]===undefined)delete org[k];
// from the mark (or logo): colour suggestion, and favicons and a sharing picture when the brand folder has none
let extras=[];
if(!dry){try{extras=await brandExtras({key,source:pick.mark||pick.logo,org,out,name:cfg.name})}catch(e){console.warn(`brand extras skipped: ${e.message.slice(0,140)}`)}}
if(!dry)writeJson(cfgFile,cfg);
console.log(`${dry?'WOULD IMPORT':'IMPORTED'} brand for ${key} → public/${key}/brand/: ${Object.entries(pick).filter(([,f])=>f).map(([k])=>k).join(', ')}`);
if(extras.length)console.log(`ALSO MADE: ${extras.join(', ')}`);
console.log(JSON.stringify({logoWide:org.logoWide,logoOnDark:org.logoOnDark,logoMark:org.logoMark,logo:org.logo,icons:org.icons}));
