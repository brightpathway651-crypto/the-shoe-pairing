import type {APIRoute} from 'astro';
import {activeSite} from '../lib/runtime';
// Staging does NOT disallow crawling: a robots.txt block would hide the noindex meta/header
// from crawlers (phase-5-schema-technical.md: never combine noindex with a robots block).
// Staging packages also send X-Robots-Tag: noindex (scripts/package-deploy.mjs).
export const GET:APIRoute=()=>{const site=activeSite();const body=site.production?`User-agent: *\nAllow: /\nSitemap: ${site.origin}/sitemap.xml\n`:`User-agent: *\nAllow: /\n`;return new Response(body,{headers:{'Content-Type':'text/plain; charset=utf-8'}})};
