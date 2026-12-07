// Phase 9 measurement adapter (SYS-013). Provider-neutral: imports a CSV export as an immutable,
// hashed observation with its market, device and date window. Lab and field data are kept apart.
//   node scripts/import-measurements.mjs <site> --source gsc|crux|lab|operator --file export.csv
//        --market US --device mobile|desktop|all --from 2026-10-01 --to 2026-10-28 [--note "..."]
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeJson,sha256File,readJson} from './lib.mjs';

export const SOURCES={gsc:{kind:'field',required:['clicks','impressions']},crux:{kind:'field',required:['metric','p75']},lab:{kind:'lab',required:['metric','value','runs']},operator:{kind:'operator',required:[]}};
export function parseCsv(text){
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'&&text[i+1]==='"'){cell+='"';i++}else if(c==='"')q=false;else cell+=c;continue}
    if(c==='"')q=true;else if(c===','){row.push(cell);cell=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x!==''))rows.push(row);row=[];cell=''}else cell+=c}
  row.push(cell);if(row.some(x=>x!==''))rows.push(row);
  const alias={queries:'query',pages:'page',countries:'country',devices:'device'};
  const header=rows.shift().map(h=>{const k=h.replace(/^﻿/,'').trim().toLowerCase().replace(/^top /,'');return alias[k]||k});
  return rows.map(r=>Object.fromEntries(header.map((h,i)=>{const v=(r[i]??'').trim();const n=Number(v.replace(/%$/,''));return[h,v!==''&&Number.isFinite(n)?n:v]})));
}
export function importMeasurement({source,file,market,device,from,to,note}){
  const spec=SOURCES[source];const problems=[];
  if(!spec)problems.push(`--source must be one of ${Object.keys(SOURCES).join(', ')}`);
  if(!market)problems.push('--market is required (country/region the data describes)');
  if(!['mobile','desktop','all'].includes(device))problems.push('--device must be mobile, desktop or all');
  const f=Date.parse(from),t=Date.parse(to);if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||'')||!(f<=t))problems.push('--from/--to must be YYYY-MM-DD with from ≤ to');
  if(t>Date.now())problems.push('--to is in the future');
  if(!file||!fs.existsSync(file))problems.push('--file must point at the exported CSV');
  if(problems.length)return{problems};
  const rows=parseCsv(fs.readFileSync(file,'utf8'));
  const missing=spec.required.filter(c=>!rows.length||!(c in rows[0]));if(missing.length)return{problems:[`${source} export lacks column(s): ${missing.join(', ')}`]};
  if(source==='lab'&&rows.some(r=>Number(r.runs)<3))problems.push('lab rows need runs ≥ 3 (repeated runs, never a single Lighthouse score)');
  if(problems.length)return{problems};
  return{problems:[],record:{schemaVersion:1,source,kind:spec.kind,market,device,window:{from,to,days:Math.round((t-f)/864e5)+1},importedAt:new Date().toISOString(),input:{file:path.basename(file),sha256:sha256File(file)},note:note||null,rows}};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
  const key=args[0];const site=readJson(`sites/${key}/site.config.json`);
  const r=importMeasurement({source:opt('--source'),file:opt('--file'),market:opt('--market'),device:opt('--device'),from:opt('--from'),to:opt('--to'),note:opt('--note')});
  if(r.problems.length){console.error(r.problems.join('\n'));process.exit(1)}
  const out=path.resolve('projects',key,'runs',site.currentRun,'measurements',`${r.record.source}-${r.record.market}-${r.record.device}-${r.record.window.from}_${r.record.window.to}.json`);
  if(fs.existsSync(out)){console.error(`${path.relative('.',out)} already exists — observations are immutable`);process.exit(1)}
  writeJson(out,r.record);console.log(`IMPORTED ${r.record.rows.length} ${r.record.kind} row(s) → ${path.relative('.',out)}`);
}
