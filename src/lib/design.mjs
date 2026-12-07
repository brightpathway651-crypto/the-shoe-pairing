// Design token resolution, per tools/skills/wp-native-designer/references/design-profile.md:
//   1. completed projects/<site>/design/design-profile.json
//   2. approved values in sites/<site>/site.config.json design{}
//   3. documented starter defaults (still draft)
import fs from 'node:fs';
import path from 'node:path';
import {PAGE_LAYOUTS} from './registry.mjs';
import {bandSystem} from './bands.mjs';

const DEFAULTS={headingWeight:700,components:{sectionHeader:'left',card:'shadow',button:'rounded',header:'bar',cardIcon:'initial'},layout:{page:'article'},alternate:false,font:'system-ui, sans-serif',heading:'#172033',body:'#384357',accent:'#2457f5',accent2:'#6d3cf0',background:'#f7f9fc',surface:'#ffffff',radius:'18px',maxWidth:'72rem',scale:{h1:[56,40,30],h2:[38,29,24],p:[17,16,15]},gridColumns:3,rhythm:{section:'standard',hero:'generous',dense:'compact'}};
const SPACING={compact:'1.5rem',standard:'clamp(2rem,4vw,3rem)',generous:'clamp(3rem,8vw,6.5rem)'};
const usable=v=>typeof v==='string'&&v.trim()&&!/NOT_|PLACEHOLDER/.test(v);

export function loadProfile(site){
  const file=path.resolve('projects',site.key,'design','design-profile.json');
  return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8').replace(/^﻿/,'')):null;
}
export function resolveDesign(site){
  const profile=loadProfile(site);const complete=profile?.status==='complete';
  const fromProfile=complete?{font:profile.font?.family,...profile.color,radius:profile.radius,maxWidth:profile.layout?.maxWidth}:{};
  const pick=k=>[fromProfile[k],site.design?.[k],DEFAULTS[k]].find(usable);
  const scale={...DEFAULTS.scale,...(profile?.scale||{})};
  const rhythm={...DEFAULTS.rhythm,...(profile?.rhythm||{})};
  // A6: brand font (self-hosted file per site), heading weight, component variants and page layout. All per site.
  const fontFile=complete&&typeof profile.font?.file==='string'&&profile.font.file.startsWith('/')?profile.font.file:null;
  const fontFiles=complete&&Array.isArray(profile.font?.files)?profile.font.files.filter(f=>String(f.file).startsWith('/')):(fontFile?[{file:fontFile,weight:'100 900'}]:[]);
  const headingFont=complete&&usable(profile.font?.headingFamily)?profile.font.headingFamily:null;
  const components={...DEFAULTS.components,...(complete?profile.components||{}:{})};
  return{
    source:complete?'design-profile':site.design?'site-config':'defaults',
    fontFile:fontFiles[0]?.file||null,fontFiles,headingFont,headingWeight:Number(complete&&profile.font?.headingWeight)||DEFAULTS.headingWeight,components,
    pageLayout:complete&&PAGE_LAYOUTS.includes(profile.layout?.page)?profile.layout.page:DEFAULTS.layout.page,
    alternate:complete?(profile.rhythm?.alternate??profile.layout?.page==='landing'):false,
    font:pick('font'),heading:pick('heading'),body:pick('body'),accent:pick('accent'),accent2:pick('accent2'),secondary:profile?.color?.secondary||null,background:pick('background'),surface:pick('surface'),radius:pick('radius'),maxWidth:pick('maxWidth'),
    scale,gridColumns:Number(profile?.layout?.gridColumns)||DEFAULTS.gridColumns,
    heroChips:complete&&Array.isArray(profile.hero?.chips)?profile.hero.chips:[],
    heroVariant:HERO_VARIANTS.includes(profile?.hero?.variant)?profile.hero.variant:null,
    spacing:{section:SPACING[rhythm.section]||SPACING.standard,hero:SPACING[rhythm.hero]||SPACING.generous,dense:SPACING[rhythm.dense]||SPACING.compact},
    // Band system tokens (layout.page "bands"), see src/lib/bands.mjs.
    ...bandSystem(complete?profile:{},{heading:pick('heading'),accent:pick('accent'),background:pick('background'),surface:pick('surface'),radius:pick('radius'),scale,components}),
  };
}
export {bandCss,SECTION_OPTIONS,DEFAULT_SLOTS} from './bands.mjs';
export {HERO_VARIANTS} from './registry.mjs';
import {HERO_VARIANTS} from './registry.mjs';
/**
 * Tone (designer SKILL §8A: Confidence / Trust / Analytical / Guidance / Neutral) → hero treatment.
 * Confidence pages are the loud moment; the rest stay calm so the page keeps one focal point (contrast budget).
 */
export const TONE_VARIANT={confidence:'action',trust:'reference',analytical:'compact',guidance:'compact',neutral:'reference'};
/**
 * Hero variant precedence: page frontmatter → section-plan hero.tone → Design Profile hero.variant →
 * content-driven default → standard. The content-driven default is the designer skill's "promote the strongest facts":
 * a page that carries a key-facts/stat centerpiece AND a primary action leads with both side by side (action),
 * instead of stacking a tall facts table under the heading.
 */
export function heroVariantFor(page,plan,design){
  if(HERO_VARIANTS.includes(page?.designVariant))return page.designVariant;
  const tone=String((plan?.status==='missing'?'':plan?.hero?.tone)||'').toLowerCase();
  if(TONE_VARIANT[tone])return TONE_VARIANT[tone];
  if(design?.heroVariant)return design.heroVariant;
  if(['facts','stats'].includes(page?.centerpiece?.type)&&page?.primaryAction)return 'action';
  return 'standard';
}
/** Page layout: the Design Profile default, or the page's own `layout` (landing pages read as full-width bands). */
export const pageLayoutFor=(page,design)=>PAGE_LAYOUTS.includes(page?.layout)?page.layout:(page?.role==='hub'&&design.pageLayout==='landing'?'landing':design.pageLayout);
/** CSS custom properties for the document shell */
export function designVars(d){
  const px=n=>`${Number(n)/16}rem`;
  return [`--font:${d.font}`,`--heading:${d.heading}`,`--body:${d.body}`,`--accent:${d.accent}`,`--accent2:${d.accent2}`,`--background:${d.background}`,`--surface:${d.surface}`,`--radius:${d.radius}`,`--max:${d.maxWidth}`,
    ...['h1','h2','p'].flatMap(k=>['d','t','m'].map((s,i)=>`--${k}-${s}:${px(d.scale[k][i]??d.scale[k][d.scale[k].length-1])}`)),
    `--cols:${d.gridColumns}`,`--space-section:${d.spacing.section}`,`--space-hero:${d.spacing.hero}`,`--space-dense:${d.spacing.dense}`,
    // Derived surfaces: hairlines, tinted callout/zebra fill, soft elevation (depth lever), sticky-header height.
    `--line:color-mix(in srgb,${d.heading} 14%,transparent)`,`--tint:color-mix(in srgb,${d.accent} 6%,${d.surface})`,`--accent-soft:color-mix(in srgb,${d.accent} 12%,${d.surface})`,
    ...(d.secondary?[`--secondary:${d.secondary}`,`--secondary-soft:color-mix(in srgb,${d.secondary} 12%,${d.surface})`]:[]),
    `--shadow:0 1px 2px color-mix(in srgb,${d.heading} 10%,transparent),0 8px 24px color-mix(in srgb,${d.heading} 8%,transparent)`,`--header-h:4rem`,
    // A6: heading font and weight, the brand gradient, an accent-tinted shadow for raised cards, button and card shape.
    `--font-heading:${d.headingFont||d.font}`,`--heading-weight:${d.headingWeight}`,`--grad:linear-gradient(135deg,${d.accent},${d.accent2})`,
    `--shadow-accent:0 14px 34px color-mix(in srgb,${d.accent} 16%,transparent)`,`--btn-radius:${d.components.button==='pill'||d.shape?.button==='pill'?'999px':`calc(${d.radius} * .7)`}`,
    // Brand rules some kits set: no gradient or glow behind the hero; labels in sentence case.
    ...(d.components.decoration==='flat'?['--hero-bg:var(--background)','--hero-glow:none']:[]),
    ...(d.components.labels==='sentence'?['--label-case:none','--label-space:0']:[])].join(';');
}
