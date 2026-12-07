// A7: ads, consent and analytics per site, all off unless sites/<site>/monetization.json turns them on.
// Rules the checks enforce (validate-source, validate-dist):
//  - every ad slot has a reserved height (no layout shift when the ad loads or never fills);
//  - no slot above the H1 or next to a tool, download or call-to-action band (accidental clicks);
//  - only the configured providers' origins may load; the privacy policy must name every configured provider.
// Consent: with AdSense, Google's own consent message (AdSense → Privacy & messaging) is served by the AdSense script;
// Google tags default to "denied" in the EEA, the UK and Switzerland until that message records a choice.
import fs from 'node:fs';
import path from 'node:path';

export const PROVIDERS={
  adsense:{name:'Google AdSense',kind:'ads',origins:['https://pagead2.googlesyndication.com','https://googleads.g.doubleclick.net','https://tpc.googlesyndication.com','https://ep1.adtrafficquality.google','https://www.google.com','https://fundingchoicesmessages.google.com'],policyNames:['Google AdSense','AdSense']},
  gam:{name:'Google Ad Manager',kind:'ads',origins:['https://securepubads.g.doubleclick.net','https://pagead2.googlesyndication.com','https://tpc.googlesyndication.com','https://fundingchoicesmessages.google.com'],policyNames:['Google Ad Manager']},
  ga4:{name:'Google Analytics',kind:'analytics',origins:['https://www.googletagmanager.com','https://www.google-analytics.com','https://region1.google-analytics.com'],policyNames:['Google Analytics']},
  clarity:{name:'Microsoft Clarity',kind:'analytics',origins:['https://www.clarity.ms','https://c.clarity.ms','https://scripts.clarity.ms'],policyNames:['Microsoft Clarity','Clarity']},
  cloudflare:{name:'Cloudflare Web Analytics',kind:'analytics',origins:['https://static.cloudflareinsights.com','https://cloudflareinsights.com'],policyNames:['Cloudflare Web Analytics']},
};
// EEA + UK + CH: Google consent mode defaults to denied here until the consent message records a choice.
export const CONSENT_REGIONS=['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'];

export function loadMonetization(site){
  const file=path.resolve('sites',site.key,'monetization.json');
  const m=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8').replace(/^﻿/,'')):{};
  const ads=m.ads&&m.ads.network?{network:m.ads.network,client:m.ads.client||null,slots:m.ads.slots||[],adsTxt:m.ads.adsTxt||[]}:null;
  const analytics={ga4:m.analytics?.ga4||null,clarity:m.analytics?.clarity||null,cloudflare:m.analytics?.cloudflare||null};
  return{ads,analytics,file:fs.existsSync(file)?file:null};
}
/** Provider keys this site loads. */
export function activeProviders(m){
  return[...(m.ads?[m.ads.network]:[]),...Object.entries(m.analytics).filter(([,v])=>v).map(([k])=>k)];
}
export const providerOrigins=m=>activeProviders(m).flatMap(k=>PROVIDERS[k]?.origins||[]);
/** Pages that never carry ads: legal, contact and utility pages, and any page with `ads: false`. */
export const pageTakesAds=data=>data?.ads!==false&&data?.role!=='utility'&&!['legal','contact'].includes(data?.pageType);
/** Slot ids placed after section index i (0-based) of a page with n sections; 'end' goes after the last. */
export function slotsAfter(m,i,n){
  if(!m.ads)return[];
  return m.ads.slots.filter(s=>s.after===`section-${i+1}`||(s.after==='end'&&i===n-1));
}
