---
phase: 5
scope: page
status: complete
date: 2026-12-11
page: "/blog/gorpcore-shoes/"
---
# Phase 5 Exit — Design, Technical SEO and Performance

## Crawl and index checks
GROUNDED — verified against the Dec 11 dist build from HEAD 601ab74 (dist sha256 3c3c65bc20564f86…): canonical is https://the-shoe-pairing-site.pages.dev/blog/gorpcore-shoes/; meta robots is "noindex,nofollow,noarchive", as expected while production is false in site.config.json [E-829]; Open Graph title and Twitter card tags are present; 1 H1, 30 H2, 28 figures, 5 H3 FAQ questions; the page is NOT in dist sitemap.xml (0 <url> entries), as expected while production is false. robots.txt was not checked. The live URL was fetched Dec 11, 2026 07:03 UTC and returned 200 with the article text — that fetch predates the nav fix, so no live match with the current build is claimed. [E-823] [E-844]

## Routing and redirects
GROUNDED — route is "/blog/gorpcore-shoes/" (clean, trailing-slash, matching the site tree and the frontmatter path); the capsule section links to two other /blog/ guides (/blog/boots-outfit-ideas/, /blog/everyday-shoes/); no redirects are needed for this page. The footer guide index is now verified from the Dec 11 dist build: 14 distinct /blog/ guide links on every page, and the header nav is 8 links (Home + 7 original guides); this page sits at navOrder 103, out of the header, still linked from the homepage hub and the footer guide index. [E-844] [E-817]

## Structured data
GROUNDED — no page-level structuredData exists in gorpcore-shoes.md frontmatter (verified by reading the file). The Dec 11 dist build carries engine JSON-LD blocks for Organization, WebSite, Article, BreadcrumbList and FAQPage — FAQPage is present with 5 questions (first: "What are gorpcore shoes?"), generated from the section planned as faq, as documented in the framework house rules. All blocks parse as valid JSON. [E-844]

## Validators
GROUNDED (partial) — the Dec 11 dist re-parse found all JSON-LD blocks on this page parse as valid JSON [E-844]. No external validator (Schema.org validator / rich-result test) was run for this page; no external validation tool result exists to cite.

## Responsive and performance
GROUNDED — framework screenshots re-captured Dec 12, 2026 06:36:26.183Z after the overlap rewrite, transport file+intercept, Chrome/158.0.8127.123, build sha256 5c7eb9e2720006c0f2a8db3d7dc8b8ea4899013429fcca60a363d20fe38cad4a: desktop 1440x900 (png sha256 c97ff72bed329d7b46e34579fb033b654daedd8b49d0be60b3abe8889ac76ca0, 404,600 bytes) and mobile 390x844 (png sha256 44b9b8792c91d967f82fa1995f22e35f4ad6a43b9df498449ccaea7d47f6ffab, 250,018 bytes), both with exactly 1 H1, 0 px horizontal overflow and CLS 0; LCP 124 ms desktop and 60 ms mobile; axe 0 violations with 2 incomplete color-contrast nodes (manual WCAG review still required); keyboard 40 stops, 0 violations [E-850]. The hero image is still 960x1440 with alt "Gorpcore hiking shoes with a pleated skirt flat lay", 133,982 bytes, WebP [E-827]. The hero image is the pin A image and is NOT linked to a live pin — no pin has been published (account deactivated). [E-828]

## Implementation owner
GROUNDED — the Organization, WebSite, Article and BreadcrumbList blocks are placed by the engine (built from site.name/origin in site.config.json and the page frontmatter); the FAQPage block is placed by the engine from the faq-planned section. The page owns no structured-data fields. The section plan is owned by the design layer (this phase); canonical/robots/sitemap behaviour is owned by the engine and the production flag (Phase 8). [E-829] [E-817]

## Re-review (Dec 11, 2026)
Re-checked Dec 11, 2026 against the Dec 11 dist build from HEAD 601ab74 (dist sha256 3c3c65bc20564f86…): canonical https://the-shoe-pairing-site.pages.dev/blog/gorpcore-shoes/, robots noindex,nofollow,noarchive, OG/Twitter present, 1 H1, 30 H2, 28 figures, 5 H3 FAQ questions, 14 distinct /blog/ links, JSON-LD Organization, WebSite, Article, BreadcrumbList and FAQPage (5 questions) — FAQPage is now verified present, correcting the old N/A; all blocks parse as valid JSON [E-844]. Footer guide index verified (14 links) and header nav verified (8 links). Framework screenshots re-captured 17:38:22 UTC, transport file+intercept: overflow 0 both viewports, H1 1 both, CLS 0 both, LCP 200 ms desktop / 96 ms mobile, axe 0 violations (2 incomplete color-contrast nodes), keyboard 40 stops / 0 violations [E-842]. No external validator was run. Corrections made: Crawl (N/A to GROUNDED), Structured data (N/A to GROUNDED, FAQPage present), Responsive (N/A to GROUNDED with recapture figures), Routing (footer verified), Validators (JSON-LD parse recorded). Unresolved: the receipt's live-fetch time "06:46 UTC" conflicts with the cited record [E-823] (07:03 UTC); the draft uses the record's time.

## Re-review (Dec 12, 2026)

Re-checked Dec 12, 2026 against the fresh capture: gorpcore-shoes was re-captured at 2026-12-12T06:36:26.183Z with build sha256 5c7eb9e2720006c0f2a8db3d7dc8b8ea4899013429fcca60a363d20fe38cad4a, desktop overflow 0px, H1 1, CLS 0, LCP 124ms and mobile overflow 0px, H1 1, CLS 0, LCP 60ms, axe 0 violations with 2 incomplete color-contrast nodes, keyboard 40 stops and 0 violations [E-850]; the Responsive section above is corrected to those figures, replacing the Dec 11 LCP values of 200/96ms. The section plan matches the rewritten content exactly — 28 sections, 27 prose plus the FAQ composition — including the changed item-25 heading "25. Gorpcore Shoes Under $50 With a Simple Black Outfit", and the capsule still links to boots-outfit-ideas and everyday-shoes. The design-exit verdict of designed still stands on the fresh metrics, qualifications unchanged: viewport-only captures, manual contrast review outstanding, and no new direct visual inspection of this page recorded in the Dec 12 capture. The anatomy volume line is stale — 3363 words, a 323-word FAQ and items at 92–115 words, where the article is now 3000 words with a 311-word FAQ and items at 72–103 — while its structure counts (25 items, capsule, 5-question FAQ) still hold. Crawl, structured-data and footer/nav claims remain as verified on the Dec 11 build; the Dec 12 capture confirms the title and single H1 but does not re-measure canonical, robots or JSON-LD.

Re-review (Dec 12, 2026 seasonal batch): re-checked for gorpcore-shoes/5 after adding 3 seasonal articles (17 guides, nav 8 links); build, design-check and sk-check re-run — overlap pairs/repeats 0, linkgraph 0, meta_lint 0, with only the two disclosed site-wide findings (preserved H1 skeleton warning; names_lint 2027 on Predicts titles). Evidence re-recorded where artifacts changed.
