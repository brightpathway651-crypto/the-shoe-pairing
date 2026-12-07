// P8/G5: which sites a change needs to test in CI. An engine change (anything outside per-site folders) tests every
// site; a change inside one site's folders tests that site plus the fixtures site. Prints a JSON array.
//   node scripts/ci-sites.mjs <base-commit>    (no base, or an unknown base: every site)
import {siteKeys} from '../src/lib/site-config.mjs';
import {git} from './git.mjs';

const all=siteKeys();const base=process.argv[2];
const known=base&&!/^0+$/.test(base)&&git(['cat-file','-e',`${base}^{commit}`]).status===0;
if(!known){console.log(JSON.stringify(all));process.exit(0)}
const files=git(['diff','--name-only',base,'HEAD']).stdout.split(/\r?\n/).filter(Boolean);
const perSite=f=>{const m=f.match(/^(?:src\/content\/pages|src\/tools|sites|projects|public|dist)\/([^/]+)/);return m?m[1]:null};
const engine=files.some(f=>!perSite(f)&&!/^(docs\/|README\.md$|\.gitignore$)/.test(f));
const touched=new Set(files.map(perSite).filter(Boolean).filter(s=>all.includes(s)));
const sites=engine?all:[...new Set([...touched,...(all.includes('fixtures')?['fixtures']:[])])];
console.log(JSON.stringify(sites.length?sites:(all.includes('fixtures')?['fixtures']:all)));
