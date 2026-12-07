// T4: tell IndexNow (Bing, Yandex and others) about pages that became indexable or changed, right after a deploy.
//   node scripts/indexnow.mjs <site> [--since YYYY-MM-DD] [--dry-run]
// Reads the built sitemap (dist/<site>/sitemap.xml) and submits every URL whose lastmod is on or after --since
// (default: the build date recorded in dist/.build/<site>.json). The key is site.seo.indexNowKey; its key file
// public/<site>/<key>.txt must contain the key (create it with --init). Google does not use IndexNow.
// Exit: 0 submitted or nothing to submit, 1 rejected, 2 bad input, 3 network blocked.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {requireSiteKey,readJson,writeJson} from './lib.mjs';

const args=process.argv.slice(2);const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const key=requireSiteKey(args.find((a,i)=>!a.startsWith('--')&&!args[i-1]?.startsWith('--')),'node scripts/indexnow.mjs <site> [--since YYYY-MM-DD] [--dry-run] [--init]');
const cfgFile=path.join('sites',key,'site.config.json');const site=readJson(cfgFile);
if(args.includes('--init')){
  if(site.seo?.indexNowKey){console.log(`IndexNow key already set: ${site.seo.indexNowKey}`);process.exit(0)}
  const k=crypto.randomBytes(16).toString('hex');
  fs.mkdirSync(path.join('public',key),{recursive:true});fs.writeFileSync(path.join('public',key,`${k}.txt`),k);
  site.seo={...(site.seo||{}),indexNowKey:k};writeJson(cfgFile,site);
  console.log(`IndexNow key created: public/${key}/${k}.txt and site.seo.indexNowKey (commit both).`);process.exit(0);
}
const k=site.seo?.indexNowKey;if(!k){console.error('site.seo.indexNowKey is not set — run with --init');process.exit(2)}
if(!site.production){console.log('not a production site: nothing to submit');process.exit(0)}
const sitemap=path.join('dist',key,'sitemap.xml');if(!fs.existsSync(sitemap)){console.error(`build ${key} first`);process.exit(2)}
let since=opt('--since');if(!since){try{since=readJson(path.join('dist','.build',`${key}.json`)).buildDate}catch{}}
if(!/^\d{4}-\d{2}-\d{2}$/.test(since||'')){console.error('--since YYYY-MM-DD is required when the build date is unknown');process.exit(2)}
const xml=fs.readFileSync(sitemap,'utf8');
const urls=[...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)].filter(m=>m[2]&&m[2]>=since).map(m=>m[1].replaceAll('&amp;','&'));
if(!urls.length){console.log(`INDEXNOW: no URL changed on or after ${since}`);process.exit(0)}
const host=new URL(site.origin).hostname;
const body={host,key:k,keyLocation:new URL(`/${k}.txt`,site.origin).href,urlList:urls.slice(0,10000)};
if(args.includes('--dry-run')){console.log(JSON.stringify(body,null,1));process.exit(0)}
try{
  const r=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify(body)});
  if(r.status===200||r.status===202){console.log(`INDEXNOW: submitted ${urls.length} URL(s) (HTTP ${r.status})`);process.exit(0)}
  console.error(`INDEXNOW REJECTED: HTTP ${r.status} ${await r.text()}`);process.exit(1);
}catch(e){console.error(`INDEXNOW BLOCKED: ${e.message}`);process.exit(3)}
