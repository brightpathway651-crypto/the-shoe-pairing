// Evidence registry: projects/<site>/runs/<run>/evidence/evidence.jsonl
// One JSON object per line. Phase receipts cite records as [E-001]; a naked URL
// no longer satisfies a gate. The registry does not prove a source is true — it
// makes the basis inspectable, hashed and dated, so a receipt cannot pass on prose alone.
import fs from 'node:fs';
import path from 'node:path';
import {sha256,sha256File,isInside,root,stripBom} from './lib.mjs';

export const EVIDENCE_TYPES=['primary','secondary','community','measurement','operator-input','internal-artifact'];
export const CONFIDENCE=['confirmed','measured','practitioner-consensus','inference','anecdotal'];
const WEB_TYPES=['primary','secondary','community','measurement'];
const RESERVED_HOST=/(^|\.)(example\.(com|net|org)|invalid|test|example|localhost|local)$|^(127\.|0\.0\.0\.0|\[?::1\]?$)/i;
export const SUPPORT_ID=/^(site|[a-z0-9]+(?:-[a-z0-9]+)*(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?)\/\d(?:#.+)?$/;
/** true when `record` declares support for `taskId` (whole task) or for `taskId#section` */
export const supportsTask=(record,taskId,section=null)=>Array.isArray(record?.supports)&&record.supports.some(s=>s===taskId||(section!==null&&s===`${taskId}#${section}`));
const MIN_SNAPSHOT_BYTES=200;
const MAX_AGE_DAYS=365;

export const evidenceFile=runDir=>path.join(runDir,'evidence','evidence.jsonl');

export function loadEvidence(runDir,{now=Date.now()}={}){
  const file=evidenceFile(runDir);const records=new Map();const problems=[];
  if(!fs.existsSync(file))return{records,problems,file};
  const evidenceDir=path.join(runDir,'evidence');
  stripBom(fs.readFileSync(file,'utf8')).split(/\r?\n/).forEach((line,i)=>{
    if(!line.trim())return;const where=`evidence.jsonl:${i+1}`;let r;
    try{r=JSON.parse(line)}catch{problems.push(`${where}: invalid JSON`);return}
    const id=r.id;const p=msg=>problems.push(`${where} ${id||'(no id)'}: ${msg}`);
    if(!/^E-\d{3,}$/.test(id||''))return p('id must look like E-001');
    if(records.has(id))return p('duplicate id');
    if(!EVIDENCE_TYPES.includes(r.type))p(`type must be one of ${EVIDENCE_TYPES.join(', ')}`);
    if(!CONFIDENCE.includes(r.confidence))p(`confidence must be one of ${CONFIDENCE.join(', ')}`);
    if(typeof r.limitations!=='string'||r.limitations.trim().length<10)p('limitations must state what this evidence does not establish (≥10 chars)');
    // `supports`: the pipeline tasks (and optionally sections) this record is evidence for, e.g.
    // ["site/0", "home/2#Live result set"]. A receipt may only cite records that declare support for its own task,
    // so one unrelated record cannot be repeated through every phase to satisfy the gate.
    if(r.supports!==undefined){
      if(!Array.isArray(r.supports)||!r.supports.length||r.supports.some(s=>!SUPPORT_ID.test(String(s))))p('supports must be a non-empty array of task ids like "site/0" or "home/2#Section heading"');
    }
    const at=Date.parse(r.retrievedAt);
    if(!r.retrievedAt||Number.isNaN(at))p('retrievedAt must be an ISO date-time');
    else if(at>now+5*60e3)p('retrievedAt is in the future');
    else if(r.type!=='internal-artifact'&&now-at>MAX_AGE_DAYS*864e5)p(`older than ${MAX_AGE_DAYS} days — re-collect before relying on it`);
    if(WEB_TYPES.includes(r.type)){
      let url;try{url=new URL(r.source)}catch{p('source must be an absolute http(s) URL')}
      if(url&&!/^https?:$/.test(url.protocol))p('source must be http(s)');
      if(url&&RESERVED_HOST.test(url.hostname))p(`source host ${url.hostname} is a reserved/placeholder domain`);
      if(r.type==='measurement'&&!(r.context||'').trim())p('measurement evidence needs context (query, market, device, tool)');
    }
    if(r.type==='operator-input'&&!/^operator:\S/.test(r.source||''))p('operator-input source must be "operator:<who>"');
    if(r.type==='internal-artifact'){
      const rel=String(r.source||'').replace(/^repo:/,'');const abs=path.resolve(root,rel);
      if(!String(r.source||'').startsWith('repo:')||!isInside(root,abs)||!fs.existsSync(abs))p('internal-artifact source must be repo:<existing path inside the repository>');
      else if(r.sha256!==sha256File(abs))p(`sha256 no longer matches ${rel} — the referenced artifact changed; re-record this evidence`);
    }else{
      const snap=r.snapshot?path.resolve(evidenceDir,r.snapshot):null;
      if(!snap||!isInside(path.join(evidenceDir,'snapshots'),snap))p('snapshot must be a file under evidence/snapshots/');
      else if(!fs.existsSync(snap))p(`snapshot ${r.snapshot} is missing`);
      else{
        const size=fs.statSync(snap).size;
        if(size<MIN_SNAPSHOT_BYTES)p(`snapshot ${r.snapshot} is only ${size} bytes`);
        if(r.sha256!==sha256File(snap))p(`sha256 does not match snapshot ${r.snapshot}`);
      }
    }
    records.set(id,r);
  });
  return{records,problems,file};
}

export const citedIds=text=>[...new Set([...String(text).matchAll(/\[(E-\d{3,})\]/g)].map(m=>m[1]))];

/** Stable digest of the cited records (their hashes cover snapshot/artifact bytes). */
export function evidenceDigest(records,ids){
  return sha256(JSON.stringify([...ids].sort().map(id=>records.get(id)??{missing:id})));
}
