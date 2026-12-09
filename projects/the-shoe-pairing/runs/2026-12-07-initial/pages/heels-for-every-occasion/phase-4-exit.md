---
phase: 4
scope: page
status: complete
date: 2026-12-09
page: "/blog/heels-for-every-occasion/"
---
# Phase 4 Exit — Writing

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-017] [E-409]. The content file is src/content/pages/the-shoe-pairing/en/heels-for-every-occasion.md (role: landing, status: draft), read, not retyped, for this audit [E-404]. No voice file from the download/tool/local-services set applies to this site; the editorial track is the applicable voice, as for the home page.

## Counted words vs brief band
3,094 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, whitespace-split token count — the same method Phase 3 used, so the count reproduces the Phase 3 figure exactly [E-404]. Cross-check with the "##" heading markers stripped (the home Phase 4 method): 3,057 words; the 37-word difference is the heading markers, not a content difference. The Phase 3 brief sets no word-count band — no competitor word count was measured in this run, so no word-count band is claimed rather than estimated [E-404]. The section-count band is 7–32 numbered ideas, and this guide has 25, inside the band. Reconciliation with the Phase 3 per-section figures: intro 94 + numbered items 2,138 + group headings, FAQ, takeaway and Pinterest Pack 831 + 31 "##" marker tokens = 3,094. All 31 brief H2s are present exactly as briefed: the group headings "Pointed-Toe Pumps", "Stilettos" and "Block Heels", the 25 numbered heel items, "Frequently Asked Questions", "The Takeaway" and "Pinterest Pack". No placeholders, no TODO markers, no unfinished sentences were found. No capsule H2 exists in this file — the heel-type group headings carry the organisation instead; no capsule gap was briefed for this page beyond the shared known gap.

## Handoff fidelity
No handoff-marked section to another site page is specified in the brief, and the article is self-contained [E-414]. The closing paragraph after item 25 is one short clause plus a link to each of three guides — the fall guide, the boots guide and the capsule (minimalist-chic) guide — summary + link, not a restatement of any owner page. Note: the capsule handoff sentence ("For a smaller wardrobe that still covers every outfit, the capsule wardrobe shoes guide shows which pairs earn their place.") is word-for-word identical to the one in boots-outfit-ideas (see Similarity checks); the link itself is summary + link as briefed. The Pinterest Pack hands off to Pinterest (3 pins per article), not to a site page. No guide content is repeated here beyond the linked titles.

## Similarity checks
Internal 6-word check across all 12 English content files, from the Dec 9, 2026 sk-check run in this worktree [E-408]: this page shares 6-word runs with home (10), boots-outfit-ideas (29), elegant-heels (22), everyday-shoes (12), fall-outfits-and-shoe-trends (3), minimalist-chic-shoes (16) and street-style-shoes (16), and repeats 23 six-word runs inside the page itself (mostly the title/description/hero wording and repeated heel-type phrasing). The largest cross-article block is the identical 27-word capsule handoff sentence shared with boots-outfit-ideas; other shared blocks are 8–12 words of common styling advice ("a heel height you can walk in", "a mid height block heel is"), plus guide titles and descriptions and Pinterest Pack labels ("Mid-article, after ~item 8 of 25", "Near the end of the article"). Site-wide, sk-check reports 36 error-level overlap findings in report mode (decision D-012): the hub must quote guide titles, articles share Pinterest Pack labels and template advice, and eliminating every shared 6-word run requires rewriting the articles, which the operator forbade — so the overlap is recorded here, not eliminated. External check: a web search for the page's most distinctive sentence ("Nude pointed-toe pumps with a tailored suit are the work outfit that never fails") returned no verbatim reproduction; only topically similar nude-pump guides. The leg-line claim in that sentence appears as common advice elsewhere (tacticalgearguy.com, "creating an unbroken line from foot to leg"; shegleams.com, "makes your legs look longer") — the same claim in our own wording, not a copy [E-414]. No structural skeleton or same-claim rewording from an external source was found beyond that common claim. This search covers one distinctive sentence only, not a full-web plagiarism check.

## Claims register
- "25 elegant heels" / "25 looks" (intro, title, description, hero) — 25 numbered items, 25 counted {{image:}} items [E-404] [E-016]. The title states exactly 25, with no "+" issue on this page.
- Heel-type groups in the list (structure; no group counts are stated in the copy): pointed-toe pumps 9 (items 1–9), stilettos 8 (10–17), block heels 8 (18–25) — 25 in total [E-414].
- "Roughly the height of two to three fingers" (FAQ: best heel height for all-day wear) — a body-measure heuristic, not a verifiable measurement [E-414].
- "Test a new pair at home for an hour" and "a heel height you have already walked in for an hour" (FAQ) — advice durations, not claims [E-414].
- "One good pair of each covers every occasion" (takeaway) — one pair per heel type, i.e. three pairs; advice, not a count claim [E-414].
- 3-pin Pinterest Pack (A published pin reused, live pin https://www.pinterest.com/pin/267119821647492399/; B dos-and-donts guide; C collage) — 3 pins, as briefed [E-414].
- No SHOP THE LOOK section exists in this file; only the frontmatter flag affiliateDisclosure: true, with no shopping links in the body. Prices and links are pending because no affiliate programme has been joined — carried gap, not a rewrite trigger [E-414].
- pubDate 2026-12-07 in frontmatter — matches the Dec 7, 2026 writing date [E-404].
- No {{fact:}} tokens are used (no volatile values in visible copy); no prices, product links, affiliate URLs, dates or other numbers, thresholds or closed-set claims appear on the page [E-404] [E-414].

## Content lint
`node scripts/lint-content.mjs the-shoe-pairing` run in this worktree on Dec 9, 2026 passes: "LINT DONE: the-shoe-pairing — 0 error(s), 0 warning(s). English pages only" [E-407]. No lint findings for this page. One sk-check warning touches this page, warning only: voice_lint flags "tend to" ("Block heels are usually kinder to wide feet, because they tend to come with a roomier toe box and a more stable base") — this is the guardrail-allowed case, since removing the hedge would assert an unverified universal fit fact about wide feet; kept as written [E-417]. No volatile_facts, linkgraph or meta_lint warning touches this page [E-418] [E-419].
