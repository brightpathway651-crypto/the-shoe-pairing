// Record migrations (docs/schemas.md). Idempotent. For each record of a site:
//   1. a record with no schemaVersion is stamped with the current version (schemaVersion is required);
//   2. registered migrations upgrade a record one version at a time.
//   node scripts/migrate.mjs <site> [--dry-run]
import {pathToFileURL} from 'node:url';
import {SCHEMA_VERSIONS,siteRecordFiles} from './schemas.mjs';
import {readJson,writeJson} from './lib.mjs';
/** e.g. siteConfig:{1:data=>({...data,schemaVersion:2})} — registered when a schema first changes incompatibly */
export const MIGRATIONS={};

export function migrateRecord(kind,data){
  const notes=[];let out=data;
  if(out.schemaVersion===undefined){out={schemaVersion:SCHEMA_VERSIONS[kind],...out};notes.push(`stamped schemaVersion ${SCHEMA_VERSIONS[kind]}`)}
  while(out.schemaVersion<SCHEMA_VERSIONS[kind]){const step=MIGRATIONS[kind]?.[out.schemaVersion];if(!step)throw Error(`no migration from ${kind} v${out.schemaVersion}`);out=step(out);notes.push(`migrated ${kind} to v${out.schemaVersion}`)}
  return{data:out,notes};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const key=process.argv[2];const dry=process.argv.includes('--dry-run');
  if(!key||key.startsWith('--')){console.error('Usage: node scripts/migrate.mjs <site> [--dry-run]');process.exit(1)}
  let changed=0;
  for(const [kind,file] of siteRecordFiles(key)){
    const before=readJson(file);const {data,notes}=migrateRecord(kind,before);
    if(notes.length){changed++;console.log(`${dry?'WOULD UPDATE':'UPDATED'} ${file}: ${notes.join(', ')}`);if(!dry)writeJson(file,data)}
  }
  console.log(`MIGRATE ${dry?'(dry run) ':''}${key}: ${changed} record(s) ${dry?'need':'received'} changes.`);
}
