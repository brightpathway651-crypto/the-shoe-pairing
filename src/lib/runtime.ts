import {getCollection,type CollectionEntry} from 'astro:content';
import {loadSite,routeFor as routeForJs} from './site-config.mjs';
import type {SiteConfig} from './types';
import {activeSiteKey} from './site-key.mjs';

export type PageEntry=CollectionEntry<'pages'>;
export type PageData=PageEntry['data'];
export function activeSite():SiteConfig{return loadSite(activeSiteKey()) as SiteConfig}
export async function activePages():Promise<PageEntry[]>{const site=activeSite();return (await getCollection('pages')).filter(p=>p.data.site===site.key)}
export const routeFor=(pagePath:string,locale:string,site:Pick<SiteConfig,'defaultLocale'>):string=>routeForJs(pagePath,locale,site);
