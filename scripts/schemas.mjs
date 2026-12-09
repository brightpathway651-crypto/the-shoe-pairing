// Versioned schemas for every hand-edited record (SYS-001). Field-specific errors; unknown keys
// are rejected so typos fail loudly. Migration policy: docs/schemas.md.
import {HERO_VARIANTS,PAGE_ROLES,PAGE_TYPES,COMPOSITIONS,PAGE_LAYOUTS} from '../src/lib/registry.mjs';
import {SECTION_OPTIONS} from '../src/lib/bands.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'astro/zod';
import {readJson} from './lib.mjs';

export const SCHEMA_VERSIONS={monetization:1,siteConfig:1,siteTree:1,designProfile:1,sectionPlan:1,facts:1,redirects:1,assets:1,images:1,imported:1,accepted:1};
// schemaVersion is REQUIRED on every record (checkRecord reports a missing one with the migration command).
const version=kind=>z.number().int().positive().describe(`${kind} schema version`);
const hex=z.string().regex(/^#[0-9a-fA-F]{3,8}$/,'must be a hex color');
const regexString=z.string().refine(s=>{try{new RegExp(s);return true}catch{return false}},'must be a valid regular expression');
const sizedFile=z.object({src:z.string().startsWith('/'),width:z.number().int().positive(),height:z.number().int().positive()}).strict();
const locale=z.object({topLabel:z.string().min(1).optional(),toolsLabel:z.string().min(1).optional(),moreLabel:z.string().min(1).optional(),code:z.string(),name:z.string(),nativeName:z.string(),dir:z.enum(['ltr','rtl']),home:z.string().optional(),skip:z.string().optional(),navLabel:z.string().optional(),languageLabel:z.string().optional(),menuLabel:z.string().optional(),closing:z.object({title:z.string().min(4).max(70),label:z.string().min(2).max(30)}).strict().optional(),tocLabel:z.string().optional(),footerNavLabel:z.string().optional(),footerLegalLabel:z.string().optional(),ogLocale:z.string().optional(),breadcrumbLabel:z.string().optional(),notFoundLabel:z.string().optional()}).strict();

export const schemas={
  // A7: ads, analytics and consent (sites/<site>/monetization.json). Slots are placed after a section (section-N) or at
  // the end; heights are reserved in pixels for mobile and desktop.
  monetization:z.object({schemaVersion:version('monetization'),
    ads:z.object({network:z.enum(['adsense','gam']),client:z.string().regex(/^ca-pub-\d{10,20}$/).optional(),
      slots:z.array(z.object({id:z.string().regex(/^[a-z0-9-]+$/),after:z.string().regex(/^(section-[1-9]\d*|end)$/),unit:z.string().min(1),format:z.string().optional(),
        height:z.object({mobile:z.number().int().min(50).max(800),desktop:z.number().int().min(50).max(800).optional()}).strict()}).strict()).max(6),
      adsTxt:z.array(z.string().min(5))}).strict().optional(),
    analytics:z.object({ga4:z.string().regex(/^G-[A-Z0-9]{4,}$/),clarity:z.string().regex(/^[a-z0-9]{6,}$/),cloudflare:z.string().regex(/^[a-f0-9]{32}$/)}).partial().strict().optional(),
    note:z.string().optional()}).strict(),
  siteConfig:z.object({
    schemaVersion:version('siteConfig'),key:z.string().regex(/^[a-z0-9-]+$/),name:z.string().min(1),origin:z.string().url().startsWith('https://'),description:z.string(),
    defaultLocale:z.string(),production:z.boolean(),currentRun:z.string().regex(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/,'must look like YYYY-MM-DD-name'),
    voice:z.object({track:z.string().nullable(),thirdPartyBrand:z.boolean().nullable()}).strict().optional(),
    // A8: brand suffix in <title>: never (default), fit (only when the result stays within 60 characters), always.
    seo:z.object({titleSuffix:z.enum(['never','fit','always']),hubBrand:z.string().min(2),indexNowKey:z.string().regex(/^[a-f0-9]{32}$/)}).partial().strict().optional(),
    organization:z.object({shareImage:z.object({src:z.string().startsWith('/'),width:z.number().int().positive(),height:z.number().int().positive(),alt:z.union([z.string().min(10).max(160),z.record(z.string(),z.string().min(10).max(160))])}).strict().optional(),logo:z.string().nullable().optional(),contactLocalPart:z.string().regex(/^[a-z0-9][a-z0-9._-]*$/).optional(),logoMark:z.object({src:z.string().startsWith('/'),width:z.number().int().positive(),height:z.number().int().positive()}).strict().optional(),
      // band system brand files (scripts/import-brand.mjs): horizontal logo, its light version for dark bands, favicon/app icons
      logoWide:sizedFile.optional(),logoOnDark:sizedFile.optional(),icons:z.object({ico:z.string().startsWith('/').optional(),svg:z.string().startsWith('/').optional(),apple:z.string().startsWith('/').optional(),manifest:z.string().startsWith('/').optional(),themeColor:hex.optional()}).strict().optional(),sameAs:z.array(z.string().url()).optional(),
      localBusiness:z.object({type:z.string().min(1),telephone:z.string().optional(),address:z.object({streetAddress:z.string().optional(),addressLocality:z.string(),addressRegion:z.string().optional(),postalCode:z.string().optional(),addressCountry:z.string()}).strict().optional(),areaServed:z.array(z.string()).optional(),evidence:z.string().regex(/^E-\d{3,}$/)}).strict().optional()}).strict().optional(),
    approval:z.object({mode:z.enum(['signed-tag','deploy-button']).optional(),ownerKey:z.string().nullable(),allowedSignersFile:z.string().nullable().optional()}).strict(),
    routing:z.object({forbiddenPathPatterns:z.array(regexString)}).strict().optional(),
    deployment:z.object({target:z.string(),provider:z.enum(['hostinger','vercel','cloudflare-pages','static']),assetProvider:z.string()}).strict(),
    assets:z.object({providers:z.record(z.string(),z.object({baseUrl:z.string().url()}).passthrough())}).strict(),
    design:z.object({font:z.string(),heading:hex,body:hex,accent:hex,accent2:hex,background:hex,surface:hex,radius:z.string(),maxWidth:z.string()}).strict().optional(),
    i18n:z.object({enabled:z.boolean(),locales:z.array(locale).min(1),xDefaultLocale:z.string(),strategy:z.literal('subdirectory'),scope:z.enum(['full','priority','single-hub']),requiredTranslationKeys:z.array(z.string()),rejectIdenticalTranslations:z.boolean()}).strict(),
    budgets:z.object({html:z.number().int().positive(),css:z.number().int().nonnegative(),js:z.number().int().nonnegative(),images:z.number().int().nonnegative(),fontPreloads:z.number().int().nonnegative()}).partial().strict().optional(),
    a11y:z.object({blockImpacts:z.array(z.enum(['minor','moderate','serious','critical']))}).strict().optional(),
    security:z.object({allowedOrigins:z.array(z.string().url()),contentSecurityPolicy:z.string()}).partial().strict().optional(),
  }).strict(),
  siteTree:z.object({schemaVersion:version('siteTree'),status:z.enum(['current','superseded']),site:z.string(),
    pages:z.array(z.object({translationKey:z.string().regex(/^[a-z0-9][a-z0-9-]*$/),path:z.string().startsWith('/'),locale:z.string(),role:z.enum(PAGE_ROLES),parent:z.string().nullable(),canonicalQuery:z.string().min(1),contentFile:z.string(),section:z.enum(['core','outer']).optional(),pageType:z.enum(PAGE_TYPES).optional()}).strict())}).strict(),
  designProfile:z.object({schemaVersion:version('designProfile'),status:z.enum(['not-started','draft','complete']),source:z.string(),
    // A6: optional brand font: one self-hosted woff2 under public/<site>/ (file: "/fonts/x.woff2"), headings may use it alone.
    font:z.object({family:z.string(),loadedByFramework:z.boolean(),file:z.string().regex(/^\/[\w./-]+\.woff2$/).optional(),files:z.array(z.object({file:z.string().regex(/^\/[\w./-]+\.woff2$/),weight:z.string().regex(/^\d{3}( \d{3})?$/)}).strict()).max(4).optional(),headingFamily:z.string().optional(),headingWeight:z.number().int().min(400).max(900).optional()}).passthrough(),
    scale:z.object({h1:z.array(z.number().positive()).length(3),h2:z.array(z.number().positive()).length(3),p:z.array(z.number().positive()).length(3),h3:z.array(z.number().positive()).length(3).optional(),lead:z.array(z.number().positive()).length(3).optional()}).strict(),
    color:z.object({heading:hex,body:hex,accent:hex,accent2:hex,background:hex,surface:hex}).passthrough(),
    rhythm:z.object({section:z.enum(['compact','standard','generous']),hero:z.enum(['compact','standard','generous']),dense:z.enum(['compact','standard','generous']),alternate:z.boolean().optional()}).strict(),
    // A6: component variants (per site, so two sites never share one look).
    components:z.object({sectionHeader:z.enum(['left','centered']),card:z.enum(['shadow','ring','filled']),button:z.enum(['rounded','pill']),header:z.enum(['bar','pill']),cardIcon:z.enum(['initial','none']),decoration:z.enum(['soft','flat']),labels:z.enum(['caps','sentence']),sectionMark:z.enum(['bar','icon'])}).partial().strict().optional(),
    layout:z.object({maxWidth:z.string(),gridColumns:z.number().int().min(1).max(6),page:z.enum(PAGE_LAYOUTS).optional()}).strict(),
    // Band system (layout.page "bands"), see src/lib/bands.mjs. All optional; defaults derive from the colours above.
    bands:z.object({white:z.string(),tint:z.string(),page:z.string(),ink:z.string(),brand:z.string(),onBrand:z.string(),onInk:z.string(),brandSoft:z.string()}).partial().strict().optional(),
    shape:z.object({card:z.number().min(0).max(40),panel:z.number().min(0).max(56),input:z.number().min(0).max(32),button:z.enum(['pill','rounded','square'])}).partial().strict().optional(),
    shadow:z.object({rest:z.string(),raised:z.string()}).partial().strict().optional(),
    type:z.object({tracking:z.string(),strongWeight:z.number().int().min(400).max(900),h3Weight:z.number().int().min(400).max(900)}).partial().strict().optional(),
    spacing:z.object({section:z.array(z.number().int().min(16).max(192)).length(2)}).strict().optional(),
    header:z.object({style:z.enum(['bar','pill','plain']),logoHeight:z.number().int().min(20).max(64)}).partial().strict().optional(),
    footer:z.object({style:z.enum(['ink','brand'])}).strict().optional(),
    sections:z.object(Object.fromEntries(Object.entries(SECTION_OPTIONS).map(([k,v])=>[k,z.enum(v).optional()]))).strict().optional(),
    pictures:z.object({slots:z.record(z.string().regex(/^[a-z][a-z0-9-]*$/),z.object({width:z.array(z.number().int().min(80).max(1600)).length(2)}).strict()).optional(),hero:z.union([z.string(),z.record(z.string(),z.string())]).optional(),sections:z.array(z.string()).max(24).optional(),every:z.number().int().min(2).max(6).optional()}).strict().optional(),
    // Default hero treatment for pages without their own designVariant or section-plan tone.
    hero:z.object({variant:z.enum(HERO_VARIANTS).optional(),lead:z.enum(['description','intro']).optional(),chips:z.array(z.string().min(2).max(32)).max(4).optional()}).strict().optional(),note:z.string().optional()}).passthrough(),
  sectionPlan:z.object({schemaVersion:version('sectionPlan'),status:z.enum(['draft','complete']),hero:z.any().optional(),sections:z.array(z.object({heading:z.string().min(1),composition:z.enum(COMPOSITIONS),eyebrow:z.string().min(2).max(40).optional(),accent:z.string().min(2).max(40).optional(),icons:z.array(z.string().regex(/^[a-z0-9-]+$/)).max(12).optional()}).strict())}).strict(),
  facts:z.object({schemaVersion:version('facts'),status:z.literal('current'),facts:z.record(z.string().regex(/^[a-z][a-z0-9_]*$/),z.object({value:z.string().min(1),owner:z.string(),evidence:z.string().regex(/^E-\d{3,}$/),label:z.record(z.string(),z.string()).optional(),values:z.record(z.string(),z.string().min(1)).optional()}).strict())}).strict(),
  redirects:z.object({schemaVersion:version('redirects'),redirects:z.array(z.object({from:z.string().startsWith('/'),to:z.string(),status:z.union([z.literal(301),z.literal(302),z.literal(307),z.literal(308)]).optional(),reason:z.string().min(1)}).strict())}).strict(),
  assets:z.object({schemaVersion:version('assets'),status:z.literal('current'),assets:z.array(z.object({id:z.string(),kind:z.string(),mime:z.string(),bytes:z.number().int().positive(),sha256:z.string().regex(/^[a-f0-9]{64}$/),provider:z.string(),path:z.string(),status:z.enum(['draft','approved','retired']),source:z.string().url(),
    localFile:z.string().optional(),evidence:z.string().regex(/^E-\d{3,}$/).optional(),note:z.string().optional(),
    scan:z.object({engine:z.string(),reportUrl:z.string().url(),detections:z.number().int().nonnegative(),total:z.number().int().positive(),scannedAt:z.string(),sha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict().optional(),
    remoteVerification:z.object({evidence:z.string().regex(/^E-\d{3,}$/),verifiedAt:z.string(),method:z.string().min(1)}).strict().optional()}).strict())}).strict(),
  images:z.object({schemaVersion:version('images'),status:z.literal('current'),images:z.array(z.object({id:z.string(),path:z.string(),width:z.number().int().positive(),height:z.number().int().positive(),bytes:z.number().int().positive(),sha256:z.string().regex(/^[a-f0-9]{64}$/),mime:z.enum(['image/webp','image/png','image/jpeg']),kind:z.enum(['screenshot','photo','illustration','diagram','logo']),status:z.enum(['draft','approved','retired']),
    alt:z.union([z.string(),z.record(z.string(),z.string())]),caption:z.record(z.string(),z.string()).optional(),evidence:z.string().regex(/^E-\d{3,}$/).optional(),note:z.string().optional(),href:z.string().url().optional(),
    // picture system: named display slot and smaller WebP width variants of the same picture (scripts/import-pictures.mjs)
    slot:z.string().regex(/^[a-z][a-z0-9-]*$/).optional(),variants:z.array(z.object({width:z.number().int().positive(),path:z.string(),bytes:z.number().int().positive(),sha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(6).optional()}).strict())}).strict(),
  // Pre-existing work brought into a run on purpose; the waiver is shown at release (see scripts/pipeline.mjs).
  imported:z.object({schemaVersion:version('imported'),artifacts:z.array(z.object({path:z.string().min(1),evidence:z.string().regex(/^E-\d{3,}$/),reason:z.string().min(20)}).strict())}).strict(),
  accepted:z.record(z.string(),z.string().regex(/^[a-f0-9]{64}$/)),
};

/** record kinds that are plain maps without a schemaVersion field (the accepted-task journal) */
const UNVERSIONED=new Set(['accepted']);
export function checkRecord(kind,data,label){
  const problems=[];
  if(!UNVERSIONED.has(kind)){
    if(data?.schemaVersion===undefined){problems.push(`${label}: schemaVersion is required — run node scripts/migrate.mjs <site> to stamp it`);data={...data,schemaVersion:SCHEMA_VERSIONS[kind]}}
    const v=data.schemaVersion;
    if(v>SCHEMA_VERSIONS[kind])problems.push(`${label}: schemaVersion ${v} is newer than this framework supports (${SCHEMA_VERSIONS[kind]}); upgrade the framework`);
    else if(v<SCHEMA_VERSIONS[kind])problems.push(`${label}: schemaVersion ${v} is outdated; run node scripts/migrate.mjs <site>`);
  }
  const r=schemas[kind].safeParse(data);
  if(!r.success)for(const issue of r.error.issues)problems.push(`${label}: ${issue.path.join('.')||'(root)'} — ${issue.message}`);
  return problems;
}
/** Validate every record file of one site. */
export function validateSiteRecords(key){
  const problems=[];const check=(kind,file)=>{if(!fs.existsSync(file))return;let data;try{data=readJson(file)}catch(e){problems.push(`${file}: invalid JSON — ${e.message}`);return}problems.push(...checkRecord(kind,data,path.relative('.',file).replaceAll('\\','/')))};
  check('siteConfig',path.join('sites',key,'site.config.json'));
  check('monetization',path.join('sites',key,'monetization.json'));
  const project=path.join('projects',key);
  check('siteTree',path.join(project,'site-tree.json'));check('designProfile',path.join(project,'design','design-profile.json'));
  check('facts',path.join(project,'facts.json'));check('redirects',path.join(project,'redirects.json'));check('assets',path.join(project,'assets','manifest.json'));check('images',path.join(project,'images','manifest.json'));
  const runs=path.join(project,'runs');
  if(fs.existsSync(runs))for(const run of fs.readdirSync(runs)){
    check('imported',path.join(runs,run,'imported.json'));check('accepted',path.join(runs,run,'accepted.json'));
    const pagesDir=path.join(runs,run,'design','pages');if(fs.existsSync(pagesDir))for(const id of fs.readdirSync(pagesDir))check('sectionPlan',path.join(pagesDir,id,'section-plan.json'));
  }
  return problems;
}
/** Every record file of a site with its kind (used by scripts/migrate.mjs). */
export function siteRecordFiles(key){
  const out=[['siteConfig',path.join('sites',key,'site.config.json')]];const project=path.join('projects',key);
  out.push(['siteTree',path.join(project,'site-tree.json')],['designProfile',path.join(project,'design','design-profile.json')],['facts',path.join(project,'facts.json')],['redirects',path.join(project,'redirects.json')],['assets',path.join(project,'assets','manifest.json')],['images',path.join(project,'images','manifest.json')]);
  const runs=path.join(project,'runs');
  if(fs.existsSync(runs))for(const run of fs.readdirSync(runs)){out.push(['imported',path.join(runs,run,'imported.json')]);const d=path.join(runs,run,'design','pages');if(fs.existsSync(d))for(const id of fs.readdirSync(d))out.push(['sectionPlan',path.join(d,id,'section-plan.json')])}
  return out.filter(([,f])=>fs.existsSync(f));
}
