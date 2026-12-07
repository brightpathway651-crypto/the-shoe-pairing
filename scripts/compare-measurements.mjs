// Compares two imported observations only when they are comparable (SYS-013): same source and kind,
// same market and device, equal window length, non-overlapping windows. Reports deltas; makes no
// causal claim — attribution belongs in the Phase 9 log with its confounders.
//   node scripts/compare-measurements.mjs <before.json> <after.json> [--key query|page|metric]
import {pathToFileURL} from 'node:url';
import {readJson} from './lib.mjs';

export function compare(a,b,keyField){
  const problems=[];
  for(const f of ['source','kind','market','device'])if(a[f]!==b[f])problems.push(`${f} differs (${a[f]} vs ${b[f]})`);
  if(a.window.days!==b.window.days)problems.push(`window lengths differ (${a.window.days} vs ${b.window.days} days)`);
  if(!(a.window.to<b.window.from||b.window.to<a.window.from))problems.push('windows overlap');
  if(problems.length)return{comparable:false,problems};
  const key=keyField||['query','page','url','metric'].find(k=>a.rows[0]&&k in a.rows[0]);
  const metrics=Object.keys(a.rows[0]||{}).filter(k=>k!==key&&typeof a.rows[0][k]==='number');
  const index=rows=>new Map(rows.map(r=>[r[key],r]));const A=index(a.rows),B=index(b.rows);
  const rows=[...new Set([...A.keys(),...B.keys()])].map(k=>({[key]:k,...Object.fromEntries(metrics.map(m=>[m,{before:A.get(k)?.[m]??null,after:B.get(k)?.[m]??null,delta:A.has(k)&&B.has(k)?+(B.get(k)[m]-A.get(k)[m]).toFixed(4):null}]))}));
  return{comparable:true,key,metrics,rows,note:'Deltas are observations, not proof of cause; record confounders (updates, seasonality, deployments) in the Phase 9 log.'};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);const i=args.indexOf('--key');
  const r=compare(readJson(args[0]),readJson(args[1]),i>=0?args[i+1]:undefined);
  if(!r.comparable){console.error('NOT COMPARABLE: '+r.problems.join('; '));process.exit(1)}
  console.log(JSON.stringify(r,null,2));
}
