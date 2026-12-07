// A page's short name in menus, footer and breadcrumb: its navLabel, else the title without the " | Site" suffix.
export const pageLabel=(data,site)=>{
  if(data.navLabel)return data.navLabel;
  const title=String(data.title||'');const name=String(site?.name||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return (name&&title.replace(new RegExp(`\\s+[|–—-]\\s+${name}\\s*$`,'i'),''))||title;
};
