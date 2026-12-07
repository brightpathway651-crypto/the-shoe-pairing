// Pinned copy of the skills that govern this framework (tools/skills/), so CI and offline runs use the same rules.
//   node scripts/sync-skills.mjs sync    copy the installed skills (~/.claude/skills or SKILLS_HOME) into tools/skills
//   node scripts/sync-skills.mjs check   verify the pinned copy is unedited (manifest hashes) and, when the skills are
//                                        installed on this computer, that the installed version equals the pinned one
// Exit codes: 0 pass, 1 drift or edited files, 2 bad input.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const SKILLS=['_shared'];
const SKIP_DIRS=new Set(['evals','__pycache__','.git','node_modules']);
const SKIP_EXT=['.pyc','.bak','.tmp'];
export const PINNED=path.resolve('tools','skills');
const MANIFEST=path.join(PINNED,'manifest.json');
export const installedHome=()=>process.env.SKILLS_HOME||path.join(os.homedir(),'.claude','skills');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const readVersion=dir=>{try{return fs.readFileSync(path.join(dir,'_shared','VERSION'),'utf8').trim()}catch{return null}};

function walk(root,rel=''){
  const out=[];
  for(const e of fs.readdirSync(path.join(root,rel),{withFileTypes:true})){
    const r=path.posix.join(rel,e.name);
    if(e.isDirectory()){if(!SKIP_DIRS.has(e.name))out.push(...walk(root,r))}
    else if(!SKIP_EXT.some(x=>e.name.endsWith(x)))out.push(r);
  }
  return out;
}

function sync(){
  const home=installedHome();const version=readVersion(home);
  if(!version){console.error(`sync-skills: no installed skills with _shared/VERSION at ${home}`);process.exit(2)}
  const missing=SKILLS.filter(s=>!fs.existsSync(path.join(home,s)));
  if(missing.length){console.error(`sync-skills: missing in ${home}: ${missing.join(', ')}`);process.exit(2)}
  fs.rmSync(PINNED,{recursive:true,force:true});
  const files={};
  for(const s of SKILLS)for(const rel of walk(path.join(home,s))){
    const buf=fs.readFileSync(path.join(home,s,rel));const target=path.join(PINNED,s,rel);
    fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,buf);files[`${s}/${rel}`]=sha(buf);
  }
  fs.writeFileSync(MANIFEST,JSON.stringify({schemaVersion:1,version,skills:SKILLS,files},null,1)+'\n');
  console.log(`SKILLS SYNCED: version ${version}, ${Object.keys(files).length} files -> tools/skills`);
}

export function checkSkills(){
  const problems=[];const notes=[];
  if(!fs.existsSync(MANIFEST))return {problems:['tools/skills/manifest.json is missing — run node scripts/sync-skills.mjs sync'],notes,version:null};
  const m=JSON.parse(fs.readFileSync(MANIFEST,'utf8'));
  for(const [rel,h] of Object.entries(m.files)){
    const p=path.join(PINNED,rel);
    if(!fs.existsSync(p))problems.push(`pinned skill file missing: ${rel}`);
    else if(sha(fs.readFileSync(p))!==h)problems.push(`pinned skill file edited by hand: ${rel} (change the installed skill, then sync)`);
  }
  const known=new Set(Object.keys(m.files));
  for(const s of m.skills)if(fs.existsSync(path.join(PINNED,s)))for(const rel of walk(path.join(PINNED,s)))if(!known.has(`${s}/${rel}`))problems.push(`unlisted file in the pinned copy: ${s}/${rel}`);
  const installed=readVersion(installedHome());
  if(installed===null)notes.push(`installed skills not found on this computer; using pinned ${m.version}`);
  else if(installed!==m.version)problems.push(`installed skills are ${installed} but the pinned copy is ${m.version} — run node scripts/sync-skills.mjs sync and commit tools/skills`);
  return {problems,notes,version:m.version};
}

if(import.meta.url===`file://${process.argv[1].replaceAll('\\','/').replace(/^(?=[A-Za-z]:)/,'/')}`||process.argv[1]?.endsWith('sync-skills.mjs')){
  const cmd=process.argv[2];
  if(cmd==='sync')sync();
  else if(cmd==='check'){
    const {problems,notes,version}=checkSkills();
    for(const n of notes)console.log(`- ${n}`);
    if(problems.length){for(const p of problems)console.error(`- ${p}`);console.error(`SKILLS DRIFT: ${problems.length} problem(s)`);process.exit(1)}
    console.log(`SKILLS PASS: pinned copy ${version} is unedited${notes.length?'':' and matches the installed skills'}.`);
  }else{console.error('usage: node scripts/sync-skills.mjs sync|check');process.exit(2)}
}
