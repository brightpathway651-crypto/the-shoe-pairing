// Keeps the engine's web practices current. It compares the upstream guides this engine follows
// (GoogleChrome/modern-web-guidance, Apache-2.0) with the versions last reviewed, and lists what changed.
// Read-only: it fetches the public file list from the GitHub API; nothing is installed or executed, nothing is sent.
//
//   node scripts/web-guidance.mjs            report changed or removed guides (exit 1 when a review is due)
//   node scripts/web-guidance.mjs --accept   after reviewing them, record the current versions
import fs from 'node:fs';

const LOCK='docs/web-guidance.lock.json';
const lock=JSON.parse(fs.readFileSync(LOCK,'utf8'));
let tree;
try{
  const res=await fetch(`https://api.github.com/repos/${lock.repo}/git/trees/main?recursive=1`,{headers:{accept:'application/vnd.github+json','user-agent':'web-guidance-check'}});
  if(!res.ok)throw Error(`HTTP ${res.status}`);
  const data=await res.json();if(data.truncated)throw Error('file list was truncated');
  tree=new Map(data.tree.map(t=>[t.path,t.sha]));
}catch(error){console.error(`WEB GUIDANCE: could not check (${error.message})`);process.exit(3)}

const changed=[];
for(const [file,sha] of Object.entries(lock.guides)){
  const now=tree.get(`${lock.root}/${file}`);
  if(now!==sha)changed.push({file,now});
}
if(!changed.length){console.log(`WEB GUIDANCE CURRENT: ${Object.keys(lock.guides).length} guides, reviewed ${lock.reviewed}.`);process.exit(0)}
for(const c of changed)console.log(`${c.now?'CHANGED':'REMOVED OR MOVED'} ${c.file}  https://github.com/${lock.repo}/blob/main/${lock.root}/${c.file}`);
if(process.argv.includes('--accept')){
  for(const c of changed){if(c.now)lock.guides[c.file]=c.now;else delete lock.guides[c.file]}
  lock.reviewed=new Date().toISOString().slice(0,10);
  fs.writeFileSync(LOCK,JSON.stringify(lock,null,2)+'\n');
  console.log('ACCEPTED: lock file updated.');process.exit(0)
}
console.log(`WEB GUIDANCE: ${changed.length} guide(s) to review; update docs/web-guidance.md and the engine, then run with --accept.`);
process.exit(1);
