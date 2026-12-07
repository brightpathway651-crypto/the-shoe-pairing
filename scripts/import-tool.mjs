// Turn a self-contained HTML tool (web-tool-builder output) into a module tool of a site, and optionally attach it
// to a page.
//   node scripts/import-tool.mjs <site> <tool-name> --from <file.html> [--page /slug/]
// Takes the part between "SHIPPABLE FRAGMENT STARTS HERE" and "... ENDS HERE" (else the <body>, else the whole file).
// Scripts move to tool.js (loaded only on the tool page), the rest (markup and its <style>) to tool.html, and
// tool.json records a JavaScript budget. Refuses what would not survive the move: external scripts, document.write,
// document.currentScript and inline on*= handlers (the framework blocks them).
import fs from 'node:fs';
import path from 'node:path';
import {requireSiteKey,readJson,frontmatter} from './lib.mjs';
import {fitToolKit} from './tool-kit.mjs';
import {loadSite} from '../src/lib/site-config.mjs';
import {toolDir} from '../src/lib/tools.mjs';

const args=process.argv.slice(2);const opt=n=>{const i=args.indexOf(n);return i>=0?args[i+1]:undefined};
const pos=args.filter((a,i)=>!a.startsWith('--')&&!args[i-1]?.startsWith('--'));
const key=requireSiteKey(pos[0],'node scripts/import-tool.mjs <site> <tool-name> --from <file.html> [--page /slug/]');
const name=pos[1];const from=opt('--from');const route=opt('--page');
const fail=m=>{console.error(`TOOL IMPORT FAILED: ${m}`);process.exit(1)};
if(!/^[a-z0-9-]+$/.test(name||''))fail('tool name must be lowercase letters, digits and dashes');
if(!from||!fs.existsSync(from))fail('--from <file.html> is required');

let src=fs.readFileSync(from,'utf8').replace(/^﻿/,'');
const marked=src.match(/SHIPPABLE FRAGMENT STARTS HERE[^>]*-->([\s\S]*?)<!--[^>]*SHIPPABLE FRAGMENT ENDS HERE/);
if(marked)src=marked[1];else{const body=src.match(/<body[^>]*>([\s\S]*)<\/body>/i);if(body)src=body[1]}
if(/<script\b[^>]*\bsrc=/i.test(src))fail('the tool loads an external script; inline its code or add it as a lazy file by hand');
const scripts=[];
const markup=src.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(all,attrs,code)=>{
  if(/type\s*=\s*["']application\/(ld\+)?json["']/i.test(attrs))return all;
  scripts.push(code.trim());return'';
}).replace(/<!--[\s\S]*?-->/g,'').trim()+'\n';
if(!scripts.length)fail('no inline script found — is this a tool?');
const js=scripts.join('\n;\n')+'\n';
// text must follow the reader's font size: px font sizes in the tool's CSS and inline styles become rem
const sized=markup.replace(/(font-size\s*:\s*)(\d+(?:\.\d+)?)px/g,(m,a,v)=>`${a}${+v/16}rem`);
// a tool whose root draws its own card (border or shadow) must not be framed a second time by the hero
const rootId=(sized.match(/<(?:div|section|form)\b[^>]*\bid="([^"]+)"[^>]*\brole="group"/)||sized.match(/<(?:div|section|form)\b[^>]*\bid="([^"]+)"/)||[])[1];
const ownSurface=!!rootId&&new RegExp(`#${rootId}\\s*\\{[^}]*(?:box-shadow|(?<![-\\w])border)\\s*:`).test(sized);
if(/document\.write\s*\(|document\.currentScript/.test(js))fail('document.write / document.currentScript do not work in a module; change the tool code');
if(/<[a-z][^>]*\son[a-z]+\s*=/i.test(markup))fail('inline on*= handlers are blocked by the framework; use addEventListener');

const site=loadSite(key);const dir=toolDir(key,name);
// fit kit tools to the site: its Design Profile colours and two cards on desktop
const profileFile=`projects/${key}/design/design-profile.json`;
const fit=fitToolKit(sized,fs.existsSync(profileFile)?readJson(profileFile).color:{});fs.mkdirSync(dir,{recursive:true});
const budget=Math.ceil(Buffer.byteLength(js)*1.1/1000)*1000;
// the tool's title comes straight after the page's H1, so its first heading is an H2 (only that one changes)
const titled=fit.markup.replace(/<h([3-6])(\b[^>]*)>([\s\S]*?)<\/h\1>/i,(m,level,attrs,text)=>/<h2\b/i.test(fit.markup.slice(0,fit.markup.indexOf(m)))?m:`<h2${attrs}>${text}</h2>`);
fs.writeFileSync(path.join(dir,'tool.html'),titled);
fs.writeFileSync(path.join(dir,'tool.js'),js);
fs.writeFileSync(path.join(dir,'tool.json'),JSON.stringify({schemaVersion:1,markup:'tool.html',entry:'tool.js',lazy:[],budget:{initial:budget},...(ownSurface?{surface:'own'}:{}),
  strings:Object.fromEntries(site.i18n.locales.map(l=>[l.code,{}]))},null,2)+'\n');
console.log(`TOOL IMPORTED: src/tools/${key}/${name} (JavaScript ${Buffer.byteLength(js)} bytes, budget ${budget}; markup ${Buffer.byteLength(markup)} bytes)`);

if(route){
  const tree=readJson(`projects/${key}/site-tree.json`);const row=tree.pages.find(p=>p.path===route&&p.locale===site.defaultLocale);
  if(!row||!fs.existsSync(row.contentFile))fail(`no page ${route} in site-tree.json`);
  const text=fs.readFileSync(row.contentFile,'utf8');
  if(frontmatter(row.contentFile).data.centerpiece)fail(`${route} already has a centerpiece; edit it by hand`);
  fs.writeFileSync(row.contentFile,text.replace(/^---\r?\n/,m=>`${m}pageType: tool\ncenterpiece: ${JSON.stringify({type:'tool',tool:name})}\n`));
  console.log(`ATTACHED to ${route} (pageType tool, centerpiece ${name}).`);
}
