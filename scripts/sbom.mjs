// Minimal CycloneDX 1.5 SBOM from pnpm-lock.yaml (SYS-012). Lists every locked npm package with
// its purl and the lockfile's integrity hash. Uses the `yaml` parser that ships with Astro.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';

export function buildSbom({lockfile='pnpm-lock.yaml',name,version}){
  const astroDir=fs.realpathSync(path.dirname(createRequire(path.resolve('package.json')).resolve('astro/package.json')));
  const YAML=createRequire(path.join(astroDir,'package.json'))('yaml');
  const lock=YAML.parse(fs.readFileSync(lockfile,'utf8'));
  const components=Object.entries(lock.packages||{}).map(([id,meta])=>{
    const at=id.lastIndexOf('@');const pkg=id.slice(0,at);const ver=id.slice(at+1).split('(')[0];
    const purl=`pkg:npm/${pkg.startsWith('@')?'%40'+pkg.slice(1):pkg}@${ver}`;
    const integrity=meta?.resolution?.integrity;const m=integrity?.match(/^sha512-(.+)$/);
    return{type:'library',name:pkg,version:ver,purl,'bom-ref':purl,...(m?{hashes:[{alg:'SHA-512',content:Buffer.from(m[1],'base64').toString('hex')}]}:{})};
  }).sort((a,b)=>a.purl.localeCompare(b.purl));
  return{bomFormat:'CycloneDX',specVersion:'1.5',serialNumber:`urn:uuid:${randomUUID()}`,version:1,
    metadata:{timestamp:new Date().toISOString(),component:{type:'application',name,version},tools:{components:[{type:'application',name:'clean-astro-framework scripts/sbom.mjs'}]}},
    components};
}
