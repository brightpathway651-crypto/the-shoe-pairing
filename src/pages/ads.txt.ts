import type {APIRoute} from 'astro';
import {activeSite} from '../lib/runtime';
import {loadMonetization} from '../lib/monetization.mjs';
// A7: ads.txt from sites/<site>/monetization.json (ads.adsTxt lines). A site without ads gets a comment-only file,
// which is a valid ads.txt that authorizes no seller.
export const GET:APIRoute=()=>{const m=loadMonetization(activeSite() as any);const lines=m.ads?.adsTxt?.length?m.ads.adsTxt:['# This site sells no advertising.'];return new Response(lines.join('\n')+'\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}})};
