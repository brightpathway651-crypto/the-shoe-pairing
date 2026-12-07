// Put registered pictures on their pages without touching any wording: a hero picture goes into the page's
// frontmatter; any other goes in as one {{image:id}} line after the first plain paragraph of the section named by
// "after" (the exact H2 text), else of the second section.
import fs from 'node:fs';
import path from 'node:path';

export function placePictures(key,locale,list){
  const dir=path.join('src','content','pages',key,locale);if(!list.length||!fs.existsSync(dir))return[];
  const pages=new Map(fs.readdirSync(dir).filter(f=>f.endsWith('.md')).map(f=>{
    const file=path.join(dir,f);const m=fs.readFileSync(file,'utf8').match(/^path:\s*"?([^"\r\n]+)"?/m);return[m?.[1].trim(),file]}));
  const done=[];
  const plain=t=>t.replace(/\{#[^}]*\}/g,'').replace(/[*_`]/g,'').replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim().toLowerCase();
  for(const {page,id,hero,after} of list){
    const file=pages.get(page);if(!file){done.push(`NOT PLACED ${id}: no page ${page}`);continue}
    let text=fs.readFileSync(file,'utf8');const end=text.indexOf('\n---',4);let head=text.slice(0,end),body=text.slice(end);
    if(hero){head=/^heroImage:/m.test(head)?head.replace(/^heroImage:.*$/m,`heroImage: ${id}`):`${head}\nheroImage: ${id}`}
    else{
      if(body.includes(`{{image:${id}}}`))continue;
      const h2=[...body.matchAll(/^## (.*)$/gm)];
      const named=after?h2.find(m=>plain(m[1])===plain(after)):null;
      if(after&&!named){done.push(`NOT PLACED ${id}: no section "${after}" on ${page}`);continue}
      const from=(named||h2[1]||h2[0])?.index??4;
      const next=h2.find(m=>m.index>from)?.index??body.length;
      // a real picture takes the place of a drawing (art-*) in the same section
      const section=id.startsWith('art-')?body.slice(from,next):body.slice(from,next).replace(/\r?\n\r?\n\{\{image:art-[a-z0-9-]+\}\}(?=\r?\n|$)/g,'');
      const blocks=section.split(/\r?\n\r?\n+/);
      while(blocks.length&&!blocks.at(-1).trim())blocks.pop();
      const at=blocks.findIndex((b,i)=>i>0&&!/^(#|\||[-*] |\d+\. |```|<|\{\{)/.test(b.trim()));
      blocks.splice(at>0?at+1:blocks.length,0,`{{image:${id}}}`);body=body.slice(0,from)+blocks.join('\n\n')+(next<body.length?'\n\n':'\n')+body.slice(next);
    }
    fs.writeFileSync(file,head+body);done.push(`PLACED ${id} on ${page}${hero?' (hero)':''}`);
  }
  return done;
}
