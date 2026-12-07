// One command to look over a whole site: build, built-output rules, design gate, then every page in a real browser at
// desktop and phone size (overflow, headings, contrast, broken pictures, keyboard, tap size), with contact sheets.
//
//   node scripts/site-check.mjs <site> [--draft] [--skip-build] [--skip-browser]
//
// Sheets and the summary go to dist/.check/<site>/. Exit 1 when any step fails.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {requireSiteKey,readJson,walk} from './lib.mjs';

const args=process.argv.slice(2);const flag=n=>args.includes(n);
const key=requireSiteKey(args.find(a=>!a.startsWith('--')),'node scripts/site-check.mjs <site> [--draft] [--skip-build] [--skip-browser]');
const out=path.resolve('dist','.check',key);fs.mkdirSync(out,{recursive:true});
const steps=[
  ...(flag('--skip-build')?[]:[['build',['scripts/run-astro.mjs','build',key,...(flag('--draft')?['--draft']:[])]]]),
  ['built output',['scripts/validate-dist.mjs',key]],
  ['design gate',['scripts/design-check.mjs',key]],
  ...(flag('--skip-browser')?[]:[['browser',['scripts/capture-screenshots.mjs',key]],['speed',['scripts/perf-check.mjs',key]]]),
];
const lines=[`SITE CHECK ${key}`];let failed=0;
for(const [name,cmd] of steps){
  const r=spawnSync(process.execPath,cmd,{encoding:'utf8',maxBuffer:64*1024*1024});
  const text=`${r.stdout||''}\n${r.stderr||''}`;
  fs.writeFileSync(path.join(out,`${name.replace(/\s+/g,'-')}.log`),text);
  if(r.status!==0)failed++;
  lines.push(`${r.status===0?'PASS':'FAIL'}  ${name}`);
  // keep the lines a person acts on
  const notes=text.split(/\r?\n/).filter(l=>/OVER:|^worst:|^\s*(ERROR|WARN|OVERFLOW|SKIP)\b|^\/.*: |BLOCKED|violation|axe |contrast|broken/i.test(l)&&!/DIST PASS|DESIGN CHECK PASS|^CAPTURED/.test(l));
  for(const l of notes.slice(0,15))lines.push('      '+l.trim().slice(0,200));
  if(notes.length>15)lines.push(`      (+${notes.length-15} more in ${name.replace(/\s+/g,'-')}.log)`);
  if(name==='build'&&r.status!==0)break;
}
// contact sheets of the captured pages, so the whole site is seen at a glance
if(!flag('--skip-browser')){
  try{
    const sharp=createRequire(createRequire(path.resolve('package.json')).resolve('astro/package.json'))('sharp');
    const site=readJson(`sites/${key}/site.config.json`);
    const shots=walk(path.resolve('projects',key,'runs',site.currentRun,'design','pages')).sort();
    for(const [file,width,per] of [['desktop.png',360,12],['mobile.png',180,18]]){
      const list=shots.filter(f=>path.basename(f)===file);
      const tiles=await Promise.all(list.map(f=>sharp(f).resize({width}).png().toBuffer()));
      if(!tiles.length)continue;
      const height=(await sharp(tiles[0]).metadata()).height;
      for(let n=0;n*per<tiles.length;n++){
        const set=tiles.slice(n*per,n*per+per);const cols=file==='desktop.png'?4:6;
        const sheet=path.join(out,`${file.split('.')[0]}-${n+1}.jpg`);
        await sharp({create:{width:cols*(width+8),height:Math.ceil(set.length/cols)*(height+8),channels:3,background:'#555'}})
          .composite(set.map((input,i)=>({input,left:(i%cols)*(width+8),top:Math.floor(i/cols)*(height+8)}))).jpeg({quality:75}).toFile(sheet);
      }
      lines.push(`      ${list.length} ${file.split('.')[0]} captures → ${path.relative('.',out)}`);
    }
  }catch(e){lines.push(`      contact sheets not made: ${e.message.slice(0,120)}`)}
}
lines.push(failed?`SITE CHECK FAIL: ${failed} step(s)`:'SITE CHECK PASS');
fs.writeFileSync(path.join(out,'summary.txt'),lines.join('\n')+'\n');
console.log(lines.join('\n'));
process.exit(failed?1:0);
