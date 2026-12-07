// Voice tracks = the niche packs of the pinned skills (tools/skills/_shared/niche-packs/<pack>/).
// The four original framework names stay valid as aliases so existing sites keep working.
import fs from 'node:fs';
import path from 'node:path';

export const TRACK_ALIASES={download:'software-download',tool:'tools-utilities',local:'local-services',editorial:'info-content'};
const PACKS_DIR=path.resolve('tools','skills','_shared','niche-packs');

export function nichePacks(){
  try{return fs.readdirSync(PACKS_DIR,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name).sort()}
  catch{return Object.values(TRACK_ALIASES)}
}
export const voiceTracks=()=>[...Object.keys(TRACK_ALIASES),...nichePacks()];
/** The niche pack a site's voice.track names (alias or pack name); null when unknown. */
export function nichePack(track){
  const pack=TRACK_ALIASES[track]||track;
  return nichePacks().includes(pack)?pack:null;
}
/** The original short track name used by the framework's own lint rules (download|tool|local|editorial). */
export function legacyTrack(track){
  const pack=nichePack(track);
  const hit=Object.entries(TRACK_ALIASES).find(([,p])=>p===pack);
  return hit?hit[0]:'editorial';
}
