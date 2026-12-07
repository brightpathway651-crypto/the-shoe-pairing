# Clean Astro Ranking Framework

This is a new generic framework. It does not reuse the previous demo's source tree and does not modify any production website.

## The problem it fixes

The previous implementation allowed an Astro build to exist without proving that SEO/AEO phases had run. Research notes, phase exits, design receipts and release approval were optional conventions. This framework turns them into files and executable gates.

## Four independent layers

1. `src/` — shared Astro engine, routing, canonical/hreflang, schema, robots and sitemap.
2. `sites/<key>/` — independent domain, locale, design, provider and approval configuration.
3. `src/content/pages/<key>/<locale>/` — that site's content only.
4. `projects/<key>/runs/<run>/` — research, phase exits, Native Designer receipts and screenshots.

The engine is niche-neutral. An APK site, tool, local business, editorial site or multilingual project uses the same routing and gates but supplies its own content, page types, Design Profile and research.

## Create a site

```powershell
pnpm new:site my-site "My Site"
pnpm validate -- my-site
pnpm build:draft my-site
pnpm build:site my-site
pnpm test:dist my-site
pnpm release:check my-site
```

`new:site` creates the planned homepage route and every Phase 0–9/Native Designer receipt as `not-started`, but it does **not** create page copy. Phase 4 creates the content file only after Phase 2 research and Phase 3 brief acceptance.

## Routing contract

- Content frontmatter owns the logical path and locale.
- Default locale uses the root path; other locales use `/<locale>/.../`.
- All output uses trailing slashes.
- Duplicate rendered routes or canonical queries fail validation.
- Pillars and spokes must link to their declared parent.
- Spokes may not link sibling spokes (error). Pillar→pillar links are reported as warnings for review (the governing skill's Part D does not forbid them). A Core page may not link an Outer page in content (`section: core|outer`).
- The hub links each of its pillars and each pillar links each of its spokes; every non-hub, non-utility page has an in-content inbound link (strict mode).
- Every internal link (Markdown, autolink or raw HTML) must resolve to a known route; placeholder (`#`) and relative links fail.
- `site-tree.json` rows must agree with page frontmatter (path, locale, role, parent, canonical query, translation key).
- Route bans are per-site: `routing.forbiddenPathPatterns` in the site config.

## Phase contract

`workflow/artifact-manifest.json` defines required site/page/design files and the blocking tokens. A receipt is accepted only when:

- its status is `complete`, its date is real and page receipts name their route;
- no blocking token such as `NOT_RESEARCHED` or `NOT_TESTED` remains;
- every template section cites at least one `[E-###]` record from the run's `evidence/evidence.jsonl` (hashed snapshot, retrieval time, confidence, limitations); naked URLs and placeholder domains are rejected;
- each Phase 8 gate opens with PASS/CLEAR/GROUNDED/N/A, contains no FAIL line, and the receipt has exactly one `Publishable: yes`;
- design receipts are complete, with `Visual review verdict: designed`;
- `scripts/capture-screenshots.mjs` produced the desktop/mobile screenshots from the current build, with zero horizontal overflow and one H1;
- its artifacts were committed after the previous task's acceptance (Git history, not file times).

Phase 9 is post-publication monitoring and is scaffolded but does not authorize initial publication.

## Content capabilities

- **Design Profile:** `projects/<site>/design/design-profile.json` drives colors, font, max width, type scale (desktop/tablet/mobile), grid columns and spacing rhythm once its status is `complete`; until then `site.config.json` `design{}` and starter defaults apply (precedence from `design-profile.md`).
- **Design system (engine-level, content-driven):** sticky header with accessible mobile menu, sticky table of contents, composition styles with volume thresholds, FAQ accordions, scrollable table cards, section rhythm by length, hero variants chosen by tone/content, stat band and eyebrow. Rules and precedence are in `AGENTS.md`.
- **Page types:** `pageType`, `primaryAction` and `centerpiece` (facts table or self-contained tool HTML) render above the fold in `Hero.astro`.
- **Single-source facts:** `projects/<site>/facts.json` + `{{fact:key}}` tokens.
- **Schema:** Organization (+ logo/sameAs), WebSite, Article or WebPage (dates/author/image when supplied), BreadcrumbList, FAQPage from visible `faq` sections, plus SEO-owned `structuredData`.
- **Content lint:** `pnpm lint:content <site>` (English rules from `banned-words.md`).
- **Staging:** pages are `noindex`, packages send `X-Robots-Tag: noindex`, robots.txt allows crawling (so the noindex is seen) and the sitemap lists only indexable pages.

## Quality commands and CI

- `pnpm check` runs `astro check` (via `@astrojs/check`), `test-all` and the content lint for every site. `tsconfig.json` scopes type-checking to `src/` and `astro.config.mjs`; Node tooling in `scripts/` is plain JS.
- `validate-dist` enforces per-page byte budgets (`site.budgets`: html 150 kB, css 60 kB, js 0 by default — raise js deliberately for a tool page), blocks third-party requests unless they are in `security.allowedOrigins`, and requires width/height on every `<img>`.
- `.github/workflows/ci.yml` runs a clean frozen-lockfile install and all checks for every discovered site on Linux and Windows, with read-only permissions, SHA-pinned actions and non-persisted credentials. It uploads a static package and has no deploy job.
- Pipeline acceptance holds `runs/<run>/.pipeline.lock`; a dead holder's lock is removed only with `--break-lock`.
- **Record schemas:** versioned, with field-level errors (`scripts/schemas.mjs`, policy in `docs/schemas.md`).
- **Screenshot capture also runs browser checks:** axe-core WCAG A/AA rules (serious and critical violations block), plus built-in contrast, alt, label and heading-order checks, keyboard focus and skip link, language links, and the primary action. It is an automated floor, not WCAG conformance.
- **`pnpm links:check <site>`** records external link and evidence-source status, redirects and recheck dates.
- **`pnpm measure:import` / `measure:compare`** import Phase 9 observations (lab vs field, market/device/window) and compare only comparable windows.
- **Packages** include a CycloneDX SBOM. CI can attest them (opt in with `ATTEST_BUILD=true`).
- **`test-all`** writes `runs/<run>/tests.json`; every PASS links its log, and release requires a current ledger.
- **`sites/fixtures`** is a fictional capability site (tool, listing, download, local-service, comparison, legal) that CI builds on every change.

## Build is not release

`build:draft` builds only the named site and permits planned routes/translations that are still pending, with explicit warnings. `build:site` is strict. Draft pages and every non-production site emit `noindex`; staging robots allow crawling so that noindex is visible, and staging packages add an `X-Robots-Tag: noindex` header. `release:check` additionally requires the full accepted pipeline, framework-captured screenshots of the current build, approved assets, a clean Git tree whose history still contains every acceptance commit, `production: true`, and an owner-signed tag `approve/<site>/<full HEAD sha>` verified against the key pinned in `approval.ownerKey` (SSH: also set `approval.allowedSignersFile`). Environment variables and config flags cannot approve a release. Limitation: anyone with full shell access and the owner's private key can sign; keep that key off machines where agents run, and use a protected CI environment for real deployments.

## Deployment

The output is static HTML under `dist/<site-key>/`. `pnpm package:deploy <site-key> <provider>` creates a checksummed, provider-specific package and rollback receipt under `deploy/packages/`; it does not upload or publish. See `deploy/README.md`.

## Agent workflow

Follow AGENTS.md in Codex or CLAUDE.md in Claude. Run node scripts/pipeline.mjs example next to resume. The example exercises English, Spanish and Arabic localized home and inner routes. Draft translations record sourceHash after review. Section plans select compositions for ordered Markdown headings (exact heading text). Validators parse frontmatter with Astro's own parser, so a dependency install (`pnpm install --frozen-lockfile`) is required before validation. `pnpm test` runs routing, the regression/adversarial suite, source, asset, build and dist checks.
