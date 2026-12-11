---
phase: 4
scope: page
status: complete
date: 2026-12-11
page: "/blog/gorpcore-shoes/"
---
# Phase 4 Exit — Writing

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-829]. The content file is src/content/pages/the-shoe-pairing/en/gorpcore-shoes.md (role: landing), read, not retyped, for this audit [E-817]. No voice file from the download/tool/local-services set applies to this site; the editorial track is the applicable voice, as for the home page.

## Counted words vs brief band
3363 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, whitespace-split token count — the same method Phase 3 used. [E-817] Cross-check with the H2 heading lines stripped: 3155 words; the 208-word difference is the heading lines, not a content difference. The Phase 3 brief sets no word-count band — no competitor word count was measured in this run, so no word-count band is claimed rather than estimated [E-817]. The section-count target is 25 numbered items, and this guide has 25, as briefed. Reconciliation with the Phase 3 per-section figures: intro 83 + numbered items 2567 + capsule 115 + FAQ 323 + takeaway 67 + 28 H2-line words (208) = 3363. All 28 H2s are present: the 25 numbered items, "The 5-Pair Gorpcore Capsule", "Frequently Asked Questions" and "The Takeaway". No placeholders, no TODO markers, no unfinished sentences were found. No SHOP THE LOOK section exists in this file — the known gap Phase 3 already carried, not a new finding.

## Handoff fidelity
The capsule section hands off to two other site guides (/blog/boots-outfit-ideas/, /blog/everyday-shoes/) — a pair list plus links, not a restatement of either guide. The takeaway carries no links. The pin pack hands off to Pinterest (3 pins per article; the article embeds the pin B and pin C images, and the hero image is the pin A image but is NOT linked to a live pin — no pin has been published, account deactivated), not to a site page. No guide content is repeated here beyond the linked titles. [E-817] [E-828]

## Similarity checks
No sk-check overlap/voice/linkgraph run and no external web search for a distinctive sentence were run in this task, so no sk-check finding is recorded here — the coordinator must run the checks before acceptance. What was observed by reading the files in this task: the 6 new articles share near-identical template sentences with each other. The item-25 budget paragraph ("You do not need a big budget… one good pair beats a shelf of impulse buys") appears in all six articles with only the shoe and price changed; the capsule ("If you buy only five pairs… Add the rest slowly, one pair at a time") and takeaway ("Start with one pair… One … is all it takes to wear the trend") structures repeat across all six. This is the same class of cross-article repetition that produced the overlap findings on the original 7 articles, and it is recorded here as an observed finding, not a sk-check result. [E-817]

## Claims register
- "25 gorpcore shoes ideas" (intro, title, description, hero) — 25 numbered items, 27 counted {{image:}} tokens (25 item images + pin B + pin C) [E-817] [E-827].
- Title "25 Gorpcore Shoes to Wear Beyond the Trail in 2027" — the count is exact: the guide contains exactly 25 items. The frontmatter title, seoTitle and hero are all the same string; no "+" suffix is used, so the boots "25+" flag does not apply here. [E-817]
- Predicts figures in the intro and FAQ — gorpcore shoes +35%; alpine outfit +115% (Pinterest's own global search changes). For the five Predicts articles the figures are Pinterest-global, and the article says so; for zebra the figure is Trendalytics third-party, and the article says so. [E-813] [E-817]
- "Under $50" budget framing (item 25 heading and body; feather-heels also item 8, description and tags) — a budget ceiling for an affordable pair, with NO verified price behind it: no product, brand or price was checked, and no affiliate programme has been joined. It is generic budget advice, not a product price claim — but the ceiling is unsubstantiated, so it is flagged for the owner rather than treated as a verified fact. [E-817]
- FAQ answer names "Preppy Trekker" as Pinterest Predicts 2027's name for gorpcore going preppy, with gorpcore shoes up 35% and alpine outfits up 115% in Pinterest's own global search changes — matches the plan file [E-813] [E-817].
- 3-pin pack (A "25 Gorpcore Hiking Shoes With a Pleated Skirt: Preppy Trekker Outfits for 2027"; B "25 Gorpcore Sneakers for Everyday Outfits in 2027"; C "25 Alpine-Inspired Shoe Outfits for 2027") — 3 pins, as briefed; the pack lives in pins/article-pin-packs.md, the article embeds the pin B and pin C images, and NO pin has been published (account deactivated; hero image NOT linked). [E-828]
- No SHOP THE LOOK section exists in this file; only the frontmatter flag affiliateDisclosure: true, with no shopping links in the body. Prices and links are pending because no affiliate programme has been joined — carried gap, not a rewrite trigger [E-817].
- pubDate 2026-12-10 in frontmatter — matches the Dec 10, 2026 writing date; the file also carries published 2026-12-10 and draft: false. NOTE: the file's frontmatter carries both draft: false and status: draft, which disagree — recorded here, not resolved; the coordinator should reconcile it. [E-817]
- No {{fact:}} tokens are used (no volatile values in visible copy); no prices, product links, affiliate URLs or other numbers, dates, thresholds or closed-set claims appear on the page beyond the Predicts figures and the budget framing above [E-817].

## Content lint
No lint tool was run in this task — `node scripts/lint-content.mjs the-shoe-pairing` was deliberately NOT run, because running it would write test logs into the repo run directory, which this drafting task is forbidden to touch. The lint below is therefore a manual check against the file, not a tool result, and the coordinator must run the real lint before acceptance. Manual findings, all verified by reading the file Dec 11, 2026: frontmatter is complete (title, slug, description, seoTitle, pubDate, category, tags, primaryKeyword, secondaryKeywords, draft, pinterestTitle, pinterestDescription, affiliateDisclosure, site, locale, path, translationKey, hero, heroImage, role, parent, canonicalQuery, status, navOrder, navLabel, published); title == seoTitle == hero; all 27 {{image:}} tokens resolve to registered manifest ids (verified against the manifest — 0 unregistered tokens); no TODO/placeholder markers; no {{fact:}} tokens; no typed image markdown (only {{image:}} tokens); FAQ section has 5 H3 questions (first: "What are gorpcore shoes?"). [E-817] [E-827] [E-829]
