// T1: tool modules — any interactive tool (calculator, converter, downloader, quiz) as its own small package.
//   src/tools/<site>/<name>/tool.json   {schemaVersion:1, markup:"tool.html", entry:"tool.js", lazy:["big-lib.js"],
//                                         budget:{initial:<bytes>}, strings:{<locale>:{key:text}},
//                                         anchor:"<id content links to, e.g. #<id>>" (optional)}
//   tool.html  the tool's markup (no <script>): rendered in the page, works as a form without JavaScript where possible
//   tool.js    an ES module loaded only on the tool page; heavy files listed in `lazy` load on demand with
//              import(new URL('./big-lib.js', import.meta.url)) — the build rewrites those names to hashed files.
// The build packs each tool into public/<site>/tools/<name>/ with content-hashed names (cached for a year) and a
// manifest the page reads. A single-file tool (src/tools/<site>/<name>.html, inline) keeps working as before.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const toolDir=(siteKey,name)=>path.resolve('src','tools',siteKey,name);
export const isModuleTool=(siteKey,name)=>fs.existsSync(path.join(toolDir(siteKey,name),'tool.json'));
export function toolSpec(siteKey,name){
  const f=path.join(toolDir(siteKey,name),'tool.json');
  return JSON.parse(fs.readFileSync(f,'utf8').replace(/^﻿/,''));
}
/** Problems with a module tool's files (used by validate-source). */
export function checkTool(siteKey,name,locales){
  const problems=[];let spec;
  try{spec=toolSpec(siteKey,name)}catch(e){return[`src/tools/${siteKey}/${name}/tool.json: ${e.message}`]}
  const dir=toolDir(siteKey,name);const at=f=>`src/tools/${siteKey}/${name}/${f}`;
  if(spec.schemaVersion!==1)problems.push(`${at('tool.json')}: schemaVersion must be 1`);
  for(const k of ['markup','entry'])if(typeof spec[k]!=='string'||!fs.existsSync(path.join(dir,spec[k])))problems.push(`${at('tool.json')}: ${k} file ${spec[k]} is missing`);
  for(const l of spec.lazy||[])if(!fs.existsSync(path.join(dir,l)))problems.push(`${at('tool.json')}: lazy file ${l} is missing`);
  if(!Number.isInteger(spec.budget?.initial)||spec.budget.initial<=0)problems.push(`${at('tool.json')}: budget.initial (bytes of JavaScript loaded with the page) is required`);
  if(spec.markup&&fs.existsSync(path.join(dir,spec.markup))&&/<script\b/i.test(fs.readFileSync(path.join(dir,spec.markup),'utf8')))problems.push(`${at(spec.markup)}: markup must not contain <script>; code goes in ${spec.entry}`);
  if(spec.anchor!==undefined&&!/^[a-z][a-z0-9-]*$/.test(spec.anchor))problems.push(`${at('tool.json')}: anchor must be a plain id (lowercase letters, digits, hyphens)`);
  for(const l of locales)if(!spec.strings?.[l])problems.push(`${at('tool.json')}: strings for locale "${l}" are missing (the tool's labels must exist in every page language)`);
  return problems;
}
const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex').slice(0,10);
const hashed=(file,buf)=>file.replace(/\.js$/,'')+'.'+hash(buf)+'.js';
/** Pack one module tool into public/<site>/tools/<name>/ (hashed names + manifest.json). */
export function packTool(siteKey,name){
  const spec=toolSpec(siteKey,name);const dir=toolDir(siteKey,name);
  const out=path.resolve('public',siteKey,'tools',name);fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
  const lazy={};
  for(const l of spec.lazy||[]){const buf=fs.readFileSync(path.join(dir,l));const h=hashed(l,buf);fs.writeFileSync(path.join(out,h),buf);lazy[l]=h}
  let entry=fs.readFileSync(path.join(dir,spec.entry),'utf8');
  for(const [l,h] of Object.entries(lazy))entry=entry.replaceAll(`'./${l}'`,`'./${h}'`).replaceAll(`"./${l}"`,`"./${h}"`);
  const entryName=hashed(spec.entry,Buffer.from(entry));fs.writeFileSync(path.join(out,entryName),entry);
  const manifest={schemaVersion:1,tool:name,entry:`/tools/${name}/${entryName}`,lazy:Object.fromEntries(Object.entries(lazy).map(([k,v])=>[k,`/tools/${name}/${v}`])),initialBytes:Buffer.byteLength(entry),budget:spec.budget.initial};
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,1));
  return manifest;
}
export function packedTool(siteKey,name){
  const f=path.resolve('public',siteKey,'tools',name,'manifest.json');
  return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null;
}
export function moduleTools(siteKey){
  const root=path.resolve('src','tools',siteKey);
  return fs.existsSync(root)?fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()&&isModuleTool(siteKey,e.name)).map(e=>e.name):[];
}
