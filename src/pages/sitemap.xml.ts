import type {APIRoute} from 'astro';
import {activePages,activeSite,routeFor,type PageEntry} from '../lib/runtime';
import {loadImages,imageTokens} from '../lib/images.mjs';
import {isIndexable,modifiedOn} from '../lib/release.mjs';
// Only indexable pages (production site, approved status) are listed, with alternates limited to
// indexable siblings. A staging build therefore emits an empty, valid urlset.
export const GET:APIRoute=async()=>{
  const site=activeSite();
  const indexable=(await activePages()).filter(p=>isIndexable(site,p.data));
  const url=(p:PageEntry)=>new URL(routeFor(p.data.path,p.data.locale,site),site.origin).href.replaceAll('&','&amp;');
  const images=loadImages(site);
  // Image sitemap: registered images shown on the page (hero image + {{image:id}} in the body), absolute URLs, once each.
  const imageXml=(p:PageEntry)=>[...new Set([...(p.data.heroImage?[p.data.heroImage]:[]),...imageTokens(p.body)])].map(id=>images.find(x=>x.id===id&&x.status==='approved')).filter((x):x is NonNullable<typeof x>=>Boolean(x)).map(i=>'<image:image><image:loc>'+new URL('/'+String(i.path).replace(/^\/+/,''),site.origin).href.replaceAll('&','&amp;')+'</image:loc></image:image>').join('');
  const urls=indexable.map(p=>{
    const group=indexable.filter(a=>a.data.translationKey===p.data.translationKey);
    const links=group.length>1?group.map(a=>'<xhtml:link rel="alternate" hreflang="'+a.data.locale+'" href="'+url(a)+'"/>'):[];
    const fallback=group.find(a=>a.data.locale===site.i18n.xDefaultLocale);
    if(group.length>1&&fallback)links.push('<xhtml:link rel="alternate" hreflang="x-default" href="'+url(fallback)+'"/>');
    const modified=modifiedOn(p.data);
    return '<url><loc>'+url(p)+'</loc>'+(modified?'<lastmod>'+modified+'</lastmod>':'')+links.join('')+imageXml(p)+'</url>';
  });
  return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+urls.join('')+'</urlset>',{headers:{'Content-Type':'application/xml'}});
};
