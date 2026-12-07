// Structured checks for phase receipts. Pure functions — used by pipeline.mjs and tests.
import fs from 'node:fs';
import {receiptSections,stripBom,badBulletFields,blockingTokens} from './lib.mjs';
import {citedIds,supportsTask} from './evidence.mjs';

const GATE_OK=/^(PASS|CLEAR|GROUNDED|N\/A)\b/;
// A4: Phase 8 gates whose result comes from a skills check, and the gates whose numbers must come from that log.
const GATE_LOGS={'Gate 2':'overlap','Gate 3':'voice_lint','Gate 4':'linkgraph','Gate 7':'volatile_facts'};
const NUMBER_GATES=new Set(['Gate 2','Gate 3']);
const NOT_APPLICABLE=/^N\/A\b[\s\S]{30,}/;

/**
 * @param {object} o
 * @param {string} o.text      receipt Markdown
 * @param {string} o.template  matching workflow/templates/phase-N-exit.md
 * @param {number} o.phase
 * @param {string|null} o.route expected `page:` value for page receipts
 * @param {string|null} o.taskId pipeline task id (e.g. "home/2"); when set, cited evidence must declare `supports` for it
 * @param {Map} o.records      evidence records by id
 * @returns {{problems:string[], cited:string[]}}
 */
export function checkReceipt({text,template,phase,route=null,records=new Map(),taskId=null,locale=null,defaultLocale=null,now=Date.now(),requireSkLogs=true}){
  const problems=[];const cited=new Set();const body=stripBom(text);const sectionIds=new Map();
  const status=body.match(/^status:\s*(\S+)/m)?.[1];
  if(status!=='complete')problems.push(`status is "${status||'missing'}", not complete`);
  for(const token of blockingTokens())if(body.includes(token))problems.push(`contains blocking token ${token}`);
  const date=body.match(/^date:\s*(\S+)/m)?.[1];
  if(!date||Number.isNaN(Date.parse(date))||Date.parse(date)>now+864e5)problems.push('frontmatter date must be a real YYYY-MM-DD, not in the future');
  if(route!==null){const declared=body.match(/^page:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g,'');if(declared!==route)problems.push(`frontmatter page must be "${route}" (found "${declared}")`)}
  const sections=receiptSections(body);
  for(const match of template.matchAll(/^## (.+)$/gm)){
    const name=match[1].trim();const content=sections.get(name);
    if(!content){problems.push(`missing content under "## ${name}"`);continue}
    if(name.startsWith('Gate ')){
      const first=content.split('\n').find(l=>l.trim())?.trim()||'';
      if(!GATE_OK.test(first))problems.push(`"## ${name}" must open with PASS/CLEAR/GROUNDED/N/A followed by its shown work`);
      if(/^\s*FAIL\b/m.test(content))problems.push(`"## ${name}" contains a FAIL line`);
    }
    if(name==='Verdict')continue;
    const ids=citedIds(content);
    if(!ids.length&&!NOT_APPLICABLE.test(content))problems.push(`"## ${name}" cites no evidence ID like [E-001] (a naked URL is not evidence; write "N/A — <reason>" only when genuinely not applicable)`);
    for(const id of ids){
      if(!records.has(id)){problems.push(`"## ${name}" cites unknown evidence ${id}`);cited.add(id);continue}
      cited.add(id);
      // Claim linkage: the record must declare it supports this task (or this exact section).
      if(taskId&&!supportsTask(records.get(id),taskId,name))problems.push(`"## ${name}" cites ${id}, which does not declare support for ${taskId} (add "${taskId}" or "${taskId}#${name}" to its supports)`);
    }
    if(taskId&&name!=='Verdict')sectionIds.set(name,new Set(ids));
  }
  // Locale-specific research: a translated page's Phase 2 must cite at least one record collected for ITS locale/market
  // (record.locale), not only the default-language SERP.
  if(phase===2&&locale&&defaultLocale&&locale!==defaultLocale&&![...cited].some(id=>records.get(id)?.locale===locale))problems.push(`Phase 2 for locale "${locale}" must cite at least one evidence record collected for that locale (record field "locale": "${locale}") — the ${defaultLocale} SERP is not evidence for another market`);
  // One record cannot be the sole basis of a whole receipt: several sections citing exactly one ID is a repeated-citation shortcut.
  if(taskId&&sectionIds.size>=3){const distinct=new Set([...sectionIds.values()].flatMap(s=>[...s]));if(distinct.size===1)problems.push(`every section cites only ${[...distinct][0]} — a single evidence record cannot support a whole phase; register evidence for each claim`)}
  // A4: a measured gate is passed by a logged script result, not a typed number. Each of these Phase 8 gates must cite
  // an internal-artifact evidence record of its sk-check log (repo:…/test-logs/sk/<check>.json, hashed), and every
  // number written in Gates 2 and 3 must appear in a cited log — a number nobody can re-run is rejected.
  if(phase===8&&requireSkLogs){
    for(const [gate,check] of Object.entries(GATE_LOGS)){
      const name=[...sections.keys()].find(k=>k.startsWith(gate));if(!name)continue;
      const content=sections.get(name);if(/^\s*N\/A\b/.test(content))continue;
      const logs=citedIds(content).map(id=>records.get(id)).filter(r=>r&&r.type==='internal-artifact'&&new RegExp(`^repo:.*test-logs/sk/${check}\\.json$`).test(String(r.source||'')));
      if(!logs.length){problems.push(`"## ${name}" must cite the ${check} log: register projects/…/test-logs/sk/${check}.json as an internal-artifact evidence record (node scripts/sk-check.mjs <site>) and cite it`);continue}
      if(!NUMBER_GATES.has(gate))continue;
      const logText=logs.map(r=>{try{return fs.readFileSync(String(r.source).slice(5),'utf8')}catch{return ''}}).join('\n');
      const stripped=content.replace(/\[E-\d+\]/g,'').replace(/\b\d{4}-\d{2}-\d{2}\b/g,'').replace(/\b(?:six|6)-word\b/gi,'').replace(/^##.*$/gm,'');
      const typed=[...new Set([...stripped.matchAll(/(?<![\w.])\d+(?:\.\d+)?(?=%|\b)/g)].map(m=>m[0]))];
      const unlogged=typed.filter(n=>!new RegExp(`(?<![\\d.])${n.replace('.','\\.')}(?![\\d.])`).test(logText));
      if(unlogged.length)problems.push(`"## ${name}" states ${unlogged.join(', ')}, not found in the cited ${check} log — quote the logged result instead of a typed number`);
    }
  }
  if(phase===8){
    const verdicts=[...body.matchAll(/^\s*-?\s*Publishable:\s*(.*)$/gim)].map(m=>m[1].trim());
    if(verdicts.length!==1||!/^yes\b/i.test(verdicts[0]))problems.push(`needs exactly one "Publishable: yes" line (found ${verdicts.length?verdicts.join(' / '):'none'})`);
  }
  return{problems,cited:[...cited]};
}

/** Native Designer receipts (anatomy.md, design-exit.md). */
export function checkDesignReceipt(text,{requireVerdict=false}={}){
  const problems=[];const body=stripBom(text);
  if(!/^STATUS:\s*complete\s*$/im.test(body))problems.push('STATUS must be complete');
  for(const token of blockingTokens())if(body.includes(token))problems.push(`contains blocking token ${token}`);
  for(const bad of badBulletFields(body))problems.push(`unfinished field "${bad}"`);
  if(requireVerdict&&!/^\s*-\s*Visual review verdict:\s*designed\b/im.test(body))problems.push('"Visual review verdict: designed" is required');
  return problems;
}
