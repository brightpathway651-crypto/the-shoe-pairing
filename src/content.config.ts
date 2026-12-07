import {defineCollection} from 'astro:content';
import {glob} from 'astro/loaders';
import {z} from 'astro/zod';
import {activeSiteKey} from './lib/site-key.mjs';

import {HERO_VARIANTS,PAGE_TYPES as TYPES,PAGE_ROLES,PAGE_LAYOUTS} from './lib/registry.mjs';
// G1: the lists come from the registry (src/lib/registry.mjs).
export const DESIGN_VARIANTS=HERO_VARIANTS as [string,...string[]];
export const PAGE_TYPES=TYPES as [string,...string[]];

const pages=defineCollection({
  // X1/X2: load only the active site's pages, so another site's broken or unfinished page never affects this build.
  loader:glob({base:`./src/content/pages/${activeSiteKey()}`,pattern:'**/*.md'}),
  schema:z.object({
    site:z.string(), locale:z.string(), path:z.string(), translationKey:z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    title:z.string(), description:z.string(), hero:z.string(),
    role:z.enum(PAGE_ROLES as [string,...string[]]),
    parent:z.string().nullable(), canonicalQuery:z.string(),
    // Phase 1 Core/Outer split (phase-1-strategy-topical-map.md Step 4): Outer funnels to Core, never the reverse.
    section:z.enum(['core','outer']).optional(),
    status:z.enum(['draft','review','approved']), navOrder:z.number().int().nonnegative(),
    // Short visible label for header/footer navigation; the title stays the SERP title.
    navLabel:z.string().min(1).max(40).optional(),
    // Rendering capability, separate from network role (hub/pillar/spoke).
    pageType:z.enum(PAGE_TYPES).optional(),
    primaryAction:z.object({label:z.string().min(1),href:z.string().min(1)}).optional(),
    // Optional short label above the H1 (author-supplied; the framework never invents one).
    eyebrow:z.string().min(2).max(48).optional(),
    // A8: reviewed reason a title must exceed 60 characters (shown as a warning, never silent).
    titleLengthWaiver:z.string().min(20).optional(),
    // Brand-style hero inputs, all author-supplied: a registered image id (images/manifest.json) shown beside the heading,
    // a phrase of the H1 set in the accent colour, and a quieter second button.
    heroImage:z.string().regex(/^[a-z0-9][a-z0-9-]*$/).optional(),
    heroAccent:z.string().min(2).max(60).optional(),
    secondaryAction:z.object({label:z.string().min(1),href:z.string().min(1)}).optional(),
    // facts = key-facts card; stats = stat band (>=3 short values, else it falls back to the card); tool = approved widget.
    centerpiece:z.object({type:z.enum(['facts','stats','tool']),facts:z.array(z.string()).optional(),tool:z.string().optional(),caption:z.string().optional(),id:z.string().regex(/^[A-Za-z][\w-]*$/).optional()}).optional(),
    // SEO-layer metadata; emitted only when supplied, never invented.
    published:z.coerce.date().optional(), updated:z.coerce.date().optional(),
    // T4: scheduled release (YYYY-MM-DD); noindex and out of the sitemap until the build date reaches it.
    releaseAt:z.coerce.date().optional(),
    // A6: page layout (landing = full-width bands, article = reading column), hero visual frame and up to four short
    // author-supplied chips shown on the hero visual (facts already on the page, never new claims).
    layout:z.enum(PAGE_LAYOUTS as [string,...string[]]).optional(),
    heroFrame:z.enum(['none','card','phone','browser']).optional(),
    heroBadges:z.array(z.string().min(2).max(28)).max(4).optional(),
    heroStats:z.array(z.string().min(1)).min(2).max(4).optional(),
    author:z.object({name:z.string(),url:z.string().url().optional()}).optional(),
    image:z.object({src:z.string(),alt:z.string(),width:z.number().int().positive(),height:z.number().int().positive()}).optional(),
    structuredData:z.array(z.record(z.string(),z.any())).optional(), reviewEvidence:z.string().regex(/^E-\d{3,}$/).optional(),
    // Hero layout variant rendered by Hero.astro (see its stylesheet): standard (default), action, reference, compact, centered.
    designVariant:z.enum(DESIGN_VARIANTS).optional(), translationRequired:z.boolean().optional(),
    sourceHash:z.string().regex(/^[a-f0-9]{64}$/).optional(), sourceHashVersion:z.literal(2).optional()
  })
});

export const collections={pages};
