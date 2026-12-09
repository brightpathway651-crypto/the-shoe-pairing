---
phase: 4
scope: page
status: complete
date: 2026-12-09
page: "/blog/everyday-shoes/"
---
# Phase 4 Exit — Writing

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-017] [E-409]. The content file is src/content/pages/the-shoe-pairing/en/everyday-shoes.md (role: landing, status: draft), read, not retyped, for this audit [E-402]. No voice file from the download/tool/local-services set applies to this site; the editorial track is the applicable voice, as for the home page.

## Counted words vs brief band
3,370 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, whitespace-split token count — the same method Phase 3 used, so the count reproduces the Phase 3 figure exactly [E-402]. Cross-check with the "##" heading markers stripped (the home Phase 4 method): 3,335 words; the 35-word difference is the heading markers, not a content difference. The Phase 3 brief sets no word-count band — no competitor word count was measured in this run, so no word-count band is claimed rather than estimated [E-402]. The section-count band is 7–32 numbered ideas, and this guide has 25, inside the band. Reconciliation with the Phase 3 per-section figures: intro 134 + numbered items 2,385 + capsule, FAQ, takeaway and Pinterest Pack 822 + 29 "##" marker tokens = 3,370. All 29 brief H2s are present exactly as briefed: the 25 numbered everyday-shoe items, "The 5-Pair Everyday Capsule", "Frequently Asked Questions", "The Takeaway" and "Pinterest Pack". No placeholders, no TODO markers, no unfinished sentences were found.

## Handoff fidelity
No handoff-marked section to another site page is specified in the brief, and the article is self-contained [E-412]. The 5-Pair Everyday Capsule closes with one clause plus a link to each of two guides — the minimalist guide ("a more polished, neutral-only version of this capsule") and the fall guide ("for cooler-weather pairings") — summary + link, not a restatement of any owner page. The Pinterest Pack hands off to Pinterest (3 pins per article), not to a site page. No guide content is repeated here beyond the linked titles. Note: the capsule's wording is partly shared with the minimalist capsule (see Similarity checks); the links themselves are summary + link as briefed.

## Similarity checks
Internal 6-word check across all 12 English content files, from the Dec 9, 2026 sk-check run in this worktree [E-408]: this page shares 6-word runs with home (13), boots-outfit-ideas (15), elegant-heels (19), fall-outfits-and-shoe-trends (2), heels-for-every-occasion (12), minimalist-chic-shoes (278) and street-style-shoes (28), and repeats 39 six-word runs inside the page itself (mostly the title/description/hero wording and repeated item phrasing). The 278 shared runs with minimalist-chic-shoes are the largest overlap on the site and are NOT only labels: they include two whole duplicated item passages — an 88-word loafers + pleated-skirt paragraph and a 30-word Mary Jane strap paragraph — plus shared capsule wording ("If you buy only five pairs from this list, buy them in this order:" and "Add the rest slowly, one pair at a time, only when you have an outfit that needs it."). The remaining shared runs are guide titles and descriptions, Pinterest Pack labels ("Mid-article, after ~item 8 of 25", "Near the end of the article") and common styling phrases ("a cushioned insole and a sole"). Two skeleton warnings touch this page: the "X to X" pin-title template shared with minimalist-chic-shoes and street-style-shoes, and "see the 25 outfit ideas on the blog" shared with minimalist-chic-shoes [E-408]. Site-wide, sk-check reports 36 error-level overlap findings in report mode (decision D-012): the hub must quote guide titles, articles share Pinterest Pack labels and template advice, and eliminating every shared 6-word run requires rewriting the articles, which the operator forbade — so the overlap, including the two duplicated passages, is recorded here, not eliminated. External check: a web search for the page's most distinctive sentence ("Classic white leather sneakers are the single most useful everyday shoe") returned no verbatim reproduction; the closest same-claim pattern is fitlyfast.com ("A pair of crisp all-white sneakers is the single most versatile piece in a man's wardrobe") — the same claim, different wording [E-412]. No structural skeleton or same-claim rewording from an external source was found. This search covers one distinctive sentence only, not a full-web plagiarism check.

## Claims register
- "25 everyday shoes" / "25 white sneakers, ballet flats, loafers and comfy casual shoes" (intro, title, description, hero) — 25 numbered items, 25 counted {{image:}} items [E-402] [E-016].
- "Five pairs cover almost every everyday outfit" (FAQ and capsule) — the five are named in capsule order: classic white leather sneakers, white ballet flats, tan leather loafers, chunky retro sneakers, black ballet flats [E-412].
- "This list includes five ballet flats and six loafers" (FAQ) — verified by counting item headings: ballet flats 5 (items 2, 6, 10, 18, 23), loafers 6 (items 3, 8, 12, 16, 21, 25) [E-402] [E-412].
- "Five good pairs in white, black and tan" (takeaway) — the same five capsule pairs [E-412].
- 3-pin Pinterest Pack (A published pin reused, live pin https://www.pinterest.com/pin/267119821647365269/; B photo-only; C bottom-panel) — 3 pins, as briefed [E-412].
- No SHOP THE LOOK section exists in this file; only the frontmatter flag affiliateDisclosure: true, with no shopping links in the body. Prices and links are pending because no affiliate programme has been joined — carried gap, not a rewrite trigger [E-412].
- pubDate 2026-12-07 in frontmatter — matches the Dec 7, 2026 writing date [E-402].
- No {{fact:}} tokens are used (no volatile values in visible copy); no prices, product links, affiliate URLs, dates or other numbers, thresholds or closed-set claims appear on the page [E-402] [E-412].

## Content lint
`node scripts/lint-content.mjs the-shoe-pairing` run in this worktree on Dec 9, 2026 passes: "LINT DONE: the-shoe-pairing — 0 error(s), 0 warning(s). English pages only" [E-407]. No lint findings for this page. No voice_lint, volatile_facts, linkgraph or meta_lint warning touches this page [E-417] [E-418] [E-419]; the only findings touching it are the overlap and skeleton items recorded in Similarity checks above [E-408].
