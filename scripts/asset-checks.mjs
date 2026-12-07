// Real verification of downloadable assets (not just manifest fields).
// An asset record is trusted only when its bytes were actually read and hashed, or — for a file hosted
// where this repository cannot read it (R2, private storage) — when a registered evidence record states
// that it was downloaded and hashed (remoteVerification). Draft assets may stay unverified; approved ones may not.
import fs from 'node:fs';
import path from 'node:path';
import {readJson,sha256File,root} from './lib.mjs';
import {loadEvidence} from './evidence.mjs';

export const MIME_BY_EXT={'.apk':'application/vnd.android.package-archive','.zip':'application/zip','.pdf':'application/pdf','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.exe':'application/vnd.microsoft.portable-executable','.ipa':'application/octet-stream','.txt':'text/plain','.json':'application/json'};
const MAGIC={
  zip:b=>b.length>=4&&b[0]===0x50&&b[1]===0x4b&&(b[2]===3||b[2]===5),
  pdf:b=>b.subarray(0,4).toString('latin1')==='%PDF',
  png:b=>b.length>=8&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),
  jpeg:b=>b.length>=3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff,
  webp:b=>b.length>=12&&b.subarray(0,4).toString('latin1')==='RIFF'&&b.subarray(8,12).toString('latin1')==='WEBP',
  exe:b=>b.length>=2&&b[0]===0x4d&&b[1]===0x5a,
};
const MAGIC_FOR_EXT={'.apk':'zip','.zip':'zip','.ipa':'zip','.pdf':'pdf','.png':'png','.jpg':'jpeg','.jpeg':'jpeg','.webp':'webp','.exe':'exe'};
/** kinds that run on a user's device: they need a recorded malware-scan result before approval */
export const EXECUTABLE_KINDS=['apk','exe','ipa','installer','archive'];

export function readHead(file,n=16){const fd=fs.openSync(file,'r');try{const b=Buffer.alloc(n);const r=fs.readSync(fd,b,0,n,0);return b.subarray(0,r)}finally{fs.closeSync(fd)}}

/** Check one file against its manifest record; returns problems (empty = bytes, hash and type all verified). */
export function verifyFile(file,asset,label=asset.id){
  const problems=[];const st=fs.statSync(file);
  if(st.size!==asset.bytes)problems.push(`${label}: file is ${st.size} bytes, manifest says ${asset.bytes}`);
  const ext=path.extname(asset.path||file).toLowerCase();
  const expectedMime=MIME_BY_EXT[ext];
  if(expectedMime&&asset.mime!==expectedMime)problems.push(`${label}: mime ${asset.mime} does not match extension ${ext} (expected ${expectedMime})`);
  const magic=MAGIC_FOR_EXT[ext];
  if(magic&&!MAGIC[magic](readHead(file)))problems.push(`${label}: content is not a valid ${magic} container for ${ext} — wrong or corrupt file`);
  if(sha256File(file)!==asset.sha256)problems.push(`${label}: SHA-256 of the file does not match the manifest`);
  return problems;
}

export function checkAssets(siteKey){
  const errors=[];const notes=[];const verified=[];const unverified=[];
  const site=readJson(`sites/${siteKey}/site.config.json`);
  const manifestFile=path.resolve('projects',siteKey,'assets','manifest.json');
  if(!fs.existsSync(manifestFile))return{errors:[`${siteKey}: missing assets/manifest.json`],notes,verified,unverified};
  const manifest=readJson(manifestFile);
  const evidence=loadEvidence(path.resolve('projects',siteKey,'runs',site.currentRun));
  const ids=new Set();
  if(manifest.status!=='current')errors.push('asset manifest status must be current');
  for(const asset of manifest.assets||[]){
    const e=m=>errors.push(`${asset.id||'(no id)'}: ${m}`);
    if(!asset.id||ids.has(asset.id))errors.push(`invalid or duplicate asset id ${asset.id||'(missing)'}`);ids.add(asset.id);
    if(!/^[a-z0-9][a-z0-9-]*$/.test(asset.id||''))e('id must be lowercase letters, digits and hyphens (it is used as {{asset:id}})');
    if(!asset.kind||!asset.mime||!Number.isInteger(asset.bytes)||asset.bytes<1)e('kind, mime and positive integer bytes are required');
    if(!/^[a-f0-9]{64}$/.test(asset.sha256||''))e('sha256 must be a real 64-character lowercase digest');
    if(!asset.provider||(!site.assets?.providers?.[asset.provider]&&asset.provider!=='site'))e(`unknown provider ${asset.provider}`);
    if(!asset.path||/^(?:https?:)?\/\//i.test(asset.path)||asset.path.includes('..'))e('path must be a provider-relative immutable key');
    if(!['draft','approved','retired'].includes(asset.status))e('invalid status');
    if(!asset.source||!/^https?:\/\//.test(asset.source))e('public provenance/source URL is required');
    if(asset.evidence&&!evidence.records.has(asset.evidence))e(`cites evidence ${asset.evidence}, which is not in the run's registry`);
    // --- bytes: local file first, then the site's public/ copy, else a recorded remote verification ---
    const candidates=[asset.localFile?path.resolve(asset.localFile):null,asset.provider==='site'?path.resolve('public',asset.path||''):null].filter(Boolean);
    const file=candidates.find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());
    if(file){
      const problems=verifyFile(file,asset);
      if(problems.length)errors.push(...problems);else verified.push(asset.id);
    }else if(asset.remoteVerification){
      const rv=asset.remoteVerification;const rec=evidence.records.get(rv.evidence);
      if(!rec||!['measurement','operator-input','internal-artifact'].includes(rec.type))e('remoteVerification.evidence must cite a registered measurement/operator-input/internal-artifact record of the download-and-hash');
      if(!/^\d{4}-\d{2}-\d{2}/.test(rv.verifiedAt||'')||!String(rv.method||'').trim())e('remoteVerification needs verifiedAt (date) and method');
      if(!errors.some(x=>x.startsWith(`${asset.id}:`)))verified.push(asset.id);
    }else if(asset.status==='approved'){
      e(`approved asset has no readable file (looked in ${candidates.map(c=>path.relative(root,c)||c).join(', ')||'no localFile set'}) and no remoteVerification — its bytes were never verified`);
    }else unverified.push(asset.id);
    // --- malware-scan record for anything a user will run ---
    if(EXECUTABLE_KINDS.includes(asset.kind)&&asset.status==='approved'){
      const s=asset.scan;
      if(!s)e('approved executable asset needs a scan record {engine, reportUrl, detections, total, scannedAt, sha256}');
      else{
        if(!String(s.engine||'').trim())e('scan.engine is required');
        if(!/^https:\/\//.test(s.reportUrl||''))e('scan.reportUrl must be an https URL');
        if(!Number.isInteger(s.detections)||s.detections<0||!Number.isInteger(s.total)||s.total<1||s.detections>s.total)e('scan.detections/total must be integers (0 ≤ detections ≤ total, total ≥ 1)');
        if(!/^\d{4}-\d{2}-\d{2}/.test(s.scannedAt||''))e('scan.scannedAt must be a date');
        if(s.sha256!==asset.sha256)e('scan.sha256 differs from the asset sha256 — the scan describes a different file');
        else if(/virustotal/i.test(s.reportUrl||'')&&!String(s.reportUrl).toLowerCase().includes(asset.sha256))e('a VirusTotal reportUrl must be the report for this exact SHA-256');
        if(Number.isInteger(s.detections)&&s.detections>0)notes.push(`${asset.id}: scan reports ${s.detections}/${s.total} detections — the page must state this plainly`);
      }
    }
  }
  return{errors,notes,verified,unverified};
}

/** After a build: every approved site-hosted asset must be in dist with the manifest's hash. */
export function checkDistAssets(siteKey,dist){
  const errors=[];const manifestFile=path.resolve('projects',siteKey,'assets','manifest.json');
  if(!fs.existsSync(manifestFile))return errors;
  for(const asset of readJson(manifestFile).assets||[]){
    if(asset.provider!=='site'||asset.status!=='approved')continue;
    const f=path.join(dist,asset.path);
    if(!fs.existsSync(f))errors.push(`approved asset ${asset.id} is missing from dist (${asset.path}); place it in public/${asset.path} and rebuild`);
    else if(sha256File(f)!==asset.sha256)errors.push(`dist/${asset.path} does not match the manifest SHA-256 for ${asset.id}`);
  }
  return errors;
}
