// Git helpers. Chronology and release approval are proven from commit history
// and signed tags — never from file modification times or environment variables.
import {spawnSync} from 'node:child_process';
import path from 'node:path';

export const git=(args,opts={})=>spawnSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024,...opts});
export const isRepo=()=>git(['rev-parse','--is-inside-work-tree']).stdout.trim()==='true';
export const head=()=>{const r=git(['rev-parse','HEAD']);return r.status===0?r.stdout.trim():null};
const rel=file=>path.relative(process.cwd(),path.resolve(file)).replaceAll('\\','/');
export const isTracked=file=>git(['ls-files','--error-unmatch','--',rel(file)]).status===0;
export const dirtyPaths=files=>git(['status','--porcelain','--',...files.map(rel)]).stdout.split(/\r?\n/).filter(Boolean);
export const lastCommitTouching=file=>git(['log','-1','--format=%H','--',rel(file)]).stdout.trim()||null;
/**
 * The commit that most recently added the file (null when untracked). A file that was added, removed and
 * added again counts from the latest addition, so deleting and re-creating work after its dependency is a
 * legitimate way to redo it — while an unrelated later edit does not move the date.
 */
export const firstCommit=file=>git(['log','--diff-filter=A','--format=%H','--',rel(file)]).stdout.split(/\r?\n/).filter(Boolean)[0]||null;
/**
 * The commit that started the current unbroken stretch in which a status-bearing Markdown receipt read "complete".
 * A scaffolded template committed long ago does not count; later edits to an already-complete receipt cannot move
 * the date; but reverting it to a template and finishing it again later does start a new stretch. Returns null when
 * the latest committed version is not complete.
 */
export function completionCommit(file,statusRe=/^(?:status|STATUS):\s*complete\s*$/m){
  const commits=git(['log','--reverse','--format=%H','--',rel(file)]).stdout.split(/\r?\n/).filter(Boolean);
  let start=null;
  for(const c of commits){
    const show=git(['show',`${c}:${rel(file)}`]);
    const complete=show.status===0&&statusRe.test(show.stdout.replace(/\r\n/g,'\n'));
    if(complete){if(start===null)start=c}else start=null;
  }
  return start;
}
/** true when `a` is `b` or an ancestor of `b` */
export const isAncestor=(a,b)=>git(['merge-base','--is-ancestor',a,b]).status===0;
export const commitExists=c=>git(['cat-file','-e',`${c}^{commit}`]).status===0;
