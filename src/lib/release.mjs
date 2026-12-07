// T4: scheduled publishing. A page is indexable when the site is in production, the page is approved, and its
// optional releaseAt date (YYYY-MM-DD) has arrived on the build date. A daily rebuild of the approved commit then
// releases pages on schedule with no new approval. releaseAt is also the page's datePublished.
// The build date comes from BUILD_DATE (set once per build by run-astro.mjs and recorded in dist/.build/<site>.json).
const day=v=>v instanceof Date?v.toISOString().slice(0,10):String(v).slice(0,10);
export const buildDate=()=>process.env.BUILD_DATE||new Date().toISOString().slice(0,10);
export const releaseDay=data=>data?.releaseAt?day(data.releaseAt):null;
export const isReleased=(data,today=buildDate())=>!data?.releaseAt||day(data.releaseAt)<=today;
export const isIndexable=(site,data,today=buildDate())=>!!site?.production&&data?.status==='approved'&&isReleased(data,today);
/** datePublished: the scheduled release date, else the recorded publish date. */
export const publishedOn=data=>data?.releaseAt?day(data.releaseAt):data?.published?day(data.published):null;
/** dateModified / sitemap lastmod: the recorded update, else the publish date. */
export const modifiedOn=data=>data?.updated?day(data.updated):publishedOn(data);
