// Relevant illustrations without hand drawing or research each time: a site lists which idea belongs to which page and
// section, and this renders them in the site's own colours as WebP, registers them and places them.
//
//   node scripts/illustrate.mjs <site> [--list] [--dry-run]
//
// Spec: projects/<site>/design/illustrations.json
//   {"pictures":[{"motif":"link","page":"/guide/","use":"hero","alt":"..."},
//                {"motif":"phone-save","page":"/guide/","after":"Exact H2 text","alt":"..."}]}
// One picture belongs to one place: never a rotating pool. No words are drawn into the art.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {requireSiteKey,readJson} from './lib.mjs';
import {MOTIFS} from './illustration-motifs.mjs';

const args=process.argv.slice(2);
if(args.includes('--list')){console.log(Object.keys(MOTIFS).join(' '));process.exit(0)}
const key=requireSiteKey(args.find(a=>!a.startsWith('--')),'node scripts/illustrate.mjs <site> [--list] [--dry-run]');
const fail=m=>{console.error(`ILLUSTRATE FAILED: ${m}`);process.exit(1)};
const specFile=path.join('projects',key,'design','illustrations.json');if(!fs.existsSync(specFile))fail(`write ${specFile} first (motifs: node scripts/illustrate.mjs --list)`);
const spec=readJson(specFile);const profile=readJson(path.join('projects',key,'design','design-profile.json'));
const c=profile.color||{};
const colors={a:c.accent||'#2457F5',b:c.secondary||c.accent2||c.accent||'#15783B',k:c.heading||'#1F2430',t:profile.bands?.tint||'#F1F4F9',l:'#E6E8EC'};
const sharp=createRequire(createRequire(path.resolve('package.json')).resolve('astro/package.json'))('sharp');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'art-'));const pictures=[];const used=new Map();
for(const p of spec.pictures||[]){
  if(!MOTIFS[p.motif])fail(`unknown motif "${p.motif}" (see --list)`);
  if((spec.pictures||[]).findIndex(x=>x.motif===p.motif)!==spec.pictures.indexOf(p))console.log(`SAME DRAWING again: "${p.motif}" on ${p.page}; pick another idea so pages do not repeat each other`);
  if(!p.page||!p.alt||p.alt.length<20||p.alt.length>160)fail(`${p.motif} on ${p.page}: "page" and an "alt" of 20-160 characters are required`);
  const base=`art-${p.motif}-${(p.page.replace(/^\/|\/$/g,'').replace(/[^a-z0-9]+/gi,'-')||'home')}`.toLowerCase();
  const n=(used.get(base)||0)+1;used.set(base,n);const id=n>1?`${base}-${n}`:base;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="840" viewBox="0 0 560 420"><rect width="560" height="420" rx="28" fill="#fff"/><rect x="12" y="12" width="536" height="396" rx="22" fill="${colors.t}"/>${MOTIFS[p.motif](colors)}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(tmp,`${id}.png`));
  pictures.push({file:`${id}.png`,id,slot:'landscape',kind:'illustration',widths:[560,1120],alt:p.alt,page:p.page,...(p.use?{use:p.use}:{}),...(p.after?{after:p.after}:{})});
}
fs.writeFileSync(path.join(tmp,'pictures.json'),JSON.stringify({pictures},null,1));
const r=spawnSync(process.execPath,['scripts/import-pictures.mjs',key,'--from',tmp,...(args.includes('--dry-run')?['--dry-run']:[])],{encoding:'utf8'});
const text=`${r.stdout}\n${r.stderr}`;
for(const l of text.split('\n').filter(l=>/NOT PLACED|FAILED/.test(l)))console.log(l.trim());
console.log(`${(text.match(/^PLACED /gm)||[]).length} placed, ${pictures.length} illustration(s) for ${key}`);
fs.rmSync(tmp,{recursive:true,force:true});
process.exit(r.status??1);
