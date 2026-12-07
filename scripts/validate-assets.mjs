import {requireSiteKey} from './lib.mjs';
import {checkAssets} from './asset-checks.mjs';

const key=requireSiteKey(process.argv[2],'node scripts/validate-assets.mjs <site>');
const {errors,notes,verified,unverified}=checkAssets(key);
for(const n of notes)console.warn(`NOTE: ${n}`);
if(unverified.length)console.warn(`UNVERIFIED (draft): ${unverified.join(', ')} — no file or remote verification yet; they cannot be approved until their bytes are verified.`);
if(errors.length){console.error(errors.join('\n'));process.exit(1)}
console.log(`ASSET PASS: ${key} — ${verified.length} asset(s) verified against real bytes/hash/type (or recorded remote verification), ${unverified.length} draft asset(s) still unverified.`);
