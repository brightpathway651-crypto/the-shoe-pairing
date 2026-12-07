// Tools built with the web-tool-builder kit (class names "wtb-*") all share one shape, so the framework can fit them to
// a site on import: the site's own colours, two cards on desktop, no second frame. Other tools are left as they are.
const mix=(hex,other,share)=>{const n=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const a=n(hex),b=n(other);
  return '#'+a.map((v,i)=>Math.round(v*(1-share)+b[i]*share).toString(16).padStart(2,'0')).join('')};
const isHex=v=>/^#[0-9a-f]{6}$/i.test(v||'');

export function fitToolKit(markup,color={}){
  const root=(markup.match(/<div\b[^>]*\bid="([^"]+)"[^>]*\bclass="wtb-tool"/)||[])[1];
  if(!root)return{markup,split:false,coloured:false};
  let out=markup;let split=false,coloured=false;
  // inputs (title and groups) in one pane, outputs (result, actions, share, status) in the other; the sticky peek bar
  // stays a direct child of the root, outside both panes
  const peek=out.search(/\n[ \t]*<div class="wtb-peek"/);const result=out.search(/\n[ \t]*<div class="wtb-result[" ]/);
  const title=out.search(/<h[1-6] class="wtb-title"/);const status=out.match(/<p class="wtb-status"[^>]*>[\s\S]*?<\/p>/);
  if(!out.includes('data-pane=')&&title>0&&peek>title&&result>peek&&status&&status.index>result){
    const end=status.index+status[0].length;
    out=out.slice(0,title)+'<div data-pane="in">\n  '+out.slice(title,peek)+'\n  </div>'+out.slice(peek,result)
      +'\n  <div data-pane="out">'+out.slice(result,end)+'\n  </div>'+out.slice(end);
    out=out.replace(/(<div\b[^>]*\bclass="wtb-tool")/,'$1 data-split');split=true;
  }
  const set=(name,value)=>{out=out.replace(new RegExp(`(--wtb-${name}\\s*:\\s*)(#[0-9a-fA-F]{3,8}|rgba?\\([^)]*\\))`,'g'),(m,a)=>{coloured=true;return a+value})};
  if(isHex(color.accent)){set('accent',color.accent);set('accent-hover',isHex(color.accent2)?color.accent2:mix(color.accent,'#000000',.22));set('accent-weak',mix(color.accent,'#ffffff',.92));set('brand',color.accent)}
  if(isHex(color.heading)){set('n900',color.heading);set('n700',mix(color.heading,'#ffffff',.1))}
  if(isHex(color.secondary)){set('green',color.secondary);set('ok',color.secondary);set('green-weak',mix(color.secondary,'#ffffff',.92))}
  const green=isHex(color.secondary)?`\n    #${root} .wtb-hero{color:var(--wtb-green);}\n    #${root} .wtb-result{border-top-color:var(--wtb-green);}`:'';
  const css=`\n    /* site fit (framework): results in the site's second colour; on desktop the output card needs no second frame */${green}\n    @media (min-width:1024px){#${root}[data-split] [data-pane="out"] .wtb-result{background:transparent;border:0;padding:0;margin:0;}}\n  `;
  if(!out.includes('site fit (framework)'))out=out.replace('</style>',()=>css+'</style>');
  return{markup:out,split,coloured};
}
