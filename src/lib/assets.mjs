import fs from 'node:fs';
import path from 'node:path';

export function loadAssets(site){
  const file=path.resolve('projects',site.key,'assets','manifest.json');
  if(!fs.existsSync(file))return[];
  return JSON.parse(fs.readFileSync(file,'utf8')).assets||[];
}
/**
 * URL used in page content for `{{asset:id}}`. A site-hosted file is root-relative (so a domain change costs nothing);
 * a file on another provider (R2, private storage) is its absolute provider URL. Moving a file between providers is
 * one manifest edit (`provider` + `path`) and a rebuild — no page content changes.
 */
export function assetUrl(site,asset){
  if(asset.provider==='site')return '/'+asset.path.replace(/^\/+/,'');
  return assetHref(site,asset);
}
export function assetHref(site,asset){
  if(asset.provider==='site')return new URL(asset.path.replace(/^\/+/,''),site.origin+'/').href;
  const provider=site.assets?.providers?.[asset.provider];
  if(!provider?.baseUrl)throw new Error(`Asset provider ${asset.provider} has no baseUrl`);
  return new URL(asset.path.replace(/^\/+/,''),provider.baseUrl.replace(/\/?$/,'/')).href;
}
