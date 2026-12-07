// A6: give a site its brand font from the installed open-source (OFL) Fontsource packages.
//   node scripts/brand-font.mjs <site> <font> [--headings-only] [--apply]
// Copies the Latin woff2 file(s) and the font's licence into public/<site>/fonts/ (self-hosted: no Google Fonts
// request, nothing third-party at runtime). With --apply it writes the font into the site's Design Profile
// (font.family / font.files, or font.headingFamily with --headings-only); otherwise it prints what to set.
// Fonts available: see CATALOG (add one by installing its @fontsource package and adding a line here).
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {requireSiteKey,readJson,writeJson} from './lib.mjs';

const CATALOG={
  inter:{pkg:'@fontsource-variable/inter',family:'Inter Variable',files:[{src:'inter-latin-wght-normal.woff2',weight:'100 900'}]},
  outfit:{pkg:'@fontsource-variable/outfit',family:'Outfit Variable',files:[{src:'outfit-latin-wght-normal.woff2',weight:'100 900'}]},
  'plus-jakarta-sans':{pkg:'@fontsource-variable/plus-jakarta-sans',family:'Plus Jakarta Sans Variable',files:[{src:'plus-jakarta-sans-latin-wght-normal.woff2',weight:'200 800'}]},
  poppins:{pkg:'@fontsource/poppins',family:'Poppins',files:[400,600,700].map(w=>({src:`poppins-latin-${w}-normal.woff2`,weight:String(w)}))},
};
const args=process.argv.slice(2);
const key=requireSiteKey(args.find(a=>!a.startsWith('--')),'node scripts/brand-font.mjs <site> <font> [--headings-only] [--apply]');
const name=args.filter(a=>!a.startsWith('--'))[1];
const font=CATALOG[name];
if(!font){console.error(`unknown font "${name||''}". Available: ${Object.keys(CATALOG).join(', ')}`);process.exit(2)}
let pkgDir;try{pkgDir=path.dirname(createRequire(path.resolve('package.json')).resolve(`${font.pkg}/package.json`))}catch{console.error(`${font.pkg} is not installed — run pnpm install`);process.exit(2)}
const out=path.resolve('public',key,'fonts');fs.mkdirSync(out,{recursive:true});
const files=font.files.map(f=>{const src=path.join(pkgDir,'files',f.src);if(!fs.existsSync(src)){console.error(`missing ${src}`);process.exit(1)}fs.copyFileSync(src,path.join(out,f.src));return{file:`/fonts/${f.src}`,weight:f.weight}});
const lic=['LICENSE','LICENSE.txt','OFL.txt'].map(n=>path.join(pkgDir,n)).find(f=>fs.existsSync(f));
if(lic)fs.copyFileSync(lic,path.join(out,`LICENSE-${name}.txt`));
const stack=`"${font.family}", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const headingsOnly=args.includes('--headings-only');
const profileFile=path.join('projects',key,'design','design-profile.json');
if(args.includes('--apply')){
  const p=readJson(profileFile);p.font={...(p.font||{}),loadedByFramework:true,files};
  if(headingsOnly)p.font.headingFamily=stack;else{p.font.family=stack;delete p.font.headingFamily}
  delete p.font.file;writeJson(profileFile,p);
  console.log(`BRAND FONT ${name} → public/${key}/fonts/ and ${profileFile} (${headingsOnly?'headings':'all text'}).`);
}else console.log(`Copied ${files.length} file(s) to public/${key}/fonts/. Set in ${profileFile}:\n${JSON.stringify({font:{family:headingsOnly?'(keep)':stack,...(headingsOnly?{headingFamily:stack}:{}),loadedByFramework:true,files}},null,2)}`);
