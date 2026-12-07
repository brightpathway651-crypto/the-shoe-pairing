// Menus follow the topical map: each page's role and parent (imported from the skills project's map.json). Pillars are
// the top level and their spokes sit under them. A site with no pillar pages keeps the flat menu (navOrder under 90).
const order=(a,b)=>a.data.navOrder-b.data.navOrder||a.data.path.localeCompare(b.data.path);

/** A Menu button is needed once the header holds four links; each language in the switcher is one of them. */
export const needsMenu=(items,languages)=>items+(languages>1?languages:0)>=4;

/** pages: content entries of one locale. Returns {mapped, home, pillars:[{page,children}], loose} */
export function siteTree(pages){
  const live=pages.filter(p=>p.data.role!=='utility').sort(order);
  const home=live.find(p=>p.data.path==='/')||null;
  const pillars=live.filter(p=>p.data.role==='pillar').map(page=>({page,children:[]}));
  const at=new Map(pillars.map(x=>[x.page.data.path,x]));
  const loose=[];
  for(const p of live){
    if(p===home||p.data.role==='pillar')continue;
    // a spoke of a spoke still belongs to the pillar above it
    let parent=p.data.parent,guard=0;
    while(parent&&!at.has(parent)&&guard++<5)parent=live.find(x=>x.data.path===parent)?.data.parent;
    if(at.has(parent))at.get(parent).children.push(p);else loose.push(p);
  }
  return{mapped:pillars.length>0,home,pillars,loose};
}

/** Header items: {page,children} or {group:'tools'|'more',children}. Long pillar lists are grouped, never dropped. */
export function menuItems(pages,max=7){
  const t=siteTree(pages);
  if(!t.mapped)return pages.filter(p=>p.data.navOrder<90).sort(order).map(page=>({page,children:[]}));
  let items=[...(t.home?[{page:t.home,children:[]}]:[]),...t.pillars];
  if(items.length<=max)return items;
  const tools=t.pillars.filter(x=>!x.children.length&&x.page.data.pageType==='tool');
  if(tools.length>1){
    const first=items.indexOf(tools[0]);
    items=items.filter(x=>!tools.includes(x));
    items.splice(first,0,{group:'tools',children:tools.map(x=>x.page)});
  }
  if(items.length>max){
    // pillars with their own spokes keep a place; the rest move under "More"
    const keep=items.filter(x=>x.group||x.children.length||x.page===t.home);
    const rest=items.filter(x=>!keep.includes(x));
    const room=Math.max(0,max-1-keep.length);
    items=[...keep,...rest.slice(0,room),...(rest.length>room?[{group:'more',children:rest.slice(room).map(x=>x.page)}]:[])];
  }
  return items;
}
