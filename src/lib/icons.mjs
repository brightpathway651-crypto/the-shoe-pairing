// A6: the one icon set (Feather, MIT, installed package feather-icons). Inline SVG, stroke = currentColor, no request.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
let cache=null;
export function iconNames(){
  if(!cache){let f=null;try{f=path.join(path.dirname(createRequire(path.resolve('package.json')).resolve('feather-icons/package.json')),'dist','icons.json')}catch{}cache=f&&fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{}}
  return cache;
}
// Device shapes drawn for the framework (generic outlines, never a company logo): a phone with rounded corners and a
// top speaker (reads as iPhone/iPad), a phone with a button bar (reads as Android), a laptop.
export const DEVICE_ICONS={
  'device-ios':'<rect x="5.5" y="2" width="13" height="20" rx="4"/><path d="M10 5.5h4" stroke-width="3"/><path d="M10 18.5h4"/>',
  'device-android':'<rect x="5.5" y="2" width="13" height="20" rx="1.5"/><path d="M5.5 16.5h13"/><path d="M9 19.3h.01M12 19.3h.01M15 19.3h.01" stroke-width="2.6"/>',
  'device-laptop':'<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
};
export const hasIcon=name=>Object.prototype.hasOwnProperty.call(iconNames(),name)||Object.prototype.hasOwnProperty.call(DEVICE_ICONS,name);
/** Inline SVG for a Feather icon name (decorative: aria-hidden). Unknown names throw (validate-source catches them first). */
export function iconSvg(name,size=22){
  const body=DEVICE_ICONS[name]||iconNames()[name];
  if(!body)throw new Error(`unknown icon "${name}" — use a Feather icon name (https://feathericons.com)`);
  return `<svg class="icon" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}
